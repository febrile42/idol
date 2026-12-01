/* Step-size dependence of the cascade: same state, same seconds, fine steps vs offline-sized steps.
   No automation installed, so only the engine differs. */
'use strict';
const I = require('./review-logic-lib');
const B = I.BAL, BN = I.BN;
function mk() {
  const s = I.newState(0);
  s.pawl = true;
  const lv = [25, 25, 25, 20, 15, 10, 0, 0];
  s.trains.main.forEach((g, i) => { g.lvl = lv[i]; });
  s.globals = { bell: 10, ratchet: 5, oil: 8, esc: 3 };
  s.auto.gears.on = s.auto.globals.on = false;
  s.golden.next = 1e9;
  I.dirty(s);
  return s;
}
function run(secs, steps) {
  const s = mk(); s._offline = true;
  const t0 = Date.now();
  I.sim.advance(s, secs, steps);
  return { ticks: s.res.ticks.log10(), rate: I.sim.rate(s, 'main').log10(), ms: Date.now() - t0,
           m0: s.trains.main[0].mult.log10(), t0: s.trains.main[0].teeth.log10() };
}
for (const secs of [600, 3600, 8 * 3600]) {
  const fine = run(secs, Math.ceil(secs / B.STEP));
  const off = run(secs, B.OFFLINE_STEPS);
  console.log(`${secs}s  fine(dt ${B.STEP}): log10 ticks ${fine.ticks.toFixed(3)} rate ${fine.rate.toFixed(3)} heart mult ${fine.m0.toFixed(3)} teeth ${fine.t0.toFixed(3)} (${fine.ms} ms)`);
  console.log(`${' '.repeat(String(secs).length)}  offline(dt ${(secs / B.OFFLINE_STEPS).toFixed(2)}): log10 ticks ${off.ticks.toFixed(3)} rate ${off.rate.toFixed(3)} heart mult ${off.m0.toFixed(3)} teeth ${off.t0.toFixed(3)}  -> ticks x${Math.pow(10, off.ticks - fine.ticks).toFixed(2)}`);
}
