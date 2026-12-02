#!/usr/bin/env node
/* Mechanism-tab per-item auto-buyer plates: screenshots + real taps against dist/idol.html.
   Usage: node tools/mech-auto-shots.js   (run `node build.js` first). Shots land in tools/shots/auto-*.png */
'use strict';
const path = require('path');
const PW = ['playwright', process.env.PW, '/home/shadows/.gstack/repos/gstack/node_modules/playwright'].filter(Boolean);
let chromium; for (const t of PW) { try { ({ chromium } = require(t)); break; } catch (e) { /* next */ } }
if (!chromium) { console.error('playwright not found'); process.exit(2); }
const URL = 'file://' + path.join(__dirname, '..', 'dist', 'idol.html');
const out = n => path.join(__dirname, 'shots', 'auto-' + n + '.png');
const TALL = process.argv.includes('--tall');
let fails = 0;
const check = (ok, m) => { console.log((ok ? '  ok   ' : '  FAIL ') + m); if (!ok) fails++; };

/* a mid-game state: Pawl fitted, five gears up, Ticks plenty; knobs for the scenario */
function setup(o) {
  const I = IDOL, s = I.S, BN = I.BN;
  s.pawl = true;
  s.counts.rewinds = o.rewinds == null ? 1 : o.rewinds;
  s.counts.overhauls = o.overhauls || 0;
  s.built = o.built || 0;
  const lv = [40, 30, 22, 14, 8, 0, 0, 0];
  for (let i = 0; i < 8; i++) { s.trains.main[i].lvl = lv[i]; }
  s.res.ticks = BN.from(1e9);
  s.res.cogs = BN.from(o.cogs || 0);
  s.tot.ticksRewind = BN.from(2e7);
  if (o.own) o.own.forEach(k => { const [kind, key] = k.split(':'); if (kind === 'g') s.autoOwn.gears[+key] = true; else s.autoOwn.globals[key] = true; });
  if (o.off) o.off.forEach(k => { const [kind, key] = k.split(':'); if (kind === 'g') s.auto.gearOn[+key] = false; else s.auto.globalOn[key] = false; });
  for (const id of ['bell', 'ratchet', 'oil', 'esc']) s.globals[id] = s.globals[id] || 3;
  I.dirty(s);
}

(async () => {
  const b = await chromium.launch();
  const errs = [];
  async function open(w, h, o, fn) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(w + ' console ' + m.type() + ': ' + m.text()); });
    p.on('pageerror', e => errs.push(w + ' pageerror: ' + e.message));
    await p.goto(URL);
    await p.waitForTimeout(600);
    await p.evaluate(setup, o);
    if (fn) await p.evaluate(fn);
    await p.waitForTimeout(fn ? 3500 : 500);
    return p;
  }
  const scroll = (p, y) => p.evaluate(v => { const e = document.querySelector('[data-panel=mech]'); e.scrollTop = v; }, y);
  const plates = p => p.$$eval('[data-panel=mech] .mech-auto', ns => ns.filter(n => n.offsetParent !== null).map(n => ({ st: n.dataset.st, r: n.getBoundingClientRect().toJSON(), txt: n.textContent.trim() })));
  async function shots(p, name, w) {
    const ys = [0, 260, 520, 99999], nm = ['top', 'a', 'b', 'end'];
    for (let k = 0; k < ys.length; k++) {
      await scroll(p, ys[k]); await p.waitForTimeout(220);
      await p.screenshot({ path: out(name + '-' + w + '-' + nm[k]) });
    }
    await scroll(p, 0);
  }
  const sizes = [[360, 640], [390, 844]];
  const scen = [
    ['pre', { rewinds: 0, cogs: 0 }, null],
    ['poor', { cogs: 0 }, null],
    ['afford', { cogs: 5 }, null],
    ['mixed', { cogs: 40, own: ['g:0', 'g:1', 'g:2', 'g:3', 'g:4', 'global:bell', 'global:oil'], off: ['g:1', 'g:3', 'global:oil'] }, null],
    ['all', { cogs: 0, overhauls: 20, built: 7, off: ['g:2', 'global:ratchet'] }, null],
    ['j6', { cogs: 20, own: ['g:0', 'g:2'] }, () => { const I = IDOL, s = I.S; s.built = 5; s.res.miles = I.BN.from(1e40); I.dirty(s); I.act(s, { k: 'journey', id: 'j6' }); }]
  ];
  for (const [name, o, fn] of scen) {
    console.log(name);
    for (const [w, h] of sizes) {
      const p = await open(w, h, o, fn);
      const pl = await plates(p);
      if (name === 'pre') check(pl.length === 0, 'before any Rewind no plate is visible');
      else {
        check(pl.length >= 5, w + ': ' + pl.length + ' plates visible (' + [...new Set(pl.map(x => x.st))].join(',') + ')');
        check(pl.every(x => x.r.width >= 44 && x.r.height >= 44), w + ': every plate is >= 44 px');
        check(pl.every(x => x.r.right <= w + 0.5 && x.r.left >= 0), w + ': plates inside the viewport');
      }
      const act = await p.evaluate(() => IDOL.S.autoOwn && IDOL.layers.autoFitted(IDOL.S));
      if (name === 'all') check(act && act.n === 12, 'all 12 installed free (' + JSON.stringify(act) + ')');
      if (name === 'j6') check(pl.every(x => x.st === 'sealed'), 'j6: every plate sealed');
      await shots(p, name, w);
      if (TALL) {
        /* the whole panel in one frame (review aid): a tall viewport at 1.5x */
        const tp = await open(w, 2300, o, fn);
        await tp.screenshot({ path: out('tall-' + name + '-' + w), clip: { x: 0, y: 440, width: w, height: 1860 } });
        await tp.context().close();
      }
      if (w === 360 && name === 'afford') {
        /* real taps: buy gear 0 and gear 1, then toggle */
        const t = (sel, n) => p.locator(sel).nth(n);
        const rows = '[data-panel=mech] .mech-row .mech-auto';
        const c0 = await p.evaluate(() => IDOL.S.res.cogs.toNumber());
        await t(rows, 0).tap(); await p.waitForTimeout(250);
        check(await p.evaluate(() => IDOL.S.autoOwn.gears[0] === true), 'tap buys the Heart Gear auto-buyer');
        check(await p.evaluate(() => IDOL.S.res.cogs.toNumber()) === c0 - 1, 'cost 1 Cog charged');
        check(await t(rows, 0).getAttribute('data-st') === 'on', 'plate became an ON switch');
        await t(rows, 0).tap(); await p.waitForTimeout(250);
        check(await p.evaluate(() => IDOL.S.auto.gearOn[0] === false), 'tap flips the switch off');
        check(await t(rows, 0).getAttribute('data-st') === 'off', 'plate shows OFF');
        await t(rows, 0).tap(); await p.waitForTimeout(250);
        check(await p.evaluate(() => IDOL.S.auto.gearOn[0] === true), 'tap flips it back on');
        /* an unaffordable one denies */
        const before = await p.evaluate(() => JSON.stringify(IDOL.S.autoOwn));
        await t(rows, 4).tap({ force: true }); await p.waitForTimeout(150);
        check(await p.evaluate(() => JSON.stringify(IDOL.S.autoOwn)) === before, 'unaffordable plate buys nothing');
        const gl = '[data-panel=mech] .mech-gl .mech-auto';
        await p.evaluate(() => { IDOL.S.res.cogs = IDOL.BN.from(100); IDOL.dirty(IDOL.S); });
        await p.waitForTimeout(400);
        await t(gl, 1).scrollIntoViewIfNeeded(); await t(gl, 1).tap(); await p.waitForTimeout(250);
        check(await p.evaluate(() => IDOL.S.autoOwn.globals.ratchet === true), 'tap buys the Ratchet auto-buyer');
        await t(gl, 1).tap(); await p.waitForTimeout(250);
        check(await p.evaluate(() => IDOL.S.auto.globalOn.ratchet === false), 'global switch flips off');
        await shots(p, 'afford-after', w);
      }
      if (w === 360 && name === 'j6') {
        const n0 = await p.evaluate(() => document.querySelectorAll('#toasts .toast').length);
        await p.locator('[data-panel=mech] .mech-row .mech-auto').first().tap({ force: true }); await p.waitForTimeout(300);
        const txt = await p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(x => x.textContent).join('|'));
        check(/No automation in this challenge/.test(txt), 'j6 tap toasts the reason (' + txt + ')');
        check(await p.evaluate(() => JSON.stringify(IDOL.S.autoOwn)) !== '' && !(await p.evaluate(() => IDOL.S.autoOwn.gears[1])), 'j6 tap buys nothing');
      }
      await p.context().close();
    }
  }
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no console errors');
  if (errs.length) fails++;
  await b.close();
  process.exit(fails ? 1 : 0);
})();
