#!/usr/bin/env node
/* review (no-dead-ends): star ranks under costPow (d6) and gearLimit (j3); Fox keep across Dream entry */
'use strict';
const I = require('./review-logic-lib.js');
const B = I.BAL, BN = I.BN;
function mk(ch, star) {
  const s = I.newState(0); s.pawl = true; s.built = 1;
  s.trains.main.forEach(g => { g.temper = 4; g.star = star; g.lvl = 5; });
  if (ch) { const [k, id] = ch; s[k].active = id; }
  s.auto.temper = { on: false }; I.dirty(s); return s;
}
const c = (s) => I.costOf(s, { k: 'gear', t: 'main', i: 0, n: 1 }).amt;
console.log('d6 costPow: star1/star0 level-5 cost', c(mk(['dreams', 'd6'], 1)).div(c(mk(['dreams', 'd6'], 0))).toNumber(), 'want', B.STAR_COST_MUL ** 2);
const s = mk(['journeys', 'j3'], 0); const g = s.trains.main[6]; g.lvl = I.sim.cap(s, 6); I.dirty(s);
console.log('j3 gearLimit 4: gear 6 usable', I.sim.usable(s, 'main', 6), 'temper info', JSON.stringify(I.info(s, { k: 'temper', i: 6 })));
// Fox carries the Workshop into a Dream (awaken-tier reset)
const t = I.newState(0); t.pawl = true; t.built = B.PARTS.length; t.counts.overhauls = 40; t.counts.awakens = 3;
t.creatures.fox = true; t.workshop.mainspring = 40; t.workshop.starspring = 3; I.dirty(t);
console.log('dream d1 start', I.act(t, { k: 'dream', id: 'd1' }), 'reason', I.challenge ? I.challenge.reason(t, 'dream', 'd1') : '', 'workshop', JSON.stringify(t.workshop));
