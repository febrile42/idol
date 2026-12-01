/* Controlled: identical late-game state, identical seconds; live-sized steps vs I.save.offline (OFFLINE_STEPS).
   auto-Rewind and auto-Overhaul in 'gain' mode (value 2), all auto-buyers on. */
'use strict';
const I = require('./review-logic-lib');
const B = I.BAL, BN = I.BN;
function mk() {
  const s = I.newState(0);
  s.pawl = true; s.built = 7; s.counts.overhauls = 30; s.counts.awakens = 2; s.counts.rewinds = 50;
  s.creatures = { moth: true, beetle: true, owl: true, fox: true };
  s.res.grip = BN.from(1e9); s.res.reach = BN.from(1e10); s.res.miles = BN.from(1e6); s.res.thought = BN.from(1e6);
  s.res.blueprints = BN.from(1e12); s.res.ticks = BN.from(1e50);
  s.auto.rewind = { on: true, mode: 'gain', value: 2 }; s.auto.overhaul = { on: true, mode: 'gain', value: 2 };
  for (const id in B.TRAINS) s.trains[id][0].lvl = 1;
  s.golden.next = 1e9; s.time.lastSeen = 1;
  I.dirty(s); return s;
}
function report(tag, s, s0) {
  console.log(tag.padEnd(26), 'rewinds +' + (s.counts.rewinds - s0.counts.rewinds), ' overhauls +' + (s.counts.overhauls - s0.counts.overhauls),
    ' log10 tot.cogs', s.tot.cogs.log10().toFixed(2), ' log10 tot.blueprints', s.tot.blueprints.log10().toFixed(2));
}
const secs = +(process.argv[2] || 3600);
const s0 = mk();
const live = mk(); live._offline = true;        // same muting/golden rules as offline; only the step size differs
I.sim.advance(live, secs, Math.ceil(secs / B.STEP)); delete live._offline;
report(`live dt ${B.STEP} (${secs}s)`, live, s0);
const off = mk();
const sum = I.save.offline(off, 1 + secs * 1000);
report(`I.save.offline dt ${(secs / B.OFFLINE_STEPS).toFixed(2)}`, off, s0);
console.log('MIN_RUN 0.5 s, runPass returns after a reset -> at most one reset per step:', sum.rewinds + sum.overhauls, '<=', B.OFFLINE_STEPS);
