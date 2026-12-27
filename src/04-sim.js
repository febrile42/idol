/* idol — modifiers, the cascade train engine, gears / Temper / Pawl / globals, crank and Overwind,
   I.sim, I.econ. DOM-free, deterministic (no clocks, no Math.random). See CONTRACT sections 4-6. */
(function (I) {
  'use strict';
  var BN = I.BN;
  var B = I.BAL;
  var ZERO = BN.ZERO, ONE = BN.ONE;
  var BNC = BN.BN;

  /* ids are structure, not tuning: safe to read once */
  var TRAIN_IDS = ['main'].concat(Object.keys(B.TRAINS));
  var partIdx = {};
  B.PARTS.forEach(function (p, k) { partIdx[p.id] = k; });

  function isBN(v) { return v instanceof BNC; }
  function numOf(v) { return isBN(v) ? v.toNumber() : +v; }
  function defsOf(t) { return t === 'main' ? B.GEARS : B.TRAINS[t]; }

  /* ====================================================================== */
  /* modifiers                                                              */
  /* ====================================================================== */

  function applyEff(M, key, v) {
    var spec = B.MODS[key];
    if (!spec) return;
    switch (spec[0]) {
      case 'mul': if (v === v) M[key] = M[key].mul(v); break;
      case 'nmul': v = numOf(v); if (v === v) M[key] *= v; break;
      case 'add': v = numOf(v); if (v === v) M[key] += v; break;
      case 'max': v = numOf(v); if (v === v && v > M[key]) M[key] = v; break;
      case 'min': v = numOf(v); if (v === v && v < M[key]) M[key] = v; break;
      case 'flag': if (v) M[key] = 1; break;
    }
  }
  function applyEffs(M, effs, n, s) {
    if (!effs) return;
    for (var k = 0; k < effs.length; k++) applyEff(M, effs[k][0], effs[k][1](n, s));
  }
  function applyRules(M, rules) {
    if (!rules) return;
    for (var k = 0; k < rules.length; k++) applyEff(M, rules[k][0], rules[k][1]);
  }
  function byId(list, id) {
    if (id && typeof id === 'object') id = id.id;
    if (!id) return null;
    for (var k = 0; k < list.length; k++) if (list[k].id === id) return list[k];
    return null;
  }

  function computeMods(s) {
    var M = {}, key;
    for (key in B.MODS) M[key] = B.MODS[key][0] === 'mul' ? BN.from(B.MODS[key][1]) : B.MODS[key][1];
    var k, n, d;

    /* 1. rules of the active Journey and Dream */
    var j = byId(B.JOURNEYS, s.journeys && s.journeys.active);
    if (j) applyRules(M, j.rules);
    var dr = byId(B.DREAMS, s.dreams && s.dreams.active);
    if (dr) applyRules(M, dr.rules);
    var pl = s.lucid && s.tower && s.tower.peal.active;                             // a Peal's changes are Dream rules, folded the same way
    if (pl) for (k = 0; k < pl.length; k++) { d = byId(B.TOWER.CHANGES, pl[k]); if (d) applyRules(M, d.rules); }

    /* 2. Workshop */
    if (!M.noWorkshop) {
      for (k = 0; k < B.WORKSHOP.length; k++) {
        d = B.WORKSHOP[k];
        n = s.workshop[d.id];
        if (n > 0) applyEffs(M, d.eff, n, s);
      }
      for (k = 0; k < B.MASTERWORKS.length; k++) {      // the Workshop's second act
        d = B.MASTERWORKS[k];
        n = s.workshop[d.id];
        if (n > 0) applyEffs(M, d.eff, n, s);
      }
    }
    /* 3. Chambers */
    if (s.built >= 1 && !M.noChambers) {
      for (k = 0; k < B.CHAMBERS.length; k++) {
        n = s.chambers[k];
        if (n > 0) applyEffs(M, B.CHAMBERS[k].eff, n, s);
      }
    }
    /* 4. Mind */
    if (s.built >= 7) {
      for (k = 0; k < B.MIND.length; k++) if (s.mind[B.MIND[k].id]) applyEffs(M, B.MIND[k].eff, 1, s);
    }
    /* 5. Vertebrae */
    if (s.built >= 6) {
      var spE = s.tot.blueprintsAw ? s.tot.blueprintsAw.l1p() : 0;                  // Blueprints earned this Awakening light the Vertebrae
      for (k = 0; k < B.VERTEBRAE.length; k++) if (vertE(s, k) <= spE) applyEffs(M, B.VERTEBRAE[k].eff, 1, s);
    }
    /* 6. Journey rewards */
    if (!M.noJourneyRewards) {
      for (k = 0; k < B.JOURNEYS.length; k++) if (s.journeys.done[B.JOURNEYS[k].id]) applyEffs(M, B.JOURNEYS[k].eff, 1, s);
    }
    /* 7. Dream rewards (+ Sparks per Dream) */
    for (k = 0; k < B.DREAMS.length; k++) {
      if (s.dreams.done[B.DREAMS[k].id]) {
        applyEffs(M, B.DREAMS[k].eff, 1, s);
        applyEff(M, 'sparks', B.DREAM_SPARK_MULT);
      }
    }
    /* 8. Menagerie */
    if (!M.noMenagerie) {
      for (k = 0; k < B.CREATURES.length; k++) if (s.creatures[B.CREATURES[k].id]) applyEffs(M, B.CREATURES[k].eff, 1, s);
    }
    /* 9. Derived */
    for (k = 0; k < B.DERIVED.length; k++) if (B.DERIVED[k].when(s)) applyEffs(M, B.DERIVED[k].eff, 1, s);
    /* 10. Buffs */
    var bf = s.buffs;
    for (k = 0; k < bf.length; k++) {
      if (bf[k] && bf[k].t > 0) {
        d = byId(B.BUFFS, bf[k].id);
        if (d && d.eff) applyEffs(M, d.eff, 1, s);
      }
    }
    /* 11. The Clocktower: the Pendulum's automation and the mounted Complications (nothing before Lucid) */
    if (s.lucid && I.tower) {
      var tw = I.tower.effects(s);
      for (k = 0; k < tw.length; k++) applyEffs(M, tw[k][0], tw[k][1], s);
    }
    if (M.noAuto) {
      for (key in B.MODS) if (B.MODS[key][0] === 'flag' && key.slice(0, 4) === 'auto') M[key] = 0;
    }
    M._c = null;                       // lazily built per-train static factors (see factors())
    s._m = M;
    s._mt = s.time.played;
    s._dm = false;
    return M;
  }

  I.mods = function (s) {
    var m = s._m;
    if (m !== undefined && !s._dm) {
      var d = s.time.played - s._mt;
      if (d >= 0 && d < 0.25) return m;
    }
    return computeMods(s);
  };

  /* ====================================================================== */
  /* cascade engine helpers                                                 */
  /* ====================================================================== */

  var lmMemo = { k: NaN, lr: 0, arr: [] };
  function lvlMult(l) {                                  // LVL_MULT ^ lvl
    var k = B.LVL_MULT;
    if (lmMemo.k !== k) { lmMemo.k = k; lmMemo.lr = Math.log10(k); lmMemo.arr = []; }
    if (l < 4096) {
      var v = lmMemo.arr[l];
      if (v === undefined) v = lmMemo.arr[l] = BN.pow10(l * lmMemo.lr);
      return v;
    }
    return BN.pow10(l * lmMemo.lr);
  }

  function resOf(t) { return t === 'main' ? 'ticks' : B.PARTS[partIdx[t]].res; }
  function trainActive(s, t) { return t === 'main' || (partIdx[t] !== undefined && partIdx[t] < s.built); }
  function limitOf(s, t, M) {
    var gears = s.trains[t];
    var lim = t === 'main' ? M.gearLimit : M.trainGearLimit;
    return lim < gears.length ? lim : gears.length;
  }
  function usable(s, t, i) {
    var gears = s.trains[t];
    return !!gears && i >= 0 && i < limitOf(s, t, I.mods(s));
  }
  /* Is gear i of train t open to buy? Once earned, a gear's unlock sticks for the run: a Temper (or star rank) drops the previous
     gear back to TEMPER_DROP, and that must not shut the door on a gear not yet owned. Open when any of:
       - it is the first gear, or it is already owned (lvl > 0), on every train;
       - main: the previous gear is at UNLOCK_LVL, or it was Tempered / star-ranked in THIS run (g.tr; a Temper needs the cap, so
         it reached UNLOCK_LVL this run). The flag, not g.temper: a Temper kept through a keepTemper Rewind was earned last run,
         and must not open the successor at level 1 while the teaser still says level 10;
       - body trains: the previous gear is at TRAIN_UNLOCK_LVL (they have no Temper). */
  function unlocked(s, t, i) {
    if (i === 0) return true;
    var gears = s.trains[t];
    if (!gears || !(i < gears.length)) return false;
    if (gears[i].lvl > 0) return true;
    var prev = gears[i - 1];
    if (t !== 'main') return prev.lvl >= B.TRAIN_UNLOCK_LVL;
    return prev.lvl >= B.UNLOCK_LVL || (prev.lvl > 0 && !!prev.tr);
  }
  function capOf(g, M) { return B.BASE_CAP + B.TEMPER_CAP_ADD * (g ? g.temper + (g.star | 0) : 0) + M.capAdd; }
  function cap(s, i) { return capOf(s.trains.main[i], I.mods(s)); }
  function tempDrop(M) { return M.tempDrop > 0 ? M.tempDrop : B.TEMPER_DROP; }      // M.tempDrop: a mod that does not exist yet
  /* multiplier gain a gear's metal and star ranks give: TEMPER_GAIN^temper (a Number) and STAR_GAIN^star (a BN: star is unbounded) */
  function metalGain(g) { return g.temper ? Math.pow(B.TEMPER_GAIN, g.temper) : 1; }
  function starGain(g) { return BN.pow10(g.star * Math.log10(B.STAR_GAIN)); }
  /* BN: base multiplier gain per revolution of a main/body gear before the train factor G */
  function baseGainOf(def, g) {
    var v = BN.from(def.baseGain * metalGain(g));
    return g.star > 0 ? v.mul(starGain(g)) : v;
  }
  /* Bell Cams: every BELL_OCTAVE-th level rings an octave higher, all of them x2 */
  function bellOctaves(level) {
    var o = B.BELL_OCTAVE > 0 ? Math.floor(level / B.BELL_OCTAVE) : 0;
    return o < 1000 ? BN.from(Math.pow(2, o)) : BN.pow10(o * Math.log10(2));
  }
  function warpActive(s, t, M) { return t !== 'lungs' && s.warp.on && !M.noWarp; }
  function timeMul(s, t) {
    var M = I.mods(s);
    return M.gameSpeed * (warpActive(s, t, M) ? s.warp.factor : 1);
  }

  /* train-wide factors, computed once per mods refresh: S (speed), G (gain), pre (payout prefactor) */
  function factors(s, t, M) {
    var c = M._c || (M._c = {});
    var f = c[t];
    if (f) return f;
    f = c[t] = {};
    if (t === 'main') {
      var G = B.GLOBALS, gl = s.globals, ng = M.noGlobals;
      var oil = (M.noOil || ng || !gl.oil) ? ONE : BN.from(G.oil.per + M.oilBase).pow(gl.oil);
      var rat = (ng || !gl.ratchet) ? ONE : BN.from(G.ratchet.per).pow(gl.ratchet);
      var esc = (ng || !gl.esc) ? ONE : BN.from(G.esc.per).pow(gl.esc);
      var bell = (M.noBell || ng || !gl.bell) ? ONE : M.bell.mul(gl.bell * G.bell.per).mul(bellOctaves(gl.bell)).add(1);
      f.S = M.speed.mul(M.speedRule).mul(oil);
      f.G = M.gain.mul(rat);
      f.pre = bell.mul(esc).mul(M.tick);
    } else {
      f.S = M.trainSpeed;
      f.G = ONE;
      f.pre = M[resOf(t)];
    }
    return f;
  }

  function gearMultOf(g) { return g.lvl > 0 ? g.mult.mul(lvlMult(g.lvl)) : ONE; }

  function prodMult(s, t, M) {
    var gears = s.trains[t], lim = limitOf(s, t, M), p = ONE;
    for (var i = 0; i < lim; i++) if (gears[i].lvl > 0) p = p.mul(gears[i].mult.mul(lvlMult(gears[i].lvl)));
    return p;
  }
  function payoutOf(s, t, M) {
    var f = factors(s, t, M);
    var p = f.pre.mul(prodMult(s, t, M));
    if (t === 'main' && M.tickPow !== 1) p = p.pow(M.tickPow);
    return p;
  }

  function crankFactor(s) { return s.pawl ? 1 : B.CRANK.speed * s.crank.momentum; }
  function owFactor(s, M) {
    if (!s.pawl || M.noOverwind) return 1;
    if (s.overwind.active > 0) return B.OVERWIND.mult * M.owPow;
    return M.owShare > 0 ? 1 + (B.OVERWIND.mult * M.owPow - 1) * M.owShare : 1;       // the Tourbillon: a share of it, always
  }
  /* revolutions per second of one gear (before timeMul), given the train speed factor S and a scalar */
  function rawSpeed(g, def, S, scalar) {
    return g.teeth.add(1).pow(B.TEETH_EXP).mul(def.baseSpeed * g.lvl * scalar).mul(S);
  }

  /* A gear's multiplier rises with every revolution, with diminishing returns: d(mult^q) = q * gain * revs,
     q = BAL.MULT_POW. Closed form for d = gain * revs this step: mult' = (mult^q + q*d)^(1/q). Exactly additive
     across steps (mult^q is a running sum), and q = 1 is the plain mult += revs * gain. */
  function accMult(m, d) {
    if (d.m === 0) return m;
    var q = B.MULT_POW;
    if (!(q > 1)) return m.add(d);
    if (q === 2) return m.mul(m).add(d.mul(2)).sqrt();
    return m.pow(q).add(d.mul(q)).pow(1 / q);
  }

  var sim = I.sim = I.sim || {};
  sim.TRAINS = TRAIN_IDS;
  sim.accMult = accMult;

  sim.resOf = resOf;
  sim.trainActive = trainActive;
  sim.usable = usable;
  sim.unlocked = unlocked;
  sim.cap = cap;
  sim.timeMul = timeMul;
  sim.lvlMult = lvlMult;

  sim.gearMult = function (s, t, i) {
    var g = s.trains[t][i];
    return (g && g.lvl > 0 && usable(s, t, i)) ? gearMultOf(g) : ONE;
  };
  sim.speed = function (s, t, i) {
    var g = s.trains[t][i];
    if (!g || g.lvl <= 0 || !usable(s, t, i)) return ZERO;
    var M = I.mods(s), f = factors(s, t, M), S = f.S;
    var sc = 1;
    if (t === 'main') {
      var ow = owFactor(s, M);
      if (ow !== 1) S = S.mul(ow);
      if (i === 0) sc = crankFactor(s);
    }
    return sc === 0 ? ZERO : rawSpeed(g, defsOf(t)[i], S, sc);
  };
  sim.gain = function (s, t, i) {
    var g = s.trains[t][i];
    if (!g) return ZERO;
    var M = I.mods(s);
    return factors(s, t, M).G.mul(baseGainOf(defsOf(t)[i], g));
  };
  sim.payout = function (s, t) { return payoutOf(s, t, I.mods(s)); };
  sim.rate = function (s, t) {
    var g = s.trains[t][0];
    if (!g || g.lvl <= 0) return ZERO;
    var sp = sim.speed(s, t, 0);
    if (sp.m === 0) return ZERO;
    return sp.mul(payoutOf(s, t, I.mods(s))).mul(timeMul(s, t));
  };
  sim.setHold = function (s, b) { s.crank.held = !!b; };

  /* ====================================================================== */
  /* crediting resources                                                    */
  /* ====================================================================== */

  var capMemo = { k: NaN, v: ZERO };
  function tickCap() {
    if (capMemo.k !== B.CAP_E) { capMemo.k = B.CAP_E; capMemo.v = BN.pow10(B.CAP_E); }
    return capMemo.v;
  }
  function overCap(v, c) { return v.e >= c.e && v.gt(c); }
  /* the tank, plus the Steam this step's warp is about to burn (s._wb, set by stepOnce): breathing that lands on a
     full tank still pays for the burn, and the warp hook clamps to the tank after burning */
  function steamTank(s) {
    var t = (I.body && typeof I.body.steamCap === 'function') ? BN.from(I.body.steamCap(s)) : BN.from(B.STEAM_CAP * I.mods(s).steamCap);
    return s._wb > 0 ? t.add(s._wb) : t;
  }

  /* the Blueprint threshold (a log10) of Vertebra k (0-based) in the current Awakening */
  function vertE(s, k) {
    var v = B.VERTEBRAE[k], late = (B.SPINE_LATE || 1e9) - 1;
    return v.atE + (k >= late ? (B.SPINE_AW_STEP || 0) * ((s.counts && s.counts.awakens) || 0) : 0);
  }
  sim.vertE = vertE;
  sim.addRes = function (s, res, x) {
    x = BN.from(x);
    if (x.m === 0) return;
    var R = s.res, T = s.tot, cur = R[res];
    if (cur === undefined) return;
    if (res === 'ticks') {
      var c = s.lucid ? null : tickCap();
      var nt = cur.add(x);
      R.ticks = (c && overCap(nt, c)) ? c : nt;
      T.ticks = fixCap(T.ticks.add(x), c);
      /* the per-tier totals are what Cogs, Blueprints and challenge goals are measured on: they keep counting past
         the cap, so a run pinned at 10^CAP_E still shows a growing (and reachable) next gain instead of a frozen one */
      T.ticksRewind = T.ticksRewind.add(x);
      T.ticksOverhaul = T.ticksOverhaul.add(x);
      T.ticksAwaken = T.ticksAwaken.add(x);
      var le = T.ticks.log10();
      if (le > s.stats.maxTicksE) s.stats.maxTicksE = le;
    } else if (res === 'steam') {
      var tank = steamTank(s);
      var room = tank.sub(cur);
      var add = x.lt(room) ? x : room;
      if (add.m === 0) return;
      R.steam = cur.add(add);
      T.steam = T.steam.add(add);
    } else {
      R[res] = cur.add(x);
      if (T[res] !== undefined) T[res] = T[res].add(x);
      if (res === 'blueprints' && T.blueprintsAw !== undefined) T.blueprintsAw = T.blueprintsAw.add(x);
    }
  };
  function fixCap(v, c) { return (c && overCap(v, c)) ? c : v; }

  /* ====================================================================== */
  /* the step                                                               */
  /* ====================================================================== */

  function stepTrain(s, t, dt, M, tm, crankAvg, owAvg) {
    var gears = s.trains[t], defs = defsOf(t), main = t === 'main';
    var lim = limitOf(s, t, M);
    var f = factors(s, t, M);
    var S = (main && owAvg !== 1) ? f.S.mul(owAvg) : f.S;
    var tpm = M.noTeeth ? null : M.teeth.mul(B.TEETH_PER_REV);
    var step = dt * tm;
    for (var i = lim - 1; i >= 0; i--) {
      var g = gears[i];
      if (g.lvl <= 0) continue;
      var scalar = step;
      if (main && i === 0) scalar *= crankAvg;
      if (scalar === 0) continue;
      var r = rawSpeed(g, defs[i], S, scalar);
      if (r.m === 0) continue;
      g.revs = g.revs.add(r);
      var whole = 0;
      if (r.e < 15) {
        var np = g.phase + r.num();
        whole = Math.floor(np);
        g.phase = np - whole;
      } else {
        whole = 1e15;                                   // r mod 1 is 0 at this size: phase stays
      }
      g.mult = accMult(g.mult, r.mul(f.G).mul(g.star > 0 ? baseGainOf(defs[i], g) : defs[i].baseGain * metalGain(g)));
      if (i > 0) {
        if (tpm) gears[i - 1].teeth = gears[i - 1].teeth.add(r.mul(tpm));
      } else {
        var pay = payoutOf(s, t, M);
        sim.addRes(s, resOf(t), r.mul(pay));
        if (main) {
          s.stats.heartRevs = s.stats.heartRevs.add(r);
          if (whole >= 1 && I.listening('heartRev')) I.emit('heartRev', { n: whole, payout: pay });
        }
      }
    }
  }

  function stepCrankOverwind(s, M, dt) {
    var out = { crank: 1, ow: 1 };
    var C = B.CRANK, c = s.crank;
    if (!s.pawl) {
      /* exact mean momentum over the step: a linear ramp until it reaches its bound (1 held, 0 released), flat after */
      var m0 = c.momentum, m1, tr, avg;
      if (c.held) {
        tr = C.spinUp > 0 ? (1 - m0) * C.spinUp : 0;
        if (tr >= dt) { m1 = m0 + dt / C.spinUp; avg = (m0 + m1) / 2; }
        else { m1 = 1; avg = ((m0 + 1) / 2 * tr + (dt - tr)) / dt; }
      } else {
        tr = C.spinDown > 0 ? m0 * C.spinDown : 0;
        if (tr >= dt) { m1 = m0 - dt / C.spinDown; avg = (m0 + m1) / 2; }
        else { m1 = 0; avg = (m0 / 2 * tr) / dt; }
      }
      c.momentum = m1;
      out.crank = C.speed * avg;
    } else {
      out.crank = 1;
    }
    var W = B.OVERWIND, ow = s.overwind;
    if (s.pawl && !M.noOverwind) {
      var frac = 0;
      if (ow.active > 0) {
        var used = ow.active < dt ? ow.active : dt;
        frac = used / dt;
        ow.active -= dt;
        ow.hold = 0;
        if (ow.active <= 0) { ow.active = 0; I.emit('overwind', { on: false }); }
      } else {
        if (ow.charge < 1) ow.charge = W.cd > 0 ? Math.min(1, ow.charge + dt / W.cd) : 1;
        if (ow.charge >= 1 && c.held) {
          ow.hold += dt;
          if (ow.hold >= W.hold) {
            ow.active = W.dur + M.owDur;
            ow.charge = 0;
            ow.hold = 0;
            s.counts.overwinds++;
            I.emit('overwind', { on: true });
          }
        } else {
          ow.hold = 0;
        }
      }
      if (M.owShare > 0) frac += (1 - frac) * M.owShare;       // the Tourbillon fills the rest of the step; it never touches overwind.active
      if (frac > 0) out.ow = 1 + (W.mult * M.owPow - 1) * frac;
    } else {
      ow.hold = 0;
    }
    return out;
  }

  /* seconds until the earliest timed effect (a buff, or time warp running out of Steam) ends, or Infinity */
  function nextExpiry(s) {
    var e = Infinity, bf = s.buffs, k;
    for (k = 0; k < bf.length; k++) if (bf[k] && bf[k].t > 0 && bf[k].t < e) e = bf[k].t;
    var w = s.warp;
    if (w.on && B.WARP_DRAIN > 0 && !I.mods(s).noWarp) {
      /* warpSecs nets the Lungs' breathing out of the burn: Infinity while they sustain the factor */
      var tw = (I.body && I.body.warpSecs) ? I.body.warpSecs(s) : Infinity;
      if (tw < e) e = tw * (1 + 1e-9) + 1e-9;
    }
    return e;
  }

  sim.step = function (s, dt) { stepSplit(s, dt, 0); };

  /* a long step (offline catch-up, a folded frame) is split where a buff or the warp ends, so a sliver of either
     never covers the whole step */
  function stepSplit(s, dt, depth) {
    if (!(dt > 0)) return;
    if (dt > B.STEP * 1.5 && depth < 4) {
      var e = nextExpiry(s);
      if (e > 1e-6 && e < dt - 1e-6) { stepSplit(s, e, depth + 1); stepSplit(s, dt - e, depth + 1); return; }
    }
    stepOnce(s, dt);
  }

  function stepOnce(s, dt) {
    var M = I.mods(s);
    var co = stepCrankOverwind(s, M, dt);
    var gs = M.gameSpeed;
    var warp = 1;
    s._wb = 0;
    if (s.warp.on && !M.noWarp) {
      warp = s.warp.factor;
      if (I.body && I.body.warpCover) {
        /* the warp counts for the share of the step its Steam pays for (like Overwind), so a step in which the tank
           runs dry, or warp left on without the Lungs, is never warped whole */
        var wc = I.body.warpCover(s, dt);
        if (wc < 1) warp = 1 + (warp - 1) * wc;
        s._wb = I.body.warpBurn(s, dt);
      }
    }
    for (var k = 0; k < TRAIN_IDS.length; k++) {
      var t = TRAIN_IDS[k];
      if (!trainActive(s, t)) continue;
      stepTrain(s, t, dt, M, t === 'lungs' ? gs : gs * warp, co.crank, co.ow);
    }
    var T = s.time;
    T.played += dt; T.rewind += dt; T.overhaul += dt; T.awaken += dt;
    s._rt = (s._rt || 0) + dt;
    if (s._rt >= 1) {                                    // best Ticks/s ever, sampled once a second of sim time
      s._rt = 0;
      var le = sim.rate(s, 'main').log10();
      if (le > s.stats.bestRateE) s.stats.bestRateE = le;
    }
    var h = I.hooks.step;
    for (var q = 0; q < h.length; q++) h[q](s, dt);
    s._wb = 0;
  };

  sim.advance = function (s, secs, maxSteps) {
    if (!(secs > 0)) return;
    var n = Math.min(maxSteps || 1e9, Math.ceil(secs / B.STEP));
    if (n < 1) n = 1;
    var h = secs / n;
    for (var k = 0; k < n; k++) sim.step(s, h);
  };

  /* ====================================================================== */
  /* closed-form purchase planning                                          */
  /* ====================================================================== */

  /* geometric cost: level L costs c0 * r^L  (c0 BN, r Number > 0, lr = log10 r) */
  function costAt(p, L) { return L === 0 ? p.c0 : p.c0.mul(BN.pow10(L * p.lr)); }
  function sumCost(p, L, n) {
    if (n <= 0) return ZERO;
    if (n === 1) return costAt(p, L);
    var first = costAt(p, L);
    if (p.r <= 1 + 1e-12) return first.mul(n);
    return first.mul(BN.pow10(n * p.lr).sub(1)).div(p.r - 1);
  }
  /* how many levels (<= room) can `budget` pay for, starting at level L */
  function afford(p, L, budget, room) {
    if (!(room > 0)) return 0;
    var first = costAt(p, L);
    if (budget.lt(first)) return 0;
    var n;
    if (p.r <= 1 + 1e-12) n = budget.div(first).floor().toNumber();
    else n = Math.floor(budget.mul(p.r - 1).div(first).l1p() / p.lr);
    if (!(n >= 1)) n = 1;
    if (n > room) n = room;
    var guard = 0;
    while (n > 1 && sumCost(p, L, n).gt(budget) && guard++ < 200) n--;
    guard = 0;
    while (n < room && guard++ < 6 && sumCost(p, L, n + 1).lte(budget)) n++;
    return n;
  }
  function wantOf(s, a) { return a.n === undefined ? s.buyMode : a.n; }
  function levelsWanted(want, room) {
    if (want === 'max' || !(want >= 1)) return want === 'max' ? room : 1;
    return want < room ? Math.floor(want) : room;
  }

  function gearParams(def, g, M) {
    var q = M.costPow;
    var c0 = BN.from(def.baseCost * Math.pow(B.TEMPER_COST_MUL, g.temper));
    if (g.star > 0) c0 = c0.mul(BN.pow10(g.star * Math.log10(B.STAR_COST_MUL)));
    if (q !== 1) c0 = c0.pow(q);
    return { c0: c0, r: Math.pow(def.growth, q), lr: Math.log10(def.growth) * q };
  }

  var DEAD = { n: 0, max: false, locked: 'No such gear', res: 'ticks', cost: null };

  function gearPlan(s, t, i, want) {
    var gears = s.trains[t];
    if (!gears || !(i >= 0 && i < gears.length)) return DEAD;
    var M = I.mods(s), g = gears[i], main = t === 'main', def = defsOf(t)[i];
    var res = main ? 'ticks' : 'blueprints';
    var locked = null, max = false, room = Infinity;
    if (!trainActive(s, t)) locked = 'Not built yet';
    else if (i >= limitOf(s, t, M)) locked = 'Sealed in this challenge';
    else if (g.lvl === 0 && !unlocked(s, t, i)) {
      locked = 'Needs ' + defsOf(t)[i - 1].name + ' at level ' + (main ? B.UNLOCK_LVL : B.TRAIN_UNLOCK_LVL);
    }
    if (main) {
      room = capOf(g, M) - g.lvl;
      if (room <= 0) max = true;
    }
    var p = gearParams(def, g, M);
    var n = 0, cost = null, next = null, batch = 1;
    if (!max) {
      var wanted = levelsWanted(want, room);
      if (!locked) n = afford(p, g.lvl, s.res[res], wanted);
      /* A numbered mode (x10) is all-or-nothing: exactly that many levels (or all that fit under the cap),
         never a silent smaller purchase. Only Max buys "as many as the purse reaches". */
      if (want !== 'max' && n < wanted) n = 0;
      batch = want === 'max' ? (n > 0 ? n : 1) : wanted;
      cost = n > 0 ? sumCost(p, g.lvl, n) : sumCost(p, g.lvl, batch);
      /* price of the one further level this buy mode wants but the purse cannot reach yet (UI progress) */
      if (n > 0 && n < wanted) next = costAt(p, g.lvl + n);
    }
    return { n: n, max: max, locked: locked, res: res, cost: cost, next: next, batch: batch };
  }
  sim.plan = function (s, t, i, want) { return gearPlan(s, t, i, want === undefined ? s.buyMode : want); };
  /* price of the single level L -> L+1 of gear i on train t (no lock or cap checks: for planners that look ahead) */
  sim.levelCost = function (s, t, i, L) {
    var g = s.trains[t][i];
    return costAt(gearParams(defsOf(t)[i], g, I.mods(s)), L);
  };

  function globalPlan(s, id, want) {
    var def = B.GLOBALS[id];
    if (!def) return { n: 0, max: false, locked: 'No such upgrade', res: 'ticks', cost: null };
    var M = I.mods(s);
    var locked = null;
    if (M.noGlobals) locked = 'Silenced in this Dream';
    else if (id === 'bell' && M.noBell) locked = 'Silenced on this Journey';
    else if (id === 'oil' && M.noOil) locked = 'Dry bearings on this Journey';
    var L = s.globals[id] || 0;
    var p = { c0: BN.from(def.base), r: def.growth, lr: Math.log10(def.growth) };
    var wanted = levelsWanted(want, Infinity);
    var n = locked ? 0 : afford(p, L, s.res.ticks, wanted);
    if (want !== 'max' && n < wanted) n = 0;               // x10 is all-or-nothing, like gears
    var batch = want === 'max' ? (n > 0 ? n : 1) : wanted;
    return { n: n, max: false, locked: locked, res: 'ticks', cost: sumCost(p, L, n > 0 ? n : batch),
             next: n > 0 && n < wanted ? costAt(p, L + n) : null, batch: batch };
  }
  sim.globalPlan = function (s, id, want) { return globalPlan(s, id, want === undefined ? s.buyMode : want); };

  /* ---------- gear ---------- */
  I.infos.gear = function (s, a) {
    var p = gearPlan(s, a.t || 'main', a.i, wantOf(s, a));
    return { n: p.n, max: p.max, locked: p.locked, batch: p.batch || 1 };
  };
  I.costs.gear = function (s, a) {
    var p = gearPlan(s, a.t || 'main', a.i, wantOf(s, a));
    return p.cost ? { res: p.res, amt: p.cost } : null;
  };
  I.cans.gear = function (s, a) {
    var p = gearPlan(s, a.t || 'main', a.i, wantOf(s, a));
    return !p.locked && !p.max && p.n > 0;
  };
  I.actions.gear = function (s, a) {
    var t = a.t || 'main';
    var p = gearPlan(s, t, a.i, wantOf(s, a));
    if (p.locked || p.max || p.n <= 0) return false;
    var gears = s.trains[t], g = gears[a.i];
    var next = a.i + 1 < gears.length ? a.i + 1 : -1;
    var wasOpen = next < 0 || unlocked(s, t, next);            // gearUnlock is a false -> true change, not "the previous gear crossed the threshold"
    s.res[p.res] = s.res[p.res].sub(p.cost);
    g.lvl += p.n;
    if (t !== 'main') s.stats.bpSpentPart = s.stats.bpSpentPart.add(p.cost);       // Blueprints put into body trains since the last part (the goal strip says so)
    I.dirty(s);
    I.emit('buy', { k: 'gear', t: t, i: a.i, n: p.n });
    if (!wasOpen && unlocked(s, t, next) && usable(s, t, next)) I.emit('gearUnlock', { t: t, i: next });
    return p.n;
  };

  /* ---------- Temper ---------- */
  /* A Temper is a new metal until Star-Iron; at Star-Iron it is a star rank (endless, once the Heart is built), so
     the action is never `max`. */
  function temperState(s, i) {
    var g = s.trains.main[i];
    if (!g) return { ok: false, max: false, locked: 'No such gear', star: false };
    var c = cap(s, i);
    var star = g.temper >= B.MAX_TEMPER;
    var locked = null;
    if (!usable(s, 'main', i)) locked = 'Sealed in this challenge';   // outside a gearLimit: a Temper would drop it with no way to buy it back
    else if (star && s.built < 1) locked = 'Build the Heart to temper beyond Star-Iron';
    else if (!(g.lvl >= c)) locked = 'Reach level ' + c;
    return { ok: !locked && g.lvl > 0, max: false, locked: locked, star: star };
  }
  I.infos.temper = function (s, a) {
    var st = temperState(s, a.i);
    return { n: st.ok ? 1 : 0, max: st.max, locked: st.locked, star: st.star };
  };
  I.cans.temper = function (s, a) { return temperState(s, a.i).ok; };
  I.actions.temper = function (s, a) {
    if (!temperState(s, a.i).ok) return false;
    var g = s.trains.main[a.i];
    g.lvl = tempDrop(I.mods(s));
    if (g.temper >= B.MAX_TEMPER) g.star = (g.star | 0) + 1; else g.temper++;
    g.tr = 1;                                          // Tempered this run: its successor stays open (see unlocked)
    s.counts.tempers++;
    I.dirty(s);
    I.emit('temper', { i: a.i, tier: g.temper, star: g.star | 0 });
    return true;
  };

  /* ---------- Pawl ---------- */
  I.infos.pawl = function (s) { return { n: s.pawl ? 0 : 1, max: !!s.pawl, locked: null }; };
  I.costs.pawl = function (s) { return s.pawl ? null : { res: 'ticks', amt: BN.from(B.PAWL_COST) }; };
  I.cans.pawl = function (s) { return !s.pawl && s.res.ticks.gte(B.PAWL_COST); };
  I.actions.pawl = function (s) {
    if (s.pawl || s.res.ticks.lt(B.PAWL_COST)) return false;
    s.res.ticks = s.res.ticks.sub(B.PAWL_COST);
    s.pawl = true;
    I.dirty(s);
    I.emit('pawl');
    return true;
  };

  /* ---------- globals ---------- */
  I.infos.global = function (s, a) {
    var p = globalPlan(s, a.id, wantOf(s, a));
    return { n: p.n, max: p.max, locked: p.locked, batch: p.batch || 1 };
  };
  I.costs.global = function (s, a) {
    var p = globalPlan(s, a.id, wantOf(s, a));
    return p.cost ? { res: p.res, amt: p.cost } : null;
  };
  I.cans.global = function (s, a) {
    var p = globalPlan(s, a.id, wantOf(s, a));
    return !p.locked && p.n > 0;
  };
  I.actions.global = function (s, a) {
    var p = globalPlan(s, a.id, wantOf(s, a));
    if (p.locked || p.n <= 0) return false;
    s.res.ticks = s.res.ticks.sub(p.cost);
    s.globals[a.id] = (s.globals[a.id] || 0) + p.n;
    I.dirty(s);
    I.emit('buy', { k: 'global', id: a.id, n: p.n });
    return p.n;
  };

  /* ====================================================================== */
  /* I.econ.pct                                                             */
  /* ====================================================================== */

  /* The instant relative rise of Ticks/s (or of train a.t's own rate when a.res) if action a were taken now.
     Cached per (state revision, 250 ms sim-time bucket, action key). Computed on a clone with the cost's resource
     topped up, so unaffordable buttons still show their number. Before the Pawl with the crank released the rate
     is zero and so is the answer; pass `wound: true` in the action to judge it as if the crank were fully wound. */
  I.econ = I.econ || {};
  I.econ.pct = function (s, a) {
    if (a.k === 'autobuy') return 0;                     // an auto-buyer changes no income; the UI still shows its cost
    var n = (a.k === 'gear' || a.k === 'global') ? wantOf(s, a) : (a.k === 'workshop' && a.n !== undefined ? a.n : '');
    var key = a.k + '|' + (a.t || '') + '|' + (a.i === undefined ? '' : a.i) + '|' + (a.id || '') + '|' + n + '|' + (a.res ? 1 : 0) + (a.wound ? 'w' : '');
    var bucket = Math.floor(s.time.played / 0.25);
    var c = s._pc;
    if (!c || c.rev !== s._rev || c.b !== bucket) c = s._pc = { rev: s._rev, b: bucket, map: {}, eff: {}, base: {} };
    var hit = c.map[key];
    if (hit !== undefined) return hit;
    var v = computePct(s, a, c);
    c.map[key] = v;
    return v;
  };

  /* I.econ.effect(s, a) -> { pct: Number, unit: String }: what the buy control should print. The Ticks/s change when
     that is non-zero; otherwise the first quantity that does change on the same clone (gain, Cogs, Blueprints, Sparks,
     teeth, gear speed, body train speed, auto-buyer speed, then each resource multiplier); otherwise { 0, 'Ticks/s' }.
     Cached like pct (same revision / 250 ms bucket). pct is the plain relative change (0.3 = +30%), Infinity for the
     Pawl. A body-train gear passed with {res:true} reports that train's own rate ('Pulse/s'). */
  var EFF_EPS = 1e-6;                                   // below display precision (+0.0001%): rounding noise never picks the unit
  I.econ.effect = function (s, a) {
    var n = (a.k === 'gear' || a.k === 'global') ? wantOf(s, a) : (a.k === 'workshop' && a.n !== undefined ? a.n : '');
    var key = a.k + '|' + (a.t || '') + '|' + (a.i === undefined ? '' : a.i) + '|' + (a.id || '') + '|' + n + '|' + (a.res ? 1 : 0) + (a.wound ? 'w' : '');
    var bucket = Math.floor(s.time.played / 0.25);
    var c = s._pc;
    if (!c || c.rev !== s._rev || c.b !== bucket) c = s._pc = { rev: s._rev, b: bucket, map: {}, eff: {}, base: {} };
    var hit = c.eff[key];
    if (hit !== undefined) return hit;
    var v = computeEffect(s, a);
    c.eff[key] = v;
    return v;
  };

  function ratioNum(after, before) {                     // BN | Number after / before -> relative change; 0 when undefined
    var r;
    if (isBN(after) || isBN(before)) {
      var b = BN.from(before);
      if (b.m === 0) return BN.from(after).m === 0 ? 0 : Number.MAX_VALUE;
      r = BN.from(after).div(b).toNumber();
    } else {
      if (!(before > 0)) return after > 0 ? Number.MAX_VALUE : 0;
      r = after / before;
    }
    if (r !== r) return 0;
    if (r === Infinity) return Number.MAX_VALUE;
    return r - 1;
  }
  function resUnit(res) {
    for (var k = 0; k < B.PARTS.length; k++) if (B.PARTS[k].res === res) return B.PARTS[k].resName + '/s';
    return 'Ticks/s';
  }
  /* the quantities effect() compares, read off one state (before and after the action) */
  function snapEffect(cl) {
    var M = I.mods(cl), L = I.layers;
    return {
      M: M,
      gain: sim.gain(cl, 'main', 0),
      cogGain: L && L.cogGain ? L.cogGain(cl) : ZERO,
      bpGain: L && L.bpGain ? L.bpGain(cl) : ZERO
    };
  }
  var RES_MULTS = ['pulse', 'steam', 'grip', 'reach', 'miles', 'thought'];

  function computeEffect(s, a) {
    var NONE = { pct: 0, unit: 'Ticks/s' };
    if (a.k === 'autobuy') return NONE;                  // an auto-buyer changes no income and no multiplier
    var t = a.res ? (a.t || 'main') : 'main';
    var unit = a.res && t !== 'main' ? resUnit(resOf(t)) : 'Ticks/s';
    var cl = I.util.clone(s);
    if (a.wound && !cl.pawl) cl.crank.momentum = 1;
    var rateBefore = sim.rate(cl, t);
    var zero = rateBefore.m === 0;
    var b = snapEffect(cl);
    /* The purchase is measured with your purse as it is now: the price is lent before the action and the held balance
       put back after it, affordable or not. Adding then spending a price far above the balance lost the balance to
       BigNum precision (1e40 + 1e68 - 1e68 = 0), so Cog Memory / Obsession collapsed and a x1.5 Masterwork read -99.9%;
       and even an exact spend let the dip in an unspent-currency bonus outvote the purchase's own unit. */
    var cost = I.costOf(s, a);
    var held = cost && cl.res[cost.res] ? cl.res[cost.res] : null;
    if (held && held.lt(cost.amt)) cl.res[cost.res] = held.add(cost.amt);
    var ok = I.mute(function () { return I.act(cl, a); });
    if (!ok) return a.res ? { pct: 0, unit: unit } : NONE;
    if (held) { cl.res[cost.res] = held; I.dirty(cl); }
    var rateAfter = sim.rate(cl, t);
    if (a.k === 'temper') return { pct: zero ? 0 : ratioNum(rateAfter, rateBefore), unit: unit };      // Temper always reports its (negative) Ticks/s
    if (zero) { if (rateAfter.m !== 0 && a.k === 'pawl') return { pct: Infinity, unit: unit }; }
    else {
      var r = ratioNum(rateAfter, rateBefore);
      if (Math.abs(r) > EFF_EPS) return { pct: r, unit: unit };
    }
    var f = snapEffect(cl), x;
    var bM = b.M, aM = f.M;
    var gx = ratioNum(f.gain, b.gain);
    if (Math.abs(gx) > EFF_EPS) return { pct: gx, unit: 'multiplier gain' };
    x = ratioNum(aM.cogs, bM.cogs);
    if (Math.abs(x) <= EFF_EPS) x = ratioNum(f.cogGain, b.cogGain);
    if (Math.abs(x) > EFF_EPS) return { pct: x, unit: 'Cogs per Rewind' };
    x = ratioNum(aM.blueprints, bM.blueprints);
    if (Math.abs(x) <= EFF_EPS) x = ratioNum(f.bpGain, b.bpGain);
    if (Math.abs(x) > EFF_EPS) return { pct: x, unit: 'Blueprints per Overhaul' };
    x = ratioNum(aM.sparks, bM.sparks);
    if (Math.abs(x) > EFF_EPS) return { pct: x, unit: 'Sparks per Awaken' };
    x = ratioNum(aM.teeth, bM.teeth);
    if (Math.abs(x) > EFF_EPS) return { pct: x, unit: 'cascade teeth' };
    x = ratioNum(aM.speed, bM.speed);
    if (Math.abs(x) > EFF_EPS) return { pct: x, unit: 'gear speed' };
    x = ratioNum(aM.trainSpeed, bM.trainSpeed);
    if (Math.abs(x) > EFF_EPS) return { pct: x, unit: 'body train speed' };
    if (aM.autoInt !== bM.autoInt) {                      // autoInt is a delay: the speed is its inverse
      x = aM.autoInt > 0 ? bM.autoInt / aM.autoInt - 1 : Number.MAX_VALUE;
      if (x === Infinity) x = Number.MAX_VALUE;
      if (Math.abs(x) > EFF_EPS) return { pct: x, unit: 'auto-buyer speed' };
    }
    for (var k = 0; k < RES_MULTS.length; k++) {
      x = ratioNum(aM[RES_MULTS[k]], bM[RES_MULTS[k]]);
      if (Math.abs(x) > EFF_EPS) return { pct: x, unit: resUnit(RES_MULTS[k]) };
    }
    return { pct: 0, unit: unit };
  }

  function computePct(s, a, cache) {
    var t = a.res ? (a.t || 'main') : 'main';
    var cl = I.util.clone(s);
    if (a.wound && !cl.pawl) cl.crank.momentum = 1;
    var bk = a.wound ? t + '|w' : t;
    /* Always measured on this very clone: a baseline reused from an earlier frame is stale by a few steps of
       growth, which showed up as flickering +0.1% on purchases that change nothing. */
    var before = sim.rate(cl, t);
    var zero = before.m === 0;
    if (zero && a.k !== 'pawl') return 0;
    var cost = I.costOf(s, a);
    /* Not affordable yet: lend the clone the price ON TOP of what you hold, so it ends where you are now. Topping
       up only to the price left the clone with nothing, and anything that pays for unspent currency (Cog Memory,
       Obsession) then collapsed and swamped the purchase's own effect: a x1.5 upgrade read as -99.9%. */
    var lent = cost && cl.res[cost.res] && cl.res[cost.res].lt(cost.amt) ? cl.res[cost.res] : null;
    if (lent) cl.res[cost.res] = lent.add(cost.amt);
    var ok = I.mute(function () { return I.act(cl, a); });
    if (!ok) return 0;
    /* ...and put the held balance back exactly: add-then-spend loses it to BigNum precision when the price dwarfs it */
    if (lent) { cl.res[cost.res] = lent; I.dirty(cl); }
    var after = sim.rate(cl, t);
    if (zero) return after.m === 0 ? 0 : Infinity;      // the Pawl turns a stopped Heart: from nothing to something
    var ratio = after.div(before).toNumber();
    if (ratio !== ratio) return 0;
    if (ratio === Infinity) return Number.MAX_VALUE;
    return ratio - 1;
  }
})(globalThis.IDOL = globalThis.IDOL || {});
