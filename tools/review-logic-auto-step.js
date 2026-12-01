/* Automation under offline-sized steps: passes per step are capped (MAX_PASSES) and an auto-Rewind can
   fire at most once per step, so long steps starve the auto-buyers relative to live play. */
'use strict';
const I = require('./review-logic-lib');
const B = I.BAL, BN = I.BN;
function mk(opts) {
  const s = I.newState(0);
  s.pawl = true; s.counts.rewinds = 5;
  s.workshop = { hand: 1, apprentice: 1, mainspring: 6, fineoil: 4, jewels: 3, finecut: 2 };
  s.res.ticks = BN.from(1e6);
  s.golden.next = 1e9;
  if (opts.grip) { s.built = 3; s.res.grip = BN.from(opts.grip); }   // Left Arm: faster auto-buyers
  if (opts.rewind) { s.built = 4; s.res.reach = BN.pow10(B.REACH_AT[1] + 0.1); s.auto.rewind = { on: true, mode: 'time', value: opts.rewind }; }
  I.dirty(s);
  return s;
}
function run(opts, secs, steps) {
  const s = mk(opts); s._offline = true;
  I.sim.advance(s, secs, steps);
  return { lv: s.trains.main.map(g => g.lvl).join(','), ticks: s.res.ticks.log10().toFixed(2), cogs: s.res.cogs.toString(), rw: s.counts.rewinds - 5,
           iv: (B.AUTO_INTERVAL * I.mods(s).autoInt).toFixed(3) };
}
const secs = 3600;
for (const opts of [{}, { grip: 1e6 }, { rewind: 30 }]) {
  const fine = run(opts, secs, Math.ceil(secs / B.STEP));
  const off = run(opts, secs, Math.ceil(secs / (8 * 3600 / B.OFFLINE_STEPS)));   // an 8 h absence's step size (24 s)
  console.log(JSON.stringify(opts), 'auto interval', fine.iv, 's');
  console.log('   fine dt 0.05:', JSON.stringify(fine));
  console.log('   dt 24 (8h offline):', JSON.stringify(off));
}
