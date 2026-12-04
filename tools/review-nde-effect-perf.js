#!/usr/bin/env node
/* review (no-dead-ends): cost of I.econ.effect vs I.econ.pct over ~40 buy controls, cache cold (as at 8 Hz with
   auto-buyers bumping s._rev every pass) */
'use strict';
const I = require('./review-logic-lib.js');
const B = I.BAL, BN = I.BN;
function mk() {
  const s = I.newState(0);
  s.pawl = true; s.built = 7; s.counts.overhauls = 300; s.counts.awakens = 2; s.counts.rewinds = 50;
  s.creatures = { moth: true, beetle: true, owl: true, fox: true };
  s.res.grip = BN.from(1e9); s.res.reach = BN.from(1e10); s.res.miles = BN.from(1e6); s.res.thought = BN.pow10(30);
  s.res.blueprints = BN.pow10(40); s.res.ticks = BN.pow10(200); s.res.cogs = BN.pow10(70);
  s.res.pulse = BN.pow10(20);
  B.WORKSHOP.forEach(d => { s.workshop[d.id] = Math.min(d.max, 20); });
  s.trains.main.forEach((g, i) => { g.temper = 4; g.star = 10; g.lvl = 200; });
  for (const id in s.globals) s.globals[id] = 100;
  for (const id in B.TRAINS) s.trains[id].forEach(g => { g.lvl = 5; });
  s.tot.ticksRewind = BN.pow10(150); s.tot.ticksOverhaul = BN.pow10(150);
  s.auto.temper = { on: false };
  I.dirty(s); return s;
}
const s = mk();
const acts = [];
for (let i = 0; i < 8; i++) acts.push({ k: 'gear', t: 'main', i });
for (let i = 0; i < 8; i++) acts.push({ k: 'temper', i });
for (const id of B.GLOBAL_ORDER) acts.push({ k: 'global', id });
B.WORKSHOP.forEach(d => acts.push({ k: 'workshop', id: d.id }));
B.MASTERWORKS.forEach(d => acts.push({ k: 'workshop', id: d.id }));
for (let i = 0; i < 4; i++) acts.push({ k: 'chamber', i });
acts.push({ k: 'gear', t: 'heart', i: 0, res: true });
console.log('controls:', acts.length);
function bench(fn, label) {
  const N = 40; let t0 = process.hrtime.bigint();
  for (let r = 0; r < N; r++) { s._pc = null; I.dirty(s); for (const a of acts) fn(s, a); }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / N;
  console.log(label.padEnd(26), ms.toFixed(2), 'ms per refresh ->', (ms * 8).toFixed(0), 'ms per second at 8 Hz');
}
bench(I.econ.pct, 'pct (cold cache)');
bench(I.econ.effect, 'effect (cold cache)');
bench((s, a) => { I.econ.pct(s, a); I.econ.effect(s, a); }, 'pct + effect (cold)');
// how often is the cache actually cold at 8 Hz in live play with auto-buyers?
let colds = 0, revs = new Set();
for (let k = 0; k < 80; k++) {           // 10 s at 8 Hz, 0.125 s of sim between refreshes
  I.sim.advance(s, 0.125);
  const before = s._pc; I.econ.effect(s, acts[0]);
  if (s._pc !== before) colds++;
  revs.add(s._rev);
}
console.log('refreshes with a cold cache in 10 s @8 Hz:', colds, '/ 80');
