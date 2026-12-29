#!/usr/bin/env node
/* idol — Clocktower test: every formula of CLOCKTOWER.md section 4, the API and actions of section 6, the state of section 5
   (round trip, old saves, hostile saves), and the owner decisions of section 1. Requires src 00..08 and 10. Exits non-zero on failure. */
'use strict';
const path = require('path');
const src = n => path.join(__dirname, '..', 'src', n);
['00-bignum', '01-format', '02-balance', '03-state', '04-sim', '05-layers', '06-body', '07-endgame', '08-tower', '10-save'].forEach(f => require(src(f + '.js')));
const I = globalThis.IDOL;
const BN = I.BN, B = I.BAL, W = B.TOWER, T = I.tower, L = I.layers;

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) { passed++; return; } failed++; console.error('FAIL: ' + msg); }
function eq(a, b, msg) { ok(a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); }
function near(a, b, msg, rel) { a = BN.isBN(a) ? a.toNumber() : a; ok(Math.abs(a - b) <= (rel || 1e-9) * Math.max(1, Math.abs(b)), `${msg} (got ${a}, want ${b})`); }
function section(n) { console.log('- ' + n); }
let log = [];
['swing', 'strike', 'comp', 'peal', 'reset', 'buy', 'golden'].forEach(e => I.on(e, d => log.push([e, d])));
const evs = e => log.filter(x => x[0] === e).map(x => x[1]);

/* a Lucid player with every creature; hour = Hours struck */
function lucid(hour) {
  const s = I.newState(1);
  s.pawl = true; s.lucid = true; s.built = B.PARTS.length;
  s.counts = Object.assign(s.counts, { rewinds: 9, overhauls: 9, awakens: 9 });
  B.DREAMS.forEach(d => { s.dreams.done[d.id] = true; });
  B.CREATURES.forEach(c => { s.creatures[c.id] = true; });
  s.tot.sparks = BN.from(1e5);
  s.golden.next = 1e12;
  s.tower.hour = hour || 0;
  I.dirty(s);
  return s;
}
/* ready to Awaken, `past` orders beyond the limit, `secs` into the Awakening */
function ready(s, past, secs) {
  s.built = B.PARTS.length;
  s.res.ticks = BN.pow10(B.CAP_E + 1);
  s.tot.ticksAwaken = BN.pow10(308 + (past || 0));
  s.time.awaken = secs === undefined ? W.ARC_SECS : secs;
  I.dirty(s);
  return s;
}
const own = (s, id, wear) => { s.tower.comps[id].own = true; s.tower.comps[id].wear = wear || 0; I.dirty(s); return s; };
const IDS = W.COMPS.map(c => c.id);
const plain = s => JSON.stringify(I.util.clone(s));

/* ------------------------------------------------------------------ */
section('manifest');
{
  eq(W.HOURS.length, 12, 'twelve Hours'); eq(W.HOURS_BUILT, 4, 'four built');
  W.HOURS.forEach((h, k) => {
    ok(h.n === k + 1 && h.roman && h.name && h.sym, 'Hour ' + (k + 1) + ' has a name and a symbol');
    ok(k < W.HOURS_BUILT ? h.at > (k ? W.HOURS[k - 1].at : 0) && h.chimes > 0 : h.at === null, 'Hour ' + h.roman + ': a target only when built');
  });
  eq(W.WHEELS.length, 5, 'five wheels');
  eq(new Set(W.CHANGES.map(c => c.id)).size, W.CHANGES.length, 'change ids unique');
  const ruleKeys = new Set([].concat(...B.DREAMS.concat(B.JOURNEYS).map(d => d.rules.map(r => r[0]))));
  W.CHANGES.forEach(c => ok(c.rules.length && c.rules.every(r => ruleKeys.has(r[0])), 'change ' + c.id + ' is made of Dream and Journey rules'));
  [].concat(...W.COMPS.map(c => c.eff), W.PEND_EFF, ...W.CHANGES.map(c => c.rules)).forEach(e => ok(!!B.MODS[e[0]], 'mod key ' + e[0] + ' exists'));
}

section('numbers typed in descriptions follow the balance');
{
  const c = id => W.COMPS.find(x => x.id === id), e = (d, k) => d.eff.find(x => x[0] === k)[1](1), pc = x => Math.round((x - 1) * 100) + '%';
  ok(W.HOURS[W.QUARTER_HOUR - 1].desc.includes(W.QUARTER_EVERY + 'th') && W.HOURS[W.QUARTER_HOUR - 1].desc.includes('×' + W.QUARTER_MULT), 'Quarter Bells');
  ok(c('fusee').desc.includes(pc(e(c('fusee'), 'arc'))), 'Fusee: wider'); ok(c('repeater').desc.includes(pc(e(c('repeater'), 'sparks'))) && e(c('repeater'), 'blueprints') === 2, 'Repeater: Sparks, double Blueprints');
  ok(c('moonphase').desc.includes(W.MOON_SWINGS + ' swings'), 'Moonphase'); W.LENGTHS.filter(l => l.past).forEach(l => ok(l.desc.includes(l.past + ' zeros'), l.id)); eq(W.LENGTHS.map(l => l.secs).join(), '60,90,150', 'the lengths in words: a minute, a minute and a half, two and a half');
}

section('Chimes upgrade the Complications');
{
  let s = lucid(2); s.res.chimes = BN.from(1e6); const up = id => I.act(s, { k: 'compUp', id });
  ok(!up('repeater') && I.info(s, { k: 'compUp', id: 'repeater' }).locked, 'not before it is owned'); ok(!up('nope'), 'nonsense refused');
  IDS.forEach(id => own(s, id, 1)); s.tower.slots[0] = 'repeater'; I.dirty(s);
  const bp0 = I.mods(s).blueprints, before = s.res.chimes; ok(up('repeater'), 'bought'); near(before.sub(s.res.chimes), T.comp('repeater').cost, 'the first level costs what the Complication did');
  near(I.mods(s).blueprints.div(bp0), 2.25 / 2, 'Blueprints x2 -> x2.25'); near(T.strength(s, 'repeater'), 1.25, 'strength 125%');
  eq(I.costOf(s, { k: 'compUp', id: 'repeater' }).amt.toNumber(), T.comp('repeater').cost * W.COMP_UP_GROWTH, 'the next costs twice as much');
  while (up('repeater')); eq(s.tower.comps.repeater.lvl, W.COMP_UP_MAX, 'up to the last level'); ok(I.info(s, { k: 'compUp', id: 'repeater' }).max && I.costOf(s, { k: 'compUp', id: 'repeater' }) === null, 'then no more');
  while (up('fusee')); s.tower.slots[0] = 'fusee'; I.dirty(s); near(I.mods(s).carry, 0.4, 'the Fusee never carries more'); near(I.mods(s).arc, 1 + 0.15 * 2.25, 'but sweeps wider');
  s.tower.slots[0] = 'tourbillon'; I.dirty(s); ok(I.mods(s).noGolden, 'the Tourbillon stops Golden Cogs'); const g0 = I.mods(s).goldFreq; const p0 = I.mods(s).owPow; up('tourbillon'); near(I.mods(s).owPow / p0, 1 + W.COMP_UP_OW, 'a level makes Overwind stronger');
  ok(!I.mods(s).noGolden && I.mods(s).owShare === 1, 'one level brings them back, and Overwind stays whole'); near(I.mods(s).goldFreq / g0, W.COMP_UP_GOLD, 'at that share of the usual rate');
  const lv = JSON.stringify(s.tower.comps); s.tower.strokes = BN.from(W.HOURS[2].at).mul(2); I.dirty(s); ok(I.act(s, { k: 'strike' }), 'struck'); eq(JSON.stringify(s.tower.comps), lv, 'a Strike keeps them');
  eq(JSON.stringify(I.save.parse(I.save.serialize(s)).tower.comps), lv, 'and so does a save');
  const o = JSON.parse(I.save.serialize(s)); IDS.forEach(id => delete o.tower.comps[id].lvl); ok(IDS.every(id => I.save.parse(JSON.stringify(o)).tower.comps[id].lvl === 0), 'a save from before upgrades starts at level 0');
  s = lucid(2); own(s, 'fusee'); s.res.chimes = BN.from(T.comp('fusee').cost - 1); ok(!I.act(s, { k: 'compUp', id: 'fusee' }), 'not without the Chimes');
}

section('a climb that runs itself is quiet');
{
  const s = lucid(1); s.auto.overhaul.on = false; ok(!T.quiet(s), 'by hand: full scenes'); I.act(s, { k: 'pendSet', on: true }); ok(T.quiet(s), 'with the Pendulum on');
  s.tower.pend.on = false; ok(T.quiet(s), 'auto-Overhaul alone is enough'); s.lucid = false; ok(!T.quiet(s), 'never before Lucid');
}

section('closed before Lucid');
{
  const s = ready(lucid(0), 0); s.lucid = false; s.tower.wheels[0].lvl = 5; I.dirty(s);
  ok(!T.open(s), 'closed');
  const before = JSON.stringify(s.tower);
  ['towerWheel', 'strike', 'compBuy', 'compUp', 'compMount', 'pendSet', 'pealStart', 'pealEnd'].forEach(k => {
    const a = { k, i: 0, n: 1, id: 'fusee', on: true, changes: ['teeth', 'small'] };
    s.res.sparks = s.res.chimes = BN.from(1e9);
    ok(!I.can(s, a) && !I.act(s, a) && !!I.info(s, a).locked, k + ' refused before Lucid');
  });
  I.act(s, { k: 'awaken' });
  eq(JSON.stringify(s.tower), before, 'an Awaken before Lucid is not a swing');
  eq(evs('swing').length, 0, 'and says nothing');
  const g = L.nextGoal(s); ok(!g || g.to[0] !== 'tower', 'the goal strip never names the tower before Lucid');
  /* the same modifiers whether or not the tower holds anything */
  const a = I.newState(0), b = I.newState(0); b.tower.hour = 4; own(b, 'tourbillon', 1); b.tower.slots[0] = 'tourbillon'; b.tower.peal.active = ['teeth', 'small'];
  const ma = I.mods(a), mb = I.mods(b);
  ok(Object.keys(B.MODS).every(k => String(ma[k]) === String(mb[k])), 'tower state folds nothing in before Lucid');
}

/* ------------------------------------------------------------------ */
section('wheels: cost, locks, buying');
{
  const s = lucid(0), d = W.WHEELS;
  for (const [i, l] of [[0, 0], [0, 4], [2, 3]]) {
    s.tower.wheels[i].lvl = l;
    near(T.wheelCost(s, i, 1), Math.floor(d[i].baseCost * Math.pow(d[i].growth, l) * (1 + 1e-12)), `cost of wheel ${i} at ${l}`);
    let sum = 0; for (let k = 0; k < 5; k++) sum += d[i].baseCost * Math.pow(d[i].growth, l + k);
    near(T.wheelCost(s, i, 5), Math.floor(sum * (1 + 1e-12)), 'five levels are the geometric sum');
    s.tower.wheels[i].lvl = 0;
  }
  eq(T.wheelLocked(s, 0), null, 'the first wheel is open'); ok(/Escape Wheel at level 3/.test(T.wheelLocked(s, 1)), 'the second names what opens it');
  s.res.sparks = BN.from(1e30);
  ok(!I.act(s, { k: 'towerWheel', i: 1, n: 1 }), 'a locked wheel is refused');
  s.res.sparks = T.wheelCost(s, 0, 3).add(7);
  ok(!I.act(s, { k: 'towerWheel', i: 0, n: 4 }), 'a count is all or nothing');
  eq(I.act(s, { k: 'towerWheel', i: 0, n: 3 }), 3, 'three levels'); eq(s.res.sparks.toNumber(), 7, 'exact change, whole Sparks');
  eq(T.wheelLocked(s, 1), null, 'level 3 opens the next'); ok(!!T.wheelLocked(s, 2), 'but not the one past it');
  s.res.sparks = BN.from(1e7);
  const max = I.info(s, { k: 'towerWheel', i: 1, n: 'max' }).n;
  ok(T.wheelCost(s, 1, max).lte(1e7) && T.wheelCost(s, 1, max + 1).gt(1e7), 'max buys exactly what the purse reaches');
  eq(I.act(s, { k: 'towerWheel', i: 1, n: 'max' }), max, 'max buys it');
  ok(!I.can(s, { k: 'towerWheel', i: 9, n: 1 }) && I.costOf(s, { k: 'towerWheel', i: 9 }) === null, 'no such wheel');
}

section('the swing');
{
  const s = ready(lucid(0), 2 * W.DEPTH_DIV, W.ARC_SECS * 2), lv = [4, 3, 3, 2, 1], arc = 2;
  lv.forEach((l, k) => { s.tower.wheels[k].lvl = l; }); s.tower.wheels[1].mult = BN.from(3); I.dirty(s);
  /* by hand, outermost first */
  const m = [1, 3, 1, 1, 1]; let up = 1;
  for (let k = 4; k >= 0; k--) { m[k] += W.WHEELS[k].gain * lv[k] * arc * up; up = m[k] + (k ? W.WHEEL_START - 1 : 0); }
  const want = lv[0] * m[0] * arc * 100;
  near(T.swingPreview(s), want, 'preview: lvl x mult x arc x depth');
  const slow = I.util.clone(s); slow.time.awaken = W.ARC_SECS; near(T.wheelYield(slow, 0), T.swingPreview(slow).toNumber(), 'the first wheel row: the Strokes of a x1 swing');
  const more = I.util.clone(slow); more.tower.wheels[0].lvl += 10; near(T.wheelYield(slow, 0, 10), T.swingPreview(more).toNumber(), 'and with ten more levels, what buying them gives');
  const bare = I.util.clone(slow); bare.tower.wheels.forEach((w, k) => { w.mult = BN.ONE; if (k > 1) w.lvl = 0; });
  near(T.wheelMult(bare, 0), 1, 'the first wheel starts at x1'); near(T.wheelMult(bare, 1), W.WHEEL_START, 'a wheel behind it starts at x2'); near(T.wheelMult(bare, 2), 1, 'one not installed does nothing');
  near(T.wheelMult(bare, 2, 1), W.WHEEL_START, 'its row shows x2 before the purchase');
  const had = T.wheelYield(bare, 1).toNumber(); bare.tower.wheels[2].lvl = 1; ok(T.wheelYield(bare, 1).toNumber() > had * W.WHEEL_START, 'installing it doubles the growth of the wheel it drives, at once');
  const grew = I.util.clone(slow); I.act(grew, { k: 'awaken' });
  for (let k = 1; k < 5; k++) near(T.wheelYield(slow, k), grew.tower.wheels[k].mult.sub(slow.tower.wheels[k].mult).toNumber(), 'wheel ' + k + ' row: what a x1 swing really adds to it');
  const sparks = L.sparkGain(s), held = s.res.sparks;
  log = [];
  ok(I.act(s, { k: 'awaken' }), 'Awaken');
  near(s.tower.strokes, want, 'the Awaken added exactly that');
  m.forEach((x, k) => near(s.tower.wheels[k].mult, x, 'multiplier of wheel ' + k));
  ok(s.res.sparks.sub(held).eq(sparks), 'the Sparks it pays are unchanged');
  eq(s.tower.swings, 1, 'one swing'); eq(s.tower.swingsTotal, 1, 'in all'); near(s.tower.lastE, 308 + 2 * W.DEPTH_DIV, 'lastE');
  const e = evs('swing'); ok(e.length === 1 && e[0].n === 1 && e[0].quarter === false, 'one swing event'); near(e[0].strokes, want, 'with its Strokes');
  eq(evs('reset')[0].auto, undefined, 'a hand Awaken is not marked auto');
  near(T.depth(ready(s, -50)), 1, 'depth is never below 1');
  near(T.arc(ready(s, 0, 1e9)), W.ARC_MAX, 'the arc is capped'); eq(T.arc(ready(s, 0, 0)), 0, 'and starts from nothing');
  /* only real Awakens */
  const n = s.tower.swings;
  L.reset(s, 'awaken', { noGain: true }); L.reset(s, 'overhaul'); L.reset(s, 'rewind');
  eq(s.tower.swings, n, 'no other reset is a swing');
  const j = lucid(0); j.res.miles = BN.pow10(50); j.dreams.done = {}; I.dirty(j);
  ['journey', 'dream'].forEach(k => {
    const id = (k === 'dream' ? B.DREAMS : B.JOURNEYS)[0].id;
    j.built = 7; j.res.miles = BN.pow10(50); I.dirty(j);
    ok(I.act(j, { k, id }), k + ' starts'); ok(I.act(j, { k: 'leave' }), k + ' left');
  });
  eq(j.tower.swingsTotal, 0, 'a Dream or Journey is no swing, going in or out');
}

section('Strokes a minute hardly depend on how often you swing');
{
  const rate = (secs) => { const s = lucid(0); [5, 4, 3].forEach((l, k) => { s.tower.wheels[k].lvl = l; }); for (let t = 0; t < 1800; t += secs) L.reset(ready(s, 0, secs), 'awaken'); return s.tower.strokes.toNumber(); };
  const a = rate(3), b = rate(60), c = rate(150);
  ok(b / a < 1.3 && b / a > 0.75 && c / b < 1.35 && c / b > 0.75, `3 s, 60 s and 150 s swings with the same wheels (${a.toFixed(0)}, ${b.toFixed(0)}, ${c.toFixed(0)})`);
}

/* ------------------------------------------------------------------ */
section('the dial and the Strike');
{
  const s = lucid(0), at = W.HOURS[0].at;
  eq(T.hourAt(s).toNumber(), at, 'Hour I target'); eq(T.progress(s), 0, 'the hand starts at XII');
  s.tower.strokes = BN.from(1); ok(T.progress(s) > 0.03, 'the first Stroke moves it visibly (over 10 degrees)');
  ok(!I.act(s, { k: 'strike' }) && T.chimeGain(s).isZero(), 'no Strike below the mark');
  s.tower.strokes = BN.from(at); near(T.chimeGain(s), W.HOURS[0].chimes, 'exactly at the mark: the base pay');
  s.tower.strokes = BN.from(at * 16); near(T.chimeGain(s), W.HOURS[0].chimes * 2, 'x16 over pays x2'); eq(T.progress(s), 1, 'the hand stops at the Hour');
  s.tower.peal.best.fog = Math.pow(1 / W.PEAL_SHARE, 1 / W.PEAL_POW); near(T.chimeGain(s), W.HOURS[0].chimes * 4, 'the Peal bonus multiplies it'); s.tower.peal.best.fog = 0;
  own(s, 'fusee', 0.4); s.res.sparks = BN.from(777); s.tower.wheels[0].lvl = 5; s.tower.wheels[0].mult = BN.from(9); s.tower.swings = 6; s.tower.swingsTotal = 6;
  ready(s, 20, 33);
  const c = I.util.clone(s); log = [];
  ok(I.act(s, { k: 'strike' }), 'Strike');
  /* put back the only things a Strike may touch: everything else must be as it was */
  eq(s.tower.hour, 1, 'one Hour struck'); ok(s.res.sparks.isZero() && s.tower.strokes.isZero() && s.tower.swings === 0, 'Sparks held, Strokes and the quarter count go');
  ok(s.tower.wheels.every(w => w.lvl === 0 && w.mult.eq(1)), 'so do the wheels'); eq(s.res.chimes.toNumber(), W.HOURS[0].chimes * 2, 'Chimes paid'); ok(s.tot.chimes.eq(s.res.chimes), 'and totalled');
  ok(evs('strike').length === 1 && evs('strike')[0].hour === 1 && evs('strike')[0].chimes.eq(s.res.chimes), 'strike event');
  eq(evs('reset').length + evs('swing').length, 0, 'it does not Awaken');
  s.tower.hour = 0; s.res.sparks = c.res.sparks; s.tower.strokes = c.tower.strokes; s.tower.swings = 6; s.tower.wheels = c.tower.wheels; s.res.chimes = c.res.chimes; s.tot.chimes = c.tot.chimes;
  eq(plain(s), plain(c), 'and nothing else changed: creatures, all-time Sparks, Dreams, body, Complications');
}
section('every Hour struck raises Ticks to a power, for good');
{
  const s = lucid(0), M = () => I.mods(s).tickPow;
  for (let k = 0; k < W.HOURS_BUILT; k++) {
    near(M(), 1 + W.HOUR_POW * k, k + ' struck: ^' + (1 + W.HOUR_POW * k));
    s.tower.strokes = BN.from(W.HOURS[k].at); ok(I.act(s, { k: 'strike' }), 'Strike ' + (k + 1));
  }
  const top = 1 + W.HOUR_POW * W.HOURS_BUILT; near(M(), top, 'all struck');
  ready(s, 0); I.act(s, { k: 'awaken' }); near(M(), top, 'an Awaken keeps it');
  L.reset(s, 'rewind'); L.reset(s, 'overhaul'); near(M(), top, 'so do a Rewind and an Overhaul');
  const c = I.save.importString(I.save.exportString(s)); near(I.mods(c).tickPow, top, 'and a save code');
  const a = lucid(0), b = lucid(0); b.tower.hour = 1; [a, b].forEach(x => { x.trains.main[0].lvl = 200; });
  near(I.sim.payout(b, 'main').log10(), I.sim.payout(a, 'main').log10() * (1 + W.HOUR_POW), 'a real payout has that many more zeros');
  s.lucid = false; I.dirty(s); near(M(), 1, 'no effect before Lucid');
}

section('an unbuilt Hour is never a target');
{
  const s = lucid(W.HOURS_BUILT); s.tower.strokes = BN.pow10(500); s.tower.wheels[0].lvl = 3;
  eq(T.hourAt(s), null, 'no target'); ok(!T.canStrike(s) && !I.act(s, { k: 'strike' }) && T.chimeGain(s).isZero(), 'no Strike'); eq(T.progress(s), 0, 'no progress');
  eq(T.hourDef(s).roman, 'V', 'the dial still knows its name'); ok(/still being built/.test(I.info(s, { k: 'strike' }).locked), 'and says so');
  const g = L.nextGoal(s); ok(g && /still being built/.test(g.v) && !g.ready && g.need.isZero(), 'the goal strip offers no number');
}

/* ------------------------------------------------------------------ */
section('Hour I: the Pendulum');
{
  let s = lucid(0);
  ok(!I.act(s, { k: 'pendSet', on: true }), 'not before Hour I');
  s = lucid(1); eq(T.pendulum(s).on, false, 'off until switched on');
  ready(s, 200, 1e4); ok(!T.pendTry(s), 'and does nothing while off');
  ok(!I.act(s, { k: 'pendSet', len: 'huge' }) && !I.act(s, { k: 'pendSet' }), 'nonsense refused');
  ok(I.act(s, { k: 'pendSet', on: true }) && s.auto.rewind.on && s.auto.overhaul.on, 'switching on arms auto-Rewind and auto-Overhaul');
  I.act(s, { k: 'setAuto', key: 'rewind', patch: { on: false } }); I.act(s, { k: 'pendSet', len: 'long' });
  ok(!s.auto.rewind.on && T.pendulum(s).hands === 'Auto-Rewind is off', 'the player can switch one off again, and is told');
  s.auto.rewind.on = true;
  W.LENGTHS.forEach(d => {
    I.act(s, { k: 'pendSet', len: d.id }); s.tower.pend.bestE = 1e9;        // no stall
    s.tower.pend.bestE = 0; s.tower.pend.bestT = d.secs;
    near(T.pendulum(s).targetE, B.CAP_E + d.past, d.id + ' target');
    ready(s, 300, d.secs - 1); ok(!T.pendTry(s), d.id + ' waits its ' + d.secs + ' s');
    if (d.past) { ready(s, d.past - 1, d.secs + 1); ok(!T.pendTry(s), d.id + ' waits for its height'); }
    ready(s, d.past + 1, d.secs + 1); log = []; const n = s.tower.swings;
    ok(T.pendTry(s) && s.tower.swings === n + 1, d.id + ' swings'); eq(evs('reset')[0].auto, true, 'marked auto'); near(s.tower.pend.run, d.secs + 1, 'and remembers how long it took');
  });
  /* stall */
  s = ready(lucid(1), 5, 400); I.act(s, { k: 'pendSet', on: true, len: 'long' });
  s.tower.pend.bestE = 312.9; s.tower.pend.bestT = 400 - W.STALL_SECS + 1; ok(!T.pendTry(s), 'not stalled yet');
  s.tower.pend.bestT = 400 - W.STALL_SECS; ok(T.pendTry(s), 'a stalled climb swings anyway'); eq(s.tower.pend.bestE, 0, 'and the stall clock starts over'); eq(s.tower.pend.bestT, 0, 'from zero');
  s = ready(lucid(1), 5, 400); I.act(s, { k: 'pendSet', on: true, len: 'long' }); s.tower.pend.bestE = 100; ok(!T.pendTry(s), 'a climb that leapt since the last mark is not stalled');
  /* never inside a Dream, Journey or Peal */
  [['dreams', 'd3'], ['journeys', 'j1'], ['peal', ['teeth', 'small']]].forEach(([k, v]) => {
    s = lucid(4); I.act(s, { k: 'pendSet', on: true }); (k === 'peal' ? s.tower.peal : s[k]).active = v; ready(s, 300, 1e4);
    ok(!T.pendTry(s), 'never inside ' + k);
  });
}
section('the Pendulum is hands-off, live and offline');
{
  /* from an empty new Awakening with every creature, and nobody at the controls */
  const start = (len) => { const s = lucid(1); B.MIND.forEach(m => { s.mind[m.id] = true; }); s.workshop = { mainspring: 40, hand: 1, fineoil: 25, wound: 6, jewels: 25, finecut: 20, apprentice: 1, compound: 25 };
    s.chambers = [30, 20, 15, 12]; s.tot.blueprintsAw = BN.pow10(16); B.JOURNEYS.forEach(j => { s.journeys.done[j.id] = true; });
    s.autoOwn.gears = s.autoOwn.gears.map(() => true); for (const k in s.autoOwn.globals) s.autoOwn.globals[k] = true;
    s.tower.wheels[0].lvl = 3; I.act(s, { k: 'pendSet', on: true, len }); L.reset(s, 'awaken', { noGain: true }); return s; };
  const live = {}, toasts = []; I.on('toast', d => toasts.push(d.msg));
  W.LENGTHS.forEach(d => { const s = start(d.id), secs = d.secs * 3 + 60; I.sim.advance(s, secs); live[d.id] = s.tower.swings; ok(s.tower.swings >= 2, `${d.id}: ${s.tower.swings} swings in ${secs} s live`); });
  eq(toasts.length, 0, 'and says nothing in toasts: ' + toasts.slice(0, 2));
  const s = start('short'); log = []; s.time.lastSeen = 1;
  const r = I.save.offline(s, 1 + 3600e3 * 4);
  ok(r.awakens >= 1 && r.awakens === s.tower.swingsTotal, `offline: ${r.awakens} swings in 4 h of coarse steps`); ok(s.tower.strokes.gt(0), 'their Strokes are counted although events are muted'); eq(evs('swing').length, 0, 'and none is announced');
  ok(r.awakens <= 4 * 60, 'never more than live');
  ok(B.CREATURES.every(c => s.creatures[c.id]), 'every creature is still there');
  /* auto-Rewind and auto-Overhaul from the first part on */
  const t = lucid(1); t.built = 0; I.dirty(t); ok(I.mods(t).autoRewind && I.mods(t).autoOverhaul, 'no waiting for Reach after Hour I');
  const u = lucid(0); u.built = 0; I.dirty(u); ok(!I.mods(u).autoOverhaul, 'before it, Reach is needed as ever');
}

/* ------------------------------------------------------------------ */
section('Hour II: Complications');
{
  let s = lucid(1); s.res.chimes = BN.from(1e6);
  ok(!I.can(s, { k: 'compBuy', id: 'fusee' }) && !I.can(s, { k: 'compMount', id: null, slot: 0 }), 'shut before Hour II'); eq(T.slotsOpen(s), 0, 'no slot');
  s = lucid(2); eq(T.slotsOpen(s), 1, 'one slot');
  ok(!I.can(s, { k: 'compBuy', id: 'fusee' }), 'not without the Chimes'); s.res.chimes = BN.from(T.comp('fusee').cost + 3);
  ok(!I.can(s, { k: 'compMount', id: 'fusee', slot: 0 }), 'not mounted before it is owned');
  ok(I.act(s, { k: 'compBuy', id: 'fusee' }) && s.res.chimes.eq(3), 'bought'); ok(!I.act(s, { k: 'compBuy', id: 'fusee' }) && I.info(s, { k: 'compBuy', id: 'fusee' }).max, 'once');
  ok(!I.can(s, { k: 'compBuy', id: 'nope' }) && !I.can(s, { k: 'compMount', id: 'nope', slot: 0 }) && !I.can(s, { k: 'compMount', id: 'fusee', slot: 1 }), 'nonsense refused');
  /* owner decision 2: swapping is free and loses nothing */
  IDS.forEach(id => own(s, id, 0.3)); ready(s, 40, 50); s.tower.strokes = BN.from(500); s.tower.wheels[0].lvl = 4;
  const snap = plain(s); log = [];
  IDS.forEach(id => ok(I.act(s, { k: 'compMount', id, slot: 0 }) && T.mounted(s, id) && I.costOf(s, { k: 'compMount', id }) === null, id + ' mounts, free, over the last one'));
  ok(I.act(s, { k: 'compMount', id: null, slot: 0 }), 'and off'); eq(plain(s), snap, 'a round of swaps leaves the state exactly as it was');
  eq(evs('comp').length, IDS.length + 1, 'one event each'); eq(evs('reset').length, 0, 'no reset');
  ok(I.act(s, { k: 'compMount', id: 'fusee' }) && s.tower.slots[0] === 'fusee', 'no slot named: the first empty one'); ok(!I.act(s, { k: 'compMount', id: 'fusee', slot: 0 }), 'where it already is: nothing happens');
  s.tower.hour = 10; ok(I.act(s, { k: 'compMount', id: 'repeater', slot: 2 }) && I.act(s, { k: 'compMount', id: 'fusee', slot: 2 }), 'three slots at Hour X');
  eq(JSON.stringify(s.tower.slots), '["repeater",null,"fusee"]', 'a mounted one moves, and the one there takes its place');
  /* wear */
  s = own(own(lucid(2), 'moonphase'), 'fusee'); near(T.strength(s, 'moonphase'), W.WEAR_MIN, 'new: 60%'); I.act(s, { k: 'compMount', id: 'moonphase', slot: 0 });
  I.sim.advance(s, W.WEAR_SECS / 2, 600); near(s.tower.comps.moonphase.wear, 0.5, 'half worn in after 10 min', 1e-6); eq(s.tower.comps.fusee.wear, 0, 'only the mounted one');
  I.act(s, { k: 'compMount', id: 'fusee', slot: 0 }); I.sim.advance(s, 60, 60); near(s.tower.comps.moonphase.wear, 0.5, 'unmounted, it keeps its wear', 1e-6);
  I.act(s, { k: 'compMount', id: 'moonphase', slot: 0 }); I.sim.advance(s, W.WEAR_SECS, 600); eq(s.tower.comps.moonphase.wear, 1, 'and tops out at 1'); eq(T.strength(s, 'moonphase'), 1, '100%');
}
section('Tourbillon');
{
  const base = lucid(2), s = own(lucid(2), 'tourbillon', 1);
  I.act(s, { k: 'compMount', id: 'tourbillon', slot: 0 });
  const X = B.OVERWIND.mult * I.mods(s).owPow, ratio = () => I.sim.speed(s, 'main', 0).div(I.sim.speed(base, 'main', 0)).toNumber();
  near(ratio(), X, 'worn in: a full Overwind, always'); s.tower.comps.tourbillon.wear = 0; I.dirty(s); near(ratio(), 1 + (X - 1) * W.WEAR_MIN, 'new: 60% of one');
  I.sim.advance(s, 5); I.sim.advance(base, 5); near(s.stats.heartRevs.div(base.stats.heartRevs).toNumber(), 1 + (X - 1) * T.strength(s, 'tourbillon'), 'the step runs at the same speed the readout gives', 1e-3);
  eq(s.overwind.active, 0, 'the Overwind clock itself is untouched, so nothing waits for it to end');
  s.overwind.active = 5; near(ratio(), X, 'a real Overwind still gives its full strength');
  s.golden.next = 1; I.sim.advance(s, 30); ok(s.golden.life === 0 && s.golden.next === 1, 'no Golden Cogs, and the countdown waits');
  I.act(s, { k: 'compMount', id: null, slot: 0 }); I.sim.advance(s, 1.1); ok(s.golden.life > 0, 'unmounted, it goes on');
  s.tower.hour = 4; s.tower.slots[0] = 'tourbillon'; s.overwind.active = 0; s.tower.peal.active = ['still', 'teeth']; I.dirty(s); base.tower.hour = 4; base.tower.peal.active = ['still', 'teeth']; I.dirty(base); near(ratio(), 1, 'noOverwind wins');
}
section('Fusee, Repeater, Moonphase, Quarter Bells');
{
  let s = own(lucid(2), 'fusee', 1); I.act(s, { k: 'compMount', id: 'fusee', slot: 0 });
  const st = I.mods(s).startTicks, carry = I.mods(s).carry;
  near(T.arc(ready(s, 0, W.ARC_SECS)), I.mods(s).arc, 'wider swings'); ok(I.mods(s).arc > 1, 'by some');
  ready(s, 0); I.act(s, { k: 'awaken' }); near(s.res.ticks.log10(), 308 * carry, 'the next Awakening starts with a power of the last one\'s Ticks'); ok(s.tot.ticksAwaken.isZero() && s.tot.ticksRewind.isZero(), 'held only: they count toward no gain, goal or score');
  ready(s, 5000); I.act(s, { k: 'awaken' }); near(s.res.ticks.log10(), W.CARRY_CAP_E, 'capped well under the limit'); ok(W.CARRY_CAP_E < B.CAP_E - 50, 'well under');
  L.reset(s, 'awaken', { noGain: true }); near(s.res.ticks, st, 'only a real Awaken carries');
  const bare = lucid(2), r = own(lucid(2), 'repeater', 1); I.act(r, { k: 'compMount', id: 'repeater', slot: 0 });
  near(I.mods(r).blueprints.div(I.mods(bare).blueprints), 2, 'Repeater: double Blueprints'); near(I.mods(r).cogs.div(I.mods(bare).cogs), 0.5, 'half the Cogs'); near(I.mods(r).sparks.div(I.mods(bare).sparks), 1.5, 'and half as many Sparks again');
  r.tower.comps.repeater.wear = 0; I.dirty(r); near(I.mods(r).blueprints.div(I.mods(bare).blueprints), 1.6, 'new: 60% of the gain'); near(I.mods(r).cogs.div(I.mods(bare).cogs), 0.5, 'the drawback is constant');
  s = own(lucid(2), 'moonphase', 0); I.act(s, { k: 'compMount', id: 'moonphase', slot: 0 });
  [0, 1].forEach(wear => { let sum = 0, lo = 9; for (let n = 0; n < W.MOON_SWINGS; n++) { s.tower.comps.moonphase.wear = wear; s.tower.moon = n; I.dirty(s); const m = T.moon(s); near(I.mods(s).strokes, m.mult, 'the moon is in the Strokes'); sum += m.mult; lo = Math.min(lo, m.mult); }
    ok(lo >= 1 && sum / W.MOON_SWINGS > 1.3, `wear ${wear}: trough ${lo}, average ${(sum / W.MOON_SWINGS).toFixed(2)}`); });
  s.tower.moon = 4; eq(T.moon(s).phase, 0.5, 'full moon half way');
  /* quarters */
  s = lucid(3); s.tower.wheels[0].lvl = 1; const got = [];
  for (let n = 0; n < 8; n++) { const q = T.quarter(s), p = T.swingPreview(ready(s, 0)); ok(q.open && q.pos === n % 4 && q.next === (n % 4 === 3), 'pips at swing ' + n); log = []; I.act(s, { k: 'awaken' }); eq(evs('swing')[0].quarter, n % 4 === 3, 'told'); ok(evs('swing')[0].strokes.eq(p), 'preview kept'); got.push(p.toNumber() / s.tower.wheels[0].mult.toNumber()); }
  near(got[3], W.QUARTER_MULT, 'every 4th swing counts x5'); near(got[7], W.QUARTER_MULT, 'and the 8th'); near(got[4], 1, 'the rest once');
  eq(T.quarter(lucid(2)).open, false, 'silent before Hour III');
  /* the Bells reward no swing pattern: taps, or a wide swing saved for the quarter, against even swings with the same wheels */
  const pattern = (secs, comp) => { const s = lucid(3); s.tower.wheels[0].lvl = 5; let t = 0;
    if (comp) { own(s, comp, 1); s.tower.slots[0] = comp; }
    const add = []; while (t < 14400) for (const d of secs) { ready(s, 0, d); s.tower.wheels[0].mult = BN.ONE; add.push(T.swingPreview(s)); I.act(s, { k: 'awaken' }); t += d; }   // the wheel held still: only the Bells differ
    return add.reduce((a, b) => a + b.toNumber(), 0) / t; };
  const even = pattern([60]); near(pattern([180]), even * (5 * 3 * 0.1 + 1) / (5 * 0.1 + 1), 'even wide swings: x5 as ever, but for the wheel', 0.02);
  [[0.5, 0.5, 0.5, 180], [3, 3, 3, 180], [60, 60, 60, 180], [180, 180, 180, 3]].forEach(p => { const r = pattern(p) / pattern([180]); ok(r < 1.02, `${p}: ${r.toFixed(2)} of even 180 s swings`); });
  [[0.5, 0.5, 0.5, 180], [60, 60, 60, 180]].forEach(p => { const r = pattern(p, 'moonphase') / pattern([180], 'moonphase'); ok(r < 1.2, `${p} under the Moonphase: ${r.toFixed(2)}`); });
  s = lucid(3); s.tower.wheels[0].lvl = 1; for (let n = 0; n < 3; n++) I.act(ready(s, 0, 60), { k: 'awaken' });
  near(s.tower.wide, 3, 'three full swings banked'); const m3 = s.tower.wheels[0].mult.toNumber(); near(T.swingPreview(ready(s, 0, 0)), 3 * m3, 'a tap on the quarter still pays what they earned');
  s.tower.hour = 2; s.tower.strokes = BN.from(W.HOURS[2].at); I.act(s, { k: 'strike' }); eq(s.tower.wide, 0, 'a Strike starts the Bells again');
}

/* ------------------------------------------------------------------ */
section('Hour IV: Change Ringing');
{
  let s = lucid(3); ok(!I.can(s, { k: 'pealStart', changes: ['teeth', 'small'] }), 'not before Hour IV');
  s = lucid(4);
  [undefined, [], ['teeth'], ['teeth', 'teeth'], ['teeth', 'nope'], 'teeth'].forEach(c => ok(!I.act(s, { k: 'pealStart', changes: c }), 'refused: ' + JSON.stringify(c)));
  /* everything the player owns, and the harshest changes: nothing may be lost beyond what a Dream takes */
  const all = W.CHANGES.map(c => c.id);
  B.MIND.forEach(m => { s.mind[m.id] = true; }); s.workshop = { mainspring: 9 }; s.autoOwn.gears[2] = true; s.chambers = [3, 2, 1, 1]; s.tot.blueprintsAw = BN.pow10(9); s.res.sparks = BN.from(55); s.tower.strokes = BN.from(44); s.tower.wheels[0].lvl = 2; own(s, 'fusee', 0.5); s.tower.slots[0] = 'fusee';
  ready(s, 10);
  const twin = I.util.clone(s); L.reset(twin, 'awaken', { noGain: true });
  const keep = x => JSON.stringify([x.creatures, x.mind, x.workshop, x.autoOwn, x.chambers, x.tot.blueprintsAw, x.tot.sparks, x.res.sparks, x.dreams.done, x.journeys.done, x.counts, x.tower.strokes, x.tower.wheels, x.tower.swings, x.tower.comps, x.tower.slots]);
  const before = keep(s); log = [];
  const sent = all.slice(); ok(I.act(s, { k: 'pealStart', changes: sent }), 'a Peal of all changes'); sent.length = 0; eq(s.tower.peal.active.length, all.length, 'the list is copied');
  eq(keep(s), before, 'noMenagerie, noWorkshop and noChambers together wipe no creature, Mind, Workshop, Chamber or Vertebra'); eq(keep(twin), before, 'the same as a Dream\'s wipe'); ok(s.built === 0 && s.tot.ticksAwaken.isZero(), 'the climb starts over');
  const M = I.mods(s); W.CHANGES.forEach(c => c.rules.forEach(r => ok(B.MODS[r[0]][0] === 'flag' ? M[r[0]] === 1 : Math.abs(M[r[0]] - r[1] * (r[0] === 'tickPow' ? T.hourPow(s.tower.hour) : 1)) < 1e-12, 'rule ' + r[0] + ' in force')));
  ok(!M.autoOverhaul && !M.autoRewind, 'One Hand stops the Pendulum\'s automation too');
  ok(evs('peal')[0].type === 'start' && evs('swing').length === 0, 'no swing');
  /* exclusion, both ways */
  const jr = lucid(4); jr.res.miles = BN.pow10(50); jr.dreams.done = { d3: true }; jr.counts.awakens = 3; I.dirty(jr);
  ok(I.can(jr, { k: 'journey', id: 'j1' }) && I.can(jr, { k: 'dream', id: 'd2' }), 'both open'); jr.tower.peal.active = ['teeth', 'small']; I.dirty(jr);
  ok(!I.can(jr, { k: 'journey', id: 'j1' }) && !I.act(jr, { k: 'dream', id: 'd2' }) && /Peal/.test(I.info(jr, { k: 'dream', id: 'd2' }).locked), 'no Dream or Journey during a Peal'); eq(I.challenge.open(jr, 'dream'), 0, 'and none is offered');
  ok(!I.act(jr, { k: 'pealStart', changes: ['teeth', 'small'] }), 'no second Peal'); jr.tower.peal.active = null;
  [['journeys', 'j1'], ['dreams', 'd2']].forEach(([k, id]) => { jr[k].active = id; I.dirty(jr); ok(!I.act(jr, { k: 'pealStart', changes: ['teeth', 'small'] }), 'no Peal during ' + k); jr[k].active = null; });
  /* Awaken is locked: it would wipe the score unread */
  ready(s, 20); ok(!L.canAwaken(s) && !I.act(s, { k: 'awaken' }) && /Ring out/.test(I.info(s, { k: 'awaken' }).locked), 'no Awaken inside a Peal');
  const w = W.CHANGES.length, score = w * 328, bests = () => W.CHANGES.map(c => s.tower.peal.best[c.id]); near(T.pealScore(s), score, 'score = changes x log10 Ticks');
  near(T.pealBonus(s, true), 1 + w * W.PEAL_SHARE * Math.pow(score, W.PEAL_POW), 'the bonus it would set'); eq(T.pealRaises(s).length, w, 'every change would get a best'); eq(T.pealBonus(s), 1, 'not set yet');
  log = []; ok(I.act(s, { k: 'pealEnd' }), 'ring out'); bests().forEach(b => near(b, score, 'each change keeps it')); eq(keep(s), before, 'leaving wipes no more than entering did'); near(evs('peal')[0].score, score, 'told'); eq(evs('swing').length, 0, 'and is no swing'); eq(s.tower.peal.active, null, 'over');
  ok(I.act(s, { k: 'pealStart', changes: ['teeth', 'small'] }) && I.act(s, { k: 'pealEnd' }), 'left at once: no fail state'); bests().forEach(b => near(b, score, 'a worse Peal changes nothing'));
  { const q = lucid(4); q.tower.peal.best.teeth = 500; q.tower.peal.best.fog = 7; I.act(q, { k: 'pealStart', changes: ['teeth', 'small'] }); q.tot.ticksAwaken = BN.pow10(200); I.dirty(q);
    eq(T.pealRaises(q).join(), 'small', 'only the record it beats'); I.act(q, { k: 'pealEnd' }); eq([q.tower.peal.best.teeth, Math.round(q.tower.peal.best.small), q.tower.peal.best.fog].join(), '500,400,7', 'and the others stand'); } ok(!I.act(s, { k: 'pealEnd' }), 'nothing left to end');
}

section('owner decision 1: no reset takes a creature');
{
  const s = own(lucid(4), 'fusee'); s.tower.hour = 3; s.tower.strokes = BN.from(W.HOURS[3].at); const have = JSON.stringify(s.creatures);
  const acts = [['strike', { k: 'strike' }], ['awaken', { k: 'awaken' }], ['a Peal of Alone', { k: 'pealStart', changes: ['alone', 'fog'] }], ['ringing out', { k: 'pealEnd' }], ['a swap', { k: 'compMount', id: 'fusee', slot: 0 }]];
  acts.forEach(([n, a]) => { if (a.k === 'awaken') ready(s, 0); ok(I.act(s, a), n); eq(JSON.stringify(s.creatures), have, n + ' keeps every creature'); });
}

/* ------------------------------------------------------------------ */
section('the goal strip');
{
  const s = lucid(0); const fin = g => ok(g && g.to[0] === 'tower' && g.frac >= 0 && g.frac <= 1 && g.ghost >= g.frac && typeof g.v === 'string' && !/NaN|undefined|null/.test(g.v + g.sub + g.name) && g.sub.length <= B.GOAL_SUB_MAX, 'a whole goal: ' + (g && g.name + ' | ' + g.v + ' | ' + g.sub));
  const at = (sp, st) => { const g = lucid(0); if (st) g.tower.wheels[0].lvl = 1; g.res.sparks = BN.from(sp); g.tower.strokes = BN.from(st); return L.nextGoal(g).to.join(); };
  eq([at(0, 0), at(1e6, 0), at(0, 1), at(0, W.HOURS[0].at)].join(' '), 'tower,wheel tower,wheel tower tower,strike', 'the strip leads to the wheel to buy, or the Strike that is ready');
  let g = L.nextGoal(s); fin(g); eq(g.kind, 'wheel', 'first the first wheel'); s.res.sparks = BN.from(1e5); ok(L.nextGoal(s).ready, 'ready when affordable');
  I.act(s, { k: 'towerWheel', i: 0, n: 1 }); g = L.nextGoal(s); fin(g); eq(g.name, 'Hour I', 'then the Hour'); s.tower.strokes = BN.from(1e9); g = L.nextGoal(s); fin(g); ok(g.ready, 'ready to strike');
  s.tower.hour = 4; fin(L.nextGoal(s)); s.tower.peal.best.teeth = 900; fin(L.nextGoal(s)); s.tower.peal.active = ['teeth', 'small']; I.dirty(s); g = L.nextGoal(s); fin(g); eq(g.kind, 'peal', 'the live Peal');
}

section('saves');
{
  const s = own(own(lucid(4), 'moonphase', 0.25), 'fusee', 1); s.tower.slots[0] = 'moonphase'; s.tower.strokes = BN.from('3.5e77'); s.tower.swings = 6; s.tower.swingsTotal = 41; s.tower.wide = 2.5; s.tower.moon = 6.25; s.tower.wheels[1] = { lvl: 7, mult: BN.from('2.5e9') };
  s.tower.pend = { on: true, len: 'long', bestE: 12, bestT: 3, run: 151 }; s.time.awaken = 9; s.tot.ticksAwaken = BN.pow10(20); s.tower.lastE = 401.5; s.res.chimes = BN.from(77); s.tot.chimes = BN.from(200); s.tower.peal = { active: ['teeth', 'rust'], best: Object.assign(I.newTower().peal.best, { teeth: 1234.5 }) };
  const b = I.save.importString(I.save.exportString(s)); eq(JSON.stringify(b.tower), JSON.stringify(s.tower), 'round trip through an export code'); ok(b.res.chimes.eq(77) && b.tot.chimes.eq(200), 'Chimes too');
  eq(I.save.serialize(I.save.parse(I.save.serialize(b))), I.save.serialize(b), 'and it is stable');
  /* a save from before the tower */
  const old = JSON.parse(I.save.serialize(lucid(0))); delete old.tower; delete old.res.chimes; delete old.tot.chimes;
  const o = I.save.parse(JSON.stringify(old)); eq(JSON.stringify(o.tower), JSON.stringify(I.newTower()), 'an old Lucid save gets the defaults'); ok(T.open(o) && o.res.chimes.isZero() && o.v === I.newState(0).v, 'and the tower is open');
  const f = I.newState(0); eq(JSON.stringify(I.save.parse(I.save.serialize(f)).tower), JSON.stringify(f.tower), 'a fresh save round trips');
  /* hostile */
  const bad = (t, more) => I.save.parse(JSON.stringify(Object.assign(JSON.parse(I.save.serialize(lucid(0))), { tower: t }, more)));
  let h = bad({ hour: 99, wide: 1e9, moon: -3, strokes: 'NaN', swings: -4, swingsTotal: 1e99, wheels: [{ lvl: -3, mult: '0:0' }, null, 'x', { lvl: 2.7, mult: { m: 1, e: 1e400 } }], pend: { on: true, len: '__proto__', bestE: 1e300, bestT: 1e300, run: -1 },
    comps: { fusee: { own: true, wear: 77, lvl: 99.5 }, moonphase: { own: 'yes', wear: -1, lvl: 3 }, evil: { own: true, wear: 1 } }, slots: ['fusee', 'fusee', { x: 1 }, 'evil'], lastE: -1, peal: { active: ['teeth', 'teeth', 'constructor', 5], best: 'x' } });
  let t = h.tower; eq(t.hour, W.HOURS_BUILT, 'hour clamped to what is built'); ok(t.strokes.isZero() && t.wide === 0 && t.moon >= 0 && t.moon < W.MOON_SWINGS && t.swings === 0 && t.swingsTotal <= 1e15, 'counts sane'); ok(t.wheels.length === 5 && t.wheels.every(w => w.lvl >= 0 && w.lvl === Math.floor(w.lvl) && w.mult.gte(1)), 'wheels whole');
  eq(t.pend.len, 'short', 'unknown length'); ok(t.pend.bestE === 0 && t.pend.bestT <= h.time.awaken && t.pend.run === 0, 'stall marks'); eq(JSON.stringify(t.comps.fusee) + JSON.stringify(t.comps.moonphase), '{"own":true,"wear":1,"lvl":5}{"own":false,"wear":0,"lvl":0}', 'wear and ownership'); ok(!('evil' in t.comps), 'unknown Complication dropped');
  eq(JSON.stringify(t.slots), '["fusee",null,null]', 'only open slots, owned, once each'); eq(t.peal.active, null, 'one real change is no Peal'); ok(Object.keys(t.peal.best).length === W.CHANGES.length && Object.values(t.peal.best).every(b => b === 0), 'bests');
  { const q = bad({ hour: 4, peal: { active: null, best: { fog: -5, teeth: 1e99, small: 'x', evil: 9 } } }).tower.peal.best; eq(q.fog + '|' + q.teeth + '|' + q.small + '|' + q.evil, '0|1000000000000000|0|undefined', 'hostile bests');
    [1, 900, 1108, 2500].forEach(b => { const o1 = bad({ hour: 4, peal: { active: null, best: b } }); near(T.pealBonus(o1), 1 + Math.sqrt(b / W.PEAL_OLD_DIV), 'one old best of ' + b + ' keeps its bonus, shared out');
      near(T.pealBonus(I.save.parse(I.save.serialize(o1))), T.pealBonus(o1), 'once only'); }); }
  I.sim.advance(h, 5); I.act(h, { k: 'pendSet', on: true }); ok(L.nextGoal(h), 'and it plays');
  [null, 5, [], 'x', { slots: 'x', peal: 7, comps: [], wheels: {}, pend: null }].forEach(v => { h = bad(v); eq(JSON.stringify(h.tower), JSON.stringify(I.newTower()), 'tower: ' + JSON.stringify(v)); });
  eq(bad({ hour: 2, peal: { active: ['teeth', 'small'], best: 1 } }).tower.peal.active, null, 'no Peal before Hour IV'); eq(bad({ hour: 0, pend: { on: true } }).tower.pend.on, false, 'no Pendulum before Hour I');
  h = bad({ hour: 4, peal: { active: ['teeth', 'small'], best: 1 } }, { dreams: { done: {}, active: 'd2' } }); ok(h.tower.peal.active === null && h.dreams.active === 'd2', 'a Dream and a Peal: the Dream stays');
  h = bad({ hour: 4, swings: 9 }, { lucid: false, res: { chimes: '5:5' } }); ok(h.tower.hour === 0 && h.res.chimes.isZero(), 'no tower history before Lucid');
}

section('skip build scenes: the switch outlives every reset');
{
  const s = lucid(W.PEAL_HOUR - 1), on = m => ok(s.settings.skipBuilds === true && T.skipBuilds(s), 'still on after ' + m);
  ok(!T.skipBuilds(s), 'off to begin with'); s.settings.skipBuilds = true;
  s.res.cogs = BN.pow10(40); ready(s, 0); ok(I.act(s, { k: 'awaken' }), 'Awaken'); on('an Awaken');
  s.tower.strokes = BN.from(W.HOURS[s.tower.hour].at); ok(I.act(s, { k: 'strike' }), 'Strike'); on('a Strike');
  ok(I.act(s, { k: 'pealStart', changes: ['teeth', 'small'] }), 'a Peal'); on('the start of a Peal'); I.act(s, { k: 'pealEnd' }); on('its end');
  L.reset(s, 'rewind'); on('a Rewind'); L.reset(s, 'overhaul'); on('an Overhaul');
  ok(T.skipBuilds(I.save.importString(I.save.exportString(s))), 'and a save code');
  s.settings.skipBuilds = false; ready(s, 0); I.act(s, { k: 'awaken' }); ok(!T.skipBuilds(s), 'off stays off');
  s.settings.skipBuilds = true; s.lucid = false; ok(!T.skipBuilds(s), 'no effect before the Clocktower');
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
