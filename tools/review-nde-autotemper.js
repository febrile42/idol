#!/usr/bin/env node
/* review (no-dead-ends): auto-Temper with star ranks — live and offline, tempers per gear, cost, outcome vs off */
'use strict';
const I = require('./review-logic-lib.js');
const B = I.BAL, BN = I.BN;
function mk(temperOn) {
  const s = I.newState(0);
  s.pawl = true; s.built = 4; s.counts.overhauls = 30; s.counts.rewinds = 50;
  s.res.reach = BN.from(1e5); s.res.grip = BN.from(1e6);
  B.WORKSHOP.forEach(d => { s.workshop[d.id] = d.max; });
  s.trains.main.forEach(g => { g.temper = 4; g.lvl = 60; });
  for (const id in s.globals) s.globals[id] = 30;
  s.res.ticks = BN.pow10(60);
  s.autoOwn.gears = s.autoOwn.gears.map(() => true);
  for (const k in s.autoOwn.globals) s.autoOwn.globals[k] = true;
  s.auto.temper = { on: temperOn };
  s.auto.rewind = { on: false, mode: 'gain', value: 2 }; s.auto.overhaul = { on: false, mode: 'gain', value: 2 };
  s.golden.next = 1e9;
  I.dirty(s); return s;
}
for (const on of [true, false]) {
  const s = mk(on);
  const per = new Array(8).fill(0);
  const off = I.on('temper', d => { per[d.i]++; });
  const t0 = process.hrtime.bigint();
  I.sim.advance(s, 600);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  off();
  console.log(`auto-Temper ${on ? 'ON ' : 'OFF'}: 600 s live in ${ms.toFixed(0)} ms; tempers/gear ${JSON.stringify(per)}; stars ${JSON.stringify(s.trains.main.map(g => g.star))}`);
  console.log('   levels', JSON.stringify(s.trains.main.map(g => g.lvl)), 'globals', JSON.stringify(s.globals), 'log10 Ticks/s', I.sim.rate(s, 'main').log10().toFixed(2), 'log10 ticks', s.res.ticks.log10().toFixed(2));
}
{
  const s = mk(true); s.time.lastSeen = 1;
  const t0 = process.hrtime.bigint();
  const sum = I.save.offline(s, 1 + 8 * 3600 * 1000);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log('offline 8 h with auto-Temper:', ms.toFixed(0), 'ms; secs', sum && sum.secs, 'stars', JSON.stringify(s.trains.main.map(g => g.star)), 'log10 Ticks/s', I.sim.rate(s, 'main').log10().toFixed(2));
}
