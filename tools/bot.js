#!/usr/bin/env node
/* idol — pacing bot. Loads the real logic files (src 00..07) and plays the game headlessly through
   I.act / I.sim only (state is read, never written), to measure how long each milestone takes.

   node tools/bot.js [--policy greedy|sloppy|auto] [--until rewind|overhaul|head|awaken|lucid]
                     [--max-hours N] [--step 0.25] [--quiet] [--json] [--verbose] [--seed N]

   greedy : an attentive, skilled player (acts every simulated second until automation exists).
   sloppy : a casual player (acts every 5 s, buys the cheapest thing (x10 / Max when it is a sliver of the pot), never Overwinds, ignores Golden Cogs).
   auto   : the casual hands of sloppy, but every automation the game grants is switched on with its DEFAULT settings and then
            left alone (that chore is no longer done by hand); warp is set to x2 once and left there until the Governor takes
            it; Dreams are started in menu order whenever the standing Next line points at one (so they chain after a clear).
   Env switches added for v0.3 (PACING.md "v0.3"): CHAIN=N (greedy/sloppy chain up to N more Dreams after a clear), DREAM_ORDER
   (default: the menu order, B.DREAMS), WARP_MODE=fixed2|x10|atbuild (players who do not follow the notches), NO_HOLD=1 (never switch
   auto-Overhaul off near the cap), GR_RW / GR_OH / SL_AUTO_RW / SL_AUTO_OH ('' = the shipped default), GOALLOG=file (the goal strip
   every 30 s). --line adds AUTOOH (auto-Overhaul cadence after the Right Arm) and DREAMS (Dreams started per Awakening).
   The Clocktower (v0.5): once Lucid every policy hands over to decideTower. --until hourN stops at the Nth Strike, peal after one Peal
   rung past Hour IV; a run that --loads a Lucid checkpoint counts --max-hours from there. --len short|medium|long (the Pendulum; 'off':
   by hand), --aw SECS (the least time between Awakens by hand, default 60), --comp a,b (bought and mounted in that order, the last one
   stays; 'none'; 'swap': buys all, mounts another every 10 minutes), --no-mind (never holds an Awakening for the last node of the Mind, worth
   50 orders a climb), --lazy SECS (looks at the game only this often). PEAL=a,b picks the changes of the Peal. --line adds TOWER, and
   BALANCE: the milestones as JSON, in seconds, for tools/test-balance.js.
   Past Hour IV (decideLate): rings five Peals, then plays both slots, upgrades, training, the Procession and the Workshop. --until deep stops when the
   deeper Dreams are cleared, --deep a,b clears only those, in that order. With --comp a,b both are mounted, a in the first slot. Each habit can be
   left out: --no-peal, --no-up, --no-train, --march default|early|late (one order throughout), --comp swap (another
   pair every 10 minutes), --swing-swap (changes both slots just before each swing), --wide beetle,owl (the Pendulum on Long only
   while one of these is next to cross), --no-workshop (buys no Workshop level by hand; up to Hour IV the bot never does). --park goes on growing the wheels at an Hour
   that is not built, --past MIN is the time from Lucid that a loaded save already has behind it, --curve MIN prints the Strokes that often.
   MARCH_LATE (0.56: how far the minute hand is when the order changes), HAND_SECS (1: how often the hand player acts in a Dream), GIVE_UP_MIN (30).
   Not shipped. DOM-free. */
'use strict';
const path = require('path');
const fs = require('fs');

/* ---------------------------------------------------------------- args */
function parseArgs(argv) {
  const o = { policy: 'greedy', until: 'lucid', maxHours: 6, step: 0.25, quiet: false, json: false, verbose: false, seed: 12345, help: false,
             sets: [], saveAt: null, saveFile: null, load: null, trace: false, line: false,
             len: 'short', aw: 60, comp: '', wide: '', lazy: 0, march: '', deep: '', past: 0, curve: 0 };
  for (let k = 0; k < argv.length; k++) {
    const a = argv[k];
    const val = () => { if (k + 1 >= argv.length) { die('missing value for ' + a); } return argv[++k]; };
    switch (a) {
      case '--policy': o.policy = val(); break;
      case '--until': o.until = val(); break;
      case '--max-hours': o.maxHours = +val(); break;
      case '--step': o.step = +val(); break;
      case '--seed': o.seed = +val(); break;
      case '--quiet': o.quiet = true; break;
      case '--json': o.json = true; break;
      case '--verbose': o.verbose = true; break;
      case '--set': o.sets.push(val()); break;                 // --set KEY=JSON   e.g. GEARS.1.baseCost=500  TEETH_EXP=0.5
      case '--save-at': o.saveAt = val(); break;               // rewind|overhaul|head|awaken : write a checkpoint when first reached
      case '--save-file': o.saveFile = val(); break;
      case '--load': o.load = val(); break;                    // start from a checkpoint written by --save-at
      case '--dream': o.dream = val(); break;
      case '--journey': o.journey = val(); break;               // with --load: start this Journey at once (probe)                  // with --load: replace the active Dream (probe one Dream from a post-Awaken checkpoint)
      case '--trace': o.trace = true; break;                   // print every purchase
      case '--line': o.line = true; break;
      case '--len': o.len = val(); break;
      case '--aw': o.aw = +val(); break;
      case '--no-mind': o.noMind = true; break;
      case '--comp': o.comp = val(); break;
      case '--no-up': o.noUp = true; break;
      case '--lazy': o.lazy = +val(); break;
      case '--no-peal': o.noPeal = true; break;
      case '--no-train': o.noTrain = true; break;
      case '--march': o.march = val(); break;
      case '--wide': o.wide = val(); break;
      case '--swing-swap': o.swingSwap = true; break;
      case '--no-workshop': o.noWorkshop = true; break;
      case '--deep': o.deep = val(); break;
      case '--park': o.park = true; break;
      case '--past': o.past = +val(); break;
      case '--curve': o.curve = +val(); break;
      case '--dump': o.dump = +val(); break;                   // print the main train every N simulated seconds                     // one-line milestone summary at the end
      case '-h': case '--help': o.help = true; break;
      default: die('unknown argument ' + a);
    }
  }
  if (['greedy', 'sloppy', 'auto', 'idle'].indexOf(o.policy) < 0) die('--policy must be greedy, sloppy or auto (idle exists only to self-test the stall detector)');
  if (['rewind', 'overhaul', 'head', 'awaken', 'lucid'].indexOf(o.until) < 0 && !/^(rw|oh|aw|parts|t|hour)\d+(\.\d+)?$|^peal$|^deep$/.test(o.until)) die('--until must be rewind|overhaul|head|awaken|lucid|rwN|ohN|awN|partsN|tSECS|hourN|peal|deep');
  if (o.saveAt && ['rewind', 'overhaul', 'head', 'awaken', 'lucid'].indexOf(o.saveAt) < 0 && !/^(rw|oh|aw|parts|t|hour)\d+(\.\d+)?$|^deep$/.test(o.saveAt)) die('--save-at must be rewind|overhaul|head|awaken|lucid|rwN|ohN|awN|partsN|tSECS|hourN|deep');
  if (!(o.maxHours > 0)) die('--max-hours must be > 0');
  if (!(o.step > 0)) die('--step must be > 0');
  return o;
}
function die(msg) { process.stderr.write('bot: ' + msg + '\n'); process.exit(2); }
const OPT = parseArgs(process.argv.slice(2));
if (OPT.help) {
  process.stdout.write('usage: node tools/bot.js [--policy greedy|sloppy|auto] [--until rewind|overhaul|head|awaken|lucid] [--max-hours N] [--step 0.25] [--quiet] [--json] [--verbose] [--seed N]\n');
  process.exit(0);
}

/* ---------------------------------------------------------------- load the real game */
const SRC = path.join(__dirname, '..', 'src');
['00-bignum.js', '01-format.js', '02-balance.js'].forEach(f => require(path.join(SRC, f)));
/* --set overrides apply before the engine files read anything */
for (const kv of OPT.sets) {
  const eq = kv.indexOf('=');
  if (eq < 1) die('--set wants KEY=VALUE, got ' + kv);
  const keys = kv.slice(0, eq).split('.'), raw = kv.slice(eq + 1);
  let v; try { v = JSON.parse(raw); } catch (e) { v = raw; }
  let o = globalThis.IDOL.BAL;
  for (let k = 0; k < keys.length - 1; k++) { o = o[keys[k]]; if (o === undefined) die('--set: no such key ' + kv.slice(0, eq)); }
  if (!(keys[keys.length - 1] in o)) die('--set: no such key ' + kv.slice(0, eq));
  o[keys[keys.length - 1]] = v;
}
['03-state.js', '04-sim.js', '05-layers.js', '06-body.js', '07-endgame.js', '08-tower.js', '10-save.js'].forEach(f => {
  const p = path.join(SRC, f);
  if (fs.existsSync(p)) require(p);
});
const I = globalThis.IDOL;
const BN = I.BN, B = I.BAL;

/* deterministic Math.random (Golden Cog timing lives in src) */
(function seedRandom(seed) {
  let a = (seed >>> 0) || 1;
  Math.random = function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})(OPT.seed);

/* ---------------------------------------------------------------- output */
const TEXT = OPT.json ? process.stderr : process.stdout;
const outBuf = [];
function say(line) { if (!OPT.quiet) put(line); }            // timeline and samples: silenced by --quiet
function put(line) { outBuf.push(line); if (outBuf.length >= 200) flush(); }   // always printed
function flush() { if (outBuf.length) { TEXT.write(outBuf.join('\n') + '\n'); outBuf.length = 0; } }
function fmtT(t) {
  t = Math.max(0, t);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = Math.floor(t % 60);
  return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}
function fmtN(x) { try { return I.fmt ? I.fmt(x, { notation: 'sci' }) : String(x); } catch (e) { return String(x); } }
function r2(x) { return Math.round(x * 100) / 100; }
function l10(bn) { const v = bn.log10(); return v === -Infinity ? -Infinity : v; }

/* ---------------------------------------------------------------- the game */
if (process.env.GOALLOG) fs.writeFileSync(process.env.GOALLOG, '');
const s = I.S = OPT.load ? I.save.parse(fs.readFileSync(OPT.load, 'utf8')) : I.newState(0);
if (OPT.dream) s.dreams.active = OPT.dream === 'none' ? null : OPT.dream;
I.dirty(s);
if (OPT.journey) { const m = s.res.miles; s.res.miles = I.BN.from('1e99'); I.act(s, { k: 'journey', id: OPT.journey }); s.res.miles = m; I.dirty(s); }
const policy = OPT.policy;
const GREEDY = policy === 'greedy';
const AUTO = policy === 'auto';                       // the casual player with every automation on at its defaults (decideAuto)
const TRAIN_IDS = Object.keys(B.TRAINS);
const L = I.layers, BODY = I.body, CH = I.challenge;
const MAX_T = OPT.maxHours * 3600 + (OPT.load && s.lucid ? s.time.played : 0);

const bot = {
  milestones: [], verts: [], seen: {}, samples: [],
  steps: 0, decisions: 0, acts: 0, denied: 0,
  lastResetT: 0, lastProgressT: 0, lastMilestoneT: 0, bestE: 0, bestET: 0, awkE: 0, awkET: 0,
  earned: BN.ZERO,                   // Cogs earned this Overhaul (summed from Rewind events: s.tot.cogs is all-time and swallows small additions)
  rewindCount: 0, overhaulCount: 0, awakenCount: 0, maxTemper: 0,
  jNext: {}, dNext: {}, jNextT: {},              // challenge id -> earliest counts.overhauls / counts.awakens at which to try again
  jAbandoned: 0, dAbandoned: 0,
  runE: [],                          // [t, log10 tot.ticksRewind] ring for the stall check
  stalled: false, reason: '', exception: null,
  gearSeen: {}, stopNow: false
};

bot.rewindCount = s.counts.rewinds; bot.overhaulCount = s.counts.overhauls; bot.awakenCount = s.counts.awakens;
bot.lastResetT = bot.lastProgressT = bot.lastMilestoneT = bot.bestET = bot.awkET = s.time.played;
bot.maxTemper = s.trains.main.reduce((m, g) => Math.max(m, g.temper), 0);
bot.peakRate = -Infinity; bot.peakRateT = 0;          // highest log10(Ticks/s) before Lucid
bot.buyT = [];                                        // times of purchases in the first run (dead-wait check)
bot.novel = [];                                       // times something new became buyable/unlocked in the first 5 minutes
bot.rewindsBeforeOverhaul = null;
bot.lastBuyT = s.time.played;
bot.slBudget = BN.ZERO;                               // sloppy: Blueprints it lets itself spend on body trains
bot.toRewind = [];                                    // seconds from run start to the Rewind threshold, first Overhaul only
function novel(what) { if (s.time.played <= 300) bot.novel.push([r2(s.time.played), what]); }
function trace(line) { if (OPT.trace) put('    ' + fmtT(s.time.played) + '  ' + line); }

function mark(name, always) {
  if (!always && bot.seen[name]) return;
  bot.seen[name] = true;
  const t = s.time.played;
  bot.milestones.push({ name: name, t: r2(t) });
  bot.lastMilestoneT = t;
  say('[' + fmtT(t) + '] ' + name);
}

/* actions go through I.act only */
function act(a) {
  const c = OPT.trace ? I.costOf(s, a) : null;
  const r0 = OPT.trace ? I.sim.rate(s, 'main') : null;
  bot.inAct = true;
  let ok;
  try { ok = I.act(s, a); } finally { bot.inAct = false; }
  if (ok) {
    bot.acts++;
    if (a.k !== 'setAuto') bot.lastBuyT = s.time.played;
    if (s.counts.rewinds === 0 && s.counts.overhauls === 0 && s.counts.awakens === 0 && ['gear', 'global', 'temper', 'pawl'].indexOf(a.k) >= 0) bot.buyT.push(s.time.played);
    if (OPT.trace && a.k !== 'setAuto') trace(a.k + (a.kind ? ' ' + a.kind : '') + (a.t && a.t !== 'main' ? ' ' + a.t : '') + (a.i !== undefined ? ' #' + a.i : '') + (a.id ? ' ' + a.id : '') + (typeof ok === 'number' ? ' x' + ok : '') + (c ? '  for ' + fmtN(c.amt) + ' ' + c.res : '') + '   [rate 1e' + r2(I.sim.rate(s, 'main').log10()) + ' x' + r2(I.sim.rate(s, 'main').div(r0.max(1e-300)).toNumber()) + ']');
  } else { bot.denied++; if (process.env.DEBUG_DENY) put('    DENY ' + fmtT(s.time.played) + ' ' + JSON.stringify(a)); }
  return ok;
}
function can(a) { return I.can(s, a); }
function costLog(a) { const c = I.costOf(s, a); return c ? c.amt.log10() : -Infinity; }

/* ---------------------------------------------------------------- events -> milestones */
I.on('pawl', () => { mark('Ratchet Pawl'); novel('pawl'); bot.lastProgressT = s.time.played; });
I.on('temper', d => {
  if (d.tier > bot.maxTemper) { bot.maxTemper = d.tier; mark('Temper tier ' + d.tier + ' first reached (gear ' + d.i + ')'); }
  novel('temper ' + d.i);
  if (d.star > 0) starEvent(d.i, d.star);
});
/* ---- no-dead-ends instruments: star ranks, Masterworks, lulls, main-gear activity, Workshop activity ---- */
bot.ev = [];                                          // [t, kind] every milestone in the lull list (part, Mind, Journey, creature, Dream, warp, Masterwork, star)
bot.evRec = [];                                       // the same with star ranks / Masterwork levels only when they set a record
bot.starT = [];                                       // [t, gear, rank] every star rank taken
bot.starRec = 0;                                      // highest star rank of any gear ever
bot.starRecT = [];                                    // [t, rank] each new record
bot.mwRec = {};                                       // highest level of each Masterwork ever
bot.mwT = [];                                         // [t, id, level] every Masterwork level bought
bot.mwRecT = [];                                      // [t, id, level] each new record level
bot.mainAct = [];                                     // times of main-gear purchases and Tempers (bot and auto-buyers)
bot.wsAct = [];                                       // times of Workshop / Masterwork purchases
bot.snaps = [];                                       // per milestone: stars, Masterworks, probes
function lullEv(kind, rec) { bot.ev.push([s.time.played, kind]); if (rec) bot.evRec.push([s.time.played, kind]); }
function starEvent(i, rank) {
  bot.starT.push([s.time.played, i, rank]);
  if (bot.prevRate && bot.recPend.length < 64) bot.recPend.push({ t: s.time.played, before: bot.prevRate, aw: s.counts.awakens, oh: s.counts.overhauls });
  const rec = rank > bot.starRec;
  if (rec) { bot.starRec = rank; bot.starRecT.push([s.time.played, rank]); if (rank === 1 || rank % 5 === 0) mark('Star rank ' + rank + ' first reached (gear ' + i + ')'); }
  lullEv('star', rec);
}
/* recovery: seconds until Ticks/s is back to what it was the step before a star rank */
bot.prevRate = null; bot.recPend = []; bot.recDone = [];
function starRecoveryPoll(rate, t) {
  if (!bot.recPend.length) return;
  for (let k = bot.recPend.length - 1; k >= 0; k--) {
    const p = bot.recPend[k];
    if (rate.gte(p.before) || t - p.t > 7200 || p.aw !== s.counts.awakens || p.oh !== s.counts.overhauls) {
      if (p.aw === s.counts.awakens && p.oh === s.counts.overhauls && rate.gte(p.before)) bot.recDone.push([p.t, t - p.t]);
      bot.recPend.splice(k, 1);
    }
  }
}
function starTot() { return s.trains.main.reduce((m, g) => m + (g.star | 0), 0); }
function starList() { return s.trains.main.map(g => g.star | 0).join('/'); }
/* At the Legs, the Head, the first Awaken (just before it) and Lucid: does doubling Grip, Reach, Miles or the Cogs in hand still
   change Ticks/s or the gain it feeds? Each probe doubles one resource on a clone; 'now' is the instant change, '10m' the
   change in log10 Ticks earned this Awakening after 10 simulated minutes of the clone (automation only, no decisions). */
function pctS(x) { return !isFinite(x) ? String(x) : (Math.abs(x) >= 10 ? Math.round(x) : r2(x)) + '%'; }
function probe() {
  const base = I.util.clone(s); I.dirty(base);
  const M0 = I.mods(base), r0 = I.sim.rate(base, 'main');
  const out = [];
  for (const x of ['grip', 'reach', 'miles', 'cogs']) {
    const c = I.util.clone(s);
    /* the Cogs in hand swing from 0 (just after an Overhaul) to the whole haul: double the larger of the pile and a Rewind's gain */
    const b0 = x === 'cogs' ? I.util.clone(s) : base;
    if (x === 'cogs') { const X = s.res.cogs.max(L.cogGain(s)); b0.res.cogs = X; c.res.cogs = X.mul(2); I.dirty(b0); }
    else c.res[x] = c.res[x].mul(2);
    I.dirty(c);
    const Mb = I.mods(b0), rb = I.sim.rate(b0, 'main'), M1 = I.mods(c), r1 = I.sim.rate(c, 'main');
    const tps = rb.m === 0 ? 0 : 100 * (r1.div(rb).toNumber() - 1);
    let rel = '';
    if (x === 'grip') rel = 'cascade teeth ' + pctS(100 * (M1.teeth.div(Mb.teeth).toNumber() - 1)) + ', auto-buyer interval ' + r2(L.autoInterval(b0)) + 's -> ' + r2(L.autoInterval(c)) + 's';
    if (x === 'reach') rel = 'Blueprints per Overhaul ' + pctS(100 * (M1.blueprints.div(Mb.blueprints).toNumber() - 1));
    if (x === 'miles') rel = 'gear speed ' + pctS(100 * (M1.speed.div(Mb.speed).toNumber() - 1));
    if (x === 'cogs') {
      /* what the doubled pile buys: whole Masterwork levels, and the same as a fraction (log 2 / log growth) in its own effect */
      const parts = [];
      for (const w of B.MASTERWORKS || []) {
        const a = { k: 'workshop', id: w.id, n: 'max' }, dn = (I.info(c, a).n || 0) - (I.info(b0, a).n || 0);
        const per = w.eff[0][1](1, s), frac = Math.log10(2) / Math.log10(w.growth);
        parts.push(w.id + ' +' + dn + ' (' + pctS(100 * (Math.pow(per, frac) - 1)) + ' ' + w.eff[0][0] + ')');
      }
      rel = 'pile 1e' + r2(b0.res.cogs.l1p()) + ': ' + parts.join(', ');
    }
    out.push(x + ' x2 (1e' + r2(s.res[x].l1p()) + '): Ticks/s ' + pctS(tps) + '; ' + rel);
  }
  return out;
}
/* the Workshop right now: entries open and not maxed, the cheapest price against the Cogs in hand and a Rewind's gain */
function wsState() {
  let open = 0, cheap = Infinity;
  for (const w of WS_ALL) {
    const inf = I.info(s, { k: 'workshop', id: w.id });
    if (inf.max || inf.locked) continue;
    open++;
    const c = I.costOf(s, { k: 'workshop', id: w.id });
    if (c) cheap = Math.min(cheap, c.amt.log10());
  }
  return open + ' open, cheapest 1e' + r2(cheap) + ' vs held 1e' + r2(s.res.cogs.l1p()) + ' / Rewind gain 1e' + r2(L.cogGain(s).l1p()) + ', last Workshop buy ' + (bot.wsAct.length ? Math.round(s.time.played - bot.wsAct[bot.wsAct.length - 1]) + 's ago' : 'never');
}
function snapshot(tag) {
  const t = s.time.played;
  const hr = bot.starT.filter(x => x[0] > t - 3600);
  const gaps = [];
  for (let i = 0; i < B.GEARS.length; i++) { const ts = hr.filter(x => x[1] === i).map(x => x[0]); for (let k = 1; k < ts.length; k++) gaps.push(ts[k] - ts[k - 1]); }
  gaps.sort((a, b) => a - b);
  const sn = { tag: tag, t: t, stars: starTot(), list: starList(), rec: bot.starRec, mw: mwList(), starsLastHour: hr.length,
    medGap: gaps.length ? Math.round(gaps[Math.floor(gaps.length / 2)]) : null, probes: probe(), ws: wsState() };
  bot.snaps.push(sn);
  say('[' + fmtT(t) + '] SNAP ' + tag + ' stars ' + sn.stars + ' (' + sn.list + ') ' + sn.mw);
}
function mwList() { return B.MASTERWORKS.map(w => w.id + ' ' + (s.workshop[w.id] || 0)).join(', '); }
I.on('buy', d => {
  if (d.k === 'gear' && d.t === 'main') bot.mainAct.push(s.time.played);
  if (d.k === 'workshop') {
    bot.wsAct.push(s.time.played);
    if (L.isMasterwork && L.isMasterwork(d.id)) {
      const lv = s.workshop[d.id] || 0;
      bot.mwT.push([s.time.played, d.id, lv]);
      const rec = lv > (bot.mwRec[d.id] || 0);
      if (rec) { bot.mwRec[d.id] = lv; bot.mwRecT.push([s.time.played, d.id, lv]); }
      lullEv('masterwork', rec);
    }
  }
  if (d.k === 'mind') lullEv('mind', true);
  if (d.k === 'creature') lullEv('creature', true);
});
I.on('temper', () => bot.mainAct.push(s.time.played));
/* progress, not re-buying: a main gear reaching a height (star and metal ranks, then level) it never had in this Awakening,
   and a Workshop / Masterwork level never owned before in this Awakening */
bot.hRec = {}; bot.wsRec = {}; bot.mainRecT = []; bot.wsRecT = [];
function gearHeight(g) { return 1000 * (g.temper + (g.star | 0)) + g.lvl; }
function mainRecord(i) {
  const k = s.counts.awakens + ':' + i, h = gearHeight(s.trains.main[i]);
  if (h > (bot.hRec[k] || 0)) { bot.hRec[k] = h; bot.mainRecT.push(s.time.played); }
}
I.on('buy', d => {
  if (d.k === 'gear' && d.t === 'main') mainRecord(d.i);
  if (d.k === 'workshop') {
    const k = s.counts.awakens + ':' + d.id, lv = s.workshop[d.id] || 0;
    if (lv > (bot.wsRec[k] || 0)) { bot.wsRec[k] = lv; bot.wsRecT.push(s.time.played); }
  }
});
I.on('temper', d => mainRecord(d.i));
/* the Legs and the Head are probed SNAP_AFTER s after they are built (a part is built right after an Overhaul, when the Cogs
   and the new part's resource are still zero); the first Awaken just before it, Lucid the moment it is reached */
const SNAP_AFTER = +(process.env.SNAP_AFTER || 600);
bot.snapTags = {}; bot.snapAtT = [];
I.on('build', d => { lullEv('part', true); if ((d.part === 'legs' || d.part === 'head') && s.counts.awakens === 0) bot.snapAtT.push([s.time.played + SNAP_AFTER, d.part + '+' + Math.round(SNAP_AFTER / 60) + 'm']); });
I.on('lucid', () => { bot.snapDue = 'lucid'; });
I.on('build', d => { if (d.part === 'spine' && s.counts.awakens === 0) { I.dirty(s); bot.verts.push([I.body.vertebrae(s), Math.round(s.time.played)]); } });   // lit with the Spine: no event for those
I.on('vertebra', d => { if (s.counts.awakens === 0) bot.verts.push([d.n, Math.round(s.time.played)]); });
I.on('challenge', d => { if (d.type === 'done') lullEv(d.kind, true); });
I.on('buy', d => {
  if (d.k === 'gear' && d.t === 'main' && !bot.seen['Gear ' + d.i + ' first bought']) mark('Gear ' + d.i + ' first bought');
  if (d.k === 'global' && !bot.seen['global:' + d.id]) { bot.seen['global:' + d.id] = true; novel('global ' + d.id); }
  if (d.k === 'gear' && d.t === 'main' && !bot.seen['gear:' + d.i]) { bot.seen['gear:' + d.i] = true; novel('gear ' + d.i); }
});
/* per-item auto-buyers: first fitting of each, the full set, and how long each Overhaul takes to re-fit them */
bot.autoAt = {};                                      // 'g0'..'g7', 'bell'.. -> [time, rewinds] of the first fitting
bot.refit = [];                                       // [overhaul #, seconds from that reset until all 12 were fitted again]
bot.autoCan = {};                                     // first time each could be bought (gear owned this run, Cogs in hand)
bot.ohFit = [];                                       // per plain Overhaul/Awaken before the Vertebrae: [count, fitted n at the reset, refit seconds or null]
bot.fitN = 0;                                         // fitted count at the last decision (read at the next reset)
function autoKey(d) { return d.kind === 'gear' ? 'g' + d.i : d.id; }
function pollAuto() {
  const f = L.autoFitted(s);
  bot.fitN = f.n;
  /* seconds this run in which some auto-buyer could be fitted (its gear owned) but the Cogs were short: the price at work */
  let short = false;
  for (const a of autoOrder()) {
    const k = autoKey(a), inf = I.info(s, a);
    if (!bot.autoCan[k] && can(a)) bot.autoCan[k] = [r2(s.time.played), s.counts.rewinds];
    if (!inf.max && !inf.locked && !(inf.n > 0)) short = true;
  }
  if (short && bot.pollT !== undefined) bot.ohWait = (bot.ohWait || 0) + (s.time.played - bot.pollT);
  bot.pollT = s.time.played;
  const M = I.mods(s);
  if (M.autoGears && !bot.seen['Vertebra: gear auto-buyers granted']) mark('Vertebra: gear auto-buyers granted');
  if (M.autoGlobals && !bot.seen['Vertebra: global auto-buyers granted']) mark('Vertebra: global auto-buyers granted');
}
function allFitted() { const f = L.autoFitted(s); return f.n >= f.of; }
I.on('buy', d => {
  if (d.k !== 'autobuy') return;
  const key = autoKey(d);
  if (!bot.autoAt[key]) { bot.autoAt[key] = [r2(s.time.played), s.counts.rewinds]; mark('Auto-buyer ' + key + ' first fitted (Rewind ' + s.counts.rewinds + ')'); }
  if (allFitted()) {
    if (!bot.seen['All 12 auto-buyers fitted']) mark('All 12 auto-buyers fitted (Rewind ' + s.counts.rewinds + ')');
    if (s.counts.overhauls >= 1 && bot.refitFrom !== undefined) { bot.ohRefit = Math.round(s.time.played - bot.refitFrom); bot.refit.push([s.counts.overhauls, bot.ohRefit]); bot.refitFrom = undefined; }
  }
});
I.on('buy', d => {
  if (d.k === 'workshop') {
    const def = L.workshopDef ? L.workshopDef(d.id) : B.WORKSHOP.find(w => w.id === d.id);
    mark('Workshop: ' + (def ? def.name : d.id) + ' first bought');
  } else if (d.k === 'chamber') {
    mark('Chamber: ' + (B.CHAMBERS[d.i] ? B.CHAMBERS[d.i].name : d.i) + ' first bought');
  } else if (d.k === 'mind') {
    const def = B.MIND.find(m => m.id === d.id);
    mark('Mind: ' + (def ? def.name : d.id) + ' bought');
  } else if (d.k === 'creature') {
    const def = B.CREATURES.find(c => c.id === d.id);
    mark('Creature: ' + (def ? def.name : d.id), true);
  }
});
I.on('reset', d => {
  const t = s.time.played;
  bot.lastResetT = t; bot.lastProgressT = t; bot.runE.length = 0;
  if (d.tier === 'overhaul' && bot.rewindsBeforeOverhaul === null) bot.rewindsBeforeOverhaul = s.counts.rewinds;
  bot.rwBest = 0;
  if (d.tier !== 'rewind') { bot.ohBest = 0; bot.capRunE = -1; bot.slOhE = -Infinity; }
  if (d.tier !== 'rewind') {
    /* the Overhaul (or Awaken) that just ended: how many were fitted, and how long the re-fit took (null: never finished) */
    if (bot.ohStart !== undefined && bot.ohWasPlain) bot.ohFit.push([s.counts.overhauls, bot.fitN, bot.ohRefit === undefined ? null : bot.ohRefit, Math.round(bot.ohWait || 0), Math.round(t - bot.ohStart), t]);
    bot.ohStart = t; bot.ohRefit = undefined; bot.ohWait = 0;
    bot.ohWasPlain = !challengeActive() && !allFitted();     // only runs that start with something to re-fit count
    bot.refitFrom = bot.ohWasPlain ? t : undefined;
  }
  if (d.tier === 'rewind') {
    bot.rewindCount++;
    bot.earned = bot.earned.add(d.gain);
    if (bot.rewindCount <= 10 || OPT.verbose) mark('Rewind #' + bot.rewindCount + ' (+' + fmtN(d.gain) + ' Cogs' + (OPT.verbose ? ', earned this Overhaul ' + fmtN(cogsEarned()) + ', held ' + fmtN(s.res.cogs) : '') + ')', true);
  } else if (d.tier === 'overhaul') {
    if (d.gain) bot.slBudget = bot.slBudget.add(BN.from(d.gain).mul(0.25));
    if (s.counts.overhauls > bot.overhaulCount) {
      bot.overhaulCount = s.counts.overhauls;
      bot.earned = BN.ZERO;
      if (bot.overhaulCount <= 10 || OPT.verbose) mark('Overhaul #' + bot.overhaulCount + ' (+' + fmtN(d.gain) + ' Blueprints)', true);
    } else {
      bot.earned = BN.ZERO;                // a Journey start/exit also wipes the Overhaul's Cogs
    }
  } else if (d.tier === 'awaken') {
    bot.earned = BN.ZERO;                  // Awaken, Dream start and Dream exit all wipe the Cogs and the Workshop
    if (s.counts.awakens > bot.awakenCount) {
      bot.awakenCount = s.counts.awakens;
      mark(bot.awakenCount === 1 ? 'First Awaken (+' + fmtN(d.gain) + ' Sparks)' : 'Awaken #' + bot.awakenCount + ' (+' + fmtN(d.gain) + ' Sparks)', bot.awakenCount > 1);
    }
  }
});
I.on('build', d => {
  const p = B.PARTS.find(x => x.id === d.part);
  mark('Built: ' + (p ? p.name : d.part));
  if (d.part === 'head') mark('Head');
  bot.lastProgressT = s.time.played;
});
I.on('challenge', d => {
  const def = CH.find(d.kind, d.id);
  const nm = (d.kind === 'dream' ? 'Dream' : 'Journey') + ' ' + (def ? def.name : d.id);
  if (d.type === 'start') mark(nm + ' started');
  else if (d.type === 'done') mark(nm + ' DONE');
  else if (d.type === 'exit') mark(nm + ' abandoned', true);
});
I.on('lucid', () => mark('Lucid'));
I.on('unlock', d => mark('Unlocked: ' + d.what));

function pollGears() {
  for (let i = 1; i < B.GEARS.length; i++) {
    if (!bot.gearSeen[i] && I.sim.unlocked(s, 'main', i)) {
      bot.gearSeen[i] = true;
      mark('Gear ' + i + ' unlocked (' + B.GEARS[i].name + ')');
      novel('unlock gear ' + i);
    }
  }
}

/* ---------------------------------------------------------------- shared decision helpers */
function incomeLog() { return I.sim.rate(s, 'main').log10(); }
function journeyActive() { const a = CH.active(s); return a && a.kind === 'journey'; }
function challengeActive() { return CH.active(s); }
function cogsEarned() { return bot.earned; }

function tapGolden() { if (s.golden.life > 0) { if (act({ k: 'golden' })) bot.lastProgressT = s.time.played; } }

/* Overwind: hold the crank when the charge is full and nothing is active; release otherwise */
function overwindHold() {
  const M = I.mods(s);
  if (!s.pawl || M.noOverwind) { return; }
  const ow = s.overwind;
  I.sim.setHold(s, ow.active <= 0 && (ow.charge >= 1 || ow.hold > 0));
}

/* how many levels to take at once: a player on 'x10' / 'Max' when a level costs a sliver of the pot */
function bulkFor(costL, pot) {
  const room = pot.m === 0 ? -Infinity : pot.log10() - costL;
  return room >= 3 ? 20 : room >= 2 ? 6 : room >= 1 ? 2 : 1;
}

/* x10 is all-or-nothing in the game: never ask for more levels than the purse reaches (Max says how many that is) */
function fitN(a, want) {
  const m = I.info(s, Object.assign({}, a, { n: 'max' }));
  return Math.max(1, Math.min(want, m && m.n > 0 ? m.n : 1));
}

/* ---- main train purchases ---- */
const FEED_PCT = 0.15;                 // stand-in instant value of a purchase that feeds the cascade
const FEED_WINDOW = Math.log10(20);    // ... when it costs under ~20 s of income
const RATCHET_FLOOR = 0.25;

function buyMainGreedy() {
  /* an attentive player still taps Max between auto-buyer passes: the Hand buys one level per gear per pass
     until Grip makes it bulk, so it never replaces the player's own buying */
  const M = I.mods(s);
  /* a bulk auto-buyer leaves nothing for the player to do on its row; one buying a level per pass still does */
  const handsOffGear = i => !!M.autoBulk && L.autoGearActive(s, i), handsOffGlobal = id => !!M.autoBulk && L.autoGlobalActive(s, id);
  let doGears = false, doGlobals = false;
  for (let i = 0; i < B.GEARS.length; i++) if (!handsOffGear(i)) doGears = true;
  for (const id of B.GLOBAL_ORDER) if (!handsOffGlobal(id)) doGlobals = true;
  if (!doGears && !doGlobals) return 0;
  let bought = 0;
  /* save up for a newly unlocked gear when it is within a minute of income */
  if (doGears) {
    for (let i = 1; i < B.GEARS.length; i++) {
      const g = s.trains.main[i], a = { k: 'gear', t: 'main', i: i, n: 1 };
      if (g.lvl > 0 || !I.sim.unlocked(s, 'main', i) || !I.sim.usable(s, 'main', i)) continue;
      const c = I.costOf(s, a);
      if (!c || can(a)) break;
      if (c.amt.log10() <= incomeLog() + Math.log10(60)) return 0;
      break;
    }
  }
  for (let iter = 0; iter < 40; iter++) {
    const inc = incomeLog();
    let best = null, bestScore = -Infinity;
    const consider = (a, feeder, floor) => {
      if (!can(a)) return;
      const c = I.costOf(s, a);
      if (!c) return;
      const lc = c.amt.log10();
      const p = I.econ.pct(s, a);
      let eff = p;
      /* a new gear's first level starts its cascade: worth up to a minute of income to an attentive player */
      const fresh = a.k === 'gear' && a.i >= 1 && s.trains.main[a.i].lvl === 0;
      if (feeder && lc <= inc + (fresh ? Math.log10(60) : FEED_WINDOW)) eff = Math.max(p, floor);
      if (!(eff > 1e-9)) return;
      const score = Math.log10(eff) - lc;
      if (score > bestScore) { bestScore = score; best = a; }
    };
    if (doGears) {
      for (let i = 0; i < B.GEARS.length; i++) if (!handsOffGear(i)) consider({ k: 'gear', t: 'main', i: i, n: 1 }, i >= 1, FEED_PCT);
    }
    if (doGlobals) {
      for (const id of B.GLOBAL_ORDER) if (!handsOffGlobal(id)) consider({ k: 'global', id: id, n: 1 }, id === 'ratchet', RATCHET_FLOOR);
    }
    if (!best) break;
    best.n = fitN(best, bulkFor(costLog(best), s.res.ticks));
    if (!act(best)) break;
    bought++;
  }
  if (bought) bot.lastProgressT = s.time.played;
  return bought;
}

/* Temper is a dip for a later rise (level back to TEMPER_DROP, gain x TEMPER_GAIN). An attentive player Tempers when
   the dip is shallow: after re-buying that gear with the Ticks in hand, Ticks/s keeps at least TEMPER_KEEP of today's.
   When nothing else has been bought for a while, the dip is always worth taking. */
const TEMPER_KEEP = +(process.env.TEMPER_KEEP || 0.5);
function temperWorth(i) {
  const now = I.sim.rate(s, 'main');
  if (now.m === 0) return true;
  if (s.time.played - bot.lastBuyT >= 45) return true;
  const cl = I.util.clone(s);
  I.mute(() => { I.act(cl, { k: 'temper', i: i }); I.act(cl, { k: 'gear', t: 'main', i: i, n: 'max' }); });
  return I.sim.rate(cl, 'main').div(now).toNumber() >= TEMPER_KEEP;
}
const NO_STAR = !!process.env.NO_STAR;                // ablation: never take a star rank
function starBlocked(i) { return NO_STAR && s.trains.main[i].temper >= B.MAX_TEMPER; }
/* Star ranks (a Temper of a Star-Iron gear at its cap) are a hole: the gear drops to TEMPER_DROP and every level now costs
   STAR_COST_MUL more. The attentive player takes one only when the run will plausibly last long enough to climb out: re-buying
   the gear back to the level it had, at the Ticks/s it would have right after the rank, takes at most STAR_HORIZON of the time
   this Overhaul has run so far (at least STAR_MIN_SECS). It never takes a rank just because it was idle. */
const STAR_HORIZON = +(process.env.STAR_HORIZON || 0.5), STAR_MIN_SECS = +(process.env.STAR_MIN_SECS || 30);
function starWorth(i) {
  const L0 = s.trains.main[i].lvl;
  if (I.sim.rate(s, 'main').m === 0) return false;
  const cl = I.util.clone(s);
  let need = null, r1 = null;
  I.mute(() => {
    if (!I.act(cl, { k: 'temper', i: i })) return;
    I.act(cl, { k: 'gear', t: 'main', i: i, n: 'max' });
    r1 = I.sim.rate(cl, 'main');
    const back = L0 - cl.trains.main[i].lvl;
    if (back <= 0) { need = BN.ZERO; return; }
    const c = I.costOf(cl, { k: 'gear', t: 'main', i: i, n: back });
    if (c) need = c.amt.sub(cl.res.ticks);
  });
  if (need === null || !r1) return false;
  if (need.m === 0) return true;
  if (r1.m === 0) return false;
  bot.starHole = need.div(r1).toNumber();
  return bot.starHole <= Math.max(STAR_MIN_SECS, STAR_HORIZON * s.time.overhaul);
}
/* Once Reach fits auto-Temper, the greedy player leaves it on, as it always has: the game's pass Tempers (star ranks
   included) up to 20 times a step, which measured faster than any hand policy (PACING.md 2026-12-04). Before Reach it
   Tempers by hand: ordinary tiers by temperWorth, star ranks by starWorth (STAR_BLIND=1: every rank it can).
   GREEDY_NO_AUTO_TEMPER=1 switches auto-Temper off and keeps Tempering by hand after Reach (ordinary tiers at once). */
const GREEDY_NO_AUTO_TEMPER = !!process.env.GREEDY_NO_AUTO_TEMPER, STAR_BLIND = !!process.env.STAR_BLIND;
function temperAll() {
  let n = 0;
  const M = I.mods(s);
  if (GREEDY && (GREEDY_NO_AUTO_TEMPER || NO_STAR) && M.autoTemper && s.auto.temper && s.auto.temper.on) act({ k: 'setAuto', key: 'temper', patch: { on: false } });
  for (let i = 0; i < s.trains.main.length; i++) {
    if (starBlocked(i) || !can({ k: 'temper', i: i })) continue;
    const star = s.trains.main[i].temper >= B.MAX_TEMPER;
    const ok = star ? (STAR_BLIND || starWorth(i)) : (M.autoTemper ? true : temperWorth(i));
    if (ok && act({ k: 'temper', i: i })) n++;
  }
  if (n) bot.lastProgressT = s.time.played;
  return n;
}

/* ---- Cogs: per-item auto-buyers, then the Workshop cheapest-first ---- */
/* the auto-buyers in the order an attentive player fits them: the Heart outward, then the Movements */
function autoOrder() {
  const out = [];
  for (let i = 0; i < B.GEARS.length; i++) out.push({ k: 'autobuy', kind: 'gear', i: i });
  for (const id of B.GLOBAL_ORDER) out.push({ k: 'autobuy', kind: 'global', id: id });
  return out;
}
/* The next one to fit: the first in that order that is not installed and can be bought now. A gear's auto-buyer needs
   that gear owned in this run, so after a Rewind the outer gears' are locked for a minute or two. For a gear already
   reached this Overhaul the price is held back (reserve), but only while the Cogs in hand cover it: Cogs arrive in
   ~x10 hauls at each Rewind, so sitting on leftovers that cannot buy it anyway would only starve the Workshop. */
bot.ohGearMax = -1;                                   // outermost main gear owned at any time this Overhaul
I.on('buy', d => { if (d.k === 'gear' && d.t === 'main' && d.i > bot.ohGearMax) bot.ohGearMax = d.i; });
I.on('reset', d => { if (d.tier !== 'rewind') bot.ohGearMax = -1; });
function nextAuto() {
  let reserve = BN.ZERO;
  for (const a of autoOrder()) {
    const inf = I.info(s, a);
    if (inf.max) continue;
    if (inf.locked) {
      if (a.kind === 'gear' && a.i <= bot.ohGearMax && !I.mods(s).noAuto && I.sim.usable(s, 'main', a.i)) {
        const r = reserve.add(B.AUTO_GEAR_COST[a.i]);
        if (s.res.cogs.gte(r)) reserve = r;
      }
      continue;
    }
    return { a: a, reserve: reserve };
  }
  return { a: null, reserve: reserve };
}
/* Greedy fits auto-buyers as soon as they are affordable, in order. The one thing it weighs them against is the
   Tempered Mainspring (Ticks x1.5 a level): when the next Mainspring level is cheaper than the next auto-buyer, the
   Mainspring goes first. Hand / Apprentice (auto-buyers faster) and the rest of the Workshop are cheapest-first after. */
const WS_ALL = B.WORKSHOP.concat(B.MASTERWORKS || []);   // the Masterworks are Workshop levels: bought cheapest-first with the rest
const AUTO_VS_SPRING = +(process.env.AUTO_VS_SPRING || 1);   // the Mainspring jumps the queue when it costs under this x the auto-buyer
function buyWorkshop() {
  if (!(s.res.cogs.m !== 0)) return 0;
  let bought = 0;
  for (let iter = 0; iter < 60; iter++) {
    let pick = null, reserve = BN.ZERO;
    const spare = c => s.res.cogs.sub(reserve).gte(c.amt);
    if (GREEDY) {
      const na = nextAuto();
      reserve = na.reserve;
      if (na.a) {
        const ms = { k: 'workshop', id: 'mainspring' };
        const ca = I.costOf(s, na.a), cm = can(ms) ? I.costOf(s, ms) : null;
        if (cm && cm.amt.lt(ca.amt.mul(AUTO_VS_SPRING)) && spare(cm)) pick = ms;
        else if (can(na.a) && spare(ca)) pick = na.a;
        /* not affordable: the next haul will cover it, so the leftovers go to the Workshop below */
      }
    }
    if (!pick) {
      /* cheapest-first over the Workshop with what is not held back for an auto-buyer */
      let bc = Infinity;
      for (const w of WS_ALL) {
        const a = { k: 'workshop', id: w.id };
        if (!can(a)) continue;
        const c = I.costOf(s, a);
        if (!spare(c)) continue;
        if (c.amt.log10() < bc) { bc = c.amt.log10(); pick = a; }
      }
    }
    if (!pick || !act(pick)) break;
    bought++;
  }
  if (bought) bot.lastProgressT = s.time.played;
  return bought;
}

/* ---- body: parts as soon as affordable, then trains / chambers / mind cheapest-first ---- */
function buildParts() {
  let n = 0;
  while (can({ k: 'build' }) && act({ k: 'build' })) n++;
  return n;
}
function bodyGearCandidates() {
  const out = [];
  for (const t of TRAIN_IDS) {
    if (!I.sim.trainActive(s, t)) continue;
    for (let i = 0; i < s.trains[t].length; i++) {
      if (!I.sim.usable(s, t, i) || !I.sim.unlocked(s, t, i)) break;
      out.push({ k: 'gear', t: t, i: i, n: 1 });
    }
  }
  return out;
}
function cheapest(cands) {
  let best = null, bc = Infinity;
  for (const a of cands) {
    if (!can(a)) continue;
    const c = costLog(a);
    if (c < bc) { bc = c; best = a; }
  }
  return best;
}
function bpReserveLog() {
  /* keep the next part's price in the barrel when it is within reach of this Overhaul's income */
  const nx = BODY.nextPart(s);
  if (!nx) return -Infinity;
  const cost = BODY.partCost(s.built);
  const reach = L.bpGain(s).add(s.res.blueprints);
  return cost.log10() <= reach.log10() + 1 ? cost.log10() : -Infinity;
}
function buyBody(opts) {
  let n = 0;
  n += buildParts();
  if (s.built >= 1) {
    const M = I.mods(s);
    if (!M.autoTrains || !opts.letAuto) {
      for (let iter = 0; iter < 120; iter++) {
        const a = cheapest(bodyGearCandidates());
        if (!a) break;
        const left = s.res.blueprints.sub(I.costOf(s, a).amt);
        const reserve = opts.reserve ? bpReserveLog() : -Infinity;
        if (reserve > -Infinity && left.log10() < reserve && !(left.m === 0 && reserve === -Infinity)) {
          if (!(left.gte(BODY.partCost(s.built)))) break;
        }
        a.n = bulkFor(costLog(a), s.res.blueprints);     // body trains keep the all-or-nothing x10 (it stops the spree while saving for a part)
        if (!act(a)) break;
        n++;
      }
    }
    for (let iter = 0; iter < 40; iter++) {
      const cands = [];
      for (let i = 0; i < B.CHAMBERS.length; i++) cands.push({ k: 'chamber', i: i });
      const a = cheapest(cands);
      if (!a || !act(a)) break;
      n++;
    }
  }
  if (s.built >= 7) {
    for (let iter = 0; iter < 40; iter++) {
      const a = cheapest(B.MIND.map(m => ({ k: 'mind', id: m.id })));
      if (!a || !act(a)) break;
      n++;
    }
  }
  if (n) bot.lastProgressT = s.time.played;
  return n;
}
function buyCreatures() {
  let n = 0;
  for (let iter = 0; iter < 10; iter++) {
    const a = cheapest(B.CREATURES.map(c => ({ k: 'creature', id: c.id })));
    if (!a || !act(a)) break;
    n++;
  }
  if (n) bot.lastProgressT = s.time.played;
  return n;
}

/* ---- warp: run at the factor the Lungs sustain; greedy also bursts a full tank ---- */
/* Greedy keeps the warp at the sustainable factor at all times. Whenever the tank is over WARP_BURST_HI full it bursts at
   the highest factor whose tank time (net of breathing) is at least WARP_BURST_SECS, until the tank is under
   WARP_BURST_LO, then drops back. Sloppy sets the sustainable factor whenever it checks in (every SL_WARP_EVERY s) and
   never bursts. Both only use I.act({k:'warp'}) and the read-only helpers in I.body. */
const WARP_BURST_HI = +(process.env.WARP_BURST_HI || 0.9), WARP_BURST_LO = +(process.env.WARP_BURST_LO || 0.1);
const WARP_BURST_SECS = +(process.env.WARP_BURST_SECS || 30), SL_WARP_EVERY = +(process.env.SL_WARP_EVERY || 180);
const NO_WARP = !!process.env.NO_WARP;
bot.burst = 0; bot.bursts = 0; bot.slWarpT = -Infinity;
function warpTo(f) {
  const w = s.warp;
  if (f < B.WARP_MIN) { if (w.on) act({ k: 'warp', on: false }); return; }
  if (w.on && w.factor === f) return;
  const a = { k: 'warp', on: true, factor: f };
  if (can(a)) act(a);
}
/* WARP_MODE (any policy) models players who do not track the notches; they check in every 3 minutes:
     fixed2  : switch warp on at x2 once the Lungs sustain it, and switch it back on at x2 whenever it is off (the 'set it once' player);
     x10     : switch it on at x10 whenever it is off;
     atbuild : set the sustained factor only when a part is built (and re-enable it at that factor if it dropped).
   The Governor (Reach REACH_AT[2], on by default) then raises and holds the warp for all of them; nothing here fights it.
   The auto policy is fixed2 unless WARP_MODE says otherwise. */
const WARP_MODE = process.env.WARP_MODE || (AUTO ? 'fixed2' : '');
function warpControl() {
  if (NO_WARP || s.built < 2 || I.mods(s).noWarp) { bot.burst = 0; return; }
  const sus = BODY.warpSustain(s);
  if (WARP_MODE) {
    if (s.time.played - bot.slWarpT < 180) return;
    bot.slWarpT = s.time.played;
    if (WARP_MODE === 'x10') { if (!s.warp.on && !BODY.warpLocked(s)) warpTo(10); return; }
    if (WARP_MODE === 'fixed2') { if (!s.warp.on && sus >= 2) warpTo(2); return; }
    if (WARP_MODE === 'atbuild') {
      if (bot.wbBuilt === undefined) bot.wbBuilt = -1;
      if (s.built !== bot.wbBuilt) { bot.wbBuilt = s.built; bot.wbF = sus; }
      const f = Math.min(bot.wbF || 0, sus);
      if (f >= 2 && (!s.warp.on || s.warp.factor !== f)) warpTo(f);
      return;
    }
    die('WARP_MODE must be fixed2, x10 or atbuild');
  }
  if (!GREEDY) {
    if (s.time.played - bot.slWarpT < SL_WARP_EVERY) return;
    bot.slWarpT = s.time.played;
    warpTo(sus);
    return;
  }
  const cap = BODY.steamCap(s), frac = cap.m === 0 ? 0 : s.res.steam.div(cap).toNumber();
  if (bot.burst && (!s.warp.on || s.warp.factor !== bot.burst || frac < WARP_BURST_LO)) bot.burst = 0;
  if (!bot.burst && frac >= WARP_BURST_HI) {
    const r = BODY.steamRate(s);
    for (let f = B.WARP_MAX; f > Math.max(sus, 1); f--) {
      const net = BN.from(BODY.warpDrain(f)).sub(r);
      if (net.m === 0) continue;
      if (s.res.steam.div(net).toNumber() >= WARP_BURST_SECS) { bot.burst = f; bot.bursts++; break; }
    }
  }
  warpTo(bot.burst || sus);
}
/* first time the Lungs sustain each factor (overall, and per Awakening), sampled on a fixed cadence in the run loop */
bot.susAt = {}; bot.susAw = [];
bot.cogPeak = [];                                     // highest log10 Cogs in hand in each hour (what Masterwork prices are set against)
/* auto-Overhaul cadence: every Overhaul the engine fires (a reset not made through the bot's act()). After the first Right Arm,
   each gap is measured twice: raw seconds, and 'eligible' seconds, which count only the 10 s polls in which the rule could fire at
   all (granted, switched on, not in a Journey, not holding at the cap; a noAuto Dream or Journey takes the grant away). The rule's
   state is also tallied per poll (what the Workshop readout would be saying). */
bot.aoT = []; bot.aoGaps = []; bot.aoElig = 0; bot.aoLast = null; bot.aoState = {}; bot.aoCur = {};
/* the same eligible clock, but restarted by ANY Overhaul (a policy that also Overhauls by hand, like sloppy, gives the rule
   nothing to do in between): bot.anyGaps */
bot.anyGaps = []; bot.anyElig = 0; bot.anyLast = null;
I.on('reset', d => {
  if (d.tier !== 'overhaul') return;
  const t = s.time.played, ra = bot.seen['Built: Right Arm'];
  if (d.gain && BN.from(d.gain).gte(1)) {                // a real Overhaul (a Journey start / exit is a forced reset with no gain)
    if (ra && bot.anyLast !== null) bot.anyGaps.push([Math.round(bot.anyElig), Math.round(t - bot.anyLast), t]);
    bot.anyLast = t; bot.anyElig = 0;
  }
  if (bot.inAct) return;
  bot.aoT.push(t);
  if (ra && bot.aoLast !== null) bot.aoGaps.push([Math.round(bot.aoElig), Math.round(t - bot.aoLast), t, bot.aoCur]);
  bot.aoLast = t; bot.aoElig = 0; bot.aoCur = {};
});
function pollAutoOh(dt) {
  if (!bot.seen['Built: Right Arm']) return;
  const r = L.ohRule(s);
  bot.aoState[r.state] = (bot.aoState[r.state] || 0) + dt;
  bot.aoCur[r.state] = (bot.aoCur[r.state] || 0) + dt;
  if (r.state === 'wait' || r.state === 'due' || r.state === 'locked' || r.state === 'early') { bot.aoElig += dt; bot.anyElig += dt; }
}
/* GOALLOG=file: every 30 s, what the standing goal strip and the pace line say (L.nextGoal, L.bpPace), for tools that check the
   strip against what happened next (columns: t, built, awakens, pawl, kind or '-', frac, ghost, log10 shortBy (0: none, -1: no
   record yet), bpPace eta secs (-1: none), log10 Ticks record this Awakening, orders to go (Awaken goal), in a Journey, in a Dream) */
const GOALLOG = process.env.GOALLOG || '';
bot.goalT = -1; bot.goalBuf = [];
function pollGoal() {
  if (!GOALLOG || s.time.played < bot.goalT) return;
  bot.goalT = s.time.played + 30;
  const g = L.nextGoal(s), pc = L.bpPace(s);
  const sb = g && g.kind === 'part' ? (g.shortBy ? r2(g.shortBy.log10()) : (g.best ? 0 : -1)) : 0;
  const og = g && g.kind === 'awaken' ? r2(B.CAP_E - Math.max(s.stats.awBestE || 0, s.res.ticks.m === 0 ? 0 : s.res.ticks.log10())) : -1;
  bot.goalBuf.push([Math.round(s.time.played), s.built, s.counts.awakens, s.pawl ? 1 : 0, g ? g.kind : '-', g ? r2(g.frac * 1000) / 1000 : -1, g ? r2(g.ghost * 1000) / 1000 : -1,
    sb, pc.eta === null ? -1 : Math.round(pc.eta), r2(s.stats.awBestE || 0), og, s.journeys.active ? 1 : 0, s.dreams.active ? 1 : 0].join(','));
  if (bot.goalBuf.length >= 500) goalFlush();
}
function goalFlush() { if (GOALLOG && bot.goalBuf.length) { fs.appendFileSync(GOALLOG, bot.goalBuf.join('\n') + '\n'); bot.goalBuf.length = 0; } }
function pollSustain() {
  { const h = Math.floor(s.time.played / 3600), c = s.res.cogs.l1p(); if (!(bot.cogPeak[h] >= c)) bot.cogPeak[h] = c; }
  if (s.built < 2) return;
  const lr = BODY.steamRate(s); bot.lastLungsE = lr.m === 0 ? -99 : lr.log10();
  /* would a tank at WARP_BURST_HI hold a one-notch-up burst for WARP_BURST_SECS? (share of post-Lungs time) */
  const sus0 = BODY.warpSustain(s);
  if (sus0 < B.WARP_MAX && !I.mods(s).noWarp) {
    bot.burstPoll = (bot.burstPoll || 0) + 1;
    const f1 = Math.max(sus0 + 1, B.WARP_MIN), net = BN.from(BODY.warpDrain(f1)).sub(lr);
    if (net.m === 0 || BODY.steamCap(s).mul(WARP_BURST_HI).div(net).toNumber() >= WARP_BURST_SECS) bot.burstOk = (bot.burstOk || 0) + 1;
  }
  const f = BODY.warpSustain(s), aw = s.counts.awakens;
  if (!bot.susAw[aw]) bot.susAw[aw] = { t0: bot.awStartT || 0, at: {} };
  for (let k = B.WARP_MIN; k <= f; k++) {
    if (!bot.susAt[k]) { bot.susAt[k] = r2(s.time.played); mark('Lungs sustain x' + k); }
    if (!bot.susAw[aw].at[k]) { bot.susAw[aw].at[k] = r2(s.time.played); lullEv('warp', true); }
  }
}
I.on('reset', d => { if (d.tier === 'awaken') { bot.awStartT = s.time.played; lungsLog('aw' + s.counts.awakens); } });
/* log10 of the Lungs' breathing at each part built and just before each Awaken (the curve the warp constants map) */
bot.lungsE = [];
function lungsLog(tag) { bot.lungsE.push(tag + ' ' + r2(bot.lastLungsE === undefined ? -99 : bot.lastLungsE)); }
I.on('build', d => { if (s.built >= 3) { const r = BODY.steamRate(s); bot.lungsE.push(d.part + ' ' + (r.m === 0 ? '-' : r2(r.log10()))); } });

/* ---- automation toggles ---- */
/* the greedy player keeps its own (finer) reset rules; the casual one hands them to Reach at its own thresholds */
const GREEDY_AUTO = !!process.env.GREEDY_AUTO;       // experiment: the greedy player hands its resets to Reach too ('rw': Rewinds only)
/* Rule settings as 'mode:value'; an empty string means the shipped default (the switch is turned on and nothing else is touched:
   auto-Overhaul 'goal', auto-Rewind gain x2). GR_RW / GR_OH set GREEDY_AUTO's, SL_AUTO_RW / SL_AUTO_OH sloppy's. */
const SL_AUTO_RW = process.env.SL_AUTO_RW !== undefined ? process.env.SL_AUTO_RW : 'gain:3';
const SL_AUTO_OH = process.env.SL_AUTO_OH !== undefined ? process.env.SL_AUTO_OH : '';
const GR_RW = process.env.GR_RW !== undefined ? process.env.GR_RW : 'gain:10', GR_OH = process.env.GR_OH !== undefined ? process.env.GR_OH : '';
/* NO_HOLD=1: never switch auto-Overhaul off to push a run to the cap (the engine itself holds at the cap since v0.3) */
const NO_HOLD = !!process.env.NO_HOLD;
function rulePatch(spec) {
  if (!spec) return { on: true };
  const p = spec.split(':');
  return { on: true, mode: p[0], value: +p[1] };
}
function autoToggles() {
  if (GREEDY && !GREEDY_AUTO) return;
  if (AUTO) return autoTogglesDefault();
  const M = I.mods(s);
  if (M.autoRewind && !(s.auto.rewind.on)) act({ k: 'setAuto', key: 'rewind', patch: rulePatch(GREEDY ? GR_RW : SL_AUTO_RW) });
  const hold = !NO_HOLD && pushingToCap();          // even a casual player switches auto-Overhaul off to let a run reach the cap
  if (M.autoOverhaul && !(s.auto.overhaul.on) && !hold && !(GREEDY && process.env.GREEDY_AUTO === 'rw')) act({ k: 'setAuto', key: 'overhaul', patch: rulePatch(GREEDY ? GR_OH : SL_AUTO_OH) });
  if (s.auto.overhaul.on && hold) act({ k: 'setAuto', key: 'overhaul', patch: { on: false } });
}
/* the auto player: every switch on, at the shipped settings, the moment the game grants it; never switched off again */
function autoTogglesDefault() {
  const M = I.mods(s), A = s.auto;
  if (M.autoRewind && !A.rewind.on) act({ k: 'setAuto', key: 'rewind', patch: { on: true } });
  if (M.autoOverhaul && !A.overhaul.on) act({ k: 'setAuto', key: 'overhaul', patch: { on: true } });
  if (M.autoTemper && A.temper && !A.temper.on) act({ k: 'setAuto', key: 'temper', patch: { on: true } });
  if (M.autoWarp && A.warp && A.warp.on === false) act({ k: 'setAuto', key: 'warp', patch: { on: true } });
}

/* ---------------------------------------------------------------- challenges */
const JOURNEY_TIMEOUT = 40 * 60;       // sim seconds in one Journey before giving up
const DREAM_TIMEOUT = +(process.env.DREAM_TIMEOUT_MIN || 360) * 60;

function maybeLeave() {
  const a = challengeActive();
  if (!a) return false;
  if (a.kind === 'journey' && s.time.overhaul > JOURNEY_TIMEOUT) {
    bot.jNext[a.def.id] = s.counts.overhauls + 2;
    bot.jNextT[a.def.id] = s.time.played + 3600;          // a failed Journey waits an hour before the next attempt
    bot.jAbandoned++;
    return act({ k: 'leave' });
  }
  if (a.kind === 'dream' && s.time.awaken > DREAM_TIMEOUT) {
    bot.dNext[a.def.id] = s.counts.awakens + 2;
    bot.dPause = s.counts.awakens + 1;                    // after a failed Dream, play one plain Awakening before the next attempt
    bot.dAbandoned++;
    return act({ k: 'leave' });
  }
  return false;
}

/* The menu order (B.DREAMS is listed in tier order since v0.3; a Dream's `needDone` locks it at start). Before v0.3 the bot's
   default was d3,d2,d5,d7,d4,d6,d1,d8 (set DREAM_ORDER to compare). */
const DREAM_ORDER = (process.env.DREAM_ORDER || B.DREAMS.map(d => d.id).join(',')).split(',');
function dreamOrder() { return DREAM_ORDER.map(id => B.DREAMS.find(d => d.id === id)).filter(Boolean).concat(B.DREAMS.filter(d => DREAM_ORDER.indexOf(d.id) < 0)); }
/* Chaining. A Dream clear does not reset the run; another Dream can be started at once (it resets like an Awaken and strikes no
   Sparks; each clear doubles every later Awaken's Sparks). CHAIN=N lets greedy / sloppy start up to N extra Dreams after a clear
   in the same Awakening (CHAIN=99: every Dream it can). Default 0: one Dream per Awakening, started right after the Awaken.
   The auto policy chains by following the Next line (L.nextGoal kind 'dreams'), whatever CHAIN says. */
const CHAIN = +(process.env.CHAIN || 0);
bot.chainN = {};                                      // Dreams started in each Awakening (index: counts.awakens)
function startDream() {
  for (const d of dreamOrder()) {
    if (s.dreams.done[d.id]) continue;
    if ((bot.dNext[d.id] || 0) > s.counts.awakens) continue;
    if (can({ k: 'dream', id: d.id }) && act({ k: 'dream', id: d.id })) { bot.chainN[s.counts.awakens] = (bot.chainN[s.counts.awakens] || 0) + 1; return true; }
  }
  return false;
}
function maybeStartChallenge() {
  if (challengeActive()) return false;
  if (s.counts.awakens >= 1 && !s.lucid && !process.env.NO_DREAMS) {
    if (AUTO) {
      /* the Next line is the auto player's only guide: when it names a Dream, it starts the first one open in the menu */
      const g = L.nextGoal(s);
      if (g && g.kind === 'dreams' && startDream()) return true;
    } else if (!((bot.dPause || 0) > s.counts.awakens)) {
      /* right after an Awaken (once the Sparks are spent), or after a clear while the chain allows another */
      const started = bot.chainN[s.counts.awakens] || 0;
      if (((s.time.awaken < 30 && started === 0) || (CHAIN > 0 && started >= 1 && started <= CHAIN && s.dreams.aw >= 1)) && startDream()) return true;
    }
  }
  /* Journeys: right after an Overhaul (a fresh run loses nothing) */
  if (s.built >= 5 && s.time.overhaul < 30 && !process.env.NO_JOURNEYS) {
    for (const j of B.JOURNEYS) {
      if (s.journeys.done[j.id]) continue;
      if ((bot.jNext[j.id] || 0) > s.counts.overhauls || (bot.jNextT[j.id] || 0) > s.time.played) continue;
      if (can({ k: 'journey', id: j.id })) return act({ k: 'journey', id: j.id });
    }
  }
  return false;
}

/* ---------------------------------------------------------------- resets */
/* Rewind when this run would at least multiply the Cogs earned this Overhaul by REWIND_X (an order of magnitude by
   default: fewer, fuller runs beat many short ones because every run starts slow). REWIND_MODE=peak instead fires when
   log-growth of the Overhaul's Cogs per run-second has peaked (kept for comparison; it waits too long). */
const REWIND_MODE = process.env.REWIND_MODE || 'x';
const REWIND_X = +(process.env.REWIND_X || 10);
const REWIND_FIRST = +(process.env.REWIND_FIRST || 2);
const REWIND_PEAK = +(process.env.REWIND_PEAK || 0.85);
function greedyRewindWanted() {
  if (!L.canRewind(s)) { bot.rwBest = 0; return false; }
  const gain = L.cogGain(s);
  if (gain.lt(1)) return false;
  const earned = cogsEarned();
  if (REWIND_MODE === 'x') {
    if (earned.m === 0) return gain.gte(REWIND_FIRST) || s.time.played - bot.lastProgressT >= 180;   // the first haul: the Hand and a first upgrade
    if (gain.gte(earned.mul(REWIND_X))) return true;
    return s.time.played - bot.lastProgressT >= 180;
  }
  const t = Math.max(1, s.time.rewind);
  const v = (earned.add(gain).log10() - earned.max(1).log10() + (earned.m === 0 ? 0.3 : 0)) / t;
  if (!(bot.rwBest > 0) || v > bot.rwBest) bot.rwBest = v;
  return v < bot.rwBest * REWIND_PEAK || s.time.played - bot.lastProgressT >= 180;
}
function sloppyRewindWanted() {
  if (!L.canRewind(s)) return false;
  const gain = L.cogGain(s);
  if (s.counts.rewinds === 0 && s.counts.overhauls === 0 && s.counts.awakens === 0) return gain.gte(1);   // the new button lights up: pressed
  return gain.gte(cogsEarned().max(1).mul(3));
}
/* greedy Overhauls when the gain doubles the Blueprints in hand, when it completes the next part, or when the
   Blueprints-per-second of this Overhaul have peaked (a plateaued run is better restarted) */
const SL_OH_FRAC = +(process.env.SL_OH_FRAC || 0.5);
/* with the Head built and the cap in sight, push this run to Awaken instead of restarting it (unless it has stalled) */
function pushingToCap() {
  if (!(s.built >= B.PARTS.length && !s.lucid && s.tot.ticksOverhaul.log10() >= B.CAP_E - 12)) return false;
  if (!(bot.capRunE >= 0) || s.tot.ticksOverhaul.log10() > bot.capRunE + 0.5) { bot.capRunE = s.tot.ticksOverhaul.log10(); bot.capRunT = s.time.played; }
  return s.time.played - bot.capRunT < 900;
}
function overhaulWanted() {
  if (!L.canOverhaul(s) || journeyActive()) { bot.ohBest = 0; return false; }      // never mid-Journey; Dreams may Overhaul (their goal is on Awakening totals)
  const gain = L.bpGain(s);
  if (gain.lt(1)) return false;
  if (s.counts.overhauls === 0) return true;
  if (pushingToCap()) return false;
  if (!GREEDY) {                                                       // casual: a decent haul relative to what is in hand, or a run gone flat
    const e = s.tot.ticksOverhaul.log10();
    if (!(bot.slOhE > -Infinity) || e > bot.slOhE + 0.5) { bot.slOhE = e; bot.slOhT = s.time.played; }
    return gain.gte(s.res.blueprints.mul(SL_OH_FRAC).max(3)) || (s.time.played - bot.slOhT > 600 && gain.gte(1));
  }
  if (process.env.NO_OH_AFTER_HEAD && s.built >= B.PARTS.length) return false;

  if (gain.gte(s.res.blueprints.mul(2))) return true;
  const nx = BODY.nextPart(s);
  if (nx && s.res.blueprints.add(gain).gte(BODY.partCost(s.built)) && s.res.blueprints.lt(BODY.partCost(s.built))) return true;
  const raw = BN.pow10((s.tot.ticksOverhaul.log10() - B.OVERHAUL_AT_E) / B.BP_DIV).mul(I.mods(s).blueprints);   // unfloored: floor() steps would fake a peak
  const v = raw.toNumber() / Math.max(60, s.time.overhaul);
  if (!(bot.ohBest > 0) || v > bot.ohBest) bot.ohBest = v;
  return v < bot.ohBest * 0.8;
}

/* ---------------------------------------------------------------- policies */
function decideGreedy() {
  const M0 = I.mods(s);
  pollAuto();
  tapGolden();

  /* the first seconds: crank until the Pawl is affordable, then buy it */
  if (!s.pawl) {
    I.sim.setHold(s, true);
    if (can({ k: 'pawl' })) { act({ k: 'pawl' }); return; }
    /* a Heart level first only when it gets the Pawl sooner (judged at full crank) */
    const a = { k: 'gear', t: 'main', i: 0, n: 1 };
    if (can(a)) {
      const c = I.costOf(s, a).amt.toNumber(), have = s.res.ticks.toNumber(), need = B.PAWL_COST - have;
      const L = s.trains.main[0].lvl, r = B.CRANK.speed * I.sim.payout(s, 'main').toNumber() * L;
      const r2_ = r * (L + 1) / L * B.LVL_MULT;
      if ((need + c) / r2_ < need / r) act(a);
    }
    return;
  }
  overwindHold();

  /* resets first: a purchase made just before a reset is wasted */
  const autoRw = GREEDY_AUTO && M0.autoRewind && s.auto.rewind.on, autoOh = GREEDY_AUTO && process.env.GREEDY_AUTO !== 'rw' && M0.autoOverhaul && s.auto.overhaul.on;
  if (L.canAwaken(s) && s.counts.awakens === 0 && !bot.snapAw) { bot.snapAw = true; snapshot('aw1'); }
  if (L.canAwaken(s) && act({ k: 'awaken' })) { bot.lastProgressT = s.time.played; }
  else if (!autoOh && overhaulWanted() && act({ k: 'overhaul' })) { bot.lastProgressT = s.time.played; }
  else if (!autoRw && greedyRewindWanted()) act({ k: 'rewind' });
  maybeLeave();

  pollAuto();
  buyWorkshop();
  temperAll();
  buyMainGreedy();
  buyBody({ reserve: true, letAuto: true });
  buyCreatures();
  warpControl();
  maybeStartChallenge();
  autoToggles();
  pollGears();
}

/* sloppy: every 5 s, cheapest affordable thing, no Overwind, no Golden Cogs */
function decideSloppy() {
  pollAuto();
  if (!s.pawl) {
    I.sim.setHold(s, true);
  } else {
    I.sim.setHold(s, false);
  }
  const M = I.mods(s);

  if (L.canAwaken(s) && s.counts.awakens === 0 && !bot.snapAw) { bot.snapAw = true; snapshot('aw1'); }
  if (L.canAwaken(s) && act({ k: 'awaken' })) { /* done */ }
  else if (overhaulWanted() && act({ k: 'overhaul' })) { /* done */ }
  else if (sloppyRewindWanted() && act({ k: 'rewind' })) { /* done */ }
  maybeLeave();
  pollAuto();

  for (let n = 0; n < 5; n++) {
    const cands = [];
    if (!s.pawl) cands.push({ k: 'pawl' });
    for (let i = 0; i < B.GEARS.length; i++) if (!starBlocked(i)) cands.push({ k: 'temper', i: i });
    if (NO_STAR && I.mods(s).autoTemper && s.auto.temper && s.auto.temper.on) act({ k: 'setAuto', key: 'temper', patch: { on: false } });
    /* a casual player leaves a row alone once its auto-buyer is working */
    for (let i = 0; i < B.GEARS.length; i++) if (!L.autoGearActive(s, i)) cands.push({ k: 'gear', t: 'main', i: i, n: 1 });
    for (const id of B.GLOBAL_ORDER) if (!L.autoGlobalActive(s, id)) cands.push({ k: 'global', id: id, n: 1 });
    /* each resource is a separate pot: pick the cheapest in each, then do the one with the cheapest absolute cost */
    for (const a of autoOrder()) cands.push(a);           // auto-buyers compete on price with the Workshop (both cost Cogs); listed first, a tie goes to them
    for (const w of WS_ALL) cands.push({ k: 'workshop', id: w.id });
    if (can({ k: 'build' })) cands.push({ k: 'build' });
    /* a casual player saves for the next body part and lets a quarter of each Overhaul's Blueprints go to the trains */
    const nxp = BODY.nextPart(s);
    if (!M.autoTrains) for (const g of bodyGearCandidates()) {
      const c = I.costOf(s, g);
      if (nxp && c && c.amt.gt(bot.slBudget)) continue;
      cands.push(g);
    }
    for (let i = 0; i < B.CHAMBERS.length; i++) cands.push({ k: 'chamber', i: i });
    for (const m of B.MIND) cands.push({ k: 'mind', id: m.id });
    for (const c of B.CREATURES) cands.push({ k: 'creature', id: c.id });
    /* free things (Temper) and the Pawl first, then cheapest absolute cost; compare within a resource by price */
    let best = null, bc = Infinity;
    for (const a of cands) {
      if (!can(a)) continue;
      const c = I.costOf(s, a);
      const cl = c ? c.amt.log10() : -Infinity;
      /* resources are not comparable: weight non-Tick resources as cheap only relative to their own scale */
      const score = (a.k === 'temper') ? -1e9 : cl - ((c && c.res !== 'ticks') ? 1e3 : 0);
      if (score < bc) { bc = score; best = a; }
    }
    if (!best) break;
    /* a casual player still uses the x10 / Max toggle when a level costs a sliver of the pot */
    if (best.k === 'gear' || best.k === 'global') {
      const c = I.costOf(s, best), body = best.t && best.t !== 'main';
      best.n = bulkFor(c.amt.log10(), body && BODY.nextPart(s) ? bot.slBudget : s.res[c.res]);
      if (!body) best.n = fitN(best, best.n);
    }
    const paid = I.costOf(s, best);
    if (!act(best)) break;
    if (best.k === 'gear' && best.t && best.t !== 'main' && paid) bot.slBudget = bot.slBudget.sub(paid.amt);
    bot.lastProgressT = s.time.played;
  }
  warpControl();
  maybeStartChallenge();
  autoToggles();
  pollGears();
}

/* auto: the casual player of decideSloppy (every 5 s, cheapest thing per resource, x10 / Max on slivers, no Overwind, no Golden
   Cogs, saves for the next part with a quarter of each Overhaul's Blueprints for the trains), except that each chore the game
   automates is handed over the moment it is granted, at the shipped settings, and never done by hand again while that automation
   is live: Temper (auto-Temper), main gears / Movements (an installed auto-buyer), Rewind (auto-Rewind gain x2), Overhaul
   (auto-Overhaul 'goal'), body trains (the Moth), parts (the Beetle), warp (the Governor). Where a rule switches automation off
   (Barehanded, the Dream of One Hand) it plays those chores by hand again. It never pushes a run to the cap by switching
   auto-Overhaul off (the engine holds at the cap). Awaken is always pressed by hand when it lights up. Journeys: the first open
   one right after an Overhaul. Dreams: whenever the Next line names one. */
function decideAuto() {
  pollAuto();
  I.sim.setHold(s, !s.pawl);
  const M = I.mods(s);
  if (L.canAwaken(s) && s.counts.awakens === 0 && !bot.snapAw) { bot.snapAw = true; snapshot('aw1'); }
  autoTogglesDefault();
  const autoOh = M.autoOverhaul && s.auto.overhaul.on, autoRw = M.autoRewind && s.auto.rewind.on;
  if (L.canAwaken(s) && act({ k: 'awaken' })) { /* done */ }
  else if (!autoOh && overhaulWanted() && act({ k: 'overhaul' })) { /* done */ }
  else if (!autoRw && sloppyRewindWanted() && act({ k: 'rewind' })) { /* done */ }
  maybeLeave();
  pollAuto();
  /* one pot per resource (Ticks, Cogs, Blueprints, Pulse, Thought, Sparks; free actions first): each round buys the cheapest
     affordable thing in every pot. (sloppy's single global pick lets the Cogs pot starve the Ticks pot: after an Awaken it can
     sit on an unbought Second Wheel for hours while every pick goes to the Workshop.) */
  for (let n = 0; n < 8; n++) {
    const M1 = I.mods(s), cands = [];
    if (!s.pawl) cands.push({ k: 'pawl' });
    if (!(M1.autoTemper && s.auto.temper.on)) for (let i = 0; i < B.GEARS.length; i++) cands.push({ k: 'temper', i: i });
    for (let i = 0; i < B.GEARS.length; i++) if (!L.autoGearActive(s, i)) cands.push({ k: 'gear', t: 'main', i: i, n: 1 });
    for (const id of B.GLOBAL_ORDER) if (!L.autoGlobalActive(s, id)) cands.push({ k: 'global', id: id, n: 1 });
    for (const a of autoOrder()) cands.push(a);
    for (const w of WS_ALL) cands.push({ k: 'workshop', id: w.id });
    if (!(M1.autoParts && s.auto.parts.on) && can({ k: 'build' })) cands.push({ k: 'build' });
    const nxp = BODY.nextPart(s);
    if (!(M1.autoTrains && s.auto.trains.on)) for (const g of bodyGearCandidates()) {
      const c = I.costOf(s, g);
      if (nxp && c && c.amt.gt(bot.slBudget)) continue;
      cands.push(g);
    }
    for (let i = 0; i < B.CHAMBERS.length; i++) cands.push({ k: 'chamber', i: i });
    for (const m of B.MIND) cands.push({ k: 'mind', id: m.id });
    for (const c of B.CREATURES) cands.push({ k: 'creature', id: c.id });
    const pots = {};
    for (const a of cands) {
      if (!can(a)) continue;
      const c = I.costOf(s, a);
      const pot = c ? c.res : 'free', cl = c ? c.amt.log10() : -Infinity;
      if (!pots[pot] || cl < pots[pot].cl) pots[pot] = { a: a, cl: cl };
    }
    let any = false;
    for (const pot of ['free'].concat(Object.keys(pots).filter(k => k !== 'free'))) {
      if (!pots[pot]) continue;
      const best = pots[pot].a;
      if (!can(best)) continue;                       // a free action (build, Temper) may have changed what the pot holds
      if (best.k === 'gear' || best.k === 'global') {
        const c = I.costOf(s, best), body = best.t && best.t !== 'main';
        best.n = bulkFor(c.amt.log10(), body && BODY.nextPart(s) ? bot.slBudget : s.res[c.res]);
        if (!body) best.n = fitN(best, best.n);
      }
      const paid = I.costOf(s, best);
      if (!act(best)) continue;
      any = true;
      if (best.k === 'gear' && best.t && best.t !== 'main' && paid) bot.slBudget = bot.slBudget.sub(paid.amt);
      bot.lastProgressT = s.time.played;
    }
    if (!any) break;
  }
  warpControl();
  maybeStartChallenge();
  pollGears();
}

/* ---------------------------------------------------------------- the Clocktower (after Lucid) */
/* The player at the tower: Whale and Mind first, then the cheapest open wheel for as long as Sparks last, Strike the moment the hand is
   there. With the Pendulum on nothing is reset by hand, so the climb is the game's own automation. t0: the time Lucid was reached. */
const TW = { t0: s.lucid ? s.time.played - OPT.past * 60 : null, strikes: [], buys: [], hand: null, peal: null, swings0: 0, pealT: null, swapT: 0, stuck: 0 };
function towerOn() { return !!(I.tower && I.tower.open(s)); }
function towerT() { return s.time.played - TW.t0; }
if (I.BAL.TOWER) {
  I.on('lucid', () => { if (TW.t0 === null) TW.t0 = s.time.played; });
  I.on('buy', d => { if (towerOn() && bot.inAct) TW.buys.push([towerT(), d.k]); });
  I.on('strike', d => { mark('Hour ' + d.hour + ' struck'); TW.buys.push([towerT(), 'strike']); });
}
function towerComps() {
  if (!I.tower.slotsOpen(s) || OPT.comp === 'none') return;
  const T = I.tower, all = B.TOWER.COMPS.map(c => c.id);
  const want = !OPT.comp || OPT.comp === 'swap' ? all : OPT.comp.split(',');
  for (const id of want) {
    if (s.tower.comps[id].own) continue;
    if (!can({ k: 'compBuy', id: id })) break;                          // in order: save up for the next one
    if (act({ k: 'compBuy', id: id })) act({ k: 'compMount', id: id, slot: 0 });
  }
  /* then upgrades: the mounted one first, so a Complication still wanted always comes before them */
  if (!OPT.noUp && want.every(id => s.tower.comps[id].own) && s.tower.slots[0]) while (act({ k: 'compUp', id: s.tower.slots[0] })) TW.ups = (TW.ups || 0) + 1;
  if (OPT.comp === 'swap' && s.time.played - TW.swapT >= 600) {         // the player who tries everything
    const own = all.filter(id => s.tower.comps[id].own), at = own.indexOf(s.tower.slots[0]);
    TW.swapT = s.time.played;
    if (own.length > 1) act({ k: 'compMount', id: own[(at + 1) % own.length], slot: 0 });
  }
  if (!s.tower.slots[0]) { const own = want.filter(id => s.tower.comps[id].own); if (own.length) act({ k: 'compMount', id: own[own.length - 1], slot: 0 }); }
}
/* ---- past Hour IV ---- */
/* the Peals that hold the records of the changes a player can ring without giving up the automation (PACING.md, "Nine records"), best first */
const TOUR = [['teeth', 'still', 'lead'], ['teeth', 'still', 'small', 'lead'], ['teeth', 'still', 'lead', 'rust'], ['silence', 'teeth', 'still', 'lead'], ['teeth', 'fog']];
const TOUR_SECS = 120;                                // a score is nearly settled after a minute
/* the Procession: growth while the Hour is young, Strokes for its last stretch */
const MARCHES = {
  default: B.TOWER.MARCH.map(d => d.id),
  early: ['fox', 'moth', 'owl', 'beetle', 'hare', 'whale'],
  late: ['hare', 'moth', 'owl', 'whale', 'beetle', 'fox']
};
const MARCH_LATE = +(process.env.MARCH_LATE || 0.56);   // the minute hand past this: the last stretch
const TRAIN = ['moth', 'owl', 'beetle', 'whale', 'fox', 'hare'];     // of two at one price, the first
const PAIR = ['fusee', 'tourbillon'];                  // the quickest of the six from Hour IV to VIII (PACING.md)
const DREAM_PAIR = ['tourbillon', 'repeater'];         // a Dream asks for height, not Strokes
const pairWanted = () => !OPT.comp || OPT.comp === 'swap' ? (OPT.until === 'deep' && I.tower.deepOpen(s) ? DREAM_PAIR : PAIR) : OPT.comp === 'none' ? [] : OPT.comp.split(',');
function mountPair(pair) {
  const n = Math.min(I.tower.slotsOpen(s), pair.length);
  for (let k = 0; k < n; k++) if (s.tower.comps[pair[k]].own && s.tower.slots[k] !== pair[k]) act({ k: 'compMount', id: pair[k], slot: k });
}
function lateComps() {
  const all = B.TOWER.COMPS.map(c => c.id);
  let pair = pairWanted();
  if (OPT.comp === 'none') return;
  for (const id of OPT.comp && OPT.comp !== 'swap' ? pair : all) if (!s.tower.comps[id].own) act({ k: 'compBuy', id: id });
  if (OPT.comp === 'swap') {                                            // the player who tries everything: each pair in turn
    const pairs = [];
    all.forEach((a, i) => all.slice(i + 1).forEach(b => pairs.push([a, b])));
    pair = pairs[Math.floor(s.time.played / 600) % pairs.length];
  }
  if (OPT.swingSwap) {
    /* wear them all in first, then: what helps the climb while it climbs, what counts at the swing for the last seconds */
    const raw = all.filter(id => s.tower.comps[id].own && s.tower.comps[id].wear < 1);
    pair = raw.length ? raw.concat(all.filter(id => raw.indexOf(id) < 0)).slice(0, 2)
      : I.tower.pendulum(s).left <= 2 ? ['fusee', 'moonphase'] : DREAM_PAIR;
  }
  mountPair(pair);
}
/* Chimes go to whatever is cheapest among what works now: the Complications in use and, from Hour VI on, the creatures' training */
function spendChimes() {
  for (let g = 0; g < 60; g++) {
    const c = [];
    if (!OPT.noUp) (OPT.swingSwap || OPT.comp === 'swap' ? B.TOWER.COMPS.map(d => d.id) : s.tower.slots.filter(Boolean)).forEach(id => c.push({ k: 'compUp', id: id }));
    if (!OPT.noTrain) TRAIN.forEach(id => c.push({ k: 'marchUp', id: id }));
    let best = null, bc = null;
    for (const a of c) { const i = I.info(s, a), p = i.locked || i.max ? null : I.costOf(s, a); if (p && (!bc || p.amt.lt(bc))) { bc = p.amt; best = a; } }
    TW.nextChime = bc ? bc.toNumber() : null;
    if (!best || !can(best) || !act(best)) return;
  }
}
function setMarch() {
  if (s.tower.hour < B.TOWER.MARCH_HOUR) return;
  const phase = MARCHES[OPT.march] ? OPT.march : !I.tower.hourAt(s) || I.tower.progress(s) >= MARCH_LATE ? 'late' : 'early';
  MARCHES[phase].forEach((id, k) => { if (s.tower.march.order[k] !== id) act({ k: 'marchMove', id: id, to: k }); });
}
const HAND_DREAMS = ['d3', 'd8'];                      // no automation, or none of the Menagerie's: played as before Lucid
const HAND_SECS = +(process.env.HAND_SECS || 1);     // how often that player gets round everything
const DEEP = OPT.deep ? OPT.deep.split(',') : B.DREAMS.map(d => d.id);
const GIVE_UP = +(process.env.GIVE_UP_MIN || 30) * 60;  // of play in one Dream, then it tries another
TW.deep = {}; TW.gave = {}; TW.spent = {};             // seconds each cleared one took, attempts that were left included; times it was left; seconds so far
I.on('challenge', d => {
  if (!d.deep || d.type === 'start') return;
  TW.spent[d.id] = (TW.spent[d.id] || 0) + s.time.played - TW.deepT;
  if (d.type === 'done') TW.deep[d.id] = TW.spent[d.id];
});
/* Returns true when there is nothing more to do this time (a Peal or a Dream is under way) */
function decideLate() {
  const T = I.tower, a = challengeActive();
  if (s.tower.peal.active) {
    if (s.time.played - TW.pealT >= TOUR_SECS) act({ k: 'pealEnd' });
    return true;
  }
  if (a) {
    TW.deepE = l10(s.tot.ticksAwaken);
    if (HAND_DREAMS.indexOf(a.def.id) < 0) { if (!OPT.noWorkshop) buyWorkshop(); }           // the rest is automatic; Workshop levels are bought by hand, and the Fox keeps them
    else if (s.time.played >= (TW.handT || 0)) { TW.handT = s.time.played + HAND_SECS; decideGreedy(); }
    /* it will not come yet: leave it for another, and come back to it */
    if (DEEP.filter(x => !s.dreams.deep[x]).length > 1 && s.time.awaken >= GIVE_UP) { TW.gave[a.def.id] = (TW.gave[a.def.id] || 0) + 1; act({ k: 'leave' }); }
    return true;
  }
  if (!OPT.noPeal) {
    const set = TOUR.find(p => p.some(id => !s.tower.peal.best[id]));
    if (set && act({ k: 'pealStart', changes: set })) { TW.pealT = s.time.played; return true; }
  }
  lateComps();
  if (!OPT.noWorkshop) buyWorkshop();
  spendChimes();
  setMarch();
  const len = OPT.wide && OPT.wide.split(',').indexOf(T.march(s).next) >= 0 ? 'long' : OPT.len;
  if (s.tower.pend.on && OPT.len !== 'off' && s.tower.pend.len !== len) act({ k: 'pendSet', len: len });
  if (OPT.until === 'deep' && T.deepOpen(s)) {
    const left = DEEP.filter(x => !s.dreams.deep[x]).sort((x, y) => (TW.gave[x] || 0) - (TW.gave[y] || 0)), id = left[0];     // in order, the ones left once after the rest
    if (id && act({ k: 'dream', id: id })) { TW.deepT = s.time.played; return true; }
  }
  return false;
}
function decideTower() {
  const T = I.tower, pend = s.tower.pend, late = s.tower.hour >= B.TOWER.PEAL_HOUR && OPT.until !== 'peal';     // read before a Strike here: play up to Hour IV is what it always was
  tapGoldenTower();
  if (OPT.curve && towerT() >= (TW.curveT || 0)) { TW.curveT = towerT() + OPT.curve * 60; put('CURVE ' + (towerT() / 60).toFixed(0) + ' min  hour ' + s.tower.hour + '  Strokes 1e' + r2(s.tower.strokes.l1p()) + '  swing 1e' + r2(T.swingPreview(s).l1p()) + '  wheels ' + s.tower.wheels.map(w => w.lvl).join('/') + '  E' + Math.round(s.tower.lastE) + (challengeActive() ? '  climb 1e' + r2(l10(s.tot.ticksAwaken)) : '') + (T.ninth(s).open ? '  ninth ' + T.ninth(s).lvl + ' x1e' + r2(T.ninth(s).x.l1p()) : '')); }
  if (late && decideLate()) return;
  /* a player who looks in now and then has had the resets on automatic since the Right Arm; the greedy checkpoints have them off */
  if (OPT.lazy) for (const key of ['rewind', 'overhaul']) if (!s.auto[key].on) act({ k: 'setAuto', key: key, patch: { on: true } });
  if (s.tower.peal.active) {
    if (s.time.played - TW.pealT >= 600) { TW.peal = { score: T.pealScore(s), e: l10(s.tot.ticksAwaken) }; act({ k: 'pealEnd' }); TW.peal.bonus = T.pealBonus(s); }
    return;
  }
  if (!pend.on) {
    /* the last node of the Mind is out of reach of a one minute Awakening: hold one for it, once, unless --no-mind */
    const hold = !OPT.noMind && s.creatures.whale && B.MIND.some(m => !s.mind[m.id]) && s.time.awaken < 600;
    if (L.canAwaken(s) && s.time.awaken >= OPT.aw && !hold) act({ k: 'awaken' });
    else if ((hold || !L.canAwaken(s)) && L.canOverhaul(s) && L.ohRule(s, { asIf: true }).conds.some(c => c.met)) act({ k: 'overhaul' });
  }
  /* Sparks go first to what multiplies them */
  for (const c of B.CREATURES) if (!s.creatures[c.id] && can({ k: 'creature', id: c.id })) act({ k: 'creature', id: c.id });
  for (const m of B.MIND) if (!s.mind[m.id] && can({ k: 'mind', id: m.id })) act({ k: 'mind', id: m.id });
  /* Chambers, where the Beetle is told not to buy them: only while they are cheap */
  if (!pend.on && !(I.mods(s).autoChambers && s.auto.chambers.on)) for (let i = 0; i < B.CHAMBERS.length; i++) { const c = I.costOf(s, { k: 'chamber', i: i }); if (c && c.amt.mul(100).lte(s.res[c.res]) && can({ k: 'chamber', i: i })) act({ k: 'chamber', i: i }); }
  if ((T.hourAt(s) || OPT.park) && B.CREATURES.every(c => s.creatures[c.id])) {
    for (let g = 0; g < 200; g++) {
      let best = -1, bc = null;
      for (let i = 0; i < B.TOWER.WHEELS.length; i++) {
        if (T.wheelLocked(s, i)) break;
        const c = T.wheelCost(s, i, 1);
        if (!bc || c.lt(bc)) { bc = c; best = i; }
      }
      if (!can({ k: 'towerWheel', i: best, n: 1 })) break;
      act({ k: 'towerWheel', i: best, n: 1 });
    }
  }
  if (TW.hand === null && T.progress(s) >= 0.1) TW.hand = towerT();
  if (T.canStrike(s)) {
    TW.strikes.push({ h: s.tower.hour + 1, t: towerT(), sw: s.tower.swingsTotal - TW.swings0, wheels: s.tower.wheels.map(w => w.lvl).join('/'), e: s.tower.lastE, pay: T.chimeGain(s).toNumber() });
    TW.swings0 = s.tower.swingsTotal;
    act({ k: 'strike' });
  }
  if (s.tower.hour >= B.TOWER.PEND_HOUR && OPT.len !== 'off' && !s.tower.pend.on) act({ k: 'pendSet', on: true, len: OPT.len });
  if (!late) towerComps();
  if (OPT.until === 'peal' && !TW.peal && s.tower.hour >= B.TOWER.PEAL_HOUR) {
    act({ k: 'pealStart', changes: (process.env.PEAL || 'hand,silence').split(',') });
    TW.pealT = s.time.played;
  }
}
function tapGoldenTower() { if (!OPT.lazy) tapGolden(); }
/* the longest time without a purchase or a Strike, up to `lim`: [seconds, from when] */
function towerGap(lim) {
  let p = OPT.past * 60, g = 0, at = p;
  for (const x of TW.buys.map(b => b[0]).concat([towerT()])) { const y = Math.min(x, lim); if (y - p > g) { g = y - p; at = p; } p = Math.max(p, y); }
  return [g, at];
}
function towerReport() {
  if (!I.tower || TW.t0 === null || !towerOn()) return;
  const m = x => x === null || x === undefined ? '-' : (x / 60).toFixed(1) + 'm';
  const first = TW.buys.find(x => x[1] === 'towerWheel'), end = towerT();
  const from = OPT.past * 60, gap = lim => { const g = towerGap(lim); return m(g[0]) + '@' + m(g[1]); };
  put('TOWER seed ' + OPT.seed + ' len ' + OPT.len + ' aw ' + OPT.aw + ' comp ' + (OPT.comp || 'all') + (OPT.lazy ? ' lazy ' + OPT.lazy : '') + ' | first wheel ' + m(first && first[0]) + ' hand>10% ' + m(TW.hand) + ' | ' +
    TW.strikes.map(x => 'H' + x.h + ' ' + m(x.t) + ' (' + x.sw + ' sw, ' + x.wheels + ', E' + Math.round(x.e) + ', +' + x.pay + ')').join(' ') +
    ' | longest wait first hour ' + gap(from + 3600) + ', all ' + gap(1e12) + ' | end ' + m(end) + ' hour ' + s.tower.hour + ' strokes ' + fmtN(s.tower.strokes) + ' swings ' + s.tower.swingsTotal +
    ' mounted ' + (s.tower.slots.filter(Boolean).join('+') || '-') + ' up ' + B.TOWER.COMPS.map(c => s.tower.comps[c.id].lvl).join('/') + ' chimes ' + s.res.chimes.toNumber() +
    (s.tower.hour > 4 ? ' (next costs ' + TW.nextChime + ') bonus x' + r2(I.tower.pealBonus(s)) + ' train ' + TRAIN.map(id => s.tower.march.lvl[id]).join('/') + ' ninth ' + s.tower.ninth.lvl + ' x' + fmtN(I.tower.ninth(s).x) : '') +
    (OPT.until === 'deep' ? ' | deeper ' + DEEP.map(id => id + ' ' + (TW.gave[id] ? 'left x' + TW.gave[id] + ' in all ' : '') + (TW.deep[id] === undefined ? '- (1e' + Math.round(TW.deepE || 0) + ')' : m(TW.deep[id]))).join(' ') : '') + (TW.peal ? ' | Peal score ' + Math.round(TW.peal.score) + ' at 1e' + Math.round(TW.peal.e) + ', bonus x' + r2(TW.peal.bonus) : ''));
}

/* ---------------------------------------------------------------- run loop */
const STEP_FIXED = +(process.env.STEP_FIXED || 0);   // force one step size everywhere (validates the coarse late steps)
function stepSize(t) {
  if (STEP_FIXED > 0) return STEP_FIXED;
  if (t < 600) return OPT.step;
  if (t < 3600) return Math.max(OPT.step, 0.5);
  return Math.max(OPT.step, 1);
}
function decideInterval() {
  if (towerOn()) return OPT.lazy || 1;
  if (!GREEDY) return 5;
  for (let i = 0; i < B.GEARS.length; i++) if (!L.autoGearActive(s, i)) return 1;
  for (const id of B.GLOBAL_ORDER) if (!L.autoGlobalActive(s, id)) return 1;
  return 2;
}

function reached(what) {
  const mm = /^(rw|oh|aw|parts|t|hour)(\d+(?:\.\d+)?)$/.exec(what);
  if (mm) {
    const n = +mm[2];
    if (mm[1] === 'hour') return !!s.tower && s.tower.hour >= n;
    return mm[1] === 'rw' ? s.counts.rewinds >= n : mm[1] === 'oh' ? s.counts.overhauls >= n : mm[1] === 'aw' ? s.counts.awakens >= n : mm[1] === 'parts' ? s.built >= n : s.time.played >= n;
  }
  switch (what) {
    case 'rewind': return s.counts.rewinds >= 1;
    case 'overhaul': return s.counts.overhauls >= 1;
    case 'head': return s.built >= B.PARTS.length;
    case 'awaken': return s.counts.awakens >= 1;
    case 'lucid': return !!s.lucid;
    case 'peal': return !!TW.peal;
    case 'deep': return DEEP.every(id => s.dreams.deep[id]);
  }
  return false;
}
function goalReached() { return reached(OPT.until); }

function sampleLine(t) {
  const lt = s.res.ticks.m === 0 ? 0 : s.res.ticks.log10();
  const lr = I.sim.rate(s, 'main');
  const lrate = lr.m === 0 ? -Infinity : lr.log10();
  bot.samples.push([r2(t), r2(lt)]);
  if (!isFinite(lt) || lt !== lt) throw new Error('log10(Ticks) is not finite at t=' + fmtT(t) + ': ' + JSON.stringify(s.res.ticks));
  say('  ' + fmtT(t).padStart(8) + '   log10(Ticks) ' + r2(lt).toFixed(2).padStart(8) + '   log10(Ticks/s) ' + (isFinite(lrate) ? r2(lrate).toFixed(2) : '-inf').padStart(8) +
    '   rw ' + s.counts.rewinds + ' oh ' + s.counts.overhauls + ' aw ' + s.counts.awakens + ' parts ' + s.built +
    (s.counts.awakens > 0 ? '  awkE ' + r2(s.tot.ticksAwaken.log10()) : '') + (s.counts.overhauls > 0 || s.counts.awakens > 0 ? '  BP ' + fmtN(s.res.blueprints) + ' runE ' + r2(s.tot.ticksOverhaul.log10()) + (s.built >= 5 ? ' miles ' + r2(s.res.miles.l1p()) : '') + ' bpGain ' + fmtN(L.bpGain(s)) : '') +
    (s.counts.overhauls > 0 || s.counts.awakens > 0 ? '  cogs 1e' + r2(s.res.cogs.l1p()) + ' grip 1e' + r2(s.res.grip.l1p()) + ' reach 1e' + r2(s.res.reach.l1p()) + (s.built >= 7 ? ' thought 1e' + r2(s.res.thought.l1p()) : '') + ' stars ' + starTot() + ' mw ' + B.MASTERWORKS.map(w => s.workshop[w.id] || 0).join('/') + ' ms ' + (s.workshop.mainspring || 0) : ''));
}

function dumpTrain(t) {
  const M = I.mods(s), f = (x) => r2(x.m === 0 ? -99 : x.log10());
  const g = s.trains.main.map((g, i) => g.lvl > 0 ? i + ':L' + g.lvl + 'T' + g.temper + ' sp' + f(I.sim.speed(s, 'main', i)) + ' th' + f(g.teeth) + ' m' + f(g.mult) + ' gm' + f(I.sim.gearMult(s, 'main', i)) : '').filter(x => x).join(' | ');
  const gl = B.GLOBAL_ORDER.map(id => id[0] + s.globals[id]).join(' ');
  put('  DUMP ' + fmtT(t) + ' ohE ' + f(s.tot.ticksOverhaul) + ' rate ' + f(I.sim.rate(s, 'main')) + ' pay ' + f(I.sim.payout(s, 'main')) + ' tick ' + f(M.tick) + ' spd ' + f(M.speed) + ' gain ' + f(M.gain) + ' ' + gl + ' ow ' + (s.overwind.active > 0 ? 'ON' : '-') + '\n       ' + g);
}

function checkStall(t) {
  /* A: 20 simulated minutes with no reset and Ticks earned this run still flat */
  const run = s.tot.ticksRewind.m === 0 ? 0 : s.tot.ticksRewind.log10();
  bot.runE.push([t, run]);
  while (bot.runE.length > 1 && bot.runE[0][0] < t - 1200 - 30) bot.runE.shift();
  if (t - bot.lastResetT >= 1200 && bot.runE.length > 1) {
    let ref = null;
    for (const p of bot.runE) { if (p[0] <= t - 1200) ref = p; }
    if (ref && run - ref[1] < 0.01) {
      return 'no growth in log10(Ticks) above 0.01 for 20 minutes since the last reset (run log10 ' + r2(run) + ', ' + fmtT(bot.lastResetT) + ' last reset)';
    }
  }
  /* B: an hour with no milestone, no Ticks record, and under 1 order of magnitude of progress in the current Awakening */
  const rec = s.stats.maxTicksE;
  if (rec > bot.bestE + 0.01) { bot.bestE = rec; bot.bestET = t; }
  const awk = s.tot.ticksAwaken.m === 0 ? 0 : s.tot.ticksAwaken.log10();
  if (awk > bot.awkE + 1 || awk < bot.awkE - 1) { bot.awkE = awk; bot.awkET = t; }     // a drop is a reset: also counts as movement
  if (t - Math.max(bot.lastMilestoneT, bot.bestET, bot.awkET) >= 3600) {
    return 'no new milestone, Ticks record or order of magnitude of progress for 60 minutes (record log10 ' + r2(rec) + ', this Awakening log10 ' + r2(awk) + ')';
  }
  return null;
}

function run() {
  const wall0 = Date.now();
  say('idol pacing bot  policy=' + policy + '  until=' + OPT.until + '  max=' + OPT.maxHours + 'h  step=' + OPT.step + 's  seed=' + OPT.seed);
  say('');
  let nextDecide = 0, nextSample = 60, nextStall = 10;
  let stopReason = 'max-hours';
  try {
    while (s.time.played < MAX_T) {
      const dt = stepSize(s.time.played);
      /* at the tower a whole climb passes in a second or two, which one long step cannot show: there the bot runs the game's own live steps */
      if (towerOn()) I.sim.advance(s, dt); else I.sim.step(s, dt);
      bot.steps++;
      const t = s.time.played;
      if (t >= nextDecide) {
        bot.decisions++;
        if (policy === 'idle') { /* does nothing: exercises the stall detector */ } else if (towerOn()) decideTower(); else if (GREEDY) decideGreedy(); else if (AUTO) decideAuto(); else decideSloppy();
        nextDecide = t + Math.max(decideInterval(), dt - 1e-9);
      } else {
        pollGears();
      }
      if (GREEDY && !OPT.lazy && s.golden.life > 0 && !(t >= nextDecide)) tapGolden();
      if (OPT.dump && t >= (bot.nextDump || 0)) { bot.nextDump = t + OPT.dump; dumpTrain(t); }
      if (t >= nextSample) {
        sampleLine(t);
        nextSample += t < 3600 ? 60 : 600;
        if (nextSample <= t) nextSample = t + 60;
      }
      if (s.warp.on && !I.mods(s).noWarp) { bot.warpT = (bot.warpT || 0) + dt; bot.warpX = (bot.warpX || 0) + dt * (s.warp.factor - 1); }
      if (t >= nextStall) {
        pollSustain();
        pollAutoOh(10);
        pollGoal();
        nextStall = t + 10;
        const why = checkStall(t);
        if (why && process.env.NO_STALL_STOP) { if (!bot.stallLog) bot.stallLog = []; if (!bot.stallLog.length || t - bot.stallLog[bot.stallLog.length - 1] > 3600) { bot.stallLog.push(t); say('[' + fmtT(t) + '] STALL ' + why); } }
        else if (why) { bot.stalled = true; bot.reason = why; stopReason = 'stalled'; break; }
      }
      if (s.counts.overhauls === 0 && s.counts.awakens === 0 && bot.toRewind.length === s.counts.rewinds && L.canRewind(s)) bot.toRewind.push(Math.round(s.time.rewind));
      {
        const rn = I.sim.rate(s, 'main');
        if (!s.lucid) { const lr = rn.log10(); if (lr > bot.peakRate) { bot.peakRate = lr; bot.peakRateT = t; } }
        starRecoveryPoll(rn, t);
        bot.prevRate = rn;
      }
      if (bot.snapAtT.length && t >= bot.snapAtT[0][0]) bot.snapDue = bot.snapAtT.shift()[1];
      if (bot.snapDue) { const tag = bot.snapDue; bot.snapDue = null; if (!bot.snapTags[tag]) { bot.snapTags[tag] = true; snapshot(tag); } }
      if (OPT.saveAt && !bot.saved && reached(OPT.saveAt)) {
        bot.saved = true;
        fs.writeFileSync(OPT.saveFile || path.join(process.cwd(), 'idol-' + OPT.saveAt + '.json'), I.save.serialize(s));   // default: the current directory
      }
      if (goalReached()) { stopReason = 'goal: ' + OPT.until; break; }
    }
  } catch (err) {
    bot.exception = err;
    bot.stalled = true;
    bot.reason = 'exception at t=' + fmtT(s.time.played) + ': ' + (err && err.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : err);
    stopReason = 'exception';
  }
  const wall = Date.now() - wall0;
  if (bot.samples.length === 0 || bot.samples[bot.samples.length - 1][0] < s.time.played - 1) {
    try { bot.samples.push([r2(s.time.played), r2(s.res.ticks.m === 0 ? 0 : s.res.ticks.log10())]); } catch (e) { /* ignore */ }
  }
  goalFlush();
  report(wall, stopReason);
}

function msTime(re) {
  const m = bot.milestones.find(x => re.test(x.name));
  return m ? fmtT(m.t) : '-';
}

function balanceLine() {
  const at = re => { const m = bot.milestones.find(x => re.test(x.name)); return m ? Math.round(m.t) : null; };
  /* from the Spine to the first Awaken: the longest time with no part, Vertebra or node of the Mind */
  const sp = at(/^Built: Spine$/), aw = at(/^First Awaken/), quiet = [0, 0];
  if (sp !== null && aw !== null) {
    const ev = bot.milestones.filter(m => /^(Built|Mind): /.test(m.name)).map(m => Math.round(m.t)).concat(bot.verts.map(v => v[1]), aw).filter(t => t >= sp && t <= aw).sort((a, b) => a - b);
    for (let k = 1; k < ev.length; k++) if (ev[k] - ev[k - 1] > quiet[0]) { quiet[0] = ev[k] - ev[k - 1]; quiet[1] = ev[k - 1]; }
  }
  put('BALANCE ' + JSON.stringify({
    marks: { overhaul: at(/^Overhaul #1 /), spine: at(/^Built: Spine$/), head: at(/^Head$/), awaken: at(/^First Awaken/), lucid: at(/^Lucid$/) },
    verts: bot.verts, strikes: TW.strikes.map(x => Math.round(x.t)),
    peal: TW.peal && { score: Math.round(TW.peal.score), e: Math.round(TW.peal.e) },
    stalled: bot.stalled ? String(bot.reason) : null,
    quiet: quiet, wait: TW.t0 !== null && TW.strikes.length ? Math.round(towerGap(TW.strikes[TW.strikes.length - 1].t)[0]) : undefined, deep: OPT.until === 'deep' ? Object.keys(TW.deep).reduce((o, id) => { o[id] = Math.round(TW.deep[id]); return o; }, {}) : undefined
  }));
}

function report(wall, stopReason) {
  const t = s.time.played;
  const rate = I.sim.rate(s, 'main');
  const done = Object.keys(s.journeys.done).length, dd = Object.keys(s.dreams.done).length;
  const rows = [
    ['policy', policy],
    ['stopped because', stopReason],
    ['simulated time', fmtT(t) + ' (' + r2(t / 3600) + ' h)'],
    ['wall time', wall + ' ms  (' + bot.steps + ' steps, ' + bot.decisions + ' decisions, ' + bot.acts + ' acts, ' + bot.denied + ' denied)'],
    ['Ratchet Pawl', msTime(/^Ratchet Pawl$/)],
    ['first Rewind', msTime(/^Rewind #1 /)],
    ['first Overhaul', msTime(/^Overhaul #1 /)],
    ['Head built', msTime(/^Head$/)],
    ['first Awaken', msTime(/^First Awaken/)],
    ['Lucid', msTime(/^Lucid$/)],
    ['rewinds / overhauls / awakens', s.counts.rewinds + ' / ' + s.counts.overhauls + ' / ' + s.counts.awakens],
    ['body parts built', s.built + ' / ' + B.PARTS.length],
    ['Journeys / Dreams done', done + ' / ' + dd + '   (abandoned ' + bot.jAbandoned + ' / ' + bot.dAbandoned + ')'],
    ['creatures', Object.keys(s.creatures).length + ' / ' + B.CREATURES.length],
    ['best log10(Ticks) ever', r2(s.stats.maxTicksE).toFixed(2)],
    ['log10(Ticks/s) now', rate.m === 0 ? '-inf' : r2(rate.log10()).toFixed(2)],
    ['Cogs / Blueprints / Sparks', fmtN(s.res.cogs) + ' / ' + fmtN(s.res.blueprints) + ' / ' + fmtN(s.res.sparks)],
    ['stalled', bot.stalled ? 'YES: ' + bot.reason : 'no']
  ];
  /* dead waits in the first run, and novelty gaps in the first five minutes */
  let gap = 0, gapAt = 0;
  for (let k = 1; k < bot.buyT.length; k++) { const g = bot.buyT[k] - bot.buyT[k - 1]; if (g > gap) { gap = g; gapAt = bot.buyT[k - 1]; } }
  let ngap = 0, nAt = 0;
  for (let k = 1; k < bot.novel.length; k++) { const g = bot.novel[k][0] - bot.novel[k - 1][0]; if (g > ngap) { ngap = g; nAt = bot.novel[k - 1][0]; } }
  if (bot.novel.length) { const g = Math.min(300, t) - bot.novel[bot.novel.length - 1][0]; if (g > ngap) { ngap = g; nAt = bot.novel[bot.novel.length - 1][0]; } }
  if (OPT.line) { towerReport(); balanceLine(); }
  if (OPT.line) {
    const ms = (re) => { const m = bot.milestones.find(x => re.test(x.name)); return m ? fmtT(m.t) : '-'; };
    const parts = B.PARTS.map(p => p.id + ' ' + ms(new RegExp('^Built: ' + p.name + '$'))).join('  ');
    const gears = B.GEARS.slice(1).map((g, k) => ms(new RegExp('^Gear ' + (k + 1) + ' unlocked'))).join(' ');
    const temp = [1, 2, 3, 4].map(k => ms(new RegExp('^Temper tier ' + k + ' '))).join(' ');
    put('LINE pawl ' + ms(/^Ratchet Pawl$/) + ' | gears ' + gears + ' | temper ' + temp + ' | rw1 ' + ms(/^Rewind #1 /) + ' rw2 ' + ms(/^Rewind #2 /) + ' rw3 ' + ms(/^Rewind #3 /) +
      ' | oh1 ' + ms(/^Overhaul #1 /) + ' (rw ' + bot.rewindsBeforeOverhaul + ') oh2 ' + ms(/^Overhaul #2 /) + ' | ' + parts + ' | aw1 ' + ms(/^First Awaken/) + ' | lucid ' + ms(/^Lucid$/) +
      ' | run1 maxgap ' + Math.round(gap) + 's@' + Math.round(gapAt) + ' novelgap ' + Math.round(ngap) + 's@' + Math.round(nAt) + ' | peak rate-cap ' + r2(bot.peakRate - B.CAP_E) + ' @' + fmtT(bot.peakRateT) +
      ' | J ' + Object.keys(s.journeys.done).length + ' D ' + Object.keys(s.dreams.done).length + ' cr ' + Object.keys(s.creatures).length + ' | ' + (bot.stalled ? 'STALL ' + bot.reason : 'ok') + ' | ' + wall + 'ms');
    /* challenge durations */
    const durs = [];
    for (const m of bot.milestones) {
      const st = /^(Journey|Dream) (.*) started$/.exec(m.name);
      if (st) { const d = bot.milestones.find(x => x.name === st[1] + ' ' + st[2] + ' DONE'); durs.push(st[2] + ' ' + (d ? fmtT(d.t - m.t) : 'x')); }
    }
    if (durs.length) put('CHAL ' + durs.join(' | '));
    put('TORW ' + bot.toRewind.join(' '));
    /* first fitting of each auto-buyer (time, Rewinds done by then), and per Overhaul the seconds it took to re-fit all 12 */
    put('AUTO ' + autoOrder().map(x => { const k = x.kind === 'gear' ? 'g' + x.i : x.id, v = bot.autoAt[k]; return k + ' ' + (v ? fmtT(v[0]) + '@rw' + v[1] : '-'); }).join(' | ') +
      ' | all12 ' + ms(/^All 12 auto-buyers fitted/));
    put('AUTOCAN ' + autoOrder().map(x => { const k = x.kind === 'gear' ? 'g' + x.i : x.id, v = bot.autoCan[k]; return k + ' ' + (v ? fmtT(v[0]) + '@rw' + v[1] : '-'); }).join(' | ') +
      ' | vertebrae gears ' + ms(/^Vertebra: gear auto/) + ' globals ' + ms(/^Vertebra: global auto/));
    if (bot.ohFit.length) {
      /* every plain run (Overhaul or Awaken) that started with auto-buyers to re-fit, until the Vertebrae grant them */
      const done = bot.ohFit.filter(x => x[2] !== null), rs = done.map(x => x[2]).sort((a, b) => a - b);
      const q = (arr, f) => arr.length ? arr[Math.min(arr.length - 1, Math.floor(arr.length * f))] : '-';
      const fits = bot.ohFit.map(x => x[1]).sort((a, b) => a - b);
      const waits = bot.ohFit.map(x => x[3]).sort((a, b) => a - b), runT = bot.ohFit.reduce((m, x) => m + x[4], 0), waitT = bot.ohFit.reduce((m, x) => m + x[3], 0);
      put('REFIT ' + bot.ohFit.length + ' runs with a re-fit: ' + done.length + ' fitted all 12 (median ' + q(rs, 0.5) + 's, p90 ' + q(rs, 0.9) + 's, max ' + q(rs, 1) + 's); fitted at the reset: min ' + fits[0] + ' median ' + q(fits, 0.5) +
        '; short of Cogs for one: median ' + q(waits, 0.5) + 's, max ' + q(waits, 1) + 's, ' + Math.round(100 * waitT / Math.max(1, runT)) + '% of those runs' +
        '; first ten ' + bot.ohFit.slice(0, 10).map(x => 'oh' + x[0] + ':' + x[1] + '/12' + (x[2] !== null ? '@' + x[2] + 's' : '') + ' w' + x[3] + '/' + x[4] + 's').join(' '));
      /* the same, only for the window from Overhaul #1 to the first Spine (when the Vertebrae first grant the auto-buyers) */
      const sp = bot.milestones.find(x => x.name === 'Built: Spine'), w = bot.ohFit.filter(x => !sp || x[5] <= sp.t);
      if (w.length) {
        const wd = w.filter(x => x[2] !== null).map(x => x[2]).sort((a, b) => a - b), wRun = w.reduce((m, x) => m + x[4], 0), wWait = w.reduce((m, x) => m + x[3], 0);
        const wf = w.map(x => x[2] !== null ? x[2] / Math.max(1, x[4]) : 1).sort((a, b) => a - b);
        put('REFIT1 Overhaul #1 to the Spine: ' + w.length + ' runs, ' + wd.length + ' fitted all 12 (median ' + q(wd, 0.5) + 's, p90 ' + q(wd, 0.9) + 's); share of each run spent before all 12 were in: median ' +
          Math.round(100 * q(wf, 0.5)) + '%; time short of Cogs for one ' + Math.round(wWait) + 's of ' + Math.round(wRun) + 's (' + Math.round(100 * wWait / Math.max(1, wRun)) + '%)');
      }
    }
    const fx = []; for (let k = B.WARP_MIN; k <= B.WARP_MAX; k++) fx.push('x' + k + ' ' + (bot.susAt[k] ? fmtT(bot.susAt[k]) : '-'));
    put('SUS ' + fx.join(' | ') + ' | warp on ' + r2((bot.warpT || 0) / 3600) + ' h, extra time ' + r2((bot.warpX || 0) / 3600) + ' h, bursts ' + bot.bursts + ', a ' + WARP_BURST_SECS + ' s burst one notch up available ' + Math.round(100 * (bot.burstOk || 0) / Math.max(1, bot.burstPoll || 0)) + '% of the time below x' + B.WARP_MAX);
    put('LUNGSE ' + bot.lungsE.join(' | '));
    {
      /* auto-Overhaul cadence after the first Right Arm (see pollAutoOh) */
      const ra = bot.milestones.find(x => x.name === 'Built: Right Arm');
      const g = bot.aoGaps.slice().sort((a, b) => b[0] - a[0]), gr = bot.aoGaps.slice().sort((a, b) => b[1] - a[1]);
      const tot = Object.keys(bot.aoState).reduce((m, k) => m + bot.aoState[k], 0) || 1;
      put('AUTOOH ' + bot.aoT.length + ' auto-Overhauls, first ' + (bot.aoT.length ? fmtT(bot.aoT[0]) : '-') + ', after the Right Arm (' + (ra ? fmtT(ra.t) : '-') + ') ' + bot.aoGaps.length +
        ' gaps; longest eligible ' + (g.length ? g.slice(0, 3).map(x => fmtT(x[0]) + ' (raw ' + fmtT(x[1]) + ', ending ' + fmtT(x[2]) + '; ' + Object.keys(x[3]).map(k => k + ' ' + Math.round(x[3][k] / 60) + 'm').join(' ') + ')').join(', ') : '-') +
        ' | restarted by any Overhaul: longest eligible ' + (bot.anyGaps.length ? bot.anyGaps.slice().sort((a, b) => b[0] - a[0]).slice(0, 2).map(x => fmtT(x[0]) + ' (raw ' + fmtT(x[1]) + ', ending ' + fmtT(x[2]) + ')').join(', ') : '-') +
        ' | longest raw ' + (gr.length ? fmtT(gr[0][1]) + ' ending ' + fmtT(gr[0][2]) : '-') + (bot.aoLast !== null ? ' | open at the end: eligible ' + fmtT(bot.aoElig) + ', raw ' + fmtT(t - bot.aoLast) : '') +
        ' | rule state share ' + Object.keys(bot.aoState).map(k => k + ' ' + Math.round(100 * bot.aoState[k] / tot) + '%').join(' '));
      put('DREAMS chain per Awakening ' + Object.keys(bot.chainN).map(k => 'aw' + k + ':' + bot.chainN[k]).join(' ') + ' | order ' + DREAM_ORDER.join(',') + ' | CHAIN ' + (AUTO ? 'Next line' : CHAIN) + ' | warp mode ' + (WARP_MODE || (GREEDY ? 'greedy' : 'sustain/180s')));
    }
    put('SUSAW ' + bot.susAw.map((v, aw) => v ? 'aw' + aw + ':' + Object.keys(v.at).map(k => 'x' + k + '+' + fmtT(v.at[k] - v.t0)).join(',') : '').filter(Boolean).join(' | '));
    put('NOVEL ' + bot.novel.map(n => Math.round(n[0]) + ':' + n[1]).join(', '));
    /* no-dead-ends instruments */
    const lulls = (ev, n) => {
      const ts = [0].concat(ev.map(x => x[0])).concat([t]).sort((a, b) => a - b), g = [];
      for (let k = 1; k < ts.length; k++) g.push([ts[k] - ts[k - 1], ts[k - 1]]);
      g.sort((a, b) => b[0] - a[0]);
      return g.slice(0, n).map(x => fmtT(x[0]) + ' from ' + fmtT(x[1])).join(', ');
    };
    put('LULL any: ' + lulls(bot.ev, 3) + ' | records only: ' + lulls(bot.evRec, 3));
    const maxGap = (ts, from) => { let g = 0, at = 0; const a = ts.filter(x => x >= from); for (let k = 1; k < a.length; k++) if (a[k] - a[k - 1] > g) { g = a[k] - a[k - 1]; at = a[k - 1]; } if (a.length && t - a[a.length - 1] > g) { g = t - a[a.length - 1]; at = a[a.length - 1]; } return fmtT(g) + ' from ' + fmtT(at); };
    const oh1 = bot.milestones.find(x => /^Overhaul #1 /.test(x.name)), oh1t = oh1 ? oh1.t : 0;
    put('GAPS any main-gear buy/Temper after Overhaul #1 ' + maxGap(bot.mainAct, oh1t) + ', any Workshop buy ' + maxGap(bot.wsAct, oh1t) +
      ' | RECORDS ONLY (a height or level never reached before in this Awakening): main gear ' + maxGap(bot.mainRecT, oh1t) + ', Workshop ' + maxGap(bot.wsRecT, oh1t));
    const rec = bot.recDone.map(x => x[1]).sort((a, b) => a - b), q = (arr, f) => arr.length ? Math.round(arr[Math.min(arr.length - 1, Math.floor(arr.length * f))]) : '-';
    const perH = []; for (let h = 0; h < Math.ceil(t / 3600); h++) perH.push(bot.starT.filter(x => x[0] >= h * 3600 && x[0] < (h + 1) * 3600).length);
    put('STARS ' + bot.starT.length + ' ranks taken, record ' + bot.starRec + ', first ' + (bot.starT.length ? fmtT(bot.starT[0][0]) : '-') + ' | recovery to the pre-rank Ticks/s: median ' + q(rec, 0.5) + 's p90 ' + q(rec, 0.9) + 's max ' + q(rec, 1) + 's (n ' + rec.length + ') | per hour ' + perH.join(' '));
    put('STARREC ' + bot.starRecT.map(x => x[1] + '@' + fmtT(x[0])).join(' '));
    const mwH = []; for (let h = 0; h < Math.ceil(t / 3600); h++) mwH.push(bot.mwT.filter(x => x[0] >= h * 3600 && x[0] < (h + 1) * 3600).length);
    put('MASTER ' + bot.mwT.length + ' levels bought, records ' + JSON.stringify(bot.mwRec) + ', first ' + (bot.mwT.length ? fmtT(bot.mwT[0][0]) : '-') + ' | per hour ' + mwH.join(' '));
    put('COGPEAK ' + bot.cogPeak.map((c, h) => h + ':' + (c === undefined ? '-' : Math.round(c))).join(' '));
    put('MWREC ' + B.MASTERWORKS.map(w => w.id + ': ' + bot.mwRecT.filter(x => x[1] === w.id).map(x => x[2] + '@' + fmtT(x[0]).slice(0, -3)).join(' ')).join(' | '));
    for (const sn of bot.snaps) {
      put('SNAP ' + sn.tag + ' ' + fmtT(sn.t) + ' | stars now ' + sn.stars + ' (' + sn.list + ') record ' + sn.rec + ', ' + sn.starsLastHour + ' ranks in the last hour, same-gear median gap ' + (sn.medGap === null ? '-' : sn.medGap + 's') + ' | Masterworks ' + sn.mw + ' | Workshop ' + sn.ws);
      for (const p of sn.probes) put('  PROBE ' + sn.tag + ' ' + p);
    }
  }
  put('');
  put('---------------- summary ----------------');
  const w = rows.reduce((m, r) => Math.max(m, r[0].length), 0);
  rows.forEach(r => put(r[0].padEnd(w) + '  ' + r[1]));
  flush();
  if (OPT.json) {
    const obj = {
      policy: policy, until: OPT.until, simSeconds: r2(t), stopReason: stopReason,
      milestones: bot.milestones, samples: bot.samples, stalled: bot.stalled, reason: bot.reason,
      summary: {
        counts: { rewinds: s.counts.rewinds, overhauls: s.counts.overhauls, awakens: s.counts.awakens, golden: s.counts.golden },
        built: s.built, journeysDone: done, dreamsDone: dd, creatures: Object.keys(s.creatures).length, lucid: !!s.lucid,
        maxTicksE: r2(s.stats.maxTicksE), wallMs: wall, steps: bot.steps,
        run1MaxGap: r2(gap), novelGap: r2(ngap), peakRateOverCap: r2(bot.peakRate - B.CAP_E), rewindsBeforeOverhaul: bot.rewindsBeforeOverhaul
      }
    };
    process.stdout.write(JSON.stringify(obj) + '\n');
  }
  if (bot.exception) process.exitCode = 1;
}

run();
