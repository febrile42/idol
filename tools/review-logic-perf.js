/* per-step cost with everything automated (late game), live steps and an 8 h offline catch-up */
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
  s.golden.next = 1e9;
  I.dirty(s); return s;
}
let s = mk(); let t0 = process.hrtime.bigint();
for (let k = 0; k < 2000; k++) I.sim.step(s, B.STEP);
let ms = Number(process.hrtime.bigint() - t0) / 1e6;
console.log('live: 2000 steps', ms.toFixed(0), 'ms =', (ms / 2000).toFixed(3), 'ms/step; rewinds', s.counts.rewinds, 'overhauls', s.counts.overhauls);
s = mk(); s.time.lastSeen = 1; t0 = process.hrtime.bigint();
const sum = I.save.offline(s, 1 + 8 * 3600 * 1000);
ms = Number(process.hrtime.bigint() - t0) / 1e6;
console.log('offline 8h:', ms.toFixed(0), 'ms; secs', sum.secs, 'rewinds', sum.rewinds, 'overhauls', sum.overhauls);
