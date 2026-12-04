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
    if (!L.canAwaken(s)) return ZERO;
    var m = I.mods(s).sparks;
    if (s.lucid) {
      var x = (s.tot.ticksAwaken.log10() - Math.floor(B.CAP_E)) / B.SPARK_DIV;
      m = m.mul(BN.pow10(x));
    }
    return m.mul(1 + EPS).floor();
  };

  L.canRewind = function (s) { return s.tot.ticksRewind.gte(rewindFloor()); };
  L.canOverhaul = function (s) { return s.tot.ticksOverhaul.gte(overhaulFloor()); };
  L.canAwaken = function (s) {
    return s.built >= B.PARTS.length && s.res.ticks.log10() >= B.CAP_E - AWAKEN_TOL;
  };

  /* ====================================================================== */
  /* resets                                                                 */
  /* ====================================================================== */

  function zeroGear(g, lvl, temper, star) {
    g.lvl = lvl; g.teeth = ZERO; g.mult = ONE; g.revs = ZERO; g.temper = temper; g.star = star | 0;   // phase is kept: the picture does not snap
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

  /* the modifier set without any Journey/Dream rules (for the keep flags) */
  function keepMods(s, M) {
    var j = s.journeys.active, d = s.dreams.active;
    if (!j && !d) return M;
    var K;
    s.journeys.active = null; s.dreams.active = null;
    try { I.dirty(s); K = I.mods(s); } finally { s.journeys.active = j; s.dreams.active = d; I.dirty(s); }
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
    var T = s.time, C = s.counts, St = s.stats;
    var gain = noGain ? ZERO : (tier === 'rewind' ? L.cogGain(s) : tier === 'overhaul' ? L.bpGain(s) : L.sparkGain(s));
    var elapsed = tier === 'rewind' ? T.rewind : tier === 'overhaul' ? T.overhaul : T.awaken;
    var prevOverhauls = C.overhauls;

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
      s.res.blueprints = ZERO;
      s.built = 0;
      resetBodyTrains(s);
      s.res.pulse = ZERO; s.res.steam = ZERO; s.res.grip = ZERO; s.res.reach = ZERO; s.res.miles = ZERO; s.res.thought = ZERO;
      if (!M.keepChambers) s.chambers = s.chambers.map(function () { return 0; });
      if (!M.keepMind) s.mind = {};
      if (!M.keepSpine) C.overhauls = 0;
      s.warp.on = false;
      s.tot.ticksAwaken = ZERO; T.awaken = 0;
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
      } else {
        C.awakens++;
        if (!St.fastAwaken || elapsed < St.fastAwaken) St.fastAwaken = elapsed;
        I.sim.addRes(s, 'sparks', gain);
      }
    }
    /* the Pawl is never cleared: it is kept forever once counts.rewinds >= 1, and the first Rewind bumps that itself */
    s.res.cogs = snap(s.res.cogs); s.res.blueprints = snap(s.res.blueprints); s.res.sparks = snap(s.res.sparks);
    markSeen(s, tier);
    I.dirty(s);
    I.emit('reset', { tier: tier, gain: gain });

    if (tier === 'overhaul' && !noGain && s.built >= SPINE_BUILT && SPINE_BUILT > 0) {
      for (var k = 0; k < B.VERTEBRAE.length; k++) {
        var at = B.VERTEBRAE[k].at;
        if (at > prevOverhauls && at <= C.overhauls) I.emit('vertebra', { n: k + 1, at: at });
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
    if (!cfg || !patch || typeof patch !== 'object') return false;
    if ('on' in patch) cfg.on = !!patch.on;
    if (a.key === 'rewind' || a.key === 'overhaul') {
      if (patch.mode === 'gain' || patch.mode === 'time') cfg.mode = patch.mode;
      if ('value' in patch) {
        var v = +patch.value;
        if (v === v && v > 0 && v < Infinity) cfg.value = v;
      }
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

  function autoTrains(s, M) {
    if (!I.actions.gear || s.res.blueprints.isZero()) return;
    var acts = [], sim = I.sim;
    for (var id in B.TRAINS) {
      if (!sim.trainActive(s, id)) continue;
      var gears = s.trains[id];
      for (var i = 0; i < gears.length; i++) {
        if (!sim.usable(s, id, i) || !sim.unlocked(s, id, i)) break;
        acts.push({ k: 'gear', t: id, i: i });
      }
    }
    if (acts.length) buyEach(s, 'blueprints', acts, !!M.autoBulk);
  }

  function autoParts(s) {
    if (!I.actions.build) return;
    for (var g = 0; g <= B.PARTS.length; g++) {
      if (!I.can(s, { k: 'build' }) || !I.act(s, { k: 'build' })) break;
    }
  }

  function autoTemper(s) {
    var gears = s.trains.main;
    for (var i = 0; i < gears.length; i++) if (gears[i].lvl > 0) I.act(s, { k: 'temper', i: i });
  }

  /* fire the player's auto-Rewind / auto-Overhaul if its condition holds; true when a reset happened */
  function autoReset(s, tier) {
    var cfg = s.auto[tier];
    var clock = tier === 'rewind' ? s.time.rewind : s.time.overhaul;
    if (clock < MIN_RUN) return false;
    if (!(tier === 'rewind' ? L.canRewind(s) : L.canOverhaul(s))) return false;
    var value = num(cfg.value, 0);
    if (cfg.mode === 'time') {
      if (!(value > 0) || clock < value) return false;
    } else {
      var gain = tier === 'rewind' ? L.cogGain(s) : L.bpGain(s);
      var held = tier === 'rewind' ? s.res.cogs : s.res.blueprints;
      if (gain.lt(BN.from(value > 0 ? value : 0).mul(held).max(1))) return false;
    }
    return !!I.act(s, { k: tier });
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
    var M = I.mods(s);
    if (M.autoOverhaul && armed(s, 'overhaul') && !s.journeys.active && autoReset(s, 'overhaul')) return;   // never mid-Journey: it would wipe the goal's progress
    if (M.autoRewind && armed(s, 'rewind') && autoReset(s, 'rewind')) return;
    if (M.autoTemper && isOn(s, 'temper')) autoTemper(s);
    if (anyGear(s, M)) autoGears(s, M);
    if (anyGlobal(s, M)) autoGlobals(s, M);
    if (M.autoTrains && isOn(s, 'trains')) autoTrains(s, M);
    if (M.autoParts && isOn(s, 'parts')) autoParts(s);
  }

  function firstAvailable(s) {
    if (s._offline) return;                            // announce on the first live step, so the celebration is not lost
    var seen = s.seen || (s.seen = {}), C = s.counts;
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
  function paceStep(s, dt) {
    var clock = s.time.overhaul;
    if (s._bpClock !== undefined && clock < s._bpClock) s.stats.bpPeak = 0;      // a new Overhaul run began
    s._bpClock = clock;
    s._bpAcc = (s._bpAcc || 0) + dt;
    if (s._bpAcc < 1) return;
    s._bpAcc = 0;
    var r = L.bpRate(s);
    if (r.m === 0) return;
    var v = r.mul(1000).add(1).log10();
    if (v > (s.stats.bpPeak || 0)) s.stats.bpPeak = v;
  }
  I.hooks.step.push(paceStep);

  /* What the player is working toward next, or null when nothing applies (early game, inside a challenge, Lucid).
     { kind: 'overhaul'|'part'|'awaken', name, res, have: BN, need: BN, frac: 0..1, log: boolean, gain: BN } */
  L.nextGoal = function (s) {
    var C = s.counts;
    if (!(C.rewinds || C.overhauls || C.awakens)) return null;
    if ((s.journeys && s.journeys.active) || (s.dreams && s.dreams.active)) return null;
    var parts = B.PARTS, have, need, f;
    if (s.built < parts.length) {
      if (s.built === 0 && !C.overhauls && !L.canOverhaul(s)) {
        have = s.tot.ticksOverhaul; need = BN.pow10(B.OVERHAUL_AT_E);
        f = have.m === 0 ? 0 : have.log10() / B.OVERHAUL_AT_E;
        return { kind: 'overhaul', name: 'Overhaul', res: 'ticks', have: have, need: need, frac: f < 0 ? 0 : (f > 1 ? 1 : f), log: true, gain: ZERO };
      }
      var p = parts[s.built];
      need = (I.body && I.body.partCost) ? BN.from(I.body.partCost(s.built)) : BN.from(p.cost);
      have = s.res.blueprints;
      f = have.div(need).toNumber();
      return { kind: 'part', name: p.name, res: 'blueprints', have: have, need: need, frac: f > 1 ? 1 : (f > 0 ? f : 0), log: false,
               gain: L.canOverhaul(s) ? L.bpGain(s) : ZERO };
    }
    if (s.lucid) return null;
    have = s.res.ticks; need = BN.pow10(B.CAP_E);
    f = have.m === 0 ? 0 : have.log10() / B.CAP_E;
    return { kind: 'awaken', name: 'Awaken', res: 'ticks', have: have, need: need, frac: f < 0 ? 0 : (f > 1 ? 1 : f), log: true, gain: ZERO };
  };

  function autoStep(s, dt) {
    firstAvailable(s);
    var M = I.mods(s);
    var iv = Math.max(B.STEP, B.AUTO_INTERVAL * M.autoInt);          // == L.autoInterval(s)
    var t = (s._at !== undefined ? s._at : num(s.auto.gears && s.auto.gears.t, 0)) + dt;
    var any = anyGear(s, M) || anyGlobal(s, M) || M.autoTemper || M.autoTrains || M.autoParts || M.autoRewind || M.autoOverhaul;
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
