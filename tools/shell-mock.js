/* throwaway harness mock: fills only what other lanes have not delivered yet (layers, panels) and injects a scenario
   state through I.save.load. Scenario from location.hash. */
(function (I) {
  'use strict';
  var BN = I.BN, orig = I.newState, scen = (location.hash || '#mid').slice(1);
  try { localStorage.clear(); } catch (e) { /* ignore */ }
  function mk() {
    var s = orig(Date.now());
    if (scen !== 'fresh') {
      s.pawl = true;
      s.res.ticks = BN.from(48200000); s.tot.ticks = BN.from(9e9); s.tot.ticksRewind = BN.from(2.4e7);
      s.trains.main[0].lvl = 14; s.trains.main[1].lvl = 6; s.trains.main[2].lvl = 2;
      s.trains.main[0].teeth = BN.from(40);
      s.res.cogs = BN.from(137); s.tot.cogs = BN.from(137);
      s.overwind.charge = 1;
      s.seen['tab:workshop'] = true;
    } else { s.res.ticks = BN.from(3.75); }
    if (scen === 'late' || scen === 'worst') {
      s.seen['tab:automaton'] = true;
      s.res.cogs = BN.from(3.2e9); s.tot.cogs = BN.from(3.2e9);
      s.res.blueprints = BN.from(412); s.tot.blueprints = BN.from(412);
      s.res.sparks = BN.from(7); s.tot.sparks = BN.from(7);
      s.res.ticks = BN.from('7.34e154');
      s.counts.rewinds = 5; s.counts.overhauls = 3; s.built = 2;
      s.buffs = [{ id: 'frenzy', t: 21.4 }, { id: 'surge', t: 3.2 }];
      if (scen === 'worst') s.buffs.push({ id: 'goldteeth', t: 17 });
      s.warp.on = true; s.res.steam = BN.from(412);
    }
    if (scen === 'chal' || scen === 'worst') s.journeys.active = 'j1';
    if (scen === 'away') s.time.lastSeen = Date.now() - 12 * 3600 * 1000;
    return s;
  }
  if (I.save) {
    var load0 = I.save.load;
    I.save.load = function () { return mk(); };
    I.save.store = I.save.store;   // real store writes to localStorage; fine
    void load0;
  }
  if (scen === 'fresh') I.save.load = function () { return null; };
  I.newState = function (n) { return scen === 'fresh' ? mk() : orig(n); };
  if (!I.layers) I.layers = { canRewind: function () { return true; }, canOverhaul: function () { return false; }, canAwaken: function () { return false; } };
  if (!I.challenge) {
    I.challenge = { active: function () { return scen === 'chal' || scen === 'worst' ? { kind: 'journey', def: I.BAL.JOURNEYS[0] } : null; }, progress: function () { return 0.43; } };
  }
  var P = I.ui.panels;
  if (!P.mech) P.mech = {
    mount: function (el) {
      var self = this;
      self.btns = [];
      var c = document.createElement('div'); c.className = 'card';
      c.innerHTML = '<div class="card-title">Gears</div>';
      var row = document.createElement('div'); row.className = 'row'; row.style.marginBottom = '10px';
      row.appendChild(I.ui.buyModeToggle());
      c.appendChild(row);
      var col = document.createElement('div'); col.className = 'col';
      function add(o) { var b = I.ui.buyButton(o); self.btns.push(b); col.appendChild(b); }
      add({ title: 'Ratchet Pawl', desc: function () { return 'Lets the mainspring hold its tension'; }, action: function () { return { k: 'pawl' }; }, showPct: true });
      add({ title: 'Heart Gear', desc: function () { return 'Turns the whole mechanism'; }, action: function () { return { k: 'gear', t: 'main', i: 0 }; }, showPct: true });
      add({ title: 'Second Wheel', desc: function () { return 'Each revolution feeds teeth to the Heart Gear'; }, action: function () { return { k: 'gear', t: 'main', i: 1 }; }, showPct: true });
      add({ title: 'Great Wheel', desc: function () { return 'Not yet reachable'; }, action: function () { return { k: 'gear', t: 'main', i: 4 }; }, showPct: true });
      add({ title: 'Bell Cam', desc: function () { return 'Bonus Ticks struck on every Heart revolution'; }, action: function () { return { k: 'global', id: 'bell' }; }, showPct: true });
      add({ title: 'Escapement', desc: function () { return 'A bigger payout from each revolution'; }, action: function () { return { k: 'global', id: 'esc' }; }, showPct: true });
      c.appendChild(col);
      el.appendChild(c);
      var c2 = document.createElement('div'); c2.className = 'card';
      c2.innerHTML = '<div class="card-title">More</div><p class="muted">Scroll content to test the panel.</p>' + new Array(8).join('<p class="dim small">Filler line to make the panel scroll.</p>');
      el.appendChild(c2);
    },
    update: function (s) { for (var i = 0; i < this.btns.length; i++) this.btns[i].update(s); }
  };
})(globalThis.IDOL);
