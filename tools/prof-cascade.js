// Deterministic replay of a Rewind and the Temper cascade after it, timing every render.draw (dev only).
//   node tools/prof-cascade.js [file] [pinQ=1] [throttle=1] [frames=360] [reps=3]
// The game's own frame loop is stopped and Math.random seeded; the script steps the simulation (auto-buyers and
// auto-Temper on) and calls IDOL.render.draw(s, view, t, 16.667) itself, so every build sees the same game, frame
// for frame. Each draw is followed by a 1-pixel readback of #gears, which flushes the deferred canvas work it
// queued, so the time is the whole cost of the frame's gear drawing. Reports draw ms (sum, p50, p95, max, frames
// over 16.7 and 33 ms), sprite builds, canvases created (by site, where the build reports it), peak pixels held by
// offscreen canvases, and the renderer's own build counters when it keeps them (S.st: background slices, builds
// finished outright, sprites evicted before first use, and how long a gear showed its previous look). The replay
// runs reps times in fresh pages; the rep with the lowest total is reported (the machine is shared; the 1-minute
// load average is printed with it).
'use strict';
const path = require('path'); const { loadPW, initScript } = require('./render-instr');
const { chromium } = loadPW();
const FILE = process.argv[2] || 'dist/idol.html', PIN = +(process.argv[3] || 1), THR = +(process.argv[4] || 1), FR = +(process.argv[5] || 360), REPS = +(process.argv[6] || 3);
async function once(b) {
  const c = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, hasTouch: true, isMobile: true });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const cdp = await c.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: THR });
  await p.addInitScript(initScript);
  await p.addInitScript(() => {
    let seed = 777; Math.random = function () { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    window.requestAnimationFrame = function () { return 0; };
  });
  await p.goto('file://' + path.resolve(FILE)); await p.waitForTimeout(500);
  const r = await p.evaluate(({ PIN, FR }) => {
    const I = IDOL, s = I.S, S = I.render._S;
    Object.defineProperty(S, 'q', { get: () => PIN, set: () => {}, configurable: true }); I.render.resize();
    s.pawl = true; s.counts.rewinds = 30; s.counts.overhauls = 5; s.built = 4; I.sim.addRes(s, 'reach', I.BN.from(1e6)); I.sim.addRes(s, 'cogs', I.BN.from(1e9)); I.sim.addRes(s, 'ticks', I.BN.from(100));
    for (let i = 0; i < 8; i++) s.autoOwn.gears[i] = true; ['bell', 'ratchet', 'oil', 'esc'].forEach(id => s.autoOwn.globals[id] = true);
    s.workshop = { mainspring: 25, fineoil: 15, jewels: 12, finecut: 10, hand: 1, apprentice: 1, wound: 6 }; s.golden.next = 1e9; I.dirty(s);
    for (let k = 0; k < 20 * 240; k++) I.sim.step(s, 0.05);
    const v = { train: 'main' }, gc = S.canvas.getContext('2d'), dt = 1000 / 60; let t = 10000, acc = 0;
    const frame = () => {
      acc += dt / 1000; while (acc >= 0.05) { I.sim.step(s, 0.05); acc -= 0.05; }
      t += dt; const t0 = performance.now(); I.render.draw(s, v, t, dt); gc.getImageData(0, 0, 1, 1); return performance.now() - t0;
    };
    for (let k = 0; k < 120; k++) frame();   // warm: every star-iron sprite built and drawn
    const c0 = __cc, b0 = S.builds; __peakPx = 0; if (S.st) S.st = {}; if (S.mk) S.mk = {};
    I.act(s, { k: 'rewind' });
    const ms = [];
    for (let k = 0; k < FR; k++) { ms.push(frame()); __heldPx(); }
    const st = {}; for (const k in (S.st || {})) st[k] = S.st[k].n + 'x/' + Math.round(S.st[k].ms) + 'ms/max' + S.st[k].max.toFixed(0);
    return { ms, st, mk: S.mk ? JSON.stringify(S.mk) : '', q: S.q, builds: S.builds - b0, canvases: __cc - c0, peakHeldMP: +(__peakPx / 1e6).toFixed(2), tiers: s.trains.main.map(g => g.lvl + 't' + g.temper).join(' ') };
  }, { PIN, FR });
  await c.close();
  return { r, errs };
}
(async () => {
  const b = await chromium.launch(); let best = null, errs = []; const sums = [];
  for (let k = 0; k < REPS; k++) { const o = await once(b); errs = errs.concat(o.errs); const sm = o.r.ms.reduce((a, b) => a + b, 0); sums.push(Math.round(sm)); if (!best || sm < best.sum) best = { sum: sm, r: o.r }; }
  const last = best.r, ms = last.ms, z = ms.slice().sort((a, b) => a - b), f = x => +x.toFixed(1);
  const out = {
    load: +require('os').loadavg()[0].toFixed(1), q: last.q, frames: FR, reps: sums.join('/'), sum: Math.round(ms.reduce((a, b) => a + b, 0)), p50: f(z[FR >> 1]), p95: f(z[Math.floor(FR * 0.95)]), max: f(z[FR - 1]),
    over16: ms.filter(x => x > 16.7).length, over33: ms.filter(x => x > 33).length, builds: last.builds, canvases: last.canvases, peakHeldMP: last.peakHeldMP,
    worst: ms.map((x, i) => [i, x]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(a => a[0] + ':' + f(a[1])).join(' '), st: last.st, mk: last.mk, tiers: last.tiers
  };
  console.log(path.basename(FILE), 'x' + THR, JSON.stringify(out), errs.length ? 'errors ' + errs.slice(0, 2) : '');
  await b.close();
})();
