/* idol — the body: building parts, Chambers (Heart), Steam tank + time warp (Lungs), Mind tree (Head),
   plus the small derived read-outs the UI needs (Reach stage, Journey slots, Vertebrae).
   DOM-free, deterministic. See CONTRACT section 6 "Body API" and section 7 events. */
(function (I) {
  'use strict';
  var BN = I.BN;
  var B = I.BAL;

  var PARTS = B.PARTS;
  var partIdx = {};
  PARTS.forEach(function (p, k) { partIdx[p.id] = k; });
  var LUNGS = partIdx.lungs;
  var HEART = partIdx.heart;
  var SPINE = partIdx.spine;
  var LEGS = partIdx.legs;
  var RARM = partIdx.rarm;
  var HEAD = partIdx.head;

  var body = I.body = I.body || {};

  function mindDef(id) {
    for (var k = 0; k < B.MIND.length; k++) if (B.MIND[k].id === id) return B.MIND[k];
    return null;
  }
  function has(s, idx) { return s.built > idx; }
  function listNames(names) {
    if (names.length <= 1) return names.join('');
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  /* ====================================================================== */
  /* parts                                                                  */
  /* ====================================================================== */

  /* Blueprints needed to build part number i (PARTS index) */
  body.partCost = function (i) {
    var p = PARTS[i];
    return p ? BN.from(p.cost) : BN.ZERO;
  };
  /* the next part to build, or null when the automaton is complete */
  body.nextPart = function (s) { return s.built < PARTS.length ? PARTS[s.built] : null; };
  /* is the named part (id) built? */
  body.has = function (s, id) { return partIdx[id] !== undefined && has(s, partIdx[id]); };

  I.infos.build = function (s) {
    var p = body.nextPart(s);
    if (!p) return { n: 0, max: true, locked: null };
    return { n: 1, max: false, locked: null };
  };
  I.costs.build = function (s) {
    var p = body.nextPart(s);
    return p ? { res: 'blueprints', amt: body.partCost(s.built) } : null;
  };
  I.cans.build = function (s) {
    return !!body.nextPart(s) && s.res.blueprints.gte(body.partCost(s.built));
  };
  I.actions.build = function (s) {
    var p = body.nextPart(s);
    if (!p) return false;
    var cost = body.partCost(s.built);
    if (s.res.blueprints.lt(cost)) return false;
    s.res.blueprints = s.res.blueprints.sub(cost);
    s.built++;
    s.stats.bpBestPart = 0; s.stats.bpSpentPart = BN.ZERO;     // the goal strip's "best since the last part" and "spent since" start over
    var gears = s.trains[p.id];
    if (gears && gears.length && gears[0].lvl < 1) gears[0].lvl = 1;     // the new train's first gear starts turning
    I.dirty(s);
    I.emit('build', { part: p.id });
    return true;
  };

  /* ====================================================================== */
  /* Chambers (Heart)                                                       */
  /* ====================================================================== */

  /* Pulse needed for the next level of Chamber i */
  body.chamberCost = function (s, i) {
    var d = B.CHAMBERS[i];
    if (!d) return BN.ZERO;
    var L = s.chambers[i] || 0;
    return BN.from(d.base).mul(BN.pow10(L * Math.log10(d.growth)));
  };
  function chamberLocked(s, i) {
    if (!B.CHAMBERS[i]) return 'No such Chamber';
    if (!has(s, HEART)) return 'Requires ' + PARTS[HEART].name;
    if (I.mods(s).noChambers) return 'Sealed in this Dream';
    return null;
  }
  I.infos.chamber = function (s, a) {
    var locked = chamberLocked(s, a.i);
    return { n: locked ? 0 : 1, max: false, locked: locked };
  };
  I.costs.chamber = function (s, a) {
    return B.CHAMBERS[a.i] ? { res: 'pulse', amt: body.chamberCost(s, a.i) } : null;
  };
  I.cans.chamber = function (s, a) {
    return !chamberLocked(s, a.i) && s.res.pulse.gte(body.chamberCost(s, a.i));
  };
  I.actions.chamber = function (s, a) {
    if (chamberLocked(s, a.i)) return false;
    var cost = body.chamberCost(s, a.i);
    if (s.res.pulse.lt(cost)) return false;
    s.res.pulse = s.res.pulse.sub(cost);
    s.chambers[a.i] = (s.chambers[a.i] || 0) + 1;
    I.dirty(s);
    I.emit('buy', { k: 'chamber', i: a.i, n: 1 });
    return true;
  };

  /* ====================================================================== */
  /* Lungs: Steam tank and time warp                                        */
  /* ====================================================================== */

  /* the Steam tank size: STEAM_CAP_SECS seconds of the Lungs' breathing, never less than STEAM_CAP, x M.steamCap.
     Called every step (sim.addRes and the warp hook), so the size before M.steamCap is cached on the mods object:
     it is recomputed whenever the mods are (a purchase, or every 0.25 s of play), and lags the Lungs' slow
     multiplier growth by at most that long. */
  body.steamCap = function (s) {
    var M = I.mods(s), cap = M._sc;
    if (cap === undefined) {
      cap = BN.from(B.STEAM_CAP);
      if (has(s, LUNGS) && B.STEAM_CAP_SECS > 0) {
        var bySecs = body.steamRate(s).mul(B.STEAM_CAP_SECS);
        if (bySecs.gt(cap)) cap = bySecs;
      }
      M._sc = cap;
    }
    return M.steamCap === 1 ? cap : cap.mul(M.steamCap);
  };
  /* Steam breathed per real second (the Lungs ignore warp; game speed does reach them) */
  body.steamRate = function (s) {
    if (!has(s, LUNGS)) return BN.ZERO;
    try { return I.sim.rate(s, PARTS[LUNGS].id); } catch (e) { return BN.ZERO; }
  };

  function clampFactor(f, fallback) {
    f = Math.round(+f);
    if (!(f === f)) f = fallback === undefined ? B.WARP_MIN : fallback;
    return f < B.WARP_MIN ? B.WARP_MIN : (f > B.WARP_MAX ? B.WARP_MAX : f);
  }
  body.clampWarpFactor = function (f) { return clampFactor(f); };

  /* Steam burnt per real second at a given warp factor */
  body.warpDrain = function (factor) {
    return B.WARP_DRAIN * Math.pow(B.WARP_DRAIN_GROWTH, clampFactor(factor) - B.WARP_MIN);
  };
  /* the fastest warp the Lungs' breathing pays for indefinitely (1 = none) */
  body.warpSustain = function (s) {
    if (!has(s, LUNGS)) return 1;
    var r = body.steamRate(s), best = 1;
    for (var f = B.WARP_MIN; f <= B.WARP_MAX; f++) { if (r.gte(body.warpDrain(f))) best = f; else break; }
    return best;
  };
  /* real seconds of warp the tank currently holds at the selected factor (Infinity when it costs nothing) */
  body.warpSecs = function (s) {
    var d = body.warpDrain(s.warp.factor);
    if (!(d > 0)) return Infinity;
    var r = body.steamRate(s);
    if (r.gte(d)) return Infinity;                          // breathing covers the burn: sustained
    return s.res.steam.div(BN.from(d).sub(r)).toNumber();   // net of what the Lungs breathe back in
  };
  /* why warp cannot be switched ON right now, or null */
  body.warpLocked = function (s) {
    if (!has(s, LUNGS)) return 'Requires ' + PARTS[LUNGS].name;
    if (I.mods(s).noWarp) return 'Time stands still in this Dream';
    if (s.res.steam.m === 0) return 'Out of ' + PARTS[LUNGS].resName;
    return null;
  };

  /* ---- the Governor (Right Arm, 4th Reach stage): holds time warp at what the Lungs sustain ---- */
  var GOV_HOLDS = 'The Governor holds warp. Switch it off first.';
  function govSwitch(s) { return !s.auto || !s.auto.warp || s.auto.warp.on !== false; }
  function govActive(s, M) { return !!M.autoWarp && govSwitch(s) && has(s, LUNGS) && !M.noWarp; }
  /* the Governor's state: { granted: the Reach is there (M.autoWarp), on: the player's switch, active: granted and on and a Lungs
     and no Still Dream, sus: warpSustain now, holding: active and there is a notch to hold (sus >= 2) } */
  body.governor = function (s) {
    var M = I.mods(s), sus = body.warpSustain(s), active = govActive(s, M);
    return { granted: !!M.autoWarp, on: govSwitch(s), active: active, sus: sus, holding: active && sus >= B.WARP_MIN };
  };
  /* warpSustain once per mods refresh (the hook reads it every step); the cache rides on the mods object like the tank's size */
  function susCached(s, M) {
    var v = M._ws;
    if (v === undefined) v = M._ws = body.warpSustain(s);
    return v;
  }

  /* what the action would do: { on, factor } or null when refused */
  function warpTarget(s, a) {
    var cur = s.warp;
    var factor = a.factor === undefined ? clampFactor(cur.factor) : clampFactor(a.factor, cur.factor);
    var on;
    if (a.on !== undefined) on = !!a.on;
    else if (a.factor !== undefined) on = !!cur.on;           // {factor} alone retunes without toggling
    else on = !cur.on;
    if (on && !cur.on && body.warpLocked(s)) return null;      // switching ON needs Lungs, Steam and no Still Dream
    if (on && cur.on && (!has(s, LUNGS) || I.mods(s).noWarp)) return null;
    return { on: on, factor: factor };
  }
  /* the Governor holds warp: never off, never below what the Lungs sustain (a burst above it is the player's) */
  function govRefuses(s, t) {
    if (!t) return false;
    var M = I.mods(s);
    if (!govActive(s, M)) return false;
    var sus = body.warpSustain(s);
    return sus >= B.WARP_MIN && (!t.on || t.factor < sus);
  }
  I.infos.warp = function (s, a) {
    var t = warpTarget(s, a || {});
    var locked = null;
    if (t && govRefuses(s, t)) { t = null; locked = GOV_HOLDS; }
    else if (!t) locked = body.warpLocked(s) || 'Time warp is unavailable';
    return { n: t ? 1 : 0, max: false, locked: locked };
  };
  I.costs.warp = function () { return null; };
  I.cans.warp = function (s, a) { var t = warpTarget(s, a || {}); return !!t && !govRefuses(s, t); };
  I.actions.warp = function (s, a) {
    var t = warpTarget(s, a);
    if (!t || govRefuses(s, t)) return false;
    s.warp.factor = t.factor;
    s.warp.on = t.on;
    I.dirty(s);
    return true;
  };

  /* Steam this step's warp will burn (sim.step reads it before the trains run, so the Lungs' breathing this step can
     land in the tank on top of a full one and pay for the burn, instead of being clamped away first) */
  body.warpBurn = function (s, dt) {
    var w = s.warp;
    if (!w.on || !has(s, LUNGS) || I.mods(s).noWarp) return 0;
    return body.warpDrain(w.factor) * dt;
  };
  /* the fraction (0..1) of a step of dt real seconds that the Steam in the tank plus this step's breathing pays for
     at the selected factor: sim.step scales the warp by it, so a step in which the tank runs dry is not warped whole */
  body.warpCover = function (s, dt) {
    var w = s.warp;
    if (!w.on || !has(s, LUNGS) || I.mods(s).noWarp) return 0;
    var need = body.warpDrain(w.factor) * dt;
    if (!(need > 0) || s.res.steam.gte(need)) return 1;
    var have = s.res.steam.add(body.steamRate(s).mul(dt));
    if (have.gte(need)) return 1;
    return have.toNumber() / need;
  };

  /* a new notch: the Lungs sustain a faster warp than they have this Awakening */
  function announceNotch(s, factor, held) {
    var w = s.warp;
    var msg = (factor === B.WARP_MIN && !held) ? 'The Lungs sustain ×' + factor + ' time warp. Set it in the Lungs.'
      : 'Your Lungs now sustain ×' + factor + '. ' + (held ? 'The Governor holds ×' + factor + '.' : w.on ? 'Time warp is at ×' + w.factor + '.' : 'Time warp is off.');
    I.emit('warpNotch', { factor: factor, held: held, on: !!w.on, cur: w.factor, msg: msg });
    /* a Lucid player's Lungs run through every notch in the first seconds of each Awakening, once a minute with the Pendulum: the chip shows it, no toast */
    if (!s.lucid) I.emit('toast', { msg: msg });
  }

  /* every step: the Governor, the notch record, then burn Steam while warping, switch warp off when dry or illegal, and keep Steam inside the tank */
  function warpHook(s, dt) {
    var w = s.warp;
    var st = s.res.steam;
    var M = I.mods(s);
    var gov = govActive(s, M), sus = 1;
    if (gov || (!s._offline && has(s, LUNGS) && !M.noWarp)) sus = susCached(s, M);
    if (gov && sus >= B.WARP_MIN && (!w.on || w.factor < sus)) {          // off, or below what the Lungs sustain: set to it and switch on (a burst above it is left alone)
      w.factor = sus; w.on = true;
      I.dirty(s);
    }
    if (!s._offline && has(s, LUNGS) && !M.noWarp) {                      // notches are told on live steps only; offline growth is told as one on the first live step
      if (w.best < 0) w.best = sus;                                       // a migrated save: read the record silently
      else if (sus >= B.WARP_MIN && sus > w.best) { w.best = sus; announceNotch(s, sus, gov); }
    }
    if (w.on) {
      if (!has(s, LUNGS) || M.noWarp) {                    // Awaken took the Lungs, or a Dream forbids warp
        w.on = false;
        I.dirty(s);
      } else {
        w.factor = clampFactor(w.factor);
        var need = body.warpDrain(w.factor) * dt;
        if (st.lt(need)) {
          st = s.res.steam = BN.ZERO;
          if (gov && sus >= B.WARP_MIN) {                 // the Governor never lets a dry tank stop warp: back down to what the Lungs sustain
            if (w.factor > sus) {
              w.factor = sus;
              I.dirty(s);
              if (!s._offline) I.emit('toast', { msg: 'Steam ran low. Warp is back to ×' + sus + '.', kind: 'warn' });
            }
          } else {
            w.on = false;
            I.dirty(s);
            if (!s._offline) I.emit('toast', { msg: 'The ' + PARTS[LUNGS].resName + ' has run dry. Time warp off.', kind: 'warn' });
          }
        } else {
          st = s.res.steam = st.sub(need);
        }
      }
    }
    if (st.m !== 0) { var cap = body.steamCap(s); if (st.gt(cap)) s.res.steam = cap; }
  }
  I.hooks.step.push(warpHook);

  function fmtP(x) {
    try { if (I.fmt) return I.fmt(x); } catch (e) { /* fall through */ }
    return String(BN.from(x).toNumber());
  }
  /* The standing warp chip: { f: the big text, sub: the small one, cls } from the Lungs on, null without them or while a Dream forbids
     warp. cls 'off' ("Warp off" + "x4 sustained"), 'below' (on, under what the Lungs sustain), 'at' ("x4" + "held" by the Governor or
     "sustained"), 'burst' (above it, paid from the tank: "x6" + "2.1e5 Steam"). Tapping it opens the Lungs. */
  body.warpChip = function (s) {
    if (!has(s, LUNGS) || I.mods(s).noWarp) return null;
    var sus = body.warpSustain(s), w = s.warp, g = body.governor(s);
    var sustained = sus >= B.WARP_MIN ? '×' + sus + ' sustained' : 'none sustained';
    if (!w.on && sus < B.WARP_MIN) return null;          // nothing sustained and nothing running: no chip until the first notch
    if (!w.on) return { f: 'Warp off', sub: sustained, cls: 'off' };
    var f = '×' + w.factor;
    if (w.factor < sus) return { f: f, sub: sustained, cls: 'below' };
    if (w.factor === sus) return { f: f, sub: g.holding ? 'held' : 'sustained', cls: 'at' };
    return { f: f, sub: fmtP(s.res.steam) + ' ' + PARTS[LUNGS].resName, cls: 'burst' };
  };
  /* the next notch the Lungs have not reached: { factor, drain: Steam/s it costs, rate: BN Steam/s now, frac: 0..1 how far the
     breathing is from it (the bar is log: each notch is WARP_DRAIN_GROWTH x) }, or null when the Lungs sustain the fastest warp (or are absent) */
  body.warpNext = function (s) {
    if (!has(s, LUNGS)) return null;
    var sus = body.warpSustain(s);
    if (sus >= B.WARP_MAX) return null;
    var next = sus >= B.WARP_MIN ? sus + 1 : B.WARP_MIN;
    var drain = body.warpDrain(next), rate = body.steamRate(s);
    var f = rate.m === 0 ? 0 : 1 + (rate.log10() - Math.log10(drain)) / Math.log10(B.WARP_DRAIN_GROWTH);
    return { factor: next, drain: drain, rate: rate, frac: f < 0 ? 0 : (f > 1 ? 1 : f) };
  };

  /* ====================================================================== */
  /* Mind (Head)                                                            */
  /* ====================================================================== */

  /* prerequisites met: the Head is built and every req node is owned (says nothing about cost or ownership) */
  body.mindAvail = function (s, id) {
    var d = mindDef(id);
    if (!d || !has(s, HEAD)) return false;
    for (var k = 0; k < d.req.length; k++) if (!s.mind[d.req[k]]) return false;
    return true;
  };
  function mindLocked(s, d) {
    if (!d) return 'No such thought';
    if (!has(s, HEAD)) return 'Requires ' + PARTS[HEAD].name;
    var missing = [];
    for (var k = 0; k < d.req.length; k++) {
      if (!s.mind[d.req[k]]) { var r = mindDef(d.req[k]); missing.push(r ? r.name : d.req[k]); }
    }
    return missing.length ? 'Requires ' + listNames(missing) : null;
  }
  I.infos.mind = function (s, a) {
    var d = mindDef(a.id);
    if (d && s.mind[d.id]) return { n: 0, max: true, locked: null };
    var locked = mindLocked(s, d);
    return { n: locked ? 0 : 1, max: false, locked: locked };
  };
  I.costs.mind = function (s, a) {
    var d = mindDef(a.id);
    return d && !s.mind[d.id] ? { res: 'thought', amt: BN.from(d.cost) } : null;
  };
  I.cans.mind = function (s, a) {
    var d = mindDef(a.id);
    return !!d && !s.mind[d.id] && !mindLocked(s, d) && s.res.thought.gte(d.cost);
  };
  I.actions.mind = function (s, a) {
    var d = mindDef(a.id);
    if (!d || s.mind[d.id] || mindLocked(s, d) || s.res.thought.lt(d.cost)) return false;
    s.res.thought = s.res.thought.sub(d.cost);
    s.mind[d.id] = true;
    I.dirty(s);
    I.emit('buy', { k: 'mind', id: d.id, n: 1 });
    return true;
  };

  /* ====================================================================== */
  /* read-outs for the UI                                                   */
  /* ====================================================================== */

  /* how many of BAL.REACH_AT (Auto-Temper, Auto-Rewind, the Governor, Auto-Overhaul) Reach has crossed: 0..4 */
  body.reachStage = function (s) {
    if (!has(s, RARM)) return 0;
    var l = s.res.reach.l1p(), n = 0;
    for (var k = 0; k < B.REACH_AT.length; k++) if (l >= B.REACH_AT[k]) n++;
    return n;
  };
  /* how many Journeys the Miles have opened (same log10(1 + x) measure as the Reach thresholds) */
  body.journeySlots = function (s) {
    if (!has(s, LEGS)) return 0;
    var l = s.res.miles.l1p(), n = 0;
    for (var k = 0; k < B.JOURNEYS.length; k++) if (l >= B.JOURNEYS[k].atE) n++;
    return n;
  };
  /* how many Vertebrae are in place: 0 until the Spine is built */
  body.vertebrae = function (s) {
    if (!has(s, SPINE)) return 0;
    var n = 0, c = body.spineE(s);
    for (var k = 0; k < B.VERTEBRAE.length; k++) if (I.sim.vertE(s, k) <= c) n++;
    return n;
  };
  /* what the Vertebrae are measured on: log10(1 + Blueprints earned in this Awakening) */
  body.spineE = function (s) { return s.tot.blueprintsAw ? s.tot.blueprintsAw.l1p() : 0; };
})(globalThis.IDOL = globalThis.IDOL || {});
