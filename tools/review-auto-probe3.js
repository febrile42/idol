/* review-auto-probe3: control runs for probe2. node tools/review-auto-probe3.js */
'use strict';
const I = require('./review-logic-lib.js');
const BN = I.BN, L = I.layers;
function line(tag, v) { console.log(tag.padEnd(46), typeof v === 'string' ? v : JSON.stringify(v)); }
for (const heartOn of [true, false]) {
  const s = I.newState(0); s.built = 6; s.counts.overhauls = 4; I.dirty(s);
  s.auto.gearOn[0] = heartOn; s.res.ticks = BN.from(1e40);
  for (let k = 0; k < 20; k++) L.autoStep(s, 0.05);
  line('C vertebra4 heartOn=' + heartOn + ' lvls', s.trains.main.map(g => g.lvl));
  line('  manual can gear1', I.can(s, { k: 'gear', t: 'main', i: 1, n: 1 }));
}
for (const bellOn of [false, true]) {
  const s = I.newState(0);
  s.autoOwn.gears[0] = true; s.autoOwn.globals.bell = true; s.auto.globalOn.bell = bellOn;
  s.res.ticks = BN.from(1e20); s.time.lastSeen = 1;
  const r = I.save.offline(s, 3600 * 1000);
  line('D offline 1h bellOn=' + bellOn + ': heart lvl / bell', [s.trains.main[0].lvl, s.globals.bell, !!r]);
}
