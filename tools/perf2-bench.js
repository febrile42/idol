// The Rewind benchmark (dev only, never shipped): one JSON line on stdout, exit 1 on any page error.
//
//   NODE_PATH=/path/to/node_modules node tools/perf2-bench.js [file] [throttle] [options]
//     file              build to load                                     (default dist/idol.html)
//     throttle          CDP CPU throttling rate                           (default 4)
//     --state=retemper  every Rewind drops the eight gears to Brass and the auto-buyers walk them back up through
//                       all five metals (the Spine's "keep Tempered metal" not earned yet)       (default)
//     --state=keep      the same save with the Spine's keeps: a Rewind keeps metal and levels
//     --mode=auto       the game's own auto-Rewind fires, in time mode, every --every seconds     (default)
//     --mode=manual     the bench calls the rewind action every --every seconds, auto-Rewind off
//     --mode=idle       no Rewind at all, same window: the reference the Rewind numbers are read against
//     --every=4         seconds between Rewinds (under 1.6 the fx plays a ring, not the full scene)
//     --rewinds=6       Rewinds in the measured window (the window is lead 2 s + rewinds x every)
//     --tab=mech        panel on show: mech | workshop | automaton | menagerie | more
//     --pinq=1          pin the gear canvas quality governor (IDOL.render._S.q); "no" leaves it free   (default 1)
//     --pass=both       timing | counts | both. Timing: untouched page, frame intervals + CDP trace.
//                       Counts: instrumented page (canvas, drawImage, DOM, audio, layers); its frame times are not reported.
//     --profile         add V8 CPU samples to the trace and print what the worst frames are made of (stderr)
//     --trace=path      keep the raw trace JSON
//     --verbose         readable summary on stderr
//
// The window always starts from the same settled state and Math.random is seeded. What repeats, measured on main:
//   Hard gates (identical in all four throttle-1 runs, machine load 2 to 10): frame.over250 = 12 (two per Rewind),
//     counts.tempers = 1188 (198 per Rewind), counts.worstFrameDrawImageMP.total = 34.1..34.9, frame.worstSecFrames = 0
//     (a 0 / not-0 gate only).
//   Within about 5% at throttle 1 only while the load average is under 5: frames in the window, spriteBuilds,
//     canvasesCreated, canvasMPAllocated, peak megapixels, DOM added/removed, attribute writes, audio nodes and the
//     trace split. At load 9-10 the same build ran 25% fewer frames and 20% fewer sprite builds.
//   Looser even then (10-20%): getImageDataCalls, spritesNeverDrawn, layersMax, cssAnimations.
//   At throttle 4 and 6 this software-rendered browser manages 7 frames a second with no Rewind at all, the sim catches
//     up in fewer, longer frames, and the canvas and DOM counts follow the frame count (builds per Rewind 1..16).
//     Gate on throttle 1; read 4 and 6 for the size of the stall only.
// buildStats.old is not a cost: it is how long a gear's previous metal stayed on show while the next one was built.
// trace.main is wall time on the main thread (self time); trace.mainCpu is the same in thread time, and the two agree
// because the throttle's pauses are charged to the thread. trace.main.raster is always 0: tiles are rastered on the
// renderer's pool threads (trace.threads.rendererPool). Canvas drawing is software here and runs inside scripting.
'use strict';
const path = require('path'), fs = require('fs'), os = require('os');
function loadPW() {
  const tries = ['playwright', process.env.PW, '/home/shadows/.gstack/repos/gstack/node_modules/playwright'];
  for (const t of tries) { if (!t) continue; try { return require(t); } catch (e) { /* next */ } }
  throw new Error('playwright not found (set NODE_PATH or PW)');
}
const argv = process.argv.slice(2), pos = argv.filter(a => !a.startsWith('--')), opt = {};
argv.filter(a => a.startsWith('--')).forEach(a => { const m = a.slice(2).split('='); opt[m[0]] = m.length > 1 ? m.slice(1).join('=') : true; });
const FILE = pos[0] || 'dist/idol.html', THR = +(pos[1] || opt.throttle || 4);
const STATE = opt.state || 'retemper', MODE = opt.mode || 'auto', EVERY = +(opt.every || 4), REWINDS = +(opt.rewinds || 6);
const TAB = opt.tab || 'mech', PINQ = opt.pinq === undefined ? 1 : (opt.pinq === 'no' ? null : +opt.pinq), PASS = opt.pass || 'both';
const LEAD = 2, WINDOW = LEAD + REWINDS * EVERY, SEED = +(opt.seed || 1);
const TABS = { mech: 'mech', workshop: 'workshop', automaton: 'automaton', menagerie: 'menagerie', more: 'more' };
const round = (x, d) => { const k = Math.pow(10, d == null ? 1 : d); return Math.round(x * k) / k; };

/* ------------------------------------------------------------------ in-page: before the game's own scripts */
function initCommon(arg) {
  const saveStr = arg.save, seed = arg.seed;
  /* a seeded Math.random: particles, the Golden Cog and every other roll repeat run to run */
  let a = seed >>> 0;
  Math.random = function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  if (!sessionStorage.getItem('perf2-seeded')) {
    sessionStorage.setItem('perf2-seeded', '1');
    const o = JSON.parse(saveStr), n = Date.now();
    o.time.lastSave = n; o.time.lastSeen = n;          // no offline catch-up, no "while you were away"
    localStorage.setItem('idol.save.v1', JSON.stringify(o));
  }
  window.__p2 = { frames: [], rewinds: [], long: [], on: false };
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__p2.long.push([e.startTime, e.duration]); }).observe({ entryTypes: ['longtask'] }); } catch (e) { /* none */ }
}
function initCounts() {
  const P2 = window.__p2, C = P2.c = { canvases: 0, allocPx: 0, di: { gears: 0, fx: 0, off: 0, other: 0 }, diN: 0, gid: 0, gidPx: 0, pid: 0, domAdd: 0, domRem: 0, attr: 0, text: 0, audio: 0, audioStart: 0, ctxs: [] };
  const refs = [], resized = new Set();
  P2.refs = refs;
  const oc = Document.prototype.createElement;
  Document.prototype.createElement = function (t) {
    const el = oc.apply(this, arguments);
    if (typeof t === 'string' && (t === 'canvas' || t.toLowerCase() === 'canvas')) { C.canvases++; refs.push(new WeakRef(el)); resized.add(el); }
    return el;
  };
  /* a canvas whose width or height is set gets a new backing store: pooled canvases reallocate without createElement */
  ['width', 'height'].forEach(k => {
    const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, k);
    Object.defineProperty(HTMLCanvasElement.prototype, k, { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) { d.set.call(this, v); resized.add(this); } });
  });
  P2.flushAlloc = function () { let px = 0; resized.forEach(c => { px += c.width * c.height; }); resized.clear(); C.allocPx += px; return px; };
  P2.held = function () {
    let off = 0, on = 0, n = 0;
    for (let i = refs.length - 1; i >= 0; i--) {
      const c = refs[i].deref();
      if (!c) { refs.splice(i, 1); continue; }
      const px = c.width * c.height; if (!px) continue;
      n++; if (c.isConnected) on += px; else off += px;
    }
    return { off: off, on: on, n: n };
  };
  const P = CanvasRenderingContext2D.prototype, di = P.drawImage, gid = P.getImageData, pid = P.putImageData;
  P.drawImage = function (img) {
    if (P2.on) {
      const a = arguments; let w, h;
      if (a.length >= 9) { w = a[7]; h = a[8]; } else if (a.length >= 5) { w = a[3]; h = a[4]; } else { w = img.width; h = img.height; }
      const m = this.getTransform(), cv = this.canvas;
      let px = Math.abs(w * Math.hypot(m.a, m.b) * h * Math.hypot(m.c, m.d));
      const cap = cv.width * cv.height; if (px > cap) px = cap;      // cannot touch more than the target holds
      C.di[cv.id === 'gears' ? 'gears' : cv.id === 'fx' ? 'fx' : cv.isConnected ? 'other' : 'off'] += px; C.diN++;
    }
    return di.apply(this, arguments);
  };
  P.getImageData = function (x, y, w, h) { if (P2.on) { C.gid++; C.gidPx += Math.abs(w * h); } return gid.apply(this, arguments); };
  P.putImageData = function () { if (P2.on) C.pid++; return pid.apply(this, arguments); };
  /* audio: every node made and every source started */
  const AC = window.AudioContext || window.webkitAudioContext, BP = window.BaseAudioContext && BaseAudioContext.prototype;
  if (AC && BP) {
    Object.getOwnPropertyNames(BP).filter(k => /^create[A-Z]/.test(k) && typeof BP[k] === 'function').forEach(k => { const f = BP[k]; BP[k] = function () { if (P2.on) C.audio++; return f.apply(this, arguments); }; });
    [window.AudioScheduledSourceNode, window.AudioBufferSourceNode].forEach(K => { if (!K || !Object.prototype.hasOwnProperty.call(K.prototype, 'start')) return; const f = K.prototype.start; K.prototype.start = function () { if (P2.on) C.audioStart++; return f.apply(this, arguments); }; });
    const W = function (o) { const c = o ? new AC(o) : new AC(); C.ctxs.push(c); return c; }; W.prototype = AC.prototype;
    window.AudioContext = W; if (window.webkitAudioContext) window.webkitAudioContext = W;
  }
  document.addEventListener('DOMContentLoaded', () => {
    const count = n => n.nodeType === 1 ? 1 + n.getElementsByTagName('*').length : 1;
    new MutationObserver(list => {
      if (!P2.on) return;
      for (const m of list) {
        if (m.type === 'childList') { for (const n of m.addedNodes) C.domAdd += count(n); for (const n of m.removedNodes) C.domRem += count(n); }
        else if (m.type === 'attributes') C.attr++; else C.text++;
      }
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, characterData: true });
  });
}

/* ------------------------------------------------------------------ in-page: the late save, settled */
function setupState(o) {
  const I = window.IDOL, s = I.S, B = I.BAL, BN = I.BN;
  B.WORKSHOP.forEach(w => { s.workshop[w.id] = w.max; });
  B.CREATURES.forEach(c => { s.creatures[c.id] = true; });
  for (let i = 0; i < 8; i++) { s.autoOwn.gears[i] = true; s.auto.gearOn[i] = true; }
  for (const k in s.autoOwn.globals) { s.autoOwn.globals[k] = true; s.auto.globalOn[k] = true; }
  ['gears', 'globals', 'temper', 'trains', 'parts', 'warp'].forEach(k => { if (s.auto[k]) s.auto[k].on = true; });
  s.counts.rewinds = 200; s.counts.overhauls = 40; s.counts.awakens = 2; s.pawl = true;
  s.golden.next = 1e9;                                   // the Golden Cog is a random visitor: kept out of the window
  s.settings.sound = true; s.settings.reducedMotion = false;
  s.dev.speed = 1;
  s.auto.overhaul.on = false; s.auto.rewind.on = false;
  s.journeys.active = null; s.dreams.active = null;
  /* retemper: no Vertebra earned this Awakening, so a Rewind keeps neither metal nor levels (the heaviest case) */
  if (o.state === 'retemper') s.tot.blueprintsAw = BN.ZERO;
  I.dirty(s);
  for (let k = 0; k < 20 * 30; k++) I.sim.step(s, 0.05);  // settle: 30 s of play, all gears back at Star-Iron
  I.dirty(s);
  const M = I.mods(s);
  if (o.tab && I.ui && I.ui.go) I.ui.go(o.tab);
  return { autoRewind: !!M.autoRewind, autoTemper: !!M.autoTemper, autoBulk: !!M.autoBulk, keepTemper: !!M.keepTemper, keepLvl: M.keepLvl, canRewind: I.layers.canRewind(s), built: s.built,
           autoEvery: I.layers.autoInterval ? I.layers.autoInterval(s) : null, gears: s.trains.main.map(g => g.lvl + 't' + g.temper + (g.star ? '*' + g.star : '')).join(' ') };
}

/* ------------------------------------------------------------------ in-page: the measured window */
function runWindow(o) {
  const I = window.IDOL, s = I.S, P2 = window.__p2, C = P2.c, S = I.render._S;
  return new Promise(resolve => {
    const fr = [], perFrame = [], ev = { buy: 0, temper: 0, gearUnlock: 0, toast: 0, reset: 0, heartRev: 0 };
    const seg = [];                                      // one record per Rewind: what happened until the next
    let cur = null, t0 = 0, nextManual = 0, done = false, qmin = S.q, peakOff = 0, peakAll = 0, peakN = 0, b0 = S.builds, sb0 = S.syncBuilds, lastB = S.builds;
    const st0 = JSON.parse(JSON.stringify(S.st || {}));
    const tot = () => C ? { canvases: C.canvases, allocPx: C.allocPx, domAdd: C.domAdd, domRem: C.domRem, attr: C.attr, text: C.text, audio: C.audio, audioStart: C.audioStart, gid: C.gid, diN: C.diN, di: C.di.gears + C.di.fx + C.di.off + C.di.other } : {};
    const snap = () => Object.assign({ builds: S.builds, syncBuilds: S.syncBuilds, tempers: s.counts.tempers, buys: ev.buy, unlocks: ev.gearUnlock, toasts: ev.toast }, tot());
    Object.keys(ev).forEach(k => I.on(k, () => { ev[k]++; }));
    I.on('reset', d => {
      if (!d || d.tier !== 'rewind') return;
      const t = performance.now();
      performance.mark('perf2:rewind');
      P2.rewinds.push(t - t0);
      if (cur) cur.end = snap();
      cur = { at: t - t0, start: snap(), end: null, frames: 0, maxFrame: 0 }; seg.push(cur);
      if (seg.length >= o.rewinds && o.mode === 'auto') s.auto.rewind.on = false;   // exactly o.rewinds of them
      if (window.__p2rewind) window.__p2rewind(seg.length);
    });
    let last = 0, c0 = null, prevDi = null;
    function f(t) {
      if (done) return;
      const nowP = performance.now();
      if (!t0) {
        t0 = nowP; P2.on = true; performance.mark('perf2:start'); c0 = snap();
        if (o.mode === 'idle') { /* no Rewind at all: the reference */ } else if (o.mode === 'auto') { s.time.rewind = o.every - o.lead; s.auto.rewind = { on: true, mode: 'time', value: o.every }; I.dirty(s); }
        else if (o.mode === 'manual') nextManual = o.lead * 1000;
        if (C) { P2.flushAlloc(); C.allocPx = 0; c0 = snap(); prevDi = Object.assign({}, C.di); }
      }
      if (last) { const d = t - last; fr.push(d); if (cur) { cur.frames++; if (d > cur.maxFrame) cur.maxFrame = d; } }
      last = t;
      if (S.q < qmin) qmin = S.q;
      if (C) {
        const alloc = P2.flushAlloc(), h = P2.held(), di = C.di;
        if (h.off > peakOff) peakOff = h.off; if (h.off + h.on > peakAll) { peakAll = h.off + h.on; peakN = h.n; }
        perFrame.push([di.gears - prevDi.gears, di.fx - prevDi.fx, di.off - prevDi.off + di.other - prevDi.other, alloc, S.builds - lastB]);
        prevDi = Object.assign({}, di); lastB = S.builds;
      }
      if (o.mode === 'manual' && nowP - t0 >= nextManual && seg.length < o.rewinds) { nextManual += o.every * 1000; I.act(s, { k: 'rewind' }); }
      /* the window closes when the last Rewind has had its full span (just before the next would fire), or at twice its nominal length */
      if (o.mode === 'idle' ? nowP - t0 >= o.window * 1000 : ((seg.length >= o.rewinds && nowP - t0 - cur.at >= o.every * 1000 - 150) || nowP - t0 >= o.window * 2000)) {
        if (o.mode === 'auto') s.auto.rewind.on = false;
        done = true; P2.on = false; performance.mark('perf2:end');
        if (cur) cur.end = snap();
        const e = snap(), delta = {}; for (const k in e) delta[k] = e[k] - c0[k];
        const bs = {}; for (const k in (S.st || {})) { const a = S.st[k], z = st0[k] || { n: 0, ms: 0 }; bs[k] = { n: a.n - z.n, ms: Math.round(a.ms - z.ms), max: +a.max.toFixed(1) }; }
        resolve({ frames: fr, perFrame: perFrame, seg: seg.map(x => { const d = { at: Math.round(x.at), frames: x.frames, maxFrame: Math.round(x.maxFrame) }; for (const k in x.end) d[k] = x.end[k] - x.start[k]; return d; }),
                  delta: delta, ev: ev, q: { start: o.q0, min: qmin, end: S.q }, peakOffPx: peakOff, peakAllPx: peakAll, peakCanvases: peakN, buildStats: bs, wallMs: nowP - t0,
                  fx: I.fx && I.fx.stats ? I.fx.stats() : null, long: P2.long.filter(l => l[0] >= t0).map(l => l[1]),
                  audio: C ? C.ctxs.map(c => c.state) : null,
                  gearsEnd: s.trains.main.map(g => g.lvl + 't' + g.temper + (g.star ? '*' + g.star : '')).join(' '), rewinds: P2.rewinds.slice() });
        return;
      }
      requestAnimationFrame(f);
    }
    requestAnimationFrame(f);
  });
}
/* elements whose computed style asks the compositor for an effect, and the animations running */
function effectCensus() {
  const out = { filter: 0, filterVisible: 0, backdrop: 0, backdropVisible: 0, willChange: 0, transformed: 0, animations: 0, nodes: 0, list: [] };
  const all = document.body.getElementsByTagName('*'); out.nodes = all.length;
  for (const el of all) {
    const cs = getComputedStyle(el), f = cs.filter && cs.filter !== 'none', b = (cs.backdropFilter && cs.backdropFilter !== 'none') || (cs.webkitBackdropFilter && cs.webkitBackdropFilter !== 'none');
    if (!f && !b && cs.willChange === 'auto' && cs.transform === 'none') continue;
    const r = el.getBoundingClientRect(), vis = r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && cs.visibility !== 'hidden' && !!(el.offsetParent || cs.position === 'fixed');
    if (f) { out.filter++; if (vis) { out.filterVisible++; if (out.list.length < 12) out.list.push((el.id ? '#' + el.id : '.' + String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className).split(' ')[0]) + ' ' + cs.filter.slice(0, 40) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); } }
    if (b) { out.backdrop++; if (vis) out.backdropVisible++; }
    if (cs.willChange !== 'auto') out.willChange++;
    if (cs.transform !== 'none' && vis) out.transformed++;
  }
  try { out.animations = document.getAnimations().filter(a => a.playState === 'running').length; } catch (e) { /* none */ }
  out.appTransform = getComputedStyle(document.getElementById('app')).transform !== 'none';
  return out;
}

/* ------------------------------------------------------------------ node: one pass */
async function onePass(chromium, kind) {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(kind + ' pass pageerror: ' + e.message));
  /* the game reports its own failures through console.error (every lane's errOnce, and a failed event handler); Chrome's
     note that a vibration was blocked is not one of them */
  p.on('console', m => { if (m.type() === 'error' && !/navigator\.vibrate/.test(m.text())) errs.push(kind + ' pass console.error: ' + m.text().slice(0, 300)); });
  const cdp = await c.newCDPSession(p);
  await p.addInitScript(initCommon, { save: JSON.stringify(require('./perf2-state.js')), seed: SEED });
  if (kind === 'counts') await p.addInitScript(initCounts);
  await p.goto('file://' + path.resolve(FILE));
  await p.waitForTimeout(700);
  /* a real tap, so the AudioContext is running as it is on the phone */
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 206, y: 70 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  if (PINQ != null) await p.evaluate(Q => { const S = IDOL.render._S; Object.defineProperty(S, 'q', { get: () => Q, set: () => { }, configurable: true }); IDOL.render.resize(); }, PINQ);
  const setup = await p.evaluate(setupState, { state: STATE, tab: TABS[TAB] || TAB });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THR });
  await p.waitForTimeout(4000);                          // sprites for the settled state get built; fx from the tap is over
  const layers = [], census = [];
  let layerNow = null, pending = [];
  if (kind === 'counts') {
    cdp.on('LayerTree.layerTreeDidChange', e => { if (e.layers) layerNow = e.layers; });
    await cdp.send('LayerTree.enable');
    const sample = async tag => {
      const L = layerNow || [], draws = L.filter(l => l.drawsContent);
      layers.push({ tag: tag, n: L.length, drawing: draws.length, mpx: round(draws.reduce((a, l) => a + l.width * l.height, 0) * 9 / 1e6, 2) });
      try { const e = await p.evaluate(effectCensus); e.tag = tag; census.push(e); } catch (e) { /* page gone */ }
    };
    await p.waitForTimeout(300); await sample('idle');
    await p.exposeFunction('__p2rewind', n => { if (n > 3) return; [300, 900].forEach(ms => pending.push(new Promise(r => setTimeout(() => sample('rewind' + n + '+' + ms).then(r), ms)))); });
  }
  let trace = null;
  if (kind === 'timing') {
    const cats = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'blink.user_timing', 'v8', 'blink', 'cc', 'viz', 'toplevel'];
    if (opt.profile) cats.push('disabled-by-default-v8.cpu_profiler');
    await b.startTracing(p, { categories: cats });
  }
  const q0 = await p.evaluate(() => IDOL.render._S.q);
  const r = await p.evaluate(runWindow, { mode: MODE, every: EVERY, lead: LEAD, window: WINDOW, rewinds: REWINDS, q0: q0 });
  if (kind === 'timing') {
    const buf = await b.stopTracing();
    trace = JSON.parse(buf.toString('utf8'));
    if (opt.trace) fs.writeFileSync(opt.trace, buf);
  }
  await Promise.all(pending);
  await b.close();
  return { setup: setup, r: r, errs: errs, trace: trace, layers: layers, census: census };
}

/* ------------------------------------------------------------------ node: trace analysis */
const CAT = [
  ['gc', /^(MajorGC|MinorGC|V8\.GC|BlinkGC|ThreadState::|V8\.GC_)/],
  ['style', /^(UpdateLayoutTree|RecalculateStyles|ParseAuthorStyleSheet|Document::updateStyle|Document::recalcStyle|ScheduleStyleRecalculation|InvalidateLayout)/],
  ['layout', /^(Layout|LocalFrameView::layout|LocalFrameView::performLayout|IntersectionObserverController|HitTest)/],
  ['paint', /^(Paint|PrePaint|PaintImage|LocalFrameView::RunPaintLifecyclePhase|LocalFrameView::RunPrePaintLifecyclePhase|PaintArtifactCompositor|PaintController)/],
  ['composite', /^(UpdateLayerTree|Layerize|UpdateLayer|Commit|CompositeLayers|LayerTreeHost|ProxyMain::BeginMainFrame::commit|LocalFrameView::RunCompositingLifecyclePhase|LayerTreeImpl|SetLayerTreeId|Layer::PushPropertiesTo|ProxyImpl|Scheduler::|ThreadProxy)/],
  ['canvas', /(Canvas|GetImageData|getImageData|ImageBitmap|RasterBuffer|Skia|GrContext|ReadPixels|StaticBitmapImage|UnacceleratedStaticBitmapImage|DrawImage|PaintOpBuffer|PlaybackOnCanvas|FlushRecording)/],
  ['raster', /^(RasterTask|Rasterize|ImageDecodeTask|Decode Image|GPUTask|TileManager|RasterizerTaskImpl|PlaybackToMemory|GpuRasterization|OneCopyRasterBuffer|ZeroCopy|BitmapRasterBuffer)/],
  ['scripting', /^(FunctionCall|EvaluateScript|FireAnimationFrame|PageAnimator::serviceScriptedAnimations|TimerFire|EventDispatch|RunMicrotasks|v8\.|V8\.|XHR|FireIdleCallback|PageAnimator::serviceScriptedAnimations|Blink\.UserTiming)/]
];
function catOf(name) { for (const [c, re] of CAT) if (re.test(name)) return c; return null; }
function analyseTrace(trace, verbose) {
  const ev = trace.traceEvents || trace, names = {}, procs = {};
  for (const e of ev) if (e.ph === 'M') { if (e.name === 'thread_name') names[e.pid + ':' + e.tid] = e.args.name; if (e.name === 'process_name') procs[e.pid] = e.args.name; }
  let t0 = null, t1 = null, mainKey = null; const marks = [];
  for (const e of ev) if (e.cat && e.cat.indexOf('blink.user_timing') >= 0) {
    if (e.name === 'perf2:start') { t0 = e.ts; mainKey = e.pid + ':' + e.tid; } else if (e.name === 'perf2:end') t1 = e.ts; else if (e.name === 'perf2:rewind') marks.push(e.ts);
  }
  if (t0 == null || t1 == null) return { error: 'trace has no perf2 marks' };
  const mainPid = +mainKey.split(':')[0];
  const by = {};
  for (const e of ev) { if (e.ph !== 'X' || e.dur == null) continue; if (e.ts + e.dur < t0 || e.ts > t1) continue; (by[e.pid + ':' + e.tid] || (by[e.pid + ':' + e.tid] = [])).push(e); }
  /* self time per event (clipped to the window), with the nearest classified ancestor's category when it has none */
  function walk(list, visit) {
    list.sort((a, b) => a.ts - b.ts || b.dur - a.dur);
    const st = [];
    for (const e of list) {
      while (st.length && st[st.length - 1].end <= e.ts) st.pop();
      const s0 = Math.max(e.ts, t0), e0 = Math.min(e.ts + e.dur, t1), d = Math.max(0, e0 - s0), par = st[st.length - 1];
      const cpuD = e.tdur != null && e.dur > 0 ? e.tdur * d / e.dur : 0;
      const own = catOf(e.name), node = { e: e, end: e.ts + e.dur, self: d, cpu: cpuD, cat: own || (par ? par.cat : null), depth: st.length, s0: s0, e0: e0 };
      if (par) { par.self -= d; par.cpu -= cpuD; }
      node.par = par; st.push(node); visit(node);
    }
  }
  const main = { scripting: 0, style: 0, layout: 0, paint: 0, composite: 0, canvas: 0, raster: 0, gc: 0, other: 0 }, mainNames = {}, nodes = [];
  const cpu = { scripting: 0, style: 0, layout: 0, paint: 0, composite: 0, canvas: 0, raster: 0, gc: 0, other: 0 }; let cpuTot = 0;
  let mainBusy = 0, longTotal = 0, longBlock = 0, longN = 0; const tasks = [];
  walk(by[mainKey] || [], n => { nodes.push(n); if (n.depth === 0) { mainBusy += n.self; tasks.push(n); } });
  for (const n of nodes) { const s = Math.max(0, n.self), c = Math.max(0, n.cpu); main[n.cat || 'other'] += s; cpu[n.cat || 'other'] += c; cpuTot += c; mainNames[n.e.name] = (mainNames[n.e.name] || 0) + s; }
  for (const n of tasks) { const d = n.e0 - n.s0; if (d > 50000) { longN++; longTotal += d; longBlock += d - 50000; } }
  /* other threads: busy time (top-level events), grouped */
  const groups = {}, groupNames = {};
  for (const k in by) {
    if (k === mainKey) continue;
    const pid = +k.split(':')[0], nm = names[k] || '?', proc = procs[pid] || '?';
    let g = null;
    if (pid === mainPid) g = /CompositorTileWorker/.test(nm) ? 'rasterWorkers' : /^Compositor$/.test(nm) ? 'compositorThread' : /ThreadPool/.test(nm) ? 'rendererPool' : /Audio|Media/.test(nm) ? 'audioThread' : null;
    else if (/GPU/i.test(proc)) g = /VizCompositor/.test(nm) ? 'vizCompositor' : /CrGpuMain/.test(nm) ? 'gpuMain' : 'gpuOther';
    if (!g) continue;
    let busy = 0; const loc = [];
    walk(by[k], n => { loc.push(n); if (n.depth === 0) busy += n.self; });
    groups[g] = (groups[g] || 0) + busy;
    const gn = groupNames[g] || (groupNames[g] = {});
    for (const n of loc) gn[n.e.name] = (gn[n.e.name] || 0) + Math.max(0, n.self);
  }
  /* frames as the main thread ran them */
  const raf = (by[mainKey] || []).filter(e => e.name === 'PageAnimator::serviceScriptedAnimations').map(e => e.ts).sort((a, b) => a - b);
  const frames = [];
  for (let i = 0; i + 1 < raf.length; i++) frames.push({ s: raf[i], e: raf[i + 1], d: (raf[i + 1] - raf[i]) / 1000 });
  function makeup(fs2) {
    const m = {}, nm = {}; let tot = 0;
    for (const f of fs2) tot += f.d;
    for (const n of nodes) {
      /* self time of n inside the frames: its own span minus its children's, both clipped */
      for (const f of fs2) { const a = Math.max(n.s0, f.s), z = Math.min(n.e0, f.e); if (z > a) { n._in = (n._in || 0) + (z - a); } }
    }
    for (const n of nodes) if (n._in && n.par) n.par._kids = (n.par._kids || 0) + n._in;
    for (const n of nodes) { if (!n._in) continue; const s = Math.max(0, n._in - (n._kids || 0)); const c = n.cat || 'other'; m[c] = (m[c] || 0) + s; nm[n.e.name] = (nm[n.e.name] || 0) + s; }
    for (const n of nodes) { delete n._in; delete n._kids; }
    const o = { frames: fs2.length, ms: Math.round(tot) }; let acc = 0;
    for (const k in m) { o[k] = Math.round(m[k] / 1000); acc += m[k] / 1000; }
    o.idle = Math.max(0, Math.round(tot - acc));
    o.top = Object.entries(nm).sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x[0] + ' ' + Math.round(x[1] / 1000));
    return o;
  }
  const sorted = frames.slice().sort((a, b) => b.d - a.d);
  const out = { windowMs: Math.round((t1 - t0) / 1000), mainBusyMs: Math.round(mainBusy / 1000), main: {}, longTasks: { n: longN, totalMs: Math.round(longTotal / 1000), blockingMs: Math.round(longBlock / 1000) }, threads: {}, rafFrames: frames.length };
  for (const k in main) out.main[k] = Math.round(main[k] / 1000);
  /* the same split in thread CPU time: what the work costs unthrottled, whatever else the machine is doing */
  out.mainCpu = { total: Math.round(cpuTot / 1000) }; for (const k in cpu) out.mainCpu[k] = Math.round(cpu[k] / 1000);
  for (const k in groups) out.threads[k] = Math.round(groups[k] / 1000);
  out.activations = ev.filter(e => e.name === 'ActivateLayerTree' && e.pid === mainPid && e.ts >= t0 && e.ts <= t1).length;   // compositor frames with new content
  out.worst10 = makeup(sorted.slice(0, 10));
  out.over50 = makeup(frames.filter(f => f.d > 50));
  out.mainTop = Object.entries(mainNames).sort((a, b) => b[1] - a[1]).slice(0, 14).map(x => x[0] + ' ' + Math.round(x[1] / 1000));
  out.threadTop = {}; for (const g in groupNames) out.threadTop[g] = Object.entries(groupNames[g]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(x => x[0] + ' ' + Math.round(x[1] / 1000));
  /* V8 samples (with --profile): which functions the worst frames spent their time in */
  if (opt.profile) out.js = jsProfile(ev, mainKey, t0, t1, sorted.slice(0, 10), frames.filter(f => f.d > 50), marks);
  return out;
}
function jsProfile(ev, mainKey, t0, t1, worst, over50, marks) {
  const nodes = {}, samples = []; let start = null;
  const chunks = ev.filter(e => (e.name === 'Profile' || e.name === 'ProfileChunk') && e.pid === +mainKey.split(':')[0]).sort((a, b) => a.ts - b.ts);
  const byId = {};
  for (const e of chunks) { (byId[e.id] || (byId[e.id] = [])).push(e); }
  /* the main thread's profile is the one with most samples */
  let best = null, bestN = -1;
  for (const id in byId) { let n = 0; for (const e of byId[id]) { const cp = e.args.data.cpuProfile; if (cp && cp.samples) n += cp.samples.length; } if (n > bestN) { bestN = n; best = id; } }
  if (!best) return { error: 'no samples' };
  let t = 0;
  for (const e of byId[best]) {
    const d = e.args.data;
    if (e.name === 'Profile') { start = d.startTime; t = start; continue; }
    const cp = d.cpuProfile || {};
    (cp.nodes || []).forEach(n => { nodes[n.id] = n; });
    const sm = cp.samples || [], td = d.timeDeltas || [];
    for (let i = 0; i < sm.length; i++) { t += td[i] || 0; samples.push([t, sm[i]]); }
  }
  const nameOf = n => { const cf = n.callFrame; return cf.functionName || (cf.codeType === 'other' ? '(' + (cf.url || 'native') + ')' : '(anonymous)'); };
  function attribute(spans) {
    const self = {}, incl = {}; let tot = 0, si = 0;
    const sp = spans.slice().sort((a, b) => a.s - b.s);
    for (let i = 0; i + 1 < samples.length; i++) {
      const ts = samples[i][0], d = samples[i + 1][0] - ts;
      while (si < sp.length && sp[si].e <= ts) si++;
      if (si >= sp.length) break;
      if (ts < sp[si].s) continue;
      let n = nodes[samples[i][1]]; if (!n) continue;
      const nm = nameOf(n); self[nm] = (self[nm] || 0) + d; tot += d;
      const seen = new Set();
      while (n) { const k = nameOf(n); if (!seen.has(k)) { seen.add(k); incl[k] = (incl[k] || 0) + d; } n = nodes[n.parent]; }
    }
    const top = o => Object.entries(o).filter(x => x[0] !== '(root)' && x[0] !== '(program)' && x[0] !== '(idle)').sort((a, b) => b[1] - a[1]).slice(0, 22).map(x => x[0] + ' ' + Math.round(x[1] / 1000));
    return { sampledMs: Math.round(tot / 1000), idleMs: Math.round(((self['(idle)'] || 0)) / 1000), programMs: Math.round((self['(program)'] || 0) / 1000), gcMs: Math.round((self['(garbage collector)'] || 0) / 1000), self: top(self), incl: top(incl) };
  }
  return { samples: samples.length, window: attribute([{ s: t0, e: t1 }]), worst10: attribute(worst), over50: attribute(over50), first300msAfterRewind: attribute(marks.map(m => ({ s: m, e: m + 300000 }))) };
}

function frameStats(d) {
  if (!d.length) return { frames: 0 };
  const s = d.slice().sort((a, b) => a - b), cum = [0]; for (const x of d) cum.push(cum[cum.length - 1] + x);
  /* fewest frames that start inside any one-second span of the window */
  let worst = Infinity, at = 0, j = 0;
  for (let i = 0; i < cum.length; i++) {
    if (cum[cum.length - 1] - cum[i] < 1000) break;
    if (j < i) j = i;
    while (j + 1 < cum.length && cum[j + 1] - cum[i] <= 1000) j++;
    const n = j - i; if (n < worst) { worst = n; at = cum[i]; }
  }
  return { frames: d.length + 1, p50: round(s[s.length >> 1]), p95: round(s[Math.floor(s.length * 0.95)]), p99: round(s[Math.floor(s.length * 0.99)]), max: round(s[s.length - 1]),
           over33: d.filter(x => x > 33.5).length, over50: d.filter(x => x > 50).length, over100: d.filter(x => x > 100).length, over250: d.filter(x => x > 250).length,
           worstSecFrames: worst === Infinity ? null : worst, worstSecAtMs: Math.round(at), lostMs: Math.round(d.reduce((a, x) => a + Math.max(0, x - 17), 0)) };
}
function med(a) { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; }

(async () => {
  const { chromium } = loadPW();
  const out = { bench: 'perf2', file: FILE, throttle: THR, state: STATE, mode: MODE, every: EVERY, tab: TAB, pinq: PINQ, windowS: WINDOW, load: +os.loadavg()[0].toFixed(1) };
  const errs = []; let fail = null;
  if (PASS === 'both' || PASS === 'timing') {
    const t = await onePass(chromium, 'timing'); errs.push.apply(errs, t.errs);
    out.setup = t.setup; out.rewinds = t.r.rewinds.length; out.rewindAtMs = t.r.rewinds.map(Math.round); out.tempers = t.r.delta.tempers; out.gearsEnd = t.r.gearsEnd;
    out.q = t.r.q; out.fxQuality = t.r.fx && t.r.fx.quality;
    out.frame = frameStats(t.r.frames);
    out.longTaskObserver = { n: t.r.long.length, totalMs: Math.round(t.r.long.reduce((a, x) => a + x, 0)) };
    out.perRewindMaxFrame = t.r.seg.map(s => s.maxFrame);
    out.trace = analyseTrace(t.trace, !!opt.verbose);
    out.builds = { sprites: t.r.delta.builds, sync: t.r.delta.syncBuilds, stats: t.r.buildStats };
    if (MODE !== 'idle' && t.r.rewinds.length < Math.min(5, REWINDS)) fail = 'only ' + t.r.rewinds.length + ' Rewinds in the window';
    if (STATE === 'retemper' && t.r.seg.some(s => s.tempers !== undefined && s.tempers < 32)) fail = 'a Rewind was not followed by the re-Temper walk';
  }
  if (PASS === 'both' || PASS === 'counts') {
    const c = await onePass(chromium, 'counts'); errs.push.apply(errs, c.errs);
    const r = c.r, pf = r.perFrame, seg = r.seg.filter(s => s.builds !== undefined);
    if (!out.setup) { out.setup = c.setup; out.rewinds = r.rewinds.length; }
    const full = seg.length ? seg : [{}];
    const per = k => { const a = full.map(s => s[k]); return { med: med(a), min: Math.min.apply(null, a), max: Math.max.apply(null, a) }; };
    let wf = [0, 0, 0], wsum = 0, walloc = 0, wbuild = 0;
    for (const f of pf) { const s = f[0] + f[1] + f[2]; if (s > wsum) { wsum = s; wf = f; } if (f[3] > walloc) walloc = f[3]; if (f[4] > wbuild) wbuild = f[4]; }
    const sum = i => pf.reduce((a, f) => a + f[i], 0);
    out.counts = {
      rewinds: r.rewinds.length, frames: pf.length, tempers: r.delta.tempers, buys: r.ev.buy, gearUnlocks: r.ev.gearUnlock, toasts: r.ev.toast,
      canvasesCreated: r.delta.canvases, canvasMPAllocated: round(r.delta.allocPx / 1e6, 2), spriteBuilds: r.delta.builds, syncBuilds: r.delta.syncBuilds,
      spritesNeverDrawn: (r.buildStats.wasted || { n: 0 }).n,   // built, then evicted without ever being on screen
      peakOffscreenMP: round(r.peakOffPx / 1e6, 2), peakAllCanvasMP: round(r.peakAllPx / 1e6, 2), peakCanvases: r.peakCanvases,
      drawImageCalls: r.delta.diN, drawImageMPTotal: round(r.delta.di / 1e6, 0),
      drawImageMPPerFrame: { gears: round(sum(0) / pf.length / 1e6, 2), fx: round(sum(1) / pf.length / 1e6, 2), offscreen: round(sum(2) / pf.length / 1e6, 2) },
      worstFrameDrawImageMP: { total: round(wsum / 1e6, 2), gears: round(wf[0] / 1e6, 2), fx: round(wf[1] / 1e6, 2), offscreen: round(wf[2] / 1e6, 2) },
      worstFrameAllocMP: round(walloc / 1e6, 2), worstFrameBuilds: wbuild,
      getImageDataCalls: r.delta.gid, domAdded: r.delta.domAdd, domRemoved: r.delta.domRem, attrWrites: r.delta.attr, textWrites: r.delta.text,
      audioNodes: r.delta.audio, audioStarts: r.delta.audioStart, audioState: r.audio,
      perRewind: { canvases: per('canvases'), allocMP: (() => { const x = per('allocPx'); return { med: round(x.med / 1e6, 2), min: round(x.min / 1e6, 2), max: round(x.max / 1e6, 2) }; })(), builds: per('builds'), tempers: per('tempers'), buys: per('buys'),
                   domAdded: per('domAdd'), domRemoved: per('domRem'), attrWrites: per('attr'), audioNodes: per('audio'), drawImageMP: (() => { const x = per('di'); return { med: round(x.med / 1e6, 0), min: round(x.min / 1e6, 0), max: round(x.max / 1e6, 0) }; })() },
      buildStats: r.buildStats, q: r.q, fxQuality: r.fx && r.fx.quality
    };
    const cin = c.layers.filter(l => l.tag !== 'idle'), idle = c.layers.find(l => l.tag === 'idle'), cz = c.census.filter(l => l.tag !== 'idle'), iz = c.census.find(l => l.tag === 'idle');
    const mx = (a, k) => a.length ? Math.max.apply(null, a.map(x => x[k])) : null;
    out.cinematic = { layersIdle: idle ? idle.n : null, layersMax: mx(cin, 'n'), drawingLayersIdle: idle ? idle.drawing : null, drawingLayersMax: mx(cin, 'drawing'), layerMPIdle: idle ? idle.mpx : null, layerMPMax: mx(cin, 'mpx'),
                      filterEls: mx(cz, 'filter'), filterElsVisible: mx(cz, 'filterVisible'), filterElsIdle: iz ? iz.filterVisible : null, backdropEls: mx(cz, 'backdrop'), backdropElsVisible: mx(cz, 'backdropVisible'),
                      willChangeEls: mx(cz, 'willChange'), transformedVisible: mx(cz, 'transformed'), cssAnimations: mx(cz, 'animations'), cssAnimationsIdle: iz ? iz.animations : null, appTransformed: cz.some(x => x.appTransform), domNodes: mx(cz, 'nodes'), samples: cin.length,
                      visibleFilters: (cz.sort((a, b) => b.filterVisible - a.filterVisible)[0] || {}).list };
    if (MODE !== 'idle' && r.rewinds.length < Math.min(5, REWINDS)) fail = fail || ('only ' + r.rewinds.length + ' Rewinds in the counting window');
  }
  out.errors = errs.slice(0, 5);
  if (errs.length) fail = 'page error: ' + errs[0];
  if (fail) out.fail = fail;
  if (opt.verbose) console.error(JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(JSON.stringify({ bench: 'perf2', fail: 'bench crashed: ' + (e && e.message) })); process.exit(1); });
