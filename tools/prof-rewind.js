// Frame times and sprite rebuilds around a Rewind (and the re-Tempering that follows).
//   node tools/prof-rewind.js [file] [throttle] [pinQ]     MP=1 also counts drawImage megapixels per frame (adds overhead)
// Reports, for 2 s before and 6 s after the Rewind: frame-interval stats, canvases created, sprite builds, the render
// quality S.q (start/end, and min seen), pixels held by offscreen canvases (peak), and per-frame megapixels when MP=1.
const path = require('path'); const { loadPW, initScript, pinQ } = require('./render-instr');
const { chromium } = loadPW();
const FILE = process.argv[2] || 'dist/idol.html', THR = +(process.argv[3] || 4), PIN = process.argv[4], MP = !!process.env.MP;
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, hasTouch: true, isMobile: true }); const p = await c.newPage(); const e = []; p.on('pageerror', x => e.push(x.message));
  const cdp = await c.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: THR });
  await p.addInitScript(initScript);
  await p.goto('file://' + path.resolve(FILE)); await p.waitForTimeout(700);
  await pinQ(p, PIN);
  await p.evaluate(() => {
    const I = IDOL, s = I.S; s.pawl = true; s.counts.rewinds = 30; s.counts.overhauls = 5; s.built = 4; I.sim.addRes(s, 'reach', I.BN.from(1e6)); I.sim.addRes(s, 'cogs', I.BN.from(1e9)); I.sim.addRes(s, 'ticks', I.BN.from(100));
    for (let i = 0; i < 8; i++)s.autoOwn.gears[i] = true;['bell', 'ratchet', 'oil', 'esc'].forEach(id => s.autoOwn.globals[id] = true); s.workshop = { mainspring: 25, fineoil: 15, jewels: 12, finecut: 10, hand: 1, apprentice: 1, wound: 6 }; s.golden.next = 9999; I.dirty(s);
    for (let k = 0; k < 20 * 240; k++)I.sim.step(s, 0.05);
  });
  await p.waitForTimeout(3000);
  const st = await p.evaluate(() => ({ tiers: IDOL.S.trains.main.map(g => g.lvl + 't' + g.temper).join(' '), can: IDOL.layers.canRewind(IDOL.S) }));
  const r = await p.evaluate(async (MP) => {
    const S = IDOL.render._S, d = []; let last = 0, go = true, qmin = S.q; const q0 = S.q;
    const R = IDOL.render, od = R.draw, dc = []; R.draw = function () { const t = performance.now(); const r = od.apply(this, arguments); dc.push(performance.now() - t); return r; };
    const bf = []; let lb = S.builds, pk = null, jmax = 0; const f = t => { if (last) { d.push(t - last); bf.push(S.builds - lb); } lb = S.builds; last = t; if (S.q < qmin) qmin = S.q; const hp = __heldPx(); if (hp >= __peakPx) pk = { held: +(hp / 1e6).toFixed(2), cache: +(S.cachePx / 1e6).toFixed(2), gear: +((S.gcPx || 0) / 1e6).toFixed(2), jobPx: +((S.jobPx || 0) / 1e6).toFixed(2), pool: +((S.poolPx || 0) / 1e6).toFixed(2), jobs: S.jobs ? S.jobs.length : 0 }; if (S.jobs && S.jobs.length > jmax) jmax = S.jobs.length; if (go) requestAnimationFrame(f); }; requestAnimationFrame(f);
    await new Promise(r => setTimeout(r, 2000)); const before = d.slice(); const c0 = __cc, b0 = S.builds; d.length = 0; bf.length = 0; dc.length = 0;
    for (const k in __d) delete __d[k]; __mpOn = MP; __peakPx = 0; if (S.st) S.st = {}; if (S.mk) S.mk = {};
    IDOL.act(IDOL.S, { k: 'rewind' });
    await new Promise(r => setTimeout(r, 6000)); go = false; __mpOn = false;
    const stat = a => { const s = a.slice().sort((x, y) => x - y); return { n: a.length, p50: +s[Math.floor(s.length * .5)].toFixed(0), p95: +s[Math.floor(s.length * .95)].toFixed(0), max: +s[s.length - 1].toFixed(0), over50: a.filter(x => x > 50).length, over100: a.filter(x => x > 100).length }; };
    const o = { before: stat(before), after: stat(d), canvasesCreated: __cc - c0, spriteBuilds: S.builds - b0, q: { start: q0, min: qmin, end: S.q }, peakHeldMP: +(__peakPx / 1e6).toFixed(2), cachePx: +(S.cachePx / 1e6).toFixed(2), worst: d.slice().sort((x, y) => y - x).slice(0, 8).map(x => Math.round(x)) };
    if (MP) { o.mpPerFrame = {}; for (const k in __d) o.mpPerFrame[k] = { calls: +(__d[k].n / d.length).toFixed(1), mp: +(__d[k].mp / d.length).toFixed(2) }; }
    { const z = dc.slice().sort((x, y) => x - y); o.drawCallMs = { n: z.length, p50: +z[z.length >> 1].toFixed(1), p95: +z[Math.floor(z.length * .95)].toFixed(1), max: +z[z.length - 1].toFixed(1), over16: z.filter(x => x > 16).length, over33: z.filter(x => x > 33).length, sum: Math.round(z.reduce((a, b) => a + b, 0)) }; }
    o.buildStats = {}; for (const k in (S.st || {})) o.buildStats[k] = { n: S.st[k].n, ms: Math.round(S.st[k].ms), max: +S.st[k].max.toFixed(1) };
    if (S.mk) o.canvasesBySite = S.mk;
    o.peakBreakdown = pk; o.jobsMax = jmax; o.buildsPerFrameMax = Math.max.apply(null, bf); o.framesWithBuilds = bf.filter(x => x > 0).length; o.first5 = d.slice(0, 5).map(x => Math.round(x)); o.first5builds = bf.slice(0, 5);
    o.tiersAfter = IDOL.S.trains.main.map(g => g.lvl + 't' + g.temper).join(' ');
    return o;
  }, MP);
  console.log(FILE, 'throttle x' + THR, 'pinQ', PIN || 'no', 'load', require('os').loadavg()[0].toFixed(1), '\n state', JSON.stringify(st), '\n', JSON.stringify(r), '\n errors', e.length, e.slice(0, 3)); await b.close();
})();
