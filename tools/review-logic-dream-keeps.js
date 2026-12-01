/* Entering Dream d8 (noMenagerie) with Owl/Fox owned: the rules are put in force before the Awaken-style reset
   reads its mods, so keepMind / keepSpine / keepChambers vanish for the entry reset. Compare d1. */
'use strict';
const I = require('./review-logic-lib');
const BN = I.BN, B = I.BAL;
function mk() {
  const s = I.newState(0);
  s.counts.awakens = 3; s.counts.overhauls = 40; s.built = 7;
  s.creatures = { owl: true, fox: true };
  s.chambers = [5, 4, 3, 2];
  B.MIND.forEach(d => { s.mind[d.id] = true; });
  I.dirty(s); return s;
}
for (const id of ['d1', 'd8']) {
  const s = mk();
  const ok = I.act(s, { k: 'dream', id });
  console.log(id, 'start', ok, '-> mind nodes', Object.keys(s.mind).length, 'chambers', JSON.stringify(s.chambers), 'counts.overhauls', s.counts.overhauls);
  I.act(s, { k: 'leave' });
  console.log('   after leave -> mind nodes', Object.keys(s.mind).length, 'chambers', JSON.stringify(s.chambers), 'counts.overhauls', s.counts.overhauls);
}
