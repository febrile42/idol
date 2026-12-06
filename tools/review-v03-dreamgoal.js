/* review v0.3 C/E: after one Dream clear, the standing goal strip says "Another Dream" for the rest of the Awakening,
   whatever the player builds: the part / Awaken goals never come back until a real Awaken */
'use strict';
const I = require('./review-logic-lib.js'); const B = I.BAL, BN = I.BN, L = I.layers;
const s = I.newState(0); s.pawl = true;
s.counts.awakens = 1; s.counts.rewinds = 5; s.counts.overhauls = 3;
s.res.blueprints = BN.from(1e12);
I.dirty(s);
// start Silence (tier I), then clear it by hand the way completeChallenge does (through the engine: give the Ticks)
console.log('start d2', I.act(s, { k: 'dream', id: 'd2' }), 'active', s.dreams.active);
s.tot.ticksAwaken = BN.pow10(80); s.res.ticks = BN.pow10(80); I.dirty(s);
I.sim.step(s, B.STEP);
console.log('after step: active', s.dreams.active, 'done', JSON.stringify(s.dreams.done), 'aw', s.dreams.aw);
const show = tag => { const g = L.nextGoal(s); console.log(tag.padEnd(34), 'built', s.built, '->', g && g.kind, '|', g && g.name, '|', g && g.v, '|', g && g.sub); };
show('right after the clear');
s.res.blueprints = BN.from(1e15);
for (let k = 0; k < B.PARTS.length; k++) { I.act(s, { k: 'build' }); show('player builds ' + B.PARTS[s.built - 1].name); }
s.res.ticks = BN.pow10(B.CAP_E); I.dirty(s);
show('Ticks at the limit, Awaken ready');
console.log('canAwaken', L.canAwaken(s));
