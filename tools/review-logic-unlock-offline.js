/* first-time `unlock {what}` for a layer reached during offline catch-up is marked seen and never emitted */
'use strict';
const I = require('./review-logic-lib');
const BN = I.BN, B = I.BAL;
const got = [];
I.on('unlock', d => got.push(d.what));
function mk() {
  const s = I.newState(0);
  s.pawl = true; s.time.lastSeen = 1000;
  s.tot.ticksRewind = BN.from(B.REWIND_AT).mul(0.999); s.tot.ticks = s.tot.ticksRewind;
  s.trains.main[0].lvl = 20; s.trains.main[1].lvl = 10;
  I.dirty(s); return s;
}
const a = mk();
const sum = I.save.offline(a, 1000 + 600 * 1000);
console.log('offline 600 s: canRewind', I.layers.canRewind(a), 'seen', JSON.stringify(a.seen), 'unlock events during offline', JSON.stringify(got));
for (let k = 0; k < 100; k++) I.sim.step(a, B.STEP);
console.log('after 100 live steps: unlock events', JSON.stringify(got));
const b = mk(); got.length = 0;
for (let k = 0; k < 12000 && !I.layers.canRewind(b); k++) I.sim.step(b, B.STEP);
for (let k = 0; k < 2; k++) I.sim.step(b, B.STEP);
console.log('same state played live: canRewind', I.layers.canRewind(b), 'unlock events', JSON.stringify(got));
