#!/usr/bin/env node
/* idol — core test: BN, state, mods, cascade engine, gears, Temper, Pawl, globals, crank/Overwind, econ.pct.
   Requires src 00, 02, 03, 04 only. Exits non-zero on any failure. */
'use strict';
const path = require('path');
const src = n => path.join(__dirname, '..', 'src', n);
['00-bignum.js', '02-balance.js', '03-state.js', '04-sim.js'].forEach(f => require(src(f)));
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
function nearBN(a, b, rel, msg) {
  a = BN.from(a); b = BN.from(b);
  if (a.isZero() || b.isZero()) { ok(a.isZero() && b.isZero(), `${msg} (got ${a}, want ${b})`); return; }
  const dl = Math.abs(a.log10() - b.log10());
  ok(dl <= rel, `${msg} (got ${a}, want ${b})`);
}
function section(name) { console.log('- ' + name); }

/* ---------- state walker: no NaN, no non-finite Number, every BN normalised ---------- */
function walk(v, where, errs) {
  if (v === null || v === undefined) return;
  if (typeof v === 'number') { if (!Number.isFinite(v)) errs.push(where + ' = ' + v); return; }
  if (typeof v !== 'object') return;
  if (v instanceof BN.BN) {
    const okm = v.m === 0 ? v.e === 0 : (v.m >= 1 && v.m < 10 && Number.isFinite(v.m));
    if (!okm || !Number.isInteger(v.e)) errs.push(where + ' bad BN ' + v.m + ':' + v.e);
    return;
  }
  for (const k of Object.keys(v)) walk(v[k], where + '.' + k, errs);
}
function assertSane(s, label) {
  const errs = [];
  walk(I.util.clone(s), 's', errs);
  ok(errs.length === 0, `${label}: state has bad values: ${errs.slice(0, 4).join('; ')}`);
}
const rich = (s, res, v) => { s.res[res] = BN.from(v); I.dirty(s); };

/* ====================================================================== */
section('BN construction and normalisation');
{
  const cases = [0.07, 0.3, 123456, 1e21, 1.5e300, 0.1, 1 / 3, 12345.6789, 1e-300, 5e-324, 1e308, 7, 1e15, 9.999999999999999e22];
  cases.forEach(x => {
    const b = BN.from(x);
    ok(b.m >= 1 && b.m < 10, `normalised mantissa for ${x}`);
    ok(b.toNumber() === x, `toNumber round trip for ${x}: ${b.toNumber()}`);
  });
  ok(BN.ZERO.isZero() && BN.ZERO.e === 0, 'zero is {0,0}');
  ok(BN.from(0).isZero() && BN.from(-0).isZero(), 'from(0)');
  ok(BN.from(NaN).isZero(), 'NaN -> zero');
  ok(BN.from(-5).isZero(), 'negative -> zero');
  ok(BN.from(Infinity).gt(BN.from('1e1000000')), 'Infinity saturates high, not zero');
  ok(!BN.from(Infinity).isZero() && BN.from(Infinity).mul(0).isZero(), 'saturated value times zero stays zero');
  ok(BN.from(undefined).isZero() && BN.from(null).isZero() && BN.from({}).isZero() && BN.from('abc').isZero(), 'junk -> zero');
  ok(BN.from('1.5e400').e === 400 && BN.from('1.5e400').m === 1.5, 'parse 1.5e400');
  ok(BN.from('15e399').e === 400, 'parse unnormalised string');
  ok(BN.from('1e5000').e === 5000, 'parse 1e5000');
  ok(BN.from('1E+12').eq(1e12), 'parse 1E+12');
  ok(BN.from('123456').eq(123456), 'parse plain digits');
  ok(BN.from('1' + '0'.repeat(400)).e === 400, 'parse 401-digit plain string');
  ok(BN.from({ m: 25, e: 3 }).eq(25000), 'object form');
  ok(BN.from(BN.from(5)).eq(5), 'from(BN) is identity');
  ok(BN.from(1) instanceof BN, 'instanceof I.BN works');
}

section('BN arithmetic table');
{
  const T = [
    ['add', 1, 2, 3], ['add', 1e10, 1, 10000000001], ['add', 0.5, 0.25, 0.75], ['add', 0, 7, 7], ['add', 7, 0, 7],
    ['sub', 10, 4, 6], ['sub', 4, 10, 0], ['sub', 5, 5, 0], ['sub', 1e20, 1, 1e20], ['sub', 1000, 1, 999],
    ['mul', 6, 7, 42], ['mul', 1e100, 1e100, 1e200], ['mul', 0, 1e100, 0], ['mul', 0.5, 0.5, 0.25],
    ['div', 42, 6, 7], ['div', 1, 4, 0.25], ['div', 0, 5, 0], ['div', 1e200, 1e100, 1e100]
  ];
  T.forEach(([op, a, b, want]) => {
    const r = BN.from(a)[op](BN.from(b));
    near(r.toNumber(), want, 1e-14, `${a} ${op} ${b}`);
    near(BN.from(a)[op](b).toNumber(), want, 1e-14, `${a} ${op} (Number) ${b}`);
  });
  const big = BN.from('1e5000').mul(BN.from('1e7000'));
  ok(big.e === 12000 && big.m === 1, '1e5000 * 1e7000 = 1e12000');
  ok(big.div('1e7000').eq('1e5000'), 'division undoes it');
  ok(BN.from(1e30).add(1).eq(1e30), 'add: gap > 17 returns the larger');
  nearBN(BN.from('1e17').add(1), '1e17', 1e-15, 'add at gap 17 is within double precision of the larger');
  nearBN(BN.from('1e16').add('1e3'), '1.0000000000001e16', 1e-15, 'add at gap 13 keeps the small term');
  ok(BN.from('1e16').add('1e3').gt('1e16') && BN.from('1e16').add('1e3').sub('1e16').toNumber() > 900, 'gap-13 add is recoverable by sub');
  ok(BN.from('1e18').add(1).eq('1e18'), 'add: exact gap 18 -> larger');
  nearBN(BN.from('1e17').add(1), '1.00000000000000001e17', 1e-12, 'add at gap 17 keeps value');
  ok(BN.from('1e300').add('1e300').eq('2e300'), 'add equal exponents');
  ok(BN.from(5).sub(7).isZero(), 'sub clamps at zero');
  ok(BN.from(5).sub('1e400').isZero(), 'sub clamps against huge');
  ok(BN.from('1e400').sub(5).eq('1e400'), 'sub tiny from huge');
  nearBN(BN.from('3e5000').sub('1e5000'), '2e5000', 1e-12, 'sub huge');
  ok(BN.from(9).sqrt().eq(3) && BN.from(16).sqrt().eq(4) && BN.from(1e6).sqrt().eq(1000), 'sqrt exact');
  nearBN(BN.from(2).sqrt(), Math.SQRT2, 1e-12, 'sqrt 2');
  nearBN(BN.from('1e5000').sqrt(), '1e2500', 1e-12, 'sqrt 1e5000');
  nearBN(BN.from('1e5001').sqrt(), '3.1622776601683795e2500', 1e-12, 'sqrt odd exponent');
  ok(BN.from(1234.9).floor().eq(1234), 'floor');
  { let bad = 0; for (let n = 0; n <= 200000; n++) if (BN.from(n).floor().toNumber() !== n) bad++; ok(bad === 0, 'floor is exact on every integer 0..200000 (' + bad + ' wrong)'); }
  ok(BN.from(115).floor().eq(115) && BN.from(435).floor().eq(435) && BN.from(114.9999).floor().eq(114), 'floor of 115 / 435 / 114.9999');
  ok(BN.from(99.9999999999).floor().eq(99), 'floor just under an integer');
  ok(BN.from(0.9).floor().isZero(), 'floor < 1');
  ok(BN.from('1e30').floor().eq('1e30'), 'floor of huge is itself');
  ok(BN.from(7).floor().eq(7), 'floor integer');
}

section('BN pow, log, compare');
{
  ok(BN.from(2).pow(10).eq(1024), '2^10');
  ok(BN.from(10).pow(3).eq(1000), '10^3');
  ok(BN.from(1.5).pow(2).eq(2.25), '1.5^2 exact');
  nearBN(BN.from(10).pow(0.5), Math.sqrt(10), 1e-12, '10^0.5');
  nearBN(BN.from(2).pow(0.5), Math.SQRT2, 1e-12, '2^0.5');
  nearBN(BN.from(7).pow(2.5), Math.pow(7, 2.5), 1e-12, '7^2.5');
  nearBN(BN.from('1e100').pow(0.75), '1e75', 1e-12, '(1e100)^0.75');
  nearBN(BN.from('1.5e400').pow(1.7), BN.pow10((Math.log10(1.5) + 400) * 1.7), 1e-9, 'fractional pow beyond 1e308');
  nearBN(BN.from('1e5000').pow(3), '1e15000', 1e-12, '(1e5000)^3');
  nearBN(BN.from(8).pow(-1), 0.125, 1e-12, 'negative exponent');
  nearBN(BN.from(1.2).pow(100), Math.pow(1.2, 100), 1e-10, '1.2^100');
  nearBN(BN.from(1.1).pow(10000), BN.pow10(10000 * Math.log10(1.1)), 1e-9, '1.1^10000 (beyond Number)');
  ok(BN.from(0).pow(2).isZero() && BN.from(0).pow(0).eq(1) && BN.from(5).pow(0).eq(1), 'pow edge cases');
  ok(BN.from(5).pow(NaN).isZero(), 'pow NaN -> zero');
  ok(BN.from(1e50).pow(1e12).gt('1e1000000'), 'enormous pow saturates, not NaN');
  ok(!isNaN(BN.from(1e50).pow(1e12).m), 'enormous pow has finite mantissa');
  nearBN(BN.pow10(3.5), Math.pow(10, 3.5), 1e-12, 'pow10(3.5)');
  nearBN(BN.pow10(-7), 1e-7, 1e-12, 'pow10(-7)');
  ok(BN.pow10(5000).e === 5000 && BN.pow10(5000).m === 1, 'pow10(5000)');
  ok(BN.pow10(NaN).isZero() && BN.pow10(-Infinity).isZero() && BN.pow10(Infinity).gt('1e1000'), 'pow10 edge');
  near(BN.from(1000).log10(), 3, 1e-14, 'log10 1000');
  near(BN.from('1e5000').log10(), 5000, 1e-14, 'log10 1e5000');
  ok(BN.ZERO.log10() === -Infinity, 'log10 zero');
  ok(BN.ZERO.l1p() === 0, 'l1p zero');
  near(BN.from(9).l1p(), 1, 1e-14, 'l1p 9');
  near(BN.from(0.5).l1p(), Math.log10(1.5), 1e-14, 'l1p 0.5');
  near(BN.from('1e5000').l1p(), 5000, 1e-14, 'l1p huge');
  ok(BN.from('1e-400').l1p() === 0, 'l1p tiny never negative');
  ok(BN.from(5).cmp(3) === 1 && BN.from(3).cmp(5) === -1 && BN.from(3).cmp(3) === 0, 'cmp');
  ok(BN.from('1e500').gt('1e499') && BN.from('1e-500').lt('1e-499') && BN.from(0).lt(1e-300) && BN.from(1e-300).gt(0), 'cmp across exponents');
  ok(BN.from(5).gte(5) && BN.from(5).lte(5) && BN.from(5).eq(5) && !BN.from(5).lt(5) && !BN.from(5).gt(5), 'comparators');
  ok(BN.from(3).max(9).eq(9) && BN.from(3).min(9).eq(3) && BN.from(3).max(3).eq(3), 'max/min');
  ok(BN.from(1e308).toNumber() === 1e308 && BN.from('1e309').toNumber() === Infinity && BN.from('1e-400').toNumber() === 0, 'toNumber range');
  ok(BN.from(0).toNumber() === 0 && BN.from(3).num() === 3, 'toNumber zero / num');
}

section('BN JSON round trip and poison resistance');
{
  const vals = [0, 1, 0.1, 123.456, 1e21, '1.5e400', '9.87654321098765e-12345', '1e12000', '7.7e999999'];
  vals.forEach(v => {
    const b = BN.from(v), j = JSON.stringify({ x: b }), back = BN.from(JSON.parse(j).x);
    ok(back.m === b.m && back.e === b.e, `round trip ${v} via ${j}`);
    ok(BN.isJSON(b.toJSON()), 'isJSON recognises ' + b.toJSON());
  });
  ok(!BN.isJSON('hello') && !BN.isJSON(5) && !BN.isJSON('1e5'), 'isJSON rejects non-BN strings');
  let r = BN.from(5);
  [NaN, Infinity, -Infinity, -7, 'x', undefined, null].forEach(v => {
    ['add', 'sub', 'mul', 'div', 'max', 'min'].forEach(op => {
      const x = r[op](v);
      ok(x.m === x.m && Number.isInteger(x.e) && (x.m === 0 || (x.m >= 1 && x.m < 10)), `${op}(${v}) stays well-formed`);
    });
  });
  const inf = BN.from(Infinity);
  [inf.add(inf), inf.mul(inf), inf.pow(2), inf.div(inf), inf.sub(inf), inf.sqrt()].forEach((x, k) => {
    ok(x.m === x.m && Number.isFinite(x.e) && (x.m === 0 || (x.m >= 1 && x.m < 10)), 'saturated arithmetic #' + k + ' is well-formed');
  });
  ok(BN.from(1).div(0).gt('1e1000'), '1/0 saturates');
  ok(BN.from(0).div(0).isZero(), '0/0 is zero');
  let x = BN.from(1);
  for (let k = 0; k < 40; k++) x = x.mul('1e1000000').add(x);
  ok(Number.isFinite(x.e) && x.m >= 1 && x.m < 10, 'repeated overflow stays finite');
  ok(JSON.stringify({ a: BN.from(3) }) === '{"a":"3:0"}', 'toJSON format m:e');
}

/* ====================================================================== */
section('state, bus, registries, clone');
{
  const s = I.newState(1234);
  ok(s.v === 2 && s.time.created === 1234, 'newState basics');
  ok(s.trains.main.length === B.GEARS.length && s.trains.main[0].lvl === 1 && s.trains.main[1].lvl === 0, 'main train');
  Object.keys(B.TRAINS).forEach(id => ok(s.trains[id].length === B.TRAINS[id].length && s.trains[id][0].lvl === 0, 'train ' + id));
  ok(s.res.ticks.isZero() && s.trains.main[0].mult.eq(1), 'resources and mult');
  ok(JSON.stringify(Object.keys(s.res)) === '["ticks","cogs","blueprints","sparks","pulse","steam","grip","reach","miles","thought","chimes"]', 'res keys');
  ok(s.golden.next === 150 && s.buyMode === 1 && s.dev.speed === 1 && s.auto.rewind.value === 2, 'misc defaults');
  assertSane(s, 'fresh state');
  const s2 = I.newState(1234);
  ok(JSON.stringify(s) === JSON.stringify(s2), 'newState is deterministic');
  s._m = {}; s._x = 5;
  const c = I.util.clone(s);
  ok(c._m === undefined && c._x === undefined, 'clone drops _ caches');
  c.trains.main[0].lvl = 99; c.counts.rewinds = 9; c.chambers[0] = 4; c.res.ticks = BN.from(5);
  ok(s.trains.main[0].lvl === 1 && s.counts.rewinds === 0 && s.chambers[0] === 0 && s.res.ticks.isZero(), 'clone is deep');
  ok(c.res.cogs === s.res.cogs || c.res.cogs.eq(s.res.cogs), 'clone keeps BN values');

  /* bus */
  let got = [];
  const off = I.on('t1', d => got.push(d));
  I.emit('t1', 1);
  I.mute(() => I.emit('t1', 2));
  I.emit('t1', 3);
  ok(got.join() === '1,3', 'emit / mute');
  ok(I.mute(() => 42) === 42, 'mute returns value');
  ok(I.listening('t1') && !I.mute(() => I.listening('t1')), 'listening()');
  I.on('t2', () => { throw new Error('boom'); });
  const oe = console.error; let swallowed = 0; console.error = () => { swallowed++; };
  I.emit('t2', 0);
  console.error = oe;
  ok(swallowed === 1, 'a throwing listener does not break emit');
  off(); I.emit('t1', 4);
  ok(got.join() === '1,3', 'unsubscribe');
  try { I.mute(() => { throw new Error('x'); }); } catch (e) { /* expected */ }
  I.emit('t1', 5); off();
  /* registry dispatch */
  ok(I.act(s, { k: 'nonsense' }) === false && I.can(s, { k: 'nonsense' }) === false && I.costOf(s, { k: 'nonsense' }) === null, 'unknown action');
  I.actions.zz = (st, a) => { st.res.cogs = st.res.cogs.add(1); return true; };
  I.costs.zz = () => ({ res: 'cogs', amt: BN.from(5) });
  ok(I.can(s, { k: 'zz' }) === false, 'default can: cannot afford');
  s.res.cogs = BN.from(5);
  ok(I.can(s, { k: 'zz' }) === true, 'default can: affordable');
  const rev = s._rev | 0;
  ok(I.act(s, { k: 'zz' }) === true && s._rev > rev && s.res.cogs.eq(6), 'act runs handler and dirties');
  delete I.actions.zz; delete I.costs.zz;
}

/* ====================================================================== */
section('mods fold order and rules');
{
  const s = I.newState(0);
  let M = I.mods(s);
  ok(M.tick.eq(1) && M.speed.eq(1) && M.gearLimit === 8 && M.trainGearLimit === 6 && M.tickPow === 1 && M.capAdd === 0 && M.noAuto === 0, 'defaults');
  ok(I.mods(s) === M, 'cached');
  s.workshop.mainspring = 3; s.workshop.fineoil = 2;
  ok(I.mods(s) === M, 'still cached before dirty');
  I.dirty(s);
  M = I.mods(s);
  const wsEff = (id, n) => BN.from(B.WORKSHOP.find(w => w.id === id).eff[0][1](n, s));
  const MS3 = wsEff('mainspring', 3), FO2 = wsEff('fineoil', 2);
  ok(M.tick.eq(MS3) && M.speed.eq(FO2), 'workshop folds mul');
  s.workshop.hand = 1; s.workshop.annealing = 1; s.workshop.startTicksFake = 0; s.workshop.wound = 2; s.creatures.moth = true;
  I.dirty(s); M = I.mods(s);
  ok(M.autoTrains === 1 && M.autoInt === 0.5 && M.capAdd === 5 && M.startTicks === 1e5, 'flag / nmul / add / max');
  s.journeys.active = 'j6'; I.dirty(s); M = I.mods(s);
  ok(M.noWorkshop === 1 && M.noAuto === 1 && M.autoTrains === 0 && M.tick.eq(1) && M.capAdd === 0, 'noWorkshop skips Workshop, noAuto zeroes auto flags');
  s.journeys.active = { id: 'j2' }; I.dirty(s); M = I.mods(s);
  ok(M.speedRule === 0.5, 'active journey given as object');
  s.journeys.active = 'j3'; s.dreams.active = 'd1'; I.dirty(s); M = I.mods(s);
  ok(M.gearLimit === 4 && M.tickPow === 0.75, 'journey + dream rules combine (min / nmul)');
  s.journeys.active = null; s.dreams.active = 'd5'; I.dirty(s); M = I.mods(s);
  ok(M.gearLimit === 4 && M.trainGearLimit === 3, 'Dream of the Small');
  s.dreams.active = 'd6'; I.dirty(s); ok(I.mods(s).costPow === 2, 'costPow');
  s.dreams.active = 'd4'; I.dirty(s); M = I.mods(s);
  ok(M.noWorkshop === 1 && M.noChambers === 1, 'Dream of Fog');
  s.dreams.active = null;
  /* gated sources */
  /* the first Vertebra that multiplies Ticks, and every Vertebra up to it */
  const vTick = B.VERTEBRAE.find(v => v.eff[0][0] === 'tick');
  const CH2 = BN.from(B.CHAMBERS[0].eff[0][1](2, s)), VT = BN.from(vTick.eff[0][1](1, s)), M1 = BN.from(B.MIND.find(m => m.id === 'm1').eff[0][1](1, s));
  s.chambers[0] = 2; s.mind.m1 = true; s.tot.blueprintsAw = BN.pow10(vTick.atE); I.dirty(s); M = I.mods(s);
  ok(M.tick.eq(MS3), 'chambers / mind / vertebrae gated by s.built');
  s.built = 1; I.dirty(s); M = I.mods(s);
  nearBN(M.tick, MS3.mul(CH2), 1e-12, 'chamber needs built >= 1');
  s.built = 6; I.dirty(s); M = I.mods(s);
  nearBN(M.tick, MS3.mul(CH2).mul(VT), 1e-12, 'vertebra at ' + vTick.atE + ' needs built >= 6');
  s.built = 7; I.dirty(s); M = I.mods(s);
  nearBN(M.tick, MS3.mul(CH2).mul(VT).mul(M1), 1e-12, 'mind needs built >= 7');
  s.journeys.done.j1 = true; s.journeys.done.j2 = true; s.dreams.done.d1 = true; s.dreams.done.d3 = true; s.creatures.hare = true;
  I.dirty(s); M = I.mods(s);
  const D3GS = B.DREAMS.find(d => d.id === 'd3').eff[0][1](), HARE = B.CREATURES.find(c => c.id === 'hare').eff[0][1]();
  ok(M.bell.eq(10) && M.sparks.eq(4) && M.gameSpeed === D3GS * HARE * 1 && M.speed.gte(3), 'journey / dream / creature rewards');
  s.dreams.active = 'd8'; I.dirty(s); M = I.mods(s);
  ok(M.noJourneyRewards === 1 && M.noMenagerie === 1 && M.bell.eq(1) && M.gameSpeed === D3GS, 'rules switch off journey rewards and menagerie');
  s.dreams.active = null;
  /* derived and buffs */
  s.res.cogs = BN.from(0); s.workshop.cogmemory = 1; s.res.grip = BN.from(1e4); I.dirty(s); M = I.mods(s);
  ok(M.offlineHrs >= 4 && M.autoInt < 1, 'derived effects (lungs / grip)');
  s.buffs = [{ id: 'frenzy', t: 10 }, { id: 'surge', t: 0 }, { id: 'windfall', t: 5 }];
  const before = I.mods(s); I.dirty(s); const after = I.mods(s);
  ok(after.tick.eq(before.tick.mul(7)), 'live buff applies, expired and instant buffs do not');
  /* the Whale: (1 + all-time Sparks)^WHALE_POW — grows with every Spark, stays a sane BN even past a Number */
  const whaleTick = (sp) => { const w = I.newState(0); w.creatures.whale = true; w.tot.sparks = BN.from(sp); I.dirty(w); return I.mods(w); };
  const wm = whaleTick('1e400');
  nearBN(wm.tick, BN.from('1e400').add(1).pow(B.WHALE_POW), 1e-9, 'Whale: (1 + sparks)^WHALE_POW past a Number stays finite BN');
  ok(wm.tick.m === wm.tick.m && wm.tick.log10() < 1e4, 'Whale is bounded (no 10^(sqrt) blow-up)');
  ok(whaleTick(0).tick.eq(1) && whaleTick(10).tick.gt(whaleTick(9).tick) && whaleTick(1000).tick.gt(whaleTick(100).tick), 'Whale rises with every Spark, from x1');
  ok(wm.sparks.eq(5), 'Whale sparks');
  /* time-based refresh */
  const t0 = I.newState(0); const m0 = I.mods(t0);
  I.sim.advance(t0, 0.3, 6);
  ok(I.mods(t0) !== m0, 'mods refresh after 0.25 s of sim time');
  /* resource-derived effects drift */
  const t1 = I.newState(0); t1.workshop.cogmemory = 1; t1.res.cogs = BN.from(10); const a1 = I.mods(t1).tick;
  t1.res.cogs = BN.from(1000); ok(I.mods(t1).tick.eq(a1), 'cogs change alone does not bust the cache...');
  t1.time.played += 0.3; ok(I.mods(t1).tick.gt(a1), '...but the 0.25 s clock does');
}

/* ====================================================================== */
section('gear purchases: cost, geometric sums, cap, unlocks');
{
  function singleSum(s, t, i, n) {                   // pay n single levels one by one on a clone; return total paid
    const c = I.util.clone(s);
    const res = t === 'main' ? 'ticks' : 'blueprints';
    c.res[res] = BN.from('1e300'); I.dirty(c);
    let total = BN.ZERO;
    for (let k = 0; k < n; k++) {
      const cost = I.mute(() => I.costOf(c, { k: 'gear', t, i, n: 1 }));
      total = total.add(cost.amt);
      c.trains[t][i].lvl += 1; I.dirty(c);
    }
    return total;
  }
  const scen = [
    { t: 'main', i: 0, L: 1, n: 10, temper: 0, dream: null },
    { t: 'main', i: 2, L: 0, n: 10, temper: 0, dream: null, prev: 10 },
    { t: 'main', i: 3, L: 4, n: 20, temper: 2, dream: null, prev: 10 },
    { t: 'main', i: 4, L: 3, n: 7, temper: 0, dream: 'd6', prev: 10 },
    { t: 'main', i: 5, L: 0, n: 9, temper: 1, dream: 'd1', prev: 10 },
    { t: 'main', i: 1, L: 2, n: 1, temper: 0, dream: null },
    { t: 'main', i: 3, L: 2, n: 15, temper: 3, dream: 'd6', prev: 10 },
    { t: 'main', i: 6, L: 20, n: 'max', temper: 4, dream: 'd8', prev: 10 },
    { t: 'heart', i: 0, L: 0, n: 40, temper: 0, dream: null, built: 1 },
    { t: 'legs', i: 2, L: 12, n: 300, temper: 0, dream: 'd6', built: 5, prev: 3 },
    { t: 'head', i: 5, L: 5, n: 1000, temper: 0, dream: null, built: 7, prev: 3 }
  ];
  scen.forEach(sc => {
    const s = I.newState(0);
    if (sc.built) s.built = sc.built;
    s.dreams.active = sc.dream;
    const g = s.trains[sc.t][sc.i];
    if (sc.prev) s.trains[sc.t][sc.i - 1].lvl = sc.prev;
    g.lvl = sc.L; g.temper = sc.temper;
    const res = sc.t === 'main' ? 'ticks' : 'blueprints';
    s.res[res] = BN.from('1e300'); I.dirty(s);
    let want = sc.n;
    if (sc.t === 'main') want = sc.n === 'max' ? I.sim.cap(s, sc.i) - sc.L : Math.min(sc.n, I.sim.cap(s, sc.i) - sc.L);
    const info = I.info(s, { k: 'gear', t: sc.t, i: sc.i, n: sc.n });
    ok(info.n === want && !info.max && !info.locked, `info.n for ${JSON.stringify(sc)} (${info.n} vs ${want})`);
    const cost = I.costOf(s, { k: 'gear', t: sc.t, i: sc.i, n: sc.n });
    const manual = singleSum(s, sc.t, sc.i, want);
    nearBN(cost.amt, manual, 1e-9, `closed-form sum == sum of single buys ${JSON.stringify(sc)}`);
    ok(cost.res === res, 'cost resource');
    s.res[res] = cost.amt.mul(4); I.dirty(s);
    const before = s.res[res];
    ok(I.act(s, { k: 'gear', t: sc.t, i: sc.i, n: sc.n }), 'buy ok');
    ok(g.lvl === sc.L + want, `level after buy ${g.lvl}`);
    nearBN(before.sub(s.res[res]), cost.amt, 1e-9, 'act pays exactly what costOf reported');
  });

  /* single-cost sanity against the formula */
  {
    const s = I.newState(0);
    s.trains.main[2].temper = 2; s.trains.main[2].lvl = 7; s.trains.main[1].lvl = 10;
    const want = BN.from(B.GEARS[2].baseCost * Math.pow(B.GEARS[2].growth, 7) * Math.pow(B.TEMPER_COST_MUL, 2));
    nearBN(I.costOf(s, { k: 'gear', t: 'main', i: 2, n: 1 }).amt, want, 1e-12, 'cost(L) formula with Temper');
    s.dreams.active = 'd6'; I.dirty(s);
    nearBN(I.costOf(s, { k: 'gear', t: 'main', i: 2, n: 1 }).amt, want.pow(2), 1e-12, 'costPow squares the whole cost');
  }

  /* max with a limited budget: info / costOf / act agree and n is the true maximum */
  for (let trial = 0; trial < 30; trial++) {
    const s = I.newState(0);
    const i = trial % 4;                          // main gears 0..3
    for (let j = 0; j < i; j++) s.trains.main[j].lvl = 10;
    s.trains.main[i].lvl = trial % 7;
    const pc = I.util.clone(s);
    const budget = BN.from(B.GEARS[i].baseCost * (1 + trial * 37) * Math.pow(1.7, trial % 9));
    s.res.ticks = budget; I.dirty(s);
    const inf = I.info(s, { k: 'gear', t: 'main', i, n: 'max' });
    const cost = I.costOf(s, { k: 'gear', t: 'main', i, n: 'max' });
    if (inf.n > 0) {
      ok(cost.amt.lte(budget), `max cost fits budget (trial ${trial})`);
      const pc2 = I.util.clone(pc); pc2.res.ticks = BN.from('1e300'); I.dirty(pc2);
      if (pc.trains.main[i].lvl + inf.n < I.sim.cap(pc, i)) {
        pc2.trains.main[i].lvl += inf.n; I.dirty(pc2);
        const next = I.costOf(pc2, { k: 'gear', t: 'main', i, n: 1 }).amt;
        ok(cost.amt.add(next).gt(budget), `max is maximal: one more would not fit (trial ${trial})`);
      }
      const lvl0 = s.trains.main[i].lvl;
      ok(I.act(s, { k: 'gear', t: 'main', i, n: 'max' }), 'max buy acts');
      ok(s.trains.main[i].lvl === lvl0 + inf.n, 'max buy reaches predicted level');
      if (s.trains.main[i].lvl < I.sim.cap(s, i)) {
        ok(s.res.ticks.lt(I.costOf(s, { k: 'gear', t: 'main', i, n: 1 }).amt), `leftover ${s.res.ticks} < next level cost (trial ${trial})`);
      }
    } else {
      ok(!I.can(s, { k: 'gear', t: 'main', i, n: 'max' }), 'nothing affordable: can is false');
      ok(!I.act(s, { k: 'gear', t: 'main', i, n: 'max' }), 'nothing affordable: act is false');
    }
  }

  /* nothing affordable: n=0, can false, costOf is the next level's price */
  {
    const s = I.newState(0);
    const inf = I.info(s, { k: 'gear', t: 'main', i: 0, n: 'max' });
    ok(inf.n === 0 && !inf.max && !inf.locked, 'nothing affordable: info.n = 0');
    ok(!I.can(s, { k: 'gear', t: 'main', i: 0, n: 'max' }), 'nothing affordable: can false');
    nearBN(I.costOf(s, { k: 'gear', t: 'main', i: 0, n: 'max' }).amt, B.GEARS[0].baseCost * B.GEARS[0].growth, 1e-12, 'nothing affordable: costOf = next level');
    { let ten = 0; for (let k = 1; k <= 10; k++) ten += B.GEARS[0].baseCost * Math.pow(B.GEARS[0].growth, k); s.res.ticks = BN.from(ten / 2); }   // half the price of ten levels
    I.dirty(s);
    const i10 = I.info(s, { k: 'gear', t: 'main', i: 0, n: 10 });
    ok(i10.n === 0 && i10.batch === 10, 'n=10 is all-or-nothing: buys 0 when ten are not affordable (batch ' + i10.batch + ')');
    ok(!I.can(s, { k: 'gear', t: 'main', i: 0, n: 10 }), 'n=10 cannot be bought with partial affordability');
    ok(I.info(s, { k: 'gear', t: 'main', i: 0, n: 'max' }).n > 0, 'max still buys what the purse reaches');
    s.buyMode = 'max';
    ok(I.info(s, { k: 'gear', t: 'main', i: 0 }).n > 0, 'default n is s.buyMode');
  }

  /* locks */
  {
    const s = I.newState(0); rich(s, 'ticks', '1e50');
    const lk = I.info(s, { k: 'gear', t: 'main', i: 1, n: 1 });
    ok(lk.locked && lk.n === 0 && !I.can(s, { k: 'gear', t: 'main', i: 1, n: 1 }) && !I.act(s, { k: 'gear', t: 'main', i: 1, n: 1 }), 'gear 1 locked until the Heart is level ' + B.UNLOCK_LVL);
    ok(I.costOf(s, { k: 'gear', t: 'main', i: 1, n: 1 }) !== null, 'locked gear still reports its price');
    ok(I.act(s, { k: 'gear', t: 'main', i: 0, n: 9 }) && s.trains.main[0].lvl === 10, 'buy to level 10');
    ok(I.sim.unlocked(s, 'main', 1) && !I.sim.unlocked(s, 'main', 2), 'unlocked()');
    ok(I.act(s, { k: 'gear', t: 'main', i: 1, n: 1 }), 'gear 1 buyable now');
    s.trains.main[0].lvl = 3; I.dirty(s);
    ok(I.can(s, { k: 'gear', t: 'main', i: 1, n: 1 }), 'an owned gear stays buyable if the inner one drops');
    ok(I.info(s, { k: 'gear', t: 'heart', i: 0, n: 1 }).locked === 'Not built yet' && !I.act(s, { k: 'gear', t: 'heart', i: 0, n: 1 }), 'unbuilt train is locked');
    ok(!I.can(s, { k: 'gear', t: 'main', i: 99 }) && !I.act(s, { k: 'gear', t: 'nope', i: 0 }), 'bad gear ids are refused');
    s.dreams.active = 'd5'; s.trains.main[4].lvl = 0; s.trains.main[3].lvl = 10; I.dirty(s);
    ok(I.info(s, { k: 'gear', t: 'main', i: 4, n: 1 }).locked, 'gear beyond gearLimit is sealed');
    s.dreams.active = null;
  }

  /* gearUnlock event */
  {
    const s = I.newState(0); rich(s, 'ticks', '1e50');
    const ev = []; const off = I.on('gearUnlock', e => ev.push(e.t + ':' + e.i));
    I.act(s, { k: 'gear', t: 'main', i: 0, n: 5 });
    ok(ev.length === 0, 'no unlock below the threshold');
    I.act(s, { k: 'gear', t: 'main', i: 0, n: 10 });
    ok(ev.join() === 'main:1', 'gearUnlock for the next gear on reaching level ' + B.UNLOCK_LVL + ': ' + ev.join());
    I.act(s, { k: 'gear', t: 'main', i: 0, n: 3 });
    ok(ev.length === 1, 'no repeat');
    I.act(s, { k: 'gear', t: 'main', i: 1, n: 10 });
    ok(ev.join() === 'main:1,main:2', 'chain unlock');
    const buys = []; const off2 = I.on('buy', e => buys.push(e));
    I.act(s, { k: 'gear', t: 'main', i: 0, n: 2 });
    ok(buys.length === 1 && buys[0].k === 'gear' && buys[0].t === 'main' && buys[0].i === 0 && buys[0].n === 2, 'buy event payload');
    off(); off2();
  }

  /* A. a gear's unlock sticks: Temper / star rank no longer re-lock the next gear (v0.3) */
  {
    const gi = { k: 'gear', t: 'main', i: 3, n: 1 };
    const mk = () => { const s = I.newState(0); rich(s, 'ticks', '1e60'); for (let i = 0; i < 3; i++) s.trains.main[i].lvl = B.UNLOCK_LVL + 5; I.dirty(s); return s; };
    // fresh run: gear 3 needs gear 2 at UNLOCK_LVL; gear 2 at 9 is not enough
    let s = mk(); s.trains.main[2].lvl = B.UNLOCK_LVL - 1; I.dirty(s);
    ok(!I.sim.unlocked(s, 'main', 3), 'a fresh run still needs level ' + B.UNLOCK_LVL + ' on the previous gear');
    ok(/^Needs Third Wheel at level 10$/.test(I.info(s, gi).locked || ''), 'the teaser reason names the previous gear and level: ' + I.info(s, gi).locked);
    ok(!I.can(s, gi) && !I.act(s, gi), 'gear 3 cannot be bought');
    s.trains.main[2].lvl = B.UNLOCK_LVL; I.dirty(s);
    ok(I.sim.unlocked(s, 'main', 3) && I.info(s, gi).locked === null, 'level ' + B.UNLOCK_LVL + ' opens gear 3');
    // a Temper drops gear 2 to TEMPER_DROP: gear 3 (not owned) stays open
    s = mk(); const g2 = s.trains.main[2];
    g2.lvl = I.sim.cap(s, 2); I.dirty(s);
    ok(I.act(s, { k: 'temper', i: 2 }) && g2.lvl === B.TEMPER_DROP && g2.temper === 1, 'Temper gear 2');
    ok(I.sim.unlocked(s, 'main', 3) && I.info(s, gi).locked === null, 'gear 3 stays unlocked after gear 2 is Tempered to ' + g2.lvl);
    ok(I.can(s, gi) && I.act(s, gi) && s.trains.main[3].lvl === 1, 'and can be bought');
    // gear 4 (beyond) is still shut: gear 3 is owned but at level 1 and never Tempered
    ok(!I.sim.unlocked(s, 'main', 4), 'the Temper clause opens only the next gear');
    // rebuying gear 2 to level 10 is not an unlock: no event
    s = mk(); s.trains.main[2].lvl = I.sim.cap(s, 2); I.dirty(s); I.act(s, { k: 'temper', i: 2 });
    const ev = []; const off = I.on('gearUnlock', e => ev.push(e.t + ':' + e.i));
    I.act(s, { k: 'gear', t: 'main', i: 2, n: B.UNLOCK_LVL - s.trains.main[2].lvl });
    ok(s.trains.main[2].lvl === B.UNLOCK_LVL && ev.length === 0, 'rebuying gear 2 to ' + B.UNLOCK_LVL + ' emits no gearUnlock (was already open): ' + ev.join());
    // a star rank counts like a Temper
    s = mk(); s.trains.main[2].temper = B.MAX_TEMPER; s.built = 1; s.trains.main[2].lvl = I.sim.cap(s, 2); I.dirty(s);
    ok(I.act(s, { k: 'temper', i: 2 }) && s.trains.main[2].star === 1 && s.trains.main[2].lvl === B.TEMPER_DROP, 'star rank');
    ok(I.sim.unlocked(s, 'main', 3), 'a star rank keeps the next gear open');
    // a level-0 gear whose Temper survived (keepTemper Rewind) opens nothing
    s = mk(); s.trains.main[2].lvl = 0; s.trains.main[2].temper = 2; I.dirty(s);
    ok(!I.sim.unlocked(s, 'main', 3), 'a level-0 Tempered gear does not open its successor');
    ok(I.sim.unlocked(s, 'main', 2) === true, '... but gear 2 itself is open (gear 1 is high)');
    // gear 0 and owned gears
    s = I.newState(0);
    ok(I.sim.unlocked(s, 'main', 0) && !I.sim.unlocked(s, 'main', 1), 'gear 0 open, gear 1 shut on a fresh state');
    s.trains.main[5].lvl = 2; I.dirty(s);
    ok(I.sim.unlocked(s, 'main', 5), 'an owned gear is unlocked whatever its neighbour');
    ok(!I.sim.unlocked(s, 'main', 99) && !I.sim.unlocked(s, 'nope', 1), 'out of range is never unlocked');
    // the first threshold crossing still emits exactly once
    s = I.newState(0); rich(s, 'ticks', '1e50'); ev.length = 0;
    I.act(s, { k: 'gear', t: 'main', i: 0, n: B.UNLOCK_LVL - 1 });
    ok(ev.join() === 'main:1', 'crossing the threshold emits for the next gear: ' + ev.join());
    off();
    // body trains: their rule is unchanged, and an owned train gear never re-locks
    s = I.newState(0); s.built = 3; rich(s, 'blueprints', '1e12');
    ok(!I.sim.unlocked(s, 'heart', 1), 'train gear 1 shut at the start');
    s.trains.heart[0].lvl = B.TRAIN_UNLOCK_LVL; I.dirty(s);
    ok(I.sim.unlocked(s, 'heart', 1), 'train gear 1 opens at level ' + B.TRAIN_UNLOCK_LVL);
    ok(I.act(s, { k: 'gear', t: 'heart', i: 1, n: 1 }), 'buy train gear 1');
    s.trains.heart[0].lvl = 1; I.dirty(s);
    ok(I.sim.unlocked(s, 'heart', 1) && I.can(s, { k: 'gear', t: 'heart', i: 1, n: 1 }), 'an owned train gear stays unlocked when the inner one drops');
    ok(!I.sim.unlocked(s, 'heart', 2), 'but gear 2 is shut');
  }

  /* body-train spending is counted for the goal strip */
  {
    const s = I.newState(0); s.built = 3; rich(s, 'blueprints', '1e6'); rich(s, 'ticks', '1e30');
    const spent0 = s.stats.bpSpentPart;
    ok(spent0.isZero(), 'bpSpentPart starts at 0');
    const c = I.costOf(s, { k: 'gear', t: 'heart', i: 0, n: 1 });
    ok(I.act(s, { k: 'gear', t: 'heart', i: 0, n: 1 }), 'buy a Heart-train level');
    ok(s.stats.bpSpentPart.eq(c.amt), 'bpSpentPart counts the Blueprints a body-train gear cost');
    I.act(s, { k: 'gear', t: 'main', i: 0, n: 1 });
    ok(s.stats.bpSpentPart.eq(c.amt), 'a main gear (Ticks) is not counted');
  }

  /* cap and Temper */
  {
    const s = I.newState(0); rich(s, 'ticks', '1e300');
    ok(I.sim.cap(s, 0) === B.BASE_CAP, 'base cap');
    ok(I.act(s, { k: 'gear', t: 'main', i: 0, n: 'max' }), 'buy max to cap');
    ok(s.trains.main[0].lvl === B.BASE_CAP, 'never past the cap: ' + s.trains.main[0].lvl);
    const inf = I.info(s, { k: 'gear', t: 'main', i: 0, n: 'max' });
    ok(inf.max && inf.n === 0, 'info.max at cap');
    ok(!I.can(s, { k: 'gear', t: 'main', i: 0, n: 1 }) && !I.act(s, { k: 'gear', t: 'main', i: 0, n: 1 }), 'cannot buy past cap');
    ok(I.costOf(s, { k: 'gear', t: 'main', i: 0, n: 1 }) === null, 'costOf null when maxed');
    ok(I.can(s, { k: 'temper', i: 0 }) && I.info(s, { k: 'temper', i: 0 }).n === 1, 'Temper available at cap');
    ok(!I.can(s, { k: 'temper', i: 1 }) && I.info(s, { k: 'temper', i: 1 }).locked, 'Temper locked below cap');
    const teeth = BN.from(1234), mult = BN.from(55), revs = BN.from(999);
    const g = s.trains.main[0]; g.teeth = teeth; g.mult = mult; g.revs = revs;
    const tev = []; const off = I.on('temper', e => tev.push(e.i + ':' + e.tier));
    const mult1 = I.sim.gearMult(s, 'main', 0);
    ok(I.act(s, { k: 'temper', i: 0 }), 'Temper');
    ok(tev.join() === '0:1', 'temper event');
    ok(g.lvl === B.TEMPER_DROP && g.temper === 1 && s.counts.tempers === 1, 'Temper drops the level and bumps the tier');
    ok(g.teeth === teeth && g.mult === mult && g.revs === revs, 'mult / teeth / revs are kept');
    ok(I.sim.cap(s, 0) === B.BASE_CAP + B.TEMPER_CAP_ADD, 'cap grows with temper');
    near(I.sim.gain(s, 'main', 0).toNumber(), B.GEARS[0].baseGain * B.TEMPER_GAIN, 1e-12, 'gain grows ×TEMPER_GAIN');
    nearBN(I.costOf(s, { k: 'gear', t: 'main', i: 0, n: 1 }).amt, B.GEARS[0].baseCost * Math.pow(B.GEARS[0].growth, B.TEMPER_DROP) * B.TEMPER_COST_MUL, 1e-12, 'cost grows ×TEMPER_COST_MUL');
    ok(!I.can(s, { k: 'temper', i: 0 }), 'no Temper right after');
    I.act(s, { k: 'gear', t: 'main', i: 0, n: 'max' });
    ok(g.lvl === B.BASE_CAP + B.TEMPER_CAP_ADD, 'new cap reached');
    for (let k = 2; k <= B.MAX_TEMPER; k++) { ok(I.act(s, { k: 'temper', i: 0 }), 'temper tier ' + k); I.act(s, { k: 'gear', t: 'main', i: 0, n: 'max' }); }
    ok(g.temper === B.MAX_TEMPER, 'max temper reached');
    ok(!I.can(s, { k: 'temper', i: 0 }) && !I.act(s, { k: 'temper', i: 0 }) && I.info(s, { k: 'temper', i: 0 }).locked === 'Build the Heart to temper beyond Star-Iron', 'no tempering past Star-Iron before the Heart');
    off();
    s.workshop.annealing = 1; s.journeys.done.j3 = true; I.dirty(s);
    ok(I.sim.cap(s, 0) === B.BASE_CAP + B.TEMPER_CAP_ADD * B.MAX_TEMPER + 10, 'capAdd from Workshop and Journey rewards');
    ok(I.info(s, { k: 'gear', t: 'main', i: 0, n: 1 }).max === false, 'cap raise reopens buying');
  }
}

/* ====================================================================== */
section('Pawl and globals');
{
  const s = I.newState(0);
  ok(!I.can(s, { k: 'pawl' }) && !I.act(s, { k: 'pawl' }), 'Pawl unaffordable');
  ok(I.costOf(s, { k: 'pawl' }).amt.eq(B.PAWL_COST), 'Pawl cost');
  rich(s, 'ticks', B.PAWL_COST + 3);
  const ev = []; const off = I.on('pawl', () => ev.push(1));
  ok(I.can(s, { k: 'pawl' }) && I.act(s, { k: 'pawl' }) && s.pawl, 'buy Pawl');
  ok(ev.length === 1 && Math.abs(s.res.ticks.toNumber() - 3) < 1e-9, 'pawl event, cost paid');
  ok(!I.can(s, { k: 'pawl' }) && I.info(s, { k: 'pawl' }).max && I.costOf(s, { k: 'pawl' }) === null && !I.act(s, { k: 'pawl' }), 'Pawl is one-off');
  off();

  const g = I.newState(0); rich(g, 'ticks', '1e14');
  ['bell', 'ratchet', 'oil', 'esc'].forEach(id => {
    const def = B.GLOBALS[id];
    g.res.ticks = BN.from(def.base).mul(BN.from(def.growth).pow(10)).mul(2); I.dirty(g);     // ten levels are affordable
    nearBN(I.costOf(g, { k: 'global', id, n: 1 }).amt, def.base, 1e-12, id + ' first level cost');
    const c10 = I.costOf(g, { k: 'global', id, n: 10 }).amt;
    let sum = BN.ZERO; for (let k = 0; k < 10; k++) sum = sum.add(def.base * Math.pow(def.growth, k));
    nearBN(c10, sum, 1e-9, id + ' ×10 geometric sum');
    g.res.ticks = c10.mul(4); I.dirty(g);
    const before = g.res.ticks;
    ok(I.act(g, { k: 'global', id, n: 10 }) && g.globals[id] === 10, id + ' buy 10');
    nearBN(before.sub(g.res.ticks), c10, 1e-9, id + ' paid');
    const L = g.globals[id];
    nearBN(I.costOf(g, { k: 'global', id, n: 1 }).amt, def.base * Math.pow(def.growth, L), 1e-12, id + ' cost at level ' + L);
  });
  const mx = I.util.clone(g); mx.res.ticks = BN.from('1e200'); I.dirty(mx);
  const inf = I.info(mx, { k: 'global', id: 'bell', n: 'max' });
  ok(inf.n > 100, 'global max buys many: ' + inf.n);
  const c = I.costOf(mx, { k: 'global', id: 'bell', n: 'max' });
  ok(c.amt.lte('1e200'), 'global max fits budget');
  ok(I.act(mx, { k: 'global', id: 'bell', n: 'max' }) && mx.globals.bell === 10 + inf.n, 'global max buys the predicted levels');
  ok(mx.res.ticks.gt(0) && I.costOf(mx, { k: 'global', id: 'bell', n: 1 }).amt.gt(mx.res.ticks), 'global max leaves less than one more level');
  const q = I.newState(0); q.dreams.active = 'd2'; I.dirty(q); rich(q, 'ticks', 1e9);
  ok(I.info(q, { k: 'global', id: 'bell', n: 1 }).locked && !I.can(q, { k: 'global', id: 'bell', n: 1 }), 'globals silenced by Dream of Silence');
  const q2 = I.newState(0); q2.journeys.active = 'j4'; I.dirty(q2); rich(q2, 'ticks', 1e9);
  ok(I.info(q2, { k: 'global', id: 'oil', n: 1 }).locked && !I.info(q2, { k: 'global', id: 'esc', n: 1 }).locked, 'oil locked on Dry Bearings only');
  ok(!I.act(g, { k: 'global', id: 'zzz', n: 1 }), 'unknown global');
}

/* ====================================================================== */
section('cascade engine: formulas');
{
  const s = I.newState(0);
  const wE = (id, n) => +B.WORKSHOP.find(w => w.id === id).eff[0][1](n, s);
  const FO2 = wE('fineoil', 2), JW1 = wE('jewels', 1), MS2 = wE('mainspring', 2);
  s.pawl = true;
  s.trains.main[0].lvl = 4;
  s.trains.main[1].lvl = 3; s.trains.main[1].teeth = BN.from(80); s.trains.main[1].mult = BN.from(2);
  I.dirty(s);
  /* speed */
  near(I.sim.speed(s, 'main', 0).toNumber(), 1 * 4 * 1, 1e-12, 'heart speed after the Pawl');
  near(I.sim.speed(s, 'main', 1).toNumber(), 0.5 * 3 * Math.pow(81, B.TEETH_EXP), 1e-12, 'gear speed with teeth');
  ok(I.sim.speed(s, 'main', 2).isZero(), 'unowned gear has no speed');
  s.globals.oil = 3; s.workshop.fineoil = 2; I.dirty(s);
  near(I.sim.speed(s, 'main', 0).toNumber(), 4 * Math.pow(B.GLOBALS.oil.per, 3) * FO2, 1e-12, 'oil and Fine Oil');
  s.journeys.active = 'j4'; I.dirty(s);
  near(I.sim.speed(s, 'main', 0).toNumber(), 4 * FO2, 1e-12, 'Dry Bearings: no Oil');
  s.journeys.active = 'j2'; I.dirty(s);
  near(I.sim.speed(s, 'main', 0).toNumber(), 4 * Math.pow(B.GLOBALS.oil.per, 3) * FO2 * 0.5, 1e-12, 'The Long Climb halves speed');
  s.journeys.active = null; s.dreams.active = 'd2'; I.dirty(s);
  near(I.sim.speed(s, 'main', 0).toNumber(), 4 * FO2, 1e-12, 'Dream of Silence: no Oil');
  s.dreams.active = null; I.dirty(s);
  /* gearMult, gain, payout */
  const lm = Math.pow(B.LVL_MULT, 3);
  near(I.sim.gearMult(s, 'main', 1).toNumber(), 2 * lm, 1e-12, 'gearMult = mult * LVL_MULT^lvl');
  ok(I.sim.gearMult(s, 'main', 2).eq(1), 'unowned gearMult = 1');
  s.globals.ratchet = 2; s.workshop.jewels = 1; I.dirty(s);
  near(I.sim.gain(s, 'main', 1).toNumber(), B.GEARS[1].baseGain * Math.pow(B.GLOBALS.ratchet.per, 2) * JW1, 1e-12, 'gain with Ratchet and Jewel Bearings');
  s.globals.bell = 5; s.globals.esc = 2; s.workshop.mainspring = 2; I.dirty(s);
  const heart = Math.pow(B.LVL_MULT, 4), bellT = 1 + 5 * B.GLOBALS.bell.per;
  const want = bellT * heart * (2 * lm) * Math.pow(B.GLOBALS.esc.per, 2) * MS2;
  near(I.sim.payout(s, 'main').toNumber(), want, 1e-11, 'payout formula');
  const rate = I.sim.speed(s, 'main', 0).toNumber() * want;
  near(I.sim.rate(s, 'main').toNumber(), rate, 1e-11, 'rate = speed * payout');
  s.dreams.active = 'd1'; I.dirty(s);
  near(I.sim.payout(s, 'main').toNumber(), Math.pow(want, 0.75), 1e-9, 'tickPow applies to the whole payout');
  s.dreams.active = 'd2'; I.dirty(s);
  near(I.sim.payout(s, 'main').toNumber(), heart * (2 * lm) * MS2 * 1, 1e-11, 'Dream of Silence drops Bell / Escapement');
  s.dreams.active = null; s.journeys.active = 'j1'; I.dirty(s);
  near(I.sim.payout(s, 'main').toNumber(), heart * (2 * lm) * Math.pow(B.GLOBALS.esc.per, 2) * MS2, 1e-11, 'Silent Road drops the Bell');
  s.journeys.active = null; I.dirty(s);
  /* timeMul */
  ok(I.sim.timeMul(s, 'main') === 1, 'timeMul base');
  s.warp.on = true; s.warp.factor = 4; I.dirty(s);
  ok(I.sim.timeMul(s, 'main') === 4 && I.sim.timeMul(s, 'lungs') === 1, 'warp scales every train but the lungs');
  s.dreams.active = 'd7'; I.dirty(s);
  ok(I.sim.timeMul(s, 'main') === 1, 'noWarp');
  s.dreams.active = null; s.warp.on = false; I.dirty(s);
  /* gear limits make gears unusable */
  s.dreams.active = 'd5'; I.dirty(s);
  s.trains.main[5].lvl = 3;
  ok(I.sim.usable(s, 'main', 3) && !I.sim.usable(s, 'main', 4) && I.sim.gearMult(s, 'main', 5).eq(1) && I.sim.speed(s, 'main', 5).isZero(), 'gearLimit');
  s.dreams.active = null; I.dirty(s);
  /* train activity and resources */
  ok(I.sim.trainActive(s, 'main') && !I.sim.trainActive(s, 'heart') && !I.sim.trainActive(s, 'head'), 'trainActive unbuilt');
  s.built = 1; ok(I.sim.trainActive(s, 'heart') && !I.sim.trainActive(s, 'lungs'), 'heart active at built=1');
  s.built = 7; ok(['heart', 'lungs', 'larm', 'rarm', 'legs', 'head'].every(t => I.sim.trainActive(s, t)), 'all active at built=7 (the Spine has no train)');
  ok(I.sim.resOf('main') === 'ticks' && I.sim.resOf('heart') === 'pulse' && I.sim.resOf('lungs') === 'steam' && I.sim.resOf('head') === 'thought' && I.sim.resOf('legs') === 'miles', 'resOf');
}

section('cascade engine: stepping');
{
  /* one step by hand */
  const s = I.newState(0);
  s.pawl = true;
  s.trains.main[0].lvl = 10; s.trains.main[1].lvl = 5; s.trains.main[2].lvl = 2;
  I.dirty(s);
  const g0 = s.trains.main[0], g1 = s.trains.main[1], g2 = s.trains.main[2];
  const dt = 0.05;
  const r2 = B.GEARS[2].baseSpeed * 2 * dt;
  const t1 = r2 * B.TEETH_PER_REV;
  const r1 = B.GEARS[1].baseSpeed * 5 * Math.pow(1 + t1, B.TEETH_EXP) * dt;
  const t0 = r1 * B.TEETH_PER_REV;
  const r0 = B.GEARS[0].baseSpeed * 10 * Math.pow(1 + t0, B.TEETH_EXP) * dt;
  /* every revolution adds to the gear's own multiplier, with diminishing returns: mult^q += q * gain * revs */
  const QP = B.MULT_POW, acc = (r, g) => Math.pow(1 + QP * r * g, 1 / QP);
  const m2 = acc(r2, B.GEARS[2].baseGain), m1 = acc(r1, B.GEARS[1].baseGain), m0 = acc(r0, B.GEARS[0].baseGain);
  const pay = m0 * Math.pow(B.LVL_MULT, 10) * m1 * Math.pow(B.LVL_MULT, 5) * m2 * Math.pow(B.LVL_MULT, 2);
  I.sim.step(s, dt);
  near(g2.revs.toNumber(), r2, 1e-12, 'outer gear revs');
  near(g1.teeth.toNumber(), t1, 1e-12, 'teeth added to gear N-1 per rev');
  near(g1.revs.toNumber(), r1, 1e-12, 'middle gear revs use the new teeth (outermost first)');
  near(g0.teeth.toNumber(), t0, 1e-12, 'teeth cascade');
  near(g0.revs.toNumber(), r0, 1e-12, 'Heart revs');
  near(g2.mult.toNumber(), m2, 1e-12, 'mult^q += q * r * gain (outer)');
  near(g0.mult.toNumber(), m0, 1e-12, 'mult^q += q * r * gain (heart)');
  /* the accumulation law itself: strictly rising, sub-linear, exactly additive across steps */
  {
    const A = I.sim.accMult, one = BN.ONE, d = BN.from(0.37), e = BN.from(5.2);
    ok(A(one, d).gt(one) && A(A(one, d), d).gt(A(one, d)), 'every revolution raises the multiplier');
    nearBN(A(A(one, d), e), A(one, d.add(e)), 1e-12, 'accumulation is additive across steps');
    ok(A(one, d.mul(2)).sub(1).lt(A(one, d).sub(1).mul(2)) || B.MULT_POW <= 1, 'diminishing returns per revolution');
    nearBN(A(BN.from(10), BN.from('1e30')), BN.from(Math.pow(1000 + B.MULT_POW * 1e30, 1 / B.MULT_POW)), 1e-9, 'closed form at scale');
    ok(A(BN.from(7), BN.ZERO).eq(7), 'no revolutions, no change');
  }
  near(s.res.ticks.toNumber(), r0 * pay, 1e-10, 'Ticks = heart revs * payout');
  near(s.tot.ticks.toNumber(), s.res.ticks.toNumber(), 1e-14, 'tot.ticks');
  ok(s.tot.ticksRewind.eq(s.res.ticks) && s.tot.ticksOverhaul.eq(s.res.ticks) && s.tot.ticksAwaken.eq(s.res.ticks), 'all four tot.ticks* credited');
  near(g0.phase, (r0 % 1), 1e-9, 'phase');
  near(s.time.played, dt, 1e-15, 'played clock');
  ok(s.time.rewind === s.time.played && s.time.overhaul === s.time.played && s.time.awaken === s.time.played, 'tier clocks advance');
  near(s.stats.heartRevs.toNumber(), r0, 1e-12, 'stats.heartRevs');
  /* jewel / ratchet / noTeeth */
  const q = I.newState(0); q.pawl = true; q.trains.main[1].lvl = 1; q.trains.main[0].lvl = 1; q.journeys.active = 'j5'; I.dirty(q);
  I.sim.step(q, 0.05);
  ok(q.trains.main[0].teeth.isZero() && q.trains.main[1].revs.gt(0), 'noTeeth: no cascade');
  q.journeys.active = null; I.dirty(q); I.sim.step(q, 0.05);
  ok(q.trains.main[0].teeth.gt(0), 'teeth cascade resumes');
  q.workshop.finecut = 3; I.dirty(q);
  const tt = q.trains.main[0].teeth; I.sim.step(q, 0.05);
  ok(q.trains.main[0].teeth.sub(tt).gt(0), 'Fine-Cut Teeth');
  /* a body train runs only when built, on its own currency */
  const b = I.newState(0); b.trains.heart[0].lvl = 3; b.trains.heart[1].lvl = 2; I.dirty(b);
  I.sim.step(b, 0.05);
  ok(b.res.pulse.isZero() && b.trains.heart[0].revs.isZero(), 'unbuilt part does not run');
  b.built = 1; I.dirty(b); I.sim.step(b, 0.05);
  ok(b.res.pulse.gt(0) && b.trains.heart[1].revs.gt(0) && b.trains.heart[0].teeth.gt(0), 'built heart runs and credits Pulse');
  near(b.res.pulse.toNumber(), b.trains.heart[0].revs.toNumber() * (b.trains.heart[0].mult.toNumber() * Math.pow(B.LVL_MULT, 3) * b.trains.heart[1].mult.toNumber() * Math.pow(B.LVL_MULT, 2)), 1e-9, 'body payout = revs * PROD gearMult');
  b.workshop = {}; b.mind.m1 = true; b.built = 7; I.dirty(b);
  ok(I.mods(b).tick.eq(B.MIND.find(m => m.id === 'm1').eff[0][1](1, b)), 'sanity: the Mind folds its Ticks multiplier');
  /* lungs ignore warp, others do not */
  const w = I.newState(0); w.built = 2; w.trains.lungs[0].lvl = 1; w.trains.heart[0].lvl = 1; w.trains.main[0].lvl = 1; w.pawl = true;
  w.res.steam = BN.from(B.STEAM_CAP / 2);                     // warp runs on Steam: give the tank enough for the step
  const w2 = I.util.clone(w); w2.warp.on = true; w2.warp.factor = 5; I.dirty(w2);
  I.sim.step(w, 0.05); I.sim.step(w2, 0.05);
  near(w2.trains.main[0].revs.toNumber() / w.trains.main[0].revs.toNumber(), 5, 1e-9, 'warp speeds up main');
  near(w2.trains.heart[0].revs.toNumber() / w.trains.heart[0].revs.toNumber(), 5, 1e-9, 'warp speeds up the heart train');
  near(w2.trains.lungs[0].revs.toNumber() / w.trains.lungs[0].revs.toNumber(), 1, 1e-12, 'warp leaves the lungs gear alone');
  near(w2.res.steam.toNumber() / w.res.steam.toNumber(), 1, 1e-12, 'warp does not touch the lungs (no body module loaded: no burn)');
  w.workshop = {}; w.built = 2;
  /* steam tank */
  const st = I.newState(0); st.built = 2; st.trains.lungs[0].lvl = 1; st.res.steam = BN.from(B.STEAM_CAP - 0.001); I.dirty(st);
  I.sim.advance(st, 10, 200);
  ok(st.res.steam.lte(B.STEAM_CAP * 1.0000001) && st.res.steam.gt(B.STEAM_CAP - 0.01), 'Steam clamps to the tank');
  ok(st.tot.steam.lt(1), 'tot.steam counts only what fits');
  /* game speed */
  const gsA = I.newState(0), gsB = I.newState(0);
  gsB.creatures.hare = true; gsA.pawl = gsB.pawl = true; I.dirty(gsB);
  I.sim.step(gsA, 0.05); I.sim.step(gsB, 0.05);
  near(gsB.trains.main[0].revs.toNumber() / gsA.trains.main[0].revs.toNumber(), 3, 1e-9, 'gameSpeed multiplies time');
  /* determinism */
  const d1 = I.newState(0), d2 = I.newState(0);
  [d1, d2].forEach(x => { x.pawl = true; x.trains.main[0].lvl = 8; x.trains.main[1].lvl = 4; x.res.ticks = BN.from(1e3); });
  I.sim.advance(d1, 120, 2400); I.sim.advance(d2, 120, 2400);
  ok(JSON.stringify(I.util.clone(d1)) === JSON.stringify(I.util.clone(d2)), 'sim is deterministic');
  /* hooks */
  const hk = []; I.hooks.step.push((st2, dt2) => hk.push(dt2));
  I.sim.advance(d1, 1, 20);
  ok(hk.length === 20 && Math.abs(hk[0] - 0.05) < 1e-12, 'hooks run once per step with dt');
  I.hooks.step.length = 0;
  /* advance step count */
  const ac = I.newState(0); let cnt = 0; I.hooks.step.push(() => cnt++);
  I.sim.advance(ac, 3600 * 8, 1200);
  ok(cnt === 1200 && Math.abs(ac.time.played - 28800) < 1e-6, 'advance(8h, 1200) is exactly 1200 steps summing to 8 h');
  I.sim.advance(ac, 1, 99999); ok(cnt === 1220, 'advance uses ceil(secs/STEP) steps when under the limit');
  I.hooks.step.length = 0;
}

/* ====================================================================== */
section('crank and Overwind');
{
  const s = I.newState(0);
  ok(I.sim.rate(s, 'main').isZero(), 'not cranking: the Heart is still');
  I.sim.setHold(s, true);
  ok(s.crank.held === true, 'setHold');
  I.sim.advance(s, B.CRANK.spinUp * 0.5, Math.round(B.CRANK.spinUp * 0.5 / B.STEP));
  near(s.crank.momentum, 0.5, 0.06, 'momentum ramps up over spinUp');
  I.sim.advance(s, B.CRANK.spinUp, Math.round(B.CRANK.spinUp / B.STEP));
  ok(s.crank.momentum === 1, 'momentum clamps at 1');
  near(I.sim.speed(s, 'main', 0).toNumber(), B.CRANK.speed, 1e-12, 'heart speed at full crank');
  I.sim.setHold(s, false);
  I.sim.advance(s, B.CRANK.spinDown / 2, Math.round(B.CRANK.spinDown / 2 / B.STEP));
  near(s.crank.momentum, 0.5, 0.06, 'momentum decays over spinDown');
  I.sim.advance(s, 10, 200);
  ok(s.crank.momentum === 0, 'momentum clamps at 0');
  /* revs gained while cranking vs not */
  const a = I.newState(0), b = I.newState(0);
  I.sim.setHold(a, true);
  I.sim.advance(a, 5, 100); I.sim.advance(b, 5, 100);
  ok(a.trains.main[0].revs.gt(3) && b.trains.main[0].revs.isZero(), 'only a held crank turns the Heart before the Pawl');
  /* after the pawl the heart is always turning */
  b.pawl = true; I.dirty(b);
  I.sim.advance(b, 5, 100);
  near(b.trains.main[0].revs.toNumber(), 5 * B.CRANK.speed, 1e-9, 'post-Pawl momentum is treated as 1');
  /* Overwind */
  const o = I.newState(0); o.pawl = true; o.trains.main[0].lvl = 1; I.dirty(o);
  const evs = []; const off = I.on('overwind', e => evs.push(e.on));
  I.sim.setHold(o, true);
  I.sim.advance(o, 5, 100);
  ok(o.overwind.active === 0 && o.overwind.charge > 0 && o.overwind.charge < 0.1, 'charge fills slowly and Overwind needs a full charge');
  I.sim.setHold(o, false);
  I.sim.advance(o, B.OVERWIND.cd, Math.round(B.OVERWIND.cd / B.STEP));
  ok(o.overwind.charge === 1 && o.overwind.active === 0, 'charge reaches exactly 1');
  I.sim.setHold(o, true);
  I.sim.advance(o, B.OVERWIND.hold * 0.5, Math.round(B.OVERWIND.hold * 0.5 / B.STEP));
  ok(o.overwind.hold > 0 && o.overwind.active === 0, 'holding accumulates');
  I.sim.setHold(o, false); I.sim.advance(o, 0.1, 2);
  ok(o.overwind.hold === 0, 'releasing early resets the hold');
  I.sim.setHold(o, true);
  I.sim.advance(o, B.OVERWIND.hold + 0.2, Math.round((B.OVERWIND.hold + 0.2) / B.STEP));
  ok(o.overwind.active > 0 && o.overwind.charge === 0 && o.counts.overwinds === 1 && evs.join() === 'true', 'Overwind fires after holding');
  near(o.overwind.active, B.OVERWIND.dur - 0.2, 0.12, 'active timer starts at dur');
  near(I.sim.speed(o, 'main', 0).toNumber(), B.OVERWIND.mult, 1e-12, 'Overwind multiplies speed');
  o.workshop.twinbarrel = 1; I.dirty(o);
  near(I.sim.speed(o, 'main', 0).toNumber(), B.OVERWIND.mult * B.WORKSHOP.find(w => w.id === 'twinbarrel').eff[0][1](1, o), 1e-12, 'Twin Barrel strengthens it');
  o.workshop.twinbarrel = 0; I.dirty(o);
  const rev0 = o.trains.main[0].revs.toNumber(), left = o.overwind.active;
  I.sim.advance(o, 5, 100);
  near(o.trains.main[0].revs.toNumber() - rev0, 5 * B.OVERWIND.mult, 1e-9, 'revs while wound');
  I.sim.advance(o, left + 3, 1000);
  ok(o.overwind.active === 0 && evs.join() === 'true,false', 'Overwind ends and says so');
  near(I.sim.speed(o, 'main', 0).toNumber(), 1, 1e-12, 'speed back to normal');
  off();
  { const z = I.newState(0); I.sim.step(z, 0); I.sim.step(z, NaN); I.sim.step(z, -1); ok(z.time.played === 0 && z.res.ticks.isZero(), 'zero / NaN / negative dt is ignored'); }
  /* a step that straddles the end of Overwind is exact */
  const p = I.newState(0); p.pawl = true; p.overwind.active = 0.025; p.overwind.charge = 0;
  I.sim.step(p, 0.05);
  near(p.trains.main[0].revs.toNumber(), 0.025 * B.OVERWIND.mult + 0.025, 1e-12, 'step straddling the Overwind end is time-weighted');
  /* huge dt (offline) keeps timers sane */
  const h = I.newState(0); h.pawl = true; h.overwind.active = 20; h.overwind.charge = 0.5; I.sim.setHold(h, true);
  I.sim.advance(h, 28800, 1200);
  ok(h.overwind.charge >= 0 && h.overwind.charge <= 1 && h.overwind.active >= 0 && Number.isFinite(h.overwind.hold), 'Overwind timers clamp at dt = 24 s');
  ok(h.counts.overwinds >= 1, 'holding through a long advance still winds');
  assertSane(h, 'after 8 h advance');
  const nd = I.newState(0); nd.pawl = true; nd.dreams.active = 'd7'; nd.overwind.charge = 1; I.sim.setHold(nd, true); I.dirty(nd);
  I.sim.advance(nd, 10, 200);
  ok(nd.overwind.active === 0 && nd.counts.overwinds === 0, 'noOverwind disables it');
  const np = I.newState(0); np.overwind.charge = 1; I.sim.setHold(np, true);
  I.sim.advance(np, 10, 200);
  ok(np.overwind.active === 0 && np.overwind.charge === 1, 'no Overwind before the Pawl');
}

/* ====================================================================== */
section('Ticks cap');
{
  const s = I.newState(0);
  const cap = BN.pow10(B.CAP_E);
  I.sim.addRes(s, 'ticks', '1e300');
  I.sim.addRes(s, 'ticks', '1e309');
  ok(s.res.ticks.eq(cap) && s.tot.ticks.eq(cap), 'Ticks and all-time Ticks clamp at 10^CAP_E');
  ok(s.tot.ticksRewind.gt(cap) && s.tot.ticksOverhaul.gt(cap) && s.tot.ticksAwaken.gt(cap) && s.tot.ticksOverhaul.log10() > 308.9, 'per-tier totals keep counting past the cap (gains stay live)');
  near(s.stats.maxTicksE, B.CAP_E, 1e-9, 'maxTicksE');
  s.lucid = true;
  I.sim.addRes(s, 'ticks', '1e400');
  ok(s.res.ticks.gt('1e399') && s.tot.ticks.gt('1e399'), 'Lucid lifts the cap');
  {
    const keep = B.CAP_E; B.CAP_E = 50;
    const c = I.newState(0);
    I.sim.addRes(c, 'ticks', '1e60');
    ok(c.res.ticks.eq(BN.pow10(50)) && c.tot.ticks.eq(BN.pow10(50)) && c.tot.ticksAwaken.gt(BN.pow10(50)), 'cap follows B.CAP_E (50), not a hard-coded 308');
    I.sim.addRes(c, 'ticks', '1e45');
    ok(c.res.ticks.eq(BN.pow10(50)), 'stays at the lowered cap');
    B.CAP_E = 400;
    const d = I.newState(0); I.sim.addRes(d, 'ticks', '1e500');
    ok(d.res.ticks.eq(BN.pow10(400)), 'cap follows B.CAP_E (400)');
    B.CAP_E = keep;
  }
  const t = I.newState(0); t.pawl = true; t.trains.main[0].lvl = 25; t.res.ticks = cap; t.tot.ticks = cap; I.dirty(t);
  I.sim.advance(t, 50, 1000);
  ok(t.res.ticks.eq(cap) && t.tot.ticks.eq(cap), 'a running sim stays at the cap');
  I.sim.addRes(t, 'cogs', 5); I.sim.addRes(t, 'cogs', 7);
  ok(t.res.cogs.eq(12) && t.tot.cogs.eq(12), 'addRes cogs credits res and tot');
  I.sim.addRes(t, 'pulse', 3);
  ok(t.res.pulse.eq(3), 'addRes pulse');
  I.sim.addRes(t, 'nonsense', 3); I.sim.addRes(t, 'cogs', NaN); I.sim.addRes(t, 'cogs', -4);
  ok(t.res.cogs.eq(12), 'addRes ignores junk');
}

/* ====================================================================== */
section('I.econ.pct');
{
  function manual(s0, a, t) {
    const c = I.util.clone(s0);
    if (a.wound && !c.pawl) c.crank.momentum = 1;
    const before = I.sim.rate(c, t || 'main');
    const cost = I.costOf(s0, a);
    if (cost) c.res[cost.res] = c.res[cost.res].max(cost.amt);
    I.mute(() => I.act(c, a));
    const after = I.sim.rate(c, t || 'main');
    return after.div(before).toNumber() - 1;
  }
  const s = I.newState(0); s.pawl = true;
  s.trains.main[0].lvl = 12; s.trains.main[1].lvl = 6; s.trains.main[1].teeth = BN.from(30);
  s.trains.main[2].lvl = 1;
  rich(s, 'ticks', '1e12');
  const acts = [
    { k: 'gear', t: 'main', i: 0, n: 1 }, { k: 'gear', t: 'main', i: 0, n: 10 }, { k: 'gear', t: 'main', i: 0, n: 'max' },
    { k: 'gear', t: 'main', i: 1, n: 1 }, { k: 'gear', t: 'main', i: 2, n: 5 }, { k: 'gear', t: 'main', i: 3, n: 1 },
    { k: 'global', id: 'bell', n: 1 }, { k: 'global', id: 'oil', n: 3 }, { k: 'global', id: 'esc', n: 1 }
  ];
  acts.forEach(a => {
    const p = I.econ.pct(s, a), m = manual(s, a);
    near(p, m, 1e-9, 'pct matches manual before/after for ' + JSON.stringify(a));
  });
  ok(I.econ.pct(s, { k: 'gear', t: 'main', i: 0, n: 1 }) > 0, 'a Heart level raises Ticks/s');
  ok(I.econ.pct(s, { k: 'global', id: 'ratchet', n: 1 }) === 0, 'Ratchets give 0 instantly (deliberate)');
  ok(I.econ.pct(s, { k: 'gear', t: 'main', i: 7, n: 1 }) === 0, 'locked gear gives 0');
  ok(I.econ.pct(s, { k: 'nonsense' }) === 0, 'unknown action gives 0');
  /* actual before/after on the real state */
  const live = I.util.clone(s);
  const r0 = I.sim.rate(live, 'main').toNumber();
  I.act(live, { k: 'global', id: 'bell', n: 1 });
  near(I.econ.pct(s, { k: 'global', id: 'bell', n: 1 }), I.sim.rate(live, 'main').toNumber() / r0 - 1, 1e-9, 'pct equals the real rate change');
  /* unaffordable still shows the number */
  const poor = I.util.clone(s); poor.res.ticks = BN.ZERO; I.dirty(poor);
  const pp = I.econ.pct(poor, { k: 'gear', t: 'main', i: 0, n: 1 });
  near(pp, I.econ.pct(s, { k: 'gear', t: 'main', i: 0, n: 1 }), 1e-9, 'unaffordable button still reports pct');
  ok(!I.can(poor, { k: 'gear', t: 'main', i: 0, n: 1 }), '...while can() stays false');
  ok(poor.res.ticks.isZero(), 'pct never touches the real state');
  /* before the Pawl with the crank released */
  const pre = I.newState(0); rich(pre, 'ticks', 1e6);
  ok(I.sim.rate(pre, 'main').isZero(), 'rate is zero while not cranking');
  ok(I.econ.pct(pre, { k: 'gear', t: 'main', i: 0, n: 1 }) === 0, 'rate before is zero (crank released): pct is 0');
  ok(I.econ.pct(pre, { k: 'gear', t: 'main', i: 0, n: 1, wound: true }) > 0, 'wound:true judges it with the crank fully wound');
  I.sim.setHold(pre, true); I.sim.advance(pre, 2, 40); I.dirty(pre);
  const held = I.econ.pct(pre, { k: 'gear', t: 'main', i: 0, n: 1 });
  near(held, I.econ.pct(pre, { k: 'gear', t: 'main', i: 0, n: 1, wound: true }), 1e-9, 'while cranking pct equals the wound number');
  /* body train */
  const bd = I.newState(0); bd.built = 1; bd.trains.heart[0].lvl = 2; bd.trains.heart[1].lvl = 3; bd.trains.heart[0].teeth = BN.from(5); rich(bd, 'blueprints', 1e9);
  const ba = { k: 'gear', t: 'heart', i: 0, n: 1, res: true };
  const bp = I.econ.pct(bd, ba);
  ok(bp > 0, 'body train pct with {res:true}: ' + bp);
  near(bp, manual(bd, ba, 'heart'), 1e-9, 'body pct matches its own rate');
  ok(I.econ.pct(bd, { k: 'gear', t: 'heart', i: 0, n: 1 }) === 0, 'body gear without {res:true} is judged on Ticks/s: 0');
  /* caching */
  const cs = I.util.clone(s); I.dirty(cs);
  const c1 = I.econ.pct(cs, acts[0]);
  const cacheObj = cs._pc;
  ok(I.econ.pct(cs, acts[0]) === c1 && cs._pc === cacheObj && cacheObj.map['gear|main|0||1|0'] === c1, 'cached per revision / bucket / key');
  I.econ.pct(cs, { k: 'gear', t: 'main', i: 0, n: 10 });
  ok(Object.keys(cs._pc.map).length === 2 && cs._pc === cacheObj, 'resolved n is part of the key');
  cs.buyMode = 10; I.econ.pct(cs, { k: 'gear', t: 'main', i: 0 });
  ok(cs._pc.map['gear|main|0||10|0'] !== undefined, 'default n resolves from buyMode');
  I.dirty(cs); I.econ.pct(cs, acts[0]);
  ok(cs._pc !== cacheObj, 'dirty() invalidates the cache');
  const cb = cs._pc; cs.time.played += 0.3; I.econ.pct(cs, acts[0]);
  ok(cs._pc !== cb, 'a new 250 ms bucket invalidates the cache');
  /* Temper can be a net loss at the instant: reported honestly */
  const tp = I.newState(0); tp.pawl = true; tp.trains.main[0].lvl = B.BASE_CAP; rich(tp, 'ticks', 1);
  const tpv = I.econ.pct(tp, { k: 'temper', i: 0 });
  near(tpv, manual(tp, { k: 'temper', i: 0 }), 1e-9, 'Temper pct matches manual');
  ok(tpv < 0 && tpv > -1, 'Temper pct can be negative: ' + tpv);
  /* a ratio beyond Number range stays finite */
  const hug = I.newState(0); hug.pawl = true; hug.trains.main[0].lvl = 1; rich(hug, 'ticks', '1e200');
  ok(Number.isFinite(I.econ.pct(hug, { k: 'global', id: 'esc', n: 'max' })), 'huge ratios stay finite');
}

/* ====================================================================== */
section('scripted five-minute play');
{
  const s = I.newState(0);
  const seen = { pawl: 0, unlock: 0, buys: 0, temper: 0, heart: 0 };
  const offs = [I.on('pawl', () => seen.pawl++), I.on('gearUnlock', () => seen.unlock++), I.on('buy', () => seen.buys++),
                I.on('temper', () => seen.temper++), I.on('heartRev', e => { seen.heart++; if (!(Number.isFinite(e.n) && e.n >= 1 && e.payout.gt(0))) seen.bad = true; })];
  const samples = [];
  let prev = BN.ZERO, monotone = true;
  const total = 300, h = B.STEP, nsteps = Math.round(total / h);
  for (let k = 0; k < nsteps; k++) {
    const t = k * h;
    I.sim.setHold(s, !s.pawl);                                  // crank until the Pawl is bought
    if (t >= 5 && !s.pawl && I.can(s, { k: 'pawl' })) I.act(s, { k: 'pawl' });
    if (k % 5 === 0 && s.pawl) {                                // greedy: every 0.25 s buy what the best-looking button offers
      if (I.can(s, { k: 'temper', i: 0 })) I.act(s, { k: 'temper', i: 0 });
      for (let i = B.GEARS.length - 1; i >= 0; i--) if (I.can(s, { k: 'gear', t: 'main', i, n: 1 })) { I.act(s, { k: 'gear', t: 'main', i, n: 1 }); break; }
      ['bell', 'oil', 'ratchet', 'esc'].forEach(id => { if (s.globals[id] < 6 && I.can(s, { k: 'global', id, n: 1 })) I.act(s, { k: 'global', id, n: 1 }); });
    }
    I.sim.step(s, h);
    if (s.tot.ticks.lt(prev)) monotone = false;
    prev = s.tot.ticks;
    if (k % 600 === 0) { assertSane(s, 'play t=' + t.toFixed(0)); samples.push(s.tot.ticks.log10()); }
  }
  assertSane(s, 'end of play');
  ok(monotone, 'tot.ticks never decreases');
  ok(s.pawl && seen.pawl === 1, 'Pawl bought once');
  ok(s.tot.ticks.gt(1e3), 'earned Ticks: ' + s.tot.ticks);
  ok(samples.length >= 5 && samples[samples.length - 1] > samples[2], 'Ticks keep growing: log10 samples ' + samples.map(x => x.toFixed(1)).join(' '));
  ok(s.trains.main[0].lvl > 10 && s.trains.main[1].lvl > 0, 'gears were bought: ' + s.trains.main.map(g => g.lvl).join(','));
  ok(seen.buys > 20 && seen.unlock >= 1 && seen.heart > 100 && !seen.bad, `events flowed (${JSON.stringify(seen)})`);
  ok(Math.abs(s.time.played - total) < 1e-6, 'played clock = 300 s: ' + s.time.played);
  ok(s.stats.bestRateE > 0 && s.stats.maxTicksE > 0, 'stats updated');
  console.log('  five-minute play: ' + s.tot.ticks + ' Ticks, gear levels ' + s.trains.main.map(g => g.lvl).join('/'));
  offs.forEach(f => f());
}

/* ====================================================================== */
section('performance');
{
  const s = I.newState(0); s.pawl = true; s.built = 7; rich(s, 'ticks', '1e200'); rich(s, 'blueprints', '1e50');
  for (let i = 0; i < 8; i++) { I.act(s, { k: 'gear', t: 'main', i, n: 'max' }); }
  ['heart', 'lungs', 'larm', 'rarm', 'legs', 'head'].forEach(t => { for (let i = 0; i < s.trains[t].length; i++) I.act(s, { k: 'gear', t, i, n: 3 }); });
  I.act(s, { k: 'global', id: 'oil', n: 10 });
  s.res.ticks = BN.ZERO; s.tot.ticks = BN.ZERO;
  let t0 = process.hrtime.bigint();
  I.sim.advance(s, 3600 * 8, 1200);
  let ms = Number(process.hrtime.bigint() - t0) / 1e6;
  ok(ms < 1000, 'advance(8 h, 1200) took ' + ms.toFixed(1) + ' ms');
  assertSane(s, 'after 8 h advance of a built-out automaton');
  s.lucid = true;
  t0 = process.hrtime.bigint();
  for (let k = 0; k < 200000; k++) I.sim.step(s, 0.05);
  ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log('  200k full-automaton steps: ' + ms.toFixed(0) + ' ms (' + (ms * 1000 / 200000).toFixed(2) + ' us/step)');
  ok(ms < 20000, '200k steps in ' + ms.toFixed(0) + ' ms');
  assertSane(s, 'after 200k steps');
  t0 = process.hrtime.bigint();
  const ps = I.newState(0); ps.pawl = true; rich(ps, 'ticks', '1e12'); ps.trains.main[0].lvl = 12; ps.trains.main[1].lvl = 5;
  let sink = 0;
  for (let k = 0; k < 2000; k++) { I.dirty(ps); sink += I.econ.pct(ps, { k: 'gear', t: 'main', i: k % 3, n: 1 }); }
  ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log('  2000 uncached pct calls: ' + ms.toFixed(0) + ' ms (' + (ms * 1000 / 2000).toFixed(1) + ' us each)');
  ok(ms < 2000 && sink === sink, 'pct is cheap');
  /* BN micro-benchmark sanity */
  t0 = process.hrtime.bigint();
  let x = BN.from(1);
  for (let k = 0; k < 1e6; k++) x = x.mul(1.0000001).add(0.5);
  ms = Number(process.hrtime.bigint() - t0) / 1e6;
  ok(ms < 3000 && x.gt(1), '1M BN mul+add in ' + ms.toFixed(0) + ' ms');
}

section('BN.from repairs a fractional exponent from a crafted save');
{
  const x = BN.from({ m: 5, e: 2.5 });
  ok(x.e === Math.floor(x.e) && x.m >= 1 && x.m < 10, 'normalised: integer exponent, mantissa in [1,10)');
  ok(Math.abs(x.log10() - (Math.log10(5) + 2.5)) < 1e-12, 'value kept (log10 5e2.5)');
  ok(Number.isFinite(x.toNumber()) && x.add(1).gt(x), 'arithmetic works on it');
  ok(BN.from({ m: NaN, e: 3 }).isZero() && BN.from({ m: 2, e: NaN }).isZero(), 'non-finite parts -> ZERO');
}

/* ====================================================================== */
section('Star ranks: an endless Temper once the Heart is built');
{
  const star = (n, built) => {
    const s = I.newState(0); s.pawl = true; s.built = built === undefined ? 1 : built; rich(s, 'ticks', '1e300');
    const g = s.trains.main[0]; g.temper = B.MAX_TEMPER; g.star = n || 0; g.lvl = I.sim.cap(s, 0); I.dirty(s);
    return s;
  };
  const T = { k: 'temper', i: 0 };
  let s = I.newState(0);
  ok(s.trains.main.every(g => g.star === 0) && Object.keys(s.trains).every(t => s.trains[t].every(g => g.star === 0)), 'every gear starts at star 0');
  s = star(0, 0);
  let inf = I.info(s, T);
  ok(!I.can(s, T) && !I.act(s, T) && inf.locked === 'Build the Heart to temper beyond Star-Iron' && inf.max === false && inf.n === 0, 'locked before the Heart, and never "max"');
  ok(s.trains.main[0].star === 0 && s.counts.tempers === 0, 'a refused star Temper changes nothing');
  s = star(0);
  inf = I.info(s, T);
  ok(I.can(s, T) && inf.n === 1 && inf.locked === null && inf.max === false, 'with the Heart a Star-Iron gear at its cap can be Tempered again');
  const g = s.trains.main[0];
  g.teeth = BN.from(77); g.mult = BN.from(9);
  const tev = []; const off = I.on('temper', e => tev.push(JSON.stringify(e)));
  const cap0 = I.sim.cap(s, 0), gain0 = I.sim.gain(s, 'main', 0);
  ok(I.act(s, T), 'star rank 1');
  off();
  ok(tev.length === 1 && tev[0] === JSON.stringify({ i: 0, tier: B.MAX_TEMPER, star: 1 }), 'temper event carries { i, tier: MAX_TEMPER, star }: ' + tev[0]);
  ok(g.temper === B.MAX_TEMPER && g.star === 1 && g.lvl === B.TEMPER_DROP && s.counts.tempers === 1, 'metal stays Star-Iron, star +1, level drops to TEMPER_DROP');
  ok(g.teeth.eq(77) && g.mult.eq(9), 'teeth and mult are kept');
  ok(I.sim.cap(s, 0) === cap0 + B.TEMPER_CAP_ADD && cap0 === B.BASE_CAP + B.TEMPER_CAP_ADD * B.MAX_TEMPER, 'cap = BASE_CAP + TEMPER_CAP_ADD * (temper + star)');
  nearBN(I.sim.gain(s, 'main', 0), gain0.mul(B.STAR_GAIN), 1e-9, 'gain x STAR_GAIN');
  near(I.sim.gain(s, 'main', 0).toNumber(), B.GEARS[0].baseGain * Math.pow(B.TEMPER_GAIN, B.MAX_TEMPER) * B.STAR_GAIN, 1e-12, 'gain = baseGain * TEMPER_GAIN^temper * STAR_GAIN^star');
  nearBN(I.costOf(s, { k: 'gear', t: 'main', i: 0, n: 1 }).amt,
    B.GEARS[0].baseCost * Math.pow(B.GEARS[0].growth, B.TEMPER_DROP) * Math.pow(B.TEMPER_COST_MUL, B.MAX_TEMPER) * B.STAR_COST_MUL, 1e-9, 'level cost x STAR_COST_MUL per rank');
  ok(!I.can(s, T) && I.info(s, T).locked === 'Reach level ' + I.sim.cap(s, 0) && !I.info(s, T).max, 'not at the new cap yet');
  ok(I.act(s, { k: 'gear', t: 'main', i: 0, n: 'max' }) && g.lvl === I.sim.cap(s, 0), 'the new cap is reachable');
  ok(I.act(s, T) && g.star === 2 && I.sim.cap(s, 0) === cap0 + 2 * B.TEMPER_CAP_ADD, 'rank 2, endless');
  nearBN(I.sim.gain(s, 'main', 0), gain0.mul(Math.pow(B.STAR_GAIN, 2)), 1e-9, 'gain x STAR_GAIN^2');
  /* a high rank stays finite (BN, no Number overflow) */
  const hi = star(400); hi.trains.main[0].lvl = 5; I.dirty(hi);
  ok(Number.isFinite(I.sim.gain(hi, 'main', 0).log10()) && I.sim.gain(hi, 'main', 0).log10() > 400 * Math.log10(B.STAR_GAIN), 'rank 400: gain is a finite BN');
  ok(I.costOf(hi, { k: 'gear', t: 'main', i: 0, n: 1 }).amt.log10() > 400 * Math.log10(B.STAR_COST_MUL), 'rank 400: cost is a finite BN');
  assertSane(hi, 'rank 400');
  /* the multiplier actually grows STAR_GAIN times faster per revolution */
  const a0 = star(0), a1 = star(1);
  a0.trains.main[0].lvl = a1.trains.main[0].lvl = 20; I.dirty(a0); I.dirty(a1);
  I.sim.step(a0, 1); I.sim.step(a1, 1);
  const q = B.MULT_POW;
  near(a1.trains.main[0].mult.pow(q).sub(1).toNumber() / a0.trains.main[0].mult.pow(q).sub(1).toNumber(), B.STAR_GAIN, 1e-6, 'a star rank multiplies the per-revolution gain in the engine');
  /* clone keeps it; the preview works and reports a (negative) Ticks/s */
  const cl = I.util.clone(s);
  ok(cl.trains.main[0].star === s.trains.main[0].star, 'clone keeps star');
  ok(I.econ.pct(star(0), T) < 0 && I.econ.effect(star(0), T).unit === 'Ticks/s' && I.econ.effect(star(0), T).pct < 0, 'star Temper previews a negative Ticks/s');
  /* a non-Star-Iron gear is unaffected: an ordinary Temper still adds a metal tier, not a star */
  const m = I.newState(0); m.pawl = true; rich(m, 'ticks', '1e300'); m.trains.main[0].lvl = I.sim.cap(m, 0); I.dirty(m);
  I.act(m, T);
  ok(m.trains.main[0].temper === 1 && m.trains.main[0].star === 0, 'below Star-Iron a Temper is still a metal tier');
  /* M.tempDrop, if a mod ever defines it, is honoured */
  B.MODS.tempDrop = ['max', 0]; B.JOURNEYS[0].rules.push(['tempDrop', 12]);
  const td = star(0); td.journeys.active = 'j1'; I.dirty(td);
  ok(I.act(td, T) && td.trains.main[0].lvl === 12, 'M.tempDrop replaces TEMPER_DROP for a star rank');
  delete B.MODS.tempDrop; B.JOURNEYS[0].rules.pop();
}

section('Bell Cam octaves');
{
  const payoutAt = (lvl, bellMod) => {
    const s = I.newState(0); s.pawl = true; s.globals.bell = lvl;
    if (bellMod) { s.journeys.done.j1 = true; }
    I.dirty(s);
    return I.sim.payout(s, 'main');
  };
  const base = I.sim.payout((() => { const s = I.newState(0); s.pawl = true; return s; })(), 'main');
  const O = B.BELL_OCTAVE, per = B.GLOBALS.bell.per;
  const want = (L, m) => 1 + L * per * (m || 1) * Math.pow(2, Math.floor(L / O));
  [O - 1, O, O + 1, 2 * O, 2 * O - 1, 3 * O].forEach(L => nearBN(payoutAt(L), base.mul(want(L)), 1e-9, `Bell level ${L}: 1 + level*per*2^floor(level/${O})`));
  ok(payoutAt(O).div(base).toNumber() > payoutAt(O - 1).div(base).toNumber() * 1.9, 'crossing the octave roughly doubles the Bell term');
  nearBN(payoutAt(O, true), base.mul(want(O, 10)), 1e-9, 'M.bell (the Silent Road) multiplies inside the term, octave included');
  ok(/octave/.test(B.GLOBALS.bell.desc) && B.GLOBALS.bell.desc.indexOf(String(O)) >= 0, 'the Bell Cam desc names the octave rule');
  const huge = I.newState(0); huge.pawl = true; huge.globals.bell = 1e6; I.dirty(huge);
  ok(Number.isFinite(I.sim.payout(huge, 'main').log10()), 'a huge Bell level keeps the payout a finite BN');
}

section('Grip, Reach and Miles keep mattering (derived effects)');
{
  const withParts = (n, res, v) => { const s = I.newState(0); s.built = n; s.res[res] = BN.from(v); I.dirty(s); return s; };
  const l1p = v => Math.log10(1 + v);
  [0, 9, 99, 1e3, 1e6, 1e15].forEach(v => {
    nearBN(I.mods(withParts(3, 'grip', v)).teeth, Math.pow(1 + l1p(v), B.GRIP_TEETH_POW), 1e-9, `Grip ${v}: cascade teeth x (1+log10(1+Grip))^GRIP_TEETH_POW`);
    nearBN(I.mods(withParts(4, 'reach', v)).blueprints, Math.pow(1 + l1p(v), B.REACH_BP_POW), 1e-9, `Reach ${v}: Blueprints x (1+log10(1+Reach))^REACH_BP_POW`);
    nearBN(I.mods(withParts(5, 'miles', v)).speed, Math.pow(1 + l1p(v), B.MILES_SPEED_POW), 1e-9, `Miles ${v}: gear speed x (1+log10(1+Miles))^MILES_SPEED_POW`);
  });
  ok(I.mods(withParts(2, 'grip', 1e9)).teeth.eq(1), 'no Left Arm: no teeth bonus');
  ok(I.mods(withParts(3, 'reach', 1e9)).blueprints.eq(1), 'no Right Arm: no Blueprint bonus');
  ok(I.mods(withParts(4, 'miles', 1e9)).speed.eq(1), 'no Legs: no momentum');
  ok(B.GRIP_TEETH_POW === 1 && B.REACH_BP_POW === 1 && B.MILES_SPEED_POW === 1.5, 'tuned exponents 1 / 1 / 1.5 (PACING.md 2026-12-04)');
  /* Grip really bites more teeth in the engine */
  const a = I.newState(0), b = I.newState(0);
  [a, b].forEach(s => { s.pawl = true; s.built = 3; s.trains.main[0].lvl = 5; s.trains.main[1].lvl = 5; });
  b.res.grip = BN.from(1e6); I.dirty(a); I.dirty(b);
  I.sim.step(a, 1); I.sim.step(b, 1);
  near(b.trains.main[0].teeth.div(a.trains.main[0].teeth).toNumber(), Math.pow(1 + 6, B.GRIP_TEETH_POW), 1e-3, 'cascade teeth gained scale with Grip');
}

section('I.econ.effect: previews that tell the truth');
{
  const mk = () => { const s = I.newState(0); s.pawl = true; s.trains.main[0].lvl = 5; s.trains.main[1].lvl = 3; rich(s, 'ticks', '1e9'); return s; };
  let s = mk(), e;
  ok(typeof I.econ.effect === 'function', 'I.econ.effect exists');
  e = I.econ.effect(s, { k: 'gear', t: 'main', i: 0, n: 1 });
  ok(e.unit === 'Ticks/s' && Math.abs(e.pct - I.econ.pct(s, { k: 'gear', t: 'main', i: 0, n: 1 })) < 1e-12 && e.pct > 0, 'a gear: Ticks/s, the same number as pct');
  e = I.econ.effect(s, { k: 'global', id: 'oil', n: 1 });
  ok(e.unit === 'Ticks/s' && e.pct > 0.1, 'Oil: Ticks/s');
  e = I.econ.effect(s, { k: 'global', id: 'ratchet', n: 1 });
  ok(e.unit === 'multiplier gain' && Math.abs(e.pct - (B.GLOBALS.ratchet.per - 1)) < 1e-9, 'Ratchet: +25% multiplier gain, not "+0% Ticks/s" (' + JSON.stringify(e) + ')');
  ok(I.econ.pct(s, { k: 'global', id: 'ratchet', n: 1 }) === 0, 'and pct still reads 0');
  e = I.econ.effect(s, { k: 'global', id: 'bell', n: 1 });
  ok(e.unit === 'Ticks/s' && e.pct > 0, 'Bell Cam: Ticks/s');
  /* an unaffordable preview ends where you are now */
  const poor = mk(); poor.res.ticks = BN.ZERO; I.dirty(poor);
  e = I.econ.effect(poor, { k: 'global', id: 'ratchet', n: 1 });
  ok(e.unit === 'multiplier gain' && e.pct > 0.24, 'unaffordable: still previewed');
  /* Temper keeps reporting its (negative) Ticks/s */
  const t = mk(); t.trains.main[0].lvl = B.BASE_CAP; I.dirty(t);
  e = I.econ.effect(t, { k: 'temper', i: 0 });
  ok(e.unit === 'Ticks/s' && e.pct < 0 && e.pct === I.econ.pct(t, { k: 'temper', i: 0 }), 'Temper: negative Ticks/s (' + JSON.stringify(e) + ')');
  /* the Pawl turns a stopped Heart */
  const p0 = I.newState(0); rich(p0, "ticks", 1e3);
  e = I.econ.effect(p0, { k: 'pawl' });
  ok(e.unit === 'Ticks/s' && e.pct === Infinity, 'Pawl on a stopped Heart: Infinity Ticks/s');
  /* with a stopped Heart nothing moves Ticks/s: the first thing that does is reported */
  const stopped = I.newState(0); rich(stopped, 'ticks', 1e9);
  e = I.econ.effect(stopped, { k: 'global', id: 'ratchet', n: 1 });
  ok(e.unit === 'multiplier gain', 'stopped Heart: Ratchet still says what it does');
  e = I.econ.effect(stopped, { k: 'gear', t: 'main', i: 0, n: 1 });
  ok(e.pct === 0 && e.unit === 'Ticks/s', 'stopped Heart: a gear changes nothing -> { 0, Ticks/s }');
  /* a body-train gear reports that train's own rate, as pct does */
  const b = mk(); b.built = 1; b.trains.heart[0].lvl = 1; rich(b, 'blueprints', 1e9);
  e = I.econ.effect(b, { k: 'gear', t: 'heart', i: 0, n: 1, res: true });
  ok(e.unit === 'Pulse/s' && e.pct > 0.9 && Math.abs(e.pct - I.econ.pct(b, { k: 'gear', t: 'heart', i: 0, n: 1, res: true })) < 1e-12, 'train gear: Pulse/s (' + JSON.stringify(e) + ')');
  e = I.econ.effect(b, { k: 'gear', t: 'main', i: 0, n: 1 });
  ok(e.unit === 'Ticks/s', 'without res the main rate is measured');
  /* a refused action is { 0, Ticks/s } */
  e = I.econ.effect(mk(), { k: 'global', id: 'nope', n: 1 });
  ok(e.pct === 0 && e.unit === 'Ticks/s', 'unknown action: { 0, Ticks/s }');
  /* cached like pct: the same object until the state changes */
  const c = mk();
  const e1 = I.econ.effect(c, { k: 'global', id: 'oil', n: 1 });
  ok(I.econ.effect(c, { k: 'global', id: 'oil', n: 1 }) === e1, 'cached within a revision and time bucket');
  I.dirty(c);
  ok(I.econ.effect(c, { k: 'global', id: 'oil', n: 1 }) !== e1, 'I.dirty invalidates it');
  /* the live state is untouched */
  ok(c.globals.oil === 0, 'previews never change the real state');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
