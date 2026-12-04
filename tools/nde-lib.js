/* no-dead-ends UI harness helpers (dev only, never shipped). Builds crafted late-game states inside the built file. */
'use strict';
const path = require('path');
const lib = require('./integ-lib.js');
const SHOTS = path.join(__dirname, 'shots');
const VPS = [{ width: 360, height: 640 }, { width: 390, height: 844 }];

/* run in the page: shape the live state. opts: heart (bool), stars [..8], lvlAtCap [..8 bool], mainspring, cogs (log10) */
function setupFn(o) {
  const I = window.IDOL, s = I.S, BN = I.BN, B = I.BAL;
  s.pawl = true;
  s.auto.temper.on = false;
  s.built = o.built != null ? o.built : (o.heart ? 5 : 0);
  s.counts.rewinds = 6; s.counts.overhauls = 4; s.counts.awakens = 1;
  s.tot.cogs = BN.from('1e40'); s.tot.blueprints = BN.from('1e12');
  s.res.cogs = BN.pow10(o.cogsLog != null ? o.cogsLog : 40);
  s.res.blueprints = BN.pow10(12);
  s.res.ticks = BN.pow10(40);
  s.tot.ticks = BN.pow10(60);
  s.tot.ticksRewind = BN.pow10(40); s.tot.ticksOverhaul = BN.pow10(35); s.tot.ticksAwaken = BN.pow10(35);
  s.workshop.mainspring = o.mainspring != null ? o.mainspring : 40;
  s.res.grip = BN.pow10(o.grip != null ? o.grip : 4); s.res.reach = BN.pow10(o.reach != null ? o.reach : 5); s.res.miles = BN.pow10(o.miles != null ? o.miles : 6);
  if (o.stars) {
    for (let i = 0; i < 8; i++) {
      const g = s.trains.main[i];
      if (o.stars[i] == null) continue;
      if (o.stars[i] < 0) { g.temper = o.temper ? o.temper[i] : 0; g.star = 0; g.lvl = 40; continue; }
      g.temper = B.MAX_TEMPER; g.star = o.stars[i];
      g.lvl = 1;
      g.teeth = BN.from(30);
      const cap = I.sim.cap(s, i);
      g.lvl = o.atCap && o.atCap[i] ? cap : Math.max(6, cap - 9);
    }
  }
  I.dirty(s);
  return true;
}
module.exports = { lib, SHOTS, VPS, setupFn, path };
