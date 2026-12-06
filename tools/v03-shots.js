#!/usr/bin/env node
/* v0.3 UI verification (dev only, never shipped): drives the built game through the five v0.3 changes at 360x640 and 390x844
   (deviceScaleFactor 2) and writes screenshots to tools/shots/v03-*.png. States are reached through page.evaluate (I.act, fields,
   I.dirty); the controls the spec cares about are tapped with real touch events. Exits non-zero on a failed check or any console error.
   Usage: node tools/v03-shots.js [A|B|C|D|E ...]   (needs dist/idol.html; run node build.js first) */
'use strict';
const path = require('path');
const L = require('./integ-lib.js');

const SIZES = [{ width: 360, height: 640 }, { width: 390, height: 844 }];
const only = process.argv.slice(2).map(x => x.toUpperCase());
const want = k => !only.length || only.includes(k);
let fails = 0;
const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };
const SHOTS = path.join(__dirname, 'shots');
const shot = (p, name, opt) => p.screenshot(Object.assign({ path: path.join(SHOTS, 'v03-' + name + '.png') }, opt || {}));

/* the page-side helpers every scenario shares */
const SETUP = () => {
  const I = window.IDOL;
  window.$h = {
    s: () => I.S,
    bn: x => I.BN.from(x),
    /* a bare mid-game: Pawl, the first Rewind and Overhaul, `built` parts, Reach 10^reachE - 1 */
    body(built, reachE) {
      const s = I.S; s.pawl = true; s.built = built; s.counts.rewinds = Math.max(s.counts.rewinds, 1); s.counts.overhauls = Math.max(s.counts.overhauls, 1);
      s.res.reach = I.BN.pow10(reachE).sub(1); I.dirty(s);
    }
  };
};

async function page(b, size, state) {
  const o = await L.open(b, { vp: size, state, wait: 700 });
  await o.p.evaluate(SETUP);
  return o;
}
const strip = (p, name) => shot(p, name, { clip: { x: 0, y: 0, width: p.viewportSize().width, height: 260 } });
const noOverflow = async (p, label) => {
  const r = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, over: [...document.querySelectorAll('#hud *, .panel:not([hidden]) *')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > document.documentElement.clientWidth + 1; }).map(e => e.className).slice(0, 5) }));
  check(r.sw <= r.cw && r.over.length === 0, label + ': no horizontal overflow ' + (r.over.length ? JSON.stringify(r.over) : ''));
};

/* ---------------------------------------------------------------- A: a gear's unlock sticks */
async function secA(b) {
  console.log('A: sticky gear unlock');
  for (const sz of SIZES) {
    const o = await page(b, sz, null); const { p } = o; const tag = sz.width;
    await p.evaluate(() => {
      const s = $h.s(); s.pawl = true; s.counts.rewinds = 1;
      for (let i = 0; i < 3; i++) s.trains.main[i].lvl = 25;
      IDOL.sim.addRes(s, 'ticks', $h.bn(1e12)); IDOL.dirty(s);
    });
    await p.waitForTimeout(500);
    await o.tab('Mechanism');
    const row2 = await p.$('.mech-row[data-i="2"]');
    await row2.scrollIntoViewIfNeeded();
    /* real tap: Temper the Third Wheel (gear 2) at its cap */
    const tbtn = await row2.$('.mech-temper');
    check(!!tbtn && await tbtn.isVisible(), tag + ': the Third Wheel offers Temper at its cap');
    await o.tap(tbtn);
    await p.waitForTimeout(500);
    const after = await p.evaluate(() => { const g = $h.s().trains.main; return { lv: g.map(x => x.lvl), tm: g.map(x => x.temper), unl: IDOL.sim.unlocked($h.s(), 'main', 3), st: [...document.querySelectorAll('.mech-row')].map(r => r.getAttribute('data-st')) }; });
    console.log('   after temper:', JSON.stringify(after));
    check(after.tm[2] >= 1 && after.lv[2] < 10, tag + ': the Third Wheel was Tempered by a real tap and dropped below level 10');
    check(after.unl && after.st[3] === 'active', tag + ': the Fourth Wheel row stays open (active), not a teaser');
    check(!/Unlocks when/.test(await p.evaluate(() => document.querySelector('.mech-row[data-i="3"]').textContent)), tag + ': the Fourth Wheel row carries no "Unlocks when..." text (the Fifth Wheel, truly locked, still does)');
    const r3 = await p.$('.mech-row[data-i="3"]'); await r3.scrollIntoViewIfNeeded();
    await p.waitForTimeout(250);
    await shot(p, 'A-gear-open-' + tag);
    /* real tap: buy the Fourth Wheel */
    await o.tap(await r3.$('.buy'));
    await p.waitForTimeout(300);
    check(await p.evaluate(() => $h.s().trains.main[3].lvl) > 0, tag + ': the Fourth Wheel is bought by tapping its button');
    await noOverflow(p, tag + ' A');
    check(o.errs.length === 0, tag + ': zero console errors ' + o.errs.join(' | '));
    await o.ctx.close();
  }
}

/* ---------------------------------------------------------------- C: the goal strip */
const GOAL_STATES = {
  rewind: s => { s.pawl = true; s.counts.rewinds = 0; s.counts.overhauls = 0; s.built = 0; s.tot.ticksRewind = $h.bn(3e6); },
  overhaul: s => { s.pawl = true; s.counts.rewinds = 2; s.counts.overhauls = 0; s.built = 0; s.tot.ticksOverhaul = $h.bn(1e31); },
  partLegs: s => { $h.body(4, 4); s.res.blueprints = $h.bn(3e4); s.tot.ticksOverhaul = $h.bn('1e55'); s.stats.bpBestPart = 4.4; },
  partFinish: s => { $h.body(4, 4); s.res.blueprints = $h.bn(1.5e5); s.tot.ticksOverhaul = $h.bn('1e190'); },
  partFacts: s => { $h.body(5, 4); s.counts.awakens = 1; s.res.blueprints = $h.bn(2e6); s.tot.ticksOverhaul = $h.bn('1e45'); s.dreams.aw = 0; s.dreams.done = { d3: true }; s.stats.bpBestPart = 6.1; },
  dreamAgain: s => { $h.body(0, 0); s.counts.awakens = 1; s.dreams.aw = 1; s.dreams.done = { d3: true }; s.res.ticks = $h.bn(10); },
  inDream: s => { $h.body(0, 0); s.counts.awakens = 1; s.dreams.aw = 0; s.dreams.done = { d3: true }; s.dreams.active = 'd2'; s.res.ticks = $h.bn(1e30); s.tot.ticksAwaken = $h.bn(1e30); },
  awaken: s => { $h.body(7, 4); s.counts.awakens = 1; s.dreams.aw = 0; s.res.ticks = $h.bn('1e262'); s.tot.ticksAwaken = $h.bn('1e262'); s.stats.awBestE = 262; s.dreams.done = { d3: true, d2: true }; },
  awakenRec: s => { $h.body(7, 4); s.counts.awakens = 0; s.res.ticks = $h.bn('1e262'); s.stats.awBestE = 262; },
  dreams: s => { $h.body(0, 0); s.counts.awakens = 1; s.dreams.aw = 0; s.dreams.done = {}; s.res.ticks = $h.bn(10); }
};
async function secC(b) {
  console.log('C: goal strip');
  for (const sz of SIZES) {
    const o = await page(b, sz, null); const { p } = o; const tag = sz.width;
    for (const [name, fn] of Object.entries(GOAL_STATES)) {
      await p.evaluate(fnSrc => {
        const s = $h.s(); s.res.ticks = $h.bn(10); s.dreams.active = null; s.counts.awakens = 0; s.dreams.done = {}; s.dreams.aw = 0; s.stats.bpBestPart = 0; s.stats.awBestE = 0;
        s.res.blueprints = $h.bn(0); s.tot.ticksOverhaul = $h.bn(0); s.tot.ticksRewind = $h.bn(0);
        (new Function('s', 'return (' + fnSrc + ')(s)'))(s); IDOL.dirty(s);
      }, fn.toString());
      await p.waitForTimeout(700);
      const g = await p.evaluate(() => {
        const box = document.getElementById('goal'); const sub = box.querySelector('.goal-sub'), v = box.querySelector('.goal-v'), nm = box.querySelector('.goal-name');
        const ng = IDOL.layers.nextGoal($h.s());
        return { hidden: box.hidden, name: nm.textContent, v: v.textContent, sub: sub.textContent, subClip: sub.scrollWidth > sub.clientWidth + 1, vClip: v.scrollWidth > v.clientWidth + 1, nameClip: nm.scrollWidth > nm.clientWidth + 1, h: Math.round(box.getBoundingClientRect().height), kind: ng && ng.kind, notch: box.classList.contains('is-notch'), title: box.querySelector('.goal-bar').title, ready: box.classList.contains('is-ready'), fl: box.querySelector('.fl').style.transform, gh: box.querySelector('.gh').style.transform };
      });
      console.log('   ' + tag + ' ' + name + ': ' + JSON.stringify(g));
      check(!g.hidden && !!g.kind, tag + ' ' + name + ': strip present (' + g.kind + ')');
      check(!g.subClip && !g.vClip && !g.nameClip, tag + ' ' + name + ': one line, nothing clipped');
      await strip(p, 'C-strip-' + name + '-' + tag);
    }
    await noOverflow(p, tag + ' C');
    check(o.errs.length === 0, tag + ': zero console errors ' + o.errs.join(' | '));
    await o.ctx.close();
  }
}


/* ---------------------------------------------------------------- helpers for B, D, E */
const panelShot = async (p, name) => {
  const vp = p.viewportSize();
  const m = await p.evaluate(() => { const el = document.querySelector('.panel:not([hidden])'); return { h: el.scrollHeight, c: el.clientHeight, top: el.getBoundingClientRect().top }; });
  const extra = Math.max(0, m.h - m.c);
  if (extra > 0) await p.setViewportSize({ width: vp.width, height: vp.height + extra });
  await p.waitForTimeout(400);
  await shot(p, name);
  if (extra > 0) await p.setViewportSize(vp);
  await p.waitForTimeout(200);
};
const elShot = async (p, sel, name) => {
  const vp = p.viewportSize();
  await p.setViewportSize({ width: vp.width, height: 1500 });
  await p.waitForTimeout(300);
  const e = await p.$(sel); await e.scrollIntoViewIfNeeded(); await p.waitForTimeout(250);
  await e.screenshot({ path: path.join(SHOTS, 'v03-' + name + '.png') });
  await p.setViewportSize(vp);
  await p.waitForTimeout(200);
};
const txt = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent : null; }, sel);
const visTxt = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s)].filter(e => !e.hidden && e.offsetParent !== null).map(e => e.textContent), sel);

/* ---------------------------------------------------------------- B: auto-Overhaul */
async function secB(b) {
  console.log('B: auto-Overhaul');
  for (const sz of SIZES) {
    const o = await page(b, sz, null); const { p } = o; const tag = sz.width;
    const base = () => p.evaluate(() => { $h.body(4, 4); const s = $h.s(); s.journeys.active = null; s.built = 4; s.res.blueprints = $h.bn(3e4); s.tot.ticksOverhaul = $h.bn('1e45'); s.tot.ticksAwaken = $h.bn('1e45'); s.time.overhaul = 47; s._bpClock = 47; s.res.ticks = $h.bn('1e45'); s.stats.bpPeak = 0; s.stats.ohRuns = []; IDOL.dirty(s); });
    await base();
    await p.waitForTimeout(600);
    await o.tab('Workshop');
    await p.waitForTimeout(400);
    const row = '.ws-arow[data-auto=overhaul]';
    await p.evaluate(sel => document.querySelector(sel).scrollIntoView({ block: 'center' }), row);
    check(!!(await p.$(row + ':not([hidden])')), tag + ': the Auto-Overhaul row shows (Reach is in)');
    check((await p.evaluate(() => $h.s().auto.overhaul.mode)) === 'goal', tag + ': the default mode is goal');
    await elShot(p, '.ws-auto-card', 'B-row-off-' + tag);
    /* real tap: the switch */
    await o.tap(row + ' .ws-tog');
    await p.waitForTimeout(500);
    check(await p.evaluate(() => $h.s().auto.overhaul.on === true), tag + ': a real tap switched auto-Overhaul on');
    const live = await visTxt(p, row + ' .ws-al');
    console.log('   goal live lines:', JSON.stringify(live));
    check(live.length >= 2 && /^This run \+.+ · fires at \+.+\((finishes the Legs|2× what you hold)\)$/.test(live[0]), tag + ': goal line 1 reads "This run +X · fires at +Y (...)"');
    check(/^Pace check from 2:00 · run 0:\d\d$/.test(live[1]), tag + ': goal line 2 reads the pace check countdown');
    check(!(await p.evaluate(sel => { const r = document.querySelector(sel); return r.querySelector('.ws-step') && !r.querySelector('.ws-step').hidden; }, row)), tag + ': goal mode hides the stepper');
    await elShot(p, row, 'B-row-goal-wait-' + tag);
    /* the pace line after 2:00 */
    await p.evaluate(() => { const s = $h.s(); s.time.overhaul = 200; s._bpClock = 200; const r = IDOL.layers.bpRate(s); s.stats.bpPeak = r.div(0.93).mul(1000).add(1).log10(); });
    await p.waitForTimeout(700);
    const live2 = await visTxt(p, row + ' .ws-al');
    console.log('   pace lines:', JSON.stringify(live2));
    check(/^Blueprints\/min at \d+% of this run.s best · fires below 80%$/.test(live2[1] || ''), tag + ': after 2:00 line 2 reads the pace vs best');
    await elShot(p, row, 'B-row-goal-pace-' + tag);
    /* real taps: the segments */
    await base(); await o.tap(row + ' .ws-seg button[data-m="gain"]'); await p.waitForTimeout(300);
    check(await p.evaluate(() => $h.s().auto.overhaul.mode === 'gain'), tag + ': tapping "gain ×" sets gain mode');
    const g = await visTxt(p, row + ' .ws-al');
    console.log('   gain lines:', JSON.stringify(g));
    check(/^This run \+.+ · fires at \+.+ \(×2 what you hold\)$/.test(g[0] || ''), tag + ': gain line reads "(×2 what you hold)"');
    await elShot(p, row, 'B-row-gain-' + tag);
    await base(); await o.tap(row + ' .ws-seg button[data-m="time"]'); await p.waitForTimeout(300);
    const tv = await p.evaluate(() => $h.s().auto.overhaul);
    check(tv.mode === 'time' && tv.value === 300, tag + ': tapping "seconds" sets time mode at the 300 s floor');
    const chips = await visTxt(p, row + ' .ws-chip');
    check(chips.length === 2 && /5m/.test(chips[0]) && /15m/.test(chips[1]), tag + ': the time presets are 300 and 900 (' + chips.join(', ') + ')');
    const t1 = await visTxt(p, row + ' .ws-al');
    console.log('   time lines:', JSON.stringify(t1));
    check(/^Fires in \d+:\d\d · this run \+/.test(t1[0] || ''), tag + ': time line reads "Fires in m:ss · this run +X"');
    await o.tap(row + ' .ws-step-b[data-d="-1"]'); await p.waitForTimeout(250);
    check(await p.evaluate(() => $h.s().auto.overhaul.value) === 300, tag + ': the stepper cannot go under 5 min');
    await o.tap(row + ' .ws-chip:nth-child(2)'); await p.waitForTimeout(250);
    check(await p.evaluate(() => $h.s().auto.overhaul.value) === 900, tag + ': the 15 min chip sets 900');
    await elShot(p, row, 'B-row-time-' + tag);
    await o.tap(row + ' .ws-seg button[data-m="goal"]'); await p.waitForTimeout(300);
    check(await p.evaluate(() => $h.s().auto.overhaul.mode === 'goal'), tag + ': tapping "goal" returns to goal mode');
    /* states: locked, cap, journey, long */
    const states = {
      locked: [() => { const s = $h.s(); s.tot.ticksOverhaul = $h.bn('1e31'); s.res.ticks = $h.bn('1e31'); }, /^Waiting for 1\.00e40 Ticks this run \(now 10\.0No\)\.$/],
      cap: [() => { const s = $h.s(); s.built = 7; s.tot.ticksOverhaul = $h.bn('1e300'); s.res.ticks = IDOL.BN.pow10(IDOL.BAL.CAP_E); s.tot.ticksAwaken = s.res.ticks; }, /^Holding: the Ticks are at the limit\. Awaken is ready\.$/],
      journey: [() => { const s = $h.s(); s.built = 7; s.res.ticks = $h.bn('1e100'); s.tot.ticksOverhaul = $h.bn('1e100'); s.tot.ticksAwaken = $h.bn('1e100'); s.journeys.active = IDOL.BAL.JOURNEYS[0].id; }, /^Paused during a Journey\.$/]
    };
    for (const [k, [fn, re]] of Object.entries(states)) {
      await p.evaluate(src => { const s = $h.s(); s.journeys.active = null; (new Function('return (' + src + ')()'))(); IDOL.dirty(s); }, fn.toString());
      await p.waitForTimeout(900);
      const l = await visTxt(p, row + ' .ws-al');
      console.log('   ' + k + ':', JSON.stringify(l));
      check(re.test(l[0] || ''), tag + ': ' + k + ' state reads "' + (l[0] || '') + '"');
      await elShot(p, row, 'B-row-' + k + '-' + tag);
    }
    /* the amber long line */
    await p.evaluate(() => { const s = $h.s(); s.journeys.active = null; s.built = 4; s.res.ticks = $h.bn('1e45'); s.tot.ticksOverhaul = $h.bn('1e45'); s.tot.ticksAwaken = $h.bn('1e45'); s.stats.ohRuns = [170, 180, 190]; s.time.overhaul = 15120; s._bpClock = 15120; s.stats.bpPeak = 0; s.res.blueprints = $h.bn(3e4); IDOL.dirty(s); });
    await p.waitForTimeout(900);
    const lw = await visTxt(p, row + ' .ws-al-warn');
    console.log('   long:', JSON.stringify(lw));
    check(lw.length === 1 && /^Last Overhaul 4 h 12 m ago · usually 3 m$/.test(lw[0]), tag + ': the amber line reads "Last Overhaul 4 h 12 m ago · usually 3 m"');
    await elShot(p, row, 'B-row-long-' + tag);
    /* the Overhaul card on the Automaton hub */
    await p.evaluate(() => { const s = $h.s(); s.time.overhaul = 400; s.stats.ohRuns = []; s.stats.ohLog = [[s.time.played - 400, 4.2], [s.time.played - 200, 4.3], [s.time.played - 60, 4.1]]; s.stats.bpSpentPart = $h.bn(9e4); IDOL.dirty(s); });
    await o.tab('Automaton'); await p.waitForTimeout(700);
    const ledger = await visTxt(p, '.am-oh-ledger span');
    console.log('   ledger:', JSON.stringify(ledger));
    check(/^Last 10 min: \+.+ from 3 Overhauls\. The Legs needs .+ more: about .+ at that pace\.$/.test(ledger[0] || '') && /^Spent on body trains since the Right Arm: 90\.0K\.$/.test(ledger[1] || ''), tag + ': the Overhaul card shows the pace ledger and the train spend');
    await elShot(p, '.am-oh', 'B-card-' + tag);
    await noOverflow(p, tag + ' B');
    check(o.errs.length === 0, tag + ': zero console errors ' + o.errs.join(' | '));
    await o.ctx.close();
  }
}

/* ---------------------------------------------------------------- D: warp */
const setSus = async (p, target) => p.evaluate(t => {
  const s = $h.s(), g = s.trains.lungs; let lo = 0, hi = 4000;
  const sus = n => { g[0].lvl = n; IDOL.dirty(s); return IDOL.body.warpSustain(s); };
  while (lo < hi) { const mid = (lo + hi) >> 1; if (sus(mid) >= t) hi = mid; else lo = mid + 1; }
  return sus(lo);
}, target);
async function secD(b) {
  console.log('D: warp');
  for (const sz of SIZES) {
    const o = await page(b, sz, null); const { p } = o; const tag = sz.width;
    await p.evaluate(() => { $h.body(4, 3.2); const s = $h.s(); s.res.steam = $h.bn(1e12); s.warp.best = 5; IDOL.dirty(s); });
    const got = await setSus(p, 3);
    console.log('   sustain set to ×' + got);
    await p.waitForTimeout(400);
    const chip = async (label) => {
      await p.waitForTimeout(450);
      const c = await p.evaluate(() => { const e = document.querySelector('.hud-warp'); return { hidden: e.hidden, f: e.querySelector('.warp-f').textContent, s: e.querySelector('.warp-s').textContent, k: e.getAttribute('data-k'), w: Math.round(e.getBoundingClientRect().width), clipped: e.getBoundingClientRect().left < 0 }; });
      console.log('   chip ' + label + ': ' + JSON.stringify(c));
      return c;
    };
    /* off */
    await p.evaluate(() => { const s = $h.s(); s.auto.warp.on = false; s.warp.on = false; });
    let c = await chip('off');
    check(c.k === 'off' && c.f === 'Warp off' && /×3 sustained/.test(c.s), tag + ': chip "off" reads "Warp off · ×3 sustained"');
    await strip(p, 'D-chip-off-' + tag);
    await p.evaluate(() => { const s = $h.s(); s.warp.on = true; s.warp.factor = 2; });
    c = await chip('below');
    check(c.k === 'below' && c.f === '×2' && /×3 sustained/.test(c.s), tag + ': chip "below" reads "×2 · ×3 sustained"');
    await strip(p, 'D-chip-below-' + tag);
    await p.evaluate(() => { const s = $h.s(); s.warp.on = true; s.warp.factor = 3; });
    c = await chip('at (sustained)');
    check(c.k === 'at' && c.f === '×3' && c.s === 'sustained', tag + ': chip "at" without the Governor reads "×3 · sustained"');
    await p.evaluate(() => { const s = $h.s(); s.warp.on = true; s.warp.factor = 4; s.res.steam = IDOL.body.steamCap(s); });
    c = await chip('burst');
    check(c.k === 'burst' && c.f === '×4' && /Steam/.test(c.s), tag + ': chip "burst" reads "×4 · N Steam"');
    await strip(p, 'D-chip-burst-' + tag);
    check(!c.clipped, tag + ': the chip is not clipped by the left edge');
    /* the Governor holds it */
    await p.evaluate(() => { const s = $h.s(); s.auto.warp.on = true; s.warp.on = false; s.warp.factor = 2; });
    c = await chip('held');
    check(c.k === 'at' && c.f === '×3' && c.s === 'held', tag + ': with the Governor on, the chip reads "×3 · held"');
    await strip(p, 'D-chip-held-' + tag);
    /* the notice at a new level: the engine toasts, the chip glows */
    await p.evaluate(() => { const s = $h.s(); s.warp.best = 2; });
    await p.waitForTimeout(500);
    const toasts = await visTxt(p, '#toasts .toast, #toasts > *');
    console.log('   toasts:', JSON.stringify(toasts));
    check(toasts.some(t => /^Your Lungs now sustain ×3\. The Governor holds ×3\.$/.test(t)), tag + ': the notice reads "Your Lungs now sustain ×3. The Governor holds ×3."');
    check(toasts.filter(t => /Lungs now sustain/.test(t)).length === 1, tag + ': the notice is shown exactly once (the UI adds no second toast)');
    check(await p.evaluate(() => document.querySelector('.hud-warp').classList.contains('is-notch')), tag + ': the chip glows for the new level');
    await strip(p, 'D-notice-' + tag);
    await p.waitForTimeout(3000);
    /* a real tap on the chip opens the Lungs */
    await o.tap('.hud-warp'); await p.waitForTimeout(700);
    check(await p.evaluate(() => IDOL.ui.tab === 'automaton' && !!document.querySelector('.am-wv')), tag + ': tapping the chip opens the Lungs');
    check(/Held by the Governor at ×3\. Slide higher to run on the tank\./.test(await txt(p, '.am-bt-sub')), tag + ': the warp row reads "Held by the Governor at ×3. Slide higher to run on the tank."');
    const nt = await txt(p, '.am-wv-next-t');
    console.log('   next notch:', nt);
    check(/^×4 sustained at .+ Steam\/s \(now .+\)$/.test(nt), tag + ': the next-notch line reads "×4 sustained at ... Steam/s (now ...)"');
    await elShot(p, '.am-wv', 'D-lungs-held-' + tag);
    /* real tap: the Time Warp switch is refused while the Governor holds it */
    await o.tap('.am-wv .am-bt:not(.am-gov)'); await p.waitForTimeout(400);
    check(await p.evaluate(() => $h.s().warp.on === true), tag + ': tapping Time Warp while the Governor holds it leaves warp on');
    const t2 = await visTxt(p, '#toasts .toast, #toasts > *');
    check(t2.some(t => /The Governor holds warp\. Switch it off first\./.test(t)), tag + ': ...and says "The Governor holds warp. Switch it off first."');
    /* real tap: the Governor switch off, then warp can be stopped */
    await o.tap('.am-gov'); await p.waitForTimeout(400);
    check(await p.evaluate(() => $h.s().auto.warp.on === false), tag + ': a real tap switches the Governor off');
    await elShot(p, '.am-wv', 'D-lungs-gov-off-' + tag);
    await o.tap('.am-gov'); await p.waitForTimeout(300);
    /* fastest warp */
    await p.evaluate(() => { IDOL.body._ws = IDOL.body.warpSustain; IDOL.body.warpSustain = () => 10; });
    await p.waitForTimeout(600);
    check(/^×10 is the fastest warp\.$/.test(await txt(p, '.am-wv-next-t')), tag + ': at ×10 the line reads "×10 is the fastest warp."');
    await elShot(p, '.am-wv', 'D-lungs-fastest-' + tag);
    await p.evaluate(() => { IDOL.body.warpSustain = IDOL.body._ws; });
    /* Governor locked: Reach below 999 */
    await p.evaluate(() => { const s = $h.s(); s.res.reach = $h.bn(50); IDOL.dirty(s); });
    await p.waitForTimeout(500);
    const gs = await txt(p, '.am-gov-sub'); console.log('   gov sub:', gs);
    check(/^Needs 999 Reach \(Right Arm\)$/.test(gs), tag + ': the locked Governor reads "Needs 999 Reach (Right Arm)"');
    await elShot(p, '.am-wv', 'D-lungs-gov-locked-' + tag);
    /* no automation in a Dream */
    await p.evaluate(() => { const s = $h.s(); s.res.reach = $h.bn(5000); s.counts.awakens = 1; s.dreams.active = 'd3'; IDOL.dirty(s); });
    await p.waitForTimeout(500);
    check(/^No automation in this challenge\.$/.test(await txt(p, '.am-gov-sub')), tag + ': in a no-automation Dream the Governor reads "No automation in this challenge."');
    await p.evaluate(() => { const s = $h.s(); s.dreams.active = null; IDOL.dirty(s); });
    await p.waitForTimeout(400);
    check(/^Holds warp at what your Lungs sustain \(now ×\d+\)\.$/.test(await txt(p, '.am-gov-sub')), tag + ': back out of it the Governor reads "Holds warp at what your Lungs sustain (now ×N)."');
    /* the Right Arm: four rows, the Governor's Set up opens the Lungs */
    await p.evaluate(() => { IDOL.ui.go('automaton', 'rarm'); });
    await p.waitForTimeout(600);
    const rows = await p.evaluate(() => [...document.querySelectorAll('.am-rr')].map(r => r.querySelector('b').textContent + ' | ' + r.querySelector('.am-rr-d').textContent));
    console.log('   right arm:', JSON.stringify(rows));
    check(rows.length === 4 && /^Governor \| /.test(rows[2]), tag + ': the Right Arm lists four stages, the third is the Governor');
    await panelShot(p, 'D-rarm-' + tag);
    await o.tap('.am-rr:nth-child(3) .am-rr-go'); await p.waitForTimeout(600);
    check(await p.evaluate(() => !!document.querySelector('.am-wv') && document.querySelector('.am-wv').offsetParent !== null), tag + ': the Governor\'s Set up opens the Lungs');
    await noOverflow(p, tag + ' D');
    check(o.errs.length === 0, tag + ': zero console errors ' + o.errs.join(' | '));
    await o.ctx.close();
  }
}

/* ---------------------------------------------------------------- E: Dreams */
async function secE(b) {
  console.log('E: Dreams');
  for (const sz of SIZES) {
    const o = await page(b, sz, null); const { p } = o; const tag = sz.width;
    await p.evaluate(() => { $h.body(0, 0); const s = $h.s(); s.counts.awakens = 1; s.res.sparks = $h.bn(3); s.dreams.done = {}; s.dreams.aw = 0; s.res.ticks = $h.bn(10); IDOL.dirty(s); });
    await p.waitForTimeout(600);
    check((await visTxt(p, '#goal .goal-name'))[0] === 'A Dream', tag + ': the Next line points at a Dream');
    await strip(p, 'E-strip-dream-' + tag);
    await o.tap('#goal'); await p.waitForTimeout(700);
    check(await p.evaluate(() => IDOL.ui.tab === 'menagerie'), tag + ': tapping the Next line opens the Menagerie');
    const heads = await p.evaluate(() => [...document.querySelectorAll('.mg-tier')].map(h => h.textContent));
    console.log('   tiers:', JSON.stringify(heads));
    check(JSON.stringify(heads) === JSON.stringify(['Open after your first Awaken', 'Open at 2 Dreams cleared', 'Open at 6 Dreams cleared']), tag + ': the menu has the three tier headers');
    const order = await p.evaluate(() => [...document.querySelectorAll('.mg-dlist > *')].map(e => e.classList.contains('mg-tier') ? '#' : e.getAttribute('data-id')).join(','));
    check(order === '#,d3,d2,#,d7,d5,d4,d6,#,d1,d8', tag + ': the menu is in tier order (' + order + ')');
    const stat = await visTxt(p, '.mg-limit');
    console.log('   limit stat:', JSON.stringify(stat));
    check(stat.length === 1 && /At the limit\s*\+\d/.test(stat[0]) && /Each Dream you clear doubles the Sparks of every later Awaken\./.test(stat[0]), tag + ': the Awaken card shows "At the limit +N" and the doubling line');
    const reward = await txt(p, '.mg-dream[data-id="d2"] .mg-reward');
    check(reward === 'Ticks ×1e6 · every later Awaken: Sparks ×2', tag + ': the Dream card reward reads "' + reward + '"');
    const lucid = await txt(p, '.mg-lucid .mg-sub');
    check(/Each clear doubles the Sparks of every later Awaken\.$/.test(lucid), tag + ': the Lucid card reads "' + lucid + '"');
    await p.evaluate(() => { document.querySelector('.mg-dlist').scrollIntoView({ block: 'start' }); });
    await p.waitForTimeout(300);
    await panelShot(p, 'E-menagerie-fresh-' + tag);
    /* a locked tier: tap Start on Stillness */
    const why = await txt(p, '.mg-dream[data-id="d7"] .mg-dwhy');
    check(why === 'Requires 2 Dreams cleared', tag + ': a tier-2 Dream says "' + why + '"');
    await o.tap('.mg-dream[data-id="d7"] .mg-start'); await p.waitForTimeout(400);
    check((await visTxt(p, '#toasts .toast, #toasts > *')).some(t => /Requires 2 Dreams cleared/.test(t)) && await p.evaluate(() => !$h.s().dreams.active), tag + ': tapping a locked Dream toasts its reason and starts nothing');
    /* real taps: start Silence from the tiered menu */
    await o.tap('.mg-dream[data-id="d2"] .mg-start'); await p.waitForTimeout(500);
    const ask = await visTxt(p, '.modal .mg-ask p');
    console.log('   confirm:', JSON.stringify(ask));
    check(/^Starting resets like an Awaken and strikes no Sparks now\. The rule binds you until you reach 1e77 Ticks, or leave\.$/.test(ask[1] || ''), tag + ': the confirm says what starting does');
    check(/^Reward: Ticks ×1e6\. Each Dream you clear doubles the Sparks of every later Awaken \(×2 each, kept forever\)\. After a clear you may start another Dream at once\.$/.test(ask[2] || ''), tag + ': the confirm says what a clear pays');
    await shot(p, 'E-confirm-' + tag);
    await o.confirm(); await p.waitForTimeout(700);
    check(await p.evaluate(() => $h.s().dreams.active === 'd2'), tag + ': confirming starts the Dream of Silence');
    await strip(p, 'E-strip-indream-' + tag);
    const sub = (await visTxt(p, '#goal .goal-sub'))[0];
    check(/^Clear it: next Awaken strikes \d+ Sparks?$/.test(sub || ''), tag + ': in a Dream the Next line reads "' + sub + '"');
    /* clear it: the engine toast, then the menu after two clears */
    await p.evaluate(() => { const s = $h.s(); s.tot.ticksAwaken = $h.bn('1e80'); s.res.ticks = $h.bn('1e80'); });
    await p.waitForTimeout(900);
    const ct = await visTxt(p, '#toasts .toast, #toasts > *');
    console.log('   clear toasts:', JSON.stringify(ct));
    check(ct.some(t => /^Dream complete: Dream of Silence\. Your next Awaken strikes \d+ Sparks?\. Another Dream can begin now\.$/.test(t)), tag + ': the clear toast reads as specced');
    await p.evaluate(() => { const s = $h.s(); s.dreams.done = { d3: true, d2: true }; s.dreams.aw = 2; IDOL.dirty(s); });
    await p.waitForTimeout(500);
    const open = await p.evaluate(() => [...document.querySelectorAll('.mg-dream')].map(d => d.getAttribute('data-id') + ':' + [...d.classList].filter(c => /^is-/.test(c)).join('/')).join(' '));
    console.log('   states:', open);
    check(/d7:is-open/.test(open) && /d1:is-blocked/.test(open), tag + ': with two clears the second tier opens and the third stays sealed');
    await p.evaluate(() => { document.querySelector('.mg-dlist').scrollIntoView({ block: 'start' }); });
    await p.waitForTimeout(300);
    await panelShot(p, 'E-menagerie-two-' + tag);
    await noOverflow(p, tag + ' E');
    check(o.errs.length === 0, tag + ': zero console errors ' + o.errs.join(' | '));
    await o.ctx.close();
  }
}

(async () => {
  const { chromium } = L.loadPW();
  const b = await chromium.launch();
  if (want('A')) await secA(b);
  if (want('B')) await secB(b);
  if (want('C')) await secC(b);
  if (want('D')) await secD(b);
  if (want('E')) await secE(b);
  await b.close();
  console.log(fails ? '\nv03-shots: ' + fails + ' FAILED' : '\nv03-shots: all checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
