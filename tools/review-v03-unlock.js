/* review v0.3 A: keepTemper Rewind lowers the unlock gate to level 1 in a NEW run; the locked text still says level 10 */
'use strict';
const I = require('./review-logic-lib.js'); const B = I.BAL, BN = I.BN;
const VERT = B.VERTEBRAE.find(v => v.desc === 'Rewind keeps Tempered metal').at;
const SPINE = B.PARTS.findIndex(p => p.id === 'spine') + 1;
const s = I.newState(0); s.pawl = true;
s.built = SPINE; s.counts.overhauls = VERT; I.dirty(s);
console.log('keepTemper', I.mods(s).keepTemper, 'keepLvl', I.mods(s).keepLvl, 'startGears', I.mods(s).startGears);
const g = s.trains.main;
for (let i = 0; i < 8; i++) { g[i].lvl = 25; }
g[5].temper = 1;                      // gear 6 was Tempered last run
s.tot.ticksRewind = BN.from(1e12); I.dirty(s);
console.log('rewind ok', I.act(s, { k: 'rewind' }));
console.log('after Rewind: levels', g.map(x => x.lvl).join(','), 'temper[5]', g[5].temper);
console.log('gear 6 (idx5) unlocked?', I.sim.unlocked(s, 'main', 5), ' gear idx6 unlocked?', I.sim.unlocked(s, 'main', 6));
console.log('idx6 locked text:', JSON.stringify(I.info(s, { k: 'gear', t: 'main', i: 6, n: 1 }).locked));
// open gear idx5 by levelling idx4 to 10, then buy idx5 to level 1
g[4].lvl = 10; s.res.ticks = BN.from('1e300'); I.dirty(s);
console.log('buy idx5 x1', I.act(s, { k: 'gear', t: 'main', i: 5, n: 1 }), 'idx5 lvl', g[5].lvl);
console.log('idx6 unlocked with idx5 at level', g[5].lvl, '->', I.sim.unlocked(s, 'main', 6), ' locked text', JSON.stringify(I.info(s, { k: 'gear', t: 'main', i: 6, n: 1 }).locked));
