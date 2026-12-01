/* offline(): lastSeen is overwritten with nowMs even when the clock went backwards, so
   clock forward -> load -> clock back -> load -> clock forward grants the full cap again and again */
'use strict';
const I = require('./review-logic-lib');
const B = I.BAL, BN = I.BN;
const s = I.newState(0);
s.pawl = true; s.trains.main[0].lvl = 10; s.golden.next = 1e9;
const T0 = Date.UTC(2026, 11, 1), H = 3600 * 1000, cap = B.OFFLINE_HOURS * H;
s.time.lastSeen = T0; I.dirty(s);
let credited = 0;
for (let k = 0; k < 3; k++) {
  const a = I.save.offline(s, T0 + cap);        // device clock set 8 h ahead
  credited += a ? a.secs : 0;
  const b = I.save.offline(s, T0);              // clock set back to the real time: returns null, but lastSeen := T0
  console.log('cycle', k + 1, 'credited', a && a.secs, 's; back-step returned', b, '; lastSeen now', s.time.lastSeen === T0 ? 'T0' : s.time.lastSeen);
}
console.log('total offline seconds credited with 0 s of real absence:', credited, '=', credited / 3600, 'h; played', s.time.played.toFixed(0));
