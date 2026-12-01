/* throwaway harness for the Mechanism panel: builds a real state with I.newState + I.act, then boots the shell.
   Scenario comes from location.hash (e.g. #late). */
(function (I) {
  'use strict';
  var BN = I.BN, scen = (location.hash || '#early').slice(1);
  var s = I.newState(Date.now());
  I.S = s;
  s.dev.speed = 0;

  function ticks(x) { s.res.ticks = BN.from(x); s.tot.ticks = s.tot.ticks.max(BN.from(x)); s.tot.ticksRewind = s.tot.ticksRewind.max(BN.from(x)); }
  function gear(i, n) { return I.act(s, { k: 'gear', t: 'main', i: i, n: n }); }
  function temper(i) { return I.act(s, { k: 'temper', i: i }); }
  function glob(id, n) { s.globals[id] = n; I.dirty(s); }
  function levels(i, lvl) { s.trains.main[i].lvl = lvl; I.dirty(s); }

  var name = scen.split('-')[0];
  if (name === 'prepawl') {
    ticks(6.4);
  } else if (name === 'prepawlready') {
    ticks(15.5);
  } else {
    s.pawl = true;
    s.seen['tab:workshop'] = true;
    if (name === 'early' || name === 'sealed' || name === 'j1' || name === 'j4' || name === 'rw7' || name === 'rw10' || name === 'wide') {
      levels(0, 14); levels(1, 11); levels(2, 4);
      s.trains.main[0].teeth = BN.from(37); s.trains.main[1].teeth = BN.from(6.2);
      s.trains.main[0].mult = BN.from(3.4); s.trains.main[1].mult = BN.from(1.8);
      ticks(52000);
      glob('bell', 3); glob('oil', 1);
      s.overwind.charge = 0.43;
    }
    if (name === 'late') {
      ticks('1e60');
      for (var i = 0; i < 8; i++) { levels(i, 12 + i); }
      /* mixed tempers: Heart 3, Second 2, Third 1, Centre at cap (temper 0), Great Wheel perfected, rest low */
      s.trains.main[0].temper = 3; s.trains.main[0].lvl = 22;
      s.trains.main[1].temper = 2; s.trains.main[1].lvl = 31;
      s.trains.main[2].temper = 1; s.trains.main[2].lvl = 19;
      s.trains.main[3].temper = 0; s.trains.main[3].lvl = 25;
      s.trains.main[4].temper = 4; s.trains.main[4].lvl = 65;
      s.trains.main[5].temper = 0; s.trains.main[5].lvl = 17;
      s.trains.main[6].temper = 1; s.trains.main[6].lvl = 9;
      s.trains.main[7].temper = 0; s.trains.main[7].lvl = 3;
      for (var j = 0; j < 8; j++) { s.trains.main[j].teeth = BN.from(1234 * Math.pow(7, 7 - j)); s.trains.main[j].mult = BN.from('3.7e' + (40 - j * 4)); }
      glob('bell', 14); glob('ratchet', 6); glob('oil', 9); glob('esc', 4);
      s.overwind.charge = 1;
      s.res.cogs = BN.from(3.2e9); s.tot.cogs = BN.from(3.2e9);
      s.tot.ticksRewind = BN.from('4e8');
      s.counts.rewinds = 2;
      I.dirty(s);
    }
    if (name === 'sealed') { s.journeys.active = 'j3'; levels(3, 12); }
    if (name === 'j1') s.journeys.active = 'j1';
    if (name === 'j4') { s.journeys.active = 'j4'; s.overwind.charge = 1; }
    if (name === 'rw7') { s.tot.ticksRewind = BN.from(3.1e7); }
    if (name === 'rw10') { s.tot.ticksRewind = BN.from(2.6e10); s.res.ticks = BN.from(2.6e10); }
    if (name === 'ow') { levels(0, 14); levels(1, 11); s.overwind.active = 12.4; s.overwind.charge = 0; ticks(5000); }
    if (name === 'cap') {
      /* a gear at cap with negative temper pct, one with positive */
      levels(0, 25); levels(1, 25); levels(2, 25); ticks(1e9);
      s.trains.main[1].temper = 1; s.trains.main[1].lvl = 35;
      s.trains.main[2].temper = 4; s.trains.main[2].lvl = 65;
      s.trains.main[0].mult = BN.from(1.5);
    }
  }
  I.dirty(s);
  I.mods(s);
  if (name === 'early' || name === 'late' || name === 'cap') I.sim.advance(s, 1.5, 30);
  I.view = { train: 'main' };

  window.__scen = { s: s, name: name };
  function boot() {
    I.ui.init();
    I.render.init(document.getElementById('gears'));
    var last = performance.now();
    function frame(t) {
      var dt = t - last; last = t;
      try { I.render.draw(s, I.view, t, dt); } catch (e) { console.error('draw', e); }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    setInterval(function () { I.ui.update(I.S); }, 125);
    I.ui.update(s);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(globalThis.IDOL);
