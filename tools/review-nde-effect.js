#!/usr/bin/env node
/* review (no-dead-ends): I.econ.effect units and signs on a late-game state */
'use strict';
const I = require('./review-logic-lib.js');
const B = I.BAL, BN = I.BN;
function mk(opts) {
  opts = opts || {};
  const s = I.newState(0);
  s.pawl = true; s.built = 7; s.counts.overhauls = 30; s.counts.awakens = 2; s.counts.rewinds = 50;
  s.res.grip = BN.from(1e9); s.res.reach = BN.from(1e10); s.res.miles = BN.from(1e6);
  s.res.blueprints = BN.pow10(40); s.res.ticks = BN.pow10(200); s.res.cogs = BN.from(opts.cogs || 1e70);
  B.WORKSHOP.forEach(d => { s.workshop[d.id] = Math.min(d.max, 20); });
  if (opts.noMemory) delete s.workshop.cogmemory;
  s.trains.main.forEach(g => { g.temper = 4; g.star = 3; g.lvl = 40; });
  for (const id in s.globals) s.globals[id] = 50;
  s.tot.ticksRewind = BN.pow10(150); s.tot.ticksOverhaul = BN.pow10(150);
  I.dirty(s); return s;
}
function show(label, s, a) {
  s._pc = null;
  const e = I.econ.effect(s, a);
  const c = I.costOf(s, a);
  console.log(label.padEnd(44), (e.pct * 100).toFixed(3).padStart(10) + '%', e.unit.padEnd(26),
    'affordable:', !!(c && s.res[c.res].gte(c.amt)));
}
console.log('== Cog Memory owned (every late player has it), Cogs 1e70 ==');
let s = mk();
show('Drafting Table (Blueprints x1.25)', s, { k: 'workshop', id: 'drafting' });
show('Master Lathe (train speed)', s, { k: 'workshop', id: 'lathe' });
show('Compound Interest (Cogs x1.3)', s, { k: 'workshop', id: 'compound' });
console.log('== same, Cogs 1e61 (Drafting affordable, Lathe not) ==');
s = mk({ cogs: 1e61 });
show('Drafting Table', s, { k: 'workshop', id: 'drafting' });
show('Master Lathe', s, { k: 'workshop', id: 'lathe' });
console.log('== without Cog Memory, Cogs 1e70 ==');
s = mk({ noMemory: true });
show('Drafting Table', s, { k: 'workshop', id: 'drafting' });
show('Master Lathe', s, { k: 'workshop', id: 'lathe' });
console.log('== other controls (Cog Memory owned) ==');
s = mk();
show('Chamber of Brass', s, { k: 'chamber', i: 3 });
show('Temper (star rank) gear 0 at cap', (() => { const t = mk(); t.trains.main[0].lvl = 25 + 10 * 7 + I.mods(t).capAdd; I.dirty(t); return t; })(), { k: 'temper', i: 0 });
console.log('== Cog Memory owned, Masterworks far out of reach (add-then-spend loses the held Cogs) ==');
for (const c of [1e40, 1e50]) {
  s = mk({ cogs: c });
  show('Master Lathe (cost 1e64), Cogs ' + c, s, { k: 'workshop', id: 'lathe' });
  show('Mainspring of Stars (cost 1e68), Cogs ' + c, s, { k: 'workshop', id: 'starspring' });
}
