/* idol — state shape, event bus, action registries and dispatchers, util. DOM-free. */
(function (I) {
  'use strict';
  var BN = I.BN;
  var B = I.BAL;

  /* ---------- event bus ---------- */
  var listeners = {};
  var muted = 0;

  /* subscribe; returns an unsubscribe function */
  I.on = function (evt, fn) {
    (listeners[evt] || (listeners[evt] = [])).push(fn);
    return function () { I.off(evt, fn); };
  };
  I.off = function (evt, fn) {
    var l = listeners[evt];
    if (!l) return;
    var k = l.indexOf(fn);
    if (k >= 0) listeners[evt] = l.slice(0, k).concat(l.slice(k + 1));    // copy-on-write: safe while emitting
  };
  /* true when emitting evt would reach anybody (lets hot paths skip building payloads) */
  I.listening = function (evt) {
    var l = listeners[evt];
    return muted === 0 && !!l && l.length > 0;
  };
  I.emit = function (evt, data) {
    if (muted !== 0) return;
    var l = listeners[evt];
    if (!l) return;
    for (var k = 0; k < l.length; k++) {
      try { l[k](data, evt); } catch (err) { if (typeof console !== 'undefined') console.error('idol event "' + evt + '" handler failed:', err); }
    }
  };
  /* run fn with every event suppressed; returns fn's value */
  I.mute = function (fn) {
    muted++;
    try { return fn(); } finally { muted--; }
  };

  /* ---------- registries and dispatchers ---------- */
  I.actions = I.actions || {};
  I.costs = I.costs || {};
  I.cans = I.cans || {};
  I.infos = I.infos || {};
  I.hooks = I.hooks || {};
  I.hooks.step = I.hooks.step || [];

  /* every ownership change goes through here: bumps the revision (pct cache) and forces a mods refresh */
  I.dirty = function (s) {
    s._rev = (s._rev | 0) + 1;
    s._dm = true;
  };

  I.act = function (s, a) {
    var h = a && I.actions[a.k];
    if (!h) return false;
    var r = h(s, a);
    if (r) I.dirty(s);
    return r || false;
  };
  I.costOf = function (s, a) {
    var h = a && I.costs[a.k];
    return h ? (h(s, a) || null) : null;
  };
  I.info = function (s, a) {
    var h = a && I.infos[a.k];
    if (h) return h(s, a);
    return { n: 1, max: false, locked: null };
  };
  /* default: not maxed, not locked, at least one level to buy, and the cost is in hand */
  I.can = function (s, a) {
    if (!a) return false;
    var h = I.cans[a.k];
    if (h) return !!h(s, a);
    if (!I.actions[a.k]) return false;
    var inf = I.info(s, a);
    if (inf.max || inf.locked || inf.n <= 0) return false;
    var c = I.costOf(s, a);
    if (c && !I.hasRes(s, c.res, c.amt)) return false;
    return true;
  };
  I.hasRes = function (s, res, amt) {
    var have = s.res[res];
    return !!have && have.gte(amt);
  };

  /* ---------- util ---------- */
  function cloneVal(v) {
    if (v === null || typeof v !== 'object') return v;
    if (v instanceof BN.BN) return v;                       // immutable: share
    var out, k;
    if (Array.isArray(v)) {
      out = new Array(v.length);
      for (k = 0; k < v.length; k++) out[k] = cloneVal(v[k]);
      return out;
    }
    out = {};
    for (k in v) {
      if (k.charCodeAt(0) === 95) continue;                 // '_' runtime caches
      out[k] = cloneVal(v[k]);
    }
    return out;
  }
  I.util = I.util || {};
  I.util.clone = cloneVal;
  I.util.isBN = BN.isBN;
  I.util.clamp = function (x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); };

  /* ---------- fresh state ---------- */
  function newGear(lvl) {
    return { lvl: lvl, teeth: BN.ZERO, mult: BN.ONE, revs: BN.ZERO, phase: 0, temper: 0, star: 0, tr: 0 };   // tr: Tempered / star-ranked this run (keeps the next gear open)
  }
  function newTrain(n, firstLvl) {
    var t = [];
    for (var i = 0; i < n; i++) t.push(newGear(i === 0 ? firstLvl : 0));
    return t;
  }

  /* installed per-item auto-buyers (they belong to the Workshop layer: Overhaul/Awaken clear them with it) */
  I.newAutoOwn = function () {
    var gears = [], globals = {}, k;
    for (k = 0; k < B.GEARS.length; k++) gears.push(false);
    for (k in B.GLOBALS) globals[k] = false;
    return { gears: gears, globals: globals };
  };

  /* the Procession (Hour VI). order: the player's. This round: gone: who has crossed, part: how much of a full swing the crossing under way has had,
     on: whose crossing that is (null when none has begun), last: who crossed last and what it did, push: what the Moth lends the next.
     wide: how wide the swings usually are (0: none seen yet). lvl: training, for good */
  I.newMarch = function () {
    var lvl = {};
    B.TOWER.MARCH.forEach(function (c) { lvl[c.id] = 0; });
    return { order: B.TOWER.MARCH.map(function (c) { return c.id; }), gone: [], part: 0, on: null, last: null, push: 1, wide: 0, lvl: lvl };
  };

  /* the Clocktower (08-tower.js), closed until Lucid */
  I.newTower = function () {
    var W = B.TOWER, comps = {}, best = {};
    W.CHANGES.forEach(function (c) { best[c.id] = 0; });
    W.COMPS.forEach(function (c) { comps[c.id] = { own: false, wear: 0, lvl: 0 }; });
    return {
      hour: 0, strokes: BN.ZERO, swings: 0, swingsTotal: 0,                             // hour: Hours struck. swings: since the last Strike
      wide: 0, moon: 0,                                                                 // wide: width of the swings since the last quarter. moon: the Moonphase's place, 0..MOON_SWINGS
      wheels: W.WHEELS.map(function () { return { lvl: 0, mult: BN.ONE }; }),
      pend: { on: false, len: W.LENGTHS[0].id, bestE: 0, bestT: 0, run: 0 },            // bestE, bestT: the climb's last full order and when (time.awaken); run: secs the last automatic swing took
      comps: comps, slots: W.SLOT_HOURS.map(function () { return null; }),
      lastE: 0,                                                                         // log10 Ticks of the last real Awakening
      peal: { active: null, best: best },                                               // best: each change's best score
      march: I.newMarch(),
      ninth: { lvl: 0, turns: BN.ZERO, on: true }                                       // the Ninth Gear: no reset touches it. on: it buys its own levels
    };
  };

  I.newState = function (nowMs) {
    nowMs = nowMs || 0;
    var trains = { main: newTrain(B.GEARS.length, 1) };
    for (var id in B.TRAINS) trains[id] = newTrain(B.TRAINS[id].length, 0);
    return {
      v: 2,
      time: { created: nowMs, lastSave: nowMs, lastSeen: nowMs, played: 0, rewind: 0, overhaul: 0, awaken: 0 },
      res: { ticks: BN.ZERO, cogs: BN.ZERO, blueprints: BN.ZERO, sparks: BN.ZERO, pulse: BN.ZERO, steam: BN.ZERO,
             grip: BN.ZERO, reach: BN.ZERO, miles: BN.ZERO, thought: BN.ZERO, chimes: BN.ZERO },
      tot: { ticks: BN.ZERO, ticksRewind: BN.ZERO, ticksOverhaul: BN.ZERO, ticksAwaken: BN.ZERO,
             cogs: BN.ZERO, blueprints: BN.ZERO, blueprintsAw: BN.ZERO, sparks: BN.ZERO, steam: BN.ZERO, chimes: BN.ZERO },
      pawl: false,
      trains: trains,
      globals: { bell: 0, ratchet: 0, oil: 0, esc: 0 },
      crank: { held: false, momentum: 0 },
      overwind: { charge: 0, hold: 0, active: 0 },
      workshop: {},
      autoOwn: I.newAutoOwn(),
      built: 0,
      chambers: [0, 0, 0, 0],
      warp: { on: false, factor: 2, best: 0 },          // best: highest warp factor the Lungs have sustained this Awakening (-1: not yet read, see 10-save migration)
      mind: {},
      journeys: { done: {}, active: null },
      dreams: { done: {}, active: null, aw: 0, at: 0, deep: {}, deeper: false },   // aw: Dreams cleared since the last real Awaken; at: parts built at the last clear; deep: deeper Dreams cleared; deeper: the one underway is
      creatures: {},
      lucid: false,
      tower: I.newTower(),
      vertV: 2,                                              // which marks the Vertebrae go by (10-save lifts older saves)
      counts: { rewinds: 0, overhauls: 0, awakens: 0, golden: 0, overwinds: 0, tempers: 0 },
      auto: {
        gearOn: B.GEARS.map(function () { return true; }),            // the player's per-item switches: never reset
        globalOn: { bell: true, ratchet: true, oil: true, esc: true },
        gears: { on: true, t: 0 }, globals: { on: true, t: 0 }, temper: { on: true }, trains: { on: true, t: 0, reserve: B.MOTH_RESERVE, feed: { heart: true, lungs: true, larm: true, rarm: true, legs: true, head: true } }, parts: { on: true }, chambers: { on: true },
        rewind: { on: false, mode: 'gain', value: 2 }, overhaul: { on: false, mode: 'goal', value: 2 },
        warp: { on: true }                                            // the Governor's switch (needs M.autoWarp)
      },
      buyMode: 1,
      golden: { next: 150, life: 0 },
      buffs: [],
      stats: { graph: [], bestRateE: 0, fastRewind: 0, fastOverhaul: 0, fastAwaken: 0, maxTicksE: 0, bpPeak: 0, heartRevs: BN.ZERO,
               bpBestPart: 0, awBestE: 0, bpSpentPart: BN.ZERO, ohLog: [], ohRuns: [] },
      settings: { sound: true, volume: 0.7, haptics: true, notation: 'suffix', reducedMotion: false, skipBuilds: false },
      seen: {},
      dev: { speed: 1 }
    };
  };
})(globalThis.IDOL = globalThis.IDOL || {});
