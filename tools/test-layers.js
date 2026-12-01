#!/usr/bin/env node
/* idol — layers test: Rewind / Overhaul / Awaken gains and resets, keeps, Workshop pricing, setAuto, automation.
   Requires src 00, 02, 03, 04, 05 only. Exits non-zero on any failure. */
'use strict';
const path = require('path');
const src = n => path.join(__dirname, '..', 'src', n);
['00-bignum.js', '02-balance.js', '03-state.js', '04-sim.js', '05-layers.js'].forEach(f => require(src(f)));
const I = globalThis.IDOL;
const BN = I.BN, B = I.BAL, L = I.layers;

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; return; }
  failed++;
  console.error('FAIL: ' + msg);
}
function eq(a, b, msg) { ok(a === b, `${msg} (got ${a}, want ${b})`); }
function bnEq(a, b, msg) { ok(BN.from(a).eq(BN.from(b)), `${msg} (got ${BN.from(a)}, want ${BN.from(b)})`); }
function section(name) { console.log('- ' + name); }

/* ---------- helpers ---------- */
function fresh() { const s = I.newState(0); s.pawl = true; return s; }
function give(s, ticks) { I.sim.addRes(s, 'ticks', ticks); I.dirty(s); }
function setRes(s, res, v) { s.res[res] = BN.from(v); I.dirty(s); }
function run(s, secs) { I.sim.advance(s, secs); }
function events(names, fn) {
  const log = [];
  const offs = names.map(n => I.on(n, d => log.push([n, d])));
  try { fn(); } finally { offs.forEach(o => o()); }
  return log;
}
const SPINE = B.PARTS.findIndex(p => p.id === 'spine') + 1;
/* tests name a Vertebra by its original threshold (1, 2, 3 ... 100); the tuned thresholds live in BAL */
const VERT_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20, 25, 30, 35, 40, 50, 60, 70, 80, 90, 100];
function vertAt(slot) { const k = VERT_SLOTS.indexOf(slot); if (k < 0) throw new Error('no Vertebra slot ' + slot); return B.VERTEBRAE[k].at; }
function vert(s, slot) { s.built = Math.max(s.built, SPINE); s.counts.overhauls = vertAt(slot); I.dirty(s); }
function levels(s) { return s.trains.main.map(g => g.lvl); }

/* a mid-run main train: levels, multipliers, teeth, tempers */
function dirty(s) {
  s.trains.main.forEach((g, i) => { g.lvl = 12 + i; g.mult = BN.from(50 + i); g.teeth = BN.from(30 + i); g.revs = BN.from(7 + i); g.phase = 0.25; });
  s.trains.main[2].temper = 2;
  s.globals = { bell: 3, ratchet: 2, oil: 4, esc: 1 };
  s.overwind = { charge: 0.7, hold: 0.3, active: 5 };
  I.dirty(s);
}

/* ====================================================================== */
section('layer availability thresholds');
{
  const s = fresh();
  ok(!L.canRewind(s) && L.cogGain(s).isZero(), 'fresh: no Rewind, no Cogs');
  give(s, B.REWIND_AT / 2);
  ok(!L.canRewind(s), 'half the threshold: cannot Rewind');
  give(s, B.REWIND_AT / 2);
  ok(L.canRewind(s) && I.can(s, { k: 'rewind' }) && L.cogGain(s).eq(1), 'exactly REWIND_AT: can Rewind for 1 Cog');
  ok(!L.canOverhaul(s) && L.bpGain(s).isZero(), 'not yet Overhaul');
  I.sim.addRes(s, 'ticks', BN.pow10(B.OVERHAUL_AT_E));
  ok(L.canOverhaul(s) && L.bpGain(s).eq(1), 'Overhaul at 10^OVERHAUL_AT_E for 1 Blueprint');
  ok(!L.canAwaken(s) && L.sparkGain(s).isZero(), 'not yet Awaken');
  const info = I.info(s, { k: 'awaken' });
  ok(typeof info.locked === 'string' && info.n === 0 && !info.max, 'awaken info explains why it is locked');
  ok(I.info(s, { k: 'rewind' }).locked === null && I.info(s, { k: 'rewind' }).n === 1, 'rewind info open');
  ok(I.costOf(s, { k: 'rewind' }) === null, 'resets cost nothing');
}

/* ====================================================================== */
section('Cog gain: floor(sqrt(T / 1e10))');
{
  const table = [[1e10, 1], [2.5e10, 1], [4e10, 2], [9.9e10, 3], [1e11, 3], [2.5e11, 5], [1e12, 10], [1e14, 100], [1e20, 1e5], [4e30, 2e10]];
  table.forEach(([T, want]) => {
    const s = fresh();
    s.tot.ticksRewind = BN.from(T); I.dirty(s);
    bnEq(L.cogGain(s), want, `cogs at ${T}`);
  });
  const s = fresh();
  s.tot.ticksRewind = BN.from(1e12);
  s.workshop.compound = 3; I.dirty(s);
  const CI3 = B.WORKSHOP.find(w => w.id === 'compound').eff[0][1](3), BR2 = B.CHAMBERS[3].eff[0][1](2);
  bnEq(L.cogGain(s), Math.floor(10 * CI3 + 1e-9), 'Compound Interest multiplies Cog gain');
  s.chambers[3] = 2; s.built = 1; I.dirty(s);
  bnEq(L.cogGain(s), Math.floor(10 * CI3 * BR2 + 1e-9), 'Chamber of Brass per level stacks');
  const big = fresh();
  big.tot.ticksRewind = BN.from('1e300'); I.dirty(big);
  bnEq(L.cogGain(big), '1e145', 'huge T: sqrt(1e300/1e10) = 1e145');
}

/* ====================================================================== */
section('Rewind resets exactly what the contract says');
{
  const s = fresh();
  dirty(s);
  s.res.cogs = BN.from(5); s.tot.cogs = BN.from(5);
  s.workshop.mainspring = 2; s.workshop.hand = 1;
  s.built = 3; s.chambers = [1, 2, 0, 0]; s.mind.m1 = true;
  s.res.blueprints = BN.from(9); s.res.pulse = BN.from(77); s.res.grip = BN.from(5); s.res.reach = BN.from(4);
  s.trains.heart[0].lvl = 4; s.trains.heart[0].mult = BN.from(9);
  s.counts.overhauls = 2; s.counts.tempers = 6;
  s.buffs = [{ id: 'frenzy', t: 12 }];
  s.journeys.done = { j1: true }; s.creatures.moth = true; s.lucid = false;
  s.time.played = 9000; s.time.rewind = 321; s.time.overhaul = 800; s.time.awaken = 900;
  s.res.ticks = BN.from(3e9);
  s.tot.ticks = BN.from(7e11); s.tot.ticksRewind = BN.from(4e10); s.tot.ticksOverhaul = BN.from(6e11); s.tot.ticksAwaken = BN.from(6e11);
  I.dirty(s);
  const before = I.util.clone(s);
  const log = events(['reset', 'overwind'], () => { ok(I.act(s, { k: 'rewind' }), 'rewind action succeeds'); });
  const rs = log.filter(e => e[0] === 'reset');
  eq(rs.length, 1, 'one reset event');
  ok(rs[0][1].tier === 'rewind' && rs[0][1].gain.eq(2), 'reset event carries tier and the 2 Cogs');
  ok(log.some(e => e[0] === 'overwind' && e[1].on === false), 'an active Overwind is switched off with an event');

  bnEq(s.res.cogs, 7, 'paid sqrt(4e10 / 1e10) = 2 Cogs on top of 5');
  bnEq(s.tot.cogs, 7, 'tot.cogs follows');
  ok(s.res.ticks.isZero(), 'Ticks reset');
  ok(s.tot.ticksRewind.isZero(), 'tot.ticksRewind reset');
  bnEq(s.tot.ticks, before.tot.ticks, 'lifetime Ticks untouched');
  bnEq(s.tot.ticksOverhaul, before.tot.ticksOverhaul, 'tot.ticksOverhaul untouched');
  bnEq(s.tot.ticksAwaken, before.tot.ticksAwaken, 'tot.ticksAwaken untouched');
  s.trains.main.forEach((g, i) => {
    ok(g.lvl === (i === 0 ? 1 : 0), `gear ${i} level reset (heart = 1)`);
    ok(g.teeth.isZero() && g.mult.eq(1) && g.revs.isZero() && g.temper === 0, `gear ${i} teeth/mult/revs/temper reset`);
  });
  ok(s.globals.bell === 0 && s.globals.ratchet === 0 && s.globals.oil === 0 && s.globals.esc === 0, 'globals reset');
  ok(s.overwind.charge === 0 && s.overwind.hold === 0 && s.overwind.active === 0, 'overwind reset');
  ok(s.pawl, 'the Pawl is kept');
  eq(s.counts.rewinds, 1, 'counts.rewinds bumped');
  eq(s.counts.overhauls, 2, 'counts.overhauls untouched');
  eq(s.time.rewind, 0, 'rewind clock zeroed');
  eq(s.time.overhaul, 800, 'overhaul clock untouched');
  eq(s.time.played, 9000, 'played untouched');
  eq(s.stats.fastRewind, 321, 'fastest Rewind recorded');
  // everything that is not the Rewind's business
  ok(s.workshop.mainspring === 2 && s.workshop.hand === 1, 'Workshop kept');
  ok(s.built === 3 && s.chambers[0] === 1 && s.chambers[1] === 2 && s.mind.m1, 'body, Chambers, Mind kept');
  ok(s.res.blueprints.eq(9) && s.res.pulse.eq(77) && s.res.grip.eq(5) && s.res.reach.eq(4), 'other resources kept');
  ok(s.trains.heart[0].lvl === 4 && s.trains.heart[0].mult.eq(9), 'body trains kept');
  ok(s.buffs.length === 1 && s.buffs[0].id === 'frenzy' && s.buffs[0].t === 12, 'buffs untouched');
  ok(s.journeys.done.j1 && s.creatures.moth, 'journeys and creatures kept');
  eq(s.counts.tempers, 6, 'lifetime temper count kept');
  ok(s.seen['unlock:rewind'], 'first Rewind marks the layer as seen');

  // a second Rewind with a faster clock lowers the record; a slower one does not
  s.tot.ticksRewind = BN.from(1e10); s.time.rewind = 100; I.dirty(s);
  I.act(s, { k: 'rewind' });
  eq(s.stats.fastRewind, 100, 'a quicker Rewind lowers the record');
  s.tot.ticksRewind = BN.from(1e10); s.time.rewind = 500; I.dirty(s);
  I.act(s, { k: 'rewind' });
  eq(s.stats.fastRewind, 100, 'a slower one keeps it');
  eq(s.counts.rewinds, 3, 'three Rewinds counted');

  // cannot Rewind below the threshold
  s.tot.ticksRewind = BN.from(9e9); I.dirty(s);
  ok(!I.can(s, { k: 'rewind' }) && !I.act(s, { k: 'rewind' }) && s.counts.rewinds === 3, 'Rewind refused below the threshold');
}

section('Rewind keeps, forced through the mods that own them');
{
  // keepGlobals (Vertebra 4) + startGears 2 (Vertebra 2)
  let s = fresh(); dirty(s); vert(s, 4); s.tot.ticksRewind = BN.from(1e10); I.dirty(s);
  I.act(s, { k: 'rewind' });
  ok(s.globals.bell === 3 && s.globals.ratchet === 2 && s.globals.oil === 4 && s.globals.esc === 1, 'keepGlobals keeps every global');
  eq(JSON.stringify(levels(s)), JSON.stringify([10, 10, 0, 0, 0, 0, 0, 0]), 'startGears 2: first two gears at level 10, the rest empty');
  ok(s.trains.main[2].temper === 0, 'temper not kept without keepTemper');

  // keepTemper (Vertebra 7): metal stays, levels do not
  s = fresh(); dirty(s); vert(s, 7); s.trains.main[6].temper = 1; s.tot.ticksRewind = BN.from(1e10); I.dirty(s);
  I.act(s, { k: 'rewind' });
  eq(s.trains.main[2].temper, 2, 'keepTemper keeps Tempered metal');
  eq(s.trains.main[6].temper, 1, 'on every gear');
  eq(s.trains.main[6].lvl, 0, 'but not the gear level');
  ok(s.trains.main[3].mult.eq(1) && s.trains.main[3].teeth.isZero(), 'mult and teeth still reset');

  // keepLvl 10 (Vertebra 8): min(lvl, 10)
  s = fresh(); dirty(s); vert(s, 8);
  s.trains.main[4].lvl = 7; s.tot.ticksRewind = BN.from(1e10); I.dirty(s);
  I.act(s, { k: 'rewind' });
  eq(s.trains.main[0].lvl, 10, 'keepLvl caps a high gear at 10');
  eq(s.trains.main[3].lvl, 10, 'keepLvl caps another');
  eq(s.trains.main[4].lvl, 7, 'a lower level is kept as is');
  eq(s.trains.main[2].lvl, 10, 'tempered gear: level capped at 10');

  // keepLvl 999 (Vertebra 70) without a kept Temper never exceeds the base cap; with keepTemper it does
  s = fresh(); dirty(s); vert(s, 70);
  s.trains.main[1].lvl = 40; s.trains.main[1].temper = 1;
  s.tot.ticksRewind = BN.from(1e10); I.dirty(s);
  I.act(s, { k: 'rewind' });
  eq(s.trains.main[1].temper, 1, 'at 70 Overhauls the Temper is kept');
  eq(s.trains.main[1].lvl, 35, 'kept level never exceeds BASE_CAP + TEMPER_CAP_ADD * temper + capAdd');
  eq(s.trains.main[2].lvl, B.BASE_CAP + 2 * B.TEMPER_CAP_ADD < 14 ? 0 : 14, 'a gear under its cap keeps its exact level');
  ok(s.trains.main.every(g => g.lvl >= 10), 'startGears 8 holds all eight at 10+');

  // Heart is always >= 1 even with no keeps
  s = fresh(); s.tot.ticksRewind = BN.from(1e10); s.trains.main[0].lvl = 0; I.dirty(s);
  I.act(s, { k: 'rewind' });
  eq(s.trains.main[0].lvl, 1, 'Heart Gear is always at least level 1');

  // startTicks from Wound Tight, not counted as earned
  s = fresh(); s.workshop.wound = 2; s.tot.ticksRewind = BN.from(1e10); I.dirty(s);
  const totBefore = s.tot.ticks;
  I.act(s, { k: 'rewind' });
  bnEq(s.res.ticks, B.WORKSHOP.find(w => w.id === 'wound').eff[0][1](2), 'Wound Tight puts 10^(1+2n) Ticks in the barrel');
  ok(s.tot.ticksRewind.isZero() && s.tot.ticks.eq(totBefore), 'start Ticks are not counted as earned');

  // the Pawl is never lost
  s = I.newState(0); s.pawl = true; s.tot.ticksRewind = BN.from(1e10); I.dirty(s);
  I.act(s, { k: 'rewind' });
  ok(s.pawl, 'first Rewind keeps the Pawl');

  // stage-resolved: crank momentum without a Pawl resets
  s = I.newState(0); s.crank.momentum = 0.8; s.tot.ticksRewind = BN.from(1e10); I.dirty(s);
  I.act(s, { k: 'rewind' });
  ok(s.crank.momentum === 0 && !s.pawl, 'no Pawl: momentum reset');
}

/* ====================================================================== */
section('Workshop pricing, max and locks');
{
  const defs = {}; B.WORKSHOP.forEach(w => { defs[w.id] = w; });
  const s = fresh();
  setRes(s, 'cogs', 1e12);
  // cost follows cost * growth^n
  ['mainspring', 'wound', 'fineoil', 'jewels', 'finecut', 'compound'].forEach(id => {
    const d = defs[id];
    for (let n = 0; n < 4; n++) {
      s.workshop[id] = n; I.dirty(s);
      bnEq(L.workshopCost(s, id), d.cost * Math.pow(d.growth, n), `${id} level ${n} costs cost*growth^n`);
      const c = I.costOf(s, { k: 'workshop', id });
      ok(c && c.res === 'cogs' && c.amt.eq(d.cost * Math.pow(d.growth, n)), `${id} costOf at ${n}`);
    }
    s.workshop[id] = 0;
  });
  ok(L.workshopCost(s, 'nope') === null, 'unknown id has no cost');
  ok(!I.can(s, { k: 'workshop', id: 'nope' }) && !I.act(s, { k: 'workshop', id: 'nope' }), 'unknown id cannot be bought');

  // buy one at a time, watch the Cogs drain: a budget of four levels and half the fifth
  const MS = defs.mainspring, msAt = (n) => MS.cost * Math.pow(MS.growth, n);
  const S4 = msAt(0) + msAt(1) + msAt(2) + msAt(3), BUDGET = S4 + msAt(4) / 2;
  const s2 = fresh();
  setRes(s2, 'cogs', BUDGET);
  let spent = 0;
  for (let n = 0; n < 4; n++) {
    const cost = msAt(n);
    ok(I.can(s2, { k: 'workshop', id: 'mainspring' }), `can buy mainspring #${n + 1}`);
    ok(I.act(s2, { k: 'workshop', id: 'mainspring' }), `bought mainspring #${n + 1}`);
    spent += cost;
    bnEq(s2.res.cogs, BUDGET - spent, 'Cogs drained by exactly the level cost');
    eq(s2.workshop.mainspring, n + 1, 'level recorded');
  }
  ok(!I.can(s2, { k: 'workshop', id: 'mainspring' }), 'cannot afford the 5th with half its price left');
  const inf = I.info(s2, { k: 'workshop', id: 'mainspring' });
  ok(inf.n === 0 && !inf.max && inf.locked === null, 'info: n 0, not maxed, not locked');
  ok(!I.act(s2, { k: 'workshop', id: 'mainspring' }) && s2.workshop.mainspring === 4 && Math.abs(s2.res.cogs.toNumber() - (BUDGET - S4)) < 1e-6, 'failed buy changes nothing');
  ok(I.costOf(s2, { k: 'workshop', id: 'mainspring' }).amt.eq(msAt(4)), 'costOf still shows the next level price');

  // max: the same budget buys exactly 4 levels (their geometric sum), the 5th would overshoot
  const s3 = fresh(); setRes(s3, 'cogs', BUDGET);
  const im = I.info(s3, { k: 'workshop', id: 'mainspring', n: 'max' });
  eq(im.n, 4, 'info reports 4 levels for max');
  ok(I.costOf(s3, { k: 'workshop', id: 'mainspring', n: 'max' }).amt.eq(S4), 'max cost is the geometric sum');
  eq(I.act(s3, { k: 'workshop', id: 'mainspring', n: 'max' }), 4, 'max buys 4 levels');
  eq(s3.workshop.mainspring, 4, 'level 4');
  bnEq(s3.res.cogs, BUDGET - S4, 'half the 5th level left');
  eq(I.info(s3, { k: 'workshop', id: 'mainspring', n: 10 }).n, 0, 'n:10 unaffordable now');
  setRes(s3, 'cogs', 1e20);
  eq(I.info(s3, { k: 'workshop', id: 'mainspring', n: 3 }).n, 3, 'n:3 with plenty of Cogs');
  eq(I.act(s3, { k: 'workshop', id: 'mainspring', n: 3 }), 3, 'buys exactly 3');
  eq(s3.workshop.mainspring, 7, 'level 7');
  // a huge budget on a growth-1 / max-1 item
  setRes(s3, 'cogs', 1e30);
  eq(I.act(s3, { k: 'workshop', id: 'hand', n: 'max' }), 1, 'one-off item buys exactly once at max');
  const ih = I.info(s3, { k: 'workshop', id: 'hand' });
  ok(ih.max && ih.n === 0 && !I.can(s3, { k: 'workshop', id: 'hand' }), 'one-off item reports maxed');
  ok(I.costOf(s3, { k: 'workshop', id: 'hand' }) === null && !I.act(s3, { k: 'workshop', id: 'hand' }), 'maxed: no cost, no buy');

  // level cap (wound has max 6): max never passes it
  setRes(s3, 'cogs', '1e60');
  eq(I.act(s3, { k: 'workshop', id: 'wound', n: 'max' }), defs.wound.max, 'max stops at the item cap');
  ok(I.info(s3, { k: 'workshop', id: 'wound' }).max, 'wound reports max at its cap');
  // a larger budget on the compound item: matches a hand-rolled sum
  const s4 = fresh(); setRes(s4, 'cogs', 123456789);
  let lvl = 0, pay = 0, c0 = defs.compound.cost, g = defs.compound.growth;
  while (pay + c0 * Math.pow(g, lvl) <= 123456789) { pay += c0 * Math.pow(g, lvl); lvl++; }
  eq(I.act(s4, { k: 'workshop', id: 'compound', n: 'max' }), lvl, `max matches a brute-force count (${lvl})`);
  ok(Math.abs(s4.res.cogs.toNumber() - (123456789 - pay)) < 1, 'and the remainder');

  // effects land in the mods
  const s5 = fresh(); setRes(s5, 'cogs', 10);
  I.act(s5, { k: 'workshop', id: 'hand' });
  eq(I.mods(s5).autoGears, 1, 'buying the Hand turns on the gear auto-buyer mod');

  // events and challenge lock
  const s6 = fresh(); setRes(s6, 'cogs', 10);
  const log = events(['buy'], () => I.act(s6, { k: 'workshop', id: 'mainspring' }));
  ok(log.length === 1 && log[0][1].k === 'workshop' && log[0][1].id === 'mainspring' && log[0][1].n === 1, 'buy event fired');
  s6.journeys.active = 'j6'; I.dirty(s6);
  const il = I.info(s6, { k: 'workshop', id: 'mainspring' });
  ok(il.locked && !I.can(s6, { k: 'workshop', id: 'mainspring' }) && !I.act(s6, { k: 'workshop', id: 'mainspring' }), 'Workshop sealed during a no-Workshop challenge');
}

/* ====================================================================== */
section('Overhaul gain and reset');
{
  const bp = (e) => Math.floor(Math.pow(10, (e - B.OVERHAUL_AT_E) / B.BP_DIV) * (1 + 1e-12));
  const gainTable = [40, 45, 59.99, 60, 80, 100, 140, 200].map(e => [e, bp(e)]);
  ok(bp(40) === 1 && bp(B.OVERHAUL_AT_E + B.BP_DIV) === 10 && bp(B.OVERHAUL_AT_E + B.BP_DIV - 0.01) === 9, 'one Blueprint at the threshold, ten one BP_DIV later');
  gainTable.forEach(([e, want]) => {
    const s = fresh(); s.tot.ticksOverhaul = BN.pow10(e); I.dirty(s);
    bnEq(L.bpGain(s), want, `Blueprints at 1e${e}`);
  });
  { const s = fresh(); s.tot.ticksOverhaul = BN.pow10(39.99); ok(!L.canOverhaul(s) && L.bpGain(s).isZero(), 'just under 1e40: nothing'); }
  { const s = fresh(); s.tot.ticksOverhaul = BN.pow10(80); s.creatures.beetle = true; s.workshop.mainspring = 0; I.dirty(s); bnEq(L.bpGain(s), Math.floor(Math.pow(10, 40 / B.BP_DIV) * B.CREATURES.find(c => c.id === 'beetle').eff[0][1]() * (1 + 1e-12)), 'Beetle multiplies Blueprint gain'); }

  const s = fresh();
  dirty(s);
  s.res.cogs = BN.from(500); s.tot.cogs = BN.from(900);
  s.workshop = { mainspring: 3, hand: 1 };
  s.built = 3; s.chambers = [1, 2, 0, 0]; s.mind.m1 = true;
  s.trains.heart[0].lvl = 4;
  s.res.blueprints = BN.from(5); s.tot.blueprints = BN.from(5);
  s.res.pulse = BN.from(77);
  s.counts.rewinds = 6; s.counts.overhauls = 0;
  s.journeys.done = { j1: true }; s.creatures.moth = true;
  s.time.rewind = 200; s.time.overhaul = 700; s.time.awaken = 800;
  s.tot.ticksRewind = BN.from(1e50); s.tot.ticksOverhaul = BN.pow10(60); s.tot.ticksAwaken = BN.pow10(60); s.tot.ticks = BN.pow10(61);
  s.res.ticks = BN.pow10(59);
  s.buffs = [{ id: 'surge', t: 9 }];
  I.dirty(s);
  const log = events(['reset', 'vertebra'], () => { ok(I.act(s, { k: 'overhaul' }), 'overhaul action succeeds'); });
  const rs = log.filter(e => e[0] === 'reset')[0][1];
  const G60 = bp(60);
  ok(rs.tier === 'overhaul' && rs.gain.eq(G60), 'reset event: ' + G60 + ' Blueprints');
  ok(!log.some(e => e[0] === 'vertebra'), 'no Vertebra events without the Spine');
  bnEq(s.res.blueprints, 5 + G60, 'Blueprints paid');
  bnEq(s.tot.blueprints, 5 + G60, 'tot.blueprints follows');
  ok(s.res.ticks.isZero() && s.tot.ticksRewind.isZero() && s.tot.ticksOverhaul.isZero(), 'Ticks and both tier totals reset');
  ok(s.tot.ticksAwaken.eq(BN.pow10(60)), 'tot.ticksAwaken kept');
  ok(s.res.cogs.isZero(), 'Cogs reset to M.startCogs (0)');
  ok(s.tot.cogs.eq(900), 'lifetime Cogs kept');
  ok(Object.keys(s.workshop).length === 0, 'Workshop reset');
  ok(levels(s)[0] === 1 && levels(s).slice(1).every(l => l === 0), 'main train reset');
  ok(s.trains.main[2].temper === 0 && s.globals.bell === 0, 'temper and globals reset (no keeps on an Overhaul)');
  ok(s.pawl, 'Pawl kept');
  eq(s.counts.rewinds, 6, 'counts.rewinds stays');
  eq(s.counts.overhauls, 1, 'counts.overhauls bumped');
  eq(s.time.overhaul, 0, 'overhaul clock zeroed'); eq(s.time.rewind, 0, 'a Rewind-style reset also zeroes the rewind clock'); eq(s.time.awaken, 800, 'awaken clock untouched');
  eq(s.stats.fastOverhaul, 700, 'fastest Overhaul recorded');
  ok(s.built === 3 && s.chambers[1] === 2 && s.mind.m1 && s.trains.heart[0].lvl === 4 && s.res.pulse.eq(77), 'body parts, Chambers, Mind, trains survive');
  ok(s.journeys.done.j1 && s.creatures.moth, 'Journeys and creatures survive');
  ok(s.buffs.length === 1, 'buffs untouched');
  ok(s.seen['unlock:overhaul'], 'seen flag set');

  // keeps: Vertebra 12 keeps the Workshop, 50 gives 1e6 starting Cogs, and Overhaul ignores keepLvl/keepGlobals/keepTemper
  const k = fresh(); dirty(k); vert(k, 70);
  k.workshop = { mainspring: 2, wound: 1 };
  k.res.cogs = BN.from(42);
  k.tot.ticksOverhaul = BN.pow10(40); I.dirty(k);
  I.act(k, { k: 'overhaul' });
  eq(JSON.stringify(k.workshop), JSON.stringify({ mainspring: 2, wound: 1 }), 'keepWorkshop (Vertebra 12) keeps the Workshop');
  bnEq(k.res.cogs, 1e6, 'startCogs (Vertebra 50) sets Cogs to 1e6');
  ok(k.globals.bell === 0 && k.trains.main[2].temper === 0, 'no Rewind keeps on an Overhaul');
  ok(k.trains.main.every(g => g.lvl === B.UNLOCK_LVL) && k.res.ticks.eq(B.WORKSHOP.find(w => w.id === 'wound').eff[0][1](1)),
    'but startGears 8 and the Wound Tight start Ticks still apply');
  eq(k.counts.overhauls, vertAt(70) + 1, 'lifetime Overhaul counter');

  // Vertebra events: crossing 1 and 2 when the Spine is built
  const V1 = B.VERTEBRAE[0].at, V2 = B.VERTEBRAE[1].at, V9 = B.VERTEBRAE[8].at;
  const v = fresh(); v.built = SPINE; v.counts.overhauls = V1 - 1; v.tot.ticksOverhaul = BN.pow10(40); I.dirty(v);
  let vlog = events(['vertebra'], () => I.act(v, { k: 'overhaul' }));
  ok(vlog.length === 1 && vlog[0][1].at === V1 && vlog[0][1].n === 1, 'reaching the first threshold crosses Vertebra 1');
  v.counts.overhauls = V2 - 1; v.tot.ticksOverhaul = BN.pow10(40); I.dirty(v);
  vlog = events(['vertebra'], () => I.act(v, { k: 'overhaul' }));
  ok(vlog.length === 1 && vlog[0][1].at === V2 && vlog[0][1].n === 2, 'the next threshold crosses Vertebra 2');
  v.counts.overhauls = V9 - 1; v.tot.ticksOverhaul = BN.pow10(40); I.dirty(v);
  vlog = events(['vertebra'], () => I.act(v, { k: 'overhaul' }));
  ok(vlog.length === 1 && vlog[0][1].at === V9 && vlog[0][1].n === 9, (V9 - 1) + ' -> ' + V9 + ' crosses the ninth Vertebra');
  v.counts.overhauls = 29; v.tot.ticksOverhaul = BN.pow10(40); I.dirty(v);
  vlog = events(['vertebra'], () => L.reset(v, 'overhaul', { noGain: true }));
  ok(vlog.length === 0 && v.counts.overhauls === 29, 'noGain resets cross nothing and bump nothing');

  // refused below threshold
  const r = fresh(); r.tot.ticksOverhaul = BN.pow10(39); I.dirty(r);
  ok(!I.can(r, { k: 'overhaul' }) && !I.act(r, { k: 'overhaul' }), 'Overhaul refused below 1e40');
}

/* ====================================================================== */
section('Awaken gain and reset');
{
  const mk = () => {
    const s = fresh();
    s.built = B.PARTS.length;
    I.sim.addRes(s, 'ticks', BN.pow10(B.CAP_E));        // clamps at the cap
    return s;
  };
  let s = mk();
  ok(L.canAwaken(s) && I.can(s, { k: 'awaken' }), 'Head built and Ticks at the cap: can Awaken');
  bnEq(L.sparkGain(s), 1, 'one Spark at the cap before Lucid');
  s.built = B.PARTS.length - 1; I.dirty(s);
  ok(!L.canAwaken(s) && !I.act(s, { k: 'awaken' }), 'Head not built: no');
  s = mk(); s.res.ticks = BN.pow10(B.CAP_E - 0.01); I.dirty(s);
  ok(!L.canAwaken(s), 'just under the cap: no');
  s.res.ticks = BN.pow10(B.CAP_E - 1e-8); I.dirty(s);
  ok(L.canAwaken(s), 'within the tolerance of the cap: yes');

  // multipliers: Whale x5 (+ its Ticks bonus), Dreams x2 each and Dream of Waking x10
  s = mk(); s.creatures.whale = true; I.dirty(s);
  bnEq(L.sparkGain(s), 5, 'Whale x5');
  s.dreams.done = { d1: true, d2: true }; I.dirty(s);
  bnEq(L.sparkGain(s), 5 * 4, 'two Dreams cleared: x2 each');
  s.dreams.done.d8 = true; I.dirty(s);
  bnEq(L.sparkGain(s), 5 * 8 * 10, 'Dream of Waking x10 on top of x2');
  // Lucid
  s = mk(); s.lucid = true; s.tot.ticksAwaken = BN.pow10(308 + 150 * 2); I.dirty(s);
  bnEq(L.sparkGain(s), 100, 'Lucid: 10^((log10 T - 308) / 150)');
  s.tot.ticksAwaken = BN.pow10(308); I.dirty(s);
  bnEq(L.sparkGain(s), 1, 'Lucid at 1e308 pays 1');

  // reset
  s = mk();
  dirty(s);
  s.res.cogs = BN.from(500); s.res.blueprints = BN.from(40); s.tot.blueprints = BN.from(40);
  s.res.pulse = BN.from(7); s.res.steam = BN.from(8); s.res.grip = BN.from(9); s.res.reach = BN.from(10); s.res.miles = BN.from(11); s.res.thought = BN.from(12);
  s.tot.steam = BN.from(88);
  s.workshop = { mainspring: 3, hand: 1 };
  s.chambers = [3, 2, 1, 1]; s.mind = { m1: true, m2: true };
  s.counts.overhauls = vertAt(16) + 1; s.counts.rewinds = 9;          // past the "all eight gears at level 10" Vertebra
  s.warp.on = true; s.warp.factor = 5;
  s.journeys.done = { j1: true }; s.dreams.done = { d1: true }; s.creatures.moth = true; s.lucid = false;
  s.stats.bestRateE = 44; s.stats.maxTicksE = 308; s.settings.notation = 'sci';
  s.trains.heart.forEach((g, i) => { g.lvl = 3 + i; g.mult = BN.from(10); g.teeth = BN.from(5); g.revs = BN.from(5); });
  s.trains.head[0].lvl = 9;
  s.time.rewind = 500; s.time.overhaul = 600; s.time.awaken = 4000;
  s.tot.ticksRewind = BN.pow10(300); s.tot.ticksOverhaul = BN.pow10(300); s.tot.ticksAwaken = BN.pow10(B.CAP_E);
  s.buffs = [{ id: 'frenzy', t: 3 }];
  I.dirty(s);
  const log = events(['reset'], () => { ok(I.act(s, { k: 'awaken' }), 'awaken action succeeds'); });
  ok(log.length === 1 && log[0][1].tier === 'awaken' && log[0][1].gain.eq(2), 'reset event with the Sparks (x2 for one Dream)');
  bnEq(s.res.sparks, 2, 'Sparks paid'); bnEq(s.tot.sparks, 2, 'tot.sparks');
  eq(s.counts.awakens, 1, 'counts.awakens'); eq(s.counts.rewinds, 9, 'counts.rewinds stays');
  ok(s.res.ticks.isZero() && s.tot.ticksRewind.isZero() && s.tot.ticksOverhaul.isZero() && s.tot.ticksAwaken.isZero(), 'every tier total reset');
  ok(s.res.cogs.isZero() && s.res.blueprints.isZero(), 'Cogs and Blueprints reset');
  ok(s.res.pulse.isZero() && s.res.steam.isZero() && s.res.grip.isZero() && s.res.reach.isZero() && s.res.miles.isZero() && s.res.thought.isZero(), 'all body resources reset');
  ok(s.tot.steam.eq(88) && s.tot.blueprints.eq(40 + 0), 'lifetime totals kept');
  eq(s.built, 0, 'built = 0');
  ok(Object.keys(B.TRAINS).every(id => s.trains[id].every(g => g.lvl === 0 && g.mult.eq(1) && g.teeth.isZero() && g.revs.isZero())), 'every body train reset');
  ok(Object.keys(s.workshop).length === 0, 'Workshop wiped');
  ok(s.chambers.every(c => c === 0), 'Chambers reset (no Fox)');
  ok(Object.keys(s.mind).length === 0, 'Mind reset (no Owl)');
  eq(s.counts.overhauls, 0, 'Overhaul count reset (no Owl)');
  ok(!s.warp.on, 'warp off');
  ok(s.trains.main.every((g, i) => g.lvl === (i === 0 ? 1 : 0) && g.mult.eq(1) && g.teeth.isZero() && g.temper === 0) && s.globals.oil === 0,
    'main train reset (no Owl: the Vertebrae are wiped, so their startGears no longer seed the new run)');
  ok(s.journeys.done.j1 && s.dreams.done.d1 && s.creatures.moth && s.lucid === false, 'Journeys, Dreams, creatures survive');
  ok(s.stats.bestRateE === 44 && s.stats.maxTicksE === 308 && s.settings.notation === 'sci', 'stats and settings survive');
  ok(s.buffs.length === 1 && s.pawl, 'buffs and Pawl survive');
  eq(s.time.awaken, 0, 'awaken clock zeroed'); eq(s.stats.fastAwaken, 4000, 'fastest Awaken recorded');
  ok(s.seen['unlock:awaken'], 'seen flag');

  // keeps: Owl (Mind + Spine), Fox (Chambers); Journey-based Workshop keep does not apply to Awaken
  s = mk(); s.workshop = { mainspring: 1 };
  s.chambers = [3, 2, 1, 1]; s.mind = { m1: true }; s.counts.overhauls = 30; s.built = B.PARTS.length;
  s.creatures.owl = true; s.creatures.fox = true; I.dirty(s);
  I.act(s, { k: 'awaken' });
  ok(s.chambers.join() === '3,2,1,1', 'Fox keeps the Chambers');
  ok(s.mind.m1 === true, 'Owl keeps the Mind');
  eq(s.counts.overhauls, 30, 'Owl keeps the Spine count');
  ok(Object.keys(s.workshop).length === 0, 'Workshop is wiped even with keeps');
  bnEq(s.res.sparks, 1, 'one Spark');

  // noGain: same wipe, nothing paid or counted
  s = mk(); s.counts.overhauls = 5; I.dirty(s);
  const lg = events(['reset'], () => { L.reset(s, 'awaken', { noGain: true }); });
  ok(s.res.sparks.isZero() && s.counts.awakens === 0 && s.stats.fastAwaken === 0 && s.built === 0 && s.counts.overhauls === 0, 'noGain Awaken wipes without paying or counting');
  ok(lg.length === 1 && lg[0][1].gain.isZero(), 'noGain reset event has a zero gain');
  s = mk(); s.counts.rewinds = 3; s.tot.ticksRewind = BN.from(1e12); I.dirty(s);
  L.reset(s, 'rewind', { noGain: true });
  ok(s.res.cogs.isZero() && s.counts.rewinds === 3 && s.tot.ticksRewind.isZero(), 'noGain Rewind: reset, no Cogs, no count');
}

/* ====================================================================== */
section('setAuto');
{
  const s = fresh();
  ok(I.act(s, { k: 'setAuto', key: 'rewind', patch: { on: true, mode: 'time', value: 45 } }), 'setAuto succeeds');
  ok(s.auto.rewind.on === true && s.auto.rewind.mode === 'time' && s.auto.rewind.value === 45, 'patch merged');
  I.act(s, { k: 'setAuto', key: 'rewind', patch: { mode: 'banana', value: -3 } });
  ok(s.auto.rewind.mode === 'time' && s.auto.rewind.value === 45, 'junk mode/value ignored');
  I.act(s, { k: 'setAuto', key: 'rewind', patch: { value: '12.5' } });
  eq(s.auto.rewind.value, 12.5, 'numeric strings are coerced');
  I.act(s, { k: 'setAuto', key: 'gears', patch: { on: false, t: 99, evil: 1 } });
  ok(s.auto.gears.on === false && s.auto.gears.t === 0 && !('evil' in s.auto.gears), 'only on/mode/value are settable');
  ok(!I.act(s, { k: 'setAuto', key: 'warp9', patch: { on: true } }) && !I.can(s, { k: 'setAuto', key: 'nope', patch: {} }), 'unknown key refused');
  ok(I.can(s, { k: 'setAuto', key: 'overhaul', patch: { on: true } }), 'can set a known key');
  I.act(s, { k: 'setAuto', key: 'overhaul', patch: { on: true, mode: 'gain', value: 3 } });
  ok(s.auto.overhaul.on && s.auto.overhaul.value === 3, 'overhaul setting stored');
}

/* ====================================================================== */
section('automation: gears, globals, Temper');
{
  // nothing installed: nothing is bought
  let s = fresh(); give(s, 1e6); s.trains.main[0].lvl = 10;
  run(s, 5);
  ok(s.trains.main[0].lvl === 10 && s.trains.main[1].lvl === 0, 'without a Hand, nothing is bought');

  // the Hand: 1 level per gear per pass, innermost first, once per AUTO_INTERVAL
  s = fresh(); s.workshop.hand = 1; s.trains.main[0].lvl = 10; give(s, 1e9); I.dirty(s);
  run(s, B.AUTO_INTERVAL * 0.9);
  eq(s.trains.main[0].lvl, 10, 'no pass before the interval has elapsed');
  run(s, B.AUTO_INTERVAL * 0.2);
  eq(s.trains.main[0].lvl, 11, 'one pass: Heart +1');
  eq(s.trains.main[1].lvl, 1, 'one pass: Second Wheel +1 (unlocked at Heart 10)');
  eq(s.trains.main[2].lvl, 0, 'Third Wheel still locked');
  run(s, B.AUTO_INTERVAL);
  eq(s.trains.main[0].lvl, 12, 'next pass: Heart 12');
  eq(s.trains.main[1].lvl, 2, 'Second Wheel 2');

  // off switch
  I.act(s, { k: 'setAuto', key: 'gears', patch: { on: false } });
  const l0 = s.trains.main[0].lvl;
  run(s, 5);
  eq(s.trains.main[0].lvl, l0, 'auto.gears.on = false stops the buyer');
  I.act(s, { k: 'setAuto', key: 'gears', patch: { on: true } });
  run(s, 3);
  ok(s.trains.main[0].lvl > l0, 'and it resumes');

  // broke: no spending, no crash
  s = fresh(); s.pawl = false; s.workshop.hand = 1; s.trains.main[0].lvl = 3; I.dirty(s);
  run(s, 5);
  eq(s.trains.main[0].lvl, 3, 'no Ticks, no purchases');

  // big step: at most MAX passes (20) per step
  s = fresh(); s.workshop.hand = 1; s.trains.main[0].lvl = 1; give(s, 1e30); I.dirty(s);
  I.sim.step(s, 200);
  eq(s.trains.main[0].lvl, 21, 'a 200 s step runs at most 20 passes (Heart 1 -> 21)');
  eq(s.auto.gears.t < B.AUTO_INTERVAL + 1e-9 && s.auto.gears.t >= 0, true, 'backlog dropped, timer sane');

  // never past the cap
  s = fresh(); s.workshop.hand = 1; s.trains.main[0].lvl = 24; give(s, 1e30); I.dirty(s);
  run(s, 10);
  ok(s.trains.main[0].lvl === B.BASE_CAP, 'automation never buys past the level cap');

  // globals: the Apprentice
  s = fresh(); s.workshop.apprentice = 1; give(s, 1e6); I.dirty(s);
  run(s, B.AUTO_INTERVAL * 1.1);
  ok(B.GLOBAL_ORDER.every(id => s.globals[id] === 1), 'one pass: one level of every global, in order');
  s.workshop.apprentice = 1; setRes(s, 'ticks', 0); run(s, 3);
  ok(B.GLOBAL_ORDER.every(id => s.globals[id] === 1), 'broke: no more globals');
  I.act(s, { k: 'setAuto', key: 'globals', patch: { on: false } }); give(s, 1e9);
  run(s, 3);
  ok(B.GLOBAL_ORDER.every(id => s.globals[id] === 1), 'globals toggle off');

  // innermost first: with Ticks for exactly two things, the cheaper inner gear comes first
  s = fresh(); s.workshop.hand = 1; s.trains.main[0].lvl = 10; give(s, B.GEARS[0].baseCost * Math.pow(B.GEARS[0].growth, 10) * 1.01); I.dirty(s);   // one Heart level, not the Second Wheel too
  run(s, B.AUTO_INTERVAL * 1.1);
  ok(s.trains.main[0].lvl === 11 && s.trains.main[1].lvl === 0, 'innermost gear is served first when Ticks run short');

  // Temper
  s = fresh(); s.built = 4; s.res.reach = BN.from(1e3); s.trains.main[0].lvl = B.BASE_CAP; I.dirty(s);
  eq(I.mods(s).autoTemper, 1, 'Reach unlocks auto-Temper');
  run(s, B.AUTO_INTERVAL * 1.1);
  ok(s.trains.main[0].temper === 1 && s.trains.main[0].lvl === B.TEMPER_DROP, 'auto-Temper tempers a gear at cap');
  I.act(s, { k: 'setAuto', key: 'temper', patch: { on: false } });
  s.trains.main[0].lvl = B.BASE_CAP + B.TEMPER_CAP_ADD; I.dirty(s);
  run(s, B.AUTO_INTERVAL * 2);
  ok(s.trains.main[0].temper === 1, 'auto-Temper toggle off');

  // noAuto challenge kills it all
  s = fresh(); s.workshop.hand = 1; s.trains.main[0].lvl = 1; give(s, 1e9); s.journeys.active = 'j6'; I.dirty(s);
  run(s, 5);
  eq(s.trains.main[0].lvl, 1, 'Barehanded: no auto-buyers run');
}

section('automation: bulk, instant, body');
{
  // Vertebra 25 -> autoBulk (and autoGears, autoGlobals): one pass buys the gears to their caps and shares globals
  let s = fresh(); vert(s, 25); give(s, 1e40); s.trains.main[0].lvl = 1; I.dirty(s);
  eq(I.mods(s).autoBulk, 1, 'autoBulk from Vertebra 25');
  run(s, B.AUTO_INTERVAL * 1.1);
  ok(s.trains.main[0].lvl === B.BASE_CAP, 'bulk: Heart straight to its cap in one pass');
  ok(s.trains.main[1].lvl === B.BASE_CAP, 'bulk: the next gear too');
  ok(B.GLOBAL_ORDER.every(id => s.globals[id] > 1), 'bulk: every global got a share, none swallowed the budget (' + JSON.stringify(s.globals) + ')');
  ok(s.res.ticks.gt(0), 'some Ticks are left over');

  // Fox: autoInt 0 -> a pass every step
  s = fresh(); s.workshop.hand = 1; s.creatures.fox = true; s.trains.main[0].lvl = 1; give(s, 1e9); I.dirty(s);
  eq(I.mods(s).autoInt, 0, 'Fox sets autoInt to 0');
  I.sim.step(s, B.STEP);
  eq(s.trains.main[0].lvl >= 2, true, 'a pass in the very first step');
  const l1 = s.trains.main[0].lvl;
  I.sim.step(s, B.STEP);
  ok(s.trains.main[0].lvl > l1 || s.trains.main[0].lvl >= B.BASE_CAP, 'and another in the next');

  // body trains (Moth) and parts (Beetle): guarded when absent, called when present
  s = fresh(); s.creatures.moth = true; s.creatures.beetle = true; s.built = 1; setRes(s, 'blueprints', 1e6); I.dirty(s);
  eq(I.mods(s).autoTrains, 1, 'Moth: autoTrains');
  delete I.actions.build;
  let threw = false;
  try { run(s, 3); } catch (e) { threw = true; console.error(e); }
  ok(!threw, 'no build action registered: automation does not throw');
  ok(s.trains.heart[0].lvl > 0, 'Moth buys body-train gears');
  ok(s.trains.heart[1].lvl === 0 || s.trains.heart[0].lvl >= B.TRAIN_UNLOCK_LVL, 'body gear k unlocks only when k-1 reaches TRAIN_UNLOCK_LVL');
  run(s, 60);
  ok(s.trains.heart[0].lvl >= B.TRAIN_UNLOCK_LVL && s.trains.heart[1].lvl > 0, 'outer body gear unlocked and bought');
  ok(s.trains.lungs.every(g => g.lvl === 0), 'unbuilt trains untouched');
  let builds = 0;
  I.actions.build = function (st) { if (st.built >= B.PARTS.length) return false; st.built++; builds++; return true; };
  I.cans.build = function (st) { return st.built < B.PARTS.length; };
  run(s, B.AUTO_INTERVAL * 1.1);
  eq(builds, B.PARTS.length - 1, 'Beetle builds every remaining part (stub)');
  I.act(s, { k: 'setAuto', key: 'parts', patch: { on: false } });
  s.built = 0; builds = 0; I.dirty(s);
  run(s, 3);
  eq(builds, 0, 'auto.parts.on = false');
  delete I.actions.build; delete I.cans.build;
}

section('automation: Rewind / Overhaul');
{
  const armed = (s, tier, patch) => {
    s.built = 4; s.res.reach = BN.from('1e12'); I.dirty(s);
    I.act(s, { k: 'setAuto', key: tier, patch: Object.assign({ on: true }, patch) });
  };
  eq((() => { const s = fresh(); s.built = 4; s.res.reach = BN.from(1e12); I.dirty(s); const M = I.mods(s); return M.autoRewind + M.autoOverhaul + M.autoTemper; })(), 3, 'Reach 1e12 unlocks all three auto flags');
  // gain mode
  let s = fresh(); armed(s, 'rewind', { mode: 'gain', value: 2 });
  s.tot.ticksRewind = BN.from(4e10); s.time.rewind = 0; I.dirty(s);
  const lg = events(['reset'], () => { run(s, 0.3); });
  eq(lg.length, 0, 'never in the first 0.5 s of a run');
  run(s, 1.2);
  eq(s.counts.rewinds, 1, 'auto-Rewind fires once the run is 0.5 s old and the gain meets the target');
  bnEq(s.res.cogs, 2, 'paid 2 Cogs');
  // now gain must reach max(1, 2 x 2 Cogs) = 4  -> T >= 1.6e11
  s.tot.ticksRewind = BN.from(1.5e11); s.time.rewind = 5; I.dirty(s);
  run(s, 2);
  eq(s.counts.rewinds, 1, 'gain 3 < 2 x 2 Cogs: waits');
  s.tot.ticksRewind = BN.from(1.6e11); I.dirty(s);
  run(s, 2);
  eq(s.counts.rewinds, 2, 'gain 4 >= 2 x 2 Cogs: fires');
  bnEq(s.res.cogs, 6, 'Cogs 6');
  // value 0.5 with 100 cogs: floor at 1
  s = fresh(); armed(s, 'rewind', { mode: 'gain', value: 0.001 }); s.res.cogs = BN.from(10); s.tot.ticksRewind = BN.from(1e10); s.time.rewind = 3; I.dirty(s);
  run(s, 1.2);
  eq(s.counts.rewinds, 1, 'the target never drops below 1 Cog');
  s = fresh(); armed(s, 'rewind', { mode: 'gain', value: 2 }); s.tot.ticksRewind = BN.from(9e9); s.time.rewind = 3; I.dirty(s);
  run(s, 2);
  eq(s.counts.rewinds, 0, 'below REWIND_AT never fires');
  // off
  s = fresh(); s.built = 4; s.res.reach = BN.from(1e12); s.tot.ticksRewind = BN.from(1e12); s.time.rewind = 9; I.dirty(s);
  run(s, 3);
  eq(s.counts.rewinds, 0, 'auto-Rewind is off by default');
  // time mode
  s = fresh(); armed(s, 'rewind', { mode: 'time', value: 30 });
  s.tot.ticksRewind = BN.from(1e10); s.time.rewind = 20; I.dirty(s);
  run(s, 5);
  eq(s.counts.rewinds, 0, 'time mode: 25 s < 30 s');
  run(s, 6);
  eq(s.counts.rewinds, 1, 'time mode: fires at 30 s');
  // without the Reach flag nothing happens even if armed
  s = fresh(); s.auto.rewind = { on: true, mode: 'gain', value: 2 }; s.tot.ticksRewind = BN.from(1e12); s.time.rewind = 9; I.dirty(s);
  run(s, 3);
  eq(s.counts.rewinds, 0, 'not owned: not run');

  // Overhaul
  s = fresh(); armed(s, 'overhaul', { mode: 'gain', value: 2 });
  s.tot.ticksOverhaul = BN.pow10(40); s.time.overhaul = 5; I.dirty(s);
  run(s, 2);
  eq(s.counts.overhauls, 1, 'auto-Overhaul fires');
  bnEq(s.res.blueprints, 1, '1 Blueprint');
  const eFor = (g) => B.OVERHAUL_AT_E + B.BP_DIV * Math.log10(g);           // the Ticks exponent that pays g Blueprints
  s.tot.ticksOverhaul = BN.pow10(eFor(3.2)); s.time.overhaul = 5; I.dirty(s);     // gain 3 vs 2 x 1
  run(s, 2);
  eq(s.counts.overhauls, 2, 'gain 3 >= max(1, 2 x 1): fires again');
  s.tot.ticksOverhaul = BN.pow10(eFor(10.01)); s.time.overhaul = 5; I.dirty(s);     // gain 10 vs 2 x 4 = 8
  run(s, 2);
  eq(s.counts.overhauls, 3, 'gain 10 >= 2 x 4');
  s.tot.ticksOverhaul = BN.pow10(eFor(10.01)); s.time.overhaul = 5; I.dirty(s);     // gain 10 vs 2 x 14 = 28
  run(s, 2);
  eq(s.counts.overhauls, 3, 'gain 10 < 2 x 14: waits');
  // not mid-Journey
  s = fresh(); armed(s, 'overhaul', { mode: 'gain', value: 1 });
  s.tot.ticksOverhaul = BN.pow10(45); s.time.overhaul = 5; s.journeys.active = 'j1'; I.dirty(s);
  run(s, 2);
  eq(s.counts.overhauls, 0, 'auto-Overhaul holds off during a Journey');
  s.journeys.active = null; I.dirty(s); run(s, 2);
  eq(s.counts.overhauls, 1, 'and fires after it');
  // Overhaul takes priority over Rewind when both are due
  s = fresh(); armed(s, 'overhaul', { mode: 'gain', value: 1 }); armed(s, 'rewind', { mode: 'gain', value: 1 });
  s.tot.ticksOverhaul = BN.pow10(40); s.tot.ticksRewind = BN.pow10(40); s.time.overhaul = 5; s.time.rewind = 5; I.dirty(s);
  run(s, 2);
  ok(s.counts.overhauls === 1 && s.counts.rewinds === 0, 'both due: only the Overhaul (it contains a Rewind)');

  // offline: events are muted, state still changes
  s = fresh(); armed(s, 'rewind', { mode: 'gain', value: 2 }); s.tot.ticksRewind = BN.from(4e10); s.time.rewind = 5; s._offline = true; I.dirty(s);
  const ol = events(['reset', 'buy'], () => { run(s, 2); });
  ok(ol.length === 0 && s.counts.rewinds === 1, 'offline: auto-Rewind happens silently');
}

section('unlock events');
{
  const s = fresh();
  const log = events(['unlock'], () => {
    run(s, 1);
    ok(!s.seen['unlock:rewind'], 'nothing yet');
    give(s, 1e10);
    run(s, 0.2);
    run(s, 1);
    give(s, BN.pow10(40));
    run(s, 0.2);
    s.built = B.PARTS.length; give(s, BN.pow10(B.CAP_E)); run(s, 0.2);
    run(s, 2);
  });
  eq(log.map(e => e[1].what).join(','), 'rewind,overhaul,awaken', 'each layer announces itself once, in order');
  const s2 = fresh(); s2.counts.rewinds = 2; s2.tot.ticksRewind = BN.from(1e12);
  const l2 = events(['unlock'], () => run(s2, 1));
  eq(l2.length, 0, 'a layer already used is not announced again');
  ok(s2.seen['unlock:rewind'] === true, 'but it is marked');
}

section('determinism and sanity');
{
  const a = fresh(), b = fresh();
  [a, b].forEach(s => { s.workshop.hand = 1; s.workshop.apprentice = 1; give(s, 1e8); s.trains.main[0].lvl = 10; I.dirty(s); });
  run(a, 30); run(b, 30);
  ok(JSON.stringify(a) === JSON.stringify(b), 'identical runs give identical states');
  // a long scripted session: no NaN, no negative, resets keep everything finite
  const s = fresh();
  s.workshop.hand = 1; s.workshop.apprentice = 1; I.dirty(s);
  let rewinds = 0;
  for (let k = 0; k < 40; k++) {
    give(s, 3e10 * (k + 1));
    run(s, 20);
    if (L.canRewind(s)) { const cogs = s.res.cogs; I.act(s, { k: 'rewind' }); rewinds++; ok(s.res.cogs.gt(cogs), 'Rewind always pays at least 1 Cog'); }
    const spend = L.workshopCost(s, 'mainspring');
    if (I.can(s, { k: 'workshop', id: 'mainspring' })) I.act(s, { k: 'workshop', id: 'mainspring' });
    ok(spend && s.res.cogs.m >= 0, 'sane Cogs');
  }
  ok(rewinds > 5 && s.workshop.mainspring > 0, 'a scripted session rewinds repeatedly and spends Cogs (' + rewinds + ' rewinds, mainspring ' + s.workshop.mainspring + ')');
  const bad = [];
  (function walk(v, w) {
    if (typeof v === 'number') { if (!Number.isFinite(v)) bad.push(w); return; }
    if (!v || typeof v !== 'object') return;
    if (v instanceof BN.BN) { if (!(v.m === 0 ? v.e === 0 : v.m >= 1 && v.m < 10) || !Number.isInteger(v.e)) bad.push(w); return; }
    Object.keys(v).forEach(k => walk(v[k], w + '.' + k));
  })(I.util.clone(s), 's');
  ok(bad.length === 0, 'no NaN / Infinity / malformed BN anywhere in the state: ' + bad.slice(0, 3).join(', '));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
