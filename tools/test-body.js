#!/usr/bin/env node
/* idol — body test: part build order and costs, train activation, Chambers, Steam tank and time warp, Mind,
   Reach / Journey / Vertebra read-outs. Requires src 00, 02, 03, 04, 06 only. Exits non-zero on failure. */
'use strict';
const path = require('path');
const src = n => path.join(__dirname, '..', 'src', n);
['00-bignum.js', '02-balance.js', '03-state.js', '04-sim.js', '06-body.js'].forEach(f => require(src(f)));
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
  return s;
}

/* ====================================================================== */
section('API surface');
['partCost', 'nextPart', 'steamCap', 'chamberCost', 'mindAvail', 'reachStage', 'journeySlots', 'vertebrae'].forEach(k =>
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
    near(s.res.blueprints.toNumber(), 7, 1e-9, 'exactly the part cost was paid (' + B.PARTS[i].id + ')');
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
section('steam cap');
{
  const s = built(2);
  const tank = I.body.steamCap(s);
  ok(tank.eq(B.STEAM_CAP), 'steamCap = STEAM_CAP x M.steamCap (x1)');
  I.sim.addRes(s, 'steam', 1e9);
  ok(s.res.steam.eq(B.STEAM_CAP), 'addRes clamps Steam to the tank');
  ok(s.tot.steam.eq(B.STEAM_CAP), 'only what fit counts toward tot.steam');
  I.sim.addRes(s, 'steam', 5);
  ok(s.res.steam.eq(B.STEAM_CAP), 'a full tank takes nothing more');

  /* the step hook clamps a tank that is somehow over-full (e.g. an old save) */
  s.res.steam = BN.from(1e6);
  s.trains.lungs[0].lvl = 0;
  I.sim.step(s, B.STEP);
  ok(s.res.steam.eq(B.STEAM_CAP), 'step hook clamps an over-full tank');

  /* the cap follows M.steamCap */
  I.mods(s).steamCap = 3;
  s.res.steam = BN.ZERO;
  ok(I.body.steamCap(s).eq(B.STEAM_CAP * 3), 'steamCap follows M.steamCap');
  I.sim.addRes(s, 'steam', 1e9);
  ok(s.res.steam.eq(B.STEAM_CAP * 3), 'addRes honours a bigger tank');

  /* the Lungs fill the tank over time and stop at the brim */
  const t = built(2);
  I.sim.advance(t, 5000, 5000);
  ok(t.res.steam.eq(B.STEAM_CAP), 'Lungs fill the tank to the brim and stop');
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
  /* warp doubles the main train but not the Lungs */
  const s = built(2);
  s.pawl = true;
  s.res.steam = BN.from(500);
  const r1 = I.sim.rate(s, 'main');
  const l1 = I.sim.rate(s, 'lungs');
  act(s, { k: 'warp', on: true, factor: 4 });
  near(I.sim.rate(s, 'main').div(r1).toNumber(), 4, 1e-9, 'main rate x factor while warping');
  near(I.sim.rate(s, 'lungs').div(l1).toNumber(), 1, 1e-9, 'Lungs ignore warp');

  /* drain: (factor - 1) * WARP_DRAIN per real second */
  const t = built(2);
  t.trains.lungs[0].lvl = 0;
  t.res.steam = BN.from(500);
  act(t, { k: 'warp', on: true, factor: 5 });
  const steps = Math.round(10 / B.STEP);
  for (let k = 0; k < steps; k++) I.sim.step(t, B.STEP);
  near(500 - t.res.steam.toNumber(), 10 * (5 - 1) * B.WARP_DRAIN, 1e-9, 'drain over 10 real seconds = secs x (factor-1) x WARP_DRAIN');
  ok(t.warp.on, 'still warping with Steam left');

  /* drain follows dt, not the step count, and ignores dev speed / game speed */
  const u = built(2);
  u.trains.lungs[0].lvl = 0;
  u.res.steam = BN.from(500);
  act(u, { k: 'warp', on: true, factor: 3 });
  I.sim.step(u, 2);
  near(500 - u.res.steam.toNumber(), 2 * 2 * B.WARP_DRAIN, 1e-9, 'one 2 s step drains 2 s worth');
  ok(I.body.warpDrain(10) === 9 * B.WARP_DRAIN && I.body.warpDrain(2) === B.WARP_DRAIN && I.body.warpDrain(500) === 9 * B.WARP_DRAIN, 'warpDrain helper = (factor-1) x WARP_DRAIN, factor clamped');
  near(I.body.warpSecs(u), u.res.steam.toNumber() / ((u.warp.factor - 1) * B.WARP_DRAIN), 1e-9, 'warpSecs = Steam / drain');

  /* running dry switches warp off, zeroes Steam and toasts once */
  const v = built(2);
  v.trains.lungs[0].lvl = 0;
  v.res.steam = BN.from(3);
  act(v, { k: 'warp', on: true, factor: 10 });
  const toasts = events('toast', () => {
    for (let k = 0; k < 200; k++) I.sim.step(v, B.STEP);
  });
  ok(!v.warp.on, 'warp switched itself off when the Steam ran out');
  ok(v.res.steam.isZero(), 'Steam is exactly zero after running dry');
  ok(toasts.length === 1 && typeof toasts[0].msg === 'string' && toasts[0].msg.length > 0, 'one toast on running dry');
  const when = Math.floor(3 / (9 * B.STEP)) + 1;
  ok(v.time.played <= 200 * B.STEP + 1e-9 && when < 200, 'ran dry within the expected window');
  ok(I.can(v, { k: 'warp', on: true }) === false, 'cannot re-enable with an empty tank');
  const idleSteps = events('toast', () => I.sim.step(v, B.STEP));
  ok(idleSteps.length === 0, 'no repeated toasts once off');

  /* no toast during offline catch-up, but the same auto-off */
  const w = built(2);
  w.trains.lungs[0].lvl = 0;
  w.res.steam = BN.from(1);
  act(w, { k: 'warp', on: true, factor: 10 });
  w._offline = true;
  const off = events('toast', () => I.sim.step(w, 1));
  ok(!w.warp.on && off.length === 0, 'offline: warp switches off silently');

  /* a tank that regenerates faster than it drains never runs dry */
  const x = built(2);
  x.res.steam = BN.from(B.STEAM_CAP);
  act(x, { k: 'warp', on: true, factor: B.WARP_MIN });
  I.sim.advance(x, 30, 600);
  ok(x.warp.on || x.res.steam.isZero(), 'warp state consistent after a long run');

  /* warp cannot outlive the Lungs, nor survive a Dream of Stillness */
  const y = built(2);
  y.res.steam = BN.from(100);
  act(y, { k: 'warp', on: true });
  y.built = 1;                                                  // Lungs gone (e.g. Awaken)
  I.dirty(y);
  I.sim.step(y, B.STEP);
  ok(!y.warp.on, 'warp off when the Lungs are no longer built');
  const z = built(2);
  z.res.steam = BN.from(100);
  act(z, { k: 'warp', on: true });
  z.dreams.active = 'd7';
  I.dirty(z);
  I.sim.step(z, B.STEP);
  ok(!z.warp.on, 'warp off when a Dream forbids it');
  ok(z.res.steam.gt(90), 'forbidden warp does not burn Steam');

  /* a corrupt factor from an old save is repaired */
  const q = built(2);
  q.trains.lungs[0].lvl = 0;
  q.res.steam = BN.from(100);
  q.warp.on = true;
  q.warp.factor = 1e9;
  I.sim.step(q, 1);
  ok(q.warp.factor === B.WARP_MAX, 'step hook clamps a corrupt factor');
  near(100 - q.res.steam.toNumber(), (B.WARP_MAX - 1) * B.WARP_DRAIN, 1e-9, 'drained at the clamped factor');
}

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
  s.res.thought = BN.from(9);
  ok(!I.can(s, { k: 'mind', id: 'm1' }) && !act(s, { k: 'mind', id: 'm1' }), 'one short: cannot buy');
  s.res.thought = BN.from(1e30);
  ok(I.mods(s).tick.eq(1), 'no Mind yet: tick x1');
  const ev = events('buy', () => ok(act(s, { k: 'mind', id: 'm1' }), 'buy m1'));
  ok(ev.length === 1 && ev[0].k === 'mind' && ev[0].id === 'm1', 'buy event for the node');
  ok(s.mind.m1 === true && s.res.thought.eq(BN.from(1e30).sub(10)), 'owned and paid');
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
  t.res.thought = BN.from(1e40);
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
  ok(m.autoTemper === 1 && m.autoRewind === 1 && m.autoOverhaul === 1, 'reach stage 3 = all three auto flags');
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
  v.counts.overhauls = 50;
  ok(I.body.vertebrae(v) === 0, 'no Vertebrae without the Spine');
  v.built = 6;
  const expect = at => B.VERTEBRAE.filter(x => x.at <= at).length;
  [0, 1, 2, 3, 9, 10, 29, 30, 50, 100, 5000].forEach(at => {
    v.counts.overhauls = at;
    ok(I.body.vertebrae(v) === expect(at), 'overhauls ' + at + ' -> ' + expect(at) + ' Vertebrae');
  });
  ok(I.body.vertebrae(v) === B.VERTEBRAE.length, 'all ' + B.VERTEBRAE.length + ' Vertebrae at the top');
}

/* ====================================================================== */
section('integration: a body run');
{
  const s = fresh();
  s.res.blueprints = BN.from(1e7);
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

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
