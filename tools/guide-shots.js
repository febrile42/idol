#!/usr/bin/env node
/* idol — Guide screenshots and flow checks (dev only). Needs a built dist/idol.html.
   node tools/guide-shots.js [--only 390]   -> tools/shots/guide-*.png, exits non-zero on any failed check or console error. */
'use strict';
const path = require('path');
const L = require('./integ-lib.js');
const SH = path.join(__dirname, 'shots');
const only = process.argv.includes('--only') ? +process.argv[process.argv.indexOf('--only') + 1] : 0;
const SIZES = [[360, 640], [390, 844], [430, 932]].filter(v => !only || v[0] === only);
let fails = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };

async function guide(o, w) {
  await o.ev(() => IDOL.ui.go('more', 'guide')); await o.p.waitForTimeout(350);
}
async function tapRow(o, id) {
  const sel = '.gd-row[data-topic="' + id + '"]';
  const e = await o.p.$(sel);
  await e.scrollIntoViewIfNeeded(); await o.p.waitForTimeout(80);
  return o.tap(sel);
}
const shot = (o, name) => o.p.screenshot({ path: path.join(SH, 'guide-' + name + '.png') });
const sheetOpen = o => o.ev(() => !!document.querySelector('.modal-ov:not(.out) .gd-modal'));
const depth = o => o.ev(() => IDOL.ui.navDepth());
async function back(o) { await o.ev(() => history.back()); await o.p.waitForTimeout(450); }

(async () => {
  const b = await L.loadPW().chromium.launch();
  for (const [w, h] of SIZES) {
    console.log('== ' + w + 'x' + h);
    const vp = { width: w, height: h };
    // ---- fresh save
    let o = await L.open(b, { vp });
    await o.tab('More'); await o.p.waitForTimeout(200);
    await o.tap('.mo-seg button:nth-child(3)'); await o.p.waitForTimeout(400);
    const vis = sel => o.ev(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent).length, sel);
    ok(await vis('.gd-row[data-topic]') === 2, 'fresh: two open rows (away, reading)');
    ok(await vis('.gd-row.is-locked') === await o.ev(() => new Set(IDOL.GUIDE.topics.filter(t => !t.unlocked(IDOL.S)).map(t => t.lockedTitle)).size), 'fresh: one locked entry per locked title');
    ok(await o.ev(() => { const a = [...document.querySelectorAll('.gd-row')].filter(e => e.offsetParent); return a.findIndex(e => e.classList.contains('is-locked')) === 2; }), 'fresh: the open topics come first');
    ok(await o.ev(() => !document.querySelector('.gd-root').textContent.match(/Dream|Blueprint|Steam|Reach|Awaken/)), 'fresh: the list names no later layer');
    ok(await o.ev(() => document.documentElement.scrollWidth <= innerWidth + 0 && document.querySelector('.panel:not([hidden])').scrollWidth <= innerWidth), 'fresh: no horizontal overflow');
    await shot(o, 'list-fresh-' + w);
    // locked row tap
    { const e = await o.p.$('.gd-row[data-locked="The mechanism"]'); await e.scrollIntoViewIfNeeded(); await o.p.waitForTimeout(80); await o.tap('.gd-row[data-locked="The mechanism"]'); }
    await o.p.waitForTimeout(800);
    ok(await o.ev(() => !document.querySelector('.gd-row[data-locked="The mechanism"] + .gd-why').hidden), 'locked entry shows its reason');
    ok(!(await sheetOpen(o)), 'locked row opens no sheet');
    await shot(o, 'locked-tap-' + w);
    ok(o.errs.length === 0, 'fresh: no console errors ' + JSON.stringify(o.errs.slice(0, 2)));
    await o.ctx.close();

    // ---- mid game (Workshop open)
    o = await L.open(b, { vp, state: 'rewind' });
    await o.tab('More'); await o.p.waitForTimeout(200);
    ok(await o.ev(() => document.querySelector('.mo-newdot.is-on') !== null), 'mid: Guide segment carries the new dot');
    await o.tap('.mo-seg button:nth-child(3)'); await o.p.waitForTimeout(400);
    ok(await o.ev(() => document.querySelectorAll('.gd-dot.is-on').length) > 5, 'mid: new dots on the unlocked rows');
    await shot(o, 'list-mid-' + w);
    await tapRow(o, 'gains'); await o.p.waitForTimeout(500);
    ok(await sheetOpen(o), 'mid: first topic opens a sheet');
    await shot(o, 'topic-gains-' + w);
    ok(await depth(o) === 2, 'mid: sheet is the second layer');
    await back(o);
    await shot(o, 'back-closed-' + w);
    ok(!(await sheetOpen(o)) && await depth(o) === 1, 'mid: Back closes the sheet and stays in More');
    ok(await o.ev(() => document.querySelectorAll('.gd-dot.is-on').length) > 0, 'mid: other dots remain');
    ok(await o.ev(() => !document.querySelector('.gd-row[data-topic="gains"] .gd-dot.is-on')), 'mid: the opened topic lost its dot');
    for (const id of ['temper', 'rewind']) {
      await tapRow(o, id); await o.p.waitForTimeout(450);
      await shot(o, 'topic-' + id + '-' + w);
      ok(await o.ev(() => document.querySelector('.gd-modal .modal-body').scrollWidth <= document.querySelector('.gd-modal .modal-body').clientWidth), id + ': no overflow in the sheet');
      await back(o);
    }
    ok(o.errs.length === 0, 'mid: no console errors ' + JSON.stringify(o.errs.slice(0, 2)));
    await o.ctx.close();

    // ---- late game (every topic open): every sheet, overflow, errors
    o = await L.open(b, { vp, state: 'parts' });
    await o.tab('More'); await o.p.waitForTimeout(200);
    await o.tap('.mo-seg button:nth-child(3)'); await o.p.waitForTimeout(400);
    await shot(o, 'list-late-' + w);
    await o.ev(() => { document.querySelector('.panel:not([hidden])').scrollTop = 99999; }); await o.p.waitForTimeout(200);
    await shot(o, 'list-late-end-' + w);
    const ids = await o.ev(() => IDOL.GUIDE.topics.filter(t => t.unlocked(IDOL.S)).map(t => t.id));
    let bad = [];
    for (const id of ids) {
      await o.ev(() => { document.querySelector('.panel:not([hidden])').scrollTop = 0; });
      if (!(await o.ev(() => !!document.querySelector('.gd-row').offsetParent))) { console.log('  list hidden before', id, await o.ev(() => JSON.stringify({ tab: IDOL.ui.tab, d: IDOL.ui.navDepth(), cur: document.querySelector('.mo-seg .is-on')?.textContent }))); fails++; break; }
      await tapRow(o, id); await o.p.waitForTimeout(380);
      const r = await o.ev(() => { const mb = document.querySelector('.gd-modal .modal-body'); return mb ? { ov: mb.scrollWidth - mb.clientWidth, h: mb.scrollHeight, n: mb.querySelectorAll('.gd-now-r').length, dash: /—|NaN|undefined/.test(mb.textContent) } : null; });
      if (!r || r.ov > 0 || r.dash) bad.push(id + ' ' + JSON.stringify(r));
      if (['overhaul', 'lungs', 'cascade', 'awaken', 'creatures', 'auto-overhaul', 'dreams'].includes(id)) {
        await shot(o, 'topic-' + id + '-' + w);
        await o.ev(() => { const m = document.querySelector('.gd-modal .modal-body'); m.style.scrollBehavior = 'auto'; m.scrollTop = m.scrollHeight; }); await o.p.waitForTimeout(250);
        await shot(o, 'topic-' + id + '-end-' + w);
      }
      await back(o);
    }
    ok(bad.length === 0, 'late: all ' + ids.length + ' sheets: no overflow, no dash/NaN ' + bad.join('; '));
    ok(o.errs.length === 0, 'late: no console errors ' + JSON.stringify(o.errs.slice(0, 2)));
    await o.ctx.close();
    // ---- after an Awaken: every topic open, "not rebuilt yet" rows
    o = await L.open(b, { vp, state: 'lucid' });
    await o.tab('More'); await o.p.waitForTimeout(200);
    await o.tap('.mo-seg button:nth-child(3)'); await o.p.waitForTimeout(400);
    ok(await o.ev(() => [...document.querySelectorAll('.gd-row.is-locked')].filter(e => e.offsetParent).length) === 0, 'awakened: no locked rows');
    await tapRow(o, 'dreams'); await o.p.waitForTimeout(450);
    await shot(o, 'topic-dreams-' + w);
    ok(await o.ev(() => document.querySelector('.gd-modal .modal-body').scrollWidth <= document.querySelector('.gd-modal .modal-body').clientWidth), 'awakened: dreams sheet has no overflow');
    await back(o);
    ok(o.errs.length === 0, 'awakened: no console errors ' + JSON.stringify(o.errs.slice(0, 2)));
    await o.ctx.close();
  }
  await b.close();
  console.log(fails ? 'guide-shots: ' + fails + ' FAILED' : 'guide-shots: all passed');
  process.exit(fails ? 1 : 0);
})();
