/* idol — the Guide's content (read by the More tab). DOM-free; runs under Node.
   I.GUIDE = { intro(s) -> string, lockedHead, groups: [title], topics: [{ id, title, titleOf(s), group, lockedTitle, why, unlocked(s), body(s) -> blocks }] }
   A block is { p }, { h }, { rule }, { list: [..] } or { now: [[label, value], ..] } (the "Right now, for you" rows).
   Rules: every number is computed at render time from I.BAL and the state, never typed into a string (tools/test-guide.js
   scans this file for digits inside string literals); nothing here says what to buy; a topic about a layer the player has
   not reached stays locked through unlocked(s), and inside a topic a paragraph about something unreached is left out.
   A value that cannot be worked out renders as '—' and is counted in I.GUIDE.errors; a topic never throws. Only clones
   of the state are ever changed. */
(function (I) {
  'use strict';
  var B = I.BAL, BN = I.BN;
  var FAIL = '—';
  var SKIP = { skip: true };
  var errors = [];

  /* ---------------------------------------------------------------- formatting, all of it guarded */
  function note(e) { errors.push(String((e && e.message) || e)); if (errors.length > 100) errors.shift(); }
  function bad(x) { return x === null || x === undefined || (typeof x === 'number' && !(x === x)); }
  function num(x) { return x instanceof BN.BN ? x.toNumber() : +x; }
  function F(x, o) { if (bad(x)) throw new Error('no value'); return I.fmt(x, o); }
  function FI(x) { return F(x, { int: true }); }
  function X(x) { return '×' + F(x); }
  function P(f) { if (bad(f)) throw new Error('no value'); return I.fmtPct(f).replace(/^-/, '−'); }
  function PCT(frac) { if (bad(frac)) throw new Error('no value'); return Math.floor(frac * 100) + '%'; }
  function RPCT(frac) { if (bad(frac)) throw new Error('no value'); return Math.round(frac * 100) + '%'; }
  /* a gear's Speed as its row prints it (rev/s), slow gears to three decimals */
  function SP(x) {
    var n = num(x);
    if (bad(n)) throw new Error('no speed');
    return n > 0 && n < 0.095 ? String(Math.round(n * 1000) / 1000) : F(x);
  }
  function DUR(secs) {
    var t = Math.round(num(secs));
    if (!(t >= 0)) throw new Error('no time');
    if (t < 60) return t + (t === 1 ? ' second' : ' seconds');
    var m = Math.floor(t / 60), r = t % 60;
    if (m < 60) return m + (m === 1 ? ' minute' : ' minutes') + (r ? ' ' + r + (r === 1 ? ' second' : ' seconds') : '');
    return I.fmtTime(t);
  }
  function ord(n) { var t = n % 100, u = n % 10; return n + ((t >= 11 && t <= 13) ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'); }
  function joinAnd(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function joinOr(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' or ' + a[a.length - 1]; }
  function cap1(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  /* ---------------------------------------------------------------- blocks */
  function val(fn) {
    try {
      var r = fn();
      if (r === SKIP) return SKIP;
      if (bad(r) || r === '') throw new Error('empty value');
      return String(r);
    } catch (e) { note(e); return FAIL; }
  }
  function para(fn) { var t = val(fn); return t === SKIP ? null : { p: t }; }
  function rule(fn) { var t = val(fn); return t === SKIP ? null : { rule: t }; }
  function head(t) { return { h: t }; }
  function list(fn) {
    try {
      var a = fn();
      if (a === SKIP) return null;
      a = a.filter(function (x) { return x !== SKIP && !bad(x) && x !== ''; });
      return a.length ? { list: a.map(String) } : null;
    } catch (e) { note(e); return { list: [FAIL] }; }
  }
  /* rows: [label, fn] (fn returns the value, or SKIP to leave the row out); falsy rows are skipped */
  function now(rows) {
    var out = [];
    for (var k = 0; k < rows.length; k++) {
      var r = rows[k];
      if (!r) continue;
      var v = val(r[1]);
      if (v !== SKIP) out.push([r[0], v]);
    }
    return out.length ? { now: out } : null;
  }
  function when(c, fn) { return c ? fn : function () { return SKIP; }; }

  /* ---------------------------------------------------------------- state readers */
  var SIM = function () { return I.sim; };
  var LAY = function () { return I.layers; };
  function mods(s) { return I.mods(s); }
  function seen(s, key) { return !!(s.seen && s.seen[key]); }
  function anyReset(s) { var c = s.counts; return (c.rewinds + c.overhauls + c.awakens) > 0; }
  function has(s, id) { return !!(I.body && I.body.has && I.body.has(s, id)); }
  function knows(s, id) { return has(s, id) || s.counts.awakens >= 1; }       // built now, or seen in an earlier Awakening
  function partOf(id) { for (var k = 0; k < B.PARTS.length; k++) if (B.PARTS[k].id === id) return B.PARTS[k]; throw new Error('no part ' + id); }
  function pname(id) { return partOf(id).name; }
  function gname(i) { return B.GEARS[i].name; }
  /* the tabs' unlock rule (31-shell tabUnlocked), read on this state; an Awaken never closes what was open */
  function tabOpen(s, id) {
    if (seen(s, 'tab:' + id)) return true;
    var c = s.counts, t = s.tot;
    if (id === 'workshop') return c.rewinds >= 1 || t.ticksRewind.gte(1e7);
    if (id === 'automaton') return c.overhauls >= 1 || c.awakens >= 1 || t.ticksOverhaul.gte(1e30);
    if (id === 'menagerie') return s.built >= B.PARTS.length || c.awakens >= 1;
    return true;
  }
  function chal(s) {
    if (ringing(s)) return 'the Peal';                                  // a Peal's changes are rules too
    var a = I.challenge && I.challenge.active ? I.challenge.active(s) : null; return a ? a.def.name : null;
  }
  function ringing(s) { return (s.tower && s.tower.peal && s.tower.peal.active) || null; }
  /* what the Overwind does to every gear while it is not running: the Tourbillon gives a share of it all the time */
  function owAlways(s, M) { return (s.pawl && !M.noOverwind && M.owShare > 0) ? 1 + (B.OVERWIND.mult * M.owPow - 1) * M.owShare : 1; }
  function chalKind(s) { var a = I.challenge && I.challenge.active ? I.challenge.active(s) : null; return a ? a.kind : null; }
  function tmOf(s) { return SIM().timeMul(s, 'main'); }
  function owned(s) {
    var g = s.trains.main, out = [];
    for (var i = 0; i < g.length; i++) if (g[i].lvl > 0 && SIM().usable(s, 'main', i)) out.push(i);
    return out;
  }
  function byEff(listDefs, key) { return listDefs.filter(function (d) { return (d.eff || []).some(function (e) { return e[0] === key; }); }); }
  function effOf(d, key, n, s) {
    for (var k = 0; k < d.eff.length; k++) if (d.eff[k][0] === key) return d.eff[k][1](n, s);
    throw new Error('no effect ' + key);
  }
  function oneByEff(listDefs, key) { var d = byEff(listDefs, key)[0]; if (!d) throw new Error('no def with ' + key); return d; }
  function clone(s) { return I.util.clone(s); }
  function quiet(fn) { return I.mute ? I.mute(fn) : fn(); }
  /* what a reset would leave, measured on a copy (never on the player's state) */
  function afterReset(s, tier) { var c = clone(s); quiet(function () { LAY().reset(c, tier); }); I.dirty(c); return c; }
  function levelsText(c) {
    var lv = c.trains.main.map(function (g) { return g.lvl; }).filter(function (l) { return l > 0; });
    if (lv.length === 1) return 'the ' + gname(0) + ' at level ' + lv[0];
    return lv.length + ' gears at levels ' + lv.join(', ');
  }
  /* the Bell Cam, Escapement and Oil terms exactly as the payout and Speed use them */
  function bellTerm(s, M) {
    var gl = s.globals;
    if (M.noBell || M.noGlobals || !gl.bell) return BN.ONE;
    var oct = Math.floor(gl.bell / B.BELL_OCTAVE);
    return M.bell.mul(gl.bell * B.GLOBALS.bell.per).mul(BN.pow10(oct * Math.log10(2))).add(1);
  }
  function escTerm(s, M) { return (M.noGlobals || !s.globals.esc) ? BN.ONE : BN.from(B.GLOBALS.esc.per).pow(s.globals.esc); }
  function ratTerm(s, M) { return (M.noGlobals || !s.globals.ratchet) ? BN.ONE : BN.from(B.GLOBALS.ratchet.per).pow(s.globals.ratchet); }
  function oilTerm(s, M) { return (M.noOil || M.noGlobals || !s.globals.oil) ? BN.ONE : BN.from(B.GLOBALS.oil.per + M.oilBase).pow(s.globals.oil); }
  /* what the tower's effects in force multiply one modifier by: the Complications, the creature crossing, the Ninth Gear, the deeper Dreams */
  function towerMul(s, key) {
    var p = BN.ONE;
    if (!towerOpen(s)) return p;
    TW().effects(s, mods(s)).forEach(function (x) { x[0].forEach(function (e) { if (e[0] === key) p = p.mul(e[1](x[1], s)); }); });
    return p;
  }
  /* deeper Dreams cleared whose reward moves `key` */
  function deepBy(s, key) { return B.DREAMS.filter(function (d) { return deepOpen(s) && s.dreams.deep[d.id] && d.deep.eff.some(function (e) { return e[0] === key; }); }); }
  /* "Right now <challenge> raises every payout to a power" */
  function powerNote(s) {
    return para(function () {
      var M = mods(s);
      if (M.tickPow === 1) return SKIP;
      var by = [], deep = deepBy(s, 'tickPow').length;
      if (Math.abs(M.tickPow / num(towerMul(s, 'tickPow')) - 1) > 1e-9) by.push(chal(s));
      if (!by.length) return 'Struck Hours ' + (deep ? 'and a deeper Dream ' : '') + 'raise payouts to the power ' + F(M.tickPow) + '.';
      if (hourNo(s)) by.push('the struck Hours');
      if (deep) by.push('a deeper Dream');
      return 'Right now ' + joinAnd(by) + (by.length > 1 ? ' raise' : ' raises') + ' the whole payout to the power ' + F(M.tickPow) + ': doubling a Multiplier gives ' + (M.tickPow < 1 ? 'only ' : '') + X(Math.pow(2, M.tickPow)) + '.';
    });
  }
  /* the log10 threshold at which a DERIVED effect switches on, found the way the Left Arm screen finds it */
  function derivedAtE(id, res) {
    var def = B.DERIVED.filter(function (d) { return d.id === id; })[0];
    if (!def) throw new Error('no derived ' + id);
    var probe = function (lg) {
      var r = {}; r[res] = BN.pow10(lg);
      return !!def.when({ built: B.PARTS.length, res: r, tot: {}, counts: {} });
    };
    if (!probe(60)) throw new Error('never on');
    var lo = 0, hi = 60;
    if (probe(0)) return 0;
    for (var k = 0; k < 50; k++) { var m = (lo + hi) / 2; if (probe(m)) hi = m; else lo = m; }
    return hi;
  }
  function derivedOn(id, s) { var d = B.DERIVED.filter(function (x) { return x.id === id; })[0]; return !!(d && d.when(s)); }
  function derivedVal(id, key, s) { var d = B.DERIVED.filter(function (x) { return x.id === id; })[0]; return effOf(d, key, 1, s); }
  /* the automation each Reach stage grants, in BAL.REACH_AT order, and where its switch lives in the state */
  var REACH_SWITCH = ['temper', 'rewind', 'warp', 'overhaul'];
  function reachStageOf(name) { var k = B.REACH_NAMES.indexOf(name); if (k < 0) throw new Error('no Reach stage ' + name); return k; }
  function reachAt(k) { return BN.pow10(B.REACH_AT[k]); }

  /* ================================================================ topics */
  var topics = [];
  var GROUPS = { mech: 'The mechanism', temper: 'Temper and Rewind', body: 'Overhaul and the body', awaken: 'Awaken', reading: 'Reading the game', tower: 'The Clocktower' };
  /* While a topic is locked the list shows only lock.title and lock.why: words the player can already see (the Pawl, the
     tab names the shell shows on its locked tabs, "the body"), never the question itself. Topics sharing a lock.title are
     listed as one entry. lock.titleOf(s), when given, words an open topic's title from what the player has reached. */
  var LOCK = {
    pawl: { title: 'The mechanism', why: 'Opens when you fit the Ratchet Pawl.' },
    chain: { title: 'The gear chain', why: 'Opens once your second gear is open.' },
    caps: { title: 'Level caps', why: 'Opens when a gear reaches its level cap.' },
    workshop: { title: 'The Workshop', why: 'Opens with the Workshop tab.' },
    automaton: { title: 'The Automaton', why: 'Opens with the Automaton tab.' },
    parts: { title: 'Body parts', why: 'Opens as you build the body in the Automaton.' },
    menagerie: { title: 'The Menagerie', why: 'Opens with the Menagerie tab.' },
    later: { title: 'The Menagerie', why: 'Opens later in the Menagerie.' },
    /* the tower's topics: a locked entry is read on a fresh save too, so it names nothing until the player is Lucid */
    tower: { title: 'Further on', why: 'Opens later in the Menagerie.', whyOf: function (s) { return s.lucid ? 'Opens as you strike the Hours in the Clocktower.' : null; } }
  };
  function topic(id, group, title, unlocked, body, lock, titleOf) {
    if (!GROUPS[group]) throw new Error('no group ' + group);
    lock = lock || { title: title, why: '' };
    topics.push({
      id: id, title: title, group: GROUPS[group], lockedTitle: lock.title, why: lock.why,
      whyOf: function (s) { try { return (lock.whyOf && lock.whyOf(s)) || lock.why; } catch (e) { note(e); return lock.why; } },
      titleOf: function (s) { if (!titleOf) return title; try { return titleOf(s) || title; } catch (e) { note(e); return title; } },
      unlocked: function (s) { try { return !!unlocked(s); } catch (e) { note(e); return false; } },
      body: function (s) {
        try { return body(s).filter(Boolean); } catch (e) { note(e); return [{ p: FAIL }]; }
      }
    });
  }
  /* the Tick bonuses that make up "Other Tick bonuses", each measured with its own definitions and the same switches
     computeMods uses; the test multiplies them back to I.mods(s).tick */
  function prodTick(defs, nOf, s) {
    var p = BN.ONE;
    defs.forEach(function (d, k) {
      var n = nOf(d, k);
      if (!(n > 0) || !d.eff) return;
      d.eff.forEach(function (e) { if (e[0] === 'tick') { var v = e[1](n, s); if (v === v) p = p.mul(v); } });
    });
    return p;
  }
  function tickSources(s, M) {
    var out = [];
    var add = function (name, v) { out.push([name, v]); };
    var rules = BN.ONE;
    [B.JOURNEYS.filter(function (j) { return s.journeys && s.journeys.active === j.id; })[0],
      B.DREAMS.filter(function (d) { return s.dreams && s.dreams.active === d.id; })[0]].forEach(function (d) {
      if (d) d.rules.forEach(function (r) { if (r[0] === 'tick') rules = rules.mul(r[1]); });
    });
    add('the challenge', rules);
    var one = function () { return 1; };
    if (!M.noWorkshop) add('the Workshop', prodTick(B.WORKSHOP.concat(B.MASTERWORKS), function (d) { return s.workshop[d.id]; }, s));
    if (s.built >= 1 && !M.noChambers) add('the Chambers', prodTick(B.CHAMBERS, function (d, k) { return s.chambers[k]; }, s));
    if (s.built >= 7) add('the Mind', prodTick(B.MIND, function (d) { return s.mind[d.id] ? 1 : 0; }, s));
    if (s.built >= 6) {
      var spE = s.tot.blueprintsAw ? s.tot.blueprintsAw.l1p() : 0;
      add('the Vertebrae', prodTick(B.VERTEBRAE, function (d, k) { return SIM().vertE(s, k) <= spE ? 1 : 0; }, s));
    }
    if (!M.noJourneyRewards) add('Journey rewards', prodTick(B.JOURNEYS, function (d) { return s.journeys.done[d.id] ? 1 : 0; }, s));
    add('Dream rewards', prodTick(B.DREAMS, function (d) { return s.dreams.done[d.id] ? 1 : 0; }, s));
    if (!M.noMenagerie) B.CREATURES.forEach(function (c) { add('the ' + c.name, prodTick([c], function () { return s.creatures[c.id] ? 1 : 0; }, s)); });
    B.DERIVED.forEach(function (d) {
      if (!d.when(s)) return;
      add(d.id === 'steamPressure' ? partOf('lungs').resName : null, prodTick([d], one, s));      // unnamed ones count in "the rest"
    });
    B.BUFFS.forEach(function (b) {
      if (!b.eff) return;
      var on = s.buffs.some(function (x) { return x && x.id === b.id && x.t > 0; });
      add('the ' + b.name, prodTick([b], function () { return on ? 1 : 0; }, s));
    });
    return out;
  }

  /* ---------------------------------------------------------------- The mechanism */
  topic('gains', 'mech', 'What do Multiplier, Speed and Teeth do to your gains?',
    function (s) { return !!s.pawl; },
    function (s) {
      var M = mods(s), sim = SIM();
      var heart = function () { return s.trains.main[0]; };
      var owM = function () { return (s.pawl && !M.noOverwind && s.overwind.active > 0) ? B.OVERWIND.mult * M.owPow : owAlways(s, M); };
      return [
        para(function () { return 'Every gear row shows three numbers. Multiplier: what that gear multiplies every payout by. Speed: its turns each second (rev/s). Teeth: a speed bonus given to it by the gear outside it.'; }),
        para(function () { return 'All your Ticks are paid by one gear, the Heart Gear. Each time it turns, it pays out once:'; }),
        rule(function () { return 'Ticks per second = Heart Gear turns per second × Ticks paid per turn'; }),
        rule(function () { return 'Ticks paid per turn = every gear\'s Multiplier, multiplied together × the Bell Cams × the Escapements × your other Tick bonuses'; }),
        powerNote(s),
        head('What acts at once'),
        para(function () { return 'Multiplier acts at once, on every gear. Raise the Multiplier of any one gear that turns, the first or the last, and Ticks per second rises by the same factor.'; }),
        para(function () {
          var extra = [];
          if (knows(s, 'lungs') && !M.noWarp) extra.push('time warp');
          if (M.gameSpeed !== 1) extra.push('anything that makes the whole mechanism run faster');
          return 'Speed acts at once only on the Heart Gear, because only its turns pay.' +
            (extra.length ? ' Its turns per second are its Speed times ' + joinOr(extra) + '; the Speed on its row leaves that out.' : '');
        }),
        para(function () {
          if (M.speedRule === 1) return SKIP;
          return 'Right now ' + (chal(s) || 'a challenge') + ' multiplies the Speed of every main gear by ' + F(M.speedRule) + '.';
        }),
        head('What acts over time'),
        para(function () { return 'The Speed of every other gear is not in the payout. It pays later: each turn raises that gear\'s own Multiplier a little and gives teeth to the gear inside it, which then turns faster. Teeth on the Heart Gear pay at once; on the others, later, as more turns.'; }),
        now([
          ['Heart Gear turns per second', function () { return SP(sim.speed(s, 'main', 0).mul(tmOf(s))); }],
          ['From its level', function () { return 'level ' + heart().lvl + ', ' + SP(B.GEARS[0].baseSpeed * heart().lvl) + ' rev/s'; }],
          ['From its teeth', function () { return X(heart().teeth.add(1).pow(B.TEETH_EXP)); }],
          ['From ' + B.GLOBALS.oil.name, function () { return X(oilTerm(s, M)); }],
          ['From other speed bonuses', function () { return X(M.speed.mul(M.speedRule).mul(owM())); }],
          struck(s, TB.NINTH_HOUR) ? ['The Ninth Gear\'s part of that', function () { return X(TW().ninth(s).x); }] : null,
          ['Game speed', function () { return X(tmOf(s)); }],
          ['Ticks paid per turn', function () { return F(sim.payout(s, 'main')); }],
          ['Ticks per second', function () { return F(sim.rate(s, 'main')); }],
          ['Your gear Multipliers', function () {
            var o = owned(s);
            return o.length ? o.map(function (i) { return X(sim.gearMult(s, 'main', i)); }).join(', ') : 'none';
          }],
          ['All of them multiplied', function () {
            var p = BN.ONE;
            owned(s).forEach(function (i) { p = p.mul(sim.gearMult(s, 'main', i)); });
            return X(p);
          }],
          [B.GLOBALS.bell.name + 's', function () { return X(bellTerm(s, M)); }],
          [B.GLOBALS.esc.name + 's', function () { return X(escTerm(s, M)); }],
          ['Other Tick bonuses', function () {
            if (!M.tick.gt(1.0005)) return 'none yet';
            var src = tickSources(s, M).filter(function (x) { return x[0] && x[1].gt(1.0005); });
            src.sort(function (a, b) { return b[1].log10() - a[1].log10(); });
            var top = src.slice(0, 3), named = BN.ONE;
            top.forEach(function (x) { named = named.mul(x[1]); });
            var rest = M.tick.div(named);
            var parts = top.map(function (x) { return x[0] + ' ' + X(x[1]); });
            if (rest.gt(1.0005) || rest.lt(0.9995)) parts.push('the rest ' + X(rest));
            return X(M.tick) + (parts.length ? ': ' + parts.join(', ') : '');
          }],
          ['Payout raised to the power', function () { return M.tickPow === 1 ? SKIP : F(M.tickPow); }],
          ['Other gears turning (not in the payout)', function () {
            var o = owned(s).filter(function (i) { return i > 0; });
            if (!o.length) return 'none yet';
            var t = tmOf(s);
            var a = o.slice(0, 3).map(function (i) { return gname(i) + ' ' + SP(sim.speed(s, 'main', i).mul(t)) + ' a second'; });
            return a.join(', ') + (o.length > 3 ? ' and ' + (o.length - 3) + ' more' : '');
          }]
        ])
      ];
    }, LOCK.pawl);

  topic('cascade', 'mech', 'How do teeth and Multipliers grow, and why is a gear still locked?',
    function (s) { return !!s.pawl && (SIM().unlocked(s, 'main', 1) || seen(s, 'mech:g1') || anyReset(s)); },
    function (s) {
      var M = mods(s), sim = SIM(), q = B.MULT_POW;
      return [
        para(function () {
          var per = M.teeth.mul(B.TEETH_PER_REV);
          var rate = M.noTeeth ? 'none at all right now, because ' + (chal(s) || 'a challenge') + ' switches teeth off'
            : per.gte(1) ? 'about ' + F(per) + ' teeth for every turn' : 'about one tooth for every ' + F(BN.ONE.div(per)) + ' turns';
          return 'The gears are a chain: every turn of a gear gives teeth to the gear inside it, ' + rate +
            '. The ' + gname(1) + ' feeds the ' + gname(0) + ', and so on outward; your outermost gear has nothing feeding it.';
        }),
        rule(function () { return 'Speed = base speed × level × (1 + teeth) to the power ' + F(B.TEETH_EXP) + ' × your speed bonuses'; }),
        para(function () { return 'The first teeth help most: ten times the teeth gives only about ' + X(Math.pow(10, B.TEETH_EXP)) + ' the Speed. Teeth last for the run; any reset clears them.'; }),
        para(function () {
          var root = q === 2 ? 'square' : q === 3 ? 'cube' : ord(q);
          return 'A Multiplier is a level bonus times a grown part. Each turn adds ' + F(q) + ' × the gear\'s multiplier gain to a running total, and the grown part is the ' + root +
            ' root of that total, so early turns lift it most. Once the grown part is well above one, doubling it takes about ' + F(Math.pow(2, q) - 1) +
            ' times the turns it has made so far at a steady gain (fewer if the gain rose); the row below has yours. Ratchets and Tempers raise the gain.';
        }),
        head('Why a gear is still locked'),
        para(function () {
          var lim = Math.min(M.gearLimit, s.trains.main.length);
          return 'A gear opens when the gear inside it reaches level ' + B.UNLOCK_LVL + ', and then stays open for the run, even when a Temper drops that gear back to level ' +
            B.TEMPER_DROP + '. A reset closes the outer gears; they reopen by the same rule.' +
            (M.keepTemper ? ' A metal kept through a Rewind does not count: the gear inside must reach level ' + B.UNLOCK_LVL + ' again in this run.' : '') +
            (lim < s.trains.main.length ? ' Right now ' + (chal(s) || 'a challenge') + ' lets only the first ' + lim + ' gears turn.' : '');
        }),
        now([
          ['Teeth fed to the Heart Gear each second', function () {
            if (M.noTeeth) return 'none in this challenge';
            if (!(owned(s).indexOf(1) >= 0)) return 'none yet: the ' + gname(1) + ' is not turning';
            return F(sim.speed(s, 'main', 1).mul(tmOf(s)).mul(M.teeth).mul(B.TEETH_PER_REV));
          }],
          ['Heart Gear teeth', function () { return F(s.trains.main[0].teeth); }],
          ['Speed those teeth give it', function () { return X(s.trains.main[0].teeth.add(1).pow(B.TEETH_EXP)); }],
          ['Outermost gear', function () { var o = owned(s); return o.length ? gname(o[o.length - 1]) : SKIP; }],
          ['Its turns this run', function () { var o = owned(s); return o.length ? F(s.trains.main[o[o.length - 1]].revs) : SKIP; }],
          ['Its grown Multiplier (no level bonus)', function () { var o = owned(s); return o.length ? X(s.trains.main[o[o.length - 1]].mult) : SKIP; }],
          ['Turns to double that, at today\'s gain', function () {
            var o = owned(s); if (!o.length) return SKIP;
            var j = o[o.length - 1], g = s.trains.main[j];
            if (g.revs.lt(1)) return 'it has hardly turned yet';
            var need = g.mult.pow(q).mul(Math.pow(2, q) - 1).div(sim.gain(s, 'main', j).mul(q));
            var sp = sim.speed(s, 'main', j).mul(tmOf(s));
            if (sp.m === 0) return F(need);
            var secs = need.div(sp).toNumber();
            return F(need) + ', ' + (secs > 31536000 ? 'more than a year' : I.fmtTime(secs)) + ' at its Speed now';
          }],
          ['Next gear', function () {
            var gears = s.trains.main, lim = Math.min(M.gearLimit, gears.length);
            for (var i = 1; i < gears.length; i++) {
              if (i >= lim) return gname(i) + ' onward: sealed in this challenge';
              if (gears[i].lvl > 0) continue;
              return sim.unlocked(s, 'main', i) ? gname(i) + ': open to buy'
                : gname(i) + ': opens when the ' + gname(i - 1) + ' reaches level ' + B.UNLOCK_LVL + ' (it is at ' + gears[i - 1].lvl + ')';
            }
            return 'every gear is open';
          }]
        ])
      ];
    }, LOCK.chain);

  topic('levels', 'mech', 'What does a level buy, and what do the four Movements do?',
    function (s) { return !!s.pawl; },
    function (s) {
      var M = mods(s), sim = SIM(), G = B.GLOBALS;
      return [
        para(function () { return 'A level does two things at once. It raises the gear\'s Speed in step with its level: twice the level, twice the Speed. And it multiplies the gear\'s Multiplier by ' + F(B.LVL_MULT) + ' (' + P(B.LVL_MULT - 1) + '). Each level costs more than the last, and every gear stops at a level cap, where Temper takes over.'; }),
        para(function () { return 'The Speed of an outer gear pays later, through the cascade; its Multiplier bonus pays at once. So a level on the Heart Gear shows more at once than a level further out.'; }),
        head('The Movements'),
        para(function () { return G.bell.name + ': Ticks per turn × (1 + ' + F(G.bell.per * num(M.bell)) + ' for each ' + G.bell.name + '). Every ' + ord(B.BELL_OCTAVE) + ' ' + G.bell.name + ' rings an octave higher, and all of them count double. Acts at once.'; }),
        para(function () { return G.ratchet.name + ': multiplier gain ' + X(G.ratchet.per) + ' per level, on every gear. Nothing changes this second; Multipliers grow faster from now on.'; }),
        para(function () { return G.oil.name + ': Speed ' + X(G.oil.per + M.oilBase) + ' per level, on every gear. The Heart Gear\'s share pays at once; the rest builds through the cascade.'; }),
        para(function () { return G.esc.name + ': Ticks per turn ' + X(G.esc.per) + ' per level. Acts at once.'; }),
        powerNote(s),
        para(function () {
          var c = chal(s);
          if (M.noGlobals) return 'Right now ' + (c || 'a challenge') + ' silences all four Movements.';
          var off = [];
          if (M.noBell) off.push(G.bell.name + 's');
          if (M.noOil) off.push(G.oil.name);
          return off.length ? 'Right now ' + (c || 'a challenge') + ' silences ' + joinAnd(off) + '.' : SKIP;
        }),
        now([
          ['Heart Gear level', function () { return s.trains.main[0].lvl + ' of ' + sim.cap(s, 0); }],
          [G.bell.name + 's', function () { return s.globals.bell + ', Ticks per turn ' + X(bellTerm(s, M)); }],
          [G.ratchet.name + 's', function () { return s.globals.ratchet + ', multiplier gain ' + X(ratTerm(s, M)); }],
          [G.oil.name, function () { return s.globals.oil + ', Speed ' + X(oilTerm(s, M)); }],
          [G.esc.name + 's', function () { return s.globals.esc + ', Ticks per turn ' + X(escTerm(s, M)); }]
        ])
      ];
    }, LOCK.pawl);

  topic('buttons', 'mech', 'Are the floating numbers bonuses? What do +% on buttons, ×10 and Max mean?',
    function (s) { return !!s.pawl; },
    function (s) {
      var M = mods(s), sim = SIM();
      return [
        para(function () {
          return 'The +N numbers that float up from the Heart Gear are not bonuses. Each is the Ticks the Heart Gear just paid for its latest turns, already in your total. Over a second they add up to your Ticks per second.' +
            (knows(s, 'head') && !s.lucid ? ' At the Tick limit they still show, but what they show is thrown away.' : '');
        }),
        para(function () { return 'The +x% on a buy button is how much Ticks per second would change at that instant if you bought now, for the whole batch your buy mode buys.'; }),
        list(function () {
          return [
            'It counts only what happens at once: a level on an outer gear shows its Multiplier bonus, not its Speed, which pays later.',
            'If Ticks per second would not move, it names what does, such as ' + joinOr(['multiplier gain', 'cascade teeth'].concat(tabOpen(s, 'workshop') ? ['Cogs per Rewind'] : [])) + '.',
            '+0% Ticks/s on a gear or Movement means the change is too small to show at one decimal place' +
              (knows(s, 'legs') ? ', or that a challenge has silenced it.' : '.'),
            tabOpen(s, 'workshop') ? 'A Workshop card that changes no rate at once shows no percentage.' : SKIP,
            'It leaves out the price and everything that pays later: it is not a ranking.',
            'A Temper always shows its Ticks per second change: a minus.'
          ];
        }),
        para(function () { return '×1, ×10 and Max set how many levels a button buys. ×10 is all or nothing: its price is for ten levels, or for what is left under the cap. Max buys all you can pay for, and "next N%" shows how close your leftover Ticks are to one more.'; }),
        now([
          ['The floating numbers add up to', function () { return F(sim.rate(s, 'main')) + ' Ticks a second'; }],
          ['Each Heart Gear turn pays', function () { return F(sim.payout(s, 'main')) + ' Ticks'; }],
          ['Buy mode', function () { return s.buyMode === 'max' ? 'Max' : '×' + F(s.buyMode); }],
          ['Level up on the Heart Gear reads', function () {
            var p = sim.plan(s, 'main', 0);
            if (p.max) return 'nothing: it is at its cap, and Temper replaces the button';
            var e = I.econ.effect(s, { k: 'gear', t: 'main', i: 0 });
            return P(e.pct) + ' ' + e.unit;
          }],
          ['Heart Gear button would buy', function () {
            var p = sim.plan(s, 'main', 0);
            if (p.max) return 'nothing: Temper takes its place';
            return p.n > 0 ? p.n + (p.n === 1 ? ' level for ' : ' levels for ') + F(p.cost) + ' Ticks'
              : 'nothing yet: ' + p.batch + (p.batch === 1 ? ' level costs ' : ' levels cost ') + F(p.cost) + ' Ticks';
          }],
          ['Level up further out reads', function () {
            var o = owned(s), j = o.length ? o[o.length - 1] : 0;
            if (j < 1) return 'no outer gear yet';
            var p = sim.plan(s, 'main', j);
            if (p.max) return gname(j) + ': at its cap';
            if (p.locked) return gname(j) + ': not for sale right now';
            var e = I.econ.effect(s, { k: 'gear', t: 'main', i: j }), g = s.trains.main[j], k = p.n > 0 ? p.n : p.batch;
            return gname(j) + ': ' + P(e.pct) + ' ' + e.unit + ', while its Speed goes from ' + SP(sim.speed(s, 'main', j)) + ' to ' +
              SP(sim.speed(s, 'main', j).mul(g.lvl + k).div(g.lvl)) + ' rev/s, which pays later';
          }],
          [B.GLOBALS.ratchet.name + ' reads', function () {
            if (M.noGlobals) return SKIP;
            var e = I.econ.effect(s, { k: 'global', id: 'ratchet' });
            return P(e.pct) + ' ' + e.unit;
          }]
        ])
      ];
    }, LOCK.pawl);

  topic('overwind', 'mech', 'What do Overwind and the Golden Cog do?',
    function (s) { return !!s.pawl; },
    function (s) {
      var M = mods(s), sim = SIM(), W = B.OVERWIND;
      var owMult = function () { return W.mult * M.owPow; };
      var frenzy = function () { var d = B.BUFFS.filter(function (b) { return b.dur > 0 && b.eff && b.eff[0][0] === 'tick'; })[0]; if (!d) throw new Error('no Tick gift'); return d; };
      var windfall = function () { var d = B.BUFFS.filter(function (b) { return b.instant === 'windfall'; })[0]; if (!d) throw new Error('no Windfall'); return d; };
      return [
        para(function () {
          return 'Overwind. A bar charges over ' + DUR(W.cd) + '. When it is full, press and hold the gears for ' + DUR(W.hold) +
            ': every gear\'s Speed is ' + X(owMult()) + ' for ' + DUR(W.dur + M.owDur) + '. The Heart Gear turns ' + X(owMult()) +
            ' as fast, so Ticks per second is ' + X(owMult()) + ' at once; the other gears speed up too, so Multipliers and teeth build faster, and what they gain stays. A reset empties the bar.' +
            (M.noOverwind ? ' Right now ' + (chal(s) || 'a challenge') + ' seals Overwind.' : '');
        }),
        para(function () {
          return 'The Golden Cog. The first comes ' + DUR(I.newState(0).golden.next) + ' into a new game; after that, one every ' + DUR(B.GOLDEN.minGap / M.goldFreq) + ' to ' + DUR(B.GOLDEN.maxGap / M.goldFreq) +
            ' of play. It rolls across the screen for ' + DUR(B.GOLDEN.life) + '. Tap it for one of ' + B.BUFFS.length + ' gifts, each equally likely:';
        }),
        list(function () {
          return B.BUFFS.map(function (b) {
            if (b.instant === 'windfall') return b.name + ': Ticks equal to ' + DUR(b.secs * M.goldDur) + ' of your Ticks per second, paid at once.';
            if (b.instant === 'overwind') return b.name + ': your Overwind bar is filled.';
            var e = b.eff[0], v = X(num(e[1](1, s)));
            var what = e[0] === 'tick' ? 'Ticks ' + v : e[0] === 'speed' ? 'every gear\'s Speed ' + v
              : e[0] === 'teeth' ? 'teeth arrive ' + v + ' faster, and the teeth gained stay' : null;
            if (!what) throw new Error('unknown gift ' + b.id);
            return b.name + ': ' + what + ', for ' + DUR(b.dur * M.goldDur) + '.';
          });
        }),
        para(function () { return 'Different gifts stack; the same gift tapped again restarts its clock. The wait counts only while you are playing, and a cog you miss starts the next wait.'; }),
        para(function () {
          if (!(M.owShare > 0)) return SKIP;
          return 'Right now the Tourbillon is mounted: ' + RPCT(M.owShare) + ' of Overwind\'s push is on all the time, and ' + (M.noGolden ? 'no Golden Cog appears' : 'Golden Cogs come at ' + RPCT(TB.COMP_UP_GOLD * s.tower.comps.tourbillon.lvl) + ' of the usual rate') + ' while it stays mounted.';
        }),
        powerNote(s),
        now([
          ['Overwind', function () {
            var o = s.overwind;
            if (M.noOverwind) return 'sealed in this challenge';
            if (o.active > 0) return 'running: every gear ' + X(owMult()) + ' for ' + DUR(Math.ceil(o.active)) + ' more';
            var steady = M.owShare > 0 ? 'every gear ' + X(owAlways(s, M)) + ' from the Tourbillon; ' : '';
            if (o.charge >= 1) return steady + 'ready: hold the gears for ' + DUR(W.hold);
            return steady + PCT(o.charge) + ' charged';
          }],
          [B.BUFFS.filter(function (b) { return b.instant === 'windfall'; }).map(function (b) { return b.name; })[0] + ' now would pay', function () {
            var d = windfall();
            return F(sim.rate(s, 'main').mul(d.secs * M.goldDur)) + ' Ticks';
          }],
          ['Ticks per second with a ' + B.BUFFS.filter(function (b) { return b.dur > 0 && b.eff && b.eff[0][0] === 'tick'; }).map(function (b) { return b.name; })[0], function () {
            var d = frenzy();
            var run = s.buffs.filter(function (b) { return b.id === d.id && b.t > 0; })[0];
            if (run) return 'running now, ' + DUR(Math.ceil(run.t)) + ' left: already in your ' + F(sim.rate(s, 'main'));
            var c = clone(s);
            c.buffs.push({ id: d.id, t: d.dur * M.goldDur });
            I.dirty(c);
            return F(sim.rate(c, 'main')) + ' instead of ' + F(sim.rate(s, 'main'));
          }],
          ['Golden Cogs caught', function () { return String(s.counts.golden); }]
        ])
      ];
    }, LOCK.pawl);

  /* ---------------------------------------------------------------- Temper and Rewind */
  topic('temper', 'temper', 'What does a Temper do, and why does it show a minus?',
    function (s) {
      return s.counts.tempers > 0 || anyReset(s) ||
        s.trains.main.some(function (g, i) { return g.lvl > 0 && g.lvl >= SIM().cap(s, i); });
    },
    function (s) {
      var M = mods(s), sim = SIM(), drop = B.TEMPER_DROP;
      var starKnown = s.trains.main.some(function (g) { return g.temper >= B.MAX_TEMPER || g.star > 0; }) || s.counts.awakens >= 1;
      return [
        para(function () {
          return 'At its level cap a gear\'s Level up button becomes a free Temper. It sends the gear back to level ' + drop + ' and raises its cap by ' + B.TEMPER_CAP_ADD +
            '; its multiplier gain per turn becomes ' + X(B.TEMPER_GAIN) + ' and its levels ' + X(Math.pow(B.TEMPER_COST_MUL, M.costPow)) + ' more expensive' +
            (M.costPow !== 1 ? ' (' + (chal(s) || 'a challenge') + ' raises prices to a power)' : '') +
            '. It keeps its teeth, its turns and the grown part of its Multiplier; the level bonus falls with the levels, which is the minus below.';
        }),
        para(function () {
          var top = Math.max.apply(null, s.trains.main.map(function (g) { return g.temper; }));
          var shown = starKnown ? B.METALS.length : Math.min(B.METALS.length, top + 2);
          var metals = B.METALS.slice(0, shown).join(', ') + (shown < B.METALS.length ? ', and more beyond' : '');
          return 'Metals count Tempers: ' + metals + '. Cap = ' + B.BASE_CAP + ' + ' + B.TEMPER_CAP_ADD + ' per Temper' +
            (starKnown ? ' or star rank' : '') + (M.capAdd > 0 ? ' + ' + F(M.capAdd) + ' from bonuses' : '') + '.' +
            (starKnown ? ' After ' + B.METALS[B.MAX_TEMPER] + ', with the ' + pname('heart') + ' built, further Tempers are star ranks: same drop and cap, but gain ' + X(B.STAR_GAIN) +
              ' and level prices ' + X(Math.pow(B.STAR_COST_MUL, M.costPow)) + ' more expensive.' : '');
        }),
        head('Why the plate shows a minus'),
        para(function () { return 'It is the instant change in Ticks per second. Each gear level is ' + P(B.LVL_MULT - 1) + ' on the payout:'; }),
        list(function () {
          return [
            'Tempering any gear but the Heart Gear leaves you ' + F(B.LVL_MULT) + ' to the power (' + drop + ' − its cap) of your income.',
            'Tempering the Heart Gear also cuts its Speed to (' + drop + ' ÷ its cap), so its minus is bigger.'
          ];
        }),
        powerNote(s),
        para(function () {
          return 'Income recovers as you rebuy the levels, and the gear\'s Multiplier then grows faster (about ' +
            X(Math.pow(B.TEMPER_GAIN, 1 / B.MULT_POW)) + ' in the long run, not ' + X(B.TEMPER_GAIN) + '). A Rewind resets metals to ' + B.METALS[0] +
            (M.keepTemper ? '; a Vertebra keeps yours now' : '') + '.';
        }),
        para(function () {
          var k = reachStageOf('Auto-Temper');
          var granted = has(s, 'rarm') && I.body.reachStage(s) > k;
          if (!granted) return SKIP;
          return 'Auto-Temper (' + pname('rarm') + ') does this on each pass; its Workshop switch is ' +
            (s.auto.temper && s.auto.temper.on === false ? 'off' : 'on') + (M.noAuto ? ', but ' + (chal(s) || 'a challenge') + ' holds all automation still' : '') + '.';
        }),
        now(s.trains.main.map(function (g, i) { return i; }).filter(function (i) {
          return i === 0 || s.trains.main[i].lvl > 0 || seen(s, 'mech:g' + i);          // the gears the Mechanism shows: a stable set of rows
        }).map(function (i) {
          return [gname(i), function () {
            var g = s.trains.main[i], cap = sim.cap(s, i);
            var metal = B.METALS[g.temper] + (g.star > 0 ? ' ★' + g.star : '');
            if (!SIM().usable(s, 'main', i)) return metal + ' · sealed in this challenge';
            if (!(g.lvl > 0)) return metal + ' · not bought this run';
            var head0 = metal + ' · ' + g.lvl + '/' + cap;
            if (I.can(s, { k: 'temper', i: i })) return head0 + ' · plate reads ' + P(I.econ.effect(s, { k: 'temper', i: i }).pct);
            var c = clone(s);
            c.trains.main[i].lvl = cap;
            I.dirty(c);
            if (!I.can(c, { k: 'temper', i: i })) return head0 + ' · ' + (I.info(c, { k: 'temper', i: i }).locked || 'no Temper');
            return head0 + ' · at cap would read ' + P(I.econ.effect(c, { k: 'temper', i: i }).pct);
          }];
        }).concat([
          ['Heart Gear cap', function () {
            var h = s.trains.main[0];
            return B.BASE_CAP + ' + ' + B.TEMPER_CAP_ADD + ' × ' + (h.temper + (h.star | 0)) + (M.capAdd > 0 ? ' + ' + F(M.capAdd) : '') + ' = ' + sim.cap(s, 0);
          }],
          ['Heart Gear plate at that cap', function () {
            var cap = sim.cap(s, 0), pw = M.tickPow;
            var lv = Math.pow(B.LVL_MULT, (drop - cap) * pw), sp = drop / cap;
            return 'levels ' + X(lv) + ' × Speed ' + drop + '÷' + cap + ' = ' + X(lv * sp) + ', so ' + P(lv * sp - 1);
          }]
        ]))
      ];
    }, LOCK.caps);

  topic('rewind', 'temper', 'The Rewind: how do Ticks become Cogs, and what does it reset?',
    function (s) { return tabOpen(s, 'workshop'); },
    function (s) {
      var M = mods(s), L = LAY();
      var maxCap = Math.max.apply(null, s.trains.main.map(function (g, i) { return SIM().cap(s, i); }));
      var keepAllLvl = M.keepLvl > 0 && M.keepLvl >= maxCap;
      return [
        para(function () { return 'A Rewind winds the mechanism back and pays Cogs once, at that moment. It needs ' + F(B.REWIND_AT) + ' Ticks earned in one run.'; }),
        rule(function () { return 'Cogs = square root of (Ticks earned this run ÷ ' + F(B.REWIND_AT) + ') × your Cog bonuses, rounded down'; }),
        para(function () { return 'Earned means every Tick the gears made this run, spent or not; the Ticks a run starts with do not count. Because of the square root, four times the Ticks gives only twice the Cogs.'; }),
        para(function () { return 'It is a lump sum: your Cogs change only when you Rewind. "Cogs per minute" in the Workshop is that payout divided by the minutes the run has lasted. It is a division, not an income.'; }),
        head('What goes back, and what stays'),
        para(function () {
          var lost = ['your Ticks'];
          if (!keepAllLvl) lost.push(M.keepLvl > 0 ? 'gear levels above ' + M.keepLvl : 'gear levels');
          lost.push('Multipliers and teeth');
          if (!M.keepTemper) lost.push('metals');
          if (!M.keepGlobals) lost.push('the Movements');
          lost.push('the Overwind charge');
          return 'Goes back: ' + joinAnd(lost) + '.' + (M.startTicks > 0 || M.startGears > 0
            ? ' Some things you own hand part of this back at the start of the next run; the last line below shows what yours give.' : '');
        }),
        para(function () {
          var kept = ['your Cogs', 'Workshop upgrades', 'fitted auto-buyers and their switches', 'the Ratchet Pawl'];
          if (keepAllLvl) kept.push('every gear level');
          else if (M.keepLvl > 0) kept.push('gear levels up to ' + M.keepLvl);
          if (M.keepTemper) kept.push('metals');
          if (M.keepGlobals) kept.push('the Movements');
          if (s.built >= 1) kept.push('your body parts and their gears');
          if (tabOpen(s, 'automaton')) kept.push('the Ticks this Overhaul has earned');
          return 'Stays: ' + joinAnd(kept) + '.' + (tabOpen(s, 'automaton') ? ' An Overhaul empties your Cogs; it also empties the Workshop unless something you own keeps it.' : '');
        }),
        now([
          ['Ticks earned this run', function () { return F(s.tot.ticksRewind) + ' in ' + I.fmtTime(s.time.rewind); }],
          ['A Rewind now pays', function () {
            return L.canRewind(s) ? FI(L.cogGain(s)) + ' Cogs' : 'nothing yet: it needs ' + F(B.REWIND_AT) + ' Ticks earned this run';
          }],
          ['Your Cog bonuses', function () { return X(M.cogs); }],
          ['Cogs per minute right now', function () {
            if (!L.canRewind(s) || !(s.time.rewind > 0)) return 'nothing yet';
            return F(L.cogGain(s).div(s.time.rewind / 60)) + ' (the payout ÷ ' + F(s.time.rewind / 60) + ' minutes)';
          }],
          ['Cogs you hold', function () { return FI(s.res.cogs); }],
          ['The next run starts with', function () {
            var c = afterReset(s, 'rewind');
            return levelsText(c) + ' and ' + F(c.res.ticks) + ' Ticks';
          }]
        ])
      ];
    }, LOCK.workshop);

  topic('workshop', 'temper', 'The Workshop: what do its upgrades and auto-buyers do?',
    function (s) { return tabOpen(s, 'workshop'); },
    function (s) {
      var M = mods(s), L = LAY();
      var spring = function () { return B.WORKSHOP.filter(function (d) { return d.max > 1 && d.eff[0][0] === 'tick'; })[0]; };
      var memory = function () { return B.WORKSHOP.filter(function (d) { return d.max === 1 && d.eff[0][0] === 'tick'; })[0]; };
      var sealed = M.noWorkshop || M.noAuto;
      return [
        para(function () {
          var sp = spring();
          return 'Cogs buy Workshop upgrades, which stay through Rewinds. "Per level" compounds: ' + sp.name + ' at level ' + B.MASTERWORKS_AT + ' is Ticks ' +
            X(num(sp.eff[0][1](B.MASTERWORKS_AT, s))) + ', not ' + X(1 + (num(sp.eff[0][1](1, s)) - 1) * B.MASTERWORKS_AT) + '. Each level costs more than the last.';
        }),
        para(function () {
          var jb = B.WORKSHOP.filter(function (d) { return d.max > 1 && d.eff[0][0] === 'gain'; })[0];
          return 'A card shows the change at once, and its unit says what moves' +
            (jb ? ': ' + jb.name + ' read in multiplier gain, which lifts Ticks/s only as the gears turn.' : '.');
        }),
        para(function () {
          var cm = memory();
          return cm.name + ': unspent Cogs multiply your Ticks, more the more digits they have. Cards measure with your Cogs as they are, before paying lowers them.';
        }),
        para(function () {
          var sp = spring();
          return L.masterworksOpen(s)
            ? 'The Masterworks, opened by ' + sp.name + ' at level ' + B.MASTERWORKS_AT + ', have no maximum. Each level costs ' + X(B.MASTERWORKS[0].growth) + ' the last.'
            : 'The Masterworks stay sealed until ' + sp.name + ' reaches level ' + B.MASTERWORKS_AT + '.';
        }),
        anyReset(s) ? head('Auto-buyers') : null,
        para(when(anyReset(s), function () {
          return 'After any reset each gear row and Movement shows a small plate: pay its Cogs once to fit an auto-buyer, then it is the switch. A gear must be owned first. They stay through Rewinds' +
            (tabOpen(s, 'automaton') ? '; an Overhaul removes them with the Workshop unless something you own keeps it' : '') + '.';
        })),
        para(when(anyReset(s), function () {
          var order = B.GLOBAL_ORDER.map(function (k) { return B.GLOBALS[k].name; });
          return 'Each pass goes from the Heart Gear outward, then ' + joinAnd(order) + ', all from the same Ticks. ' +
            (M.autoBulk ? 'With bulk buying each gear takes all the levels the Ticks allow, and the Movements share what is left. '
              : 'Each buys one level per pass, whatever your buy mode. ') +
            'A fitted gear buys its first level when it opens. Auto-buyers never Temper.';
        })),
        para(when(anyReset(s), function () {
          var h = byEff(B.WORKSHOP, 'autoInt').map(function (d) { return d.name; });
          var v = num(effOf(byEff(B.WORKSHOP, 'autoInt')[0], 'autoInt', 1, s));
          var walked = byEff(B.JOURNEYS, 'autoInt').filter(function (j) { return s.journeys.done[j.id]; });
          var jt = walked.map(function (j) {
            return ' The ' + j.name + ' reward multiplies it by ' + F(num(effOf(j, 'autoInt', 1, s))) + (M.noJourneyRewards ? ', though ' + (chal(s) || 'a challenge') + ' silences it right now' : '') + '.';
          }).join('');
          return 'Passes start every ' + F(B.AUTO_INTERVAL) + ' seconds; ' + joinAnd(h) + ' each multiply that by ' + F(v) + '.' + jt +
            (knows(s, 'larm') ? ' Grip shortens it more.' : '') + ' It never goes below how often the game updates (every ' + F(B.STEP) + ' seconds).';
        })),
        para(when(sealed, function () {
          var c = chal(s) || 'a challenge';
          return M.noWorkshop && M.noAuto ? 'Right now ' + c + ' seals the Workshop and holds every auto-buyer still.'
            : M.noWorkshop ? 'Right now ' + c + ' seals the Workshop: none of its upgrades work.'
              : 'Right now ' + c + ' holds every auto-buyer still.';
        })),
        now([
          ['Cogs you hold', function () { return FI(s.res.cogs); }],
          [B.WORKSHOP.filter(function (d) { return d.max > 1 && d.eff[0][0] === 'tick'; }).map(function (d) { return d.name; })[0], function () {
            var sp = spring(), lv = s.workshop[sp.id] || 0;
            return 'level ' + lv + ' of ' + sp.max + ', Ticks ' + X(num(sp.eff[0][1](lv, s))) +
              (lv < sp.max ? '; the next level costs ' + FI(L.workshopCost(s, sp.id)) + (L.workshopCost(s, sp.id).eq(1) ? ' Cog' : ' Cogs') : '');
          }],
          [B.WORKSHOP.filter(function (d) { return d.max === 1 && d.eff[0][0] === 'tick'; }).map(function (d) { return d.name; })[0], function () {
            var cm = memory(), sp = spring();
            if (!(s.workshop[cm.id] > 0)) return 'costs ' + FI(cm.cost) + ' Cogs';
            if (M.noWorkshop) return 'sealed in this challenge';
            var f0 = num(cm.eff[0][1](1, s)), lv = s.workshop[sp.id] || 0;
            var out = 'Ticks ' + X(f0) + ' now';
            if (lv < sp.max) {
              var price = L.workshopCost(s, sp.id);
              if (s.res.cogs.gte(price)) {
                var c = clone(s); c.res.cogs = s.res.cogs.sub(price);
                var after = X(num(cm.eff[0][1](1, c)));
                if (after !== X(f0)) out += '; after paying ' + FI(price) + ' Cogs for the next ' + sp.name + ' level, ' + after;
              }
            }
            return out;
          }],
          ['Auto-buyers fitted', function () { var f = L.autoFitted(s); return f.n + ' of ' + f.of; }],
          ['A pass every', function () { return F(L.autoInterval(s)) + ' s'; }]
        ])
      ];
    }, LOCK.workshop);

  /* ---------------------------------------------------------------- Overhaul and the body */
  topic('overhaul', 'body', 'The Overhaul: how are Blueprints made, and what does it reset?',
    function (s) { return tabOpen(s, 'automaton'); },
    function (s) {
      var M = mods(s), L = LAY();
      var floorT = function () { return F(BN.pow10(B.OVERHAUL_AT_E)); };
      return [
        para(function () { return 'An Overhaul needs ' + floorT() + ' Ticks earned in one Overhaul, counted across every Rewind since the last one. It pays one lump sum of Blueprints, at once, and starts the run over.'; }),
        para(function () {
          return 'At ' + floorT() + ' Ticks earned the base payout is one Blueprint. Every ' + F(B.BP_DIV) + ' more zeros on the Ticks earned multiply it by ten: ten times the payout needs ' +
            F(B.BP_DIV) + ' more zeros, not ten times the Ticks. Your Blueprint bonuses multiply the base, and the result is rounded down. Spending Ticks does not lower it, and a Rewind in the middle does not restart it.';
        }),
        para(function () {
          return 'The per-minute figure is not income. It is the payout divided by how long this Overhaul has lasted: it rises while the payout grows faster than the clock and falls once it grows more slowly. The card remembers the run\'s best and says "past its best pace" when the figure drops below ' +
            PCT(B.AUTO_OH_PACE_FRAC) + ' of it, from ' + DUR(B.AUTO_OH_PACE_MIN) + ' into the run.';
        }),
        head('What goes back, and what stays'),
        para(function () {
          var anyKeep = M.keepTemper || M.keepLvl > 0 || M.keepGlobals;
          var c = clone(s); c.journeys.active = null; c.dreams.active = null; I.dirty(c);
          var K = mods(c);
          return 'Wiped: your Ticks, every gear (levels, Multipliers, teeth, metals), the Movements, your Cogs, the Overwind charge, and the Workshop with its fitted auto-buyers' +
            ((K.keepWorkshop || K.keepWorkshopAw) ? ' (yours are kept now)' : ' unless something you own keeps it') + '.' +
            (anyKeep ? ' What a Rewind keeps for you does not apply here.' : '') + ' No Cogs are paid.' +
            (M.startTicks > 0 || M.startGears > 0 || M.startCogs > 0 ? ' Some things you own hand part of this back at the start of the next run (starting Ticks, Cogs or gear levels); the last line below shows what yours give.' : '');
        }),
        para(function () { return 'Kept: the Blueprints you hold, and the body you have built with everything in it.'; }),
        now([
          ['Ticks earned this Overhaul', function () { return F(s.tot.ticksOverhaul) + ' in ' + I.fmtTime(s.time.overhaul); }],
          ['An Overhaul now pays', function () {
            return L.canOverhaul(s) ? FI(L.bpGain(s)) + ' Blueprints' : 'nothing yet: it needs ' + floorT() + ' Ticks earned this Overhaul';
          }],
          ['Base payout × your bonuses', function () {
            if (!L.canOverhaul(s)) return 'nothing yet';
            return F(BN.pow10((s.tot.ticksOverhaul.log10() - B.OVERHAUL_AT_E) / B.BP_DIV)) + ' × ' + F(M.blueprints) + ', rounded down';
          }],
          ['Ten times this payout needs', function () {
            if (!L.canOverhaul(s)) return 'nothing yet';
            return F(s.tot.ticksOverhaul.mul(BN.pow10(B.BP_DIV))) + ' Ticks earned (now ' + F(s.tot.ticksOverhaul) + ')';
          }],
          ['Per minute', function () {
            var o = L.bpOutlook(s);
            if (!o.can || o.rate.m === 0) return 'nothing yet';
            return F(o.rate) + (o.pace === null ? ' (no best yet)' : '; best ' + F(o.peak) + ', now ' + PCT(o.pace) + ' of it' + (o.past ? ', past its best pace' : ''));
          }],
          ['Blueprints you hold', function () { return F(s.res.blueprints); }],
          ['The next Overhaul starts with', function () {
            var c = afterReset(s, 'overhaul');
            var ws = Object.keys(c.workshop).length > 0 || Object.keys(s.workshop).length === 0;
            return levelsText(c) + ', ' + F(c.res.ticks) + ' Ticks, ' + FI(c.res.cogs) + ' Cogs, and the Workshop ' +
              (Object.keys(s.workshop).length === 0 ? 'empty' : ws ? 'kept' : 'emptied');
          }]
        ])
      ];
    }, LOCK.automaton);

  topic('auto-overhaul', 'body', 'Auto-Overhaul: where is the rule, and when does it fire?',
    function (s) { return knows(s, 'rarm'); },
    function (s) {
      var M = mods(s), L = LAY(), k = reachStageOf('Auto-Overhaul');
      var cfg = s.auto.overhaul;
      return [
        para(function () {
          return 'Auto-Overhaul arrives with the Right Arm\'s ' + ord(k + 1) + ' Reach stage, at about ' + F(reachAt(k)) + ' Reach. Its switch is in the Workshop, under Automation, on the Auto-Overhaul row, and it starts ' +
            (I.newState(0).auto.overhaul.on ? 'on' : 'off') + '. The Overhaul card in the Automaton shows the same readout, one line per trigger.';
        }),
        para(function () { return struck(s, TB.PEND_HOUR) && B.TOWER.PEND_EFF.some(function (e) { return e[0] === 'autoOverhaul'; }) ? 'Since you struck the Pendulum\'s Hour, it no longer waits for Reach.' : SKIP; }),
        para(function () { return 'It has three modes:'; }),
        list(function () {
          return [
            'Pace, the default, fires when any one of these holds: the payout would finish the next part (only while you hold less than its price); the payout is ' +
              X(B.AUTO_OH_DOUBLE) + (L.ohEarned(s) ? ' all the Blueprints this climb earned or more; or,' : ' the Blueprints you hold or more; or,') + ' once the run is ' + DUR(B.AUTO_OH_PACE_MIN) + ' old, Blueprints per minute has fallen below ' +
              PCT(B.AUTO_OH_PACE_FRAC) + ' of this run\'s best.',
            'Gain × fires when the payout reaches a number you set times the Blueprints you hold (at least one Blueprint).',
            'Seconds fires every so many seconds of the run, never under ' + DUR(B.AUTO_OH_TIME_MIN) + '.'
          ];
        }),
        para(function () {
          var holds = ['in the first moments of a run', 'below ' + F(BN.pow10(B.OVERHAUL_AT_E)) + ' Ticks this Overhaul'];
          if (knows(s, 'legs')) holds.push('while a Journey is underway');
          if (knows(s, 'head')) holds.push('while you hold the Tick limit with Awaken ready');
          return 'In every mode it holds back ' + joinOr(holds) + '. It waits while an Overwind is running and fires as it ends, if its condition still holds. An Overhaul you make by hand goes through at any time.';
        }),
        now([
          ['Reach', function () { return has(s, 'rarm') ? F(s.res.reach) + ' (Auto-Overhaul at about ' + F(reachAt(k)) + ')' : 'the Right Arm is not rebuilt yet'; }],
          ['Switch', function () {
            if (M.noAuto) return (cfg.on ? 'on' : 'off') + ', but ' + (chal(s) || 'a challenge') + ' holds all automation still';
            if (!M.autoOverhaul) return 'not available yet';
            return cfg.on ? 'on' : 'off';
          }],
          ['Mode', function () { return cfg.mode === 'time' ? 'Seconds, every ' + DUR(cfg.value) : cfg.mode === 'gain' ? 'Gain ×, at ' + F(cfg.value) + ' times what you hold' : 'Pace'; }],
          ['Right now it', function () {
            if (M.noAuto) return SKIP;
            var r = L.ohRule(s, { asIf: true }), on = cfg.on === true;
            var m = {
              off: 'needs the Reach first',
              journey: 'is paused during a Journey',
              early: 'is waiting: the run has only just begun',
              locked: 'is waiting for ' + F(BN.pow10(B.OVERHAUL_AT_E)) + ' Ticks this Overhaul (now ' + F(s.tot.ticksOverhaul) + ')',
              cap: 'is holding: your Ticks are at the limit and Awaken is ready',
              overwind: 'is due, and waits for the Overwind to end',
              due: on ? 'is Overhauling now' : 'would Overhaul now, if it were on',
              wait: on ? 'is waiting' : 'would wait, if it were on'
            };
            return m[r.state] || r.state;
          }],
          ['Finishes the next part', function () {
            var r = L.ohRule(s, { asIf: true });
            if (r.mode !== 'goal' || r.state === 'off') return SKIP;
            var c = r.conds[0];
            if (!c.partName) return 'no part left to build';
            if (!c.needs) return 'no: you already hold the ' + c.partName + '\'s price';
            return c.met ? 'yes, the ' + c.partName : 'no: this Overhaul pays ' + F(c.pays) + ', the ' + c.partName + ' needs ' + F(c.needs) + ' more';
          }],
          ['Pays ' + X(B.AUTO_OH_DOUBLE) + ' what ' + (L.ohEarned(s) ? 'this climb earned' : 'you hold'), function () {
            var r = L.ohRule(s, { asIf: true });
            if (r.mode !== 'goal' || r.state === 'off') return SKIP;
            return r.conds[1].met ? 'yes' : 'no: it needs a payout of ' + F(r.conds[1].needs);
          }],
          ['Pace below ' + PCT(B.AUTO_OH_PACE_FRAC) + ' of best', function () {
            var r = L.ohRule(s, { asIf: true });
            if (r.mode !== 'goal' || r.state === 'off') return SKIP;
            var c = r.conds[2];
            if (!c.armed) return 'checked from ' + DUR(c.min) + ' into the run';
            if (c.pace === null) return 'no best measured yet';
            return (c.met ? 'yes' : 'no') + ', now ' + PCT(c.pace) + ' of best';
          }],
          ['Fires at', function () {
            var r = L.ohRule(s, { asIf: true });
            if (r.mode === 'gain') return 'a payout of ' + F(r.firesAt) + ' (this run pays ' + F(r.gain) + ')';
            if (r.mode === 'time') return r.timeLeft === null ? 'no interval set' : DUR(r.timeLeft) + ' from now';
            return SKIP;
          }]
        ])
      ];
    }, LOCK.parts);

  topic('body', 'body', 'Body parts: what do they cost, and what do their trains do?',
    function (s) { return tabOpen(s, 'automaton'); },
    function (s) {
      var sim = SIM(), M = mods(s);
      var trainParts = B.PARTS.filter(function (p) { return !!B.TRAINS[p.id]; });
      var known = function (p) { return knows(s, p.id); };
      return [
        para(function () {
          return 'The body is built from Blueprints, one part at a time, in a fixed order: ' +
            B.PARTS.map(function (p, k) { return p.name + ' (' + F(I.body.partCost(k)) + ')'; }).join(', ') + '.';
        }),
        para(function () {
          var noTrain = B.PARTS.filter(function (p) { return !B.TRAINS[p.id]; }).map(function (p) { return p.name; });
          var res = trainParts.filter(known).map(function (p) { return p.resName; });
          return 'Every part' + (noTrain.length ? ' but the ' + joinAnd(noTrain) : '') + ' runs a small gear train by the main train\'s rules, paying its own resource' +
            (res.length ? ' (' + joinAnd(res) + ')' : '') + '. Its gears cost Blueprints, each level more expensive than the last, with no cap and no Temper. The first turns when the part is built; each next one opens at level ' +
            B.TRAIN_UNLOCK_LVL + ' of the one before.' +
            (M.trainGearLimit < Math.max.apply(null, trainParts.map(function (p) { return B.TRAINS[p.id].length; }))
              ? ' Right now ' + (chal(s) || 'a challenge') + ' lets only the first ' + M.trainGearLimit + ' gears of each body train turn.' : '');
        }),
        para(function () {
          return 'A body train is sped up by bonuses to body-train speed and by its own cascade teeth' +
            (knows(s, 'lungs') ? ', and by time warp (except the ' + pname('lungs') + ')' : '') +
            '; bonuses to its own resource raise what it pays. Bonuses to every gear\'s Speed or to multiplier gain (Oil, Ratchets, Overwind) reach the main train only. Rewinds and Overhauls leave the body alone' +
            (knows(s, 'head') ? '; an Awaken takes it back.' : '.');
        }),
        para(when(knows(s, 'heart'), function () {
          return 'The ' + pname('heart') + '\'s Chambers cost ' + partOf('heart').resName + '; each level is a lasting multiplier, more expensive than the last.' +
            (M.noChambers ? ' Right now ' + (chal(s) || 'a challenge') + ' switches the Chambers off until it ends.' : '');
        })),
        para(when(!!s.creatures.moth, function () { return 'Your ' + oneByEff(B.CREATURES, 'autoTrains').name + ' buys body-train gears with your Blueprints by itself; the Menagerie topic says how to keep it off the next part\'s price.'; })),
        now([
          ['Next part', function () { var p = I.body.nextPart(s); if (!p) return 'none: the body is complete'; var c = I.body.partCost(s.built); return p.name + ' at ' + F(c) + (BN.from(c).eq(1) ? ' Blueprint' : ' Blueprints'); }],
          ['Blueprints you hold', function () { return F(s.res.blueprints); }]
        ].concat(trainParts.filter(function (p) { return has(s, p.id); }).map(function (p) {
          return [p.name + ' train', function () {
            var g = s.trains[p.id];
            return g.filter(function (x) { return x.lvl > 0; }).length + ' of ' + g.length + ' gears turning, ' + F(sim.rate(s, p.id)) + ' ' + p.resName + ' a second';
          }];
        })).concat(has(s, 'heart') ? B.CHAMBERS.map(function (c, i) {
          return [c.name, function () { return 'level ' + (s.chambers[i] || 0) + ' (' + c.desc + '); the next costs ' + F(I.body.chamberCost(s, i)) + ' ' + partOf('heart').resName; }];
        }) : []))
      ];
    }, LOCK.automaton);

  topic('lungs', 'body', 'The Lungs: what does time warp cost?',
    function (s) { return knows(s, 'lungs'); },
    function (s) {
      var M = mods(s), body = I.body, steam = partOf('lungs').resName, lungs = pname('lungs');
      return [
        para(function () { return 'The ' + lungs + '\' train breathes ' + steam + ', in real seconds. Time warp spends it.'; }),
        para(function () {
          var w0 = B.WARP_MIN;
          return 'Warp ×N makes every train except the ' + lungs + ' turn N times as fast, so Ticks and the body\'s resources come N times as fast. It burns ' + steam +
            ' every real second: ' + X(w0) + ' burns ' + F(body.warpDrain(w0)) + ' a second, and each step up burns ' + X(B.WARP_DRAIN_GROWTH) + ' the step below (' +
            X(w0 + 1) + ' burns ' + F(body.warpDrain(w0 + 1)) + ', up to ' + X(B.WARP_MAX) + ' at ' + F(body.warpDrain(B.WARP_MAX)) + ').';
        }),
        para(function () {
          return 'Sustained means the ' + lungs + ' breathe at least as much ' + steam + ' as the warp burns: the tank never falls and the warp can run for ever. A faster warp is a burst: the tank pays the difference and lasts tank ÷ (burn − breathing) seconds, then the warp switches itself off. Growing the ' +
            lungs + ' raises the sustained step one at a time.';
        }),
        para(function () {
          return 'The tank holds ' + DUR(B.STEAM_CAP_SECS) + ' of the ' + lungs + '\' breathing, never less than ' + F(B.STEAM_CAP) + ' ' + steam +
            (M.steamCap !== 1 ? ', ' + X(M.steamCap) + ' from your bonuses' : '') + ', and refills as they breathe.';
        }),
        para(when(knows(s, 'rarm'), function () {
          var k = reachStageOf('Governor');
          return 'The Governor, the Right Arm\'s ' + ord(k + 1) + ' Reach stage (about ' + F(reachAt(k)) + ' Reach), holds warp for you at the sustained step; when a burst runs the tank dry it drops back to that step instead of stopping. Its switch is in the ' + lungs + '.' +
            (M.noAuto ? ' Right now ' + (chal(s) || 'a challenge') + ' holds all automation still, the Governor included.' : '');
        })),
        para(function () { return steam + ' also multiplies your Ticks: the more has ever gone into the tank, the bigger the bonus. ' + steam + ' breathed into a full tank is lost and does not count; burning it on warp makes room.'; }),
        para(when(M.noWarp, function () { return 'Right now ' + (chal(s) || 'a challenge') + ' stops time warp.'; })),
        now([
          [lungs, function () { return has(s, 'lungs') ? SKIP : 'not rebuilt yet in this Awakening'; }],
          [steam + ' breathed a second', function () { return has(s, 'lungs') ? F(body.steamRate(s)) : SKIP; }],
          ['Tank', function () { return has(s, 'lungs') ? F(s.res.steam) + ' of ' + F(body.steamCap(s)) : SKIP; }],
          ['Sustained warp', function () { if (!has(s, 'lungs')) return SKIP; var n = body.warpSustain(s); return n >= B.WARP_MIN ? X(n) : 'none yet'; }],
          ['Next step', function () {
            if (!has(s, 'lungs')) return SKIP;
            var n = body.warpNext(s);
            return n ? X(n.factor) + ' burns ' + F(n.drain) + ' a second; the ' + lungs + ' breathe ' + F(n.rate) + ', ' + PCT(n.frac) + ' of the way there counted in powers of ten' : 'they sustain the fastest warp';
          }],
          ['Warp now', function () {
            if (!has(s, 'lungs')) return SKIP;
            var w = s.warp, secs = body.warpSecs(s);
            if (!w.on || M.noWarp) return 'off; ' + X(w.factor) + ' would burn ' + F(body.warpDrain(w.factor)) + ' a second';
            return X(w.factor) + ', burning ' + F(body.warpDrain(w.factor)) + ' a second: ' + (secs === Infinity ? 'sustained' : 'the tank lasts ' + I.fmtTime(secs));
          }],
          ['Governor', function () {
            var g = body.governor(s);
            if (!g.granted || !has(s, 'lungs')) return SKIP;
            return g.active ? (g.holding ? 'holding ' + X(g.sus) : 'on, nothing sustained to hold yet') : 'switched off';
          }],
          [steam + '\'s bonus to Ticks', function () { return derivedOn('steamPressure', s) ? X(num(derivedVal('steamPressure', 'tick', s))) : SKIP; }]
        ])
      ];
    }, LOCK.parts);

  topic('limbs', 'body', 'The other body parts: what do their resources do?',
    function (s) { return knows(s, 'larm'); },
    function (s) {
      var M = mods(s), L = LAY(), body = I.body, C = I.challenge;
      return [
        para(when(!knows(s, 'larm'), function () { return 'Each part\'s resource is explained here once that part is built.'; })),
        para(when(knows(s, 'larm'), function () {
          return 'Grip (' + pname('larm') + ') shortens the wait between auto-buyer passes; from about ' +
            F(BN.pow10(Math.round(derivedAtE('gripBulk', 'grip')))) + ' it makes them buy in bulk; and it multiplies the teeth every gear passes on, in every train' +
            (derivedOn('gripTeeth', s) ? ': ' + X(num(derivedVal('gripTeeth', 'teeth', s))) + ' now' : '') + '.';
        })),
        para(when(knows(s, 'rarm'), function () {
          var fresh = I.newState(0).auto;
          var stages = B.REACH_NAMES.map(function (n, k) { return n + ' at about ' + F(reachAt(k)); });
          var on = [], off = [];
          B.REACH_NAMES.forEach(function (n, k) { var c = fresh[REACH_SWITCH[k]]; (c && c.on ? on : off).push(n); });
          return 'Reach (' + pname('rarm') + ') makes automation available: ' + joinAnd(stages) + '. ' +
            (on.length ? joinAnd(on) + ' start on' : '') + (on.length && off.length ? ', ' : '') + (off.length ? joinAnd(off) + ' start off' : '') +
            '; switches are in the Workshop, the Governor\'s in the ' + pname('lungs') + '. Reach also multiplies every Overhaul\'s Blueprints' +
            (derivedOn('reachBlueprints', s) ? ': ' + X(num(derivedVal('reachBlueprints', 'blueprints', s))) + ' now' : '') + '.';
        })),
        para(when(knows(s, 'legs'), function () {
          return 'Miles (' + pname('legs') + ') speed up the main gears only' +
            (derivedOn('milesMomentum', s) ? ' (' + X(num(derivedVal('milesMomentum', 'speed', s))) + ' now)' : '') + ' and open ' + B.JOURNEYS.length +
            ' Journeys: runs with a rule changed. Starting one, or leaving one early, is an Overhaul-style reset that pays nothing. When this Overhaul\'s Ticks reach the goal the rule lifts and the reward is yours for good. Auto-Overhaul pauses meanwhile; an Overhaul by hand pays as usual but restarts the goal count.' +
            (M.noJourneyRewards ? ' Right now ' + (chal(s) || 'a challenge') + ' silences Journey rewards.' : '');
        })),
        para(when(knows(s, 'spine'), function () {
          return 'Vertebrae (' + pname('spine') + '): ' + B.VERTEBRAE.length + ', each lit when the Blueprints earned this Awakening, spent or not, pass its mark; Overhaul counts do not matter. The marks never move. The first lights with the ' +
            pname('spine') + ' and the rest one by one after it. They work only while the ' + pname('spine') + ' is built.';
        })),
        para(when(knows(s, 'head'), function () {
          var owl = oneByEff(B.CREATURES, 'keepMind').name;
          return 'Thought (' + pname('head') + ') buys the Mind\'s ' + B.MIND.length + ' thoughts, each at a fixed price once the ones above it are owned. They stay through Overhauls, work only while the ' +
            pname('head') + ' is built, and an Awaken clears them unless the ' + owl + ' keeps them.';
        })),
        now([
          ['Grip', function () {
            if (!knows(s, 'larm')) return SKIP;
            if (!has(s, 'larm')) return 'the ' + pname('larm') + ' is not rebuilt yet';
            return F(s.res.grip) + '; a pass every ' + F(L.autoInterval(s)) + ' s, bulk buying ' + (M.autoBulk ? 'on' : 'off');
          }],
          ['Reach', function () {
            if (!knows(s, 'rarm')) return SKIP;
            if (!has(s, 'rarm')) return 'the ' + pname('rarm') + ' is not rebuilt yet';
            var n = body.reachStage(s);
            return F(s.res.reach) + '; ' + n + ' of ' + B.REACH_AT.length + ' stages' + (n ? ' (' + joinAnd(B.REACH_NAMES.slice(0, n)) + ')' : '');
          }],
          ['Miles', function () {
            if (!knows(s, 'legs')) return SKIP;
            if (!has(s, 'legs')) return 'the ' + pname('legs') + ' are not rebuilt yet';
            return F(s.res.miles) + '; ' + body.journeySlots(s) + ' of ' + B.JOURNEYS.length + ' Journeys opened by Miles, ' + Object.keys(s.journeys.done).length + ' walked';
          }],
          ['Journeys', function () {
            if (!knows(s, 'legs')) return SKIP;
            var act = C.active(s), walked = B.JOURNEYS.filter(function (j) { return s.journeys.done[j.id]; }).length;
            var out = walked + ' of ' + B.JOURNEYS.length + ' walked';
            if (act && act.kind === 'journey') out += '; ' + act.def.name + ' underway, ' + PCT(C.progress(s)) + ' of the way counted in powers of ten';
            var next = B.JOURNEYS.filter(function (j) { return !s.journeys.done[j.id] && !C.unlocked(s, 'journey', j.id); })[0];
            if (next) out += '; the next opens at ' + F(BN.pow10(next.atE)) + ' Miles' + (has(s, 'legs') ? '' : ' with the ' + pname('legs') + ' built');
            return out;
          }]
        ].concat([
          ['Vertebrae lit', function () {
            if (!knows(s, 'spine')) return SKIP;
            if (!has(s, 'spine')) return 'none until the ' + pname('spine') + ' is rebuilt';
            return body.vertebrae(s) + ' of ' + B.VERTEBRAE.length + ', from ' + F(s.tot.blueprintsAw) + ' Blueprints earned this Awakening';
          }],
          ['Next Vertebra', function () {
            if (!has(s, 'spine')) return SKIP;
            var e = body.spineE(s);
            for (var k = 0; k < B.VERTEBRAE.length; k++) {
              var at = SIM().vertE(s, k);
              if (at > e) return B.VERTEBRAE[k].desc + ', at ' + F(BN.pow10(at).sub(1)) + ' Blueprints earned';
            }
            return 'all are lit';
          }],
          ['Thought', function () {
            if (!knows(s, 'head')) return SKIP;
            if (!has(s, 'head')) return 'the ' + pname('head') + ' is not rebuilt yet';
            return F(s.res.thought) + ', ' + F(SIM().rate(s, 'head')) + ' a second; ' + Object.keys(s.mind).filter(function (k) { return s.mind[k]; }).length + ' of ' + B.MIND.length + ' thoughts';
          }]
        ]))
      ];
    }, LOCK.parts, function (s) {
      var names = [];
      ['larm', 'rarm', 'legs'].forEach(function (id) { if (knows(s, id)) names.push(partOf(id).resName); });
      if (knows(s, 'spine')) names.push('Vertebrae');
      if (knows(s, 'head')) names.push(partOf('head').resName);
      return names.length ? 'What do ' + joinAnd(names) + ' do?' : null;
    });

  /* ---------------------------------------------------------------- Awaken */
  topic('awaken', 'awaken', 'Awaken: what does it need, wipe and pay?',
    function (s) { return tabOpen(s, 'menagerie'); },
    function (s) {
      var M = mods(s), L = LAY(), cap = function () { return F(BN.pow10(B.CAP_E)); };
      var dreamsKnown = s.counts.awakens >= 1;
      return [
        para(function () {
          return s.lucid ? 'You are Lucid, so the Tick limit of ' + cap() + ' no longer applies to you: Ticks are never thrown away.'
            : 'The Ticks you hold stop at ' + cap() + ', the limit, and more earned is thrown away. But the Ticks earned this run, Overhaul and Awakening keep counting, so a Rewind or Overhaul at the limit pays for all of it.';
        }),
        para(function () {
          return 'Awaken, the third reset, needs all ' + B.PARTS.length + ' body parts built and ' + cap() + ' Ticks held right now; having held them earlier does not count.' +
            (s.lucid ? '' : ' Auto-Overhaul waits while you sit at the limit with Awaken ready; auto-Rewind does not, and a Rewind empties your Ticks.');
        }),
        para(when(!!s.lucid, function () { return 'Each Awaken is also one swing of the Clocktower. A Dream or Journey started or left is not.'; })),
        head('Sparks'),
        para(function () {
          var base = L.sparkPreview(I.newState(0), false);
          var mult = byEff(B.CREATURES, 'sparks').map(function (c) { return 'the ' + c.name + ' ' + X(num(effOf(c, 'sparks', 1, s))); });
          var dreamX = byEff(B.DREAMS, 'sparks').map(function (d) { return d.name + ' a further ' + X(num(effOf(d, 'sparks', 1, s))); });
          return 'Only an Awaken strikes Sparks: ' + FI(base) + ' with nothing multiplying it.' +
            (dreamsKnown ? ' Every Dream cleared multiplies every later Awaken\'s Sparks by ' + X(B.DREAM_SPARK_MULT) + (dreamX.length ? ', and clearing ' + joinAnd(dreamX) : '') + '.' : '') +
            (mult.length ? ' Of the creatures, ' + joinAnd(mult) + '.' : '') + (s.lucid ? '' : ' Nothing else changes it: not Blueprints, not how long the run took.') +
            (s.lucid ? ' Being Lucid adds a factor from the Ticks earned this Awakening: ten times more for every ' + X(BN.pow10(B.SPARK_DIV)) + ' above ' + F(BN.pow10(Math.floor(B.CAP_E))) + '.' : '') +
            (function () {                                             // what the tower adds, once its Hour has struck
              var more = [];
              if (struck(s, TB.SLOT_HOURS[0])) more.push('a mounted ' + compDef('repeater').name);
              if (struck(s, TB.MARCH_HOUR)) more.push('a crossing ' + marcher('sparks').name);
              deepBy(s, 'sparks').forEach(function (d) { more.push('the deeper ' + d.name); });
              return more.length ? ' ' + cap1(joinAnd(more)) + (more.length > 1 ? ' raise' : ' raises') + ' them too.' : '';
            })();
        }),
        head('What Awaken wipes and keeps'),
        para(function () {
          var res = B.PARTS.filter(function (p) { return p.resName; }).map(function (p) { return p.resName; });
          return 'Wiped: gears and metals, the Movements, Cogs, Blueprints, every body part, ' + joinAnd(res) + ', and time warp. The automation Grip and Reach gave stops until the arms are rebuilt and regrow.';
        }),
        para(function () {
          var KEEP = { keepChambers: 'the Chambers', keepWorkshopAw: 'the Workshop with its fitted auto-buyers', keepMind: 'the Mind', keepSpine: 'the record that lights the Vertebrae' };
          var by = B.CREATURES.map(function (c) {
            var k = c.eff.map(function (e) { return KEEP[e[0]]; }).filter(Boolean);
            return k.length ? 'the ' + c.name + ' keeps ' + joinAnd(k) : null;
          }).filter(Boolean);
          return 'Unless a creature keeps it: ' + joinAnd(by) + '. Kept things work again once their part is rebuilt: the Chambers with the ' + pname('heart') + ', the Vertebrae with the ' +
            pname('spine') + ', the Mind with the ' + pname('head') + '. Always kept: Sparks, creatures, cleared Journeys' + (dreamsKnown ? ' and Dreams' : '') + ', and every switch and setting.' +
            (s.lucid ? ' An Awaken keeps the Clocktower too; only a Strike takes the Sparks you hold.' : '');
        }),
        now([
          ['Ticks you hold', function () { return F(s.res.ticks) + (s.lucid ? ' (the limit no longer applies)' : ' of ' + cap()); }],
          ['Powers of ten to go', function () {
            if (s.lucid) return SKIP;
            var gap = s.res.ticks.isZero() ? B.CAP_E : Math.max(0, B.CAP_E - s.res.ticks.log10());
            return L.canAwaken(s) || gap < 1e-6 ? 'none: you are at the limit' : gap < 0.5 ? 'under one' : String(Math.round(gap));
          }],
          ['Body parts built', function () { return s.built + ' of ' + B.PARTS.length; }],
          ['Awaken', function () {
            if (ringing(s)) return 'not during a Peal: ring out first';
            if (s.lucid && chalKind(s) === 'dream') return 'not during a Dream: clear or leave it first';
            if (I.can(s, { k: 'awaken' })) return 'ready';
            if (s.built < B.PARTS.length) return 'not ready: ' + s.built + ' of ' + B.PARTS.length + ' body parts built';
            if (!L.canAwaken(s)) return 'not ready: it needs ' + cap() + ' Ticks held';
            var why = I.info(s, { k: 'awaken' }).locked;
            return 'not ready' + (why ? ': ' + why.charAt(0).toLowerCase() + why.slice(1) : '');
          }],
          ['Sparks it would strike', function () {
            return L.canAwaken(s) ? FI(L.sparkGain(s)) : FI(L.sparkPreview(s, false).mul(towerMul(s, 'sparks')).mul(1 + 1e-12).floor()) + ' (at the limit' + (s.lucid ? ', before the Lucid factor' : '') + ')';
          }],
          ['Times awakened', function () { return String(s.counts.awakens); }]
        ])
      ];
    }, LOCK.menagerie);

  topic('creatures', 'awaken', 'The Menagerie: what does each creature do?',
    function (s) { return tabOpen(s, 'menagerie'); },
    function (s) {
      var M = mods(s), L = LAY();
      var moth = function () { return oneByEff(B.CREATURES, 'autoTrains'); };
      var beetle = function () { return oneByEff(B.CREATURES, 'autoParts'); };
      var cost = function (c) { return ' (' + FI(c.cost) + (c.cost === 1 ? ' Spark)' : ' Sparks)'); };
      var ev = function (c, key) { return X(num(effOf(c, key, 1, s))); };
      return [
        para(function () {
          var c = moth();
          return 'The ' + c.name + cost(c) + ': body trains turn ' + ev(c, 'trainSpeed') + ' faster (not the main train), and it buys body-train gears with your Blueprints: each auto-buyer pass, one level of every open gear in every built train it feeds, or with bulk buying, cheapest levels first until none fits.';
        }),
        para(function () {
          return 'It is directed on the Train auto-buyer row in the Workshop: an on/off switch, one per built train, and "Keep the next part\'s cost in hand". With that off, the ' + moth().name +
            ' may spend every Blueprint you hold, the next part\'s price included: that is how it spends Blueprints you were saving. With it on, it spends only what is above that price. It starts ' + (B.MOTH_RESERVE ? 'on' : 'off') + '.';
        }),
        para(function () {
          var c = beetle();
          return 'The ' + c.name + cost(c) + ': Blueprints ' + ev(c, 'blueprints') + ' on every Overhaul, and it builds each part and the cheapest Heart Chamber the moment you can pay (two switches). In each pass the ' +
            moth().name + ' shops before the ' + c.name + ' builds.';
        }),
        list(function () {
          var owl = oneByEff(B.CREATURES, 'keepMind'), fox = oneByEff(B.CREATURES, 'keepChambers'), hare = oneByEff(B.CREATURES, 'gameSpeed'), whale = oneByEff(B.CREATURES, 'sparks');
          return [
            owl.name + cost(owl) + ': an Awaken keeps your Mind and the record that lights the Vertebrae; Thought ' + ev(owl, 'thought') + '.',
            fox.name + cost(fox) + ': keeps your Chambers, and the Workshop with its fitted auto-buyers, through every Awaken and every Overhaul.',
            hare.name + cost(hare) + ': every train runs ' + ev(hare, 'gameSpeed') + ' faster; clocks in seconds (gifts, the Golden Cog, auto-buyer passes) do not.',
            whale.name + cost(whale) + ': Sparks ' + ev(whale, 'sparks') + ', and Ticks × (one + every Spark you have ever struck) to the power ' + F(B.WHALE_POW) + '. Spending Sparks does not lower it.'
          ];
        }),
        para(function () {
          var c = chal(s);
          if (M.noMenagerie) return 'Right now ' + (c || 'a challenge') + ' puts every creature\'s effect to sleep until it ends.';
          if (M.noAuto) return cap1(c || 'a challenge') + ' allows no automation, so the ' + moth().name + ' and the ' + beetle().name + ' neither shop nor build; their other effects still count.';
          return SKIP;
        }),
        para(when(struck(s, TB.MARCH_HOUR) && !M.noAuto && !M.noMenagerie, function () { return 'Awake creatures also cross the Clocktower\'s dial, one a swing, and do something there too.'; })),
        now([
          ['Sparks you hold', function () { return FI(s.res.sparks); }],
          ['Awake', function () {
            var a = B.CREATURES.filter(function (c) { return s.creatures[c.id]; }).map(function (c) { return c.name; });
            return a.length ? joinAnd(a) : 'none yet';
          }],
          [B.CREATURES.filter(function (c) { return c.eff.some(function (e) { return e[0] === 'autoTrains'; }); }).map(function (c) { return c.name; })[0], function () {
            var c = moth();
            if (!s.creatures[c.id]) return 'asleep';
            if (M.noMenagerie) return 'put to sleep by this Dream';
            if (!M.autoTrains) return 'awake, but not buying in this challenge';
            if (s.auto.trains.on === false) return 'awake; its switch is off';
            var fed = Object.keys(B.TRAINS).filter(function (id) { return SIM().trainActive(s, id) && L.mothFeeds(s, id); }).map(pname);
            var left = Object.keys(B.TRAINS).filter(function (id) { return SIM().trainActive(s, id) && !L.mothFeeds(s, id); }).map(pname);
            return 'feeding ' + (fed.length ? joinAnd(fed) : 'no train' + (left.length ? ' (you switched every built one off)' : ' yet')) +
              '; keep-the-next-part is ' + (L.mothReserve(s) ? 'on' : 'off');
          }],
          ['It may spend', function () {
            if (!s.creatures[moth().id] || !M.autoTrains) return SKIP;
            var kept = L.mothKept(s);
            return F(L.mothBudget(s)) + ' of your ' + F(s.res.blueprints) + ' Blueprints' + (kept.m !== 0 ? ', keeping ' + F(kept) + ' for the ' + I.body.nextPart(s).name : '') + (L.mothFeeds(s, 'lungs') && L.mothFull(s, 'lungs') ? '; none on the Lungs, which hold ' + X(B.WARP_MAX) + ' warp' : '');
          }],
          ['Whole-mechanism speed', function () { return X(M.gameSpeed); }],
          ['Whale\'s bonus to Ticks', function () {
            var w = oneByEff(B.CREATURES, 'sparks');
            if (!s.creatures[w.id]) return SKIP;
            if (M.noMenagerie) return 'asleep in this Dream';
            return X(effOf(w, 'tick', 1, s)) + ' from ' + FI(s.tot.sparks) + ' Sparks ever struck';
          }]
        ])
      ];
    }, LOCK.menagerie);

  topic('dreams', 'awaken', 'Dreams: how do they work?',
    function (s) { return s.counts.awakens >= 1; },
    function (s) {
      var C = I.challenge;
      var done = function () { return B.DREAMS.filter(function (d) { return s.dreams.done[d.id]; }).length; };
      return [
        para(function () { return 'A Dream is a run with a rule, started free from the Menagerie. It wipes you as an Awaken would (your creatures\' keeps apply) but strikes no Sparks and is not counted as an Awaken. One Dream or Journey at a time.'; }),
        para(function () { return 'The rule binds until the Ticks earned since it began reach its goal, or you leave, which wipes you again for nothing. Spending does not set you back, and Rewinds and Overhauls inside are fine. Its bar counts powers of ten, so it crawls near the end.'; }),
        para(function () {
          if (deepOpen(s)) return 'Hour ' + TB.HOURS[TB.DEEP_HOUR - 1].roman + ' opened every cleared Dream again, as a deeper one with the same rule and a farther goal.';
          var tiers = [];
          B.DREAMS.forEach(function (d) { if (tiers.indexOf(d.needDone | 0) < 0) tiers.push(d.needDone | 0); });
          tiers.sort(function (a, b) { return a - b; });
          var text = tiers.map(function (n) {
            var c = B.DREAMS.filter(function (d) { return (d.needDone | 0) === n; }).length;
            return n === 0 ? c + ' open after your first Awaken' : c + ' more once ' + n + ' are cleared';
          });
          return 'There are ' + B.DREAMS.length + ' Dreams, in tiers: ' + joinAnd(text) + '.';
        }),
        para(function () { return 'Clearing one ' + (deepOpen(s) ? 'for the first time ' : '') + 'gives its reward for good, even inside later Dreams, and every later Awaken strikes ' + X(B.DREAM_SPARK_MULT) + ' the Sparks. The clear itself strikes none and does not wipe you.'; }),
        para(function () {
          var noAuto = B.DREAMS.filter(function (d) { return d.rules.some(function (r) { return r[0] === 'noAuto'; }); }).map(function (d) { return d.name; });
          var noMen = B.DREAMS.filter(function (d) { return d.rules.some(function (r) { return r[0] === 'noMenagerie'; }); }).map(function (d) { return d.name; });
          return (noAuto.length ? joinAnd(noAuto) + ' allows no automation: the Moth and the Beetle stop buying and building, though their other effects count. ' : '') +
            (noMen.length ? joinAnd(noMen) + ' puts every creature to sleep while it runs; their keeps still apply at its start.' : '');
        }),
        para(function () { return 'Lucid: clear all ' + B.DREAMS.length + ' Dreams and the Tick limit lifts for good; auto-Overhaul stops waiting at it, and Sparks gain a factor from the Ticks you earn. Awaken still needs ' + F(BN.pow10(B.CAP_E)) + ' Ticks held.'; }),
        para(function () {
          /* the Clocktower is built and opens with Lucid. The other doors are future expansions: say so plainly, and never
             quote a requirement as a goal to grind toward */
          var sealed = B.TEASERS.filter(function (t) { return t.id !== 'clocktower'; }).map(function (t) { return 'the ' + t.name; });
          return (s.lucid ? 'The Clocktower is open, on its own tab.' : 'Lucid opens the Clocktower, whose door has a lamp for each Dream cleared.') +
            (sealed.length ? ' Still sealed: ' + joinAnd(sealed) + '. Nothing is built there yet; no number of Ticks opens it.' : '');
        }),
        now([
          ['Dreams cleared', function () { return done() + ' of ' + B.DREAMS.length + (s.lucid ? '; you are Lucid' : ''); }],
          deepOpen(s) ? ['Deeper Dreams cleared', function () { return deepText(s); }] : null,
          ['Underway', function () {
            var a = C.active(s);
            if (!a || a.kind !== 'dream') return SKIP;
            return underway(s, a);
          }],
          ['Open to start now', function () {
            if (C.active(s)) return 'none until the current challenge ends';
            var o = B.DREAMS.filter(function (d) { return !s.dreams.done[d.id] && C.reason(s, 'dream', d.id) === null; }).map(function (d) { return d.name; });
            return o.length ? joinAnd(o) : (done() < B.DREAMS.length ? 'none right now' : SKIP);
          }],
          ['Still sealed', function () {
            var d = done(), n = B.DREAMS.filter(function (x) { return !s.dreams.done[x.id] && (x.needDone | 0) > d; });
            return n.length ? n.length + ' (they need more Dreams cleared)' : SKIP;
          }]
        ])
      ];
    }, LOCK.later);

  /* ---------------------------------------------------------------- The Clocktower (layer 4). I.tower is read at render time */
  var TW = function () { return I.tower; };
  var TB = B.TOWER;
  function hourNo(s) { return (s.tower && s.tower.hour) | 0; }
  function towerOpen(s) { return !!(I.tower && s.tower && I.tower.open(s)); }
  function struck(s, n) { return towerOpen(s) && hourNo(s) >= n; }
  function deepOpen(s) { return !!(I.tower && s.tower && I.tower.deepOpen(s)); }
  function deepText(s) { var c = TW().deepCount(s); return c.n + ' of ' + c.of; }
  /* a Dream in progress, against the goal it is running for (a deeper one has its own) */
  function underway(s, a) {
    return a.def.name + (a.deep ? ', deeper' : '') + ': ' + F(s.tot.ticksAwaken) + ' Ticks earned of ' + F(BN.pow10(a.goalE)) + ', ' + PCT(I.challenge.progress(s)) + ' of the way counted in powers of ten';
  }
  /* the creature whose crossing multiplies `key` (or that has that role) */
  function marcher(key) {
    var m = TB.MARCH.filter(function (d) { return d.key === key || d.role === key; })[0];
    return B.CREATURES.filter(function (c) { return c.id === m.id; })[0];
  }
  function hourName(n) { return TB.HOURS[n - 1].name; }
  function hourWord(n) { return hourName(n).replace('The ', ''); }
  function dreamDef(id) { var d = B.DREAMS.filter(function (x) { return x.id === id; })[0]; if (!d) throw new Error('no Dream ' + id); return d; }
  function deepDone(s, id) { return deepOpen(s) && !!s.dreams.deep[id]; }
  /* the first Hour that is engraved but not built (null once all twelve are) */
  function unbuilt() { return TB.HOURS[TB.HOURS_BUILT] || null; }
  function building() { var h = unbuilt(); return h ? 'Hour ' + h.roman + ' onward is still being built.' : ''; }
  function compEff(c, key, strength, s) { return effOf(c, key, strength, s); }
  function compDef(id) { var d = TB.COMPS.filter(function (c) { return c.id === id; })[0]; if (!d) throw new Error('no Complication ' + id); return d; }
  /* what an owned Complication does at its present strength (the Moonphase has its own row) */
  function compNow(c, k, s) {
    if (c.id === 'tourbillon') return ': ' + RPCT(compEff(c, 'owShare', k, s)) + ' of Overwind\'s push' + (compEff(c, 'owPow', k, s) > 1 ? ', which is ' + X(compEff(c, 'owPow', k, s)) + ' as strong' : '');
    if (c.id === 'fusee') return ': carries Ticks to the power ' + F(compEff(c, 'carry', k, s)) + ', swings ' + X(compEff(c, 'arc', k, s)) + ' as wide';
    if (c.id === 'repeater') return ': Blueprints ' + X(compEff(c, 'blueprints', k, s)) + ', Sparks ' + X(compEff(c, 'sparks', k, s)) + ', Cogs ' + X(compEff(c, 'cogs', k, s));
    return '';
  }
  function chimesText(n) { return F(n, { int: true }) + (num(n) === 1 ? ' Chime' : ' Chimes'); }
  function wheelLevels(s) { return s.tower.wheels.reduce(function (a, w) { return a + w.lvl; }, 0); }

  topic('strokes', 'tower', 'What are Strokes, and do they make anything faster?', towerOpen,
    function (s) {
      var T = TW(), at = T.hourAt(s), n = hourNo(s);
      return [
        para(function () { return 'Strokes are how far the Clocktower\'s minute hand has moved toward the next Hour. Think of them as progress, like the distance on a road.'; }),
        para(function () { return 'They are not a currency: nothing is bought with Strokes. They also do not speed up your Ticks or anything else while they add up. "Strokes a minute" is only how fast the tower\'s hand is moving.'; }),
        head('How they help the Idol'),
        list(function () {
          return [
            'You Awaken: the tower swings, and its wheels add Strokes.',
            'The Strokes move the minute hand. At the mark you can strike the Hour.',
            'The Hour struck is the reward: Ticks get ' + PCT(TB.HOUR_POW) + ' more zeros for good, a new rule opens, and you get Chimes.',
            'More Ticks lift each climb higher, so everything in the Idol grows faster and the next swings are bigger.'
          ];
        }),
        para(function () { return 'So a faster hand means the next Hour comes sooner, and the Hour is what speeds up the rest. To move the hand faster, buy the tower\'s wheels with Sparks. A Strike sets Strokes back to zero; what the Hour gave you stays.'; }),
        now([
          ['Strokes toward the next Hour', function () { return at ? F(s.tower.strokes) + ' of ' + F(at) : SKIP; }],
          ['Hours struck', function () { return FI(n); }],
          ['Ticks from Hours struck', function () { return n ? 'to the power ' + F(T.hourPow(n)) : 'nothing yet'; }]
        ])
      ];
    }, LOCK.tower);

  topic('swings', 'tower', 'The Clocktower: what is a swing, and what do the wheels do?', towerOpen,
    function (s) {
      var T = TW(), W = TB.WHEELS;
      return [
        para(function () {
          return 'Lucid opened the Clocktower. The whole Idol is one part of a bigger clock: each Awaken is one swing of its pendulum. Starting or leaving a Dream or Journey' +
            (struck(s, TB.PEAL_HOUR) ? ', or ringing a Peal,' : '') + ' does not swing it.';
        }),
        para(function () { return 'A swing adds Strokes, and Strokes only move the minute hand to the Hour. What comes back to the Idol comes from striking it.'; }),
        para(function () {
          return 'Sparks buy the tower\'s wheels, with no cap; each level costs more than the last. A wheel opens when the one before it reaches level ' + TB.WHEEL_UNLOCK_LVL +
            ', and works at ' + X(TB.WHEEL_START) + ' at once. They add Strokes only when you Awaken.';
        }),
        para(function () { return 'A swing works from the outermost wheel inward. Each wheel\'s multiplier gains: its gain × its level × the width of the swing × the multiplier of the wheel outside it' + (function () {
            var by = [];
            if (struck(s, TB.MARCH_HOUR)) by.push('a crossing ' + marcher('turn').name);
            deepBy(s, 'turn').forEach(function (d) { by.push('the deeper ' + d.name); });
            return by.length ? ' (' + joinAnd(by) + (by.length > 1 ? ' raise it)' : ' raises it)') : '';
          })() + '. Then the first wheel, the ' + W[0].name + ', strikes Strokes, and those count the width once more:'; }),
        rule(function () {
          return 'Strokes = ' + W[0].name + ' level × its multiplier × width × depth' + (struck(s, TB.QUARTER_HOUR) ? ' × the Bells' : '') +
            (struck(s, TB.SLOT_HOURS[0]) ? ' × any Complication' + (struck(s, TB.MARCH_HOUR) ? ' or creature' : '') + ' bonus' : '');
        }),
        para(function () {
          return 'Width is the time since your last Awaken: full at ' + DUR(TB.ARC_SECS) + ', and up to ' + X(TB.ARC_MAX) + ' at ' + DUR(TB.ARC_SECS * TB.ARC_MAX) +
            '. A quick Awaken is a small swing.' + (function () {
              var by = [];
              if (struck(s, TB.SLOT_HOURS[0])) by.push('the ' + compDef('fusee').name);
              if (struck(s, TB.MARCH_HOUR)) by.push('a crossing ' + marcher('arc').name);
              deepBy(s, 'arc').forEach(function (d) { by.push('the deeper ' + d.name); });
              return by.length ? ' ' + cap1(joinAnd(by)) + (by.length > 1 ? ' widen' : ' widens') + ' it further.' : '';
            })();
        }),
        para(function () {
          return 'Depth rewards a longer climb: ten times more for every ' + F(TB.DEPTH_DIV) + ' more zeros on the Ticks earned this Awakening past ' +
            F(BN.pow10(Math.floor(B.CAP_E))) + '. It is never below one.';
        }),
        now([
          ['Sparks you hold', function () { return FI(s.res.sparks); }]
        ].concat(W.map(function (w, i) {
          return [w.name, function () {
            if (T.wheelLocked(s, i)) return i > 0 && !T.wheelLocked(s, i - 1) ? 'opens when the ' + W[i - 1].name + ' reaches level ' + TB.WHEEL_UNLOCK_LVL : SKIP;
            return 'level ' + s.tower.wheels[i].lvl + ', multiplier ' + X(T.wheelMult(s, i)) + '; next level ' + FI(T.wheelCost(s, i, 1)) + ' Sparks';
          }];
        })).concat([
          ['Width of a swing now', function () { return towerOpen(s) ? PCT(T.arc(s)) : SKIP; }],
          ['A swing now would add', function () { return F(T.swingPreview(s)) + ' Strokes'; }],
          ['Strokes', function () { return F(s.tower.strokes); }],
          ['Swings since the last Strike', function () { return FI(s.tower.swings); }]
        ]))
      ];
    }, LOCK.tower);

  topic('strike', 'tower', 'Striking the Hour: what is kept, and what resets?', towerOpen,
    function (s) {
      var T = TW();
      return [
        para(function () {
          return 'The dial has ' + F(TB.HOURS.length) + ' Hours. The minute hand shows your Strokes against this Hour\'s mark, and moves furthest on the first swings. At the mark, you may strike the Hour. Each Hour adds something new.';
        }),
        para(function () { return 'Every Hour struck also raises each payout of the Heart Gear to a higher power, for good: ' + PCT(TB.HOUR_POW) + ' more zeros an Hour. A higher climb makes a bigger swing.'; }),
        para(function () { return 'Striking is a button and never happens by itself. It does not Awaken you.'; }),
        head('What goes back, and what stays'),
        para(function () {
          return 'Goes back: the Sparks you hold, every wheel (levels and multipliers) and your Strokes' + (struck(s, TB.QUARTER_HOUR) ? ', and the swing count for the Bells' : '') + '.' +
            (struck(s, TB.MARCH_HOUR) ? ' The ' + hourWord(TB.MARCH_HOUR) + ' starts a new round.' : '');
        }),
        para(function () {
          var kept = ['every creature', 'all the Sparks you have ever struck (the ' + oneByEff(B.CREATURES, 'sparks').name + '\'s bonus)', 'Dreams', 'Journeys', 'your body and the run you are in', 'your Chimes'];
          if (struck(s, TB.PEND_HOUR)) kept.push('the Pendulum');
          if (struck(s, TB.SLOT_HOURS[0])) kept.push('your Complications with their wear and upgrades');
          if (struck(s, TB.PEAL_HOUR)) kept.push('your Peal bests');
          if (struck(s, TB.MARCH_HOUR)) kept.push('the order and training of your creatures');
          if (struck(s, TB.NINTH_HOUR)) kept.push('the ' + hourWord(TB.NINTH_HOUR));
          if (deepOpen(s)) kept.push('the rewards of deeper Dreams');
          return 'Stays: ' + joinAnd(kept) + '.';
        }),
        head('Chimes'),
        para(function () {
          return 'A Strike pays Chimes: the Hour\'s base × (your Strokes ÷ the mark) to the power ' + F(TB.OVERSHOOT_POW) +
            (struck(s, TB.PEAL_HOUR) ? ' × your Peal bonus' : '') + (deepDone(s, 'd8') ? ' × ' + F(TB.DEEP_CHIMES) + ' for the deeper ' + dreamDef('d8').name : '') +
            ', rounded down. Strokes past the mark never count for more than ' + X(TB.OVERSHOOT_MAX) + '.' +
            (struck(s, TB.SLOT_HOURS[0]) ? ' Chimes buy Complications and their upgrades' + (struck(s, TB.MARCH_HOUR) ? ', and train the creatures' : '') + '.' : '');
        }),
        para(function () { return building() || SKIP; }),
        list(function () {
          return TB.HOURS.slice(0, TB.HOURS_BUILT).filter(function (h, i) { return i < hourNo(s); }).map(function (h) { return h.roman + '. ' + h.name; });
        }),
        now([
          ['Hours struck', function () { return hourNo(s) + ' of the ' + TB.HOURS_BUILT + ' built so far'; }],
          ['The Hours raise Ticks to the power', function () { return hourNo(s) ? F(T.hourPow(hourNo(s))) : SKIP; }],
          ['This Hour', function () {
            if (!towerOpen(s)) return SKIP;
            var h = T.hourDef(s);
            if (hourNo(s) >= TB.HOURS_BUILT || !h) return building();
            return h.roman + '. ' + h.name + ', struck at ' + F(T.hourAt(s)) + ' Strokes';
          }],
          ['Your Strokes', function () { return F(s.tower.strokes); }],
          ['Minute hand', function () { return hourNo(s) >= TB.HOURS_BUILT ? SKIP : PCT(T.progress(s)) + ' of the way'; }],
          ['A Strike now pays', function () {
            if (hourNo(s) >= TB.HOURS_BUILT) return SKIP;
            return T.canStrike(s) ? chimesText(T.chimeGain(s)) + (T.chimeFull(s) ? ' (more Strokes add nothing)' : '') : 'nothing yet: the mark is not reached';
          }],
          ['A Strike would take', function () {
            if (hourNo(s) >= TB.HOURS_BUILT) return SKIP;
            var n = wheelLevels(s);
            return FI(s.res.sparks) + ' Sparks, ' + FI(n) + (n === 1 ? ' wheel level' : ' wheel levels') + ' and your Strokes';
          }],
          ['Chimes you hold', function () { return FI(s.res.chimes); }]
        ])
      ];
    }, LOCK.tower);

  topic('pendulum', 'tower', 'The Pendulum: when does the tower Awaken by itself?', function (s) { return struck(s, TB.PEND_HOUR); },
    function (s) {
      var T = TW(), L = LAY();
      var limit = function () { return F(BN.pow10(B.CAP_E)); };
      var lenDef = function (id) { var d = TB.LENGTHS.filter(function (l) { return l.id === id; })[0]; if (!d) throw new Error('no length ' + id); return d; };
      return [
        para(function () {
          return 'The Pendulum Awakens for you. It is a switch, off until you turn it on, and a length. A swing it makes is a real Awaken: it wipes and pays like one you make by hand. It never fires inside a Dream' +
            (struck(s, TB.PEAL_HOUR) ? ', Journey or Peal' : ' or Journey') + '.';
        }),
        para(function () { return 'Turning it on also switches auto-Rewind and auto-Overhaul on. You can switch either off again.'; }),
        para(function () { return 'With the game closed it swings as usual for ' + DUR(TB.AWAY_FULL_SECS) + ', then ' + PCT(TB.AWAY_SWINGS) + ' as often, each as high and as long as the last one before you left. Wheels and Strikes wait for you.'; }),
        head('The lengths'),
        list(function () {
          return TB.LENGTHS.map(function (l) {
            return l.name + ': swings once Awaken is ready, at least ' + DUR(l.secs) + ' after the last' + (l.past > 0
              ? ' and with the Ticks earned this Awakening ' + F(l.past) + ' powers of ten past ' + limit() + '.' : '.');
          });
        }),
        para(function () { return 'A longer length makes fewer swings, each wider and deeper, and pays fewer Sparks a minute. Change the length whenever you like.'; }),
        para(function () {
          return 'No length can hang: if the Ticks earned gain less than ' + F(TB.STALL_ORDERS) + (TB.STALL_ORDERS === 1 ? ' power of ten in ' : ' powers of ten in ') +
            DUR(TB.STALL_SECS) + ', it swings as soon as Awaken is ready.';
        }),
        para(function () {
          var keys = TB.PEND_EFF.map(function (e) { return e[0]; }), what = [];
          if (keys.indexOf('autoRewind') >= 0) what.push('auto-Rewind');
          if (keys.indexOf('autoOverhaul') >= 0) what.push('auto-Overhaul');
          return what.length ? 'From this Hour on, ' + joinAnd(what) + ' no longer wait for Reach, so a new Awakening climbs without you. Their switches still work.' : SKIP;
        }),
        now([
          ['Switch', function () { return s.tower.pend.on ? 'on' : 'off'; }],
          ['Length', function () { return lenDef(s.tower.pend.len).name; }],
          ['It swings at', function () {
            return (lenDef(s.tower.pend.len).past > 0 ? F(BN.pow10(T.pendulum(s).targetE)) + ' Ticks earned this Awakening, after ' : 'the limit, after ') + DUR(lenDef(s.tower.pend.len).secs);
          }],
          ['To run without you', function () { return T.pendulum(s).hands || 'nothing more is needed'; }],
          ['Ticks earned this Awakening', function () { return F(s.tot.ticksAwaken); }],
          ['Next swing', function () {
            var c = chal(s);
            if (c) return 'none while ' + c + ' is underway';
            if (!s.tower.pend.on) return L.canAwaken(s) ? 'by hand: Awaken is ready' : 'by hand';
            var eta = T.pendulum(s).etaText;
            return eta ? 'in about ' + eta : 'still climbing';
          }]
        ])
      ];
    }, LOCK.tower);

  topic('complications', 'tower', 'Complications: what do they do, and what does swapping cost?', function (s) { return struck(s, TB.SLOT_HOURS[0]); },
    function (s) {
      var T = TW();
      return [
        para(function () {
          return 'A Complication is a mechanism you mount in a slot, to change how the whole game runs. Bought once with Chimes, it is yours for good. Chimes then upgrade it, up to level ' + TB.COMP_UP_MAX + '.';
        }),
        para(function () {
          var n = T.slotsOpen(s);
          return 'Mount, take out and swap at any time, for free.' + (n > 1 ? ' You have ' + n + ' slots, and what is in them works at once.' : '');
        }),
        para(function () {
          return 'Wear-in: a Complication wears in while it is mounted, fully after ' + DUR(TB.WEAR_SECS) + ' of play. Its strength goes from ' + RPCT(TB.WEAR_MIN) +
            ' new to ' + RPCT(1) + ' worn in, and wear is never lost. A drawback is the same at any wear.';
        }),
        para(function () {
          return 'Each upgrade adds ' + RPCT(compDef('repeater').up) + ' to what it does, for good, and costs ' + X(TB.COMP_UP_GROWTH) + ' the last. The ' + compDef('tourbillon').name +
            ' makes Overwind ' + RPCT(TB.COMP_UP_OW) + ' stronger and brings back Golden Cogs, ' + RPCT(TB.COMP_UP_GOLD) + ' of the usual rate a level. The ' + compDef('fusee').name + '\'s only widen its swings.';
        }),
        head(deepDone(s, 'd4') ? 'Worn in, before upgrades, with the deeper ' + dreamDef('d4').name : 'Worn in, before upgrades'),
        list(function () {
          var K = function (d) { return T.strengthFull(s, d.id, 0); };
          var tour = compDef('tourbillon'), fus = compDef('fusee'), rep = compDef('repeater'), moon = compDef('moonphase');
          return [
            tour.name + ': ' + RPCT(compEff(tour, 'owShare', K(tour), s)) + ' of Overwind\'s push, all the time' + (K(tour) > 1 ? ', and ' + X(K(tour)) + ' as strong' : '') + '. No Golden Cogs until it is upgraded.',
            fus.name + ': each Awakening starts with the last one\'s Ticks to the power ' + F(compEff(fus, 'carry', K(fus), s)) + ', never past ' + F(BN.pow10(TB.CARRY_CAP_E)) + '; swings are ' + X(compEff(fus, 'arc', K(fus), s)) + ' as wide.',
            rep.name + ': Blueprints ' + X(compEff(rep, 'blueprints', K(rep), s)) + ', Sparks ' + X(compEff(rep, 'sparks', K(rep), s)) + ', Cogs ' + X(compEff(rep, 'cogs', K(rep), s)) + '.',
            moon.name + ': over ' + F(TB.MOON_SWINGS) + ' swings, Strokes rise from ' + X(1) + ' to ' + X(1 + TB.MOON_AMP * K(moon)) + ' and fall again. A swing narrower than ' + RPCT(1) + ' turns the moon by only that much.'
          ];
        }),
        now([
          ['Chimes you hold', function () { return FI(s.res.chimes); }],
          ['Slots', function () {
            var n = T.slotsOpen(s), names = [];
            for (var k = 0; k < n; k++) names.push(s.tower.slots[k] ? compDef(s.tower.slots[k]).name : 'empty');
            return names.join(', ') || 'none yet';
          }]
        ].concat(TB.COMPS.map(function (c) {
          return [c.name, function () {
            var st = s.tower.comps[c.id];
            if (!st || !st.own) return 'not bought: ' + chimesText(c.cost);
            var worn = (st.lvl ? 'level ' + st.lvl + ', ' : '') + 'worn in ' + PCT(st.wear) + ', strength ' + PCT(T.strength(s, c.id));
            return (T.mounted(s, c.id) ? 'mounted, ' : 'not mounted, ') + worn + compNow(c, T.strength(s, c.id), s);
          }];
        })).concat([
          [compDef('moonphase').name + ' next swing', function () { return T.mounted(s, 'moonphase') ? X(T.moon(s).mult) : SKIP; }]
        ]))
      ];
    }, LOCK.tower);

  topic('bells', 'tower', hourName(TB.QUARTER_HOUR) + ': which swings count more?', function (s) { return struck(s, TB.QUARTER_HOUR); },
    function (s) {
      var T = TW();
      return [
        para(function () {
          return 'Every ' + ord(TB.QUARTER_EVERY) + ' swing counts ' + X(T.quarterMult(s)) + ' in Strokes. The pips on the dial show how close the next one is.';
        }),
        para(function () {
          return 'The extra is worked out on the average width of the ' + F(TB.QUARTER_EVERY) + ' swings, so saving one wide swing for the Bells gains nothing, and a narrow one there loses nothing.';
        }),
        para(function () { return 'Swings count from the last Strike, so striking an Hour starts the count again. It does not matter whether you or the Pendulum made the swing.'; }),
        now([
          ['Swings since the last Strike', function () { return FI(s.tower.swings); }],
          ['Pips lit', function () { return T.quarter(s).pos + ' of ' + TB.QUARTER_EVERY; }],
          ['The next swing', function () {
            var q = T.quarter(s);
            return q.next ? 'counts ' + X(T.quarterMult(s)) : 'counts as usual; ' + X(T.quarterMult(s)) + ' lands on the ' + ord(TB.QUARTER_EVERY - q.pos) + ' swing from now';
          }]
        ])
      ];
    }, LOCK.tower);

  topic('peals', 'tower', hourName(TB.PEAL_HOUR) + ': how does a Peal work?', function (s) { return struck(s, TB.PEAL_HOUR); },
    function (s) {
      var T = TW();
      var def = function (id) { var d = TB.CHANGES.filter(function (c) { return c.id === id; })[0]; if (!d) throw new Error('no change ' + id); return d; };
      return [
        para(function () {
          return 'A change is a rule. Choose any ' + TB.PEAL_MIN + ' or more and ring a Peal with all of them at once. Starting and leaving each wipe the run as a Dream does: no Sparks, and no swing.';
        }),
        para(function () { return 'There is no goal and no way to fail. Ring out whenever you like.'; }),
        rule(function () { return 'Score = number of changes × the zeros in the Ticks earned in the Peal'; }),
        para(function () {
          return 'Every change keeps the best score of any Peal it was in. Each best adds ' + F(TB.PEAL_SHARE * 100) + '% × (score to the power ' + F(TB.PEAL_POW) +
            ') to the Chimes of every later Strike. A lower score changes nothing.';
        }),
        para(function () {
          return 'More changes multiply the score but shorten the climb, and each change suffers differently from the others, so no single Peal gives all of them their highest score.';
        }),
        list(function () { return TB.CHANGES.map(function (c) { return c.name + ': ' + c.desc; }); }),
        now([
          ['Changes with a best', function () { return TB.CHANGES.filter(function (c) { return s.tower.peal.best[c.id] > 0; }).length + ' of ' + TB.CHANGES.length; }],
          ['Your bonus', function () { return 'Chimes ' + X(T.pealBonus(s)); }],
          ['Ringing', function () {
            var a = ringing(s);
            return a ? a.map(function (id) { return def(id).name; }).join(', ') : 'no Peal';
          }],
          ['Score now', function () { return ringing(s) ? F(T.pealScore(s)) : SKIP; }],
          ['Ring out now for', function () {
            if (!ringing(s)) return SKIP;
            return 'Chimes ' + X(T.pealBonus(s, true)) + (T.pealRaises(s).length ? '' : ' (no change)');
          }]
        ])
      ];
    }, LOCK.tower);

  topic('procession', 'tower', hourName(TB.MARCH_HOUR) + ': what does each creature do as it crosses?', function (s) { return struck(s, TB.MARCH_HOUR); },
    function (s) {
      var T = TW(), lead = marcher('lead'), echo = marcher('echo'), whale = TB.MARCH.filter(function (d) { return d.key === 'strokes'; })[0];
      return [
        para(function () { return 'The creatures you own cross the dial, one a swing, in the order you set. Each does its part for that swing. The order is free to change.'; }),
        head('Untrained, each on its own'),
        list(function () {
          return TB.MARCH.map(function (d) { return B.CREATURES.filter(function (c) { return c.id === d.id; })[0].name + ': ' + d.text(d.role === 'echo' ? 0 : d.add) + '.'; });
        }),
        para(function () {
          return 'The ' + lead.name + '\'s help goes to the next creature that acts, in the same round. The ' + echo.name + ' after the ' + lead.name + ' helps once more, on top; with nobody before it, it does nothing.';
        }),
        head('Rounds'),
        para(function () {
          return 'Each creature crosses once a round, then a new round begins. A new order never brings one back early, and whoever is part of the way over finishes first.';
        }),
        para(function () { return 'A crossing takes one full width of swing. Quick Awakens share one creature, and a wider swing still takes only one.'; }),
        para(function () { return 'What the Beetle and the Whale add goes by the average width of about your last round of swings, so one kept wider for them adds little.'; }),
        para(function () { return 'A Strike keeps the order and starts a new round. The wheels start over too, so growth counts for more again.'; }),
        head('Training'),
        para(function () {
          return 'Chimes train a creature, up to level ' + TB.MARCH_MAX + ', for good. The first level costs ' + chimesText(TB.MARCH_COST) + ', each next one ' + X(TB.MARCH_GROWTH) + ' the last. A level adds ' + RPCT(TB.MARCH_UP) + ' of the untrained part: a ' + marcher('strokes').name + ' trained once gives ' + whale.text(whale.add * (1 + TB.MARCH_UP)) + '.';
        }),
        para(function () { return 'The Strokes and Sparks shown for the coming swing already count the creature next to cross.'; }),
        now([
          ['Next to cross', function () {
            var m = T.march(s), n = m.list.filter(function (c) { return c.next; })[0];
            return n ? n.name + (m.part > 0 ? ', ' + PCT(m.part) + ' of the way over' : '') : 'nobody';
          }]
        ].concat(T.march(s).list.map(function (c) {
          return [c.name, function () {
            if (!c.owned) return 'not yours yet';
            return (c.next ? 'next. ' : c.gone ? 'has crossed this round. ' : '') + c.text + '. ' + (c.lvl ? 'Level ' + c.lvl + '. ' : '') +
              (c.max ? 'Fully trained' : 'Training for ' + chimesText(c.cost) + (c.nextText === c.text ? ' changes nothing in this order' : ' makes it: ' + c.nextText));
          }];
        })).concat([
          ['Chimes you hold', function () { return FI(s.res.chimes); }]
        ]))
      ];
    }, LOCK.tower);

  topic('ninth', 'tower', hourName(TB.NINTH_HOUR) + ': what does it do, and does it ever reset?', function (s) { return struck(s, TB.NINTH_HOUR); },
    function (s) {
      var T = TW(), all = B.GEARS.length;
      return [
        para(function () { return 'One more gear hangs in the tower, too large for the Idol. It has no row in the Mechanism and no Multiplier. It drives the other ' + all + ':'; }),
        rule(function () { return 'All ' + all + ' gears run × (1 + the turns it has made)' + (TB.NINTH_POW === 1 ? '' : ' to the power ' + F(TB.NINTH_POW)); }),
        para(function () { return 'That is a bonus to their Speed, so the Heart Gear pays more at once, and the others build faster.'; }),
        para(function () {
          var fast = deepBy(s, 'ninth');
          return 'It makes ' + F(TB.NINTH_SPEED * 60) + (TB.NINTH_SPEED * 60 === 1 ? ' turn' : ' turns') + ' a minute for each level' + (fast.length ? ', × ' + F(mods(s).ninth) + ' for the deeper ' + fast[0].name : '') + ', also while the game is closed.';
        }),
        head('It never starts over'),
        para(function () { return 'No Rewind, Overhaul, Awaken, Strike, Dream or Peal takes its levels or its turns, and its level has no cap.'; }),
        head('Levels'),
        para(function () {
          return 'The first level came with the Hour. Each next one costs Ticks you hold, and many more zeros of them than the last. Paying does not lower the Ticks earned this Awakening, which are what a swing\'s depth counts.';
        }),
        para(function () { return 'While its switch is on it buys levels by itself, as soon as you hold the Ticks. A rule against automation stops that, but not the button.'; }),
        para(function () { return 'Where a rule lets fewer than ' + all + ' gears turn, it stands still and drives nothing. Its turns are kept.'; }),
        now([
          ['Level', function () { return FI(T.ninth(s).lvl); }],
          ['Turns made', function () { return F(T.ninth(s).turns); }],
          ['Turns a minute', function () { var n = T.ninth(s); return n.stopped ? 'none: ' + chal(s) + ' stops it' : F(n.rate * 60); }],
          ['All ' + all + ' gears run', function () { return X(T.ninth(s).x) + ' as fast'; }],
          ['Next level', function () { var n = T.ninth(s); return !n.open ? SKIP : F(n.cost) + ' Ticks held' + (n.can ? '; you have them' : ''); }],
          ['Ticks you hold', function () { return F(s.res.ticks); }],
          ['Buys its own levels', function () { return !T.ninth(s).on ? 'off' : mods(s).noAuto ? 'on, but held by ' + chal(s) : 'on'; }]
        ])
      ];
    }, LOCK.tower);

  topic('deeper', 'tower', hourName(TB.DEEP_HOUR) + ': what changes the second time?', deepOpen,
    function (s) {
      var C = I.challenge;
      return [
        para(function () { return 'Every Dream you have cleared opens again in the Menagerie, with the same rule and a farther goal. All are open at once, and you may take them in any order.'; }),
        para(function () { return 'Entering and leaving wipe the run as any Dream does: no Sparks, no swing. The clear itself does not wipe you.'; }),
        para(function () { return 'A deeper clear pays its own reward, once and for good. It does not multiply Sparks again as a first clear did. You stay Lucid, and every first reward stays.'; }),
        para(function () { return 'You cannot Awaken inside a Dream once Lucid, since that would wipe the climb, and the Pendulum waits.'; }),
        para(function () { return 'Your Complications come with you and can be swapped inside. Workshop levels count too, unless the rule forbids the Workshop. A reward that raises Ticks helps in the next ones too.'; }),
        head('Goals and rewards'),
        list(function () {
          return B.DREAMS.map(function (d) { return d.name + ', ' + F(BN.pow10(d.deep.goalE)) + ' Ticks: ' + d.deep.reward + '.'; });
        }),
        now([
          ['Deeper Dreams cleared', function () { return deepText(s); }],
          ['Cleared', function () {
            var d = B.DREAMS.filter(function (x) { return s.dreams.deep[x.id]; }).map(function (x) { return x.name; });
            return d.length ? joinAnd(d) : 'none yet';
          }],
          ['Underway', function () { var a = C.active(s); return a && a.deep ? underway(s, a) : 'none'; }],
          ['Open to start now', function () {
            if (C.active(s)) return 'none until the current challenge ends';
            if (ringing(s)) return 'none until you ring out of the Peal';
            var o = B.DREAMS.filter(function (d) { var f = I.info(s, { k: 'dream', id: d.id }); return f.deep && f.n > 0; }).map(function (d) { return d.name; });
            return o.length ? joinAnd(o) : 'none: every one is cleared';
          }]
        ])
      ];
    }, LOCK.tower);

  /* ---------------------------------------------------------------- Reading the game */
  topic('away', 'reading', 'What happens while the game is closed?',
    function () { return true; },
    function (s) {
      var M = mods(s), body = I.body;
      var lungsDef = function () { return byEff(B.DERIVED, 'offlineHrs')[0]; };
      var mindDef = function () { return byEff(B.MIND, 'offlineHrs')[0]; };
      var anyAuto = function () {
        return ['autoGears', 'autoGlobals', 'autoTemper', 'autoRewind', 'autoWarp', 'autoOverhaul', 'autoTrains', 'autoParts', 'autoChambers'].some(function (k) { return !!M[k]; }) ||
          s.autoOwn.gears.some(Boolean) || Object.keys(s.autoOwn.globals).some(function (k) { return s.autoOwn.globals[k]; });
      };
      return [
        para(function () { return 'While the game is closed, nothing runs. When you come back, it plays the missed time through at once. Under ' + F(B.AWAY_CARD_SECS / 60) + ' minutes away gets one passing line; longer shows a card, "While you were away".'; }),
        para(function () {
          var extra = [];
          var ld = lungsDef(), md = mindDef();
          if (knows(s, 'lungs') && ld) extra.push('the ' + pname('lungs') + ' add ' + F(num(effOf(ld, 'offlineHrs', 1, s))) + ' more while they are built');
          if (knows(s, 'head') && md) extra.push('the ' + md.name + ' thought adds ' + F(num(effOf(md, 'offlineHrs', 1, s))) + ' more once you own it, while the ' + pname('head') + ' is built');
          return 'Up to ' + F(B.OFFLINE_HOURS) + ' hours of absence count' + (extra.length ? ' (' + joinAnd(extra) + ')' : '') + '; anything longer is cut off, and the card says so.';
        }),
        para(function () {
          var t = s.pawl ? 'The same machine runs while you are away: the gears turn and the Ticks come in. Overwind needs your hold, so none happens.'
            : 'Until the Ratchet Pawl is fitted, your hold on the mainspring is what turns the Heart Gear, so being away earns nothing.';
          if (anyAuto()) t += ' Automation keeps working, resets included, and the card counts the Rewinds' + (tabOpen(s, 'automaton') ? ' and Overhauls' : '') + ' it made.';
          if (knows(s, 'lungs')) t += ' ' + partOf('lungs').resName + ' keeps filling; a warp left on keeps burning it and, when the tank runs dry, switches off' + (knows(s, 'rarm') ? ' (or, with the Governor, drops to the sustained step)' : '') + '.';
          if (struck(s, TB.PEND_HOUR) && s.tower.pend.on && !chal(s)) t += ' The Pendulum keeps swinging the tower, ' + PCT(TB.AWAY_SWINGS) + ' as often.';
          if (struck(s, TB.NINTH_HOUR) && !TW().ninth(s).stopped) t += ' The ' + hourWord(TB.NINTH_HOUR) + ' keeps turning.';
          if (chalKind(s)) t += ' A ' + (chalKind(s) === 'dream' ? 'Dream' : 'Journey') + ' left running can be finished while you are away.';
          if (s.counts.golden >= 1) t += ' No Golden Cog appears and its wait does not run, but running gifts count down.';
          return t;
        }),
        para(function () { return 'The replay is a close estimate, made in large steps. The time it counts is added to your clocks, so per-minute figures read lower after a long absence.'; }),
        para(function () { return 'The game saves itself in this browser, on this device, every few seconds and whenever you leave the page. Settings, in this More tab, has Save now, and Export and Import to back up your game or move it to another device.'; }),
        now([
          ['Absence that counts', function () { return F(B.OFFLINE_HOURS + M.offlineHrs) + ' hours'; }],
          ['Heart Gear while away', function () { return s.pawl ? 'keeps turning' : 'stands still until the Pawl is fitted'; }],
          [partOf('lungs').resName + ' tank', function () {
            if (!has(s, 'lungs')) return SKIP;
            var rate = body.steamRate(s), capT = body.steamCap(s), held = s.res.steam;
            var burn = s.warp.on && !M.noWarp ? body.warpDrain(s.warp.factor) : 0;
            var net = rate.toNumber() - burn;
            var t = F(held) + ' of ' + F(capT);
            if (held.gte(capT) && net >= 0) return t + '; full';
            if (net > 0) return t + '; full in ' + I.fmtTime(capT.sub(held).toNumber() / net);
            if (net < 0) return t + '; the warp drains it in ' + I.fmtTime(held.toNumber() / -net);
            return t;
          }]
        ])
      ];
    });

  topic('reading', 'reading', 'How do I read the Next strip, big numbers and the graph?',
    function () { return true; },
    function (s) {
      var L = LAY();
      var ladder = function () {
        var out = [];
        for (var e = 3; e < 200; e += 3) {
          var t = I.fmt(BN.pow10(e), { notation: 'suffix' });
          if (/e/.test(t)) return { list: out, end: e };
          out.push(t.replace(/[\d.]/g, ''));
        }
        throw new Error('no end to the suffixes');
      };
      return [
        para(when(!!s.pawl, function () { return 'The Next strip under the title shows what you are working toward. Tap it to go where you act on it.'; })),
        para(when(!!s.pawl, function () {
          var ten = 1 / Math.log10(B.REWIND_AT);
          return 'Its bar counts powers of ten, not amounts. For a Rewind each tenfold is ' + RPCT(ten) + ' of the bar, so a thousandth of the target already fills ' +
            RPCT(Math.log10(B.REWIND_AT / 1000) * ten) + ': read it as how many zeros, not how much.';
        })),
        para(when(tabOpen(s, 'automaton'), function () {
          return 'For a body part the bar spans only the last ' + B.GOAL_BAR_ORDERS + ' powers of ten below the price, from the price ÷ ' + F(BN.pow10(B.GOAL_BAR_ORDERS)) +
            ' to the price, a notch per tenfold; the paler bar shows where an Overhaul now would put you.';
        })),
        para(function () {
          var l = ladder();
          return 'Numbers of a thousand or more are shortened to three figures (in Scientific and Engineering, from a million); Settings picks the style. Suffix steps a thousand at a time (' + l.list.join(', ') +
            ') and turns to e-notation at ' + F(BN.pow10(l.end), { notation: 'suffix' }) + '. After the e comes the count of places the point has moved: one more is ten times bigger.';
        }),
        para(function () {
          return 'The Stats graph plots Ticks per second against time played, on a log scale like the bar, so a steady slope means income multiplying at a steady rate. Time away is a straight stretch with no points.' +
            (anyReset(s) ? ' Dashed lettered lines mark resets; income drops after one, because a reset sends the gears back.' : '');
        }),
        now([
          ['Your Ticks', function () { return F(s.res.ticks); }],
          ['In Scientific', function () { return I.fmt(s.res.ticks, { notation: 'sci' }); }],
          ['In Engineering', function () { return I.fmt(s.res.ticks, { notation: 'eng' }); }],
          ['Ticks per second', function () { var r = SIM().rate(s, 'main'); return r.isZero() ? F(r) : F(r) + ', about ten to the power ' + Math.floor(r.log10()); }],
          ['The strip says', function () {
            var g = L.nextGoal(s);
            if (g) return g.name + ', ' + g.v;
            if (!s.pawl) return 'nothing yet: it appears once the Ratchet Pawl is fitted';
            if (chalKind(s) === 'journey') return 'nothing: it is hidden during a Journey';
            return 'nothing: there is nothing left to aim at';
          }],
          ['Its bar', function () {
            var g = L.nextGoal(s);
            if (!g) return SKIP;
            var t = PCT(g.frac) + ' full';
            if (g.log && g.need && !g.need.isZero()) {
              var fr = g.have.div(g.need).toNumber(), tiny = 0.0001;
              t += '; in plain amount you are at ' + (fr < tiny ? 'less than ' + (tiny * 100) + '%' : P(fr).replace('+', '')) + ' of the target';
            }
            return t;
          }]
        ])
      ];
    });

  /* ================================================================ export */
  var groups = [];                                     // group titles, in play order
  topics.forEach(function (t) { if (groups.indexOf(t.group) < 0) groups.push(t.group); });
  I.GUIDE = {
    intro: function () { return 'How the game works, with your own numbers. It never says what to buy.'; },
    lockedHead: 'Opens as you play',
    tickSources: function (s) { return tickSources(s, mods(s)); },         // for tools/test-guide.js
    groups: groups,
    topics: topics,
    errors: errors,
    FAIL: FAIL
  };
})(globalThis.IDOL = globalThis.IDOL || {});
