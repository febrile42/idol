/* idol — save / load / export / import / hard reset / offline catch-up. DOM-free; localStorage only inside functions. */
(function (I) {
  'use strict';
  var BN = I.BN;
  var B = I.BAL;

  var KEY = 'idol.save.v1';
  var KEY_BAK = 'idol.save.bak';
  var PREFIX = 'IDOL1:';
  var MIN_OFFLINE_SECS = 10;
  var MAX_SKEW_MS = 7 * 24 * 3600 * 1000;      // lastSeen further ahead than this is a broken clock: repair it

  /* ---------- storage (feature-detected, never throws) ---------- */
  function store_() {
    try {
      var ls = globalThis.localStorage;
      return ls && typeof ls.getItem === 'function' ? ls : null;
    } catch (e) { return null; }
  }
  function lsGet(k) { try { var ls = store_(); return ls ? ls.getItem(k) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { var ls = store_(); if (!ls) return false; ls.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { var ls = store_(); if (ls) ls.removeItem(k); return true; } catch (e) { return false; } }

  /* ---------- small helpers ---------- */
  function isNum(x) { return typeof x === 'number' && x === x && x !== Infinity && x !== -Infinity; }
  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x) && !(x instanceof BN.BN); }
  function clamp(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }
  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function ids(list) { var o = {}; list.forEach(function (d) { o[d.id] = d; }); return o; }

  /* ---------- serialisation ---------- */
  function serialize(s) {
    return JSON.stringify(s, function (key, value) {
      if (key.length && key.charCodeAt(0) === 95) return undefined;     // '_' runtime caches
      if (typeof value === 'number' && !isFinite(value)) return 0;
      return value;
    });
  }

  /* ---------- merge over the template ---------- */
  /* Objects whose keys are data (ids), not schema: handled by rules, not by walking the template. */
  var DICT_PATHS = { 'workshop': 1, 'mind': 1, 'creatures': 1, 'journeys.done': 1, 'dreams.done': 1, 'dreams.deep': 1, 'seen': 1 };
  var FREE_ARRAYS = { 'stats.graph': 1, 'buffs': 1, 'stats.ohLog': 1, 'stats.ohRuns': 1, 'tower.march.order': 1, 'tower.march.gone': 1 };

  function mergeNode(tpl, src, path) {
    if (BN.isBN(tpl)) {
      if (typeof src === 'string' || typeof src === 'number' || BN.isBN(src) || isObj(src)) return BN.from(src);
      return tpl;
    }
    if (path === 'buyMode') return src === 'max' || isNum(src) ? src : tpl;     // 1 | 10 | 'max'
    if (typeof tpl === 'number') return isNum(src) ? src : tpl;
    if (typeof tpl === 'boolean') return typeof src === 'boolean' ? src : tpl;
    if (typeof tpl === 'string') return typeof src === 'string' ? src : tpl;
    if (tpl === null) return src === undefined ? null : src;           // validated by the path rules
    if (Array.isArray(tpl)) {
      if (FREE_ARRAYS[path]) return Array.isArray(src) ? src : [];
      var out = [];
      for (var i = 0; i < tpl.length; i++) out.push(mergeNode(tpl[i], Array.isArray(src) ? src[i] : undefined, path + '.' + i));
      return out;
    }
    if (isObj(tpl)) {
      var o = {};
      var from = isObj(src) ? src : {};
      if (DICT_PATHS[path]) {
        for (var k in from) { if (hasOwn(from, k) && k.charCodeAt(0) !== 95) o[k] = from[k]; }
        return o;
      }
      for (var key in tpl) {
        if (!hasOwn(tpl, key) || key.charCodeAt(0) === 95) continue;
        o[key] = mergeNode(tpl[key], from[key], path ? path + '.' + key : key);
      }
      return o;
    }
    return tpl;
  }

  /* ---------- sanitising (after the merge: shapes are right, values may not be) ---------- */
  function nonNeg(x, def) { return isNum(x) && x >= 0 ? x : def; }
  /* Blueprints earned, raised if need be to the mark of the last Vertebra that `lit` says was burning */
  function keepLit(earned, lit) {
    B.VERTEBRAE.forEach(function (v) { if (lit(v)) earned = earned.max(v.at); });
    return earned;
  }
  function int0(x, hi) { return clamp(Math.floor(isNum(x) ? x : 0), 0, hi == null ? 1e15 : hi); }

  /* The Clocktower. Before Lucid it has no history, whatever a save claims. `slots` and `peal.active` have null templates, so the merge
     hands them over raw. */
  function sanitiseTower(s, fresh) {
    sanitiseHours(s, fresh);
    /* the deeper Dreams, once the Hours are known: only a Dream cleared once can be cleared deeper, and only from Hour VIII on */
    var d = s.dreams, deep = {}, open = s.lucid && s.tower.hour >= B.TOWER.DEEP_HOUR;
    for (var id in d.done) if (open && hasOwn(d.deep, id) && d.deep[id]) deep[id] = true;
    d.deep = deep;
    if (d.deeper && !(open && d.active && d.done[d.active] && !deep[d.active])) { if (d.done[d.active]) d.active = null; d.deeper = false; }
  }
  /* The Procession: a round that could not have come about starts over; the order is a permutation of the six or the usual one */
  function sanitiseMarch(s, m, fresh) {
    var W = B.TOWER, defs = ids(W.MARCH), n = W.MARCH.length, f = fresh.tower.march, id;
    if (s.tower.hour < W.MARCH_HOUR) return f;
    function known(id, k, l) { return typeof id === 'string' && hasOwn(defs, id) && l.indexOf(id) === k; }
    if (m.order.length !== n || !m.order.every(known)) m.order = f.order;
    for (id in m.lvl) m.lvl[id] = s.creatures[id] ? int0(m.lvl[id], W.MARCH_MAX) : 0;
    m.gone = m.gone.filter(known).filter(function (c) { return s.creatures[c]; });
    if (W.MARCH.every(function (c) { return !s.creatures[c.id] || m.gone.indexOf(c.id) >= 0; })) m.gone = [];
    m.on = typeof m.on === 'string' && s.creatures[m.on] && hasOwn(defs, m.on) && m.gone.indexOf(m.on) < 0 ? m.on : null;
    m.part = m.on ? clamp(nonNeg(m.part, 0), 0, 0.99) : 0;
    if (!m.part) m.on = null;
    m.wide = clamp(nonNeg(m.wide, 0), 0, W.ARC_MAX);
    var l = isObj(m.last) ? m.last : {}, role = typeof l.id === 'string' && hasOwn(defs, l.id) && m.gone.indexOf(l.id) >= 0 ? defs[l.id].role : null;
    m.last = role && isNum(l.amt) && l.amt >= 0 && (role === l.role || (role === 'echo' && (l.role === 'eff' || l.role === 'lead'))) ? { id: l.id, role: l.role, amt: Math.min(l.amt, 1e3) } : null;
    m.push = m.last && m.last.role === 'lead' ? clamp(m.push, 1, 1e3) : 1;                       // only a Moth, or the Owl after it, lends a push
    return m;
  }
  function sanitiseHours(s, fresh) {
    if (!s.lucid) { s.tower = fresh.tower; s.res.chimes = s.tot.chimes = BN.ZERO; return; }
    var t = s.tower, W = B.TOWER, p = t.pend, used = {}, open = 0;
    t.hour = int0(t.hour, W.HOURS_BUILT);
    t.swings = int0(t.swings);
    t.swingsTotal = Math.max(int0(t.swingsTotal), t.swings);
    t.wide = t.swings % W.QUARTER_EVERY ? clamp(nonNeg(t.wide, 0), 0, W.QUARTER_EVERY * W.ARC_MAX) : 0;
    t.moon = nonNeg(t.moon, 0) % W.MOON_SWINGS;
    t.lastE = nonNeg(t.lastE, 0);
    t.wheels.forEach(function (w) { w.lvl = int0(w.lvl, 1e6); if (w.mult.lt(1)) w.mult = BN.ONE; });
    if (!hasOwn(ids(W.LENGTHS), p.len)) p.len = fresh.tower.pend.len;
    if (t.hour < W.PEND_HOUR) p.on = false;
    p.bestE = nonNeg(p.bestE, 0); p.bestT = clamp(nonNeg(p.bestT, 0), 0, s.time.awaken); p.run = nonNeg(p.run, 0);
    if (p.bestE > s.tot.ticksAwaken.l1p()) p.bestE = 0;
    for (var id in t.comps) { t.comps[id].wear = clamp(t.comps[id].wear, 0, 1); t.comps[id].lvl = t.comps[id].own ? int0(t.comps[id].lvl, W.COMP_UP_MAX) : 0; }
    W.SLOT_HOURS.forEach(function (h) { if (t.hour >= h) open++; });
    t.slots = t.slots.map(function (c, k) {
      if (k >= open || typeof c !== 'string' || !hasOwn(t.comps, c) || !t.comps[c].own || used[c]) return null;
      used[c] = true;
      return c;
    });
    var cd = ids(W.CHANGES), a = t.peal.active;
    a = Array.isArray(a) ? a.filter(function (c, k) { return typeof c === 'string' && hasOwn(cd, c) && a.indexOf(c) === k; }) : [];
    t.peal.active = a.length >= W.PEAL_MIN && t.hour >= W.PEAL_HOUR && !s.journeys.active && !s.dreams.active ? a : null;
    for (var b in t.peal.best) t.peal.best[b] = Math.min(nonNeg(t.peal.best[b], 0), 1e15);
    t.march = sanitiseMarch(s, t.march, fresh);
    if (t.hour < W.NINTH_HOUR) t.ninth = fresh.tower.ninth;
    else { t.ninth.lvl = Math.max(1, int0(t.ninth.lvl, 1e4)); if (!(t.ninth.turns.e < 1e3)) t.ninth.turns = BN.ZERO; }       // level 1 comes with the Hour
  }

  function sanitise(s, fresh) {
    var k, i, t;
    s.v = fresh.v;

    for (k in fresh.time) s.time[k] = nonNeg(s.time[k], fresh.time[k]);
    if (!(s.time.created > 0)) s.time.created = fresh.time.created;

    /* Ticks cannot exceed the cap before Lucid */
    if (!s.lucid) {
      var cap = BN.pow10(B.CAP_E);
      if (s.res.ticks.gt(cap)) s.res.ticks = cap;
      if (s.tot.ticks.gt(cap)) s.tot.ticks = cap;       // per-tier totals (ticksRewind/Overhaul/Awaken) count past the cap
    }

    /* trains */
    for (t in s.trains) {
      var tr = s.trains[t];
      for (i = 0; i < tr.length; i++) {
        var g = tr[i];
        g.lvl = int0(g.lvl, 1e6);
        g.temper = t === 'main' ? int0(g.temper, B.MAX_TEMPER) : 0;
        g.star = (t === 'main' && g.temper >= B.MAX_TEMPER) ? int0(g.star, 1e6) : 0;     // star ranks exist only on Star-Iron main gears
        g.tr = (t === 'main' && g.lvl > 0 && (g.temper > 0 || g.star > 0) && g.tr) ? 1 : 0;   // Tempered this run: only an owned, Tempered main gear
        g.phase = isNum(g.phase) ? g.phase - Math.floor(g.phase) : 0;
        if (g.mult.isZero()) g.mult = BN.ONE;
      }
    }
    if (s.trains.main[0].lvl < 1) s.trains.main[0].lvl = 1;

    for (k in s.globals) s.globals[k] = int0(s.globals[k]);
    s.chambers = s.chambers.map(function (c) { return int0(c); });
    s.built = int0(s.built, B.PARTS.length);

    s.crank.held = false;
    s.crank.momentum = clamp(s.crank.momentum, 0, 1);
    s.overwind.charge = clamp(s.overwind.charge, 0, 1);
    s.overwind.hold = 0;
    s.overwind.active = nonNeg(s.overwind.active, 0);

    s.warp.factor = clamp(Math.round(s.warp.factor), B.WARP_MIN, B.WARP_MAX);
    s.warp.best = clamp(Math.floor(isNum(s.warp.best) ? s.warp.best : 0), -1, B.WARP_MAX);       // -1 = "read it silently on the first live step" (migration)
    s.dreams.aw = int0(s.dreams.aw, 1e6);
    s.dreams.at = int0(s.dreams.at, B.PARTS.length);

    for (k in s.counts) s.counts[k] = int0(s.counts[k]);

    /* id dictionaries: unknown ids are dropped */
    var ws = {}, wsDefs = ids(B.WORKSHOP.concat(B.MASTERWORKS)), v;
    for (k in s.workshop) {
      if (!hasOwn(wsDefs, k)) continue;
      v = s.workshop[k];
      v = int0(v, wsDefs[k].max < 1e6 ? wsDefs[k].max : 1e6);       // Masterworks are uncapped (max Infinity)
      if (v > 0) ws[k] = v;
    }
    s.workshop = ws;
    function setOf(dict, defs) {
      var o = {}, d = ids(defs);
      for (var id in dict) if (hasOwn(d, id) && dict[id]) o[id] = true;
      return o;
    }
    s.mind = setOf(s.mind, B.MIND);
    s.creatures = setOf(s.creatures, B.CREATURES);
    s.journeys.done = setOf(s.journeys.done, B.JOURNEYS);
    s.dreams.done = setOf(s.dreams.done, B.DREAMS);
    var jd = ids(B.JOURNEYS), dd = ids(B.DREAMS);
    if (typeof s.journeys.active !== 'string' || !hasOwn(jd, s.journeys.active)) s.journeys.active = null;
    if (typeof s.dreams.active !== 'string' || !hasOwn(dd, s.dreams.active)) s.dreams.active = null;
    if (s.journeys.active && s.dreams.active) s.journeys.active = null;
    sanitiseTower(s, fresh);
    var seen = {};
    for (k in s.seen) { v = s.seen[k]; if (v === true || typeof v === 'string' || isNum(v)) seen[k] = v; }
    s.seen = seen;

    /* automation (the per-item shapes are already exact: the merge walks the template, so arrays keep length 8 and unknown ids drop) */
    ['gears', 'globals', 'trains'].forEach(function (a) { s.auto[a].t = nonNeg(s.auto[a].t, 0); });
    ['rewind', 'overhaul'].forEach(function (a) {
      var o = s.auto[a];
      if (a === 'overhaul' ? (o.mode !== 'goal' && o.mode !== 'gain' && o.mode !== 'time') : (o.mode !== 'gain' && o.mode !== 'time')) o.mode = fresh.auto[a].mode;
      if (!(o.value > 0)) o.value = fresh.auto[a].value;
      o.value = Math.min(o.value, 1e12);
      if (a === 'overhaul' && o.mode === 'time' && o.value < B.AUTO_OH_TIME_MIN) o.value = B.AUTO_OH_TIME_MIN;   // a seconds value, only floored in time mode
    });

    if (s.buyMode !== 1 && s.buyMode !== 10 && s.buyMode !== 'max') s.buyMode = 1;

    s.golden.next = nonNeg(s.golden.next, fresh.golden.next);
    s.golden.life = 0;                                                  // nothing is on screen after a reload

    var bd = ids(B.BUFFS);
    s.buffs = s.buffs.filter(function (b) {
      return isObj(b) && typeof b.id === 'string' && hasOwn(bd, b.id) && bd[b.id].eff && isNum(b.t) && b.t > 0;
    }).slice(0, 64).map(function (b) { return { id: b.id, t: Math.min(b.t, 1e6) }; });

    /* stats */
    var st = s.stats;
    st.graph = st.graph.filter(function (p) { return Array.isArray(p) && isNum(p[0]) && isNum(p[1]); })
      .slice(-240).map(function (p) { return [p[0], p[1]]; });
    ['bestRateE', 'fastRewind', 'fastOverhaul', 'fastAwaken', 'maxTicksE', 'bpPeak', 'bpBestPart', 'awBestE'].forEach(function (f) { st[f] = nonNeg(st[f], 0); });
    st.ohLog = st.ohLog.filter(function (p) { return Array.isArray(p) && isNum(p[0]) && isNum(p[1]) && p[0] >= 0 && p[1] >= 0; })
      .slice(-B.OH_LOG_MAX).map(function (p) { return [p[0], p[1]]; });
    st.ohRuns = st.ohRuns.filter(function (x) { return isNum(x) && x >= 0; }).slice(-B.AUTO_OH_RUNS);

    /* settings */
    var se = s.settings;
    se.volume = clamp(se.volume, 0, 1);
    if (['suffix', 'sci', 'eng'].indexOf(se.notation) < 0) se.notation = fresh.settings.notation;

    s.dev.speed = clamp(s.dev.speed, 0, 1000);
    return s;
  }

  function fromObject(obj) {
    if (!isObj(obj)) throw new Error('That is not a saved mechanism.');
    var fresh = I.newState(0);
    var s = sanitise(mergeNode(fresh, obj, ''), I.newState(0));
    /* v1 -> v2 (the save did not say it was v2 or later; read from the raw object, sanitise has stamped the new version). The old
       default Overhaul rule 'gain x2' is what stalled a run saving for a part, so it becomes 'goal' (and the player is told once);
       every other setting is kept. The time floor is the sanitiser's. The warp record is read silently on the first live step. */
    if (!(obj.v >= 2)) {
      var oa = isObj(obj.auto) && isObj(obj.auto.overhaul) ? obj.auto.overhaul : null;
      /* the note only for a player whose rule was switched on: everyone else gets the new default silently */
      if (oa && oa.mode === 'gain' && +oa.value === 2) { s.auto.overhaul.mode = 'goal'; if (oa.on === true) s.seen['note:oh03'] = 1; }
      s.warp.best = -1;
      /* the v1 player who had warp off: if the Governor is already theirs, it will switch warp on at the first live step. Say so once
         (05-layers firstAvailable tells it only if the Governor is active then). */
      if (isObj(obj.warp) && obj.warp.on === false) s.seen['note:gov03'] = 1;
      /* v1 had no per-run Temper flag: an owned main gear that carries a Temper was Tempered in this run (or kept it through a
         keepTemper Rewind and was bought again). Keep its successor open, as v0.2's level rule did not, the owner's bug A. */
      s.trains.main.forEach(function (g) { if (g.lvl > 0 && (g.temper > 0 || g.star > 0)) g.tr = 1; });
    }
    /* Saves from before Vertebrae were measured in Blueprints (v0.3.1 and earlier have no tot.blueprintsAw). Nobody loses a
       Vertebra: the new total starts at the Blueprints earned (exact in the first Awakening; later ones only know what is
       held), and never below the threshold of the last Vertebra the old Overhaul count had lit. */
    if (!(isObj(obj.tot) && obj.tot.blueprintsAw !== undefined)) {
      var bpAw = (s.counts.awakens > 0) ? s.res.blueprints : s.tot.blueprints;
      s.tot.blueprintsAw = keepLit(bpAw, function (v) { return v.atOh <= s.counts.overhauls; });
    } else if (!(obj.vertV >= 2) && (s.built >= 6 || s.creatures.owl)) {
      /* Saves from before the Vertebrae had fixed marks, in a new order (v0.5): the same promise, against the old marks */
      var was = B.VERTEBRAE_WAS, spE = s.tot.blueprintsAw.l1p();
      s.tot.blueprintsAw = keepLit(s.tot.blueprintsAw, function (v) { return was.atE[v.was - 1] + (v.was >= was.late ? was.step * s.counts.awakens : 0) <= spE; });
    }
    s.vertV = 2;
    /* One best score became nine records, one a change: share the old bonus out evenly, so it neither drops nor hides a new record */
    var opl = isObj(obj.tower) && isObj(obj.tower.peal) ? obj.tower.peal.best : null, W = B.TOWER;
    if (s.lucid && isNum(opl) && opl > 0) {
      var each = Math.pow(Math.sqrt(Math.min(opl, 1e15) / W.PEAL_OLD_DIV) / W.CHANGES.length / W.PEAL_SHARE, 1 / W.PEAL_POW);
      for (var pc in s.tower.peal.best) s.tower.peal.best[pc] = each;
    }
    /* Saves from before the Moth could be directed (no auto.trains.feed): every train stays switched on, the reserve rule
       takes its default, and a player who owns the Moth is told once. */
    if (!(isObj(obj.auto) && isObj(obj.auto.trains) && isObj(obj.auto.trains.feed))) {
      s.auto.trains.reserve = B.MOTH_RESERVE;
      if (s.creatures && s.creatures.moth) s.seen['note:moth04'] = 1;
    }
    for (var ft in B.TRAINS) if (typeof s.auto.trains.feed[ft] !== 'boolean') s.auto.trains.feed[ft] = true;
    s.auto.trains.reserve = s.auto.trains.reserve !== false;
    /* Saves from before per-item auto-buyers: the Hand and the Apprentice used to switch on one auto-buyer for every
       gear / every global, so owning them installs all of those, and their old master switches become the new ones. */
    if (!isObj(obj.autoOwn)) {
      var old = isObj(obj.auto) ? obj.auto : {};
      if (s.workshop.hand >= 1) s.autoOwn.gears = s.autoOwn.gears.map(function () { return true; });
      if (s.workshop.apprentice >= 1) for (var id in s.autoOwn.globals) s.autoOwn.globals[id] = true;
      /* The old master switches also governed Vertebra-granted auto-buyers (no Hand needed), so carry an 'off' over
         whether or not the Hand / Apprentice is owned. Only when the save has no per-item switches of its own. */
      var oldOn = isObj(obj.auto) && (Array.isArray(obj.auto.gearOn) || isObj(obj.auto.globalOn));
      if (!oldOn && isObj(old.gears) && old.gears.on === false) s.auto.gearOn = s.auto.gearOn.map(function () { return false; });
      if (!oldOn && isObj(old.globals) && old.globals.on === false) for (var gid in s.auto.globalOn) s.auto.globalOn[gid] = false;
    }
    return s;
  }

  function parse(str) {
    var obj;
    if (typeof str !== 'string' || !str.length) throw new Error('The save is empty.');
    try { obj = JSON.parse(str); } catch (e) { throw new Error('The save is damaged and cannot be read.'); }
    return fromObject(obj);
  }

  /* ---------- base64 (pure JS, URL-safe alphabet, no padding; decoder also accepts + / =) ---------- */
  var ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  var REV = (function () {
    var r = {};
    for (var i = 0; i < 64; i++) r[ALPHA.charAt(i)] = i;
    r['+'] = 62; r['/'] = 63;
    return r;
  })();

  function utf8Bytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c >= 0xd800 && c < 0xdc00 && i + 1 < str.length) {
        var d = str.charCodeAt(i + 1);
        if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
      }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  function utf8Decode(b) {
    var s = '';
    for (var i = 0; i < b.length;) {
      var c = b[i++], n = 0, cp;
      if (c < 0x80) cp = c;
      else if (c >= 0xc0 && c < 0xe0) { cp = c & 31; n = 1; }
      else if (c >= 0xe0 && c < 0xf0) { cp = c & 15; n = 2; }
      else if (c >= 0xf0 && c < 0xf8) { cp = c & 7; n = 3; }
      else throw new Error('bad utf8');
      while (n-- > 0) {
        if (i >= b.length || (b[i] & 0xc0) !== 0x80) throw new Error('bad utf8');
        cp = (cp << 6) | (b[i++] & 63);
      }
      if (cp >= 0x10000) { cp -= 0x10000; s += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023)); }
      else s += String.fromCharCode(cp);
    }
    return s;
  }
  function b64enc(str) {
    var b = utf8Bytes(str), out = '', i;
    for (i = 0; i + 2 < b.length; i += 3) {
      var n = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2];
      out += ALPHA.charAt(n >> 18) + ALPHA.charAt((n >> 12) & 63) + ALPHA.charAt((n >> 6) & 63) + ALPHA.charAt(n & 63);
    }
    var rest = b.length - i;
    if (rest === 1) {
      out += ALPHA.charAt(b[i] >> 2) + ALPHA.charAt((b[i] & 3) << 4);
    } else if (rest === 2) {
      var m = (b[i] << 8) | b[i + 1];
      out += ALPHA.charAt(m >> 10) + ALPHA.charAt((m >> 4) & 63) + ALPHA.charAt((m & 15) << 2);
    }
    return out;
  }
  function b64dec(text) {
    text = text.replace(/=+$/, '');
    if (text.length % 4 === 1) throw new Error('bad length');
    var bytes = [], acc = 0, bits = 0;
    for (var i = 0; i < text.length; i++) {
      var v = REV[text.charAt(i)];
      if (v === undefined) throw new Error('bad char');
      acc = (acc << 6) | v; bits += 6;
      if (bits >= 8) { bits -= 8; bytes.push((acc >> bits) & 255); acc &= (1 << bits) - 1; }
    }
    return utf8Decode(bytes);
  }

  /* FNV-1a, 32 bit, over UTF-16 code units; 8 hex digits */
  function checksum(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return ('00000000' + (h >>> 0).toString(16)).slice(-8);
  }

  function exportString(s) {
    var payload = b64enc(serialize(s));
    return PREFIX + payload + '.' + checksum(payload);
  }

  function importString(str) {
    if (typeof str !== 'string') throw new Error('Paste the save code first.');
    var t = str.replace(/[\s"'`]+/g, '');
    if (!t) throw new Error('Paste the save code first.');
    if (t.indexOf(PREFIX) !== 0) throw new Error('That does not look like a Clockwork Idol save code (it should start with ' + PREFIX + ').');
    var body = t.slice(PREFIX.length);
    var dot = body.lastIndexOf('.');
    if (dot < 0) throw new Error('This save code is incomplete: the end of it is missing.');
    var payload = body.slice(0, dot), sum = body.slice(dot + 1).toLowerCase();
    if (!payload) throw new Error('This save code is empty.');
    if (sum !== checksum(payload)) throw new Error('This save code is damaged or was edited: its checksum does not match.');
    var json;
    try { json = b64dec(payload); } catch (e) { throw new Error('This save code is damaged and cannot be decoded.'); }
    return parse(json);
  }

  /* ---------- persistence ---------- */
  function validJSON(str) {
    if (typeof str !== 'string' || str.charAt(0) !== '{') return false;
    try { return isObj(JSON.parse(str)); } catch (e) { return false; }
  }

  var api = {};

  api.serialize = serialize;
  api.parse = parse;
  api.exportString = exportString;
  api.importString = importString;
  api.KEY = KEY;
  api.KEY_BAK = KEY_BAK;
  api.available = function () { return !!store_(); };
  api.lastLoad = null;                    // 'main' | 'backup' | null: where the last load() got its state

  /* write the save; the previous good one rotates into the backup slot. returns true when the write landed */
  api.store = function (s, nowMs) {
    if (!s) return false;
    if (isNum(nowMs)) { s.time.lastSave = nowMs; if (!(s.time.lastSeen > nowMs) || s.time.lastSeen - nowMs > MAX_SKEW_MS) s.time.lastSeen = nowMs; }
    var str;
    try { str = serialize(s); } catch (e) { if (typeof console !== 'undefined') console.error('idol save: serialise failed', e); return false; }
    var prev = lsGet(KEY);
    if (prev && prev !== str && validJSON(prev)) lsSet(KEY_BAK, prev);
    if (!lsSet(KEY, str)) return false;
    I.emit('saved');
    return true;
  };

  api.load = function (nowMs) {
    var slots = [['main', KEY], ['backup', KEY_BAK]];
    for (var i = 0; i < slots.length; i++) {
      var raw = lsGet(slots[i][1]);
      if (!raw) continue;
      try {
        var s = parse(raw);
        api.lastLoad = slots[i][0];
        return s;
      } catch (e) {
        if (typeof console !== 'undefined') console.error('idol save: ' + slots[i][0] + ' slot unreadable:', e.message);
      }
    }
    api.lastLoad = null;
    return null;
  };

  api.wipe = function () {
    lsDel(KEY);
    lsDel(KEY_BAK);
    api.lastLoad = null;
    return true;
  };

  /* ---------- offline catch-up ---------- */
  var RES_KEYS = ['ticks', 'cogs', 'blueprints', 'sparks', 'pulse', 'steam', 'grip', 'reach', 'miles', 'thought'];
  var TOT_OF = { ticks: 'ticks', cogs: 'cogs', blueprints: 'blueprints', sparks: 'sparks', steam: 'steam' };

  api.offline = function (s, nowMs) {
    if (!s || !isNum(nowMs)) return null;
    var seen = s.time.lastSeen > 0 ? s.time.lastSeen : (s.time.lastSave > 0 ? s.time.lastSave : nowMs);
    var away = (nowMs - seen) / 1000;
    /* high-water mark: a clock that steps backwards never lowers lastSeen, so stepping it forward again
       cannot be credited twice; nothing is credited until real time passes the mark */
    if (!(s.time.lastSeen > nowMs) || s.time.lastSeen - nowMs > MAX_SKEW_MS) s.time.lastSeen = nowMs;
    if (!(away >= MIN_OFFLINE_SECS)) return null;

    I.dirty(s);
    var M = I.mods(s);
    var capSecs = ((B.OFFLINE_HOURS || 0) + ((M && M.offlineHrs) || 0)) * 3600;
    var secs = Math.min(away, capSecs);
    var capped = away > capSecs;

    var before = {}, totBefore = {}, k;
    for (k = 0; k < RES_KEYS.length; k++) {
      before[RES_KEYS[k]] = s.res[RES_KEYS[k]];
      if (TOT_OF[RES_KEYS[k]]) totBefore[RES_KEYS[k]] = s.tot[TOT_OF[RES_KEYS[k]]];
    }
    var rw0 = s.counts.rewinds, oh0 = s.counts.overhauls, aw0 = s.counts.awakens;

    var T = I.tower, note = T ? T.awayNote(s, secs) : null, st0 = s.tower.strokes;

    s._offline = true;
    s._away = !!note;                                                     // the Pendulum rests: awaySwings makes its swings
    try {
      I.sim.advance(s, secs, B.OFFLINE_STEPS);
      if (T) T.awaySwings(s, secs, note);
    } finally {
      delete s._offline;
      delete s._away;
    }
    I.dirty(s);

    var gained = {};
    for (k = 0; k < RES_KEYS.length; k++) {
      var r = RES_KEYS[k];
      /* earned totals when the game tracks them (resets and automation spending would hide the real gain) */
      var dRes = s.res[r].sub(before[r]);
      gained[r] = totBefore[r] ? s.tot[TOT_OF[r]].sub(totBefore[r]) : dRes;
      /* the all-time totals clamp at the Tick cap, so once they are pinned the held balance tells the real story */
      if (dRes.gt(gained[r])) gained[r] = dRes;
    }
    return {
      secs: secs,
      away: away,
      capped: capped,
      before: before,
      gained: gained,
      rewinds: Math.max(0, s.counts.rewinds - rw0),
      overhauls: Math.max(0, s.counts.overhauls - oh0),
      awakens: Math.max(0, s.counts.awakens - aw0),                      // the Pendulum's swings
      strokes: s.tower.strokes.sub(st0)                                  // and what they added
    };
  };

  I.save = api;
})(globalThis.IDOL = globalThis.IDOL || {});
