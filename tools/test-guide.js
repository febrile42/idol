#!/usr/bin/env node
/* idol — Guide content test (src/38-guide-content.js).
   1. renders the intro and every topic (locked or not) on a ladder of game states built with the game's own actions, plus three
      challenge states, and fails on a throw, a swallowed error, 'NaN', 'undefined', 'Infinity', '∞', '[object', '—' or an empty value;
      rendering must not change the state;
   2. checks the unlock gating: what is open at each step of the ladder, that nothing opens early and nothing closes again;
   3. checks stated facts against the logic (live rows against I.sim / I.layers / I.body, body text against I.BAL, and text that
      follows a BAL value when it is retuned);
   4. scans the source for digits inside string literals: every number must be computed, except the explicit exceptions below.
   Exits non-zero on any failure. `node tools/test-guide.js --dump [state]` prints the rendered Guide. */
'use strict';
const fs = require('fs');
const path = require('path');
const src = n => path.join(__dirname, '..', 'src', n);
['00-bignum.js', '01-format.js', '02-balance.js', '03-state.js', '04-sim.js', '05-layers.js', '06-body.js', '07-endgame.js', '08-tower.js', '38-guide-content.js']
  .forEach(f => require(src(f)));
const I = globalThis.IDOL;
const BN = I.BN, B = I.BAL, L = I.layers, GD = I.GUIDE;

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) { passed++; return; } failed++; console.error('FAIL: ' + msg); }
function eq(a, b, msg) { ok(a === b, `${msg} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`); }
function section(name) { console.log('- ' + name); }

/* ---------------------------------------------------------------- building states with the game's own actions */
const quiet = fn => I.mute(fn);
function give(s, res, x) { I.sim.addRes(s, res, BN.from(x)); I.dirty(s); }
function act(s, a) { const r = quiet(() => I.act(s, a)); if (!r) throw new Error('action refused: ' + JSON.stringify(a) + ' ' + JSON.stringify(I.info(s, a))); return r; }
/* pay exactly what each level costs (so the Ticks count as earned, as in play) and buy main gear i up to `lvl` */
function buyTo(s, i, lvl, t) {
  t = t || 'main';
  const res = t === 'main' ? 'ticks' : 'blueprints';
  while (s.trains[t][i].lvl < lvl) {
    const a = { k: 'gear', t, i, n: 1 };
    const c = I.costOf(s, a);
    if (s.res[res].lt(c.amt)) give(s, res, c.amt.sub(s.res[res]));
    act(s, a);
  }
}
function run(s, secs) { quiet(() => I.sim.advance(s, secs)); I.dirty(s); }
const copy = s => I.util.clone(s);
const byRule = (list, key) => list.filter(d => d.rules.some(r => r[0] === key));
const partIdx = id => B.PARTS.findIndex(p => p.id === id);
function buildTo(s, n) {
  while (s.built < n) {
    const c = I.body.partCost(s.built);
    if (s.res.blueprints.lt(c)) give(s, 'blueprints', c.sub(s.res.blueprints));
    act(s, { k: 'build' });
  }
}

const S = {};
S.fresh = I.newState(0);

S.pawl = (() => {
  const s = I.newState(0);
  give(s, 'ticks', B.PAWL_COST);
  act(s, { k: 'pawl' });
  run(s, 20);
  buyTo(s, 0, 5);
  run(s, 10);
  return s;
})();

S.mid = (() => {
  const s = copy(S.pawl);
  buyTo(s, 0, I.sim.cap(s, 0));
  act(s, { k: 'temper', i: 0 });
  buyTo(s, 0, 12);
  buyTo(s, 1, I.sim.cap(s, 1));
  act(s, { k: 'temper', i: 1 });
  buyTo(s, 1, B.UNLOCK_LVL);
  buyTo(s, 2, 8);
  run(s, 30);
  return s;
})();

S.rewound = (() => {
  const s = copy(S.mid);
  give(s, 'ticks', B.REWIND_AT * 4);
  act(s, { k: 'rewind' });
  give(s, 'cogs', 2e4);
  const ws = id => B.WORKSHOP.find(d => d.id === id);
  ['mainspring', 'mainspring', 'mainspring', 'hand', 'cogmemory', 'fineoil'].forEach(id => { if (ws(id)) act(s, { k: 'workshop', id }); });
  act(s, { k: 'autobuy', kind: 'gear', i: 0 });
  act(s, { k: 'autobuy', kind: 'global', id: B.GLOBAL_ORDER[0] });
  buyTo(s, 0, 20); buyTo(s, 1, 15); buyTo(s, 2, 12); buyTo(s, 3, 4);
  give(s, 'ticks', 1e6);
  act(s, { k: 'global', id: 'bell', n: 1 });
  run(s, 60);
  return s;
})();

S.parts = (() => {
  const s = copy(S.rewound);
  for (let k = 0; k < 3; k++) { give(s, 'ticks', BN.pow10(B.OVERHAUL_AT_E + 25)); act(s, { k: 'overhaul' }); }
  buildTo(s, partIdx('legs') + 1);
  ['heart', 'lungs', 'larm', 'rarm', 'legs'].forEach(id => buyTo(s, 0, 25, id));
  buyTo(s, 1, 12, 'lungs'); buyTo(s, 2, 6, 'lungs');
  give(s, 'pulse', 1e6); act(s, { k: 'chamber', i: 0 }); act(s, { k: 'chamber', i: 1 });
  give(s, 'reach', 1e5); give(s, 'grip', 1e4); give(s, 'miles', 1e6);
  s.auto.overhaul.on = true;
  give(s, 'cogs', 1e6);
  buyTo(s, 0, B.UNLOCK_LVL); buyTo(s, 1, 1);
  act(s, { k: 'autobuy', kind: 'gear', i: 1 });
  run(s, 30);
  give(s, 'steam', 1e9);
  s.warp.on = true; s.warp.factor = B.WARP_MIN; I.dirty(s);
  const j = B.JOURNEYS.find(d => d.rules.some(r => r[0] === 'speedRule'));
  act(s, { k: 'journey', id: j.id });
  buyTo(s, 0, 20); buyTo(s, 1, 12); buyTo(s, 2, 10); buyTo(s, 3, 3);
  run(s, 30);
  return s;
})();

S.awoken = (() => {
  const s = copy(S.parts);
  act(s, { k: 'leave' });
  buildTo(s, B.PARTS.length);
  give(s, 'ticks', BN.pow10(B.CAP_E + 1));
  act(s, { k: 'awaken' });
  give(s, 'sparks', 200);
  ['moth', 'beetle', 'fox', 'owl'].forEach(id => act(s, { k: 'creature', id }));
  const d = B.DREAMS.find(x => (x.needDone | 0) === 0 && x.rules.some(r => r[0] === 'noGlobals'));
  act(s, { k: 'dream', id: d.id });
  give(s, 'ticks', BN.pow10(d.goalE + 0.1));
  run(s, 0.05);
  buildTo(s, 2);
  buyTo(s, 0, 15, 'lungs');
  buyTo(s, 0, 15);
  run(s, 30);
  return s;
})();

S.lucid = (() => {
  const s = copy(S.awoken);
  B.DREAMS.forEach(d => { s.dreams.done[d.id] = true; });
  give(s, 'sparks', 1e4);
  B.CREATURES.forEach(c => { if (!s.creatures[c.id]) act(s, { k: 'creature', id: c.id }); });
  I.challenge.checkLucid(s);
  buildTo(s, B.PARTS.length);
  give(s, 'ticks', BN.pow10(400));
  give(s, 'thought', 1e12);
  run(s, 10);
  return s;
})();

/* challenges: every fact-check error lived in one of these */
const C = {};
C.barehanded = (() => {
  const s = copy(S.parts);
  act(s, { k: 'leave' });
  give(s, 'miles', 1e15);
  const j = byRule(B.JOURNEYS, 'noAuto')[0];
  act(s, { k: 'journey', id: j.id });
  buyTo(s, 0, 10);
  run(s, 10);
  return s;
})();
function dreamState(pick) {
  const s = copy(S.awoken);
  const d = pick();
  B.DREAMS.filter(x => x.id !== d.id && !x.rules.some(r => r[0] === 'tickPow')).forEach(x => { s.dreams.done[x.id] = true; });
  I.dirty(s);
  act(s, { k: 'dream', id: d.id });
  buildTo(s, 3);
  buyTo(s, 0, 12);
  run(s, 10);
  return s;
}
C.rust = dreamState(() => B.DREAMS.find(d => d.rules.some(r => r[0] === 'tickPow') && !d.rules.some(r => r[0] === 'noMenagerie')));
C.waking = dreamState(() => byRule(B.DREAMS, 'noMenagerie')[0]);
C.fog = dreamState(() => byRule(B.DREAMS, 'noChambers')[0]);
C.small = dreamState(() => byRule(B.DREAMS, 'trainGearLimit')[0]);
C.stillness = dreamState(() => byRule(B.DREAMS, 'noWarp')[0]);
/* Four Wheels with every gear handed back at level 10 by the Vertebrae (the review's sealed-gear case) */
C.fourwheels = (() => {
  const s = copy(S.parts);
  act(s, { k: 'leave' });
  buildTo(s, partIdx('spine') + 1);
  s.tot.blueprintsAw = BN.pow10(12); I.dirty(s);
  give(s, 'miles', 1e15);
  act(s, { k: 'journey', id: byRule(B.JOURNEYS, 'gearLimit')[0].id });
  return s;                                            // not run: the auto-buyers and auto-Temper would move the levels at once
})();
/* an Awakening with Barehanded walked and the Workshop empty: the pass interval comes from the Journey alone */
C.walked = (() => {
  const s = copy(S.awoken);
  s.journeys.done[byRule(B.JOURNEYS, 'noAuto')[0].id] = true;
  s.workshop = {}; I.dirty(s);
  run(s, 1);
  return s;
})();

/* the Clocktower's ladder: each state is one more Hour struck, by real actions (Strokes are handed over, as Ticks are above) */
const TB = B.TOWER;
function strikeOnce(s) { s.tower.strokes = BN.from(TB.HOURS[s.tower.hour].at).mul(1.5); I.dirty(s); act(s, { k: 'strike' }); }
S.tower1 = (() => {
  const s = copy(S.lucid);
  give(s, 'sparks', 1e9);
  act(s, { k: 'towerWheel', i: 0, n: TB.WHEEL_UNLOCK_LVL });
  act(s, { k: 'towerWheel', i: 1, n: 1 });
  strikeOnce(s);
  give(s, 'sparks', 1e9);
  act(s, { k: 'towerWheel', i: 0, n: 2 });
  act(s, { k: 'pendSet', on: true, len: TB.LENGTHS[1].id });
  return s;
})();
S.tower2 = (() => {
  const s = copy(S.tower1);
  strikeOnce(s);
  give(s, 'chimes', 1000);
  ['moonphase', 'tourbillon'].forEach(id => act(s, { k: 'compBuy', id }));
  act(s, { k: 'compMount', id: 'moonphase', slot: 0 });
  run(s, 30);
  return s;
})();
S.tower3 = (() => { const s = copy(S.tower2); strikeOnce(s); give(s, 'sparks', 1e9); act(s, { k: 'towerWheel', i: 0, n: 2 }); return s; })();
S.tower4 = (() => { const s = copy(S.tower3); strikeOnce(s); return s; })();
S.tower5 = (() => { const s = copy(S.tower4); strikeOnce(s); act(s, { k: 'compMount', id: 'tourbillon', slot: 1 }); return s; })();
S.tower6 = (() => {
  const s = copy(S.tower5);
  strikeOnce(s);
  B.CREATURES.forEach(c => { if (!s.creatures[c.id]) { give(s, 'sparks', c.cost); act(s, { k: 'creature', id: c.id }); } });
  give(s, 'chimes', 1e5);
  act(s, { k: 'marchUp', id: 'whale' });
  act(s, { k: 'marchMove', id: 'fox', to: 0 });
  return s;
})();
S.tower7 = (() => { const s = copy(S.tower6); strikeOnce(s); run(s, 30); return s; })();
S.tower8 = (() => { const s = copy(S.tower7); strikeOnce(s); run(s, 5); return s; })();
C.tourbillon = (() => { const s = copy(S.tower2); act(s, { k: 'compMount', id: 'tourbillon', slot: 0 }); run(s, 5); return s; })();
C.ringing = (() => {
  const s = copy(S.tower4);
  act(s, { k: 'pealStart', changes: TB.CHANGES.slice(0, TB.PEAL_MIN).map(c => c.id) });
  buildTo(s, 2);
  buyTo(s, 0, 12);
  run(s, 10);
  return s;
})();
/* a deeper Dream underway (the one that stops the Ninth Gear, and one that does not), and every deeper Dream cleared */
function deepState(id) { const s = copy(S.tower8); act(s, { k: 'dream', id }); buildTo(s, 2); buyTo(s, 0, 12); run(s, 5); return s; }
C.deepsmall = deepState(byRule(B.DREAMS, 'gearLimit')[0].id);
C.deephand = deepState(byRule(B.DREAMS, 'noAuto')[0].id);
C.deepall = (() => { const s = copy(S.tower8); B.DREAMS.forEach(d => { s.dreams.deep[d.id] = true; }); I.dirty(s); run(s, 5); return s; })();
/* what real players bring: every part, creature, Journey and Mind, and everything the tower sells. The longest texts there are */
C.rich = (() => {
  const s = copy(S.tower8);
  buildTo(s, B.PARTS.length);
  B.JOURNEYS.forEach(j => { s.journeys.done[j.id] = true; });
  B.MIND.forEach(m => { s.mind[m.id] = true; });
  B.WORKSHOP.forEach(d => { s.workshop[d.id] = d.max; });
  give(s, 'grip', 1e9); give(s, 'reach', 1e30); give(s, 'chimes', 1e6);
  s.counts.golden = 3;
  TB.COMPS.forEach(c => { quiet(() => I.act(s, { k: 'compBuy', id: c.id })); act(s, { k: 'compUp', id: c.id }); });
  s.trains.main[0].temper = B.MAX_TEMPER; s.trains.main[0].star = 1;
  I.dirty(s);
  return s;
})();
['noAuto', 'noChambers', 'costPow', 'tickPow', 'noMenagerie', 'gearLimit'].forEach(key => {
  const s = copy(C.rich), d = byRule(B.DREAMS, key)[0];
  act(s, { k: 'dream', id: d.id }); buildTo(s, B.PARTS.length); give(s, 'reach', 1e30); I.dirty(s);
  C['rich-' + key] = s;
});
const TOWER_IDS = ['strokes', 'swings', 'strike', 'pendulum', 'complications', 'bells', 'peals', 'procession', 'ninth', 'deeper'];
const LADDER = ['fresh', 'pawl', 'mid', 'rewound', 'parts', 'awoken', 'lucid', 'tower1', 'tower2', 'tower3', 'tower4', 'tower5', 'tower6', 'tower7', 'tower8'];
const ALL = Object.assign({}, S, C);

/* ---------------------------------------------------------------- rendering */
function blockTexts(b) {
  if (b.p !== undefined) return [b.p];
  if (b.h !== undefined) return [b.h];
  if (b.rule !== undefined) return [b.rule];
  if (b.list !== undefined) return b.list;
  if (b.now !== undefined) return [].concat.apply([], b.now);
  return [undefined];
}
function render(s) {
  const out = {};
  GD.topics.forEach(t => { out[t.id] = { unlocked: t.unlocked(s), body: t.body(s) }; });
  return out;
}
function rowOf(r, id, label) {
  const b = r[id].body.find(x => x.now);
  if (!b) return undefined;
  const row = b.now.find(x => x[0] === label);
  return row ? row[1] : undefined;
}
function textOf(r, id) { return r[id].body.filter(b => !b.now).map(b => blockTexts(b).join(' ')).join('\n'); }
function wordsOf(r, id) { return textOf(r, id).split(/\s+/).filter(Boolean).length; }

if (process.argv[2] === '--dump') {
  const which = process.argv[3] ? [process.argv[3]] : Object.keys(ALL);
  which.forEach(k => {
    const s = ALL[k], r = render(s);
    console.log('\n################ ' + k + ' ################\n' + GD.intro(s));
    GD.topics.forEach(t => {
      console.log('\n=== [' + t.group + '] ' + t.title + (r[t.id].unlocked ? '' : '   (LOCKED)') + '  ~' + wordsOf(r, t.id) + ' words');
      r[t.id].body.forEach(b => {
        if (b.h) console.log('  ## ' + b.h);
        else if (b.p) console.log('  ' + b.p);
        else if (b.rule) console.log('  >> ' + b.rule);
        else if (b.list) b.list.forEach(x => console.log('   * ' + x));
        else if (b.now) { console.log('  [Right now, for you]'); b.now.forEach(x => console.log('     ' + x[0] + ': ' + x[1])); }
      });
    });
  });
  if (GD.errors.length) console.log('\nERRORS:', GD.errors);
  process.exit(0);
}

/* ====================================================================== */
section('every topic renders cleanly in every state');
const BAD = ['NaN', 'undefined', 'Infinity', '∞', '[object', 'null', GD.FAIL];
const R = {};
Object.keys(ALL).forEach(k => {
  const s = ALL[k];
  const before = JSON.stringify(copy(s));
  const e0 = GD.errors.length;
  let r, intro;
  try { r = render(s); intro = GD.intro(s); } catch (e) { ok(false, k + ': render threw ' + e.stack); return; }
  R[k] = r;
  eq(GD.errors.length, e0, k + ': swallowed errors ' + JSON.stringify(GD.errors.slice(e0)));
  ok(typeof intro === 'string' && intro.length > 20, k + ': intro');
  GD.topics.forEach(t => {
    const body = r[t.id].body;
    ok(Array.isArray(body) && body.length > 0, k + '/' + t.id + ': has blocks');
    body.forEach((b, n) => {
      const texts = blockTexts(b);
      texts.forEach(x => {
        ok(typeof x === 'string' && x.trim() !== '', k + '/' + t.id + ' block ' + n + ': empty value ' + JSON.stringify(b));
        if (typeof x === 'string') BAD.forEach(w => ok(x.indexOf(w) < 0, k + '/' + t.id + ': "' + w + '" in "' + x + '"'));
      });
    });
  });
  eq(JSON.stringify(copy(s)), before, k + ': rendering left the state unchanged');
});

section('ids, groups, size');
{
  const ids = GD.topics.map(t => t.id);
  eq(new Set(ids).size, ids.length, 'topic ids are unique');
  ok(ids.length >= 12 && ids.length <= 28, '12 to 28 topics (' + ids.length + ')');
  const gids = GD.groups;
  ok(gids.every(g => typeof g === 'string' && g.length > 2), 'groups are display titles');
  ok(GD.topics.every(t => gids.indexOf(t.group) >= 0), 'every topic is in a known group');
  ok(gids.every(g => GD.topics.some(t => t.group === g)), 'every group has topics');
  /* topics come in play order: group by group */
  const order = GD.topics.map(t => gids.indexOf(t.group));
  ok(order.every((g, n) => n === 0 || g >= order[n - 1]), 'topics are listed group by group, in play order');
  eq(GD.topics[0].title, 'What do Multiplier, Speed and Teeth do to your gains?', 'the owner\'s question is the first topic');
  /* readable in under a minute: the prose (not the live rows) stays short in the richest states */
  Object.keys(ALL).forEach(k => GD.topics.forEach(t => {
    const w = wordsOf(R[k], t.id);
    ok(w <= 250, k + '/' + t.id + ': ' + w + ' words of prose (cap 250)');
  }));
}

/* ====================================================================== */
section('unlock gating');
{
  const openIn = k => GD.topics.filter(t => R[k][t.id].unlocked).map(t => t.id).sort();
  const EXPECT = {
    fresh: ['away', 'reading'],
    pawl: ['away', 'buttons', 'gains', 'levels', 'overwind', 'reading'],
    mid: ['away', 'buttons', 'cascade', 'gains', 'levels', 'overwind', 'reading', 'temper'],
    rewound: ['away', 'buttons', 'cascade', 'gains', 'levels', 'overwind', 'reading', 'rewind', 'temper', 'workshop'],
    parts: ['auto-overhaul', 'away', 'body', 'buttons', 'cascade', 'gains', 'levels', 'limbs', 'lungs', 'overhaul', 'overwind', 'reading', 'rewind', 'temper', 'workshop'],
    awoken: GD.topics.map(t => t.id).filter(id => TOWER_IDS.indexOf(id) < 0)
  };
  EXPECT.lucid = EXPECT.awoken.concat(TOWER_IDS.slice(0, 3));
  EXPECT.tower1 = EXPECT.lucid.concat(['pendulum']);
  EXPECT.tower2 = EXPECT.tower1.concat(['complications']);
  EXPECT.tower3 = EXPECT.tower2.concat(['bells']);
  EXPECT.tower4 = EXPECT.tower3.concat(['peals']);
  EXPECT.tower5 = EXPECT.tower4;                       // the second slot has no topic of its own
  EXPECT.tower6 = EXPECT.tower5.concat(['procession']);
  EXPECT.tower7 = EXPECT.tower6.concat(['ninth']);
  EXPECT.tower8 = EXPECT.tower7.concat(['deeper']);
  LADDER.forEach(k => eq(JSON.stringify(openIn(k)), JSON.stringify(EXPECT[k].slice().sort()), k + ': open topics'));
  for (let n = 1; n < LADDER.length; n++) {
    const a = openIn(LADDER[n - 1]), b = openIn(LADDER[n]);
    ok(a.every(id => b.indexOf(id) >= 0), LADDER[n] + ': nothing open in ' + LADDER[n - 1] + ' closes again');
  }
  /* each later layer is held back exactly by its own fact */
  const T = id => GD.topics.find(t => t.id === id);
  const s = copy(S.pawl);
  s.tot.ticksRewind = BN.from(9.9e6); I.dirty(s);
  ok(!T('rewind').unlocked(s), 'the Rewind topic stays shut below the Workshop tab\'s threshold');
  s.tot.ticksRewind = BN.from(1e7); I.dirty(s);
  ok(T('rewind').unlocked(s) && T('workshop').unlocked(s), 'the Rewind and Workshop topics open with the Workshop tab');
  const s2 = copy(S.rewound);
  ok(!T('overhaul').unlocked(s2) && !T('body').unlocked(s2), 'Overhaul topics shut before the Automaton tab');
  s2.tot.ticksOverhaul = BN.pow10(30); I.dirty(s2);
  ok(T('overhaul').unlocked(s2) && T('body').unlocked(s2), 'Overhaul topics open with the Automaton tab');
  ok(!T('lungs').unlocked(s2) && !T('limbs').unlocked(s2) && !T('auto-overhaul').unlocked(s2), 'part topics shut until their part is built');
  const s3 = copy(S.parts);
  ok(!T('awaken').unlocked(s3) && !T('creatures').unlocked(s3) && !T('dreams').unlocked(s3), 'Awaken topics shut before the Menagerie');
  buildTo(s3, B.PARTS.length);
  ok(T('awaken').unlocked(s3) && T('creatures').unlocked(s3), 'Awaken and creatures open with the Head');
  ok(!T('dreams').unlocked(s3), 'Dreams stay shut until the first Awaken');
  /* nothing re-locks after an Awaken empties the body */
  const s4 = copy(S.awoken);
  eq(s4.built >= 0 && s4.counts.overhauls, s4.counts.overhauls, 'awoken state read');
  ['overhaul', 'body', 'lungs', 'limbs', 'auto-overhaul', 'temper', 'cascade'].forEach(id => ok(T(id).unlocked(s4), id + ' stays open after an Awaken'));
  /* the inner no-spoiler gates */
  const tx = (k, id) => textOf(R[k], id);
  ok(tx('mid', 'temper').indexOf('star rank') < 0, 'no star ranks before Star-Iron');
  ok(tx('mid', 'gains').indexOf('time warp') < 0, 'no time warp before the Lungs');
  ok(tx('parts', 'gains').indexOf('time warp') >= 0, 'time warp named once the Lungs are built');
  ok(tx('rewound', 'rewind').indexOf('Overhaul') < 0, 'no Overhaul in the Rewind topic before the Automaton');
  ok(tx('parts', 'auto-overhaul').indexOf('Awaken') < 0, 'no Awaken in the auto-Overhaul topic before the Head');
  ok(tx('parts', 'awaken').indexOf('Dream') < 0, 'no Dreams in the Awaken topic before the first Awaken');
  ok(tx('parts', 'body').indexOf('Awaken') < 0, 'no Awaken in the body topic before the Head');
  ok(tx('pawl', 'away').indexOf(B.PARTS[1].name) < 0, 'no Lungs in the away topic before they are built');
  ok(tx('parts', 'away').indexOf('Dream') < 0, 'the away topic names only the kind of challenge underway');

  /* every block of every open topic, live rows included, says nothing about a layer not yet reached */
  const W = x => new RegExp('\\b' + x);
  const EARLY = [/(?<!Golden )\bCogs?\b/, W('Workshop'), W('Masterwork'), W('Overhaul'), W('Blueprint'), W('Steam'), W(B.PARTS[1].name), W('Journey'), W('Reach'), W('Grip'), W('Miles')];
  const LATE = [W('Spark'), W('Dream'), W('Lucid'), W('Awaken'), W('Menagerie'), W('Moth'), W('Beetle'), W('Owl'), W('Fox'), W('Hare'), W('Whale'), W('Vertebra'), W('Thought'), W('Mind'), W('star rank')];
  const HOURWORDS = [W('Pendulum'), W('Complication'), W('Bells\\b'), W('Peal'), /\byou have \d+ slots/i, /\b(Procession|cross(es|ing)?\b)(?! the screen)/, W('Ninth'), W('[Dd]eeper Dream')];
  /* "Bell Cams" is the Movement, not the Hour */
  HOURWORDS[2] = /\bBells\b(?! Cam)/;
  const FORBID = {
    fresh: EARLY.concat(LATE), pawl: EARLY.concat(LATE), mid: EARLY.concat(LATE),
    rewound: EARLY.slice(4).concat(LATE),       // the strip itself names the Overhaul after the first Rewind
    parts: LATE.concat([W('Clocktower')]),
    /* the tower's words, each held back until its Hour */
    awoken: [W('Chime'), W('Stroke'), W('swing')].concat(HOURWORDS),
    lucid: HOURWORDS, tower1: HOURWORDS.slice(1), tower2: HOURWORDS.slice(2), tower3: HOURWORDS.slice(3), tower4: HOURWORDS.slice(4),
    tower5: HOURWORDS.slice(5), tower6: HOURWORDS.slice(6), tower7: HOURWORDS.slice(7), tower8: []
  };
  LADDER.forEach(k => GD.topics.forEach(t => {
    if (!R[k][t.id].unlocked) return;
    /* the dial shows the name of the Hour being climbed to, so the Strike card may say it */
    const all = [t.titleOf(ALL[k])].concat(R[k][t.id].body.map(b => blockTexts(b.now ? { now: b.now.filter(r => r[0] !== 'This Hour') } : b).join(' ')));
    FORBID[k].forEach(re => all.forEach(x => ok(!re.test(x), k + '/' + t.id + ': ' + re + ' in "' + x + '"')));
  }));
  /* a locked entry shows only its locked title and its "Opens when" line: they name nothing the player cannot already see on a
     fresh save, where the shell's locked tabs show the Workshop, Automaton and Menagerie by name */
  const TABS = [W('Workshop'), W('Menagerie')].map(String);
  const LOCKSCAN = EARLY.concat(LATE).concat([W('Overwind'), W('Golden'), W('Temper'), W('Movement'), W('Bell'), W('Rewind'), W('Right Arm'), W('Left Arm'), W('Head'), W(B.PARTS[1].name), W('time warp')])
    .filter(re => TABS.indexOf(String(re)) < 0);
  GD.topics.forEach(t => {
    ok(typeof t.lockedTitle === 'string' && t.lockedTitle.length > 2 && typeof t.why === 'string', t.id + ': has a locked title and an opens-when line');
    if (t.unlocked(S.fresh)) return;
    ok(t.lockedTitle !== t.title, t.id + ': a locked entry does not show the question');
    LOCKSCAN.concat([W('Clocktower'), W('Hour'), W('Chime')]).forEach(re => ok(!re.test(t.lockedTitle) && !re.test(t.why), t.id + ': locked entry names ' + re + ' ("' + t.lockedTitle + '" / "' + t.why + '")'));
  });
  /* topics that share a locked title share one entry, so they must not disagree about the layer */
  ok(new Set(GD.topics.filter(t => !t.unlocked(S.fresh)).map(t => t.lockedTitle)).size <= 8, 'locked entries fold into a few lines');
  /* an open title names what the player has reached (the limbs title grows with the body) */
  eq(GD.topics.find(t => t.id === 'limbs').titleOf(S.parts), 'What do ' + ['larm', 'rarm', 'legs'].map(id => B.PARTS[partIdx(id)].resName).join(', ').replace(/, ([^,]*)$/, ' and $1') + ' do?', 'limbs title names only Grip, Reach and Miles at the Legs');
}

/* ====================================================================== */
section('stated facts match the logic');
{
  const sim = I.sim, F = x => I.fmt(x), X = x => '×' + I.fmt(x), P = f => I.fmtPct(f).replace(/^-/, '−');
  const has = (k, id, t) => ok(textOf(R[k], id).indexOf(t) >= 0, k + '/' + id + ' says "' + t + '"');
  Object.keys(ALL).forEach(k => {
    const s = ALL[k], r = R[k];
    if (!s.pawl) return;
    /* 1, 2 */
    eq(rowOf(r, 'gains', 'Ticks per second'), F(sim.rate(s, 'main')), k + ': the Ticks per second row is I.sim.rate');
    eq(rowOf(r, 'gains', 'Ticks paid per turn'), F(sim.payout(s, 'main')), k + ': the per-turn row is I.sim.payout');
    /* 3: the factors listed multiply back to the payout */
    const M = I.mods(s), o = s.trains.main.map((g, i) => i).filter(i => s.trains.main[i].lvl > 0 && sim.usable(s, 'main', i));
    let prod = M.tick;
    o.forEach(i => { prod = prod.mul(sim.gearMult(s, 'main', i)); });
    const gl = s.globals;
    if (!(M.noGlobals || M.noBell) && gl.bell) prod = prod.mul(M.bell.mul(gl.bell * B.GLOBALS.bell.per).mul(Math.pow(2, Math.floor(gl.bell / B.BELL_OCTAVE))).add(1));
    if (!M.noGlobals && gl.esc) prod = prod.mul(BN.from(B.GLOBALS.esc.per).pow(gl.esc));
    if (M.tickPow !== 1) prod = prod.pow(M.tickPow);
    ok(Math.abs(prod.log10() - sim.payout(s, 'main').log10()) < 1e-9, k + ': the factors in the payout rule multiply back to the payout');
    /* 4 */
    eq(rowOf(r, 'cascade', 'Heart Gear teeth'), F(s.trains.main[0].teeth), k + ': Heart teeth row');
    /* 5: the Ticks the floating numbers add up to */
    eq(rowOf(r, 'buttons', 'The floating numbers add up to'), F(sim.rate(s, 'main')) + ' Ticks a second', k + ': popup total is the rate');
    /* 6: the Heart's Level up reads what the button reads */
    const p0 = sim.plan(s, 'main', 0);
    if (!p0.max) { const e = I.econ.effect(s, { k: 'gear', t: 'main', i: 0 }); eq(rowOf(r, 'buttons', 'Level up on the Heart Gear reads'), P(e.pct) + ' ' + e.unit, k + ': Heart button figure'); }
    /* 7: Windfall */
    const wf = B.BUFFS.find(b => b.instant === 'windfall');
    eq(rowOf(r, 'overwind', wf.name + ' now would pay'), F(sim.rate(s, 'main').mul(wf.secs * M.goldDur)) + ' Ticks', k + ': Windfall row');
    /* 8: a Frenzy measured by really tapping one on a copy */
    const fr = B.BUFFS.find(b => b.dur > 0 && b.eff && b.eff[0][0] === 'tick');
    if (!s.buffs.some(b => b.id === fr.id)) {
      const c = copy(s); c.golden.life = 1;
      quiet(() => I.act(c, { k: 'golden', buff: fr.id }));
      ok(rowOf(r, 'overwind', 'Ticks per second with a ' + fr.name).indexOf(F(sim.rate(c, 'main')) + ' instead') === 0, k + ': Frenzy row equals a real tap (tickPow ' + M.tickPow + ')');
    }
    /* 9: the Bell Cam factor the levels topic states is the payout's own */
    if (gl.bell && !M.noGlobals && !M.noBell) {
      const c = copy(s); c.globals.bell = 0; I.dirty(c);
      const ratio = sim.payout(s, 'main').div(sim.payout(c, 'main')).pow(1 / M.tickPow);
      eq(rowOf(r, 'levels', B.GLOBALS.bell.name + 's'), gl.bell + ', Ticks per turn ' + X(ratio), k + ': Bell Cam factor measured');
    }
  });
  /* 10: Temper plate rows are the plate's own figure */
  ['mid', 'rewound', 'parts'].forEach(k => {
    const s = ALL[k];
    s.trains.main.forEach((g, i) => {
      if (!(g.lvl > 0) || !I.can(s, { k: 'temper', i })) return;
      const row = rowOf(R[k], 'temper', B.GEARS[i].name);
      ok(row.indexOf('plate reads ' + P(I.econ.effect(s, { k: 'temper', i }).pct)) >= 0, k + ': Temper plate row for gear ' + i + ' ' + row);
    });
  });
  /* 11: the owner's -94.5%: a Heart Gear at cap 55 (Titanium) */
  {
    const s = copy(S.mid);
    s.trains.main[0].temper = 3; s.trains.main[0].lvl = 5; I.dirty(s);
    const cap = I.sim.cap(s, 0), d = B.TEMPER_DROP;
    const want = P((d / cap) * Math.pow(B.LVL_MULT, d - cap) - 1);
    const row = rowOf(render(s), 'temper', B.GEARS[0].name);
    ok(row.indexOf('would read ' + want) >= 0, 'the Heart at cap ' + cap + ' reads ' + want + ': ' + row);
    /* the owner's own figure, while BAL still holds the values he saw it with */
    if (B.BASE_CAP === 25 && B.TEMPER_CAP_ADD === 10 && d === 5 && B.LVL_MULT === 1.01 && cap === 55) eq(want, '−94.5%', 'the owner\'s −94.5%');
    const s2 = copy(S.mid); s2.trains.main[2].lvl = 12; s2.trains.main[2].temper = 0; I.dirty(s2);
    const cap2 = I.sim.cap(s2, 2);
    ok(rowOf(render(s2), 'temper', B.GEARS[2].name).indexOf('would read ' + P(Math.pow(B.LVL_MULT, d - cap2) - 1)) >= 0, 'another gear reads ' + B.LVL_MULT + '^(drop − cap) − 1');
  }
  /* 12, 13: Temper text against BAL */
  ['mid'].forEach(k => {
    has(k, 'temper', 'back to level ' + B.TEMPER_DROP);
    has(k, 'temper', 'raises its cap by ' + B.TEMPER_CAP_ADD);
    has(k, 'temper', 'per turn becomes ' + X(B.TEMPER_GAIN));
    has(k, 'temper', X(B.TEMPER_COST_MUL) + ' more expensive');
  });
  /* 14: Cogs */
  ['rewound', 'parts', 'awoken'].forEach(k => {
    const s = ALL[k];
    eq(rowOf(R[k], 'rewind', 'A Rewind now pays'), L.canRewind(s) ? I.fmt(L.cogGain(s), { int: true }) + ' Cogs' : 'nothing yet: it needs ' + F(B.REWIND_AT) + ' Ticks earned this run', k + ': Cog payout row is L.cogGain');
  });
  {
    const s = copy(S.rewound); give(s, 'ticks', B.REWIND_AT * 9); run(s, 1);
    const r = render(s);
    eq(rowOf(r, 'rewind', 'A Rewind now pays'), I.fmt(L.cogGain(s), { int: true }) + ' Cogs', 'Cog payout row with a payout due');
    ok(rowOf(r, 'rewind', 'Cogs per minute right now').indexOf(F(L.cogGain(s).div(s.time.rewind / 60))) === 0, 'Cogs per minute is the payout ÷ the minutes');
    const c = copy(s); quiet(() => L.reset(c, 'rewind'));
    ok(rowOf(r, 'rewind', 'The next run starts with').indexOf(F(c.res.ticks) + ' Ticks') >= 0, 'next run row measured on a real Rewind');
    ok(GD.errors.length === 0, 'no errors');
  }
  /* 15: Blueprints */
  ['parts', 'awoken', 'lucid', 'barehanded'].forEach(k => {
    const s = ALL[k];
    eq(rowOf(R[k], 'overhaul', 'An Overhaul now pays'), L.canOverhaul(s) ? I.fmt(L.bpGain(s), { int: true }) + ' Blueprints' : 'nothing yet: it needs ' + F(BN.pow10(B.OVERHAUL_AT_E)) + ' Ticks earned this Overhaul', k + ': Blueprint payout row is L.bpGain');
  });
  {
    const s = copy(S.parts); act(s, { k: 'leave' }); s.auto.overhaul.on = false; give(s, 'ticks', BN.pow10(B.OVERHAUL_AT_E + 20)); run(s, 130);
    const r = render(s);
    eq(rowOf(r, 'overhaul', 'An Overhaul now pays'), I.fmt(L.bpGain(s), { int: true }) + ' Blueprints', 'Blueprint payout row with a payout due');
    ok(rowOf(r, 'overhaul', 'Per minute').indexOf(F(L.bpRate(s))) === 0, 'per-minute row is L.bpRate');
  }
  /* 16: warp costs */
  has('parts', 'lungs', X(B.WARP_MIN) + ' burns ' + F(I.body.warpDrain(B.WARP_MIN)) + ' a second');
  has('parts', 'lungs', X(B.WARP_MIN + 1) + ' burns ' + F(I.body.warpDrain(B.WARP_MIN + 1)));
  has('parts', 'lungs', X(B.WARP_MAX) + ' at ' + F(I.body.warpDrain(B.WARP_MAX)));
  eq(rowOf(R.parts, 'lungs', 'Tank'), F(S.parts.res.steam) + ' of ' + F(I.body.steamCap(S.parts)), 'tank row');
  /* 17: the Vertebra threshold shown is I.sim.vertE */
  ['lucid', 'awoken'].forEach(k => {
    const s = ALL[k];
    if (!I.body.has(s, 'spine')) return;
    const e = I.body.spineE(s), n = B.VERTEBRAE.findIndex((v, q) => I.sim.vertE(s, q) > e);
    const row = rowOf(R[k], 'limbs', 'Next Vertebra');
    eq(row, n < 0 ? 'all are lit' : B.VERTEBRAE[n].desc + ', at ' + F(BN.pow10(I.sim.vertE(s, n)).sub(1)) + ' Blueprints earned', k + ': next Vertebra row');
  });
  {
    const s = copy(S.parts); buildTo(s, partIdx('spine') + 1); s.tot.blueprintsAw = BN.pow10(9.5); s.counts.awakens = 2; I.dirty(s);
    const n = B.VERTEBRAE.findIndex((v, q) => I.sim.vertE(s, q) > 9.5);
    eq(rowOf(render(s), 'limbs', 'Next Vertebra'), B.VERTEBRAE[n].desc + ', at ' + F(BN.pow10(I.sim.vertE(s, n)).sub(1)) + ' Blueprints earned', 'next Vertebra row after two Awakens (late marks moved)');
  }
  /* 18: auto-buyer interval */
  ['rewound', 'parts', 'lucid'].forEach(k => eq(rowOf(R[k], 'workshop', 'A pass every'), F(L.autoInterval(ALL[k])) + ' s', k + ': pass interval row'));
  /* 19: Sparks */
  ['awoken', 'lucid'].forEach(k => {
    const s = ALL[k];
    const v = rowOf(R[k], 'awaken', 'Sparks it would strike');
    ok(v.indexOf(I.fmt(L.canAwaken(s) ? L.sparkGain(s) : L.sparkPreview(s, false), { int: true })) === 0, k + ': Sparks row ' + v);
  });
  /* 20: auto-Overhaul Reach threshold, and the readout under a no-automation Journey */
  {
    const k = B.REACH_NAMES.indexOf('Auto-Overhaul');
    ok(rowOf(R.parts, 'auto-overhaul', 'Reach').indexOf('at about ' + F(BN.pow10(B.REACH_AT[k]))) >= 0, 'Reach threshold row');
    ok(rowOf(R.barehanded, 'auto-overhaul', 'Switch').indexOf(I.challenge.active(C.barehanded).def.name) >= 0, 'under Barehanded the switch row names the Journey, not the Reach');
    ok(textOf(R.parts, 'auto-overhaul').indexOf(I.fmtPct(B.AUTO_OH_PACE_FRAC).slice(1)) >= 0 || textOf(R.parts, 'auto-overhaul').indexOf(Math.floor(B.AUTO_OH_PACE_FRAC * 100) + '%') >= 0, 'pace fraction stated');
  }
  /* 21: the Moth's budget */
  {
    const s = copy(S.awoken), r = render(s);
    eq(rowOf(r, 'creatures', 'It may spend').indexOf(F(L.mothBudget(s))), 0, 'Moth budget row is L.mothBudget');
    const s2 = copy(S.awoken); s2.auto.trains.reserve = true; I.dirty(s2);
    ok(rowOf(render(s2), 'creatures', 'It may spend').indexOf('keeping ' + F(L.mothKept(s2))) >= 0, 'Moth reserve row is L.mothKept');
    ok(rowOf(R.barehanded, 'creatures', 'It may spend') === undefined, 'no Moth budget row while automation is held');
  }
  /* 22: Whale and Hare under the Dream of Waking say they are asleep */
  ok(textOf(R.waking, 'creatures').indexOf(I.challenge.active(C.waking).def.name) >= 0, 'Waking: the creatures topic names the Dream that puts them to sleep');
  eq(rowOf(R.waking, 'creatures', 'Whole-mechanism speed'), X(I.mods(C.waking).gameSpeed), 'Waking: the speed row is the real one');
  /* 23: notation */
  ['parts', 'lucid'].forEach(k => eq(rowOf(R[k], 'reading', 'In Scientific'), I.fmt(ALL[k].res.ticks, { notation: 'sci' }), k + ': Scientific row'));
  /* 24: body trains */
  B.PARTS.filter(p => B.TRAINS[p.id] && I.body.has(S.parts, p.id)).forEach(p => {
    ok(rowOf(R.parts, 'body', p.name + ' train').indexOf(F(sim.rate(S.parts, p.id)) + ' ' + p.resName) >= 0, p.name + ' train row is I.sim.rate');
  });
  /* 25: Dream count */
  eq(rowOf(R.awoken, 'dreams', 'Dreams cleared'), Object.keys(S.awoken.dreams.done).length + ' of ' + B.DREAMS.length, 'Dreams cleared row');
  /* 26: Rust softens the Temper and says so */
  ok(textOf(R.rust, 'temper').indexOf(I.challenge.active(C.rust).def.name) >= 0, 'Rust: the Temper topic says the payout is raised to a power');
  /* 27: away limit */
  ['pawl', 'parts', 'lucid'].forEach(k => eq(rowOf(R[k], 'away', 'Absence that counts'), F(B.OFFLINE_HOURS + I.mods(ALL[k]).offlineHrs) + ' hours', k + ': away limit row'));
  /* 28: the next gear row in a mid run */
  {
    const s = S.mid, i = s.trains.main.findIndex((g, n) => n > 0 && g.lvl === 0);
    const want = I.sim.unlocked(s, 'main', i) ? B.GEARS[i].name + ': open to buy' : B.GEARS[i].name + ': opens when the ' + B.GEARS[i - 1].name + ' reaches level ' + B.UNLOCK_LVL + ' (it is at ' + s.trains.main[i - 1].lvl + ')';
    eq(rowOf(R.mid, 'cascade', 'Next gear'), want, 'next gear row');
  }
}

/* ====================================================================== */
section('v0.4.1 review fixes: each statement checked against the game');
{
  const sim = I.sim, F = x => I.fmt(x), X = x => '×' + I.fmt(x), P = f => I.fmtPct(f).replace(/^-/, '−');
  const tx = (k, id) => textOf(R[k], id);
  const chalName = s => I.challenge.active(s).def.name;
  /* a Temper keeps the grown part, teeth and turns; the row's Multiplier falls by LVL_MULT^(cap - drop) */
  {
    const s = copy(S.mid), i = 1;
    buyTo(s, i, I.sim.cap(s, i)); run(s, 5);
    const g0 = JSON.parse(JSON.stringify({ m: s.trains.main[i].mult.log10(), t: s.trains.main[i].teeth.log10(), r: s.trains.main[i].revs.log10() }));
    const cap = I.sim.cap(s, i), row0 = sim.gearMult(s, 'main', i);
    act(s, { k: 'temper', i });
    const g = s.trains.main[i];
    ok(Math.abs(g.mult.log10() - g0.m) < 1e-12 && Math.abs(g.teeth.log10() - g0.t) < 1e-12 && Math.abs(g.revs.log10() - g0.r) < 1e-12, 'a Temper keeps the grown part, teeth and turns');
    ok(Math.abs(row0.div(sim.gearMult(s, 'main', i)).log10() - (cap - B.TEMPER_DROP) * Math.log10(B.LVL_MULT)) < 1e-9, 'the row\'s Multiplier falls by the level bonus');
    ok(tx('mid', 'temper').indexOf('keeps its teeth, its turns and the grown part of its Multiplier') >= 0 && !/keeps its Multiplier/.test(tx('mid', 'temper')), 'the Temper text says only the grown part is kept');
  }
  /* the Heart plate row at its cap is the plate's own figure */
  ['mid', 'rewound', 'parts', 'rust', 'waking'].forEach(k => {
    const s = copy(ALL[k]), cap = I.sim.cap(s, 0);
    s.trains.main[0].lvl = cap; I.dirty(s);
    if (!I.can(s, { k: 'temper', i: 0 })) return;
    const want = P(I.econ.effect(s, { k: 'temper', i: 0 }).pct);
    const row = rowOf(R[k], 'temper', 'Heart Gear plate at that cap');
    ok(row.slice(-want.length - 4) === 'so ' + want || row.endsWith('so ' + want), k + ': Heart plate row ' + row + ' ends with the plate ' + want);
  });
  /* the next-gear row under a gear limit, with every gear handed back at level 10 */
  {
    const s = C.fourwheels, lim = I.mods(s).gearLimit;
    ok(s.trains.main.every(g => g.lvl >= B.UNLOCK_LVL), 'Four Wheels state starts with every gear at level ' + B.UNLOCK_LVL);
    eq(rowOf(R.fourwheels, 'cascade', 'Next gear'), B.GEARS[lim].name + ' onward: sealed in this challenge', 'next gear row under ' + chalName(s));
    ok(rowOf(R.fourwheels, 'temper', B.GEARS[lim].name).indexOf('sealed in this challenge') >= 0, 'a sealed gear\'s Temper row says so');
  }
  /* the pass interval: every source the row uses is named in the text */
  {
    const s = C.walked, j = byRule(B.JOURNEYS, 'noAuto')[0];
    eq(rowOf(R.walked, 'workshop', 'A pass every'), F(L.autoInterval(s)) + ' s', 'pass row with the Workshop empty');
    ok(tx('walked', 'workshop').indexOf('The ' + j.name + ' reward multiplies it by ' + F(I.mods(s).autoInt)) >= 0, 'the text names the ' + j.name + ' reward that halves the interval');
    ok(tx('parts', 'workshop').indexOf(j.name) < 0, 'no Journey named before it is walked');
  }
  /* start bonuses are mentioned where a reset hands something back */
  ['parts', 'fourwheels', 'awoken', 'rewound', 'mid'].forEach(k => {
    const M = I.mods(ALL[k]), gives = M.startTicks > 0 || M.startGears > 0 || M.startCogs > 0;
    if (!R[k].overhaul.unlocked) return;
    eq(tx(k, 'overhaul').indexOf('hand part of this back') >= 0, gives, k + ': the Overhaul topic mentions start bonuses exactly when there are some');
  });
  {
    const s = C.fourwheels, c = copy(s); quiet(() => L.reset(c, 'overhaul'));
    ok(c.trains.main.every(g => g.lvl >= B.UNLOCK_LVL) && tx('fourwheels', 'overhaul').indexOf('hand part of this back') >= 0, 'an Overhaul does hand gears back, and the topic says so');
  }
  /* challenge notes */
  ok(tx('parts', 'gains').indexOf(chalName(S.parts) + ' multiplies the Speed of every main gear by ' + F(I.mods(S.parts).speedRule)) >= 0, 'Long Climb: the gains topic states its speed rule');
  ok(tx('fog', 'body').indexOf(chalName(C.fog) + ' switches the Chambers off') >= 0, 'Fog: the body topic says the Chambers are off');
  ok(tx('waking', 'limbs').indexOf(chalName(C.waking) + ' silences Journey rewards') >= 0, 'Waking: the limbs topic says Journey rewards are silenced');
  ok(tx('barehanded', 'lungs').indexOf('the Governor included') >= 0, 'Barehanded: the Lungs topic says the Governor is held');
  ok(tx('stillness', 'gains').indexOf('time warp') < 0, 'Stillness: the gains topic does not multiply by time warp');
  ok(tx('small', 'body').indexOf('only the first ' + I.mods(C.small).trainGearLimit + ' gears of each body train') >= 0, 'Small: the body topic states the body-train limit');
  /* Journeys: leaving is another wipe */
  {
    const s = copy(S.parts), ov = s.counts.overhauls;
    give(s, 'ticks', 1e20);
    act(s, { k: 'leave' });
    ok(s.tot.ticksOverhaul.isZero() && I.challenge.active(s) === null, 'leaving a Journey is an Overhaul-style reset (Ticks earned this Overhaul back to zero)');
    ok(s.counts.overhauls === ov, 'leaving is not counted as an Overhaul');
    ok(tx('parts', 'limbs').indexOf('Starting one, or leaving one early, is an Overhaul-style reset that pays nothing') >= 0 && tx('parts', 'limbs').indexOf('one rule changed') < 0, 'the limbs text says so, and not "one rule"');
  }
  /* popups at the Tick limit: said once the Head is known, not before and not once Lucid */
  ok(tx('awoken', 'buttons').indexOf('thrown away') >= 0 && tx('parts', 'buttons').indexOf('thrown away') < 0 && tx('lucid', 'buttons').indexOf('thrown away') < 0, 'popups at the limit');
  {
    const s = copy(S.awoken); s.res.ticks = BN.pow10(B.CAP_E); I.dirty(s);
    const before = s.res.ticks; I.sim.addRes(s, 'ticks', BN.from(1e300)); ok(s.res.ticks.eq(before), 'Ticks above the limit really are thrown away');
  }
  /* the first Golden Cog, the Breath thought, Grip and Reach thresholds, the Blueprint step in zeros */
  ok(/The first comes \d+ minutes?( \d+ seconds?)? into a new game/.test(tx('pawl', 'overwind')), 'the first Golden Cog time is in minutes and seconds');
  ok(tx('lucid', 'away').indexOf('once you own it') >= 0, 'the Breath thought counts once owned');
  ok(tx('parts', 'overhaul').indexOf('No more') < 0 && tx('parts', 'overhaul').indexOf(B.BP_DIV + ' more zeros') >= 0, 'the Blueprint step is in zeros, not a suffix');
  {
    const s = copy(S.parts); act(s, { k: 'leave' }); s.auto.overhaul.on = false; give(s, 'ticks', BN.pow10(B.OVERHAUL_AT_E + 20)); run(s, 30);
    const v = rowOf(render(s), 'overhaul', 'Ten times this payout needs');
    ok(L.canOverhaul(s), 'a state that can Overhaul, for the ten-times row');
    {
      ok(v.indexOf(F(s.tot.ticksOverhaul.mul(BN.pow10(B.BP_DIV)))) === 0, 'the ten-times row');
      const c = copy(s); c.tot.ticksOverhaul = s.tot.ticksOverhaul.mul(BN.pow10(B.BP_DIV)); I.dirty(c);
      ok(Math.abs(L.bpGain(c).log10() - L.bpGain(s).log10() - 1) < 0.01, 'that many Ticks earned really pays ten times the Blueprints');
    }
  }
  {
    const t = tx('parts', 'limbs'), m = /from about (\S+) it makes them buy in bulk/.exec(t);
    ok(m && m[1] === F(BN.pow10(Math.round(Math.log10(1000)))) , 'Grip bulk threshold rounds like the Reach stages (' + (m && m[1]) + ')');
  }
  ok(rowOf(R.parts, 'awaken', 'Awaken') === undefined || rowOf(R.parts, 'awaken', 'Awaken').indexOf('Reach the limit') < 0, 'the Awaken row does not say "Reach the limit"');
  { const s = copy(S.parts); buildTo(s, B.PARTS.length); const r = rowOf(render(s), 'awaken', 'Awaken'); eq(r, 'not ready: it needs ' + F(BN.pow10(B.CAP_E)) + ' Ticks held', 'the Awaken row in its own words'); }
  /* the speed breakdown multiplies back to the Heart Gear's turns per second; the Tick sources to the Tick bonus */
  Object.keys(ALL).forEach(k => {
    const s = ALL[k];
    if (!s.pawl) return;
    const M = I.mods(s), h = s.trains.main[0];
    const ow = M.noOverwind ? 1 : s.overwind.active > 0 ? B.OVERWIND.mult * M.owPow : 1 + (B.OVERWIND.mult * M.owPow - 1) * M.owShare;
    const oil = (M.noOil || M.noGlobals || !s.globals.oil) ? 1 : Math.pow(B.GLOBALS.oil.per + M.oilBase, s.globals.oil);
    const parts = BN.from(B.GEARS[0].baseSpeed * h.lvl).mul(h.teeth.add(1).pow(B.TEETH_EXP)).mul(oil).mul(M.speed).mul(M.speedRule).mul(ow).mul(sim.timeMul(s, 'main'));
    const whole = sim.speed(s, 'main', 0).mul(sim.timeMul(s, 'main'));
    ok(whole.isZero() || Math.abs(parts.log10() - whole.log10()) < 1e-9, k + ': level × teeth × Oil × other speed × game speed = the Heart Gear\'s turns per second');
    eq(rowOf(R[k], 'gains', 'Game speed'), X(sim.timeMul(s, 'main')), k + ': game speed row');
    eq(rowOf(R[k], 'gains', 'From its teeth'), X(h.teeth.add(1).pow(B.TEETH_EXP)), k + ': teeth row');
    let p = BN.ONE;
    GD.tickSources(s).forEach(x => { p = p.mul(x[1]); });
    ok(Math.abs(p.log10() - M.tick.log10()) < 1e-9, k + ': the named Tick sources multiply back to the Tick bonus (' + p.log10() + ' vs ' + M.tick.log10() + ')');
    const row = rowOf(R[k], 'gains', 'Other Tick bonuses');
    ok(row === 'none yet' ? !M.tick.gt(1.0005) : row.indexOf(X(M.tick)) === 0, k + ': Other Tick bonuses row starts with the total');
  });
  /* rows keep their shape through a Rewind and a Temper, so an open sheet does not jump while automation runs */
  {
    const shape = (s, id) => GD.topics.find(t => t.id === id).body(s).map(b => b.p !== undefined ? 'p' : b.h !== undefined ? 'h' : b.rule !== undefined ? 'r' : b.list ? 'l' + b.list.length : 'n' + b.now.map(r => r[0]).join('|')).join('/');
    /* the Mechanism's sticky row flags (32-mech.js): a gear row once shown keeps its place */
    const mechSeen = s => s.trains.main.forEach((g, i) => { if (g.lvl > 0 || I.sim.unlocked(s, 'main', i)) { s.seen = s.seen || {}; s.seen['mech:g' + i] = true; } });
    ['rewound', 'parts', 'awoken'].forEach(k => {
      const s = copy(ALL[k]);
      if (I.challenge.active(s) && I.challenge.active(s).kind === 'journey') return;
      mechSeen(s);
      const before = { gains: shape(s, 'gains'), temper: shape(s, 'temper'), buttons: shape(s, 'buttons'), cascade: shape(s, 'cascade') };
      give(s, 'ticks', B.REWIND_AT * 4); act(s, { k: 'rewind' }); run(s, 1);
      Object.keys(before).forEach(id => eq(shape(s, id), before[id], k + ': ' + id + ' keeps its shape through a Rewind'));
      buyTo(s, 0, I.sim.cap(s, 0)); const mid = shape(s, 'temper'); act(s, { k: 'temper', i: 0 });
      eq(shape(s, 'temper'), mid, k + ': temper keeps its shape through a Temper');
      eq(shape(s, 'buttons'), before.buttons, k + ': buttons keeps its shape at and after a cap');
    });
  }
  /* readable figures */
  ['parts', 'lucid', 'awoken'].forEach(k => {
    const v = rowOf(R[k], 'reading', 'Its bar');
    ok(!v || !/at 0% of/.test(v), k + ': no "0%" of the target');
    const ws = rowOf(R[k], 'workshop', 'Cog Memory');
    ok(!ws || !/^Ticks (×\S+) now; after paying .* \1$/.test(ws), k + ': no "after paying" that changes nothing');
  });
  ok(Object.keys(ALL).every(k => Object.keys(R[k]).every(id => !/orders of magnitude|dearer|not in the sum|one game step/.test(R[k][id].body.map(b => blockTexts(b).join(' ')).join(' ')))), 'one set of words: powers of ten, more expensive, payout, how often the game updates');
  /* the Masterworks card's text follows BAL, like the Guide */
  {
    const ws = fs.readFileSync(src('33-workshop.js'), 'utf8');
    ok(ws.indexOf('a thousandfold more Cogs') < 0, 'the Masterworks card no longer types its growth into the text');
  }
}

/* ====================================================================== */
section('the Clocktower');
{
  const T = I.tower, F = x => I.fmt(x), X = x => '×' + I.fmt(x), FI = x => I.fmt(x, { int: true });
  const tx = (k, id) => textOf(R[k], id);
  const topic = id => GD.topics.find(t => t.id === id);
  eq(topic('strike').whyOf(S.fresh), 'Opens later in the Menagerie.', 'a locked tower entry names only the Menagerie before Lucid');
  ok(topic('bells').whyOf(S.lucid).indexOf('Clocktower') >= 0, 'once Lucid it says where the Hours are struck');
  ok(tx('awoken', 'dreams').indexOf('a lamp for each Dream') >= 0 && tx('lucid', 'dreams').indexOf('The Clocktower is open') >= 0, 'the Dreams topic points at the Clocktower');
  ok(!Object.keys(ALL).some(k => /Clocktower[^.]*(not built|future expansion)/i.test(tx(k, 'dreams'))), 'no topic calls the Clocktower unbuilt');
  ['tower1', 'tower2', 'tower4'].forEach(k => {
    const s = ALL[k], r = R[k];
    eq(rowOf(r, 'swings', 'A swing now would add'), F(T.swingPreview(s)) + ' Strokes', k + ': swing row is I.tower.swingPreview');
    eq(rowOf(r, 'swings', TB.WHEELS[0].name), 'level ' + s.tower.wheels[0].lvl + ', multiplier ' + X(T.wheelMult(s, 0)) + '; next level ' + FI(T.wheelCost(s, 0, 1)) + ' Sparks', k + ': wheel row');
    eq(rowOf(r, 'strike', 'Chimes you hold'), FI(s.res.chimes), k + ': Chimes row');
  });
  {
    const s = copy(S.tower1);
    s.tower.strokes = BN.from(TB.HOURS[1].at).mul(3); I.dirty(s);
    const v = rowOf(render(s), 'strike', 'A Strike now pays');
    ok(v.indexOf(FI(T.chimeGain(s))) === 0, 'the Strike row is I.tower.chimeGain: ' + v);
    const c = copy(s); c.res.chimes = BN.ZERO; act(c, { k: 'strike' });
    ok(c.res.sparks.isZero() && c.tower.strokes.isZero() && c.tower.wheels.every(w => w.lvl === 0) && c.tower.swings === 0, 'a Strike takes Sparks held, wheels, Strokes and the swing count');
    eq(JSON.stringify(c.creatures), JSON.stringify(s.creatures), 'a Strike keeps every creature');
    ok(c.tot.sparks.eq(s.tot.sparks) && c.built === s.built && c.res.ticks.eq(s.res.ticks), 'a Strike keeps the Sparks ever struck, the body and the run');
  }
  /* after the last built Hour: said plainly, nothing offered as a target */
  eq(S.tower8.tower.hour, TB.HOURS_BUILT, 'the last rung of the ladder is the last built Hour');
  ok(tx('tower8', 'strike').indexOf('Hour ' + TB.HOURS[TB.HOURS_BUILT].roman + ' onward is still being built.') >= 0, 'the Strike topic says what is not built');
  eq(rowOf(R.tower8, 'strike', 'This Hour'), 'Hour ' + TB.HOURS[TB.HOURS_BUILT].roman + ' onward is still being built.', 'no unbuilt target');
  ok(rowOf(R.tower8, 'strike', 'Minute hand') === undefined && rowOf(R.tower8, 'strike', 'A Strike now pays') === undefined, 'no progress toward an unbuilt Hour');
  Object.keys(ALL).forEach(k => TB.HOURS.slice(TB.HOURS_BUILT).forEach(h => ok(R[k].strike.body.every(b => blockTexts(b).join(' ').indexOf(h.name) < 0), k + ': unbuilt Hour ' + h.roman + ' is not named')));
  /* Pendulum */
  eq(rowOf(R.tower1, 'pendulum', 'Switch'), 'on', 'Pendulum switch row');
  eq(rowOf(R.tower1, 'pendulum', 'Length'), TB.LENGTHS[1].name, 'Pendulum length row');
  eq(rowOf(R.tower1, 'pendulum', 'It swings at'), F(BN.pow10(B.CAP_E + TB.LENGTHS[1].past)) + ' Ticks earned this Awakening, after ' + (m => m)('1 minute 30 seconds'), 'the swing mark is the limit plus the length');
  {
    /* the length is measured in Ticks earned, with Awaken ready; the stall clock is held fresh */
    const tryAt = d => {
      const s = copy(S.tower1);
      buildTo(s, B.PARTS.length);
      s.res.ticks = BN.pow10(B.CAP_E + 1); s.tot.ticksAwaken = BN.pow10(B.CAP_E + TB.LENGTHS[1].past + d);
      s.time.awaken = Math.max(s.time.awaken, TB.LENGTHS[1].secs);
      s.tower.pend.bestT = s.time.awaken; s.tower.pend.bestE = s.tot.ticksAwaken.log10(); I.dirty(s);
      return quiet(() => T.pendTry(s));
    };
    ok(!tryAt(-1) && tryAt(1), 'the Pendulum swings on Ticks earned this Awakening, past the length\'s mark');
  }
  ok(tx('tower1', 'away').indexOf('Pendulum keeps swinging') >= 0 && tx('ringing', 'away').indexOf('Pendulum keeps swinging') < 0, 'away: the Pendulum swings outside challenges only');
  {
    const s = copy(S.tower1), n = s.tower.swingsTotal;
    /* what a real player brings to the tower: every creature, the Journeys walked and most of a Mind (this state was only handed Lucid) */
    B.CREATURES.forEach(c => { s.creatures[c.id] = true; });
    B.JOURNEYS.forEach(j => { s.journeys.done[j.id] = true; });
    B.MIND.forEach(m => { s.mind[m.id] = true; });
    I.dirty(s);
    s._offline = true; run(s, 3600); delete s._offline;
    ok(s.tower.swingsTotal > n, 'the Pendulum does swing in a muted offline-style run (' + n + ' -> ' + s.tower.swingsTotal + ')');
  }
  /* Complications */
  eq(rowOf(R.tower2, 'complications', 'Slots'), 'Moonphase', 'slot row');
  eq(rowOf(R.tower2, 'complications', 'Moonphase next swing'), X(T.moon(S.tower2).mult), 'moon row is I.tower.moon');
  ok(rowOf(R.tower2, 'complications', 'Tourbillon').indexOf('not mounted') === 0, 'an owned, unmounted Complication');
  ok(rowOf(R.tower2, 'complications', 'Fusee').indexOf('not bought') === 0, 'an unbought Complication shows its price');
  {
    const s = copy(S.tower2), wear = s.tower.comps.moonphase.wear, chimes = s.res.chimes;
    act(s, { k: 'compMount', id: null, slot: 0 });
    act(s, { k: 'compMount', id: 'moonphase', slot: 0 });
    ok(wear > 0 && s.tower.comps.moonphase.wear === wear && s.res.chimes.eq(chimes), 'swapping costs nothing and keeps the wear');
  }
  /* Bells */
  {
    const q = T.quarter(S.tower3);
    eq(rowOf(R.tower3, 'bells', 'Pips lit'), q.pos + ' of ' + TB.QUARTER_EVERY, 'pips row is I.tower.quarter');
  }
  /* Peal */
  eq(rowOf(R.ringing, 'peals', 'Ringing'), TB.CHANGES.slice(0, TB.PEAL_MIN).map(c => c.name).join(', '), 'ringing row');
  eq(rowOf(R.ringing, 'peals', 'Score now'), F(T.pealScore(C.ringing)), 'score row is I.tower.pealScore');
  eq(rowOf(R.tower4, 'peals', 'Your bonus'), 'Chimes ' + X(T.pealBonus(S.tower4)), 'bonus row is I.tower.pealBonus');
  {
    const best = 500, want = TB.PEAL_SHARE * Math.pow(best, TB.PEAL_POW);
    ok(Math.abs(T.pealShare(best) - want) < 1e-9, 'a best adds PEAL_SHARE × best ^ PEAL_POW, as stated');
  }
  /* what a Strike pays stops growing: the text gives the cap, the row says when it is reached */
  {
    const s = copy(S.tower4);
    ok(tx('tower4', 'strike').indexOf('never count for more than ' + X(TB.OVERSHOOT_MAX)) >= 0, 'the overshoot cap is stated');
    s.tower.strokes = BN.from(T.hourAt(s)).mul(1e30); I.dirty(s);
    const pay = T.chimeGain(s), row = rowOf(render(s), 'strike', 'A Strike now pays');
    s.tower.strokes = s.tower.strokes.mul(1e30); I.dirty(s);
    ok(T.chimeFull(s) && T.chimeGain(s).eq(pay) && /more Strokes add nothing/.test(row), 'past the cap more Strokes pay no more: ' + row);
    ok(!/add nothing/.test(rowOf(R.tower1, 'strike', 'A Strike now pays')), 'and the row does not say so before');
  }
  /* Hour V: two slots */
  eq(rowOf(R.tower5, 'complications', 'Slots'), 'Moonphase, Tourbillon', 'both slots listed');
  ok(tx('tower5', 'complications').indexOf('You have ' + T.slotsOpen(S.tower5) + ' slots') >= 0, 'the slot count is I.tower.slotsOpen');
  /* Hour VI: every row is the game's own, and what the text says about crossing is what a swing does */
  {
    const s = S.tower6, m = T.march(s), next = m.list.find(c => c.next);
    ok(rowOf(R.tower6, 'procession', 'Next to cross').indexOf(next.name) === 0 && next.id === 'fox', 'next row is I.tower.march: ' + next.name);
    m.list.forEach(c => {
      const row = rowOf(R.tower6, 'procession', c.name);
      ok(row.indexOf(c.text) >= 0 && row.indexOf(c.nextText) >= 0 && row.indexOf(FI(c.cost)) >= 0, 'row of the ' + c.name + ': ' + row);
    });
    TB.MARCH.forEach(d => { if (d.add && d.role !== 'echo') ok(tx('tower6', 'procession').indexOf(d.text(d.add)) >= 0, 'untrained ' + d.id + ' stated'); });
    const c = copy(s), crossed = [];
    const swing = secs => { c.time.awaken = secs; I.dirty(c); const e = quiet(() => T.swing(c)); if (e.march) crossed.push(e.march.id); };
    swing(TB.ARC_SECS / 4);
    ok(crossed.length === 0 && /% of the way over/.test(rowOf(render(c), 'procession', 'Next to cross')), 'a quick Awaken carries a creature only part of the way');
    act(c, { k: 'marchMove', id: 'whale', to: 0 });
    for (let k = 0; k < B.CREATURES.length; k++) swing(TB.ARC_SECS * TB.ARC_MAX);
    eq(crossed[0], 'fox', 'the one part of the way over goes first, whatever the new order');
    eq(new Set(crossed).size, B.CREATURES.length, 'one creature a wide swing, each once a round');
    ok(c.tower.march.gone.length === 0, 'then a new round begins');
    const u = copy(s), lvl = u.tower.march.lvl.whale;
    act(u, { k: 'marchMove', id: 'whale', to: 0 });                       // first in the order: nobody lends it anything
    const whale = T.march(u).list[0];
    ok(lvl > 0 && whale.id === 'whale' && Math.abs(whale.amt - TB.MARCH.find(d => d.id === 'whale').add * (1 + TB.MARCH_UP * lvl)) < 1e-9, 'a level adds its share of the untrained part');
    const order = JSON.stringify(u.tower.march.order);
    strikeOnce(u);
    ok(JSON.stringify(u.tower.march.order) === order && u.tower.march.lvl.whale === lvl, 'a Strike keeps the order and the training');
  }
  /* the Strike list no longer repeats what an upgrade can change; the Bells read the live figure */
  eq(rowOf(R.deepall, 'bells', 'The next swing').indexOf(X(T.quarterMult(C.deepall))) >= 0 && T.quarterMult(C.deepall) > TB.QUARTER_MULT, true, 'the Bells after the deeper Dream of Silence');
  ok(tx('deepall', 'bells').indexOf('counts ' + X(T.quarterMult(C.deepall))) >= 0, 'and in the text');
  /* Hour VII */
  ['tower7', 'tower8', 'deepsmall', 'deephand', 'deepall'].forEach(k => {
    const s = ALL[k], n = T.ninth(s);
    eq(rowOf(R[k], 'ninth', 'Level'), FI(n.lvl), k + ': Ninth level row');
    eq(rowOf(R[k], 'ninth', 'Turns made'), F(n.turns), k + ': turns row');
    eq(rowOf(R[k], 'ninth', 'All ' + B.GEARS.length + ' gears run'), X(n.x) + ' as fast', k + ': the drive row');
    eq(rowOf(R[k], 'gains', 'The Ninth Gear\'s part of that'), X(n.x), k + ': the same figure in the gains topic');
    ok(rowOf(R[k], 'ninth', 'Next level').indexOf(F(n.cost) + ' Ticks') === 0, k + ': price row');
    const want = n.turns.add(1).pow(TB.NINTH_POW);
    ok(n.stopped ? n.x.eq(1) : Math.abs(n.x.log10() - want.log10()) < 1e-9, k + ': the rule as stated');
  });
  ok(rowOf(R.deepsmall, 'ninth', 'Turns a minute').indexOf('none: ') === 0 && tx('deepsmall', 'away').indexOf('Ninth Gear keeps') < 0 && tx('tower7', 'away').indexOf('Ninth Gear keeps') >= 0, 'the Ninth Gear stands still where fewer gears turn');
  ok(rowOf(R.deephand, 'ninth', 'Buys its own levels').indexOf('held by') >= 0, 'no automation holds its buying');
  {
    const s = copy(S.tower7), n0 = T.ninth(s), secs = 100;
    s.tower.ninth.on = false; run(s, secs);
    ok(Math.abs(T.ninth(s).turns.sub(n0.turns).toNumber() / (TB.NINTH_SPEED * n0.lvl * secs) - 1) < 1e-6, 'it turns NINTH_SPEED times a second a level');
    const at = T.ninth(s); quiet(() => L.reset(s, 'awaken', { noGain: true })); strikeOnce(s);
    ok(T.ninth(s).turns.eq(at.turns) && T.ninth(s).lvl === at.lvl, 'neither an Awaken nor a Strike takes its turns or levels');
    give(s, 'ticks', T.ninth(s).cost.mul(10)); const earned = s.tot.ticksAwaken; act(s, { k: 'ninth' });
    ok(s.tot.ticksAwaken.eq(earned), 'paying for a level leaves the Ticks earned alone');
  }
  /* Hour VIII */
  B.DREAMS.forEach(d => ok(tx('tower8', 'deeper').indexOf(d.name + ', ' + F(BN.pow10(d.deep.goalE)) + ' Ticks: ' + d.deep.reward) >= 0, d.name + ': its second goal and reward'));
  ['tower8', 'deepsmall', 'deepall'].forEach(k => {
    const c = T.deepCount(ALL[k]);
    ['deeper', 'dreams'].forEach(id => eq(rowOf(R[k], id, 'Deeper Dreams cleared'), c.n + ' of ' + c.of, k + '/' + id + ': deeper count row'));
  });
  ok(rowOf(R.tower8, 'deeper', 'Open to start now').split(/, | and /).length === B.DREAMS.length, 'all are open at once: ' + rowOf(R.tower8, 'deeper', 'Open to start now'));
  {
    const a = I.challenge.active(C.deepsmall);
    ['deeper', 'dreams'].forEach(id => ok(a.deep && rowOf(R.deepsmall, id, 'Underway').indexOf(F(BN.pow10(a.goalE))) >= 0, id + ': a deeper Dream underway shows its own goal'));
    eq(rowOf(R.deepsmall, 'awaken', 'Awaken'), 'not during a Dream: clear or leave it first', 'the Awaken row in a deeper Dream');
    const s = copy(C.deepsmall), M0 = I.mods(s).sparks;
    buildTo(s, B.PARTS.length); s.res.ticks = BN.pow10(B.CAP_E + 1); I.dirty(s);
    ok(!L.canAwaken(s), 'an Awaken is refused inside a Dream once Lucid');
    s.tot.ticksAwaken = BN.pow10(a.goalE + 1); run(s, 0.05);
    ok(s.dreams.deep[a.def.id] && s.lucid && s.dreams.done[a.def.id] && s.built === B.PARTS.length && I.mods(s).sparks.eq(M0), 'a deeper clear keeps the first, wipes nothing and does not double Sparks');
  }
  /* what the deeper rewards and the tower add shows wherever a topic adds it up */
  ok(tx('deepall', 'complications').indexOf('as strong') >= 0 && T.strengthFull(C.deepall, 'repeater', 0) > 1, 'the worn-in list counts the deeper Dream of Fog');
  ok(tx('deepall', 'gains').indexOf('a deeper Dream raise') >= 0 && tx('tower8', 'gains').indexOf('a deeper Dream') < 0, 'the power on the payout names the deeper Dream only when it is one');
  ok(tx('deepsmall', 'gains').indexOf(I.challenge.active(C.deepsmall).def.name + ' and the Hours') < 0, 'a Dream that does not touch the power is not blamed for it');
  /* 1e(whole limit) Ticks earned: the Lucid factor is exactly one there */
  ['tower6', 'deepall'].forEach(k => {
    const s = copy(ALL[k]); buildTo(s, B.PARTS.length); s.res.ticks = BN.pow10(B.CAP_E); s.tot.ticksAwaken = BN.pow10(Math.floor(B.CAP_E)); I.dirty(s);
    const at = L.sparkGain(s); s.res.ticks = BN.pow10(B.CAP_E - 5); I.dirty(s);
    ok(at.gt(0) && rowOf(render(s), 'awaken', 'Sparks it would strike').indexOf(FI(at)) === 0, k + ': the Sparks row at the limit is what an Awaken there pays, the tower\'s share included: ' + FI(at));
  });
}

/* ====================================================================== */
section('text follows BAL when it is retuned');
{
  const probes = [
    [B, 'TEMPER_DROP', 7, 'temper', 'mid', v => 'back to level ' + v],
    [B, 'TEMPER_GAIN', 13, 'temper', 'mid', v => 'per turn becomes ×' + v],
    [B, 'UNLOCK_LVL', 12, 'cascade', 'mid', v => 'reaches level ' + v],
    [B, 'WARP_DRAIN_GROWTH', 700, 'lungs', 'parts', v => '×' + v + ' the step below'],
    [B, 'AUTO_OH_PACE_FRAC', 0.7, 'overhaul', 'parts', v => Math.floor(v * 100) + '% of it'],
    [B, 'REWIND_AT', 3e10, 'rewind', 'rewound', v => 'needs ' + I.fmt(v) + ' Ticks'],
    [B.OVERWIND, 'mult', 4, 'overwind', 'pawl', v => 'Speed is ×' + v],
    [B.GOLDEN, 'life', 17, 'overwind', 'pawl', v => 'for ' + v + ' seconds'],
    [B, 'TEETH_EXP', 0.5, 'cascade', 'mid', v => 'to the power ' + v],
    [B, 'BP_DIV', 20, 'overhaul', 'parts', v => 'Every ' + v + ' more zeros'],
    [B, 'DREAM_SPARK_MULT', 3, 'dreams', 'awoken', v => 'strikes ×' + v + ' the Sparks'],
    [TB, 'WHEEL_UNLOCK_LVL', 7, 'swings', 'lucid', v => 'reaches level ' + v],
    [TB, 'DEPTH_DIV', 170, 'swings', 'lucid', v => 'every ' + v + ' more zeros'],
    [TB, 'OVERSHOOT_POW', 0.4, 'strike', 'lucid', v => 'to the power ' + v],
    [TB, 'STALL_SECS', 45, 'pendulum', 'tower1', v => 'in ' + v + ' seconds'],
    [TB, 'WEAR_MIN', 0.7, 'complications', 'tower2', v => 'from ' + Math.round(v * 100) + '% new'],
    [TB, 'QUARTER_MULT', 9, 'bells', 'tower3', v => 'counts ×' + v],
    [TB, 'PEAL_SHARE', 0.03, 'peals', 'tower4', v => 'adds ' + Math.round(v * 100) + '%'],
    [TB, 'OVERSHOOT_MAX', 7, 'strike', 'lucid', v => 'for more than ×' + v],
    [TB, 'MARCH_MAX', 9, 'procession', 'tower6', v => 'up to level ' + v],
    [TB, 'MARCH_COST', 333, 'procession', 'tower6', v => 'costs ' + v + ' Chimes'],
    [TB, 'MARCH_UP', 0.35, 'procession', 'tower6', v => 'adds ' + Math.round(v * 100) + '% of the untrained part'],
    [TB, 'NINTH_SPEED', 7, 'ninth', 'tower7', v => 'makes ' + v * 60 + ' turns a minute'],
    [B.DREAMS.map(d => d.deep).find((d, k, all) => all.filter(x => x.goalE === d.goalE).length === 1), 'goalE', 1234, 'deeper', 'tower8', v => I.fmt(BN.pow10(v)) + ' Ticks']
  ];
  probes.forEach(([obj, key, v, id, k, want]) => {
    const old = obj[key];
    obj[key] = v;
    try {
      const t = GD.topics.find(x => x.id === id).body(ALL[k]).filter(b => !b.now).map(b => blockTexts(b).join(' ')).join('\n');
      ok(t.indexOf(want(v)) >= 0, key + ' = ' + v + ' shows in ' + id + ' as "' + want(v) + '"');
      ok(t.indexOf(want(old)) < 0, key + ': the old value ' + old + ' is gone from ' + id);
    } finally { obj[key] = old; }
  });
  eq(GD.errors.length, 0, 'no errors during the retune probes ' + JSON.stringify(GD.errors));
}

/* ====================================================================== */
section('every section of the tower has its ? button');
{
  const g = fs.readFileSync(src('39-guide.js'), 'utf8'), t = fs.readFileSync(src('36b-tower.js'), 'utf8');
  [['pend', 'pendulum'], ['comps', 'complications'], ['march', 'procession'], ['ninth', 'ninth'], ['deep', 'deeper'], ['peal', 'peals']].forEach(([c, id]) =>
    ok(g.indexOf("sel: '.tw-" + c + "', topic: '" + id + "'") >= 0 && t.indexOf("section('tw-" + c + "'") >= 0 && !!GD.topics.find(x => x.id === id), '.tw-' + c + ' opens ' + id));
}

/* ====================================================================== */
section('no number is typed into the text');
{
  const code = fs.readFileSync(src('38-guide-content.js'), 'utf8');
  /* string literals, skipping comments and regex literals */
  const strings = [];
  let i = 0, prev = '';
  while (i < code.length) {
    const c = code[i], d = code[i + 1];
    if (c === '/' && d === '/') { i = code.indexOf('\n', i); if (i < 0) break; continue; }
    if (c === '/' && d === '*') { i = code.indexOf('*/', i + 2) + 2; continue; }
    if (c === '/' && /[(,=:!&|?{};[]$/.test(prev)) {               // a regex literal
      i++; let cls = false;
      while (i < code.length && (code[i] !== '/' || cls)) { if (code[i] === '\\') i++; else if (code[i] === '[') cls = true; else if (code[i] === ']') cls = false; i++; }
      i++; prev = '/'; continue;
    }
    if (c === '\'' || c === '"' || c === '`') {
      let j = i + 1, out = '';
      while (j < code.length && code[j] !== c) { if (code[j] === '\\') { out += code[j + 1]; j += 2; } else out += code[j++]; }
      strings.push(out); i = j + 1; prev = 'x'; continue;
    }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  ok(strings.length > 200, 'found the string literals (' + strings.length + ')');
  /* the only digits allowed in text: button names that are literally on screen */
  const ALLOWED = ['×10', '×1', '+0%'];
  /* ...the formulas' own constant (the "1 +" in "(1 + teeth)", as the sim writes teeth.add(1) and 1 + Bell Cams) */
  ALLOWED.push('(1 + teeth)', '× (1 + ');
  /* ...and state keys that are never shown */
  const KEYS = ['mech:g1', 'd4', 'd8'];
  const bad = strings.filter(t => { if (KEYS.indexOf(t) >= 0) return false; let u = t; ALLOWED.forEach(a => { u = u.split(a).join(''); }); return /\d/.test(u); });
  eq(JSON.stringify(bad), '[]', 'no digits in string literals outside ' + JSON.stringify(ALLOWED));
  /* number words that would hide a balance value */
  const words = strings.filter(t => /\bhalf\b|\bquarter\b|\bthirds?\b(?! reset)|\bninety\b|\btwenty\b|\bfifty\b|\bhundred\b/i.test(t));
  eq(JSON.stringify(words), '[]', 'no balance-tied number words');
  /* and nothing in the rendered output reads like advice */
  const ADVICE = /\b(you should|we recommend|best (to|buy|choice)|buy this|worth buying|don't buy|do not buy|prioriti[sz]e)\b/i;
  Object.keys(ALL).forEach(k => GD.topics.forEach(t => {
    const all = R[k][t.id].body.map(b => blockTexts(b).join(' ')).join(' ');
    ok(!ADVICE.test(all), k + '/' + t.id + ': no buying advice');
  }));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
