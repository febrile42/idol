#!/usr/bin/env node
/* idol — layers test: Rewind / Overhaul / Awaken gains and resets, keeps, Workshop pricing, setAuto, automation.
   Requires src 00, 01, 02, 03, 04, 05 (06 is loaded by the last section only). Exits non-zero on any failure. */
'use strict';
const path = require('path');
const src = n => path.join(__dirname, '..', 'src', n);
['00-bignum.js', '01-format.js', '02-balance.js', '03-state.js', '04-sim.js', '05-layers.js'].forEach(f => require(src(f)));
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
function nearBN(a, b, rel, msg) {
  a = BN.from(a); b = BN.from(b);
  if (a.isZero() || b.isZero()) { ok(a.isZero() && b.isZero(), `${msg} (got ${a}, want ${b})`); return; }
  ok(Math.abs(a.log10() - b.log10()) <= rel, `${msg} (got ${a}, want ${b})`);
}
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
/* tests name a Vertebra by its original threshold (1, 2, 3 ... 100), whose place is its `was`; the marks and their order live in BAL */
const VERT_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20, 25, 30, 35, 40, 50, 60, 70, 80, 90, 100];
function vertAt(slot) { const k = VERT_SLOTS.indexOf(slot); if (k < 0) throw new Error('no Vertebra slot ' + slot); return B.VERTEBRAE.find(v => v.was === k + 1).atE; }
function vert(s, slot) { s.built = Math.max(s.built, SPINE); s.tot.blueprintsAw = BN.pow10(vertAt(slot)); I.dirty(s); }
function fitGears(s) { s.autoOwn.gears = s.autoOwn.gears.map(() => true); I.dirty(s); }
function fitGlobals(s) { for (const id in s.autoOwn.globals) s.autoOwn.globals[id] = true; I.dirty(s); }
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
  let s = fresh(); dirty(s); vert(s, 2); s.trains.main.forEach(g => { g.lvl = 0; }); s.tot.ticksRewind = BN.from(1e10); I.dirty(s);  // no levels, so keepLvl adds nothing
  I.act(s, { k: 'rewind' });
  ok(s.globals.bell === 3 && s.globals.ratchet === 2 && s.globals.oil === 4 && s.globals.esc === 1, 'keepGlobals keeps every global');
  const sg = I.mods(s).startGears;
  eq(sg, 2, 'set-up: startGears 2, and keepGlobals with it');
  eq(JSON.stringify(levels(s)), JSON.stringify([0, 1, 2, 3, 4, 5, 6, 7].map(i => i < sg ? 10 : 0)), 'startGears: that many gears at level 10, the rest empty');
  ok(s.trains.main[2].temper === 0, 'temper not kept without keepTemper');

  // keepTemper (Vertebra 7): metal stays, levels do not
  s = fresh(); dirty(s); vert(s, 7); s.trains.main[6].temper = 1; const gl = s.trains.main[6].lvl; s.tot.ticksRewind = BN.from(1e10); I.dirty(s);
  I.act(s, { k: 'rewind' });
  eq(s.trains.main[2].temper, 2, 'keepTemper keeps Tempered metal');
  eq(s.trains.main[6].temper, 1, 'on every gear');
  eq(s.trains.main[6].lvl, Math.min(gl, I.mods(s).keepLvl), 'the gear level only as far as keepLvl');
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
  eq(I.mods(s5).autoInt, 0.5, 'buying the Hand makes auto-buyers twice as fast');
  ok(I.mods(s5).autoGears === 0 && I.mods(s5).autoGlobals === 0, 'and installs no auto-buyer by itself');
  setRes(s5, 'cogs', 100); I.act(s5, { k: 'workshop', id: 'apprentice' });
  eq(I.mods(s5).autoInt, 0.25, 'the Apprentice halves the interval again');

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
  eq(k.counts.overhauls, 1, 'lifetime Overhaul counter');
  ok(k.tot.blueprintsAw.gte(BN.pow10(vertAt(70))), 'the Overhaul added its Blueprints on top of the lit Vertebra level');

  // Vertebra events: an Overhaul whose Blueprint gain carries blueprintsAw across a threshold
  const E1 = B.VERTEBRAE[0].atE, E2 = B.VERTEBRAE[1].atE, E9 = B.VERTEBRAE[8].atE;
  const v = fresh(); v.built = SPINE; v.tot.ticksOverhaul = BN.pow10(B.OVERHAUL_AT_E + B.BP_DIV * 7); I.dirty(v);
  const g1 = L.bpGain(v);
  const setNear = e => { v.tot.blueprintsAw = BN.pow10(e).sub(1).sub(g1.mul(0.5)); v.tot.ticksOverhaul = BN.pow10(B.OVERHAUL_AT_E + B.BP_DIV * 7); I.dirty(v); };
  ok(g1.gt(0) && BN.pow10(E1).sub(1).lt(g1.mul(1e6)), 'set-up: the Overhaul pays a usable Blueprint gain');
  v.tot.blueprintsAw = BN.ZERO; setNear(E1);
  let vlog = events(['vertebra'], () => I.act(v, { k: 'overhaul' }));
  ok(vlog.length === 1 && vlog[0][1].at === E1 && vlog[0][1].n === 1, 'crossing the first threshold lights Vertebra 1');
  setNear(E2);
  vlog = events(['vertebra'], () => I.act(v, { k: 'overhaul' }));
  ok(vlog.length === 1 && vlog[0][1].at === E2 && vlog[0][1].n === 2, 'the next threshold crosses Vertebra 2');
  setNear(E9);
  vlog = events(['vertebra'], () => I.act(v, { k: 'overhaul' }));
  ok(vlog.length === 1 && vlog[0][1].at === E9 && vlog[0][1].n === 9, 'crossing the ninth threshold lights Vertebra 9');
  setNear(E9);
  vlog = events(['vertebra'], () => L.reset(v, 'overhaul', { noGain: true }));
  ok(vlog.length === 0 && !v.tot.blueprintsAw.isZero(), 'noGain resets cross nothing');
  // without the Spine built, nothing is emitted
  const nb = fresh(); nb.built = SPINE - 1; nb.tot.ticksOverhaul = BN.pow10(40); I.dirty(nb);
  nb.tot.blueprintsAw = BN.pow10(E1).sub(1).sub(L.bpGain(nb).mul(0.5)).max(BN.ZERO);
  ok(events(['vertebra'], () => I.act(nb, { k: 'overhaul' })).length === 0, 'no vertebra events before the Spine is built');

  // one large Overhaul lights several Vertebrae at once: one event per Vertebra crossed
  const big = fresh(); big.built = SPINE; big.tot.ticksOverhaul = BN.pow10(B.OVERHAUL_AT_E + B.BP_DIV * 9.5); I.dirty(big);
  const gb = L.bpGain(big), eb = gb.l1p();
  const crossed = B.VERTEBRAE.map((x, k) => k).filter(k => B.VERTEBRAE[k].atE <= eb);
  ok(crossed.length >= 2, 'set-up: one large Overhaul crosses several Vertebrae (' + crossed.length + ')');
  const blog = events(['vertebra'], () => I.act(big, { k: 'overhaul' }));
  ok(blog.length === crossed.length && blog.every((e, i) => e[1].n === crossed[i] + 1 && e[1].at === B.VERTEBRAE[crossed[i]].atE), 'one vertebra event per Vertebra crossed, in order');
  ok(big.tot.blueprintsAw.l1p() >= B.VERTEBRAE[crossed[crossed.length - 1]].atE, 'and the earned Blueprints stand at the last one crossed');

  // spamming minimal Overhauls does not light Vertebrae beyond the Blueprints earned
  const sp = fresh(); sp.built = SPINE; I.dirty(sp);
  sp.tot.ticksOverhaul = BN.pow10(B.OVERHAUL_AT_E); I.dirty(sp);
  ok(L.bpGain(sp).eq(1), 'set-up: a minimal Overhaul pays exactly 1 Blueprint');
  let spam = 0;
  for (let n = 0; n < 200; n++) { sp.tot.ticksOverhaul = BN.pow10(B.OVERHAUL_AT_E); I.dirty(sp); if (I.act(sp, { k: 'overhaul' })) spam++; }
  eq(spam, 200, 'spam: 200 Overhauls went through');
  eq(sp.counts.overhauls, 200, 'spam: the Overhaul counter reads 200');
  nearBN(sp.tot.blueprintsAw, 200, 1e-9, 'spam: blueprintsAw is the 200 Blueprints earned');
  const impl = B.VERTEBRAE.filter(x => x.atE <= Math.log10(201)).length;
  eq(impl, 0, 'set-up: 200 Blueprints are far below the first mark');
  eq(B.VERTEBRAE.filter(x => x.atE <= sp.tot.blueprintsAw.l1p()).length, impl, 'spam: lit count follows log10(1 + 200), not the 200 Overhauls');
  ok(!I.mods(sp).autoGears && !I.mods(sp).startGears, 'spam: 200 tiny Overhauls light nothing');
  /* one at a time, and never a step backwards */
  const cost = Math.log10(B.PARTS[SPINE - 1].cost);
  eq(B.VERTEBRAE.filter(x => x.atE <= cost).length, 1, 'exactly one Vertebra lights with the Spine');
  ok(B.VERTEBRAE.every((x, k) => !k || x.at >= B.VERTEBRAE[k - 1].at * 1.15), 'every later mark is at least 15% past the one before');
  ['startGears', 'keepLvl'].forEach(key => { const l = B.VERTEBRAE.filter(x => x.eff[0][0] === key).map(x => x.eff[0][1]()); ok(l.every((x, k) => !k || x > l[k - 1]), key + ' only ever grows: ' + l); });
  ok(B.VERTEBRAE.findIndex(x => x.eff[0][0] === 'keepTemper') > B.VERTEBRAE.findIndex(x => x.eff[0][0] === 'keepLvl'), 'kept levels come before kept metal, which alone stalls a run');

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
  s.tot.blueprintsAw = BN.pow10(vertAt(16)); s.counts.rewinds = 9;          // past the "all eight gears at level 10" Vertebra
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
  s.chambers = [3, 2, 1, 1]; s.mind = { m1: true }; s.counts.overhauls = 30; s.tot.blueprintsAw = BN.from(777); s.built = B.PARTS.length;
  s.creatures.owl = true; I.dirty(s);
  I.act(s, { k: 'awaken' });
  ok(s.chambers.join() === '0,0,0,0', 'no Fox: the Chambers go');
  ok(s.mind.m1 === true, 'Owl keeps the Mind');
  eq(s.counts.overhauls, 30, 'Owl keeps the Spine count');
  bnEq(s.tot.blueprintsAw, 777, 'Owl keeps the Blueprints earned (the Vertebrae)');
  s = mk(); s.counts.overhauls = 30; s.tot.blueprintsAw = BN.from(777); s.built = B.PARTS.length; I.dirty(s);
  I.act(s, { k: 'awaken' });
  ok(s.tot.blueprintsAw.isZero() && s.counts.overhauls === 0, 'Awaken without the Owl zeroes blueprintsAw with the Overhaul count');
  {
    const a = mk(); I.dirty(a);
    const t0 = a.tot.blueprints, r0 = a.res.blueprints;
    I.sim.addRes(a, 'blueprints', BN.from(25));
    bnEq(a.tot.blueprintsAw, 25, 'addRes credits blueprintsAw');
    bnEq(a.tot.blueprints, t0.add(25), 'addRes still credits the lifetime total');
    bnEq(a.res.blueprints, r0.add(25), 'addRes still credits the held Blueprints');
    I.sim.addRes(a, 'blueprints', BN.from(5));
    bnEq(a.tot.blueprintsAw, 30, 'addRes accumulates blueprintsAw');
    const c0 = a.tot.blueprintsAw; I.sim.addRes(a, 'cogs', BN.from(9));
    bnEq(a.tot.blueprintsAw, c0, 'other resources leave blueprintsAw alone');
  }
  ok(Object.keys(s.workshop).length === 0, 'Workshop is wiped even with keeps (no Fox)');
  s = mk(); s.workshop = { mainspring: 1 };
  s.chambers = [3, 2, 1, 1]; s.mind = { m1: true }; s.counts.overhauls = 30; s.built = B.PARTS.length;
  s.creatures.owl = true; s.creatures.fox = true; I.dirty(s);
  I.act(s, { k: 'awaken' });
  ok(s.chambers.join() === '3,2,1,1', 'Fox keeps the Chambers');
  ok(s.workshop.mainspring === 1, 'Fox keeps the Workshop through Awaken');
  bnEq(s.res.sparks, 1, 'one Spark');

  // noGain: same wipe, nothing paid or counted
  s = mk(); s.counts.overhauls = 5; s.tot.blueprintsAw = BN.from(55); I.dirty(s);
  const lg = events(['reset'], () => { L.reset(s, 'awaken', { noGain: true }); });
  ok(s.res.sparks.isZero() && s.counts.awakens === 0 && s.stats.fastAwaken === 0 && s.built === 0 && s.counts.overhauls === 0 && s.tot.blueprintsAw.isZero(), 'noGain Awaken wipes without paying or counting');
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
  s = fresh(); fitGears(s); s.trains.main[0].lvl = 10; give(s, 1e9); I.dirty(s);
  run(s, B.AUTO_INTERVAL * 0.9);
  eq(s.trains.main[0].lvl, 10, 'no pass before the interval has elapsed');
  run(s, B.AUTO_INTERVAL * 0.2);
  eq(s.trains.main[0].lvl, 11, 'one pass: Heart +1');
  eq(s.trains.main[1].lvl, 1, 'one pass: Second Wheel +1 (unlocked at Heart 10)');
  eq(s.trains.main[2].lvl, 0, 'Third Wheel still locked');
  run(s, B.AUTO_INTERVAL);
  eq(s.trains.main[0].lvl, 12, 'next pass: Heart 12');
  eq(s.trains.main[1].lvl, 2, 'Second Wheel 2');

  // off switch (per gear)
  for (let i = 0; i < 8; i++) I.act(s, { k: 'setAuto', key: 'gearOn', i, on: false });
  const l0 = s.trains.main[0].lvl;
  run(s, 5);
  eq(s.trains.main[0].lvl, l0, 'every gear switch off stops the buyer');
  I.act(s, { k: 'setAuto', key: 'gearOn', i: 0, on: true });
  run(s, 3);
  ok(s.trains.main[0].lvl > l0, 'and it resumes');

  // broke: no spending, no crash
  s = fresh(); s.pawl = false; fitGears(s); s.trains.main[0].lvl = 3; I.dirty(s);
  run(s, 5);
  eq(s.trains.main[0].lvl, 3, 'no Ticks, no purchases');

  // big step: at most MAX passes (20) per step
  s = fresh(); fitGears(s); s.trains.main[0].lvl = 1; give(s, 1e30); I.dirty(s);
  I.sim.step(s, 200);
  eq(s.trains.main[0].lvl, 21, 'a 200 s step runs at most 20 passes (Heart 1 -> 21)');
  eq(s.auto.gears.t < B.AUTO_INTERVAL + 1e-9 && s.auto.gears.t >= 0, true, 'backlog dropped, timer sane');

  // never past the cap
  s = fresh(); fitGears(s); s.trains.main[0].lvl = 24; give(s, 1e30); I.dirty(s);
  run(s, 10);
  ok(s.trains.main[0].lvl === B.BASE_CAP, 'automation never buys past the level cap');

  // globals: the Apprentice
  s = fresh(); fitGlobals(s); give(s, 1e6); I.dirty(s);
  run(s, B.AUTO_INTERVAL * 1.1);
  ok(B.GLOBAL_ORDER.every(id => s.globals[id] === 1), 'one pass: one level of every global, in order');
  fitGlobals(s); setRes(s, 'ticks', 0); run(s, 3);
  ok(B.GLOBAL_ORDER.every(id => s.globals[id] === 1), 'broke: no more globals');
  B.GLOBAL_ORDER.forEach(id => I.act(s, { k: 'setAuto', key: 'globalOn', id, on: false })); give(s, 1e9);
  run(s, 3);
  ok(B.GLOBAL_ORDER.every(id => s.globals[id] === 1), 'globals toggle off');

  // innermost first: with Ticks for exactly two things, the cheaper inner gear comes first
  s = fresh(); fitGears(s); s.trains.main[0].lvl = 10; give(s, B.GEARS[0].baseCost * Math.pow(B.GEARS[0].growth, 10) * 1.01); I.dirty(s);   // one Heart level, not the Second Wheel too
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
  s = fresh(); fitGears(s); fitGlobals(s); s.trains.main[0].lvl = 1; give(s, 1e9); s.journeys.active = 'j6'; I.dirty(s);
  run(s, 5);
  eq(s.trains.main[0].lvl, 1, 'Barehanded: no auto-buyers run');
  ok(B.GLOBAL_ORDER.every(id => s.globals[id] === 0), 'Barehanded: no global auto-buyer runs either');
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

  // a strong Grip (Left Arm): the interval falls to about one step -> a pass every step
  s = fresh(); fitGears(s); s.built = 3; setRes(s, 'grip', 1e3); s.trains.main[0].lvl = 1; give(s, 1e9); I.dirty(s);
  ok(I.mods(s).autoInt < 0.2, 'Grip 1e3 drives autoInt down to ' + I.mods(s).autoInt);
  I.sim.step(s, B.STEP);
  eq(s.trains.main[0].lvl >= 2, true, 'a pass in the very first step');
  const l1 = s.trains.main[0].lvl;
  I.sim.step(s, B.STEP);
  ok(s.trains.main[0].lvl > l1 || s.trains.main[0].lvl >= B.BASE_CAP, 'and another in the next');

  // body trains (Moth) and parts (Beetle): guarded when absent, called when present
  s = fresh(); s.creatures.moth = true; s.creatures.beetle = true; s.built = 1; setRes(s, 'blueprints', 1e6); s.auto.trains.reserve = false; I.dirty(s);   // reserve off: the Moth may spend everything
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

  // Chambers (the Beetle): the cheapest next level first, by its own switch, with this file's stub of the action
  const had = { act: I.actions.chamber, can: I.cans.chamber, cost: I.costs.chamber };
  const price = (st, i) => BN.from(B.CHAMBERS[i].base).mul(BN.pow10(st.chambers[i] * Math.log10(B.CHAMBERS[i].growth)));
  I.costs.chamber = (st, a) => ({ res: 'pulse', amt: price(st, a.i) });
  I.cans.chamber = (st, a) => !st._sealed && st.res.pulse.gte(price(st, a.i));
  I.actions.chamber = (st, a) => { if (!I.cans.chamber(st, a)) return false; st.res.pulse = st.res.pulse.sub(price(st, a.i)); st.chambers[a.i]++; return true; };
  s = fresh(); s.built = 1; setRes(s, 'pulse', 1e9); I.dirty(s); run(s, 3);
  ok(s.chambers.every(n => n === 0), 'no Beetle: Chambers are bought by hand');
  s.creatures.beetle = true; s.auto.chambers.on = false; I.dirty(s); run(s, 3);
  ok(s.chambers.every(n => n === 0), 'auto.chambers.on = false');
  s.auto.chambers.on = true; s._sealed = true; run(s, 3);
  ok(s.chambers.every(n => n === 0), 'sealed Chambers: nothing bought, nothing thrown');
  s._sealed = false; run(s, 3);
  ok(s.chambers.every(n => n > 0), 'the Beetle buys every Chamber ' + s.chambers);
  { const next = s.chambers.map((n, i) => price(s, i)), low = next.reduce((a, b) => a.lt(b) ? a : b);
    ok(low.gt(s.res.pulse), 'until the cheapest next level is out of reach');
    ok(s.chambers.every((n, i) => BN.from(B.CHAMBERS[i].base).mul(BN.pow10((n - 1) * Math.log10(B.CHAMBERS[i].growth))).lte(low.mul(1.000001))), 'and never a dear level before a cheap one'); }
  for (const k of ['act', 'can', 'cost']) { const t = { act: I.actions, can: I.cans, cost: I.costs }[k]; if (had[k]) t.chamber = had[k]; else delete t.chamber; }
}

section('automation: Rewind / Overhaul');
{
  const reachBpPow = B.REACH_BP_POW; B.REACH_BP_POW = 0;      // the Right Arm's own Blueprint bonus is tested separately: here 1 Blueprint stays 1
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
  B.REACH_BP_POW = reachBpPow;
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

/* ====================================================================== */
section('per-item auto-buyers: buying');
{
  const s = fresh();
  const ab = (i) => ({ k: 'autobuy', kind: 'gear', i });
  const abg = (id) => ({ k: 'autobuy', kind: 'global', id });
  ok(B.AUTO_GEAR_COST.length === 8 && B.GLOBAL_ORDER.every(id => B.AUTO_GLOBAL_COST[id] > 0), 'BAL carries the prices');
  // nothing installed on a new game; a fresh game has every switch on
  ok(s.autoOwn.gears.length === 8 && s.autoOwn.gears.every(v => v === false) && B.GLOBAL_ORDER.every(id => s.autoOwn.globals[id] === false), 'new state: nothing installed');
  ok(s.auto.gearOn.length === 8 && s.auto.gearOn.every(v => v === true) && B.GLOBAL_ORDER.every(id => s.auto.globalOn[id] === true), 'new state: every switch on');
  // gear 0 is owned (Heart lvl 1): price read from BAL, paid in Cogs
  let c = I.costOf(s, ab(0));
  ok(c && c.res === 'cogs' && c.amt.eq(B.AUTO_GEAR_COST[0]), 'cost: Cogs, BAL.AUTO_GEAR_COST[0]');
  ok(!I.can(s, ab(0)), 'no Cogs: cannot buy');
  let inf = I.info(s, ab(0));
  ok(inf.n === 0 && !inf.max && inf.locked === null, 'unaffordable but not locked: n 0');
  setRes(s, 'cogs', 5);
  const log = events(['buy'], () => { ok(I.can(s, ab(0)) && I.act(s, ab(0)), 'buy the Heart auto-buyer'); });
  ok(log.length === 1 && log[0][1].k === 'autobuy' && log[0][1].kind === 'gear' && log[0][1].i === 0 && log[0][1].n === 1, 'buy event {k, kind, i, n:1}');
  bnEq(s.res.cogs, 5 - B.AUTO_GEAR_COST[0], 'paid the price');
  ok(s.autoOwn.gears[0] === true && s.autoOwn.gears[1] === false, 'only that one is installed');
  inf = I.info(s, ab(0));
  ok(inf.max === true && inf.n === 0 && I.costOf(s, ab(0)) === null && !I.can(s, ab(0)) && !I.act(s, ab(0)), 'installed: max, no cost, no second buy');
  bnEq(s.res.cogs, 5 - B.AUTO_GEAR_COST[0], 'nothing charged for the refused buy');
  // a gear that is not owned is locked, however rich
  setRes(s, 'cogs', 1e9);
  inf = I.info(s, ab(1));
  eq(inf.locked, 'Own this gear first', 'unowned gear: locked');
  ok(!I.can(s, ab(1)) && !I.act(s, ab(1)) && s.autoOwn.gears[1] === false, 'locked: cannot buy');
  s.trains.main[1].lvl = 1; I.dirty(s);
  ok(I.info(s, ab(1)).locked === null && I.can(s, ab(1)), 'owned: unlocked');
  // every price is the BAL price, in order
  for (let i = 1; i < 8; i++) s.trains.main[i].lvl = 1;
  I.dirty(s);
  for (let i = 1; i < 8; i++) {
    const before = s.res.cogs;
    ok(I.act(s, ab(i)), 'buy gear ' + i);
    ok(Math.abs(before.sub(s.res.cogs).toNumber() - B.AUTO_GEAR_COST[i]) < 1e-4, 'gear ' + i + ' cost');
  }
  // owned but beyond the gear limit: locked too
  const t = fresh(); setRes(t, 'cogs', 1e9); t.trains.main[5].lvl = 3; t.journeys.active = 'j3'; I.dirty(t);
  eq(I.mods(t).gearLimit, 4, 'Four Wheels: gearLimit 4');
  eq(I.info(t, ab(5)).locked, 'Own this gear first', 'owned but not usable under the gear limit: locked');
  ok(!I.can(t, ab(5)) && I.can(t, ab(0)), 'and the usable Heart is fine');
  // bad targets
  ok(!I.can(s, { k: 'autobuy', kind: 'gear', i: 8 }) && !I.act(s, { k: 'autobuy', kind: 'gear', i: -1 }) && !I.act(s, { k: 'autobuy', kind: 'gear', i: 1.5 }), 'no such gear');
  ok(!I.can(s, { k: 'autobuy', kind: 'global', id: 'nope' }) && !I.act(s, { k: 'autobuy', kind: 'global', id: 'toString' }) && !I.act(s, { k: 'autobuy', kind: 'rubbish', i: 0 }), 'no such upgrade / kind');

  // globals: never locked by ownership
  const g = fresh(); 
  for (const id of B.GLOBAL_ORDER) {
    ok(I.info(g, abg(id)).locked === null, id + ': never locked');
    c = I.costOf(g, abg(id));
    ok(c && c.res === 'cogs' && c.amt.eq(B.AUTO_GLOBAL_COST[id]), id + ' cost from BAL');
  }
  setRes(g, 'cogs', B.AUTO_GLOBAL_COST.bell - 1);
  ok(!I.can(g, abg('bell')) && !I.act(g, abg('bell')) && g.autoOwn.globals.bell === false, 'one Cog short: refused');
  setRes(g, 'cogs', B.AUTO_GLOBAL_COST.bell + 3);
  const log2 = events(['buy'], () => { ok(I.act(g, abg('bell')), 'buy the Bell auto-buyer'); });
  ok(log2.length === 1 && log2[0][1].k === 'autobuy' && log2[0][1].kind === 'global' && log2[0][1].id === 'bell' && log2[0][1].n === 1, 'buy event {k, kind, id, n:1}');
  bnEq(g.res.cogs, 3, 'paid');
  ok(g.autoOwn.globals.bell && !g.autoOwn.globals.ratchet, 'only the Bell');
  ok(I.info(g, abg('bell')).max && !I.can(g, abg('bell')), 'installed: max');

  // noAuto: locked, with the reason, whatever the purse; installed ones stay installed
  const n = fresh(); setRes(n, 'cogs', 1e9); n.autoOwn.gears[0] = true; n.journeys.active = 'j6'; I.dirty(n);
  eq(I.info(n, ab(0)).locked, 'No automation in this challenge', 'noAuto: gear locked with the reason');
  eq(I.info(n, abg('oil')).locked, 'No automation in this challenge', 'noAuto: global locked with the reason');
  ok(!I.can(n, abg('oil')) && !I.act(n, abg('oil')) && n.autoOwn.globals.oil === false, 'noAuto: cannot buy');
  ok(n.autoOwn.gears[0] === true, 'noAuto does not uninstall');

  // it changes no income
  const e = fresh(); e.trains.main[0].lvl = 5; setRes(e, 'cogs', 99); e.res.ticks = BN.from(1e3);
  eq(I.econ.pct(e, ab(0)), 0, 'econ.pct of an auto-buyer is 0');
  eq(I.econ.pct(e, abg('bell')), 0, 'econ.pct of a global auto-buyer is 0');
  ok(!e.autoOwn.gears[0], 'and measuring it bought nothing');
}

section('per-item auto-buyers: switches and the effective rule');
{
  const s = fresh();
  const act = (i) => L.autoGearActive(s, i), actG = (id) => L.autoGlobalActive(s, id);
  ok(!act(0) && !actG('bell') && !L.autoInstalled(s, 'gear', 0) && !L.autoInstalled(s, 'global', 'bell'), 'nothing installed: nothing active');
  s.autoOwn.gears[0] = true; s.autoOwn.globals.oil = true; I.dirty(s);
  ok(act(0) && !act(1) && actG('oil') && !actG('bell'), 'installed and switched on: active');
  ok(L.autoInstalled(s, 'gear', 0) && !L.autoInstalled(s, 'gear', 1) && L.autoInstalled(s, 'global', 'oil'), 'autoInstalled reads s.autoOwn');
  // switches
  ok(I.can(s, { k: 'setAuto', key: 'gearOn', i: 0, on: false }) && I.act(s, { k: 'setAuto', key: 'gearOn', i: 0, on: false }), 'switch gear 0 off');
  ok(s.auto.gearOn[0] === false && s.auto.gearOn[1] === true, 'only that switch moved');
  ok(!act(0) && L.autoInstalled(s, 'gear', 0), 'switched off: inactive but still installed');
  I.act(s, { k: 'setAuto', key: 'gearOn', i: 0, on: true });
  ok(act(0), 'back on');
  I.act(s, { k: 'setAuto', key: 'gearOn', i: 0 });
  eq(s.auto.gearOn[0], false, 'on omitted toggles');
  I.act(s, { k: 'setAuto', key: 'gearOn', i: 0 });
  eq(s.auto.gearOn[0], true, 'and toggles back');
  I.act(s, { k: 'setAuto', key: 'globalOn', id: 'oil', on: false });
  ok(s.auto.globalOn.oil === false && !actG('oil') && L.autoInstalled(s, 'global', 'oil'), 'global switch off');
  I.act(s, { k: 'setAuto', key: 'globalOn', id: 'oil', on: 'yes' });
  eq(s.auto.globalOn.oil, true, 'truthy on is coerced to true');
  // junk targets are refused and never create fields
  const snap0 = JSON.stringify(s.auto);
  ok(!I.act(s, { k: 'setAuto', key: 'gearOn', i: 8, on: false }) && !I.act(s, { k: 'setAuto', key: 'gearOn', i: '0', on: false }) && !I.act(s, { k: 'setAuto', key: 'gearOn', on: false }), 'bad gear index refused');
  ok(!I.act(s, { k: 'setAuto', key: 'globalOn', id: 'nope', on: false }) && !I.act(s, { k: 'setAuto', key: 'globalOn', on: false }), 'bad global id refused');
  ok(!I.can(s, { k: 'setAuto', key: 'gearOn', i: 99 }) && !I.can(s, { k: 'setAuto', key: 'globalOn', id: 'x' }), 'can: bad targets');
  ok(!I.act(s, { k: 'setAuto', key: 'gearOn', patch: { on: false } }) && JSON.stringify(s.auto) === snap0, 'a patch cannot reach the switch arrays');
  // the old keys keep working
  I.act(s, { k: 'setAuto', key: 'rewind', patch: { on: true, mode: 'time', value: 30 } });
  ok(s.auto.rewind.on && s.auto.rewind.mode === 'time' && s.auto.rewind.value === 30, 'rewind setAuto still works');
  I.act(s, { k: 'setAuto', key: 'temper', patch: { on: false } });
  eq(s.auto.temper.on, false, 'temper setAuto still works');

  // the Vertebrae install everything for free (mods mean "every one is installed")
  const v = fresh(); vert(v, 1);
  eq(I.mods(v).autoGears, 1, 'Vertebra: autoGears');
  ok([0, 1, 2, 3, 4, 5, 6, 7].every(i => L.autoGearActive(v, i) && L.autoInstalled(v, 'gear', i)), 'every gear auto-buyer is installed and active');
  ok(B.GLOBAL_ORDER.every(id => !L.autoGlobalActive(v, id) && !L.autoInstalled(v, 'global', id)), 'but no global one');
  ok(I.info(v, { k: 'autobuy', kind: 'gear', i: 0 }).max && !I.can(v, { k: 'autobuy', kind: 'gear', i: 0 }), 'a granted auto-buyer cannot be bought again');
  ok(v.autoOwn.gears.every(x => !x), 'and s.autoOwn is untouched');
  I.act(v, { k: 'setAuto', key: 'gearOn', i: 3, on: false });
  ok(!L.autoGearActive(v, 3) && L.autoGearActive(v, 2) && L.autoInstalled(v, 'gear', 3), 'the switch still works on a granted one');
  const w = fresh(); vert(w, 3);
  eq(I.mods(w).autoGlobals, 1, 'Vertebra: autoGlobals (Vertebrae stack, so the gear one too)');
  ok(B.GLOBAL_ORDER.every(id => L.autoGlobalActive(w, id)) && L.autoGearActive(w, 0), 'every global one');
  ok(B.GLOBAL_ORDER.every(id => L.autoInstalled(w, 'global', id)) && I.info(w, { k: 'autobuy', kind: 'global', id: 'esc' }).max, 'installed, and not for sale');
  // noAuto silences everything, installed or granted
  v.journeys.active = 'j6'; v.autoOwn.globals.bell = true; I.dirty(v);
  ok(!L.autoGearActive(v, 0) && !L.autoGlobalActive(v, 'bell'), 'noAuto: nothing is active');
  ok(!L.autoInstalled(v, 'gear', 0) && L.autoInstalled(v, 'global', 'bell'), 'noAuto: a granted one reads uninstalled (flag zeroed), an owned one stays installed');
  // out-of-range queries are simply false
  ok(!L.autoGearActive(s, 9) && !L.autoGlobalActive(s, 'zzz') && !L.autoInstalled(s, 'gear', -1) && !L.autoInstalled(s, 'nope', 0), 'unknown targets are false');
  // counts and interval for the UI
  const f = fresh();
  ok(L.autoFitted(f).n === 0 && L.autoFitted(f).of === 12, 'autoFitted: 0 of 12');
  f.autoOwn.gears[0] = true; f.autoOwn.gears[4] = true; f.autoOwn.globals.esc = true; I.dirty(f);
  eq(L.autoFitted(f).n, 3, 'autoFitted counts what is installed');
  vert(f, 1);
  eq(L.autoFitted(f).n, 8 + 1, 'and what a Vertebra grants (8 gears + the owned Escapement)');
  eq(L.autoInterval(f), B.AUTO_INTERVAL, 'interval: base');
  f.workshop.hand = 1; I.dirty(f);
  eq(L.autoInterval(f), B.AUTO_INTERVAL * 0.5, 'interval: the Hand halves it');
  f.workshop.apprentice = 1; I.dirty(f);
  eq(L.autoInterval(f), B.AUTO_INTERVAL * 0.25, 'interval: the Apprentice halves it again');
  f.built = 3; setRes(f, 'grip', 1e15); I.dirty(f);
  eq(L.autoInterval(f), B.STEP, 'interval never below one step');
}

section('per-item auto-buyers: the automation pass');
{
  // gears 0 and 2 installed, gear 1 not: gear 1 is never auto-bought, the others are
  let s = fresh();
  [0, 1, 2, 3].forEach(i => { s.trains.main[i].lvl = 10; });
  s.autoOwn.gears[0] = true; s.autoOwn.gears[2] = true; give(s, 1e30);
  run(s, B.AUTO_INTERVAL * 1.1);
  ok(s.trains.main[0].lvl === 11 && s.trains.main[2].lvl === 11, 'installed gears 0 and 2 buy');
  ok(s.trains.main[1].lvl === 10 && s.trains.main[3].lvl === 10, 'uninstalled gears 1 and 3 do not');
  run(s, 3);
  ok(s.trains.main[1].lvl === 10 && s.trains.main[3].lvl === 10 && s.trains.main[0].lvl > 11, 'never, however long it runs');
  // an unowned, unbuyable gear does not stop the ones after it from being served only when they are active
  s = fresh(); s.trains.main[0].lvl = 10; s.autoOwn.gears[1] = true; give(s, 1e30); I.dirty(s);
  run(s, B.AUTO_INTERVAL * 1.1);
  eq(s.trains.main[0].lvl, 10, 'Heart not fitted: stays');
  eq(s.trains.main[1].lvl, 1, 'but the Second Wheel (fitted) buys its first level when unlocked');
  // switching gear 0 off stops it, the rest carry on
  s = fresh(); [0, 1].forEach(i => { s.trains.main[i].lvl = 10; s.autoOwn.gears[i] = true; }); give(s, 1e30); I.dirty(s);
  I.act(s, { k: 'setAuto', key: 'gearOn', i: 0, on: false });
  run(s, B.AUTO_INTERVAL * 1.1);
  ok(s.trains.main[0].lvl === 10 && s.trains.main[1].lvl === 11, 'gear 0 switched off: it stops, gear 1 does not');
  run(s, 3);
  eq(s.trains.main[0].lvl, 10, 'and keeps standing still');
  I.act(s, { k: 'setAuto', key: 'gearOn', i: 0, on: true });
  run(s, B.AUTO_INTERVAL * 1.1);
  ok(s.trains.main[0].lvl > 10, 'switched back on: it resumes');
  // the old master switch no longer matters
  s = fresh(); s.trains.main[0].lvl = 10; s.autoOwn.gears[0] = true; s.auto.gears.on = false; give(s, 1e30); I.dirty(s);
  run(s, B.AUTO_INTERVAL * 1.1);
  eq(s.trains.main[0].lvl, 11, 's.auto.gears.on is no longer a master switch');

  // globals: only the installed and switched-on ones, in BAL.GLOBAL_ORDER
  s = fresh(); s.autoOwn.globals.ratchet = true; s.autoOwn.globals.esc = true; give(s, 1000); I.dirty(s);
  run(s, B.AUTO_INTERVAL * 1.1);
  ok(s.globals.ratchet === 1 && s.globals.esc === 0 && s.globals.bell === 0 && s.globals.oil === 0, 'ratchet bought; esc unaffordable here; bell and oil not fitted');
  give(s, 1e30);
  run(s, B.AUTO_INTERVAL * 1.1);
  ok(s.globals.esc >= 1 && s.globals.bell === 0 && s.globals.oil === 0, 'esc when it can afford it; the unfitted two never');
  I.act(s, { k: 'setAuto', key: 'globalOn', id: 'ratchet', on: false });
  const rl = s.globals.ratchet, el = s.globals.esc;
  run(s, 3);
  ok(s.globals.ratchet === rl && s.globals.esc > el, 'ratchet switched off stops; esc carries on');
  // order: with ticks for just one purchase, the earlier global in GLOBAL_ORDER is served first
  s = fresh(); fitGlobals(s); give(s, B.GLOBALS.bell.base * 1.01 + B.GLOBALS.ratchet.base * 0.2); I.dirty(s);
  run(s, B.AUTO_INTERVAL * 1.1);
  ok(s.globals.bell === 1 && s.globals.ratchet === 0, 'GLOBAL_ORDER respected');

  // bulk (Grip 1e3: autoBulk and a pass per step): the budget is split over the ACTIVE globals only
  const T = 1e12;
  const gripped = (s) => { s.built = 3; setRes(s, 'grip', 1e3); return s; };
  s = gripped(fresh()); s.autoOwn.globals.bell = true; s.autoOwn.globals.esc = true; give(s, T); I.dirty(s);
  eq(I.mods(s).autoBulk, 1, 'Grip: autoBulk');
  I.sim.step(s, B.STEP);
  ok(s.globals.ratchet === 0 && s.globals.oil === 0, 'bulk: unfitted globals get nothing');
  ok(s.globals.bell > 1 && s.globals.esc >= 0, 'bulk: the Bell got a share');
  const bellSpent = B.GLOBALS.bell.base * (Math.pow(B.GLOBALS.bell.growth, s.globals.bell) - 1);
  ok(bellSpent > T / 4 * 0.999 && bellSpent <= T / 2 * 1.001, 'bulk: the Bell was offered half the budget (two active), not a quarter (spent ' + bellSpent.toExponential(3) + ')');
  ok(s.res.ticks.gt(0), 'bulk: Ticks left over');
  // the same with every global fitted: a quarter each
  s = gripped(fresh()); fitGlobals(s); give(s, T); I.dirty(s);
  I.sim.step(s, B.STEP);
  const bell4 = B.GLOBALS.bell.base * (Math.pow(B.GLOBALS.bell.growth, s.globals.bell) - 1);
  ok(bell4 <= T / 4 * 1.001 && bell4 > T / 8 * 0.999, 'bulk: with all four fitted the Bell gets a quarter (spent ' + bell4.toExponential(3) + ')');
  // a switched-off global is out of the split too
  s = gripped(fresh()); fitGlobals(s); ['ratchet', 'oil', 'esc'].forEach(id => { s.auto.globalOn[id] = false; }); give(s, T); I.dirty(s);
  I.sim.step(s, B.STEP);
  const bell1 = B.GLOBALS.bell.base * (Math.pow(B.GLOBALS.bell.growth, s.globals.bell) - 1);
  ok(bell1 > T / 2 * 1.001 && s.globals.ratchet === 0 && s.globals.oil === 0 && s.globals.esc === 0, 'bulk: a lone active global gets the whole budget (spent ' + bell1.toExponential(3) + ')');

  // Vertebrae: install everything
  s = fresh(); vert(s, 25); give(s, 1e40); s.trains.main[0].lvl = 1; I.dirty(s);
  run(s, B.AUTO_INTERVAL * 1.1);
  ok(s.trains.main[0].lvl === B.BASE_CAP && B.GLOBAL_ORDER.every(id => s.globals[id] > 0), 'Vertebra 25 installs every gear and global auto-buyer for free');
  s = fresh(); vert(s, 1); s.trains.main[0].lvl = 10; give(s, 1e30); I.dirty(s);
  run(s, B.AUTO_INTERVAL * 1.1);
  ok(s.trains.main[0].lvl === 11 && B.GLOBAL_ORDER.every(id => s.globals[id] === 0), 'autoGears alone: gears yes, globals no');
  I.act(s, { k: 'setAuto', key: 'gearOn', i: 0, on: false });
  run(s, 2);
  eq(s.trains.main[0].lvl, 11, 'the switch works on a granted gear auto-buyer');
  s = fresh(); vert(s, 3); give(s, 1e30); s.trains.main[0].lvl = 10; I.dirty(s);
  I.act(s, { k: 'setAuto', key: 'gearOn', i: 0, on: false });
  run(s, B.AUTO_INTERVAL * 1.1);
  ok(s.trains.main[0].lvl === 10 && B.GLOBAL_ORDER.every(id => s.globals[id] === 1), 'autoGlobals: globals buy; a gear switched off does not');

  // challenges: noAuto silences owned auto-buyers; the Dream of One Hand too
  s = fresh(); fitGears(s); fitGlobals(s); s.trains.main[0].lvl = 1; give(s, 1e9); s.dreams.active = 'd3'; I.dirty(s);
  eq(I.mods(s).noAuto, 1, 'Dream of One Hand: noAuto');
  run(s, 3);
  ok(s.trains.main[0].lvl === 1 && B.GLOBAL_ORDER.every(id => s.globals[id] === 0), 'nothing auto-buys under noAuto');
  s.dreams.active = null; I.dirty(s);
  run(s, 1);
  ok(s.trains.main[0].lvl > 1, 'and it works again afterwards (nothing was lost)');

  // Workshop upgrades alone buy nothing; they only speed the buyers up
  s = fresh(); s.workshop.hand = 1; s.workshop.apprentice = 1; s.trains.main[0].lvl = 10; give(s, 1e30); I.dirty(s);
  run(s, 5);
  ok(s.trains.main[0].lvl === 10 && B.GLOBAL_ORDER.every(id => s.globals[id] === 0), 'the Hand and the Apprentice install no auto-buyer');
  s = fresh(); s.trains.main[0].lvl = 10; s.autoOwn.gears[0] = true; give(s, 1e30); I.dirty(s);
  run(s, B.AUTO_INTERVAL * 2.05);
  const slow = s.trains.main[0].lvl - 10;
  s = fresh(); s.workshop.hand = 1; s.trains.main[0].lvl = 10; s.autoOwn.gears[0] = true; give(s, 1e30); I.dirty(s);
  run(s, B.AUTO_INTERVAL * 2.05);
  eq(slow, 2, 'two passes in two intervals'); eq(s.trains.main[0].lvl - 10, 4, 'the Hand doubles the pass rate');

  // an installed buyer is not wasted before anything is installed: nothing installed keeps one pass banked
  s = fresh(); run(s, 5);
  ok(s.auto.gears.t <= B.AUTO_INTERVAL + 1e-9, 'nothing installed: timer capped at one interval');
  s.trains.main[0].lvl = 10; give(s, 1e9); s.autoOwn.gears[0] = true; I.dirty(s);
  I.sim.step(s, B.STEP);
  eq(s.trains.main[0].lvl, 11, 'installing one acts on the very next step (a pass was banked)');
}

section('per-item auto-buyers: resets');
{
  const mk = () => {
    const s = fresh();
    s.autoOwn.gears[1] = true; s.autoOwn.gears[6] = true; s.autoOwn.globals.ratchet = true;
    s.auto.gearOn[1] = false; s.auto.globalOn.esc = false;
    s.tot.ticksRewind = BN.from(4e10); s.tot.ticksOverhaul = BN.from(1e45); s.workshop.mainspring = 2; I.dirty(s);
    return s;
  };
  const kept = (s, msg) => ok(s.autoOwn.gears[1] && s.autoOwn.gears[6] && !s.autoOwn.gears[0] && s.autoOwn.globals.ratchet && !s.autoOwn.globals.bell, msg);
  const cleared = (s, msg) => ok(s.autoOwn.gears.length === 8 && s.autoOwn.gears.every(v => v === false) && B.GLOBAL_ORDER.every(id => s.autoOwn.globals[id] === false), msg);
  const switches = (s, msg) => ok(s.auto.gearOn[1] === false && s.auto.gearOn[0] === true && s.auto.globalOn.esc === false && s.auto.globalOn.bell === true, msg);

  let s = mk();
  ok(I.act(s, { k: 'rewind' }), 'rewind');
  kept(s, 'Rewind keeps the installed auto-buyers'); switches(s, 'Rewind keeps the switches');
  ok(s.workshop.mainspring === 2, '(and the Workshop)');

  s = mk();
  ok(I.act(s, { k: 'overhaul' }), 'overhaul');
  cleared(s, 'Overhaul clears the installed auto-buyers with the Workshop'); switches(s, 'Overhaul never resets the switches');
  ok(!s.workshop.mainspring, '(the Workshop is gone too)');
  ok(Array.isArray(s.autoOwn.gears) && s.autoOwn.gears !== mk().autoOwn.gears, 'autoOwn is a fresh structure');

  s = mk(); vert(s, 12);
  eq(I.mods(s).keepWorkshop, 1, 'Vertebra: keepWorkshop');
  s.tot.ticksOverhaul = BN.from(1e45);
  ok(I.act(s, { k: 'overhaul' }), 'overhaul with keepWorkshop');
  kept(s, 'keepWorkshop: Overhaul keeps the auto-buyers'); switches(s, 'and the switches'); ok(s.workshop.mainspring === 2, 'and the Workshop');

  s = mk(); vert(s, 12);
  L.reset(s, 'awaken');
  cleared(s, 'Awaken clears them even with keepWorkshop (it always clears the Workshop)'); switches(s, 'Awaken never resets the switches');

  s = mk();
  L.reset(s, 'awaken');
  cleared(s, 'Awaken clears'); switches(s, 'switches survive');

  // a Journey start is an Overhaul reset: it clears like the Workshop does, and a Vertebra keeps both
  s = mk(); s.tot.ticksOverhaul = BN.from(1e45); I.dirty(s);
  L.reset(s, 'overhaul', { noGain: true });
  cleared(s, 'a challenge entry clears exactly like Overhaul'); switches(s, 'switches survive');
  s = mk(); vert(s, 12);
  L.reset(s, 'overhaul', { noGain: true });
  kept(s, 'a challenge entry with keepWorkshop keeps the auto-buyers');

  // the switches are never reset, and the cleared set is re-buyable
  s = mk(); L.reset(s, 'overhaul');
  s.trains.main[1].lvl = 1; setRes(s, 'cogs', 50); I.dirty(s);
  ok(I.act(s, { k: 'autobuy', kind: 'gear', i: 1 }) && s.autoOwn.gears[1], 'after the clear an auto-buyer can be bought again');
  ok(s.auto.gearOn[1] === false && !L.autoGearActive(s, 1), 'and it comes back switched off, as the player left it');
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

/* A purchase you cannot afford yet is previewed with your current purse intact: a x1.5 upgrade must not read as
   a loss because the preview spent every Cog and Cog Memory (which pays for unspent Cogs) collapsed. */
{
  const s = I.newState(0);
  s.pawl = true; s.counts.rewinds = 3;
  I.sim.addRes(s, 'ticks', BN.from(1e6));
  s.workshop.cogmemory = 1; s.workshop.mainspring = 23;
  s.res.cogs = BN.from('6.91e31');
  I.dirty(s);
  const a = { k: 'workshop', id: 'mainspring' };
  ok(!I.can(s, a), 'preview regression: the next Mainspring level is not affordable');
  const p = I.econ.pct(s, a);
  ok(Math.abs(p - 0.5) < 1e-6, 'unaffordable preview shows the upgrade itself (+50%), got ' + (p * 100).toFixed(2) + '%');
  s.res.cogs = BN.from('2e32'); I.dirty(s);
  const q = I.econ.pct(s, a);
  ok(q > 0.4 && q < 0.5, 'affordable preview still counts the Cog Memory given up by spending, got ' + (q * 100).toFixed(2) + '%');
}

/* the standing goal and the Overhaul pace */
{
  const s = I.newState(0);
  s.pawl = true;
  let g = I.layers.nextGoal(s);
  ok(g && g.kind === 'rewind' && g.to.join() === 'mech,rewind', 'nextGoal: the Pawl fitted and nothing reset yet points at the first Rewind');
  s.counts.rewinds = 2;
  I.sim.addRes(s, 'ticks', BN.from('1e20'));
  g = I.layers.nextGoal(s);
  ok(g && g.kind === 'overhaul' && g.log && Math.abs(g.frac - 0.5) < 0.01, 'nextGoal: Overhaul at 1e40, half way on a log scale at 1e20');
  s.counts.overhauls = 3; s.built = 2; s.res.blueprints = BN.from(10); s.time.overhaul = 120;
  I.sim.addRes(s, 'ticks', BN.from('1e70'));
  I.dirty(s);
  g = I.layers.nextGoal(s);
  const p = I.BAL.PARTS[2];
  ok(g && g.kind === 'part' && g.name === p.name && g.need.eq(p.cost) && Math.abs(g.frac - (1 - Math.log10(p.cost) + B.GOAL_BAR_ORDERS) / B.GOAL_BAR_ORDERS) < 1e-9, 'nextGoal: the next part on its log scale (the last ' + B.GOAL_BAR_ORDERS + ' orders below the price)');
  ok(g.gain.eq(I.layers.bpGain(s)) && !g.gain.isZero(), 'nextGoal: carries what an Overhaul would pay now');
  const r = I.layers.bpRate(s);
  ok(Math.abs(r.toNumber() - I.layers.bpGain(s).toNumber() / 2) < 1e-6, 'bpRate = gain per minute of this run');
  for (let k = 0; k < 40; k++) I.sim.step(s, 0.05);
  ok(I.layers.bpPeak(s).toNumber() > 0 && Math.abs(I.layers.bpPeak(s).toNumber() / r.toNumber() - 1) < 0.05, 'bpPeak tracks the best rate of the run');
  s.time.overhaul = 0;
  for (let k = 0; k < 2; k++) I.sim.step(s, 0.05);
  ok(I.layers.bpPeak(s).toNumber() === 0, 'bpPeak restarts with a new run');
  ok(s.stats.bpPeak >= 0 && Number.isFinite(s.stats.bpPeak), 'bpPeak is stored as a finite number');
  s.journeys.active = 'j1';
  ok(I.layers.nextGoal(s) === null, 'nextGoal: hidden inside a challenge');
  s.journeys.active = null; s.built = 7;
  g = I.layers.nextGoal(s);
  ok(g && g.kind === 'awaken', 'nextGoal: Awaken once the body is complete');
  s.lucid = true;
  ok(I.layers.nextGoal(s) === null, 'nextGoal: nothing once Lucid');
}

/* ====================================================================== */
section('Masterworks: the Workshop second act');
{
  const MW = ['drafting', 'lathe', 'starspring'];
  const open = () => { const s = fresh(); s.workshop.mainspring = B.MASTERWORKS_AT; setRes(s, 'cogs', '1e100'); return s; };
  const MW0 = B.MASTERWORKS[0], G0 = MW0.growth, LATHE = B.MASTERWORKS[1].eff[0][1](1);
  ok(B.MASTERWORKS.map(d => d.id).join() === MW.join(), 'three Masterworks in BAL.MASTERWORKS');
  const ids = B.WORKSHOP.concat(B.MASTERWORKS).map(d => d.id);
  ok(new Set(ids).size === ids.length, 'ids are unique across both Workshop lists');
  ok(B.MASTERWORKS.every(d => d.max === Infinity) && B.MASTERWORKS_AT === 20, 'uncapped, opened by Mainspring level 20');
  ok(B.MASTERWORKS[0].cost === 1e60 && B.MASTERWORKS[1].cost === 1e64 && B.MASTERWORKS[2].cost === 1e68 &&
     B.MASTERWORKS.every(d => d.growth === 1e6), 'tuned costs and growth (PACING.md 2026-12-04)');
  ok(L.workshopDef('drafting') === B.MASTERWORKS[0] && L.workshopDef('mainspring') === B.WORKSHOP[0] && L.workshopDef('nope') === null, 'I.layers.workshopDef finds both lists');
  ok(L.isMasterwork('lathe') && !L.isMasterwork('hand'), 'I.layers.isMasterwork');
  ok(L.workshopLists().workshop === B.WORKSHOP && L.workshopLists().masterworks === B.MASTERWORKS, 'I.layers.workshopLists');

  // the gate
  let s = fresh(); setRes(s, 'cogs', '1e100');
  const D = { k: 'workshop', id: 'drafting' };
  const GATE = 'Tempered Mainspring level ' + B.MASTERWORKS_AT + ' opens the Masterworks';
  ok(!L.masterworksOpen(s), 'closed at Mainspring 0');
  s.workshop.mainspring = B.MASTERWORKS_AT - 1; I.dirty(s);
  ok(!L.masterworksOpen(s) && !I.can(s, D) && !I.act(s, D) && I.info(s, D).locked === GATE && !I.info(s, D).max && I.info(s, D).n === 0, 'Mainspring 19: locked with the stated reason, never max');
  ok(I.costOf(s, D) && I.costOf(s, D).res === 'cogs' && I.costOf(s, D).amt.eq(MW0.cost), 'locked, yet costOf still reports the price');
  ok(s.workshop.drafting === undefined && s.res.cogs.eq(1e100), 'a refused buy changes nothing');
  s.workshop.mainspring = B.MASTERWORKS_AT; I.dirty(s);
  ok(L.masterworksOpen(s) && I.can(s, D) && I.info(s, D).locked === null && I.info(s, D).n === 1, 'Mainspring 20 opens them');
  ok(I.act(s, D) === 1 && s.workshop.drafting === 1 && s.res.cogs.eq(BN.from(1e100).sub(MW0.cost)), 'one buy pays the Drafting Table price');

  // cost curve: cost * growth^level, exact
  s = open();
  B.MASTERWORKS.forEach(d => {
    [0, 1, 2, 5, 20].forEach(lv => {
      s.workshop[d.id] = lv; I.dirty(s);
      bnEq(L.workshopCost(s, d.id), BN.from(d.cost).mul(BN.from(d.growth).pow(lv)), `${d.id} level ${lv} costs cost*growth^level`);
      bnEq(I.costOf(s, { k: 'workshop', id: d.id }).amt, L.workshopCost(s, d.id), `${d.id}: costOf agrees`);
    });
  });
  // bulk: n and 'max' use the geometric sum, and terminate
  s = open(); setRes(s, 'cogs', BN.from(MW0.cost).mul(BN.from(G0).pow(4)).mul(1.5));
  const q3 = I.costOf(s, { k: 'workshop', id: 'drafting', n: 3 });
  bnEq(q3.amt, BN.from(MW0.cost).mul(1 + G0 + G0 * G0), 'three levels: the geometric sum');
  const mx = I.info(s, { k: 'workshop', id: 'drafting', n: 'max' });
  ok(mx.n === 5 && !mx.max, "n:'max' with 1.5 x cost x growth^4 Cogs buys 5 levels, and is never max (" + mx.n + ')');
  ok(I.act(s, { k: 'workshop', id: 'drafting', n: 'max' }) === 5 && s.workshop.drafting === 5, 'bought');
  s = open(); s.workshop.drafting = 1000; setRes(s, 'cogs', BN.from(MW0.cost).mul(BN.from(G0).pow(1001))); I.dirty(s);
  ok(!I.info(s, D).max && I.info(s, D).n >= 1 && I.can(s, D), 'level 1000: never max, still buyable');
  setRes(s, 'cogs', 0);
  ok(!I.can(s, D) && I.info(s, D).n === 0 && !I.info(s, D).max, 'unaffordable: n 0, not max');
  // the Workshop's other entries are untouched
  s = fresh(); setRes(s, 'cogs', 100);
  ok(I.act(s, { k: 'workshop', id: 'mainspring' }) === 1 && s.workshop.mainspring === 1, 'Mainspring buys as before');

  // effects in the mods
  const mods = (lvl) => { const t = open(); Object.assign(t.workshop, lvl); I.dirty(t); return I.mods(t); };
  [1, 3, 10, 40].forEach(n => {
    nearBN(mods({ drafting: n }).blueprints, Math.pow(1.25, n), 1e-9, `Drafting Table ${n}: Blueprints x1.25^n`);
    nearBN(mods({ lathe: n }).trainSpeed, Math.pow(LATHE, n), 1e-9, `Master Lathe ${n}: body trains x${LATHE}^n`);
    nearBN(mods({ starspring: n }).tick, Math.pow(1.5, n) * Math.pow(1.5, B.MASTERWORKS_AT), 1e-9, `Mainspring of Stars ${n}: Ticks x1.5^n (on top of Mainspring 20)`);
  });
  ok(Number.isFinite(mods({ drafting: 1e5, lathe: 1e5, starspring: 1e5 }).blueprints.log10()), 'absurd levels stay finite BNs');
  const nw = open(); nw.workshop.drafting = 3; nw.workshop.starspring = 3; nw.journeys.active = 'j6'; I.dirty(nw);
  ok(I.mods(nw).blueprints.eq(1) && I.mods(nw).tick.eq(1) && I.info(nw, D).locked === 'Sealed in this challenge' && !I.can(nw, D), 'noWorkshop (Barehanded) skips and seals the Masterworks too');

  // Overhaul and Awaken
  const rich1 = () => { const t = open(); t.workshop.drafting = 2; t.workshop.lathe = 1; t.autoOwn.gears[0] = true; t.tot.ticksOverhaul = BN.pow10(B.OVERHAUL_AT_E); I.dirty(t); return t; };
  s = rich1(); I.act(s, { k: 'overhaul' });
  ok(Object.keys(s.workshop).length === 0 && s.autoOwn.gears.every(x => !x), 'Overhaul wipes the Workshop, Masterworks and installed auto-buyers');
  s = rich1(); vert(s, 60); I.act(s, { k: 'overhaul' });
  ok(s.workshop.drafting === 2 && s.workshop.lathe === 1 && s.workshop.mainspring === B.MASTERWORKS_AT && s.autoOwn.gears[0], 'the Vertebra that keeps the Workshop keeps the Masterworks and fitted auto-buyers');
  const aw = () => { const t = rich1(); t.built = B.PARTS.length; I.sim.addRes(t, 'ticks', BN.pow10(B.CAP_E)); t.workshop.wound = 1; t.autoOwn.globals.bell = true; return t; };
  s = aw(); vert(s, 60); I.dirty(s); I.act(s, { k: 'awaken' });
  ok(Object.keys(s.workshop).length === 0 && !s.autoOwn.gears[0], 'Awaken wipes the Workshop even with the Overhaul Vertebra');
  s = aw(); s.creatures.fox = true; I.dirty(s);
  ok(I.mods(s).keepWorkshopAw === 1 && I.mods(s).keepChambers === 1, 'Fox: keepChambers + keepWorkshopAw');
  ok(I.mods(s).autoInt === 1 && !I.mods(s).autoBulk, 'Fox no longer touches the auto-buyers (its dead effects are gone)');
  I.act(s, { k: 'awaken' });
  ok(s.counts.awakens === 1 && s.workshop.drafting === 2 && s.workshop.lathe === 1 && s.workshop.mainspring === B.MASTERWORKS_AT && s.workshop.wound === 1,
    'Fox: Awaken keeps the Workshop and the Masterworks');
  ok(s.autoOwn.gears[0] === true && s.autoOwn.globals.bell === true, 'Fox: Awaken keeps the fitted auto-buyers');
  ok(s.res.ticks.eq(I.mods(s).startTicks) && s.res.ticks.gt(0), 'Fox: the kept Wound Tight seeds the new run');
  s = aw(); I.act(s, { k: 'awaken' });
  ok(s.res.ticks.isZero(), 'without the Fox nothing seeds the new run');
  // starting a Dream is an Awaken reset: the Fox keeps the Workshop through it too (the rules only seal it)
  s = aw(); s.creatures.fox = true; s.dreams.active = 'd8'; I.dirty(s);          // the Dream of Waking: noMenagerie hides the Fox's own effects
  L.reset(s, 'awaken', { noGain: true });
  ok(s.workshop.drafting === 2 && s.autoOwn.gears[0] === true, 'a Dream entry is an Awaken reset: the Fox keeps the Workshop through it, whatever the Dream forbids');
}

section('Star ranks through the resets, and auto-Temper');
{
  const starred = (temper, star, lvl) => {
    const s = fresh(); const g = s.trains.main[0];
    g.temper = temper; g.star = star; g.lvl = lvl === undefined ? I.sim.cap(s, 0) : lvl; g.mult = BN.from(5);
    s.trains.main[1].temper = 2; s.trains.main[1].lvl = 20;
    s.tot.ticksRewind = BN.from(1e12); s.tot.ticksOverhaul = BN.pow10(B.OVERHAUL_AT_E); I.dirty(s);
    return s;
  };
  let s = starred(B.MAX_TEMPER, 3);
  I.act(s, { k: 'rewind' });
  ok(s.trains.main[0].temper === 0 && s.trains.main[0].star === 0 && s.trains.main[1].temper === 0, 'Rewind resets star with temper');
  s = starred(B.MAX_TEMPER, 3); vert(s, 7);                       // Rewind keeps Tempered metal (keepTemper)
  ok(I.mods(s).keepTemper === 1, 'keepTemper Vertebra in force');
  I.act(s, { k: 'rewind' });
  ok(s.trains.main[0].temper === B.MAX_TEMPER && s.trains.main[0].star === 3 && s.trains.main[1].temper === 2, 'keepTemper keeps star ranks with the metal');
  s = starred(B.MAX_TEMPER, 2); vert(s, 70);                      // + keepLvl 999
  const cap = I.sim.cap(s, 0);
  ok(I.mods(s).keepLvl === 999 && cap === B.BASE_CAP + B.TEMPER_CAP_ADD * (B.MAX_TEMPER + 2) + I.mods(s).capAdd, 'keepLvl 999 in force, cap counts stars');
  I.act(s, { k: 'rewind' });
  ok(s.trains.main[0].lvl === cap && s.trains.main[0].star === 2, 'the kept level is clamped to the cap including stars (not the metal alone): ' + s.trains.main[0].lvl + ' vs ' + cap);
  s = starred(B.MAX_TEMPER, 3); vert(s, 7); I.act(s, { k: 'overhaul' });
  ok(s.trains.main[0].temper === 0 && s.trains.main[0].star === 0, 'Overhaul resets star (no keeps)');
  s = starred(B.MAX_TEMPER, 3); s.built = B.PARTS.length; I.sim.addRes(s, 'ticks', BN.pow10(B.CAP_E)); s.creatures.owl = true; I.dirty(s); I.act(s, { k: 'awaken' });
  ok(s.trains.main[0].temper === 0 && s.trains.main[0].star === 0, 'Awaken resets star');
  // body trains never carry stars
  ok(Object.keys(B.TRAINS).every(id => s.trains[id].every(g => g.star === 0)), 'body trains stay at star 0');

  // auto-Temper covers star ranks
  s = fresh(); s.built = 4; setRes(s, 'reach', 1e12);
  const g = s.trains.main[0]; g.temper = B.MAX_TEMPER; g.star = 1; g.lvl = I.sim.cap(s, 0); I.dirty(s);
  ok(I.mods(s).autoTemper === 1, 'Reach unlocks auto-Temper');
  run(s, 0.6);
  ok(g.star === 2 && g.lvl < I.sim.cap(s, 0), 'auto-Temper takes a star rank when the gear reaches its cap (star ' + g.star + ')');
  const n = s.counts.tempers; run(s, 1);
  ok(s.counts.tempers === n, 'and waits for the next cap');
  s = fresh(); s.built = 0; const g0 = s.trains.main[0]; g0.temper = B.MAX_TEMPER; g0.lvl = I.sim.cap(s, 0); s.res.ticks = BN.ZERO;
  s.creatures.owl = true; I.dirty(s);
  ok(!I.can(s, { k: 'temper', i: 0 }), 'before the Heart no star rank, by hand or automatically');
}

section('I.econ.effect for the Workshop and its automation');
{
  const mk = () => { const s = fresh(); s.trains.main[0].lvl = 6; s.trains.main[1].lvl = 4; setRes(s, 'cogs', 1e9); return s; };
  let e;
  let s = mk();
  e = I.econ.effect(s, { k: 'workshop', id: 'mainspring' });
  ok(e.unit === 'Ticks/s' && Math.abs(e.pct - 0.5) < 1e-9, 'Tempered Mainspring: +50% Ticks/s ' + JSON.stringify(e));
  e = I.econ.effect(s, { k: 'workshop', id: 'jewels' });
  ok(e.unit === 'multiplier gain' && Math.abs(e.pct - 0.3) < 1e-9, 'Jewel Bearings: +30% multiplier gain, not +0% Ticks/s ' + JSON.stringify(e));
  ok(I.econ.pct(s, { k: 'workshop', id: 'jewels' }) === 0, 'pct still says 0');
  e = I.econ.effect(s, { k: 'workshop', id: 'compound' });
  ok(e.unit === 'Cogs per Rewind' && Math.abs(e.pct - 0.3) < 1e-9, 'Compound Interest: +30% Cogs per Rewind ' + JSON.stringify(e));
  e = I.econ.effect(s, { k: 'workshop', id: 'finecut' });
  ok(e.unit === 'cascade teeth' && Math.abs(e.pct - 0.3) < 1e-9, 'Fine-Cut Teeth: cascade teeth ' + JSON.stringify(e));
  e = I.econ.effect(s, { k: 'workshop', id: 'fineoil' });
  ok(e.unit === 'Ticks/s' && e.pct > 0.1, 'Fine Oil: Ticks/s');
  const still = fresh(); still.pawl = false; still.trains.main[0].lvl = 6; setRes(still, 'cogs', 1e9);
  e = I.econ.effect(still, { k: 'workshop', id: 'fineoil' });
  ok(e.unit === 'gear speed' && Math.abs(e.pct - 0.1) < 1e-9, 'a stopped Heart: Fine Oil says "gear speed" ' + JSON.stringify(e));
  e = I.econ.effect(s, { k: 'workshop', id: 'hand' });
  ok(e.unit === 'auto-buyer speed' && Math.abs(e.pct - 1) < 1e-9, "Clockmaker's Hand: +100% auto-buyer speed " + JSON.stringify(e));
  e = I.econ.effect(s, { k: 'autobuy', kind: 'gear', i: 0 });
  ok(e.pct === 0 && e.unit === 'Ticks/s', 'an auto-buyer: { 0, Ticks/s }');
  e = I.econ.effect(s, { k: 'workshop', id: 'annealing' });
  ok(e.pct === 0 && e.unit === 'Ticks/s', 'Annealing changes none of those: { 0, Ticks/s }');
  e = I.econ.effect(s, { k: 'workshop', id: 'cogmemory' });
  ok(e.unit === 'Ticks/s' && e.pct > 0, 'Cog Memory: Ticks/s');
  // Masterworks
  s = mk(); s.workshop.mainspring = B.MASTERWORKS_AT; I.dirty(s);
  e = I.econ.effect(s, { k: 'workshop', id: 'drafting' });
  ok(e.unit === 'Blueprints per Overhaul' && Math.abs(e.pct - 0.25) < 1e-9, 'Drafting Table: +25% Blueprints per Overhaul ' + JSON.stringify(e));
  e = I.econ.effect(s, { k: 'workshop', id: 'lathe' });
  ok(e.unit === 'body train speed' && Math.abs(e.pct - (B.MASTERWORKS[1].eff[0][1](1) - 1)) < 1e-9, 'Master Lathe: +' + Math.round(100 * (B.MASTERWORKS[1].eff[0][1](1) - 1)) + '% body train speed ' + JSON.stringify(e));
  e = I.econ.effect(s, { k: 'workshop', id: 'starspring' });
  ok(e.unit === 'Ticks/s' && Math.abs(e.pct - 0.5) < 1e-9, 'Mainspring of Stars: +50% Ticks/s ' + JSON.stringify(e));
  s = mk(); s.workshop.mainspring = 3; I.dirty(s);
  e = I.econ.effect(s, { k: 'workshop', id: 'drafting' });
  ok(e.pct === 0 && e.unit === 'Ticks/s', 'a closed Masterwork previews nothing');
  // Reach and Grip in the preview of a Right Arm / Left Arm build are tested with the body suite
}

section('Release fixes: previews keep the purse, the Fox keeps the Workshop past the next Overhaul');
{
  /* a Masterwork far out of reach with Cog Memory owned: add-then-spend used to lose the held Cogs (1e40 + 1e68 - 1e68 = 0) */
  const s = fresh(); s.trains.main[0].lvl = 6; s.trains.main[1].lvl = 4;
  s.workshop.cogmemory = 1; s.workshop.mainspring = B.MASTERWORKS_AT; setRes(s, 'cogs', 1e40);
  let e = I.econ.effect(s, { k: 'workshop', id: 'starspring' });
  ok(!I.can(s, { k: 'workshop', id: 'starspring' }) && e.unit === 'Ticks/s' && Math.abs(e.pct - 0.5) < 1e-9, 'unaffordable Mainspring of Stars with Cog Memory: +50% Ticks/s, not -99.9% ' + JSON.stringify(e));
  ok(Math.abs(I.econ.pct(s, { k: 'workshop', id: 'starspring' }) - 0.5) < 1e-9, 'pct agrees on the unaffordable preview');
  e = I.econ.effect(s, { k: 'workshop', id: 'lathe' });
  ok(e.unit === 'body train speed', 'unaffordable Master Lathe with Cog Memory: body train speed ' + JSON.stringify(e));
  /* affordable with Cog Memory: the spend no longer outvotes the purchase's own unit */
  const d = B.MASTERWORKS[0];
  setRes(s, 'cogs', d.cost * 10);
  e = I.econ.effect(s, { k: 'workshop', id: 'drafting' });
  ok(I.can(s, { k: 'workshop', id: 'drafting' }) && e.unit === 'Blueprints per Overhaul' && Math.abs(e.pct - 0.25) < 1e-9, 'affordable Drafting Table with Cog Memory: +25% Blueprints per Overhaul ' + JSON.stringify(e));
  const c = I.costOf(s, { k: 'workshop', id: 'compound' });
  s.res.cogs = c.amt.mul(1.01); I.dirty(s);
  e = I.econ.effect(s, { k: 'workshop', id: 'compound' });
  ok(e.unit === 'Cogs per Rewind' && Math.abs(e.pct - 0.3) < 1e-9, 'Compound Interest bought with nearly every Cog: Cogs per Rewind, not a Ticks/s dip ' + JSON.stringify(e));
}
for (const owl of [false, true]) {
  const s = fresh(); s.counts.rewinds = 50; s.built = B.PARTS.length; s.counts.overhauls = 2000;
  s.creatures.fox = true; if (owl) s.creatures.owl = true;
  s.workshop.mainspring = 40; s.workshop.starspring = 3; s.autoOwn.gears[0] = true;
  s.res.ticks = BN.pow10(B.CAP_E); s.tot.ticksAwaken = BN.pow10(B.CAP_E); I.dirty(s);
  I.act(s, { k: 'awaken' });
  ok(s.built === 0 && s.workshop.starspring === 3 && s.autoOwn.gears[0], 'Fox' + (owl ? ' + Owl' : '') + ': Awaken keeps the Workshop, Masterworks and auto-buyers');
  L.reset(s, 'overhaul');
  ok(s.workshop.mainspring === 40 && s.workshop.starspring === 3 && s.autoOwn.gears[0], 'Fox' + (owl ? ' + Owl' : '') + ': ...and the first Overhaul of the new Awakening keeps them too');
}
{
  const s = fresh(); s.built = 1; s.journeys.active = 'j3'; I.dirty(s);    // gearLimit 4
  const g = s.trains.main[6]; g.temper = B.MAX_TEMPER; g.lvl = I.sim.cap(s, 6); I.dirty(s);
  const inf = I.info(s, { k: 'temper', i: 6 });
  ok(!I.sim.usable(s, 'main', 6) && !I.can(s, { k: 'temper', i: 6 }) && inf.locked === 'Sealed in this challenge', 'a gear outside the gearLimit cannot be Tempered ' + JSON.stringify(inf));
}
{
  const s = fresh(); s.workshop.mainspring = 40; I.dirty(s);
  L.reset(s, 'overhaul');
  ok(!s.workshop.mainspring, 'without the Fox or the Vertebra an Overhaul still wipes the Workshop');
}

/* ====================================================================== */
section('auto-Overhaul: the goal rule, its guards and its readout (ohRule)');
{
  const reachBpPow = B.REACH_BP_POW; B.REACH_BP_POW = 0;            // 1 Blueprint stays 1: the Right Arm's own bonus is tested elsewhere
  const cost4 = B.PARTS[4].cost;                                    // the next part once the Right Arm is built: the Legs
  const eFor = g => B.OVERHAUL_AT_E + B.BP_DIV * Math.log10(g);     // the Ticks exponent that pays g Blueprints
  /* a run `clock` seconds old that would pay `gain`, holding `held`, with the Right Arm built and auto-Overhaul on in `mode` */
  const mk = (mode, o) => {
    o = o || {};
    const s = fresh(); s.built = o.built === undefined ? 4 : o.built; s.res.reach = BN.from('1e12');
    I.act(s, { k: 'setAuto', key: 'overhaul', patch: { on: o.on !== false, mode, value: o.value === undefined ? 2 : o.value } });
    s.res.blueprints = BN.from(o.held || 0);
    s.tot.ticksOverhaul = BN.pow10(eFor(o.gain || 1)); s.time.overhaul = o.clock === undefined ? 5 : o.clock;
    if (o.peak) s.stats.bpPeak = Math.log10(1 + o.peak * 1000);
    I.dirty(s);
    return s;
  };
  const due = s => L.ohRule(s).due;
  const fires = (s, secs) => { const n = s.counts.overhauls; run(s, secs || 1); return s.counts.overhauls > n; };

  // the settings
  let s = fresh();
  eq(s.auto.overhaul.mode, 'goal', 'the default mode is goal');
  ok(I.act(s, { k: 'setAuto', key: 'overhaul', patch: { mode: 'goal' } }) && s.auto.overhaul.mode === 'goal', 'setAuto accepts goal for the Overhaul');
  I.act(s, { k: 'setAuto', key: 'rewind', patch: { mode: 'goal' } });
  eq(s.auto.rewind.mode, 'gain', 'but not for the Rewind');
  I.act(s, { k: 'setAuto', key: 'overhaul', patch: { mode: 'time', value: 60 } });
  ok(s.auto.overhaul.mode === 'time' && s.auto.overhaul.value === B.AUTO_OH_TIME_MIN, 'Overhaul time is floored at ' + B.AUTO_OH_TIME_MIN + ' s');
  I.act(s, { k: 'setAuto', key: 'overhaul', patch: { value: 1000 } });
  eq(s.auto.overhaul.value, 1000, 'a longer time is kept');
  I.act(s, { k: 'setAuto', key: 'overhaul', patch: { mode: 'gain', value: 2 } });
  ok(s.auto.overhaul.mode === 'gain' && s.auto.overhaul.value === 2, 'gain x2 is not floored');
  s = fresh(); s.auto.overhaul.value = 2; I.act(s, { k: 'setAuto', key: 'overhaul', patch: { mode: 'time' } });
  eq(s.auto.overhaul.value, B.AUTO_OH_TIME_MIN, 'switching to time with a leftover gain multiplier lands on the floor');
  s = fresh(); I.act(s, { k: 'setAuto', key: 'rewind', patch: { mode: 'time', value: 5 } });
  eq(s.auto.rewind.value, 5, 'the Rewind keeps its own short times');
  s = fresh();
  ok(I.can(s, { k: 'setAuto', key: 'warp' }) && I.act(s, { k: 'setAuto', key: 'warp' }) && s.auto.warp.on === false, 'setAuto warp with no patch toggles the Governor switch');
  I.act(s, { k: 'setAuto', key: 'warp', patch: { on: true } });
  eq(s.auto.warp.on, true, 'and a patch sets it');

  // states, in order
  s = mk('goal', { held: 5, gain: 1 }); eq(L.ohRule(s).state, 'wait', 'state wait: a run that has not reached a trigger');
  s = mk('goal', { on: false }); eq(L.ohRule(s).state, 'off', 'state off: the switch is off');
  s = mk('goal', { built: 3 }); eq(L.ohRule(s).state, 'off', 'state off: the Reach does not grant auto-Overhaul yet');
  s = mk('goal'); s.res.reach = BN.ZERO; I.dirty(s); eq(L.ohRule(s).state, 'off', 'state off: no Reach');
  s = mk('goal'); s.journeys.active = 'j1'; I.dirty(s); eq(L.ohRule(s).state, 'journey', 'state journey');
  s = mk('goal', { clock: 0.2 }); eq(L.ohRule(s).state, 'early', 'state early: the run is younger than 0.5 s');
  s = mk('goal'); s.tot.ticksOverhaul = BN.pow10(31); eq(L.ohRule(s).state, 'locked', 'state locked: under 1e40 this run');
  s = mk('goal', { built: 7 }); s.res.ticks = BN.pow10(B.CAP_E); I.dirty(s); eq(L.ohRule(s).state, 'cap', 'state cap: Ticks at the limit and Awaken ready');
  s.lucid = true; I.dirty(s); ok(L.ohRule(s).state !== 'cap', 'Lucid: no cap');
  s = mk('goal', { built: 7 }); s.res.ticks = BN.pow10(B.CAP_E - 5); I.dirty(s); ok(L.ohRule(s).state !== 'cap', 'below the limit: no cap');
  // the order: off beats journey beats early beats locked
  s = mk('goal', { on: false, clock: 0.1 }); s.journeys.active = 'j1'; I.dirty(s); eq(L.ohRule(s).state, 'off', 'off first');
  s = mk('goal', { clock: 0.1 }); s.journeys.active = 'j1'; I.dirty(s); eq(L.ohRule(s).state, 'journey', 'then journey');
  s = mk('goal', { clock: 0.1 }); s.tot.ticksOverhaul = BN.pow10(31); eq(L.ohRule(s).state, 'early', 'then early');

  // goal mode (a): the gain finishes the next part
  s = mk('goal', { held: 150000, gain: 50000 });
  let r = L.ohRule(s);
  ok(r.due && r.state === 'due' && r.gain.eq(50000) && r.firesWhy === 'part' && r.firesAt.eq(50000) && r.partName === B.PARTS[4].name, 'trigger (a): 1.5e5 held + 5e4 gain reaches the Legs (2e5)');
  ok(fires(s), '... and the engine fires on it');
  eq(s.stats.ohRuns.length, 1, '... and records the run length');
  s = mk('goal', { held: 150000, gain: 49000 }); r = L.ohRule(s);
  ok(!r.due && r.state === 'wait' && r.firesAt.eq(50000) && r.firesWhy === 'part', 'one short of the part: waits, and says it fires at +5e4 (finishes the Legs)');
  ok(!fires(s, 2), '... and does not fire');
  s = mk('goal', { held: 250000, gain: 600000 }); r = L.ohRule(s);
  ok(r.due && r.firesWhy === 'double' && r.firesAt.eq(500000), 'held above the part price: trigger (a) is off, (b) still counts');
  s = mk('goal', { held: 250000, gain: 400000 }); ok(!due(s), 'held above the part price: +4e5 is not double 2.5e5');
  s = mk('goal', { held: 250000, gain: 600000 }); s.built = 7; I.dirty(s); s.res.ticks = BN.ZERO; r = L.ohRule(s);
  ok(r.partName === null && r.firesWhy === 'double', 'built = 7 parts: nothing left to finish, only doubling');
  // (b) the gain doubles the Blueprints held
  s = mk('goal', { held: 100, gain: 250, built: 6 });
  r = L.ohRule(s);
  ok(r.due && r.firesAt.eq(200) && r.firesWhy === 'double', 'trigger (b): +250 >= 2 x 100');
  s = mk('goal', { held: 100, gain: 150, built: 6 }); r = L.ohRule(s);
  ok(!r.due && r.firesAt.eq(200), 'trigger (b): +150 < 200 waits');
  s = mk('goal', { held: 0, gain: 1, built: 6 }); ok(due(s), 'holding nothing: any payout (at least 1) fires');
  s = mk('goal', { held: 3, gain: 5 }); r = L.ohRule(s);
  ok(r.firesAt.eq(6) && !r.due, 'firesAt is the smaller of the shortfall and double: here double (6)');
  s = mk('goal', { held: 199990, gain: 5 }); r = L.ohRule(s);
  ok(r.firesAt.eq(10) && r.firesWhy === 'part' && !r.due, 'firesAt: here the shortfall (10)');
  // (c) the pace has dropped
  s = mk('goal', { held: 1e9, gain: 1000, clock: 130, peak: 1000 });
  r = L.ohRule(s);
  ok(r.due && Math.abs(r.pace - (1000 * 60 / 130) / 1000) < 1e-6 && r.paceIn === 0, 'trigger (c): Blueprints/min at 46% of the run\'s best, after 2 min');
  s = mk('goal', { held: 1e9, gain: 2000, clock: 130, peak: 1000 }); r = L.ohRule(s);
  ok(!r.due && r.pace > 0.8, 'trigger (c): 92% of the best waits (' + r.pace.toFixed(3) + ')');
  s = mk('goal', { held: 1e9, gain: 1000, clock: 100, peak: 1000 }); r = L.ohRule(s);
  ok(!r.due && Math.abs(r.paceIn - (B.AUTO_OH_PACE_MIN - 100)) < 1e-9, 'trigger (c): not before ' + B.AUTO_OH_PACE_MIN + ' s (paceIn ' + r.paceIn + ')');
  s = mk('goal', { held: 1e9, gain: 1000, clock: 130, peak: 0 }); r = L.ohRule(s);
  ok(!r.due && r.pace === null, 'trigger (c): no best recorded yet: no pace to compare');
  s = mk('goal', { held: 1e9, gain: 1000, clock: 130, peak: 1000 });
  ok(fires(s), 'trigger (c): the engine fires on it');

  // guards
  s = mk('goal', { held: 0, gain: 1e6, clock: 0.3 });
  ok(!fires(s, 0.1), 'never in the first 0.5 s of a run');
  s = mk('goal', { held: 0, gain: 1e6 }); s.journeys.active = 'j1'; I.dirty(s);
  ok(!fires(s, 2), 'never mid-Journey');
  ['goal', 'gain', 'time'].forEach(mode => {
    s = mk(mode, { built: 7, held: 0, gain: 1e6, clock: 5000, value: mode === 'time' ? 300 : 2, peak: 1e9 });
    s.res.ticks = BN.pow10(B.CAP_E); I.dirty(s);
    ok(!due(s) && !fires(s, 2), 'at the Ticks limit with Awaken ready, ' + mode + ' mode holds');
    s.lucid = true; I.dirty(s);
    ok(fires(s, 2), '... but not once Lucid (' + mode + ')');
  });
  s = mk('goal', { held: 0, gain: 1 }); s.tot.ticksOverhaul = BN.pow10(39.9); I.dirty(s);
  ok(!fires(s, 2), 'below 1e40 this run: nothing to Overhaul');

  // gain mode keeps its rule
  s = mk('gain', { held: 100, gain: 250, value: 3, built: 6 }); r = L.ohRule(s);
  ok(r.mode === 'gain' && r.firesAt.eq(300) && r.firesWhy === 'gain' && !r.due && r.value === 3, 'gain x3 of 100 held: fires at +300');
  s.tot.ticksOverhaul = BN.pow10(eFor(300)); I.dirty(s);
  ok(due(s), '... and fires at +300');
  s = mk('gain', { held: 1, gain: 1, value: 0.001, built: 6 }); ok(L.ohRule(s).firesAt.eq(1) && due(s), 'the gain target never drops under 1');
  s = mk('gain', { held: 150000, gain: 50000, value: 2 }); ok(!due(s), 'gain mode ignores the part trigger (a part finished is not a gain rule)');
  // time mode
  s = mk('time', { value: 300, clock: 100, gain: 5, held: 7 }); r = L.ohRule(s);
  ok(r.mode === 'time' && Math.abs(r.timeLeft - 200) < 1e-9 && r.firesAt === null && r.firesWhy === null && !r.due, 'time mode: 200 s left');
  s.time.overhaul = 299.9; I.dirty(s); ok(!fires(s, 0.05), 'time mode: not yet');
  run(s, 0.5); eq(s.counts.overhauls, 1, 'time mode: fires at 300 s');
  s = mk('time', { value: 300, clock: 301 }); ok(r.timeLeft !== null && L.ohRule(s).timeLeft === 0 && due(s), 'time mode: due at the interval');

  // the "usual" run and an unusually long wait
  s = mk('goal', { held: 100, gain: 1, built: 6, clock: 801 });
  s.stats.ohRuns = [100, 200];
  r = L.ohRule(s); ok(r.usual === null && !r.long, 'under 3 runs: no "usual"');
  s.stats.ohRuns = [100, 200, 300]; r = L.ohRule(s);
  ok(r.usual === 200 && r.long, 'median 200 s: a run of 801 s is long (> ' + B.AUTO_OH_LONG + ' x)');
  s.time.overhaul = 799; r = L.ohRule(s); ok(!r.long, '799 s is not');
  s.stats.ohRuns = [100, 200, 300, 400]; r = L.ohRule(s); eq(r.usual, 250, 'an even count averages the middle two');
  s = mk('goal', { held: 0, gain: 1 }); s.stats.ohRuns = [];
  for (let k = 0; k < 14; k++) { s.tot.ticksOverhaul = BN.pow10(eFor(1)); s.time.overhaul = 10 + k; s.res.blueprints = BN.ZERO; I.dirty(s); run(s, 0.3); }
  eq(s.stats.ohRuns.length, B.AUTO_OH_RUNS, 'ohRuns keeps the last ' + B.AUTO_OH_RUNS + ' auto-Overhaul run lengths');
  ok(s.stats.ohRuns[s.stats.ohRuns.length - 1] > 20, 'and the newest is last');
  s = mk('goal', { held: 0, gain: 1 }); const n0 = s.stats.ohRuns.length; I.act(s, { k: 'overhaul' });
  eq(s.stats.ohRuns.length, n0, 'a manual Overhaul is not an auto run');

  // an Overhaul takes the Rewind's place when both are due; Rewind is unchanged
  s = mk('goal', { held: 0, gain: 1 }); I.act(s, { k: 'setAuto', key: 'rewind', patch: { on: true } }); s.tot.ticksRewind = BN.pow10(40); s.time.rewind = 5; I.dirty(s);
  run(s, 1); ok(s.counts.overhauls === 1 && s.counts.rewinds === 0, 'both due: only the Overhaul');

  // the one-time migration note: told only to a player who has Auto-Overhaul (the Workshop row it points at)
  s = fresh(); s.seen['note:oh03'] = 1;
  let toasts0 = events(['toast'], () => { run(s, 0.2); });
  ok(toasts0.length === 0 && s.seen['note:oh03'] === 1, 'no Auto-Overhaul now (an Awaken took the Right Arm): the note waits until it is granted again');
  s = mk('goal', { on: false, held: 1e9, gain: 1 }); s.seen['note:oh03'] = 1;
  let toasts = events(['toast'], () => { run(s, 0.2); });
  ok(toasts.length === 1 && /^Auto-Overhaul now fires when an Overhaul finishes the next part, pays twice what you hold, or its pace drops\. Change it in the Workshop\.$/.test(toasts[0][1].msg), 'the migration toast, once');
  ok(s.seen['note:oh03'] === true, '... and the flag is spent');
  toasts = events(['toast'], () => { run(s, 0.5); });
  eq(toasts.length, 0, '... never again');
  s = mk('goal', { on: false, held: 1e9, gain: 1 }); s.seen['note:oh03'] = 1; s._offline = true;
  toasts = events(['toast'], () => { run(s, 0.5); });
  ok(toasts.length === 0 && s.seen['note:oh03'] === 1, 'offline catch-up: held back for the first live step');
  delete s._offline;
  toasts = events(['toast'], () => { run(s, 0.2); });
  eq(toasts.length, 1, 'the first live step tells it');

  B.PARTS[4].cost = cost4; B.REACH_BP_POW = reachBpPow;
}

/* ====================================================================== */
section('goal strip: records, the Blueprint ledger, nextGoal in every phase, the Spark preview');
{
  const F = x => I.fmt(x);
  const eFor = g => B.OVERHAUL_AT_E + B.BP_DIV * Math.log10(g);
  const mkS = o => {
    const s = fresh(); s.counts.rewinds = 2; s.counts.overhauls = o.overhauls === undefined ? 3 : o.overhauls; s.built = o.built;
    s.res.blueprints = BN.from(o.held || 0);
    if (o.gain) s.tot.ticksOverhaul = BN.pow10(eFor(o.gain));
    s.time.overhaul = 100; I.dirty(s);
    return s;
  };

  // before the Pawl, then the first Rewind
  let s = I.newState(0);
  eq(L.nextGoal(s), null, 'before the Pawl: no strip');
  s.pawl = true;
  let g = L.nextGoal(s);
  ok(g.kind === 'rewind' && g.name === 'Rewind' && g.v === 'at ' + F(B.REWIND_AT) + ' Ticks' && g.sub === '' && g.frac === 0 && !g.ready && !g.notches, 'Rewind goal: nothing earned yet');
  ok(g.to.join() === 'mech,rewind' && g.need.eq(B.REWIND_AT) && g.have.isZero() && g.gain.isZero() && g.log && g.ghost === g.frac, 'Rewind goal: to, need, have, gain, log');
  s.tot.ticksRewind = BN.pow10(5); g = L.nextGoal(s);
  ok(Math.abs(g.frac - Math.log10(1 + 1e5) / 10) < 1e-9, 'Rewind goal: log10(1 + Ticks) / 10');
  s.tot.ticksRewind = BN.from(B.REWIND_AT); g = L.nextGoal(s);
  ok(g.ready && g.frac === 1 && g.v === 'Ready', 'Rewind goal: ready at ' + F(B.REWIND_AT));
  // after a first Rewind and before the first Overhaul: the Overhaul goal, as before
  s = fresh(); s.counts.rewinds = 1; s.tot.ticksOverhaul = BN.pow10(20);
  g = L.nextGoal(s);
  ok(g.kind === 'overhaul' && g.name === 'Overhaul' && Math.abs(g.frac - 0.5) < 1e-9 && g.to.join() === 'automaton' && g.log && !g.notches && g.v === 'at ' + F(BN.pow10(40)) + ' Ticks', 'Overhaul goal: as before');

  // a part: the bar is the last 3 orders below the price; the ghost adds this Overhaul's payout
  const cost = B.PARTS[2].cost;                                       // Left Arm, 40
  s = mkS({ built: 2, held: 4 });
  g = L.nextGoal(s);
  ok(g.kind === 'part' && g.name === B.PARTS[2].name && g.notches && !g.log && g.to.join() === 'automaton' && g.res === 'blueprints', 'part goal: kind, name, notches');
  ok(g.v === F(4) + ' / ' + F(cost) + ' Blueprints' && g.have.eq(4) && g.need.eq(cost), 'part goal: have / need Blueprints');
  ok(Math.abs(g.frac - (Math.log10(4 / cost) + 3) / 3) < 1e-9 && !g.ready, 'part goal: log scale over the last three orders (frac ' + g.frac.toFixed(3) + ')');
  ok(g.ghost === g.frac && g.gain.isZero(), 'part goal: no Overhaul available, no ghost');
  s.res.blueprints = BN.from(cost / 1000); I.dirty(s); g = L.nextGoal(s); eq(g.frac, 0, 'empty at price / 1000');
  s.res.blueprints = BN.from(cost / 10); I.dirty(s); g = L.nextGoal(s); ok(Math.abs(g.frac - 2 / 3) < 1e-9, 'two thirds at price / 10');
  s.res.blueprints = BN.ZERO; I.dirty(s); g = L.nextGoal(s); ok(g.frac === 0 && g.ghost === 0, 'nothing held: empty');
  // the ghost and the sub line
  s = mkS({ built: 2, held: 4, gain: 10 }); s.stats.bpBestPart = 1; I.dirty(s);
  g = L.nextGoal(s);
  ok(g.gain.eq(10) && g.ghost > g.frac && Math.abs(g.ghost - (Math.log10(14 / cost) + 3) / 3) < 1e-9 && g.ghost < 1, 'part goal: ghost = the same scale on held + gain');
  eq(g.sub, '+' + F(10) + ' on Overhaul · best since the ' + B.PARTS[1].name + ': ' + F(10) + ' (×' + F(BN.from(cost).div(BN.pow10(1))) + ' short)', 'part goal sub: gain, the best payout since the last part, how short it is');
  s.res.blueprints = BN.from(35); I.dirty(s); g = L.nextGoal(s);
  ok(g.ghost === 1 && g.frac < 1 && !g.ready && g.sub === 'This Overhaul finishes the ' + B.PARTS[2].name, 'part goal: the ghost reaches the price: "This Overhaul finishes the Left Arm"');
  s.res.blueprints = BN.from(cost); I.dirty(s); g = L.nextGoal(s);
  ok(g.ready && g.frac === 1 && g.ghost === 1 && g.sub.indexOf('finishes') < 0, 'part goal: ready at the price (no "finishes" once it is affordable)');
  s = mkS({ built: 2, held: 4, gain: 10 }); s.stats.bpBestPart = 0; I.dirty(s); g = L.nextGoal(s);
  eq(g.sub, '+' + F(10) + ' on Overhaul', 'part goal sub: no record yet, just the gain');
  s = mkS({ built: 0, held: 0 }); s.stats.bpBestPart = 1; I.dirty(s); g = L.nextGoal(s);
  ok(g.name === B.PARTS[0].name && /^best so far: /.test(g.sub), 'part goal sub: before any part, "best so far"');
  // the 56 character rule drops a clause rather than clipping it
  s = mkS({ built: 4, held: 1.2345e4, gain: 5e3 }); s.stats.bpBestPart = 3.5; I.dirty(s); g = L.nextGoal(s);
  const rec = 'best since the ' + B.PARTS[3].name + ': ' + F(BN.pow10(3.5)) + ' (×' + F(BN.from(B.PARTS[4].cost).div(BN.pow10(3.5))) + ' short)';
  ok(('+' + F(L.bpGain(s)) + ' on Overhaul · ' + rec).length > B.GOAL_SUB_MAX, 'set-up: gain and record together are too long for one line');
  eq(g.sub, rec, 'when both do not fit, the record (the figure that moves) keeps the line and the gain is dropped, never clipped');
  ok(g.best.eq(BN.pow10(3.5)) && g.shortBy.gt(1) && g.shortBy.eq(BN.from(B.PARTS[4].cost).div(BN.pow10(3.5))), 'the record is also on the goal as numbers: best, shortBy');
  s.stats.bpBestPart = 0; I.dirty(s); g = L.nextGoal(s); ok(g.best === null && g.shortBy === null, 'no record: best and shortBy are null');
  for (let k = 0; k < 60; k++) {
    s = mkS({ built: 2 + (k % 5), held: Math.pow(10, k / 3), gain: Math.pow(10, k / 2.5) }); s.stats.bpBestPart = k / 2; I.dirty(s);
    g = L.nextGoal(s);
    if (g.sub.length > B.GOAL_SUB_MAX) { ok(false, 'sub too long: ' + g.sub); break; }
  }
  // Journey: nothing; the strip's fields are always present
  s = mkS({ built: 2, held: 4 }); s.journeys.active = 'j1'; I.dirty(s);
  eq(L.nextGoal(s), null, 'a Journey hides the strip');
  const shapes = [fresh(), mkS({ built: 2, held: 4 }), mkS({ built: 7, held: 0 }), (() => { const t = fresh(); t.pawl = true; return t; })(),
    (() => { const t = fresh(); t.counts.rewinds = 1; t.tot.ticksOverhaul = BN.pow10(20); return t; })(),
    (() => { const t = fresh(); t.counts.awakens = 1; t.counts.overhauls = 2; return t; })()];
  shapes.forEach((t, k) => {
    const q = L.nextGoal(t);
    ok(!q || (typeof q.kind === 'string' && typeof q.name === 'string' && typeof q.v === 'string' && typeof q.sub === 'string' && typeof q.frac === 'number' && typeof q.ghost === 'number' &&
      q.ghost >= q.frac && typeof q.notches === 'boolean' && typeof q.ready === 'boolean' && Array.isArray(q.to) && q.have instanceof BN.BN && q.need instanceof BN.BN && q.gain instanceof BN.BN && typeof q.log === 'boolean'), 'goal shape #' + k);
  });

  // the Awaken goal: facts, a countdown on the record, the record as the ghost
  s = mkS({ built: 7 }); s.res.ticks = BN.pow10(200); s.stats.awBestE = 262; I.dirty(s);
  g = L.nextGoal(s);
  ok(g.kind === 'awaken' && g.name === 'Awaken' && g.to.join() === 'menagerie' && g.log && !g.notches && g.v === 'at ' + F(BN.pow10(B.CAP_E)) + ' Ticks', 'Awaken goal');
  eq(g.sub, Math.round(B.CAP_E - 262) + ' orders to go · best this Awakening ' + F(BN.pow10(262)), 'Awaken sub: orders to go on the record');
  ok(Math.abs(g.frac - 200 / B.CAP_E) < 1e-9 && Math.abs(g.ghost - 262 / B.CAP_E) < 1e-9, 'Awaken bar: this run, with the Awakening\'s record as the ghost');
  let last = Infinity, up = 0;
  for (let e = 100; e <= 300; e += 4) {                                   // the record only rises: the countdown never does
    s.stats.awBestE = e; const o = parseInt(L.nextGoal(s).sub, 10);
    if (!(o <= last)) up++; last = o;
  }
  eq(up, 0, 'the Awaken countdown never rises as the record does');
  s.stats.awBestE = 307.9; ok(/^under 1 order to go/.test(L.nextGoal(s).sub), 'under one order: says so');
  s.stats.awBestE = 0; s.res.ticks = BN.ZERO; I.dirty(s); ok(L.nextGoal(s).sub === Math.round(B.CAP_E) + ' orders to go', 'no record yet: just the countdown');
  s.res.ticks = BN.pow10(B.CAP_E); I.dirty(s); g = L.nextGoal(s);
  ok(g.ready && g.frac === 1 && g.v === 'Ready', 'Awaken goal: ready at the limit');
  s.lucid = true; eq(L.nextGoal(s), null, 'nothing once Lucid with the body complete');

  // E facts: what the next Awaken strikes, in a Dream and out of one
  s = mkS({ built: 2, held: 4 }); s.counts.awakens = 1; I.dirty(s);
  g = L.nextGoal(s); eq(g.sub, 'Next Awaken strikes 1 Spark', 'after the first Awaken the part goal says what the next Awaken strikes');
  s.dreams.done.d3 = true; s.creatures.beetle = true; I.dirty(s); g = L.nextGoal(s); eq(g.sub, 'Next Awaken strikes 2 Sparks', '... doubled by a cleared Dream');
  s.dreams.active = 'd2'; I.dirty(s); g = L.nextGoal(s); ok(g && g.kind === 'part' && g.sub === 'Clear it: next Awaken strikes 4 Sparks', 'in a Dream the strip shows the climb: clearing it doubles again');
  s.dreams.active = null; s.built = 7; s.res.ticks = BN.pow10(150); I.dirty(s); g = L.nextGoal(s);
  eq(g.sub, 'Next Awaken strikes 2 Sparks', 'the Awaken goal carries the same facts');
  s.lucid = true; s.built = 2; I.dirty(s); g = L.nextGoal(s);
  ok(g.sub.indexOf('Sparks') < 0, 'once Lucid the Spark facts go (the Ticks term takes over)');

  // the Spark preview
  const combos = [[], ['d3'], ['d3', 'd2'], ['d8'], ['d3', 'd2', 'd7', 'd5', 'd4', 'd6', 'd1', 'd8']];
  const pets = [[], ['whale'], ['moth', 'beetle', 'whale'], ['owl', 'fox', 'hare', 'moth']];
  combos.forEach(dd => pets.forEach(cc => {
    const t = fresh(); dd.forEach(id => { t.dreams.done[id] = true; }); cc.forEach(id => { t.creatures[id] = true; }); I.dirty(t);
    ok(L.sparkPreview(t, false).eq(I.mods(t).sparks.floor()), 'sparkPreview = floor(mods.sparks): dreams [' + dd.join() + '] creatures [' + cc.join() + '] -> ' + L.sparkPreview(t, false));
  }));
  s = fresh(); s.dreams.done.d3 = true; s.dreams.active = 'd8'; I.dirty(s);
  ok(L.sparkPreview(s, true).eq(2 * 2 * 10) && L.sparkPreview(s, false).eq(2), 'withActive counts the Dream underway (Waking also pays x10)');
  // ... and it is what the next Awaken pays
  s = fresh(); s.built = 7; s.dreams.done.d3 = true; s.dreams.done.d2 = true; s.creatures.whale = true; s.res.ticks = BN.pow10(B.CAP_E); s.tot.ticksAwaken = BN.pow10(B.CAP_E); I.dirty(s);
  const prev = L.sparkPreview(s, false);
  ok(prev.eq(20) && L.sparkGain(s).eq(prev), 'the preview equals sparkGain');
  const sp0 = s.res.sparks; L.reset(s, 'awaken');
  ok(s.res.sparks.sub(sp0).eq(prev), 'and equals what the Awaken actually pays');
}

section('a gear\'s unlock through real resets (v0.3 sticky unlock)');
{
  const gi = i => ({ k: 'gear', t: 'main', i, n: 1 });
  const tempered = () => {
    const s = fresh();
    for (let i = 0; i < 3; i++) s.trains.main[i].lvl = B.UNLOCK_LVL + 5;
    s.trains.main[2].lvl = I.sim.cap(s, 2); I.dirty(s);
    ok(I.act(s, { k: 'temper', i: 2 }) && s.trains.main[2].lvl === B.TEMPER_DROP, 'set-up: gear 2 Tempered down to ' + B.TEMPER_DROP);
    return s;
  };
  let s = tempered();
  ok(I.sim.unlocked(s, 'main', 3) && I.info(s, gi(3)).locked === null, 'a Tempered gear 2 keeps gear 3 open');
  s.tot.ticksRewind = BN.from(B.REWIND_AT); I.dirty(s);
  L.reset(s, 'rewind');
  ok(s.trains.main[2].temper === 0 && !I.sim.unlocked(s, 'main', 3) && /^Needs Third Wheel at level 10$/.test(I.info(s, gi(3)).locked), 'a Rewind without keepTemper relocks it: "' + I.info(s, gi(3)).locked + '"');
  s = tempered(); L.reset(s, 'overhaul');
  ok(!I.sim.unlocked(s, 'main', 3), 'an Overhaul relocks it as well');
  // keepTemper alone (as in a save where only its Vertebra gives it): the Temper survives a Rewind, the level need not -> a level-0 Tempered gear opens nothing
  const kt = B.VERTEBRAE.find(v => v.eff.some(e => e[0] === 'keepTemper'));
  s = fresh(); s.built = 6; s.tot.blueprintsAw = BN.pow10(kt.atE); I.dirty(s);
  ok(I.mods(s).keepTemper === 1 && I.mods(s).keepLvl > 0, 'set-up: the keepTemper Vertebra is in, with some keepLvl');
  const g5 = s.trains.main[5]; g5.temper = 2; g5.lvl = I.sim.cap(s, 5); I.dirty(s);
  L.reset(s, 'rewind');
  ok(s.trains.main[5].temper === 2 && s.trains.main[5].lvl === Math.min(I.sim.cap(s, 5), I.mods(s).keepLvl), 'a real keepTemper Rewind keeps the Temper tier, and the level only as far as keepLvl');
  s.trains.main[5].lvl = 0; I.dirty(s);
  ok(!I.sim.unlocked(s, 'main', 6) && I.info(s, gi(6)).locked !== null, 'a level-0 gear whose Temper survived does not open its successor');
  s.trains.main[5].lvl = 1; I.dirty(s);
  ok(!I.sim.unlocked(s, 'main', 6) && /^Needs Barrel Wheel at level 10$|^Needs .* at level 10$/.test(I.info(s, gi(6)).locked || ''), 'owned again at level 1 with the kept Temper: its successor waits for level ' + B.UNLOCK_LVL + ', as the teaser says: "' + I.info(s, gi(6)).locked + '"');
  s.trains.main[5].lvl = B.UNLOCK_LVL; I.dirty(s);
  ok(I.sim.unlocked(s, 'main', 6), '... and opens at level ' + B.UNLOCK_LVL);
  s.trains.main[5].lvl = I.sim.cap(s, 5); I.dirty(s);
  ok(I.act(s, { k: 'temper', i: 5 }) && s.trains.main[5].lvl === B.TEMPER_DROP && I.sim.unlocked(s, 'main', 6), 'Tempered again in this run: it stays open at level ' + B.TEMPER_DROP);
}

section('release fixes: part strip when ready / empty, pace ETA cap, Governor migration note');
{
  // a part already paid for: no "short", no record clause
  let s = fresh(); s.counts.overhauls = 3; s.counts.rewinds = 3; s.built = 5; s.res.blueprints = BN.from(B.PARTS[5].cost).mul(1.0002); s.stats.bpBestPart = Math.log10(B.PARTS[5].cost) - 0.8; I.dirty(s);
  let g = L.nextGoal(s);
  ok(g.kind === 'part' && g.ready && g.sub === 'Ready to build' && g.shortBy === null && !/short/.test(g.sub), 'ready part: "Ready to build", no "short": "' + g.sub + '"');
  // not ready, under the Overhaul floor, no record yet: the strip says what starts the payout
  s.res.blueprints = BN.from(797); s.stats.bpBestPart = 0; s.tot.ticksOverhaul = BN.pow10(20); I.dirty(s);
  g = L.nextGoal(s);
  ok(g.kind === 'part' && /^Overhaul pays from .* Ticks this run$/.test(g.sub), 'just after a build: "' + g.sub + '"');
  // pace: no ETA past a day
  s = fresh(); s.built = 4; s.res.blueprints = BN.from(10); s.time.played = 2000; s.time.awaken = 2000; s.stats.ohLog = [[1500, 0], [1900, 0]]; I.dirty(s);
  let p = L.bpPace(s);
  ok(p.n === 2 && p.short.gt(0) && p.eta === null, 'pace: an ETA over ' + B.PACE_ETA_MAX + ' s is not given (would be ' + Math.round(p.short.toNumber() / 2 * 600) + ' s)');
  s.stats.ohLog = [[1500, 5], [1900, 5]]; I.dirty(s); p = L.bpPace(s);
  ok(p.eta !== null && p.eta <= B.PACE_ETA_MAX, 'pace: a near ETA is given (' + Math.round(p.eta) + ' s)');
}

section('records: Ticks best, payout best, the Overhaul ledger, resets, the pace line');
{
  const eFor = g => B.OVERHAUL_AT_E + B.BP_DIV * Math.log10(g);
  let s = fresh(); s.built = 2;
  s.res.ticks = BN.pow10(120); s.tot.ticksOverhaul = BN.pow10(eFor(10)); s.time.played = 1000; I.dirty(s);
  L.reset(s, 'overhaul');
  ok(Math.abs(s.stats.awBestE - 120) < 1e-9, 'the Ticks record is read before the wipe (' + s.stats.awBestE + ')');
  ok(Math.abs(s.stats.bpBestPart - 1) < 1e-9, 'bpBestPart = log10 of the best payout (' + s.stats.bpBestPart + ')');
  ok(s.stats.ohLog.length === 1 && s.stats.ohLog[0][0] === 1000 && Math.abs(s.stats.ohLog[0][1] - 1) < 1e-9, 'ohLog: [played, log10 payout]');
  s.res.ticks = BN.pow10(80); s.tot.ticksOverhaul = BN.pow10(eFor(3)); s.time.played = 1100; L.reset(s, 'overhaul');
  ok(Math.abs(s.stats.bpBestPart - 1) < 1e-9 && Math.abs(s.stats.awBestE - 120) < 1e-9, 'records only go up');
  for (let k = 0; k < 30; k++) { s.tot.ticksOverhaul = BN.pow10(eFor(2)); s.time.played = 2000 + k; L.reset(s, 'overhaul'); }
  eq(s.stats.ohLog.length, B.OH_LOG_MAX, 'ohLog keeps ' + B.OH_LOG_MAX);
  eq(s.stats.ohLog[s.stats.ohLog.length - 1][0], 2029, 'newest last');
  // a Journey start or leave, and a Rewind, are not payouts
  const n = s.stats.ohLog.length, best = s.stats.bpBestPart;
  s.tot.ticksOverhaul = BN.pow10(eFor(1e5)); L.reset(s, 'overhaul', { noGain: true }); L.reset(s, 'rewind');
  ok(s.stats.ohLog.length === n && s.stats.bpBestPart === best, 'noGain resets and Rewinds leave the ledger alone');
  // every Awaken-tier reset starts a new Awakening's records; only a real Awaken ends the Dream chain
  s.stats.bpSpentPart = BN.from(500); s.warp.best = 5; s.dreams.aw = 3; I.dirty(s);
  L.reset(s, 'awaken', { noGain: true });
  ok(s.stats.bpBestPart === 0 && s.stats.awBestE === 0 && s.stats.bpSpentPart.isZero() && s.warp.best === 0 && s.stats.ohLog.length === 0, 'a Dream entry / exit zeroes bpBestPart, awBestE, bpSpentPart, warp.best (and the ledger)');
  eq(s.dreams.aw, 3, '... but not the Dream chain');
  s.stats.awBestE = 100; s.warp.best = 4; s.built = 7; s.res.ticks = BN.pow10(B.CAP_E); s.tot.ticksAwaken = BN.pow10(B.CAP_E); I.dirty(s);
  L.reset(s, 'awaken');
  ok(s.dreams.aw === 0 && s.warp.best === 0 && s.stats.awBestE === 0, 'a real Awaken zeroes dreams.aw too');
  s.stats.bpBestPart = 5; s.stats.awBestE = 50; s.stats.ohRuns = [1, 2, 3]; I.dirty(s);
  L.reset(s, 'overhaul');
  eq(s.stats.ohRuns.length, 3, 'the auto run lengths survive resets (a habit, not a run)');

  // bpPace: the last 10 minutes, or the last 5 Overhauls
  s = fresh(); s.built = 3; s.res.blueprints = BN.from(100); s.time.played = 2000; s.time.awaken = 2000; s.stats.bpSpentPart = BN.from(9e4);
  s.stats.ohLog = [[1500, 2], [1700, 2], [1900, 3]]; I.dirty(s);
  let p = L.bpPace(s);
  ok(p.part === B.PARTS[3].name && p.mode === 'time' && p.n === 3 && p.earned.eq(1200) && p.span === 600 && p.short.eq(B.PARTS[3].cost - 100) && p.since === B.PARTS[2].name, 'pace: three Overhauls in the last 10 minutes');
  ok(Math.abs(p.eta - (B.PARTS[3].cost - 100) / 1200 * 600) < 1e-6, 'pace: eta = what is missing / earned x span');
  ok(p.spent.eq(9e4), 'pace: spent on body trains since the last part');
  s.stats.ohLog = [[100, 2], [200, 2], [300, 2], [1950, 3]]; p = L.bpPace(s);
  ok(p.mode === 'last' && p.n === 4 && p.earned.eq(1300) && p.span === 2000, 'pace: fewer than 2 in 10 minutes: the last 5, over the Awakening so far');
  ok(Math.abs(p.eta - (B.PARTS[3].cost - 100) / 1300 * 2000) < 1e-6, 'pace: eta over that span');
  s.stats.ohLog = []; for (let k = 0; k < 9; k++) s.stats.ohLog.push([100 * (k + 1), 2]); p = L.bpPace(s);
  ok(p.mode === 'last' && p.n === 5 && p.earned.eq(500) && p.span === 2000 - 400, 'pace: the last 5 of 9, over the time since just before them (' + p.span + ')');
  s.stats.ohLog = []; p = L.bpPace(s);
  ok(p.n === 0 && p.earned.isZero() && p.eta === null && p.short.eq(B.PARTS[3].cost - 100), 'pace: no Overhauls yet: no forecast, still the shortfall');
  s.stats.ohLog = [[1500, 2], [1700, 2]]; s.res.blueprints = BN.from(1e6); p = L.bpPace(s);
  ok(p.short.isZero() && p.eta === 0, 'pace: already enough: eta 0');
  s.built = 7; p = L.bpPace(s);
  ok(p.part === null && p.short === null && p.eta === null, 'pace: nothing left to build');
  s.built = 0; p = L.bpPace(s); ok(p.since === null, 'pace: before any part there is no "since"');
}

/* ====================================================================== */
section('auto-Overhaul never stalls while saving for a part (the shipped rule against the old one)');
{
  /* 06-body is loaded here, last, because earlier sections stub the build action; nothing follows. */
  require(src('06-body.js'));
  const reachBpPow = B.REACH_BP_POW; B.REACH_BP_POW = 0;
  /* A stand-in economy: the real sim steps (automation, hooks, resets) with a flat 1e45 Ticks/s credited each step, so a run reaches
     1e40 at once and Blueprints pay as the 30th root of the run. The player holds 1000 Blueprints saving for the Legs (2e5) and spends
     none: auto-Trains and auto-Parts are not fitted. */
  const income = (st, dt) => I.sim.addRes(st, 'ticks', BN.pow10(45).mul(dt));
  const drive = (mode, value, hours) => {
    const s = fresh(); s.built = 4; s.res.reach = BN.from('1e12'); s.res.blueprints = BN.from(1000); s.warp.best = B.WARP_MAX;
    I.act(s, { k: 'setAuto', key: 'overhaul', patch: { on: true, mode, value } });
    I.dirty(s);
    I.hooks.step.push(income);
    const at = [];
    const off = I.on('reset', e => { if (e.tier === 'overhaul') at.push(s.time.played); });
    try { for (let k = 0; k < hours * 3600; k++) I.sim.step(s, 1); } finally { off(); I.hooks.step.splice(I.hooks.step.indexOf(income), 1); }
    let gap = at.length ? at[0] : hours * 3600;
    for (let k = 1; k < at.length; k++) gap = Math.max(gap, at[k] - at[k - 1]);
    gap = Math.max(gap, hours * 3600 - (at.length ? at[at.length - 1] : 0));
    return { n: s.counts.overhauls, gap, held: s.res.blueprints, s };
  };
  const goal = drive('goal', 2, 3), old = drive('gain', 2, 3);
  ok(goal.n >= 40, 'goal mode: auto-Overhauls keep happening for three hours while saving for a part (' + goal.n + ')');
  ok(goal.gap <= 300, 'goal mode: the longest gap is under 5 minutes (' + Math.round(goal.gap) + ' s)');
  ok(goal.held.gt(1000), 'goal mode: the Blueprints it pays pile up toward the part (' + goal.held + ')');
  eq(old.n, 0, 'the old gain x2 rule on the same economy never fires (it needs +2000 on 1000 held): the stall');
  ok(old.gap >= 3 * 3600 - 1, 'and the gap is the whole run');
  const t = drive('time', 300, 3);
  ok(t.n >= 30 && t.n <= 36, 'time mode every 300 s: about 36 Overhauls (' + t.n + ')');
  B.REACH_BP_POW = reachBpPow;

  /* the v1 migration's Governor note (seen['note:gov03']): told once when the Governor acts at the first live step, else spent silently */
  const drainF = f => I.body.warpDrain(f);
  const lungs = (st, r) => {
    st.trains.lungs.forEach((g, k) => { g.lvl = k === 0 ? 1 : 0; }); st.trains.lungs[0].mult = BN.ONE; I.dirty(st);
    const r1 = I.sim.rate(st, 'lungs').toNumber(); st.trains.lungs[0].mult = BN.from(r / r1); I.dirty(st);
  };
  const GOVN = 'The Governor now holds time warp at what your Lungs sustain. Switch it off in the Lungs.';
  let sg = fresh(); sg.built = 4; sg.res.reach = BN.pow10(B.REACH_AT[2]).mul(2); sg.res.steam = BN.from(1e12); lungs(sg, drainF(3) * 1.5);
  sg.warp.on = false; sg.warp.best = -1; sg.seen['note:gov03'] = 1; I.dirty(sg);
  let msgs = events(['toast'], () => { for (let k = 0; k < 3; k++) I.sim.step(sg, B.STEP); }).map(e => e[1].msg);
  ok(sg.warp.on && sg.warp.factor === 3 && sg.seen['note:gov03'] === true && msgs.filter(m => m === GOVN).length === 1, 'v1 warp off + Governor: the note once, as warp goes on at x3: ' + JSON.stringify(msgs));
  msgs = events(['toast'], () => { for (let k = 0; k < 5; k++) I.sim.step(sg, B.STEP); }).map(e => e[1].msg);
  ok(!msgs.includes(GOVN), '... never again');
  sg = fresh(); sg.built = 2; sg.res.steam = BN.from(1e12); lungs(sg, drainF(3) * 1.5); sg.warp.best = -1; sg.seen['note:gov03'] = 1; I.dirty(sg);
  msgs = events(['toast'], () => { for (let k = 0; k < 3; k++) I.sim.step(sg, B.STEP); }).map(e => e[1].msg);
  ok(sg.seen['note:gov03'] === true && !msgs.includes(GOVN) && !sg.warp.on, 'no Governor yet: spent silently, warp stays off');
}

/* automatic resets never cut an Overwind short: they wait for it to end, then fire */
{
  const mk = () => { const s = I.newState(0); s.pawl = true; s.counts.rewinds = 5; s.built = 4; I.sim.addRes(s, 'reach', BN.from(1e7));
    s.res.cogs = BN.from(1); s.auto.rewind.on = true; s.auto.rewind.mode = 'gain'; s.auto.rewind.value = 2; s.auto.overhaul.on = false;
    I.sim.addRes(s, 'ticks', BN.from('1e14')); I.dirty(s); return s; };
  let s = mk();
  ok(I.mods(s).autoRewind === 1 && I.layers.canRewind(s) && I.layers.cogGain(s).gte(2), 'overwind guard setup: auto-Rewind would fire');
  s.overwind.active = 5; s.time.rewind = 10;
  const r0 = s.counts.rewinds;
  for (let k = 0; k < 40; k++) I.sim.step(s, 0.05);                 // 2 s of a 5 s Overwind
  ok(s.counts.rewinds === r0 && s.overwind.active > 0, 'auto-Rewind waits while an Overwind runs (' + (s.counts.rewinds - r0) + ' Rewinds, ' + s.overwind.active.toFixed(1) + ' s left)');
  for (let k = 0; k < 80; k++) I.sim.step(s, 0.05);                 // past the end of the Overwind
  ok(s.counts.rewinds > r0, 'auto-Rewind fires once the Overwind is over');
  s = mk(); s.time.rewind = 10; const r1 = s.counts.rewinds;
  for (let k = 0; k < 10; k++) I.sim.step(s, 0.05);
  ok(s.counts.rewinds > r1, 'with no Overwind running it fires at once, as before');
  s = mk(); s.overwind.active = 5;
  ok(I.act(s, { k: 'rewind' }) && s.overwind.active === 0, 'a Rewind made by hand still goes through during an Overwind');

  const o = I.newState(0); o.pawl = true; o.counts.overhauls = 5; o.built = 4; I.sim.addRes(o, 'reach', BN.from(1e7));
  o.auto.overhaul.on = true; o.auto.overhaul.mode = 'goal'; o.auto.rewind.on = false; o.time.overhaul = 30;
  I.sim.addRes(o, 'ticks', BN.from('1e70')); I.dirty(o);
  ok(I.layers.ohRule(o).state === 'due', 'overwind guard setup: auto-Overhaul is due (' + I.layers.ohRule(o).state + ')');
  o.overwind.active = 4;
  ok(I.layers.ohRule(o).state === 'overwind' && !I.layers.ohRule(o).due, 'auto-Overhaul reports "overwind" and is not due while one runs');
  const h0 = o.counts.overhauls;
  for (let k = 0; k < 40; k++) I.sim.step(o, 0.05);
  ok(o.counts.overhauls === h0, 'auto-Overhaul waits while an Overwind runs');
  for (let k = 0; k < 80; k++) I.sim.step(o, 0.05);
  ok(o.counts.overhauls > h0, 'auto-Overhaul fires once the Overwind is over');
  const pk = I.newState(0); pk.pawl = true; pk.counts.overhauls = 3; pk.time.overhaul = 60; I.sim.addRes(pk, 'ticks', BN.from('1e60')); I.dirty(pk);
  pk.overwind.active = 3; pk.stats.bpPeak = 0;
  for (let k = 0; k < 40; k++) I.sim.step(pk, 0.05);
  ok(pk.stats.bpPeak === 0, 'the run\'s best Blueprint rate is not recorded during an Overwind');
  for (let k = 0; k < 60; k++) I.sim.step(pk, 0.05);
  ok(pk.stats.bpPeak > 0, 'and is recorded again once it ends');
}

/* ====================================================================== */
section('once Lucid and whole, auto-Overhaul measures against the climb, and full Lungs are left alone');
{
  const s = I.newState(0); s.pawl = true; s.built = B.PARTS.length; s.res.reach = BN.from('1e12'); s.counts.overhauls = 3; s.creatures.moth = true;
  I.act(s, { k: 'setAuto', key: 'overhaul', patch: { on: true, mode: 'goal' } });
  s.tot.ticksOverhaul = BN.pow10(B.OVERHAUL_AT_E + 30); s.time.overhaul = 5; I.dirty(s);
  const L = I.layers, gain = L.bpGain(s); ok(gain.gt(100), 'a payout to measure');
  s.res.blueprints = BN.ZERO; s._bpAw = gain;                         // earned as much already, and the Moth spent it all
  ok(L.ohRule(s).due, 'before Lucid an empty purse is reason enough, as it was');
  s.lucid = true; I.dirty(s); ok(!L.ohRule(s).due && L.ohRule(s).conds[1].needs.eq(gain.mul(B.AUTO_OH_DOUBLE)), 'Lucid: it wants twice what the climb earned');
  s.res.blueprints = gain.mul(9); ok(L.ohBase(s).eq(gain.mul(9)), 'or twice what is held, if that is more');
  s.res.blueprints = BN.ZERO; s.built = 6; ok(L.ohRule(s).conds[1].met, 'while a part is unbuilt the purse counts');
  s.built = B.PARTS.length; s._bpAw = null; I.dirty(s); ok(L.ohRule(s).due, 'a climb that earned nothing yet fires at once');
  const got = L.bpGain(s); I.act(s, { k: 'overhaul' }); ok(s._bpAw && s._bpAw.eq(got), 'an Overhaul adds its payout to the climb');
  L.reset(s, 'awaken', { noGain: true }); ok(!s._bpAw, 'and a new climb starts from nothing');

  const m = I.newState(0); m.pawl = true; m.creatures.moth = true; m.built = 3; m.counts.overhauls = 3; ['heart', 'lungs', 'larm'].forEach(t => { m.trains[t][0].lvl = 1; });
  m.auto.trains.reserve = false; m.trains.lungs[0].mult = BN.pow10(40); I.dirty(m);
  const lv = t => m.trains[t].reduce((a, g) => a + g.lvl, 0), l0 = lv('lungs'), h0 = lv('heart');
  eq(I.body.warpSustain(m), B.WARP_MAX, 'Lungs that sustain the fastest warp'); ok(L.mothFull(m, 'lungs') && !L.mothFull(m, 'heart'), 'are full, and only they can be');
  I.sim.addRes(m, 'blueprints', BN.from(1e6)); for (let k = 0; k < 100; k++) I.sim.step(m, 0.05);
  eq(lv('lungs'), l0, 'the Moth leaves them alone'); ok(lv('heart') > h0, 'and feeds the rest');
  m.trains.lungs[0].mult = BN.ONE; I.dirty(m); I.sim.addRes(m, 'blueprints', BN.from(1e6)); for (let k = 0; k < 100; k++) I.sim.step(m, 0.05);
  ok(lv('lungs') > l0, 'Lungs short of it are fed again');
}

section('ohRule opts.asIf, ohRule conds, L.bpOutlook');
{
  const reachBpPow = B.REACH_BP_POW; B.REACH_BP_POW = 0;
  const eFor = g => B.OVERHAUL_AT_E + B.BP_DIV * Math.log10(g);
  const mk = (mode, o) => {
    o = o || {};
    const s = fresh(); s.built = o.built === undefined ? 4 : o.built; s.res.reach = BN.from('1e12');
    I.act(s, { k: 'setAuto', key: 'overhaul', patch: { on: o.on !== false, mode, value: o.value === undefined ? 2 : o.value } });
    s.res.blueprints = BN.from(o.held || 0);
    s.tot.ticksOverhaul = BN.pow10(eFor(o.gain || 1)); s.time.overhaul = o.clock === undefined ? 5 : o.clock;
    if (o.peak) s.stats.bpPeak = Math.log10(1 + o.peak * 1000);
    I.dirty(s);
    return s;
  };
  const cond = (r, id) => r.conds.find(c => c.id === id);
  const OLD = ['mode', 'state', 'due', 'gain', 'held', 'value', 'firesAt', 'firesWhy', 'partName', 'pace', 'paceIn', 'timeLeft', 'clock', 'usual', 'long'];
  const snapOf = r => JSON.stringify(OLD.map(k => [k, r[k] === null || r[k] === undefined ? null : (r[k] instanceof BN ? r[k].toJSON() : r[k])]));

  // the default call is unchanged: documented fields in several states, hand-derived
  let s = mk('goal', { held: 5, gain: 1 }), r = L.ohRule(s);
  eq(snapOf(r), snapOf(L.ohRule(s, {})), 'ohRule(s, {}) equals ohRule(s)');
  eq(snapOf(r), snapOf(L.ohRule(s, { asIf: false })), 'ohRule(s, {asIf:false}) equals ohRule(s)');
  ok(r.state === 'wait' && !r.due && r.firesWhy === 'double' && r.firesAt.eq(10) && r.partName === B.PARTS[4].name && r.pace === null && r.paceIn === B.AUTO_OH_PACE_MIN - 5 && r.timeLeft === null && r.clock === 5 && r.usual === null && r.long === false && r.mode === 'goal' && r.value === 2, 'goal wait: every documented field as before');
  s = mk('goal', { held: 150000, gain: 49000 }); r = L.ohRule(s);
  ok(r.firesWhy === 'part' && r.firesAt.eq(B.PARTS[4].cost - 150000) && !r.due, 'goal part: firesAt/firesWhy as before');
  s = mk('gain', { held: 100, gain: 250, value: 3, built: 6 }); r = L.ohRule(s);
  ok(r.firesWhy === 'gain' && r.firesAt.eq(300) && !r.due && r.paceIn === null && r.pace === null, 'gain: as before');
  s = mk('time', { value: 300, clock: 100, gain: 5, held: 7 }); r = L.ohRule(s);
  ok(r.firesAt === null && r.firesWhy === null && r.timeLeft === 200 && !r.due, 'time: as before');
  s = mk('time', { value: 300, clock: 100, gain: 5, held: 7, on: false }); r = L.ohRule(s);
  ok(r.state === 'off' && r.timeLeft === 200, 'switch off: state off, but the fields are still filled');
  ok(L.ohRule(mk('time')).conds.length === 0 && L.ohRule(mk('gain')).conds.length === 0, 'conds is [] outside goal mode');
  ok(Array.isArray(L.ohRule(mk('goal', { on: false })).conds) && L.ohRule(mk('goal', { on: false })).conds.length === 3, 'conds is filled in goal mode even with the switch off');

  // asIf matches the switch being on, per mode and in a spread of situations
  const cases = [
    ['goal', { held: 5, gain: 1 }], ['goal', { held: 250000, gain: 600000 }], ['goal', { held: 1e9, gain: 1000, clock: 130, peak: 1000 }],
    ['goal', { held: 1e9, gain: 1000, clock: 100, peak: 1000 }], ['goal', { held: 100, gain: 150, built: 6 }], ['goal', { built: 7, held: 3, gain: 9 }],
    ['gain', { held: 100, gain: 250, value: 3, built: 6 }], ['gain', { held: 100, gain: 250, value: 2, built: 6 }],
    ['time', { value: 300, clock: 100, gain: 5, held: 7 }], ['time', { value: 300, clock: 400, gain: 5, held: 7 }]
  ];
  cases.forEach(([mode, o]) => {
    const on = mk(mode, o), off = mk(mode, Object.assign({}, o, { on: false }));
    const a = L.ohRule(on), b = L.ohRule(off, { asIf: true });
    eq(snapOf(b), snapOf(a), `asIf with the switch off == switch on (${mode} ${JSON.stringify(o)})`);
    eq(JSON.stringify(b.conds.map(c => [c.id, c.met])), JSON.stringify(a.conds.map(c => [c.id, c.met])), `asIf conds == switch on (${mode})`);
    eq(L.ohRule(off).state, 'off', `without asIf the same state stays off (${mode})`);
    eq(snapOf(L.ohRule(on, { asIf: true })), snapOf(a), `asIf on an already-on rule changes nothing (${mode})`);
  });

  // special states under asIf
  const asif = s => L.ohRule(s, { asIf: true });
  s = mk('goal', { on: false, built: 3 }); eq(asif(s).state, 'off', 'asIf: no Reach grant (built 3) still reads off');
  s = mk('goal', { on: false }); s.res.reach = BN.ZERO; I.dirty(s); eq(asif(s).state, 'off', 'asIf: no Reach still reads off');
  s = mk('goal', { on: false }); s.journeys.active = 'j1'; I.dirty(s); eq(asif(s).state, 'journey', 'asIf: journey');
  s = mk('goal', { on: false, clock: 0.2 }); eq(asif(s).state, 'early', 'asIf: early');
  s = mk('goal', { on: false }); s.tot.ticksOverhaul = BN.pow10(31); eq(asif(s).state, 'locked', 'asIf: locked');
  s = mk('goal', { on: false, built: 7 }); s.res.ticks = BN.pow10(B.CAP_E); I.dirty(s); eq(asif(s).state, 'cap', 'asIf: cap');
  s = mk('goal', { on: false, held: 5, gain: 1 }); eq(asif(s).state, 'wait', 'asIf: wait');
  s = mk('goal', { on: false, held: 5, gain: 100 }); r = asif(s); ok(r.state === 'due' && r.due, 'asIf: due (switch off)');
  s.overwind = { charge: 0, hold: 0, active: 4 }; I.dirty(s); r = asif(s);
  ok(r.state === 'overwind' && !r.due, 'asIf: overwind while one runs');
  const engineN = s.counts.overhauls; for (let k = 0; k < 20; k++) I.sim.step(s, 0.05);
  eq(s.counts.overhauls, engineN, 'asIf never makes the engine fire: the switch is still off');

  // conds: a part-finishing case (Legs cost, hold part of it)
  const cost4 = B.PARTS[4].cost;
  s = mk('goal', { held: cost4 - 40000, gain: 49000 }); r = L.ohRule(s);
  let c = cond(r, 'part');
  ok(c.met && c.pays.eq(49000) && c.needs.eq(40000), 'part met: pays 49000 against a 40000 shortfall');
  ok(c.partName === B.PARTS[4].name, 'part cond names the part');
  ok(r.due && r.firesWhy, 'part case is due');
  s = mk('goal', { held: cost4 - 60000, gain: 49000 }); r = L.ohRule(s); c = cond(r, 'part');
  ok(!c.met && c.needs.eq(60000) && c.pays.eq(49000), 'part unmet: pays 49000, needs the 60000 shortfall');
  ok(!cond(r, 'double').met && cond(r, 'double').needs.eq(2 * (cost4 - 60000)), 'double unmet: needs 2 x held');
  // a doubling case
  s = mk('goal', { held: 500, gain: 1000, built: 4 }); r = L.ohRule(s);
  ok(cond(r, 'double').met && cond(r, 'double').needs.eq(1000), 'double met at exactly 2 x held');
  ok(!cond(r, 'part').met && cond(r, 'part').needs.eq(cost4 - 500), 'part not met in the doubling case');
  s = mk('goal', { held: 0, gain: 1 }); r = L.ohRule(s);
  ok(cond(r, 'double').needs.eq(1), 'double needs at least 1 with nothing held');
  // no Spine left to build
  s = mk('goal', { held: 100, gain: 250, built: B.PARTS.length }); r = L.ohRule(s);
  c = cond(r, 'part');
  ok(!c.met && c.needs === null && c.partName === null, 'no part left: part cond unmet, needs null, no partName');
  ok(c.pays.eq(250), 'no part left: pays still reported');
  ok(cond(r, 'double').met && r.due, 'no part left: the doubling still fires');
  s = mk('goal', { held: cost4 + 5, gain: 1 }); c = cond(L.ohRule(s), 'part');
  ok(!c.met && c.needs === null, 'part already affordable: needs null, not met');
  // a pace case, before and after the 2-minute mark
  s = mk('goal', { held: 1e9, gain: 1000, clock: 60, peak: 1000 }); r = L.ohRule(s); c = cond(r, 'pace');
  ok(!c.armed && !c.met && c.min === B.AUTO_OH_PACE_MIN && c.frac === B.AUTO_OH_PACE_FRAC && c.clock === 60, 'pace before 2 min: not armed, not met, carries min/frac/clock');
  ok(Math.abs(c.pace - (1000 * 60 / 60) / 1000) < 1e-9 && c.pace === r.pace, 'pace before 2 min: pace is still reported (1000/min over best 1000 = 1)');
  ok(!r.due, 'pace before 2 min: not due');
  s = mk('goal', { held: 1e9, gain: 1000, clock: 100, peak: 1000 }); r = L.ohRule(s); c = cond(r, 'pace');
  ok(!c.armed && !c.met, 'pace at 100 s (rate 600/min = 60% of best): below the line but not armed, not met');
  s = mk('goal', { held: 1e9, gain: 1000, clock: 130, peak: 1000 }); r = L.ohRule(s); c = cond(r, 'pace');
  ok(c.armed && c.met && Math.abs(c.pace - (1000 * 60 / 130) / 1000) < 1e-6 && r.due, 'pace after 2 min: armed, met, due, 46%');
  s = mk('goal', { held: 1e9, gain: 1000, clock: 130, peak: 500 }); c = cond(L.ohRule(s), 'pace');
  ok(c.armed && !c.met, 'pace above the line: armed, not met');
  s = mk('goal', { held: 1e9, gain: 1000, clock: 130, peak: 0 }); r = L.ohRule(s); c = cond(r, 'pace');
  ok(c.armed && !c.met && c.pace === null, 'no best yet: pace null, not met');
  ok(c.clock === 130, 'clock carried');

  // bpOutlook, hand-computed
  const K = Math.pow(10, B.BP_DIV * Math.log10(1.1));
  ok(Math.abs(K - Math.pow(1.1, 0) * Math.pow(10, 30 * 0.04139268515822508)) / K < 1e-12, 'stepK formula sanity');
  s = mk('goal', { held: 0, gain: 1000, clock: 130, peak: 1000 }); let o = L.bpOutlook(s);
  ok(o.can && o.gain.eq(1000), 'outlook: can, gain 1000');
  nearBN(o.rate, 1000 * 60 / 130, 1e-6, 'outlook: rate = gain x 60 / clock');
  nearBN(o.peak, 1000, 1e-6, 'outlook: peak is the recorded best');
  ok(Math.abs(o.pace - 60 / 130) < 1e-6, 'outlook: pace = rate / peak');
  ok(o.past, 'outlook: 46% at 130 s is past');
  ok(Math.abs(o.stepK - K) / K < 1e-12 && K > 17.4 && K < 17.5, 'outlook: stepK from BP_DIV (~17.45)');
  const tps = I.sim.rate(s, 'main');
  if (tps.m !== 0) {
    const want = s.tot.ticksOverhaul.mul(K - 1).div(tps);
    if (want.lt(86400)) ok(Math.abs(o.stepSecs - want.toNumber()) / want.toNumber() < 1e-9, 'outlook: stepSecs = (K-1) x Ticks / rate'); else eq(o.stepSecs, null, 'outlook: a day or more -> null');
  } else eq(o.stepSecs, null, 'outlook: no income -> null stepSecs');
  // a live income so stepSecs has a hand-computed value: Ticks this run = 1e40 x 10^(30 x ...) with a known rate
  s = mk('goal', { held: 0, gain: 1000, clock: 130, peak: 1000 });
  const realRate = I.sim.rate; 
  I.sim.rate = (st, t) => BN.from('1e128');           // 1e128 Ticks/s against a 1e130-Tick run
  o = L.bpOutlook(s);
  const T = s.tot.ticksOverhaul; const hand = (K - 1) * Math.pow(10, T.log10() - 128);
  ok(Math.abs(o.stepSecs - hand) / hand < 1e-9, `outlook: stepSecs hand-computed at 1e128 Ticks/s (~1646 s) (got ${o.stepSecs}, want ${hand})`);
  I.sim.rate = (st, t) => BN.from('1e120');           // far too slow: not within a day
  eq(L.bpOutlook(s).stepSecs, null, 'outlook: a day or more -> null');
  I.sim.rate = (st, t) => BN.ZERO;
  eq(L.bpOutlook(s).stepSecs, null, 'outlook: no income -> null');
  I.sim.rate = realRate;
  // the 80% boundary and the 2-minute mark
  const edge = (clock, gain, peak) => L.bpOutlook(mk('goal', { held: 0, gain, clock, peak })).past;
  // rate = gain x 60 / clock; with gain 800, clock 60 -> 800/min; peak 1000 -> exactly 80% (not below)
  ok(!edge(120, 1600, 1000), 'past: exactly 80% is not past');
  ok(edge(120, 1599, 1000), 'past: just under 80% is past');
  ok(!edge(119, 100, 1000), 'past: before the 2-minute mark is never past');
  ok(edge(120, 100, 1000), 'past: at the 2-minute mark it can be');
  ok(!L.bpOutlook(mk('goal', { held: 0, gain: 100, clock: 130, peak: 0 })).past, 'past: no best yet -> false');
  o = L.bpOutlook(mk('goal', { held: 0, gain: 100, clock: 130, peak: 0 }));
  ok(o.pace === null && o.peak.eq(o.rate) && o.pace === L.ohRule(mk('goal', { held: 0, gain: 100, clock: 130, peak: 0 })).pace, 'outlook: no recorded best -> pace null (as ohRule), peak falls back to the rate');
  s = mk('goal', { held: 0, gain: 1 }); s.tot.ticksOverhaul = BN.pow10(39.9); I.dirty(s); o = L.bpOutlook(s);
  ok(!o.can && o.gain.isZero() && o.rate.isZero() && !o.past && o.stepSecs === null, 'outlook: can=false below 1e40, gain/rate zero');
  s = mk('goal', { held: 0, gain: 1, clock: 0.5 }); o = L.bpOutlook(s);
  ok(o.can && o.rate.isZero(), 'outlook: rate is zero in the first second (as L.bpRate)');
  ok(o.rate.eq(L.bpRate(s)) && o.peak.eq(L.bpPeak(s)) || o.peak.eq(o.rate), 'outlook: rate matches L.bpRate');
  s = mk('goal', { held: 0, gain: 1000, clock: 130, peak: 300 }); o = L.bpOutlook(s);
  ok(o.peak.gte(o.rate) && o.pace <= 1 + 1e-12 && !o.past, 'outlook: a rate above the recorded best lifts peak, pace caps at 1');
  s = mk('goal', { held: 0, gain: 1000, clock: 130, peak: 1000 }); s.tot.ticksOverhaul = BN.pow10(eFor(1000)); I.dirty(s);
  o = L.bpOutlook(s); r = L.ohRule(s);
  ok(o.past === cond(r, 'pace').met, 'outlook.past agrees with the rule\'s pace condition');
  ok(Math.abs(o.pace - r.pace) < 1e-9, 'outlook.pace agrees with ohRule.pace');

  // cheap enough for 8 Hz
  s = mk('goal', { held: 123456, gain: 98765, clock: 300, peak: 5000 });
  let t0 = process.hrtime.bigint();
  for (let k = 0; k < 10000; k++) { L.ohRule(s); L.ohRule(s, { asIf: true }); }
  let ms = Number(process.hrtime.bigint() - t0) / 1e6;
  ok(ms < 1000, `20000 ohRule calls in ${ms.toFixed(0)} ms`);
  t0 = process.hrtime.bigint();
  for (let k = 0; k < 10000; k++) L.bpOutlook(s);
  ms = Number(process.hrtime.bigint() - t0) / 1e6;
  ok(ms < 1000, `10000 bpOutlook calls in ${ms.toFixed(0)} ms`);

  B.REACH_BP_POW = reachBpPow;
}

/* the Moth is directed: a switch per train, and an optional reserve for the next part */
{
  const mk = () => { const s = I.newState(0); s.pawl = true; s.creatures.moth = true; s.built = 3; s.counts.overhauls = 3;
    s.trains.heart[0].lvl = 1; s.trains.lungs[0].lvl = 1; s.trains.larm[0].lvl = 1; s.auto.trains.reserve = false; I.dirty(s); return s; };
  const lv = (s, t) => s.trains[t].reduce((a, g) => a + g.lvl, 0);
  const next = (s) => BN.from(I.body && I.body.partCost ? I.body.partCost(s.built) : B.PARTS[s.built].cost);
  let s = mk();
  ok(I.mods(s).autoTrains === 1 && I.layers.mothFeeds(s, 'lungs') && !I.layers.mothReserve(s), 'Moth setup: owned, every train fed, reserve off');
  // a train switched off is left alone
  I.act(s, { k: 'setAuto', key: 'trains', patch: { feed: { larm: false } } });
  ok(!I.layers.mothFeeds(s, 'larm') && I.layers.mothFeeds(s, 'heart'), 'setAuto switches one train off and leaves the others');
  I.sim.addRes(s, 'blueprints', BN.from(1e6));
  const a0 = lv(s, 'larm'), h0 = lv(s, 'heart'), l0 = lv(s, 'lungs');
  for (let k = 0; k < 200; k++) I.sim.step(s, 0.05);
  ok(lv(s, 'larm') === a0, 'the Left Arm train, switched off, gets nothing');
  ok(lv(s, 'heart') > h0 && lv(s, 'lungs') > l0, 'the trains left on are still bought');
  I.act(s, { k: 'setAuto', key: 'trains', patch: { feed: { nosuch: false } } });
  ok(s.auto.trains.feed.nosuch === undefined, 'an unknown train id is ignored');
  // the reserve rule
  s = mk(); s.auto.trains.reserve = true; I.dirty(s);
  const cost = next(s);
  s.res.blueprints = cost.mul(0.6);
  ok(I.layers.mothReserve(s) && I.layers.mothKept(s).eq(cost) && I.layers.mothBudget(s).isZero(), 'reserve on, short of the next part: nothing to spend');
  const b0 = s.res.blueprints, t0 = lv(s, 'heart') + lv(s, 'lungs') + lv(s, 'larm');
  for (let k = 0; k < 200; k++) I.sim.step(s, 0.05);
  ok(s.res.blueprints.eq(b0) && lv(s, 'heart') + lv(s, 'lungs') + lv(s, 'larm') === t0, 'and the Moth spends nothing while you save');
  s.res.blueprints = cost.mul(1.5);
  ok(Math.abs(I.layers.mothBudget(s).div(cost).toNumber() - 0.5) < 1e-9, 'holding 1.5x the cost, only the half beyond it may be spent');
  for (let k = 0; k < 400; k++) I.sim.step(s, 0.05);
  ok(s.res.blueprints.gte(cost) && s.res.blueprints.lt(cost.mul(1.5)), 'it spends the surplus and never dips below the next part (' + I.fmt(s.res.blueprints) + ' of ' + I.fmt(cost) + ')');
  ok(I.can(s, { k: 'build' }), 'so the part is still affordable');
  I.act(s, { k: 'setAuto', key: 'trains', patch: { reserve: false } });
  ok(!I.layers.mothReserve(s) && I.layers.mothBudget(s).eq(s.res.blueprints), 'reserve off: everything held may be spent');
  // nothing left to build: the reserve has nothing to keep
  s = mk(); s.built = B.PARTS.length; s.auto.trains.reserve = true; s.res.blueprints = BN.from(1e9); I.dirty(s);
  ok(I.layers.mothKept(s).isZero() && I.layers.mothBudget(s).eq(1e9), 'with every part built the reserve keeps nothing back');
  // the master switch
  s = mk(); I.act(s, { k: 'setAuto', key: 'trains', patch: { on: false } }); I.sim.addRes(s, 'blueprints', BN.from(1e6));
  for (let k = 0; k < 60; k++) I.sim.step(s, 0.05);
  ok(s.res.blueprints.eq(1e6), 'switched off altogether, it spends nothing');
}
/* bulk Moth buys cheapest-first: a player's Head train (2026-12-21) held 1.48e13 Blueprints and bought nothing, because an
   even split gave each of six similarly priced gears a sixth of the purse, less than any one level */
{
  const s = I.newState(0); s.pawl = true; s.creatures.moth = true; s.built = B.PARTS.length; s.res.grip = BN.from(1e6);
  for (const id in s.auto.trains.feed) s.auto.trains.feed[id] = id === 'head';
  s.auto.trains.reserve = false;
  const lv0 = [26, 22, 18, 14, 11, 8];
  lv0.forEach((l, i) => { s.trains.head[i].lvl = l; });
  s.res.blueprints = BN.from(1.48e13); I.dirty(s);
  ok(I.mods(s).autoBulk === 1, 'cheapest-first setup: bulk on');
  const price = i => I.sim.levelCost(s, 'head', i, s.trains.head[i].lvl);
  ok(lv0.every((l, i) => price(i).gt(BN.from(1.48e13).div(6))), 'every next level costs more than an even sixth of the purse');
  I.layers.autoStep(s, I.layers.autoInterval(s) * 1.01);      // one pass
  const bought = s.trains.head.map((g, i) => g.lvl - lv0[i]);
  ok(bought[0] === 1 && bought[1] === 1 && bought.reduce((a, b) => a + b, 0) === 2, 'one pass buys the two cheapest levels (' + bought.join(',') + ')');
  const cheapest = Math.min(...[0, 1, 2, 3, 4, 5].map(i => price(i).toNumber()));
  ok(s.res.blueprints.toNumber() < cheapest, 'and leaves less than the cheapest next level (' + I.fmt(s.res.blueprints) + ' < ' + I.fmt(BN.from(cheapest)) + ')');
  ok(s.trains.head[5].lvl === 8 && s.trains.head[4].lvl === 11, 'the dear outer gears wait their turn rather than take the purse');
  ok(s.res.blueprints.gte(0) && I.sim.levelCost(s, 'head', 0, 1).gt(0), 'levelCost: a positive price');
}
/* until the body is complete the bulk Moth keeps a float of one level's price per fed gear, so the next part gets built */
{
  const setup = built => {
    const s = I.newState(0); s.pawl = true; s.creatures.moth = true; s.built = built; s.res.grip = BN.from(1e6);
    for (const id in s.auto.trains.feed) s.auto.trains.feed[id] = id === 'heart';
    s.auto.trains.reserve = false;
    [12, 9, 6, 3].forEach((l, i) => { s.trains.heart[i].lvl = l; });
    I.dirty(s);
    return s;
  };
  const cheapest = s => Math.min(...s.trains.heart.map((g, i) => I.sim.levelCost(s, 'heart', i, g.lvl).toNumber()));
  const levels = s => s.trains.heart.reduce((n, g) => n + g.lvl, 0);
  const pass = s => I.layers.autoStep(s, I.layers.autoInterval(s) * 1.01);
  const part = setup(B.PARTS.length - 1), whole = setup(B.PARTS.length), purse = BN.from(cheapest(part) * 3.9);
  ok(I.mods(part).autoBulk === 1, 'float setup: bulk on');
  [part, whole].forEach(s => { s.res.blueprints = purse; pass(s); });
  ok(levels(part) === 30 && part.res.blueprints.eq(purse), 'a part still unbuilt: under four prices for four gears, the Moth waits');
  ok(levels(whole) > 30, 'body complete: the same purse is spent');
  const rich = setup(B.PARTS.length - 1); rich.res.blueprints = BN.from(cheapest(rich) * 40); pass(rich);
  const c = cheapest(rich), left = rich.res.blueprints.toNumber();
  ok(levels(rich) > 30 && left < 4 * c && left > c, 'with plenty it buys down to the float and stops there');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
