#!/usr/bin/env node
/* idol — the "?" help buttons and the live sheet (dev only). Real taps. node tools/guide-help.js [--only 390]
   Checks: each "?" is >= 44 px, changes no card height, opens the right topic over the screen it was tapped on, Back returns to that
   screen; the Time Warp toggle is untouched by a tap on its "?"; the live rows follow the game while the sheet is open. */
'use strict';
const path = require('path');
const L = require('./integ-lib.js');
const SH = path.join(__dirname, 'shots');
const only = process.argv.includes('--only') ? +process.argv[process.argv.indexOf('--only') + 1] : 0;
const SIZES = [[360, 640], [390, 844], [430, 932]].filter(v => !only || v[0] === only);
let fails = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
const back = async o => { await o.ev(() => history.back()); await o.p.waitForTimeout(450); };

(async () => {
  const b = await L.loadPW().chromium.launch();
  for (const [w, h] of SIZES) {
    console.log('== ' + w + 'x' + h);
    const o = await L.open(b, { vp: { width: w, height: h }, state: 'parts' });
    const shot = n => o.p.screenshot({ path: path.join(SH, 'guide-' + n + '-' + w + '.png') });
    const heights = () => o.ev(() => ['.ws-hero', '.am-oh', '.am-wv'].map(s => { const e = document.querySelector(s); return e ? e.offsetHeight : -1; }));
    const hideHelp = (on) => o.ev((on) => { for (const e of document.querySelectorAll('.gd-help')) e.style.display = on ? 'none' : ''; }, on);
    const cases = [
      { tab: 'Workshop', go: () => o.tab('Workshop'), sel: '.ws-hero > .gd-help', topic: 'rewind', hi: 0, name: 'help-rewind' },
      { tab: 'Automaton', go: () => o.tab('Automaton'), sel: '.am-oh > .gd-help', topic: 'overhaul', hi: 1, name: 'help-overhaul' },
      { tab: 'Automaton', go: async () => { await o.tab('Automaton'); await o.ev(() => IDOL.ui.automaton.open('lungs')); await o.p.waitForTimeout(500); }, sel: '.am-wv > .gd-help', topic: 'lungs', hi: 2, name: 'help-lungs', part: true }
    ];
    for (const c of cases) {
      await o.ev(() => IDOL.ui.go('mech')); await o.p.waitForTimeout(300);
      await c.go(); await o.p.waitForTimeout(500);
      const hb = await o.p.$(c.sel);
      ok(!!hb, c.name + ': button present');
      if (!hb) continue;
      const bb = await hb.boundingBox();
      ok(bb.width >= 44 && bb.height >= 44, c.name + ': target ' + bb.width + 'x' + bb.height);
      ok(bb.x >= 0 && bb.x + bb.width <= w, c.name + ': inside the screen');
      await hb.scrollIntoViewIfNeeded(); await o.p.waitForTimeout(150);
      await shot(c.name);
      await hideHelp(true); await o.p.waitForTimeout(60); const h0 = await heights();
      await hideHelp(false); await o.p.waitForTimeout(60); const h1 = await heights();
      ok(h0[c.hi] === h1[c.hi] && h0[c.hi] > 0, c.name + ': card height unchanged ' + h0[c.hi] + ' vs ' + h1[c.hi]);
      const warp0 = await o.ev(() => IDOL.S.warp.on), d0 = await o.ev(() => IDOL.ui.navDepth());
      await o.tap(c.sel); await o.p.waitForTimeout(600);
      ok(await o.ev((t) => { const m = document.querySelector('.modal-ov:not(.out) .gd-modal'); return !!m && IDOL.GUIDE.topics.find(x => x.id === t).title === m.querySelector('.gd-title').textContent; }, c.topic), c.name + ': opens "' + c.topic + '"');
      ok((await o.ev(() => IDOL.ui.navDepth())) === d0 + 1, c.name + ': one layer pushed');
      ok((await o.ev(() => IDOL.S.warp.on)) === warp0, c.name + ': warp switch untouched');
      await shot(c.name + '-sheet');
      await back(o);
      const st = await o.ev(() => ({ modal: !!document.querySelector('.modal-ov:not(.out)'), tab: IDOL.ui.tab, part: IDOL.view && IDOL.view.train, d: IDOL.ui.navDepth() }));
      ok(!st.modal && st.d === d0 && (c.part ? st.part === 'lungs' : true), c.name + ': Back closes the sheet, leaves you where you were ' + JSON.stringify(st));
    }
    // live rows follow the game while a sheet is open; the list repaints nothing while hidden
    await o.ev(() => IDOL.ui.go('more', 'guide')); await o.p.waitForTimeout(300);
    await o.tap('.gd-row[data-topic="gains"]'); await o.p.waitForTimeout(500);
    const val = () => o.ev(() => { const r = [...document.querySelectorAll('.gd-modal .gd-now-r')].find(x => /per second/i.test(x.textContent) && /Ticks/.test(x.textContent)); return r ? r.querySelector('.gd-now-v').textContent : null; });
    const v0 = await val();
    await o.ev(() => { const s = IDOL.S; s.res.ticks = IDOL.BN.from(0); s.trains.main[0].lvl = 3; IDOL.dirty(s); });
    await o.p.waitForTimeout(600);
    const v1 = await val();
    ok(v0 && v1 && v0 !== v1, 'live row follows the game: ' + v0 + ' -> ' + v1);
    // update only on change: the number of DOM mutations over a quiet second stays tiny
    const muts = await o.ev(() => new Promise(res => { let n = 0; const m = new MutationObserver(l => { n += l.length; }); m.observe(document.querySelector('.gd-modal .modal-body'), { subtree: true, childList: true, characterData: true, attributes: true }); setTimeout(() => { m.disconnect(); res(n); }, 1500); }));
    console.log('  info mutations in the open sheet over 1.5 s of play: ' + muts);
    const cost = await o.ev(() => { const t = IDOL.GUIDE.topics.filter(x => x.unlocked(IDOL.S)); const t0 = performance.now(); for (let k = 0; k < 5; k++) for (const x of t) x.body(IDOL.S); return (performance.now() - t0) / (5 * t.length); });
    console.log('  info mean body() cost: ' + cost.toFixed(2) + ' ms');
    ok(o.errs.length === 0, 'no console errors ' + JSON.stringify(o.errs.slice(0, 2)));
    await o.ctx.close();
  }
  await b.close();
  console.log(fails ? 'guide-help: ' + fails + ' FAILED' : 'guide-help: all passed');
  process.exit(fails ? 1 : 0);
})();
