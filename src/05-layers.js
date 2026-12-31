/* idol — prestige layers: Rewind / Overhaul / Awaken resets and gains, the Workshop, and the automation hook.
   DOM-free, deterministic (no clocks, no Math.random). See CONTRACT sections 6 ("Layers API", "Reset rules",
   "Automation hook"). Exports I.layers. Registers the actions rewind, overhaul, awaken, workshop, autobuy, setAuto. */
(function (I) {
  'use strict';
  var BN = I.BN;
  var B = I.BAL;
  var ZERO = BN.ZERO, ONE = BN.ONE;

  var EPS = 1e-12;                       // guards floor() against float noise at exact powers
  var AWAKEN_TOL = 1e-6;                 // Ticks clamp at 10^CAP_E, so compare in log space with a hair of slack
  var MIN_RUN = 0.5;                     // auto-Rewind / auto-Overhaul never fire in the first 0.5 s of a run
  var MAX_PASSES = 20;                   // automation passes per step when a step is longer than the interval
  var SPINE_BUILT = 0;                   // `built` count at which the Spine exists (PARTS index + 1)
  B.PARTS.forEach(function (p, k) { if (p.id === 'spine') SPINE_BUILT = k + 1; });

  var L = I.layers = I.layers || {};

  /* ====================================================================== */
  /* small helpers                                                          */
  /* ====================================================================== */

  function fmtSafe(x) {
    try { if (I.fmt) return I.fmt(x, { notation: 'suffix' }); } catch (e) { /* fall through */ }
    return BN.from(x).log10() < 6 ? String(BN.from(x).toNumber()) : BN.from(x).toJSON();
  }
  function num(x, dflt) { x = +x; return x === x ? x : dflt; }
  /* player-facing numbers follow the player's notation (I.fmt reads settings); times use I.fmtTime. Both fall back when the
     format module is not loaded (the DOM-free tests load 05 alone). */
  function fmtP(x, o) {
    try { if (I.fmt) return I.fmt(x, o); } catch (e) { /* fall through */ }
    return fmtSafe(x);
  }
  function fmtT(secs) {
    try { if (I.fmtTime) return I.fmtTime(secs); } catch (e) { /* fall through */ }
    return Math.round(secs) + 's';
  }
  function log10of(x) { return x.m === 0 ? 0 : x.log10(); }
  function clamp01(x) { return x !== x ? 0 : (x < 0 ? 0 : (x > 1 ? 1 : x)); }
  /* BN arithmetic carries float noise in the mantissa (87 - 27 = 59.99999999999999); currencies that are whole
     numbers by design are snapped back to the integer when they are small enough for that to be exact */
  function snap(x) {
    if (x.m === 0 || x.e >= 15) return x;
    var n = x.toNumber(), r = Math.round(n);
    return Math.abs(n - r) <= 1e-9 * Math.max(1, n) ? BN.from(r) : x;
  }
  function rewindFloor() { return BN.from(B.REWIND_AT); }
  function overhaulFloor() { return BN.pow10(B.OVERHAUL_AT_E); }

  /* ====================================================================== */
  /* gains and availability                                                 */
  /* ====================================================================== */

  /* Cogs = floor( sqrt(ticks earned this Rewind / REWIND_AT) * M.cogs ) */
  L.cogGain = function (s) {
    var T = s.tot.ticksRewind;
    if (T.lt(rewindFloor())) return ZERO;
    return T.div(B.REWIND_AT).sqrt().mul(I.mods(s).cogs).floor();
  };

  /* Blueprints = floor( 10^((log10(T) - OVERHAUL_AT_E) / BP_DIV) * M.blueprints ), T earned this Overhaul */
  L.bpGain = function (s) {
    var T = s.tot.ticksOverhaul;
    if (T.lt(overhaulFloor())) return ZERO;
    var x = (T.log10() - B.OVERHAUL_AT_E) / B.BP_DIV;
    return BN.pow10(x).mul(I.mods(s).blueprints).mul(1 + EPS).floor();
  };

  /* Sparks = floor( M.sparks * (lucid ? 10^((log10(T) - 308) / SPARK_DIV) : 1) ), T earned this Awaken */
  L.sparkGain = function (s) {
    return L.canAwaken(s) ? L.sparksAt(s, s.tot.ticksAwaken.log10()) : ZERO;
  };
  /* the same for an Awakening that earned 10^e Ticks */
  L.sparksAt = function (s, e) {
    var m = I.mods(s).sparks;
    if (s.lucid) m = m.mul(BN.pow10((e - Math.floor(B.CAP_E)) / B.SPARK_DIV));
    return m.mul(1 + EPS).floor();
  };

  /* a Peal is left by ringing out, never by Awakening: that would wipe its score unread */
  function pealOn(s) { return !!(s.lucid && s.tower && s.tower.peal.active); }
  /* nor is a Dream once Lucid: a deeper one's goal can lie past the limit, and an Awaken there would wipe the climb toward it */
  function dreamOn(s) { return !!(s.lucid && s.dreams.active); }
  L.canRewind = function (s) { return s.tot.ticksRewind.gte(rewindFloor()); };
  L.canOverhaul = function (s) { return s.tot.ticksOverhaul.gte(overhaulFloor()); };
  L.canAwaken = function (s) {
    return s.built >= B.PARTS.length && s.res.ticks.log10() >= B.CAP_E - AWAKEN_TOL && !pealOn(s) && !dreamOn(s);
  };

  /* ====================================================================== */
  /* resets                                                                 */
  /* ====================================================================== */

  function zeroGear(g, lvl, temper, star) {
    g.lvl = lvl; g.teeth = ZERO; g.mult = ONE; g.revs = ZERO; g.temper = temper; g.star = star | 0; g.tr = 0;   // phase is kept: the picture does not snap
  }

  /* Rewind-style reset of the main train, globals, crank/overwind. `keeps` applies the Rewind keeps (M.keepLvl etc.);
     startGears always applies. M is the modifier set in force when the reset was triggered. */
  function resetMainTrain(s, M, keeps) {
    var gears = s.trains.main, i, g, temper, star, lvl, cap;
    for (i = 0; i < gears.length; i++) {
      g = gears[i];
      temper = (keeps && M.keepTemper) ? g.temper : 0;
      star = (keeps && M.keepTemper) ? (g.star | 0) : 0;                   // star ranks are Temper: they reset and keep with it
      lvl = (keeps && M.keepLvl > 0) ? Math.min(g.lvl, M.keepLvl) : 0;
      cap = B.BASE_CAP + B.TEMPER_CAP_ADD * (temper + star) + M.capAdd;
      if (lvl > cap) lvl = cap;
      if (i < M.startGears && lvl < B.UNLOCK_LVL) lvl = B.UNLOCK_LVL;
      if (i === 0 && lvl < 1) lvl = 1;
      zeroGear(g, lvl, temper, star);
    }
    if (!(keeps && M.keepGlobals)) {
      for (var id in s.globals) s.globals[id] = 0;
    }
    if (s.overwind.active > 0) I.emit('overwind', { on: false });
    s.overwind.charge = 0; s.overwind.hold = 0; s.overwind.active = 0;
    if (!s.pawl) s.crank.momentum = 0;
    s.res.ticks = BN.from(M.startTicks);
  }

  function resetBodyTrains(s) {
    for (var id in B.TRAINS) {
      var gears = s.trains[id];
      for (var i = 0; i < gears.length; i++) zeroGear(gears[i], 0, 0, 0);
    }
  }

  function markSeen(s, tier) {
    if (!s.seen) s.seen = {};
    s.seen['unlock:' + tier] = true;
  }

  /* the modifier set without any Journey, Dream or Peal rules (for the keep flags) */
  function keepMods(s, M) {
    var j = s.journeys.active, d = s.dreams.active, p = pealOn(s) ? s.tower.peal.active : null;
    if (!j && !d && !p) return M;
    var K;
    s.journeys.active = null; s.dreams.active = null;
    if (p) s.tower.peal.active = null;
    try { I.dirty(s); K = I.mods(s); } finally { s.journeys.active = j; s.dreams.active = d; if (p) s.tower.peal.active = p; I.dirty(s); }
    return K;
  }

  /* Perform a reset unconditionally (callers check availability). opts.noGain: challenge start/exit — the same
     wipe, but no gain, no counts, no records. Returns the gain (a BN). */
  L.reset = function (s, tier, opts) {
    var noGain = !!(opts && opts.noGain);
    if (tier !== 'rewind' && tier !== 'overhaul' && tier !== 'awaken') return false;
    var M0 = I.mods(s);                              // what was in force when the player pulled the lever
    /* Keeps (Owl, Fox, Vertebrae) come from what the player owns, never from a challenge's rules: starting the
       Dream of Waking (noMenagerie) must not let its own reset wipe the Mind, Chambers and Vertebrae for good. */
    var K = keepMods(s, M0);
    var M = {
      keepTemper: K.keepTemper, keepLvl: K.keepLvl, keepGlobals: K.keepGlobals,
      keepWorkshop: K.keepWorkshop, keepWorkshopAw: K.keepWorkshopAw, keepChambers: K.keepChambers, keepMind: K.keepMind, keepSpine: K.keepSpine,
      capAdd: M0.capAdd, startGears: M0.startGears, startTicks: M0.startTicks, startCogs: M0.startCogs
    };
    if (tier === 'awaken') {
      /* Awaken wipes the Workshop (unless the Fox keeps it) and (without the Owl) the Vertebrae: what they gave cannot seed the new run */
      if (!K.keepWorkshopAw) M.startTicks = 0;
      if (!K.keepSpine) { M.startGears = 0; M.startCogs = 0; }
    }
    var T = s.time, C = s.counts, St = s.stats, swing = null;
    var gain = noGain ? ZERO : (tier === 'rewind' ? L.cogGain(s) : tier === 'overhaul' ? L.bpGain(s) : L.sparkGain(s));
    var elapsed = tier === 'rewind' ? T.rewind : tier === 'overhaul' ? T.overhaul : T.awaken;
    var prevOverhauls = C.overhauls;
    var prevSpineE = s.tot.blueprintsAw ? s.tot.blueprintsAw.l1p() : 0;
    /* the Ticks record of this Awakening is read before the wipe: an offline step can reset inside one step, so the 1 Hz sampler alone would miss it */
    var tkE = log10of(s.res.ticks);
    if (tkE > St.awBestE) St.awBestE = tkE;
    /* a real Awaken is one swing of the Clocktower's pendulum. A direct call, not an event: offline automation runs with events muted */
    if (tier === 'awaken' && !noGain && I.tower) swing = I.tower.swing(s);
    if (tier !== 'rewind') St.bpPeak = 0;               // a new Overhaul run: its best Blueprints/min starts over (paceStep also notices the clock restarting)

    /* every tier: the main train goes back to the start */
    resetMainTrain(s, M, tier === 'rewind');
    s.tot.ticksRewind = ZERO; T.rewind = 0;

    if (tier !== 'rewind') {
      s.res.cogs = BN.from(M.startCogs);
      /* the Workshop (Masterworks included) and the installed auto-buyers stay or go together; the switches always stay.
         Overhaul: kept by the Vertebra (keepWorkshop) or the Fox. Awaken: kept only by the Fox (keepWorkshopAw). The Fox
         must cover Overhaul too: Awaken sets built = 0, which switches every Vertebra off, so without it the new
         Awakening's first Overhaul wiped what the Fox had just kept (Dreams included: entering one is an Awaken reset). */
      if (!(tier === 'awaken' ? M.keepWorkshopAw : (M.keepWorkshop || M.keepWorkshopAw))) { s.workshop = {}; s.autoOwn = I.newAutoOwn(); }
      s.tot.ticksOverhaul = ZERO; T.overhaul = 0;
    }
    if (tier === 'awaken') {
      s.res.blueprints = ZERO; s._bpAw = null;
      s.built = 0;
      resetBodyTrains(s);
      s.res.pulse = ZERO; s.res.steam = ZERO; s.res.grip = ZERO; s.res.reach = ZERO; s.res.miles = ZERO; s.res.thought = ZERO;
      if (!M.keepChambers) s.chambers = s.chambers.map(function () { return 0; });
      if (!M.keepMind) s.mind = {};
      if (!M.keepSpine) { C.overhauls = 0; s.tot.blueprintsAw = ZERO; }      // the Owl keeps what the Spine has learned
      s.warp.on = false;
      s.tot.ticksAwaken = ZERO; T.awaken = 0;
      if (s.tower) { s.tower.pend.bestE = 0; s.tower.pend.bestT = 0; }                     // the Pendulum's stall clock starts over with the climb
      if (swing) s.res.ticks = s.res.ticks.max(swing.carry);                               // the Fusee. Held Ticks only: the tot.* counters stay honest
    }

    /* bookkeeping and the payout */
    if (!noGain) {
      if (tier === 'rewind') {
        C.rewinds++;
        if (!St.fastRewind || elapsed < St.fastRewind) St.fastRewind = elapsed;
        I.sim.addRes(s, 'cogs', gain);
      } else if (tier === 'overhaul') {
        C.overhauls++;
        if (!St.fastOverhaul || elapsed < St.fastOverhaul) St.fastOverhaul = elapsed;
        I.sim.addRes(s, 'blueprints', gain);
        s._bpAw = (s._bpAw || ZERO).add(gain);                 // earned this climb, spent or not: L.ohBase. Not saved: after a load the rule fires once early
        if (gain.m !== 0) {                                   // the payout record since the last part, and the ledger the hub's pace line reads
          var ge = gain.log10();
          if (ge > St.bpBestPart) St.bpBestPart = ge;
          St.ohLog.push([T.played, ge]);
          if (St.ohLog.length > B.OH_LOG_MAX) St.ohLog.splice(0, St.ohLog.length - B.OH_LOG_MAX);
        }
      } else {
        C.awakens++;
        if (!St.fastAwaken || elapsed < St.fastAwaken) St.fastAwaken = elapsed;
        I.sim.addRes(s, 'sparks', gain);
      }
    }
    /* every Awaken-tier reset (a Dream's entry and exit too) starts a new Awakening's records; only a real Awaken ends the Dream chain */
    if (tier === 'awaken') {
      St.bpBestPart = 0; St.awBestE = 0; St.bpSpentPart = ZERO; St.ohLog = [];
      s.warp.best = 0;
      if (!noGain) s.dreams.aw = 0;
      s.dreams.at = 0;
    }
    /* the Pawl is never cleared: it is kept forever once counts.rewinds >= 1, and the first Rewind bumps that itself */
    s.res.cogs = snap(s.res.cogs); s.res.blueprints = snap(s.res.blueprints); s.res.sparks = snap(s.res.sparks);
    markSeen(s, tier);
    I.dirty(s);
    I.emit('reset', s._autoReset ? { tier: tier, gain: gain, auto: true } : { tier: tier, gain: gain });    // auto: made by the automation or the Pendulum
    if (swing) I.emit('swing', swing.ev);
    if (swing && swing.march) I.emit('march', swing.march);

    if (tier === 'overhaul' && !noGain && s.built >= SPINE_BUILT && SPINE_BUILT > 0) {
      var nowSpineE = s.tot.blueprintsAw.l1p();
      for (var k = 0; k < B.VERTEBRAE.length; k++) {
        var at = I.sim.vertE(s, k);
        if (at > prevSpineE && at <= nowSpineE) I.emit('vertebra', { n: k + 1, at: at });
      }
    }
    return gain;
  };

  /* ====================================================================== */
  /* actions: rewind / overhaul / awaken                                    */
  /* ====================================================================== */

  function lockedText(s, tier) {
    if (tier === 'rewind') return L.canRewind(s) ? null : 'Earn ' + fmtSafe(B.REWIND_AT) + ' Ticks in one run';
    if (tier === 'overhaul') return L.canOverhaul(s) ? null : 'Earn ' + fmtSafe(overhaulFloor()) + ' Ticks in one Overhaul';
    if (pealOn(s)) return 'Ring out of your Peal first';
    if (dreamOn(s)) return 'Clear or leave your Dream first';
    if (s.built < B.PARTS.length) return 'Build every part of the body first';
    return L.canAwaken(s) ? null : 'Reach the limit of Ticks (' + fmtSafe(BN.pow10(B.CAP_E)) + ')';
  }
  var CAN = { rewind: 'canRewind', overhaul: 'canOverhaul', awaken: 'canAwaken' };
  ['rewind', 'overhaul', 'awaken'].forEach(function (tier) {
    I.cans[tier] = function (s) { return L[CAN[tier]](s); };
    I.infos[tier] = function (s) {
      var ok = L[CAN[tier]](s);
      return { n: ok ? 1 : 0, max: false, locked: ok ? null : lockedText(s, tier) };
    };
    I.actions[tier] = function (s) {
      if (!L[CAN[tier]](s)) return false;
      L.reset(s, tier);
      return true;
    };
  });

  /* ====================================================================== */
  /* Workshop                                                               */
  /* ====================================================================== */

  function wsDef(id) {
    var k;
    for (k = 0; k < B.WORKSHOP.length; k++) if (B.WORKSHOP[k].id === id) return B.WORKSHOP[k];
    for (k = 0; k < B.MASTERWORKS.length; k++) if (B.MASTERWORKS[k].id === id) return B.MASTERWORKS[k];
    return null;
  }
  function isMasterwork(id) {
    for (var k = 0; k < B.MASTERWORKS.length; k++) if (B.MASTERWORKS[k].id === id) return true;
    return false;
  }
  /* the Workshop entry (BAL.WORKSHOP or BAL.MASTERWORKS) with that id, or null */
  L.workshopDef = wsDef;
  L.isMasterwork = isMasterwork;
  /* both lists, in display order: { workshop: BAL.WORKSHOP, masterworks: BAL.MASTERWORKS } */
  L.workshopLists = function () { return { workshop: B.WORKSHOP, masterworks: B.MASTERWORKS }; };
  /* the Masterworks are visible and buyable once Tempered Mainspring is at BAL.MASTERWORKS_AT or more */
  L.masterworksOpen = function (s) { return (s.workshop.mainspring || 0) >= B.MASTERWORKS_AT; };
  /* prices are whole Cogs: round away float noise (1727.9999999999998 -> 1728), never below 1 */
  function wsRound(x) {
    var v = x.e >= 15 ? x : x.mul(1 + EPS).floor();     // past 1e15 every BN is a whole number already: the nudge would only add noise (1e30 -> 1.000000000001e30)
    return v.lt(1) ? ONE : v;
  }
  function wsRaw(def, lvl) { return BN.from(def.cost).mul(def.growth === 1 ? ONE : BN.from(def.growth).pow(lvl)); }
  function wsAt(def, lvl) { return wsRound(wsRaw(def, lvl)); }
  function wsSum(def, lvl, n) {
    if (n <= 0) return ZERO;
    if (n === 1) return wsAt(def, lvl);
    var first = wsRaw(def, lvl);
    if (def.growth <= 1 + EPS) return wsRound(first.mul(n));
    return wsRound(first.mul(BN.from(def.growth).pow(n).sub(1)).div(def.growth - 1));
  }
  /* levels (<= room) that `budget` pays for starting at lvl */
  function wsAfford(def, lvl, budget, room) {
    if (!(room > 0)) return 0;
    var first = wsAt(def, lvl);
    if (budget.lt(first)) return 0;
    var n;
    if (def.growth <= 1 + EPS) n = budget.div(first).floor().toNumber();
    else n = Math.floor(budget.mul(def.growth - 1).div(first).l1p() / Math.log10(def.growth));
    if (!(n >= 1)) n = 1;
    if (n > room) n = room;
    var guard = 0;
    while (n > 1 && wsSum(def, lvl, n).gt(budget) && guard++ < 200) n--;
    guard = 0;
    while (n < room && guard++ < 6 && wsSum(def, lvl, n + 1).lte(budget)) n++;
    return n;
  }

  /* cost (Cogs) of the next level of Workshop item `id`; null for an unknown id */
  L.workshopCost = function (s, id) {
    var def = wsDef(id);
    return def ? wsAt(def, s.workshop[id] || 0) : null;
  };

  /* want: 1 (default), a count, or 'max' */
  function wsPlan(s, a) {
    var def = wsDef(a.id);
    if (!def) return { n: 0, max: false, locked: 'No such upgrade', cost: null };
    var lvl = s.workshop[def.id] || 0;
    var room = def.max - lvl;                          // Infinity for a Masterwork
    var max = room <= 0;
    var locked = null;
    if (isMasterwork(def.id) && !L.masterworksOpen(s)) locked = 'Tempered Mainspring level ' + B.MASTERWORKS_AT + ' opens the Masterworks';
    else if (I.mods(s).noWorkshop) locked = 'Sealed in this challenge';
    var want = a.n === undefined ? 1 : a.n;
    var wanted = want === 'max' ? room : (want >= 1 ? Math.min(Math.floor(want), room) : 1);
    var n = (max || locked) ? 0 : wsAfford(def, lvl, s.res.cogs, wanted);
    var cost = max ? null : (n > 0 ? wsSum(def, lvl, n) : wsAt(def, lvl));
    return { n: n, max: max, locked: locked, cost: cost, def: def, lvl: lvl };
  }
  I.infos.workshop = function (s, a) {
    var p = wsPlan(s, a);
    return { n: p.n, max: p.max, locked: p.locked };
  };
  I.costs.workshop = function (s, a) {
    var p = wsPlan(s, a);
    return p.cost ? { res: 'cogs', amt: p.cost } : null;
  };
  I.cans.workshop = function (s, a) {
    var p = wsPlan(s, a);
    return !p.locked && !p.max && p.n > 0;
  };
  I.actions.workshop = function (s, a) {
    var p = wsPlan(s, a);
    if (p.locked || p.max || p.n <= 0) return false;
    s.res.cogs = snap(s.res.cogs.sub(p.cost));
    s.workshop[p.def.id] = p.lvl + p.n;
    I.dirty(s);
    I.emit('buy', { k: 'workshop', id: p.def.id, n: p.n });
    return p.n;
  };

  /* ====================================================================== */
  /* per-item auto-buyers (bought with Cogs, installed in s.autoOwn)        */
  /* ====================================================================== */

  function gearIdx(i) { return typeof i === 'number' && i === Math.floor(i) && i >= 0 && i < B.GEARS.length; }
  function globalId(id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(B.GLOBALS, id); }
  function ownGear(s, i) { return !!(s.autoOwn && s.autoOwn.gears && s.autoOwn.gears[i]); }
  function ownGlobal(s, id) { return !!(s.autoOwn && s.autoOwn.globals && s.autoOwn.globals[id]); }

  /* is the auto-buyer of main gear `key` (kind 'gear') / global `key` (kind 'global') installed: owned, or granted
     for free by the Vertebrae (M.autoGears / M.autoGlobals; forced to 0 by noAuto like every auto flag) */
  L.autoInstalled = function (s, kind, key) {
    var M = I.mods(s);
    if (kind === 'gear') return gearIdx(key) && (ownGear(s, key) || !!M.autoGears);
    if (kind === 'global') return globalId(key) && (ownGlobal(s, key) || !!M.autoGlobals);
    return false;
  };
  /* does that auto-buyer act: installed, the player's switch on, and no noAuto rule */
  L.autoGearActive = function (s, i) {
    if (!gearIdx(i)) return false;
    var M = I.mods(s);
    return !M.noAuto && (ownGear(s, i) || !!M.autoGears) && !(s.auto && s.auto.gearOn && s.auto.gearOn[i] === false);
  };
  L.autoGlobalActive = function (s, id) {
    if (!globalId(id)) return false;
    var M = I.mods(s);
    return !M.noAuto && (ownGlobal(s, id) || !!M.autoGlobals) && !(s.auto && s.auto.globalOn && s.auto.globalOn[id] === false);
  };
  /* { n: auto-buyers fitted (owned or granted), of: how many exist } for the Workshop's "5 of 12 fitted" */
  L.autoFitted = function (s) {
    var n = 0, i, k, of = B.GEARS.length + B.GLOBAL_ORDER.length;
    for (i = 0; i < B.GEARS.length; i++) if (L.autoInstalled(s, 'gear', i)) n++;
    for (k = 0; k < B.GLOBAL_ORDER.length; k++) if (L.autoInstalled(s, 'global', B.GLOBAL_ORDER[k])) n++;
    return { n: n, of: of };
  };
  /* seconds between automation passes right now */
  L.autoInterval = function (s) { return Math.max(B.STEP, B.AUTO_INTERVAL * I.mods(s).autoInt); };

  function abPlan(s, a) {
    var M = I.mods(s), kind = a && a.kind, locked = null, cost = null, key, installed;
    if (kind === 'gear') {
      key = a.i;
      if (!gearIdx(key)) return { ok: false, max: false, locked: 'No such gear', cost: null };
      cost = B.AUTO_GEAR_COST[key];
    } else if (kind === 'global') {
      key = a.id;
      if (!globalId(key)) return { ok: false, max: false, locked: 'No such upgrade', cost: null };
      cost = B.AUTO_GLOBAL_COST[key];
    } else return { ok: false, max: false, locked: 'No such auto-buyer', cost: null };
    installed = L.autoInstalled(s, kind, key);
    if (M.noAuto) locked = 'No automation in this challenge';
    else if (kind === 'gear' && !(s.trains.main[key].lvl > 0 && I.sim.usable(s, 'main', key))) locked = 'Own this gear first';
    var price = BN.from(cost);
    var ok = !installed && !locked && s.res.cogs.gte(price);
    return { ok: ok, max: installed, locked: locked, cost: installed ? null : price, key: key, kind: kind };
  }
  I.infos.autobuy = function (s, a) {
    var p = abPlan(s, a);
    return { n: p.ok ? 1 : 0, max: p.max, locked: p.locked };
  };
  I.costs.autobuy = function (s, a) {
    var p = abPlan(s, a);
    return p.cost ? { res: 'cogs', amt: p.cost } : null;
  };
  I.cans.autobuy = function (s, a) { return abPlan(s, a).ok; };
  I.actions.autobuy = function (s, a) {
    var p = abPlan(s, a);
    if (!p.ok) return false;
    s.res.cogs = snap(s.res.cogs.sub(p.cost));
    if (p.kind === 'gear') {
      s.autoOwn.gears[p.key] = true;
      I.dirty(s);
      I.emit('buy', { k: 'autobuy', kind: 'gear', i: p.key, n: 1 });
    } else {
      s.autoOwn.globals[p.key] = true;
      I.dirty(s);
      I.emit('buy', { k: 'autobuy', kind: 'global', id: p.key, n: 1 });
    }
    return 1;
  };

  /* ====================================================================== */
  /* setAuto                                                                */
  /* ====================================================================== */

  /* key 'gearOn' (i, on) and 'globalOn' (id, on) flip one auto-buyer's switch; `on` omitted toggles it.
     Any other key: patch is shallow-merged into s.auto[key], keeping only the fields the UI may set (on, mode, value) */
  function switchTarget(s, a) {
    if (!a || !s.auto) return null;
    if (a.key === 'gearOn') return gearIdx(a.i) && Array.isArray(s.auto.gearOn) ? { box: s.auto.gearOn, at: a.i } : null;
    if (a.key === 'globalOn') return globalId(a.id) && s.auto.globalOn ? { box: s.auto.globalOn, at: a.id } : null;
    return null;
  }
  I.cans.setAuto = function (s, a) {
    if (a && (a.key === 'gearOn' || a.key === 'globalOn')) return !!switchTarget(s, a);
    return !!(a && s.auto && s.auto[a.key]);
  };
  I.actions.setAuto = function (s, a) {
    if (a && (a.key === 'gearOn' || a.key === 'globalOn')) {
      var t = switchTarget(s, a);
      if (!t) return false;
      t.box[t.at] = a.on === undefined ? t.box[t.at] === false : !!a.on;
      return true;
    }
    var cfg = s.auto && s.auto[a.key], patch = a.patch;
    if (a.key === 'warp' && cfg && (patch === undefined || patch === null)) { cfg.on = !cfg.on; return true; }   // the Governor's switch: no patch toggles it
    if (!cfg || !patch || typeof patch !== 'object') return false;
    if ('on' in patch) cfg.on = !!patch.on;
    if (a.key === 'trains') {
      if ('reserve' in patch) cfg.reserve = !!patch.reserve;
      if (patch.feed && typeof patch.feed === 'object') {              // { feed: { lungs: false } } switches one train
        cfg.feed = cfg.feed || {};
        for (var fid in patch.feed) if (B.TRAINS[fid]) cfg.feed[fid] = !!patch.feed[fid];
      }
    }
    if (a.key === 'rewind' || a.key === 'overhaul') {
      /* 'goal' is the Overhaul's own rule; Rewind has gain and time only */
      if (patch.mode === 'gain' || patch.mode === 'time' || (patch.mode === 'goal' && a.key === 'overhaul')) cfg.mode = patch.mode;
      if ('value' in patch) {
        var v = +patch.value;
        if (v === v && v > 0 && v < Infinity) cfg.value = v;
      }
      /* an Overhaul every few seconds soft-locks the run before the Legs: in time mode the interval never goes under AUTO_OH_TIME_MIN
         (checked after the mode switch as well, so changing to 'time' with a leftover gain multiplier lands on the floor) */
      if (a.key === 'overhaul' && cfg.mode === 'time' && !(cfg.value >= B.AUTO_OH_TIME_MIN)) cfg.value = B.AUTO_OH_TIME_MIN;
    }
    return true;
  };

  /* ====================================================================== */
  /* automation                                                             */
  /* ====================================================================== */

  function isOn(s, key) { var c = s.auto && s.auto[key]; return !c || c.on !== false; }
  function armed(s, key) { var c = s.auto && s.auto[key]; return !!(c && c.on); }

  /* Spend `res` over `acts` (bulk): each action gets an equal share of what is left, so an uncapped target
     (a global, a body-train gear) cannot swallow the whole budget. Without bulk: one level each. */
  function buyEach(s, res, acts, bulk) {
    var j;
    if (!bulk) {
      for (j = 0; j < acts.length; j++) {
        acts[j].n = 1;
        I.act(s, acts[j]);
      }
      return;
    }
    for (j = 0; j < acts.length; j++) {
      var real = s.res[res];
      if (real.isZero()) break;
      var left = acts.length - j;
      var share = left > 1 ? real.div(left) : real;
      acts[j].n = 'max';
      s.res[res] = share;
      try { I.act(s, acts[j]); } finally { s.res[res] = real.sub(share.sub(s.res[res])); }
    }
  }

  /* gears from the Heart outward; only gears whose auto-buyer is active */
  function autoGears(s, M) {
    var gears = s.trains.main, bulk = M.autoBulk ? 'max' : 1;
    for (var i = 0; i < gears.length; i++) {
      if (s.res.ticks.isZero()) break;
      if (!L.autoGearActive(s, i)) continue;
      var ok = I.act(s, { k: 'gear', t: 'main', i: i, n: bulk });
      if (!ok && gears[i].lvl === 0) break;            // not owned and not buyable: nothing further out is either
    }
  }

  /* globals in GLOBAL_ORDER; only the active ones, and with bulk the budget is split over those alone */
  function autoGlobals(s, M) {
    var acts = [];
    for (var k = 0; k < B.GLOBAL_ORDER.length; k++) {
      if (L.autoGlobalActive(s, B.GLOBAL_ORDER[k])) acts.push({ k: 'global', id: B.GLOBAL_ORDER[k] });
    }
    if (acts.length) buyEach(s, 'ticks', acts, !!M.autoBulk);
  }

  /* The Moth is directed, not budgeted. feed[id] === false means "leave this train alone"; with reserve on it never
     spends the Blueprints the next part needs. */
  L.mothFeeds = function (s, id) { var f = s.auto && s.auto.trains && s.auto.trains.feed; return !(f && f[id] === false); };
  /* the Lungs are full once they sustain the fastest warp: more Steam buys nothing worth the Blueprints. Fed again if that ever drops */
  L.mothFull = function (s, id) { return id === 'lungs' && !!I.body && I.body.warpSustain(s) >= B.WARP_MAX; };
  L.mothReserve = function (s) { return !!(s.auto && s.auto.trains && s.auto.trains.reserve !== false && s.built < B.PARTS.length); };
  /* what is being kept back for the next part (ZERO when the rule is off or no part is left) */
  L.mothKept = function (s) {
    if (!L.mothReserve(s)) return ZERO;
    return (I.body && I.body.partCost) ? BN.from(I.body.partCost(s.built)) : BN.from(B.PARTS[s.built].cost);
  };
  /* Blueprints the train auto-buyer may spend right now */
  L.mothBudget = function (s) { return s.res.blueprints.sub(L.mothKept(s)); };          // BN.sub clamps at zero
  function autoTrains(s, M) {
    if (!I.actions.gear || s.res.blueprints.isZero()) return;
    var budget = L.mothBudget(s);
    if (budget.m === 0) return;
    var acts = [], sim = I.sim;
    for (var id in B.TRAINS) {
      if (!sim.trainActive(s, id) || !L.mothFeeds(s, id) || L.mothFull(s, id)) continue;
      var gears = s.trains[id];
      for (var i = 0; i < gears.length; i++) {
        if (!sim.usable(s, id, i) || !sim.unlocked(s, id, i)) break;
        acts.push({ k: 'gear', t: id, i: i });
      }
    }
    if (!acts.length) return;
    /* spend from the budget only: lend the buyer that much, then put the rest of the purse back */
    var real = s.res.blueprints;
    s.res.blueprints = budget;
    try { if (M.autoBulk) buyCheapest(s, acts); else buyEach(s, 'blueprints', acts, false); }
    finally { s.res.blueprints = real.sub(budget.sub(s.res.blueprints)); }
  }
  /* Bulk Moth: one level at a time, always the cheapest next level among the fed gears, until none fits. An even split
     (buyEach) starves body trains whose gears cost about the same: with six gears each share is a sixth of the purse, so
     nothing is bought until it holds several times one level's price. Cheapest-first spends nearly all of it and keeps
     the gears level; no gear can swallow the budget, because every level bought raises that gear's next price. The plan
     is made on paper, then each gear is bought once with its count (one 'buy' event per gear, not per level).
     While a body part is still unbuilt it keeps a float: it buys a level only when it holds that price once per fed gear.
     Emptying the purse on every pass left nothing toward the next part, and put Lucid 8 to 9 h later (PACING.md "v0.4.7"). */
  var MOTH_PLAN_MAX = 2000;                      // levels planned per pass at most; the next pass carries on
  function buyCheapest(s, acts) {
    var sim = I.sim, left = s.res.blueprints, j;
    var cnt = [], price = [];
    var floatN = s.built < B.PARTS.length ? acts.length : 1;
    for (j = 0; j < acts.length; j++) {
      cnt.push(0);
      price.push(sim.levelCost(s, acts[j].t, acts[j].i, s.trains[acts[j].t][acts[j].i].lvl));
    }
    for (var guard = 0; guard < MOTH_PLAN_MAX; guard++) {
      var best = -1;
      for (j = 0; j < acts.length; j++) if (best < 0 || price[j].lt(price[best])) best = j;
      if (best < 0 || price[best].mul(floatN).gt(left)) break;
      left = left.sub(price[best]);
      cnt[best]++;
      var a = acts[best];
      price[best] = sim.levelCost(s, a.t, a.i, s.trains[a.t][a.i].lvl + cnt[best]);
    }
    for (j = 0; j < acts.length; j++) {
      /* the closed-form sum can round a hair above the per-level sum: step down rather than buy nothing */
      for (var n = cnt[j]; n > 0; n--) {
        acts[j].n = n;
        if (I.act(s, acts[j])) break;
      }
    }
  }

  function autoParts(s) {
    if (!I.actions.build) return;
    for (var g = 0; g <= B.PARTS.length; g++) {
      if (!I.can(s, { k: 'build' }) || !I.act(s, { k: 'build' })) break;
    }
  }

  /* the Beetle's Chambers: always the cheapest next level, until the Pulse runs out. Nothing else is bought with Pulse. Each level costs
     at least CHAMBERS[i].growth times the last, so a pass never buys many; the guard is only for a purse that comes from nowhere. */
  var CHAMBER_PASS_MAX = 60;
  function autoChambers(s) {
    if (!I.actions.chamber) return;
    for (var g = 0; g < CHAMBER_PASS_MAX; g++) {
      var best = -1, low = null;
      for (var i = 0; i < B.CHAMBERS.length; i++) {
        var c = I.costOf(s, { k: 'chamber', i: i }).amt;
        if (!low || c.lt(low)) { low = c; best = i; }
      }
      if (!I.can(s, { k: 'chamber', i: best }) || !I.act(s, { k: 'chamber', i: best })) break;
    }
  }

  function autoTemper(s) {
    var gears = s.trains.main;
    for (var i = 0; i < gears.length; i++) if (gears[i].lvl > 0) I.act(s, { k: 'temper', i: i });
  }

  /* Blueprints the next part costs, or null when the body is complete */
  function nextPartCost(s) {
    if (s.built >= B.PARTS.length) return null;
    return (I.body && I.body.partCost) ? BN.from(I.body.partCost(s.built)) : BN.from(B.PARTS[s.built].cost);
  }
  function median(a) {
    var b = a.slice().sort(function (x, y) { return x - y; }), n = b.length;
    return n % 2 ? b[(n - 1) >> 1] : (b[n / 2 - 1] + b[n / 2]) / 2;
  }

  /* The auto-Overhaul rule, for the engine and for the Workshop's live readout (one source, so the line can never disagree
     with what fires). { mode: 'goal'|'gain'|'time',
       state: 'off' (switch off, or no Governor-grade Reach yet) | 'journey' | 'overwind' (due, waiting for a running Overwind to end) | 'early' (run younger than 0.5 s) | 'locked' (cannot Overhaul
              yet) | 'cap' (Ticks at the limit and Awaken ready: auto-Overhaul holds, every mode) | 'wait' | 'due',
       due, gain: BN (this run's payout), held: BN, value: the gain multiplier / seconds as set,
       firesAt: BN | null (the payout at which it fires: goal: the part shortfall or twice the Blueprints held, whichever is less;
                gain: value x held, at least 1; null in time mode), firesWhy: 'part'|'double'|'gain'|null, partName: the next part's name | null,
       pace: this run's Blueprints/min over its best (0..) | null, paceIn: seconds until the pace check starts | null (goal mode only),
       timeLeft: seconds to the timed Overhaul | null, clock: seconds this run, usual: median of the last auto-Overhaul run lengths | null
       (needs AUTO_OH_USUAL_MIN), long: this run is longer than AUTO_OH_LONG x usual,
       conds: goal mode only ([] otherwise), one entry per trigger, in the order they are checked:
         { id: 'part', met, pays: BN (the payout now), needs: BN | null (the shortfall: null once the part is affordable or no part is left), partName | null },
         { id: 'double', met, needs: BN (a payout of twice the Blueprints held) },
         { id: 'pace', met, armed (the run is AUTO_OH_PACE_MIN old), pace (as above), frac, min, clock } }
     opts.asIf: evaluate as if the switch were on (the Reach grant, Journey, locked, cap and Overwind states still apply); the default call is unchanged. */
  /* what a payout is measured against: the Blueprints held or, once Lucid with every part built, all of this climb's if that is more.
     The Moth empties the purse on every pass, so "twice what is held" was always met: about one Overhaul a second, for the whole climb,
     and 40 orders lost at 60 s (PACING.md "The Moth and the Overhauls"). */
  L.ohEarned = function (s) { return !!s.lucid && s.built >= B.PARTS.length; };
  L.ohBase = function (s) { return L.ohEarned(s) && s._bpAw ? s.res.blueprints.max(s._bpAw) : s.res.blueprints; };
  L.ohRule = function (s, opts) {
    var cfg = s.auto.overhaul, M = I.mods(s), St = s.stats;
    var asIf = !!(opts && opts.asIf);
    var mode = (cfg.mode === 'time' || cfg.mode === 'gain') ? cfg.mode : 'goal';
    var value = num(cfg.value, 0);
    var clock = s.time.overhaul, held = s.res.blueprints;
    var can = L.canOverhaul(s), gain = can ? L.bpGain(s) : ZERO;
    var cost = nextPartCost(s);
    var short = (cost && held.lt(cost)) ? snap(cost.sub(held)) : null;
    var dbl = L.ohBase(s).mul(B.AUTO_OH_DOUBLE).max(1);
    var r = { mode: mode, state: 'wait', due: false, gain: gain, held: held, value: value, firesAt: null, firesWhy: null,
              partName: cost ? B.PARTS[s.built].name : null, pace: null, paceIn: null, timeLeft: null, clock: clock, usual: null, long: false, conds: [] };
    var runs = St.ohRuns || [];
    if (runs.length >= B.AUTO_OH_USUAL_MIN) {
      r.usual = median(runs);
      r.long = r.usual > 0 && clock > B.AUTO_OH_LONG * r.usual;
    }
    var due = false;
    if (mode === 'time') {
      r.timeLeft = value > 0 ? Math.max(0, value - clock) : null;
      due = value > 0 && clock >= value;
    } else if (mode === 'gain') {
      r.firesAt = BN.from(value > 0 ? value : 0).mul(held).max(1);
      r.firesWhy = 'gain';
      due = gain.gte(r.firesAt);
    } else {
      /* goal: (a) the gain finishes the next part, (b) it pays twice what is held, (c) the pace has dropped */
      var peak = L.bpPeak(s), rate = (clock > 1 && can) ? gain.mul(60 / clock) : ZERO;
      var havePeak = peak.m !== 0;
      r.pace = havePeak ? rate.div(peak).toNumber() : null;
      r.paceIn = clock < B.AUTO_OH_PACE_MIN ? B.AUTO_OH_PACE_MIN - clock : 0;
      if (short && short.lte(dbl)) { r.firesAt = short; r.firesWhy = 'part'; } else { r.firesAt = dbl; r.firesWhy = 'double'; }
      var cPart = !!cost && !!short && held.add(gain).gte(cost), cDbl = gain.gte(dbl),
          cPace = havePeak && clock >= B.AUTO_OH_PACE_MIN && rate.lt(peak.mul(B.AUTO_OH_PACE_FRAC));
      due = cPart || cDbl || cPace;
      r.conds = [
        { id: 'part', met: cPart, pays: gain, needs: short, partName: r.partName },
        { id: 'double', met: cDbl, needs: dbl },
        { id: 'pace', met: cPace, armed: clock >= B.AUTO_OH_PACE_MIN, pace: r.pace, frac: B.AUTO_OH_PACE_FRAC, min: B.AUTO_OH_PACE_MIN, clock: clock }
      ];
    }
    if (!(cfg.on || asIf) || !M.autoOverhaul) r.state = 'off';
    else if (s.journeys.active) r.state = 'journey';
    else if (clock < MIN_RUN) r.state = 'early';
    else if (!can) r.state = 'locked';
    else if (L.canAwaken(s) && !s.lucid) r.state = 'cap';
    /* an Overwind in progress is never cut short by the rule: its burst is what pushes the gain over the line, and a
       reset ends it. The rule waits and fires the moment the Overwind is over, if it still holds. */
    else if (due && s.overwind && s.overwind.active > 0) r.state = 'overwind';
    else r.state = due ? 'due' : 'wait';
    r.due = r.state === 'due';
    return r;
  };

  /* a reset the player did not tap: its event says so */
  function autoAct(s, tier) {
    s._autoReset = true;
    try { return !!I.act(s, { k: tier }); } finally { delete s._autoReset; }
  }
  /* fire the player's auto-Rewind / auto-Overhaul if its condition holds; true when a reset happened */
  function autoReset(s, tier) {
    if (tier === 'overhaul') {
      if (s.time.overhaul < MIN_RUN || !L.canOverhaul(s)) return false;       // the cheap exits first: this runs every automation pass
      var rule = L.ohRule(s);
      if (rule.state !== 'due') return false;
      var runLen = s.time.overhaul;
      if (!autoAct(s, tier)) return false;
      var runs = s.stats.ohRuns;
      runs.push(runLen);
      if (runs.length > B.AUTO_OH_RUNS) runs.splice(0, runs.length - B.AUTO_OH_RUNS);
      return true;
    }
    var cfg = s.auto[tier];
    var clock = s.time.rewind;
    if (clock < MIN_RUN) return false;
    if (s.overwind && s.overwind.active > 0) return false;               // never cut an Overwind short: wait for it to end
    if (!L.canRewind(s)) return false;
    var value = num(cfg.value, 0);
    if (cfg.mode === 'time') {
      if (!(value > 0) || clock < value) return false;
    } else {
      var gain = L.cogGain(s);
      if (gain.lt(BN.from(value > 0 ? value : 0).mul(s.res.cogs).max(1))) return false;
    }
    return autoAct(s, tier);
  }

  /* is any gear / global auto-buyer installed (the passes then check each one's switch) */
  function anyGear(s, M) {
    if (M.noAuto) return false;
    if (M.autoGears) return true;
    var o = s.autoOwn && s.autoOwn.gears;
    for (var i = 0; o && i < o.length; i++) if (o[i]) return true;
    return false;
  }
  function anyGlobal(s, M) {
    if (M.noAuto) return false;
    if (M.autoGlobals) return true;
    var o = s.autoOwn && s.autoOwn.globals;
    for (var id in o) if (o[id]) return true;
    return false;
  }

  function runPass(s) {
    if (s.lucid && I.tower) {
      I.tower.ninthTry(s);                                        // first of all: whatever comes next spends or wipes the Ticks held
      if (I.tower.pendTry(s)) return;                             // then this: a Rewind or Overhaul would spend the Ticks that make it due
    }
    var M = I.mods(s);
    if (M.autoOverhaul && armed(s, 'overhaul') && !s.journeys.active && autoReset(s, 'overhaul')) return;   // never mid-Journey: it would wipe the goal's progress
    if (M.autoRewind && armed(s, 'rewind') && autoReset(s, 'rewind')) return;
    if (M.autoTemper && isOn(s, 'temper')) autoTemper(s);
    if (anyGear(s, M)) autoGears(s, M);
    if (anyGlobal(s, M)) autoGlobals(s, M);
    if (M.autoTrains && isOn(s, 'trains')) autoTrains(s, M);
    if (M.autoParts && isOn(s, 'parts')) autoParts(s);
    if (M.autoChambers && isOn(s, 'chambers')) autoChambers(s);
  }

  var GOV_NOTE = 'The Governor now holds time warp at what your Lungs sustain. Switch it off in the Lungs.';
  var OH_NOTE = 'Auto-Overhaul now fires when an Overhaul finishes the next part, pays twice what you hold, or its pace drops. Change it in the Workshop.';
  function firstAvailable(s) {
    if (s._offline) return;                            // announce on the first live step, so the celebration is not lost
    var seen = s.seen || (s.seen = {}), C = s.counts;
    if (seen['note:oh03'] === 1 && I.mods(s).autoOverhaul) {   // the v1 -> v2 save migration moved a switched-on gain-x2 Overhaul rule to 'goal':
      seen['note:oh03'] = true;                                   // say so once, when the Workshop row it points at is there (after an Awaken: once
      I.emit('toast', { msg: OH_NOTE });                          // Reach grants it again)
    }
    if (seen['note:moth04'] === 1 && I.mods(s).autoTrains) {   // an older save whose Moth spent every Blueprint: it has an allowance now
      seen['note:moth04'] = true;
      I.emit('toast', { msg: 'The Moth can now be told which trains to feed, and to keep the next part\'s cost in hand. Set it on the Train auto-buyer row in the Workshop.' });
    }
    if (seen['note:gov03'] === 1) {                     // a v1 save with warp off, and the Governor already earned: it switches warp on now
      seen['note:gov03'] = true;
      var gv = I.body && I.body.governor ? I.body.governor(s) : null;
      if (gv && gv.active && gv.sus >= B.WARP_MIN) I.emit('toast', { msg: GOV_NOTE });
    }
    var tiers = [['rewind', C.rewinds, L.canRewind], ['overhaul', C.overhauls, L.canOverhaul], ['awaken', C.awakens, L.canAwaken]];
    for (var k = 0; k < tiers.length; k++) {
      var key = 'unlock:' + tiers[k][0];
      if (seen[key]) continue;
      if (tiers[k][1] >= 1) { seen[key] = true; continue; }          // already used it: nothing to announce
      if (tiers[k][2](s)) {
        seen[key] = true;
        if (!s._offline) I.emit('unlock', { what: tiers[k][0] });
      }
    }
  }

  /* ---------- Overhaul pace and the next goal (read by the HUD and the Automaton tab) ---------- */
  /* Blueprints per minute this run would have paid if Overhauled now */
  L.bpRate = function (s) {
    var t = s.time.overhaul;
    if (!(t > 1) || !L.canOverhaul(s)) return ZERO;
    return L.bpGain(s).mul(60 / t);
  };
  /* best bpRate reached in this Overhaul run. Stored as log10(1 + rate * 1000) so it stays a small plain Number. */
  L.bpPeak = function (s) {
    var v = s.stats && s.stats.bpPeak > 0 ? s.stats.bpPeak : 0;
    return v > 0 ? BN.pow10(v).sub(1).div(1000) : ZERO;
  };
  /* The Overhaul card's outlook (8 Hz safe: a handful of BN operations). { can, gain, rate: Blueprints/min this run, peak: best Blueprints/min
     this run (the recorded best, or the current rate when that is higher), pace: rate / peak | null before a best is recorded (as ohRule),
     past: the run is AUTO_OH_PACE_MIN old and rate < AUTO_OH_PACE_FRAC x peak (the pace trigger's own test),
     stepK: the Ticks multiple that raises the payout 10% (10^(BP_DIV x log10 1.1)), stepSecs: seconds to multiply this run's Ticks
     by stepK at the current main-train rate, (K - 1) x Ticks / (Ticks per second), or null when that is a day or more or there is no income.
     stepSecs is instantaneous: under auto-Rewind the main-train rate swings by orders of magnitude within each Rewind cycle, so the card does not show it. } */
  L.bpOutlook = function (s) {
    var can = L.canOverhaul(s), gain = can ? L.bpGain(s) : ZERO;
    var rate = can ? L.bpRate(s) : ZERO, peak = L.bpPeak(s);
    var havePeak = peak.m !== 0;                                   // a recorded best, as ohRule reads it: pace is null without one, on the card and in the readout alike
    if (rate.gt(peak)) peak = rate;
    var pace = havePeak ? rate.div(peak).toNumber() : null;
    var past = can && havePeak && s.time.overhaul >= B.AUTO_OH_PACE_MIN && rate.lt(peak.mul(B.AUTO_OH_PACE_FRAC));
    var stepK = Math.pow(10, B.BP_DIV * Math.log10(1.1)), stepSecs = null;
    var tps = I.sim && I.sim.rate ? I.sim.rate(s, 'main') : ZERO;
    if (can && tps.m !== 0) {
      var secs = s.tot.ticksOverhaul.mul(stepK - 1).div(tps);
      if (secs.lt(86400)) stepSecs = secs.toNumber();
    }
    return { can: can, gain: gain, rate: rate, peak: peak, pace: pace, past: past, stepK: stepK, stepSecs: stepSecs };
  };
  function paceStep(s, dt) {
    var clock = s.time.overhaul;
    if (s._bpClock !== undefined && clock < s._bpClock) s.stats.bpPeak = 0;      // a new Overhaul run began
    s._bpClock = clock;
    s._bpAcc = (s._bpAcc || 0) + dt;
    if (s._bpAcc < 1) return;
    s._bpAcc = 0;
    var te = log10of(s.res.ticks);                                    // best Ticks of any run this Awakening (L.reset also reads it before every wipe)
    if (te > s.stats.awBestE) s.stats.awBestE = te;
    if (s.overwind && s.overwind.active > 0) return;                  // an Overwind's burst is not the run's pace: it does not set the best rate
    var r = L.bpRate(s);
    if (r.m === 0) return;
    var v = r.mul(1000).add(1).log10();
    if (v > (s.stats.bpPeak || 0)) s.stats.bpPeak = v;
  }
  I.hooks.step.push(paceStep);

  /* ---------- Sparks to come, Dreams open, Blueprint pace ---------- */
  /* the Sparks a creature or Dream gives per Awaken: the product of its 'sparks' effects (a Number) */
  function sparksOf(effs, s) {
    var m = 1;
    for (var k = 0; effs && k < effs.length; k++) {
      if (effs[k][0] !== 'sparks') continue;
      var v = effs[k][1](1, s);
      v = v instanceof BN.BN ? v.toNumber() : +v;
      if (v === v) m *= v;
    }
    return m;
  }
  /* The Sparks the next Awaken strikes (before the Lucid Ticks term), as a closed form: each Dream cleared doubles them (plus
     its own `sparks` reward), each creature multiplies them. withActive counts the Dream underway as cleared. No I.mods call and
     no challenge rules: outside a challenge it equals floor(I.mods(s).sparks). BN. */
  L.sparkPreview = function (s, withActive) {
    var m = ONE, k, d;
    for (k = 0; k < B.DREAMS.length; k++) {
      d = B.DREAMS[k];
      if (s.dreams.done[d.id] || (withActive && s.dreams.active === d.id)) m = m.mul(B.DREAM_SPARK_MULT * sparksOf(d.eff, s));
    }
    for (k = 0; k < B.CREATURES.length; k++) {
      d = B.CREATURES[k];
      if (s.creatures[d.id]) m = m.mul(sparksOf(d.eff, s));
    }
    return m.mul(1 + EPS).floor();
  };
  /* how many Dreams could be started right now (0 with a challenge underway or outside the Dreams' reach) */
  function dreamsOpen(s) {
    var ch = I.challenge, n = 0;
    if (!ch || !ch.reason || ch.active(s)) return 0;
    for (var k = 0; k < B.DREAMS.length; k++) {
      var id = B.DREAMS[k].id;
      if (!s.dreams.done[id] && ch.reason(s, 'dream', id) === null) n++;
    }
    return n;
  }
  function sparkWord(n) { return n.eq(1) ? 'Spark' : 'Sparks'; }
  /* what the next Awaken pays, as the standing goal's facts: [] before the first Awaken and once Lucid (the Ticks term takes over) */
  function sparkFacts(s, inDream) {
    if (!(s.counts.awakens >= 1) || s.lucid) return [];
    var n = L.sparkPreview(s, inDream);
    if (inDream) return ['Clear it: next Awaken strikes ' + fmtP(n) + ' ' + sparkWord(n)];
    var out = ['Next Awaken strikes ' + fmtP(n) + ' ' + sparkWord(n)], open = dreamsOpen(s);
    if (open > 0) out.push(open + (open === 1 ? ' Dream open' : ' Dreams open'));
    return out;
  }
  /* clauses joined with ' · '; any clause that would take the line past GOAL_SUB_MAX characters is dropped */
  function joinSub(list) {
    var out = '';
    for (var k = 0; k < list.length; k++) {
      var c = list[k];
      if (!c) continue;
      var t = out ? out + ' · ' + c : c;
      if (t.length <= B.GOAL_SUB_MAX) out = t;
    }
    return out;
  }

  /* Blueprint pace from the Overhaul ledger (stats.ohLog: [played secs, log10 payout]): what the last 10 minutes of Overhauls
     paid (if there were at least 2), else what the last 5 paid over the time since just before them, and so how long the missing
     Blueprints would take at that pace. { part: next part's name | null, mode: 'time' | 'last', earned: BN, n: Overhauls counted,
     span: seconds the sum covers, short: BN Blueprints still missing | null, eta: seconds at that pace | null (no pace yet),
     spent: BN spent on body-train gears since the last part, since: the last part built | null } */
  L.bpPace = function (s) {
    var St = s.stats, log = St.ohLog || [], now = s.time.played, k;
    var cost = nextPartCost(s);
    var out = { part: cost ? B.PARTS[s.built].name : null, mode: 'time', earned: ZERO, n: 0, span: B.PACE_WINDOW_SECS, short: null, eta: null,
                spent: St.bpSpentPart, since: s.built > 0 ? B.PARTS[s.built - 1].name : null };
    var win = [];
    for (k = 0; k < log.length; k++) if (log[k][0] >= now - B.PACE_WINDOW_SECS) win.push(log[k]);
    var use;
    if (win.length >= 2) {
      use = win;
      out.span = Math.min(B.PACE_WINDOW_SECS, s.time.awaken);
    } else {
      use = log.slice(-B.PACE_LAST_N);
      out.mode = 'last';
      var before = log.length - use.length - 1;                        // the Overhaul just before these, or else the Awakening's start
      out.span = now - (before >= 0 ? log[before][0] : now - s.time.awaken);
    }
    if (!(out.span > 0)) out.span = B.PACE_WINDOW_SECS;
    var e = ZERO;
    for (k = 0; k < use.length; k++) e = e.add(BN.pow10(use[k][1]));
    out.earned = e; out.n = use.length;
    if (cost) {
      out.short = snap(cost.sub(s.res.blueprints));                    // sub clamps at 0; snap drops the float noise of a whole-number difference
      if (out.short.m === 0) out.eta = 0;
      /* a straight-line ETA: Blueprint income grows within a gap, so it is an over-estimate. Past PACE_ETA_MAX it reads as a
         promise of days that the next hours will break (a fresh part's first Overhauls): give none, the shortfall stands alone. */
      else if (e.m !== 0) { var t = out.short.div(e).toNumber() * out.span; out.eta = t <= B.PACE_ETA_MAX ? t : null; }
    }
    return out;
  };

  /* What the player is working toward next (the standing goal strip's only source), or null (before the Pawl, in a Journey,
     once Lucid with the body complete).
       { kind: 'rewind'|'overhaul'|'part'|'awaken'|'dreams', name, v: the figure line, sub: one line of facts (may be ''),
         frac: 0..1 bar, ghost: frac..1 the lighter bar (a part: what held + this Overhaul's payout would make; the Awaken goal: this Awakening's
         Ticks record), notches: the bar is the part's 3-order log scale (marks at 1/3 and 2/3, each third x10), ready,
         to: [tab, sub?] for ui.go, res, have, need, gain: BN, log: boolean }
     A part's bar is the last GOAL_BAR_ORDERS orders of magnitude of its price: empty below price/1000, full at the price. */
  L.nextGoal = function (s) {
    var C = s.counts, St = s.stats, parts = B.PARTS, have, need, f, ghost, sub;
    if (s.journeys && s.journeys.active) return null;
    var inDream = !!(s.dreams && s.dreams.active);
    function goal(o) {
      o.res = o.res || null; o.sub = o.sub || ''; o.notches = !!o.notches; o.log = !!o.log; o.ready = !!o.ready;
      o.gain = o.gain || ZERO; o.have = o.have || ZERO; o.need = o.need || ZERO;
      o.frac = clamp01(o.frac);
      o.ghost = o.ghost === undefined ? o.frac : Math.max(o.frac, clamp01(o.ghost));
      return o;
    }
    if (s.lucid && I.tower) {                             // once Lucid the strip follows the Clocktower
      var tg = goal(I.tower.goal(s));
      tg.to = tg.at === 'dreams' ? ['menagerie', 'dreams'] : tg.at ? ['tower', tg.at] : ['tower'];       // `at`: what to act on there, so the tab opens with it in view
      return tg;
    }
    if (!(C.rewinds || C.overhauls || C.awakens)) {
      if (!s.pawl) return null;
      have = s.tot.ticksRewind; need = rewindFloor();
      var ready0 = L.canRewind(s);
      return goal({ kind: 'rewind', name: 'Rewind', v: ready0 ? 'Ready' : 'at ' + fmtP(need) + ' Ticks', frac: ready0 ? 1 : have.l1p() / need.log10(),
                    ready: ready0, to: ['mech', 'rewind'], res: 'ticks', have: have, need: need, log: true });
    }
    /* At the start of an Awakening, or right after a Dream clear, the next thing may be a Dream: it comes before the climb. Only
       until the climb moves on: once a part is built after the clear (dreams.at: parts built when it cleared), or Awaken is ready,
       the strip goes back to the climb and the open Dreams stay in its facts. */
    var dreamNext = s.built === 0 || (s.dreams.aw >= 1 && s.built <= (s.dreams.at | 0));
    if (!inDream && C.awakens >= 1 && !s.lucid && dreamNext && !L.canAwaken(s)) {
      var open = dreamsOpen(s);
      if (open > 0) {
        var n = L.sparkPreview(s, false);
        return goal({ kind: 'dreams', name: s.dreams.aw >= 1 ? 'Another Dream' : 'A Dream', v: open + ' open',
                      sub: joinSub(['Or Awaken at the limit: +' + fmtP(n) + ' ' + sparkWord(n)]), frac: 1, ghost: 1, ready: true, to: ['menagerie'] });
      }
    }
    var facts = sparkFacts(s, inDream);
    if (s.built < parts.length) {
      if (s.built === 0 && !C.overhauls && !L.canOverhaul(s)) {
        have = s.tot.ticksOverhaul; need = overhaulFloor();
        f = have.m === 0 ? 0 : have.log10() / B.OVERHAUL_AT_E;
        return goal({ kind: 'overhaul', name: 'Overhaul', v: 'at ' + fmtP(need) + ' Ticks', sub: joinSub(facts), frac: f, ready: have.gte(need), to: ['automaton'],
                      res: 'ticks', have: have, need: need, log: true });
      }
      var p = parts[s.built];
      need = nextPartCost(s);
      have = s.res.blueprints;
      var gain = L.canOverhaul(s) ? L.bpGain(s) : ZERO;
      var ord = B.GOAL_BAR_ORDERS, ln = need.log10();
      function bar(x) { return x.m === 0 ? 0 : clamp01((x.log10() - ln + ord) / ord); }
      var ready = have.gte(need);
      var finishes = !ready && gain.m !== 0 && have.add(gain).gte(need);
      f = ready ? 1 : bar(have);
      ghost = (ready || finishes) ? 1 : (gain.m !== 0 ? bar(have.add(gain)) : f);
      var best = St.bpBestPart > 0 ? BN.pow10(St.bpBestPart) : null, shortBy = best ? need.div(best) : null;
      if (ready) sub = joinSub(facts.length ? facts : ['Ready to build']);      // no record and no "short" once the part is paid for
      else if (finishes) sub = joinSub(['This Overhaul finishes the ' + p.name]);
      else if (facts.length) sub = joinSub(facts);
      else {
        var rec = best ? 'best ' + (s.built > 0 ? 'since the ' + parts[s.built - 1].name : 'so far') + ': ' + fmtP(best) + (shortBy.gt(1) ? ' (×' + fmtP(shortBy) + ' short)' : '') : '';
        var gc = gain.m !== 0 ? '+' + fmtP(gain) + ' on Overhaul' : '';
        sub = joinSub([gc, rec]);
        /* both rarely fit in one line from the Right Arm on; the record is the figure that moves (the gain is on the Overhaul button), so it wins the line */
        if (gc && rec && sub === gc) sub = joinSub([rec]) || sub;
        /* nothing to report yet (just after a build, under the Overhaul floor): say what starts the payout */
        if (!sub && gain.m === 0 && !L.canOverhaul(s)) sub = joinSub(['Overhaul pays from ' + fmtP(overhaulFloor()) + ' Ticks this run']);
      }
      var pg = goal({ kind: 'part', name: p.name, v: fmtP(have) + ' / ' + fmtP(need) + ' Blueprints', sub: sub, frac: f, ghost: ghost, notches: true,
                      ready: ready, to: ['automaton'], res: 'blueprints', have: have, need: need, gain: gain });
      pg.best = best; pg.shortBy = !ready && best && shortBy.gt(1) ? shortBy : null;   // the record as numbers (BN | null), whatever the sub line had room for
      return pg;
    }
    if (s.lucid) return null;
    have = s.res.ticks; need = BN.pow10(B.CAP_E);
    var can = L.canAwaken(s), now = log10of(have), rec2 = Math.max(St.awBestE || 0, now);
    f = can ? 1 : now / B.CAP_E;
    if (facts.length) sub = joinSub(facts);
    else {
      var orders = B.CAP_E - rec2;
      sub = joinSub([orders < 0.5 ? 'under 1 order to go' : Math.round(orders) + (Math.round(orders) === 1 ? ' order' : ' orders') + ' to go',
                     rec2 > 0 ? 'best this Awakening ' + fmtP(BN.pow10(rec2)) : '']);
    }
    return goal({ kind: 'awaken', name: 'Awaken', v: can ? 'Ready' : 'at ' + fmtP(need) + ' Ticks', sub: sub, frac: f, ghost: can ? 1 : rec2 / B.CAP_E,
                  ready: can, to: ['menagerie'], res: 'ticks', have: have, need: need, log: true });
  };

  function autoStep(s, dt) {
    firstAvailable(s);
    var M = I.mods(s);
    var iv = Math.max(B.STEP, B.AUTO_INTERVAL * M.autoInt);          // == L.autoInterval(s)
    var t = (s._at !== undefined ? s._at : num(s.auto.gears && s.auto.gears.t, 0)) + dt;
    var any = anyGear(s, M) || anyGlobal(s, M) || M.autoTemper || M.autoTrains || M.autoParts || M.autoChambers || M.autoRewind || M.autoOverhaul;
    var due = Math.floor((t + 1e-9) / iv);
    if (!any) {
      due = 0;
      if (t > iv) t = iv;                              // nothing installed: keep one pass in the bank for when something is
    } else if (due > 0) {
      t -= due * iv;
      if (t < 0) t = 0;
    }
    s._at = t;
    var A = s.auto;
    if (A.gears) A.gears.t = t;
    if (A.globals) A.globals.t = t;
    if (A.trains) A.trains.t = t;
    if (due <= 0) return;
    var passes = due < MAX_PASSES ? due : MAX_PASSES;
    var run = function () { for (var p = 0; p < passes; p++) runPass(s); };
    if (s._offline) I.mute(run); else run();
  }
  I.hooks.step.push(autoStep);

  L.autoStep = autoStep;                               // exposed for tests and tools
})(globalThis.IDOL = globalThis.IDOL || {});
