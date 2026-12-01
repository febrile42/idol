/* Controlled: auto-Rewind in 'time' mode (every 30 s), identical early-mid state and seconds,
   live-sized steps vs the real I.save.offline. */
'use strict';
const I = require('./review-logic-lib');
const B = I.BAL, BN = I.BN;
function mk() {
  const s = I.newState(0);
  s.pawl = true; s.counts.rewinds = 5; s.built = 4;
  s.workshop = { hand: 1, apprentice: 1, mainspring: 6, fineoil: 4, jewels: 3, finecut: 2 };
  s.res.ticks = BN.from(1e6);
  s.res.reach = BN.pow10(B.REACH_AT[1] + 0.1);
  s.auto.rewind = { on: true, mode: 'time', value: 30 };
  s.golden.next = 1e9; s.time.lastSeen = 1;
  I.dirty(s); return s;
}
const secs = +(process.argv[2] || 8 * 3600);
const live = mk(); live._offline = true;
I.sim.advance(live, secs, Math.ceil(secs / B.STEP));
const off = mk(); I.save.offline(off, 1 + secs * 1000);
for (const [tag, s] of [['live dt ' + B.STEP, live], ['I.save.offline dt ' + (secs / B.OFFLINE_STEPS).toFixed(1), off]])
  console.log(`${secs}s ${tag.padEnd(22)} rewinds +${s.counts.rewinds - 5}  log10 tot.cogs ${s.tot.cogs.log10().toFixed(2)}  log10 res.cogs ${s.res.cogs.log10().toFixed(2)}`);
