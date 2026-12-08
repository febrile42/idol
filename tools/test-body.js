#!/usr/bin/env node
/* idol — body test: part build order and costs, train activation, Chambers, Steam tank and time warp, Mind,
   Reach / Journey / Vertebra read-outs. Requires src 00, 02, 03, 04, 06 (and 10 for one offline check). Exits non-zero on failure. */
'use strict';
const path = require('path');
const src = n => path.join(__dirname, '..', 'src', n);
['00-bignum.js', '01-format.js', '02-balance.js', '03-state.js', '04-sim.js', '06-body.js'].forEach(f => require(src(f)));
const I = globalThis.IDOL;
const BN = I.BN, B = I.BAL;

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; return; }
  failed++;
  console.error('FAIL: ' + msg);
}
function near(a, b, rel, msg) {
  const d = Math.abs(a - b), sc = Math.max(Math.abs(a), Math.abs(b), 1e-300);
  ok(d <= rel * sc, `${msg} (got ${a}, want ${b})`);
}
function section(name) { console.log('- ' + name); }
function eq(a, b, msg) { ok(a === b, `${msg} (got ${a}, want ${b})`); }
function r2(x) { return Math.round(x * 100) / 100; }

const NP = B.PARTS.length;
function fresh() { return I.newState(0); }
/* collect events of one kind while fn runs */
function events(evt, fn) {
  const got = [];
  const off = I.on(evt, d => got.push(d));
  try { fn(); } finally { off(); }
  return got;
}
function act(s, a) { return I.act(s, a); }
/* a state with n parts already built and blueprints to spare */
function built(n) {
  const s = fresh();
  s.res.blueprints = BN.from(1e12);
  for (let k = 0; k < n; k++) ok(act(s, { k: 'build' }), 'build part ' + k);
  s.res.blueprints = BN.ZERO;
  s.warp.best = B.WARP_MAX;                 // the notch toasts have been told: tests that count toasts see only their own (the notch tests reset this)
  return s;
}

/* ====================================================================== */
section('API surface');
['partCost', 'nextPart', 'steamCap', 'steamRate', 'warpDrain', 'warpSustain', 'warpSecs', 'warpLocked', 'warpCover', 'warpBurn', 'chamberCost', 'mindAvail', 'reachStage', 'journeySlots', 'vertebrae'].forEach(k =>
  ok(typeof I.body[k] === 'function', 'I.body.' + k + ' exported'));
['build', 'chamber', 'warp', 'mind'].forEach(k => {
  ok(typeof I.actions[k] === 'function', 'action ' + k);
  ok(typeof I.costs[k] === 'function', 'cost ' + k);
  ok(typeof I.cans[k] === 'function', 'can ' + k);
  ok(typeof I.infos[k] === 'function', 'info ' + k);
});
ok(I.hooks.step.length >= 1, 'a step hook is registered');

/* ====================================================================== */
section('part build order and costs');
{
  const s = fresh();
  ok(I.body.nextPart(s) === B.PARTS[0] && B.PARTS[0].id === 'heart', 'first part is the Heart');
  for (let i = 0; i < NP; i++) ok(I.body.partCost(i).eq(B.PARTS[i].cost), 'partCost(' + i + ') matches the manifest');
  ok(I.body.partCost(99).isZero(), 'partCost of a missing part is zero');

  ok(!I.can(s, { k: 'build' }), 'cannot build with no Blueprints');
  ok(!act(s, { k: 'build' }) && s.built === 0, 'build refuses and changes nothing');
  let c = I.costOf(s, { k: 'build' });
  ok(c && c.res === 'blueprints' && c.amt.eq(B.PARTS[0].cost), 'costOf build = next part, in Blueprints');
  ok(I.info(s, { k: 'build' }).max === false && I.info(s, { k: 'build' }).locked === null, 'info: buildable, not maxed');

  s.res.blueprints = BN.from(B.PARTS[0].cost - 0.5);
  ok(!I.can(s, { k: 'build' }), 'one short of the cost: cannot build');

  for (let i = 0; i < NP; i++) {
    s.res.blueprints = BN.from(B.PARTS[i].cost + 7);
    const prev = I.body.nextPart(s);
    ok(prev && prev.id === B.PARTS[i].id, 'nextPart is ' + B.PARTS[i].id);
    ok(I.can(s, { k: 'build' }), 'can build ' + B.PARTS[i].id);
    const ev = events('build', () => ok(act(s, { k: 'build' }), 'build ' + B.PARTS[i].id));
    ok(s.built === i + 1, 'built counter after ' + B.PARTS[i].id);
    ok(ev.length === 1 && ev[0].part === B.PARTS[i].id, 'build event carries the part id');
    near(s.res.blueprints.toNumber(), 7, Math.max(1e-9, B.PARTS[i].cost * 1e-14), 'exactly the part cost was paid (' + B.PARTS[i].id + ')');
    ok(s._rev > 0 && s._dm === true, 'I.dirty was called');
  }
  ok(I.body.nextPart(s) === null, 'nextPart is null when complete');
  ok(I.info(s, { k: 'build' }).max === true, 'info: maxed once everything is built');
  ok(I.costOf(s, { k: 'build' }) === null, 'no cost when complete');
  s.res.blueprints = BN.from(1e30);
  ok(!I.can(s, { k: 'build' }) && !act(s, { k: 'build' }) && s.built === NP, 'cannot build past the last part');
  ok(B.PARTS.length === 7 && B.PARTS[5].id === 'spine' && B.PARTS[6].id === 'head', 'order ends spine, head');
}

/* ====================================================================== */
section('train activation after build');
{
  const trained = B.PARTS.filter(p => B.TRAINS[p.id]);
  ok(trained.length === 6, 'six parts have a train');
  const s = fresh();
  s.res.blueprints = BN.from(1e12);
  for (let i = 0; i < NP; i++) {
    const p = B.PARTS[i], tr = B.TRAINS[p.id];
    if (tr) {
      ok(s.trains[p.id][0].lvl === 0, p.id + ': first gear unowned before building');
      ok(!I.sim.trainActive(s, p.id), p.id + ': train inactive before building');
    }
    act(s, { k: 'build' });
    if (tr) {
      ok(s.trains[p.id][0].lvl === 1, p.id + ': first gear granted at level 1');
      ok(s.trains[p.id].slice(1).every(g => g.lvl === 0), p.id + ': only the first gear is granted');
      ok(I.sim.trainActive(s, p.id), p.id + ': train active after building');
      ok(I.sim.rate(s, p.id).gt(0), p.id + ': train has a positive rate');
    } else {
      ok(p.id === 'spine' && !s.trains[p.id], 'spine has no train');
    }
  }
  /* the resource actually accrues through sim.step */
  I.sim.advance(s, 5, 100);
  trained.forEach(p => {
    ok(s.res[p.res].gt(0), p.id + ' accrues ' + p.res + ' through sim.step');
    ok(s.trains[p.id][0].revs.gt(0) && s.trains[p.id][0].phase > 0 || s.trains[p.id][0].revs.gt(1), p.id + ': gear 0 turns');
  });
  ok(s.res.steam.lte(I.body.steamCap(s)), 'steam stayed in the tank while accruing');

  /* a part that is not built accrues nothing */
  const t = fresh();
  t.res.blueprints = BN.from(B.PARTS[0].cost);
  act(t, { k: 'build' });
  I.sim.advance(t, 10, 100);
  ok(t.res.pulse.gt(0), 'heart built: pulse accrues');
  ok(t.res.steam.isZero() && t.res.grip.isZero() && t.res.thought.isZero(), 'unbuilt parts accrue nothing');

  /* an existing level on the first gear is not lowered by build */
  const u = fresh();
  u.trains.heart[0].lvl = 6;
  u.res.blueprints = BN.from(10);
  act(u, { k: 'build' });
  ok(u.trains.heart[0].lvl === 6, 'build does not lower an existing level');

  /* body-train gears are bought with Blueprints once built */
  const v = fresh();
  v.res.blueprints = BN.from(100);
  act(v, { k: 'build' });
  v.res.blueprints = BN.from(1e6);
  ok(I.can(v, { k: 'gear', t: 'heart', i: 0, n: 1 }), 'heart gear 0 buyable after build');
  ok(!I.can(v, { k: 'gear', t: 'lungs', i: 0, n: 1 }), 'lungs gear locked before the Lungs exist');
}

/* ====================================================================== */
section('chamber cost curve and effect on mods');
{
  const s = fresh();
  ok(I.info(s, { k: 'chamber', i: 0 }).locked === 'Requires Heart', 'chambers locked without the Heart: reason names the Heart');
  s.res.pulse = BN.from(1e30);
  ok(!I.can(s, { k: 'chamber', i: 0 }) && !act(s, { k: 'chamber', i: 0 }), 'cannot buy a Chamber before the Heart');
  s.built = 1;
  for (let c = 0; c < B.CHAMBERS.length; c++) {
    const d = B.CHAMBERS[c];
    s.chambers[c] = 0;
    for (let L = 0; L < 6; L++) {
      s.chambers[c] = L;
      near(I.body.chamberCost(s, c).toNumber(), d.base * Math.pow(d.growth, L), 1e-9, `chamber ${c} cost at level ${L}`);
    }
    s.chambers[c] = 0;
  }
  ok(I.body.chamberCost(s, 77).isZero(), 'chamberCost of a missing chamber is zero');

  /* buy chamber 0 three times */
  s.res.pulse = BN.from(0);
  ok(!I.can(s, { k: 'chamber', i: 0 }), 'no Pulse: cannot buy');
  let co = I.costOf(s, { k: 'chamber', i: 0 });
  ok(co.res === 'pulse' && co.amt.eq(B.CHAMBERS[0].base), 'costOf chamber: Pulse, base cost');
  const M0 = I.mods(s);
  ok(M0.tick.eq(1), 'tick mod starts at 1');
  s.res.pulse = BN.from(10 + 100 + 1000 + 5);
  let ev = events('buy', () => ok(act(s, { k: 'chamber', i: 0 }), 'buy chamber level 1'));
  ok(ev.length === 1 && ev[0].k === 'chamber' && ev[0].i === 0, 'buy event for the chamber');
  ok(s.chambers[0] === 1, 'level 1 owned');
  near(s.res.pulse.toNumber(), 1105, 1e-9, 'level 1 paid 10');
  const chE = (i, n) => BN.from(B.CHAMBERS[i].eff[0][1](n));
  ok(I.mods(s).tick.eq(chE(0, 1)), 'one level of Chamber of Ticks multiplies Ticks (cache invalidated by dirty)');
  ok(act(s, { k: 'chamber', i: 0 }), 'buy chamber level 2');
  near(s.res.pulse.toNumber(), 1005, 1e-9, 'level 2 paid 100');
  ok(I.mods(s).tick.eq(chE(0, 2)) && chE(0, 2).gt(chE(0, 1)), 'two levels: a bigger multiplier');
  ok(act(s, { k: 'chamber', i: 0 }), 'buy chamber level 3');
  near(s.res.pulse.toNumber(), 5, 1e-9, 'level 3 paid 1000');
  ok(I.mods(s).tick.eq(chE(0, 3)) && chE(0, 3).gt(chE(0, 2)), 'three levels: bigger still');
  ok(!act(s, { k: 'chamber', i: 0 }) && s.chambers[0] === 3, 'cannot afford level 4');

  /* each chamber maps to its own mod */
  const t = fresh();
  t.built = 1;
  t.res.pulse = BN.from(1e30);
  [0, 1, 2, 3].forEach(i => ok(act(t, { k: 'chamber', i }), 'buy chamber ' + i));
  const M = I.mods(t);
  const c1 = (i) => BN.from(B.CHAMBERS[i].eff[0][1](1));
  ok(M.tick.eq(c1(0)) && M.speed.eq(c1(1)) && M.gain.eq(c1(2)) && M.cogs.eq(c1(3)) && [0, 1, 2, 3].every(i => c1(i).gt(1)), 'chambers: one level each of tick, speed, gain, cogs');
  ok(!I.info(t, { k: 'chamber', i: 0 }).max, 'chambers have no max');
  ok(!I.can(t, { k: 'chamber', i: 9 }) && !act(t, { k: 'chamber', i: 9 }), 'no such chamber');

  /* Dream of Fog seals the Chambers */
  t.dreams.active = 'd4';
  I.dirty(t);
  ok(I.info(t, { k: 'chamber', i: 0 }).locked !== null && !I.can(t, { k: 'chamber', i: 0 }), 'Dream of Fog: chambers sealed, reason given');
  ok(I.mods(t).tick.eq(1), 'Dream of Fog: chamber effects off');
}

/* ====================================================================== */
/* Lungs helpers: a Lungs train breathing at an exact, constant rate (gear 0 alone, its multiplier frozen by a zero
   baseGain), and temporary BAL overrides */
function withBal(patch, fn) {
  const old = {};
  for (const k in patch) { old[k] = B[k]; B[k] = patch[k]; }
  try { return fn(); } finally { for (const k in old) B[k] = old[k]; }
}
function frozenLungs(fn) {
  const g0 = B.TRAINS.lungs[0], bg = g0.baseGain;
  g0.baseGain = 0;
  try { return fn(); } finally { g0.baseGain = bg; }
}
/* set the Lungs (already built) to breathe exactly r Steam per real second (0: not at all) */
function breathe(s, r) {
  s.trains.lungs.forEach((g, k) => { if (k > 0) g.lvl = 0; });
  if (!(r > 0)) { s.trains.lungs[0].lvl = 0; I.dirty(s); return; }
  s.trains.lungs[0].lvl = 1;
  s.trains.lungs[0].mult = BN.ONE;
  I.dirty(s);
  const r1 = I.sim.rate(s, 'lungs').toNumber();
  s.trains.lungs[0].mult = BN.from(r / r1);
  I.dirty(s);
}
/* a main train whose Heart Gear turns at a constant speed (no teeth come in from outer gears), so its revolutions
   measure exactly how much warped time a stretch of steps delivered */
function mainOnly(s) {
  s.pawl = true;
  s.trains.main.forEach((g, k) => { g.lvl = k === 0 ? 1 : 0; });
  I.dirty(s);
  return I.sim.speed(s, 'main', 0).toNumber();
}

section('steam cap');
{
  const s = built(2);
  breathe(s, 0);
  const tank = I.body.steamCap(s);
  ok(tank.eq(B.STEAM_CAP), 'steamCap = STEAM_CAP x M.steamCap (x1) while the Lungs breathe nothing');
  I.sim.addRes(s, 'steam', 1e9);
  ok(s.res.steam.eq(B.STEAM_CAP), 'addRes clamps Steam to the tank');
  ok(s.tot.steam.eq(B.STEAM_CAP), 'only what fit counts toward tot.steam');
  I.sim.addRes(s, 'steam', 5);
  ok(s.res.steam.eq(B.STEAM_CAP) && s.tot.steam.eq(B.STEAM_CAP), 'a full tank takes nothing more');

  /* the step hook clamps a tank that is somehow over-full (e.g. an old save) */
  s.res.steam = BN.from(1e6);
  I.sim.step(s, B.STEP);
  ok(s.res.steam.eq(B.STEAM_CAP), 'step hook clamps an over-full tank');
  const tot0 = s.tot.steam;
  I.sim.addRes(s, 'steam', 1);
  ok(s.tot.steam.eq(tot0), 'an over-full tank never lowers tot.steam');

  /* the cap follows M.steamCap */
  I.mods(s).steamCap = 3;
  s.res.steam = BN.ZERO;
  ok(I.body.steamCap(s).eq(B.STEAM_CAP * 3), 'steamCap follows M.steamCap');
  I.sim.addRes(s, 'steam', 1e9);
  ok(s.res.steam.eq(B.STEAM_CAP * 3), 'addRes honours a bigger tank');

  /* the tank holds STEAM_CAP_SECS seconds of breathing, never less than STEAM_CAP */
  frozenLungs(() => {
    const u = built(2);
    const small = B.STEAM_CAP / B.STEAM_CAP_SECS / 2;           // breathing that would fill less than STEAM_CAP
    breathe(u, small);
    near(I.sim.rate(u, 'lungs').toNumber(), small, 1e-9, 'helper: Lungs breathe the pinned rate');
    near(I.body.steamCap(u).toNumber(), B.STEAM_CAP, 1e-9, 'weak Lungs: the tank is the STEAM_CAP floor');
    [10, 1e4, 1e12, 1e40].forEach(r => {
      breathe(u, r);
      near(I.body.steamCap(u).toNumber(), r * B.STEAM_CAP_SECS, 1e-9, 'tank = ' + B.STEAM_CAP_SECS + ' s of breathing at ' + r + '/s');
      near(I.body.steamRate(u).toNumber(), r, 1e-9, 'steamRate = the Lungs rate (' + r + '/s)');
    });
    I.mods(u).steamCap = 2;
    near(I.body.steamCap(u).toNumber(), 2e40 * B.STEAM_CAP_SECS, 1e-9, 'M.steamCap multiplies the scaled tank too');
    I.dirty(u);
    withBal({ STEAM_CAP_SECS: 0 }, () => { I.dirty(u); ok(I.body.steamCap(u).eq(B.STEAM_CAP), 'STEAM_CAP_SECS 0: fixed tank'); });
    I.dirty(u);
    /* the tank grows when the Lungs do: a purchase (I.dirty) refreshes it at once */
    breathe(u, 100);
    const c1 = I.body.steamCap(u);
    breathe(u, 1000);
    ok(I.body.steamCap(u).gt(c1.mul(9)), 'a stronger Lungs train enlarges the tank at once');
    /* no Lungs: the STEAM_CAP floor, and steamRate 0 even with a Lungs gear level left over */
    const v = fresh();
    v.trains.lungs[0].lvl = 5;
    ok(I.body.steamCap(v).eq(B.STEAM_CAP) && I.body.steamRate(v).isZero(), 'no Lungs built: STEAM_CAP tank, no breathing');
  });

  /* the Lungs fill the tank over time and stop at the brim */
  frozenLungs(() => {
    const t = built(2);
    breathe(t, 3);
    I.sim.advance(t, B.STEAM_CAP_SECS * 1.5, 3000);
    near(t.res.steam.toNumber(), I.body.steamCap(t).toNumber(), 1e-9, 'pinned Lungs fill the tank to the brim and stop');
    near(t.tot.steam.toNumber(), I.body.steamCap(t).toNumber(), 1e-9, 'tot.steam counts only what fit');
  });
  const t2 = built(2);
  I.sim.advance(t2, 5000, 5000);
  ok(t2.res.steam.lte(I.body.steamCap(t2)) && t2.res.steam.gte(I.body.steamCap(t2).mul(0.99)), 'real Lungs fill the (growing) tank to the brim');
}

/* ====================================================================== */
section('time warp: switching on');
{
  const s = fresh();
  ok(I.info(s, { k: 'warp', on: true }).locked === 'Requires Lungs', 'locked reason: Requires Lungs');
  ok(!I.can(s, { k: 'warp', on: true }) && !act(s, { k: 'warp', on: true }) && !s.warp.on, 'cannot warp without the Lungs');
  ok(!act(s, { k: 'warp' }) && !s.warp.on, 'toggle also refused without the Lungs');

  const t = built(2);
  t.trains.lungs[0].lvl = 0;                                   // isolate drain from production
  ok(t.res.steam.isZero(), 'no Steam yet');
  ok(!I.can(t, { k: 'warp', on: true }) && I.info(t, { k: 'warp', on: true }).locked !== null, 'cannot warp with zero Steam, reason given');
  ok(!act(t, { k: 'warp', on: true }) && !t.warp.on, 'refused with zero Steam');

  t.res.steam = BN.from(50);
  ok(I.can(t, { k: 'warp', on: true }), 'can warp with Lungs and Steam');
  ok(act(t, { k: 'warp', on: true }) && t.warp.on, 'warp on');
  ok(act(t, { k: 'warp', on: false }) && !t.warp.on, 'warp off');
  ok(act(t, { k: 'warp' }) && t.warp.on, 'bare warp toggles on');
  ok(act(t, { k: 'warp' }) && !t.warp.on, 'bare warp toggles off');

  /* factor handling */
  ok(act(t, { k: 'warp', on: true, factor: 5 }) && t.warp.factor === 5 && t.warp.on, 'set factor and on together');
  ok(act(t, { k: 'warp', factor: 7 }) && t.warp.factor === 7 && t.warp.on, '{factor} alone retunes without toggling');
  ok(act(t, { k: 'warp', factor: 999 }) && t.warp.factor === B.WARP_MAX, 'factor clamped to WARP_MAX');
  ok(act(t, { k: 'warp', factor: -3 }) && t.warp.factor === B.WARP_MIN, 'factor clamped to WARP_MIN');
  ok(act(t, { k: 'warp', factor: 4.6 }) && t.warp.factor === 5, 'factor rounded to an integer');
  ok(act(t, { k: 'warp', factor: NaN }) && t.warp.factor === 5, 'NaN factor leaves the factor alone');
  ok(act(t, { k: 'warp', on: false }) && !t.warp.on, 'switching off is always allowed');
  t.res.steam = BN.ZERO;
  ok(act(t, { k: 'warp', on: false }) || !t.warp.on, 'off stays off with no Steam');
  ok(act(t, { k: 'warp', factor: 3 }) && t.warp.factor === 3 && !t.warp.on, 'factor can be set while off and dry');
  ok(I.costOf(t, { k: 'warp', on: true }) === null, 'warp has no up-front cost');

  /* the Dream of Stillness forbids warp */
  const u = built(2);
  u.res.steam = BN.from(100);
  u.dreams.active = 'd7';
  I.dirty(u);
  ok(!I.can(u, { k: 'warp', on: true }) && !act(u, { k: 'warp', on: true }) && !u.warp.on, 'noWarp: cannot switch on');
  ok(typeof I.info(u, { k: 'warp', on: true }).locked === 'string', 'noWarp: reason given');
}

/* ====================================================================== */
section('time warp: effect, drain and auto-off');
{
  /* warp multiplies the main train but not the Lungs */
  const s = built(2);
  s.pawl = true;
  s.res.steam = BN.from(500);
  const r1 = I.sim.rate(s, 'main');
  const l1 = I.sim.rate(s, 'lungs');
  act(s, { k: 'warp', on: true, factor: 4 });
  near(I.sim.rate(s, 'main').div(r1).toNumber(), 4, 1e-9, 'main rate x factor while warping');
  near(I.sim.rate(s, 'lungs').div(l1).toNumber(), 1, 1e-9, 'Lungs ignore warp');

  /* the burn at every factor: WARP_DRAIN * WARP_DRAIN_GROWTH^(factor - WARP_MIN) per real second */
  for (let f = B.WARP_MIN; f <= B.WARP_MAX; f++) {
    near(I.body.warpDrain(f), B.WARP_DRAIN * Math.pow(B.WARP_DRAIN_GROWTH, f - B.WARP_MIN), 1e-12, 'warpDrain(' + f + ')');
    if (f > B.WARP_MIN) ok(I.body.warpDrain(f) > I.body.warpDrain(f - 1), 'each factor burns more than the last (' + f + ')');
  }
  ok(I.body.warpDrain(500) === I.body.warpDrain(B.WARP_MAX) && I.body.warpDrain(-4) === I.body.warpDrain(B.WARP_MIN), 'warpDrain clamps the factor');
  ok(I.body.warpDrain(4.6) === I.body.warpDrain(5), 'warpDrain rounds the factor');
  withBal({ WARP_DRAIN: 3, WARP_DRAIN_GROWTH: 4 }, () => {
    ok(I.body.warpDrain(2) === 3 && I.body.warpDrain(5) === 3 * 64, 'warpDrain reads WARP_DRAIN and WARP_DRAIN_GROWTH live');
  });

  /* drain at every factor, through sim.step, with no breathing: one 1 s step burns exactly one second's worth
     (a huge STEAM_CAP floor so the tank holds any factor's burn whatever the constants) */
  withBal({ STEAM_CAP: 1e60 }, () => {
    for (let f = B.WARP_MIN; f <= B.WARP_MAX; f++) {
      const u = built(2);
      breathe(u, 0);
      const s0 = I.body.warpDrain(f) * 64;                      // a power-of-two multiple keeps the subtraction exact
      u.res.steam = BN.from(s0);
      act(u, { k: 'warp', on: true, factor: f });
      I.sim.step(u, 1);
      near(s0 - u.res.steam.toNumber(), I.body.warpDrain(f), 1e-9, 'one second at x' + f + ' burns warpDrain(' + f + ')');
      ok(u.warp.on, 'still warping at x' + f + ' with Steam left');
    }
  });

  withBal({ STEAM_CAP: 1e60 }, () => {
    /* drain over 10 real seconds in small steps */
    const t = built(2);
    breathe(t, 0);
    const s0 = I.body.warpDrain(3) * 16;
    t.res.steam = BN.from(s0);
    act(t, { k: 'warp', on: true, factor: 3 });
    const steps = Math.round(10 / B.STEP);
    for (let k = 0; k < steps; k++) I.sim.step(t, B.STEP);
    near(s0 - t.res.steam.toNumber(), 10 * I.body.warpDrain(3), 1e-9, 'drain over 10 real seconds = secs x warpDrain(factor)');
    ok(t.warp.on, 'still warping with Steam left');

    /* drain follows dt, not the step count */
    const u = built(2);
    breathe(u, 0);
    u.res.steam = BN.from(s0);
    act(u, { k: 'warp', on: true, factor: 3 });
    I.sim.step(u, 2);
    near(s0 - u.res.steam.toNumber(), 2 * I.body.warpDrain(3), 1e-9, 'one 2 s step drains 2 s worth');
    near(I.body.warpSecs(u), u.res.steam.toNumber() / I.body.warpDrain(3), 1e-9, 'warpSecs = Steam / drain with no breathing');
  });

  /* running dry switches warp off, zeroes Steam and toasts once */
  const v = built(2);
  breathe(v, 0);
  v.res.steam = BN.from(3);
  act(v, { k: 'warp', on: true, factor: 10 });
  const toasts = events('toast', () => {
    for (let k = 0; k < 200; k++) I.sim.step(v, B.STEP);
  });
  ok(!v.warp.on, 'warp switched itself off when the Steam ran out');
  ok(v.res.steam.isZero(), 'Steam is exactly zero after running dry');
  ok(toasts.length === 1 && typeof toasts[0].msg === 'string' && toasts[0].msg.length > 0, 'one toast on running dry');
  ok(I.can(v, { k: 'warp', on: true }) === false, 'cannot re-enable with an empty tank');
  const idleSteps = events('toast', () => I.sim.step(v, B.STEP));
  ok(idleSteps.length === 0, 'no repeated toasts once off');

  /* no toast during offline catch-up, but the same auto-off */
  const w = built(2);
  breathe(w, 0);
  w.res.steam = BN.from(1);
  act(w, { k: 'warp', on: true, factor: 10 });
  w._offline = true;
  const off = events('toast', () => I.sim.step(w, 1));
  ok(!w.warp.on && off.length === 0, 'offline: warp switches off silently');

  /* warp cannot outlive the Lungs, nor survive a Dream of Stillness */
  const y = built(2);
  y.res.steam = BN.from(100);
  act(y, { k: 'warp', on: true });
  y.built = 1;                                                  // Lungs gone (e.g. Awaken)
  I.dirty(y);
  mainOnly(y);
  const yRef = I.util.clone(y); yRef.warp.on = false; I.dirty(yRef);
  I.sim.step(y, B.STEP); I.sim.step(yRef, B.STEP);
  ok(!y.warp.on, 'warp off when the Lungs are no longer built');
  near(y.trains.main[0].revs.toNumber(), yRef.trains.main[0].revs.toNumber(), 1e-12, 'and that step was not warped');
  const z = built(2);
  z.res.steam = BN.from(100);
  act(z, { k: 'warp', on: true });
  z.dreams.active = 'd7';
  I.dirty(z);
  I.sim.step(z, B.STEP);
  ok(!z.warp.on, 'warp off when a Dream forbids it');
  ok(z.res.steam.gt(90), 'forbidden warp does not burn Steam');

  /* a corrupt factor from an old save is repaired */
  withBal({ STEAM_CAP: 1e60 }, () => {
    const q = built(2);
    breathe(q, 0);
    const s0 = I.body.warpDrain(B.WARP_MAX) * 64;
    q.res.steam = BN.from(s0);
    q.warp.on = true;
    q.warp.factor = 1e9;
    I.sim.step(q, 1);
    ok(q.warp.factor === B.WARP_MAX, 'step hook clamps a corrupt factor');
    near(s0 - q.res.steam.toNumber(), I.body.warpDrain(B.WARP_MAX), 1e-9, 'drained at the clamped factor');
  });
}

/* ====================================================================== */
section('time warp: breathing, sustain and bursts');
frozenLungs(() => {
  /* warpSustain: the highest factor whose burn the breathing covers, 1 when none */
  const s = built(2);
  breathe(s, 0);
  ok(I.body.warpSustain(s) === 1, 'no breathing: sustains nothing (1)');
  ok(I.body.warpSustain(fresh()) === 1, 'no Lungs: sustains nothing (1)');
  for (let f = B.WARP_MIN; f <= B.WARP_MAX; f++) {
    const d = I.body.warpDrain(f);
    breathe(s, d * 1.001);
    ok(I.body.warpSustain(s) === f, 'breathing just over warpDrain(' + f + ') sustains x' + f);
    breathe(s, d * 0.999);
    ok(I.body.warpSustain(s) === f - 1 || (f === B.WARP_MIN && I.body.warpSustain(s) === 1), 'just under warpDrain(' + f + ') sustains one less');
  }
  breathe(s, I.body.warpDrain(B.WARP_MAX) * 1e30);
  ok(I.body.warpSustain(s) === B.WARP_MAX, 'sustain tops out at WARP_MAX');
  I.mods(s).steamCap = 0.001;
  ok(I.body.warpSustain(s) === B.WARP_MAX, 'sustain depends on breathing, not on the tank');
  I.dirty(s);

  /* warpSecs nets the breathing out of the burn */
  const u = built(2);
  breathe(u, 4);
  u.res.steam = BN.from(300);
  act(u, { k: 'warp', on: true, factor: 3 });
  near(I.body.warpSecs(u), 300 / (I.body.warpDrain(3) - 4), 1e-9, 'warpSecs = Steam / (drain - breathing)');
  breathe(u, I.body.warpDrain(3));
  ok(I.body.warpSecs(u) === Infinity, 'breathing equal to the burn: Infinity');
  breathe(u, I.body.warpDrain(3) * 5);
  ok(I.body.warpSecs(u) === Infinity, 'breathing above the burn: Infinity');
  act(u, { k: 'warp', factor: 4 });
  ok(isFinite(I.body.warpSecs(u)), 'a factor above the sustained one has a finite tank time');

  /* the net drain through sim.step matches: 10 s at x3 while breathing half its burn */
  const n = built(2);
  const r0 = I.body.warpDrain(3), rb = r0 / 2;
  breathe(n, rb);
  const n0 = (r0 - rb) * 16;
  n.res.steam = BN.from(n0);
  act(n, { k: 'warp', on: true, factor: 3 });
  for (let k = 0; k < Math.round(10 / B.STEP); k++) I.sim.step(n, B.STEP);
  near(n0 - n.res.steam.toNumber(), 10 * (r0 - rb), 1e-6, 'net drain = (burn - breathing) x secs');

  /* sustained warp never switches off: small steps, the bot's 1 s steps and offline-sized steps */
  [B.STEP, 1, 24, 36, 60].forEach(dt => {
    [1, 1.5].forEach(over => {
      const v = built(2);
      breathe(v, I.body.warpDrain(4) * over);
      v.res.steam = BN.from(1);
      act(v, { k: 'warp', on: true, factor: 4 });
      const secs = dt < 1 ? 600 : 7200;
      let offAt = -1;
      const toasts = events('toast', () => {
        for (let k = 0; k < Math.round(secs / dt); k++) { I.sim.step(v, dt); if (!v.warp.on && offAt < 0) offAt = k; }
      });
      ok(v.warp.on && offAt < 0 && toasts.length === 0, 'sustained x4 (breathing ' + over + 'x the burn) stays on for ' + secs + ' s in ' + dt + ' s steps');
      const net = (over - 1) * I.body.warpDrain(4) * secs;
      if (net > I.body.steamCap(v).toNumber()) near(v.res.steam.toNumber(), I.body.steamCap(v).toNumber(), 1e-6, '... and its tank fills to the brim (' + dt + ' s steps)');
      else near(v.res.steam.toNumber(), 1 + net, 1e-6, '... and its tank gains the net breathing (' + dt + ' s steps)');
    });
  });

  /* a full tank at sustained warp: a long step keeps it full (breathing pays the burn before the tank clamps) */
  [1, 36, 60, 300].forEach(dt => {
    const v = built(2);
    breathe(v, I.body.warpDrain(3));
    v.res.steam = I.body.steamCap(v);
    act(v, { k: 'warp', on: true, factor: 3 });
    I.sim.step(v, dt);
    near(v.res.steam.toNumber(), I.body.steamCap(v).toNumber(), 1e-9, 'breathing = burn on a full tank: still full after one ' + dt + ' s step');
    /* min(cap, s0 + (r - d) * T) from a part-full tank, breathing above the burn */
    const x = built(2);
    breathe(x, I.body.warpDrain(3) * 1.2);
    const cap = I.body.steamCap(x).toNumber(), s0 = cap * 0.9;
    x.res.steam = BN.from(s0);
    act(x, { k: 'warp', on: true, factor: 3 });
    I.sim.step(x, dt);
    near(x.res.steam.toNumber(), Math.min(cap, s0 + 0.2 * I.body.warpDrain(3) * dt), 1e-9, 'one ' + dt + ' s step: Steam = min(cap, s0 + (r - d) T)');
  });

  /* a burst above the sustained factor drains the tank, then switches off; the warped time is what the tank paid for */
  [B.STEP, 1, 36].forEach(dt => {
    const v = built(2);
    breathe(v, I.body.warpDrain(3) * 1.01);                       // sustains x3
    const sp = mainOnly(v);
    v.res.steam = I.body.steamCap(v);
    act(v, { k: 'warp', on: true, factor: 6 });
    const tw = I.body.warpSecs(v);
    ok(isFinite(tw) && tw > 0, 'x6 above the sustained x3 runs on the tank (' + Math.round(tw) + ' s)');
    const revs0 = v.trains.main[0].revs.toNumber();
    const T = Math.ceil(tw / dt) * dt + 5 * dt;
    let offT = -1;
    const toasts = events('toast', () => {
      for (let k = 0; k < Math.round(T / dt); k++) { I.sim.step(v, dt); if (!v.warp.on && offT < 0) offT = (k + 1) * dt; }
    });
    ok(!v.warp.on && v.res.steam.lt(I.body.steamCap(v)), 'the burst switched itself off (' + dt + ' s steps)');
    ok(offT > 0 && offT <= tw + dt + 1e-6 && offT >= tw - dt - 1e-6, 'it ran dry when warpSecs said (' + r2(offT) + ' vs ' + r2(tw) + ' s, ' + dt + ' s steps)');
    ok(toasts.length === 1, 'one toast for the burst (' + dt + ' s steps)');
    near((v.trains.main[0].revs.toNumber() - revs0) / sp, T + 5 * tw, 2e-3, 'warped time = (6 - 1) x the tank time (' + dt + ' s steps)');
    /* back to the sustained factor once it is off: the warp holds; with warp off the tank refills in STEAM_CAP_SECS */
    ok(act(v, { k: 'warp', on: true, factor: 3 }), 'x3 can be switched back on (' + dt + ' s steps)');
    I.sim.advance(v, 300, 300);
    ok(v.warp.on, 'dropped back to the sustained x3: it holds (' + dt + ' s steps)');
    act(v, { k: 'warp', on: false });
    I.sim.advance(v, B.STEAM_CAP_SECS, 600);
    ok(v.res.steam.gte(I.body.steamCap(v).mul(0.999)), 'warp off: the tank refills within STEAM_CAP_SECS (' + dt + ' s steps)');
  });

  /* an empty tank gives no free warp, even with the switch forced on */
  const e = built(2);
  breathe(e, 0);
  const sp = mainOnly(e);
  e.warp.on = true; e.warp.factor = 10;
  I.sim.step(e, 1);
  near(e.trains.main[0].revs.toNumber(), sp, 1e-9, 'warp forced on with no Steam: the step is not warped');
  ok(!e.warp.on, 'and warp switches off');

  /* a tank that holds a fraction of one step's burn warps that fraction of the step (no long step is warped whole) */
  const f = built(2);
  breathe(f, 0);
  const spf = mainOnly(f);
  f.res.steam = BN.from(I.body.warpDrain(5) * 0.0123);           // 0.0123 s of x5
  act(f, { k: 'warp', on: true, factor: 5 });
  I.sim.step(f, B.STEP);                                         // too short to split: the warp is scaled by its cover
  near(f.trains.main[0].revs.toNumber() / spf, B.STEP + 4 * 0.0123, 1e-6, 'a step the tank half-pays is warped for the paid part');
  ok(!f.warp.on && f.res.steam.isZero(), 'and then warp is off and the tank empty');
});

/* ====================================================================== */
section('time warp: offline catch-up');
frozenLungs(() => {
  /* offline catch-up is sim.advance in at most OFFLINE_STEPS steps, with s._offline set */
  const H = 8 * 3600;
  function offline(s) { s._offline = true; try { I.sim.advance(s, H, B.OFFLINE_STEPS); } finally { delete s._offline; } }

  /* sustained warp stays on through 8 hours away and multiplies all of it */
  const s = built(2);
  breathe(s, I.body.warpDrain(5) * 1.1);
  const sp = mainOnly(s);
  s.res.steam = BN.from(10);
  act(s, { k: 'warp', on: true, factor: 5 });
  const t1 = events('toast', () => offline(s));
  ok(s.warp.on && t1.length === 0, 'sustained x5: still on after 8 h offline, no toast');
  near(s.trains.main[0].revs.toNumber() / sp, 5 * H, 1e-6, 'sustained x5: 8 h away count as 40 h');
  near(s.res.steam.toNumber(), I.body.steamCap(s).toNumber(), 1e-6, 'and the tank is full on return');

  /* a burst left on goes off silently when the tank is dry and the rest of the time is unwarped; the tank refills */
  const b = built(2);
  breathe(b, I.body.warpDrain(5) * 1.1);
  const spb = mainOnly(b);
  b.res.steam = I.body.steamCap(b);
  act(b, { k: 'warp', on: true, factor: 8 });
  const tw = I.body.warpSecs(b);
  const t2 = events('toast', () => offline(b));
  ok(!b.warp.on && t2.length === 0, 'burst x8 offline: switched off silently');
  near(b.trains.main[0].revs.toNumber() / spb, H + 7 * tw, 1e-3, 'burst x8 offline: only the tank time is warped');
  near(b.res.steam.toNumber(), I.body.steamCap(b).toNumber(), 1e-6, 'burst x8 offline: the tank refilled while away');

  /* the same through the real entry point, I.save.offline (10-save.js) */
  require(src('10-save.js'));
  const o = built(2);
  breathe(o, I.body.warpDrain(4) * 1.1);
  const spo = mainOnly(o);
  o.res.steam = BN.from(10);
  act(o, { k: 'warp', on: true, factor: 4 });
  const T0 = 1.7e12;
  o.time.lastSeen = T0;
  const away = 3 * 3600;
  const sum = I.save.offline(o, T0 + away * 1000);
  ok(sum && sum.secs === away && o.warp.on, 'I.save.offline: sustained x4 is still on after 3 h away');
  near(o.trains.main[0].revs.toNumber() / spo, 4 * away, 1e-6, 'I.save.offline: 3 h away at sustained x4 count as 12 h');
  ok(!('_offline' in o), 'I.save.offline: _offline cleared');

  /* warp off while away: the tank simply fills */
  const c = built(2);
  breathe(c, 2);
  offline(c);
  near(c.res.steam.toNumber(), I.body.steamCap(c).toNumber(), 1e-9, 'warp off: the tank fills while away');
});

/* ====================================================================== */
section('mind prerequisites');
{
  const s = fresh();
  s.res.thought = BN.from(1e30);
  ok(!I.body.mindAvail(s, 'm1'), 'mindAvail false before the Head');
  ok(I.info(s, { k: 'mind', id: 'm1' }).locked === 'Requires Head', 'locked reason without the Head: Requires Head');
  ok(!I.can(s, { k: 'mind', id: 'm1' }) && !act(s, { k: 'mind', id: 'm1' }) && !s.mind.m1, 'cannot buy before the Head');

  s.built = NP;
  ok(I.body.mindAvail(s, 'm1'), 'root node available with the Head');
  ok(!I.body.mindAvail(s, 'm2'), 'm2 needs m1');
  ok(!I.body.mindAvail(s, 'nope'), 'unknown id is not available');
  ok(I.info(s, { k: 'mind', id: 'm2' }).locked === 'Requires Cogito', 'locked reason names the missing node: "Requires Cogito"');
  ok(!I.can(s, { k: 'mind', id: 'm2' }) && !act(s, { k: 'mind', id: 'm2' }), 'cannot buy m2 before m1 despite plenty of Thought');
  ok(I.info(s, { k: 'mind', id: 'm1' }).locked === null && I.info(s, { k: 'mind', id: 'm1' }).n === 1, 'm1 open');
  let co = I.costOf(s, { k: 'mind', id: 'm1' });
  ok(co.res === 'thought' && co.amt.eq(B.MIND[0].cost), 'costOf mind: Thought, node cost');

  /* cost matters */
  s.res.thought = BN.from(B.MIND[0].cost - 1);
  ok(!I.can(s, { k: 'mind', id: 'm1' }) && !act(s, { k: 'mind', id: 'm1' }), 'one short: cannot buy');
  s.res.thought = BN.from(1e50);
  ok(I.mods(s).tick.eq(1), 'no Mind yet: tick x1');
  const ev = events('buy', () => ok(act(s, { k: 'mind', id: 'm1' }), 'buy m1'));
  ok(ev.length === 1 && ev[0].k === 'mind' && ev[0].id === 'm1', 'buy event for the node');
  ok(s.mind.m1 === true && s.res.thought.eq(BN.from(1e50).sub(B.MIND[0].cost)), 'owned and paid');
  ok(I.mods(s).tick.eq(B.MIND.find(m => m.id === 'm1').eff[0][1](1, s)) && I.mods(s).tick.gt(1), 'Cogito multiplies Ticks (needs the Head)');
  ok(I.info(s, { k: 'mind', id: 'm1' }).max === true && !I.can(s, { k: 'mind', id: 'm1' }), 'owned node reads as maxed');
  ok(!act(s, { k: 'mind', id: 'm1' }), 'cannot buy twice');
  ok(I.costOf(s, { k: 'mind', id: 'm1' }) === null, 'no cost once owned');
  ok(I.body.mindAvail(s, 'm2') && I.body.mindAvail(s, 'm3'), 'm2 and m3 open after m1');
  ok(act(s, { k: 'mind', id: 'm2' }) && I.mods(s).thought.eq(3), 'Recall: Thought x3');

  /* multi-parent nodes need every parent */
  ok(!I.body.mindAvail(s, 'm9'), 'm9 needs m5 and m6');
  ok(I.info(s, { k: 'mind', id: 'm9' }).locked === 'Requires Dexterity and Wanderlust', 'multi-req reason lists both');
  ok(act(s, { k: 'mind', id: 'm3' }), 'buy m3');
  ok(act(s, { k: 'mind', id: 'm5' }), 'buy m5');
  ok(!I.body.mindAvail(s, 'm9'), 'm9 still needs m6');
  ok(I.info(s, { k: 'mind', id: 'm9' }).locked === 'Requires Wanderlust', 'reason shrinks to the one missing node');
  ok(act(s, { k: 'mind', id: 'm6' }), 'buy m6');
  ok(I.body.mindAvail(s, 'm9'), 'm9 open once both parents are owned');
  ok(act(s, { k: 'mind', id: 'm9' }), 'buy m9');

  /* the whole tree is reachable in dependency order */
  const t = fresh();
  t.built = NP;
  t.res.thought = BN.from(1e60);
  let progress = true, n = 0;
  while (progress) {
    progress = false;
    B.MIND.forEach(d => { if (!t.mind[d.id] && I.can(t, { k: 'mind', id: d.id })) { act(t, { k: 'mind', id: d.id }); progress = true; n++; } });
  }
  ok(n === B.MIND.length, 'every node can be bought in dependency order (' + n + '/' + B.MIND.length + ')');
  ok(B.MIND.every(d => d.req.every(r => B.MIND.some(m => m.id === r))), 'every req names a real node');

  /* Awaken-style loss of the Head closes the tree again */
  t.built = NP - 1;
  ok(!I.body.mindAvail(t, 'm1') && !I.can(t, { k: 'mind', id: 'm12' }), 'without the Head the tree is closed');
}

/* ====================================================================== */
section('Reach, Journey and Vertebra read-outs');
{
  const s = fresh();
  ok(I.body.reachStage(s) === 0 && I.body.journeySlots(s) === 0 && I.body.vertebrae(s) === 0, 'all zero at the start');

  const r = built(4);
  ok(I.body.reachStage(r) === 0, 'Reach stage 0 with no Reach');
  B.REACH_AT.forEach((at, k) => {
    r.res.reach = BN.pow10(at).sub(1).sub(0.0001);
    ok(I.body.reachStage(r) === k, 'just below threshold ' + k + ' -> stage ' + k);
    r.res.reach = BN.pow10(at).mul(1.001);
    ok(I.body.reachStage(r) === k + 1, 'past threshold ' + k + ' -> stage ' + (k + 1));
  });
  r.res.reach = BN.from('1e300');
  ok(I.body.reachStage(r) === B.REACH_AT.length, 'stage maxes at ' + B.REACH_AT.length);
  const noArm = built(3);
  noArm.res.reach = BN.from('1e300');
  ok(I.body.reachStage(noArm) === 0, 'no stage without the Right Arm');
  /* matches what the derived effects actually grant */
  const m = I.mods(r);
  ok(m.autoTemper === 1 && m.autoRewind === 1 && m.autoWarp === 1 && m.autoOverhaul === 1, 'reach stage 4 = all four auto flags (Temper, Rewind, the Governor, Overhaul)');
  ok(B.REACH_AT.length === 4 && B.REACH_NAMES.join() === 'Auto-Temper,Auto-Rewind,Governor,Auto-Overhaul', 'the four Reach stages, in order');
  r.res.reach = BN.pow10(B.REACH_AT[2]).mul(2); I.dirty(r);
  const m3 = I.mods(r);
  ok(I.body.reachStage(r) === 3 && m3.autoWarp === 1 && m3.autoOverhaul === 0 && m3.autoRewind === 1, 'reach stage 3 = the Governor, not yet Overhaul');
  r.res.reach = BN.from('1e300'); I.dirty(r);
  r.res.reach = BN.pow10(B.REACH_AT[0]).mul(2);
  I.dirty(r);
  const m1 = I.mods(r);
  ok(I.body.reachStage(r) === 1 && m1.autoTemper === 1 && m1.autoRewind === 0, 'reach stage 1 = auto-Temper only');

  const l = built(5);
  ok(I.body.journeySlots(l) === 0, 'no Journeys without Miles');
  let prev = -1;
  B.JOURNEYS.forEach((j, k) => {
    l.res.miles = BN.pow10(j.atE).mul(1.01);
    ok(I.body.journeySlots(l) === k + 1, 'miles at 10^' + j.atE + ' opens journey ' + (k + 1));
    ok(I.body.journeySlots(l) >= prev, 'journey slots never shrink as Miles grow');
    prev = I.body.journeySlots(l);
  });
  l.res.miles = BN.from('1e100');
  ok(I.body.journeySlots(l) === B.JOURNEYS.length, 'all Journeys open with enough Miles');
  const noLegs = built(4);
  noLegs.res.miles = BN.from('1e100');
  ok(I.body.journeySlots(noLegs) === 0, 'no Journey slots without the Legs');

  const v = built(5);
  v.tot.blueprintsAw = BN.pow10(B.VERTEBRAE[B.VERTEBRAE.length - 1].atE);
  ok(I.body.vertebrae(v) === 0, 'no Vertebrae without the Spine');
  v.built = 6;
  const expect = e => B.VERTEBRAE.filter(x => x.atE <= e).length;
  /* Blueprints earned this Awakening: log10(1 + x) against atE; also probe just below / at every threshold */
  const probes = [BN.ZERO, BN.from(1), BN.from(9), BN.from(30), BN.from(1000), BN.pow10(5), BN.pow10(1000)];
  B.VERTEBRAE.forEach(x => { probes.push(BN.pow10(x.atE)); probes.push(BN.pow10(x.atE).sub(1).mul(0.999)); });
  probes.forEach(bp => {
    v.tot.blueprintsAw = bp;
    ok(I.body.vertebrae(v) === expect(bp.l1p()), 'blueprintsAw ' + bp + ' -> ' + expect(bp.l1p()) + ' Vertebrae');
    ok(Math.abs(I.body.spineE(v) - bp.l1p()) < 1e-12, 'spineE is log10(1 + blueprintsAw) at ' + bp);
  });
  B.VERTEBRAE.forEach((x, k) => {
    v.tot.blueprintsAw = BN.pow10(x.atE); ok(I.body.vertebrae(v) >= k + 1, 'Vertebra ' + (k + 1) + ' lights at its atE');
    v.tot.blueprintsAw = BN.pow10(x.atE).sub(1).mul(0.999); ok(I.body.vertebrae(v) <= k, 'Vertebra ' + (k + 1) + ' stays dark just below atE');
  });
  v.tot.blueprintsAw = BN.pow10(B.VERTEBRAE[B.VERTEBRAE.length - 1].atE);
  ok(I.body.vertebrae(v) === B.VERTEBRAE.length, 'all ' + B.VERTEBRAE.length + ' Vertebrae at the top');
}

/* ====================================================================== */
section('integration: a body run');
{
  const s = fresh();
  s.res.blueprints = BN.from(1e12);
  const log = [];
  const off = I.on('build', d => log.push(d.part));
  while (I.can(s, { k: 'build' })) act(s, { k: 'build' });
  off();
  ok(log.join(',') === B.PARTS.map(p => p.id).join(','), 'parts built strictly in manifest order');
  ok(s.built === NP, 'all parts built with enough Blueprints');
  I.sim.advance(s, 120, 2400);
  ok(s.res.pulse.gt(0) && s.res.steam.gt(0) && s.res.grip.gt(0) && s.res.reach.gt(0) && s.res.miles.gt(0) && s.res.thought.gt(0),
    'all six body resources accrue in a complete body');
  ok(s.res.steam.lte(I.body.steamCap(s)), 'Steam within tank');
  /* clone round trip keeps things working */
  const c = I.util.clone(s);
  ok(I.can(c, { k: 'chamber', i: 0 }) === I.can(s, { k: 'chamber', i: 0 }), 'clone behaves the same');
}

/* ====================================================================== */
section('I.econ.effect for Chambers and Mind nodes');
{
  const heart = (n) => { const s = built(n); s.pawl = true; s.trains.main[0].lvl = 5; s.res.pulse = BN.from(1e30); s.res.thought = BN.from(1e30); I.dirty(s); return s; };
  let s = heart(1), e;
  e = I.econ.effect(s, { k: 'chamber', i: 0 });
  ok(e.unit === 'Ticks/s' && Math.abs(e.pct - 2) < 1e-9, 'Chamber of Ticks: +200% Ticks/s ' + JSON.stringify(e));
  e = I.econ.effect(s, { k: 'chamber', i: 1 });
  ok(e.unit === 'Ticks/s' && e.pct > 0.4, 'Chamber of Motion: Ticks/s');
  e = I.econ.effect(s, { k: 'chamber', i: 2 });
  ok(e.unit === 'multiplier gain' && Math.abs(e.pct - 1) < 1e-9, 'Chamber of Memory: +100% multiplier gain, not +0% Ticks/s ' + JSON.stringify(e));
  ok(I.econ.pct(s, { k: 'chamber', i: 2 }) === 0, 'pct still reads 0');
  e = I.econ.effect(s, { k: 'chamber', i: 3 });
  ok(e.unit === 'Cogs per Rewind' && Math.abs(e.pct - 2) < 1e-9, 'Chamber of Brass: +200% Cogs per Rewind ' + JSON.stringify(e));
  s = heart(7); s.mind = { m1: true, m2: true };
  e = I.econ.effect(s, { k: 'mind', id: 'm4' });
  ok(e.unit === 'Blueprints per Overhaul' && Math.abs(e.pct - 4) < 1e-9, 'Insight: +400% Blueprints per Overhaul ' + JSON.stringify(e));
  s.mind = { m1: true, m3: true };
  e = I.econ.effect(s, { k: 'mind', id: 'm5' });
  ok(e.unit === 'Grip/s' && Math.abs(e.pct - 9) < 1e-9, 'Dexterity: Grip/s (and Reach/s) x10 ' + JSON.stringify(e));
  s.mind = { m1: true, m3: true };
  e = I.econ.effect(s, { k: 'mind', id: 'm6' });
  ok(e.unit === 'Miles/s' && Math.abs(e.pct - 9) < 1e-9, 'Wanderlust: Miles/s ' + JSON.stringify(e));
  s.mind = { m1: true };
  e = I.econ.effect(s, { k: 'mind', id: 'm2' });
  ok(e.unit === 'Thought/s' && Math.abs(e.pct - 2) < 1e-9, 'Recall: Thought/s ' + JSON.stringify(e));
  s.mind = { m1: true, m2: true, m4: true };
  e = I.econ.effect(s, { k: 'mind', id: 'm8' });
  ok(e.unit === 'Pulse/s' && Math.abs(e.pct - 9) < 1e-9, 'Heartbeat: Pulse/s ' + JSON.stringify(e));
  s.mind = { m1: true, m2: true, m4: true };
  e = I.econ.effect(s, { k: 'mind', id: 'm7' });
  ok(e.unit === 'Steam/s' && Math.abs(e.pct - 9) < 1e-9, 'Breath: Steam/s ' + JSON.stringify(e));
  s.mind = { m1: true };
  e = I.econ.effect(s, { k: 'mind', id: 'm1' });
  ok(e.pct === 0 && e.unit === 'Ticks/s', 'an owned node: nothing to preview');
}

section('Body blurbs and text');
{
  const blurb = id => B.PARTS.find(p => p.id === id).blurb;
  ok(blurb('heart') === 'Four Chambers, each a lasting multiplier.', 'Heart blurb');
  ok(blurb('larm') === 'A steadier Grip works the auto-buyers faster and bites more cascade teeth.', 'Left Arm blurb');
  ok(blurb('rarm') === 'Reach far enough and it Tempers, Rewinds and Overhauls for you, and draws more Blueprints.', 'Right Arm blurb');
  ok(blurb('legs') === 'Walk the Miles to six Journeys; every Mile adds momentum to the gears.', 'Legs blurb');
  const vd = n => B.VERTEBRAE.find(v => v.eff[0][0] === n).desc;
  ok(vd('autoGears') === 'Every gear auto-buyer is installed' && vd('autoGlobals') === 'Every global auto-buyer is installed', 'Vertebrae 4 and 12: no "for good"');
  ok(B.MIND.find(m => m.id === 'm5').desc === 'Grip and Reach ×10', 'Dexterity desc stays');
}

section('Release fix: a Mind node you cannot afford keeps your Thought in the preview (Obsession)');
{
  const s = I.newState(0); s.pawl = true; s.built = B.PARTS.length; s.trains.main[0].lvl = 6;
  B.MIND.forEach(d => { if (d.id !== 'm10') s.mind[d.id] = true; });
  const d = B.MIND.find(x => x.id === 'm10');
  s.res.thought = BN.from(d.cost).div(1e9); I.dirty(s);
  const e = I.econ.effect(s, { k: 'mind', id: 'm10' });
  ok(!I.can(s, { k: 'mind', id: 'm10' }) && e.unit !== 'Ticks/s' && e.pct > 0, 'unaffordable ' + d.name + ' with Obsession owned: its own unit, not a noise Ticks/s figure ' + JSON.stringify(e));
}

/* ====================================================================== */
section('Governor: the fourth Reach stage holds time warp at what the Lungs sustain');
{
  const drain = f => I.body.warpDrain(f);
  /* a state with the Right Arm built, the Governor's Reach in hand, and Lungs breathing `rate` Steam/s */
  const gov = (rate, o) => {
    o = o || {};
    const s = built(4);
    s.res.reach = BN.pow10(B.REACH_AT[2]).mul(2);
    breathe(s, rate);
    s.res.steam = BN.from(o.steam === undefined ? 1e12 : o.steam);
    if (o.best !== undefined) s.warp.best = o.best;
    I.dirty(s);
    return s;
  };
  const step = (s, n, dt) => { for (let k = 0; k < n; k++) I.sim.step(s, dt || B.STEP); };

  // raise: off -> the sustained notch, on
  let s = gov(drain(3) * 1.5);
  ok(I.mods(s).autoWarp === 1 && I.body.warpSustain(s) === 3 && !s.warp.on, 'set-up: Governor granted, Lungs sustain x3, warp off');
  step(s, 2);
  ok(s.warp.on && s.warp.factor === 3, 'the Governor switches warp on at the sustained x3');
  ok(I.body.governor(s).holding && I.body.governor(s).sus === 3 && I.body.governor(s).active && I.body.governor(s).granted, 'governor(): holding at x3');
  // the Lungs grow: it follows, one jump to the new notch
  breathe(s, drain(5) * 1.2); step(s, 2);
  ok(s.warp.on && s.warp.factor === 5, 'the Lungs now sustain x5: warp follows to x5');
  // below the notch (the player set x2 earlier, or an old save): raised
  s.warp.factor = 2; I.dirty(s); step(s, 2);
  eq(s.warp.factor, 5, 'warp below the sustained notch is set to it');
  // a burst above is left alone while the tank lasts
  s.warp.factor = 6; s.res.steam = I.body.steamCap(s); I.dirty(s); step(s, 4);
  ok(s.warp.on && s.warp.factor === 6, 'a burst (x6 over x5) is left alone while the tank pays for it');
  // never above sustainable on its own
  breathe(s, drain(5) * 1.2); s.warp.on = false; s.warp.factor = 2; I.dirty(s); step(s, 2);
  eq(s.warp.factor, 5, 'the Governor never raises warp past what the Lungs sustain');
  // dry tank: the burst falls back to the sustained factor, warp stays on, with the toast
  s = gov(drain(3) * 1.5, { steam: 5 });
  step(s, 2);
  act(s, { k: 'warp', on: true, factor: 7 });
  s.res.steam = BN.from(drain(7) * 0.3);
  let toasts = events('toast', () => { step(s, 40); });
  ok(s.warp.on && s.warp.factor === 3, 'a dry tank drops the burst to the sustained x3 and warp stays on');
  ok(toasts.length === 1 && toasts[0].msg === 'Steam ran low. Warp is back to ×3.', 'one toast: "' + (toasts[0] && toasts[0].msg) + '"');
  toasts = events('toast', () => { step(s, 4000); });
  ok(s.warp.on && s.warp.factor === 3 && toasts.length === 0, 'sustained x3 keeps running with an empty tank and no further toast');
  // without the Governor the same dry tank switches warp off
  const nog = built(4); nog.res.reach = BN.ZERO; breathe(nog, drain(3) * 1.5); nog.res.steam = BN.from(drain(7) * 0.3); I.dirty(nog);
  act(nog, { k: 'warp', on: true, factor: 7 });
  toasts = events('toast', () => { step(nog, 40); });
  ok(!nog.warp.on && toasts.length === 1 && /run dry/.test(toasts[0].msg), 'no Governor: the dry tank switches warp off, as before');
  ok(I.mods(nog).autoWarp === 0, 'no Reach: no Governor');
  step(nog, 4); ok(!nog.warp.on, 'no Governor: warp stays where the player left it');

  // the Lungs shrink while the Governor holds the old notch: that notch is now a burst, the tank pays for it, and a dry tank falls back to the new sustained factor
  s = gov(drain(5) * 1.2); step(s, 2);
  ok(s.warp.on && s.warp.factor === 5, 'set-up: held at x5');
  breathe(s, drain(3) * 1.5); s.res.steam = BN.from(1e6); I.dirty(s);
  ok(I.body.warpSustain(s) === 3, 'the Lungs now sustain only x3');
  toasts = events('toast', () => { step(s, 2); });
  ok(s.warp.on && s.warp.factor === 3, 'x5 is a burst now: the tank runs out within moments and the Governor falls back to the new sustained x3 (warp stays on)');
  ok(toasts.length === 1 && toasts[0].msg === 'Steam ran low. Warp is back to ×3.', 'with the one "Steam ran low" toast');
  ok(I.body.governor(s).holding && I.body.governor(s).sus === 3, 'and it is holding x3');

  // the Governor does nothing it should not
  s = gov(drain(3) * 1.5, { best: 3 }); s.auto.warp.on = false; I.dirty(s); step(s, 2);
  ok(!s.warp.on, 'the Governor switch off: warp is the player\'s');
  eq(I.body.governor(s).active, false, 'governor(): inactive when switched off');
  s = gov(drain(3) * 1.5); s.dreams.active = 'd3'; I.dirty(s);
  eq(I.mods(s).autoWarp, 0, 'noAuto (the Dream of One Hand) zeroes the Governor flag');
  step(s, 2); ok(!s.warp.on, 'under noAuto the Governor does nothing');
  s = gov(drain(3) * 1.5); s.journeys.active = 'j6'; I.dirty(s); step(s, 2);
  ok(I.mods(s).autoWarp === 0 && !s.warp.on, 'Barehanded (no auto-buyers) switches the Governor off too');
  s = gov(drain(3) * 1.5); s.dreams.active = 'd7'; I.dirty(s); step(s, 2);
  ok(!s.warp.on && !I.body.governor(s).active && I.body.warpChip(s) === null, 'under noWarp (Stillness): no Governor, no chip');
  s = gov(drain(2) * 0.5); step(s, 2);
  ok(!s.warp.on && I.body.warpSustain(s) === 1 && !I.body.governor(s).holding, 'Lungs that sustain nothing: nothing to hold');
  ok(act(s, { k: 'warp', on: true, factor: 4 }) && act(s, { k: 'warp', on: false }), 'and the warp controls stay free');
  s = built(1); s.res.reach = BN.pow10(B.REACH_AT[2]).mul(2); I.dirty(s); step(s, 2);
  ok(!s.warp.on && !I.body.governor(s).active, 'no Lungs, no Governor');

  // the warp action while the Governor holds
  s = gov(drain(4) * 1.5); step(s, 2);
  ok(s.warp.on && s.warp.factor === 4, 'set-up: held at x4');
  ok(!act(s, { k: 'warp', on: false }) && s.warp.on, 'refused: switching warp off');
  ok(!I.can(s, { k: 'warp', on: false }) && I.info(s, { k: 'warp', on: false }).locked === 'The Governor holds warp. Switch it off first.' && I.info(s, { k: 'warp', on: false }).n === 0, 'info: the reason');
  ok(!act(s, { k: 'warp' }) && s.warp.on, 'refused: the bare toggle');
  ok(!act(s, { k: 'warp', factor: 3 }) && s.warp.factor === 4, 'refused: a factor below the sustained one');
  ok(!act(s, { k: 'warp', on: true, factor: 2 }) && s.warp.factor === 4, 'refused: switching on at a lower factor');
  ok(act(s, { k: 'warp', factor: 6 }) && s.warp.factor === 6 && s.warp.on, 'allowed: a burst above it');
  ok(act(s, { k: 'warp', factor: 4 }) && s.warp.factor === 4, 'allowed: back to the sustained factor');
  ok(act(s, { k: 'warp', on: true }), 'allowed: on, while on');
  // handback: switch the Governor off, then the player's controls are free
  s.auto.warp.on = false; I.dirty(s);                                 // the switch (setAuto warp, tested with the layers) hands warp back
  ok(act(s, { k: 'warp', factor: 2 }) && s.warp.factor === 2, 'handback: any factor');
  ok(act(s, { k: 'warp', on: false }) && !s.warp.on, 'handback: warp can be switched off');
  step(s, 4); ok(!s.warp.on, 'and the Governor does not switch it back on');
  s.auto.warp.on = true; I.dirty(s); step(s, 2);
  ok(s.auto.warp.on && s.warp.on && s.warp.factor === 4, 'switching the Governor back on: held again');

  // an Awaken-style reset takes the Lungs: warp off, and the Governor waits for them
  s = gov(drain(4) * 1.5); step(s, 2); s.built = 0; s.warp.on = true; I.dirty(s); step(s, 2);
  ok(!s.warp.on, 'no Lungs: warp is off');

  // sustain is cached per mods refresh but follows the Lungs within a quarter second
  s = gov(drain(3) * 1.5); step(s, 2);
  breathe(s, drain(6) * 1.1); step(s, 6);
  eq(s.warp.factor, 6, 'the cached notch follows a new Lungs level within a few steps');
}

/* ====================================================================== */
section('warp notches: one event per new sustainable level, silent when migrated or offline');
{
  const drain = f => I.body.warpDrain(f);
  const mk = (rate, o) => {
    o = o || {};
    const s = built(o.parts === undefined ? 2 : o.parts); s.warp.best = o.best === undefined ? 0 : o.best;
    if (o.gov) { s.built = Math.max(s.built, 4); s.res.reach = BN.pow10(B.REACH_AT[2]).mul(2); }
    breathe(s, rate); s.res.steam = BN.from(1e12); I.dirty(s);
    return s;
  };
  const step = (s, n) => { for (let k = 0; k < n; k++) I.sim.step(s, B.STEP); };
  const both = (s, n) => { const ev = [], tt = []; const o1 = I.on('warpNotch', e => ev.push(e)), o2 = I.on('toast', e => tt.push(e.msg)); try { step(s, n); } finally { o1(); o2(); } return { ev, tt }; };

  // the first x2: no Governor
  let s = mk(drain(2) * 1.1);
  let r = both(s, 3);
  ok(r.ev.length === 1 && r.ev[0].factor === 2 && r.ev[0].held === false && r.ev[0].on === false && r.ev[0].cur === 2, 'the first x2 emits one warpNotch {factor, held, on, cur}');
  eq(r.tt.length, 1, '... and one toast'); eq(r.tt[0], 'The Lungs sustain ×2 time warp. Set it in the Lungs.', 'the first x2 text');
  eq(s.warp.best, 2, 'warp.best records it');
  r = both(s, 10); eq(r.ev.length, 0, 'no repeat while the Lungs stay there');
  // a later notch while warp is on, off, held
  breathe(s, drain(3) * 1.1); I.dirty(s); act(s, { k: 'warp', on: true, factor: 2 });
  r = both(s, 2);
  ok(r.ev.length === 1 && r.ev[0].factor === 3 && r.ev[0].on === true && r.ev[0].cur === 2 && r.ev[0].held === false, 'x3: warp is on at x2');
  eq(r.tt[0], 'Your Lungs now sustain ×3. Time warp is at ×2.', 'text with warp on');
  act(s, { k: 'warp', on: false }); breathe(s, drain(4) * 1.1);
  r = both(s, 2); eq(r.tt[0], 'Your Lungs now sustain ×4. Time warp is off.', 'text with warp off');
  // a jump over several notches is one event, for the highest
  breathe(s, drain(7) * 1.1);
  r = both(s, 2); ok(r.ev.length === 1 && r.ev[0].factor === 7 && s.warp.best === 7, 'x4 -> x7 in one go: one event, for x7');
  r = both(s, 5); eq(r.ev.length, 0, 'and no more');
  // each new level exactly once over a climb
  s = mk(drain(2) * 1.1); const seen = [];
  const off = I.on('warpNotch', e => seen.push(e.factor));
  for (let f = 2; f <= B.WARP_MAX; f++) { breathe(s, drain(f) * 1.05); step(s, 3); step(s, 3); }
  off();
  eq(seen.join(), '2,3,4,5,6,7,8,9,10', 'a climb to x10 tells x2 .. x10 once each');
  // with the Governor: it holds the notch
  s = mk(drain(3) * 1.1, { gov: true, best: 2 });
  r = both(s, 2);
  ok(r.ev.length === 1 && r.ev[0].factor === 3 && r.ev[0].held === true && r.ev[0].on === true && r.ev[0].cur === 3, 'the Governor: held, on, at x3');
  eq(r.tt[0], 'Your Lungs now sustain ×3. The Governor holds ×3.', 'text with the Governor');
  s = mk(drain(2) * 1.1, { gov: true });
  r = both(s, 2); eq(r.tt[0], 'Your Lungs now sustain ×2. The Governor holds ×2.', 'the first x2 with the Governor holding: the general text (nothing to set)');
  // migration: best -1 is read silently
  s = mk(drain(4) * 1.1, { best: -1 });
  r = both(s, 3); ok(r.ev.length === 0 && r.tt.length === 0 && s.warp.best === 4, 'warp.best -1: read silently on the first live step');
  breathe(s, drain(5) * 1.1); r = both(s, 2); eq(r.ev.length, 1, '... and the next notch is told');
  // offline: no event, no record; told on the first live step
  s = mk(drain(5) * 1.1, { best: 2 }); s._offline = true;
  r = both(s, 3); ok(r.ev.length === 0 && r.tt.length === 0 && s.warp.best === 2, 'offline steps tell nothing and keep the record');
  delete s._offline; r = both(s, 2);
  ok(r.ev.length === 1 && r.ev[0].factor === 5, 'the first live step tells the highest notch once');
  // no Lungs, no Still Dream
  s = mk(0, { parts: 1 }); r = both(s, 3); eq(r.ev.length, 0, 'no Lungs: nothing to tell');
  s = mk(drain(3) * 1.1); s.dreams.active = 'd7'; I.dirty(s); r = both(s, 3);
  ok(r.ev.length === 0 && s.warp.best === 0, 'a Dream that forbids warp: nothing told, nothing recorded');
  // sub-x2 Lungs: the record does not move
  s = mk(drain(2) * 0.5); r = both(s, 3); ok(r.ev.length === 0 && s.warp.best === 0, 'sustaining nothing is not a notch');
}

section('warp chip and the next notch');
{
  const drain = f => I.body.warpDrain(f);
  const mk = rate => { const s = built(2); breathe(s, rate); s.res.steam = BN.from(2.1e5); I.dirty(s); return s; };
  let s = built(1);
  eq(I.body.warpChip(s), null, 'no Lungs, no chip');
  s = mk(drain(4) * 1.5);
  let c = I.body.warpChip(s);
  ok(c.cls === 'off' && c.f === 'Warp off' && c.sub === '×4 sustained', 'off: "Warp off" + "×4 sustained"');
  act(s, { k: 'warp', on: true, factor: 3 }); c = I.body.warpChip(s);
  ok(c.cls === 'below' && c.f === '×3' && c.sub === '×4 sustained', 'below: "×3" + "×4 sustained"');
  act(s, { k: 'warp', factor: 4 }); c = I.body.warpChip(s);
  ok(c.cls === 'at' && c.f === '×4' && c.sub === 'sustained', 'at, no Governor: "×4" + "sustained"');
  act(s, { k: 'warp', factor: 7 }); c = I.body.warpChip(s);
  ok(c.cls === 'burst' && c.f === '×7' && c.sub === I.fmt(s.res.steam) + ' Steam', 'burst: "×7" + the Steam in the tank: ' + c.sub);
  // held by the Governor
  s.res.reach = BN.pow10(B.REACH_AT[2]).mul(2); s.built = 4; act(s, { k: 'warp', factor: 4 }); I.dirty(s);
  for (let k = 0; k < 3; k++) I.sim.step(s, B.STEP);
  c = I.body.warpChip(s); ok(c.cls === 'at' && c.sub === 'held', 'at, Governor: "×4" + "held"');
  s = mk(drain(2) * 0.3); c = I.body.warpChip(s); ok(c === null, 'sustaining nothing with warp off: no chip until the first notch');
  s.warp.on = true; s.warp.factor = 2; I.dirty(s); c = I.body.warpChip(s); ok(c && c.cls === 'burst', 'sustaining nothing but warping on the tank: the chip shows the burst');
  s = mk(drain(4) * 1.5); s.dreams.active = 'd7'; I.dirty(s); eq(I.body.warpChip(s), null, 'no chip under noWarp');

  // the next notch
  s = mk(drain(3) * 1.5);
  let n = I.body.warpNext(s);
  ok(n.factor === 4 && n.drain === drain(4) && Math.abs(n.frac - (1 + (Math.log10(drain(3) * 1.5) - Math.log10(drain(4))) / Math.log10(B.WARP_DRAIN_GROWTH))) < 1e-9, 'next notch: x4, its drain, and the bar (log, each notch ' + B.WARP_DRAIN_GROWTH + 'x)');
  ok(n.rate.toNumber() > 0, 'next notch: carries the current Steam/s');
  s = mk(drain(2) * 0.2); n = I.body.warpNext(s); ok(n.factor === B.WARP_MIN && n.frac < 1 && n.frac >= 0, 'sustaining nothing: the next notch is the first');
  s = mk(drain(B.WARP_MAX) * 2); eq(I.body.warpNext(s), null, 'x10 is the fastest warp: no next notch');
  s = mk(0); n = I.body.warpNext(s); ok(n.factor === B.WARP_MIN && n.frac === 0, 'no breathing: empty bar');
  eq(I.body.warpNext(built(1)), null, 'no Lungs: none');
}

section('build zeroes the strip\'s per-part records');
{
  const s = built(2); s.res.blueprints = BN.from(1e9); s.stats.bpBestPart = 4.5; s.stats.bpSpentPart = BN.from(123); I.dirty(s);
  ok(act(s, { k: 'build' }), 'build');
  ok(s.stats.bpBestPart === 0 && s.stats.bpSpentPart.isZero(), 'a built part restarts bpBestPart and bpSpentPart');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
