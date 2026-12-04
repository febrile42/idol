#!/usr/bin/env node
/* review (no-dead-ends): Bell octave boundaries / noBell / j1, and resource-derived mods at 0 and huge values */
'use strict';
const I = require('./review-logic-lib.js');
const B = I.BAL, BN = I.BN;
function rateAt(lv, journey) { const s = I.newState(0); s.pawl = true; s.trains.main[0].lvl = 10; s.globals.bell = lv; if (journey) s.journeys.active = journey; I.dirty(s); return I.sim.rate(s, 'main'); }
const r0 = rateAt(0);
for (const lv of [1, 74, 75, 76, 149, 150, 75000]) console.log('bell', lv, 'rate/rate0', rateAt(lv).div(r0).toNumber().toPrecision(6), 'want', (1 + lv * Math.pow(2, Math.floor(lv / B.BELL_OCTAVE))).toPrecision(6));
console.log('bell 150 on j1 (noBell): rate/rate0', rateAt(150, 'j1').div(r0).toNumber());
for (const v of [0, 1, 1e300]) {
  const s = I.newState(0); s.pawl = true; s.built = 5; s.res.grip = BN.from(v); s.res.reach = BN.from(v); s.res.miles = BN.from(v); I.dirty(s);
  const M = I.mods(s);
  console.log('grip=reach=miles=' + v, 'teeth', M.teeth.toNumber().toPrecision(5), 'blueprints', M.blueprints.toNumber().toPrecision(5), 'speed', M.speed.toNumber().toPrecision(5));
}
{ const s = I.newState(0); s.built = 5; s.res.miles = BN.pow10(1e6); I.dirty(s); console.log('miles 1e1000000 speed', String(I.mods(s).speed)); }
