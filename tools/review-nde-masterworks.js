#!/usr/bin/env node
/* review (no-dead-ends): Masterworks gate, buy max at huge budgets, noWorkshop, mods at huge levels */
'use strict';
const I = require('./review-logic-lib.js');
const B = I.BAL, BN = I.BN, L = I.layers;
function mk(cogsE, ms) { const s = I.newState(0); s.pawl = true; s.workshop.mainspring = ms; s.res.cogs = BN.pow10(cogsE); I.dirty(s); return s; }
let s = mk(100, 19);
console.log('mainspring 19: info', JSON.stringify(I.info(s, { k: 'workshop', id: 'drafting' })), 'act', I.act(s, { k: 'workshop', id: 'drafting' }));
for (const e of [61, 100, 308, 1000, 1e5]) {
  s = mk(e, 20);
  const before = s.res.cogs;
  const n = I.act(s, { k: 'workshop', id: 'drafting', n: 'max' });
  const nextCost = L.workshopCost(s, 'drafting');
  console.log(`cogs 1e${e}: bought ${n}, left 1e${s.res.cogs.m ? s.res.cogs.log10().toFixed(2) : '-inf'} (neg? ${s.res.cogs.m < 0}), next cost > left? ${nextCost.gt(s.res.cogs)}, M.blueprints 1e${I.mods(s).blueprints.log10().toFixed(1)}`);
}
s = mk(200, 40); s.dreams.active = 'd4'; I.dirty(s);
console.log('Dream of Fog (noWorkshop): info', JSON.stringify(I.info(s, { k: 'workshop', id: 'starspring' })));
s = mk(200, 40); s.workshop.starspring = 5; I.dirty(s); const t1 = I.mods(s).tick.log10();
s.dreams.active = 'd4'; I.dirty(s); console.log('starspring 5 tick mod: normal 1e' + t1.toFixed(3), 'noWorkshop 1e' + I.mods(s).tick.log10().toFixed(3));
