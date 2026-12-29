/* idol — the Clocktower (layer 4): tower wheels, swings, the twelve Hours, the Pendulum, Complications, Quarter Bells and
   Change Ringing. DOM-free, deterministic (no clocks, no Math.random). Every number is in I.BAL.TOWER. See CLOCKTOWER.md 4-6.
   Exports I.tower. Registers the actions towerWheel, strike, compBuy, compMount, compUp, pendSet, pealStart, pealEnd.
   05-layers calls T.swing (inside a real Awaken) and T.pendTry (every automation pass); 04-sim folds the tower's modifiers. */
(function (I) {
  'use strict';
  var BN = I.BN;
  var B = I.BAL;
  var W = B.TOWER;
  var ZERO = BN.ZERO, ONE = BN.ONE;
  var EPS = 1e-12;                       // guards floor() against float noise at exact powers

  var T = I.tower = I.tower || {};

  function byId(list, id) {
    for (var k = 0; k < list.length; k++) if (list[k].id === id) return list[k];
    return null;
  }
  function whole(x) { return x.e >= 15 ? x : x.mul(1 + EPS).floor(); }
  /* Sparks and Chimes are whole numbers: drop the float noise a subtraction leaves (87 - 27 = 59.99999999999999) */
  function snap(x) {
    if (x.m === 0 || x.e >= 15) return x;
    return BN.from(Math.round(x.toNumber()));
  }
  function log10of(x) { return x.m === 0 ? 0 : x.log10(); }
  function fmt(x) { return I.fmt ? I.fmt(x) : String(BN.from(x).toNumber()); }
  function hourIs(s, n) { return T.open(s) && s.tower.hour >= n; }
  function hourText(n) { return 'Strike Hour ' + W.HOURS[n - 1].roman + ' first'; }

  T.open = function (s) { return !!s.lucid && !!s.tower; };

  /* ====================================================================== */
  /* wheels                                                                 */
  /* ====================================================================== */

  /* price of n levels from the wheel's present level: a geometric sum, in whole Sparks */
  function sumCost(d, lvl, n) {
    var first = BN.from(d.baseCost).mul(BN.from(d.growth).pow(lvl));
    return whole(n === 1 ? first : first.mul(BN.from(d.growth).pow(n).sub(1)).div(d.growth - 1));
  }
  function afford(d, lvl, budget) {
    if (budget.lt(sumCost(d, lvl, 1))) return 0;
    var n = Math.max(1, Math.floor(budget.mul(d.growth - 1).div(sumCost(d, lvl, 1)).l1p() / Math.log10(d.growth)));
    while (n > 1 && sumCost(d, lvl, n).gt(budget)) n--;
    while (sumCost(d, lvl, n + 1).lte(budget)) n++;
    return n;
  }
  /* why wheel i cannot be bought yet, or null: it opens when the wheel inside it reaches WHEEL_UNLOCK_LVL */
  T.wheelLocked = function (s, i) {
    if (!W.WHEELS[i]) return 'No such wheel';
    if (!T.open(s)) return 'Become Lucid first';
    var ws = s.tower.wheels;
    if (i === 0 || ws[i].lvl > 0 || ws[i - 1].lvl >= W.WHEEL_UNLOCK_LVL) return null;
    return 'Needs ' + W.WHEELS[i - 1].name + ' at level ' + W.WHEEL_UNLOCK_LVL;
  };
  /* n: a count, 'max' or undefined (the player's buy mode). Like the gears, a count is all or nothing. */
  function wheelPlan(s, i, n) {
    var locked = T.wheelLocked(s, i), d = W.WHEELS[i];
    if (!d) return { n: 0, batch: 1, locked: locked, cost: null };
    var want = n === undefined ? s.buyMode : n;
    var lvl = s.tower ? s.tower.wheels[i].lvl : 0;
    var can = (locked || !s.res.sparks) ? 0 : afford(d, lvl, s.res.sparks);
    var batch = want === 'max' ? Math.max(1, can) : (want >= 1 ? Math.floor(want) : 1);
    return { n: can >= batch ? batch : 0, batch: batch, locked: locked, cost: sumCost(d, lvl, batch) };
  }
  T.wheelCost = function (s, i, n) { return wheelPlan(s, i, n === undefined ? 1 : n).cost; };

  I.infos.towerWheel = function (s, a) { var p = wheelPlan(s, a.i, a.n); return { n: p.n, max: false, locked: p.locked, batch: p.batch }; };
  I.costs.towerWheel = function (s, a) { var p = wheelPlan(s, a.i, a.n); return p.cost ? { res: 'sparks', amt: p.cost } : null; };
  I.cans.towerWheel = function (s, a) { return wheelPlan(s, a.i, a.n).n > 0; };
  I.actions.towerWheel = function (s, a) {
    var p = wheelPlan(s, a.i, a.n);
    if (p.n <= 0) return false;
    s.res.sparks = snap(s.res.sparks.sub(p.cost));
    s.tower.wheels[a.i].lvl += p.n;
    I.dirty(s);
    I.emit('buy', { k: 'towerWheel', i: a.i, n: p.n });
    return p.n;
  };

  /* ====================================================================== */
  /* the swing                                                              */
  /* ====================================================================== */

  /* what this Awakening's height is worth to a swing: 1 at the limit, x10 every DEPTH_DIV orders past it */
  T.depth = function (s) {
    var past = log10of(s.tot.ticksAwaken) - Math.floor(B.CAP_E);
    return past > 0 ? BN.pow10(past / W.DEPTH_DIV) : ONE;
  };
  /* how wide a swing now would be: 1 a minute after the last Awaken, so quick Awakens are small swings and slow ones wide */
  T.arc = function (s) { return Math.min(s.time.awaken / W.ARC_SECS, W.ARC_MAX) * I.mods(s).arc; };
  /* Quarter Bells: pos = swings since the last quarter (0..3), next = the coming swing is the one that counts QUARTER_MULT.
     What the quarter adds goes by the average width of its QUARTER_EVERY swings, not by its own (plan): a run of taps and then one wide
     swing on the Bells pays no more than even swings, and a narrow swing there wastes nothing. */
  T.quarter = function (s) {
    var open = hourIs(s, W.QUARTER_HOUR), pos = open ? s.tower.swings % W.QUARTER_EVERY : 0;
    return { open: open, pos: pos, next: open && pos === W.QUARTER_EVERY - 1 };
  };

  /* what an installed wheel behind the first has over the growth it saved (`mult`, from 1): it starts at WHEEL_START. Never saved, so
     every wheel already owned has it too */
  function head(k, lvl) { return k > 0 && lvl > 0 ? W.WHEEL_START - 1 : 0; }
  /* the multiplier wheel i works at, with `add` more levels on it */
  T.wheelMult = function (s, i, add) { var w = s.tower.wheels[i]; return w.mult.add(head(i, w.lvl + (add || 0))); };
  /* what a swing `arc` wide does to the wheels: how much each multiplier grows, and where it ends. add = levels more on wheel i */
  function turn(ws, arc, i, add) {
    var mult = [], grow = [], up = ONE;
    for (var k = ws.length - 1; k >= 0; k--) {
      var lvl = ws[k].lvl + (k === i ? add : 0);
      grow[k] = up.mul(W.WHEELS[k].gain * lvl * arc);
      mult[k] = ws[k].mult.add(grow[k]);
      up = mult[k].add(head(k, lvl));
    }
    return { mult: mult, grow: grow };
  }
  /* what wheel i does in a x1 swing at this height, with no quarter: the first wheel's Strokes, any other wheel's own growth.
     add = levels more on it. The wheel rows show this now and after the purchase on offer. */
  T.wheelYield = function (s, i, add) {
    var ws = s.tower.wheels, t = turn(ws, 1, i, add || 0);
    return i ? t.grow[i] : t.mult[0].mul(ws[0].lvl + (add || 0)).mul(T.depth(s)).mul(I.mods(s).strokes);
  };
  /* one swing on paper: the wheels' new multipliers, outermost first, and the Strokes they add */
  function plan(s) {
    var arc = T.arc(s), q = T.quarter(s).next, ws = s.tower.wheels, mult = turn(ws, arc).mult;
    var width = q ? arc + (W.QUARTER_MULT - 1) * (s.tower.wide + arc) / W.QUARTER_EVERY : arc;
    return { mult: mult, quarter: q, arc: arc, strokes: mult[0].mul(ws[0].lvl * width).mul(T.depth(s)).mul(I.mods(s).strokes) };
  }
  T.swingPreview = function (s) { return T.open(s) ? plan(s).strokes : ZERO; };

  /* Called by L.reset for a real Awaken only, before the wipe (a Dream's, Journey's or Peal's entry and exit never get here).
     Returns { ev: the `swing` event's payload, carry: BN Ticks the Fusee hands to the new Awakening }, or null before Lucid. */
  T.swing = function (s) {
    if (!T.open(s)) return null;
    var t = s.tower, p = plan(s), carry = I.mods(s).carry;
    for (var k = 0; k < t.wheels.length; k++) t.wheels[k].mult = p.mult[k];
    t.strokes = t.strokes.add(p.strokes);
    (s._beats || (s._beats = [])).push([s.time.played, p.strokes]);
    if (s._beats.length > W.PACE_SWINGS + 1) s._beats.shift();
    t.swings++;
    t.swingsTotal++;
    t.wide = t.swings % W.QUARTER_EVERY ? t.wide + p.arc : 0;
    t.moon = (t.moon + Math.min(p.arc, 1)) % W.MOON_SWINGS;   // a narrow swing turns the moon less, so taps cannot hurry it to the full
    t.lastE = log10of(s.tot.ticksAwaken);
    I.dirty(s);
    return { ev: { strokes: p.strokes, quarter: p.quarter, n: t.swings },
             carry: carry > 0 ? BN.pow10(Math.min(t.lastE * carry, W.CARRY_CAP_E)) : ZERO };
  };

  /* ====================================================================== */
  /* the dial                                                               */
  /* ====================================================================== */

  /* the Hour being climbed to (its `at` is null when it is not built yet), or null past Midnight */
  T.hourDef = function (s) { return W.HOURS[s.tower ? s.tower.hour : 0] || null; };
  /* Strokes that strike it, or null: an Hour that is not built has no target, and none is ever shown */
  T.hourAt = function (s) {
    var d = T.hourDef(s);
    return T.open(s) && d && s.tower.hour < W.HOURS_BUILT ? BN.from(d.at) : null;
  };
  /* the minute hand: 0..1, a root of the way there, so that the first swing already moves it and the late ones still do.
     more (BN, optional): where it would stand with that many Strokes added. */
  T.progress = function (s, more) {
    var at = T.hourAt(s), have = more ? s.tower.strokes.add(more) : s.tower.strokes;
    if (!at || have.isZero()) return 0;
    return I.util.clamp(Math.pow(10, (have.log10() - at.log10()) * W.HAND_POW), 0, 1);
  };
  /* Strokes a minute (BN), over the last PACE_SWINGS swings; before there are three, what the coming swing is worth for its time.
     A player who stops swinging sees it fall: waiting past twice the usual gap counts as time. */
  T.pace = function (s) {
    if (!T.open(s)) return ZERO;
    var l = s._beats, n = l ? l.length : 0, sum = ZERO, k, span, late;
    if (n >= 3) {
      for (k = 1; k < n; k++) sum = sum.add(l[k][1]);
      span = l[n - 1][0] - l[0][0];
      late = s.time.played - l[n - 1][0] - 2 * span / (n - 1);
      return sum.mul(60 / Math.max(1, span + Math.max(0, late)));
    }
    return s.time.awaken >= 1 ? T.swingPreview(s).mul(60 / s.time.awaken) : ZERO;
  };
  /* seconds to the Hour at that pace, or null: nothing to strike, ready already, or no pace yet */
  T.eta = function (s) {
    var at = T.hourAt(s), p = at && !T.canStrike(s) ? T.pace(s) : ZERO;
    return p.isZero() ? null : at.sub(s.tower.strokes).div(p).toNumber() * 60;
  };
  T.canStrike = function (s) { var at = T.hourAt(s); return !!at && s.tower.strokes.gte(at); };
  /* Chimes a Strike would pay right now; ZERO while it cannot be struck */
  T.chimeGain = function (s) {
    if (!T.canStrike(s)) return ZERO;
    var over = s.tower.strokes.div(T.hourAt(s)).pow(W.OVERSHOOT_POW);
    return over.mul(T.hourDef(s).chimes * T.pealBonus(s)).mul(1 + EPS).floor();
  };

  I.costs.strike = function () { return null; };
  I.cans.strike = function (s) { return T.canStrike(s); };
  I.infos.strike = function (s) {
    var ok = T.canStrike(s), at = T.hourAt(s), d = T.hourDef(s);
    var why = ok ? null : !T.open(s) ? 'Become Lucid first' : at ? 'Reach ' + fmt(at) + ' Strokes' : d ? 'Hour ' + d.roman + ' is still being built' : 'Midnight has struck';
    return { n: ok ? 1 : 0, max: false, locked: why };
  };
  /* Takes the Sparks held, the wheels and the Strokes; everything else stays. It does not Awaken. */
  I.actions.strike = function (s) {
    if (!T.canStrike(s)) return false;
    var t = s.tower, pay = T.chimeGain(s);
    s.res.sparks = ZERO;
    t.wheels = I.newTower().wheels;
    t.strokes = ZERO;
    s._beats = null;
    t.swings = 0;
    t.wide = 0;
    t.hour++;
    I.sim.addRes(s, 'chimes', pay);
    s.res.chimes = snap(s.res.chimes);
    I.dirty(s);
    I.emit('strike', { hour: t.hour, chimes: pay });
    return true;
  };

  /* ====================================================================== */
  /* Hour I: the Pendulum                                                   */
  /* ====================================================================== */

  /* a Journey, Dream or Peal is under way: Awakens swing nothing */
  T.resting = function (s) { return inRun(s); };
  function inRun(s) { return !!(s.journeys.active || s.dreams.active || s.tower.peal.active); }
  /* The climb runs itself: a hundred Overhauls and thousands of Tempers a minute, and the whole body rebuilt after each Awaken. 11-audio
     and 21-fx then leave out the scenes, flashes and chords of whatever the player did not do; on every tab they would bury the screen. */
  T.quiet = function (s) { return T.open(s) && (s.auto.overhaul.on || (hourIs(s, W.PEND_HOUR) && s.tower.pend.on)); };
  /* the player's switch: parts go in with no scene. A setting, so no reset touches it; offered once the body is rebuilt every few minutes */
  T.skipBuilds = function (s) { return T.open(s) && !!s.settings.skipBuilds; };
  function lenDef(s) { return byId(W.LENGTHS, s.tower.pend.len); }
  function targetE(s) { return B.CAP_E + lenDef(s).past; }
  /* the climb has gained less than STALL_ORDERS in STALL_SECS: any length swings, so none can hang */
  function stalled(s) {
    var p = s.tower.pend;
    return s.time.awaken - p.bestT >= W.STALL_SECS && log10of(s.tot.ticksAwaken) < p.bestE + W.STALL_ORDERS;
  }
  /* The automation a hands-off Awakening needs and does not have, as one line of text, or null */
  function handsText(s) {
    var A = s.auto, C = s.creatures;
    if (!C.beetle || !C.moth) return 'Needs the ' + (C.beetle ? 'Moth' : 'Beetle') + ' to run without you';
    if (!A.overhaul.on) return 'Auto-Overhaul is off';
    if (!A.rewind.on) return 'Auto-Rewind is off';
    if (!A.parts.on) return 'The part auto-builder is off';
    if (!A.trains.on) return 'The train auto-buyer is off';
    return null;
  }
  /* etaText: time to the next swing, going by how long the last automatic one of this length took (its `secs` before the first);
     null when that is past.
     hands: what is switched off or missing that a hands-off climb needs (null when nothing is) */
  T.pendulum = function (s) {
    var open = hourIs(s, W.PEND_HOUR), p = open ? s.tower.pend : null;
    var left = p && p.on && !inRun(s) ? Math.max(p.run, lenDef(s).secs) - s.time.awaken : 0;
    return { open: open, on: !!p && p.on, left: Math.max(0, left), secs: p ? lenDef(s).secs : 0, len: p ? p.len : W.LENGTHS[0].id, targetE: p ? targetE(s) : B.CAP_E,
             etaText: left > 0 && I.fmtTime ? I.fmtTime(left) : null, hands: p ? handsText(s) : null };
  };
  /* Awaken if the Pendulum is due; true when it did. L's automation pass asks before it Rewinds or Overhauls: on a long offline step
     those would spend the Ticks before anything saw them at the limit. */
  T.pendTry = function (s) {
    if (!hourIs(s, W.PEND_HOUR) || !s.tower.pend.on || inRun(s) || !I.layers.canAwaken(s)) return false;
    var p = s.tower.pend, d = lenDef(s);
    if (s.time.awaken < d.secs || (d.past > 0 && log10of(s.tot.ticksAwaken) < targetE(s) && !stalled(s))) return false;
    var run = s.time.awaken;
    s._autoReset = true;                                  // the `reset` event says the Pendulum did it
    try { if (!I.act(s, { k: 'awaken' })) return false; } finally { delete s._autoReset; }
    p.run = run;
    return true;
  };

  I.costs.pendSet = function () { return null; };
  I.infos.pendSet = function (s) { var ok = hourIs(s, W.PEND_HOUR); return { n: ok ? 1 : 0, max: false, locked: ok ? null : hourText(W.PEND_HOUR) }; };
  I.cans.pendSet = function (s, a) { return hourIs(s, W.PEND_HOUR) && (a.len === undefined || !!byId(W.LENGTHS, a.len)); };
  I.actions.pendSet = function (s, a) {
    if (!I.cans.pendSet(s, a) || (a.on === undefined && a.len === undefined)) return false;
    var p = s.tower.pend;
    if (a.len !== undefined && a.len !== p.len) { p.len = a.len; p.run = 0; }
    if (a.on !== undefined) {
      /* switching it on arms the Rewinds and Overhauls it needs to climb by itself; the player's rules for them stay, and either
         can be switched off again */
      if (a.on && !p.on) { s.auto.rewind.on = true; s.auto.overhaul.on = true; }
      p.on = !!a.on;
    }
    return true;
  };

  /* ====================================================================== */
  /* Hour II: Complications                                                 */
  /* ====================================================================== */

  T.comp = function (id) { return byId(W.COMPS, id); };
  T.slotsOpen = function (s) {
    var n = 0;
    for (var k = 0; k < W.SLOT_HOURS.length; k++) if (hourIs(s, W.SLOT_HOURS[k])) n++;
    return n;
  };
  T.mounted = function (s, id) { return T.open(s) && !!id && s.tower.slots.indexOf(id) >= 0; };
  /* how strongly it works: its wear, and `up` more for each level bought. lvl (optional): what it would be at that level */
  T.strength = function (s, id, lvl) {
    var c = s.tower && s.tower.comps[id], d = T.comp(id);
    return (W.WEAR_MIN + (1 - W.WEAR_MIN) * (c ? c.wear : 0)) * (1 + (d ? d.up : 0) * (lvl === undefined ? (c ? c.lvl : 0) : lvl));
  };
  /* the Moonphase: mult = what it does to the coming swing (1 when not mounted), phase 0 new, 0.5 full */
  T.moon = function (s) {
    var n = s.tower ? s.tower.moon : 0;
    return { mult: T.mounted(s, 'moonphase') ? W.moonMult(T.strength(s, 'moonphase'), n) : 1, phase: n / W.MOON_SWINGS };
  };
  /* the tower's share of I.mods (04-sim calls it last): [effects, strength] pairs in force */
  /* what every struck Hour gives back to the Idol: its Ticks are raised to this power. A plain multiplier would
     not be felt: at Lucid x2 speed adds 3 zeros to a climb of 370, and the climb to the limit takes a second already */
  T.hourPow = function (n) { return 1 + W.HOUR_POW * n; };
  var HOUR_EFF = [['tickPow', function (n, s) { return T.hourPow(s.tower.hour); }]];
  T.effects = function (s) {
    var out = [];
    if (!T.open(s)) return out;
    if (hourIs(s, W.PEND_HOUR)) out.push([W.PEND_EFF, 1]);
    if (s.tower.hour) out.push([HOUR_EFF, 1]);
    for (var k = 0; k < s.tower.slots.length; k++) {
      var d = T.comp(s.tower.slots[k]);
      if (d) out.push([d.eff, T.strength(s, d.id)]);
    }
    return out;
  };

  function compState(s, a) {
    var d = T.comp(a.id), own = !!(d && s.tower && s.tower.comps[d.id].own);
    return { def: d, own: own, locked: !d ? 'No such Complication' : T.slotsOpen(s) ? null : hourText(W.SLOT_HOURS[0]) };
  }
  I.costs.compBuy = function (s, a) { var c = compState(s, a); return c.def && !c.own ? { res: 'chimes', amt: BN.from(c.def.cost) } : null; };
  I.infos.compBuy = function (s, a) { var c = compState(s, a); return { n: c.own || c.locked ? 0 : 1, max: c.own, locked: c.locked }; };
  I.actions.compBuy = function (s, a) {
    if (!I.can(s, a)) return false;
    s.res.chimes = snap(s.res.chimes.sub(T.comp(a.id).cost));
    s.tower.comps[a.id].own = true;
    I.dirty(s);
    I.emit('buy', { k: 'compBuy', id: a.id, n: 1 });
    return true;
  };

  /* one level of an owned Complication, mounted or not. Kept for good, like the Complication itself */
  I.costs.compUp = function (s, a) {
    var c = compState(s, a), l = c.own ? s.tower.comps[a.id].lvl : 0;
    return c.own && l < W.COMP_UP_MAX ? { res: 'chimes', amt: BN.from(c.def.cost * Math.pow(W.COMP_UP_GROWTH, l)) } : null;
  };
  I.infos.compUp = function (s, a) {
    var c = compState(s, a), max = c.own && s.tower.comps[a.id].lvl >= W.COMP_UP_MAX;
    return { n: c.locked || !c.own || max ? 0 : 1, max: max, locked: c.locked || (c.own ? null : 'Not owned yet') };
  };
  I.actions.compUp = function (s, a) {
    if (!I.can(s, a)) return false;
    s.res.chimes = snap(s.res.chimes.sub(I.costOf(s, a).amt));
    s.tower.comps[a.id].lvl++;
    I.dirty(s);
    I.emit('buy', { k: 'compUp', id: a.id, n: 1 });
    return true;
  };

  /* Free, any time, nothing lost. slot omitted: the first empty one, else the first. Mounting a mounted one moves it, and whatever sat
     in its new slot takes the old. */
  function mountSlot(s, a) {
    var open = T.slotsOpen(s), sl = s.tower ? s.tower.slots : [];
    if (a.slot !== undefined) return a.slot === Math.floor(a.slot) && a.slot >= 0 && a.slot < open ? a.slot : -1;
    for (var k = 0; k < open; k++) if (!sl[k]) return k;
    return open ? 0 : -1;
  }
  I.costs.compMount = function () { return null; };
  I.infos.compMount = function (s, a) {
    var why = null;
    if (!T.slotsOpen(s)) why = hourText(W.SLOT_HOURS[0]);
    else if (mountSlot(s, a) < 0) why = 'No such slot';
    else if (a.id && !compState(s, a).own) why = 'Not owned yet';
    return { n: why ? 0 : 1, max: false, locked: why };
  };
  I.actions.compMount = function (s, a) {
    if (I.info(s, a).locked) return false;
    var sl = s.tower.slots, to = mountSlot(s, a), id = a.id || null, from = id ? sl.indexOf(id) : -1;
    if (sl[to] === id) return false;
    if (from >= 0) sl[from] = sl[to];
    sl[to] = id;
    I.dirty(s);
    I.emit('comp', { id: id, slot: to });
    return true;
  };

  /* ====================================================================== */
  /* Hour IV: Change Ringing                                                */
  /* ====================================================================== */

  T.changes = function () { return W.CHANGES; };
  /* how many changes a list of ids holds, or 0 when it is not a Peal: PEAL_MIN or more known changes, none twice */
  T.pealSize = function (ids) {
    if (!Array.isArray(ids) || ids.length < W.PEAL_MIN) return 0;
    for (var k = 0; k < ids.length; k++) if (!byId(W.CHANGES, ids[k]) || ids.indexOf(ids[k]) !== k) return 0;
    return ids.length;
  };
  /* the live score: it only ever climbs, because Ticks earned this Awakening only do */
  T.pealScore = function (s) {
    return T.open(s) && s.tower.peal.active ? T.pealSize(s.tower.peal.active) * s.tot.ticksAwaken.l1p() : 0;
  };
  /* the changes ringing now whose record the live score beats */
  T.pealRaises = function (s) {
    var sc = T.pealScore(s), p = s.tower.peal;
    return sc > 0 ? p.active.filter(function (id) { return sc > p.best[id]; }) : [];
  };
  /* what one change's record adds to the multiplier below */
  T.pealShare = function (score) { return score > 0 ? W.PEAL_SHARE * Math.pow(score, W.PEAL_POW) : 0; };
  /* what every later Strike's Chimes are multiplied by; live: as if the Peal were rung out now */
  T.pealBonus = function (s, live) {
    var x = 1, sc = live ? T.pealScore(s) : 0, on = sc > 0 ? s.tower.peal.active : [];
    if (s.tower) for (var id in s.tower.peal.best) x += T.pealShare(Math.max(s.tower.peal.best[id], on.indexOf(id) >= 0 ? sc : 0));
    return x;
  };
  function pealLocked(s) {
    if (!hourIs(s, W.PEAL_HOUR)) return hourText(W.PEAL_HOUR);
    if (s.tower.peal.active) return 'Ring out of this Peal first';
    if (s.journeys.active) return 'Finish your current Journey first';
    if (s.dreams.active) return 'Finish your current Dream first';
    return null;
  }
  /* the same wipe a Dream's entry and exit do: an Awaken's reset with nothing paid and nothing counted */
  function pealReset(s) {
    I.dirty(s);                                          // the rules must be in I.mods before the reset reads them
    I.layers.reset(s, 'awaken', { noGain: true, challenge: 'peal' });
  }
  I.costs.pealStart = function () { return null; };
  I.infos.pealStart = function (s, a) {
    var why = pealLocked(s) || (T.pealSize(a.changes) > 0 ? null : 'Choose ' + W.PEAL_MIN + ' or more changes');
    return { n: why ? 0 : 1, max: false, locked: why };
  };
  I.actions.pealStart = function (s, a) {
    if (I.info(s, a).locked) return false;
    s.tower.peal.active = a.changes.slice();
    pealReset(s);
    I.emit('peal', { type: 'start', score: 0, raised: 0 });
    return true;
  };
  I.costs.pealEnd = function () { return null; };
  I.infos.pealEnd = function (s) { var on = T.open(s) && !!s.tower.peal.active; return { n: on ? 1 : 0, max: false, locked: on ? null : 'No Peal is ringing' }; };
  /* "Ring out": never a failure. The score counts for each change whose record it beats. */
  I.actions.pealEnd = function (s) {
    if (I.info(s, { k: 'pealEnd' }).locked) return false;
    var p = s.tower.peal, score = T.pealScore(s), up = T.pealRaises(s);
    up.forEach(function (id) { p.best[id] = score; });
    p.active = null;
    pealReset(s);
    I.emit('peal', { type: 'end', score: score, raised: up.length, bonus: T.pealBonus(s) });
    return true;
  };

  /* ====================================================================== */
  /* the standing goal, and the step hook                                   */
  /* ====================================================================== */

  /* L.nextGoal once Lucid, in its own shape (it fills in the fields left out). An Hour that is not built is never a target. */
  /* only once the Pendulum keeps the pace: by hand it is whatever the player makes it */
  function etaLine(s) {
    var e = s.tower.pend.on && hourIs(s, W.PEND_HOUR) ? T.eta(s) : null;
    return e !== null && e < B.PACE_ETA_MAX ? 'About ' + (e < 90 ? 'a minute' : e < 5400 ? Math.round(e / 60) + ' min' : Math.round(e / 3600) + ' h') + ' at this pace' : '';
  }
  T.goal = function (s) {
    var t = s.tower, at = T.hourAt(s), d = T.hourDef(s);
    if (t.peal.active) {
      var sc = T.pealScore(s), up = T.pealRaises(s).length, next = 0;           // next: the lowest record still to beat
      t.peal.active.forEach(function (id) { var b = t.peal.best[id]; if (b >= sc && (!next || b < next)) next = b; });
      return { kind: 'peal', name: 'Peal', v: 'Score ' + fmt(sc), sub: up ? up + (up === 1 ? ' new best' : ' new bests') : 'Ring out whenever you like',
               frac: next > 0 ? sc / next : 1 };
    }
    if (at && t.wheels[0].lvl === 0) {
      var c = T.wheelCost(s, 0, 1), have = s.res.sparks;
      return { kind: 'wheel', name: W.WHEELS[0].name, v: fmt(have) + ' / ' + fmt(c) + ' Sparks', sub: 'Adds Strokes each time you Awaken',
               frac: have.div(c).min(1).toNumber(), ready: have.gte(c), at: 'wheel', res: 'sparks', have: have, need: c };
    }
    if (at) {
      var ok = T.canStrike(s);
      return { kind: 'strike', name: 'Hour ' + d.roman, v: ok ? 'Ready to strike' : fmt(t.strokes) + ' / ' + fmt(at) + ' Strokes',
               sub: ok ? '+' + fmt(T.chimeGain(s)) + ' Chimes' : T.quarter(s).next ? 'The next swing counts ×' + W.QUARTER_MULT : etaLine(s) || 'Awaken to swing: +' + fmt(T.swingPreview(s)),
               frac: T.progress(s), ready: ok, at: ok ? 'strike' : null, res: 'strokes', have: t.strokes, need: at, log: true };
    }
    return { kind: 'built', name: 'Hour ' + W.HOURS[t.hour - 1].roman + ' has struck', v: d ? 'Hour ' + d.roman + ' is still being built' : '',
             sub: T.pealBonus(s) > 1 ? 'Peals: later Strikes pay ×' + fmt(T.pealBonus(s)) + ' Chimes' : '', frac: 1 };
  };

  I.hooks.step.push(function towerStep(s, dt) {
    if (!T.open(s)) return;
    var t = s.tower, k, c;
    for (k = 0; k < t.slots.length; k++) {               // wear only ever rises; I.mods picks it up on its own 0.25 s refresh
      c = t.slots[k] && t.comps[t.slots[k]];
      if (c && c.wear < 1) c.wear = Math.min(1, c.wear + dt / W.WEAR_SECS);
    }
    var e = log10of(s.tot.ticksAwaken);
    if (e >= t.pend.bestE + W.STALL_ORDERS) { t.pend.bestE = e; t.pend.bestT = s.time.awaken; }
  });
})(globalThis.IDOL = globalThis.IDOL || {});
