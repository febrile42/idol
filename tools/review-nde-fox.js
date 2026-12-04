#!/usr/bin/env node
/* review (no-dead-ends): does the Fox's keepWorkshopAw survive the next Awakening's first Overhaul? */
'use strict';
const I = require('./review-logic-lib.js');
const BN = I.BN, B = I.BAL, L = I.layers;

function lateGame(withOwl) {
  const s = I.newState(0);
  s.pawl = true; s.counts.rewinds = 50;
  s.built = B.PARTS.length;
  s.counts.overhauls = 2000;                 // every Vertebra (incl. "Overhaul keeps the Workshop")
  s.creatures.fox = true;
  if (withOwl) s.creatures.owl = true;
  B.WORKSHOP.forEach(d => { s.workshop[d.id] = d.max; });
  s.workshop.drafting = 5; s.workshop.lathe = 4; s.workshop.starspring = 3;
  s.autoOwn.gears[0] = true;
  s.res.ticks = BN.pow10(B.CAP_E);
  s.tot.ticksAwaken = BN.pow10(B.CAP_E);
  I.dirty(s);
  return s;
}
for (const owl of [false, true]) {
  const s = lateGame(owl);
  console.log(`--- Fox${owl ? ' + Owl' : ''} ---`);
  console.log('canAwaken', L.canAwaken(s), 'keepWorkshopAw', I.mods(s).keepWorkshopAw);
  I.act(s, { k: 'awaken' });
  console.log('after Awaken: built', s.built, 'overhauls', s.counts.overhauls,
    'mainspring', s.workshop.mainspring, 'starspring', s.workshop.starspring, 'autoOwn gear0', !!s.autoOwn.gears[0]);
  // earn the first Overhaul of the new Awakening
  s.tot.ticksOverhaul = BN.pow10(B.OVERHAUL_AT_E + 1); I.dirty(s);
  const M = I.mods(s);
  console.log('at 1st Overhaul: keepWorkshop', M.keepWorkshop, '(Vertebrae need built >= 6; built =', s.built + ')');
  I.act(s, { k: 'overhaul' });
  console.log('after 1st Overhaul: mainspring', s.workshop.mainspring, 'starspring', s.workshop.starspring,
    'autoOwn gear0', !!s.autoOwn.gears[0]);
}
