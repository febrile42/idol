#!/usr/bin/env node
/* idol — save test: serialise/parse, merge, sanitising, backup fallback, export/import, offline.
   Requires src 00, 02, 03, 04, 10. Exits non-zero on any failure. */
'use strict';
const path = require('path');
const src = n => path.join(__dirname, '..', 'src', n);

/* fake localStorage, installed before the save module is used */
function makeStore() {
  const m = new Map();
  return {
    m, fail: false,
    getItem(k) { return m.has(k) ? m.get(k) : null; },
    setItem(k, v) { if (this.fail) throw new Error('QuotaExceededError'); m.set(k, String(v)); },
    removeItem(k) { m.delete(k); }
  };
}
globalThis.localStorage = makeStore();

['00-bignum.js', '02-balance.js', '03-state.js', '04-sim.js', '10-save.js'].forEach(f => require(src(f)));
const I = globalThis.IDOL;
const BN = I.BN, B = I.BAL;

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) { passed++; return; } failed++; console.error('FAIL: ' + msg); }
function eq(a, b, msg) { ok(a === b, `${msg} (got ${a}, want ${b})`); }
function section(n) { console.log('- ' + n); }
function throws(fn, re, msg) {
  try { fn(); } catch (e) { ok(re.test(e.message), `${msg}: message "${e.message}"`); return; }
  ok(false, msg + ': did not throw');
}
/* deep structural comparison; BN compared by value */
function same(a, b, where, errs) {
  if (BN.isBN(a) || BN.isBN(b)) { if (!(BN.isBN(a) && BN.isBN(b) && a.m === b.m && a.e === b.e)) errs.push(where + ': ' + a + ' vs ' + b); return; }
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') { if (a !== b) errs.push(where + ': ' + a + ' vs ' + b); return; }
  const ka = Object.keys(a).filter(k => k[0] !== '_'), kb = Object.keys(b).filter(k => k[0] !== '_');
  if (ka.length !== kb.length) errs.push(where + ': keys ' + ka + ' vs ' + kb);
  ka.forEach(k => same(a[k], b[k], where + '.' + k, errs));
}
function assertSame(a, b, msg) { const errs = []; same(a, b, '', errs); ok(errs.length === 0, msg + (errs.length ? ' -> ' + errs.slice(0, 4).join('; ') : '')); }

const T0 = 1700000000000;

/* a believable mid-game state, with values far above 1e308 */
function midGame() {
  const s = I.newState(T0);
  s.pawl = true;
  s.res.ticks = BN.from('3.21e250'); s.res.cogs = BN.from('4.5e320'); s.res.blueprints = BN.from('12345');
  s.res.pulse = BN.from('7.7e77'); s.res.steam = BN.from(333);
  s.tot.ticks = BN.from('9.9e999'); s.tot.cogs = BN.from('1e500'); s.tot.sparks = BN.from('2e5000');
  s.stats.heartRevs = BN.from('1.5e12');
  s.lucid = true;                                         // lets Ticks exceed the cap
  s.res.ticks = BN.from('2.5e400'); s.tot.ticksRewind = BN.from('1e401');
  const g = s.trains.main;
  g[0].lvl = 25; g[0].temper = 2; g[0].teeth = BN.from('1.234e612'); g[0].mult = BN.from('5.5e900'); g[0].revs = BN.from('7e31'); g[0].phase = 0.4375;
  g[1].lvl = 12; g[2].lvl = 3;
  s.trains.heart[0].lvl = 6; s.trains.legs[1].lvl = 2;
  s.globals = { bell: 8, ratchet: 3, oil: 5, esc: 2 };
  s.workshop = { mainspring: 14, hand: 1, jewels: 3 };
  s.autoOwn.gears[0] = true; s.autoOwn.gears[3] = true; s.autoOwn.globals.oil = true;
  s.auto.gearOn[2] = false; s.auto.globalOn.esc = false;
  s.built = 5; s.chambers = [2, 1, 0, 0]; s.warp = { on: true, factor: 4, best: 3 };
  s.dreams.aw = 2; s.auto.warp.on = false; s.auto.overhaul = { on: true, mode: 'goal', value: 2 };
  s.stats.bpBestPart = 7.25; s.stats.awBestE = 261.5; s.stats.bpSpentPart = BN.from('9e4'); s.stats.ohLog = [[100, 3.5], [220.5, 4.25]]; s.stats.ohRuns = [120, 95.5, 300];
  s.mind = { m1: true, m2: true };
  s.journeys.done = { j1: true, j2: true }; s.journeys.active = 'j3';
  s.creatures = { moth: true };
  s.counts = { rewinds: 30, overhauls: 4, awakens: 1, golden: 9, overwinds: 17, tempers: 6 };
  s.auto.rewind = { on: true, mode: 'time', value: 90 };
  s.buyMode = 'max';
  s.buffs = [{ id: 'frenzy', t: 12.5 }];
  s.stats.graph = [[0, 0], [5, 1.5], [10, 3.25]];
  s.stats.bestRateE = 612.5; s.stats.maxTicksE = 400.2;
  s.settings = { sound: false, volume: 0.35, haptics: false, notation: 'eng', reducedMotion: true, skipBuilds: true };
  s.seen = { tutorial: true, tab2: true };
  s.time.played = 98765.5; s.time.lastSeen = T0 + 5000;
  s._m = { junk: 1 }; s._rev = 99; s._dm = true;          // caches must never be saved
  return s;
}

/* ---------------------------------------------------------------- */
section('round trip of a mid-game state');
{
  const s = midGame();
  const str = I.save.serialize(s);
  ok(typeof str === 'string' && str.indexOf('"_') < 0, 'no underscore keys in the serialised string');
  const r = I.save.parse(str);
  ok(!('_m' in r) && !('_rev' in r), 'revived state has no runtime caches');
  assertSame(r, s, 'round trip is lossless');
  ok(BN.isBN(r.tot.sparks) && r.tot.sparks.e === 5000, 'value above 1e308 survives as BN (e5000)');
  ok(BN.isBN(r.trains.main[0].teeth) && r.trains.main[0].teeth.e === 612, 'gear teeth revived as BN');
  ok(BN.isBN(r.stats.heartRevs), 'stats.heartRevs revived as BN');
  eq(r.trains.main.length, B.GEARS.length, 'main train length');
  eq(r.trains.head.length, B.TRAINS.head.length, 'head train length');
  eq(r.buyMode, 'max', 'buyMode max survives');
  eq(r.journeys.active, 'j3', 'active journey survives');
  eq(r.golden.life, 0, 'golden life is zeroed on load');
  eq(r.crank.held, false, 'crank is released on load');
  /* parse(serialize(parse(x))) is a fixed point */
  eq(I.save.serialize(I.save.parse(I.save.serialize(r))), I.save.serialize(r), 'serialisation is a fixed point');
  /* the live state must be untouched by serialising it */
  ok(s._m && s._m.junk === 1, 'serialize does not strip the live state');
}

section('merge: old and partial saves');
{
  const s = midGame();
  const o = JSON.parse(I.save.serialize(s));
  delete o.settings; delete o.golden; delete o.stats; delete o.auto; delete o.counts.overwinds;
  delete o.trains.legs; o.trains.main = o.trains.main.slice(0, 3);          // an old save with only 3 gears
  delete o.res.thought; delete o.tot.steam; delete o.trains.heart[0].temper;
  const r = I.save.parse(JSON.stringify(o));
  const fresh = I.newState(0);
  assertSame(r.settings, fresh.settings, 'missing settings come from the template');
  eq(r.counts.overwinds, 0, 'missing count defaults to 0');
  eq(r.counts.rewinds, 30, 'present count kept');
  eq(r.trains.main.length, B.GEARS.length, 'short gear array is padded back to full length');
  eq(r.trains.main[0].lvl, 25, 'present gear data kept');
  eq(r.trains.main[5].lvl, 0, 'padded gear is a fresh gear');
  ok(BN.isBN(r.trains.main[5].mult) && r.trains.main[5].mult.eq(1), 'padded gear mult is BN one');
  eq(r.trains.legs.length, B.TRAINS.legs.length, 'missing train recreated');
  ok(BN.isBN(r.res.thought) && r.res.thought.isZero(), 'missing resource is BN zero');
  eq(r.trains.heart[0].temper, 0, 'missing gear field defaulted');
  eq(r.stats.graph.length, 0, 'missing stats defaulted');
  const sparse = I.save.parse('{"v":1,"res":{"ticks":"1:3"}}');
  ok(sparse.res.ticks.eq(1000), 'minimal save still parses');
  assertSame(sparse.trains, fresh.trains, 'minimal save gets fresh trains');
  /* unknown top-level keys do not leak in */
  const x = I.save.parse('{"v":1,"bogus":{"a":1}}');
  ok(!('bogus' in x), 'unknown keys are dropped');
}

section('sanitising bad values');
{
  const bad = {
    v: 1,
    time: { played: -5, rewind: 'x', created: -1 },
    res: { ticks: 'garbage', cogs: -50, blueprints: null, sparks: { m: NaN, e: 3 }, pulse: 12 },
    tot: { ticks: 'NaN' },
    trains: { main: [{ lvl: -3, temper: 99, phase: 7.25, mult: 'junk', teeth: -4 }, { lvl: 'x' }, { lvl: 2.9 }], heart: 'oops' },
    globals: { bell: -1, ratchet: NaN, oil: 3.7, esc: 'a' },
    crank: { held: true, momentum: 5 },
    overwind: { charge: -2, hold: 9, active: -1 },
    workshop: { mainspring: 3, nonsense: 9, hand: 5, jewels: -2, finecut: 'x' },
    mind: { m1: true, m99: true }, creatures: { moth: true, dragon: true },
    journeys: { done: { j1: true, jx: true }, active: 'nope' }, dreams: { done: { d1: true, dz: true }, active: 'd2' },
    built: 99, chambers: [1, -2, 'x'],
    warp: { on: true, factor: 77 },
    buyMode: 7, golden: { next: -9, life: 5 },
    buffs: [{ id: 'frenzy', t: 3 }, { id: 'ghost', t: 3 }, { id: 'windfall', t: 5 }, { id: 'surge', t: -1 }, 'x'],
    stats: { graph: [[1, 2], 'x', [NaN, 1], [3, 4]], bestRateE: -3 },
    settings: { volume: 9, notation: 'roman', sound: 'yes', haptics: false },
    auto: { rewind: { on: true, mode: 'sometimes', value: -4 } },
    counts: { rewinds: -7, golden: 2.6 },
    seen: { a: true, b: { x: 1 }, c: 'step3' },
    dev: { speed: 1e9 }
  };
  const r = I.save.parse(JSON.stringify(bad));
  ok(r.time.played === 0 && r.time.rewind === 0 && r.time.created === 0, 'bad time values reset');
  ok(r.res.ticks.isZero() && r.res.cogs.isZero() && r.res.blueprints.isZero() && r.res.sparks.isZero(), 'garbage/negative BN become zero');
  ok(r.res.pulse.eq(12), 'plain numbers revive to BN');
  ok(r.tot.ticks.isZero(), 'NaN string is zero');
  eq(r.trains.main[0].lvl, 1, 'Heart level floors at 1');
  eq(r.trains.main[0].temper, B.MAX_TEMPER, 'temper clamped');
  eq(r.trains.main[0].phase, 0.25, 'phase wrapped into 0..1');
  ok(r.trains.main[0].mult.eq(1) && r.trains.main[0].teeth.isZero(), 'bad mult/teeth repaired');
  eq(r.trains.main[1].lvl, 0, 'non-numeric level is 0');
  eq(r.trains.main[2].lvl, 2, 'fractional level floored');
  eq(r.trains.heart.length, B.TRAINS.heart.length, 'non-array train replaced');
  eq(r.globals.bell, 0, 'negative global level'); eq(r.globals.ratchet, 0, 'NaN global level');
  eq(r.globals.oil, 3, 'fractional global floored'); eq(r.globals.esc, 0, 'string global');
  ok(r.crank.held === false && r.crank.momentum === 1, 'crank sanitised');
  ok(r.overwind.charge === 0 && r.overwind.hold === 0 && r.overwind.active === 0, 'overwind sanitised');
  ok(r.workshop.mainspring === 3 && r.workshop.hand === 1 && !('nonsense' in r.workshop) && !('jewels' in r.workshop) && !('finecut' in r.workshop), 'workshop: unknown dropped, levels clamped to max, zeros removed');
  ok(r.mind.m1 === true && !('m99' in r.mind), 'unknown mind id dropped');
  ok(r.creatures.moth === true && !('dragon' in r.creatures), 'unknown creature dropped');
  ok(r.journeys.done.j1 && !('jx' in r.journeys.done) && r.journeys.active === null, 'journeys sanitised');
  ok(r.dreams.done.d1 && !('dz' in r.dreams.done) && r.dreams.active === 'd2', 'dreams sanitised');
  eq(r.built, B.PARTS.length, 'built clamped');
  eq(r.chambers.length, 4, 'chambers keep length'); eq(r.chambers[1], 0, 'negative chamber'); eq(r.chambers[0], 1, 'good chamber kept');
  eq(r.warp.factor, B.WARP_MAX, 'warp factor clamped');
  eq(r.buyMode, 1, 'bad buyMode'); ok(r.golden.next >= 0 && r.golden.life === 0, 'golden sanitised');
  eq(r.buffs.length, 1, 'only valid timed buffs survive'); eq(r.buffs[0].id, 'frenzy', 'right buff survives');
  eq(r.stats.graph.length, 2, 'bad graph points dropped'); eq(r.stats.bestRateE, 0, 'negative bestRateE');
  eq(r.settings.volume, 1, 'volume clamped'); eq(r.settings.notation, 'suffix', 'notation enum'); eq(r.settings.sound, true, 'bad bool -> default'); eq(r.settings.haptics, false, 'good bool kept');
  eq(r.auto.rewind.mode, 'gain', 'auto mode enum'); eq(r.auto.rewind.value, 2, 'auto value default'); eq(r.auto.rewind.on, true, 'auto on kept');
  eq(r.counts.rewinds, 0, 'negative count'); eq(r.counts.golden, 2, 'fractional count floored');
  ok(r.seen.a === true && r.seen.c === 'step3' && !('b' in r.seen), 'seen flags filtered');
  eq(r.dev.speed, 1000, 'dev speed clamped');
  /* Ticks above the cap are clamped unless Lucid */
  const over = JSON.parse(I.save.serialize(I.newState(0)));
  over.res.ticks = '1:900'; over.tot.ticks = '1:900'; over.tot.ticksRewind = '1:900';
  let c = I.save.parse(JSON.stringify(over));
  ok(c.res.ticks.log10() < 308.26 && c.tot.ticks.log10() < 308.26, 'ticks clamp to the cap when not lucid');
  ok(c.tot.ticksRewind.log10() > 899, 'per-tier Tick totals keep counting past the cap (they are not clamped on load)');
  over.lucid = true;
  c = I.save.parse(JSON.stringify(over));
  eq(c.res.ticks.e, 900, 'ticks above the cap kept when lucid');
  /* parse failures */
  throws(() => I.save.parse('not json'), /damaged/, 'junk json');
  throws(() => I.save.parse(''), /empty/, 'empty string');
  throws(() => I.save.parse('[1,2]'), /not a saved/, 'array is not a save');
  throws(() => I.save.parse('null'), /not a saved/, 'null is not a save');
}

section('store, rotation, and backup fallback');
{
  const ls = makeStore(); globalThis.localStorage = ls;
  const s = midGame();
  let saved = 0; const off = I.on('saved', () => saved++);
  ok(I.save.store(s, T0 + 10000) === true, 'store succeeds');
  eq(saved, 1, 'saved event emitted');
  ok(ls.m.has('idol.save.v1') && !ls.m.has('idol.save.bak'), 'first store writes only the main slot');
  eq(s.time.lastSave, T0 + 10000, 'lastSave stamped'); eq(s.time.lastSeen, T0 + 10000, 'lastSeen stamped');
  const first = ls.m.get('idol.save.v1');
  s.res.pulse = BN.from('8e8');
  I.save.store(s, T0 + 20000);
  eq(ls.m.get('idol.save.bak'), first, 'previous value rotated into the backup');
  const second = ls.m.get('idol.save.v1');
  ok(second !== first, 'main slot holds the new save');
  I.save.store(s, T0 + 20000);                                 // identical write: backup must not become a copy of main
  eq(ls.m.get('idol.save.bak'), first, 'identical re-store leaves the backup alone');
  /* corrupt main */
  ls.m.set('idol.save.v1', '{"v":1,"res":{"ticks":"1:3');       // truncated
  let r = I.save.load(T0 + 30000);
  ok(r && r.res.pulse.eq(BN.from('7.7e77')) && r.res.cogs.e === 320, 'corrupt main falls back to the backup');
  eq(I.save.lastLoad, 'backup', 'lastLoad reports backup');
  /* a corrupt main must not overwrite the good backup on the next store */
  I.save.store(r, T0 + 40000);
  ok(validJson(ls.m.get('idol.save.bak')), 'backup is still valid after storing over a corrupt main');
  r = I.save.load(T0 + 50000);
  eq(I.save.lastLoad, 'main', 'healthy main loads from main');
  /* both corrupt */
  ls.m.set('idol.save.v1', 'garbage'); ls.m.set('idol.save.bak', '<<<');
  eq(I.save.load(T0), null, 'both slots corrupt -> null');
  /* nothing at all */
  I.save.wipe();
  ok(!ls.m.has('idol.save.v1') && !ls.m.has('idol.save.bak'), 'wipe clears both slots');
  eq(I.save.load(T0), null, 'empty storage -> null');
  /* quota / private mode */
  ls.fail = true;
  eq(I.save.store(s, T0), false, 'quota error is swallowed and reported');
  ls.getItem = () => { throw new Error('SecurityError'); };
  eq(I.save.load(T0), null, 'throwing getItem -> null');
  globalThis.localStorage = undefined;
  eq(I.save.load(T0), null, 'no localStorage -> null');
  eq(I.save.store(s, T0), false, 'no localStorage -> store false');
  ok(I.save.wipe() === true, 'wipe without storage does not throw');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('denied'); } });
  eq(I.save.load(T0), null, 'throwing localStorage getter -> null');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: makeStore() });
  off();
}
function validJson(x) { try { return !!JSON.parse(x); } catch (e) { return false; } }

section('export / import');
{
  const s = midGame();
  const code = I.save.exportString(s);
  ok(code.indexOf('IDOL1:') === 0, 'prefix');
  ok(/^IDOL1:[A-Za-z0-9_-]+\.[0-9a-f]{8}$/.test(code), 'code is one copy-paste-safe token');
  const r = I.save.importString(code);
  assertSame(r, I.save.parse(I.save.serialize(s)), 'import round trip');
  ok(BN.isBN(r.tot.sparks) && r.tot.sparks.e === 5000, 'big values survive export');
  /* forgiving about transport damage that is not corruption */
  assertSame(I.save.importString('  \n' + code.slice(0, 40) + '\n' + code.slice(40) + ' \r\n'), r, 'whitespace and line wraps tolerated');
  assertSame(I.save.importString('"' + code + '"'), r, 'surrounding quotes tolerated');
  /* unicode safety */
  const u = I.newState(T0); u.seen = { 'café ☃ 🔧': true, plain: 'naïve 世界' };
  const ur = I.save.importString(I.save.exportString(u));
  eq(ur.seen.plain, 'naïve 世界', 'non-ASCII string values survive'); ok(ur.seen['café ☃ 🔧'] === true, 'non-ASCII keys (with an astral char) survive');
  /* tampering */
  const mid = code.length >> 1;
  const flip = code.slice(0, mid) + (code[mid] === 'A' ? 'B' : 'A') + code.slice(mid + 1);
  throws(() => I.save.importString(flip), /checksum|damaged/, 'flipped character');
  throws(() => I.save.importString(code.slice(0, -12)), /checksum|incomplete|damaged/, 'truncated');
  throws(() => I.save.importString(code.replace(/\.[0-9a-f]{8}$/, '.00000000')), /checksum/, 'wrong checksum');
  throws(() => I.save.importString(code.replace(/\.[0-9a-f]{8}$/, '')), /incomplete/, 'missing checksum');
  throws(() => I.save.importString('IDOL2:' + code.slice(6)), /Clockwork Idol save code/, 'wrong prefix');
  throws(() => I.save.importString('hello world'), /Clockwork Idol save code/, 'junk');
  throws(() => I.save.importString(''), /Paste/, 'empty');
  throws(() => I.save.importString(null), /Paste/, 'null');
  throws(() => I.save.importString(JSON.stringify(s)), /Clockwork Idol save code/, 'raw JSON rejected');
  /* a validly-checksummed payload that is not a save */
  const junkPayload = Buffer.from('this is not json').toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  throws(() => I.save.importString('IDOL1:' + junkPayload + '.' + checksumOf(junkPayload)), /damaged|not a saved/, 'valid checksum, junk payload');
  /* base64 agrees with Node's for every tail length */
  [0, 1, 2, 3, 4, 5, 6, 7].forEach(n => {
    const o = I.newState(0); o.seen = { k: 'x'.repeat(n) };
    const enc = I.save.exportString(o).slice(6).split('.')[0];
    const json = I.save.serialize(o);
    eq(enc, Buffer.from(json, 'utf8').toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'), 'base64 matches Buffer for tail ' + n);
  });
}
function checksumOf(payload) {
  let h = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) { h ^= payload.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return ('00000000' + h.toString(16)).slice(-8);
}

section('offline catch-up');
{
  /* a state that earns: Heart + second gear, Pawl, a hand-crank-free run */
  function runner() {
    const s = I.newState(T0);
    s.pawl = true;
    s.trains.main[0].lvl = 10; s.trains.main[1].lvl = 5;
    s.res.ticks = BN.from(1000);
    s.time.lastSeen = T0;
    return s;
  }
  let s = runner();
  eq(I.save.offline(s, T0 + 5000), null, 'under 10 s away -> null');
  eq(s.time.lastSeen, T0 + 5000, 'lastSeen still updated on a short gap');

  s = runner();
  const t0 = s.res.ticks, played0 = s.time.played;
  const sum = I.save.offline(s, T0 + 3 * 3600 * 1000);
  ok(sum && sum.secs === 3 * 3600 && sum.capped === false, 'three hours reported, not capped');
  ok(s.time.played - played0 > 3 * 3600 - 1 && s.time.played - played0 < 3 * 3600 + 1, 'played advanced by three hours');
  ok(s.res.ticks.gt(t0) && sum.gained.ticks.gt(0), 'ticks grew and the gain is reported');
  ok(BN.isBN(sum.before.ticks) && sum.before.ticks.eq(1000), 'before snapshot holds the old Ticks');
  ok(BN.isBN(sum.gained.cogs) && sum.gained.cogs.isZero(), 'untouched resources report a zero gain');
  ok(s.tot.ticks.sub(sum.gained.ticks).lte(1) , 'gained ticks equals tot.ticks growth');
  ok(!('_offline' in s), '_offline cleared after the run');
  eq(s.time.lastSeen, T0 + 3 * 3600 * 1000, 'lastSeen updated');
  eq(sum.rewinds, 0, 'no rewinds reported'); eq(sum.overhauls, 0, 'no overhauls reported');
  ok(Object.keys(sum.before).length === 10 && Object.keys(sum.gained).length === 10, 'all ten resources snapshotted');

  /* cap */
  s = runner();
  const capHrs = B.OFFLINE_HOURS;
  const big = I.save.offline(s, T0 + 100 * 3600 * 1000);
  ok(big.capped === true && big.secs === capHrs * 3600, 'long absence capped at OFFLINE_HOURS');
  ok(Math.abs(big.away - 100 * 3600) < 1e-6, 'uncapped away time also reported');
  ok(Math.abs(s.time.played - capHrs * 3600) < 1, 'only the capped time is simulated');
  /* cap grows with offlineHrs mods (Lungs built) */
  s = runner(); s.built = 2;
  const lungs = I.save.offline(s, T0 + 100 * 3600 * 1000);
  eq(lungs.secs, (B.OFFLINE_HOURS + 4) * 3600, 'Lungs extend the cap');
  s = runner(); s.built = 2; s.mind = { m7: true };
  I.dirty(s);
  /* m7 needs the Head built to count */
  s.built = 7;
  const mind = I.save.offline(s, T0 + 100 * 3600 * 1000);
  eq(mind.secs, (B.OFFLINE_HOURS + 4 + 8) * 3600, 'Mind offline hours stack with Lungs');

  /* clock skew */
  s = runner(); s.time.lastSeen = T0 + 10 * 3600 * 1000;           // saved "in the future"
  const before = s.time.played;
  eq(I.save.offline(s, T0), null, 'negative elapsed -> null');
  eq(s.time.played, before, 'negative elapsed simulates nothing');
  eq(s.time.lastSeen, T0 + 10 * 3600 * 1000, 'negative elapsed keeps the lastSeen high-water mark');
  eq(I.save.offline(s, T0 + 10 * 3600 * 1000 + 5 * 1000), null, 'nothing is credited until real time passes the mark');
  ok(I.save.offline(s, T0 + 10 * 3600 * 1000 + 65 * 1000) !== null, 'once past the mark the next gap is measured normally');
  /* moving the clock forward and back again cannot be credited twice */
  s = runner(); s.time.lastSeen = T0;
  ok(I.save.offline(s, T0 + 8 * 3600 * 1000) !== null, 'clock forward: credited once');
  eq(I.save.offline(s, T0), null, 'clock back: nothing');
  eq(I.save.offline(s, T0 + 8 * 3600 * 1000), null, 'clock forward again: not credited a second time');
  /* a clock that was wildly wrong (over a week ahead) is repaired instead of blocking offline time for good */
  s = runner(); s.time.lastSeen = T0 + 30 * 24 * 3600 * 1000;
  eq(I.save.offline(s, T0), null, 'far-future save -> null');
  eq(s.time.lastSeen, T0, 'a skew of over a week is repaired');
  eq(I.save.offline(null, T0), null, 'null state -> null');
  eq(I.save.offline(runner(), NaN), null, 'NaN time -> null');
  s = runner(); s.time.lastSeen = 0; s.time.lastSave = 0;
  eq(I.save.offline(s, T0 + 3600e3), null, 'no previous timestamp -> nothing to catch up');

  /* hooks run with _offline set; automation that rewinds is counted via s.counts */
  s = runner();
  let sawOffline = false;
  const hook = (st) => { if (st._offline === true) sawOffline = true; };
  I.hooks.step.push(hook);
  I.save.offline(s, T0 + 60 * 1000);
  ok(sawOffline, 'step hooks see s._offline === true during the catch-up');
  const doReset = (st) => { if (st._offline && st.counts.rewinds < 3 && st.time.played > 100) { st.counts.rewinds++; st.counts.overhauls += 2; } };
  I.hooks.step.push(doReset);
  s = runner();
  const rs = I.save.offline(s, T0 + 3600 * 1000);
  ok(rs.rewinds === 3 && rs.overhauls === 6, 'rewinds and overhauls done by hooks are reported from the counts diff');
  I.hooks.step.length = 0;

  /* a throwing step must not leave _offline stuck */
  s = runner();
  I.hooks.step.push(() => { throw new Error('boom'); });
  throws(() => I.save.offline(s, T0 + 60 * 1000), /boom/, 'errors propagate');
  ok(!('_offline' in s), '_offline cleared even when the sim throws');
  I.hooks.step.length = 0;

  /* a saved + reloaded game catches up the same way */
  const ls = makeStore(); globalThis.localStorage = ls;
  s = runner(); I.save.store(s, T0);
  const loaded = I.save.load(T0 + 7200 * 1000);
  const ls2 = I.save.offline(loaded, T0 + 7200 * 1000);
  ok(ls2 && ls2.gained.ticks.gt(0), 'store -> load -> offline works end to end');
}


/* ====================================================================== */
section('per-item auto-buyers: round trip, sanitising, migration');
{
  /* round trip keeps what is installed and the switches (midGame sets some of each) */
  const m = midGame();
  const r0 = I.save.parse(I.save.serialize(m));
  ok(r0.autoOwn.gears[0] && !r0.autoOwn.gears[1] && r0.autoOwn.gears[3] && r0.autoOwn.globals.oil && !r0.autoOwn.globals.bell, 'autoOwn survives a round trip');
  ok(r0.auto.gearOn[2] === false && r0.auto.gearOn[0] === true && r0.auto.globalOn.esc === false && r0.auto.globalOn.bell === true, 'switches survive a round trip');

  /* sanitising: lengths, unknown ids, non-booleans */
  const raw = JSON.parse(I.save.serialize(I.newState(0)));
  raw.autoOwn = { gears: [true, 1, 'yes', null, true], globals: { bell: true, ratchet: 'true', nope: true } };
  raw.auto.gearOn = [false, false, false, false, false, false, false, false, false, false, false, false];
  raw.auto.globalOn = { bell: false, nope: false, oil: 0 };
  let r = I.save.parse(JSON.stringify(raw));
  eq(r.autoOwn.gears.length, 8, 'autoOwn.gears keeps length 8 (padded)');
  ok(r.autoOwn.gears[0] === true && r.autoOwn.gears[4] === true && [1, 2, 3, 5, 6, 7].every(i => r.autoOwn.gears[i] === false), 'non-booleans fall back to false');
  ok(r.autoOwn.globals.bell === true && r.autoOwn.globals.ratchet === false && !('nope' in r.autoOwn.globals), 'autoOwn.globals: unknown id dropped, junk -> false');
  eq(r.auto.gearOn.length, 8, 'gearOn trimmed to length 8');
  ok(r.auto.gearOn.every(v => v === false), 'valid switch values kept');
  ok(r.auto.globalOn.bell === false && r.auto.globalOn.oil === true && !('nope' in r.auto.globalOn), 'globalOn: unknown dropped, junk -> default on');
  /* a hostile value in the place of the whole structure */
  raw.autoOwn = 'x'; raw.auto.gearOn = 5; raw.auto.globalOn = [1];
  r = I.save.parse(JSON.stringify(raw));
  ok(r.autoOwn.gears.length === 8 && r.autoOwn.gears.every(v => v === false) && r.auto.gearOn.length === 8 && r.auto.gearOn.every(v => v === true), 'non-object structures are replaced by the defaults');

  /* migration: an old save has no autoOwn; the Hand / Apprentice used to be the master auto-buyers */
  const old = (ws, auto) => {
    const o = JSON.parse(I.save.serialize(I.newState(0)));
    delete o.autoOwn; delete o.auto.gearOn; delete o.auto.globalOn;
    o.workshop = ws;
    if (auto) Object.assign(o.auto, auto);
    return I.save.parse(JSON.stringify(o));
  };
  let o = old({ mainspring: 2 });
  ok(o.autoOwn.gears.every(v => !v) && Object.values(o.autoOwn.globals).every(v => !v), 'old save without Hand or Apprentice: nothing installed');
  o = old({ hand: 1 });
  ok(o.autoOwn.gears.length === 8 && o.autoOwn.gears.every(v => v === true), 'old save with the Hand: every gear auto-buyer installed');
  ok(Object.keys(o.autoOwn.globals).length === 4 && Object.values(o.autoOwn.globals).every(v => !v), 'and no global one');
  ok(o.auto.gearOn.every(v => v === true) && Object.values(o.auto.globalOn).every(v => v === true), 'switches default on');
  o = old({ apprentice: 1 });
  ok(o.autoOwn.gears.every(v => !v) && Object.values(o.autoOwn.globals).every(v => v === true), 'old save with the Apprentice: every global auto-buyer installed');
  o = old({ hand: 1, apprentice: 1 }, { gears: { on: false, t: 0 }, globals: { on: true, t: 0 } });
  ok(o.autoOwn.gears.every(v => v) && Object.values(o.autoOwn.globals).every(v => v), 'both installed');
  ok(o.auto.gearOn.every(v => v === false) && Object.values(o.auto.globalOn).every(v => v === true), 'a master switch that was off migrates to the new switches');
  /* Vertebra-granted buyers had the same master switches with no Hand owned: an 'off' must still carry over */
  o = old({}, { gears: { on: false, t: 0 }, globals: { on: false, t: 0 } });
  ok(o.autoOwn.gears.every(v => !v) && Object.values(o.autoOwn.globals).every(v => !v), 'no Hand/Apprentice: nothing installed');
  ok(o.auto.gearOn.every(v => v === false) && Object.values(o.auto.globalOn).every(v => v === false), 'master switches off without the Hand/Apprentice still migrate (Vertebra saves)');
  /* a save that has autoOwn is never migrated, even with the Hand in the Workshop */
  const cur = JSON.parse(I.save.serialize(I.newState(0)));
  cur.workshop = { hand: 1, apprentice: 1 };
  o = I.save.parse(JSON.stringify(cur));
  ok(o.autoOwn.gears.every(v => !v) && Object.values(o.autoOwn.globals).every(v => !v), 'current-format save: Workshop upgrades install nothing');
  /* idempotent */
  o = old({ hand: 1 });
  const o2 = I.save.parse(I.save.serialize(o));
  assertSame(o, o2, 'a migrated save round-trips unchanged');
}

/* ====================================================================== */
section('star ranks and Masterworks in the save');
{
  const mk = () => {
    const s = I.newState(1000);
    const g = s.trains.main[2]; g.temper = B.MAX_TEMPER; g.star = 7; g.lvl = 12;
    s.workshop = { mainspring: 25, drafting: 3, lathe: 150, starspring: 1 };
    return s;
  };
  let s = mk();
  let back = I.save.parse(I.save.serialize(s));
  assertSame(s, back, 'star and Masterworks round trip exactly');
  eq(back.trains.main[2].star, 7, 'star kept');
  ok(back.workshop.lathe === 150 && back.workshop.drafting === 3 && back.workshop.starspring === 1 && back.workshop.mainspring === 25, 'Masterwork levels (beyond any finite cap) kept');
  back = I.save.importString(I.save.exportString(s));
  eq(back.trains.main[2].star, 7, 'star survives export / import');

  // an old save has no star at all: every gear gets 0
  const o = JSON.parse(I.save.serialize(mk()));
  for (const t in o.trains) o.trains[t].forEach(g => { delete g.star; });
  back = I.save.parse(JSON.stringify(o));
  ok(Object.keys(back.trains).every(t => back.trains[t].every(g => g.star === 0)), 'old save: star 0 everywhere');
  eq(back.trains.main[2].temper, B.MAX_TEMPER, 'old save: the rest of the gear is untouched');

  // sanitising
  const bad = (star, temper) => {
    const x = JSON.parse(I.save.serialize(mk()));
    x.trains.main[2].star = star;
    if (temper !== undefined) x.trains.main[2].temper = temper;
    return I.save.parse(JSON.stringify(x)).trains.main[2].star;
  };
  eq(bad(-3), 0, 'negative star -> 0');
  eq(bad(2.9), 2, 'fractional star floors');
  eq(bad('5'), 0, 'string star -> 0');
  eq(bad(null), 0, 'null star -> 0');
  eq(bad(1e30), 1e6, 'absurd star is clamped');
  eq(bad(4, B.MAX_TEMPER - 1), 0, 'star without Star-Iron is dropped');
  const body = JSON.parse(I.save.serialize(mk())); body.trains.heart[0].star = 5; body.trains.main[0].star = 'x';
  back = I.save.parse(JSON.stringify(body));
  ok(back.trains.heart[0].star === 0 && back.trains.main[0].star === 0, 'body gears never carry stars');

  // the Workshop dictionary: unknown ids go, Masterworks stay, absurd levels clamp, Workshop caps still bind
  const w = JSON.parse(I.save.serialize(mk()));
  w.workshop = { hand: 99, drafting: -4, lathe: 2.7, starspring: 1e99, nonsense: 5, mainspring: 99 };
  back = I.save.parse(JSON.stringify(w));
  ok(back.workshop.hand === 1 && back.workshop.mainspring === B.WORKSHOP[0].max, 'capped Workshop items still clamp to max');
  ok(back.workshop.drafting === undefined && back.workshop.lathe === 2 && back.workshop.starspring === 1e6 && back.workshop.nonsense === undefined, 'Masterworks: negatives drop, fractions floor, absurd levels clamp, unknown ids go');
}

/* ---------------------------------------------------------------- */
section('v0.3: save version 2, the Overhaul rule migration, new fields');
{
  const old = (patch) => {                                  // a v1 save: what a v0.2 game wrote (no new fields, v: 1)
    const x = JSON.parse(I.save.serialize(I.newState(0)));
    x.v = 1;
    delete x.warp.best; delete x.dreams.aw; delete x.auto.warp;
    ['bpBestPart', 'awBestE', 'bpSpentPart', 'ohLog', 'ohRuns'].forEach(k => delete x.stats[k]);
    x.auto.overhaul = { on: false, mode: 'gain', value: 2 };
    if (patch) patch(x);
    return x;
  };
  const load = x => I.save.parse(JSON.stringify(x));
  const fresh2 = I.newState(0);
  eq(fresh2.v, 2, 'new state is v2');
  eq(fresh2.auto.overhaul.mode, 'goal', 'the Overhaul rule defaults to goal'); eq(fresh2.auto.overhaul.value, 2, 'goal keeps value 2 for the gain chip');
  ok(fresh2.auto.warp.on === true && fresh2.warp.best === 0 && fresh2.dreams.aw === 0, 'new defaults: Governor on, warp.best 0, dreams.aw 0');
  ok(fresh2.stats.bpBestPart === 0 && fresh2.stats.awBestE === 0 && fresh2.stats.bpSpentPart.isZero() && Array.isArray(fresh2.stats.ohLog) && fresh2.stats.ohLog.length === 0 && fresh2.stats.ohRuns.length === 0, 'new stats defaults');

  // gain 2 (on or off) -> goal, once, with the note flag; everything else kept
  let r = load(old());
  eq(r.v, 2, 'a v1 save loads as v2');
  eq(r.auto.overhaul.mode, 'goal', 'v1 gain x2 (off) becomes goal'); eq(r.seen['note:oh03'], undefined, '... silently (no note for a rule that was off)');
  eq(r.auto.overhaul.on, false, 'off stays off');
  r = load(old(x => { x.auto.overhaul.on = true; }));
  ok(r.auto.overhaul.mode === 'goal' && r.auto.overhaul.on === true && r.seen['note:oh03'] === 1, 'v1 gain x2 (on) becomes goal and stays on');
  // the v1 save's Tempered, owned gear keeps its successor open (the Temper flag is inferred)
  r = load(old(x => { x.trains.main[2].lvl = 5; x.trains.main[2].temper = 1; delete x.trains.main[2].tr; x.trains.main[1].lvl = 12; }));
  ok(r.trains.main[2].tr === 1 && I.sim.unlocked(r, 'main', 3), 'v1: a Tempered gear at level 5 keeps the next gear open after loading');
  r = load(old(x => { x.trains.main[2].lvl = 0; x.trains.main[2].temper = 1; }));
  ok(r.trains.main[2].tr === 0 && !I.sim.unlocked(r, 'main', 3), 'v1: a level-0 Tempered gear opens nothing');
  // a v2 save: tr is kept as written, only on an owned Tempered main gear
  const sv2 = JSON.parse(I.save.serialize(I.newState(0))); sv2.trains.main[2].lvl = 5; sv2.trains.main[2].temper = 1; sv2.trains.main[2].tr = 1; sv2.trains.main[4].tr = 1;
  r = load(sv2); ok(r.trains.main[2].tr === 1 && r.trains.main[4].tr === 0, 'v2: tr kept on an owned Tempered gear, dropped elsewhere');
  // warp off in v1: the Governor note is queued; on: not
  r = load(old(x => { x.warp.on = false; })); eq(r.seen['note:gov03'], 1, 'v1 warp off: the Governor note is pending');
  r = load(old(x => { x.warp.on = true; })); eq(r.seen['note:gov03'], undefined, 'v1 warp on: no Governor note');
  r = load(old(x => { x.auto.overhaul = { on: true, mode: 'gain', value: 3 }; }));
  ok(r.auto.overhaul.mode === 'gain' && r.auto.overhaul.value === 3 && r.seen['note:oh03'] === undefined, 'v1 gain x3 is the player\'s own: kept, no note');
  r = load(old(x => { x.auto.overhaul = { on: true, mode: 'gain', value: 1 }; }));
  ok(r.auto.overhaul.mode === 'gain' && r.auto.overhaul.value === 1, 'v1 gain x1 kept');
  r = load(old(x => { x.auto.overhaul = { on: true, mode: 'time', value: 60 }; }));
  ok(r.auto.overhaul.mode === 'time' && r.auto.overhaul.value === B.AUTO_OH_TIME_MIN && r.seen['note:oh03'] === undefined, 'v1 time 60 s is raised to the floor');
  r = load(old(x => { x.auto.overhaul = { on: true, mode: 'time', value: 900 }; }));
  ok(r.auto.overhaul.mode === 'time' && r.auto.overhaul.value === 900, 'v1 time 900 s kept');
  r = load(old(x => { x.auto.rewind = { on: true, mode: 'gain', value: 2 }; }));
  ok(r.auto.rewind.mode === 'gain' && r.auto.rewind.value === 2 && r.auto.rewind.on === true, 'auto-Rewind gain x2 is not touched');
  r = load(old(x => { delete x.auto.overhaul; }));
  ok(r.auto.overhaul.mode === 'goal' && r.seen['note:oh03'] === undefined, 'a save with no Overhaul setting at all gets the default and no note');
  eq(load(old()).warp.best, -1, 'v1: warp.best is -1 (read silently on the first live step)');
  // a v2 save is never migrated
  const v2 = JSON.parse(I.save.serialize(I.newState(0)));
  v2.auto.overhaul = { on: true, mode: 'gain', value: 2 }; v2.warp.best = 4;
  r = load(v2);
  ok(r.auto.overhaul.mode === 'gain' && r.auto.overhaul.value === 2 && r.seen['note:oh03'] === undefined && r.warp.best === 4, 'v2: gain x2 is a choice; nothing migrated');
  // a save with no version at all is old
  const nov = old(x => { delete x.v; });
  eq(load(nov).auto.overhaul.mode, 'goal', 'a save with no version migrates as v1');

  // sanitiser
  const bad = (patch) => load(Object.assign(JSON.parse(I.save.serialize(I.newState(0))), patch));
  eq(bad({ auto: { overhaul: { on: true, mode: 'sometimes', value: 5 } } }).auto.overhaul.mode, 'goal', 'Overhaul: unknown mode falls back to goal');
  eq(bad({ auto: { overhaul: { on: true, mode: 'goal', value: 5 } } }).auto.overhaul.mode, 'goal', 'Overhaul: goal is a mode');
  eq(bad({ auto: { rewind: { on: true, mode: 'goal', value: 5 } } }).auto.rewind.mode, 'gain', 'Rewind has no goal mode: falls back to gain');
  eq(bad({ auto: { overhaul: { on: true, mode: 'time', value: 5 } } }).auto.overhaul.value, B.AUTO_OH_TIME_MIN, 'Overhaul time is floored at ' + B.AUTO_OH_TIME_MIN);
  eq(bad({ auto: { overhaul: { on: true, mode: 'gain', value: 5 } } }).auto.overhaul.value, 5, 'a gain multiplier is not a time: not floored');
  eq(bad({ auto: { overhaul: { on: true, mode: 'time', value: 7200 } } }).auto.overhaul.value, 7200, 'a longer time is kept');
  eq(bad({ auto: { warp: { on: 'yes' } } }).auto.warp.on, true, 'Governor switch: junk -> default on');
  eq(bad({ auto: { warp: { on: false } } }).auto.warp.on, false, 'Governor switch off kept');
  eq(bad({ warp: { on: false, factor: 3, best: 99 } }).warp.best, B.WARP_MAX, 'warp.best clamps to the fastest warp');
  eq(bad({ warp: { on: false, factor: 3, best: -7 } }).warp.best, -1, 'warp.best floors at -1');
  eq(bad({ warp: { on: false, factor: 3, best: 'x' } }).warp.best, 0, 'warp.best junk -> 0');
  eq(bad({ dreams: { done: {}, active: null, aw: -3 } }).dreams.aw, 0, 'dreams.aw negative -> 0');
  eq(bad({ dreams: { done: {}, active: null, aw: 2.7 } }).dreams.aw, 2, 'dreams.aw floors');
  const st = bad({ stats: Object.assign(JSON.parse(I.save.serialize(I.newState(0))).stats, {
    bpBestPart: -4, awBestE: 'x', bpSpentPart: 'junk',
    ohLog: [[1, 2], 'x', [NaN, 1], [5], [9, 3.5], [-4, 1]].concat(Array.from({ length: 40 }, (_, k) => [1000 + k, 2])),
    ohRuns: [10, 'x', -3, NaN].concat(Array.from({ length: 30 }, (_, k) => 100 + k))
  }) }).stats;
  ok(st.bpBestPart === 0 && st.awBestE === 0 && st.bpSpentPart.isZero(), 'record stats: junk -> 0');
  ok(st.ohLog.length === B.OH_LOG_MAX && st.ohLog.every(p => p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])), 'ohLog: bad entries dropped, at most ' + B.OH_LOG_MAX + ' kept (' + st.ohLog.length + ')');
  eq(st.ohLog[st.ohLog.length - 1][0], 1039, 'ohLog keeps the newest');
  ok(st.ohRuns.length === B.AUTO_OH_RUNS && st.ohRuns.every(x => Number.isFinite(x) && x >= 0), 'ohRuns: junk dropped, at most ' + B.AUTO_OH_RUNS + ' kept');
  eq(st.ohRuns[st.ohRuns.length - 1], 129, 'ohRuns keeps the newest');
  ok(!Array.isArray(bad({ stats: { ohLog: 'nope', ohRuns: 5 } }).stats.ohLog) === false && bad({ stats: { ohLog: 'nope', ohRuns: 5 } }).stats.ohRuns.length === 0, 'non-array ledgers become empty arrays');
  // the new fields survive export / import
  const mid = midGame();
  const back = I.save.importString(I.save.exportString(mid));
  ok(back.stats.ohLog.length === 2 && back.stats.ohRuns.join() === '120,95.5,300' && back.stats.bpSpentPart.eq(9e4) && back.dreams.aw === 2 && back.auto.warp.on === false && back.warp.best === 3, 'export / import keeps the v0.3 fields');
  eq(back.auto.overhaul.mode, 'goal', '... and the goal mode');
}

/* Vertebrae moved from Overhaul count to Blueprints earned this Awakening: an old save keeps every Vertebra it had */
{
  const B = I.BAL, BN = I.BN;
  const mkOld = (overhauls, bpTot, awakens) => {
    const s = I.newState(0); s.pawl = true; s.built = 6; s.counts.overhauls = overhauls; s.counts.awakens = awakens || 0;
    s.tot.blueprints = BN.from(bpTot); s.res.blueprints = BN.from(3);
    const o = JSON.parse(I.save.serialize(s)); delete o.tot.blueprintsAw; return I.save.parse(JSON.stringify(o));
  };
  const lit = (n) => B.VERTEBRAE.filter(v => v.atOh <= n).length;
  const now = (st) => B.VERTEBRAE.filter((v, k) => I.sim.vertE(st, k) <= st.tot.blueprintsAw.l1p()).length;   // what I.body.vertebrae counts (06-body is not loaded here)
  let r = mkOld(200, 50);                       // the spammer: 200 tiny Overhauls, 50 Blueprints ever
  ok(lit(200) === 17 && B.VERTEBRAE.every(v => v.atOh > 200 || v.atE <= r.tot.blueprintsAw.l1p()), 'old save with 200 Overhauls keeps its 17 Vertebrae (' + now(r) + ')');
  r = mkOld(30, 1e12);                          // few Overhauls, many Blueprints: the Blueprints count
  ok(now(r) > lit(30), 'old save with few Overhauls but many Blueprints lights by Blueprints (' + now(r) + ' > ' + lit(30) + ')');
  r = mkOld(0, 1e12, 2);                        // after an Awaken the all-time total says nothing about this Awakening
  ok(now(r) === 0, 'after an Awaken an old save starts from what it holds, not the all-time total');
  r = mkOld(1000, 0);
  ok(now(r) === 24, 'an old save with every Vertebra keeps all 24');
  const again = I.save.parse(I.save.serialize(r));
  ok(again.tot.blueprintsAw.eq(r.tot.blueprintsAw), 'the new total round-trips and is not migrated twice');
  const aw = I.newState(0); aw.counts.awakens = 125;
  ok(B.VERTEBRAE.every((v, k) => I.sim.vertE(aw, k) === v.atE), 'the marks never move, however many Awakens');
  /* v0.5: new marks in a new order. What the old marks had lit stays lit */
  const wasLit = (e, awakens) => B.VERTEBRAE.filter(v => B.VERTEBRAE_WAS.atE[v.was - 1] + (v.was >= 18 ? 2.5 * awakens : 0) <= e).map(v => v.was);
  const load = (e, awakens, built, owl) => {
    const s = I.newState(0); s.built = built; s.counts.awakens = awakens; s.tot.blueprintsAw = BN.pow10(e); if (owl) s.creatures.owl = true;
    const o = JSON.parse(I.save.serialize(s)); delete o.vertV; return I.save.parse(JSON.stringify(o));
  };
  const litNow = st => B.VERTEBRAE.filter(v => v.atE <= st.tot.blueprintsAw.l1p()).map(v => v.was);
  [[8.6, 0], [9.01, 0], [10.9, 0], [13, 0], [14.6, 0], [9.1, 3], [28.82, 125]].forEach(([e, a]) => {
    const st = load(e, a, 6), n = litNow(st); ok(wasLit(e, a).every(w => n.includes(w)), 'nothing goes dark at 1e' + e + ' after ' + a + ' Awakens (' + wasLit(e, a).length + ' -> ' + n.length + ')');
    const twice = I.save.parse(I.save.serialize(st)); ok(twice.tot.blueprintsAw.eq(st.tot.blueprintsAw), '... and is lifted once');
  });
  ok(load(28.82, 125, 6).tot.blueprintsAw.eq(BN.pow10(28.82)), 'what already lights them all is left alone');
  ok(litNow(load(5.6, 0, 5)).length === 0 && load(5.6, 0, 5).tot.blueprintsAw.lt(1e6), 'no Spine yet: nothing to keep'); ok(litNow(load(9.1, 7, 3, true)).length >= 17, 'the Owl keeps them while the Spine is rebuilt');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
