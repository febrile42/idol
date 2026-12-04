#!/usr/bin/env node
/* idol — endgame test: Journeys, Dreams, Menagerie, Lucid, Golden Cog + buffs, step hook.
   Requires src 00, 02, 03, 04, 07 (05-layers when present; otherwise I.layers.reset is stubbed).
   Exits non-zero on any failure. */
'use strict';
const fs = require('fs');
const path = require('path');
const src = n => path.join(__dirname, '..', 'src', n);
['00-bignum.js', '02-balance.js', '03-state.js', '04-sim.js'].forEach(f => require(src(f)));
const I = globalThis.IDOL;
const BN = I.BN, B = I.BAL;

/* layers: use the real file when it exists and works, else a faithful-enough stub that records its calls */
let realLayers = false;
if (fs.existsSync(src('05-layers.js')) && !process.env.IDOL_STUB_LAYERS) {
  try { require(src('05-layers.js')); realLayers = !!(I.layers && I.layers.reset); } catch (e) { console.error('note: 05-layers.js failed to load, stubbing:', e.message); }
}
const resetCalls = [];
if (!realLayers) {
  I.layers = {
    reset(s, tier, opts) {
      resetCalls.push({ tier, opts: Object.assign({}, opts) });
      s.res.ticks = BN.ZERO; s.tot.ticksRewind = BN.ZERO; s.tot.ticksOverhaul = BN.ZERO;
      s.trains.main.forEach((g, i) => { g.lvl = i === 0 ? 1 : 0; g.teeth = BN.ZERO; g.mult = BN.ONE; g.revs = BN.ZERO; g.temper = 0; });
      s.time.rewind = 0; s.time.overhaul = 0;
      if (tier === 'awaken') { s.tot.ticksAwaken = BN.ZERO; s.built = 0; s.time.awaken = 0; }
      I.dirty(s);
    }
  };
} else {
  const orig = I.layers.reset;
  I.layers.reset = function (s, tier, opts) { resetCalls.push({ tier, opts: Object.assign({}, opts) }); return orig.apply(this, arguments); };
}
require(src('07-endgame.js'));

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) { passed++; return; } failed++; console.error('FAIL: ' + msg); }
function eq(a, b, msg) { ok(a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); }
function near(a, b, rel, msg) { ok(Math.abs(a - b) <= rel * Math.max(Math.abs(a), Math.abs(b), 1e-300), `${msg} (got ${a}, want ${b})`); }
function section(n) { console.log('- ' + n + (realLayers ? '' : '  [layers stubbed]')); }

/* event log */
let log = [];
for (const evt of ['challenge', 'golden', 'buffEnd', 'lucid', 'buy', 'reset']) I.on(evt, d => log.push([evt, d]));
const evs = (evt, type) => log.filter(e => e[0] === evt && (!type || (e[1] && e[1].type === type)));

/* a state with the Legs built, no Golden Cog about to appear */
function fresh() {
  const s = I.newState(0);
  s.golden.next = 1e9;
  s.pawl = true;
  return s;
}
function legs(s, miles) { s.built = 5; s.res.miles = BN.from(miles); I.dirty(s); }
function stepFor(s, secs) { I.sim.advance(s, secs, 2000); }
const jDef = id => B.JOURNEYS.find(j => j.id === id);
const onScreen = s => s.golden.life > B.GOLDEN.life - 2 && s.golden.life <= B.GOLDEN.life;
const dDef = id => B.DREAMS.find(d => d.id === id);

/* ====================================================================== */
section('registries exist');
for (const k of ['journey', 'dream', 'leave', 'creature', 'golden']) {
  ok(typeof I.actions[k] === 'function', `action ${k}`);
  ok(typeof I.infos[k] === 'function', `info ${k}`);
  ok(typeof I.cans[k] === 'function', `can ${k}`);
}
ok(typeof I.challenge.active === 'function' && typeof I.challenge.unlocked === 'function' && typeof I.challenge.progress === 'function', 'challenge API');
ok(I.hooks.step.length >= 1, 'step hook registered');

/* ====================================================================== */
section('journey gating');
{
  const s = fresh();
  const j1 = jDef('j1');
  eq(I.info(s, { k: 'journey', id: 'j1' }).locked, 'Build the Legs first', 'locked before Legs');
  ok(!I.can(s, { k: 'journey', id: 'j1' }), 'cannot start before Legs');
  ok(!I.act(s, { k: 'journey', id: 'j1' }), 'act refused before Legs');
  eq(s.journeys.active, null, 'nothing active after refusal');
  s.built = 4; s.res.miles = BN.from(1e30); I.dirty(s);
  ok(!I.challenge.unlocked(s, 'journey', 'j1'), 'Legs not built (4 parts) stays locked despite Miles');
  s.built = 5;
  s.res.miles = BN.from(1); I.dirty(s);
  eq(I.info(s, { k: 'journey', id: 'j1' }).locked, 'Requires 1e' + j1.atE + ' Miles', 'locked reason text');
  eq(I.info(s, { k: 'journey', id: 'j6' }).locked, 'Requires 1e' + jDef('j6').atE + ' Miles', 'j6 reason text');
  s.res.miles = BN.pow10(j1.atE).div(2); I.dirty(s);
  ok(!I.challenge.unlocked(s, 'journey', 'j1'), 'just below the threshold is locked');
  s.res.miles = BN.pow10(j1.atE + 0.001); I.dirty(s);
  ok(I.challenge.unlocked(s, 'journey', 'j1'), 'unlocks at log10(1+Miles) >= atE');
  ok(I.can(s, { k: 'journey', id: 'j1' }), 'can start once unlocked');
  const inf = I.info(s, { k: 'journey', id: 'j1' });
  ok(inf.locked === null && inf.n === 1 && inf.max === false, 'info when startable');
  ok(I.costOf(s, { k: 'journey', id: 'j1' }) === null, 'journeys are free');
  ok(!I.challenge.unlocked(s, 'journey', 'nope') && !I.can(s, { k: 'journey', id: 'nope' }), 'unknown id');
  ok(I.info(s, { k: 'journey', id: 'nope' }).locked, 'unknown id has a locked reason');
}

/* ====================================================================== */
section('starting a journey: rules appear in I.mods, reset is forced without gain');
{
  const s = fresh();
  legs(s, 1e30);
  s.res.ticks = BN.from(1e12); s.tot.ticksOverhaul = BN.from(1e12);
  log = []; resetCalls.length = 0;
  ok(I.act(s, { k: 'journey', id: 'j3' }), 'start j3');
  eq(s.journeys.active, 'j3', 'active set');
  eq(I.challenge.active(s).kind, 'journey', 'active kind');
  eq(I.challenge.active(s).def.id, 'j3', 'active def');
  eq(resetCalls.length, 1, 'exactly one reset');
  eq(resetCalls[0].tier, 'overhaul', 'journey = overhaul reset');
  ok(resetCalls[0].opts.noGain === true, 'reset has noGain');
  ok(s.res.ticks.isZero() && s.tot.ticksOverhaul.isZero(), 'run was reset');
  eq(evs('challenge', 'start').length, 1, 'challenge start event');
  eq(evs('challenge', 'start')[0][1].id, 'j3', 'start event id');
  eq(evs('challenge', 'start')[0][1].kind, 'journey', 'start event kind');
  const M = I.mods(s);
  eq(M.gearLimit, 4, 'gearLimit 4 in mods while active');
  ok(!I.sim.usable(s, 'main', 4) && I.sim.usable(s, 'main', 3), 'gear 5 unusable, gear 4 usable');
  s.trains.main[4].lvl = 3; s.trains.main[3].lvl = 20; s.res.ticks = BN.from(1e30); I.dirty(s);
  ok(I.info(s, { k: 'gear', i: 4 }).locked, 'gear 5 purchase is locked by the rule');
  ok(I.sim.speed(s, 'main', 4).isZero(), 'gear 5 has no speed');
  // only one at a time
  ok(!I.can(s, { k: 'journey', id: 'j1' }), 'cannot start a second journey');
  eq(I.info(s, { k: 'journey', id: 'j1' }).locked, 'Finish your current Journey first', 'second journey reason');
  eq(I.info(s, { k: 'journey', id: 'j3' }).locked, 'Underway', 'the active one reads Underway');
  ok(!I.act(s, { k: 'journey', id: 'j1' }), 'second journey refused');
  eq(s.journeys.active, 'j3', 'still on j3');
  s.counts.awakens = 1;
  ok(!I.can(s, { k: 'dream', id: 'd1' }), 'cannot start a dream during a journey');
  eq(I.info(s, { k: 'dream', id: 'd1' }).locked, 'Finish your current Journey first', 'dream-during-journey reason');
}
{
  // every journey rule really reaches the mods
  const expectKeys = { j1: ['noBell', 1], j2: ['speedRule', 0.5], j3: ['gearLimit', 4], j4: ['noOil', 1], j5: ['noTeeth', 1], j6: ['noWorkshop', 1] };
  for (const id of Object.keys(expectKeys)) {
    const s = fresh(); legs(s, 1e40);
    ok(I.act(s, { k: 'journey', id }), 'start ' + id);
    eq(I.mods(s)[expectKeys[id][0]], expectKeys[id][1], `${id} rule ${expectKeys[id][0]} in mods`);
  }
  const s = fresh(); legs(s, 1e40);
  s.workshop.hand = 1; s.workshop.mainspring = 3; s.creatures.moth = true; s.autoOwn.gears[0] = true; I.dirty(s);
  eq(I.mods(s).autoTrains, 1, 'auto flag on normally');
  ok(I.layers.autoGearActive(s, 0), 'an installed gear auto-buyer is active normally');
  I.act(s, { k: 'journey', id: 'j6' });
  const M = I.mods(s);
  eq(M.autoTrains, 0, 'j6 forces auto flags off');
  ok(!I.layers.autoGearActive(s, 0), 'j6: no auto-buyer is active');
  s.autoOwn.gears[0] = true; I.dirty(s);
  ok(!I.layers.autoGearActive(s, 0) && !I.can(s, { k: 'autobuy', kind: 'gear', i: 0 }), 'j6: an installed auto-buyer stays silent');
  ok(M.tick.eq(1), 'j6: Workshop ignored');
  const s2 = fresh(); legs(s2, 1e40); I.act(s2, { k: 'journey', id: 'j4' });
  eq(I.mods(s2).noOverwind, 1, 'j4 noOverwind');
}

/* ====================================================================== */
section('journey progress and completion');
{
  const s = fresh();
  legs(s, 1e30);
  I.act(s, { k: 'journey', id: 'j1' });
  eq(I.challenge.progress(s), 0, 'progress 0 at the start');
  s.tot.ticksOverhaul = BN.pow10(20); I.dirty(s);
  near(I.challenge.progress(s), 20 / jDef('j1').goalE, 0.02, 'progress is log scale');
  s.tot.ticksOverhaul = BN.pow10(jDef('j1').goalE - 1);
  const p = I.challenge.progress(s);
  ok(p > 0.9 && p < 1, 'progress just under the goal');
  // noBell during the journey, reward absent
  eq(I.mods(s).bell.toNumber(), 1, 'bell reward absent while running');
  log = [];
  stepFor(s, 0.2);
  eq(s.journeys.active, jDef('j1').id, 'not done below the goal');
  s.tot.ticksOverhaul = BN.pow10(jDef('j1').goalE + 0.5);
  s.res.ticks = BN.from(123456);
  stepFor(s, 0.1);
  eq(s.journeys.active, null, 'active cleared on completion');
  ok(s.journeys.done.j1 === true, 'marked done');
  const d = evs('challenge', 'done');
  eq(d.length, 1, 'one done event');
  ok(d[0][1].kind === 'journey' && d[0][1].id === 'j1', 'done event payload');
  ok(s.res.ticks.gte(123456), 'the run continues: Ticks kept');
  eq(I.mods(s).noBell, 0, 'rule gone');
  eq(I.mods(s).bell.toNumber(), 10, 'reward (Bell Cams x10) in mods');
  eq(I.challenge.progress(s), 0, 'no challenge, no progress');
  // done journeys cannot be restarted, report max
  const inf = I.info(s, { k: 'journey', id: 'j1' });
  ok(inf.max === true, 'done journey reports max');
  ok(!I.can(s, { k: 'journey', id: 'j1' }) && !I.act(s, { k: 'journey', id: 'j1' }), 'done journey cannot restart');
  ok(I.challenge.unlocked(s, 'journey', 'j1'), 'still unlocked');
  // a second journey can start now
  ok(I.can(s, { k: 'journey', id: 'j2' }), 'next journey free to start');
}
{
  // reward of j3 (capAdd) and j2 (speed) fold in
  const s = fresh(); legs(s, 1e40);
  s.journeys.done.j3 = true; s.journeys.done.j2 = true; I.dirty(s);
  eq(I.mods(s).capAdd, 5, 'j3 reward capAdd');
  ok(I.mods(s).speed.toNumber() >= 3 - 1e-9, 'j2 reward speed x3');
  s.journeys.active = 'j6'; I.dirty(s);
  eq(I.mods(s).noWorkshop, 1, 'rules + rewards coexist');
}

/* ====================================================================== */
section('leave');
{
  const s = fresh(); legs(s, 1e30);
  ok(!I.can(s, { k: 'leave' }) && !I.act(s, { k: 'leave' }), 'nothing to leave');
  eq(I.info(s, { k: 'leave' }).locked, 'Nothing to leave', 'leave locked reason');
  I.act(s, { k: 'journey', id: 'j2' });
  s.res.ticks = BN.from(5e5); s.tot.ticksOverhaul = BN.from(5e5);
  log = []; resetCalls.length = 0;
  ok(I.can(s, { k: 'leave' }), 'can leave');
  ok(I.act(s, { k: 'leave' }), 'leave');
  eq(s.journeys.active, null, 'active cleared');
  ok(!s.journeys.done.j2, 'no reward');
  eq(resetCalls.length, 1, 'leave forces a reset');
  eq(resetCalls[0].tier, 'overhaul', 'journey exit = overhaul reset');
  ok(resetCalls[0].opts.noGain === true, 'exit reset has noGain');
  ok(s.res.ticks.isZero(), 'run reset on leave');
  eq(evs('challenge', 'exit').length, 1, 'exit event');
  eq(evs('challenge', 'exit')[0][1].id, 'j2', 'exit event id');
  eq(I.mods(s).speedRule, 1, 'rules gone after leave');
  ok(I.can(s, { k: 'journey', id: 'j2' }), 'can try again');
}

/* ====================================================================== */
section('dream gating, start, rules, completion');
{
  const s = fresh();
  ok(!I.can(s, { k: 'dream', id: 'd1' }), 'dream needs an Awaken');
  eq(I.info(s, { k: 'dream', id: 'd1' }).locked, 'Awaken once first', 'dream locked reason');
  ok(!I.challenge.unlocked(s, 'dream', 'd1'), 'dream not unlocked');
  ok(!I.act(s, { k: 'dream', id: 'd1' }), 'dream refused');
  s.counts.awakens = 1; I.dirty(s);
  ok(I.challenge.unlocked(s, 'dream', 'd1') && I.can(s, { k: 'dream', id: 'd1' }), 'dream unlocked after one Awaken');
  eq(I.info(s, { k: 'dream', id: 'd1' }).locked, null, 'no locked reason');
  s.res.ticks = BN.from(1e9); s.tot.ticksAwaken = BN.from(1e9); s.built = 3;
  log = []; resetCalls.length = 0;
  ok(I.act(s, { k: 'dream', id: 'd1' }), 'start d1');
  eq(s.dreams.active, 'd1', 'dream active');
  eq(I.challenge.active(s).kind, 'dream', 'active kind dream');
  eq(resetCalls.length, 1, 'one reset');
  eq(resetCalls[0].tier, 'awaken', 'dream = awaken reset');
  ok(resetCalls[0].opts.noGain === true, 'awaken reset noGain');
  eq(evs('challenge', 'start')[0][1].kind, 'dream', 'start event kind');
  eq(I.mods(s).tickPow, 0.75, 'Dream of Rust: tickPow in mods');
  ok(!I.can(s, { k: 'journey', id: 'j1' }), 'no journey during a dream');
  eq(I.info(s, { k: 'journey', id: 'j1' }).locked && I.info(s, { k: 'journey', id: 'j1' }).locked.length > 0, true, 'journey locked during dream');
  s.built = 5; s.res.miles = BN.from(1e30); I.dirty(s);
  eq(I.info(s, { k: 'journey', id: 'j1' }).locked, 'Finish your current Dream first', 'journey-during-dream reason');
  eq(I.info(s, { k: 'dream', id: 'd2' }).locked, 'Finish your current Dream first', 'second dream reason');
  ok(!I.act(s, { k: 'dream', id: 'd2' }), 'second dream refused');
  // dream goal is measured on tot.ticksAwaken, not the Overhaul total
  s.tot.ticksOverhaul = BN.pow10(310); s.tot.ticksAwaken = BN.pow10(100);
  stepFor(s, 0.1);
  eq(s.dreams.active, 'd1', 'Overhaul total does not complete a dream');
  near(I.challenge.progress(s), 100 / dDef('d1').goalE, 0.02, 'dream progress on tot.ticksAwaken');
  log = [];
  s.tot.ticksAwaken = BN.pow10(dDef('d1').goalE + 0.1);
  stepFor(s, 0.1);
  eq(s.dreams.active, null, 'dream cleared');
  ok(s.dreams.done.d1, 'dream marked done');
  eq(evs('challenge', 'done').length, 1, 'done event');
  eq(evs('challenge', 'done')[0][1].kind, 'dream', 'done kind');
  eq(I.mods(s).tickPow, 1, 'dream rule lifted');
  ok(I.mods(s).tick.gte(1e10), 'reward Ticks x1e10 in mods');
  ok(I.mods(s).sparks.toNumber() >= B.DREAM_SPARK_MULT, 'Sparks multiplier per Dream');
  ok(I.info(s, { k: 'dream', id: 'd1' }).max, 'done dream is max');
  ok(!I.can(s, { k: 'dream', id: 'd1' }), 'cannot redo');
  ok(!s.lucid, 'not lucid after one dream');
}
{
  // every dream's rules reach the mods
  const expect = { d2: ['noGlobals', 1], d3: ['noAuto', 1], d4: ['noChambers', 1], d5: ['trainGearLimit', 3], d6: ['costPow', 2], d7: ['noWarp', 1] };
  for (const id of Object.keys(expect)) {
    const s = fresh(); s.counts.awakens = 1;
    ok(I.act(s, { k: 'dream', id }), 'start ' + id);
    eq(I.mods(s)[expect[id][0]], expect[id][1], `${id} rule in mods`);
  }
  const s = fresh(); s.counts.awakens = 1; I.act(s, { k: 'dream', id: 'd8' });
  ok(I.mods(s).tickPow === 0.75 && I.mods(s).costPow === 2 && I.mods(s).noMenagerie === 1 && I.mods(s).noJourneyRewards === 1, 'd8 combines four rules');
  // d5: body trains limited to 3 gears
  const t = fresh(); t.counts.awakens = 1; t.built = 2; I.act(t, { k: 'dream', id: 'd5' }); t.built = 2; I.dirty(t);
  ok(I.sim.usable(t, 'heart', 2) && !I.sim.usable(t, 'heart', 3), 'd5: body train gear 4 sealed');
  // d4/d2 with noMenagerie: creature effects are off during d8
  const u = fresh(); u.counts.awakens = 1; u.creatures.hare = true; I.dirty(u);
  eq(I.mods(u).gameSpeed, 3, 'hare effect normally');
  I.act(u, { k: 'dream', id: 'd8' });
  eq(I.mods(u).gameSpeed, 1, 'd8: no Menagerie');
}

/* ====================================================================== */
section('lucid after eight dreams');
{
  const s = fresh(); s.counts.awakens = 1;
  log = [];
  const ids = B.DREAMS.map(d => d.id);
  ids.slice(0, ids.length - 1).forEach(id => { s.dreams.done[id] = true; });
  I.dirty(s);
  stepFor(s, 0.2);
  ok(!s.lucid, 'seven dreams: not lucid');
  eq(evs('lucid').length, 0, 'no lucid event yet');
  // the Ticks cap holds until Lucid
  s.res.ticks = BN.pow10(B.CAP_E); I.sim.addRes(s, 'ticks', BN.pow10(B.CAP_E + 2));
  ok(s.res.ticks.log10() <= B.CAP_E + 1e-9, 'cap clamps before Lucid');
  // finish the last one the honest way
  const last = ids[ids.length - 1];
  I.act(s, { k: 'dream', id: last });
  s.tot.ticksAwaken = BN.pow10(dDef(last).goalE + 1);
  stepFor(s, 0.1);
  ok(s.dreams.done[last], 'last dream done');
  ok(s.lucid === true, 'lucid granted');
  eq(evs('lucid').length, 1, 'lucid event once');
  stepFor(s, 0.2);
  eq(evs('lucid').length, 1, 'lucid event is not repeated');
  I.sim.addRes(s, 'ticks', BN.pow10(B.CAP_E + 20));
  ok(s.res.ticks.log10() > B.CAP_E + 10, 'cap lifted by Lucid');
  // directly setting all flags also grants lucid on the next step
  const t = fresh(); ids.forEach(id => { t.dreams.done[id] = true; }); I.dirty(t);
  stepFor(t, 0.1);
  ok(t.lucid, 'direct flags -> lucid on the next step');
}

/* ====================================================================== */
section('creatures');
{
  const s = fresh();
  const hare = B.CREATURES.find(c => c.id === 'hare');
  const moth = B.CREATURES.find(c => c.id === 'moth');
  ok(!I.can(s, { k: 'creature', id: 'moth' }), 'cannot afford with no Sparks');
  ok(!I.act(s, { k: 'creature', id: 'moth' }), 'purchase refused');
  eq(I.costOf(s, { k: 'creature', id: 'moth' }).res, 'sparks', 'cost resource');
  ok(I.costOf(s, { k: 'creature', id: 'moth' }).amt.eq(moth.cost), 'cost amount');
  s.res.sparks = BN.from(moth.cost + hare.cost + 10); I.dirty(s);
  eq(I.mods(s).gameSpeed, 1, 'no hare yet');
  log = [];
  ok(I.can(s, { k: 'creature', id: 'hare' }), 'can afford hare');
  ok(I.act(s, { k: 'creature', id: 'hare' }), 'buy hare');
  ok(s.creatures.hare === true, 'owned');
  near(s.res.sparks.toNumber(), moth.cost + 10, 1e-9, 'Sparks paid');
  eq(I.mods(s).gameSpeed, 3, 'Hare: game speed x3 in mods');
  eq(evs('buy').length, 1, 'buy event');
  ok(evs('buy')[0][1].k === 'creature' && evs('buy')[0][1].id === 'hare', 'buy payload');
  ok(I.info(s, { k: 'creature', id: 'hare' }).max, 'owned = max');
  ok(!I.can(s, { k: 'creature', id: 'hare' }) && !I.act(s, { k: 'creature', id: 'hare' }), 'no double purchase');
  ok(I.costOf(s, { k: 'creature', id: 'hare' }) === null, 'no cost once owned');
  // a train really runs 3x faster with the Hare
  const a = fresh(), b = fresh();
  b.creatures.hare = true; I.dirty(b);
  a.res.ticks = b.res.ticks = BN.from(0);
  stepFor(a, 5); stepFor(b, 5);
  ok(b.res.ticks.gt(a.res.ticks.mul(2.9)), 'Hare speeds up the sim');
  ok(!I.act(s, { k: 'creature', id: 'ghost' }), 'unknown creature');
  // Moth + autoTrains effect reaches mods
  I.act(s, { k: 'creature', id: 'moth' });
  eq(I.mods(s).autoTrains, 1, 'Moth: autoTrains flag');
  ok(I.mods(s).trainSpeed.gte(5), 'Moth: trainSpeed x5');
}

/* ====================================================================== */
section('golden cog: spawn timing');
{
  const realRandom = Math.random;
  let rnd = 0.5;
  Math.random = () => rnd;
  try {
    const s = I.newState(0); s.pawl = true;
    eq(s.golden.next, 150, 'initial countdown');
    log = [];
    stepFor(s, 149.5);
    eq(s.golden.life, 0, 'nothing before the countdown ends');
    eq(evs('golden').length, 0, 'no events yet');
    stepFor(s, 1);
    ok(onScreen(s), 'life set to GOLDEN.life at spawn (less the rest of the advance)');
    eq(evs('golden', 'spawn').length, 1, 'one spawn event');
    ok(I.can(s, { k: 'golden' }), 'tappable while on screen');
    // life runs down in real seconds, then it is missed
    stepFor(s, B.GOLDEN.life - 1);
    ok(s.golden.life > 0 && s.golden.life < 2, 'still on screen near the end');
    eq(evs('golden', 'miss').length, 0, 'no miss yet');
    stepFor(s, 2);
    eq(s.golden.life, 0, 'expired');
    eq(evs('golden', 'miss').length, 1, 'miss event');
    const gap = B.GOLDEN.minGap + 0.5 * (B.GOLDEN.maxGap - B.GOLDEN.minGap);
    ok(s.golden.next > gap - 5 && s.golden.next <= gap, 'next gap drawn from [minGap, maxGap]');
    ok(!I.can(s, { k: 'golden' }) && !I.act(s, { k: 'golden' }), 'cannot tap when none is on screen');
    eq(I.info(s, { k: 'golden' }).locked, 'No Golden Cog on screen', 'golden locked reason');
    eq(s.counts.golden, 0, 'a miss is not a tap');

    // gap bounds
    rnd = 0; ok(I.golden.gap() === B.GOLDEN.minGap, 'gap lower bound');
    rnd = 0.999999; ok(I.golden.gap() < B.GOLDEN.maxGap && I.golden.gap() > B.GOLDEN.maxGap - 1, 'gap upper bound');
    rnd = 0.5;

    // Gilded Luck doubles the spawn rate
    const g = I.newState(0); g.pawl = true; g.workshop.gilded = 1; I.dirty(g);
    stepFor(g, 74);
    eq(g.golden.life, 0, 'gilded: not yet at 74 s');
    stepFor(g, 2);
    ok(onScreen(g), 'gilded: spawns after next/2 seconds');

    // never during offline catch-up
    const o = I.newState(0); o.pawl = true; o._offline = true;
    log = [];
    stepFor(o, 1000);
    eq(o.golden.life, 0, 'no spawn while _offline');
    eq(o.golden.next, 150, 'countdown frozen while _offline');
    eq(evs('golden').length, 0, 'no golden events offline');
    o._offline = false;
    stepFor(o, 151);
    ok(onScreen(o), 'spawns once back online');

    // tap: next gap is set, count bumped
    log = [];
    ok(I.act(o, { k: 'golden', buff: 'frenzy' }), 'tap');
    eq(o.golden.life, 0, 'life cleared by a tap');
    eq(o.counts.golden, 1, 'counts.golden');
    eq(evs('golden', 'tap').length, 1, 'tap event');
    eq(evs('golden', 'tap')[0][1].buff, 'frenzy', 'tap event carries the buff id');
    ok(o.golden.next >= B.GOLDEN.minGap && o.golden.next <= B.GOLDEN.maxGap, 'next gap after a tap');
  } finally { Math.random = realRandom; }
}
{
  // random buff choice covers the whole table
  const seen = new Set();
  for (let k = 0; k < 400; k++) {
    const s = fresh(); s.golden.life = 5;
    I.act(s, { k: 'golden' });
    log.filter(e => e[0] === 'golden' && e[1].type === 'tap').slice(-1).forEach(e => seen.add(e[1].buff));
  }
  eq(seen.size, B.BUFFS.length, 'random picks reach every buff');
}

/* ====================================================================== */
section('golden cog: buffs');
{
  // timed buffs: Frenzy / Surge / Golden Teeth
  const cases = { frenzy: s => I.mods(s).tick.toNumber(), surge: s => I.mods(s).speed.toNumber(), goldteeth: s => I.mods(s).teeth.toNumber() };
  const factor = { frenzy: 7, surge: 3, goldteeth: 10 };
  for (const id of Object.keys(cases)) {
    const def = B.BUFFS.find(b => b.id === id);
    const s = fresh(); s.golden.life = 8;
    const before = cases[id](s);
    log = [];
    ok(I.act(s, { k: 'golden', buff: id }), `${id}: tap`);
    eq(s.buffs.length, 1, `${id}: one buff`);
    eq(s.buffs[0].id, id, `${id}: buff id`);
    eq(s.buffs[0].t, def.dur, `${id}: duration`);
    near(cases[id](s), before * factor[id], 1e-9, `${id}: effect in mods`);
    // refresh, not stack
    stepFor(s, 10);
    near(s.buffs[0].t, def.dur - 10, 1e-6, `${id}: ticks down in real seconds`);
    s.golden.life = 5;
    I.act(s, { k: 'golden', buff: id });
    eq(s.buffs.length, 1, `${id}: same id refreshes, never stacks`);
    near(s.buffs[0].t, def.dur, 1e-9, `${id}: refreshed to full`);
    near(cases[id](s), before * factor[id], 1e-9, `${id}: effect not doubled`);
    // expiry
    log = [];
    stepFor(s, def.dur - 1);
    eq(s.buffs.length, 1, `${id}: still active`);
    eq(evs('buffEnd').length, 0, `${id}: no buffEnd yet`);
    stepFor(s, 2);
    eq(s.buffs.length, 0, `${id}: expired`);
    eq(evs('buffEnd').length, 1, `${id}: buffEnd emitted once`);
    eq(evs('buffEnd')[0][1].id, id, `${id}: buffEnd id`);
    near(cases[id](s), before, 1e-9, `${id}: effect gone after expiry`);
  }
  {
    // two different buffs coexist
    const s = fresh(); s.golden.life = 5; I.act(s, { k: 'golden', buff: 'frenzy' });
    s.golden.life = 5; I.act(s, { k: 'golden', buff: 'surge' });
    eq(s.buffs.length, 2, 'different buffs coexist');
    eq(I.mods(s).tick.toNumber(), 7, 'frenzy active'); eq(I.mods(s).speed.toNumber(), 3, 'surge active');
  }
  {
    // Gilded Luck doubles durations
    const s = fresh(); s.workshop.gilded = 1; I.dirty(s); s.golden.life = 5;
    I.act(s, { k: 'golden', buff: 'frenzy' });
    eq(s.buffs[0].t, B.BUFFS.find(b => b.id === 'frenzy').dur * 2, 'goldDur doubles buff time');
  }
  {
    // Windfall: secs x rate of Ticks, no buff entry
    const w = B.BUFFS.find(b => b.id === 'windfall');
    const s = fresh(); s.res.ticks = BN.from(1000); s.tot.ticks = BN.from(1000);
    s.trains.main[0].lvl = 5; s.trains.main[0].mult = BN.from(1e6); I.dirty(s);
    const rate = I.sim.rate(s, 'main');
    ok(rate.gt(0), 'precondition: positive rate');
    s.golden.life = 5;
    const before = s.res.ticks;
    ok(I.act(s, { k: 'golden', buff: 'windfall' }), 'windfall tap');
    const gained = s.res.ticks.sub(before);
    ok(Math.abs(gained.log10() - rate.mul(w.secs).log10()) < 1e-6, 'windfall credits secs x rate');
    eq(s.buffs.length, 0, 'windfall adds no timed buff');
    ok(s.tot.ticks.gt(before), 'windfall counted in totals');
    ok(s.tot.ticksOverhaul.gt(0), 'windfall counted in tot.ticksOverhaul');
  }
  {
    // Sprung: overwind fully wound
    const s = fresh(); s.golden.life = 5;
    eq(s.overwind.charge, 0, 'charge empty');
    ok(I.act(s, { k: 'golden', buff: 'sprung' }), 'sprung tap');
    eq(s.overwind.charge, 1, 'sprung: charge = 1');
    eq(s.buffs.length, 0, 'sprung adds no timed buff');
    // and the Overwind actually fires on a held crank
    I.sim.setHold(s, true);
    stepFor(s, B.OVERWIND.hold + 0.3);
    ok(s.overwind.active > 0, 'sprung: overwind fires after the hold time');
  }
  {
    // a bogus buff id falls back to a random valid one
    const s = fresh(); s.golden.life = 5;
    ok(I.act(s, { k: 'golden', buff: 'nonsense' }), 'unknown buff id still taps');
    const t = log.filter(e => e[0] === 'golden' && e[1].type === 'tap').slice(-1)[0][1].buff;
    ok(B.BUFFS.some(b => b.id === t), 'fell back to a real buff');
  }
}

/* ====================================================================== */
section('robustness');
{
  // actions on a clone (econ.pct style) do not touch the original
  const s = fresh(); legs(s, 1e30);
  const c = I.util.clone(s);
  I.mute(() => I.act(c, { k: 'journey', id: 'j1' }));
  eq(s.journeys.active, null, 'clone start leaves the original alone');
  // unknown active ids are ignored, not thrown on
  const t = fresh(); t.journeys.active = 'gone'; t.dreams.active = 'gone2'; I.dirty(t);
  ok(I.challenge.active(t) === null, 'stale active id -> no challenge');
  stepFor(t, 0.2);
  eq(I.challenge.progress(t), 0, 'no progress for a stale id');
  // state stays serialisable
  const j = JSON.stringify(s);
  ok(typeof j === 'string' && j.indexOf('NaN') < 0, 'state serialises cleanly');
  // a very long step run keeps working with every hook
  const u = fresh(); legs(u, 1e30); I.act(u, { k: 'journey', id: 'j5' });
  stepFor(u, 600);
  ok(u.buffs.length === 0 && Number.isFinite(u.golden.next), 'long run is sane');
}

section('a Dream\'s own rules never strip the keeps its entry reset applies');
if (realLayers) {
  for (const id of ['d1', 'd8']) {
    const s = fresh();
    s.counts.awakens = 3; s.counts.overhauls = 40; s.built = 7;
    s.creatures = { owl: true, fox: true }; s.chambers = [5, 4, 3, 2];
    B.MIND.forEach(d => { s.mind[d.id] = true; });
    I.dirty(s);
    ok(I.act(s, { k: 'dream', id }), `${id} starts`);
    ok(Object.keys(s.mind).length === B.MIND.length && s.chambers.join() === '5,4,3,2' && s.counts.overhauls === 40,
      `${id}: Owl and Fox keep the Mind, Chambers and Vertebrae through the entry reset`);
    I.act(s, { k: 'leave' });
    ok(Object.keys(s.mind).length === B.MIND.length && s.counts.overhauls === 40, `${id}: and through leaving`);
  }
}

/* ====================================================================== */
section('Windfall text tells the real seconds; Fox; Whale preview');
{
  const w = B.BUFFS.find(b => b.id === 'windfall');
  let s = fresh();
  ok(typeof I.golden.buffText === 'function', 'I.golden.buffText exists');
  eq(I.golden.buffText(s, 'windfall'), '2 minutes of Ticks at once', 'Windfall: base text states the real time');
  eq(w.desc, '2 minutes of Ticks at once', 'the static desc is the base text');
  s.workshop.gilded = 1; I.dirty(s);
  eq(I.golden.buffText(s, 'windfall'), '4 minutes of Ticks at once', 'Gilded Luck (goldDur x2): 4 minutes');
  /* the text matches what a tap really pays */
  s.res.ticks = BN.from(1000); s.tot.ticks = BN.from(1000); s.trains.main[0].lvl = 5; s.trains.main[0].mult = BN.from(1e6); I.dirty(s);
  const rate = I.sim.rate(s, 'main'), before = s.res.ticks;
  s.golden.life = 5; I.act(s, { k: 'golden', buff: 'windfall' });
  near(s.res.ticks.sub(before).div(rate).toNumber(), 240, 1e-6, 'a Gilded Windfall pays exactly the 240 s it says');
  s = fresh(); s.journeys.done.j6 = true; s.dreams.done.d1 = true; I.dirty(s);
  eq(I.golden.buffText(s, 'windfall'), '2 minutes of Ticks at once', 'unrelated mods do not change it');
  const w2 = w.secs; w.secs = 90;
  eq(I.golden.buffText(fresh(), 'windfall'), '1 minute 30 seconds of Ticks at once', 'follows BAL.BUFFS secs (retunable)');
  w.secs = 20; s = fresh(); s.workshop.gilded = 1; I.dirty(s);
  eq(I.golden.buffText(s, 'windfall'), '40 seconds of Ticks at once', 'under a minute: seconds');
  w.secs = w2;
  eq(I.golden.buffText(fresh(), 'frenzy'), B.BUFFS.find(b => b.id === 'frenzy').desc, 'other buffs report their desc');
  eq(I.golden.buffText(fresh(), 'nope'), '', 'unknown id: empty');

  // Fox
  s = fresh(); s.creatures.fox = true; I.dirty(s);
  const M = I.mods(s);
  ok(M.keepChambers === 1 && M.keepWorkshopAw === 1 && M.autoInt === 1 && M.autoBulk === 0, 'Fox = keepChambers + keepWorkshopAw, nothing else');
  eq(B.CREATURES.find(c => c.id === 'fox').desc, 'Quick paws. Awaken keeps the Chambers, the Workshop and every fitted auto-buyer.', 'Fox desc');
  ok(B.CREATURES.find(c => c.id === 'fox').eff.length === 2, 'exactly two effects');

  // Whale preview: Sparks per Awaken (its Ticks bonus is 1 with no Sparks yet)
  s = fresh(); s.res.sparks = BN.from(1e6); I.dirty(s);
  const e = I.econ.effect(s, { k: 'creature', id: 'whale' });
  ok(e.unit === 'Sparks per Awaken' && Math.abs(e.pct - 4) < 1e-9, 'Whale with no Sparks struck yet: x5 Sparks per Awaken, not +0% ' + JSON.stringify(e));
  s = fresh(); s.res.sparks = BN.from(1e6); s.tot.sparks = BN.ZERO; s.trains.main[0].lvl = 1; I.dirty(s);
  const e2 = I.econ.effect(s, { k: 'creature', id: 'beetle' });
  ok(e2.unit === 'Blueprints per Overhaul' && Math.abs(e2.pct - 9) < 1e-9, 'Beetle: x10 Blueprints per Overhaul ' + JSON.stringify(e2));
  const e3 = I.econ.effect(s, { k: 'creature', id: 'hare' });
  ok(e3.unit === 'Ticks/s' && Math.abs(e3.pct - 2) < 1e-9, 'Hare: Ticks/s (x3 whole mechanism) ' + JSON.stringify(e3));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
