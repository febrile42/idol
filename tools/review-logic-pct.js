/* econ.pct sanity: buy-mode flip and a purchase each change the cached value (expected: no bug) */
'use strict';
const I = require('./review-logic-lib');
const BN = I.BN;
const s = I.newState(0);
s.pawl = true; s.trains.main[0].lvl = 5; s.res.ticks = BN.from(1e6); I.dirty(s);
const a = { k: 'gear', t: 'main', i: 0 };
const p1 = I.econ.pct(s, a); s.buyMode = 10; const p10 = I.econ.pct(s, a); s.buyMode = 'max'; const pm = I.econ.pct(s, a);
s.buyMode = 1; I.act(s, a); const p1b = I.econ.pct(s, a);
console.log('x1', p1.toFixed(4), 'x10', p10.toFixed(4), 'max', pm.toFixed(4), 'x1 after buying', p1b.toFixed(4));
