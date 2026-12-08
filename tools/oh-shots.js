#!/usr/bin/env node
/* Auto-Overhaul readout and the Overhaul card: screenshots (tools/shots/oh-*.png), real touch taps, layout-stability asserts.
   Usage: node tools/oh-shots.js [--no-build]. Needs Playwright (NODE_PATH=/home/shadows/.gstack/repos/gstack/node_modules). */
'use strict';
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
function loadPW() {
  for (const t of ['playwright', process.env.PW, '/home/shadows/.gstack/repos/gstack/node_modules/playwright']) { if (!t) continue; try { return require(t); } catch (e) { /* next */ } }
  console.error('oh-shots: playwright not found'); process.exit(2);
}
const ROOT = path.join(__dirname, '..');
const URL = 'file://' + path.join(ROOT, 'dist', 'idol.html');
const SHOTS = path.join(__dirname, 'shots');
if (!process.argv.includes('--no-build')) execFileSync(process.execPath, [path.join(ROOT, 'build.js')], { stdio: 'inherit' });
fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const check = (ok, m) => { console.log((ok ? '  ok   ' : '  FAIL ') + m); if (!ok) fails++; };

/* the owner's screenshot: 6.97e7 Blueprints held, the Spine (1.5e8) next, a run 58 minutes old, a payout of about 5.06e7, best 1.91e6/min */
function fixture(o) {
  const I = IDOL, s = I.S, BN = I.BN, B = I.BAL;
  s.dev = { speed: 0 };                                   // the simulation stands still: nothing fires, nothing moves while we look
  s.pawl = true; s.counts.rewinds = 40; s.counts.overhauls = o.overhauls == null ? 30 : o.overhauls;
  s.built = o.built == null ? 5 : o.built;
  s.res.reach = BN.from(1e40);
  I.dirty && I.dirty(s);
  s.counts.awakens = Math.max(s.counts.awakens, 1);
  s.journeys.active = o.journey ? 'probe' : null;
  s.overwind.active = o.overwind ? 8 : 0;
  s.lucid = false;
  const au = s.auto.overhaul;
  au.on = !!o.on; au.mode = o.mode || 'goal';
  if (o.value != null) au.value = o.value;
  s.time.overhaul = o.clock == null ? 3480 : o.clock;
  s.res.blueprints = BN.from(o.held == null ? 6.97e7 : o.held);
  s.stats.ohRuns = o.runs || [];
  if (o.locked) { s.tot.ticksOverhaul = BN.from(1e39); s.stats.bpPeak = 0; }
  else {
    s.tot.ticksOverhaul = BN.from(3.42e217);
    I.dirty && I.dirty(s);
    const g0 = I.layers.bpGain(s), x = (s.tot.ticksOverhaul.log10() - B.OVERHAUL_AT_E) / B.BP_DIV;
    const M = g0.div(BN.pow10(x)).toNumber();
    const target = o.gain == null ? 5.06e7 : o.gain;
    s.tot.ticksOverhaul = BN.pow10(B.OVERHAUL_AT_E + B.BP_DIV * Math.log10(target / M));
    const peakRate = o.peak == null ? 1.91e6 : o.peak;
    s.stats.bpPeak = peakRate > 0 ? Math.log10(1 + peakRate * 1000) : 0;
  }
  s._bpClock = s.time.overhaul;
  if (o.cap) { s.built = B.PARTS.length; s.res.ticks = BN.pow10(B.CAP_E); }
  I.dirty && I.dirty(s);
}

(async () => {
  const { chromium } = loadPW();
  const b = await chromium.launch();
  const errs = [];
  for (const [w, h] of [[360, 640], [390, 844], [430, 932]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`${w}: ${m.type()}: ${m.text()}`); });
    p.on('pageerror', e => errs.push(`${w}: pageerror: ${e.message}`));
    await p.goto(URL); await p.waitForTimeout(700);
    const rowH = new Set(), cardH = new Set(), boxH = new Set(), modeH = {}, issues = [];
    const put = (o) => p.evaluate(`(${fixture.toString()})(${JSON.stringify(o)})`);
    async function measure(tag, tab) {
      const m = await p.evaluate((tab) => {
        const q = (sel) => document.querySelector(sel);
        const r = q('.ws-arow[data-auto=overhaul]'), c = q('.am-oh');
        const lg = c && c.querySelector('.am-oh-ledger');
        /* the Blueprint ledger (not part of this work) comes and goes with the parts left to build: measured apart */
        const out = { tab, row: r && !r.hidden ? r.offsetHeight : null, card: c ? c.offsetHeight - (lg && lg.offsetParent !== null ? lg.offsetHeight + 12 : 0) : null, vis: [] };
        const box = r && r.querySelector('.oh-box');
        out.box = box ? box.offsetHeight : null;
        out.modes = r ? [...r.querySelectorAll('.oh-mode')].map(e => e.offsetHeight) : [];
        const bad = [];
        for (const root of [tab === 'workshop' ? r : c]) {
          if (!root || root.hidden || root.offsetParent === null) continue;
          for (const bx of root.querySelectorAll('.oh-box')) if (bx.scrollHeight > bx.clientHeight + 1) bad.push('box overflows ' + bx.scrollHeight + '>' + bx.clientHeight);
          for (const e of root.querySelectorAll('.oh-txt')) if (e.scrollHeight > 2 * 17 + 2) bad.push('item >2 lines: ' + e.textContent);
          for (const e of root.querySelectorAll('.oh-head')) if (e.scrollHeight > 2 * 17 + 2) bad.push('head >2 lines: ' + e.textContent);
          for (const e of root.querySelectorAll('.oh-warn')) if (e.scrollHeight > 17 + 2) bad.push('warn >1 line: ' + e.textContent);
          for (const e of root.querySelectorAll('*')) { const rc = e.getBoundingClientRect(); if (rc.width && rc.right > innerWidth + 0.5) bad.push('beyond viewport: ' + e.className); }
        }
        if (document.documentElement.scrollWidth > innerWidth) bad.push('page scrolls sideways ' + document.documentElement.scrollWidth);
        out.bad = bad;
        if (c) {
          out.cardLines = ['.am-oh-next', '.am-oh-pace', '.am-oh-grow', '.am-oh-rate', '.am-oh-past', '.am-oh-auto'].map(k => { const e = c.querySelector(k); return k.slice(7) + ':' + (e && e.offsetParent !== null ? e.offsetHeight : '-'); }).join(' ');
        }
        return out;
      }, tab);
      if (tab === 'workshop' && m.row != null) rowH.add(m.row);
      if (m.card != null && tab === 'automaton' && !/cap/.test(tag)) cardH.add(m.card);
      if (tab === 'workshop' && m.box != null) boxH.add(m.box);
      if (tab === 'workshop') m.modes.forEach((v, i) => { (modeH[i] = modeH[i] || new Set()).add(v); });
      m.bad.forEach(x => issues.push(tag + ': ' + x));
      return m;
    }
    /* a tall viewport for the picture only (the row is taller than the screen); toasts are hidden, measurements are made first */
    async function tall(el, file) {
      if (!file) return;
      await p.addStyleTag({ content: '#toasts{display:none!important}' }).catch(() => {});
      await p.setViewportSize({ width: w, height: 1500 }); await p.waitForTimeout(250);
      await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(150);
      await el.screenshot({ path: file });
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(200);
    }
    async function ws(name, o, opts = {}) {
      await put(o);
      await p.evaluate(() => IDOL.ui.go('workshop')); await p.waitForTimeout(450);
      const el = await p.$('.ws-arow[data-auto=overhaul]');
      await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(250);
      const m = await measure(`${w} ws ${name}`, 'workshop');
      await tall(el, !opts.noShot && path.join(SHOTS, `oh-ws-${name}-${w}.png`));
      if (process.env.VERBOSE) console.log('     ws', name, m.row, m.box, m.modes.join(','));
      return m;
    }
    async function card(name, o, opts = {}) {
      await put(o);
      await p.evaluate(() => IDOL.ui.go('automaton')); await p.waitForTimeout(450);
      const el = await p.$('.am-oh');
      await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(250);
      const m = await measure(`${w} card ${name}`, 'automaton');
      if (process.env.VERBOSE) console.log('     card', name, m.card, m.cardLines);
      await tall(el, !opts.noShot && path.join(SHOTS, `oh-card-${name}-${w}.png`));
      return m;
    }
    const text = (sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null).map(e => e.textContent.trim()), sel);

    /* ---- Workshop: switch off / on in each mode ---- */
    for (const mode of ['goal', 'gain', 'time'])
      for (const on of [false, true]) await ws(`${mode}-${on ? 'on' : 'off'}`, { on, mode, value: mode === 'time' ? 300 : 2 });
    /* each condition met in turn, Pace mode */
    await ws('pace-part', { on: true, held: 1.2e8 });
    await ws('pace-double', { on: true, held: 2e7 });
    await ws('pace-pace', { on: true });
    await ws('pace-pace-off', { on: false });
    await ws('pace-early', { on: true, clock: 47, peak: 0 });
    await ws('pace-measuring', { on: true, clock: 300, peak: 0 });
    await ws('pace-nopart', { on: true, built: 99, overhauls: 30 });
    await ws('journey', { on: true, journey: true });
    await ws('locked', { on: true, locked: true });
    await ws('cap', { on: true, cap: true });
    await ws('overwind', { on: true, overwind: true });
    await ws('overwind-off', { on: false, overwind: true });
    await ws('warn', { on: true, runs: [60, 60, 60], clock: 900 });
    await ws('gain-met', { on: true, mode: 'gain', value: 1.5, held: 2e7 });
    await ws('time-met', { on: true, mode: 'time', value: 300, clock: 400 });
    for (const v of [1.5, 100, 1e9]) await ws('gainval', { on: true, mode: 'gain', value: v }, { noShot: v !== 1e9 });
    for (const v of [300, 900, 14400]) await ws('timeval', { on: true, mode: 'time', value: v }, { noShot: v !== 14400 });
    check(rowH.size === 1, `${w}: Workshop Auto-Overhaul row has one height across switch, modes, conditions, states, values (${[...rowH]})`);
    check(boxH.size === 1, `${w}: readout box has one height (${[...boxH]})`);
    check(Object.values(modeH).every(s => s.size === 1), `${w}: each mode line keeps its height across modes and values (${Object.values(modeH).map(s => [...s])})`);

    /* ---- Overhaul card ---- */
    await card('early', { on: false, clock: 47, peak: 0, gain: 3e6 });
    await card('best', { on: true, clock: 600, peak: 3e5, gain: 3e6 });
    await card('past', { on: true });
    await card('past-off', { on: false });
    await card('small', { on: false, gain: 4000, clock: 300, peak: 0 });
    await card('one', { on: false, gain: 1, clock: 300, peak: 0 });
    await card('part', { on: true, held: 1.2e8 });
    await card('journey', { on: true, journey: true });
    await card('locked', { on: true, locked: true });
    await card('cap', { on: true, cap: true });
    await card('gain', { on: true, mode: 'gain', value: 3 });
    await card('time', { on: true, mode: 'time', value: 300 });
    await card('warn', { on: true, runs: [60, 60, 60], clock: 900 });
    check(cardH.size === 1, `${w}: Overhaul card has one height across runs, payouts, states, modes (${[...cardH]})`);
    issues.slice(0, 12).forEach(x => console.log('    ' + x));
    check(issues.length === 0, `${w}: no clipped slot, no overflow (${issues.length})`);

    /* ---- the owner's numbers, read back ---- */
    await put({ on: true });
    const read = await p.evaluate(() => { const o = IDOL.layers.bpOutlook(IDOL.S); return { gain: o.gain.toNumber(), pace: o.pace, past: o.past, rate: o.rate.toNumber(), peak: o.peak.toNumber(), stepSecs: o.stepSecs, stepK: o.stepK }; });
    console.log('   outlook', JSON.stringify(read));
    check(Math.abs(read.gain / 5.06e7 - 1) < 0.01 && read.pace > 0.45 && read.pace < 0.47 && read.past, `${w}: fixture reproduces the owner's numbers`);
    await p.evaluate(() => IDOL.ui.go('automaton')); await p.waitForTimeout(450);
    console.log('   card text', JSON.stringify(await text('.am-oh-next, .am-oh-rate, .am-oh-past, .am-oh-grow')));
    console.log('   card lines', (await measure(`${w} card`, 'automaton')).cardLines);

    /* ---- real taps: switch, modes ---- */
    await p.evaluate(() => IDOL.ui.go('workshop')); await p.waitForTimeout(450);
    await put({ on: false });
    await p.waitForTimeout(400);
    async function tapSel(sel) {
      const e = await p.$(sel);
      await e.scrollIntoViewIfNeeded(); await p.waitForTimeout(150);
      const bb = await e.boundingBox();
      const hit = await e.evaluate(n => { const t = n.closest('.ws-arow-main') || n; const r = t.getBoundingClientRect(), after = getComputedStyle(n, '::before'), a2 = getComputedStyle(n, '::after'); return { h: r.height, ba: [after.top, after.bottom, after.height, a2.height].join('/') }; });
      check((bb.height >= 43.5 && bb.width >= 43.5) || hit.h >= 43.5, `${w}: ${sel} is ${Math.round(bb.width)}x${Math.round(bb.height)}, its tappable row ${Math.round(hit.h)} px (>= 44)`);
      await p.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await p.waitForTimeout(450);
    }
    const st = () => p.evaluate(() => { const a = IDOL.S.auto.overhaul; return { on: a.on, mode: a.mode }; });
    const rh = () => p.evaluate(() => document.querySelector('.ws-arow[data-auto=overhaul]').offsetHeight);
    const h0 = await rh();
    await tapSel('.ws-arow[data-auto=overhaul] .ws-tog');
    check((await st()).on === true, `${w}: tapping the switch turned it on`);
    check((await text('.ws-arow[data-auto=overhaul] .oh-head'))[0].match(/^(Waiting on|Overhauling now)/), `${w}: head says "${(await text('.ws-arow[data-auto=overhaul] .oh-head'))[0]}"`);
    await tapSel('.ws-arow[data-auto=overhaul] .ws-seg button[data-m="gain"]');
    check((await st()).mode === 'gain', `${w}: tapping Gain × set gain mode`);
    check((await rh()) === h0, `${w}: row height unchanged after the mode tap (${h0} -> ${await rh()})`);
    await tapSel('.ws-arow[data-auto=overhaul] .ws-seg button[data-m="time"]');
    check((await st()).mode === 'time', `${w}: tapping Seconds set time mode`);
    await tapSel('.ws-arow[data-auto=overhaul] .ws-seg button[data-m="goal"]');
    check((await st()).mode === 'goal', `${w}: tapping Pace set goal mode`);
    check((await rh()) === h0, `${w}: row height unchanged back in Pace (${await rh()})`);
    await tapSel('.ws-arow[data-auto=overhaul] .ws-tog');
    check((await st()).on === false, `${w}: tapping the switch turned it off`);
    check((await rh()) === h0, `${w}: row height unchanged with the switch off (${await rh()})`);
    console.log('   segments', JSON.stringify(await text('.ws-arow[data-auto=overhaul] .ws-seg button')), JSON.stringify(await text('.ws-arow[data-auto=overhaul] .ws-arow-sub')));
    await ctx.close();
  }
  console.log('console errors/warnings:', errs.length); errs.slice(0, 5).forEach(e => console.log('   ' + e));
  check(errs.length === 0, 'zero console errors');
  await b.close();
  process.exit(fails ? 1 : 0);
})();
