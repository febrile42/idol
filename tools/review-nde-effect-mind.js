#!/usr/bin/env node
/* review (no-dead-ends): Mind node preview when Obsession (unspent Thought multiplies Ticks) is owned */
'use strict';
const I = require('./review-logic-lib.js');
const B = I.BAL, BN = I.BN;
const s = I.newState(0);
s.pawl = true; s.built = 7; s.trains.main[0].lvl = 20; s.res.ticks = BN.pow10(50);
['m1','m2','m3','m4','m5','m6','m7','m8','m9'].forEach(id => { s.mind[id] = true; });
for (const th of [1e40, 1e45]) {
  s.res.thought = BN.from(th); I.dirty(s); s._pc = null;
  const e = I.econ.effect(s, { k: 'mind', id: 'm10' });
  console.log('Thought ' + th + ', Clarity (Body trains x3, cost 1e39):', (e.pct * 100).toFixed(3) + '%', e.unit);
}
s.res.thought = BN.from(1e30); I.dirty(s); s._pc = null;
const e = I.econ.effect(s, { k: 'mind', id: 'm10' });
console.log('Thought 1e30 (cannot afford):', (e.pct * 100).toFixed(3) + '%', e.unit, 'raw pct', e.pct);
