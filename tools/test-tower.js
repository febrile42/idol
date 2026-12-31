#!/usr/bin/env node
/* idol — Clocktower test: every formula of CLOCKTOWER.md sections 4 and 10, the API and actions of section 6, the state of section 5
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
['swing', 'strike', 'comp', 'peal', 'reset', 'buy', 'golden', 'march', 'challenge', 'lucid'].forEach(e => I.on(e, d => log.push([e, d])));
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
  eq(W.HOURS.length, 12, 'twelve Hours'); eq(W.HOURS_BUILT, 8, 'eight built'); eq(W.HOURS.slice(0, 4).map(h => h.at + '/' + h.chimes).join(), '400000/10,8000000/25,800000000/60,700000000000/150', 'Hours I to IV as they were');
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
  ['towerWheel', 'strike', 'compBuy', 'compUp', 'compMount', 'pendSet', 'pealStart', 'pealEnd', 'marchMove', 'marchUp', 'ninth', 'ninthSet'].forEach(k => {
    const a = { k, i: 0, n: 1, id: 'fusee', on: true, changes: ['teeth', 'small'] };
    s.res.sparks = s.res.chimes = BN.from(1e9);
    ok(!I.can(s, a) && !I.act(s, a) && !!I.info(s, a).locked, k + ' refused before Lucid');
  });
  I.act(s, { k: 'awaken' });
  eq(JSON.stringify(s.tower), before, 'an Awaken before Lucid is not a swing');
  eq(evs('swing').length, 0, 'and says nothing');
  const g = L.nextGoal(s); ok(!g || g.to[0] !== 'tower', 'the goal strip never names the tower before Lucid');
  /* the same modifiers whether or not the tower holds anything */
  const a = I.newState(0), b = I.newState(0); b.tower.hour = 8; b.creatures.whale = a.creatures.whale = true; b.tower.march.lvl.whale = 5; b.tower.ninth = { lvl: 9, turns: BN.pow10(12), on: true }; B.DREAMS.forEach(d => { b.dreams.deep[d.id] = true; }); own(b, 'tourbillon', 1); b.tower.slots[0] = 'tourbillon'; b.tower.peal.active = ['teeth', 'small'];
  I.dirty(a); I.dirty(b); const ma = I.mods(a), mb = I.mods(b);
  ok(Object.keys(B.MODS).every(k => String(ma[k]) === String(mb[k])), 'tower state folds nothing in before Lucid');
  T.ninthTry(b); I.sim.advance(b, 2); ok(b.tower.ninth.turns.eq(BN.pow10(12)) && b.tower.ninth.lvl === 9, 'and the Ninth Gear stands still'); ok(I.challenge.open(b, 'dream') === I.challenge.open(a, 'dream'), 'no Dream opens again');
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
  eq(T.hourDef(s).roman, 'IX', 'the dial still knows its name'); ok(/still being built/.test(I.info(s, { k: 'strike' }).locked), 'and says so');
  let g = L.nextGoal(s); ok(g && g.kind === 'deeper' && g.v === '0 of 8' && g.sub === 'Hour IX is still being built' && g.to.join() === 'menagerie,dreams' && !g.ready && g.need.isZero(), 'the strip says so and leads to the deeper Dreams');
  B.DREAMS.forEach(d => { s.dreams.deep[d.id] = true; }); I.dirty(s);
  g = L.nextGoal(s); ok(g.kind === 'built' && g.v === 'Dreams 8 of 8' && g.sub === 'Hour IX is still being built' && g.name === 'Hour VIII has struck' && !g.ready && g.need.isZero() && g.to.join() === 'tower', 'and offers no number once they are cleared');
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
  const s = lucid(0); const fin = g => ok(g && g.frac >= 0 && g.frac <= 1 && g.ghost >= g.frac && typeof g.v === 'string' && !/NaN|undefined|null/.test(g.v + g.sub + g.name) && g.sub.length <= B.GOAL_SUB_MAX, 'a whole goal: ' + (g && g.name + ' | ' + g.v + ' | ' + g.sub));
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

/* ------------------------------------------------------------------ */
section('the overshoot is capped');
{
  const s = lucid(4), h = W.HOURS[4], full = Math.pow(W.OVERSHOOT_MAX, 1 / W.OVERSHOOT_POW), pay = x => { s.tower.strokes = BN.from(h.at).mul(x); return T.chimeGain(s).toNumber(); };
  eq(pay(0.99), 0, 'nothing under the mark'); ok(!T.chimeFull(s), 'and not full'); eq(pay(16), h.chimes * 2, 'x16 pays x2'); ok(!T.chimeFull(s), 'more to come');
  eq(pay(full), h.chimes * 4, 'x256 pays x4'); ok(T.chimeFull(s), 'the most it pays'); eq(pay(1e40), h.chimes * 4, 'and never more'); ok(T.chimeFull(s), 'still full');
  s.tower.peal.best.fog = Math.pow(1 / W.PEAL_SHARE, 1 / W.PEAL_POW); eq(pay(1e40), h.chimes * 8, 'Peals multiply past the cap'); ok(!T.chimeFull(lucid(W.HOURS_BUILT)), 'never full with no Hour to strike');
}

section('Hour V: a second slot');
{
  const s = own(own(lucid(4), 'fusee', 1), 'moonphase', 1); eq(T.slotsOpen(s), 1, 'one before it'); s.tower.strokes = BN.from(W.HOURS[4].at); ok(I.act(s, { k: 'strike' }), 'struck'); eq(T.slotsOpen(s), 2, 'two after');
  ok(I.act(s, { k: 'compMount', id: 'fusee', slot: 0 }) && I.act(s, { k: 'compMount', id: 'moonphase', slot: 1 }), 'both mounted'); s.tower.moon = 4; I.dirty(s);
  near(I.mods(s).arc, 1.15, 'the first works'); near(I.mods(s).strokes, 1 + W.MOON_AMP, 'and the second');
}

/* ------------------------------------------------------------------ */
const who = s => T.march(s).next, row = (s, id) => T.march(s).list.find(x => x.id === id);
const order = (s, ids) => { ids.forEach((id, k) => { if (s.tower.march.order[k] !== id) ok(I.act(s, { k: 'marchMove', id, to: k }), 'move ' + id); }); return s; };
const swing = (s, secs) => { log = []; ok(I.act(ready(s, 0, secs), { k: 'awaken' }), 'swing'); return evs('march')[0] || null; };
section('Hour VI: the Procession, one creature a swing');
{
  let s = lucid(5); ok(!T.march(s).open && who(s) === null, 'shut before Hour VI'); near(I.mods(s).turn, 1, 'and does nothing'); eq(swing(s), null, 'nobody crosses');
  ok(!I.act(s, { k: 'marchMove', id: 'whale', to: 0 }) && /Hour VI/.test(I.info(s, { k: 'marchMove', id: 'whale', to: 0 }).locked) && !I.can(s, { k: 'marchUp', id: 'whale' }), 'no order, no training yet');
  s = lucid(6); eq(T.march(s).list.map(x => x.id).join(), 'moth,beetle,owl,fox,hare,whale', 'the Menagerie\'s own order'); eq(T.march(s).list.map(x => x.id).join(), B.CREATURES.map(c => c.id).join(), 'really its own');
  eq(T.march(s).list.map(x => x.text).join(' | '), 'The next creature does ×2 as much | The wheels grow ×5 | Repeats the Beetle: The wheels grow ×5 | Sparks ×3 | The swing is 50% wider | Strokes ×3', 'what each does, in words');
  const seen = []; for (let k = 0; k < 6; k++) { const n = who(s), e = swing(s); eq(e.id, n, 'the one next is the one that crosses'); eq(e.next, who(s), 'and the event names the one after'); seen.push(e.id); }
  eq(seen.join(), 'moth,beetle,owl,fox,hare,whale', 'one round, each once'); eq(who(s), 'moth', 'then it starts over'); eq(JSON.stringify([s.tower.march.gone, s.tower.march.last, s.tower.march.push]), '[[],null,1]', 'afresh');
  /* the order of events: the swing, then who crossed */
  const seq = []; const off = ['reset', 'swing', 'march'].map(e => I.on(e, () => seq.push(e))); swing(s); off.forEach(f => f()); eq(seq.join(), 'reset,swing,march', 'told after its swing');
  /* creatures not owned are listed and skipped */
  s = lucid(6); s.creatures = { beetle: true, whale: true }; I.dirty(s); eq(who(s), 'beetle', 'the first one owned'); eq(T.march(s).list.length, 6, 'all six listed'); ok(!row(s, 'moth').owned && row(s, 'moth').text && row(s, 'moth').nextText === null, 'the rest say what they would do');
  eq([swing(s).id, swing(s).id, swing(s).id].join(), 'beetle,whale,beetle', 'two make a round of two');
  s.creatures = {}; I.dirty(s); eq(who(s), null, 'nobody owned, nobody next'); eq(swing(s), null, 'and the swing goes on alone'); ok(T.march(s).list.every(x => !x.next && x.text), 'the rows still read');
}
section('the Procession: what each does to its swing, and only to its swing');
{
  const base = () => { const s = lucid(6); [5, 4, 3].forEach((l, k) => { s.tower.wheels[k].lvl = l; }); return s; };
  const solo = id => { const s = base(); s.creatures = {}; const off = ready(I.util.clone(s), 40); s.creatures[id] = true; I.dirty(s); return [ready(s, 40), off]; };
  const key = { beetle: 'turn', hare: 'arc', fox: 'sparks', whale: 'strokes' }, by = { beetle: 3, hare: 1.5, fox: 3, whale: 3 };
  Object.keys(key).forEach(id => { const [s, off] = solo(id); const own1 = id === 'whale' ? 5 : 1, r = x => I.mods(x)[key[id]]; near(BN.from(r(s)).div(BN.from(r(off))).toNumber(), by[id], id + ' multiplies ' + key[id]);
    if (id === 'whale') near(BN.from(I.mods(s).sparks).toNumber() / BN.from(I.mods(off).sparks).toNumber(), own1, 'the Whale\'s own Sparks, not its march'); });
  { const [s, off] = solo('whale'); near(T.swingPreview(s).div(T.swingPreview(off)), 3, 'the preview has the Whale in it'); const p = T.swingPreview(s); swing2(s, 40); ok(evs('swing')[0].strokes.eq(p), 'and keeps its word'); }
  { const [s, off] = solo('beetle'); near(T.wheelYield(s, 2).div(T.wheelYield(off, 2)), 3, 'the wheel rows too'); I.act(s, { k: 'awaken' }); near(s.tower.wheels[2].mult.sub(1), 3 * W.WHEELS[2].gain * 3, 'and the wheel really grew x3'); }
  { const [s, off] = solo('fox'); near(L.sparkGain(s).div(L.sparkGain(off)), 3, 'the Fox: Sparks x3', 1e-3); const g = L.sparkGain(s), had = s.res.sparks; I.act(s, { k: 'awaken' }); ok(s.res.sparks.eq(had.add(g)), 'paid by the very Awaken it crosses'); }
  function swing2(s, past) { log = []; I.act(ready(s, past), { k: 'awaken' }); }
  /* Moth, then Owl, then Whale: x2, x2 again, on a Whale */
  let s = order(base(), ['moth', 'whale']); eq(row(s, 'whale').text, 'Strokes ×5', 'after a Moth, twice as much: Strokes x5');
  s = order(base(), ['moth', 'owl', 'whale']); eq([row(s, 'moth').amt, row(s, 'owl').amt, row(s, 'whale').amt].join(), '1,1,8', 'the Owl is that Moth again'); eq(row(s, 'owl').text, 'Repeats the Moth: The next creature does ×2 as much', 'and says so'); eq(row(s, 'whale').text, 'Strokes ×9', 'four times a Whale');
  swing(s); eq(s.tower.march.push, 2, 'push x2'); near(I.mods(s).strokes, 1, 'waiting for the Owl: nothing on this swing'); swing(s); eq(s.tower.march.push, 4, 'x4'); near(I.mods(s).strokes, 9, 'the Whale has it now'); swing(s); eq(s.tower.march.push, 1, 'and used it up'); near(I.mods(s).strokes, 1, 'gone with it');
  /* the Owl after an effect, and with nobody before it */
  s = order(base(), ['whale', 'owl', 'beetle']); eq(row(s, 'owl').text, 'Repeats the Whale: Strokes ×3', 'the Whale again'); swing(s); near(I.mods(s).strokes, 3, 'in force'); swing(s); near(I.mods(s).turn, 3, 'then the Beetle at its usual strength');
  s = order(base(), ['owl', 'moth', 'beetle']); eq(row(s, 'owl').amt, 0, 'an Owl first repeats nobody'); eq(row(s, 'owl').text, 'Nobody before it to repeat', 'and says so'); swing(s); swing(s); near(I.mods(s).turn, 5, 'a Moth after it still helps the Beetle');
  s = order(base(), ['beetle', 'owl', 'fox', 'hare', 'whale', 'moth']); eq(row(s, 'moth').text, 'Nobody after it this round to help', 'a Moth last helps nobody'); for (let k = 0; k < 6; k++) swing(s); near(I.mods(s).turn, 3, 'the next round starts without its push');
  /* the rows tell what a full round does: walk it and compare */
  [['moth', 'hare', 'owl', 'fox', 'whale', 'beetle'], ['fox', 'owl', 'moth', 'whale', 'beetle', 'hare'], ['moth', 'owl', 'beetle', 'fox', 'hare', 'whale']].forEach((o, n) => {
    s = order(base(), o); o.forEach((id, k) => { s.tower.march.lvl[id] = (k * 2 + n) % 6; }); I.dirty(s); const said = T.march(s).list.map(x => x.id + x.amt);
    const did = o.map(id => { const w = row(s, id), k = w.next; swing(s); return k ? w.id + w.amt : 'not next'; }); eq(did.join(), said.join(), 'order ' + o); });
}
section('the Procession: a crossing takes one full width of swing');
{
  let s = lucid(6); eq(swing(s, 59.94).id, 'moth', 'a swing a step short of 60 s is a whole one'); eq(swing(s, 180).id, 'beetle', 'a wide one takes only one'); eq(s.tower.march.part, 0, 'and banks nothing');
  const m0 = s.tower.moon, w0 = s.tower.wide; for (let k = 0; k < 3; k++) eq(swing(s, 15), null, 'a quarter of a swing: still crossing'); near(T.march(s).part, 0.75, 'three quarters over'); eq(who(s), 'owl', 'the same creature'); eq(swing(s, 15).id, 'owl', 'four taps make one crossing');
  near(s.tower.moon - m0, 1, 'the moon turned by one whole swing, as ever'); eq(s.tower.swings, 6, 'the Bells count swings'); ok(s.tower.wide !== w0, 'and their widths');
  /* before the Hare's own share */
  s = order(lucid(6), ['hare', 'whale']); near(T.arc(ready(s, 0, 30)), 0.75, 'half a swing under the Hare is 0.75 wide'); eq(swing(s, 30), null, 'but carries it half way'); near(s.tower.march.part, 0.5, 'by its own width'); near(s.tower.moon, 0.75, 'the moon goes by the full one'); eq(swing(s, 30).id, 'hare', 'two halves');
  s = order(lucid(6), ['hare', 'owl']); swing(s); eq(row(s, 'owl').text, 'Repeats the Hare: The swing is 50% wider', 'an Owl after a Hare'); eq(swing(s, 45), null, 'does not carry itself across either'); near(s.tower.march.part, 0.75, '45 s is three quarters');
  s = own(lucid(6), 'fusee', 1); s.tower.slots[0] = 'fusee'; I.dirty(s); swing(s, 30); near(s.tower.march.part, 0.575, 'a Fusee does make it quicker');
  eq(swing(lucid(6), 0), null, 'a swing with no width at all');
}
section('the Procession: a wide swing kept for one creature gains nothing on an even pace');
{
  /* no quarter in it: swing `secs` with `id` alone against the same swing with nobody, after `n` swings of `usual` seconds */
  const gain = (id, secs, usual, n) => { const s = lucid(6); [5, 4, 3].forEach((l, k) => { s.tower.wheels[k].lvl = l; }); s.creatures = { [id]: true }; I.dirty(s); for (let k = 0; k < n; k++) swing(s, usual); s.tower.wheels.forEach(w => { w.mult = BN.ONE; }); s.tower.swings = 0; s.tower.wide = 0; ready(s, 0, secs);
    const p = T.swingPreview(s), off = I.util.clone(s); off.creatures = {}; I.dirty(off); const q = T.swingPreview(off); log = []; I.act(s, { k: 'awaken' }); ok(evs('swing')[0].strokes.eq(p), 'the preview is what it pays'); I.act(off, { k: 'awaken' });
    return { strokes: p.div(q).toNumber(), turn: s.tower.wheels[2].mult.sub(1).div(off.tower.wheels[2].mult.sub(1)).toNumber(), wide: s.tower.march.wide }; };
  [60, 120, 180].forEach(x => { const w = gain('whale', x, x, 8), b = gain('beetle', x, x, 8); eq([w.strokes, b.turn].map(v => v.toFixed(9)).join(), '3.000000000,3.000000000', 'an even ' + x + ' s: the whole x3'); near(w.wide, x / 60, 'and that is the usual width'); });
  const usual = 1 + 2 / 6, part = 1 + 2 * usual / 3, w = gain('whale', 180, 60, 8), b = gain('beetle', 180, 60, 8); near(w.strokes, part, '180 s among 60 s: the Whale by the usual width'); near(b.turn, part, 'the Beetle too'); near(w.wide, usual, 'which it moves by a sixth');
  near(gain('whale', 60, 180, 8).strokes, 3, 'a narrow one among wide ones: x3, never more'); near(gain('whale', 180, 60, 0).strokes, 3, 'the very first swing has only its own'); ok(gain('whale', 180, 1, 90).strokes < 2, 'taps do not hide it');
  /* what it was for: 8 minutes of growth a round with the Beetle's swing wide, against 6 minutes of even ones, by the minute */
  const grow = wide => { const s = lucid(6); s.tower.wheels.forEach(x => { x.lvl = 10; }); let t = 0; for (let k = 0; k < 60; k++) { const x = wide && who(s) === 'beetle' ? 180 : 60; t += x; swing(s, x); } return s.tower.strokes.log10() / Math.log10(t); };
  ok(grow(true) < grow(false) * 1.03, 'saving one wide swing for the Beetle is no better by more than a sliver: ' + grow(true) + ' ' + grow(false));
}
section('the Procession: the rows of a round under way');
{
  /* what the finding was: the Moth has crossed, then goes in front of the Whale. Its help is spent, and the Whale's row must not count it */
  const s = lucid(6); swing(s); I.act(s, { k: 'marchMove', id: 'moth', to: 4 }); eq(s.tower.march.order.join(), 'beetle,owl,fox,hare,moth,whale', 'the Moth before the Whale'); eq(row(s, 'whale').text, 'Strokes ×3', 'no Moth for the Whale this round'); eq(row(s, 'whale').nextText, 'Strokes ×3.5', 'nor in the upgrade'); eq(row(s, 'owl').text, 'Repeats the Beetle: The wheels grow ×5', 'the Owl repeats what the Beetle is about to do with it'); ok(row(s, 'moth').gone && row(s, 'moth').text === 'The next creature does ×2 as much', 'one that has crossed says what a full round gives');
  /* at any moment, with any order and training: each creature still to come does what its row said */
  let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  for (let r = 0; r < 40; r++) { const x = lucid(6), all = W.MARCH.map(d => d.id); all.forEach(id => { x.tower.march.lvl[id] = rnd(6); if (rnd(5) === 0) delete x.creatures[id]; }); I.dirty(x);
    const mix = () => { for (let k = 0; k < 4; k++) I.act(x, { k: 'marchMove', id: all[rnd(6)], to: rnd(6) }); }; mix(); for (let k = rnd(5); k > 0; k--) swing(x); if (rnd(2)) swing(x, 30); mix();
    const said = T.march(x).list.filter(o => o.owned && !o.gone), by = {}; said.forEach(o => { by[o.id] = o.amt + o.text; }); let wrong = 0, n = said.length; for (let k = 0; k < n; k++) { const o = T.march(x).list.find(q => q.next); if (by[o.id] !== o.amt + o.text) wrong++; swing(x); } eq(wrong, 0, 'round ' + r + ': the rows kept their word'); }
}
section('the Procession: any order at any moment, and nobody twice');
{
  const s = lucid(6), was = plain(s); ok(I.act(s, { k: 'marchMove', id: 'whale', to: 0 }) && I.costOf(s, { k: 'marchMove', id: 'whale', to: 0 }) === null, 'free'); eq(s.tower.march.order.join(), 'whale,moth,beetle,owl,fox,hare', 'to the front, the rest in order');
  ok(!I.act(s, { k: 'marchMove', id: 'whale', to: 0 }), 'where it already is: nothing happens'); I.act(s, { k: 'marchMove', id: 'whale', to: 5 }); eq(plain(s), was, 'and back: exactly as it was');
  [{ id: 'nope', to: 0 }, { id: 'moth', to: 6 }, { id: 'moth', to: -1 }, { id: 'moth', to: 1.5 }, { id: 'moth' }, { to: 1 }].forEach(a => ok(!I.act(s, Object.assign({ k: 'marchMove' }, a)) && !!I.info(s, Object.assign({ k: 'marchMove' }, a)).locked, 'refused: ' + JSON.stringify(a)));
  /* a player who puts the Whale first before every swing: once a round is all it comes */
  const seen = []; for (let k = 0; k < 18; k++) { I.act(s, { k: 'marchMove', id: 'whale', to: 0 }); seen.push(swing(s).id); I.act(s, { k: 'marchMove', id: 'whale', to: 5 }); }
  for (let r = 0; r < 3; r++) eq(new Set(seen.slice(r * 6, r * 6 + 6)).size, 6, 'round ' + (r + 1) + ': six different creatures'); eq(seen.filter(x => x === 'whale').length, 3, 'three Whales in three rounds');
  /* nor by leaving it half way: the crossing under way is finished first */
  const h = lucid(6); I.act(h, { k: 'marchMove', id: 'whale', to: 0 }); swing(h, 54); I.act(h, { k: 'marchMove', id: 'moth', to: 0 }); eq(who(h), 'whale', 'the Whale is nine tenths over and stays next'); near(I.mods(h).strokes, 3, 'with its effect'); eq(swing(h, 6).id, 'whale', 'and crosses'); eq(who(h), 'moth', 'then the new order holds');
  ok(row(h, 'whale').gone && !row(h, 'moth').gone, 'the rows show who has crossed');
  /* one bought in the middle of a round joins it */
  const b = lucid(6); b.creatures = { beetle: true, fox: true }; I.dirty(b); swing(b); b.creatures.whale = true; I.dirty(b); eq([swing(b).id, swing(b).id, swing(b).id].join(), 'fox,whale,beetle', 'a new creature joins the round');
}
section('the Procession: training');
{
  let s = lucid(6); const up = id => I.act(s, { k: 'marchUp', id }); eq(I.costOf(s, { k: 'marchUp', id: 'whale' }).amt.toNumber(), W.MARCH_COST, 'the first level'); ok(!up('whale'), 'not without the Chimes'); s.res.chimes = BN.from(1e6);
  eq(row(s, 'whale').nextText, 'Strokes ×3.5', 'one level more, before the purchase'); log = []; ok(up('whale'), 'trained'); eq(evs('buy')[0].k, 'marchUp', 'told'); eq(s.res.chimes.toNumber(), 1e6 - W.MARCH_COST, 'paid'); eq(row(s, 'whale').text, 'Strokes ×3.5', '25% more of what it does');
  while (up('whale')); eq(s.tower.march.lvl.whale, W.MARCH_MAX, 'five levels'); eq(1e6 - s.res.chimes.toNumber(), W.MARCH_COST * (Math.pow(W.MARCH_GROWTH, W.MARCH_MAX) - 1) / (W.MARCH_GROWTH - 1), 'the sum of its prices'); const r = row(s, 'whale'); ok(r.max && r.cost === null && r.nextText === null && I.info(s, { k: 'marchUp', id: 'whale' }).max, 'then no more'); near(r.amt, 2 * 2.25, 'x2.25 at the top');
  up('moth'); eq(row(s, 'beetle').text, 'The wheels grow ×5.5', 'a trained Moth lends 1 + 1.25'); up('owl'); eq(row(s, 'owl').text, 'Repeats the Beetle: The wheels grow ×6.63', 'a trained Owl adds to what it repeats');
  ok(!up('nope') && !!I.info(s, { k: 'marchUp', id: 'nope' }).locked, 'nonsense refused'); delete s.creatures.hare; I.dirty(s); ok(!up('hare') && I.info(s, { k: 'marchUp', id: 'hare' }).locked === 'Not owned yet', 'nor one not owned'); s.creatures.hare = true;
  I.act(s, { k: 'marchMove', id: 'fox', to: 0 }); swing(s); swing(s, 20); const lv = JSON.stringify(s.tower.march.lvl), o = s.tower.march.order.join(); ok(s.tower.march.gone.length === 1 && s.tower.march.part > 0, 'half way through a round');
  const wide = s.tower.march.wide; ok(wide > 0 && wide < 1, 'the 20 s swing pulled it down');
  s.tower.strokes = BN.from(W.HOURS[6].at); ok(I.act(s, { k: 'strike' }), 'Strike'); const m = s.tower.march; eq(JSON.stringify(m.lvl) + m.order.join(), lv + o, 'a Strike keeps the order and the levels'); eq(JSON.stringify([m.gone, m.part, m.on, m.last, m.push]), '[[],0,null,null,1]', 'and starts a new round'); eq(m.wide, wide, 'and how wide the swings usually are');
}

/* ------------------------------------------------------------------ */
section('Hour VII: the Ninth Gear');
{
  let s = lucid(6); ok(!T.ninth(s).open && !I.can(s, { k: 'ninth' }) && !I.act(s, { k: 'ninthSet', on: false }) && I.costOf(s, { k: 'ninth' }) === null, 'shut before Hour VII'); const sp0 = I.mods(s).speed; I.sim.advance(s, 10); ok(s.tower.ninth.turns.isZero(), 'and still');
  s = lucid(6); s.tower.strokes = BN.from(W.HOURS[6].at); I.act(s, { k: 'strike' }); let n = T.ninth(s); eq(n.lvl, 1, 'level 1 comes with the Hour'); near(n.x, 1, 'it has made no turn yet'); near(n.rate, W.NINTH_SPEED, 'and turns'); ok(I.mods(s).speed.div(sp0).toNumber() === 1, 'no speed yet');
  eq(B.GEARS.length, 8, 'the Idol still has eight gears'); eq(s.trains.main.length, 8, 'and no row for a ninth');
  I.sim.advance(s, 99); near(s.tower.ninth.turns, 99 * W.NINTH_SPEED, 'it counts every turn', 1e-6); n = T.ninth(s); near(n.x, Math.pow(1 + 99 * W.NINTH_SPEED, W.NINTH_POW), 'and drives the eight', 1e-6);
  I.dirty(s); const still = I.util.clone(s); still.tower.hour = 6; I.dirty(still); near(I.sim.speed(s, 'main', 7).add(1).div(I.sim.speed(still, 'main', 7).add(1)), 1, 'a gear not owned stays still'); near(I.mods(s).speed.div(I.mods(still).speed), n.x.toNumber(), 'speed x that');
  /* buying */
  s.tower.ninth.on = false; const c = l => W.NINTH_COST[0] + W.NINTH_COST[1] * l + W.NINTH_COST[2] * l * l; near(n.cost.log10(), c(1), 'the price of level 2'); s.res.ticks = n.cost.div(2); ok(!n.can && !I.act(s, { k: 'ninth' }), 'not without the Ticks');
  s.res.ticks = n.cost.mul(3); log = []; ok(T.ninth(s).can && I.act(s, { k: 'ninth' }), 'by hand'); eq(JSON.stringify(evs('buy')), '[{"k":"ninth","n":1}]', 'told'); near(s.res.ticks.div(n.cost), 2, 'Ticks held pay for it'); near(T.ninth(s).rate, 2 * W.NINTH_SPEED, 'twice as fast'); near(T.ninth(s).cost.log10(), c(2), 'the next costs more'); ok(c(3) - c(2) > c(2) - c(1), 'by a growing step');
  /* by itself */
  s.res.ticks = BN.pow10(c(4) + 1); T.ninthTry(s); eq(s.tower.ninth.lvl, 2, 'switched off: it waits'); ok(I.act(s, { k: 'ninthSet', on: true }), 'switched on'); log = []; T.ninthTry(s); eq(s.tower.ninth.lvl, 5, 'every level the Ticks reach'); ok(evs('buy').length === 3 && evs('buy').every(e => e.auto === true), 'marked auto');
  s.res.ticks = BN.pow10(c(6)); s.tower.peal.active = ['hand', 'fog']; I.dirty(s); T.ninthTry(s); eq(s.tower.ninth.lvl, 5, 'no automation under One Hand'); ok(I.act(s, { k: 'ninth' }), 'but by hand'); ok(!I.act(s, { k: 'ninthSet' }), 'nonsense refused');
  /* Small: it stands still */
  s.tower.peal.active = ['small', 'fog']; I.dirty(s); n = T.ninth(s); const t0 = s.tower.ninth.turns; ok(n.stopped && n.rate === 0 && n.x.eq(1), 'four gears turn: it does not'); I.sim.advance(s, 5); ok(s.tower.ninth.turns.eq(t0), 'nor count'); const small = I.mods(s).speed; s.tower.hour = 6; I.dirty(s); ok(I.mods(s).speed.eq(small), 'nor drive'); s.tower.hour = 7; s.tower.peal.active = null; I.dirty(s); ok(!T.ninth(s).stopped, 'then it goes on');
  /* nothing resets it */
  s = lucid(7); s.tower.ninth = { lvl: 4, turns: BN.from(5000), on: false }; const same = m => { ok(s.tower.ninth.lvl === 4 && s.tower.ninth.turns.gte(5000) && s.tower.ninth.on === false, 'the Ninth Gear outlives ' + m); };
  I.act(ready(s, 0), { k: 'awaken' }); same('an Awaken'); L.reset(s, 'rewind'); L.reset(s, 'overhaul'); same('a Rewind and an Overhaul'); s.tower.strokes = BN.from(W.HOURS[7].at); ok(I.act(s, { k: 'strike' }), 'Strike VIII'); same('a Strike');
  ok(I.act(s, { k: 'dream', id: 'd5' }), 'a deeper Dream'); same('its start'); I.act(s, { k: 'leave' }); same('and its end'); ok(I.act(s, { k: 'pealStart', changes: ['small', 'alone'] }) && I.act(s, { k: 'pealEnd' }), 'a Peal'); same('a Peal'); s = I.save.importString(I.save.exportString(s)); same('a save code');
  /* away: exact, however coarse the steps */
  s = lucid(7); s.tower.ninth.lvl = 3; s.time.lastSeen = 1; I.save.offline(s, 1 + 3600e3 * 2); near(s.tower.ninth.turns, 3 * W.NINTH_SPEED * 7200, 'two hours away: every turn', 1e-6);
}
section('the Ninth Gear buys itself first, and the Pendulum still swings');
{
  const s = lucid(7); s.tower.ninth.lvl = 1; I.act(s, { k: 'pendSet', on: true }); ready(s, 700, 61); s.res.ticks = BN.pow10(W.NINTH_COST[0] + W.NINTH_COST[1] + W.NINTH_COST[2] + 0.01); s.tot.ticksRewind = s.tot.ticksOverhaul = s.res.ticks; const n = s.tower.swingsTotal; I.sim.advance(s, 1);
  ok(s.tower.ninth.lvl >= 2, 'bought before a Rewind, an Overhaul or a swing took the Ticks'); ok(s.tower.swingsTotal > n, 'and it swung');
}

/* ------------------------------------------------------------------ */
section('Hour VIII: a deeper Dream, start to clear');
{
  let s = lucid(7); ok(!T.deepOpen(s) && I.info(s, { k: 'dream', id: 'd4' }).max && !I.act(s, { k: 'dream', id: 'd4' }), 'a cleared Dream stays shut before Hour VIII'); s.dreams.deep.d4 = true; I.dirty(s); near(T.strength(s, 'fusee'), W.WEAR_MIN, 'no reward either'); s.dreams.deep = {};
  s = lucid(8); ok(B.DREAMS.every(d => I.can(s, { k: 'dream', id: d.id }) && I.info(s, { k: 'dream', id: d.id }).deep && d.deep.goalE > d.goalE && d.deep.reward), 'then all eight open, each with a farther goal'); eq(I.challenge.open(s, 'dream'), 8, 'counted');
  B.DREAMS.forEach(d => d.deep.eff.forEach(e => ok(!!B.MODS[e[0]], d.id + ' mod ' + e[0])));
  s.dreams.aw = 3; s.dreams.at = 2; s.res.sparks = BN.from(50); s.tower.ninth.lvl = 1; ready(s, 100); const twin = I.util.clone(s), strip = x => JSON.stringify(Object.assign(I.util.clone(x), { dreams: 0, tower: Object.assign(I.util.clone(x.tower)) })); log = [];
  ok(I.act(s, { k: 'dream', id: 'd4' }), 'the deeper Fog starts'); L.reset(twin, 'awaken', { noGain: true }); twin.dreams.active = null; eq(strip(s), strip(twin), 'its entry wipes what a Dream\'s does, no more'); eq(JSON.stringify(evs('challenge')), '[{"type":"start","kind":"dream","id":"d4","deep":true}]', 'told');
  let a = I.challenge.active(s); const d4 = B.DREAMS.find(d => d.id === 'd4'); ok(a.deep === true && a.goalE === d4.deep.goalE && a.reward === d4.deep.reward && a.def === d4, 'active: the deeper goal and reward'); ok(I.mods(s).noWorkshop && I.mods(s).noChambers, 'under the same rule'); eq(I.info(s, { k: 'dream', id: 'd4' }).locked, 'Underway', 'underway'); ok(!I.can(s, { k: 'dream', id: 'd3' }), 'one at a time');
  let g = L.nextGoal(s); ok(g.kind === 'dream' && g.name === d4.name && g.to.join() === 'menagerie,dreams' && Math.abs(g.need.log10() - d4.deep.goalE) < 1e-9 && g.sub.length <= B.GOAL_SUB_MAX, 'the strip follows it: ' + g.v + ' | ' + g.sub);
  s.built = 7; s.res.ticks = BN.pow10(400); I.dirty(s); ok(!I.can(s, { k: 'awaken' }) && !I.act(s, { k: 'awaken' }) && /Dream/.test(I.info(s, { k: 'awaken' }).locked), 'no Awaken inside: it would wipe the climb'); eq(evs('swing').length, 0, 'so no swing');
  s.tot.ticksAwaken = BN.pow10(d4.goalE + 1); I.sim.step(s, 0.05); ok(s.dreams.active === 'd4', 'the first goal is not enough'); near(I.challenge.progress(s), (d4.goalE + 1) / d4.deep.goalE, 'progress goes by the deeper one', 1e-3);
  ok(I.act(s, { k: 'leave' }) && s.dreams.active === null && s.dreams.deeper === false && !s.dreams.deep.d4 && s.dreams.done.d4, 'left: nothing won, nothing lost'); eq(JSON.stringify(evs('challenge').pop()), '{"type":"exit","kind":"dream","id":"d4","deep":true}', 'told');
  s.dreams.aw = 3; s.dreams.at = 2; I.act(s, { k: 'dream', id: 'd4' }); const sparks = I.mods(s).sparks; s.dreams.at = 2; log = []; own(s, 'moonphase', 1); near(T.strength(s, 'moonphase'), 1, 'strength before');
  s.tot.ticksAwaken = BN.pow10(d4.deep.goalE + 0.01); I.sim.step(s, 0.05); ok(s.dreams.active === null && s.dreams.deeper === false && s.dreams.deep.d4 === true, 'cleared'); eq(JSON.stringify(evs('challenge')), '[{"type":"done","kind":"dream","id":"d4","deep":true}]', 'told once'); eq(evs('lucid').length, 0, 'Lucid is not told again');
  eq([s.dreams.aw, s.dreams.at, Object.keys(s.dreams.done).length].join(), '3,2,8', 'the first clears and their marks are left alone'); ok(I.mods(s).sparks.eq(sparks), 'and no second Sparks x2'); near(T.strength(s, 'moonphase'), 1.25, 'Fog: Complications 25% stronger');
  ok(I.info(s, { k: 'dream', id: 'd4' }).max && !I.can(s, { k: 'dream', id: 'd4' }), 'done for good'); eq(I.challenge.open(s, 'dream'), 7, 'seven left'); eq(L.nextGoal(s).v, '1 of 8', 'the strip counts it');
  const b = I.save.importString(I.save.exportString(s)); eq(JSON.stringify(b.dreams), JSON.stringify(s.dreams), 'saved'); I.act(ready(s, 0), { k: 'awaken' }); ok(s.dreams.deep.d4, 'no Awaken takes it');
}
section('the deeper rewards');
{
  const get = id => { const a = lucid(8), b = lucid(8); [a, b].forEach(s => { s.creatures = {}; s.tower.ninth.lvl = 2; [5, 4, 3].forEach((l, k) => { s.tower.wheels[k].lvl = l; }); IDS.forEach(c => own(s, c, 1)); ready(s, 20); }); b.dreams.deep[id] = true; I.dirty(b); return [a, b]; };
  let [a, b] = get('d3'); near(T.arc(b) / T.arc(a), 1.15, 'One Hand: 15% wider');
  [a, b] = get('d2'); near(T.quarterMult(b), 8, 'Silence: x8'); [a, b].forEach(s => { s.tower.swings = 3; s.tower.wide = 3; }); near(T.swingPreview(b).div(T.swingPreview(a)), 8 / 5, 'at the quarter'); eq(L.nextGoal(b).kind, 'deeper', '(no Hour left)');
  [a, b] = get('d7'); near(T.wheelYield(b, 2).div(T.wheelYield(a, 2)), 2, 'Stillness: wheels grow x2');
  [a, b] = get('d5'); near(T.ninth(b).rate / T.ninth(a).rate, 3, 'Small: the Ninth Gear x3');
  [a, b] = get('d6'); near(I.mods(b).sparks.div(I.mods(a).sparks), 5, 'Lead: Sparks x5');
  [a, b] = get('d1'); near(I.mods(b).tickPow / I.mods(a).tickPow, 1.04, 'Rust: 4% more zeros');
  [a, b] = get('d8'); [a, b].forEach(s => { s.tower.hour = 8; }); const built = W.HOURS_BUILT, h9 = W.HOURS[8], old = [h9.at, h9.chimes]; W.HOURS_BUILT = 9; h9.at = 1e30; h9.chimes = 10; [a, b].forEach(s => { s.tower.strokes = BN.from(1e30); }); near(T.chimeGain(b).div(T.chimeGain(a)), 2, 'Waking: twice the Chimes'); W.HOURS_BUILT = built; [h9.at, h9.chimes] = old;
  /* Fog and the Tourbillon: it cannot be on more than always, so the Overwind it keeps up is 25% stronger, and a real one never weaker */
  [a, b] = get('d4'); [a, b].forEach(s => { s.tower.slots[0] = 'tourbillon'; I.dirty(s); }); eq(I.mods(b).owShare, 1, 'always, not more'); near(I.mods(b).owPow / I.mods(a).owPow, 1.25, 'Overwind 25% stronger'); const sp = I.sim.speed(b, 'main', 0); b.overwind.active = 5; ok(I.sim.speed(b, 'main', 0).gte(sp), 'a real Overwind is no weaker'); ok(/50%/.test(T.comp('tourbillon').descAt(1, 2)) && /88%/.test(T.comp('tourbillon').descAt(1.25, 2)), 'and its text follows');
}

section('Release B in the save');
{
  const s = lucid(8); Object.assign(s.tower.march, { order: ['whale', 'moth', 'owl', 'beetle', 'hare', 'fox'], gone: ['whale', 'moth'], part: 0.4, on: 'owl', last: { id: 'moth', role: 'lead', amt: 1.25 }, push: 2.25 }); s.tower.march.lvl.moth = 1; s.tower.ninth = { lvl: 7, turns: BN.from('3e12'), on: false }; s.dreams.deep = { d3: true }; s.dreams.active = 'd2'; s.dreams.deeper = true;
  const b = I.save.importString(I.save.exportString(s)); eq(JSON.stringify([b.tower, b.dreams]), JSON.stringify([s.tower, s.dreams]), 'round trip');
  /* saves from before it: v0.4.9 has no tower at all, the first Clocktower build no march, ninth or deeper Dreams */
  const old = (hour, f) => { const o = JSON.parse(I.save.serialize(lucid(hour))); delete o.tower.march; delete o.tower.ninth; delete o.dreams.deep; delete o.dreams.deeper; if (f) f(o); return I.save.parse(JSON.stringify(o)); };
  let o = old(4); eq(JSON.stringify([o.tower.march, o.tower.ninth, o.dreams.deep, o.dreams.deeper]), JSON.stringify([I.newMarch(), { lvl: 0, turns: BN.ZERO, on: true }, {}, false]), 'an Hour IV save gets the defaults'); eq(o.tower.hour, 4, 'and its Hours'); o.tower.strokes = BN.pow10(40); I.dirty(o); near(T.chimeGain(o), W.HOURS[4].chimes * 4, 'parked for hours: paid at the cap'); I.sim.advance(o, 5); ok(L.nextGoal(o), 'and it plays');
  o = old(0, x => { delete x.tower; }); eq(JSON.stringify(o.tower), JSON.stringify(I.newTower()), 'v0.4.9'); eq(old(7).tower.ninth.lvl, 1, 'Hour VII always has level 1');
  { const w = lucid(6); w.tower.march.wide = 1.5; eq(I.save.parse(I.save.serialize(w)).tower.march.wide, 1.5, 'the usual width is kept'); delete w.tower.march.wide; eq(I.save.parse(I.save.serialize(w)).tower.march.wide, 0, 'a save without it');
    [['x', 0], [-1, 0], [1e9, W.ARC_MAX], [null, 0]].forEach(x => { w.tower.march.wide = x[0]; eq(I.save.parse(I.save.serialize(w)).tower.march.wide, x[1], 'wide ' + x[0]); }); }
  /* hostile */
  const bad = (t, d, hour, more) => { const j = JSON.parse(I.save.serialize(lucid(hour === undefined ? 8 : hour))); Object.assign(j.tower, t); Object.assign(j.dreams, d); return I.save.parse(JSON.stringify(Object.assign(j, more))); }, M = (m, more) => bad({ march: m }, {}, 8, more).tower.march, usual = I.newMarch().order.join();
  [null, 'x', [], ['moth'], ['moth', 'moth', 'owl', 'fox', 'hare', 'whale'], ['moth', 'beetle', 'owl', 'fox', 'hare', 'constructor'], [1, 2, 3, 4, 5, 6], ['moth', 'beetle', 'owl', 'fox', 'hare', 'whale', 'whale']].forEach(x => eq(M({ order: x }).order.join(), usual, 'order ' + JSON.stringify(x)));
  eq(M({ gone: ['moth', 'moth', 'x', 5, null, 'fox'] }).gone.join(), 'moth,fox', 'gone: known, once each'); eq(M({ gone: usual.split(',') }).gone.length, 0, 'all gone is a new round'); eq(M({ gone: ['moth', 'hare'] }, { creatures: { moth: true, fox: true } }).gone.join(), 'moth', 'only creatures owned');
  [{ last: 5 }, { last: { id: 'evil', role: 'eff', amt: 1 } }, { last: { id: 'whale', role: 'lead', amt: 1 } }, { last: { id: 'whale', role: 'eff', amt: 'x' } }, { last: { id: 'whale', role: 'eff', amt: -1 } }, { last: { id: 'fox', role: 'eff', amt: 2 } }, { last: { id: '__proto__', role: 'eff', amt: 2 } }].forEach(x => eq(M(Object.assign({ gone: ['whale'] }, x)).last, null, 'last ' + JSON.stringify(x.last)));
  eq(M({ gone: ['whale'], last: { id: 'whale', role: 'eff', amt: 2 }, push: 1e9 }).push, 1, 'a push only a Moth can leave'); ok(M({ gone: ['moth'], last: { id: 'moth', role: 'lead', amt: 1e300 }, push: 1e300 }).push <= 1e3, 'and finite');
  let m = M({ part: 1e9, on: 'whale', lvl: { moth: 99, owl: -1, whale: 'x', evil: 3, fox: 2.9 } }); ok(m.part < 1 && m.on === 'whale', 'part'); eq(JSON.stringify(m.lvl), '{"moth":5,"beetle":0,"owl":0,"fox":2,"hare":0,"whale":0}', 'levels'); m = M({ part: 0.5, on: 'nobody' }); ok(m.part === 0 && m.on === null, 'nobody half way');
  eq(JSON.stringify(bad({ march: { order: ['whale', 'moth', 'owl', 'beetle', 'hare', 'fox'], gone: ['moth'], lvl: { moth: 5 } } }, {}, 5).tower.march), JSON.stringify(I.newMarch()), 'no Procession before Hour VI');
  const N = (n, h) => bad({ ninth: n }, {}, h).tower.ninth; let n = N({ lvl: -5, turns: 'NaN', on: 'x' }); ok(n.lvl === 1 && n.turns.isZero() && n.on === true, 'Ninth Gear: nonsense'); n = N({ lvl: 1e99, turns: { m: 1, e: 1e400 } }); ok(n.lvl <= 1e4 && n.turns.isZero(), 'and too much of it'); eq(N({ lvl: 9, turns: '5:5' }, 6).lvl, 0, 'none before Hour VII'); [null, 7, 'x', []].forEach(x => eq(N(x).lvl, 1, 'ninth: ' + JSON.stringify(x)));
  const D = (d, h) => bad({}, d, h).dreams; eq(JSON.stringify(D({ deep: { d3: true, dz: true, constructor: true, d2: 0 } }).deep), '{"d3":true}', 'deep: known ones'); eq(JSON.stringify(D({ deep: { d3: true, d2: true }, done: { d2: true } }).deep), '{"d2":true}', 'only after the first clear'); eq(JSON.stringify(D({ deep: { d3: true } }, 7).deep), '{}', 'none before Hour VIII'); [null, 5, 'x', []].forEach(x => eq(JSON.stringify(D({ deep: x }).deep), '{}', 'deep: ' + JSON.stringify(x)));
  const act = (d, h) => { const x = D(d, h); return x.active + '/' + x.deeper; }; eq(act({ active: 'd3', deeper: true }), 'd3/true', 'a deeper Dream underway'); eq(act({ active: 'd3', deeper: true }, 7), 'null/false', 'not before Hour VIII'); eq(act({ active: 'd3', deeper: true, deep: { d3: true } }), 'null/false', 'not twice'); eq(act({ active: null, deeper: true }), 'null/false', 'none underway'); eq(act({ active: 'd3', deeper: true, done: {} }), 'd3/false', 'never cleared once: it is the first Dream'); eq(act({ active: 'd3', deeper: 'yes' }), 'd3/false', 'a boolean');
  const pre = I.save.parse(JSON.stringify(Object.assign(JSON.parse(I.save.serialize(s)), { lucid: false }))); eq(JSON.stringify([pre.tower, pre.dreams.deep, pre.dreams.deeper]), JSON.stringify([I.newTower(), {}, false]), 'nothing of it before Lucid');
}

section('a Pendulum that cannot swing says why');
{
  const s = lucid(1), H = () => T.pendulum(s).hands; I.act(s, { k: 'pendSet', on: true }); eq(H(), null, 'nothing missing');
  ['fox', 'moth', 'beetle'].forEach(id => { delete s.creatures[id]; ok(new RegExp(id, 'i').test(H()), 'no ' + id + ': ' + H()); }); ['fox', 'moth', 'beetle'].forEach(id => { s.creatures[id] = true; });
  s.auto.gearOn[2] = false; eq(H(), 'The Third Wheel auto-buyer is off', 'a gear\'s'); s.auto.gearOn[2] = true; s.auto.globalOn.bell = false; eq(H(), 'The Bell Cam auto-buyer is off', 'a global\'s'); s.auto.globalOn.oil = false; eq(H(), '2 auto-buyers are off in the Workshop', 'several'); s.auto.globalOn.bell = s.auto.globalOn.oil = true;
  const late = W.PEND_LATE * W.LENGTHS[0].secs; s.built = 0; s.time.awaken = late - 1; eq(H(), null, 'a slow climb is given time'); s.time.awaken = late + 61; ok(/Still under the limit after 5 min/.test(H()) && /Workshop/.test(H()), 'then it says so: ' + H());
  s.dreams.active = 'd3'; eq(H(), null, 'not inside a Dream'); s.dreams.active = null; ready(s, 0, late + 60); eq(H(), null, 'nor once it is over the limit'); s.built = 0; s.tower.pend.on = false; eq(H(), null, 'nor while switched off');
}

section('time away: a quarter of the swings');
{
  /* a player who left `secs` ago with the Pendulum on; the last live swing: 60 s, 1e400 */
  const left = (hour, f) => { const s = lucid(hour); I.act(s, { k: 'pendSet', on: true }); s.tower.wheels.forEach(w => { w.lvl = 5; }); s.tower.lastE = 400; s.tower.pend.run = 60; s.time.lastSeen = 1e12; if (f) f(s); I.dirty(s); return s; };
  const back = (s, secs) => I.save.offline(s, 1e12 + secs * 1000), H = 3600, N = (secs, len) => Math.floor((W.AWAY_FULL_SECS + (secs - W.AWAY_FULL_SECS) * W.AWAY_SWINGS) / len);
  let s = left(3), r = back(s, 8 * H); eq(r.awakens, N(8 * H, 60), '8 h on Short'); eq(s.tower.swings, r.awakens, 'each one counted'); ok(r.strokes.gt(0) && r.strokes.eq(s.tower.strokes) && r.gained.sparks.gt(0), 'Strokes and Sparks');
  eq(JSON.stringify([s.tower.lastE, s.tower.pend.run]), '[400,60]', 'the last live swing is still the measure'); ok(s.time.awaken > 8 * H - 1 && s.tot.ticksAwaken.log10() !== 400, 'the climb under way goes on by itself'); near(back(s, 0) === null ? 1 : 0, 1, 'nothing twice');
  s = left(3); r = back(s, 100 * H); eq(r.awakens, N(r.secs, 60), 'no more than the hours that count'); ok(r.capped, 'capped');
  s = left(3, s => { I.act(s, { k: 'pendSet', len: 'long' }); }); eq(back(s, 8 * H).awakens, N(8 * H, 150), 'Long: fewer, by its length');
  s = left(3, s => { s.tower.pend.run = 1e6; }); eq(back(s, 8 * H).awakens, N(8 * H, 60 * W.PEND_LATE), 'a wild length is held to PEND_LATE');
s = left(3); ok(T.awayNote(s, W.AWAY_FULL_SECS) === null && T.awayNote(s, W.AWAY_FULL_SECS + 1), 'a short absence is played as it always was'); eq(back(s, W.AWAY_FULL_SECS + 1).awakens, 5, 'and one a second longer pays no less');
  ok(!('_away' in s) && !('_offline' in s), 'no flag left behind');
  /* a climb strong enough to Awaken in every long step is held to the rule as well */
  { const can = L.canAwaken; L.canAwaken = x => !!x._offline || can(x); try { s = left(3, s => { s.tower.lastE = 400; }); eq(back(s, 8 * H).awakens, N(8 * H, 60), 'a strong climb gets no more'); } finally { L.canAwaken = can; } }
  /* one swing is exactly a live one */
  s = left(6); const one = left(6), note = T.awayNote(one, 1e4); one.tot.ticksAwaken = BN.pow10(400); one.time.awaken = 60; I.dirty(one); const sp = L.sparksAt(one, 400), st = T.swingPreview(one); T.awaySwings(s, 60, note); near(s.tower.strokes.div(st), 1, 'Strokes of one'); near(s.res.sparks.div(sp), 1, 'Sparks of one'); eq(s.tower.march.gone.join(), 'moth', 'and a creature crosses');
  /* nobody else */
  const none = (m, hour, f, want) => { const s = left(hour, f), a = back(s, 8 * H).awakens; ok(a < 20, m + ': ' + a); };
  none('switched off', 3, s => { s.tower.pend.on = false; }); none('before Hour I', 0, s => { s.tower.pend.on = true; }); none('in a Dream', 8, s => { s.dreams.active = 'd3'; s.dreams.deeper = true; }); none('in a Peal', 4, s => { s.tower.peal.active = ['teeth', 'small']; });
  none('never Awoken', 3, s => { s.tower.lastE = 0; }); none('no hands, and no swing ever made by itself', 3, s => { s.auto.overhaul.on = false; s.tower.pend.run = 0; });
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
