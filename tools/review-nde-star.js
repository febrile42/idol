#!/usr/bin/env node
/* review (no-dead-ends): star ranks — gate, formula, resets, keepTemper, save round-trip / migration */
'use strict';
const I = require('./review-logic-lib.js');
const B = I.BAL, BN = I.BN, L = I.layers;
function line(...a) { console.log(...a); }
function mk(built) {
  const s = I.newState(0);
  s.pawl = true; s.built = built; s.counts.rewinds = 5;
  s.trains.main.forEach(g => { g.temper = 4; g.lvl = 0; });
  s.trains.main[0].lvl = B.BASE_CAP + 4 * B.TEMPER_CAP_ADD + I.mods(s).capAdd;
  s.auto.temper = { on: false };
  I.dirty(s); return s;
}
let s = mk(0);
line('before Heart: info', JSON.stringify(I.info(s, { k: 'temper', i: 0 })), 'act ->', I.act(s, { k: 'temper', i: 0 }), 'star', s.trains.main[0].star);
s = mk(1);
const g = s.trains.main[0];
const c0 = I.costOf(s, { k: 'gear', t: 'main', i: 0, n: 1 });
const gain0 = I.sim.gain(s, 'main', 0);
let ev = null; const off = I.on('temper', d => { ev = d; });
line('Heart built: act ->', I.act(s, { k: 'temper', i: 0 }), 'lvl', g.lvl, 'temper', g.temper, 'star', g.star, 'event', JSON.stringify(ev));
off();
line('cap now', I.sim.cap ? I.sim.cap(s, 0) : '(n/a)', 'expected', B.BASE_CAP + B.TEMPER_CAP_ADD * 5 + I.mods(s).capAdd);
// cost per level at same lvl: compare level 5 cost before vs after
const s2 = mk(1); s2.trains.main[0].lvl = 5; I.dirty(s2);
const cA = I.costOf(s2, { k: 'gear', t: 'main', i: 0, n: 1 }).amt;
const cB = I.costOf(s, { k: 'gear', t: 'main', i: 0, n: 1 }).amt;
line('level-5 cost ratio star1/star0', cB.div(cA).toNumber(), 'want', B.STAR_COST_MUL);
line('gain ratio star1/star0', I.sim.gain(s, 'main', 0).div(gain0).toNumber(), 'want', B.STAR_GAIN);
// rewind with / without keepTemper
s.tot.ticksRewind = BN.pow10(20); s.counts.overhauls = 0; I.dirty(s);
I.act(s, { k: 'rewind' });
line('after Rewind (no keepTemper): temper', g.temper, 'star', g.star);
// save round trip and migration
s = mk(1); I.act(s, { k: 'temper', i: 0 }); I.act(s, { k: 'temper', i: 0 }) ;
s.trains.main[0].lvl = 300; I.act(s, { k: 'temper', i: 0 });
s.workshop.mainspring = 20; s.workshop.drafting = 7;
const txt = I.save.serialize ? I.save.serialize(s) : JSON.stringify(s);
const back = I.save.deserialize ? I.save.deserialize(txt) : null;
line('save keys', Object.keys(I.save).join(','));
if (back) line('round trip: star', back.trains.main[0].star, 'drafting', back.workshop.drafting);
{
  const t = mk(1); I.act(t, { k: 'temper', i: 0 }); t.trains.main[0].lvl = 75; I.act(t, { k: 'temper', i: 0 });
  t.workshop.mainspring = 20; t.workshop.drafting = 7; t.workshop.starspring = 3;
  const b2 = I.save.parse(I.save.serialize(t));
  line('round trip: star', b2.trains.main[0].star, 'drafting', b2.workshop.drafting, 'starspring', b2.workshop.starspring);
  const o = JSON.parse(I.save.serialize(t));
  o.trains.main.forEach(g => delete g.star); Object.values(o.trains).forEach(tr => tr.forEach(g => delete g.star));
  delete o.workshop.drafting; delete o.workshop.starspring;
  const b3 = I.save.parse(JSON.stringify(o));
  line('old save (no star): star', JSON.stringify(b3.trains.main.map(g => g.star)), 'heart train star', b3.trains.heart[0].star,
       'rate finite', isFinite(I.sim.rate(b3, 'main').log10()));
  // keepTemper (Vertebra 30) via Rewind keeps star
  const k = mk(7); k.counts.overhauls = 1000; I.dirty(k);
  I.act(k, { k: 'temper', i: 0 }); k.tot.ticksRewind = BN.pow10(20); I.dirty(k);
  line('keepTemper?', I.mods(k).keepTemper, 'Rewind ->', I.act(k, { k: 'rewind' }), 'star', k.trains.main[0].star, 'temper', k.trains.main[0].temper);
  k.tot.ticksOverhaul = BN.pow10(B.OVERHAUL_AT_E + 1); I.dirty(k);
  I.act(k, { k: 'overhaul' }); line('after Overhaul: star', k.trains.main[0].star, 'temper', k.trains.main[0].temper);
}
