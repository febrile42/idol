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

  /* the Steam tank size */
  body.steamCap = function (s) { return BN.from(B.STEAM_CAP * I.mods(s).steamCap); };

  function clampFactor(f, fallback) {
    f = Math.round(+f);
    if (!(f === f)) f = fallback === undefined ? B.WARP_MIN : fallback;
    return f < B.WARP_MIN ? B.WARP_MIN : (f > B.WARP_MAX ? B.WARP_MAX : f);
  }
  body.clampWarpFactor = function (f) { return clampFactor(f); };

  /* Steam burnt per real second at a given warp factor */
  body.warpDrain = function (factor) {
    return (clampFactor(factor) - 1) * B.WARP_DRAIN;
  };
  /* real seconds of warp the tank currently holds at the selected factor (Infinity when it costs nothing) */
  body.warpSecs = function (s) {
    var d = body.warpDrain(s.warp.factor);
    return d > 0 ? s.res.steam.toNumber() / d : Infinity;
  };
  /* why warp cannot be switched ON right now, or null */
  body.warpLocked = function (s) {
    if (!has(s, LUNGS)) return 'Requires ' + PARTS[LUNGS].name;
    if (I.mods(s).noWarp) return 'Time stands still in this Dream';
    if (s.res.steam.m === 0) return 'Out of ' + PARTS[LUNGS].resName;
    return null;
  };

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
  I.infos.warp = function (s, a) {
    var t = warpTarget(s, a || {});
    var locked = null;
    if (!t) locked = body.warpLocked(s) || 'Time warp is unavailable';
    return { n: t ? 1 : 0, max: false, locked: locked };
  };
  I.costs.warp = function () { return null; };
  I.cans.warp = function (s, a) { return !!warpTarget(s, a || {}); };
  I.actions.warp = function (s, a) {
    var t = warpTarget(s, a);
    if (!t) return false;
    s.warp.factor = t.factor;
    s.warp.on = t.on;
    I.dirty(s);
    return true;
  };

  /* every step: keep Steam inside the tank, burn it while warping, switch warp off when dry or illegal */
  function warpHook(s, dt) {
    var w = s.warp;
    var cap = B.STEAM_CAP * I.mods(s).steamCap;
    var st = s.res.steam;
    if (st.m !== 0 && st.toNumber() > cap) st = s.res.steam = BN.from(cap);
    if (!w.on) return;
    var M = I.mods(s);
    if (!has(s, LUNGS) || M.noWarp) {                      // Awaken took the Lungs, or a Dream forbids warp
      w.on = false;
      I.dirty(s);
      return;
    }
    w.factor = clampFactor(w.factor);
    var need = (w.factor - 1) * B.WARP_DRAIN * dt;
    if (st.lte(need)) {
      s.res.steam = BN.ZERO;
      w.on = false;
      I.dirty(s);
      if (!s._offline) I.emit('toast', { msg: 'The ' + PARTS[LUNGS].resName + ' has run dry. Time warp off.', kind: 'warn' });
      return;
    }
    s.res.steam = st.sub(need);
  }
  I.hooks.step.push(warpHook);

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

  /* how many of BAL.REACH_AT (Auto-Temper, Auto-Rewind, Auto-Overhaul) Reach has crossed: 0..3 */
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
    var n = 0, c = s.counts.overhauls;
    for (var k = 0; k < B.VERTEBRAE.length; k++) if (B.VERTEBRAE[k].at <= c) n++;
    return n;
  };
})(globalThis.IDOL = globalThis.IDOL || {});
