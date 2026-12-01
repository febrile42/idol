/* throwaway: scenario states for the Menagerie harness, chosen by location.hash */
(function (I) {
  'use strict';
  var BN = I.BN, B = I.BAL, scen = (location.hash || '#late').slice(1);
  try { localStorage.clear(); } catch (e) { /* ignore */ }
  window.__draws = function () { return I.menagerie.stats.draws; };
  function mk() {
    var s = I.newState(Date.now());
    s.pawl = true;
    s.seen['tab:workshop'] = true; s.seen['tab:automaton'] = true; s.seen['tab:menagerie'] = true;
    s.res.ticks = BN.from('1e120'); s.tot.ticks = BN.from('1e120'); s.tot.ticksRewind = BN.from('1e120'); s.tot.ticksOverhaul = BN.from('1e120'); s.tot.ticksAwaken = BN.from('1e120');
    s.trains.main[0].lvl = 20; s.trains.main[1].lvl = 12;
    s.time.lastSeen = Date.now();
    var ids = B.CREATURES.map(function (c) { return c.id; }), dids = B.DREAMS.map(function (d) { return d.id; });
    if (scen === 'locked') { s.built = 4; s.res.ticks = BN.from('1e60'); }
    if (scen === 'ready') { s.built = 7; s.res.ticks = BN.pow10(B.CAP_E); s.tot.ticksAwaken = s.res.ticks; s.tot.ticksOverhaul = s.res.ticks; s.res.sparks = BN.from(0); }
    if (scen === 'almost') { s.built = 7; s.res.ticks = BN.from('1e251'); s.tot.ticksAwaken = s.res.ticks; }
    if (scen === 'first') { s.built = 2; s.counts.awakens = 1; s.res.sparks = BN.from(3); s.tot.sparks = BN.from(3); }
    if (scen === 'late' || scen === 'dream' || scen === 'lucid' || scen === 'ready2') {
      s.counts.awakens = 4; s.res.sparks = BN.from(14); s.tot.sparks = BN.from(42); s.built = 3;
      ['moth', 'beetle', 'owl', 'fox'].forEach(function (id) { s.creatures[id] = true; });
      ['d1', 'd2', 'd3'].forEach(function (id) { s.dreams.done[id] = true; });
    }
    if (scen === 'dream') { s.dreams.active = 'd4'; s.tot.ticksAwaken = BN.from('1e140'); s.res.ticks = BN.from('1e140'); }
    if (scen === 'lucid') { dids.forEach(function (id) { s.dreams.done[id] = true; }); s.lucid = true; ids.forEach(function (id) { s.creatures[id] = true; }); s.res.sparks = BN.from(2500); s.counts.awakens = 9; }
    if (scen === 'ready2') { s.built = 7; s.res.ticks = BN.pow10(B.CAP_E); s.tot.ticksAwaken = s.res.ticks; s.lucid = false; }
    if (scen === 'journey') { s.counts.awakens = 2; s.journeys.active = 'j1'; s.res.sparks = BN.from(1); s.tot.ticksOverhaul = BN.from(1e5); s.res.ticks = BN.from(1e5); s.tot.ticks = BN.from(1e5); s.tot.ticksRewind = BN.from(1e5); s.trains.main[1].lvl = 0; }
    return s;
  }
  I.save.load = function () { return mk(); };
  I.save.store = function () { return true; };
  window.addEventListener('load', function () { setTimeout(function () { if (scen !== 'mech') I.ui.go('menagerie'); window.__go = true; }, 50); });
})(globalThis.IDOL);
