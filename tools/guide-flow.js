#!/usr/bin/env node
/* idol — Guide state flow (dev only): new dots, persistence across a reload, a topic unlocking during play, a locked deep link,
   reduced motion, and the Settings segment still working. Real taps. node tools/guide-flow.js */
'use strict';
const path = require('path');
const L = require('./integ-lib.js');
let fails = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await L.loadPW().chromium.launch();
  const vp = { width: 390, height: 844 };
  let o = await L.open(b, { vp, state: 'rewind' });
  const dots = () => o.ev(() => document.querySelectorAll('.gd-dot.is-on').length);
  await o.tab('More'); await o.p.waitForTimeout(300);
  ok(await o.ev(() => document.querySelector('.mo-newdot').classList.contains('is-on')), 'segment dot is on before the Guide has been opened');
  await o.p.screenshot({ path: path.join(__dirname, 'shots', 'guide-segment-dot-390.png') });
  await o.tap('.mo-seg button:nth-child(3)'); await o.p.waitForTimeout(400);
  const n0 = await dots();
  ok(n0 === 10, 'ten unlocked topics carry a dot (' + n0 + ')');
  // Settings still works and the Guide hook runs on leaving
  await o.tap('.mo-seg button:nth-child(2)'); await o.p.waitForTimeout(400);
  ok(await o.ev(() => !document.querySelector('.mo-settings').hidden && document.querySelector('.mo-seg .is-on').textContent === 'Settings'), 'Settings segment still opens');
  ok(await o.ev(() => !document.querySelector('.mo-newdot').classList.contains('is-on')), 'leaving the Guide marks what was shown as seen: segment dot off');
  await o.tap('.mo-seg button:nth-child(3)'); await o.p.waitForTimeout(400);
  ok(await dots() === 0, 'back in the Guide: no row carries a dot');
  // persistence: save, reload
  await o.ev(() => IDOL.save.store(IDOL.S, Date.now()));
  const saved = await o.ev(() => Object.keys(JSON.parse(IDOL.save.serialize(IDOL.S)).seen || {}).filter(k => k.indexOf('guide:') === 0).length);
  ok(saved === 10, 'ten guide flags are in the save (' + saved + ')');
  await o.p.reload(); await o.p.waitForTimeout(900);
  const away = await o.visible('.modal .modal-btns .btn.primary'); if (away) { await o.tap(away); await o.p.waitForTimeout(300); }
  await o.tab('More'); await o.p.waitForTimeout(300);
  ok(await o.ev(() => !document.querySelector('.mo-newdot').classList.contains('is-on')), 'after a reload the segment dot stays off');
  // a topic unlocks during play: the segment dot returns, the row carries a dot
  await o.ev(() => { const s = IDOL.S; s.counts.overhauls = 1; s.tot.ticksOverhaul = IDOL.BN.from('1e31'); s.seen['tab:automaton'] = true; IDOL.dirty(s); });
  await o.p.waitForTimeout(1500);
  ok(await o.ev(() => document.querySelector('.mo-newdot').classList.contains('is-on')), 'a newly opened topic turns the segment dot on');
  await o.tap('.mo-seg button:nth-child(3)'); await o.p.waitForTimeout(400);
  const fresh = await o.ev(() => [...document.querySelectorAll('.gd-dot.is-on')].map(d => d.parentNode.getAttribute('data-topic')).join(','));
  ok(fresh === 'overhaul,body', 'only the newly opened topics carry a dot (' + fresh + ')');
  // deep link to a locked topic: shows the list and the reason, no sheet
  await o.ev(() => IDOL.ui.go('mech')); await o.p.waitForTimeout(300);
  await o.ev(() => IDOL.ui.guide.open('dreams')); await o.p.waitForTimeout(500);
  ok(await o.ev(() => IDOL.ui.tab === 'more' && !document.querySelector('.modal-ov') && !document.querySelector('.gd-row[data-locked="' + IDOL.GUIDE.topics.find(t => t.id === 'dreams').lockedTitle + '"] + .gd-why').hidden), 'a locked deep link lands on the Guide with the reason shown');
  // reduced motion: the sheet does not smooth-scroll
  await o.ev(() => { IDOL.S.settings.reducedMotion = true; }); await o.p.waitForTimeout(400);
  await o.ev(() => IDOL.ui.guide.open('gains')); await o.p.waitForTimeout(500);
  ok(await o.ev(() => getComputedStyle(document.querySelector('.gd-modal .modal-body')).scrollBehavior === 'auto'), 'reduced motion: sheet scroll is not smooth');
  ok(o.errs.length === 0, 'no console errors ' + JSON.stringify(o.errs.slice(0, 2)));
  await o.ctx.close(); await b.close();
  console.log(fails ? 'guide-flow: ' + fails + ' FAILED' : 'guide-flow: all passed');
  process.exit(fails ? 1 : 0);
})();
