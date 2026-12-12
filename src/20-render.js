/* idol — 20-render: the gear canvas. The hero visual of the game.
   Sprites are pre-rendered per (train, gear, metal, pixel radius) as a rotating albedo layer plus an edge
   mask; the key light (fixed in screen space) is composited over the rotating sprite every frame, so the
   specular sweep and rim glints stay put while the metal turns beneath them.            CONTRACT §8. */
(function (I) {
  'use strict';

  var BAL = I.BAL || { GEARS: [], TRAINS: {}, PARTS: [], METALS: [], STEP: 0.05 };
  var TAU = Math.PI * 2, PI = Math.PI;

  /* ------------------------------------------------------------------ utils */
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function frac(x) { return x - Math.floor(x); }
  function wrapHalf(x) { return x - Math.floor(x + 0.5); }
  function hex(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgba(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')'; }
  function mix(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mk(w, h, site) {
    var c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
    if (S.mk) { S.mk[site || 'other'] = (S.mk[site || 'other'] || 0) + 1; S.mkN++; S.mkPx += c.width * c.height; }   // canvases created, by site (profiling tools)
    return c;
  }
  function kill(c) { if (c) { c.width = 0; c.height = 0; } }
  function bnLog(v) {
    if (v == null) return -Infinity;
    if (typeof v === 'number') return v > 0 ? Math.log10(v) : -Infinity;
    if (typeof v.log10 === 'function') { var l = v.log10(); return (l === l) ? l : -Infinity; }
    if (typeof v.m === 'number') return v.m > 0 ? Math.log10(v.m) + v.e : -Infinity;
    return -Infinity;
  }
  function numOf(v) {
    if (v == null) return 0;
    if (typeof v === 'number') return v;
    if (typeof v.toNumber === 'function') return v.toNumber();
    if (typeof v.m === 'number') return v.m * Math.pow(10, v.e);
    return 0;
  }
  function chaikin(p, it) {
    for (var k = 0; k < it; k++) {
      var q = [];
      for (var i = 0; i < p.length; i++) {
        var a = p[i], b = p[(i + 1) % p.length];
        q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      p = q;
    }
    return p;
  }

  /* ------------------------------------------------------------------ palettes */
  var PAL = {};
  function defPal(id, o) {
    var p = { id: id, kind: o.kind || 'metal' };
    ['hi', 'mid', 'lo', 'deep', 'rim', 'spec', 'key'].forEach(function (k) { p[k] = hex(o[k]); });
    p.lobe = o.lobe == null ? 0.6 : o.lobe;        // strength of the brushed-metal specular lobes
    p.edge = o.edge == null ? 0.9 : o.edge;        // strength of the lit rim
    p.tex = o.tex == null ? 1 : o.tex;             // brushed texture contrast
    p.jewel = o.jewel || 'ruby';
    p.glow = hex(o.glow || '#f4d27a');
    PAL[id] = p;
  }
  defPal('brass',     { hi: '#f8e08f', mid: '#d9a441', lo: '#9a6620', deep: '#4a2e0a', rim: '#fff0b8', spec: '#fff3c4', key: '#ffe2a0', jewel: 'ruby' });
  defPal('steel',     { hi: '#f1f6fb', mid: '#aab6c3', lo: '#68768a', deep: '#222a35', rim: '#eaf3ff', spec: '#d9eaff', key: '#dbe8ff', jewel: 'sapphire', lobe: 0.7, tex: 1.15, glow: '#bcd8ff' });
  defPal('cobalt',    { hi: '#79a8ff', mid: '#2f5cc4', lo: '#1a3584', deep: '#071030', rim: '#a8e3ff', spec: '#a6f2ff', key: '#9fdcff', jewel: 'aqua', lobe: 0.7, glow: '#7fe0ff' });
  defPal('titanium',  { hi: '#c9b9e6', mid: '#836cad', lo: '#4c3f74', deep: '#181129', rim: '#e0d3ff', spec: '#efe6ff', key: '#e4d6ff', jewel: 'amethyst', kind: 'irid', lobe: 0.5, glow: '#c9a8ff' });
  defPal('stariron',  { hi: '#323a58', mid: '#171c30', lo: '#0c0f1b', deep: '#030409', rim: '#ffeeb0', spec: '#fff1c8', key: '#ffe9b0', jewel: 'diamond', kind: 'star', lobe: 0.34, edge: 1.0, tex: 0.7, glow: '#ffe9a0' });
  defPal('rose',      { hi: '#fbc9b0', mid: '#dd8e74', lo: '#a24f43', deep: '#4a1d1b', rim: '#ffe0cc', spec: '#ffe6d6', key: '#ffd2b8', jewel: 'ruby', glow: '#ff9c86' });
  defPal('copper',    { hi: '#f6bb8c', mid: '#c8733a', lo: '#7c3f1e', deep: '#341709', rim: '#ffe2c4', spec: '#fff0e0', key: '#ffd9b8', jewel: 'steam', lobe: 0.7, glow: '#f0e6da' });
  defPal('bronze',    { hi: '#e0b878', mid: '#a97b3a', lo: '#6a4a1c', deep: '#2f1f09', rim: '#f6d9a0', spec: '#ffe9bd', key: '#ffd89a', jewel: 'ruby' });
  defPal('silvergold', { hi: '#fffae0', mid: '#ecdcaa', lo: '#b6a068', deep: '#5a4b28', rim: '#ffffff', spec: '#ffffff', key: '#fff3cf', jewel: 'diamond', lobe: 0.75, edge: 1.0, glow: '#fff3c4' });
  defPal('dim',       { hi: '#5a4a38', mid: '#3c3226', lo: '#261e16', deep: '#120e0a', rim: '#8f7a58', spec: '#b79d70', key: '#a68c60', lobe: 0.2, edge: 0.4, tex: 0.6 });
  var MAIN_PAL = ['brass', 'steel', 'cobalt', 'titanium', 'stariron'];
  var PART_PAL = { heart: 'rose', lungs: 'copper', larm: 'steel', rarm: 'steel', legs: 'bronze', head: 'silvergold' };

  var JEWELS = {
    ruby: ['#ff6a6a', '#c1272d', '#6a0d17'], sapphire: ['#9cc6ff', '#2f6fd6', '#0e2a66'], aqua: ['#b8fff4', '#2fc4b4', '#0b5a58'],
    amethyst: ['#e6c8ff', '#9b5fd6', '#41206e'], diamond: ['#ffffff', '#cfe6ff', '#7f93b8'], steam: ['#ffffff', '#e8eef2', '#9aa7b0']
  };

  /* ------------------------------------------------------------------ module state */
  var S = {
    canvas: null, ctx: null, W: 0, H: 0, dpr: 1,
    bg: null, layouts: {}, gs: {}, cache: {}, cachePx: 0,
    scratch: null, scratchE: null, scratchB: null,
    light: {}, edgeL: {}, streak: {}, jewel: {}, pip: {}, shadow: {}, ghost: {},
    stars: null, starPat: null, bloom: null, dot: null,
    motes: null, kick: 0, owMax: 0, lastNow: 0, ro: null, frame: 0, ready: false,
    tol: 0.05, dirs: {}, q: 1, avg: 0, lastGov: 0, tb: 0, lines: null, map: { a: 9, b: 0.6 }
  };
  S.builds = 0; S.syncBuilds = 0; S.eid = 0; S.gcList = []; S.gcPx = 0; S.pool = {}; S.poolPx = 0; S.jobs = []; S.jobKeys = {}; S.jobPx = 0; S.shown = {};
  S.flushG = null; S.st = {}; S.mk = {}; S.mkN = 0; S.mkPx = 0;
  S.edges = {}; S.edgePx = 0; S.budget = 0; S.poolMax = 0; S.peakPx = 0;
  S.blurs = 0; S.blurDrops = 0; S.forced = 0; S.forcedF = -1; S.cancels = 0; S.evicts = 0; S.reads = 0; S.flushes = 0; S.perf0 = null;
  /* Sprite memory. Everything this module keeps beyond the backdrop and the scratch canvases is counted (heldPx) and
     held under one budget, sized from the main train on stage: SETS times the pixels of one canvas per gear ("a set":
     1.41 megapixels for the eight gears at 412 CSS px wide and DPR 3). Twelve sets hold the five metals' bases (5), the
     shared edge masks (1), two metals' motion blurs (2: the one a reset starts from and the one it ends on), the
     per-gear light caches (3) and one set of pooled buffers, so a reset that walks every metal finds them all built.
     That is 16.9 MP (68 MB at 4 bytes a pixel), capped at CACHE_MAX = 18 MP (72 MB); the old fixed 9 MP was overrun in
     practice (16.6 MP held was measured during a Temper cascade) because builds in progress could not be evicted.
     Never below CACHE_MIN, and a device reporting 2 GB of memory or less keeps the old 9 MP figure. */
  var CACHE_MIN = 9e6, CACHE_MAX = 18e6, SETS = 12;
  function budget() { return S.budget || CACHE_MIN; }

  /* ------------------------------------------------------------------ gear geometry */
  var ADDEN = 0.82, DEDEN = 1.08;   // addendum / dedendum in modules
  function toothPoints(N, R) {
    var mm = 2 * R / N, Ra = R + ADDEN * mm, Rr = R - DEDEN * mm;
    var ap = 20 * PI / 180, Rb = R * Math.cos(ap);
    var invp = Math.tan(ap) - ap;
    function ht(r) {
      if (r < Rb) r = Rb;
      var a = Math.acos(Math.min(1, Rb / r));
      return PI / (2 * N) * 1.1 + invp - (Math.tan(a) - a);
    }
    var pts = [], step = TAU / N, nf = 8, k, j;
    function add(r, a) { pts.push(Math.cos(a) * r, Math.sin(a) * r); }
    for (k = 0; k < N; k++) {
      var tc = k * step;
      for (j = 0; j <= nf; j++) { var r = Rr + (Ra - Rr) * (j / nf); add(r, tc - ht(r)); }
      var ta = ht(Ra);
      for (j = 1; j <= 3; j++) add(Ra - (j === 2 ? 0 : 0.09 * mm), tc - ta + 2 * ta * (j / 4));
      for (j = nf; j >= 0; j--) { var r2 = Rr + (Ra - Rr) * (j / nf); add(r2, tc + ht(r2)); }
      var hr = ht(Rr);
      for (j = 1; j <= 3; j++) add(Rr, tc + hr + (step - 2 * hr) * (j / 4));
    }
    return pts;
  }

  /* window (cut-out) polygons in R units; each gear index has its own pattern */
  function pol(r, a) { return [Math.cos(a) * r, Math.sin(a) * r]; }
  function sectorPoly(r1, r2, a0, a1, sw) {
    var p = [], m = 7, k;
    for (k = 0; k <= m; k++) p.push(pol(r1, a0 + (a1 - a0) * k / m));
    for (k = 1; k < 6; k++) { var u = k / 6; p.push(pol(lerp(r1, r2, u), a1 + sw * u)); }
    for (k = 0; k <= m; k++) p.push(pol(r2, a1 + sw - (a1 - a0) * k / m));
    for (k = 5; k >= 1; k--) { var u2 = k / 6; p.push(pol(lerp(r1, r2, u2), a0 + sw * u2)); }
    return chaikin(p, 2);
  }
  function circlePoly(cx, cy, r, n) { var p = [], k; for (k = 0; k < n; k++) p.push([cx + Math.cos(TAU * k / n) * r, cy + Math.sin(TAU * k / n) * r]); return p; }
  function rotPoly(poly, a) { var c = Math.cos(a), s = Math.sin(a); return poly.map(function (q) { return [q[0] * c - q[1] * s, q[0] * s + q[1] * c]; }); }
  function windowPolys(style, ri, ro) {
    var out = [], k, n, a, gap, rm = (ri + ro) / 2;
    switch (style) {
      case 0: // Heart: five round lights and five small ones between
        for (k = 0; k < 5; k++) { a = TAU * k / 5; out.push(circlePoly(Math.cos(a) * 0.585, Math.sin(a) * 0.585, 0.135, 22)); }
        for (k = 0; k < 5; k++) { a = TAU * (k + 0.5) / 5; out.push(circlePoly(Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.05, 14)); }
        break;
      case 1: n = 4; gap = 0.2; for (k = 0; k < n; k++) out.push(sectorPoly(ri, ro, TAU * k / n + gap, TAU * (k + 1) / n - gap, 0)); break;
      case 2: n = 6; gap = 0.13; for (k = 0; k < n; k++) out.push(sectorPoly(ri, ro, TAU * k / n + gap, TAU * (k + 1) / n - gap, 0.62)); break;
      case 3: n = 3; gap = 0.26; for (k = 0; k < n; k++) out.push(sectorPoly(ri + 0.02, ro, TAU * k / n + gap, TAU * (k + 1) / n - gap, 0.2)); break;
      case 4:
        for (k = 0; k < 8; k++) { a = TAU * k / 8; out.push(circlePoly(Math.cos(a) * (ro - 0.08), Math.sin(a) * (ro - 0.08), 0.09, 16)); }
        for (k = 0; k < 8; k++) { a = TAU * (k + 0.5) / 8; out.push(circlePoly(Math.cos(a) * (ri + 0.1), Math.sin(a) * (ri + 0.1), 0.055, 12)); }
        break;
      case 5:
        for (k = 0; k < 5; k++) {
          var tear = [[ri + 0.02, 0], [ri + 0.09, 0.115], [rm + 0.02, 0.15], [ro - 0.1, 0.1], [ro, 0], [ro - 0.1, -0.1], [rm + 0.02, -0.15], [ri + 0.09, -0.115]];
          out.push(rotPoly(chaikin(tear, 3), TAU * k / 5));
        }
        break;
      case 6: n = 7; gap = 0.15; for (k = 0; k < n; k++) out.push(sectorPoly(ri, ro, TAU * k / n + gap, TAU * (k + 1) / n - gap, -0.3)); break;
      default:
        for (k = 0; k < 12; k++) {
          var tri = [[ro, -0.17], [ro, 0.17], [ri + 0.02, 0.035], [ri + 0.02, -0.035]];
          out.push(rotPoly(chaikin(tri, 3), TAU * k / 12 + TAU / 24));
        }
    }
    return out;
  }
  var STYLES = 8;
  function styleFor(tid, i) { return tid === 'main' ? i % STYLES : (i * 3 + 1 + (tid === 'heart' ? 0 : tid === 'lungs' ? 2 : tid === 'larm' ? 4 : tid === 'rarm' ? 5 : tid === 'legs' ? 1 : 6)) % STYLES; }

  /* ------------------------------------------------------------------ sprite pieces */
  function ensureScratch(n) {
    if (!S.scratch || S.scratch.width < n) {
      kill(S.scratch); kill(S.scratchE);
      S.scratch = mk(n, n); S.scratchE = mk(n, n);
    }
  }

  /* screen-space key light for a metal (drawn rotated toward the lamp, +x = toward light) */
  function getLight(pal) {
    var c = S.light[pal.id];
    if (c) return c;
    var N = 256, h = N / 2, Rg = 124;
    c = mk(N, N); var g = c.getContext('2d'); g.translate(h, h);
    var lg = g.createLinearGradient(-Rg, 0, Rg, 0);
    lg.addColorStop(0, 'rgba(0,0,0,0.62)'); lg.addColorStop(0.36, 'rgba(0,0,0,0.2)');
    lg.addColorStop(0.56, 'rgba(0,0,0,0)'); lg.addColorStop(1, rgba(pal.key, pal.id === 'stariron' ? 0.16 : 0.36));
    g.fillStyle = lg; g.fillRect(-h, -h, N, N);
    var rg = g.createRadialGradient(Rg * 0.55, 0, 0, Rg * 0.55, 0, Rg * 0.8);
    rg.addColorStop(0, rgba(pal.key, pal.id === 'stariron' ? 0.1 : 0.26)); rg.addColorStop(1, rgba(pal.key, 0));
    g.fillStyle = rg; g.fillRect(-h, -h, N, N);
    var lobe = pal.lobe * 1.6;
    if (g.createConicGradient) {
      var cg = g.createConicGradient(0, 0, 0), w = 0.07;
      cg.addColorStop(0, rgba(pal.spec, 0.78 * lobe)); cg.addColorStop(w, rgba(pal.spec, 0));
      cg.addColorStop(0.25 - 0.03, rgba(pal.spec, 0)); cg.addColorStop(0.25, rgba(pal.spec, 0.1 * lobe)); cg.addColorStop(0.25 + 0.03, rgba(pal.spec, 0));
      cg.addColorStop(0.5 - w * 1.2, rgba(pal.spec, 0)); cg.addColorStop(0.5, rgba(pal.spec, 0.48 * lobe)); cg.addColorStop(0.5 + w * 1.2, rgba(pal.spec, 0));
      cg.addColorStop(0.75 - 0.03, rgba(pal.spec, 0)); cg.addColorStop(0.75, rgba(pal.spec, 0.1 * lobe)); cg.addColorStop(0.75 + 0.03, rgba(pal.spec, 0));
      cg.addColorStop(1 - w, rgba(pal.spec, 0)); cg.addColorStop(1, rgba(pal.spec, 0.78 * lobe));
      g.fillStyle = cg; g.fillRect(-h, -h, N, N);
      // hairline highlights inside the lobes
      var cg2 = g.createConicGradient(0, 0, 0), w2 = 0.016;
      cg2.addColorStop(0, rgba(pal.spec, 0.55 * lobe)); cg2.addColorStop(w2, rgba(pal.spec, 0));
      cg2.addColorStop(0.5 - w2, rgba(pal.spec, 0)); cg2.addColorStop(0.5, rgba(pal.spec, 0.4 * lobe)); cg2.addColorStop(0.5 + w2, rgba(pal.spec, 0));
      cg2.addColorStop(1 - w2, rgba(pal.spec, 0)); cg2.addColorStop(1, rgba(pal.spec, 0.55 * lobe));
      g.fillStyle = cg2; g.fillRect(-h, -h, N, N);
      if (pal.kind === 'irid') {  // anodised violet -> teal, view-dependent so it lives in screen space
        var ci = g.createConicGradient(0.6, 0, 0), hues = [268, 222, 186, 160, 196, 262, 300, 268];
        hues.forEach(function (hu, j) { ci.addColorStop(j / (hues.length - 1), 'hsla(' + hu + ',78%,62%,0.42)'); });
        g.fillStyle = ci; g.fillRect(-h, -h, N, N);
        var ri = g.createRadialGradient(0, 0, 0, 0, 0, Rg);
        ri.addColorStop(0, 'hsla(275,70%,60%,0.22)'); ri.addColorStop(0.6, 'hsla(215,70%,60%,0.05)'); ri.addColorStop(1, 'hsla(170,80%,55%,0.3)');
        g.fillStyle = ri; g.fillRect(-h, -h, N, N);
      } else if (pal.id === 'cobalt') {
        var cc = g.createConicGradient(1.5707, 0, 0);
        cc.addColorStop(0, 'rgba(120,230,255,0.0)'); cc.addColorStop(0.1, 'rgba(120,230,255,0.22)'); cc.addColorStop(0.2, 'rgba(120,230,255,0)');
        cc.addColorStop(0.6, 'rgba(120,230,255,0)'); cc.addColorStop(0.7, 'rgba(110,210,255,0.2)'); cc.addColorStop(0.8, 'rgba(120,230,255,0)'); cc.addColorStop(1, 'rgba(120,230,255,0)');
        g.fillStyle = cc; g.fillRect(-h, -h, N, N);
      } else if (pal.id === 'copper') {  // steam-white bloom on the lit shoulder
        var rc = g.createRadialGradient(Rg * 0.4, -Rg * 0.1, 0, Rg * 0.4, -Rg * 0.1, Rg * 0.7);
        rc.addColorStop(0, 'rgba(255,250,240,0.2)'); rc.addColorStop(1, 'rgba(255,250,240,0)');
        g.fillStyle = rc; g.fillRect(-h, -h, N, N);
      }
    } else {
      var fl = g.createLinearGradient(Rg * 0.2, 0, Rg, 0);
      fl.addColorStop(0, rgba(pal.spec, 0)); fl.addColorStop(0.7, rgba(pal.spec, 0.35 * lobe)); fl.addColorStop(1, rgba(pal.spec, 0));
      g.fillStyle = fl; g.fillRect(-h, -h, N, N);
    }
    S.light[pal.id] = c;
    return c;
  }
  function getEdgeLight(pal) {
    var c = S.edgeL[pal.id];
    if (c) return c;
    var N = 256, h = N / 2; c = mk(N, N); var g = c.getContext('2d'); g.translate(h, h);
    if (g.createConicGradient) {
      var cg = g.createConicGradient(0, 0, 0);
      cg.addColorStop(0, rgba(pal.rim, 1)); cg.addColorStop(0.1, rgba(pal.rim, 0.82)); cg.addColorStop(0.24, rgba(pal.rim, 0.34));
      cg.addColorStop(0.38, rgba(pal.rim, 0.1)); cg.addColorStop(0.5, rgba(pal.rim, 0.08)); cg.addColorStop(0.62, rgba(pal.rim, 0.1));
      cg.addColorStop(0.76, rgba(pal.rim, 0.34)); cg.addColorStop(0.9, rgba(pal.rim, 0.82)); cg.addColorStop(1, rgba(pal.rim, 1));
      g.fillStyle = cg;
    } else {
      var lg = g.createLinearGradient(-h, 0, h, 0);
      lg.addColorStop(0, rgba(pal.rim, 0.08)); lg.addColorStop(1, rgba(pal.rim, 1)); g.fillStyle = lg;
    }
    g.fillRect(-h, -h, N, N);
    S.edgeL[pal.id] = c;
    return c;
  }
  /* streak sprite: tapered arcs the blurred disc shimmers with (unrotated; drawn rotated by the pseudo-phase) */
  function getStreaks(pal) {
    var c = S.streak[pal.id];
    if (c) return c;
    var N = 256, h = N / 2; c = mk(N, N); var g = c.getContext('2d'); g.translate(h, h);
    var rnd = rng(hashStr('streak' + pal.id)), j, s;
    g.lineCap = 'round';
    for (j = 0; j < 46; j++) {
      var rr = (0.18 + Math.pow(rnd(), 0.8) * 0.8) * 120, a0 = rnd() * TAU, len = (0.18 + rnd() * 1.1);
      var wd = 0.6 + rnd() * 2.4, al = 0.14 + rnd() * 0.5, segs = 10;
      var col = rnd() < 0.3 ? pal.rim : pal.spec;
      for (s = 0; s < segs; s++) {
        var u = s / segs, env = Math.sin(PI * (u + 0.5 / segs)); // taper both ends
        g.beginPath(); g.arc(0, 0, rr, a0 + len * u, a0 + len * (u + 1.15 / segs));
        g.strokeStyle = rgba(col, al * env * env); g.lineWidth = wd * (0.55 + 0.45 * env); g.stroke();
      }
    }
    for (j = 0; j < 26; j++) {   // short radial flecks, the ghosts of teeth passing
      var ang = rnd() * TAU, r1 = (0.55 + rnd() * 0.4) * 120, r2 = r1 + (0.04 + rnd() * 0.12) * 120;
      g.beginPath(); g.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1); g.lineTo(Math.cos(ang) * r2, Math.sin(ang) * r2);
      g.strokeStyle = rgba(pal.rim, 0.12 + rnd() * 0.3); g.lineWidth = 0.6 + rnd() * 1.1; g.stroke();
    }
    S.streak[pal.id] = c;
    return c;
  }
  function getStars() {
    if (S.stars) return S.stars;
    var N = Math.round(176 * S.dpr), c = mk(N, N), g = c.getContext('2d'), rnd = rng(7771), j;
    for (j = 0; j < 150; j++) {
      var x = rnd() * N, y = rnd() * N, r = (0.3 + Math.pow(rnd(), 3) * 1.6) * S.dpr, a = 0.25 + rnd() * 0.75;
      var gr = g.createRadialGradient(x, y, 0, x, y, r * 2.4);
      gr.addColorStop(0, 'rgba(255,246,214,' + a + ')'); gr.addColorStop(0.35, 'rgba(255,236,180,' + a * 0.4 + ')'); gr.addColorStop(1, 'rgba(255,236,180,0)');
      g.fillStyle = gr; g.fillRect(x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8);
      if (r > 1.5 * S.dpr) { g.strokeStyle = 'rgba(255,244,210,' + a * 0.5 + ')'; g.lineWidth = 0.6 * S.dpr; g.beginPath(); g.moveTo(x - r * 3.2, y); g.lineTo(x + r * 3.2, y); g.moveTo(x, y - r * 3.2); g.lineTo(x, y + r * 3.2); g.stroke(); }
    }
    S.stars = c;
    S.starPat = S.scratch.getContext('2d').createPattern(c, 'repeat');
    return c;
  }
  function getDot() {
    if (S.dot) return S.dot;
    var c = mk(32, 32), g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,236,190,1)'); gr.addColorStop(0.3, 'rgba(255,220,150,0.45)'); gr.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32); S.dot = c; return c;
  }
  function getWash() {
    if (S.wash) return S.wash;
    var c = mk(96, 96), g = c.getContext('2d'), gr = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    gr.addColorStop(0, 'rgba(255,170,80,0.2)'); gr.addColorStop(0.5, 'rgba(240,120,60,0.07)'); gr.addColorStop(1, 'rgba(226,89,59,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 96, 96); S.wash = c; return c;
  }
  function getBloom() {
    if (S.bloom) return S.bloom;
    var c = mk(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,250,225,1)'); gr.addColorStop(0.12, 'rgba(255,226,150,0.85)'); gr.addColorStop(0.36, 'rgba(255,150,60,0.4)');
    gr.addColorStop(0.7, 'rgba(226,89,59,0.12)'); gr.addColorStop(1, 'rgba(226,89,59,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); S.bloom = c; return c;
  }
  /* soft contact shadow disc (static; drawn offset away from the lamp) */
  function getShadow(Rpx, N) {
    var key = Rpx + ':' + N, c = S.shadow[key];
    if (c) return c;
    var mm = 2 * Rpx / N, Ro = Rpx + ADDEN * mm, Rs = Math.ceil(Ro * 1.22 + 2), n = Rs * 2;
    c = mk(n, n); var g = c.getContext('2d'), gr = g.createRadialGradient(Rs, Rs, 0, Rs, Rs, Rs);
    var rr = (Rpx - DEDEN * mm) / Rs, ro = Ro / Rs;
    gr.addColorStop(0, 'rgba(4,2,0,0.74)'); gr.addColorStop(rr, 'rgba(4,2,0,0.7)'); gr.addColorStop(ro, 'rgba(4,2,0,0.34)'); gr.addColorStop(1, 'rgba(4,2,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
    S.shadow[key] = c; return c;
  }
  /* faceted jewel bearing, never rotated, with its highlight pinned to the lamp */
  function getJewel(kind, rj) {
    var key = kind + ':' + rj, c = S.jewel[key];
    if (c) return c;
    var J = JEWELS[kind] || JEWELS.ruby, hi = hex(J[0]), md = hex(J[1]), dk = hex(J[2]);
    var n = Math.ceil(rj * 2.5) * 2, h = n / 2; c = mk(n, n); var g = c.getContext('2d'); g.translate(h, h);
    var collar = rj * 1.38, k;
    var cg = g.createLinearGradient(-collar, -collar, collar, collar);
    cg.addColorStop(0, '#fff0b8'); cg.addColorStop(0.45, '#c8912f'); cg.addColorStop(1, '#4a2e0a');
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.arc(rj * 0.14, rj * 0.2, collar, 0, TAU); g.fill();
    g.fillStyle = cg; g.beginPath(); g.arc(0, 0, collar, 0, TAU); g.fill();
    g.fillStyle = 'rgba(30,16,4,0.85)'; g.beginPath(); g.arc(0, 0, rj * 1.08, 0, TAU); g.fill();
    var nf = 8;
    for (k = 0; k < nf; k++) {
      var a0 = TAU * k / nf - PI / nf - PI / 2, a1 = a0 + TAU / nf, mid = (a0 + a1) / 2;
      var lit = clamp(0.5 + 0.5 * Math.cos(mid + 2.2), 0, 1);
      g.fillStyle = rgba(mix(dk, hi, lit * 0.95), 1);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a0) * rj, Math.sin(a0) * rj); g.lineTo(Math.cos(a1) * rj, Math.sin(a1) * rj); g.closePath(); g.fill();
    }
    var ig = g.createRadialGradient(-rj * 0.15, -rj * 0.2, 0, 0, 0, rj * 0.7);
    ig.addColorStop(0, rgba(hi, 0.55)); ig.addColorStop(0.7, rgba(md, 0.28)); ig.addColorStop(1, rgba(dk, 0.35));
    g.fillStyle = ig; g.beginPath(); g.moveTo(Math.cos(-PI / 2 + PI / nf) * rj * 0.62, Math.sin(-PI / 2 + PI / nf) * rj * 0.62);
    for (k = 1; k < nf; k++) g.lineTo(Math.cos(-PI / 2 + PI / nf + TAU * k / nf) * rj * 0.62, Math.sin(-PI / 2 + PI / nf + TAU * k / nf) * rj * 0.62);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = Math.max(0.5, rj * 0.04);
    for (k = 0; k < nf; k++) { var aa = TAU * k / nf - PI / nf - PI / 2; g.beginPath(); g.moveTo(Math.cos(aa) * rj * 0.62, Math.sin(aa) * rj * 0.62); g.lineTo(Math.cos(aa) * rj, Math.sin(aa) * rj); g.stroke(); }
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = Math.max(0.6, rj * 0.07); g.beginPath(); g.arc(0, 0, rj, 0, TAU); g.stroke();
    var sg = g.createRadialGradient(-rj * 0.38, -rj * 0.4, 0, -rj * 0.38, -rj * 0.4, rj * 0.4);
    sg.addColorStop(0, 'rgba(255,255,255,0.95)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sg; g.beginPath(); g.arc(-rj * 0.38, -rj * 0.4, rj * 0.4, 0, TAU); g.fill();
    S.jewel[key] = c; return c;
  }
  function getPip(lit, r) {
    var key = (lit ? 'L' : 'D') + r, c = S.pip[key];
    if (c) return c;
    var n = Math.ceil(r * 6), h = n / 2; c = mk(n, n); var g = c.getContext('2d'), gr;
    // seat: a dark bezel with a faint lit lip, so a pip reads on any metal
    gr = g.createRadialGradient(h, h, r * 0.6, h, h, r * 1.45);
    gr.addColorStop(0, 'rgba(10,6,2,0.92)'); gr.addColorStop(0.8, 'rgba(14,8,3,0.85)'); gr.addColorStop(1, 'rgba(10,6,2,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(h, h, r * 1.45, 0, TAU); g.fill();
    if (lit) {
      var gl = g.createRadialGradient(h, h, 0, h, h, h);
      gl.addColorStop(0, 'rgba(255,244,200,0.7)'); gl.addColorStop(0.3, 'rgba(255,200,100,0.3)'); gl.addColorStop(1, 'rgba(255,190,90,0)');
      g.fillStyle = gl; g.fillRect(0, 0, n, n);
      gr = g.createRadialGradient(h - r * 0.2, h - r * 0.25, 0, h, h, r);
      gr.addColorStop(0, 'rgba(255,255,236,1)'); gr.addColorStop(0.55, 'rgba(255,216,120,1)'); gr.addColorStop(1, 'rgba(226,150,40,1)');
      g.fillStyle = gr; g.beginPath(); g.arc(h, h, r, 0, TAU); g.fill();
    } else {
      gr = g.createRadialGradient(h, h - r * 0.25, 0, h, h, r);
      gr.addColorStop(0, 'rgba(0,0,0,0.9)'); gr.addColorStop(1, 'rgba(34,22,10,0.9)');
      g.fillStyle = gr; g.beginPath(); g.arc(h, h, r * 0.82, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,230,170,0.25)'; g.lineWidth = Math.max(0.6, r * 0.14); g.beginPath(); g.arc(h, h, r * 1.02, 0.15 * PI, 0.85 * PI); g.stroke();
    }
    S.pip[key] = c; return c;
  }

  /* ------------------------------------------------------------------ the gear sprite
     A sprite is built by a generator that yields the canvas it is drawing into at every natural break (and every 64
     brush strokes): getSprite drains it at once, a background job (see "build jobs") runs a few steps per frame.
     Same code, same random stream, so both give the same pixels. */
  function drain(it) { var r; do r = it.next(); while (!r.done); return r.value; }
  function* spriteGen(sp) {
    var N = sp.N, R = sp.R, pal = sp.pal, mm = 2 * R / N, Ro = R + ADDEN * mm, Rr = R - DEDEN * mm;
    var size = Math.ceil(Ro + 4) * 2, c = size / 2;
    var base = take(size), g = base.getContext('2d'), er = null, ok = false;
    try {
    g.translate(c, c);
    var rnd = rng(sp.seed), lod = R < 20 ? 0 : (R < 46 ? 1 : 2), k, j;
    var pts = toothPoints(N, R);
    function trace(ctx) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (var q = 2; q < pts.length; q += 2) ctx.lineTo(pts[q], pts[q + 1]); ctx.closePath(); }
    var rimW = Math.max(R * 0.1, 2.4), rimIn = Rr - rimW, hubR = Math.max(R * 0.215, 2.6);
    var hi = pal.hi, mid = pal.mid, lo = pal.lo, deep = pal.deep, tex = pal.tex;
    var lw = Math.max(0.7, R / 55);

    trace(g); g.fillStyle = rgba(deep, 1); g.fill();
    g.save(); trace(g); g.clip();

    // body of the plate: slightly convex
    var fg = g.createRadialGradient(0, 0, 0, 0, 0, Rr);
    fg.addColorStop(0, rgba(mix(mid, hi, 0.28), 1)); fg.addColorStop(0.6, rgba(mid, 1)); fg.addColorStop(1, rgba(mix(mid, lo, 0.55), 1));
    g.fillStyle = fg; g.beginPath(); g.arc(0, 0, Rr + 1, 0, TAU); g.fill();

    // rim + teeth: the bright raised ring
    var rg = g.createRadialGradient(0, 0, rimIn, 0, 0, Ro);
    rg.addColorStop(0, rgba(mix(mid, hi, 0.2), 1)); rg.addColorStop(Math.max(0.01, (Rr - rimIn) / (Ro - rimIn)), rgba(mix(mid, hi, 0.5), 1));
    rg.addColorStop(1, rgba(mix(mid, hi, 0.2), 1));
    g.fillStyle = rg; g.beginPath(); g.arc(0, 0, Ro + 1, 0, TAU); g.arc(0, 0, rimIn, 0, TAU, true); g.fill();

    // recessed web
    var wg = g.createRadialGradient(0, 0, 0, 0, 0, rimIn);
    wg.addColorStop(0, rgba(mix(lo, mid, 0.5), 1)); wg.addColorStop(0.7, rgba(mix(lo, mid, 0.34), 1)); wg.addColorStop(1, rgba(mix(deep, lo, 0.4), 1));
    g.fillStyle = wg; g.beginPath(); g.arc(0, 0, rimIn, 0, TAU); g.fill();
    yield base;

    // radial brushing
    var nb = clamp(Math.round(R * 22), 260, 3400);
    for (j = 0; j < nb; j++) {
      if ((j & 63) === 63) yield base;
      var a = rnd() * TAU, r1 = Math.pow(rnd(), 0.7) * Ro, r2 = Math.min(Ro, r1 + R * (0.06 + rnd() * 0.5)), lit = rnd() < 0.5;
      g.strokeStyle = lit ? rgba(hi, (0.03 + rnd() * 0.1) * tex) : rgba(deep, (0.04 + rnd() * 0.12) * tex);
      g.lineWidth = lw * (0.45 + rnd() * 0.9);
      g.beginPath(); g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); g.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); g.stroke();
    }
    yield base;
    // lathe rings on the web
    if (lod > 0) {
      for (j = 0; j < 26; j++) {
        var rr = (0.22 + rnd() * 0.56) * rimIn;
        g.strokeStyle = rnd() < 0.5 ? rgba(hi, 0.05 * tex) : rgba(deep, 0.09 * tex); g.lineWidth = lw * 0.7;
        g.beginPath(); g.arc(0, 0, rr, 0, TAU); g.stroke();
      }
    }
    // rim inner step: shadow below, glint above
    g.strokeStyle = rgba(deep, 0.72); g.lineWidth = lw * 2; g.beginPath(); g.arc(0, 0, rimIn - lw * 0.6, 0, TAU); g.stroke();
    g.strokeStyle = rgba(hi, 0.42); g.lineWidth = lw * 1.1; g.beginPath(); g.arc(0, 0, rimIn + lw * 0.9, 0, TAU); g.stroke();
    // engraved tooth-root line
    if (lod > 0) { g.strokeStyle = rgba(deep, 0.35); g.lineWidth = lw; g.beginPath(); g.arc(0, 0, Rr - rimW * 0.45, 0, TAU); g.stroke(); }

    // cut-outs (spokes), each gear its own pattern
    var ri = 0.38, ro = rimIn / R - 0.05;
    var polys = windowPolys(sp.style, ri, ro);
    function traceWin(ctx) { ctx.beginPath(); polys.forEach(function (pl) { ctx.moveTo(pl[0][0] * R, pl[0][1] * R); for (var q = 1; q < pl.length; q++) ctx.lineTo(pl[q][0] * R, pl[q][1] * R); ctx.closePath(); }); }
    traceWin(g);
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fill(); g.restore();
    g.save(); g.globalCompositeOperation = 'source-atop';
    traceWin(g); g.strokeStyle = rgba(deep, 0.85); g.lineWidth = lw * 3.2; g.stroke();
    g.strokeStyle = rgba(hi, 0.55); g.lineWidth = lw * 1.2; g.stroke();
    g.restore();

    // hub boss
    var bg = g.createRadialGradient(-hubR * 0.25, -hubR * 0.3, 0, 0, 0, hubR);
    bg.addColorStop(0, rgba(mix(hi, mid, 0.2), 1)); bg.addColorStop(0.65, rgba(mid, 1)); bg.addColorStop(1, rgba(mix(lo, mid, 0.4), 1));
    g.fillStyle = rgba(deep, 0.9); g.beginPath(); g.arc(0, 0, hubR + lw * 1.4, 0, TAU); g.fill();
    g.fillStyle = bg; g.beginPath(); g.arc(0, 0, hubR, 0, TAU); g.fill();
    g.strokeStyle = rgba(hi, 0.55); g.lineWidth = lw; g.beginPath(); g.arc(0, 0, hubR - lw * 0.5, 0, TAU); g.stroke();
    if (lod > 0) {   // engraved hub: concentric grooves and a dial of ticks
      for (j = 0; j < 3; j++) {
        var gr2 = hubR * (0.8 - j * 0.16);
        g.strokeStyle = rgba(deep, 0.55); g.lineWidth = lw * 0.9; g.beginPath(); g.arc(0, 0, gr2, 0, TAU); g.stroke();
        g.strokeStyle = rgba(hi, 0.32); g.lineWidth = lw * 0.6; g.beginPath(); g.arc(0, 0, gr2 + lw * 0.9, 0, TAU); g.stroke();
      }
      var nt = lod > 1 ? 36 : 24;
      g.strokeStyle = rgba(deep, 0.6); g.lineWidth = lw * 0.7; g.beginPath();
      for (j = 0; j < nt; j++) { var ta = TAU * j / nt, long = (j % 3 === 0); g.moveTo(Math.cos(ta) * hubR * (long ? 0.86 : 0.9), Math.sin(ta) * hubR * (long ? 0.86 : 0.9)); g.lineTo(Math.cos(ta) * hubR * 0.97, Math.sin(ta) * hubR * 0.97); }
      g.stroke();
    }
    // pip track groove on the web
    if (lod > 0) {
      var pr = R * 0.315;
      g.strokeStyle = rgba(deep, 0.5); g.lineWidth = lw * 1.2; g.beginPath(); g.arc(0, 0, pr, 0, TAU); g.stroke();
      g.strokeStyle = rgba(hi, 0.3); g.lineWidth = lw * 0.7; g.beginPath(); g.arc(0, 0, pr + lw * 1.3, 0, TAU); g.stroke();
    }
    // per-style engraving on the web (radial rays on the Sun wheel, a rosette on the Heart)
    if (lod > 1) {
      g.strokeStyle = rgba(deep, 0.32); g.lineWidth = lw * 0.8;
      if (sp.style === 0) {
        for (j = 0; j < 5; j++) { var ra = TAU * (j + 0.5) / 5; g.beginPath(); g.moveTo(Math.cos(ra) * R * 0.28, Math.sin(ra) * R * 0.28); g.quadraticCurveTo(Math.cos(ra + 0.4) * R * 0.45, Math.sin(ra + 0.4) * R * 0.45, Math.cos(ra) * R * 0.66, Math.sin(ra) * R * 0.66); g.stroke(); }
      } else if (sp.style === 7) {
        for (j = 0; j < 36; j++) { var sa = TAU * j / 36; g.beginPath(); g.moveTo(Math.cos(sa) * R * 0.33, Math.sin(sa) * R * 0.33); g.lineTo(Math.cos(sa) * R * 0.4, Math.sin(sa) * R * 0.4); g.stroke(); }
      } else if (sp.style === 4) {
        g.beginPath(); g.arc(0, 0, R * 0.45, 0, TAU); g.stroke();
      }
    }
    // star-iron: constellation lines engraved in white-gold
    if (pal.kind === 'star' && lod > 0) {
      g.strokeStyle = rgba(pal.rim, 0.22); g.lineWidth = lw * 0.7; g.fillStyle = rgba(pal.rim, 0.55);
      var cr = R * 0.5, p0 = null;
      for (j = 0; j < 9; j++) {
        var ca = TAU * j / 9 + rnd() * 0.3, cr2 = cr * (0.9 + rnd() * 0.5), px = Math.cos(ca) * cr2, py = Math.sin(ca) * cr2;
        if (p0) { g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(px, py); g.stroke(); }
        g.beginPath(); g.arc(px, py, lw * 0.9, 0, TAU); g.fill(); p0 = [px, py];
      }
    }
    // jewel setting (the stone itself is drawn separately so its highlight never turns)
    var rj = Math.max(R * 0.085, 2.1);
    g.fillStyle = rgba(deep, 0.9); g.beginPath(); g.arc(0, 0, rj * 1.7, 0, TAU); g.fill();
    if (lod > 1) {
      for (j = 0; j < 4; j++) { var sa2 = TAU * j / 4 + PI / 4, sx = Math.cos(sa2) * rj * 2.5, sy = Math.sin(sa2) * rj * 2.5; g.fillStyle = rgba(deep, 0.85); g.beginPath(); g.arc(sx, sy, rj * 0.42, 0, TAU); g.fill(); g.fillStyle = rgba(hi, 0.7); g.beginPath(); g.arc(sx - rj * 0.08, sy - rj * 0.08, rj * 0.27, 0, TAU); g.fill(); g.strokeStyle = rgba(deep, 0.9); g.lineWidth = lw * 0.6; g.beginPath(); g.moveTo(sx - rj * 0.22, sy - rj * 0.22); g.lineTo(sx + rj * 0.22, sy + rj * 0.22); g.stroke(); }
    }
    // tooth outline: a dark keyline and an inner bevel
    trace(g); g.strokeStyle = pal.kind === 'star' ? rgba(pal.rim, 0.5) : rgba(hi, 0.5); g.lineWidth = lw * 4.2; g.stroke();
    trace(g); g.strokeStyle = rgba(deep, 0.9); g.lineWidth = lw * 2.4; g.stroke();
    g.restore();
    yield base;

    // edge mask: every raised/engraved edge, to be lit by the lamp each frame. It is drawn in white from the gear's
    // shape alone (teeth, size, cut-out style), so one mask serves every metal of the gear: built by the first.
    er = edgeRef(sp, size);
    var edge = er.cv;
    if (!er.built) {
      var e = edge.getContext('2d');
      e.translate(c, c);
      e.strokeStyle = '#fff'; e.fillStyle = '#fff';
      e.save(); trace(e); e.clip();
      trace(e); e.lineWidth = lw * 3.2; e.stroke();
      e.globalAlpha = 0.55; e.lineWidth = lw * 1.5;
      e.beginPath(); e.arc(0, 0, rimIn + lw * 0.9, 0, TAU); e.stroke();
      e.beginPath(); e.arc(0, 0, hubR - lw * 0.5, 0, TAU); e.stroke();
      e.globalAlpha = 0.4; e.lineWidth = lw * 1.2;
      traceWin(e); e.stroke();
      if (lod > 0) { e.globalAlpha = 0.3; e.beginPath(); e.arc(0, 0, Rr - rimW * 0.45, 0, TAU); e.stroke(); e.beginPath(); e.arc(0, 0, R * 0.315 + lw * 1.3, 0, TAU); e.stroke(); }
      e.restore();
      er.built = true;
      yield edge;
    }

    ok = true;
    return { base: base, edge: edge, er: er, blur: null, size: size, c: c, px: size * size, R: R, N: N, pal: pal };
    } finally { if (!ok) { give(base); if (er) edgeFree(er); } }   // a cancelled build hands its canvases back
  }
  /* the shared edge masks: one per gear shape, counted by the sprites (and builds in progress) that use it */
  function edgeRef(sp, size) {
    var k = sp.N + '|' + sp.R + '|' + sp.style + '|' + sp.seed, r = S.edges[k];
    if (!r) { r = S.edges[k] = { key: k, cv: take(size), refs: 0, built: false, px: size * size }; S.edgePx += r.px; }
    r.refs++;
    return r;
  }
  function edgeFree(r) {
    if (--r.refs > 0) return;
    if (S.edges[r.key] === r) { delete S.edges[r.key]; S.edgePx -= r.px; }
    give(r.cv); r.cv = null;
  }
  function freeEntry(e) {   // an entry's canvases back to the pool
    if (e.ghost) { kill(e.base); return; }
    give(e.base); give(e.blur); e.blur = null;
    if (e.er) { edgeFree(e.er); e.er = null; }
  }

  /* smear the crisp sprite into a full-circle motion blur: average by doubling (6 steps = 64 angles, no banding) */
  function* blurGen(en) {
    if (!en.base || !en.base.width) return null;   // the sprite was dropped before its blur began
    var n = en.size, c = en.c, a = take(n), b = take(n), ga = a.getContext('2d'), gb = b.getContext('2d'), step, tmp, gt, ok = false;
    try {
    ga.drawImage(en.base, 0, 0);
    var cur = a, curG = ga, oth = b, othG = gb;
    for (step = 0; step < 6; step++) {
      othG.globalCompositeOperation = 'source-over'; othG.globalAlpha = 1; othG.clearRect(0, 0, n, n);
      othG.globalCompositeOperation = 'lighter'; othG.globalAlpha = 0.5;
      othG.drawImage(cur, 0, 0);
      othG.save(); othG.translate(c, c); othG.rotate(PI / Math.pow(2, step)); othG.drawImage(cur, -c, -c); othG.restore();
      tmp = cur; cur = oth; oth = tmp; gt = curG; curG = othG; othG = gt;
      yield cur;
    }
    othG.globalAlpha = 1; othG.globalCompositeOperation = 'source-over';
    ok = true;
    give(oth);
    return cur;
    } finally { if (!ok) { give(a); give(b); } }
  }
  function bakeDim(en, pal, la) {   // a still, unlit silhouette for gears you can reach but do not own yet
    var n = en.size, c = en.c, out = take(n), g = out.getContext('2d');
    g.drawImage(en.base, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.save(); g.translate(c, c); g.rotate(la); g.globalAlpha = 0.9; g.drawImage(getLight(pal), -c, -c, n, n); g.restore();
    g.fillStyle = 'rgba(6,4,2,0.38)'; g.fillRect(0, 0, n, n);
    var eg = en.edge; g.globalAlpha = 0.18; g.globalCompositeOperation = 'lighter'; g.drawImage(eg, 0, 0);
    give(en.base); en.base = null; en.edge = null;
    if (en.er) { edgeFree(en.er); en.er = null; }
    return out;
  }
  /* a dim sprite is still, so it is turned to the gear's rest angle once, here, and blitted straight every frame
     (the same resample the per-frame rotated draw did, done once) */
  function* dimGen(sp) {
    var en = yield* spriteGen(sp), n = en.size, c = en.c, out = null, rot = null, ok = false;
    try {
    out = bakeDim(en, sp.pal, sp.la);
    yield out;
    rot = take(n); var g = rot.getContext('2d');
    g.translate(c, c); g.rotate(sp.o); g.drawImage(out, -c, -c); g.setTransform(1, 0, 0, 1, 0, 0);
    give(out); out = null;
    en.base = rot; en.edge = null; en.px = n * n; en.turned = true;
    yield rot;
    ok = true;
    return en;
    } finally { if (!ok) { give(out); give(rot); } }
  }
  function spriteSize(N, R) { return Math.ceil(R + ADDEN * 2 * R / N + 4) * 2; }
  function buildGhost(N, R) {
    var mm = 2 * R / N, Ro = R + ADDEN * mm, size = Math.ceil(Ro + 4) * 2, c = size / 2, cv = mk(size, size, 'ghost'), g = cv.getContext('2d');
    g.translate(c, c);
    /* a draughtsman's outline etched into the plate: the whole tooth profile in one fine line, a faint wash inside
       it, the rim and the hub. Whole shapes (not dashes) so the chain of growing gears reads at a glance. */
    var pts = toothPoints(N, R), lw = Math.max(1, R / 70), Rr = R - DEDEN * mm, q;
    function tr() { g.beginPath(); g.moveTo(pts[0], pts[1]); for (q = 2; q < pts.length; q += 2) g.lineTo(pts[q], pts[q + 1]); g.closePath(); }
    var gr = g.createRadialGradient(0, 0, R * 0.2, 0, 0, Ro);
    gr.addColorStop(0, 'rgba(217,164,65,0.03)'); gr.addColorStop(0.75, 'rgba(217,164,65,0.07)'); gr.addColorStop(1, 'rgba(217,164,65,0.11)');
    tr(); g.fillStyle = gr; g.fill();
    g.lineJoin = 'round';
    tr(); g.translate(0.6, 1); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = lw * 1.6; g.stroke(); g.translate(-0.6, -1);
    tr(); g.strokeStyle = 'rgba(232,186,104,0.85)'; g.lineWidth = lw; g.stroke();
    g.setLineDash([lw * 2, lw * 3.5]); g.strokeStyle = 'rgba(232,186,104,0.45)';
    g.beginPath(); g.arc(0, 0, Rr - Math.max(R * 0.1, 2.4), 0, TAU); g.stroke();
    g.setLineDash([]); g.strokeStyle = 'rgba(232,186,104,0.5)'; g.beginPath(); g.arc(0, 0, R * 0.2, 0, TAU); g.stroke();
    return { base: cv, size: size, c: c, px: size * size, ghost: true };
  }

  /* sprite cache, by total pixel budget (see CACHE_MIN / SETS). Everything this module keeps beyond the scratch
     canvases counts: sprites, the shared edge masks, the per-gear caches, the canvas pool and the canvases of builds in
     progress. Over budget, the pool goes first, then the motion blur of any sprite not on show (a blur is twelve
     blits to make again, a sprite is thousands of strokes), idle ones before those drawn in the last KEEP_MS; then
     whole sprites, least recently drawn
     first, sparing those drawn in the last KEEP_MS while anything else can go, and never one on show (a gear drew it
     this frame or the last). While a quality change is pending, the blurs built for it are spared too: dropping one
     only made preQ queue it again, and it took a sibling's blur to fit (a 4 s rebuild loop on a 9 MP budget). */
  var KEEP_MS = 1500, SHOWN_MS = 60, POOL_MIN = 1.2e6;
  function spriteKey(sp) { return sp.kind + '|' + sp.pal.id + '|' + sp.N + '|' + sp.R + '|' + sp.style + '|' + sp.seed + (sp.kind === 'dim' ? '|' + sp.o : ''); }
  function heldPx() { return S.cachePx + S.edgePx + S.gcPx + S.poolPx + S.jobPx; }
  function onShow() {   // keys of the sprites gears drew this frame or the last
    var o = {}, k, sh;
    for (k in S.shown) { sh = S.shown[k]; if (sh.f >= S.frame - 1) o[sh.key] = true; }
    return o;
  }
  function dropEntry(k) {
    var e = S.cache[k]; if (!e) return;
    delete S.cache[k]; S.cachePx -= e.px; S.evicts++;
    if (!e.drawn) stat('wasted', performance.now());
    var bj = S.jobKeys['blur#' + e.id];
    if (bj) cancelJob(bj);   // its blur was still building, from the canvas about to be handed back
    freeEntry(e);
  }
  function dropBlur(e) {
    var px = e.size * e.size;
    give(e.blur); e.blur = null; e.px -= px; S.cachePx -= px; S.blurDrops++;
  }
  function makeRoom(keep) {
    var now = S.lastNow, keys, k, victim, vu, e, pass, lim, shown = null, lim0 = budget();
    while (heldPx() > lim0) {
      if (S.poolPx) { trimPool(heldPx() - lim0); continue; }
      keys = Object.keys(S.cache);
      if (!shown) shown = onShow();
      victim = null;
      for (pass = 0; pass < 2 && !victim; pass++) {   // blurs: idle ones first, then any not on show
        vu = Infinity;
        for (k = 0; k < keys.length; k++) {
          e = S.cache[keys[k]];
          if (!e.blur || keys[k] === keep || shown[keys[k]] || (S.pq && e.pq === S.pq) || (pass === 0 && now - e.used < KEEP_MS)) continue;
          if (e.used < vu) { vu = e.used; victim = e; }
        }
      }
      if (victim) { dropBlur(victim); continue; }
      if (keys.length <= 12) return;
      victim = null;
      for (pass = 0; pass < 3 && !victim; pass++) {   // drawn and idle, then built ahead and idle, then anything not on show
        lim = pass > 1 ? SHOWN_MS : KEEP_MS; vu = Infinity;
        for (k = 0; k < keys.length; k++) {
          e = S.cache[keys[k]];
          if (keys[k] === keep || shown[keys[k]] || now - e.used < lim || (pass === 0 && !e.drawn)) continue;
          if (e.used < vu) { vu = e.used; victim = keys[k]; }
        }
      }
      if (!victim) return;
      dropEntry(victim);
    }
  }
  function roomFor(px) {   // would px more fit, evicting only sprites not drawn for KEEP_MS? (prewarm asks before queueing)
    var free = budget() - heldPx() + S.poolPx, now = S.lastNow;
    for (var k in S.cache) if (S.cache[k].drawn && now - S.cache[k].used >= KEEP_MS) free += S.cache[k].px;
    return free >= px;
  }
  function setBudget(L) {   // from the main train's sprite sizes at the current resolution
    var d = S.dpr, set = 0, low = false, k, n;
    for (k = 0; k < L.gears.length; k++) { n = spriteSize(L.gears[k].N, Math.max(6, Math.round(L.gears[k].r * d))); set += n * n; }
    try { low = typeof navigator !== 'undefined' && navigator.deviceMemory > 0 && navigator.deviceMemory <= 2; } catch (e) { low = false; }
    S.budget = low ? CACHE_MIN : clamp(SETS * set, CACHE_MIN, CACHE_MAX);
    S.poolMax = low ? POOL_MIN : Math.max(POOL_MIN, set);
  }
  function cacheAdd(key, en) {
    en.id = ++S.eid; en.used = S.lastNow; en.key = key; en.kind = key.slice(0, key.indexOf('|'));
    S.cache[key] = en; S.cachePx += en.px;
    ensureScratch(en.size);
    makeRoom(key);
    return en;
  }
  function getSprite(sp) {   // synchronous: the sprite now, finishing a pending build job for it if there is one
    var key = spriteKey(sp), en = S.cache[key];
    if (en) { en.used = S.lastNow; return en; }
    var jb = S.jobKeys[key];
    if (jb) { finishJob(jb); en = S.cache[key]; if (en) { en.used = S.lastNow; return en; } }
    if (sp.kind === 'ghost') en = buildGhost(sp.N, sp.R);
    else { var t0 = performance.now(); en = drain(sp.kind === 'dim' ? dimGen(sp) : spriteGen(sp)); S.builds++; S.syncBuilds++; stat('sync', t0); }
    return cacheAdd(key, en);
  }

  /* canvas pool: the canvases of an evicted sprite or a cancelled build are kept (up to S.poolMax pixels: one per
     gear of the main train) for the next sprite or blur of the same size; the eight main gears keep their sizes
     through every metal, so a Temper cascade reuses canvases instead of allocating them */
  function take(n, site) {
    var l = S.pool[n];
    if (l && l.length) {
      var c = l.pop(), g = c.getContext('2d'); S.poolPx -= n * n;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, n, n);
      return c;
    }
    return mk(n, n, site || 'sprite');
  }
  function give(c) {
    if (!c || !c.width) return;
    var n = c.width;
    if (c.height !== n || S.poolPx + n * n > (S.poolMax || POOL_MIN)) { kill(c); return; }
    (S.pool[n] || (S.pool[n] = [])).push(c); S.poolPx += n * n;
  }
  function trimPool(px) {   // free at least px pixels of pooled canvases (or all of them), largest first
    var sizes = Object.keys(S.pool).map(Number).sort(function (a, b) { return b - a; }), k, l;
    for (k = 0; k < sizes.length && px > 0; k++) {
      l = S.pool[sizes[k]];
      while (l.length && px > 0) { kill(l.pop()); S.poolPx -= sizes[k] * sizes[k]; px -= sizes[k] * sizes[k]; }
      if (!l.length) delete S.pool[sizes[k]];
    }
  }
  function drainPool() { Object.keys(S.pool).forEach(function (k) { S.pool[k].forEach(kill); }); S.pool = {}; S.poolPx = 0; }

  /* build jobs: a sprite (or a blur) built a few steps per frame inside a time budget, so no frame stalls on one.
     While a gear's next metal builds it keeps drawing what it had (its previous metal with that metal's own light,
     or its ghost), and a job a gear is waiting for is finished outright as soon as the next frame would show the old
     look past JOB_STALE ms (judged with two 60 Hz frames of margin; the margin does not grow with a slow frame, or one
     long frame would make every job after it late at birth and build them all at once, in a frame that is then long too).
     At most one job is finished outright per frame, so gears that change together change over a few frames, not after a stall.
     A job is for one look of one gear. A gear asks for it (prio 0) on every frame it wants that look; once a frame
     passes without the gear asking (its metal changed again, mid-cascade) the job is cancelled and its canvases go
     back to the pool, where the gear's next job finds them: a look the gear has left is never finished.
     Jobs nobody waits for yet (prewarm) get a quarter of the frame interval, a waited-for job half. */
  var JOB_STALE = 150, BLUR_STALE = 50, LATE_MARGIN = 34, BLUR_LIVE = 2, QUICK = 120, BUILD_HOLD = 70;
  function late(jb) { return S.lastNow - jb.t0 + Math.min(2 * (S.lastDt || 16.7), LATE_MARGIN) > (jb.stale || (jb.isBlur ? BLUR_STALE : JOB_STALE)); }
  function mayForce() { return S.forcedF !== S.frame; }   // has this frame had its one forced finish?
  /* Pay for a slice's raster now: canvas drawing is recorded and only rasterised when the canvas is read, which would
     land the whole build on the frame that first draws the sprite. Reading one pixel of it through a 1x1 canvas runs
     the recording; reading that 1x1 back too releases its snapshot of the sprite at once, so the build's next stroke
     does not make the canvas copy itself (copy-on-write), which cost half again the build. Once per job per frame. */
  function flushCv(cv) {
    if (!cv || !cv.width) return;
    if (!S.flushG) S.flushG = mk(1, 1).getContext('2d', { willReadFrequently: true });
    S.flushG.drawImage(cv, 0, 0, 1, 1, 0, 0, 1, 1); S.flushG.getImageData(0, 0, 1, 1); S.flushes++; S.reads++;
  }
  function startJob(key, sp, prio, blur) {
    var jb = S.jobKeys[key];
    if (jb) { if (prio < jb.prio) { jb.prio = prio; jb.t0 = S.lastNow; sortJobs(); } if (blur) jb.blur = true; asked(jb, prio); return jb; }
    jb = { key: key, sp: sp, prio: prio, t0: S.lastNow, blur: !!blur, done: false, pace: 2.5, px: 3 * spriteSize(sp.N, sp.R) * spriteSize(sp.N, sp.R) };   // base and two blur buffers at most
    jb.it = jobGen(sp, jb); asked(jb, prio);
    S.jobs.push(jb); S.jobKeys[key] = jb; sortJobs();
    return jb;
  }
  function asked(jb, prio) { jb.ask = S.frame; if (prio === 0) jb.want = S.frame; }   // who asked for it, and when
  function* jobGen(sp, jb) {
    var en = null, ok = false;
    try {
      en = sp.kind === 'dim' ? yield* dimGen(sp) : yield* spriteGen(sp);
      if (jb.blur && sp.kind === 'crisp') { jb.inBlur = true; var bl = yield* blurGen(en); if (bl) { en.blur = bl; en.px += en.size * en.size; S.blurs++; } }
      ok = true;
      return en;
    } finally { if (!ok && en) freeEntry(en); }   // cancelled while its blur was building
  }
  function startBlurJob(en, prio) {   // the blur for a sprite already in the cache
    var key = 'blur#' + en.id, jb = S.jobKeys[key];
    if (jb) { if (prio < jb.prio) { jb.prio = prio; jb.t0 = S.lastNow; sortJobs(); } asked(jb, prio); return jb; }
    jb = { key: key, en: en, prio: prio, t0: S.lastNow, done: false, pace: 2.5, it: blurGen(en), isBlur: true, px: 2 * en.size * en.size };
    asked(jb, prio);
    S.jobs.push(jb); S.jobKeys[key] = jb; sortJobs();
    return jb;
  }
  function cancelJob(jb) {   // stop a build and hand its canvases back (the generators' finally blocks give them to the pool)
    if (jb.done) return;
    jb.done = true; delete S.jobKeys[jb.key]; if (jb.live) S.jobPx -= jb.px; S.cancels++;
    try { jb.it.return(); } catch (e) { /* a generator cannot be cancelled from inside its own step; it never is */ }
    S.jobs = S.jobs.filter(function (j) { return !j.done; });
  }
  function sortJobs() { S.jobs.sort(function (a, b) { return a.prio - b.prio || a.t0 - b.t0; }); }
  function stepJob(jb) {   // one step; returns the canvas it drew into (to be flushed), if any
    if (!jb.live) { jb.live = true; S.jobPx += jb.px; makeRoom(null); if (jb.done) return; }   // it takes its canvases at its first step: counted from here
    var r = jb.it.next();
    if (!r.done) return r.value;
    jb.done = true; delete S.jobKeys[jb.key]; S.jobPx -= jb.px;
    if (jb.isBlur) {
      var en = jb.en;
      if (r.value) S.blurs++;
      if (r.value && S.cache[en.key] === en && !en.blur) { en.blur = r.value; en.px += en.size * en.size; S.cachePx += en.size * en.size; makeRoom(en.key); }
      else give(r.value);
    } else { cacheAdd(jb.key, r.value); S.builds++; }
  }
  function finishJob(jb) {   // finish now (a frame waits for it): counted as a synchronous build, so the governor skips this frame
    var t0 = performance.now(); while (!jb.done) stepJob(jb); S.jobs = S.jobs.filter(function (j) { return !j.done; }); S.syncBuilds++; S.forced++; S.forcedF = S.frame; stat('finish', t0);
  }
  function stat(k, t0) {   // build-time counters for the profiling tools: count, total and worst ms per kind
    var d = performance.now() - t0, e = S.st[k] || (S.st[k] = { n: 0, ms: 0, max: 0 });
    e.n++; e.ms += d; if (d > e.max) e.max = d;
  }
  function runSlice(jb, ms) {   // as many steps as fit in ms at this job's measured pace, then one flush
    var n = Math.max(1, Math.floor(ms / jb.pace)), t = performance.now(), a = null, b = null, bl = null, cv, k;
    for (k = 0; k < n && !jb.done; k++) {
      cv = stepJob(jb);
      if (!cv) continue;
      if (jb.isBlur || jb.inBlur) bl = cv;   // a blur step draws one buffer into the other: reading the newer one rasters both
      else if (cv !== a) { b = a; a = cv; }
    }
    flushCv(b); flushCv(a); flushCv(bl);
    jb.pace = Math.max(0.05, (performance.now() - t) / k);   // ms per step, raster included
  }
  function runJobs() {
    if (!S.jobs.length) return;
    var t0 = performance.now(), dt = S.lastDt || 16.7, k, jb, list = S.jobs.slice(), demoted = false;
    for (k = 0; k < list.length; k++) {   // a waited-for job no gear asked for this frame: the gear has left that look
      jb = list[k];
      if (jb.done || jb.prio !== 0 || jb.want === S.frame) continue;
      if (jb.ask === S.frame) { jb.prio = 1; demoted = true; } else cancelJob(jb);   // (unless prewarm still wants it)
    }
    if (demoted) sortJobs();
    list = S.jobs.slice();
    if (!list.length) return;
    var bud = list[0].prio === 0 ? clamp(dt * 0.5, 6, 40) : clamp(dt * 0.25, 3, 30), blurs = 0;
    for (k = 0; k < list.length; k++) if (list[k].isBlur && list[k].live && !list[k].done) blurs++;
    for (k = 0; k < list.length; k++) {
      jb = list[k];
      if (jb.done) continue;
      if (jb.prio === 0 && late(jb) && mayForce()) { var ts = performance.now(); while (!jb.done) stepJob(jb); S.syncBuilds++; S.forced++; S.forcedF = S.frame; stat('stale', ts); continue; }
      var left = bud - (performance.now() - t0);
      if (left <= 0 && k > 0) continue;
      if (!jb.live && jb.hold > S.lastNow) continue;   // held back: its gear is mid-cascade
      if (jb.isBlur && !jb.live) { if (blurs >= BLUR_LIVE) continue; blurs++; }   // blurs build two at a time: each holds two canvases while it does
      runSlice(jb, Math.max(left, 0.1));
    }
    S.jobs = S.jobs.filter(function (j) { return !j.done; });
    stat('slice', t0);
  }
  function flushCache(keep) {   // keep: the resolution whose sprites were built ahead (see preQ) and stay
    var kept = {}, kpx = 0, kmax = 0, kedge = {}, epx = 0;
    killGearCaches();
    S.jobs.slice().forEach(cancelJob);   // builds in progress hand their canvases to the pool, which is drained below
    Object.keys(S.cache).forEach(function (k) {
      var e = S.cache[k], r = e.er;
      if (keep && e.pq === keep) {
        kept[k] = e; kpx += e.px; if (e.size > kmax) kmax = e.size; e.pq = 0;
        if (r && S.edges[r.key] === r) { if (kedge[r.key]) r.refs++; else { kedge[r.key] = r; r.refs = 1; epx += r.px; } }   // its shared edge mask stays with it
      } else { kill(e.base); kill(e.blur); }
    });
    Object.keys(S.edges).forEach(function (k) { if (kedge[k] !== S.edges[k]) kill(S.edges[k].cv); });
    S.cache = kept; S.cachePx = kpx; S.edges = kedge; S.edgePx = epx; S.jobs = []; S.jobKeys = {}; S.jobPx = 0; S.shown = {};
    drainPool();
    Object.keys(S.shadow).forEach(function (k) { kill(S.shadow[k]); }); S.shadow = {};
    Object.keys(S.jewel).forEach(function (k) { kill(S.jewel[k]); }); S.jewel = {};
    Object.keys(S.pip).forEach(function (k) { kill(S.pip[k]); }); S.pip = {};
    kill(S.stars); S.stars = null; S.starPat = null;
    kill(S.scratch); kill(S.scratchE); S.scratch = null; S.scratchE = null;
    if (kmax) ensureScratch(kmax);
  }

  /* ------------------------------------------------------------------ backdrop: a jeweller's bench at night */
  function buildBackdrop(dq) {   // dq: build for that resolution and return it (a pending quality change), S.bg untouched
    var W = S.W, H = S.H, d = dq || S.dpr, cv = mk(Math.round(W * d), Math.round(H * d)), g = cv.getContext('2d'), k, rnd = rng(424242);
    g.scale(d, d);
    var diag = Math.sqrt(W * W + H * H);
    var bgG = g.createRadialGradient(W * 0.42, H * 0.4, 0, W * 0.42, H * 0.4, diag * 0.62);
    bgG.addColorStop(0, '#2a1e11'); bgG.addColorStop(0.45, '#17110a'); bgG.addColorStop(1, '#0d0a07');
    g.fillStyle = bgG; g.fillRect(0, 0, W, H);
    // warm key-light pool, upper left
    var kp = g.createRadialGradient(W * 0.12, -H * 0.18, 0, W * 0.12, -H * 0.18, diag * 0.95);
    kp.addColorStop(0, 'rgba(255,214,150,0.16)'); kp.addColorStop(0.5, 'rgba(255,190,110,0.045)'); kp.addColorStop(1, 'rgba(255,190,110,0)');
    g.fillStyle = kp; g.fillRect(0, 0, W, H);
    // engine-turned guilloche plate
    var cx = W / 2, cy = H / 2, Rg = Math.min(W, H) * 0.56;
    g.save(); g.translate(cx, cy);
    var pg = g.createRadialGradient(0, 0, 0, 0, 0, Rg * 1.1);
    pg.addColorStop(0, 'rgba(255,214,150,0.05)'); pg.addColorStop(0.85, 'rgba(255,214,150,0.03)'); pg.addColorStop(1, 'rgba(255,214,150,0)');
    g.fillStyle = pg; g.beginPath(); g.arc(0, 0, Rg * 1.1, 0, TAU); g.fill();
    function rosette(n, cr, rr, col, lw, rot) {
      g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
      for (k = 0; k < n; k++) { var a = rot + TAU * k / n, x = Math.cos(a) * cr, y = Math.sin(a) * cr; g.moveTo(x + rr, y); g.arc(x, y, rr, 0, TAU); }
      g.stroke();
    }
    rosette(96, Rg * 0.5, Rg * 0.5, 'rgba(232,186,104,0.075)', 0.6, 0);
    rosette(60, Rg * 0.78, Rg * 0.22, 'rgba(232,186,104,0.06)', 0.6, 0.03);
    rosette(48, Rg * 0.28, Rg * 0.26, 'rgba(232,186,104,0.05)', 0.6, 0.1);
    g.strokeStyle = 'rgba(232,186,104,0.026)'; g.lineWidth = 0.6; g.beginPath();
    for (var r = Rg * 0.06; r < Rg * 1.06; r += Rg * 0.03) { g.moveTo(r, 0); g.arc(0, 0, r, 0, TAU); }
    g.stroke();
    g.strokeStyle = 'rgba(255,226,170,0.1)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, Rg * 1.04, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, Rg * 1.055, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(232,186,104,0.07)'; g.lineWidth = 0.8; g.beginPath();
    for (k = 0; k < 120; k++) { var ta = TAU * k / 120; g.moveTo(Math.cos(ta) * Rg * 1.005, Math.sin(ta) * Rg * 1.005); g.lineTo(Math.cos(ta) * Rg * (k % 5 === 0 ? 0.965 : 0.985), Math.sin(ta) * Rg * (k % 5 === 0 ? 0.965 : 0.985)); }
    g.stroke();
    g.restore();
    // fine grain on the bench
    for (k = 0; k < 900; k++) { g.fillStyle = 'rgba(255,230,180,' + (0.012 + rnd() * 0.02) + ')'; g.fillRect(rnd() * W, rnd() * H, 1, 1); }
    // vignette, and fade the top/bottom edges into the page so the stage has no seam
    var vg = g.createRadialGradient(cx, cy, Math.min(W, H) * 0.3, cx, cy, diag * 0.62);
    vg.addColorStop(0, 'rgba(8,6,4,0)'); vg.addColorStop(1, 'rgba(8,6,4,0.8)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    var fh = Math.min(26, H * 0.08), tg = g.createLinearGradient(0, 0, 0, fh);
    tg.addColorStop(0, 'rgba(13,10,7,1)'); tg.addColorStop(1, 'rgba(13,10,7,0)'); g.fillStyle = tg; g.fillRect(0, 0, W, fh);
    var bg2 = g.createLinearGradient(0, H - fh, 0, H); bg2.addColorStop(0, 'rgba(13,10,7,0)'); bg2.addColorStop(1, 'rgba(13,10,7,1)'); g.fillStyle = bg2; g.fillRect(0, H - fh, W, fh);
    if (dq) return cv;
    kill(S.bg); S.bg = cv;
  }
  function initMotes() {
    var rnd = rng(99), m = [], k;
    for (k = 0; k < 34; k++) m.push({ x: rnd(), y: rnd(), vx: (rnd() - 0.3) * 0.006, vy: -0.002 - rnd() * 0.006, r: 0.7 + rnd() * 1.7, ph: rnd() * TAU, sp: 0.4 + rnd() * 1.1, a: 0.18 + rnd() * 0.5 });
    S.motes = m;
  }

  /* ------------------------------------------------------------------ layouts (fixed gear positions) */
  var FAM = {
    main:  { alt: 0, dmin: 16, dmax: 150, centre: true },
    heart: { alt: 0, dmin: 44, dmax: 80, fixed: 1 },
    lungs: { alt: 1, dmin: 36, dmax: 70, fixed: 1 },
    larm:  { alt: 1, dmin: 24, dmax: 54, sign: 1, fixed: 1 },
    rarm:  { alt: 1, dmin: 24, dmax: 54, sign: -1, fixed: 1 },
    legs:  { alt: 1, dmin: 28, dmax: 60, phi: [50, 130], fixed: 1 },
    head:  { alt: 0, dmin: 50, dmax: 90, fine: 1.45, shrink: 0.86, fixed: 1 }
  };
  function trainList(tid) { return tid === 'main' ? BAL.GEARS : (BAL.TRAINS ? BAL.TRAINS[tid] : null); }
  /* drawn tooth counts: monotonic in BAL teeth with a minimum step, so a bigger gear is always visibly bigger
     and every gear in a train shares one circular pitch (that is what makes neighbours mesh) */
  function drawnTeeth(tid, list) {
    var out = [], fine = (FAM[tid] && FAM[tid].fine) || 1;
    for (var k = 0; k < list.length; k++) {
      var n = Math.round((S.map.a + S.map.b * list[k].teeth) * fine);
      if (k > 0 && n < out[k - 1] + 2) n = out[k - 1] + 2;
      out.push(Math.max(10, n));
    }
    return out;
  }
  /* ---------------------------------------------------------------- the main spiral
     Eight gears on a deterministic outward spiral. The Heart sits exactly at the stage centre, which is also
     the pole of the spiral: gear k stands a fixed angle further round the Heart than gear k-1 and meshes it
     (centre distance = sum of pitch radii), so the chain winds outward like a nautilus. Tooth counts grow by a
     steady ratio (about 1.19) and share one circular pitch, so every neighbour interlocks.
     The orientation is chosen once, for the whole range of phone stages (SPIRAL.reps), and never changes with
     the stage size, so every gear has the same place on every device and through every resize. The figure is
     scaled to fit the stage; when that would shrink the Heart below SPIRAL.heart CSS px (portrait phones: the
     stage is wide and short), the scale is held there and the outermost gears run off the stage edge instead. */
  var SPIRAL = {
    n0: 16, q: 1.19, advMax: 58, advMin: 50, heart: 34, pad: 7, gap: 1.0,
    reps: [[360, 240], [360, 280], [390, 260], [390, 320], [430, 300], [430, 360], [480, 300], [480, 350]]
  };
  function mainTeeth(n) {
    var out = [], k;
    for (k = 0; k < n; k++) { var v = Math.round(SPIRAL.n0 * Math.pow(SPIRAL.q, k)); if (k > 0 && v < out[k - 1] + 2) v = out[k - 1] + 2; out.push(v); }
    return out;
  }
  /* polar chain about the Heart, in pitch units (module 1). null when a gear would foul one it does not mesh. */
  function spiralChain(rad, adv) {
    var n = rad.length, xs = [0], ys = [0], rho = [0], th = 0, i, j, clr = 2 * ADDEN + SPIRAL.gap;
    if (n > 1) { rho[1] = rad[0] + rad[1]; xs[1] = rho[1]; ys[1] = 0; }
    for (i = 2; i < n; i++) {
      var d = rad[i - 1] + rad[i], p = rho[i - 1], disc = d * d - p * p * Math.sin(adv) * Math.sin(adv);
      if (disc < 0) return null;
      rho[i] = p * Math.cos(adv) + Math.sqrt(disc); th += adv;
      xs[i] = rho[i] * Math.cos(th); ys[i] = rho[i] * Math.sin(th);
      for (j = 0; j < i - 1; j++) {
        var dx = xs[i] - xs[j], dy = ys[i] - ys[j], need = rad[i] + rad[j] + clr;
        if (dx * dx + dy * dy < need * need) return null;
      }
    }
    /* one more, virtual step: where the spiral would carry on, for the engraved guide line */
    var dn = rad[n - 1] * (1 + SPIRAL.q), pn = rho[n - 1], dsc = dn * dn - pn * pn * Math.sin(adv) * Math.sin(adv);
    var rn = dsc > 0 ? pn * Math.cos(adv) + Math.sqrt(dsc) : pn * 1.3;
    return { xs: xs, ys: ys, ex: rn * Math.cos(th + adv), ey: rn * Math.sin(th + adv) };
  }
  function spiralFit(rad, pl, W, H) {   // largest scale that keeps every gear inside, the Heart pinned at the centre
    var sc = 1e9, cx = W / 2, cy = H / 2, pad = SPIRAL.pad, q;
    for (q = 0; q < rad.length; q++) {
      var ro = rad[q] + ADDEN, x = pl.px[q], y = pl.py[q];
      sc = Math.min(sc, (cx - pad) / Math.max(1e-6, ro - x), (W - cx - pad) / Math.max(1e-6, ro + x),
        (cy - pad) / Math.max(1e-6, ro - y), (H - cy - pad) / Math.max(1e-6, ro + y));
    }
    return sc;
  }
  var DISC = (function () { var o = [], ga = PI * (3 - Math.sqrt(5)), k; for (k = 0; k < 40; k++) { var r = Math.sqrt((k + 0.5) / 40); o.push(Math.cos(k * ga) * r, Math.sin(k * ga) * r); } return o; })();
  function spiralLayout(N) {
    var rad = N.map(function (v) { return v / 2; }), n = N.length, pad = SPIRAL.pad, i;
    var floorSc = SPIRAL.heart / (rad[0] + ADDEN), area = 0;
    for (i = 0; i < n; i++) area += rad[i] * rad[i];
    function place(ch, rot, mir) {
      var c = Math.cos(rot), s = Math.sin(rot), px = [], py = [];
      for (var q = 0; q < n; q++) { px.push(ch.xs[q] * c - mir * ch.ys[q] * s); py.push(ch.xs[q] * s + mir * ch.ys[q] * c); }
      return { px: px, py: py, ex: ch.ex * c - mir * ch.ey * s, ey: ch.ex * s + mir * ch.ey * c };
    }
    function visScore(pl, W, H) {   // consecutive inner gears wholly on stage first, then visible gear area
      var sc = Math.max(floorSc, spiralFit(rad, pl, W, H)), cx = W / 2, cy = H / 2, full = 0, run = true, va = 0;
      for (var q = 0; q < n; q++) {
        var ro = (rad[q] + ADDEN) * sc, x = cx + pl.px[q] * sc, y = cy + pl.py[q] * sc, inside = 0;
        for (var m = 0; m < DISC.length; m += 2) {
          var sx = x + DISC[m] * ro, sy = y + DISC[m + 1] * ro;
          if (sx >= pad && sx <= W - pad && sy >= pad && sy <= H - pad) inside++;
        }
        var f = inside / (DISC.length / 2);
        if (run && f > 0.999) full++; else run = false;
        va += f * rad[q] * rad[q];
      }
      return full * 10 + 4 * va / area;
    }
    /* the tightest valid winding, and the orientation that does best across the representative stages: the
       weakest stage counts double, so no common phone is sacrificed for the others */
    var best = null, adv, rd, mi, tried = 0, k;
    for (adv = SPIRAL.advMax; adv >= SPIRAL.advMin && tried < 2; adv -= 2) {
      var ch = spiralChain(rad, adv * PI / 180);
      if (!ch) continue;
      tried++;
      for (rd = 0; rd < 360; rd += 3) for (mi = -1; mi <= 1; mi += 2) {
        var pl = place(ch, rd * PI / 180, mi), tot = 0, worst = 1e9;
        for (k = 0; k < SPIRAL.reps.length; k++) { var v = visScore(pl, SPIRAL.reps[k][0], SPIRAL.reps[k][1]); tot += v; if (v < worst) worst = v; }
        var score = tot + worst;
        if (!best || score > best.score + 1e-9) best = { score: score, pl: pl, adv: adv, rot: rd, mir: mi };
      }
    }
    return best;
  }

  function computeLayout(tid) {
    var list = trainList(tid), W = S.W, H = S.H;
    if (!list || !list.length || W < 20 || H < 20) return null;
    if (tid === 'main') return computeMain(list, W, H);
    var fam = FAM[tid] || FAM.main, N = drawnTeeth(tid, list), n = N.length, ADD = ADDEN;
    var rad = N.map(function (v) { return v / 2; });
    var pad = Math.max(12, Math.min(W, H) * 0.055);
    var i, j;
    function fit(xs, ys, cnt) {   // best scale for gears 0..cnt-1; the Heart stays near the centre when fam.centre
      var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, q;
      for (q = 0; q < cnt; q++) {
        var ro = rad[q] + ADD;
        if (xs[q] - ro < minX) minX = xs[q] - ro; if (xs[q] + ro > maxX) maxX = xs[q] + ro;
        if (ys[q] - ro < minY) minY = ys[q] - ro; if (ys[q] + ro > maxY) maxY = ys[q] + ro;
      }
      var sc, hx, hy;
      if (fam.centre) {
        var Lx = -minX, Rx = maxX, Ly = -minY, Ry = maxY, dxm = W * (S.tol + Math.max(0, W / H - 1) * 0.35), dym = H * (S.tol + Math.max(0, H / W - 1) * 0.35);
        hx = clamp(pad + (W - 2 * pad) * Lx / (Lx + Rx), W / 2 - dxm, W / 2 + dxm);
        hy = clamp(pad + (H - 2 * pad) * Ly / (Ly + Ry), H / 2 - dym, H / 2 + dym);
        sc = Math.min((hx - pad) / Lx, (W - pad - hx) / Rx, (hy - pad) / Ly, (H - pad - hy) / Ry);
      } else {
        sc = Math.min((W - 2 * pad) / (maxX - minX), (H - 2 * pad) / (maxY - minY));
        hx = W / 2 - (minX + maxX) / 2 * sc; hy = H / 2 - (minY + maxY) / 2 * sc;
      }
      return { sc: sc, hx: hx, hy: hy };
    }
    /* the chosen directions are cached per train; a small resize (URL bar, rotation jitter) only refits the scale */
    var aspect = W / H, dc = S.dirs[tid], beam = [];
    if (dc && Math.abs(Math.log(aspect / dc.aspect)) < 0.12) beam = [{ xs: dc.xs, ys: dc.ys, ph: dc.ph }];
    else {
      /* beam search over the direction of each successive gear: always turning the same way (or alternating, for
         zig-zag trains), never overlapping a non-neighbour, maximising the fitted scale */
      var p0 = fam.phi ? fam.phi[0] : 0, p1 = fam.phi ? fam.phi[1] : 358, pstep = fam.phi ? 5 : 8;
      var signs = fam.sign ? [fam.sign] : [1, -1], si, p, mg, m0;
      for (si = 0; si < signs.length; si++) for (p = p0; p <= p1; p += pstep) for (m0 = fam.fixed ? fam.dmin : 0; m0 <= (fam.fixed ? fam.dmax : 0); m0 += 4) {
        var a0 = p * PI / 180;
        beam.push({ xs: [0, (rad[0] + rad[1]) * Math.cos(a0)], ys: [0, (rad[0] + rad[1]) * Math.sin(a0)], ph: [0, a0], sg: signs[si], mg: m0, sc: 0 });
      }
      var BEAM = 1100, k;
      for (i = 2; i < n; i++) {
        var next = [];
        for (k = 0; k < beam.length; k++) {
          var st = beam[k], sgn = fam.alt ? (i % 2 === 0 ? st.sg : -st.sg) : st.sg;
          for (mg = fam.fixed ? st.mg : fam.dmin; mg <= (fam.fixed ? st.mg : fam.dmax); mg += 5) {
            var cur = st.ph[i - 1] + sgn * mg * PI / 180, dist = rad[i - 1] + rad[i];
            var x = st.xs[i - 1] + dist * Math.cos(cur), y = st.ys[i - 1] + dist * Math.sin(cur), ok = true;
            for (j = 0; j < i - 1; j++) {
              var dx = x - st.xs[j], dy = y - st.ys[j], need = rad[i] + rad[j] + 2.6;
              if (dx * dx + dy * dy < need * need) { ok = false; break; }
            }
            if (!ok) continue;
            var ns = { xs: st.xs.concat(x), ys: st.ys.concat(y), ph: st.ph.concat(cur), sg: st.sg, mg: st.mg, sc: 0 };
            ns.sc = fit(ns.xs, ns.ys, i + 1).sc;
            next.push(ns);
          }
        }
        next.sort(function (u, v) { return v.sc - u.sc; });
        beam = next.slice(0, BEAM);
        if (!beam.length) break;
      }

    }
    var best = null;
    if (beam.length && beam[0].xs.length === n) {
      var f = fit(beam[0].xs, beam[0].ys, n);
      best = { sc: f.sc, hx: f.hx, hy: f.hy, xs: beam[0].xs, ys: beam[0].ys, ph: beam[0].ph };
      if (!dc || beam.length > 1 || beam[0].xs !== dc.xs) S.dirs[tid] = { aspect: aspect, xs: best.xs, ys: best.ys, ph: best.ph };
    }
    if (!best) {   // cannot happen with sane data; fall back to a straight chain
      var x0 = 0, sc2;
      best = { xs: [], ys: [], ph: [] };
      for (i = 0; i < n; i++) { if (i > 0) x0 += rad[i - 1] + rad[i]; best.xs.push(x0); best.ys.push(0); best.ph.push(0); }
      sc2 = (W - 2 * pad) / (x0 + rad[0] + rad[n - 1] + 2 * ADD);
      best.sc = sc2; best.hx = pad + (rad[0] + ADD) * sc2; best.hy = H / 2;
    }
    var sc3 = best.sc * (fam.shrink || 1);
    if (fam.shrink) {   // keep the shrunken cluster centred
      var cxm = 0, cym = 0; for (i = 0; i < n; i++) { cxm += best.xs[i]; cym += best.ys[i]; } cxm /= n; cym /= n;
      best.hx = W / 2 - cxm * sc3; best.hy = H / 2 - cym * sc3;
    }
    /* gear 0 is the one a new train starts with: keep it well clear of the stage edge (and of the faded rims) */
    var want = Math.max(18, Math.min(W, H) * 0.1), x0 = best.hx + best.xs[0] * sc3, y0 = best.hy + best.ys[0] * sc3, ro0 = (rad[0] + ADD) * sc3;
    var m0 = Math.min(x0 - ro0, W - x0 - ro0, y0 - ro0, H - y0 - ro0);
    if (m0 < want) {   // shrink the whole train about the stage centre until it is
      var dxc = x0 - W / 2, dyc = y0 - H / 2, f = 1, lo2 = 0.6, hi2 = 1, it2;
      for (it2 = 0; it2 < 18; it2++) {
        f = (lo2 + hi2) / 2;
        var xx = W / 2 + dxc * f, yy = H / 2 + dyc * f, rr = ro0 * f;
        if (Math.min(xx - rr, W - xx - rr, yy - rr, H - yy - rr) >= want) lo2 = f; else hi2 = f;
      }
      f = lo2;
      best.hx = W / 2 + (best.hx - W / 2) * f; best.hy = H / 2 + (best.hy - H / 2) * f; sc3 *= f;
    }
    var gx = [], gy = [];
    for (i = 0; i < n; i++) { gx.push(best.hx + best.xs[i] * sc3); gy.push(best.hy + best.ys[i] * sc3); }
    return makeLayout(tid, N, rad, gx, gy, best.ph, sc3, W, H);
  }
  function makeLayout(tid, N, rad, gxs, gys, ph, sc3, W, H) {
    var gears = [], oPrev = 0, n = N.length, i;
    var lx = W * 0.5 - W * 0.62, ly = H * 0.5 - H * 0.8, ld = Math.sqrt(W * W + H * H);
    for (i = 0; i < n; i++) {
      var o;
      if (i === 0) o = -PI / 2;
      else {   // rest pose: with every phase at 0 all neighbours interlock
        var al = ph[i], uA = frac((al - oPrev) * N[i - 1] / TAU);
        o = al + PI - (0.5 - uA) * TAU / N[i];
      }
      oPrev = o;
      var gx = gxs[i], gy = gys[i];
      var dl = Math.sqrt((lx - gx) * (lx - gx) + (ly - gy) * (ly - gy));
      gears.push({
        x: gx, y: gy, r: rad[i] * sc3, ro: (rad[i] + ADDEN) * sc3, N: N[i], o: o, dir: (i % 2 === 0) ? 1 : -1,
        la: Math.atan2(ly - gy, lx - gx), li: clamp(1.12 - dl / (ld * 1.9), 0.62, 1.05), style: styleFor(tid, i), mm: sc3
      });
      visAnchor(gears[i], W, H);
    }
    return { gears: gears, scale: sc3, W: W, H: H };
  }
  /* how much of a gear is on the stage, and the centre of that visible part (an on-screen anchor for effects) */
  function visAnchor(g, W, H) {
    var m = 4, inside = 0, sx = 0, sy = 0, k;
    for (k = 0; k < DISC.length; k += 2) {
      var x = g.x + DISC[k] * g.ro, y = g.y + DISC[k + 1] * g.ro;
      if (x >= m && x <= W - m && y >= m && y <= H - m) { inside++; sx += x; sy += y; }
    }
    g.vis = inside / (DISC.length / 2);
    if (g.vis > 0.999 || !inside) { g.ax = clamp(g.x, m, W - m); g.ay = clamp(g.y, m, H - m); }
    else { g.ax = sx / inside; g.ay = sy / inside; }
  }
  function computeMain(list, W, H) {
    var N = mainTeeth(list.length), rad = N.map(function (v) { return v / 2; }), n = N.length, i;
    var best = S.spiral && S.spiral.n === n ? S.spiral.best : null;
    if (!best) { best = spiralLayout(N); S.spiral = { n: n, best: best }; }
    if (!best) return null;
    var sc = Math.max(SPIRAL.heart / (rad[0] + ADDEN), spiralFit(rad, best.pl, W, H));   // the scale is refit to every stage
    var gx = [], gy = [], ph = [0];
    for (i = 0; i < n; i++) { gx.push(W / 2 + best.pl.px[i] * sc); gy.push(H / 2 + best.pl.py[i] * sc); }
    for (i = 1; i < n; i++) ph.push(Math.atan2(gy[i] - gy[i - 1], gx[i] - gx[i - 1]));
    var L = makeLayout('main', N, rad, gx, gy, ph, sc, W, H);
    /* the engraved spiral the gears stand on: a smooth curve through every arbor, carried one step past the last */
    var gp = [];
    for (i = 0; i < n; i++) gp.push([gx[i], gy[i]]);
    gp.push([W / 2 + best.pl.ex * sc, H / 2 + best.pl.ey * sc]);
    L.guide = gp;
    L.adv = best.adv;
    return L;
  }
  function layoutOf(tid) {
    var L = S.layouts[tid];
    if (!L || L.W !== S.W || L.H !== S.H) { L = computeLayout(tid); S.layouts[tid] = L; }
    return L;
  }

  /* ------------------------------------------------------------------ per-gear runtime state */
  function getGS(tid, i) {
    var k = tid + ':' + i, g = S.gs[k];
    if (!g) { g = S.gs[k] = { disp: 0, init: false, blur: 0, pa: i * 1.7, lvl: 0, temper: 0, pulse: 0, pop: 1, state: '', stateT: 0, vis: 0, lg: -Infinity, flash: 0 }; }
    return g;
  }
  function gearTrainActive(s, tid) {
    if (tid === 'main') return true;
    if (I.sim && I.sim.trainActive) { try { return !!I.sim.trainActive(s, tid); } catch (e) { /* fall through */ } }
    var idx = -1; for (var k = 0; k < BAL.PARTS.length; k++) if (BAL.PARTS[k].id === tid) idx = k;
    return idx >= 0 && s.built > idx;
  }
  function gearUsable(s, tid, i) {
    if (I.sim && I.sim.usable) { try { return !!I.sim.usable(s, tid, i); } catch (e) { /* fall through */ } }
    return true;
  }
  function gearUnlocked(s, tid, i) {
    if (I.sim && I.sim.unlocked) { try { return !!I.sim.unlocked(s, tid, i); } catch (e) { /* fall through */ } }
    if (i === 0) return true;
    var arr = s.trains && s.trains[tid]; if (!arr || !arr[i - 1]) return false;
    return arr[i - 1].lvl >= (tid === 'main' ? BAL.UNLOCK_LVL : BAL.TRAIN_UNLOCK_LVL);
  }
  function speedLog(s, tid, i, g) {   // log10 of revolutions per real second
    var lg = -Infinity;
    try {
      if (I.sim && I.sim.speed) lg = bnLog(I.sim.speed(s, tid, i));
      else if (g && g.lvl > 0) {
        var list = trainList(tid), def = list && list[i];
        if (def) {
          var sp = def.baseSpeed * g.lvl * Math.pow(1 + numOf(g.teeth), BAL.TEETH_EXP || 0.8);
          if (tid === 'main' && i === 0 && !s.pawl) sp *= (s.crank ? s.crank.momentum : 0) * ((BAL.CRANK && BAL.CRANK.speed) || 1);
          lg = sp > 0 ? Math.log10(sp) : -Infinity;
        }
      }
    } catch (e) { lg = -Infinity; }
    if (lg > -Infinity && I.sim && I.sim.timeMul) {
      try { var tm = numOf(I.sim.timeMul(s, tid)); if (tm > 0) lg += Math.log10(tm); } catch (e2) { /* ignore */ }
    }
    return lg;
  }

  /* ------------------------------------------------------------------ drawing the gears */
  function blit(main, src, n, x, y, sc, alpha) {
    var d = S.dpr, s = n * sc, px = Math.round(x * d - s / 2), py = Math.round(y * d - s / 2);
    main.globalAlpha = alpha;
    if (sc !== 1 && src.width > n) {   // a scaled draw filters half a pixel past the source rect: keep that seam clear of stale pixels
      var sg = src.getContext('2d'); sg.clearRect(n, 0, 1, n + 1); sg.clearRect(0, n, n + 1, 1);
    }
    if (sc === 1) main.drawImage(src, 0, 0, n, n, px, py, n, n); else main.drawImage(src, 0, 0, n, n, px, py, s, s);
    main.globalAlpha = 1;
  }
  /* the part of a sprite blitted at (x, y) that lands on the canvas, in sprite pixels; null when all of it does.
     Outer spiral gears run off the stage, so their per-frame compositing is clipped to what can be seen. */
  function visRect(n, x, y, sc) {
    if (sc !== 1 || !S.canvas) return null;
    var d = S.dpr, px = Math.round(x * d - n / 2), py = Math.round(y * d - n / 2), cw = S.canvas.width, chh = S.canvas.height;
    var x0 = Math.max(0, -px - 1), y0 = Math.max(0, -py - 1), x1 = Math.min(n, cw - px + 1), y1 = Math.min(n, chh - py + 1);
    if (x0 <= 0 && y0 <= 0 && x1 >= n && y1 >= n) return null;
    return [x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)];
  }
  function clipTo(g, vr) { g.save(); if (vr) { g.beginPath(); g.rect(vr[0], vr[1], vr[2], vr[3]); g.clip(); } }

  /* Per-gear screen-space caches, kept on the layout gear. The lamp light and the rim light are fixed in screen space
     for a gear (its lamp angle never changes), so each is resampled once at the sprite's size instead of being drawn
     rotated and scaled in every compose; the blurred disc does not turn at all, so it is kept already lit. Each is an
     exact replay of the draw it replaces, onto a clear canvas, then blitted at an integer offset (a straight copy).
     All of them are dropped on a resize, a quality change or a train switch, and counted in S.gcPx. */
  var GC_AGE = 30;
  function gearCache(Gp, name, n, key, paint) {
    var gc = Gp._gc || (Gp._gc = {}), e = gc[name];
    if (e && e.key === key && e.cv) { e.f = S.frame; return e.cv; }
    if (!e) { e = gc[name] = { cv: null, key: null }; S.gcList.push(e); }
    e.f = S.frame;
    var g;
    if (!e.cv || e.cv.width !== n) {
      if (e.cv) { S.gcPx -= e.cv.width * e.cv.height; give(e.cv); }
      e.cv = take(n, 'gear'); S.gcPx += n * n; g = e.cv.getContext('2d'); makeRoom(null);
    } else {
      g = e.cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, n, n);
    }
    e.key = key; paint(g, n, n / 2);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    return e.cv;
  }
  function ageGearCaches() {   // a cache not used for GC_AGE frames (the gear went fully blurred, or stopped re-composing) is freed
    for (var k = 0; k < S.gcList.length; k++) {
      var e = S.gcList[k];
      if (e.cv && S.frame - e.f > GC_AGE) { S.gcPx -= e.cv.width * e.cv.height; give(e.cv); e.cv = null; e.key = null; }   // to the pool: a reset wants it back
    }
    var L = S.layouts[S.train];
    if (L) L.gears.forEach(function (Gp) {
      var cc = Gp._cc;
      if (cc && cc.cv && S.frame - (cc.f || 0) > GC_AGE) { S.gcPx -= cc.cv.width * cc.cv.height; kill(cc.cv); Gp._cc = null; }
    });
  }
  function killGearCaches() {
    for (var k = 0; k < S.gcList.length; k++) { var e = S.gcList[k]; if (e.cv) kill(e.cv); e.cv = null; e.key = null; }
    S.gcList = []; S.gcPx = 0;
    Object.keys(S.layouts).forEach(function (t) {
      var L = S.layouts[t]; if (!L) return;
      L.gears.forEach(function (Gp) { Gp._gc = null; if (Gp._cc && Gp._cc.cv) kill(Gp._cc.cv); Gp._cc = null; });
    });
  }
  function lampLight(Gp, pal, n) {
    return gearCache(Gp, 'lt', n, pal.id + '|' + Gp.la, function (g, n2, c) { g.translate(c, c); g.rotate(Gp.la); g.drawImage(getLight(pal), -c, -c, n2, n2); });
  }
  function rimLight(Gp, pal, n) {
    return gearCache(Gp, 'el', n, pal.id + '|' + Gp.la, function (g, n2, c) { g.translate(c, c); g.rotate(Gp.la); g.drawImage(getEdgeLight(pal), -c, -c, n2, n2); });
  }
  function litBlur(Gp, en, pal) {   // the first three steps of composeBlur, which do not change while the gear spins
    return gearCache(Gp, 'lb', en.size, en.id + '|' + pal.id + '|' + Gp.li + '|' + Gp.la, function (g, n, c) {
      g.drawImage(en.blur, 0, 0);
      g.globalCompositeOperation = 'source-atop'; g.globalAlpha = Gp.li * 1.08;
      g.save(); g.translate(c, c); g.rotate(Gp.la); g.drawImage(getLight(pal), -c, -c, n, n); g.restore();
    });
  }
  function composeCrisp(en, pal, ang, Gp, now, gi, flash, vr) {
    var n = en.size, c = en.c, g = S.scratch.getContext('2d'), ge = S.scratchE.getContext('2d'), li = Gp.li;
    var lt = lampLight(Gp, pal, n), el = rimLight(Gp, pal, n);
    clipTo(g, vr); clipTo(ge, vr);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, n, n);
    g.save(); g.translate(c, c); g.rotate(ang); g.drawImage(en.base, -c, -c); g.restore();
    g.globalCompositeOperation = 'source-atop'; g.globalAlpha = li;
    g.drawImage(lt, 0, 0);
    if (pal.kind === 'star') drawStars(g, n, now, gi, vr);
    if (flash > 0.01) { g.globalAlpha = flash * 0.55; g.fillStyle = 'rgb(' + pal.rim.map(Math.round).join(',') + ')'; g.fillRect(0, 0, n, n); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    ge.globalAlpha = 1; ge.globalCompositeOperation = 'source-over'; ge.clearRect(0, 0, n, n);
    ge.save(); ge.translate(c, c); ge.rotate(ang); ge.drawImage(en.edge, -c, -c); ge.restore();
    ge.globalCompositeOperation = 'source-in';
    ge.drawImage(el, 0, 0);
    ge.globalCompositeOperation = 'source-over';
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = pal.edge * li;
    g.drawImage(S.scratchE, 0, 0, n, n, 0, 0, n, n);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.restore(); ge.restore();
  }
  /* The two drifting star layers, laid source-atop over the lit metal. Two source-atop layers in a row equal one
     source-atop of the two stacked source-over, so they are stacked in scratchE (free at this point of a compose)
     and laid over in one straight blit: a pattern fill costs about half as much over a clear canvas as atop. */
  function drawStars(g, n, now, gi, vr) {
    getStars();
    var tile = S.stars.width, t = now * 0.001, ox = (t * 9 + gi * 37) % tile, oy = (t * 4 + gi * 91) % tile, l = S.scratchE.getContext('2d');
    clipTo(l, vr);
    l.globalAlpha = 1; l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, n, n);
    l.save(); l.translate(ox, oy); l.fillStyle = S.starPat; l.fillRect(-ox, -oy, n, n); l.restore();
    l.save(); l.globalAlpha = 0.35 + 0.35 * Math.sin(t * 1.7 + gi); l.translate(-oy * 0.6 + 40, ox * 0.5 + 17); l.fillStyle = S.starPat; l.fillRect(oy * 0.6 - 40, -ox * 0.5 - 17, n, n);
    l.restore(); l.restore();
    g.save(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-atop'; g.drawImage(S.scratchE, 0, 0, n, n, 0, 0, n, n); g.restore();
  }
  function composeBlur(en, pal, Gp, pa, now, gi, intensity, flash, vr) {
    var n = en.size, c = en.c, g = S.scratch.getContext('2d'), lb = litBlur(Gp, en, pal);
    clipTo(g, vr);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, n, n);
    g.drawImage(lb, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    if (pal.kind === 'star') drawStars(g, n, now, gi, vr);
    var st = getStreaks(pal), sh = 0.82 + 0.18 * Math.sin(now * 0.011 + gi * 2.1);
    g.globalAlpha = clamp(1.0 * intensity * sh, 0, 1);
    g.save(); g.translate(c, c); g.rotate(pa); g.drawImage(st, -c, -c, n, n); g.restore();
    g.globalAlpha = clamp(0.75 * intensity * (1.7 - sh), 0, 1);
    g.save(); g.translate(c, c); g.rotate(-pa * 0.57 + 2.1); g.scale(0.82, 0.82); g.drawImage(st, -c, -c, n, n); g.restore();
    if (flash > 0.01) { g.globalAlpha = flash * 0.4; g.fillStyle = 'rgb(' + pal.rim.map(Math.round).join(',') + ')'; g.fillRect(0, 0, n, n); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.restore();
  }

  function lockGlyph(ctx, x, y, u, a, t) {
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = a;
    var w = u * 1.0, h = u * 0.78, top = -u * 0.1;
    ctx.lineWidth = Math.max(1, u * 0.22); ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.arc(0.5, top - u * 0.02 + 0.8, u * 0.4, PI, 0); ctx.lineTo(u * 0.4 + 0.5, top + 0.8); ctx.moveTo(-u * 0.4 + 0.5, top + 0.8); ctx.lineTo(-u * 0.4 + 0.5, top + 0.8 - u * 0.0); ctx.stroke();
    ctx.strokeStyle = '#c8a45a'; ctx.beginPath(); ctx.arc(0, top - u * 0.02, u * 0.4, PI, 0); ctx.lineTo(u * 0.4, top); ctx.moveTo(-u * 0.4, top - u * 0.02); ctx.lineTo(-u * 0.4, top); ctx.stroke();
    var gr = ctx.createLinearGradient(-w / 2, top, w / 2, top + h);
    gr.addColorStop(0, '#f1d589'); gr.addColorStop(0.5, '#b88a34'); gr.addColorStop(1, '#6a4814');
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.rect(-w / 2 + 0.8, top + 0.8, w, h); ctx.fill();
    ctx.fillStyle = gr; ctx.beginPath(); ctx.rect(-w / 2, top, w, h); ctx.fill();
    ctx.fillStyle = '#2a1a06'; ctx.beginPath(); ctx.arc(0, top + h * 0.38, u * 0.11, 0, TAU); ctx.fill(); ctx.fillRect(-u * 0.04, top + h * 0.38, u * 0.08, u * 0.24);
    var gl = (Math.sin(t * 0.0016) * 0.5 + 0.5);
    ctx.globalAlpha = a * 0.7 * gl; ctx.fillStyle = '#fff6d0'; ctx.fillRect(-w / 2 + u * 0.12 + gl * w * 0.6, top, u * 0.1, h);
    ctx.restore();
  }

  function drawPips(ctx, g, s, tid, i, Gp, lvl, capN, now, alpha) {
    var R = Gp.r;
    if (R < 12) return;
    var K = R < 22 ? 8 : 12, lit, full = false;
    if (tid === 'main') { lit = Math.ceil(K * clamp(lvl / Math.max(1, capN), 0, 1)); full = lvl >= capN; }
    else { lit = lvl % K; if (lit === 0 && lvl > 0) { lit = K; full = true; } }
    var pr = Math.max(1.5, R * 0.036), rp = R * 0.315, d = S.dpr, rpx = Math.max(1, Math.round(pr * d)), k;
    var pl = getPip(true, rpx), pd = getPip(false, rpx), hn = pl.width / 2, hd = pd.width / 2;
    var pulse = full ? 0.75 + 0.25 * Math.sin(now * 0.005) : 1;
    var fl = 1;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (k = 0; k < K; k++) {
      var a = -PI / 2 + TAU * k / K, px = Math.round((Gp.x + Math.cos(a) * rp) * d), py = Math.round((Gp.y + Math.sin(a) * rp) * d);
      if (k < lit) { ctx.globalAlpha = alpha * pulse * fl; ctx.drawImage(pl, px - hn, py - hn); }
      else { ctx.globalAlpha = alpha; ctx.drawImage(pd, px - hd, py - hd); }
    }
    ctx.restore();
  }

  function drawGear(ctx, s, tid, i, Gp, gs, pal, now, dt, reduced) {
    var d = S.dpr, Rpx = Math.max(6, Math.round(Gp.r * d)), seed = hashStr(tid + i);
    var arr = s.trains && s.trains[tid], g = arr && arr[i];
    var state = gs.state, en, sc = 1;
    var ox = -Math.cos(Gp.la) * (Gp.r * 0.075 + 2.2), oy = -Math.sin(Gp.la) * (Gp.r * 0.075 + 2.2);

    var slot = tid + ':' + i, shw = S.shown[slot], hold = false;
    if (state === 'owned') {
      var spec = { kind: 'crisp', N: Gp.N, R: Rpx, pal: pal, style: Gp.style, seed: seed }, key = spriteKey(spec);
      en = S.cache[key];
      /* A gear whose wanted look changed twice within QUICK ms is in a Temper cascade (the auto-buyers walk a gear up a
         metal a step, 50 ms): a build for the look it wants now is held back BUILD_HOLD ms, by when the gear has left
         it and the job is cancelled having cost nothing. The same for the metal a reset drops it to, once a reset has
         been seen to set off such a walk (gs.casc; forgotten when one does not). A single change (a Temper by hand,
         a gear bought, a reset with nothing buying back) builds at once, as before. Either way a look that stays
         wanted is on show no later than JOB_STALE allows. */
      if (gs.wantKey !== key) {
        var rk = MAIN_PAL.indexOf(pal.id), since = now - (gs.wantT == null ? -1e9 : gs.wantT);
        if (gs.wantRank != null && rk < gs.wantRank) { gs.quick = since < QUICK || gs.casc === true; gs.dropped = true; }
        else { gs.quick = since < QUICK; if (gs.dropped) { gs.casc = gs.quick; gs.dropped = false; } }
        gs.wantT = now; gs.wantKey = key; gs.wantRank = rk;
      }
      if (!en) {
        /* Not built yet (a new metal, or a gear just bought): build it in the background and keep showing what this gear
           showed last frame (its previous metal, or its ghost or silhouette, with the purchase pop held back) until it
           is ready, at most JOB_STALE ms. A gear that showed nothing builds now. */
        var fb = shw && shw.f === S.frame - 1 ? S.cache[shw.key] : null;
        if (fb && (fb.kind === 'crisp' ? fb.N === spec.N && fb.R === spec.R : !reduced)) {
          var jb = startJob(key, spec, 0, fb.kind === 'crisp' && gs.blur > 0.005);
          if (gs.quick && !jb.live && jb.hold == null) jb.hold = gs.wantT + BUILD_HOLD;
          if (late(jb) && mayForce()) { finishJob(jb); en = S.cache[key]; }
          if (!en) { if (fb.kind === 'crisp') en = fb; else { state = fb.kind; gs.pop = 0.84; gs.flash = 1; gs.vis = 1; hold = true; } }
          if (!en || en === fb) { if (gs.oldSince == null) gs.oldSince = now; }
        } else en = getSprite(spec);
      } else if (shw && shw.f === S.frame - 1 && shw.key !== key) {
        var fbb = S.cache[shw.key];
        if (fbb && fbb.kind === 'crisp' && fbb.N === spec.N && fbb.R === spec.R) {
          if (gs.quick && now - gs.wantT < BUILD_HOLD) {
            /* Built, but the gear is mid-cascade and has wanted this look for less than a step: it is not put on show
               yet, exactly as if it had to be built. Otherwise which of the eight gears flash a metal in passing
               would depend on what happens to be in the cache. */
            en = fbb; if (gs.oldSince == null) gs.oldSince = now;
          } else if (!en.blur && gs.blur > 0.005 && fbb.blur) {
            /* Built, but its motion blur was dropped to make room, and this gear is at blur speed showing another
               look with its blur: the same case as a metal not built, with only the blur to build. Keep the look on
               show until it is ready (at most JOB_STALE ms), so a spinning gear is never drawn crisp for the frames
               its blur takes. */
            var bjw = startBlurJob(en, 0);
            bjw.stale = JOB_STALE;
            if (gs.quick && !bjw.live && bjw.hold == null) bjw.hold = gs.wantT + BUILD_HOLD;
            en.used = now;   // wanted: not to be evicted while its blur builds
            if (late(bjw) && mayForce()) finishJob(bjw);
            if (!en.blur) { en = fbb; if (gs.oldSince == null) gs.oldSince = now; }
          }
        }
      }
    }
    if (state === 'ghost') {
      en = getSprite({ kind: 'ghost', N: Gp.N, R: Rpx, pal: PAL.dim, style: 0, seed: 0 }); en.drawn = true;
      S.shown[slot] = { key: en.key, f: S.frame };
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (!hold) gs.ghostA = Gp.ghostA;   // a bought gear held on its ghost keeps the ghost's last look
      ctx.globalAlpha = gs.ghostA * gs.vis;
      var ga = Gp.o + (reduced ? 0 : now * 0.00003 * Gp.dir);
      ctx.translate(Math.round(Gp.x * d), Math.round(Gp.y * d)); ctx.rotate(ga); ctx.drawImage(en.base, -en.c, -en.c);
      ctx.restore();
      return;
    }
    if (state === 'dim') {
      var dsp = { kind: 'dim', N: Gp.N, R: Rpx, pal: PAL.dim, style: Gp.style, seed: seed, la: Gp.la - Gp.o, o: Gp.o }, dkey = spriteKey(dsp);
      en = S.cache[dkey];
      if (!en && gs.vis < 0.2 && !reduced) {   // just revealed and fading in from nothing: build it in the background, hold the fade
        if (!late(startJob(dkey, dsp, 0, false)) || !mayForce()) { gs.vis = 0; return; }
      }
      en = en || getSprite(dsp); en.used = now; en.drawn = true; S.shown[slot] = { key: en.key, f: S.frame };
      var sh0 = getShadow(Rpx, Gp.N);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 0.5 * gs.vis; ctx.drawImage(sh0, Math.round((Gp.x + ox) * d - sh0.width / 2), Math.round((Gp.y + oy) * d - sh0.height / 2));
      ctx.globalAlpha = gs.vis; ctx.drawImage(en.base, Math.round(Gp.x * d) - en.c, Math.round(Gp.y * d) - en.c);   // already turned to Gp.o
      ctx.restore();
      /* the lock sits on the hub, or on the middle of what shows when the stage edge crops the gear */
      var lu = Math.max(5, Math.min(Gp.r * 0.3, 16)), lx2 = Gp.vis < 0.999 ? Gp.ax : Gp.x, ly2 = Gp.vis < 0.999 ? Gp.ay : Gp.y;
      lx2 = clamp(lx2, lu + 4, S.W - lu - 4); ly2 = clamp(ly2, lu + 4, S.H - lu - 4);
      ctx.save(); ctx.setTransform(d, 0, 0, d, 0, 0); lockGlyph(ctx, lx2, ly2, lu, 0.85 * gs.vis, now); ctx.restore();
      return;
    }
    // owned
    en.used = now; en.drawn = true; S.shown[slot] = { key: en.key, f: S.frame };
    if (gs.oldSince != null && en.pal === spec.pal) {   // how long the previous look stayed on screen (profiling tools)
      var od = now - gs.oldSince, os = S.st.old || (S.st.old = { n: 0, ms: 0, max: 0 }); os.n++; os.ms += od; if (od > os.max) os.max = od; gs.oldSince = null;
    }
    pal = en.pal;   // the metal actually on show
    var rps = 0, lg = gs.lg;
    if (lg > -6) rps = Math.pow(10, Math.min(lg, 6));
    if (!gs.init) { gs.disp = g ? g.phase || 0 : 0; gs.init = true; gs.lvl = g ? g.lvl : 0; }
    gs.disp = frac(gs.disp + rps * dt);
    if (rps * (BAL.STEP || 0.05) < 0.25 && g) gs.disp = frac(gs.disp + wrapHalf((g.phase || 0) - gs.disp) * (1 - Math.exp(-dt / 0.14)));
    var tf = rps * Gp.N;
    var bt = Math.max(smooth(26, 70, tf), smooth(3.6, 6, rps), (lg > 0.78) ? 1 : 0);
    gs.blur += (bt - gs.blur) * (1 - Math.exp(-dt / (bt > gs.blur ? 0.1 : 0.2)));
    if (Math.abs(bt - gs.blur) < 0.004) gs.blur = bt;
    var b = gs.blur;
    if (!en.blur && en.pal !== spec.pal) { if (b > 0.005) b = 0; }   // the previous metal, on show for a moment: no blur built for it
    else if (!en.blur) {   // the blur is built in the background as the gear nears blur speed, and drawn crisp until it is ready
      if (b > 0.005) {
        var bj = startBlurJob(en, 0);
        if (late(bj) && mayForce()) finishJob(bj);
        if (!en.blur) b = 0;
      } else if (bt > 0 || tf > 20 || rps > 3 || lg > 0.7) startBlurJob(en, 1);
    }
    var om = lg > 0 ? clamp(lg, 0, 13) : 0;
    gs.pa += Gp.dir * TAU * (0.7 + 0.12 * om) * dt;
    var ang = Gp.o + Gp.dir * TAU * gs.disp;

    // purchase / temper pops
    if (!reduced) sc = gs.pop * (1 + 0.028 * gs.pulse * (1 - b)) * (i === 0 ? 1 + S.kick * 0.035 * (1 - b) : 1);
    var sh = getShadow(Rpx, Gp.N);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.9; ctx.drawImage(sh, Math.round((Gp.x + ox * sc) * d - sh.width * sc / 2), Math.round((Gp.y + oy * sc) * d - sh.height * sc / 2), sh.width * sc, sh.height * sc);
    ctx.restore();

    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    var vr = visRect(en.size, Gp.x, Gp.y, sc);
    if (b < 0.995) composeBlitCrisp(ctx, en, pal, ang, Gp, now, i, sc, (1 - b), gs.flash, vr);
    if (b > 0.005) {
      composeBlur(en, pal, Gp, gs.pa, now, i, clamp(0.5 + 0.5 * Math.min(om / 5, 1), 0, 1), gs.flash, vr);
      blit(ctx, S.scratch, en.size, Gp.x, Gp.y, sc, b);
    }
    ctx.restore();

    // the stone and the level pips never rotate
    var rj = Math.max(2, Math.round(Math.max(Gp.r * 0.085, 2.1 / d) * d)), jw = getJewel(pal.jewel, rj);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    var jx = Math.round(Gp.x * d - jw.width / 2), jy = Math.round(Gp.y * d - jw.height / 2);
    if (i === 0 && s.overwind && s.overwind.active > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 + 0.25 * Math.sin(now * 0.02); var bl = getBloom(), bs = Gp.r * 1.1 * d; ctx.drawImage(bl, Gp.x * d - bs, Gp.y * d - bs, bs * 2, bs * 2); ctx.globalCompositeOperation = 'source-over'; }
    ctx.globalAlpha = 1; ctx.drawImage(jw, jx, jy);
    ctx.restore();
    var capN = 0;
    if (tid === 'main') {
      try { capN = I.sim && I.sim.cap ? numOf(I.sim.cap(s, i)) : 0; } catch (e) { capN = 0; }
      if (!capN) capN = (BAL.BASE_CAP || 25) + (BAL.TEMPER_CAP_ADD || 10) * (g ? g.temper : 0);
    }
    drawPips(ctx, g, s, tid, i, Gp, g ? g.lvl : 0, capN, now, 1 - 0.55 * b);
  }
  /* A slow gear (rim moving under half a device pixel a frame) keeps its own lit composite and re-composes only once
     its rim has moved half a pixel: in the early and mid game most outer gears barely turn, and the four-pass
     compose is the bulk of the fill cost. Star-iron (moving starfield) and flashing gears always re-compose. */
  function composeBlitCrisp(ctx, en, pal, ang, Gp, now, gi, sc, alpha, flash, vr) {
    var n = en.size, cc = Gp._cc, vk = vr ? vr.join(',') : '';
    var still = pal.kind !== 'star' && !(flash > 0.01);
    var step = cc && cc.last != null ? Math.abs(wrapHalf((ang - cc.last) / TAU)) * TAU * en.c : 1e9;
    if (cc) { cc.last = ang; cc.f = S.frame; }
    if (still && cc && cc.ok && cc.en === en && cc.li === Gp.li && cc.vk === vk && Math.abs(wrapHalf((ang - cc.ang) / TAU)) * TAU * en.c < 0.5) {
      blit(ctx, cc.cv, n, Gp.x, Gp.y, sc, alpha);
      return;
    }
    composeCrisp(en, pal, ang, Gp, now, gi, flash, vr);
    if (still && step < 0.5) {
      if (!cc || !cc.cv || cc.cv.width < n) {
        if (cc && cc.cv) { S.gcPx -= cc.cv.width * cc.cv.height; kill(cc.cv); }
        cc = Gp._cc = { cv: mk(n, n, 'still'), last: ang }; S.gcPx += n * n;
      }
      var g2 = cc.cv.getContext('2d');
      g2.globalAlpha = 1; g2.globalCompositeOperation = 'copy';
      g2.drawImage(S.scratch, 0, 0, n, n, 0, 0, n, n);
      g2.globalCompositeOperation = 'source-over';
      cc.ok = true; cc.en = en; cc.li = Gp.li; cc.vk = vk; cc.ang = ang;
      blit(ctx, cc.cv, n, Gp.x, Gp.y, sc, alpha);
      return;
    }
    if (!cc) Gp._cc = { cv: null, last: ang, ok: false };
    else cc.ok = false;
    blit(ctx, S.scratch, n, Gp.x, Gp.y, sc, alpha);
  }

  /* ------------------------------------------------------------------ Heart extras */
  function keyGlyph(ctx, u) {
    ctx.beginPath();
    ctx.ellipse(0, -u * 0.58, u * 0.42, u * 0.32, 0, 0, TAU); ctx.ellipse(0, -u * 0.58, u * 0.2, u * 0.15, 0, 0, TAU, true);
    ctx.rect(-u * 0.075, -u * 0.28, u * 0.15, u * 1.12);
    ctx.rect(u * 0.07, u * 0.5, u * 0.3, u * 0.13); ctx.rect(u * 0.07, u * 0.7, u * 0.2, u * 0.13);
  }
  function drawCrankHint(ctx, s, Hp, now, reduced) {
    var cr = s.crank || { held: false, momentum: 0 }, m = clamp(cr.momentum || 0, 0, 1), held = !!cr.held;
    var R = Hp.r, t = now * 0.001, k;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (k = 0; k < 2; k++) {   // ripples: drifting outward when waiting, drawn inward while winding
      var ph = frac(t / 2.3 + k * 0.5), rr = held ? R * (1.9 - 0.7 * ph) : R * (1.14 + 0.75 * ph);
      ctx.strokeStyle = 'rgba(244,210,122,' + ((held ? ph : 1 - ph) * 0.34 * (1 - 0.5 * m)).toFixed(3) + ')'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(Hp.x, Hp.y, rr, 0, TAU); ctx.stroke();
    }
    var pulse = 0.5 + 0.5 * Math.sin(t * 3.2), rr2 = R * 1.3 + (held ? 0 : pulse * 2.4);
    ctx.setLineDash([R * 0.16, R * 0.12]); ctx.lineDashOffset = -t * R * (0.35 + 1.4 * m);
    ctx.strokeStyle = 'rgba(244,210,122,' + (0.38 + 0.3 * pulse + 0.25 * m).toFixed(3) + ')'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(Hp.x, Hp.y, rr2, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    if (m > 0.01) {
      ctx.strokeStyle = 'rgba(255,170,70,0.22)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(Hp.x, Hp.y, rr2, -PI / 2, -PI / 2 + TAU * m); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,236,170,0.95)'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(Hp.x, Hp.y, rr2, -PI / 2, -PI / 2 + TAU * m); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    // the winding key, turning with the Heart once you hold
    var u = R * 0.8, ang = held || m > 0.02 ? (Hp.keyAng || 0) : Math.sin(t * 2.2) * 0.14;
    var bp = ctx.createRadialGradient(Hp.x, Hp.y, 0, Hp.x, Hp.y, R * 0.8);   // a dark seat so the key reads against the busy plate
    bp.addColorStop(0, 'rgba(14,9,4,0.86)'); bp.addColorStop(0.8, 'rgba(14,9,4,0.74)'); bp.addColorStop(1, 'rgba(14,9,4,0)');
    ctx.fillStyle = bp; ctx.beginPath(); ctx.arc(Hp.x, Hp.y, R * 0.8, 0, TAU); ctx.fill();
    ctx.translate(Hp.x, Hp.y); ctx.rotate(ang + 0.5); ctx.scale(1 + (held ? 0.04 : 0.03 * pulse), 1 + (held ? 0.04 : 0.03 * pulse));
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.save(); ctx.translate(u * 0.07, u * 0.09); keyGlyph(ctx, u); ctx.fill('evenodd'); ctx.restore();
    var kg = ctx.createLinearGradient(-u * 0.5, -u * 0.9, u * 0.5, u * 0.8);
    kg.addColorStop(0, '#fff2b6'); kg.addColorStop(0.45, '#e2b24e'); kg.addColorStop(1, '#8a5a1c');
    keyGlyph(ctx, u); ctx.fillStyle = kg; ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(60,34,6,0.9)'; ctx.lineWidth = Math.max(1, u * 0.045); ctx.stroke();
    ctx.restore();
  }
  function drawOverwind(ctx, s, Hp, now, dt, reduced) {
    var ow = s.overwind || { charge: 0, hold: 0, active: 0 }, OW = BAL.OVERWIND || { hold: 2, dur: 20 };
    var R = Hp.r, t = now * 0.001, charge = clamp(ow.charge || 0, 0, 1), active = ow.active > 0;
    var rr = R * 1.34, lw = Math.max(3, R * 0.11), k;
    if (active) S.owMax = Math.max(S.owMax, ow.active); else S.owMax = 0;
    ctx.save();
    // groove
    ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(0,0,0,0.38)'; ctx.lineWidth = lw + 2; ctx.beginPath(); ctx.arc(Hp.x, Hp.y, rr, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(217,164,65,0.18)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(Hp.x, Hp.y, rr + lw * 0.5 + 1, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(Hp.x, Hp.y, rr - lw * 0.5 - 1, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(217,164,65,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); for (k = 0; k < 24; k++) { var ta = TAU * k / 24; ctx.moveTo(Hp.x + Math.cos(ta) * (rr + lw * 0.5 + 2), Hp.y + Math.sin(ta) * (rr + lw * 0.5 + 2)); ctx.lineTo(Hp.x + Math.cos(ta) * (rr + lw * 0.5 + (k % 6 === 0 ? 6 : 4)), Hp.y + Math.sin(ta) * (rr + lw * 0.5 + (k % 6 === 0 ? 6 : 4))); } ctx.stroke();
    var frac1 = active ? clamp(ow.active / Math.max(0.001, S.owMax || ow.active), 0, 1) : charge;
    if (frac1 > 0.002) {
      var ready = !active && charge >= 0.999, pulse = 0.5 + 0.5 * Math.sin(t * (ready ? 7 : 3));
      var col = active ? '255,244,214' : (ready ? '255,230,150' : ((226 + (244 - 226) * charge) | 0) + ',' + ((89 + (210 - 89) * charge) | 0) + ',' + ((59 + (122 - 59) * charge) | 0));
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(' + col + ',' + (active ? 0.28 + 0.12 * pulse : ready ? 0.2 + 0.2 * pulse : 0.16) + ')'; ctx.lineWidth = lw + 7;
      ctx.beginPath(); ctx.arc(Hp.x, Hp.y, rr, -PI / 2, -PI / 2 + TAU * frac1); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(' + col + ',0.96)'; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(Hp.x, Hp.y, rr, -PI / 2, -PI / 2 + TAU * frac1); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 + 0.3 * pulse) + ')'; ctx.lineWidth = Math.max(1, lw * 0.28); ctx.beginPath(); ctx.arc(Hp.x, Hp.y, rr - lw * 0.18, -PI / 2, -PI / 2 + TAU * frac1); ctx.stroke();
      var ea = -PI / 2 + TAU * frac1;   // bright bead at the leading edge
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,240,200,0.95)'; ctx.beginPath(); ctx.arc(Hp.x + Math.cos(ea) * rr, Hp.y + Math.sin(ea) * rr, lw * 0.62, 0, TAU); ctx.fill();
      if (ready) { for (k = 0; k < 3; k++) { var ra = t * 1.4 + k * 2.1; ctx.fillStyle = 'rgba(255,236,170,' + (0.4 + 0.4 * Math.sin(t * 5 + k)) + ')'; ctx.beginPath(); ctx.arc(Hp.x + Math.cos(ra) * (rr + lw * 0.9), Hp.y + Math.sin(ra) * (rr + lw * 0.9), 1.6, 0, TAU); ctx.fill(); } }
      ctx.globalCompositeOperation = 'source-over';
    }
    // hold progress: an inner ring that closes as you keep your finger down
    if (!active && ow.hold > 0 && charge >= 0.999) {
      var hp = clamp(ow.hold / (OW.hold || 2), 0, 1), ri = rr - lw - 3;
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(63,184,166,0.3)'; ctx.lineWidth = lw * 0.9 + 5; ctx.beginPath(); ctx.arc(Hp.x, Hp.y, ri, -PI / 2, -PI / 2 + TAU * hp); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(190,255,244,0.95)'; ctx.lineWidth = Math.max(2, lw * 0.5); ctx.beginPath(); ctx.arc(Hp.x, Hp.y, ri, -PI / 2, -PI / 2 + TAU * hp); ctx.stroke();
    }
    ctx.restore();
  }
  function drawOverwindFx(ctx, s, Hp, now, reduced) {   // behind the gears: heat bloom and speed lines
    var t = now * 0.001, bl = getBloom(), W = S.W, H = S.H, k, d = S.dpr;
    var ow = s.overwind, fade = 1;
    var edge = ow.active < 1.2 ? clamp(ow.active / 1.2, 0, 1) : 1;
    var pu = 0.5 + 0.5 * Math.sin(t * 9);
    ctx.save(); ctx.setTransform(d, 0, 0, d, 0, 0); ctx.globalCompositeOperation = 'lighter';
    var rr = Hp.r * (5.4 + 0.5 * pu);
    ctx.globalAlpha = (0.34 + 0.12 * pu) * edge * fade; ctx.drawImage(bl, Hp.x - rr, Hp.y - rr, rr * 2, rr * 2);
    var wr = Math.max(W, H) * 0.95;
    ctx.globalAlpha = (0.55 + 0.2 * pu) * edge; ctx.drawImage(getWash(), Hp.x - wr, Hp.y - wr, wr * 2, wr * 2);
    if (!S.lines) { var rnd = rng(31337); S.lines = []; for (k = 0; k < 34; k++) S.lines.push({ a: rnd() * TAU, o: rnd(), sp: 0.35 + rnd() * 0.9, len: 0.08 + rnd() * 0.22, w: 0.6 + rnd() * 1.6, al: 0.2 + rnd() * 0.5 }); }
    var maxR = Math.sqrt(W * W + H * H) * 0.62, r0 = Hp.r * 1.55;
    ctx.lineCap = 'round';
    for (k = 0; k < S.lines.length; k++) {
      var L = S.lines[k], p = frac(L.o + (reduced ? 0 : t * L.sp * 0.55)), a0 = r0 + p * (maxR - r0), a1 = Math.min(maxR, a0 + L.len * maxR * (0.4 + p));
      var al = L.al * Math.sin(PI * p) * edge;
      ctx.strokeStyle = 'rgba(255,214,150,' + al.toFixed(3) + ')'; ctx.lineWidth = L.w;
      ctx.beginPath(); ctx.moveTo(Hp.x + Math.cos(L.a) * a0, Hp.y + Math.sin(L.a) * a0); ctx.lineTo(Hp.x + Math.cos(L.a) * a1, Hp.y + Math.sin(L.a) * a1); ctx.stroke();
    }
    ctx.restore();
  }

  /* the spiral engraved into the plate, through every arbor: the promise of the gears still to come */
  function guidePath(ctx, P, from, to) {
    ctx.moveTo(P[from][0], P[from][1]);
    for (var k = from; k < to; k++) {   // Catmull-Rom through the arbors, as cubic Beziers
      var p0 = P[Math.max(0, k - 1)], p1 = P[k], p2 = P[k + 1], p3 = P[Math.min(P.length - 1, k + 2)];
      ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
    }
  }
  function drawGuide(ctx, L, firstLocked) {
    var P = L.guide, d = S.dpr, n = P.length - 1, k, strong = firstLocked >= 0 ? 1 : 0.55;
    ctx.save(); ctx.setTransform(d, 0, 0, d, 0, 0); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); guidePath(ctx, P, 0, n);
    ctx.strokeStyle = 'rgba(0,0,0,' + (0.42 * strong).toFixed(3) + ')'; ctx.lineWidth = 3.2; ctx.stroke();
    ctx.translate(0, 0.9); ctx.strokeStyle = 'rgba(232,186,104,' + (0.2 * strong).toFixed(3) + ')'; ctx.lineWidth = 1; ctx.stroke();
    ctx.translate(0, -0.9);
    /* beyond the last gear the groove fades out */
    var a = P[n - 1], b = P[n], fg = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
    fg.addColorStop(0, 'rgba(232,186,104,' + (0.2 * strong).toFixed(3) + ')'); fg.addColorStop(1, 'rgba(232,186,104,0)');
    ctx.beginPath(); guidePath(ctx, P, n - 1, n); ctx.setLineDash([2, 5]); ctx.strokeStyle = fg; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
    /* arbor posts where the locked gears will stand */
    for (k = Math.max(1, firstLocked); firstLocked >= 0 && k < n; k++) {
      var g = L.gears[k], rr = Math.max(3, g.r * 0.09);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(g.x + 0.6, g.y + 0.9, rr + 1.4, 0, TAU); ctx.fill();
      var pg = ctx.createRadialGradient(g.x - rr * 0.35, g.y - rr * 0.4, 0, g.x, g.y, rr);
      pg.addColorStop(0, 'rgba(255,230,170,0.75)'); pg.addColorStop(0.6, 'rgba(190,140,60,0.6)'); pg.addColorStop(1, 'rgba(90,60,20,0.6)');
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(g.x, g.y, rr, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ frame */
  function updateGearState(s, tid, i, gs, dt, reduced) {
    var arr = s.trains && s.trains[tid], g = arr && arr[i], active = gearTrainActive(s, tid);
    var usable = active && g && gearUsable(s, tid, i), owned = !!(usable && g.lvl > 0), unlocked = !!(usable && gearUnlocked(s, tid, i));
    var st = owned ? 'owned' : (unlocked ? 'dim' : 'ghost');
    if (st !== gs.state) {
      var was = gs.state;
      gs.state = st; gs.vis = (was === '' || reduced) ? 1 : 0;
      if (st === 'owned' && was && was !== '') { gs.pop = 0.84; gs.flash = 1; gs.disp = g ? g.phase || 0 : 0; gs.init = true; }
    }
    gs.vis = Math.min(1, gs.vis + dt * 3);
    if (gs.pop < 1) gs.pop = Math.min(1, gs.pop + dt * 3.2);
    gs.pulse = Math.max(0, gs.pulse - dt * 3.2);
    gs.flash = Math.max(0, gs.flash - dt * 2.6);
    if (st === 'owned') {
      if (g.lvl > gs.lvl && gs.lvl > 0) gs.pulse = 1;
      if (g.temper > gs.temper) { gs.flash = 1; gs.pulse = 1; }
      gs.lvl = g.lvl; gs.temper = g.temper;
      gs.lg = speedLog(s, tid, i, g);
    } else { gs.lvl = g ? g.lvl : 0; gs.temper = g ? g.temper : 0; gs.lg = -Infinity; }
  }

  function draw(s, view, nowMs, dtMs) {
    if (!S.ctx || !s) return;
    var ctx = S.ctx, now = nowMs == null ? S.lastNow : nowMs;
    var dt = clamp(((dtMs == null ? (now - S.lastNow) : dtMs)) / 1000, 0, 0.1);
    S.lastDt = dtMs == null ? now - S.lastNow : dtMs;
    S.lastNow = now; S.frame++;
    var t0 = (typeof performance !== 'undefined') ? performance.now() : 0, sync0 = S.syncBuilds, jobMs = 0;
    if ((S.frame & 63) === 0) checkSize();
    if (S.W < 4 || S.H < 4) return;
    if (!S.bg) rebuild();
    var reduced = !!(s.settings && s.settings.reducedMotion), d = S.dpr;
    var tid = (view && view.train) || 'main';
    if (tid !== 'main' && !trainList(tid)) tid = 'main';   // a part without a train (the Spine) keeps the mechanism on stage
    if (S.train && S.train !== tid) killGearCaches();   // the per-gear caches belong to the train that was on stage
    S.train = tid;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(S.bg, 0, 0);
    S.kick = Math.max(0, S.kick - dt * 5);

    // dust motes drifting in the lamp light
    var mt = S.motes, W = S.W, H = S.H, dot = getDot(), k;
    ctx.globalCompositeOperation = 'lighter';
    for (k = 0; k < mt.length; k++) {
      var m = mt[k];
      if (!reduced) { m.x += m.vx * dt; m.y += m.vy * dt; if (m.x < -0.02) m.x = 1.02; if (m.x > 1.02) m.x = -0.02; if (m.y < -0.02) m.y = 1.02; }
      var tw = 0.5 + 0.5 * Math.sin(now * 0.001 * m.sp + m.ph), rr = m.r * d * 2.4;
      ctx.globalAlpha = m.a * (0.35 + 0.65 * tw) * 0.55;
      ctx.drawImage(dot, m.x * W * d - rr, m.y * H * d - rr, rr * 2, rr * 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

    var L = layoutOf(tid), list = trainList(tid);
    if (!L || !list) return;
    if (!S.budget) { var Lm = tid === 'main' ? L : layoutOf('main'); if (Lm) setBudget(Lm); }
    var n = L.gears.length, i, Hp = L.gears[0];
    var pal;
    var palBase = tid === 'main' ? null : PAL[PART_PAL[tid] || 'brass'];
    var firstLocked = -1;
    for (i = 0; i < n; i++) updateGearState(s, tid, i, getGS(tid, i), dt, reduced);
    for (i = 0; i < n; i++) if (getGS(tid, i).state === 'ghost') { firstLocked = i; break; }

    var owActive = tid === 'main' && s.overwind && s.overwind.active > 0, pqWait = 0;
    if (owActive) drawOverwindFx(ctx, s, Hp, now, reduced);
    if (L.guide) drawGuide(ctx, L, firstLocked);

    for (i = n - 1; i >= 0; i--) {
      var Gp = L.gears[i], gs = getGS(tid, i);
      var g = s.trains && s.trains[tid] && s.trains[tid][i];
      if (palBase) pal = palBase; else pal = PAL[MAIN_PAL[clamp(g ? g.temper : 0, 0, MAIN_PAL.length - 1)]];
      Gp.ghostA = firstLocked < 0 ? 0.4 : Math.max(0.34, 0.72 - 0.06 * (i - firstLocked));
      if (i === 0) Gp.keyAng = Gp.o + Gp.dir * TAU * gs.disp;
      if (S.pq && !preQ(tid, i, Gp, gs, pal, now)) pqWait++;
      drawGear(ctx, s, tid, i, Gp, gs, pal, now, dt, reduced);
    }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    if (tid === 'main') {
      if (!s.pawl) drawCrankHint(ctx, s, Hp, now, reduced);
      else drawOverwind(ctx, s, Hp, now, dt, reduced);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (t0) {
      var tj = performance.now();
      if (tid === 'main' && (S.frame & 3) === 0) prewarm(s, L);
      if ((S.frame & 15) === 0) ageGearCaches();
      runJobs();
      jobMs = performance.now() - tj;
      var held = heldPx(); if (held > S.peakPx) S.peakPx = held;
    }
    /* adaptive quality: when the CPU cost of drawing alone stays above budget (software-rasterised canvas), drop the
       backing-store resolution a step. Measured draw time only, never the caller's frame delta; sprite builds excluded. */
    if (S.pq) {
      /* A quality change is pending: the backdrop and every look on show are built at the new resolution first, in
         the background (preQ), and the canvas changes size on the frame they are all ready. Changing at once dropped
         every sprite and rebuilt the stage inside one frame: a 170 ms hitch, in the middle of a cascade as often as not. */
      if (!S.bgNext) { S.bgNext = buildBackdrop(S.pq); flushCv(S.bgNext); }
      else if (!pqWait || now - S.pqT > PQ_MAX || now < S.pqT) { S.avg = 0; S.govT = 0; resize(); }
      return;
    }
    if (t0 && S.syncBuilds === sync0) {
      var tn = performance.now(), cost = tn - t0 - jobMs;
      S.avg = S.avg ? S.avg + (cost - S.avg) * 0.1 : cost;
      if (!S.govT) S.govT = tn;
      if (tn - S.govT >= 2000) {                       // judged on time (2 s windows), not frame counts
        var nq = S.q, span = tn - S.govT;
        S.govT = tn;
        if (S.avg > 14 && S.q > 0.62) {
          nq = clamp(S.q * Math.sqrt(10 / S.avg), 0.6, S.q * 0.9);   // straight to the quality that fits the budget
          S.lowT = 0;
        } else if (S.avg < 6 && S.q < 1) {
          S.lowT = (S.lowT || 0) + span;
          if (S.lowT >= 10000) { nq = Math.min(1, S.q * 1.15); S.lowT = 0; }   // recover once it has been cheap for 10 s
        } else S.lowT = 0;
        nq = Math.round(nq * 20) / 20;
        if (nq !== S.q) { S.q = nq; S.lastGov = S.frame; S.avg = 0; beginQ(now); return; }
      }
    }
  }

  /* Tempering swaps a gear's metal, and a new metal is a new sprite (plus its blur). Queue, as background jobs, the
     next metal of a gear close to its cap, and the metal of a gear that can be bought (or is next to unlock: auto-buyers
     buy it the moment it unlocks), so the frame that needs one usually finds it already built. At most PREWARM_JOBS
     run at once, in spare frame budget only. (Building every gear's next metal as soon as it has one was measured
     too: it showed the previous metal less often but built half again as many sprites in a Rewind.) */
  var PREWARM_JOBS = 2, PRE_SETTLE = 250, PQ_MAX = 4000;
  function beginQ(now) {   // the governor chose a new quality: build for it ahead, then switch (draw() does both)
    var pd = Math.min(3, window.devicePixelRatio || 1) * S.q;
    kill(S.bgNext); S.bgNext = null;
    for (var k in S.gs) S.gs[k].pqKey = null;   // a key left from the last change could name an unrelated prewarm job
    if (pd === S.dpr) { S.pq = 0; return; }
    S.pq = pd; S.pqT = now;
  }
  /* One gear's look at the pending resolution: queued as a background job (with its motion blur if the gear shows
     one now), and marked to survive the switch. True once it is built. A gear in the middle of a Temper cascade
     waits until it settles, as prewarm does; PQ_MAX bounds the whole wait, after which the switch builds whatever is
     still missing the old way. Ghost silhouettes are cheap and built at the switch. */
  function preQ(tid, i, Gp, gs, pal, now) {
    if (gs.state === 'ghost') return true;
    var R = Math.max(6, Math.round(Gp.r * S.pq)), seed = hashStr(tid + i), sp, key, en, shw, cur, blur, old;
    if (gs.state === 'dim') sp = { kind: 'dim', N: Gp.N, R: R, pal: PAL.dim, style: Gp.style, seed: seed, la: Gp.la - Gp.o, o: Gp.o };
    else sp = { kind: 'crisp', N: Gp.N, R: R, pal: pal, style: Gp.style, seed: seed };
    key = spriteKey(sp); en = S.cache[key];
    if (gs.pqKey && gs.pqKey !== key) { old = S.jobKeys[gs.pqKey]; if (old && old.prio > 0) cancelJob(old); }   // it left that look
    gs.pqKey = key;
    if (!en) {
      if (gs.wantT != null && now - gs.wantT < PRE_SETTLE && now >= gs.wantT) return false;
      shw = S.shown[tid + ':' + i]; cur = shw && S.cache[shw.key];
      startJob(key, sp, 1, sp.kind === 'crisp' && (gs.blur > 0.005 || !!(cur && cur.blur)));
      return false;
    }
    en.used = now; en.pq = S.pq;
    if (sp.kind === 'crisp' && !en.blur) {
      shw = S.shown[tid + ':' + i]; cur = shw && S.cache[shw.key];
      if (gs.blur > 0.005 || (cur && cur.blur)) { startBlurJob(en, 1); return false; }
    }
    return true;
  }
  function prewarm(s, L) {
    var gears = s.trains && s.trains.main, MAXT = BAL.MAX_TEMPER || 4, d = S.dpr, i, k, cand = [], ghost = -1;
    if (!gears) return;
    for (i = 0; i < gears.length && i < L.gears.length; i++) {
      var g = gears[i], gs = getGS('main', i), Gp = L.gears[i], R = Math.max(6, Math.round(Gp.r * d)), seed = hashStr('main' + i), t = -1, u = 0;
      if (!g) continue;
      if (gs.state === 'ghost') {
        if (ghost >= 0) continue;   // the next gear to unlock: its metal (its silhouette builds unseen, while it fades in)
        ghost = i; t = g.temper; u = 1.5;
      }
      if (gs.state === 'dim') { t = g.temper; u = 2; }
      else if (gs.state === 'owned' && g.lvl > 0 && g.temper < MAXT && g.temper + 1 < MAIN_PAL.length) {
        var capN = 0;
        try { capN = I.sim && I.sim.cap ? numOf(I.sim.cap(s, i)) : 0; } catch (e) { capN = 0; }
        if (!capN || g.lvl < capN - 3) continue;
        if (gs.wantT != null && S.lastNow - gs.wantT < PRE_SETTLE) continue;   // mid-cascade: it will pass through that metal in a step
        t = g.temper + 1; u = clamp(g.lvl / capN, 0, 1);
      }
      if (t < 0) continue;
      cand.push({ u: u, blur: gs.blur > 0.005, sp: { kind: 'crisp', N: Gp.N, R: R, pal: PAL[MAIN_PAL[clamp(t, 0, MAIN_PAL.length - 1)]], style: Gp.style, seed: seed } });
    }
    cand.sort(function (a, b) { return b.u - a.u; });
    var running = 0;
    for (k = 0; k < S.jobs.length; k++) if (S.jobs[k].prio > 0) running++;
    for (k = 0; k < cand.length; k++) {
      var c = cand[k], key = spriteKey(c.sp), en = S.cache[key];
      if (en) { if (c.blur && !en.blur && running < PREWARM_JOBS && !S.jobKeys['blur#' + en.id]) { startBlurJob(en, 1); running++; } continue; }
      if (S.jobKeys[key] || running >= PREWARM_JOBS) continue;
      var sz = spriteSize(c.sp.N, c.sp.R);
      if (!roomFor(3 * sz * sz)) break;   // what the job holds while it runs
      startJob(key, c.sp, 1, c.blur); running++;
    }
  }

  /* ------------------------------------------------------------------ public API */
  function rebuild(keep) {
    flushCache(keep);
    if (keep && S.bgNext) { kill(S.bg); S.bg = S.bgNext; S.bgNext = null; }
    else { kill(S.bgNext); S.bgNext = null; buildBackdrop(); }
    S.layouts = {}; S.budget = 0;
    ensureScratch(8);
  }
  function checkSize() {
    var c = S.canvas; if (!c) return;
    var w = c.clientWidth || 0, h = c.clientHeight || 0, dpr = Math.min(3, window.devicePixelRatio || 1) * S.q;
    if (w !== S.W || h !== S.H || (dpr !== S.dpr && dpr !== S.pq)) resize();
  }
  function resize() {
    var c = S.canvas; if (!c) return;
    var w = c.clientWidth || c.width || 0, h = c.clientHeight || c.height || 0, dpr = Math.min(3, window.devicePixelRatio || 1) * S.q;
    if (w < 2 || h < 2) { S.W = w; S.H = h; return; }
    if (S.ready && w === S.W && h === S.H && dpr === S.dpr) { S.pq = 0; kill(S.bgNext); S.bgNext = null; return; }
    var keep = S.ready && w === S.W && h === S.H && dpr === S.pq ? dpr : 0;
    S.pq = 0;
    S.W = w; S.H = h; S.dpr = dpr;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    S.ctx = c.getContext('2d', { alpha: false });
    S.ctx.imageSmoothingEnabled = true;
    rebuild(keep);
    S.ready = true;
  }
  function init(canvas) {
    S.canvas = canvas;
    S.ctx = canvas.getContext('2d', { alpha: false });
    initMotes();
    resize();
    if (typeof ResizeObserver !== 'undefined') {
      S.ro = new ResizeObserver(function () { checkSize(); });
      S.ro.observe(canvas);
    } else if (typeof window !== 'undefined') window.addEventListener('resize', resize);
    if (I.on) I.on('heartRev', function () { S.kick = 1; });
  }
  function gearPos(t, i) {
    var L = layoutOf(t || 'main'); if (!L || !L.gears[i]) return null;
    /* x, y, r: the gear's true centre and tip radius (a cropped outer gear's centre can lie off the stage).
       ax, ay: the middle of the part that is on the stage; vis: the fraction of the gear that is on the stage. */
    var g = L.gears[i]; return { x: g.x, y: g.y, r: g.ro, ax: g.ax, ay: g.ay, vis: g.vis };
  }
  function hit(x, y) {
    var tid = S.train || (I.view && I.view.train) || 'main', L = layoutOf(tid), best = null, bd = 1e9;
    if (!L) return null;
    for (var i = 0; i < L.gears.length; i++) {
      var g = L.gears[i], dx = x - g.x, dy = y - g.y, q = Math.sqrt(dx * dx + dy * dy) / g.ro;
      if (q <= 1 && q < bd) { bd = q; best = { t: tid, i: i }; }
    }
    return best;
  }

  /* Counters for the dev panel and the profiling tools: what the gear canvas built, allocated and holds since the last
     reset. perf() returns a plain object and changes nothing; perf(true) (or perfReset()) also starts a new count. */
  function perfNow() {
    return { builds: S.builds, blurBuilds: S.blurs, syncBuilds: S.syncBuilds, forced: S.forced, cancelled: S.cancels, evicted: S.evicts, blursDropped: S.blurDrops,
      canvases: S.mkN, allocPx: S.mkPx, readbacks: S.reads, flushes: S.flushes };
  }
  function perfReset() { S.perf0 = perfNow(); S.peakPx = heldPx(); }
  function perf(reset) {
    var a = perfNow(), z = S.perf0 || {}, mp = function (px) { return Math.round(px / 1e4) / 100; };
    var o = {
      builds: a.builds - (z.builds || 0),               // sprites built (background jobs and synchronous ones)
      blurBuilds: a.blurBuilds - (z.blurBuilds || 0),   // motion blurs built (with a sprite or for one already built)
      syncBuilds: a.syncBuilds - (z.syncBuilds || 0),   // builds or blurs finished inside a frame that waited for them
      forced: a.forced - (z.forced || 0),               // of those, jobs finished outright because the old look was up too long
      cancelled: a.cancelled - (z.cancelled || 0),      // jobs stopped because the gear left that look
      evicted: a.evicted - (z.evicted || 0),            // sprites dropped from the cache
      blursDropped: a.blursDropped - (z.blursDropped || 0),   // motion blurs dropped to make room, their sprites kept
      canvases: a.canvases - (z.canvases || 0),         // canvases created
      mpAllocated: mp(a.allocPx - (z.allocPx || 0)),    // megapixels of canvas created
      mpHeld: mp(heldPx()), mpPeak: mp(Math.max(S.peakPx, heldPx())), mpBudget: mp(budget()),
      readbacks: a.readbacks - (z.readbacks || 0),      // synchronous pixel reads (getImageData)
      flushes: a.flushes - (z.flushes || 0),            // build slices rastered ahead of their first draw
      jobs: S.jobs.length, sprites: Object.keys(S.cache).length, quality: S.q, frame: S.frame
    };
    if (reset) perfReset();
    return o;
  }

  I.render = { init: init, resize: resize, draw: draw, gearPos: gearPos, hit: hit, perf: perf, perfReset: perfReset, _S: S, _PAL: PAL };
})(globalThis.IDOL = globalThis.IDOL || {});
