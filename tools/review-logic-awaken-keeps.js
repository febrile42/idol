/* Awaken (and Dream start) apply startGears/startTicks/startCogs from mods computed BEFORE the reset,
   although the same reset removes their sources (Spine: built=0, counts.overhauls=0; Workshop wiped). */
'use strict';
const I = require('./review-logic-lib');
const BN = I.BN, B = I.BAL;
const s = I.newState(0);
s.built = 7;                       // whole body incl. Spine
s.counts.overhauls = 60;           // Vertebrae up to at:60 (startGears 8, startCogs 1e6)
s.workshop.wound = 6;              // startTicks 1e13
s.res.ticks = BN.pow10(B.CAP_E); s.tot.ticksAwaken = s.res.ticks;
I.dirty(s);
console.log('canAwaken', I.layers.canAwaken(s));
I.act(s, { k: 'awaken' });
const M = (I.dirty(s), I.mods(s));
console.log('after Awaken: built', s.built, 'overhauls', s.counts.overhauls, 'workshop', JSON.stringify(s.workshop));
console.log('  mods now: startGears', M.startGears, 'startTicks', M.startTicks, 'startCogs', M.startCogs);
console.log('  main lvls', s.trains.main.map(g => g.lvl).join(','), ' ticks', s.res.ticks.toString(), ' cogs', s.res.cogs.toString());
/* same with an ordinary Overhaul: the Workshop that granted startTicks is wiped, yet the run starts with its Ticks */
const o = I.newState(0);
o.workshop.wound = 6; o.tot.ticksOverhaul = BN.pow10(41); o.tot.ticksRewind = BN.pow10(41); I.dirty(o);
I.act(o, { k: 'overhaul' });
console.log('after Overhaul: workshop', JSON.stringify(o.workshop), 'ticks', o.res.ticks.toString(), 'mods.startTicks now', (I.dirty(o), I.mods(o)).startTicks);
