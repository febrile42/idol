#!/usr/bin/env node
/* idol smoke test (dev only, never shipped). Builds dist/idol.html, then plays the core loop through real
   touch input in headless Chromium: boot, crank the mainspring to the Pawl, buy it, buy gears and a global,
   visit every tab, fast-forward with the dev hooks to a Rewind done through the Workshop UI, buy a Workshop
   upgrade, reload and check the save came back. Exits non-zero on any console error/warning, page error,
   failed or outside network request, or failed check.  Usage: node tools/smoke.js [--no-build] [--shots] */
'use strict';
const path = require('path');
const { execFileSync } = require('child_process');

function loadPW() {
  const tries = ['playwright', process.env.PW];
  for (const t of tries) { if (!t) continue; try { return require(t); } catch (e) { /* next */ } }
  console.error('smoke: playwright not found (set PW=/path/to/node_modules/playwright)');
  process.exit(2);
}

const ROOT = path.join(__dirname, '..');
const URL = 'file://' + path.join(ROOT, 'dist', 'idol.html');
const SHOTS = process.argv.includes('--shots');
if (!process.argv.includes('--no-build')) execFileSync(process.execPath, [path.join(ROOT, 'build.js')], { stdio: 'inherit' });

let failures = 0;
function check(ok, msg) {
  console.log((ok ? '  ok   ' : '  FAIL ') + msg);
  if (!ok) failures++;
}

async function newPage(b, vp, mobile) {
  const ctx = await b.newContext(Object.assign({ viewport: vp, deviceScaleFactor: 2 }, mobile ? { hasTouch: true, isMobile: true } : {}));
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('requestfailed', r => errs.push('requestfailed: ' + r.url()));
  p.on('request', r => { const u = r.url(); if (u !== URL && !u.startsWith('data:')) errs.push('network request: ' + u); });
  return { ctx, p, errs };
}

(async () => {
  const { chromium } = loadPW();
  const b = await chromium.launch();
  const { p, errs } = await newPage(b, { width: 390, height: 844 }, true);
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const ev = (fn, arg) => p.evaluate(fn, arg);
  async function visible(sel) {
    for (const e of await p.$$(sel)) if (await e.isVisible()) return e;
    return null;
  }
  async function tap(sel, holdMs) {
    const e = typeof sel === 'string' ? await visible(sel) : sel;
    if (!e) { check(false, 'element present: ' + sel); return false; }
    await e.scrollIntoViewIfNeeded();
    const bb = await e.boundingBox();
    await touch('touchStart', bb.x + bb.width / 2, bb.y + bb.height / 2);
    await p.waitForTimeout(holdMs || 50);
    await touch('touchEnd');
    await p.waitForTimeout(160);
    return true;
  }
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(__dirname, 'shots', 'smoke-' + n + '.png') }); };

  console.log('boot');
  await p.goto(URL);
  await p.waitForTimeout(700);
  check(await ev(() => !!(window.IDOL && IDOL.S && IDOL.ui && IDOL.ui.tab === 'mech')), 'game booted on the Mechanism tab');
  await shot('boot');

  console.log('crank to the Pawl');
  const stage = await (await p.$('#stage')).boundingBox();
  await touch('touchStart', stage.x + stage.width / 2, stage.y + stage.height / 2);
  let affordable = false;
  for (let i = 0; i < 60 && !affordable; i++) {
    await p.waitForTimeout(500);
    affordable = await ev(() => IDOL.can(IDOL.S, { k: 'pawl' }));
  }
  await touch('touchEnd');
  check(affordable, 'holding the stage earns the Pawl (' + await ev(() => IDOL.fmt(IDOL.S.res.ticks)) + ' Ticks, ' + await ev(() => IDOL.S.time.played.toFixed(1)) + ' s)');
  /* the hint line refreshes with the 8 Hz UI pass, so give it a moment rather than reading it mid-update */
  const hinted = await p.waitForFunction(() => /Pawl/.test(document.getElementById('hint').textContent), null, { timeout: 3000 }).then(() => true, () => false);
  check(hinted, 'hint points at the Pawl');
  await tap('[data-panel=mech] .buy');
  await p.waitForTimeout(400);
  check(await ev(() => IDOL.S.pawl === true), 'Pawl bought by tapping its button');
  check(await ev(() => !!(IDOL.audio && IDOL.audio.context() && IDOL.audio.context().state === 'running')), 'audio context running after the first touch');
  await shot('pawl');

  console.log('purchases');
  await ev(() => IDOL.sim.addRes(IDOL.S, 'ticks', IDOL.BN.from(2e4)));
  await p.waitForTimeout(200);
  const lv0 = await ev(() => IDOL.S.trains.main[0].lvl);
  await tap('[data-panel=mech] .buy');
  await tap('[data-panel=mech] .buy');
  check(await ev(() => IDOL.S.trains.main[0].lvl) > lv0, 'Heart Gear levels bought by tapping');
  await tap('.buymode button:nth-child(3)');
  check(await ev(() => IDOL.S.buyMode === 'max'), 'buy mode switched to Max');
  await tap('[data-panel=mech] .buy');
  check(await ev(() => IDOL.S.trains.main[1].lvl > 0 || IDOL.S.trains.main[0].lvl >= 10), 'Max buy reaches the Second Wheel unlock');
  await ev(() => IDOL.sim.addRes(IDOL.S, 'ticks', IDOL.BN.from(1e6)));
  await p.waitForTimeout(300);
  let glob = null;
  for (const e of await p.$$('[data-panel=mech] .buy')) {
    if (await e.isVisible() && /Bell Cam|Oil|Ratchet|Escapement/.test(await e.textContent()) && /is-afford/.test(await e.getAttribute('class'))) { glob = e; break; }
  }
  const g0 = await ev(() => JSON.stringify(IDOL.S.globals));
  if (glob) await tap(glob);
  check(!!glob && await ev(() => JSON.stringify(IDOL.S.globals)) !== g0, 'a global upgrade bought by tapping');

  /* v0.3: the goal strip carries a name, a figure and a one-line sub with the fill and ghost bars; no warp chip before the Lungs */
  check(await ev(() => { const g = document.getElementById('goal'); return !g.hidden && !!g.querySelector('.goal-sub') && !!g.querySelector('.goal-bar > .fl') && !!g.querySelector('.goal-bar > .gh') && g.querySelector('.goal-name').textContent.length > 0; }), 'the Next strip renders name, figure, sub and ghost bar');
  check(await ev(() => document.querySelector('.hud-warp').hidden), 'no warp chip before the Lungs');
  await p.setViewportSize({ width: 320, height: 640 });
  check(await ev(() => document.querySelector('.goal .goal-k').offsetWidth > 0), 'the goal strip keeps its "Next" at 320 px before Lucid');
  await p.setViewportSize({ width: 390, height: 844 });

  console.log('tabs');
  const LBL = { mech: 'Mechanism', workshop: 'Workshop', automaton: 'Automaton', menagerie: 'Menagerie', more: 'More' };
  await tap('#tabbar .tab[aria-label="Automaton"]');
  check(await ev(() => IDOL.ui.tab === 'mech'), 'a locked tab refuses to open');
  await ev(() => IDOL.sim.addRes(IDOL.S, 'ticks', IDOL.BN.from(2e11)));
  await p.waitForTimeout(400);
  for (const t of ['workshop', 'more', 'mech']) {
    await tap('#tabbar .tab[aria-label="' + LBL[t] + '"]');
    await p.waitForTimeout(300);
    check(await ev(t => IDOL.ui.tab === t && document.querySelector('[data-panel=' + t + ']').children.length > 0, t), 'tab ' + t + ' opens with content');
  }
  await tap('#tabbar .tab[aria-label="More"]');
  await tap('[data-panel=more] .seg button:nth-child(2)');
  check(await ev(() => !!document.querySelector('[data-panel=more] .st-root, [data-panel=more] [class*=st-]')), 'Settings view mounted');
  await shot('settings');

  console.log('dev fast-forward');
  const pl0 = await ev(() => { IDOL.S.dev.speed = 100; return IDOL.S.time.played; });
  await p.waitForTimeout(1500);
  const pl1 = await ev(() => { IDOL.S.dev.speed = 1; return IDOL.S.time.played; });
  check(pl1 - pl0 > 60, 'dev speed 100x runs the main loop catch-up (+' + (pl1 - pl0).toFixed(0) + ' s of play in 1.5 s)');

  console.log('Rewind through the Workshop');
  await tap('#tabbar .tab[aria-label="Workshop"]');
  await p.waitForTimeout(300);
  await shot('workshop');
  await tap('.ws-rewind');
  await p.waitForTimeout(400);
  const confirmBtn = await visible('.modal .modal-btns .btn.danger, .modal .modal-btns .btn.primary');
  if (confirmBtn) await tap(confirmBtn);
  await p.waitForTimeout(700);
  check(await ev(() => IDOL.S.counts.rewinds === 1 && !IDOL.S.res.cogs.isZero()), 'Rewind performed, Cogs struck (' + await ev(() => IDOL.fmt(IDOL.S.res.cogs)) + ')');
  check(await ev(() => IDOL.S.pawl === true && IDOL.S.trains.main[0].lvl >= 1), 'the Pawl and the Heart Gear survive the Rewind');
  const ws = await visible('.ws-item.is-afford');
  const wsId = ws ? await ws.getAttribute('data-id') : null;
  if (ws) await tap(ws);
  check(!!wsId && await ev(id => (IDOL.S.workshop[id] || 0) > 0, wsId), 'Workshop upgrade bought by tapping (' + wsId + ')');
  await shot('rewound');

  console.log('save and reload');
  const before = await ev(() => ({ r: IDOL.S.counts.rewinds, c: IDOL.S.res.cogs.toJSON(), w: JSON.stringify(IDOL.S.workshop) }));
  await p.reload();
  await p.waitForTimeout(800);
  const after = await ev(() => ({ r: IDOL.S.counts.rewinds, c: IDOL.S.res.cogs.toJSON(), w: JSON.stringify(IDOL.S.workshop) }));
  check(after.r === before.r && after.w === before.w && after.c === before.c, 'state survives a reload (' + JSON.stringify(after) + ')');
  check(await ev(() => IDOL.ui.tabState('workshop')), 'Workshop tab still unlocked after reload');

  console.log('desktop');
  const d = await newPage(b, { width: 1280, height: 800 }, false);
  await d.p.goto(URL);
  await d.p.waitForTimeout(700);
  const w = await d.p.evaluate(() => document.getElementById('app').getBoundingClientRect().width);
  check(w <= 480 && w > 300, 'desktop shows the phone-width column (' + w + ' px)');
  errs.push(...d.errs);

  await b.close();
  if (errs.length) { console.log('\nconsole / page / network problems:'); errs.forEach(e => console.log('  ' + e)); }
  check(errs.length === 0, 'zero console errors, page errors and network requests');
  console.log(failures ? '\nsmoke: ' + failures + ' check(s) FAILED' : '\nsmoke: all checks passed');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
