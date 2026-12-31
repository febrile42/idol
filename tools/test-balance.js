#!/usr/bin/env node
/* idol: the pacing, played out by tools/bot.js and held to tools/balance.json. Slow (minutes), so CI runs it as a job of its own.

   node tools/test-balance.js            check
   node tools/test-balance.js --update   write what was measured into balance.json (after a balance change that is meant; say so in PACING.md)

   Three games from the first Tick to Lucid; two of them go on to Hour IV, then to Hour VIII and through the eight deeper Dreams in the
   Menagerie's order; every Peal of two to five changes is rung from Hour IV.
   The bot is seeded, so a run repeats itself exactly on one Node version. The tolerance is for the last digits of Math.pow on another,
   which can move a purchase, and for small changes that are not worth a new table.

   Two kinds of check: the rules at the bottom hold whatever the numbers are; the numbers must stay within the tolerance. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const FILE = path.join(__dirname, 'balance.json'), UPDATE = process.argv.includes('--update');
const want = JSON.parse(fs.readFileSync(FILE, 'utf8'));
['00-bignum', '01-format', '02-balance'].forEach(f => require('../src/' + f + '.js'));
const IDS = globalThis.IDOL.BAL.TOWER.CHANGES.map(c => c.id), DREAMS = globalThis.IDOL.BAL.DREAMS.map(d => d.id);
const MAX_WAIT = 20 * 60, DEEP_MIN = 60, DEEP_MAX = 3600;      // seconds: a purchase past Hour IV; a deeper Dream is never skipped and never a wall
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'idol-balance-'));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

/* ---------- the runs: at most one a core at a time ---------- */
let free = +process.env.SLOTS || Math.max(1, os.cpus().length - (process.env.CI ? 0 : 1));       // SLOTS=n: fewer, beside other work
const queue = [];
function next() { if (free > 0 && queue.length) { free--; queue.shift()(); } }
/* first: ahead of the Peals waiting. The games are one long chain each, and the Peals fill the other cores */
function bot(args, env, first) {
  return new Promise((done, fail) => {
    queue[first ? 'unshift' : 'push'](() => {
      let out = '';
      const p = spawn(process.execPath, [path.join(__dirname, 'bot.js'), '--line', '--quiet'].concat(args), { env: Object.assign({}, process.env, env) });
      p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
      p.on('error', fail);
      p.on('close', code => {
        free++; next();
        const l = /^BALANCE (.*)$/m.exec(out);
        if (l) done(JSON.parse(l[1])); else fail(new Error('bot ' + args.join(' ') + ' ended with ' + code + '\n' + out.slice(-1500)));
      });
    });
    next();
  });
}
function choose(ids, n) { return n === 0 ? [[]] : ids.length < n ? [] : choose(ids.slice(1), n - 1).map(r => [ids[0]].concat(r)).concat(choose(ids.slice(1), n)); }

/* ---------- checks ---------- */
let bad = 0;
const got = { tolerance: want.tolerance, games: {}, peals: {} };
function ok(c, m) { if (!c) { bad++; console.log('FAIL ' + m); } }
function near(x, w, m) { if (!UPDATE) ok(typeof w === 'number' && Math.abs(x - w) <= w * want.tolerance, m + ': ' + x + ', expected ' + w + ' within ' + want.tolerance * 100 + '%'); }
const h = secs => secs === null ? '-' : Math.floor(secs / 3600) + ':' + String(Math.floor(secs / 60) % 60).padStart(2, '0');

async function game(name, seed, env, tower) {
  const save = path.join(tmp, name), w = want.games[name] || {}, g = got.games[name] = {};
  const r = await bot(['--policy', 'greedy', '--until', 'lucid', '--max-hours', '60', '--seed', seed, '--save-at', 'lucid', '--save-file', save + '-lucid.json'], Object.assign({ NO_STALL_STOP: '1' }, env));     // a long quiet stretch is measured below, not a reason to stop
  ok(!r.stalled, name + ' stalled: ' + r.stalled);
  Object.keys(r.marks).forEach(k => { ok(r.marks[k] !== null, name + ' never reached: ' + k); g[k] = r.marks[k]; near(g[k], w[k], name + ' ' + k + ' (s)'); });
  /* the Vertebrae: one at a time, a minute apart at least */
  let gap = 0;
  ok(r.verts.length > 0 && r.verts[0][0] === 1, name + ': the Spine lights one Vertebra (' + JSON.stringify(r.verts[0]) + ')');
  r.verts.forEach((v, k) => {
    if (!k) return;
    const d = v[1] - r.verts[k - 1][1]; gap = Math.max(gap, d);
    ok(v[0] === r.verts[k - 1][0] + 1 && d >= 60, name + ': Vertebra ' + v[0] + ' lights ' + d + ' s after ' + r.verts[k - 1][0] + ', and they should come one at a time');
  });
  g.vertebrae = r.verts.length; g.longestVertebraGap = gap;
  near(g.vertebrae, w.vertebrae, name + ' Vertebrae in the first Awakening'); near(gap, w.longestVertebraGap, name + ' longest wait for a Vertebra (s)');
  g.longestQuiet = r.quiet[0];
  near(g.longestQuiet, w.longestQuiet, name + ' longest time with nothing new before the first Awaken (s, from ' + h(r.quiet[1]) + ')');
  console.log(name + ': Spine ' + h(g.spine) + ', Head ' + h(g.head) + ', first Awaken ' + h(g.awaken) + ', Lucid ' + h(g.lucid) + '; ' + g.vertebrae + ' Vertebrae, longest wait ' + Math.round(gap / 60) + ' min; quiet for ' + Math.round(r.quiet[0] / 60) + ' min from ' + h(r.quiet[1]));
  if (!tower || !r.marks.lucid) return null;
  const t = await bot(['--load', save + '-lucid.json', '--until', 'hour4', '--max-hours', '8', '--len', 'short', '--seed', seed, '--save-at', 'hour4', '--save-file', save + '-hour4.json']);
  ok(!t.stalled && t.strikes.length === 4, name + ' struck ' + t.strikes.length + ' Hours of 4' + (t.stalled ? ', stalled: ' + t.stalled : ''));
  g.hours = t.strikes; t.strikes.forEach((x, k) => near(x, (w.hours || [])[k], name + ' Hour ' + (k + 1) + ' (s from Lucid)'));
  console.log(name + ': Hours I to IV at ' + t.strikes.map(x => (x / 60).toFixed(1)).join(' / ') + ' min from Lucid');
  if (t.strikes.length !== 4) return null;
  later(name, seed, save, t.strikes[3]);
  return save + '-hour4.json';
}
/* Hours V to VIII, then the deeper Dreams. Not waited for by the Peals. */
const laters = [];
function later(name, seed, save, from) { laters.push(late(name, seed, save, from)); }
async function late(name, seed, save, from) {
  const w = want.games[name] || {}, g = got.games[name], common = ['--seed', seed, '--len', 'short'];
  const t = await bot(['--load', save + '-hour4.json', '--past', from / 60, '--until', 'hour8', '--max-hours', '16', '--save-at', 'hour8', '--save-file', save + '-hour8.json'].concat(common), {}, true);
  ok(!t.stalled && t.strikes.length === 4, name + ' struck ' + t.strikes.length + ' Hours of 4 past Hour IV' + (t.stalled ? ', stalled: ' + t.stalled : ''));
  g.later = t.strikes; t.strikes.forEach((x, k) => near(x, (w.later || [])[k], name + ' Hour ' + (k + 5) + ' (s from Lucid)'));
  g.longestWait = t.wait;                              // for something to buy
  ok(t.wait <= MAX_WAIT, name + ': ' + Math.round(t.wait / 60) + ' min without a purchase past Hour IV, and it should be ' + MAX_WAIT / 60 + ' at most');
  console.log(name + ': Hours V to VIII at ' + t.strikes.map(x => (x / 60).toFixed(1)).join(' / ') + ' min from Lucid; longest wait for a purchase ' + Math.round(t.wait / 60) + ' min');
  if (t.strikes.length !== 4) return;
  const d = await bot(['--load', save + '-hour8.json', '--until', 'deep', '--max-hours', '8'].concat(common), { NO_STALL_STOP: '1' }, true);
  g.deeper = {};
  DREAMS.forEach(id => {
    const x = d.deep[id];
    ok(x !== undefined, name + ' never cleared the deeper Dream ' + id);
    if (x === undefined) return;
    g.deeper[id] = x;                                  // written down, not held to the tolerance: at the end a climb creeps, and one zero can be ten minutes
    ok(x >= DEEP_MIN && x <= DEEP_MAX, name + ' cleared the deeper Dream ' + id + ' in ' + x + ' s, and it should take ' + DEEP_MIN + ' to ' + DEEP_MAX);
  });
  console.log(name + ': deeper Dreams, minutes: ' + DREAMS.map(id => id + ' ' + (d.deep[id] === undefined ? '-' : (d.deep[id] / 60).toFixed(1))).join(', '));
}

async function peals(save) {
  const sets = [2, 3, 4, 5].reduce((l, n) => l.concat(choose(IDS, n)), []);
  const best = {};
  await Promise.all(sets.map(async set => {
    const r = await bot(['--load', save, '--until', 'peal', '--max-hours', '1', '--seed', '1'], { PEAL: set.join(',') });
    if (!r.peal) { ok(false, 'the Peal ' + set + ' was not rung'); return; }
    set.forEach(id => { if (!best[id] || r.peal.score > best[id][0] || r.peal.score === best[id][0] && String(set) < String(best[id][1])) best[id] = [r.peal.score, set]; });
  }));
  if (IDS.some(id => !best[id])) { ok(false, 'a change was in no Peal'); return; }
  IDS.forEach(id => { got.peals[id] = best[id][0]; near(best[id][0], want.peals[id], 'best Peal with ' + id); console.log('  ' + id.padEnd(8) + String(best[id][0]).padStart(5) + '  ' + best[id][1].join(' + ')); });
  const uses = {};
  IDS.forEach(id => { uses[best[id][1]] = (uses[best[id][1]] || 0) + 1; });
  const most = Math.max(...Object.values(uses));
  console.log(sets.length + ' Peals: ' + Object.keys(uses).length + ' different ones hold the nine records');
  /* what went wrong with the first design: one easy Peal was best for everything */
  ok(Object.keys(uses).length >= 5, 'at least five different Peals are needed for the nine records, not ' + Object.keys(uses).length);
  ok(most <= 4, 'no Peal holds more than four of the nine records (one holds ' + most + ')');
}

(async () => {
  const t0 = Date.now(), auto = { GREEDY_AUTO: '1', NO_HOLD: '1' };
  await Promise.all([game('hand-1', 1, {}, true).then(f => f ? peals(f) : ok(false, 'no save to ring the Peals from')), game('hand-2', 2, {}, true), game('auto-1', 1, auto, false)]);
  await Promise.all(laters);
  if (UPDATE && !bad) { fs.writeFileSync(FILE, JSON.stringify(got, null, 2) + '\n'); console.log('wrote ' + path.relative(process.cwd(), FILE)); }
  console.log('balance: ' + (bad ? bad + ' checks failed' : 'all checks passed') + ' in ' + Math.round((Date.now() - t0) / 1000) + ' s');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('FAIL ' + (e && e.stack || e)); process.exitCode = 1; });
