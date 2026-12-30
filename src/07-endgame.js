/* idol — endgame: Journeys, Dreams, Menagerie creatures, Lucid, Golden Cog and its buffs.
   DOM-free. Reads every number from I.BAL. See CONTRACT section 6 "Endgame API" and section 7 events.
   Public: I.challenge.{active, unlocked, progress, goal, reason, find}, I.golden.{gap, buffDef},
           actions journey / dream / leave / creature / golden (+ costs / cans / infos), and a step hook. */
(function (I) {
  'use strict';
  var BN = I.BN;
  var B = I.BAL;

  var LEGS_PART = 5;                 // Journeys need the Legs built: s.built >= 5 (Legs is BAL.PARTS[4])

  function byId(list, id) {
    if (id && typeof id === 'object') id = id.id;
    if (!id) return null;
    for (var k = 0; k < list.length; k++) if (list[k].id === id) return list[k];
    return null;
  }
  function listOf(kind) { return kind === 'dream' ? B.DREAMS : B.JOURNEYS; }
  function boxOf(s, kind) { return kind === 'dream' ? s.dreams : s.journeys; }
  function kindName(kind) { return kind === 'dream' ? 'Dream' : 'Journey'; }
  function expStr(e) { return '1e' + (Math.round(e * 100) / 100); }

  /* ====================================================================== */
  /* challenge state                                                        */
  /* ====================================================================== */

  var challenge = I.challenge = I.challenge || {};

  /* the challenge currently underway: { kind: 'journey'|'dream', def, deep: a deeper Dream (Hour VIII), goalE, reward } or null. The goal and the
     reward of what is running are these, never def.goalE: a deeper Dream has its own */
  challenge.active = function (s) {
    var d = byId(B.JOURNEYS, s.journeys && s.journeys.active);
    if (d) return { kind: 'journey', def: d, deep: false, goalE: d.goalE, reward: d.reward };
    d = byId(B.DREAMS, s.dreams && s.dreams.active);
    if (d) {
      var from = s.dreams.deeper ? d.deep : d;
      return { kind: 'dream', def: d, deep: !!s.dreams.deeper, goalE: from.goalE, reward: from.reward };
    }
    return null;
  };

  challenge.find = function (kind, id) { return byId(listOf(kind), id); };

  /* the Ticks total a challenge is measured on: this Overhaul for Journeys, this Awakening for Dreams */
  function totalOf(s, kind) { return kind === 'dream' ? s.tot.ticksAwaken : s.tot.ticksOverhaul; }

  /* does the player meet the entry requirement? (ignores what is currently active and whether it is done) */
  function unlockReason(s, kind, def) {
    if (kind === 'journey') {
      if (s.built < LEGS_PART) return 'Build the Legs first';
      if (!(s.res.miles.l1p() >= def.atE)) return 'Requires ' + expStr(def.atE) + ' Miles';
      return null;
    }
    if (!(s.counts.awakens >= 1)) return 'Awaken once first';
    /* tiers: a Dream may need other Dreams cleared first (BAL.DREAMS[].needDone). The lock applies only at the start: a Dream already underway runs on */
    var need = def.needDone | 0;
    if (need > 0 && doneCount(s, 'dream') < need) return 'Requires ' + need + (need === 1 ? ' Dream' : ' Dreams') + ' cleared';
    return null;
  }
  function doneCount(s, kind) {
    var n = 0, done = boxOf(s, kind).done;
    for (var k in done) if (done[k]) n++;
    return n;
  }

  challenge.unlocked = function (s, kind, id) {
    var def = byId(listOf(kind), id);
    return !!def && unlockReason(s, kind, def) === null;
  };

  /* a cleared Dream that opens again as a deeper one */
  function deepLeft(s, kind, def) { return kind === 'dream' && !!s.dreams.done[def.id] && !s.dreams.deep[def.id] && !!I.tower && I.tower.deepOpen(s); }
  /* why a challenge cannot be started right now, or null when it can (done ones report null; deep: it would be the deeper Dream) */
  function startState(s, kind, id) {
    var def = byId(listOf(kind), id);
    if (!def) return { def: null, done: false, locked: 'No such ' + kindName(kind) };
    var deep = deepLeft(s, kind, def);
    if (boxOf(s, kind).done[def.id] && !deep) return { def: def, done: true, locked: null, deep: false };
    var why = deep ? null : unlockReason(s, kind, def);
    if (why) return { def: def, done: false, locked: why, deep: deep };
    if (s.lucid && s.tower && s.tower.peal.active) return { def: def, done: false, locked: 'Ring out of your Peal first', deep: deep };
    var act = challenge.active(s);
    if (act) {
      if (act.kind === kind && act.def.id === def.id) return { def: def, done: false, locked: 'Underway', deep: deep };
      return { def: def, done: false, locked: 'Finish your current ' + kindName(act.kind) + ' first', deep: deep };
    }
    return { def: def, done: false, locked: null, deep: deep };
  }
  challenge.reason = function (s, kind, id) { return startState(s, kind, id).locked; };
  /* how many challenges of that kind could be started right now (not done, requirements met, nothing underway) */
  challenge.open = function (s, kind) {
    var list = listOf(kind), n = 0;
    for (var k = 0; k < list.length; k++) {
      var st = startState(s, kind, list[k].id);
      if (st.def && !st.done && !st.locked) n++;
    }
    return n;
  };

  /* the goal, as log10 Ticks, of a challenge def (deep: of its deeper Dream) */
  challenge.goal = function (def, deep) { return deep ? def.deep.goalE : def.goalE; };

  /* 0..1, log scale towards the goal of the active challenge (0 when none) */
  challenge.progress = function (s) {
    var act = challenge.active(s);
    if (!act) return 0;
    var p = totalOf(s, act.kind).l1p() / act.goalE;
    return p !== p ? 0 : (p < 0 ? 0 : (p > 1 ? 1 : p));
  };

  /* ---------- the resets (I.layers is written by another lane: guarded) ---------- */
  function forceReset(s, tier, kind) {
    if (I.layers && typeof I.layers.reset === 'function') I.layers.reset(s, tier, { noGain: true, challenge: kind });
  }

  /* deep only when it is: a Journey's or first Dream's event is what it always was */
  function tell(type, kind, id, deep) {
    var ev = { type: type, kind: kind, id: id };
    if (deep) ev.deep = true;
    I.emit('challenge', ev);
  }

  function startChallenge(s, a, kind) {
    var st = startState(s, kind, a.id);
    if (!st.def || st.done || st.locked) return false;
    boxOf(s, kind).active = st.def.id;
    if (kind === 'dream') s.dreams.deeper = st.deep;
    I.dirty(s);                                       // the rules must be in I.mods before the reset reads them
    forceReset(s, kind === 'dream' ? 'awaken' : 'overhaul', kind);
    I.dirty(s);
    tell('start', kind, st.def.id, st.deep);
    return true;
  }

  function canStart(kind) {
    return function (s, a) { var st = startState(s, kind, a && a.id); return !!st.def && !st.done && !st.locked; };
  }
  function infoStart(kind) {
    return function (s, a) {
      var st = startState(s, kind, a && a.id);
      return { n: (st.def && !st.done && !st.locked) ? 1 : 0, max: st.done, locked: st.locked, deep: !!st.deep };
    };
  }

  I.actions.journey = function (s, a) { return startChallenge(s, a, 'journey'); };
  I.cans.journey = canStart('journey');
  I.infos.journey = infoStart('journey');
  I.costs.journey = function () { return null; };

  I.actions.dream = function (s, a) { return startChallenge(s, a, 'dream'); };
  I.cans.dream = canStart('dream');
  I.infos.dream = infoStart('dream');
  I.costs.dream = function () { return null; };

  /* ---------- leave ---------- */
  I.actions.leave = function (s) {
    var act = challenge.active(s);
    if (!act) return false;
    boxOf(s, act.kind).active = null;
    if (act.kind === 'dream') s.dreams.deeper = false;
    I.dirty(s);
    forceReset(s, act.kind === 'dream' ? 'awaken' : 'overhaul', act.kind);
    I.dirty(s);
    tell('exit', act.kind, act.def.id, act.deep);
    return true;
  };
  I.cans.leave = function (s) { return !!challenge.active(s); };
  I.infos.leave = function (s) { var on = !!challenge.active(s); return { n: on ? 1 : 0, max: false, locked: on ? null : 'Nothing to leave' }; };
  I.costs.leave = function () { return null; };

  /* ---------- completion ---------- */
  function checkLucid(s) {
    if (s.lucid) return;
    for (var k = 0; k < B.DREAMS.length; k++) if (!s.dreams.done[B.DREAMS[k].id]) return;
    s.lucid = true;
    I.dirty(s);
    I.emit('lucid');
  }
  challenge.checkLucid = checkLucid;

  function completeChallenge(s, act) {
    var box = boxOf(s, act.kind);
    box.active = null;
    if (act.deep) {                                   // its reward only: done, Lucid, the Sparks x2 and the goal strip's marks stay as they were
      box.deep[act.def.id] = true;
      box.deeper = false;
      I.dirty(s);
      tell('done', act.kind, act.def.id, true);
      return;
    }
    box.done[act.def.id] = true;
    if (act.kind === 'dream') {
      box.aw = (box.aw | 0) + 1;                      // Dreams cleared since the last real Awaken
      box.at = s.built;                               // the goal strip points at another Dream until a part is built after this clear
    }
    I.dirty(s);                                       // rules out, reward in
    tell('done', act.kind, act.def.id, false);
    if (act.kind === 'dream') checkLucid(s);
  }

  function checkGoal(s) {
    var act = challenge.active(s);
    if (act && totalOf(s, act.kind).log10() >= act.goalE) completeChallenge(s, act);
  }

  /* ====================================================================== */
  /* Menagerie                                                              */
  /* ====================================================================== */

  function creatureState(s, a) {
    var def = byId(B.CREATURES, a && a.id);
    if (!def) return { def: null, owned: false, locked: 'No such creature' };
    return { def: def, owned: !!s.creatures[def.id], locked: null };
  }
  I.costs.creature = function (s, a) {
    var st = creatureState(s, a);
    return (st.def && !st.owned) ? { res: 'sparks', amt: BN.from(st.def.cost) } : null;
  };
  I.infos.creature = function (s, a) {
    var st = creatureState(s, a);
    return { n: (st.def && !st.owned) ? 1 : 0, max: st.owned, locked: st.locked };
  };
  I.cans.creature = function (s, a) {
    var st = creatureState(s, a);
    return !!st.def && !st.owned && s.res.sparks.gte(st.def.cost);
  };
  I.actions.creature = function (s, a) {
    var st = creatureState(s, a);
    if (!st.def || st.owned || s.res.sparks.lt(st.def.cost)) return false;
    s.res.sparks = s.res.sparks.sub(st.def.cost);
    s.creatures[st.def.id] = true;
    I.dirty(s);
    I.emit('buy', { k: 'creature', id: st.def.id, n: 1 });
    return true;
  };

  /* ====================================================================== */
  /* Golden Cog                                                             */
  /* ====================================================================== */

  var golden = I.golden = I.golden || {};
  golden.buffDef = function (id) { return byId(B.BUFFS, id); };
  /* what a buff does, in words, for the player holding state s right now: a buff with a `text(M)` (the Windfall:
     secs x M.goldDur seconds of Ticks) reports the real amount, the rest their `desc` */
  golden.buffText = function (s, id) {
    var def = byId(B.BUFFS, id);
    if (!def) return '';
    return typeof def.text === 'function' ? def.text(I.mods(s)) : (def.desc || '');
  };
  /* seconds until the next spawn, drawn uniformly from [minGap, maxGap] */
  golden.gap = function () { return B.GOLDEN.minGap + Math.random() * (B.GOLDEN.maxGap - B.GOLDEN.minGap); };

  I.costs.golden = function () { return null; };
  I.infos.golden = function (s) { var on = s.golden.life > 0; return { n: on ? 1 : 0, max: false, locked: on ? null : 'No Golden Cog on screen' }; };
  I.cans.golden = function (s) { return s.golden.life > 0; };
  I.actions.golden = function (s, a) {
    if (!(s.golden.life > 0)) return false;
    var def = (a && a.buff) ? byId(B.BUFFS, a.buff) : null;
    if (!def) def = B.BUFFS[Math.floor(Math.random() * B.BUFFS.length) % B.BUFFS.length];
    var M = I.mods(s);                                // before the new buff joins: goldDur is not buff-driven
    var dur = def.dur * M.goldDur;
    if (def.instant === 'windfall') {
      var secs = (def.secs || 0) * M.goldDur;
      I.sim.addRes(s, 'ticks', I.sim.rate(s, 'main').mul(secs));
    } else if (def.instant === 'overwind') {
      s.overwind.charge = 1;
    }
    if (def.dur > 0 && def.eff) {
      var found = null;
      for (var k = 0; k < s.buffs.length; k++) if (s.buffs[k] && s.buffs[k].id === def.id) { found = s.buffs[k]; break; }
      if (found) found.t = dur; else s.buffs.push({ id: def.id, t: dur });
    }
    s.golden.life = 0;
    s.golden.next = golden.gap();
    s.counts.golden++;
    I.dirty(s);
    I.emit('golden', { type: 'tap', buff: def.id });
    return true;
  };

  /* ====================================================================== */
  /* the step hook                                                          */
  /* ====================================================================== */

  function stepBuffs(s, dt) {
    var bf = s.buffs;
    if (!bf.length) return;
    var gone = null;
    for (var k = bf.length - 1; k >= 0; k--) {
      var b = bf[k];
      if (!b || !(b.t > 0)) { bf.splice(k, 1); continue; }
      b.t -= dt;
      if (b.t <= 0) { bf.splice(k, 1); (gone || (gone = [])).push(b.id); }
    }
    if (gone) {
      I.dirty(s);
      for (var q = gone.length - 1; q >= 0; q--) I.emit('buffEnd', { id: gone[q] });
    }
  }

  function stepGolden(s, dt) {
    var g = s.golden;
    if (g.life > 0) {
      g.life -= dt;
      if (g.life <= 0) {
        g.life = 0;
        g.next = golden.gap();
        I.emit('golden', { type: 'miss' });
      }
      return;
    }
    var M = I.mods(s), freq = M.goldFreq;
    if (M.noGolden) return;                           // the Tourbillon: the countdown waits where it is
    g.next -= dt * (freq > 0 ? freq : 1);
    if (g.next <= 0) {
      g.next = 0;
      g.life = B.GOLDEN.life;
      I.emit('golden', { type: 'spawn' });
    }
  }

  I.hooks.step.push(function endgameStep(s, dt) {
    stepBuffs(s, dt);
    if (!s._offline) stepGolden(s, dt);
    checkGoal(s);
    if (!s.lucid) checkLucid(s);
  });
})(globalThis.IDOL = globalThis.IDOL || {});
