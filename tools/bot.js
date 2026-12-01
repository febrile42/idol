#!/usr/bin/env node
/* idol — pacing bot. Loads the real logic files (src 00..07) and plays the game headlessly through
   I.act / I.sim only (state is read, never written), to measure how long each milestone takes.

   node tools/bot.js [--policy greedy|sloppy] [--until rewind|overhaul|head|awaken|lucid]
                     [--max-hours N] [--step 0.25] [--quiet] [--json] [--verbose] [--seed N]

   greedy : an attentive, skilled player (acts every simulated second until automation exists).
   sloppy : a casual player (acts every 5 s, buys the cheapest thing, never Overwinds, ignores Golden Cogs).
   Not shipped. DOM-free. */
'use strict';
const path = require('path');
const fs = require('fs');

/* ---------------------------------------------------------------- args */
function parseArgs(argv) {
  const o = { policy: 'greedy', until: 'lucid', maxHours: 6, step: 0.25, quiet: false, json: false, verbose: false, seed: 12345, help: false };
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
      case '-h': case '--help': o.help = true; break;
      default: die('unknown argument ' + a);
    }
  }
  if (['greedy', 'sloppy', 'idle'].indexOf(o.policy) < 0) die('--policy must be greedy or sloppy (idle exists only to self-test the stall detector)');
  if (['rewind', 'overhaul', 'head', 'awaken', 'lucid'].indexOf(o.until) < 0) die('--until must be rewind|overhaul|head|awaken|lucid');
  if (!(o.maxHours > 0)) die('--max-hours must be > 0');
  if (!(o.step > 0)) die('--step must be > 0');
  return o;
}
function die(msg) { process.stderr.write('bot: ' + msg + '\n'); process.exit(2); }
const OPT = parseArgs(process.argv.slice(2));
if (OPT.help) {
  process.stdout.write('usage: node tools/bot.js [--policy greedy|sloppy] [--until rewind|overhaul|head|awaken|lucid] [--max-hours N] [--step 0.25] [--quiet] [--json] [--verbose] [--seed N]\n');
  process.exit(0);
}

/* ---------------------------------------------------------------- load the real game */
const SRC = path.join(__dirname, '..', 'src');
['00-bignum.js', '01-format.js', '02-balance.js', '03-state.js', '04-sim.js', '05-layers.js', '06-body.js', '07-endgame.js'].forEach(f => {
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
const s = I.S = I.newState(0);
const policy = OPT.policy;
const GREEDY = policy === 'greedy';
const TRAIN_IDS = Object.keys(B.TRAINS);
const L = I.layers, BODY = I.body, CH = I.challenge;
const MAX_T = OPT.maxHours * 3600;

const bot = {
  milestones: [], seen: {}, samples: [],
  steps: 0, decisions: 0, acts: 0, denied: 0,
  lastResetT: 0, lastProgressT: 0, lastMilestoneT: 0, bestE: 0, bestET: 0, awkE: 0, awkET: 0,
  earned: BN.ZERO,                   // Cogs earned this Overhaul (summed from Rewind events: s.tot.cogs is all-time and swallows small additions)
  rewindCount: 0, overhaulCount: 0, awakenCount: 0, maxTemper: 0,
  jNext: {}, dNext: {},              // challenge id -> earliest counts.overhauls / counts.awakens at which to try again
  jAbandoned: 0, dAbandoned: 0,
  runE: [],                          // [t, log10 tot.ticksRewind] ring for the stall check
  stalled: false, reason: '', exception: null,
  gearSeen: {}, stopNow: false
};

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
  const ok = I.act(s, a);
  if (ok) bot.acts++; else bot.denied++;
  return ok;
}
function can(a) { return I.can(s, a); }
function costLog(a) { const c = I.costOf(s, a); return c ? c.amt.log10() : -Infinity; }

/* ---------------------------------------------------------------- events -> milestones */
I.on('pawl', () => { mark('Ratchet Pawl'); bot.lastProgressT = s.time.played; });
I.on('temper', d => {
  if (d.tier > bot.maxTemper) { bot.maxTemper = d.tier; mark('Temper tier ' + d.tier + ' first reached (gear ' + d.i + ')'); }
});
I.on('buy', d => {
  if (d.k === 'workshop') {
    const def = B.WORKSHOP.find(w => w.id === d.id);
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
  if (d.tier === 'rewind') {
    bot.rewindCount++;
    bot.earned = bot.earned.add(d.gain);
    if (bot.rewindCount <= 10 || OPT.verbose) mark('Rewind #' + bot.rewindCount + ' (+' + fmtN(d.gain) + ' Cogs' + (OPT.verbose ? ', earned this Overhaul ' + fmtN(cogsEarned()) + ', held ' + fmtN(s.res.cogs) : '') + ')', true);
  } else if (d.tier === 'overhaul') {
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

/* ---- main train purchases ---- */
const FEED_PCT = 0.15;                 // stand-in instant value of a purchase that feeds the cascade
const FEED_WINDOW = Math.log10(20);    // ... when it costs under ~20 s of income
const RATCHET_FLOOR = 0.25;

function buyMainGreedy() {
  const M = I.mods(s);
  const doGears = !M.autoGears, doGlobals = !M.autoGlobals;
  if (!doGears && !doGlobals) return 0;
  let bought = 0;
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
      if (feeder && lc <= inc + FEED_WINDOW) eff = Math.max(p, floor);
      if (!(eff > 1e-9)) return;
      const score = Math.log10(eff) - lc;
      if (score > bestScore) { bestScore = score; best = a; }
    };
    if (doGears) {
      for (let i = 0; i < B.GEARS.length; i++) consider({ k: 'gear', t: 'main', i: i, n: 1 }, i >= 1, FEED_PCT);
    }
    if (doGlobals) {
      for (const id of B.GLOBAL_ORDER) consider({ k: 'global', id: id, n: 1 }, id === 'ratchet', RATCHET_FLOOR);
    }
    if (!best) break;
    best.n = bulkFor(costLog(best), s.res.ticks);
    if (!act(best)) break;
    bought++;
  }
  if (bought) bot.lastProgressT = s.time.played;
  return bought;
}

function temperAll() {
  let n = 0;
  for (let i = 0; i < s.trains.main.length; i++) if (can({ k: 'temper', i: i }) && act({ k: 'temper', i: i })) n++;
  if (n) bot.lastProgressT = s.time.played;
  return n;
}

/* ---- Workshop: auto-buyers first, then cheapest-first ---- */
function buyWorkshop() {
  if (!(s.res.cogs.m !== 0)) return 0;
  let bought = 0;
  for (let iter = 0; iter < 40; iter++) {
    let pick = null;
    for (const id of ['hand', 'apprentice']) {
      if (can({ k: 'workshop', id: id })) { pick = id; break; }
    }
    if (!pick) {
      let bc = Infinity;
      for (const w of B.WORKSHOP) {
        const a = { k: 'workshop', id: w.id };
        if (!can(a)) continue;
        const c = I.costOf(s, a).amt.log10();
        if (c < bc) { bc = c; pick = w.id; }
      }
    }
    if (!pick || !act({ k: 'workshop', id: pick })) break;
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
        a.n = bulkFor(costLog(a), s.res.blueprints);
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

/* ---- warp: spend Steam on time warp when the tank is full-ish (greedy only) ---- */
function warpControl() {
  if (s.built < 2) return;
  const w = s.warp;
  if (!w.on && BODY.warpLocked(s) === null && s.res.steam.toNumber() >= B.STEAM_CAP * 0.5 * I.mods(s).steamCap) {
    act({ k: 'warp', on: true, factor: 3 });
  }
}

/* ---- automation toggles ---- */
function autoToggles() {
  const M = I.mods(s);
  if (M.autoRewind && !(s.auto.rewind.on)) act({ k: 'setAuto', key: 'rewind', patch: { on: true, mode: 'gain', value: 2 } });
  if (M.autoOverhaul && !(s.auto.overhaul.on)) act({ k: 'setAuto', key: 'overhaul', patch: { on: true, mode: 'gain', value: 2 } });
}

/* ---------------------------------------------------------------- challenges */
const JOURNEY_TIMEOUT = 40 * 60;       // sim seconds in one Journey before giving up
const DREAM_TIMEOUT = 150 * 60;

function maybeLeave() {
  const a = challengeActive();
  if (!a) return false;
  if (a.kind === 'journey' && s.time.overhaul > JOURNEY_TIMEOUT) {
    bot.jNext[a.def.id] = s.counts.overhauls + 2;
    bot.jAbandoned++;
    return act({ k: 'leave' });
  }
  if (a.kind === 'dream' && s.time.awaken > DREAM_TIMEOUT) {
    bot.dNext[a.def.id] = s.counts.awakens + 2;
    bot.dAbandoned++;
    return act({ k: 'leave' });
  }
  return false;
}

function maybeStartChallenge() {
  if (challengeActive()) return false;
  /* Dreams: right after an Awaken, once the Sparks are spent */
  if (s.counts.awakens >= 1 && s.time.awaken < 30) {
    for (const d of B.DREAMS) {
      if (s.dreams.done[d.id]) continue;
      if ((bot.dNext[d.id] || 0) > s.counts.awakens) continue;
      if (can({ k: 'dream', id: d.id })) return act({ k: 'dream', id: d.id });
    }
  }
  /* Journeys: right after an Overhaul (a fresh run loses nothing) */
  if (s.built >= 5 && s.time.overhaul < 30) {
    for (const j of B.JOURNEYS) {
      if (s.journeys.done[j.id]) continue;
      if ((bot.jNext[j.id] || 0) > s.counts.overhauls) continue;
      if (can({ k: 'journey', id: j.id })) return act({ k: 'journey', id: j.id });
    }
  }
  return false;
}

/* ---------------------------------------------------------------- resets */
function greedyRewindWanted() {
  if (!L.canRewind(s)) return false;
  const gain = L.cogGain(s);
  if (gain.lt(1)) return false;
  if (gain.gte(cogsEarned().max(1))) return true;
  return s.time.played - bot.lastProgressT >= 180;
}
function sloppyRewindWanted() {
  if (!L.canRewind(s)) return false;
  const gain = L.cogGain(s);
  return gain.gte(cogsEarned().max(1).mul(3));
}
function overhaulWanted() {
  if (!L.canOverhaul(s) || journeyActive()) return false;      // never mid-Journey; Dreams may Overhaul (their goal is on Awakening totals)
  const gain = L.bpGain(s);
  if (gain.lt(1)) return false;
  if (s.counts.overhauls === 0) return true;
  return GREEDY ? gain.gte(s.res.blueprints.mul(2)) : gain.gte(3);
}

/* ---------------------------------------------------------------- policies */
function decideGreedy() {
  const M0 = I.mods(s);
  tapGolden();

  /* the first seconds: crank until the Pawl is affordable, then buy it */
  if (!s.pawl) {
    I.sim.setHold(s, true);
    if (can({ k: 'pawl' })) act({ k: 'pawl' });
    return;
  }
  overwindHold();

  /* resets first: a purchase made just before a reset is wasted */
  if (L.canAwaken(s) && act({ k: 'awaken' })) { bot.lastProgressT = s.time.played; }
  else if (overhaulWanted() && act({ k: 'overhaul' })) { bot.lastProgressT = s.time.played; }
  else if (!(M0.autoRewind && s.auto.rewind.on) || (s.time.played - bot.lastProgressT >= 180)) {
    if (greedyRewindWanted()) act({ k: 'rewind' });
  }
  maybeLeave();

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
  if (!s.pawl) {
    I.sim.setHold(s, true);
  } else {
    I.sim.setHold(s, false);
  }
  const M = I.mods(s);

  if (L.canAwaken(s) && act({ k: 'awaken' })) { /* done */ }
  else if (overhaulWanted() && act({ k: 'overhaul' })) { /* done */ }
  else if (sloppyRewindWanted() && act({ k: 'rewind' })) { /* done */ }
  maybeLeave();

  for (let n = 0; n < 5; n++) {
    const cands = [];
    if (!s.pawl) cands.push({ k: 'pawl' });
    for (let i = 0; i < B.GEARS.length; i++) cands.push({ k: 'temper', i: i });
    if (!M.autoGears) for (let i = 0; i < B.GEARS.length; i++) cands.push({ k: 'gear', t: 'main', i: i, n: 1 });
    if (!M.autoGlobals) for (const id of B.GLOBAL_ORDER) cands.push({ k: 'global', id: id, n: 1 });
    /* each resource is a separate pot: pick the cheapest in each, then do the one with the cheapest absolute cost */
    for (const w of B.WORKSHOP) cands.push({ k: 'workshop', id: w.id });
    if (can({ k: 'build' })) cands.push({ k: 'build' });
    if (!M.autoTrains) for (const g of bodyGearCandidates()) cands.push(g);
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
    if (!best || !act(best)) break;
    bot.lastProgressT = s.time.played;
  }
  maybeStartChallenge();
  pollGears();
}

/* ---------------------------------------------------------------- run loop */
function stepSize(t) {
  if (t < 600) return OPT.step;
  if (t < 3600) return Math.max(OPT.step, 0.5);
  return Math.max(OPT.step, 1);
}
function decideInterval() {
  if (!GREEDY) return 5;
  const M = I.mods(s);
  return (M.autoGears && M.autoGlobals) ? 2 : 1;
}

function goalReached() {
  switch (OPT.until) {
    case 'rewind': return s.counts.rewinds >= 1;
    case 'overhaul': return s.counts.overhauls >= 1;
    case 'head': return s.built >= B.PARTS.length;
    case 'awaken': return s.counts.awakens >= 1;
    case 'lucid': return !!s.lucid;
  }
  return false;
}

function sampleLine(t) {
  const lt = s.res.ticks.m === 0 ? 0 : s.res.ticks.log10();
  const lr = I.sim.rate(s, 'main');
  const lrate = lr.m === 0 ? -Infinity : lr.log10();
  bot.samples.push([r2(t), r2(lt)]);
  if (!isFinite(lt) || lt !== lt) throw new Error('log10(Ticks) is not finite at t=' + fmtT(t) + ': ' + JSON.stringify(s.res.ticks));
  say('  ' + fmtT(t).padStart(8) + '   log10(Ticks) ' + r2(lt).toFixed(2).padStart(8) + '   log10(Ticks/s) ' + (isFinite(lrate) ? r2(lrate).toFixed(2) : '-inf').padStart(8) +
    '   rw ' + s.counts.rewinds + ' oh ' + s.counts.overhauls + ' aw ' + s.counts.awakens + ' parts ' + s.built);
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
      I.sim.step(s, dt);
      bot.steps++;
      const t = s.time.played;
      if (t >= nextDecide) {
        bot.decisions++;
        if (policy === 'idle') { /* does nothing: exercises the stall detector */ } else if (GREEDY) decideGreedy(); else decideSloppy();
        nextDecide = t + Math.max(decideInterval(), dt - 1e-9);
      } else {
        pollGears();
      }
      if (GREEDY && s.golden.life > 0 && !(t >= nextDecide)) tapGolden();
      if (t >= nextSample) {
        sampleLine(t);
        nextSample += t < 3600 ? 60 : 600;
        if (nextSample <= t) nextSample = t + 60;
      }
      if (t >= nextStall) {
        nextStall = t + 10;
        const why = checkStall(t);
        if (why) { bot.stalled = true; bot.reason = why; stopReason = 'stalled'; break; }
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
  report(wall, stopReason);
}

function msTime(re) {
  const m = bot.milestones.find(x => re.test(x.name));
  return m ? fmtT(m.t) : '-';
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
        maxTicksE: r2(s.stats.maxTicksE), wallMs: wall, steps: bot.steps
      }
    };
    process.stdout.write(JSON.stringify(obj) + '\n');
  }
  if (bot.exception) process.exitCode = 1;
}

run();
