/* throwaway harness: injects a scenario state (from location.hash) through I.save.load */
(function (I) {
  'use strict';
  var BN = I.BN, scen = (location.hash || '#mid').slice(1);
  try { localStorage.clear(); } catch (e) { /* ignore */ }
  function mk() {
    var s = I.newState(Date.now());
    s.time.lastSeen = Date.now(); s.time.lastSave = Date.now();
    s.seen['tab:workshop'] = true;
    s.pawl = true;
    s.trains.main[0].lvl = 14; s.trains.main[1].lvl = 6; s.trains.main[2].lvl = 2;
    s.res.ticks = BN.from(3.2e7);
    if (scen === 'locked') {
      s.tot.ticksRewind = BN.from(2.4e7); s.tot.ticks = BN.from(2.4e7);
    } else if (scen === 'ready') {
      s.tot.ticksRewind = BN.from(4.5e12); s.tot.ticks = BN.from(4.5e12); s.res.ticks = BN.from(4.5e12);
      s.time.rewind = 210; s.time.played = 210;
    } else if (scen === 'notready') {
      s.counts.rewinds = 3; s.res.cogs = BN.from(41); s.tot.cogs = BN.from(60);
      s.tot.ticksRewind = BN.from(3.1e8); s.time.rewind = 95; s.time.played = 900;
      s.workshop = { mainspring: 3, fineoil: 2, jewels: 1 };
    } else {   // mid
      s.counts.rewinds = 5; s.counts.overhauls = 1;
      s.res.cogs = BN.from(8400); s.tot.cogs = BN.from(26000);
      s.tot.ticksRewind = BN.from(2.5e13); s.res.ticks = BN.from(2.5e13); s.tot.ticksOverhaul = BN.from(1e41);
      s.time.rewind = 340; s.time.played = 4000;
      s.workshop = { mainspring: 7, hand: 1, wound: 2, fineoil: 4, jewels: 12, finecut: 2, apprentice: 1, cogmemory: 1, compound: 3, twinbarrel: 1 };
      s.built = 4; s.res.grip = BN.from(300); s.res.reach = BN.from(1e10); s.res.blueprints = BN.from(1250);
      s.creatures = { moth: true, beetle: true };
      s.auto.rewind = { on: false, mode: 'gain', value: 5 };
      s.auto.overhaul = { on: false, mode: 'time', value: 300 };
      s.auto.gears.on = false;
    }
    return s;
  }
  I.save.load = function () { return mk(); };
  var st0 = I.save.store; I.save.store = function () { return true; }; void st0;
})(globalThis.IDOL);
