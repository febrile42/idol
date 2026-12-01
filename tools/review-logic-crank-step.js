/* Crank momentum decay is averaged linearly ((m0+m1)/2) per step; with a long step the clamp at 0
   makes the average far larger than the true integral. Offline catch-up uses steps of up to secs/OFFLINE_STEPS. */
'use strict';
const I = require('./review-logic-lib');
const B = I.BAL;
function run(secs, steps) {
  const s = I.newState(0);
  s.crank.momentum = 1; s.crank.held = false;   // e.g. saved/hidden mid-crank (sanitise keeps momentum)
  I.sim.advance(s, secs, steps);
  return s.trains.main[0].revs.toNumber();
}
console.log('Heart revs, 60 s, released crank from momentum 1:');
console.log('  1200 steps (dt 0.05):', run(60, 1200).toFixed(3));
console.log('     1 step  (dt 60)  :', run(60, 1).toFixed(3));
console.log('  8h offline, OFFLINE_STEPS (dt 24):', run(8 * 3600, B.OFFLINE_STEPS).toFixed(3), ' expected ~', (B.CRANK.speed * B.CRANK.spinDown / 2).toFixed(3));
function runHeld(secs, steps) {
  const s = I.newState(0); s.crank.momentum = 0; s.crank.held = true;
  I.sim.advance(s, secs, steps); return s.trains.main[0].revs.toNumber();
}
console.log('spin-up while held, 60 s from momentum 0:  1200 steps', runHeld(60, 1200).toFixed(3), '  8 steps (main.js fold)', runHeld(60, 8).toFixed(3), '  1 step', runHeld(60, 1).toFixed(3));
