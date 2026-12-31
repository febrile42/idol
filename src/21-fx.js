/* idol — fx overlay. Lane: fx. Contract §8 "Fx" and §7 events.
   Full-viewport effects canvas (#fx): pooled particles, floating popups, shake, flashes, reset scenes,
   Overwind speed lines, buff auras, the Golden Cog (DOM button) and the part cinematics.
   Also exports the clockwork automaton figure (I.fx.drawAutomaton) for reuse by the UI. */
(function (I) {
  'use strict';

  var PI = Math.PI, TAU = PI * 2, abs = Math.abs, sin = Math.sin, cos = Math.cos, sqrt = Math.sqrt;
  var exp = Math.exp, min = Math.min, max = Math.max, floor = Math.floor, rnd = Math.random;
  var SERIF = '"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sm(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function eo3(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  function ei3(t) { t = clamp(t, 0, 1); return t * t * t; }
  function rr(a, b) { return a + (b - a) * rnd(); }
  function pick(a) { return a[(rnd() * a.length) | 0]; }
  function bal() { return I.BAL || {}; }
  function rm() { var s = I.S; return !!(s && s.settings && s.settings.reducedMotion); }
  function hasDoc() { return typeof document !== 'undefined'; }

  /* ------------------------------------------------------------------ runtime state */
  var cv = null, ctx = null, W = 390, H = 844, dpr = 1;
  var appEl = null, gearsEl = null;
  var now = 0, clock = 0;            // clock = seconds of fx time
  var qAuto = 1, emaDt = 0.0167, qFrames = 0;
  var tap = { x: 0, y: 0, t: -1e9, down: false };
  var rectCache = { t: -1e9, r: null };
  var wired = false, dirtyClear = false;
  var fno = 0;                       // rendered-frame counter: events between two frames share one value
  var A_MIN = 1 / 512;               // an alpha below this cannot change an 8-bit pixel: such draws are skipped

  function Q() { return qAuto * (rm() ? 0.25 : 1); }
  function qty(n) { return Math.max(n > 0 ? 1 : 0, Math.round(n * Q())); }

  /* ------------------------------------------------------------------ colours and sprites */
  var colCache = {};
  function col(c) {
    if (c && c.css) return c;
    var e = colCache[c];
    if (e) return e;
    var r = 255, g = 255, b = 255, m;
    if (typeof c === 'string') {
      if ((m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c))) { r = parseInt(m[1] + m[1], 16); g = parseInt(m[2] + m[2], 16); b = parseInt(m[3] + m[3], 16); }
      else if ((m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(c))) { r = parseInt(m[1], 16); g = parseInt(m[2], 16); b = parseInt(m[3], 16); }
      else if ((m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(c))) { r = +m[1]; g = +m[2]; b = +m[3]; }
    }
    e = { r: r, g: g, b: b, css: 'rgb(' + r + ',' + g + ',' + b + ')', glow: null, soft: null };
    colCache[c] = e;
    return e;
  }
  function rgba(e, a) { return 'rgba(' + e.r + ',' + e.g + ',' + e.b + ',' + a + ')'; }
  function lite(e, f, a) {
    return 'rgba(' + ((e.r + (255 - e.r) * f) | 0) + ',' + ((e.g + (255 - e.g) * f) | 0) + ',' + ((e.b + (255 - e.b) * f) | 0) + ',' + a + ')';
  }
  function mkCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  /* bright glowing dot: hot white core, coloured halo */
  function glowSprite(e) {
    if (e.glow) return e.glow;
    var c = mkCanvas(64, 64), g = c.getContext('2d');
    var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.12, lite(e, 0.7, 0.95));
    gr.addColorStop(0.35, rgba(e, 0.42));
    gr.addColorStop(0.7, rgba(e, 0.1));
    gr.addColorStop(1, rgba(e, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    e.glow = c;
    return c;
  }
  /* soft smoke-like blob, no hot core */
  function softSprite(e) {
    if (e.soft) return e.soft;
    var c = mkCanvas(64, 64), g = c.getContext('2d');
    var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, rgba(e, 0.7));
    gr.addColorStop(0.45, rgba(e, 0.32));
    gr.addColorStop(1, rgba(e, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    e.soft = c;
    return c;
  }

  /* small brass cog sprites (shed by Rewind) */
  var cogSprites = null;
  function gearPath(c, cx, cy, r, teeth, rot, th, tipW) {
    var step = TAU / teeth, k, a, tw = tipW == null ? 0.16 : tipW;
    c.beginPath();
    for (k = 0; k < teeth; k++) {
      a = rot + k * step;
      var p = [[-0.30, r], [-tw, r + th], [tw, r + th], [0.30, r]];
      for (var j = 0; j < 4; j++) {
        var aa = a + p[j][0] * step, rr2 = p[j][1];
        if (k === 0 && j === 0) c.moveTo(cx + cos(aa) * rr2, cy + sin(aa) * rr2); else c.lineTo(cx + cos(aa) * rr2, cy + sin(aa) * rr2);
      }
    }
    c.closePath();
  }
  function makeCogSprite(size, hi, mid, lo) {
    var c = mkCanvas(size, size), g = c.getContext('2d'), h = size / 2;
    gearPath(g, h, h, h * 0.68, 10, 0, h * 0.26, 0.15);
    var gr = g.createRadialGradient(h * 0.7, h * 0.6, 1, h, h, h);
    gr.addColorStop(0, hi); gr.addColorStop(0.55, mid); gr.addColorStop(1, lo);
    g.fillStyle = gr; g.fill();
    g.lineWidth = 1; g.strokeStyle = 'rgba(50,28,6,0.8)'; g.stroke();
    g.beginPath(); g.arc(h, h, h * 0.24, 0, TAU); g.fillStyle = 'rgba(30,16,4,0.9)'; g.fill();
    g.beginPath(); g.arc(h, h, h * 0.34, 0, TAU); g.strokeStyle = 'rgba(255,240,190,0.5)'; g.lineWidth = 1; g.stroke();
    return c;
  }
  function getCogSprites() {
    if (!cogSprites) cogSprites = [makeCogSprite(40, '#fbe6a2', '#d9a441', '#6f4510'), makeCogSprite(40, '#fff6c8', '#f0c04a', '#8a5a1c')];
    return cogSprites;
  }

  /* ------------------------------------------------------------------ particle pool */
  var T_SPARK = 1, T_GLINT = 2, T_SHAVE = 3, T_COG = 4, T_PUFF = 5, T_RING = 6, T_GLOW = 7;
  var MAXP = 1400, P = [], pPtr = 0, live = 0;
  (function () {
    for (var i = 0; i < MAXP; i++) P.push({ on: false, type: 0, add: true, x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, life: 1, age: 0, size: 1, size1: 1, r: 0, vr: 0, a0: 1, c: null, pull: 0, tx: 0, ty: 0, lw: 2, v: 0 });
  })();
  var DUMMY = { on: false };
  function alloc() {
    if (live >= MAXP * Q()) return null;            // the cap follows quality: a struggling device is not handed 1400 sparks
    live++;                                          // kept current between steps so one burst cannot overshoot the cap
    for (var k = 0; k < 40; k++) { pPtr = (pPtr + 1) % MAXP; if (!P[pPtr].on) return P[pPtr]; }
    pPtr = (pPtr + 1) % MAXP;
    return P[pPtr];
  }
  function mk(type, x, y, vx, vy, life, size, c) {
    var p = alloc();
    if (!p) { DUMMY.on = false; return DUMMY; }      // callers may set fields on it: harmless, never drawn
    p.on = true; p.type = type; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.age = 0;
    p.size = size; p.size1 = size; p.c = col(c); p.g = 0; p.drag = 0; p.r = 0; p.vr = 0; p.a0 = 1;
    p.pull = 0; p.tx = 0; p.ty = 0; p.lw = 2; p.v = 0;
    p.add = (type !== T_SHAVE && type !== T_COG && type !== T_PUFF);
    return p;
  }

  var BRASS = ['#d9a441', '#b8832a', '#f4d27a', '#c99238'];
  var GOLDS = ['#f4d27a', '#ffd36a', '#fff1c4', '#d9a441'];

  /* general burst: sparks + a few shavings + glints */
  function burst(x, y, o) {
    if (!ctx) return;
    o = o || {};
    var n = qty(o.n == null ? 16 : o.n), sp = o.speed || 220, life = o.life || 0.7;
    var cs = o.color ? (Array.isArray(o.color) ? o.color : [o.color]) : GOLDS;
    var g = o.gravity == null ? 380 : o.gravity, i, a, s, p;
    for (i = 0; i < n; i++) {
      a = rnd() * TAU; s = sp * (0.25 + rnd() * 0.85);
      p = mk(T_SPARK, x, y, cos(a) * s, sin(a) * s - sp * 0.12, life * (0.55 + rnd() * 0.7), 1.5 + rnd() * 1.9, pick(cs));
      p.g = g; p.drag = 1.5;
    }
    var nSh = o.shavings == null ? Math.round(n * 0.16) : qty(o.shavings);
    for (i = 0; i < nSh; i++) {
      a = rnd() * TAU; s = sp * (0.2 + rnd() * 0.6);
      p = mk(T_SHAVE, x, y, cos(a) * s, sin(a) * s - sp * 0.3, life * (1 + rnd() * 0.8), 3 + rnd() * 3.5, pick(BRASS));
      p.g = 620; p.drag = 0.9; p.r = rnd() * TAU; p.vr = rr(-14, 14);
    }
    var nGl = o.glints == null ? Math.round(n * 0.12) : qty(o.glints);
    for (i = 0; i < nGl; i++) {
      a = rnd() * TAU; s = sp * rr(0.05, 0.4);
      p = mk(T_GLINT, x + cos(a) * s * 0.2, y + sin(a) * s * 0.2, cos(a) * s * 0.3, sin(a) * s * 0.3, life * rr(0.8, 1.3), rr(7, 15), pick(cs));
      p.r = rnd() * PI; p.vr = rr(-1.2, 1.2); p.drag = 2;
    }
  }
  function ring(x, y, r0, r1, life, color, lw, a0) {
    if (!ctx) return;
    var p = mk(T_RING, x, y, 0, 0, life, r0, color || '#f4d27a');
    p.size1 = r1; p.lw = lw || 3; p.a0 = a0 == null ? 0.9 : a0;
    return p;
  }
  function glowBlob(x, y, r0, r1, life, color, a0) {
    if (!ctx) return;
    var p = mk(T_GLOW, x, y, 0, 0, life, r0, color || '#f4d27a');
    p.size1 = r1; p.a0 = a0 == null ? 0.8 : a0;
    return p;
  }
  function glint(x, y, size, life, color) {
    if (!ctx) return;
    var p = mk(T_GLINT, x, y, 0, 0, life || 0.6, size, color || '#fff1c4');
    p.r = rnd() * PI; p.vr = rr(-1, 1);
    return p;
  }

  function stepParticles(dt) {
    var n = 0, i, p, dx, dy, f;
    for (i = 0; i < MAXP; i++) {
      p = P[i];
      if (!p.on) continue;
      p.age += dt;
      if (p.age >= p.life) { p.on = false; continue; }
      n++;
      if (p.pull) { dx = p.tx - p.x; dy = p.ty - p.y; p.vx += dx * p.pull * dt; p.vy += dy * p.pull * dt; }
      if (p.g) p.vy += p.g * dt;
      if (p.drag) { f = exp(-p.drag * dt); p.vx *= f; p.vy *= f; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
    }
    live = n;
  }

  function setBase() { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }

  /* the furthest any glint, shaving, cog or puff reaches from its own centre is 74 css px (a puff's final radius, set
     where it is made); a particle further than this outside the canvas draws nothing */
  var PCULL = 96;

  function drawParticles(additive) {
    var i, p, k, a, s, e, spr, cg;
    for (i = 0; i < MAXP; i++) {
      p = P[i];
      if (!p.on || p.add !== additive) continue;
      k = p.age / p.life;
      /* off the canvas: nothing of it can land on a pixel (rings and glows are tested by their own radius below) */
      if (p.type < T_RING) {
        s = PCULL + (abs(p.vx) + abs(p.vy)) * 0.04;      // a spark's streak trails 0.04 s behind it
        if (p.x < -s || p.y < -s || p.x > W + s || p.y > H + s) continue;
      }
      switch (p.type) {
        case T_SPARK:
          a = Math.pow(1 - k, 1.4) * p.a0; s = p.size * (1 - 0.45 * k);
          if (a < A_MIN) break;
          ctx.globalAlpha = a;
          ctx.drawImage(glowSprite(p.c), p.x - s * 2.6, p.y - s * 2.6, s * 5.2, s * 5.2);
          ctx.strokeStyle = p.c.css; ctx.lineWidth = Math.max(1, s * 0.75); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke();
          break;
        case T_GLINT:
          s = p.size * Math.pow(sin(PI * k), 0.8); if (s < 0.5) break;
          ctx.globalAlpha = p.a0 * 0.95;
          ctx.drawImage(glowSprite(p.c), p.x - s * 0.9, p.y - s * 0.9, s * 1.8, s * 1.8);
          ctx.fillStyle = '#fff8e0';
          cg = cos(p.r); e = sin(p.r);
          ctx.beginPath();
          ctx.moveTo(p.x + cg * s, p.y + e * s); ctx.lineTo(p.x - e * s * 0.1, p.y + cg * s * 0.1);
          ctx.lineTo(p.x - cg * s, p.y - e * s); ctx.lineTo(p.x + e * s * 0.1, p.y - cg * s * 0.1); ctx.closePath();
          ctx.moveTo(p.x - e * s * 0.85, p.y + cg * s * 0.85); ctx.lineTo(p.x - cg * s * 0.1, p.y - e * s * 0.1);
          ctx.lineTo(p.x + e * s * 0.85, p.y - cg * s * 0.85); ctx.lineTo(p.x + cg * s * 0.1, p.y + e * s * 0.1); ctx.closePath();
          ctx.fill();
          break;
        case T_SHAVE:
          a = k < 0.7 ? 1 : (1 - (k - 0.7) / 0.3); if (a * p.a0 < A_MIN) break;
          ctx.globalAlpha = a * p.a0;
          s = p.size; cg = cos(p.r * 0.9); e = sin(p.r * 0.9);
          var wd = s * (0.3 + 0.7 * abs(cos(p.r * 1.7)));
          ctx.setTransform(cg * dpr, e * dpr, -e * dpr, cg * dpr, p.x * dpr, p.y * dpr);
          ctx.fillStyle = p.c.css; ctx.fillRect(-wd * 0.5, -s * 0.17, wd, s * 0.34);
          ctx.fillStyle = 'rgba(255,240,190,0.7)'; ctx.fillRect(-wd * 0.5, -s * 0.17, wd, s * 0.1);
          setBase();
          break;
        case T_COG:
          a = k < 0.75 ? 1 : (1 - (k - 0.75) / 0.25); if (a * p.a0 < A_MIN) break;
          ctx.globalAlpha = a * p.a0;
          spr = getCogSprites()[p.v | 0]; s = p.size; cg = cos(p.r); e = sin(p.r);
          ctx.setTransform(cg * dpr, e * dpr, -e * dpr, cg * dpr, p.x * dpr, p.y * dpr);
          ctx.drawImage(spr, -s / 2, -s / 2, s, s);
          setBase();
          break;
        case T_PUFF:
          a = p.a0 * Math.min(1, k / 0.14) * Math.pow(1 - k, 1.25); s = lerp(p.size, p.size1, eo3(k));
          if (a < A_MIN) break;
          ctx.globalAlpha = a;
          ctx.drawImage(softSprite(p.c), p.x - s, p.y - s, s * 2, s * 2);
          break;
        case T_RING:
          a = p.a0 * Math.pow(1 - k, 1.3); s = p.size + (p.size1 - p.size) * eo3(k);
          if (a < A_MIN) break;
          ctx.strokeStyle = p.c.css; ctx.lineCap = 'butt';
          ctx.globalAlpha = a * 0.35; ctx.lineWidth = p.lw * (1 - k * 0.6) * 3.2;
          ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, TAU); ctx.stroke();
          ctx.globalAlpha = a; ctx.lineWidth = Math.max(0.6, p.lw * (1 - k * 0.7));
          ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, TAU); ctx.stroke();
          break;
        case T_GLOW:
          a = p.a0 * Math.pow(1 - k, 2); s = lerp(p.size, p.size1, eo3(k));
          if (a < A_MIN) break;
          ctx.globalAlpha = a;
          ctx.drawImage(glowSprite(p.c), p.x - s, p.y - s, s * 2, s * 2);
          break;
      }
    }
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------------ floating popups */
  var KIND = {
    tick:  { fill: '#f7e8bf', glow: '#f4d27a', size: 21, life: 1.3, rise: 112, halo: 0 },
    gold:  { fill: '#ffe28c', glow: '#ffc94a', size: 30, life: 1.7, rise: 104, halo: 0.55 },
    cog:   { fill: '#f0b25a', glow: '#d9a441', size: 24, life: 1.4, rise: 92, halo: 0.25 },
    blue:  { fill: '#a8e0ff', glow: '#4aa8ff', size: 23, life: 1.4, rise: 92, halo: 0.3 },
    spark: { fill: '#fff2cc', glow: '#ff9a4a', size: 25, life: 1.4, rise: 92, halo: 0.4 }
  };
  var MAXPOP = 44, POP = [], popLive = 0, popStamp = [];
  (function () { for (var i = 0; i < MAXPOP; i++) POP.push({ on: false, x: 0, y: 0, txt: '', k: KIND.tick, age: 0, life: 1, dir: 1, arc: 14, sz: 21 }); })();

  function popup(x, y, text, kind, minY) {
    if (!ctx || text == null || text === '') return;
    var k = KIND[kind] || KIND.tick;
    var big = (kind === 'gold');
    if (!big) {
      var t0 = clock;
      while (popStamp.length && t0 - popStamp[0] > 1) popStamp.shift();
      if (popStamp.length >= 14) return;           // never a smear: drop the overflow
      popStamp.push(t0);
    }
    var p = null, i;
    if (big) {                                       // engraved popups: at most three at once, never a stack
      var nb = 0;
      for (i = 0; i < MAXPOP; i++) if (POP[i].on && POP[i].k === KIND.gold) nb++;
      if (nb >= 3) return null;
    }
    for (i = 0; i < MAXPOP; i++) if (!POP[i].on) { p = POP[i]; break; }
    if (!p) { p = POP[0]; for (i = 1; i < MAXPOP; i++) if (POP[i].age > p.age) p = POP[i]; }
    // nudge away from a popup spawned moments ago near the same spot
    var nx = x, ny = y;
    for (i = 0; i < MAXPOP; i++) {
      var o = POP[i];
      if (o.on && o !== p && o.age < 0.3 && abs(o.x - nx) < 46 && abs(o.y - ny) < 18) { nx += (rnd() < 0.5 ? -1 : 1) * rr(22, 40); break; }
    }
    p.on = true; p.x = nx; p.y = ny; p.txt = String(text); p.k = k; p.age = 0; p.life = k.life; p.home = null;
    p.dir = rnd() < 0.5 ? -1 : 1; p.arc = rr(10, 22); p.sz = k.size;
    p.minY = typeof minY === 'number' ? minY : -1e9;   // fades out before rising past this line (the stage's top edge)
    return p;
  }
  function stepPopups(dt) {
    var n = 0;
    for (var i = 0; i < MAXPOP; i++) { var p = POP[i]; if (!p.on) continue; p.age += dt; if (p.age >= p.life) { p.on = false; continue; } n++; }
    popLive = n;
  }
  function drawPopups() {
    if (!popLive) return;
    var ar = appRect();                              // cached: reading layout every frame forced a reflow per frame
    var bl = ar ? ar.left : 0, br = ar ? ar.right : (window.innerWidth || 400);
    ctx.lineJoin = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (var i = 0; i < MAXPOP; i++) {
      var p = POP[i];
      if (!p.on) continue;
      var k = p.age / p.life, kk = eo3(k);
      var a = k < 0.07 ? k / 0.07 : (k > 0.62 ? 1 - (k - 0.62) / 0.38 : 1);
      a = clamp(a, 0, 1);
      var sc = 1 + 0.32 * Math.pow(max(0, 1 - k / 0.14), 2);
      var px = p.sz * sc;
      var x = p.x + p.dir * p.arc * sin(kk * PI * 0.85) * 0.9 + p.dir * p.arc * 0.25 * kk;
      var hw = p.txt.length * px * 0.3 + 8;            // keep long engraved popups inside the app column
      if (hw * 2 > br - bl) { px *= (br - bl) / (hw * 2); hw = (br - bl) / 2; }
      x = clamp(x, bl + hw, br - hw);
      var y = p.y - p.k.rise * (k * 0.6 + kk * 0.4);   // mostly linear: an eased rise bunches successive popups at the top
      if (p.home) {                                    // a Heart payout: it rises, then flies into the Ticks total it belongs to
        var hh = clamp((k - 0.28) / 0.72, 0, 1); hh = hh * hh;
        x += (p.home.x - x) * hh; y += (p.home.y - y) * hh; px *= 1 - 0.42 * hh;
        a = k < 0.07 ? k / 0.07 : (k > 0.9 ? (1 - k) / 0.1 : 1);
      } else
      if (y - p.sz * 0.6 < p.minY + 18) a *= clamp((y - p.sz * 0.6 - p.minY) / 18, 0, 1);
      if (a < A_MIN) continue;                         // faded out (or not yet in): six text draws that change no pixel
      /* a Heart payout slides up UNDER the header on its way to the total, instead of crossing the goal line and rate */
      var under = !!(p.home && p.home.clipY > 0);
      if (under) { ctx.save(); ctx.beginPath(); ctx.rect(-1e4, p.home.clipY, 2e5, 1e5); ctx.clip(); }
      if (p.k.halo > 0) {
        ctx.globalCompositeOperation = 'lighter';
        var hs = px * (2.6 + p.txt.length * 0.35);
        ctx.globalAlpha = a * p.k.halo * 0.5;
        ctx.drawImage(glowSprite(col(p.k.glow)), x - hs, y - hs * 0.45, hs * 2, hs * 0.9);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = a;
      ctx.font = '700 ' + px.toFixed(1) + 'px ' + SERIF;
      ctx.lineWidth = Math.max(3, px * 0.2);
      ctx.strokeStyle = 'rgba(12,7,3,0.92)';
      ctx.strokeText(p.txt, x, y);
      ctx.fillStyle = p.k.fill;
      ctx.fillText(p.txt, x, y);
      ctx.globalAlpha = a * 0.55;
      ctx.fillStyle = '#ffffff';
      ctx.save(); ctx.beginPath(); ctx.rect(x - 400, y - px, 800, px * 0.5); ctx.clip();
      ctx.fillText(p.txt, x, y);
      ctx.restore();
      if (under) ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------------ anchors */
  function stageRect() {
    if (clock - rectCache.t > 0.4 || !rectCache.r) {
      if (!gearsEl && hasDoc()) gearsEl = document.getElementById('gears');
      rectCache.r = gearsEl ? gearsEl.getBoundingClientRect() : null;
      rectCache.t = clock;
    }
    return rectCache.r;
  }
  function gearAnchor(t, i) {
    if (I.view && I.view.train === 'tower') { var sp = dialSpot(); if (sp) return { x: sp.x, y: sp.y, r: sp.r * 0.45 }; }   // the clock has the stage: no gear is on it
    var r = stageRect(), gp = null;
    try { if (I.render && I.render.gearPos) gp = I.render.gearPos(t, i); } catch (err) { gp = null; }
    if (r && r.width > 0 && gp && isFinite(gp.x) && isFinite(gp.y)) {
      var vx = isFinite(gp.ax) ? gp.ax : gp.x, vy = isFinite(gp.ay) ? gp.ay : gp.y;   // the visible part of a cropped gear
      var gr = gp.r || 30;
      if (gp.vis != null && gp.vis < 0.999) gr = Math.max(14, gr * Math.max(0.35, gp.vis));
      return { x: r.left + vx, y: r.top + vy, r: gr };
    }
    if (r && r.width > 0) return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: 30 };
    return { x: W / 2, y: H * 0.28, r: 30 };
  }
  function heartAnchor() {
    var tr = (I.view && I.view.train) || 'main';
    return gearAnchor(tr === 'main' ? 'main' : tr, 0);
  }

  /* ------------------------------------------------------------------ camera shake (#app transform) */
  var sh = { p: 0, ox: 0, oy: 0, rot: 0, on: false, ph: [rnd() * 9, rnd() * 9, rnd() * 9], prev: '' };
  function shake(power) {
    if (rm()) return;
    sh.p = max(sh.p, clamp(+power || 0, 0, 1));
  }
  function stepShake(dt) {
    if (sh.p > 0.004) {
      sh.p = max(0, sh.p - dt * 1.55) * exp(-dt * 2.2);
      var m = sh.p * sh.p * 17 + sh.p * 2, t = clock;
      sh.ox = (sin(t * 53 + sh.ph[0]) + 0.5 * sin(t * 97 + sh.ph[1])) * m * 0.66;
      sh.oy = (sin(t * 61 + sh.ph[2]) + 0.5 * sin(t * 89 + sh.ph[0])) * m * 0.66;
      sh.rot = sin(t * 41 + sh.ph[1]) * sh.p * sh.p * 0.55;
      if (!appEl && hasDoc()) appEl = document.getElementById('app');
      if (appEl) {
        if (!sh.on) { sh.prev = appEl.style.transform || ''; sh.on = true; }
        appEl.style.transform = 'translate3d(' + sh.ox.toFixed(2) + 'px,' + sh.oy.toFixed(2) + 'px,0) rotate(' + sh.rot.toFixed(3) + 'deg)';
      }
    } else if (sh.on || sh.p !== 0) {
      sh.p = 0; sh.ox = sh.oy = sh.rot = 0;
      if (sh.on && appEl) appEl.style.transform = sh.prev;
      sh.on = false;
    }
  }

  /* ------------------------------------------------------------------ flashes */
  var FL = [];
  function flash(color, ms, x, y) {
    if (!ctx) return;
    var e = col(color || '#fff1c4');
    FL.push({ c: e, t: 0, d: Math.max(0.05, (ms || 250) / 1000), a: rm() ? 0.28 : 0.52, x: x == null ? W / 2 : x, y: y == null ? H / 2 : y, rad: x == null });
    if (FL.length > 6) FL.shift();
  }
  function stepFlashes(dt) {
    for (var i = FL.length - 1; i >= 0; i--) { FL[i].t += dt; if (FL[i].t >= FL[i].d) FL.splice(i, 1); }
  }
  function drawFlashes() {
    for (var i = 0; i < FL.length; i++) {
      var f = FL[i], k = f.t / f.d, a = f.a * Math.pow(1 - k, 2);
      if (a < A_MIN) continue;                         // the tail of a flash: a full-canvas fill too faint to change a pixel
      if (f.rad) { ctx.globalAlpha = 1; ctx.fillStyle = rgba(f.c, a); ctx.fillRect(0, 0, W, H); }
      else {
        var R = Math.max(W, H) * 1.1;
        var g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, R);
        g.addColorStop(0, rgba(f.c, a)); g.addColorStop(0.35, rgba(f.c, a * 0.5)); g.addColorStop(1, rgba(f.c, a * 0.12));
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
    }
  }

  /* delayed callbacks (fx time) */
  var LT = [];
  function later(sec, fn) { LT.push({ t: sec, fn: fn }); }
  function stepLater(dt) {
    for (var i = LT.length - 1; i >= 0; i--) {
      LT[i].t -= dt;
      if (LT[i].t <= 0) { var f = LT[i].fn; LT.splice(i, 1); try { f(); } catch (err) { console.error('idol fx timer failed:', err); } }
    }
  }

  /* ================================================================== THE AUTOMATON FIGURE
     An art-deco clockwork figure drawn in "figure units": height 1, x centred on 0, y from the crest (0)
     to the soles (1). drawAutomaton(ctx, x, y, h, opts) maps that onto the canvas: x is the horizontal
     centre, y the top of the crest (opts.anchor === 'center' makes y the vertical centre), h the height. */
  var PART_IDS = ['heart', 'lungs', 'larm', 'rarm', 'legs', 'spine', 'head'];
  var TINT = {
    heart: ['#ffb590', '#e2593b', '#6a1d0e'],
    lungs: ['#aef2e3', '#3fb8a6', '#124a42'],
    brass: ['#fbe6a2', '#d9a441', '#79491a'],
    ivory: ['#fff6da', '#e7c779', '#80602a'],
    frame: ['#ecc96e', '#b98530', '#5c3a12']
  };
  var ANCH = { heart: [0, 0.343], lungs: [0, 0.352], larm: [-0.2, 0.39], rarm: [0.2, 0.39], legs: [0, 0.8], spine: [0, 0.42], head: [0, 0.115] };
  /* hit rectangles [x, y, w, h] in figure units, listed in hit-test priority order */
  var LAYOUT = {
    heart: [-0.058, 0.290, 0.116, 0.1], head: [-0.07, 0.0, 0.14, 0.21], larm: [-0.275, 0.225, 0.1, 0.4],
    rarm: [0.175, 0.225, 0.1, 0.4], legs: [-0.14, 0.58, 0.28, 0.42], lungs: [-0.125, 0.265, 0.25, 0.17], spine: [-0.03, 0.235, 0.06, 0.36]
  };
  var HIT_ORDER = ['heart', 'head', 'larm', 'rarm', 'legs', 'lungs', 'spine'];

  function builtOf(b, id, idx) {
    if (b == null) return 0;
    if (typeof b === 'number') return idx < b ? 1 : 0;
    if (typeof b === 'boolean') return b ? 1 : 0;
    if (Array.isArray(b)) {
      if (b.length && typeof b[0] === 'string') return b.indexOf(id) >= 0 ? 1 : 0;
      return b[idx] ? 1 : 0;
    }
    if (typeof b === 'object') return b[id] ? 1 : 0;
    return 0;
  }

  function capsule(c, x1, y1, x2, y2, r1, r2) {
    var a = Math.atan2(y2 - y1, x2 - x1);
    c.beginPath();
    c.arc(x1, y1, r1, a + PI / 2, a + PI * 1.5);
    c.arc(x2, y2, r2, a - PI / 2, a + PI / 2);
    c.closePath();
  }

  function paint(c, st, tint, bb, px) {
    var a = st.a, dm = st.dim, x0 = bb[0], y0 = bb[1], x1 = bb[2], y1 = bb[3];
    if (a < 0.999) {
      c.globalAlpha = 1 - a;
      c.fillStyle = 'rgba(243,226,190,0.035)'; c.fill();
      c.strokeStyle = 'rgba(217,164,65,0.32)'; c.lineWidth = px * 1.1; c.stroke();
    }
    if (a > 0.002) {
      var g = c.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, tint[0]); g.addColorStop(0.42, tint[1]); g.addColorStop(1, tint[2]);
      c.globalAlpha = a * dm; c.fillStyle = g; c.fill();
      c.save(); c.clip();
      var sg = c.createLinearGradient(x0, 0, x1, 0);
      sg.addColorStop(0, 'rgba(255,248,215,0)'); sg.addColorStop(0.22, 'rgba(255,248,215,0.34)');
      sg.addColorStop(0.46, 'rgba(255,248,215,0)'); sg.addColorStop(1, 'rgba(8,4,0,0.4)');
      c.fillStyle = sg; c.fillRect(x0 - 0.02, y0 - 0.02, x1 - x0 + 0.04, y1 - y0 + 0.04);
      c.restore();
      c.globalAlpha = a * dm * 0.92; c.strokeStyle = tint[0]; c.lineWidth = px * 1.25; c.stroke();
    }
    if (st.heat > 0.01) {
      c.globalAlpha = Math.min(1, st.heat * 0.62); c.fillStyle = '#ffe9b4'; c.fill();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = st.heat * 0.8; c.strokeStyle = '#fff6dc'; c.lineWidth = px * 1.6; c.stroke();
      c.globalCompositeOperation = 'source-over';
    }
    c.globalAlpha = 1;
  }
  function ink(c, st, px, m) {
    c.globalAlpha = clamp((st.a - 0.2) * 1.3, 0, 1) * st.dim * (m == null ? 1 : m);
    c.strokeStyle = 'rgba(20,9,2,0.72)'; c.lineWidth = px * 0.95;
  }
  function shine(c, st, px, m) {
    c.globalAlpha = clamp((st.a - 0.2) * 1.3, 0, 1) * st.dim * (m == null ? 0.5 : m);
    c.strokeStyle = 'rgba(255,243,200,0.95)'; c.lineWidth = px * 0.7;
  }
  /* a stroked polyline limb (fingers etc): ghost when unlit */
  function limb(c, st, tint, pts, w, px) {
    var i;
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    if (st.a < 0.999) { c.globalAlpha = 1 - st.a; c.strokeStyle = 'rgba(217,164,65,0.34)'; c.lineWidth = w * 0.8; c.stroke(); }
    if (st.a > 0.002) {
      c.globalAlpha = st.a * st.dim; c.strokeStyle = 'rgba(24,11,2,0.9)'; c.lineWidth = w * 1.45; c.stroke();
      c.strokeStyle = tint[1]; c.lineWidth = w; c.stroke();
      c.strokeStyle = tint[0]; c.lineWidth = w * 0.32; c.globalAlpha = st.a * st.dim * 0.75; c.stroke();
    }
    if (st.heat > 0.01) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = st.heat; c.strokeStyle = '#fff3cc'; c.lineWidth = w; c.stroke(); c.globalCompositeOperation = 'source-over'; }
    c.globalAlpha = 1;
  }
  function disc(c, st, tint, x, y, r, teeth, rot, px) {
    gearPath(c, x, y, r, teeth, rot, r * 0.32, 0.2);
    paint(c, st, tint, [x - r * 1.3, y - r * 1.3, x + r * 1.3, y + r * 1.3], px);
    if (st.a > 0.3) {
      c.beginPath(); c.arc(x, y, r * 0.42, 0, TAU); ink(c, st, px); c.stroke();
      c.beginPath(); c.arc(x, y, r * 0.16, 0, TAU); c.fillStyle = 'rgba(20,9,2,0.8)'; c.globalAlpha = st.a * st.dim; c.fill();
      c.globalAlpha = 1;
    }
  }

  function beatCurve(T) {
    var ph = (T % 1.5) / 1.5;
    return Math.min(1, exp(-Math.pow((ph - 0.07) / 0.045, 2)) + 0.62 * exp(-Math.pow((ph - 0.27) / 0.055, 2)));
  }

  /* ---- individual parts ---- */
  function partHead(c, st, pose, T, px, an) {
    var tint = TINT.brass;
    c.beginPath();
    c.moveTo(-0.036, 0.046); c.lineTo(-0.024, 0.014); c.lineTo(-0.011, 0.032); c.lineTo(0, 0.0); c.lineTo(0.011, 0.032);
    c.lineTo(0.024, 0.014); c.lineTo(0.036, 0.046); c.lineTo(0, 0.040); c.closePath();
    paint(c, st, tint, [-0.04, 0, 0.04, 0.05], px);
    c.beginPath();
    c.moveTo(-0.060, 0.095); c.bezierCurveTo(-0.062, 0.050, -0.035, 0.030, 0, 0.030); c.bezierCurveTo(0.035, 0.030, 0.062, 0.050, 0.060, 0.095);
    c.lineTo(0.058, 0.140); c.lineTo(0.030, 0.188); c.lineTo(0.012, 0.202); c.lineTo(-0.012, 0.202); c.lineTo(-0.030, 0.188); c.lineTo(-0.058, 0.140); c.closePath();
    paint(c, st, tint, [-0.062, 0.03, 0.062, 0.202], px);
    if (st.a > 0.25) {
      ink(c, st, px); c.beginPath();
      c.moveTo(-0.058, 0.094); c.lineTo(-0.012, 0.104); c.lineTo(0, 0.100); c.lineTo(0.012, 0.104); c.lineTo(0.058, 0.094);
      c.moveTo(0, 0.042); c.lineTo(0, 0.098);
      c.moveTo(-0.052, 0.140); c.lineTo(-0.030, 0.182); c.moveTo(0.052, 0.140); c.lineTo(0.030, 0.182);
      c.moveTo(-0.014, 0.160); c.lineTo(0.014, 0.160); c.moveTo(-0.012, 0.170); c.lineTo(0.012, 0.170); c.moveTo(-0.010, 0.180); c.lineTo(0.010, 0.180);
      c.stroke();
      shine(c, st, px); c.beginPath(); c.moveTo(-0.05, 0.092); c.lineTo(-0.013, 0.1015); c.moveTo(0.05, 0.092); c.lineTo(0.013, 0.1015); c.stroke();
      c.beginPath(); c.arc(0, 0.068, 0.0065, 0, TAU); ink(c, st, px); c.stroke();
      c.globalAlpha = 1;
    }
    // eyes: dark slits, teal light when open
    var open = pose.eyes != null ? pose.eyes : (st.a > 0.5 ? 1 : 0);
    open = clamp(open, 0, 1) * clamp(st.a * 1.4, 0, 1);
    var lit = open > 0.03, ew = 0.0125, eh = 0.0125 * Math.max(0.12, open), sg;
    for (sg = -1; sg <= 1; sg += 2) {
      var ex = sg * 0.028, ey = 0.121;
      c.beginPath();
      c.moveTo(ex - ew, ey - eh * 0.5); c.lineTo(ex + ew, ey - eh); c.lineTo(ex + ew, ey + eh * 0.5); c.lineTo(ex - ew, ey + eh); c.closePath();
      c.globalAlpha = 1; c.fillStyle = lit ? 'rgba(6,28,26,0.95)' : 'rgba(0,0,0,0.35)'; c.fill();
      if (!lit) { c.strokeStyle = 'rgba(217,164,65,0.35)'; c.lineWidth = px; c.stroke(); }
      if (lit) {
        var pulse = 0.88 + 0.12 * sin(T * 4 + sg);
        c.save(); c.globalCompositeOperation = 'lighter';
        var gr = c.createRadialGradient(ex, ey, 0, ex, ey, 0.034 * (0.5 + open));
        gr.addColorStop(0, 'rgba(160,255,238,' + (0.6 * open * pulse) + ')'); gr.addColorStop(0.4, 'rgba(63,184,166,' + (0.28 * open) + ')'); gr.addColorStop(1, 'rgba(63,184,166,0)');
        c.fillStyle = gr; c.fillRect(ex - 0.05, ey - 0.05, 0.1, 0.1);
        c.fillStyle = 'rgba(214,255,248,' + (0.95 * open) + ')'; c.fill();
        c.restore();
      }
    }
    c.globalAlpha = 1;
  }

  function partFrame(c, st, px) {
    // neck rings
    c.beginPath();
    c.moveTo(-0.026, 0.198); c.lineTo(0.026, 0.198); c.lineTo(0.022, 0.246); c.lineTo(-0.022, 0.246); c.closePath();
    paint(c, st, TINT.frame, [-0.026, 0.198, 0.026, 0.246], px);
    if (st.a > 0.25) { ink(c, st, px); c.beginPath(); c.moveTo(-0.025, 0.212); c.lineTo(0.025, 0.212); c.moveTo(-0.024, 0.224); c.lineTo(0.024, 0.224); c.moveTo(-0.023, 0.236); c.lineTo(0.023, 0.236); c.stroke(); }
    // torso shell
    c.beginPath();
    c.moveTo(-0.092, 0.244); c.lineTo(-0.168, 0.262); c.lineTo(-0.160, 0.318); c.lineTo(-0.122, 0.452); c.lineTo(-0.084, 0.545); c.lineTo(-0.108, 0.596);
    c.lineTo(0.108, 0.596); c.lineTo(0.084, 0.545); c.lineTo(0.122, 0.452); c.lineTo(0.160, 0.318); c.lineTo(0.168, 0.262); c.lineTo(0.092, 0.244); c.closePath();
    paint(c, st, TINT.frame, [-0.17, 0.244, 0.17, 0.596], px);
    if (st.a > 0.25) {
      ink(c, st, px, 0.8); c.beginPath();
      c.moveTo(-0.092, 0.244); c.lineTo(0, 0.275); c.lineTo(0.092, 0.244);
      c.moveTo(-0.082, 0.5); c.lineTo(0, 0.52); c.lineTo(0.082, 0.5);
      c.moveTo(-0.086, 0.55); c.lineTo(0.086, 0.55);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  function partSpine(c, st, pose, T, px) {
    var j, y, w, tint = TINT.ivory;
    // cable
    c.beginPath(); c.rect(-0.0055, 0.24, 0.011, 0.36);
    paint(c, { a: st.a, dim: st.dim * 0.8, heat: 0 }, TINT.frame, [-0.006, 0.24, 0.006, 0.6], px);
    for (j = 0; j < 9; j++) {
      y = 0.265 + j * 0.0385; w = 0.025 + j * 0.0016;
      var vs = { a: st.a, dim: st.dim, heat: st.heat };
      if (pose.spineLit != null) {
        var jb = 8 - j, lit = clamp(pose.spineLit * 10.5 - jb, 0, 1);
        vs.a = lit > 0 ? 1 : st.a; vs.heat = Math.max(st.heat, lit * (1 - 0.8 * clamp((pose.spineLit * 10.5 - jb - 1) / 3.5, 0, 1)));
      }
      c.beginPath();
      c.moveTo(-w * 0.55, y - 0.0145); c.lineTo(w * 0.55, y - 0.0145); c.lineTo(w, y); c.lineTo(w * 0.55, y + 0.0145); c.lineTo(-w * 0.55, y + 0.0145); c.lineTo(-w, y); c.closePath();
      paint(c, vs, tint, [-w, y - 0.015, w, y + 0.015], px);
      if (vs.a > 0.3) { ink(c, vs, px, 0.8); c.beginPath(); c.moveTo(-w * 0.55, y); c.lineTo(w * 0.55, y); c.stroke(); }
    }
  }

  function partRibs(c, st, px) {
    var k, s, y0, wo;
    for (k = 0; k < 5; k++) {
      y0 = 0.272 + k * 0.036; wo = 0.120 - k * 0.0085;
      for (s = -1; s <= 1; s += 2) {
        c.beginPath();
        c.moveTo(s * 0.016, y0);
        c.quadraticCurveTo(s * wo, y0 - 0.012, s * (wo - 0.003), y0 + 0.030);
        c.quadraticCurveTo(s * (wo - 0.012), y0 + 0.054, s * 0.020, y0 + 0.046);
        if (st.a < 0.999) { c.globalAlpha = 1 - st.a; c.strokeStyle = 'rgba(217,164,65,0.22)'; c.lineWidth = px * 1.1; c.stroke(); }
        if (st.a > 0.002) {
          c.globalAlpha = st.a * st.dim; c.strokeStyle = 'rgba(24,11,2,0.85)'; c.lineWidth = px * 4.2; c.stroke();
          c.strokeStyle = k % 2 ? '#c9953a' : '#d9a441'; c.lineWidth = px * 2.8; c.stroke();
          c.strokeStyle = 'rgba(255,243,200,0.65)'; c.lineWidth = px * 0.9; c.stroke();
        }
        if (st.heat > 0.01) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = st.heat; c.strokeStyle = '#ffeebb'; c.lineWidth = px * 3; c.stroke(); c.globalCompositeOperation = 'source-over'; }
      }
    }
    c.globalAlpha = 1;
  }

  function lungPath(c, s) {
    c.beginPath();
    c.moveTo(s * 0.024, 0.284);
    c.bezierCurveTo(s * 0.062, 0.268, s * 0.112, 0.300, s * 0.112, 0.362);
    c.bezierCurveTo(s * 0.112, 0.410, s * 0.082, 0.432, s * 0.050, 0.424);
    c.bezierCurveTo(s * 0.034, 0.420, s * 0.026, 0.400, s * 0.024, 0.380);
    c.closePath();
  }
  function partLungs(c, st, pose, T, px, an) {
    var tint = TINT.lungs, s, i;
    var br = pose.breath != null ? pose.breath : (an && st.a > 0.5 ? 0.5 + 0.5 * sin(T * 1.3) : 0);
    // trachea + bronchi
    c.beginPath(); c.moveTo(0, 0.246); c.lineTo(0, 0.292); c.moveTo(0, 0.292); c.quadraticCurveTo(-0.012, 0.302, -0.034, 0.322); c.moveTo(0, 0.292); c.quadraticCurveTo(0.012, 0.302, 0.034, 0.322);
    if (st.a < 0.999) { c.globalAlpha = 1 - st.a; c.strokeStyle = 'rgba(217,164,65,0.3)'; c.lineWidth = px * 1.4; c.stroke(); }
    if (st.a > 0.002) { c.globalAlpha = st.a * st.dim; c.strokeStyle = 'rgba(8,30,26,0.9)'; c.lineWidth = px * 4; c.stroke(); c.strokeStyle = tint[1]; c.lineWidth = px * 2.4; c.stroke(); }
    c.globalAlpha = 1;
    for (s = -1; s <= 1; s += 2) {
      c.save();
      c.translate(s * 0.045, 0.34); c.scale(1 + 0.04 * br, 1 + 0.07 * br); c.translate(-s * 0.045, -0.34);
      lungPath(c, s);
      paint(c, st, tint, [s < 0 ? -0.112 : 0.024, 0.268, s < 0 ? -0.024 : 0.112, 0.432], px);
      if (st.a > 0.25) {
        c.save(); lungPath(c, s); c.clip();
        ink(c, st, px, 0.9); c.beginPath();
        for (i = 0; i < 6; i++) {
          var yy = 0.296 + i * 0.022;
          c.moveTo(s * 0.02, yy); c.quadraticCurveTo(s * 0.07, yy - 0.012, s * 0.12, yy + 0.002);
        }
        c.stroke();
        shine(c, st, px, 0.35); c.beginPath();
        for (i = 0; i < 6; i++) { var y2 = 0.299 + i * 0.022; c.moveTo(s * 0.02, y2); c.quadraticCurveTo(s * 0.07, y2 - 0.012, s * 0.12, y2 + 0.002); }
        c.stroke();
        c.restore();
      }
      c.restore();
    }
    c.globalAlpha = 1;
  }

  function partHeart(c, st, pose, T, px, an) {
    var tint = TINT.heart, cx = 0, cy = 0.343, s = 0.04;
    var beat = pose.beat != null ? pose.beat : (an && st.a > 0.5 ? beatCurve(T) : 0);
    c.save();
    var sc = 1 + 0.09 * beat;
    c.translate(cx, cy); c.scale(sc, sc); c.translate(-cx, -cy);
    // aorta stubs
    c.beginPath(); c.rect(-0.014, 0.287, 0.01, 0.022); c.rect(0.004, 0.287, 0.01, 0.022);
    paint(c, st, tint, [-0.014, 0.287, 0.014, 0.31], px);
    c.beginPath();
    c.moveTo(cx, cy + s * 1.02);
    c.bezierCurveTo(cx - s * 1.55, cy + s * 0.12, cx - s * 1.15, cy - s * 1.15, cx, cy - s * 0.42);
    c.bezierCurveTo(cx + s * 1.15, cy - s * 1.15, cx + s * 1.55, cy + s * 0.12, cx, cy + s * 1.02);
    c.closePath();
    paint(c, st, tint, [-0.06, cy - 0.05, 0.06, cy + 0.045], px);
    if (st.a > 0.25) {
      // ring gear set into the heart
      gearPath(c, cx, cy + 0.004, 0.0185, 9, an ? T * 0.9 : 0.3, 0.0055, 0.2);
      c.globalAlpha = clamp((st.a - 0.2) * 1.3, 0, 1) * st.dim; c.fillStyle = 'rgba(40,10,4,0.55)'; c.fill();
      c.strokeStyle = 'rgba(255,226,150,0.95)'; c.lineWidth = px * 1.1; c.stroke();
      c.beginPath(); c.arc(cx, cy + 0.004, 0.006, 0, TAU); c.fillStyle = '#ffe2a0'; c.fill();
      ink(c, st, px, 0.8); c.beginPath(); c.moveTo(cx, cy - s * 0.4); c.lineTo(cx, cy - 0.02); c.stroke();
    }
    // inner glow
    if (st.a > 0.3 && (beat > 0.02 || st.dim >= 0.9)) {
      c.globalCompositeOperation = 'lighter';
      var gr = c.createRadialGradient(cx, cy, 0, cx, cy, 0.075);
      var ga = (0.18 + 0.5 * beat) * st.a * Math.min(1, st.dim + 0.3);
      gr.addColorStop(0, 'rgba(255,150,90,' + ga + ')'); gr.addColorStop(1, 'rgba(255,90,40,0)');
      c.globalAlpha = 1; c.fillStyle = gr; c.fillRect(-0.09, cy - 0.09, 0.18, 0.18);
      c.globalCompositeOperation = 'source-over';
    }
    c.restore();
    c.globalAlpha = 1;
  }

  function footPath(c, ax, ay, s) {
    c.beginPath();
    c.moveTo(ax - s * 0.026, ay); c.lineTo(ax + s * 0.026, ay); c.lineTo(ax + s * 0.060, ay + 0.044); c.lineTo(ax + s * 0.064, ay + 0.071);
    c.lineTo(ax - s * 0.028, ay + 0.071); c.lineTo(ax - s * 0.028, ay + 0.04); c.closePath();
  }
  function partLegs(c, st, pose, T, px, an) {
    var tint = TINT.brass, s;
    // pelvis plate
    c.beginPath();
    c.moveTo(-0.114, 0.585); c.lineTo(0.114, 0.585); c.lineTo(0.102, 0.632); c.lineTo(0.05, 0.652); c.lineTo(0, 0.668); c.lineTo(-0.05, 0.652); c.lineTo(-0.102, 0.632); c.closePath();
    paint(c, st, tint, [-0.114, 0.585, 0.114, 0.668], px);
    if (st.a > 0.25) { ink(c, st, px); c.beginPath(); c.moveTo(-0.1, 0.6); c.lineTo(0, 0.628); c.lineTo(0.1, 0.6); c.moveTo(0, 0.628); c.lineTo(0, 0.66); c.stroke(); }
    for (s = -1; s <= 1; s += 2) {
      var lift = clamp(s > 0 ? (pose.legLiftR || 0) : (pose.legLiftL || 0), 0, 1);
      var hx = s * 0.058, hy = 0.628, kx = s * 0.071, ky = 0.775 - lift * 0.05, ax = s * 0.064, ay = 0.925 - lift * 0.115;
      capsule(c, hx, hy, kx, ky, 0.031, 0.022);
      paint(c, st, tint, [Math.min(hx, kx) - 0.03, hy, Math.max(hx, kx) + 0.03, ky], px);
      capsule(c, kx, ky, ax, ay, 0.022, 0.0155);
      paint(c, st, tint, [Math.min(kx, ax) - 0.025, ky, Math.max(kx, ax) + 0.025, ay], px);
      if (st.a > 0.25) {
        ink(c, st, px, 0.9); c.beginPath();
        c.moveTo(hx - 0.02, hy + 0.06); c.lineTo(hx + s * 0.002, hy + 0.074); c.lineTo(hx + 0.02, hy + 0.06);
        c.moveTo(kx - 0.015, ky + 0.06); c.lineTo(kx, ky + 0.07); c.lineTo(kx + 0.015, ky + 0.06);
        c.stroke();
      }
      disc(c, st, tint, hx, hy, 0.027, 10, (an ? T * 0.3 : 0) * s, px);
      disc(c, st, tint, kx, ky, 0.0235, 9, (an ? -T * 0.35 : 0) * s, px);
      footPath(c, ax, ay, s);
      paint(c, st, tint, [ax - 0.03, ay, ax + s * 0.064 + 0.03, ay + 0.071], px);
      disc(c, st, tint, ax, ay, 0.0155, 8, 0.4, px);
    }
    c.globalAlpha = 1;
  }

  function partArm(c, st, pose, T, px, an, s) {
    var tint = TINT.brass;
    var Sx = s * 0.182, Sy = 0.268, Ex = s * 0.232, Ey = 0.398, Wx = s * 0.210, Wy = 0.520;
    var fxs = s < 0 ? pose.flexL : pose.flexR;
    var flex = clamp(fxs != null ? fxs : (pose.flex || 0), 0, 1);
    capsule(c, Sx, Sy, Ex, Ey, 0.0215, 0.0175);
    paint(c, st, tint, [Math.min(Sx, Ex) - 0.03, Sy, Math.max(Sx, Ex) + 0.03, Ey], px);
    capsule(c, Ex, Ey, Wx, Wy, 0.0185, 0.0135);
    paint(c, st, tint, [Math.min(Ex, Wx) - 0.025, Ey, Math.max(Ex, Wx) + 0.025, Wy], px);
    if (st.a > 0.25) {
      ink(c, st, px, 0.9); c.beginPath();
      c.moveTo(Sx - 0.016, Sy + 0.06); c.lineTo(Sx + s * 0.012, Sy + 0.074); c.lineTo(Sx + 0.016, Sy + 0.06);
      c.moveTo(Ex - 0.013, Ey + 0.052); c.lineTo(Ex, Ey + 0.062); c.lineTo(Ex + 0.013, Ey + 0.052);
      c.stroke();
    }
    // pauldron: a stepped deco fan over the shoulder
    c.beginPath(); c.arc(Sx, Sy + 0.004, 0.044, PI, 0); c.lineTo(Sx + 0.03, Sy + 0.02); c.lineTo(Sx - 0.03, Sy + 0.02); c.closePath();
    paint(c, st, tint, [Sx - 0.044, Sy - 0.04, Sx + 0.044, Sy + 0.02], px);
    if (st.a > 0.25) {
      ink(c, st, px, 0.9); c.beginPath(); c.arc(Sx, Sy + 0.004, 0.03, PI, 0); c.arc(Sx, Sy + 0.004, 0.016, PI, 0); c.stroke();
    }
    disc(c, st, tint, Sx, Sy + 0.022, 0.0255, 9, (an ? T * 0.4 : 0) * s, px);
    disc(c, st, tint, Ex, Ey, 0.0205, 8, (an ? -T * 0.5 : 0) * s, px);
    disc(c, st, tint, Wx, Wy, 0.0155, 7, 0.3, px);
    // palm
    c.beginPath(); c.moveTo(Wx - 0.021, Wy + 0.008); c.lineTo(Wx + 0.021, Wy + 0.008); c.lineTo(Wx + 0.019, Wy + 0.034); c.lineTo(Wx - 0.019, Wy + 0.034); c.closePath();
    paint(c, st, tint, [Wx - 0.021, Wy + 0.008, Wx + 0.021, Wy + 0.034], px);
    // fingers: two phalanges each, curling toward the body with flex
    var lens = [0.032, 0.040, 0.037, 0.029], i, fa, bx, by, a1, a2, x1, y1, x2, y2, inward = -s;
    var fw = 0.0072;
    for (i = 0; i < 4; i++) {
      bx = Wx + (i - 1.5) * 0.0115; by = Wy + 0.034;
      fa = (i - 1.5) * 0.10 * s * 0.0 + (i - 1.5) * 0.08;       // fan, symmetrical
      a1 = PI / 2 + fa + inward * flex * 0.55;
      a2 = a1 + inward * flex * 1.35;
      x1 = bx + cos(a1) * lens[i] * 0.55; y1 = by + sin(a1) * lens[i] * 0.55;
      x2 = x1 + cos(a2) * lens[i] * 0.5; y2 = y1 + sin(a2) * lens[i] * 0.5;
      limb(c, st, tint, [bx, by, x1, y1, x2, y2], fw, px);
    }
    // thumb on the inner side
    var tx = Wx - s * 0.021, ty = Wy + 0.014, ta = PI / 2 - s * (0.75 - flex * 0.5);
    limb(c, st, tint, [tx, ty, tx + cos(ta) * 0.016, ty + sin(ta) * 0.016, tx + cos(ta - s * flex * 0.8) * 0.03, ty + sin(ta - s * flex * 0.8) * 0.03], fw, px);
    c.globalAlpha = 1;
  }

  /* unit-space position of a named point on a part, for flourishes */
  function partPoint(id, which) {
    var a = ANCH[id] || [0, 0.5];
    if (id === 'larm' || id === 'rarm') {
      var s = id === 'larm' ? -1 : 1;
      if (which === 'hand') return [s * 0.212, 0.56];
      if (which === 'elbow') return [s * 0.232, 0.398];
      if (which === 'shoulder') return [s * 0.182, 0.29];
    }
    if (id === 'legs') {
      if (which === 'footL') return [-0.064, 0.995];
      if (which === 'footR') return [0.064, 0.995];
    }
    if (id === 'head' && which === 'eyeL') return [-0.028, 0.121];
    if (id === 'head' && which === 'eyeR') return [0.028, 0.121];
    return a;
  }

  /* ---- the figure ---- */
  function figure(c, X, Y, Hh, o) {
    o = o || {};
    var an = o.t != null, T = an ? +o.t : 0, pose = o.pose || {}, px = 1 / Hh, dimAll = o.dim == null ? 1 : o.dim;
    var top = o.anchor === 'center' ? Y - Hh / 2 : Y;
    var hl = o.highlight; if (typeof hl === 'number') hl = PART_IDS[hl];
    var S = {}, i, id, ov, base;
    for (i = 0; i < PART_IDS.length; i++) {
      id = PART_IDS[i]; ov = o.parts && o.parts[id]; base = builtOf(o.built, id, i);
      S[id] = {
        a: ov && ov.a != null ? ov.a : base, heat: ov && ov.heat ? ov.heat : 0, dx: ov && ov.dx || 0, dy: ov && ov.dy || 0,
        sc: ov && ov.sc || 1, dim: ov && ov.dim != null ? ov.dim : dimAll
      };
      if (hl === id) S[id].heat = Math.max(S[id].heat, (an ? 0.10 + 0.08 * sin(T * 3.2) : 0.14));
    }
    var hb = builtOf(o.built, 'heart', 0);
    var ovR = o.parts && o.parts.ribs, ovF = o.parts && o.parts.frame;
    S.ribs = { a: ovR && ovR.a != null ? ovR.a : hb, heat: ovR && ovR.heat || 0, dim: ovR && ovR.dim != null ? ovR.dim : dimAll };
    S.frame = { a: (ovF && ovF.a != null ? ovF.a : hb) * 0.55, heat: ovF && ovF.heat || 0, dim: ovF && ovF.dim != null ? ovF.dim : dimAll };

    c.save();
    c.translate(X, top); c.scale(Hh, Hh);
    c.lineJoin = 'round'; c.lineCap = 'round';

    if (o.floor !== false) {
      c.save(); c.translate(0, 0.998); c.scale(1, 0.16);
      var fg = c.createRadialGradient(0, 0, 0, 0, 0, 0.34);
      fg.addColorStop(0, 'rgba(217,164,65,' + (0.20 * dimAll) + ')'); fg.addColorStop(0.5, 'rgba(217,164,65,' + (0.06 * dimAll) + ')'); fg.addColorStop(1, 'rgba(217,164,65,0)');
      c.fillStyle = fg; c.fillRect(-0.36, -0.36, 0.72, 0.72); c.restore();
    }

    function wrap(id, fn, a1, a2) {
      var st = S[id];
      c.save();
      if (st.dx || st.dy || st.sc !== 1) {
        var an0 = ANCH[id];
        c.translate(an0[0] + st.dx, an0[1] + st.dy); c.scale(st.sc, st.sc); c.translate(-an0[0], -an0[1]);
      }
      fn(c, st, pose, T, px, an, a1, a2);
      c.restore();
    }
    partFrame(c, S.frame, px);
    wrap('spine', partSpine);
    partRibs(c, S.ribs, px);
    wrap('lungs', partLungs);
    wrap('heart', partHeart);
    wrap('legs', partLegs);
    wrap('larm', partArm, -1);
    wrap('rarm', partArm, 1);
    wrap('head', partHead);

    if (hl && ANCH[hl]) {
      var ha = ANCH[hl], rad = hl === 'legs' ? 0.26 : (hl === 'heart' ? 0.1 : 0.17);
      var pls = an ? 0.55 + 0.45 * sin(T * 3.2) : 0.8;
      c.globalCompositeOperation = 'lighter';
      var hg = c.createRadialGradient(ha[0], ha[1], 0, ha[0], ha[1], rad);
      hg.addColorStop(0, 'rgba(255,226,140,' + (0.28 * pls) + ')'); hg.addColorStop(1, 'rgba(255,200,90,0)');
      c.fillStyle = hg; c.fillRect(ha[0] - rad, ha[1] - rad, rad * 2, rad * 2);
      c.globalCompositeOperation = 'source-over';
    }
    c.restore();
    c.globalAlpha = 1;
  }

  function drawAutomaton(c, x, y, h, opts) {
    if (!c || !(h > 0)) return;
    var o = opts || {};
    if (o.built == null && I.S) o = shallowWith(o, 'built', I.S.built);
    figure(c, x, y, h, o);
  }
  function shallowWith(o, k, v) { var r = {}, p; for (p in o) r[p] = o[p]; r[k] = v; return r; }
  /* rectangles in the caller's coordinates: { heart: {x,y,w,h}, ... } */
  function automatonLayout(x, y, h, opts) {
    var top = opts && opts.anchor === 'center' ? y - h / 2 : y, out = {}, i, L;
    for (i = 0; i < PART_IDS.length; i++) {
      L = LAYOUT[PART_IDS[i]];
      out[PART_IDS[i]] = { x: x + L[0] * h, y: top + L[1] * h, w: L[2] * h, h: L[3] * h };
    }
    return out;
  }
  function automatonHit(x, y, h, px, py, opts) {
    var lay = automatonLayout(x, y, h, opts), i, r, pad = h * 0.012;
    for (i = 0; i < HIT_ORDER.length; i++) {
      r = lay[HIT_ORDER[i]];
      if (px >= r.x - pad && px <= r.x + r.w + pad && py >= r.y - pad && py <= r.y + r.h + pad) return HIT_ORDER[i];
    }
    return null;
  }

  /* ================================================================== THE GOLDEN COG */
  var GS = 84, GR = 31;                 // button size, gear radius (css px)
  var gold = null, goldSuppress = false, lastGoldPos = { x: 195, y: 300 };

  function goldGearPath(g, cx, cy, R, rot) {
    var teeth = 12, step = TAU / teeth, th = R * 0.17, root = R - th, k, a;
    g.beginPath();
    for (k = 0; k < teeth; k++) {
      a = rot + k * step;
      var pts = [[-0.40, root], [-0.23, R], [0.23, R], [0.40, root], [0.5, root - 0.5]];
      for (var j = 0; j < 4; j++) {
        var aa = a + pts[j][0] * step, rad = pts[j][1];
        if (k === 0 && j === 0) g.moveTo(cx + cos(aa) * rad, cy + sin(aa) * rad); else g.lineTo(cx + cos(aa) * rad, cy + sin(aa) * rad);
      }
    }
    g.closePath();
  }
  function drawGoldCog(g, S, rot, T) {
    var cx = S / 2, cy = S / 2, R = GR, k, a;
    g.clearRect(0, 0, S, S);
    var pulse = 0.5 + 0.5 * sin(T * 3.4);
    var h = g.createRadialGradient(cx, cy, R * 0.55, cx, cy, S * 0.5);
    h.addColorStop(0, 'rgba(255,214,90,' + (0.5 + 0.2 * pulse) + ')'); h.addColorStop(0.55, 'rgba(255,186,60,0.15)'); h.addColorStop(1, 'rgba(255,186,60,0)');
    g.fillStyle = h; g.fillRect(0, 0, S, S);
    // body
    goldGearPath(g, cx, cy, R, rot);
    var gr = g.createRadialGradient(cx - R * 0.38, cy - R * 0.46, R * 0.04, cx, cy, R * 1.12);
    gr.addColorStop(0, '#fffbe0'); gr.addColorStop(0.2, '#ffe27a'); gr.addColorStop(0.5, '#e6aa2e'); gr.addColorStop(0.82, '#9c6414'); gr.addColorStop(1, '#5a3508');
    g.fillStyle = gr; g.fill();
    g.lineJoin = 'round'; g.lineWidth = 1.5; g.strokeStyle = '#4a2a06'; g.stroke();
    // engraved tooth lines
    g.save(); goldGearPath(g, cx, cy, R, rot); g.clip();
    g.strokeStyle = 'rgba(70,38,6,0.5)'; g.lineWidth = 0.9; g.beginPath();
    for (k = 0; k < 12; k++) { a = rot + (k + 0.5) * TAU / 12; g.moveTo(cx + cos(a) * R * 0.78, cy + sin(a) * R * 0.78); g.lineTo(cx + cos(a) * R * 1.02, cy + sin(a) * R * 1.02); }
    g.stroke();
    // rim groove
    g.beginPath(); g.arc(cx, cy, R * 0.74, 0, TAU); g.strokeStyle = 'rgba(60,30,4,0.75)'; g.lineWidth = 1.7; g.stroke();
    g.beginPath(); g.arc(cx, cy, R * 0.74 + 1.7, 0, TAU); g.strokeStyle = 'rgba(255,238,170,0.6)'; g.lineWidth = 0.8; g.stroke();
    // spoke windows
    for (k = 0; k < 5; k++) {
      a = rot + (k + 0.5) * TAU / 5; var hw = TAU / 5 * 0.5 - 0.17;
      g.beginPath(); g.arc(cx, cy, R * 0.6, a - hw, a + hw); g.arc(cx, cy, R * 0.34, a + hw * 0.92, a - hw * 0.92, true); g.closePath();
      g.fillStyle = 'rgba(22,10,1,0.86)'; g.fill();
      g.strokeStyle = 'rgba(255,230,140,0.7)'; g.lineWidth = 0.9; g.stroke();
    }
    // fixed light: soft gloss, upper left
    var gl = g.createRadialGradient(cx - R * 0.42, cy - R * 0.55, 0, cx - R * 0.42, cy - R * 0.55, R * 0.95);
    gl.addColorStop(0, 'rgba(255,255,255,0.55)'); gl.addColorStop(0.5, 'rgba(255,250,220,0.12)'); gl.addColorStop(1, 'rgba(255,250,220,0)');
    g.fillStyle = gl; g.fillRect(0, 0, S, S);
    var sh2 = g.createLinearGradient(cx + R * 0.2, cy + R * 0.2, cx + R, cy + R);
    sh2.addColorStop(0, 'rgba(40,18,0,0)'); sh2.addColorStop(1, 'rgba(40,18,0,0.45)');
    g.fillStyle = sh2; g.fillRect(0, 0, S, S);
    g.restore();
    // hub
    g.beginPath(); g.arc(cx, cy, R * 0.3, 0, TAU);
    var hg = g.createRadialGradient(cx - R * 0.1, cy - R * 0.12, 1, cx, cy, R * 0.3);
    hg.addColorStop(0, '#fffbe6'); hg.addColorStop(0.5, '#f0bd44'); hg.addColorStop(1, '#8a5614');
    g.fillStyle = hg; g.fill(); g.strokeStyle = '#4a2a06'; g.lineWidth = 1.2; g.stroke();
    // ember jewel
    g.beginPath(); g.arc(cx, cy, R * 0.115, 0, TAU);
    var jg = g.createRadialGradient(cx - 1, cy - 1.5, 0, cx, cy, R * 0.12);
    jg.addColorStop(0, '#ffd6b0'); jg.addColorStop(0.5, '#e2593b'); jg.addColorStop(1, '#6a1608');
    g.fillStyle = jg; g.fill();
    // twinkle
    var tw = Math.pow(max(0, sin(T * 3.1)), 6), ts = 4 + 11 * tw;
    var tx = cx - R * 0.5, ty = cy - R * 0.58;
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(255,255,230,' + (0.35 + 0.65 * tw) + ')';
    g.beginPath(); g.moveTo(tx - ts, ty); g.lineTo(tx, ty - 1); g.lineTo(tx + ts, ty); g.lineTo(tx, ty + 1); g.closePath();
    g.moveTo(tx, ty - ts); g.lineTo(tx + 1, ty); g.lineTo(tx, ty + ts); g.lineTo(tx - 1, ty); g.closePath(); g.fill();
    g.globalCompositeOperation = 'source-over';
  }

  function goldSpawn(life) {
    if (gold || !hasDoc() || !document.body) return;
    var el = document.createElement('button');
    el.type = 'button'; el.id = 'golden-cog'; el.setAttribute('aria-label', 'Golden Cog');
    var st = el.style;
    st.position = 'fixed'; st.left = '0'; st.top = '0'; st.width = GS + 'px'; st.height = GS + 'px'; st.margin = '0'; st.padding = '0';
    st.border = '0'; st.background = 'none'; st.borderRadius = '50%'; st.zIndex = '55';   /* above the stage and fx canvas, below modals (60) and toasts */ st.pointerEvents = 'auto'; st.cursor = 'pointer';
    st.touchAction = 'manipulation'; st.webkitTapHighlightColor = 'transparent'; st.outline = 'none'; st.willChange = 'transform,opacity';
    st.userSelect = 'none'; st.webkitUserSelect = 'none'; st.transform = 'translate3d(-200px,-200px,0)'; st.opacity = '0';
    var gdpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var cvs = mkCanvas(Math.round(GS * gdpr), Math.round(GS * gdpr));
    cvs.style.cssText = 'display:block;width:' + GS + 'px;height:' + GS + 'px;pointer-events:none';
    el.appendChild(cvs);
    document.body.appendChild(el);
    var g = cvs.getContext('2d'); g.setTransform(gdpr, 0, 0, gdpr, 0, 0);
    var dir = rnd() < 0.5 ? -1 : 1, total = life > 0 ? life : ((bal().GOLDEN || {}).life || 13);
    gold = {
      el: el, cvs: cvs, g: g, gdpr: gdpr, x: dir > 0 ? -GR * 1.2 : W + GR * 1.2, y: H * 0.4, dir: dir, sp: clamp(W * 0.17, 56, 110),
      rot: rnd() * TAU, age: 0, rem: total, total: total, hop: rnd(), ph: rnd() * TAU, entered: false, dying: -1, tapped: false, tw: 0, sparkT: 0
    };
    el.addEventListener('pointerdown', onGoldDown);
    el.addEventListener('click', function (e) { if (e.detail === 0) onGoldDown(e); });     // keyboard activation
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    lastGoldPos = { x: gold.x, y: gold.y };
  }
  function onGoldDown(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (e && e.stopPropagation) e.stopPropagation();
    if (!gold || gold.tapped) return;
    gold.tapped = true; goldSuppress = true;
    lastGoldPos = { x: gold.x, y: gold.y };
    try { if (I.act && I.S) I.act(I.S, { k: 'golden' }); } catch (err) { console.error('idol golden tap failed:', err); }
    gold.dying = 0;
  }
  function goldRemove() {
    if (!gold) return;
    if (gold.el.parentNode) gold.el.parentNode.removeChild(gold.el);
    gold = null;
  }
  function goldMiss() {
    if (!gold || gold.tapped) return;
    goldSuppress = true;
    gold.dying = 0; gold.tapped = true;
    var x = gold.x, y = gold.y, i, p;
    for (i = 0; i < qty(14); i++) { p = mk(T_PUFF, x + rr(-14, 14), y + rr(-14, 14), rr(-30, 30), rr(-60, -10), rr(0.7, 1.2), 8, '#d9a441'); p.size1 = 30; p.a0 = 0.35; p.add = true; }
    for (i = 0; i < qty(10); i++) { p = mk(T_SPARK, x, y, rr(-60, 60), rr(-100, -20), rr(0.5, 0.9), 1.4, '#f4d27a'); p.g = 160; p.drag = 1; }
  }
  function stepGold(dt) {
    var s = I.S, life = (s && s.golden) ? s.golden.life : 0;
    if (!(life > 0)) goldSuppress = false;
    if (!gold) {
      if (life > 0 && !goldSuppress) goldSpawn(life);
      if (!gold) return;
    }
    var g = gold; g.age += dt; g.tw += dt;
    var bl = 0, br = W;
    if (appEl) { var ar = appEl.getBoundingClientRect(); if (ar.width > 40) { bl = ar.left; br = ar.right; } }
    if (!g.init) { g.init = true; g.x = g.dir > 0 ? bl - GR * 1.2 : br + GR * 1.2; g.sp = clamp((br - bl) * 0.17, 56, 110); }
    if (g.dying >= 0) { g.dying += dt; if (g.dying > 0.26) { goldRemove(); return; } }
    else {
      g.rem = life > 0 ? life : g.rem - dt;
      if (g.rem <= 0 && g.age > 0.5) { goldMiss(); }
    }
    var lo = bl + GR + 6, hi = br - GR - 6;
    var spd = g.dying >= 0 ? g.sp * 0.4 : g.sp;
    g.x += g.dir * spd * dt;
    if (!g.entered) { if (g.x > lo && g.x < hi) g.entered = true; }
    else if (g.x > hi) { g.x = hi; g.dir = -1; } else if (g.x < lo) { g.x = lo; g.dir = 1; }
    g.rot += g.dir * spd * dt / GR;
    g.hop += spd * dt / 150;
    var bounce = abs(sin(g.hop * PI)) * 22;
    var ground = H * (0.30 + 0.26 * (0.5 + 0.5 * sin(g.age * 0.42 + g.ph))) + GR * 0.5;
    g.y = Math.max(GR + 70, ground - bounce);
    lastGoldPos.x = g.x; lastGoldPos.y = g.y;
    // twinkles
    if (g.tw > 0.075) {
      g.tw = 0;
      if (g.dying < 0) {
        var a = rnd() * TAU, r = rr(14, 46);
        var gl = glint(g.x + cos(a) * r, g.y + sin(a) * r, rr(5, 12), rr(0.35, 0.65), pick(GOLDS));
        if (gl) gl.vr = rr(-2, 2);
        if (rnd() < 0.5) { var sp = mk(T_SPARK, g.x + rr(-16, 16), g.y + rr(-6, 14), -g.dir * rr(10, 40), rr(-10, 30), rr(0.5, 0.9), rr(1, 1.9), pick(GOLDS)); sp.g = 60; sp.drag = 1.2; }
      }
    }
    // pose, fades
    var enter = clamp(g.age / 0.45, 0, 1), sc = sm(enter) * (1 + 0.16 * sin(enter * PI));
    var al = clamp(g.rem / 1.1, 0, 1);
    if (g.rem < 3 && g.dying < 0) al *= 0.78 + 0.22 * sin(g.age * 16);
    if (g.dying >= 0) { var dk = g.dying / 0.26; sc *= 1 + dk * 0.9; al *= 1 - dk; }
    g.sc = sc; g.al = al;
    g.el.style.transform = 'translate3d(' + (g.x - GS / 2).toFixed(1) + 'px,' + (g.y - GS / 2).toFixed(1) + 'px,0) scale(' + sc.toFixed(3) + ')';
    g.el.style.opacity = al.toFixed(3);
    drawGoldCog(g.g, GS, g.rot, g.age);
  }
  function drawGoldHalo() {
    if (!gold || !gold.al) return;
    var g = gold, p = 0.5 + 0.5 * sin(g.age * 3.4), s = 78 + 14 * p;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = g.al * (0.45 + 0.2 * p) * g.sc;
    ctx.drawImage(glowSprite(col('#ffc94a')), g.x - s, g.y - s, s * 2, s * 2);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  function onGoldenEvent(d) {
    if (!d) return;
    if (d.type === 'spawn') {
      goldSuppress = false;
      var life = I.S && I.S.golden && I.S.golden.life > 0 ? I.S.golden.life : (bal().GOLDEN || {}).life;
      if (ctx) goldSpawn(life);
    } else if (d.type === 'tap') {
      var buff = d.buff, def = null, i, list = bal().BUFFS || [];
      if (buff && typeof buff === 'object') def = buff;
      else for (i = 0; i < list.length; i++) if (list[i].id === buff) { def = list[i]; break; }
      var name = def && def.name ? def.name : (typeof buff === 'string' ? buff : 'Golden');
      var x = lastGoldPos.x, y = lastGoldPos.y;
      if (!ctx) return;
      burst(x, y, { n: 64, color: ['#ffe27a', '#fff6c8', '#ffc94a', '#ffffff'], speed: 330, life: 0.95, glints: 9, shavings: 8 });
      ring(x, y, 12, 120, 0.7, '#ffd36a', 3);
      ring(x, y, 6, 70, 0.5, '#ffffff', 2, 0.7);
      glowBlob(x, y, 20, 150, 0.55, '#ffc94a', 0.9);
      flash('#ffd36a', 260, x, y);
      shake(0.14);
      popup(x, y - 34, name, 'gold');
      var dtext = def && def.desc ? def.desc : '';
      try { if (def && def.id && I.golden && I.golden.buffText && I.S) dtext = I.golden.buffText(I.S, def.id) || dtext; } catch (e) { /* keep the base text */ }
      if (dtext) later(0.12, function () { popup(x, y + 50, dtext, 'tick'); });
    } else if (d.type === 'miss') {
      goldMiss();
    }
  }

  /* ================================================================== CINEMATICS */
  var cine = null;
  var ENTER = { heart: [0, -0.40], lungs: [0, -0.42], larm: [-0.44, -0.12], rarm: [0.44, -0.12], legs: [0, 0.30], spine: [0, -0.50], head: [0, -0.15] };
  var TL_FULL = { bg: 0.7, fig0: 0.45, fig1: 1.35, hot: 1.15, strikes: [1.55, 1.95, 2.3], slam: 2.6, slamDur: 0.22, cool: 1.2, name: 3.05, flour: 3.0, orn: 3.95, blurb: 4.25, fade: 5.2, fadeDur: 0.45 };
  var TL_RM = { bg: 0.6, fig0: 0.35, fig1: 1.2, newIn: 1.7, newDur: 0.8, name: 2.6, flour: 2.4, orn: 3.2, blurb: 3.3, fade: 4.0, fadeDur: 0.45 };

  function beatPulse(x) { return x < 0 ? 0 : Math.min(1, 1.5 * exp(-x * 4.5) * (1 - exp(-x * 30))); }

  function partIdx(id) { return PART_IDS.indexOf(id); }
  function partName(id) {
    var P = bal().PARTS || [], i;
    for (i = 0; i < P.length; i++) if (P[i].id === id) return P[i];
    return { id: id, name: id, blurb: '' };
  }

  function buildName(cin, text) {
    var S0 = clamp(W * 0.092, 30, 58), tr = 0.13, words = text.split(/\s+/), letters = [], i, j, x = 0, size, ch;
    var m = ctx;
    function layout(S0) {
      letters = []; x = 0;
      for (i = 0; i < words.length; i++) {
        for (j = 0; j < words[i].length; j++) {
          ch = words[i].charAt(j).toUpperCase(); size = j === 0 ? S0 : S0 * 0.78;
          m.font = '600 ' + size.toFixed(1) + 'px ' + SERIF;
          var w = m.measureText(ch).width;
          letters.push({ ch: ch, x: x, w: w, size: size });
          x += w + S0 * tr;
        }
        x += S0 * 0.42;
      }
      return x - S0 * tr - S0 * 0.42;
    }
    var total = layout(S0), maxW = W * 0.86;
    if (total > maxW) { S0 *= maxW / total; total = layout(S0); }
    var pad = S0 * 0.7, base = S0 * 1.15, hCss = S0 * 1.75, wCss = total + pad * 2;
    var cvn = mkCanvas(Math.ceil(wCss * dpr), Math.ceil(hCss * dpr)), g = cvn.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.textBaseline = 'alphabetic';
    var k, L;
    for (k = 0; k < letters.length; k++) {
      L = letters[k];
      g.font = '600 ' + L.size.toFixed(1) + 'px ' + SERIF;
      var gr = g.createLinearGradient(0, base - S0 * 0.8, 0, base);
      gr.addColorStop(0, '#fffbe2'); gr.addColorStop(0.35, '#f7d878'); gr.addColorStop(0.68, '#d29a32'); gr.addColorStop(1, '#8a5a1c');
      g.shadowColor = 'rgba(244,196,90,0.55)'; g.shadowBlur = 16 * (dpr > 1 ? 1 : 1);
      g.fillStyle = gr; g.fillText(L.ch, pad + L.x, base);
      g.shadowBlur = 0; g.shadowColor = 'transparent';
      g.lineWidth = 0.9; g.strokeStyle = 'rgba(70,36,6,0.75)'; g.strokeText(L.ch, pad + L.x, base);
      g.fillStyle = 'rgba(255,248,214,0.28)'; g.fillText(L.ch, pad + L.x, base - 0.8);
    }
    var scratch = mkCanvas(cvn.width, cvn.height);
    return { cv: cvn, scratch: scratch, sctx: scratch.getContext('2d'), letters: letters, w: total, pad: pad, base: base, S0: S0, hCss: hCss, wCss: wCss, dly: Math.min(0.11, 0.9 / Math.max(1, letters.length)) };
  }

  function cinematic(partId) {
    if (cine) return cine.promise;
    var idx = partIdx(partId);
    if (idx < 0 || !ctx) return Promise.resolve();
    var rmv = rm();
    var cin = { id: partId, idx: idx, t: 0, rm: rmv, TL: rmv ? TL_RM : TL_FULL, def: partName(partId), flags: {}, acc: 0, flare: 0, skipped: false, cam: 1 };
    cin.promise = new Promise(function (res) { cin.resolve = res; });
    var figH = clamp(Math.min(H * 0.58, W * 1.18), 220, 560);
    cin.figH = figH; cin.figX = W / 2;
    cin.figTop = Math.max(18, (H - (figH + 175)) / 2);
    cin.name = buildName(cin, cin.def.name || partId);
    cin.nameY = cin.figTop + figH + 66;
    cin.motes = [];
    for (var i = 0; i < 38; i++) cin.motes.push({ x: rnd() * W, y: rnd() * H, v: rr(6, 22), ph: rnd() * TAU, s: rr(6, 18), a: rr(0.2, 0.6) });
    cin.fl = {};
    cin.endAt = cin.TL.fade + cin.TL.fadeDur;
    cin.fadeAt = cin.TL.fade; cin.fadeDur = cin.TL.fadeDur;
    cineOpen(cin);
    try { if (I.S) { I.S.seen = I.S.seen || {}; I.S.seen['cine:' + partId] = true; } } catch (err) { /* seen is advisory */ }
    return cin.promise;
  }
  /* take the screen: any tap or key after the first second skips */
  function cineOpen(cin) {
    cin.onDown = function (e) {
      if (e && e.preventDefault) e.preventDefault();
      if (e && e.stopPropagation) e.stopPropagation();
      cinSkip();
    };
    cin.onKey = function (e) { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') cinSkip(); };
    cv.style.pointerEvents = 'auto'; cv.style.touchAction = 'none';
    cin.z = cv.style.zIndex; cv.style.zIndex = '90';   // above toasts and the Golden Cog for the length of the scene
    if (I.sim && I.sim.setHold && I.S) { try { I.sim.setHold(I.S, false); } catch (eh) { /* ignore */ } }
    cv.addEventListener('pointerdown', cin.onDown);
    window.addEventListener('keydown', cin.onKey);
    cin.guard = setTimeout(function () { if (cine === cin) cineEnd(); }, 30000);
    cine = cin;
    dirtyClear = true;
  }
  function cinSkip() {
    var c = cine;
    if (!c || c.t < 1 || c.skipped) return;
    c.skipped = true; c.fadeAt = c.t; c.fadeDur = 0.35; c.endAt = c.t + 0.35;
  }
  function cineEnd() {
    var c = cine;
    if (!c) return;
    cine = null;
    clearTimeout(c.guard);
    cv.removeEventListener('pointerdown', c.onDown);
    window.removeEventListener('keydown', c.onKey);
    cv.style.pointerEvents = 'none'; cv.style.touchAction = '';
    if (c.z != null) cv.style.zIndex = c.z;
    dirtyClear = true;
    try { c.resolve(); } catch (err) { console.error(err); }
  }

  /* per-frame state for the figure + overlays */
  function cineState(c) {
    var t = c.t, TL = c.TL, id = c.id, idx = c.idx, i, parts = {}, pose = {}, pid;
    var figA = sm((t - TL.fig0) / (TL.fig1 - TL.fig0));
    for (i = 0; i < PART_IDS.length; i++) {
      pid = PART_IDS[i];
      if (i < idx) parts[pid] = { a: 1, dim: 0.42 };
      else if (i > idx) parts[pid] = { a: 0 };
    }
    var np = { a: 0, heat: 0, dx: 0, dy: 0, sc: 1, dim: 1 }, imp = c.imp;   // c.imp = impact time or undefined
    var en = ENTER[id] || [0, -0.3], f = 0;
    var off = 0;
    if (!c.rm) {
      var hotA = sm((t - TL.hot) / 0.5);
      if (t < TL.slam) {
        f = 1 + 0.07 * sm((t - (TL.slam - 0.32)) / 0.32);
        np.a = hotA; np.heat = hotA * (0.82 + 0.18 * sin(t * 31)) + c.flare * 0.5;
      } else {
        var p = ei3((t - TL.slam) / TL.slamDur);
        f = 1 - p; np.a = 1;
        var ct = imp != null ? t - imp : -1;
        np.heat = ct < 0 ? 0.95 : (1 - sm(ct / TL.cool)) * 0.95 + c.flare * 0.4;
      }
      off = f;
      var bob = t < TL.slam ? sin(t * 5.3) * 0.006 : 0;
      var rebound = (imp != null && t > imp) ? 0.012 * exp(-(t - imp) * 9) * sin((t - imp) * 34) : 0;
      np.dx = en[0] * off; np.dy = en[1] * off + bob + rebound; np.sc = 1 + 0.27 * clamp(off, 0, 1.2);
      c.hover = off;
    } else {
      np.a = sm((t - TL.newIn) / TL.newDur); np.heat = (1 - np.a) * 0 + 0.18 * Math.max(0, 1 - Math.abs((t - TL.newIn - TL.newDur * 0.5) / (TL.newDur * 0.8)));
    }
    np.dim = 1;
    parts[id] = np;
    // frame + ribs light with the heart
    var heartLit = idx > 0 ? 1 : np.a * (c.rm ? 1 : (imp != null ? sm((t - imp) / 0.5) : 0));
    parts.ribs = { a: idx > 0 ? 1 : heartLit, dim: idx > 0 ? 0.42 : 0.9 };
    parts.frame = { a: idx > 0 ? 1 : heartLit, dim: idx > 0 ? 0.42 : 0.9 };
    c.parts = parts;
    // flourish pose
    var u = t - TL.flour, fl = c.rm ? 1 : clamp(u / 0.2, 0, 1);
    if (u > 0 || c.rm) {
      if (id === 'heart') pose.beat = c.rm ? 0.45 : Math.max(beatPulse(u - 0.15), beatPulse(u - 0.8));
      else if (id === 'lungs') pose.breath = c.rm ? 0.55 : (u > 0 && u < 2.5 ? 0.5 - 0.5 * cos(u * TAU / 1.25) : 0);
      else if (id === 'larm' || id === 'rarm') {
        var fv = c.rm ? 0.25 : (u > 0.1 && u < 2.3 ? 0.5 - 0.5 * cos((u - 0.1) * TAU / 1.1) : 0);
        if (id === 'larm') pose.flexL = fv; else pose.flexR = fv;
        c.flexV = fv;
      } else if (id === 'legs') {
        if (!c.rm) {
          pose.legLiftR = u > 0.1 ? stepCurve(u - 0.1) : 0;
          pose.legLiftL = u > 1.0 ? stepCurve(u - 1.0) : 0;
        }
      } else if (id === 'spine') pose.spineLit = c.rm ? 1 : sm(u / 1.5);
      else if (id === 'head') pose.eyes = c.rm ? 1 : sm((u - 0.15) / 0.8);
    } else {
      if (id === 'head') pose.eyes = 0;
      if (id === 'spine') pose.spineLit = 0;
    }
    c.pose = pose;
    c.figA = figA;
    c.u = u;
  }
  /* 0 -> 1 lift, hold, drop */
  function stepCurve(x) {
    if (x < 0) return 0;
    if (x < 0.4) return eo3(x / 0.4);
    if (x < 0.55) return 1;
    if (x < 0.68) return 1 - ei3((x - 0.55) / 0.13);
    return 0;
  }

  function cineScreen(c, ux, uy) {
    var cx = c.figX, cy = c.figTop + c.figH * 0.5;
    return { x: cx + (ux * c.figH) * c.cam, y: cy + ((uy - 0.5) * c.figH) * c.cam };
  }
  function cinePartPos(c, id, which, includeOff) {
    var p = partPoint(id, which), st = c.parts && c.parts[id];
    var dx = includeOff && st ? st.dx || 0 : 0, dy = includeOff && st ? st.dy || 0 : 0;
    return cineScreen(c, p[0] + dx, p[1] + dy);
  }

  function stepCine(dt) {
    var c = cine;
    if (!c) return;
    c.t += dt;
    if (c.opens) { stepOpens(c, dt); return; }
    if (c.strike) { stepStrike(c, dt); return; }
    var t = c.t, TL = c.TL, id = c.id, i, pp, p, a;
    c.cam = c.rm ? 1 : 1 + 0.028 * clamp(t / 5.5, 0, 1);
    c.flare = Math.max(0, c.flare - dt * 2.6);
    if (!c.rm) {
      if (t > TL.hot && t < TL.slam) {
        c.acc += dt * 70 * Q();
        pp = cinePartPos(c, id, 'c', true);
        while (c.acc >= 1) {
          c.acc -= 1;
          a = rnd() * TAU; var sp = rr(60, 300);
          p = mk(T_SPARK, pp.x + rr(-0.05, 0.05) * c.figH, pp.y + rr(-0.04, 0.04) * c.figH, cos(a) * sp, sin(a) * sp * 0.7 - rr(0, 120), rr(0.5, 1.1), rr(1.2, 2.8), pick(['#fff6d0', '#ffe08a', '#ffb347', '#ffffff']));
          p.g = 540; p.drag = 0.8;
          if (rnd() < 0.1) { var sv = mk(T_SHAVE, pp.x, pp.y, cos(a) * sp * 0.5, -rr(20, 110), rr(0.9, 1.5), rr(3, 6), pick(BRASS)); sv.g = 640; sv.vr = rr(-12, 12); sv.r = rnd() * TAU; }
        }
      }
      for (i = 0; i < TL.strikes.length; i++) {
        if (!c.fl['s' + i] && t >= TL.strikes[i]) {
          c.fl['s' + i] = 1; c.flare = 1;
          pp = cinePartPos(c, id, 'c', true);
          burst(pp.x, pp.y, { n: 44, color: ['#fff6d0', '#ffe08a', '#ffb347', '#ffffff'], speed: 380, life: 0.9, gravity: 520, glints: 4, shavings: 4 });
          ring(pp.x, pp.y, 8, c.figH * 0.18, 0.5, '#fff1c4', 2, 0.8);
          shake(0.1 + 0.05 * i);
        }
      }
      if (!c.fl.imp && t >= TL.slam + TL.slamDur) {
        c.fl.imp = 1; c.imp = t; c.flare = 1;
        pp = cinePartPos(c, id, 'c', false);
        ring(pp.x, pp.y, 10, c.figH * 0.62, 0.9, '#fff1c4', 3, 0.95);
        ring(pp.x, pp.y, 6, c.figH * 0.42, 0.7, '#ffd36a', 3, 0.9);
        glowBlob(pp.x, pp.y, 30, c.figH * 0.5, 0.8, '#ffe9a8', 0.55);
        burst(pp.x, pp.y, { n: 110, color: ['#fff6d0', '#ffe08a', '#ffb347', '#ffffff'], speed: 520, life: 1.2, gravity: 460, glints: 12, shavings: 20 });
        var dn = qty(10);
        for (i = 0; i < dn; i++) { var dp = mk(T_PUFF, pp.x + rr(-30, 30), pp.y + rr(-20, 20), rr(-90, 90), rr(-50, 20), rr(0.9, 1.6), 14, '#8f7a5a'); dp.size1 = 60; dp.a0 = 0.28; dp.drag = 1.4; }
        shake(1);
        c.flashA = 1;
      }
      c.flashA = Math.max(0, (c.flashA || 0) - dt * 2.2);
    }
    flourishStep(c, dt);
    // name letters: a spark as each is engraved
    var N = c.name, n = N.letters.length;
    if (!c.rm) {
      for (i = 0; i < n; i++) {
        if (!c.fl['n' + i] && t >= TL.name + i * N.dly) {
          c.fl['n' + i] = 1;
          var L = N.letters[i], lx = W / 2 - N.w / 2 + L.x + L.w / 2, ly = c.nameY - N.S0 * 0.3;
          for (var q2 = 0; q2 < qty(4); q2++) { var sp2 = mk(T_SPARK, lx + rr(-L.w * 0.4, L.w * 0.4), ly + rr(-6, 8), rr(-70, 70), rr(-120, -20), rr(0.3, 0.6), rr(1, 1.8), pick(['#fff6d0', '#ffd36a'])); sp2.g = 380; sp2.drag = 1.5; }
        }
      }
    }
    if (t >= c.endAt) cineEnd();
  }

  function flourishStep(c, dt) {
    var id = c.id, u = c.u, i, p, pos, q;
    if (c.rm || u < 0) return;
    var H0 = c.figH;
    if (id === 'heart') {
      if (!c.fl.b1 && u >= 0.15) { c.fl.b1 = 1; pos = cinePartPos(c, id, 'c'); ring(pos.x, pos.y, 12, H0 * 0.55, 1.0, '#ff7a4a', 4, 0.95); ring(pos.x, pos.y, 6, H0 * 0.36, 0.7, '#ffd27a', 2, 0.8); shake(0.12); }
      if (!c.fl.b2 && u >= 0.8) { c.fl.b2 = 1; pos = cinePartPos(c, id, 'c'); ring(pos.x, pos.y, 12, H0 * 0.7, 1.2, '#ff7a4a', 5, 1); ring(pos.x, pos.y, 6, H0 * 0.46, 0.9, '#ffd27a', 3, 0.9); glowBlob(pos.x, pos.y, 20, H0 * 0.4, 0.8, '#ff6a3a', 0.7); shake(0.2); }
    } else if (id === 'lungs') {
      if (u > 0.05 && u < 2.4) {
        c.acc2 = (c.acc2 || 0) + dt * 30 * Q();
        while (c.acc2 >= 1) {
          c.acc2 -= 1;
          var sd = rnd() < 0.5 ? -1 : 1, v = cineScreen(c, sd * 0.062, 0.31);
          p = mk(T_PUFF, v.x + rr(-6, 6), v.y, sd * rr(-8, 26) + rr(-10, 10), -rr(60, 125), rr(1.7, 2.6), rr(9, 15), pick(['#dff4ee', '#b6e8de', '#f2fbf8']));
          p.size1 = rr(46, 74); p.a0 = 0.34; p.drag = 0.5; p.add = false;
        }
      }
    } else if (id === 'larm' || id === 'rarm') {
      var fv = c.flexV || 0;
      if (fv > 0.85 && !c.pk) {
        c.pk = 1;
        var hp = cinePartPos(c, id, 'hand'), ep = cinePartPos(c, id, 'elbow'), sp3 = cinePartPos(c, id, 'shoulder');
        glint(hp.x, hp.y + 4, 24, 0.7, '#fff6d0'); glint(hp.x + rr(-14, 14), hp.y + rr(-10, 16), 14, 0.6, '#ffe08a');
        glint(ep.x, ep.y, 20, 0.7, '#fff6d0'); glint(sp3.x, sp3.y, 22, 0.8, '#ffe08a');
        burst(hp.x, hp.y, { n: 14, color: GOLDS, speed: 140, life: 0.6, gravity: 200, glints: 2, shavings: 0 });
        shake(0.08);
      }
      if (fv < 0.4) c.pk = 0;
    } else if (id === 'legs') {
      var stp = [{ k: 'd1', at: 0.1 + 0.68, foot: 'footR' }, { k: 'd2', at: 1.0 + 0.68, foot: 'footL' }];
      for (i = 0; i < stp.length; i++) {
        if (!c.fl[stp[i].k] && u >= stp[i].at) {
          c.fl[stp[i].k] = 1;
          pos = cinePartPos(c, id, stp[i].foot);
          var dn = qty(16);
          for (q = 0; q < dn; q++) {
            var dd = q % 2 ? 1 : -1;
            p = mk(T_PUFF, pos.x + rr(-12, 12), pos.y - 4, dd * rr(40, 150), -rr(8, 36), rr(0.9, 1.6), rr(10, 16), '#9a8468');
            p.size1 = rr(34, 62); p.a0 = 0.34; p.drag = 1.7;
          }
          ring(pos.x, pos.y, 8, H0 * 0.3, 0.6, '#ffd27a', 2.5, 0.7);
          burst(pos.x, pos.y, { n: 18, color: GOLDS, speed: 190, life: 0.6, gravity: 420, glints: 2, shavings: 3 });
          shake(0.4);
        }
      }
    } else if (id === 'spine') {
      var lit = sm(u / 1.5), front = lerp(0.6, 0.25, lit);
      if (u > 0 && lit < 1) {
        c.acc3 = (c.acc3 || 0) + dt * 22 * Q();
        var sp4 = cineScreen(c, 0, front);
        while (c.acc3 >= 1) { c.acc3 -= 1; p = mk(T_SPARK, sp4.x + rr(-8, 8), sp4.y, rr(-60, 60), rr(-50, 40), rr(0.4, 0.8), rr(1, 2), pick(['#fff6d0', '#ffe08a'])); p.g = 120; p.drag = 1.2; if (rnd() < 0.3) glint(sp4.x + rr(-12, 12), sp4.y, rr(8, 16), 0.5, '#fff6d0'); }
      }
      if (!c.fl.sp && u >= 1.55) { c.fl.sp = 1; pos = cinePartPos(c, id, 'c'); ring(pos.x, pos.y, 6, H0 * 0.34, 0.9, '#fff1c4', 2.5, 0.8); }
    } else if (id === 'head') {
      if (!c.fl.eye && u >= 0.45) {
        c.fl.eye = 1;
        var el = cinePartPos(c, id, 'eyeL'), er = cinePartPos(c, id, 'eyeR');
        glint(el.x, el.y, 26, 0.9, '#bffcf0'); glint(er.x, er.y, 26, 0.9, '#bffcf0');
        glowBlob(el.x, el.y, 10, H0 * 0.12, 0.8, '#7ff3df', 0.9); glowBlob(er.x, er.y, 10, H0 * 0.12, 0.8, '#7ff3df', 0.9);
        ring((el.x + er.x) / 2, el.y, 6, H0 * 0.3, 0.9, '#7ff3df', 2, 0.8);
        shake(0.1);
      }
    }
  }

  function drawFlourish(c) {
    var id = c.id, u = c.u, H0 = c.figH, g = ctx, pos, a, r;
    if (u < 0 && !c.rm) return;
    g.globalCompositeOperation = 'lighter';
    if (id === 'heart') {
      var b = c.pose.beat || 0;
      pos = cinePartPos(c, id, 'c');
      if (b > 0.01) {
        r = H0 * (0.12 + 0.3 * b);
        g.globalAlpha = 0.7 * b; g.drawImage(glowSprite(col('#ff5a2a')), pos.x - r * 1.8, pos.y - r * 1.8, r * 3.6, r * 3.6);
        g.globalAlpha = 0.55 * b; g.drawImage(glowSprite(col('#ffd27a')), pos.x - r * 0.8, pos.y - r * 0.8, r * 1.6, r * 1.6);
        // veins of light, travelling out
        var vein = [[0, 0.31, 0, 0.245, 0, 0.2], [-0.03, 0.34, -0.1, 0.29, -0.178, 0.27, -0.23, 0.4], [0.03, 0.34, 0.1, 0.29, 0.178, 0.27, 0.23, 0.4], [0, 0.375, 0, 0.5, 0, 0.6, -0.06, 0.7], [0, 0.6, 0.06, 0.7]];
        g.lineWidth = 2; g.lineCap = 'round'; g.setLineDash([H0 * 0.05, H0 * 0.26]);
        for (var vi = 0; vi < vein.length; vi++) {
          var pts = vein[vi], k;
          g.lineDashOffset = -(u * H0 * 0.55); g.strokeStyle = 'rgba(255,150,90,' + (0.75 * b) + ')';
          g.beginPath();
          for (k = 0; k < pts.length; k += 2) { var sp = cineScreen(c, pts[k], pts[k + 1]); if (k === 0) g.moveTo(sp.x, sp.y); else g.lineTo(sp.x, sp.y); }
          g.stroke();
        }
        g.setLineDash([]);
      }
    } else if (id === 'lungs') {
      pos = cinePartPos(c, id, 'c');
      var br = c.pose.breath || 0;
      g.globalAlpha = 0.25 + 0.3 * br; r = H0 * 0.22;
      g.drawImage(glowSprite(col('#3fb8a6')), pos.x - r * 1.5, pos.y - r, r * 3, r * 2);
    } else if (id === 'larm' || id === 'rarm') {
      var hp = cinePartPos(c, id, 'hand'), fv = c.flexV || 0;
      g.globalAlpha = 0.25 + 0.5 * fv; r = H0 * 0.07;
      g.drawImage(glowSprite(col('#ffd36a')), hp.x - r, hp.y - r, r * 2, r * 2);
    } else if (id === 'legs') {
      /* dust and rings are particles */
    } else if (id === 'spine') {
      var lit = c.pose.spineLit || 0, front = lerp(0.6, 0.25, lit), fp = cineScreen(c, 0, front);
      var al = lit < 1 ? 0.9 : 0.9 * (1 - sm((u - 1.5) / 0.8));
      if (al > 0.01) {
        g.globalAlpha = al; r = H0 * 0.12;
        g.drawImage(glowSprite(col('#fff1c4')), fp.x - r, fp.y - r, r * 2, r * 2);
        var bar = g.createLinearGradient(0, fp.y - r * 0.3, 0, fp.y + r * 0.3);
        bar.addColorStop(0, 'rgba(255,240,200,0)'); bar.addColorStop(0.5, 'rgba(255,240,200,0.9)'); bar.addColorStop(1, 'rgba(255,240,200,0)');
        g.globalAlpha = al * 0.45; g.fillStyle = bar; g.fillRect(fp.x - r * 0.8, fp.y - r * 0.22, r * 1.6, r * 0.44);
      }
    } else if (id === 'head') {
      var eo = c.pose.eyes || 0;
      if (eo > 0.01) {
        var el = cinePartPos(c, id, 'eyeL'), er = cinePartPos(c, id, 'eyeR'), pu = 0.85 + 0.15 * sin(c.t * 7);
        var eyes = [el, er], e;
        for (e = 0; e < 2; e++) {
          var ex = eyes[e];
          r = H0 * 0.075 * eo;
          g.globalAlpha = 0.85 * eo * pu; g.drawImage(glowSprite(col('#7ff3df')), ex.x - r, ex.y - r, r * 2, r * 2);
          var sl = g.createLinearGradient(ex.x - H0 * 0.2, 0, ex.x + H0 * 0.2, 0);
          sl.addColorStop(0, 'rgba(127,243,223,0)'); sl.addColorStop(0.5, 'rgba(210,255,248,' + (0.7 * eo) + ')'); sl.addColorStop(1, 'rgba(127,243,223,0)');
          g.globalAlpha = 1; g.fillStyle = sl; g.fillRect(ex.x - H0 * 0.2, ex.y - 1.1, H0 * 0.4, 2.2);
        }
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  var sabC = { t: -9, v: 0 };
  function safeBottom() {                            // the home-indicator band, read from the tab bar's resolved padding
    if (clock - sabC.t > 1) {
      sabC.t = clock; sabC.v = 0;
      try { var tb = hasDoc() && document.getElementById('tabbar'); if (tb) sabC.v = parseFloat(getComputedStyle(tb).paddingBottom) || 0; } catch (e) { sabC.v = 0; }
    }
    return sabC.v;
  }
  function drawSkipHint(g, c, t, outA) {
    if (t <= 1 || c.skipped) return;
    var ha = sm((t - 1) / 0.7) * 0.72 * outA * (1 - sm((t - (c.TL.fade - 0.3)) / 0.3));
    g.globalAlpha = ha; g.fillStyle = '#f3e9d2'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = '600 13px system-ui, sans-serif';
    if ('letterSpacing' in g) g.letterSpacing = '3px';
    g.fillText('TAP TO CONTINUE', W / 2, H - 28 - safeBottom());
    if ('letterSpacing' in g) g.letterSpacing = '0px';
  }
  function drawCine(c) {
    if (c.strike || c.opens) { drawStrike(c); return; }
    var t = c.t, TL = c.TL, g = ctx, i;
    cineState(c);
    var bgA = sm(t / TL.bg), fadeK = clamp((t - c.fadeAt) / c.fadeDur, 0, 1), outA = 1 - sm(fadeK);
    var ox = c.rm ? 0 : sh.ox * 1.6, oy = c.rm ? 0 : sh.oy * 1.6;
    g.save();
    g.translate(ox, oy);
    g.globalAlpha = bgA * outA;
    g.fillStyle = '#070503'; g.fillRect(-30, -30, W + 60, H + 60);
    g.globalAlpha = outA;
    var cx = c.figX, cy = c.figTop + c.figH * 0.5;
    // warm backlight
    var bl = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.7);
    bl.addColorStop(0, 'rgba(70,44,16,' + (0.55 * bgA) + ')'); bl.addColorStop(0.5, 'rgba(34,20,8,' + (0.3 * bgA) + ')'); bl.addColorStop(1, 'rgba(7,5,3,0)');
    g.fillStyle = bl; g.fillRect(-30, -30, W + 60, H + 60);
    // dial rings
    var rot = c.rm ? 0 : t * 0.07, R1 = c.figH * 0.64 * c.cam, R2 = R1 * 1.12, tk, an;
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = 'rgba(217,164,65,' + (0.16 * bgA) + ')'; g.lineWidth = 1;
    g.beginPath(); g.arc(cx, cy, R1, 0, TAU); g.stroke();
    g.beginPath(); g.arc(cx, cy, R2, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(244,210,122,' + (0.22 * bgA) + ')'; g.beginPath();
    for (tk = 0; tk < 96; tk++) {
      an = rot + tk * TAU / 96; var ln = tk % 8 === 0 ? 0.045 : (tk % 2 === 0 ? 0.022 : 0.012);
      g.moveTo(cx + cos(an) * R1, cy + sin(an) * R1); g.lineTo(cx + cos(an) * (R1 - R1 * ln), cy + sin(an) * (R1 - R1 * ln));
    }
    g.stroke();
    g.strokeStyle = 'rgba(217,164,65,' + (0.12 * bgA) + ')'; g.beginPath();
    for (tk = 0; tk < 60; tk++) { an = -rot * 0.6 + tk * TAU / 60; g.moveTo(cx + cos(an) * R2, cy + sin(an) * R2); g.lineTo(cx + cos(an) * (R2 + R2 * (tk % 5 === 0 ? 0.03 : 0.014)), cy + sin(an) * (R2 + R2 * (tk % 5 === 0 ? 0.03 : 0.014))); }
    g.stroke();
    // motes
    var mn = c.rm ? 0 : c.motes.length;
    for (i = 0; i < mn; i++) {
      var m = c.motes[i];
      m.y -= m.v * 0.016; if (m.y < -20) { m.y = H + 20; m.x = rnd() * W; }
      var tw = 0.5 + 0.5 * sin(t * 1.7 + m.ph);
      g.globalAlpha = m.a * tw * bgA * outA * 0.7;
      g.drawImage(glowSprite(col('#d9a441')), m.x - m.s, m.y - m.s, m.s * 2, m.s * 2);
    }
    g.globalAlpha = outA; g.globalCompositeOperation = 'source-over';
    // figure
    g.save();
    g.translate(cx, cy); g.scale(c.cam, c.cam); g.translate(-cx, -cy);
    var figSt = c.rm ? 1 : c.figA;
    g.globalAlpha = outA * figSt;
    // dim brass glow behind already-built parts
    if (figSt > 0.01) {
      g.globalCompositeOperation = 'lighter';
      for (i = 0; i < c.idx; i++) {
        var an2 = ANCH[PART_IDS[i]], gp = { x: cx + an2[0] * c.figH, y: c.figTop + an2[1] * c.figH }, rg = c.figH * (PART_IDS[i] === 'legs' ? 0.3 : 0.14);
        g.globalAlpha = outA * figSt * 0.1;
        g.drawImage(glowSprite(col('#d9a441')), gp.x - rg, gp.y - rg, rg * 2, rg * 2);
      }
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = outA * figSt;
    }
    figure(g, cx, c.figTop, c.figH, { built: 0, parts: c.parts, pose: c.pose, dim: 0.42, t: c.rm ? undefined : t, floor: true });
    g.restore();
    g.globalAlpha = outA;
    // hot glow around the part being forged
    if (!c.rm) {
      var np = c.parts[c.id];
      if (np && np.heat > 0.02) {
        var pp = cinePartPos(c, c.id, 'c', true), rr2 = c.figH * (c.id === 'legs' ? 0.34 : 0.26) * (0.85 + 0.15 * sin(t * 24));
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = outA * clamp(np.heat, 0, 1) * 0.45;
        g.drawImage(glowSprite(col('#ffe6a0')), pp.x - rr2, pp.y - rr2, rr2 * 2, rr2 * 2);
        g.globalCompositeOperation = 'source-over';
      }
    }
    g.globalAlpha = outA;
    drawFlourish(c);
    // engraved name + ornament + blurb
    if (t >= TL.name) drawName(g, c, t, outA);
    if (t >= TL.orn) drawOrnament(g, c, t, outA);
    if (t >= TL.blurb) drawBlurb(g, c, t, outA);
    drawSkipHint(g, c, t, outA);
    g.restore();
    g.globalAlpha = 1;
    // impact flash (outside shake)
    if (c.flashA > 0.01) {
      var fa = c.flashA * c.flashA * 0.5 * outA * (c.rm ? 0 : 1), pos = cinePartPos(c, c.id, 'c', false);
      var fr = Math.max(W, H);
      var fg = g.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, fr);
      fg.addColorStop(0, 'rgba(255,248,224,' + fa + ')'); fg.addColorStop(0.4, 'rgba(255,226,150,' + (fa * 0.4) + ')'); fg.addColorStop(1, 'rgba(255,226,150,0)');
      g.globalCompositeOperation = 'lighter'; g.fillStyle = fg; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    }
  }

  function drawName(g, c, t, outA) {
    var N = c.name, TL = c.TL, n = N.letters.length, sg = N.sctx, i, r;
    var lastIn = TL.name + (n - 1) * N.dly + 0.3;
    sg.setTransform(1, 0, 0, 1, 0, 0);
    sg.globalCompositeOperation = 'source-over'; sg.globalAlpha = 1;
    sg.clearRect(0, 0, N.scratch.width, N.scratch.height);
    if (c.rm) { sg.globalAlpha = sm((t - TL.name) / 0.8); sg.drawImage(N.cv, 0, 0); sg.globalAlpha = 1; }
    else if (t >= lastIn) sg.drawImage(N.cv, 0, 0);
    else {
      for (i = 0; i < n; i++) {
        r = clamp((t - (TL.name + i * N.dly)) / 0.3, 0, 1);
        if (r <= 0) continue;
        var L = N.letters[i], sx = Math.max(0, Math.floor((N.pad + L.x - 2) * dpr)), sw = Math.min(N.cv.width - sx, Math.ceil((L.w + 4) * dpr));
        var yo = -(1 - eo3(r)) * 10 * dpr;
        sg.globalAlpha = eo3(r);
        sg.drawImage(N.cv, sx, 0, sw, N.cv.height, sx, yo, sw, N.cv.height);
        if (r < 1) { sg.globalCompositeOperation = 'lighter'; sg.globalAlpha = (1 - r) * 0.9; sg.drawImage(N.cv, sx, 0, sw, N.cv.height, sx, yo, sw, N.cv.height); sg.globalCompositeOperation = 'source-over'; }
      }
      sg.globalAlpha = 1;
    }
    // specular sweeps
    if (!c.rm) {
      var s1 = TL.name + n * N.dly + 0.05, sweeps = [[s1, 1.0, 1], [s1 + 1.25, 1.0, 0.65]], k;
      for (k = 0; k < sweeps.length; k++) {
        var sp = (t - sweeps[k][0]) / sweeps[k][1];
        if (sp > 0 && sp < 1) {
          var bx = lerp(-0.25, 1.25, sm(sp)) * N.scratch.width, bw = N.hCss * dpr * 0.9;
          var sgr = sg.createLinearGradient(bx - bw, 0, bx + bw, N.scratch.height);
          sgr.addColorStop(0, 'rgba(255,255,255,0)'); sgr.addColorStop(0.5, 'rgba(255,255,255,' + (0.95 * sweeps[k][2]) + ')'); sgr.addColorStop(1, 'rgba(255,255,255,0)');
          sg.globalCompositeOperation = 'source-atop'; sg.fillStyle = sgr; sg.fillRect(0, 0, N.scratch.width, N.scratch.height); sg.globalCompositeOperation = 'source-over';
        }
      }
    }
    g.globalAlpha = outA;
    g.drawImage(N.scratch, W / 2 - N.wCss / 2, c.nameY - N.base, N.wCss, N.hCss);
  }
  function drawOrnament(g, c, t, outA) {
    var N = c.name, k = sm((t - c.TL.orn) / 0.7), y = c.nameY + N.S0 * 0.42, hl = Math.min(W * 0.4, N.w * 0.62 + 30) * k, cx = W / 2;
    var gr = g.createLinearGradient(cx - hl, 0, cx + hl, 0);
    gr.addColorStop(0, 'rgba(217,164,65,0)'); gr.addColorStop(0.35, 'rgba(244,210,122,0.85)'); gr.addColorStop(0.5, 'rgba(255,244,200,1)'); gr.addColorStop(0.65, 'rgba(244,210,122,0.85)'); gr.addColorStop(1, 'rgba(217,164,65,0)');
    g.globalAlpha = outA; g.fillStyle = gr; g.fillRect(cx - hl, y, hl * 2, 1.2);
    g.fillStyle = '#f4d27a';
    function dia(x, s) { g.beginPath(); g.moveTo(x - s, y + 0.6); g.lineTo(x, y - s + 0.6); g.lineTo(x + s, y + 0.6); g.lineTo(x, y + s + 0.6); g.closePath(); g.fill(); }
    if (k > 0.3) { g.globalAlpha = outA * clamp((k - 0.3) / 0.7, 0, 1); dia(cx, 3.6); dia(cx - 12, 1.8); dia(cx + 12, 1.8); }
  }
  function drawBlurb(g, c, t, outA) {
    var text = c.def.blurb || '', a = sm((t - c.TL.blurb) / 0.7) * outA;
    if (!text || a <= 0) return;                     // -> the baseline a next line would use
    var maxW = Math.min(W * 0.82, 380), sz = clamp(W * 0.04, 14, 17), words = text.split(' '), lines = [], cur = '', i;
    g.font = 'italic 400 ' + sz + 'px ' + SERIF;
    for (i = 0; i < words.length; i++) {
      var tst = cur ? cur + ' ' + words[i] : words[i];
      if (g.measureText(tst).width > maxW && cur) { lines.push(cur); cur = words[i]; } else cur = tst;
    }
    if (cur) lines.push(cur);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#f3e9d2'; g.globalAlpha = a * 0.7;
    var y0 = c.nameY + c.name.S0 * 0.42 + 28;
    for (i = 0; i < lines.length && i < 3; i++) g.fillText(lines[i], W / 2, y0 + i * (sz + 5));
    g.globalAlpha = 1;
    return y0 + min(lines.length, 3) * (sz + 5);
  }

  /* ================================================================== THE STRIKE (Clocktower)
     The hand closes on XII, the bells count the Hour with a lamp lit at each, and the last bell sets the new Hour alight.
     Same slot as the part cinematic (one scene at a time, tap to skip). Every bell is rung from this timeline, so a skip
     also ends the ringing. From Hour V on, what the Hour opens then shows itself on the dial (drawOpened). */
  var ST_BELL = 1.95, ST_GAP = 0.95, ST_COUNT = 4.4, OP_SWING = 1.6;                 // first bell; spacing; the longest a full count may take
  function hourDef(n) { var T = bal().TOWER, hs = T && T.HOURS; return (hs && hs[n - 1]) || { roman: String(n), name: 'Hour ' + n, desc: '' }; }
  function sound(name, o) { try { if (I.audio && I.audio.play) I.audio.play(name, o); } catch (e) { console.error(e); } }
  function buzz(k) { try { if (I.haptic) I.haptic(k); } catch (e) { /* ignore */ } }

  function sceneLayout(c) {
    c.name = buildName(c, c.def.name);
    c.D = clamp(min(W * 0.94, H * 0.54), 180, 460);
    c.top = max(10, (H - (c.D + 200)) / 2);
    c.cx = W / 2; c.cy = c.top + c.D / 2;
    c.nameY = c.top + c.D + 74;
    c.motes = [];
    for (var i = 0; i < 26; i++) c.motes.push({ x: rnd() * W, y: rnd() * H, v: rr(6, 20), ph: rnd() * TAU, s: rr(5, 15), a: rr(0.2, 0.55) });
    c.fadeAt = c.TL.fade; c.fadeDur = c.TL.fadeDur; c.endAt = c.TL.fade + c.TL.fadeDur;
  }
  /* what opened, in one line. Hours without one here say their own desc */
  var ST_LINE = { 5: 'A second slot. Two Complications work at once.', 6: 'Your creatures cross the dial, one a swing.', 7: 'It drives the other eight, and it never starts over.', 8: 'Every Dream opens again, with a farther goal.' };
  function strikeScene(n, chimes) {
    if (cine) return cine.promise;
    if (!ctx || !(I.dial && I.dial.paint) || !(n >= 1)) return Promise.resolve();
    n = min(12, floor(n));
    var rmv = rm(), T = bal().TOWER || {}, gap = n > 1 ? min(ST_GAP, ST_COUNT / (n - 1)) : 0, ig = ST_BELL + gap * (n - 1);
    var c = { id: 'hour' + n, strike: n, t: 0, rm: rmv, def: { name: hourDef(n).name, blurb: ST_LINE[n] || hourDef(n).desc || '' }, fl: {}, skipped: false, rung: 0, bellT: -9, gap: gap, ig: ig,
      built: T.HOURS_BUILT || 12, roman: hourDef(n).roman, chimes: isZero(chimes) ? null : chimes,
      pow: T.HOUR_POW && I.tower ? 'Ticks ^' + fmtNum(I.tower.hourPow(n)) : '' };
    c.TL = { bg: 0.6, name: ig + 0.75, orn: ig + 1.35, blurb: ig + 1.55, fade: ig + 4.3, fadeDur: 0.5 };
    c.promise = new Promise(function (res) { c.resolve = res; });
    sceneLayout(c);
    c.view = { hour: n - 1, built: c.built, lit: 0, progress: 0.9, quarterOpen: false, moon: null, swingT: 1e9, reducedMotion: rmv, density: dpr, hot: n - 1, hotK: 0,
      slots: n < 5 ? null : n === 5 ? [null] : [null, null] };
    cineOpen(c);
    return c.promise;
  }
  /* Lucid: the unlit dial rises and the pendulum takes its first swing. The Strike scene's slot, layout and painter. Resolves when the
     player is through it; null when it cannot play. A part's scene still running is let finish first. */
  function towerScene() {
    if (skip() || !(I.dial && I.dial.paint)) return null;
    if (cine) return cine.promise.then(towerScene);
    var rmv = rm(), c = { id: 'tower', opens: true, t: 0, rm: rmv, def: { name: 'The Clocktower opens', blurb: 'The cap is gone. Each Awaken now swings the pendulum.' }, fl: {}, skipped: false,
      bellT: -9, ig: OP_SWING, chimes: null };
    c.TL = { bg: 0.6, name: OP_SWING + 0.5, orn: OP_SWING + 1.1, blurb: OP_SWING + 1.3, fade: OP_SWING + 5.2, fadeDur: 0.5 };
    c.promise = new Promise(function (res) { c.resolve = res; });
    sceneLayout(c);
    c.view = { hour: 0, built: (bal().TOWER || {}).HOURS_BUILT || 12, lit: 0, progress: 0, quarterOpen: false, moon: null, swingT: 1e9, reducedMotion: rmv, density: dpr };
    sceneAwaken(heartAnchor(), rmv, PAL_LUCID);
    cineOpen(c);
    return c.promise;
  }
  function stepOpens(c, dt) {
    var t = c.t;
    if (!c.fl.swing && !c.skipped && t >= OP_SWING) {
      c.fl.swing = 1; c.bellT = t;
      sound('handset'); buzz('toll');
      if (!c.rm) {
        ring(c.cx, c.cy, c.D * 0.5, c.D * 1.3, 1.4, '#f4d27a', 3, 0.8);
        burst(c.cx, c.cy + c.D * 0.12, { n: 40, color: GOLDS, speed: 260, life: 1.1, gravity: 120, glints: 8, shavings: 0 });
        shake(0.25);
      }
    }
    c.view.swingT = c.bellT > 0 && !c.rm ? t - c.bellT : 1e9;
    if (t >= c.endAt) cineEnd();
  }
  function strikeSpot(c, i) { var p = I.dial.hourAt(c.D, c.D, i); return { x: c.cx - c.D / 2 + p.x, y: c.top + p.y, r: p.r }; }

  function stepStrike(c, dt) {
    var t = c.t, n = c.strike, v = c.view, p, k, last;
    c.flashA = max(0, (c.flashA || 0) - dt * 1.7);
    if (!c.skipped) {
      if (!c.fl.hand && t >= 1.5) {                                  // the hand drops home
        c.fl.hand = 1; sound('handset');
        if (!c.rm) { shake(0.12); p = { x: c.cx, y: c.top + c.D * 0.06 }; burst(p.x, p.y, { n: 12, color: GOLDS, speed: 130, life: 0.5, glints: 2, shavings: 0 }); }
      }
      while (c.rung < n && t >= ST_BELL + c.gap * c.rung) {
        last = c.rung === n - 1; p = strikeSpot(c, c.rung);
        c.rung++; c.bellT = t; v.lit = last ? n - 1 : c.rung;
        sound('toll', { n: c.rung, of: n, last: last }); buzz(last ? 'strike' : 'toll');
        if (!c.rm) {
          ring(c.cx, c.cy, c.D * 0.5, c.D * (last ? 1.5 : 0.86), last ? 1.5 : 1.0, '#f4d27a', last ? 4 : 2, last ? 0.9 : 0.5);
          glowBlob(p.x, p.y, p.r * 0.8, p.r * (last ? 6 : 3), last ? 1.1 : 0.6, '#ffd98a', last ? 0.9 : 0.6);
          if (!last) { burst(p.x, p.y, { n: 14, color: GOLDS, speed: 150, life: 0.7, glints: 2, shavings: 0 }); shake(0.1); }
          else {
            ring(p.x, p.y, p.r, c.D * 0.7, 0.9, '#fff1c4', 3.5, 0.95);
            ring(c.cx, c.cy, c.D * 0.5, c.D * 1.1, 1.1, '#ffffff', 2, 0.7);
            burst(p.x, p.y, { n: 170, color: ['#ffffff', '#fff1c4', '#ffd36a', '#ffb347'], speed: 520, life: 1.5, gravity: 260, glints: 18, shavings: 10 });
            shake(0.9); c.flashA = 1;
          }
        }
      }
    }
    /* the new Hour: a dull heat under the counting bells, then alight */
    k = t - c.ig;
    v.hotK = c.rm ? sm(k / 0.8) : (k < 0 ? 0.16 * sm((t - 1.2) / max(0.4, c.ig - 1.2)) * (0.8 + 0.2 * sin(t * 19)) : 1);
    v.progress = c.rm ? 1 : 0.9 + 0.1 * ei3((t - 0.8) / 0.7);
    v.swingT = c.bellT > 0 && !c.rm ? t - c.bellT : 1e9;
    if (!c.rm && k > 0.2 && k < 3.4 && t < c.fadeAt) {               // embers lift off the new lamp
      c.emb = (c.emb || 0) + dt * 16 * Q();
      p = strikeSpot(c, n - 1);
      while (c.emb >= 1) { c.emb -= 1; var e = mk(T_GLOW, p.x + rr(-p.r, p.r), p.y + rr(-p.r, p.r), rr(-16, 16), rr(-60, -18), rr(0.8, 1.7), rr(1.2, 3), pick(GOLDS)); e.a0 = 0.8; e.drag = 0.4; }
    }
    if (n === 5 && k > 0 && v.slots.length < 2) v.slots = [null, null];       // the second seat opens as the Hour catches light
    if (t >= c.endAt) cineEnd();
  }

  /* Hours V to VIII, once alight. V: the second seat opens and both are ringed. VI: the six file across. VII: the great wheel comes up behind the
     dial (under = true: drawn before it). VIII: eight moons rise round the open centre, one for each Dream. In units of the dial's box, D across */
  var ST_FILE = ['moth', 'beetle', 'owl', 'fox', 'hare', 'whale'];
  function drawOpened(g, c, k, outA, under) {
    var n = c.strike, D = c.D, R = D / 2 / 1.03, S = I.towerStage, i, a, p, u, x;
    if (!n || k <= 0 || (n === 7) !== under) return;
    g.save();
    if (n === 7 && S) {
      a = c.rm ? sm(k / 0.8) : eo3(k / 1.6); g.globalAlpha *= sm(k / 0.8);
      g.translate(D / 2, D / 2); g.scale(0.78 + 0.22 * a, 0.78 + 0.22 * a); S.ninth(g, 0, 0, R, 1.13, c.rm ? 0 : k * 0.9, 0.7 * exp(-k * 0.8), dpr);
    } else if (n === 5) {
      g.strokeStyle = '#ffe7a6'; g.lineWidth = max(1.5, R * 0.014);
      for (i = 0; i < 2; i++) {
        p = I.dial.seatAt(D, D, i); u = sm((k - 0.25 - i * 0.45) / 0.5); if (u <= 0) continue;
        g.globalAlpha = outA * u * (c.rm ? 0.85 : 0.6 + 0.3 * sin(k * 3)); g.beginPath(); g.arc(p.x, p.y, R * 0.165, 0, TAU); g.stroke();
      }
    } else if (n === 6 && S) {
      for (i = 0; i < 6; i++) {
        u = c.rm ? 1 - (i + 0.5) / 6 : (k - 0.25 - i * 0.36) / 2; if (u <= 0 || u >= 1) continue;
        x = 0.5 + (0.5 - u) * 1.72 * R / D * (c.rm ? 0.94 : 1);
        g.globalAlpha = outA * (c.rm ? sm(k / 0.8) : min(1, sin(u * PI) * 5));
        S.token(g, ST_FILE[i], x * D, D / 2 - R * (0.02 + 0.3 * sin(u * PI)) - (c.rm ? 0 : Math.abs(sin(u * PI * 4)) * R * 0.03), R * 0.128, dpr);
      }
    } else if (n === 8) {
      for (i = 0; i < 8; i++) {
        u = sm((k - 0.25 - (c.rm ? 0 : i * 0.16)) / 0.5); if (u <= 0) continue;
        a = i * TAU / 8 - PI / 2; x = R * 0.335; p = R * 0.066;
        g.globalAlpha = outA * u; g.beginPath(); g.arc(D / 2 + cos(a) * x, D / 2 + sin(a) * x + (1 - u) * R * 0.08, p, 0, TAU); g.fillStyle = '#1d3648'; g.fill();
        g.lineWidth = max(1, R * 0.008); g.strokeStyle = 'rgba(200,220,255,0.7)'; g.stroke();
        g.beginPath(); g.arc(D / 2 + cos(a) * x, D / 2 + sin(a) * x + (1 - u) * R * 0.08, p * 0.92, -PI / 2, PI / 2); g.ellipse(D / 2 + cos(a) * x, D / 2 + sin(a) * x + (1 - u) * R * 0.08, p * 0.35, p * 0.92, 0, PI / 2, -PI / 2); g.fillStyle = '#fbeec6'; g.fill();
      }
    }
    g.restore();
  }

  function drawStrike(c) {
    var t = c.t, TL = c.TL, g = ctx, i, k = t - c.ig, bgA = sm(t / TL.bg), outA = 1 - sm((t - c.fadeAt) / c.fadeDur);
    var ox = c.rm ? 0 : sh.ox * 1.6, oy = c.rm ? 0 : sh.oy * 1.6, an, w, y;
    g.save(); g.translate(ox, oy);
    g.globalAlpha = bgA * outA; g.fillStyle = '#060504'; g.fillRect(-30, -30, W + 60, H + 60);
    g.globalAlpha = outA;
    var heat = c.rm ? 0.5 : (k < 0 ? 0.3 : 0.55 + 0.45 * exp(-k * 1.3)), R = max(W, H) * 0.7;
    var bl = g.createRadialGradient(c.cx, c.cy, 0, c.cx, c.cy, R);
    bl.addColorStop(0, 'rgba(116,72,24,' + heat * bgA + ')'); bl.addColorStop(0.5, 'rgba(42,25,10,' + heat * 0.6 * bgA + ')'); bl.addColorStop(1, 'rgba(6,5,4,0)');
    g.fillStyle = bl; g.fillRect(-30, -30, W + 60, H + 60);
    g.globalCompositeOperation = 'lighter';
    if (!c.rm && k > 0) {                                            // light through the tower louvres
      var ra = (0.075 + 0.22 * exp(-k * 1.1)) * sm(k / 0.25) * outA, RR = max(W, H) * 0.95;
      var rg = g.createRadialGradient(c.cx, c.cy, c.D * 0.4, c.cx, c.cy, RR);
      rg.addColorStop(0, 'rgba(255,214,130,1)'); rg.addColorStop(1, 'rgba(255,190,90,0)');
      g.globalAlpha = ra; g.fillStyle = rg; g.beginPath();
      for (i = 0; i < 12; i++) { an = i * TAU / 12 + PI / 12 + k * 0.035; w = i % 2 ? 0.05 : 0.09; g.moveTo(c.cx, c.cy); g.lineTo(c.cx + cos(an - w) * RR, c.cy + sin(an - w) * RR); g.lineTo(c.cx + cos(an + w) * RR, c.cy + sin(an + w) * RR); g.closePath(); }
      g.fill();
    }
    for (i = 0; !c.rm && i < c.motes.length; i++) {
      var m = c.motes[i], my = ((m.y - m.v * t) % (H + 40) + H + 40) % (H + 40) - 20;
      g.globalAlpha = m.a * (0.5 + 0.5 * sin(t * 1.7 + m.ph)) * bgA * outA * 0.6;
      g.drawImage(glowSprite(col('#d9a441')), m.x - m.s, my - m.s, m.s * 2, m.s * 2);
    }
    g.globalCompositeOperation = 'source-over';
    /* the dial: rises in, and gives a little at each bell */
    var da = sm((t - 0.15) / 0.75), sc = 1;
    if (!c.rm) sc = (0.86 + 0.14 * eo3((t - 0.15) / 0.95)) * (1 + (k >= 0 ? 0.035 : 0.014) * exp(-max(0, t - c.bellT) * 6) * (c.bellT > 0 ? 1 : 0));
    g.save(); g.globalAlpha = da * outA;
    g.translate(c.cx, c.cy); g.scale(sc, sc); g.translate(-c.D / 2, -c.D / 2);
    drawOpened(g, c, k, da * outA, true);
    I.dial.paint(g, c.D, c.D, c.view, t);
    drawOpened(g, c, k, da * outA, false);
    g.restore();
    /* words */
    if (t >= TL.name - 0.3) {
      g.globalAlpha = sm((t - TL.name + 0.3) / 0.6) * outA; g.fillStyle = '#d9a441'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = '600 15px ' + SERIF; if ('letterSpacing' in g) g.letterSpacing = '5px';
      g.fillText(c.opens ? 'YOU ARE LUCID' : 'HOUR ' + c.roman, W / 2 + 2.5, c.nameY - c.name.S0 - 12);
      if ('letterSpacing' in g) g.letterSpacing = '0px';
    }
    if (t >= TL.name) drawName(g, c, t, outA);
    if (t >= TL.orn) drawOrnament(g, c, t, outA);
    if (t >= TL.blurb) {
      y = drawBlurb(g, c, t, outA) || c.nameY + c.name.S0 * 0.42 + 28;
      if (c.chimes) {
        g.globalAlpha = sm((t - TL.blurb - 0.3) / 0.6) * outA; g.fillStyle = '#ffd36a'; g.textAlign = 'center';
        g.font = '700 19px ' + SERIF; g.fillText('+' + fmtNum(c.chimes) + (+c.chimes === 1 ? ' Chime' : ' Chimes') + (c.pow ? '  ·  ' + c.pow : ''), W / 2, y + 12);
      }
    }
    drawSkipHint(g, c, t, outA);
    g.restore();
    g.globalAlpha = 1;
    if (c.flashA > 0.01 && !c.rm) {
      var fa = c.flashA * c.flashA * 0.6 * outA, sp = strikeSpot(c, c.strike - 1), fg = g.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, max(W, H));
      fg.addColorStop(0, 'rgba(255,250,232,' + fa + ')'); fg.addColorStop(0.4, 'rgba(255,220,140,' + fa * 0.4 + ')'); fg.addColorStop(1, 'rgba(255,220,140,0)');
      g.globalCompositeOperation = 'lighter'; g.fillStyle = fg; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    }
  }

  /* -- the swing itself. One comes at every Awaken, by itself about every 80 s: a breath on the dial, no more -- */
  var SWING_GAP = 2.5, lastSwing = -99, lastQuarter = -99;
  function dialSpot() {                                             // the dial on screen, or null
    if (!I.towerStage || !(I.view && I.view.train === 'tower')) return null;
    var e = document.getElementById('tower'), r = e && e.getBoundingClientRect(), g;
    if (!r || r.width < 40) return null;
    g = I.towerStage.layout(r.width, r.height);
    return { x: r.left + g.x, y: r.top + g.y, r: g.R };
  }
  function onSwing(d) {
    if (skip() || cine) return;
    var q = !!(d && d.quarter), a = dialSpot(), b = a || heartAnchor(), r = rm();
    if (q ? clock - lastQuarter < SWING_GAP : clock - lastSwing < SWING_GAP) return;
    lastSwing = clock; if (q) lastQuarter = clock;
    if (a && d && !isZero(d.strokes)) popup(a.x, a.y - a.r * 0.18, '+' + fmtNum(d.strokes) + ' Strokes', q ? 'gold' : 'tick');
    if (!q) {
      if (a) { ring(a.x, a.y, a.r * 0.4, a.r * (r ? 0.44 : 0.98), 1.1, '#f4d27a', 1.5, 0.4); if (!r) burst(a.x, a.y + a.r * 0.24, { n: 6, color: GOLDS, speed: 60, life: 0.7, gravity: 30, glints: 1, shavings: 0 }); }
      return;
    }
    if (!a) popup(b.x, b.y - b.r - 34, 'Quarter ×' + (I.S && I.tower && I.tower.quarterMult ? I.tower.quarterMult(I.S) : 5), 'gold');
    if (r) { ring(b.x, b.y, b.r * 0.9, b.r, 1, '#f4d27a', 2.5, 0.7); return; }
    var R = a ? a.r : b.r * 2;
    ring(b.x, b.y, R * 0.45, R * 1.05, 0.9, '#fff1c4', 3, 0.85);
    later(0.16, function () { ring(b.x, b.y, R * 0.45, R * 1.3, 1.1, '#f4d27a', 2.2, 0.6); });
    burst(b.x, b.y, { n: 34, color: GOLDS, speed: 230, life: 0.95, gravity: 120, glints: 7, shavings: 0 });
    glowBlob(b.x, b.y, R * 0.4, R * 1.1, 0.7, '#ffd98a', 0.4);
    shake(0.16);
  }
  function onStrike(d) {
    if (skip()) return;
    var tw = I.S && I.S.tower, n = tw && tw.hour > 0 ? tw.hour : (d && d.hour) || 1;   // Hours struck, this one included
    if (cine) { sound('toll', { last: true }); return; }
    strikeScene(n, d && d.chimes);
  }

  /* ================================================================== OVERWIND LINES + BUFF AURAS */
  var vigCache = {};
  function vigSprite(color, inner, alpha) {
    var key = color + inner + alpha, v = vigCache[key];
    if (v) return v;
    var e = col(color), c = mkCanvas(96, 168), g = c.getContext('2d');
    var gr = g.createRadialGradient(48, 84, 0, 48, 84, 112);
    gr.addColorStop(0, rgba(e, 0)); gr.addColorStop(inner, rgba(e, 0)); gr.addColorStop(1, rgba(e, alpha));
    g.fillStyle = gr; g.fillRect(0, 0, 96, 168);
    vigCache[key] = c;
    return c;
  }
  var ow = { k: 0, lines: [] };
  (function () { for (var i = 0; i < 44; i++) ow.lines.push({ a: rnd() * TAU, r: rnd(), len: rr(0.10, 0.34), v: rr(0.55, 1.5), w: rr(0.7, 2.3), al: rr(0.3, 0.85) }); })();
  function stepOw(dt) {
    var s = I.S, on = !!(s && s.overwind && s.overwind.active > 0);
    ow.k += ((on ? 1 : 0) - ow.k) * Math.min(1, dt * (on ? 3.5 : 2.2));
    if (ow.k < 0.004) { ow.k = 0; return; }
    for (var i = 0; i < ow.lines.length; i++) {
      var l = ow.lines[i];
      l.r += l.v * dt * (0.75 + 0.5 * ow.k);
      if (l.r > 1) { l.r = 0; l.a = rnd() * TAU; l.len = rr(0.10, 0.34); l.v = rr(0.55, 1.5); l.w = rr(0.7, 2.3); l.al = rr(0.3, 0.85); }
    }
  }
  function drawOw() {
    if (ow.k <= 0 || (I.view && I.view.train === 'tower')) return;      // the lines stream from the Heart, and it is not on stage
    var a = heartAnchor(), cx = a.x, cy = a.y, maxR = Math.sqrt(W * W + H * H) * 0.62, i, n = Math.max(10, Math.round(ow.lines.length * Q()));
    var s = I.S, warn = s && s.overwind && s.overwind.active < 3 && s.overwind.active > 0 ? 0.6 + 0.4 * sin(clock * 18) : 1;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = ow.k * 0.9 * warn;
    ctx.drawImage(vigSprite('#f4c25a', 0.38, 0.34), 0, 0, W, H);
    ctx.lineCap = 'round';
    for (i = 0; i < n; i++) {
      var l = ow.lines[i], r0 = maxR * (0.16 + 0.84 * Math.pow(l.r, 1.5)), r1 = r0 + maxR * l.len * (0.3 + l.r);
      var ca = cos(l.a), sa = sin(l.a), al = ow.k * l.al * sin(PI * Math.min(1, l.r * 1.05)) * 0.85 * warn;
      if (al < 0.01) continue;
      ctx.strokeStyle = 'rgba(255,226,150,' + al + ')'; ctx.lineWidth = l.w;
      ctx.beginPath(); ctx.moveTo(cx + ca * r0, cy + sa * r0); ctx.lineTo(cx + ca * r1, cy + sa * r1); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (al * 0.6) + ')'; ctx.lineWidth = l.w * 0.4;
      ctx.beginPath(); ctx.moveTo(cx + ca * (r0 + (r1 - r0) * 0.4), cy + sa * (r0 + (r1 - r0) * 0.4)); ctx.lineTo(cx + ca * r1, cy + sa * r1); ctx.stroke();
    }
    // a warm halo on the Heart itself
    var hr2 = a.r * (2.2 + 0.25 * sin(clock * 9));
    ctx.globalAlpha = ow.k * 0.5 * warn;
    ctx.drawImage(glowSprite(col('#ffc94a')), cx - hr2, cy - hr2, hr2 * 2, hr2 * 2);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  var BUFF_COL = { frenzy: '#ff8a3c', surge: '#3fd8c4', goldteeth: '#ffd75e' };
  var auras = {}, auraAny = false;
  function buffColor(id) { return BUFF_COL[id] || '#f4d27a'; }
  function auraSet(id, color) { var a = auras[id] || (auras[id] = { a: 0, col: color || buffColor(id), manual: false, target: 0 }); a.manual = true; if (color) a.col = color; }
  function auraClear(id) { if (auras[id]) auras[id].manual = false; }
  function stepAuras(dt) {
    var s = I.S, id, a, i, list = s && s.buffs, defs = bal().BUFFS || [];
    for (id in auras) auras[id].target = auras[id].manual ? 1 : 0;
    if (list) {
      for (i = 0; i < list.length; i++) {
        var b = list[i];
        if (!b || !(b.t > 0)) continue;
        var def = null, j;
        for (j = 0; j < defs.length; j++) if (defs[j].id === b.id) { def = defs[j]; break; }
        if (def && !def.eff) continue;                     // instants have no aura
        a = auras[b.id] || (auras[b.id] = { a: 0, col: buffColor(b.id), manual: false, target: 0 });
        a.target = 1; a.left = b.t;
      }
    }
    auraAny = false;
    for (id in auras) {
      a = auras[id];
      a.a += (a.target - a.a) * Math.min(1, dt * (a.target ? 3 : 2));
      if (a.a < 0.01 && !a.target) { a.a = 0; continue; }
      auraAny = true;
    }
  }
  function drawAuras() {
    if (!auraAny) return;
    var id, n = 0;
    ctx.globalCompositeOperation = 'lighter';
    for (id in auras) {
      var a = auras[id];
      if (a.a <= 0.01) continue;
      var pulse = 0.62 + 0.28 * sin(clock * 2.3 + n * 1.7), warn = a.target && a.left != null && a.left < 4 ? 0.7 + 0.3 * sin(clock * 14) : 1;
      ctx.globalAlpha = a.a * pulse * warn * (rm() ? 0.5 : 1);
      /* this vignette is clear inside 0.55 of its radius, which leaves rows 45 to 122 of the 168-row sprite empty
         from edge to edge. Draw it clipped to the bands above row 47 and below row 121 (whole canvas pixels, so the
         clip is a plain scissor): the same stretch, the same texels, and the 44% of the screen between is not filled */
      if (ctx.globalAlpha >= A_MIN) {
        var vg = vigSprite(a.col, 0.55, 0.55), vk = H / 168;
        var vy0 = Math.floor(47 * vk * dpr) / dpr, vy1 = Math.ceil(121 * vk * dpr) / dpr;
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W + 1, vy0); ctx.clip(); ctx.drawImage(vg, 0, 0, W, H); ctx.restore();
        ctx.save(); ctx.beginPath(); ctx.rect(0, vy1, W + 1, H - vy1 + 1); ctx.clip(); ctx.drawImage(vg, 0, 0, W, H); ctx.restore();
      }
      n++;
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  /* ================================================================== RESET SCENES */
  var SC = [];
  function addScene(s) { s.t = 0; SC.push(s); }
  function stepScenes(dt) {
    for (var i = SC.length - 1; i >= 0; i--) {
      var s = SC[i]; s.t += dt;
      if (s.update) s.update(dt);
      if (s.t >= s.dur) SC.splice(i, 1);
    }
  }
  var appRc = { t: -9, r: null };
  function appRect() {
    if (clock - appRc.t > 0.5) {
      if (!appEl && hasDoc()) appEl = document.getElementById('app');
      appRc.r = appEl ? appEl.getBoundingClientRect() : null; appRc.t = clock;
    }
    return appRc.r;
  }
  function drawScenes(layer) {
    var any = false, i;
    for (i = 0; i < SC.length; i++) if (SC[i].layer === layer) { any = true; break; }
    if (!any) return;
    var ar = appRect(), clip = ar && ar.width > 40 && ar.width < W - 2;   // desktop: keep resets inside the phone column
    if (clip) { ctx.save(); ctx.beginPath(); ctx.rect(ar.left, ar.top, ar.width, ar.height); ctx.clip(); }
    for (i = 0; i < SC.length; i++) if (SC[i].layer === layer) SC[i].draw(ctx, SC[i].t);
    if (clip) ctx.restore();
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  function sceneRewind(a, rmv) {
    var x = a.x, y = a.y, i;
    if (rmv) { flash('#f4d27a', 520, x, y); burst(x, y, { n: 24, speed: 200, life: 0.6 }); return; }
    var R0 = Math.max(W, H) * 0.5;
    for (i = 0; i < qty(170); i++) {
      var ang = rnd() * TAU, rad = R0 * rr(0.45, 1.05), p = mk(T_SPARK, x + cos(ang) * rad, y + sin(ang) * rad, -sin(ang) * rad * 0.8, cos(ang) * rad * 0.8, rr(0.85, 1.15), rr(1.2, 2.5), pick(GOLDS));
      p.tx = x; p.ty = y; p.pull = 5.5; p.drag = 2.8;
    }
    var base = Math.min(W, H), radii = [0.16, 0.27, 0.40, 0.56], teeth = [10, 14, 20, 28];
    addScene({
      dur: 1.2, layer: 'back',
      draw: function (g, t) {
        var j, k = clamp(t / 0.85, 0, 1), env = Math.sin(PI * k) * 0.7;
        if (env < 0.01) return;
        g.globalCompositeOperation = 'lighter';
        for (j = 0; j < 4; j++) {
          var r = base * radii[j] * (1.4 - 1.25 * ei3(k * 0.95 + 0.05 * k)), ang = (j % 2 ? 1 : -1) * (t * (7 + j * 2) + t * t * 14) * (1 + j * 0.15);
          gearPath(g, x, y, r, teeth[j], ang, r * 0.16, 0.2);
          g.globalAlpha = env * 0.1; g.fillStyle = '#d9a441'; g.fill();
          g.globalAlpha = env; g.strokeStyle = j % 2 ? '#f4d27a' : '#d9a441'; g.lineWidth = 1.4 + (3 - j) * 0.5; g.stroke();
        }
        var rg = base * 0.6 * (1 - ei3(k)) + 20;
        g.globalAlpha = env * 0.7; g.drawImage(glowSprite(col('#d9a441')), x - rg, y - rg, rg * 2, rg * 2);
      }
    });
    later(0.8, function () {
      var q;
      burst(x, y, { n: 90, color: ['#fff1c4', '#f4d27a', '#ffd36a'], speed: 520, life: 1.1, gravity: 480, glints: 10, shavings: 16 });
      for (q = 0; q < qty(26); q++) {
        var ang2 = rnd() * TAU, sp = rr(140, 520), cp = mk(T_COG, x, y, cos(ang2) * sp, sin(ang2) * sp - 160, rr(1.0, 1.7), rr(13, 28), '#d9a441');
        cp.v = rnd() < 0.5 ? 0 : 1; cp.g = 560; cp.drag = 0.7; cp.vr = rr(-10, 10); cp.r = rnd() * TAU;
      }
      ring(x, y, 10, Math.max(W, H) * 0.55, 0.9, '#f4d27a', 4, 0.9);
      ring(x, y, 6, Math.max(W, H) * 0.35, 0.65, '#fff1c4', 2.5, 0.8);
      flash('#f4d27a', 380, x, y);
      shake(0.55);
    });
  }

  function sceneOverhaul(a, rmv) {
    var x = a.x, y = a.y;
    if (rmv) { flash('#7fc8ff', 650, x, y); return; }
    var marks = [], i;
    for (i = 0; i < 7; i++) {
      var yy = H * (0.1 + 0.13 * i) + rr(-14, 14), x1 = rr(0.08, 0.5) * W, len = rr(80, 190);
      marks.push({ y: yy, x1: x1, x2: Math.min(W - 16, x1 + len) });
    }
    var cell = 24;
    addScene({
      dur: 1.75, layer: 'front',
      draw: function (g, t) {
        var e = lerp(-0.12, 1.45, sm(t / 1.15)) * W, trail = W * 0.75, fade = t < 1.15 ? 1 : 1 - sm((t - 1.15) / 0.6);
        var x0 = Math.max(0, e - trail), x1 = Math.min(W, e);
        if (x1 <= 0) return;
        var gr = g.createLinearGradient(e - trail, 0, e, 0);
        gr.addColorStop(0, 'rgba(127,200,255,0)'); gr.addColorStop(0.85, 'rgba(127,200,255,' + (0.5 * fade) + ')'); gr.addColorStop(1, 'rgba(190,235,255,' + (0.9 * fade) + ')');
        var tg = g.createLinearGradient(e - trail, 0, e, 0);
        tg.addColorStop(0, 'rgba(10,40,84,0)'); tg.addColorStop(1, 'rgba(10,50,100,' + (0.5 * fade) + ')');
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = tg; g.fillRect(x0, 0, x1 - x0, H);
        g.globalCompositeOperation = 'lighter';
        var xx, yy2, kk;
        g.fillStyle = gr;
        for (yy2 = 0, kk = 0; yy2 <= H; yy2 += cell, kk++) g.fillRect(x0, yy2, x1 - x0, kk % 5 === 0 ? 1.4 : 0.7);
        for (xx = Math.ceil(x0 / cell) * cell, kk = Math.round(xx / cell); xx <= x1; xx += cell, kk++) {
          var al = Math.pow(clamp((xx - (e - trail)) / trail, 0, 1), 1.4) * fade * (kk % 5 === 0 ? 0.9 : 0.42);
          g.fillStyle = 'rgba(150,214,255,' + al + ')'; g.fillRect(xx, 0, kk % 5 === 0 ? 1.4 : 0.7, H);
        }
        // dimension marks
        g.font = '500 10px ui-monospace, Menlo, monospace'; g.textAlign = 'center'; g.textBaseline = 'bottom';
        for (var m = 0; m < marks.length; m++) {
          var mk2 = marks[m];
          if (e < mk2.x2) continue;
          var ma = clamp((e - mk2.x2) / 120, 0, 1) * fade * 0.8;
          g.globalAlpha = ma; g.strokeStyle = '#9fdcff'; g.lineWidth = 1;
          g.beginPath(); g.moveTo(mk2.x1, mk2.y); g.lineTo(mk2.x2, mk2.y); g.moveTo(mk2.x1, mk2.y - 5); g.lineTo(mk2.x1, mk2.y + 5); g.moveTo(mk2.x2, mk2.y - 5); g.lineTo(mk2.x2, mk2.y + 5);
          g.moveTo(mk2.x1 + 7, mk2.y - 3); g.lineTo(mk2.x1, mk2.y); g.lineTo(mk2.x1 + 7, mk2.y + 3); g.moveTo(mk2.x2 - 7, mk2.y - 3); g.lineTo(mk2.x2, mk2.y); g.lineTo(mk2.x2 - 7, mk2.y + 3);
          g.stroke(); g.fillStyle = '#cfeeff'; g.fillText((mk2.x2 - mk2.x1).toFixed(0) + '.00', (mk2.x1 + mk2.x2) / 2, mk2.y - 3);
        }
        // compass circle around the Heart
        if (e > x) {
          var ca = clamp((e - x) / 160, 0, 1) * fade * 0.85, cr = a.r * 2.2;
          g.globalAlpha = ca; g.strokeStyle = '#bfe8ff'; g.lineWidth = 1.2;
          g.beginPath(); g.arc(x, y, cr, 0, TAU); g.moveTo(x - cr - 14, y); g.lineTo(x + cr + 14, y); g.moveTo(x, y - cr - 14); g.lineTo(x, y + cr + 14); g.stroke();
          g.setLineDash([3, 5]); g.beginPath(); g.arc(x, y, cr * 1.5, 0, TAU); g.stroke(); g.setLineDash([]);
        }
        // leading edge
        g.globalAlpha = fade;
        var eg = g.createLinearGradient(e - 6, 0, e + 2, 0);
        eg.addColorStop(0, 'rgba(160,220,255,0)'); eg.addColorStop(0.8, 'rgba(210,244,255,0.95)'); eg.addColorStop(1, 'rgba(160,220,255,0)');
        g.fillStyle = eg; g.fillRect(e - 6, 0, 8, H);
        g.globalAlpha = fade * 0.5; g.drawImage(glowSprite(col('#7fc8ff')), e - 70, H * 0.5 - H * 0.5, 140, H);
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      }
    });
    var q;
    for (q = 0; q < qty(40); q++) later(rnd() * 1.0, (function () { var px = rnd() * W, py = rnd() * H; return function () { glint(px, py, rr(8, 16), 0.5, '#bfe8ff'); }; })());
    later(0.55, function () { shake(0.3); });
  }

  var PAL_AWAKEN = { core: '#fff7dc', mid: '#ffd36a', sparks: ['#ffffff', '#fff1c4', '#ffd36a', '#f4d27a'], ring: '#fff1c4' };
  var PAL_LUCID = { core: '#e8fffb', mid: '#7ff3df', sparks: ['#ffffff', '#b8fff3', '#7ff3df', '#3fb8a6', '#fff1c4'], ring: '#b8fff3' };
  function sceneAwaken(a, rmv, pal) {
    pal = pal || PAL_AWAKEN;
    var x = a.x, y = a.y;
    if (rmv) { flash(pal.core, 800, x, y); burst(x, y, { n: 36, color: pal.sparks, speed: 240, life: 0.9 }); return; }
    var maxR = Math.sqrt(W * W + H * H) * 1.05, core = col(pal.core), mid = col(pal.mid);
    addScene({
      dur: 2.7, layer: 'front',
      draw: function (g, t) {
        var k = eo3(t / 1.15), i = t < 0.4 ? t / 0.4 : (t < 1.1 ? 1 : 1 - sm((t - 1.1) / 1.5));
        i = clamp(i, 0, 1) * 0.78;
        if (i <= 0.005) return;
        var R = Math.max(40, maxR * k);
        var gr = g.createRadialGradient(x, y, 0, x, y, R);
        gr.addColorStop(0, 'rgba(255,255,255,' + i + ')'); gr.addColorStop(0.28, rgba(core, i * 0.92)); gr.addColorStop(0.62, rgba(mid, i * 0.5)); gr.addColorStop(1, rgba(mid, 0));
        /* the gradient ends clear at R and is added ('lighter'), so beyond its bounding box it adds nothing */
        var bx0 = Math.max(0, Math.floor(x - R) - 1), by0 = Math.max(0, Math.floor(y - R) - 1);
        var bx1 = Math.min(W, Math.ceil(x + R) + 1), by1 = Math.min(H, Math.ceil(y + R) + 1);
        g.globalCompositeOperation = 'lighter'; g.fillStyle = gr;
        if (bx1 > bx0 && by1 > by0) g.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
        // slow rotating god-rays
        var rays = 14, ra = (0.5 * i) * (1 - clamp((t - 0.4) / 2, 0, 1) * 0.6), q2;
        g.fillStyle = rgba(core, ra * 0.16);
        for (q2 = 0; q2 < rays; q2++) {
          var an = q2 * TAU / rays + t * 0.25, w = 0.07;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + cos(an - w) * R * 1.1, y + sin(an - w) * R * 1.1); g.lineTo(x + cos(an + w) * R * 1.1, y + sin(an + w) * R * 1.1); g.closePath(); g.fill();
        }
        g.globalCompositeOperation = 'source-over';
      }
    });
    later(0.3, function () {
      var q;
      burst(x, y, { n: 240, color: pal.sparks, speed: 780, life: 2.1, gravity: 70, glints: 26, shavings: 0 });
      for (q = 0; q < qty(70); q++) {
        var an = rnd() * TAU, sp = rr(10, 90), p = mk(T_GLOW, x + cos(an) * rr(0, 120), y + sin(an) * rr(0, 120), cos(an) * sp, sin(an) * sp - 34, rr(2, 3.2), rr(2, 5), pick(pal.sparks));
        p.size1 = p.size * 2; p.a0 = 0.9; p.drag = 0.4;
      }
      ring(x, y, 14, Math.max(W, H) * 0.9, 1.4, pal.ring, 5, 1);
      ring(x, y, 8, Math.max(W, H) * 0.65, 1.0, '#ffffff', 3, 0.9);
      ring(x, y, 4, Math.max(W, H) * 0.4, 0.8, pal.mid, 2.5, 0.8);
      shake(0.85);
    });
  }

  var lastReset = {}, RESET_GAP = { rewind: 1.6, overhaul: 2.2, awaken: 3 };
  function resetFx(tier) {
    if (!ctx) return;
    var a = heartAnchor(), r = rm();
    /* repeats inside a scene's lifetime (auto-Rewind every second) get a ring, not another full scene */
    if (clock - (lastReset[tier] == null ? -99 : lastReset[tier]) < (RESET_GAP[tier] || 2)) {
      ring(a.x, a.y, a.r * 0.5, a.r * 3, 0.6, tier === 'rewind' ? '#f0b25a' : (tier === 'overhaul' ? '#4aa8ff' : '#e2d4ff'), 2.5, 0.8);
      return;
    }
    lastReset[tier] = clock;
    while (SC.length >= 3) SC.shift();
    if (tier === 'rewind') sceneRewind(a, r);
    else if (tier === 'overhaul') sceneOverhaul(a, r);
    else if (tier === 'awaken') sceneAwaken(a, r);
  }

  /* ================================================================== EVENT HANDLERS */
  function fmtNum(x) {
    try { if (I.fmt) return I.fmt(x); } catch (err) { /* fall through */ }
    return String(x && x.toNumber ? x.toNumber() : x);
  }
  function isZero(x) { return x == null || (x.isZero ? x.isZero() : !(+x > 0)); }
  function skip() { return !ctx || !!(I.S && I.S._offline); }
  /* a Lucid climb that runs itself: no scenes for what the player did not do (I.tower.quiet) */
  function quiet() { return !!(I.S && I.tower && I.tower.quiet && I.tower.quiet(I.S)); }
  /* the clock has the stage: the gears run out of sight, so what happens to them draws nothing over it */
  function clockUp() { return !!(I.view && I.view.train === 'tower'); }
  var quietT = -9;

  var hr = { sum: null, cd: 0, last: -9, rps: 1, budget: 80, glowCd: 0, fno: -1 };
  function onHeartRev(d) {
    if (skip() || !d || cine) return;   // the cinematic owns the screen: no Heart sparks or popups drawn over it
    if (I.view && I.view.train && I.view.train !== 'main') return;   // a body train is on stage: the Heart Gear is not visible
    var n = d.n > 0 ? d.n : 1, add = null;
    try {
      var pay = d.payout;
      add = (pay && typeof pay.mul === 'function') ? pay.mul(n) : (+pay || 0) * n;
    } catch (err) { add = null; }
    if (add != null) {
      if (hr.sum == null) hr.sum = add;
      else hr.sum = (typeof hr.sum.add === 'function') ? hr.sum.add(add) : hr.sum + add;
    }
    var gap = clock - hr.last; hr.last = clock;
    var inst = gap > 0.001 ? n / gap : n * 20;
    hr.rps = hr.rps * 0.6 + clamp(inst, 0.2, 400) * 0.4;
    var cnt = clamp(Math.round(1.5 + Math.log(1 + hr.rps) / Math.LN2 * 0.9), 2, 7);
    /* one spray per rendered frame: a catch-up frame runs up to 16 sim steps, and their sprays would all start on
       the same pixels at the same instant (the payout sum and the rate above still count every event) */
    if (hr.fno === fno) return;
    hr.fno = fno;
    if (hr.budget < 1) return;
    var a = heartAnchor(), i, an, sp, p;
    var vis = Math.max(1, Math.round(cnt * Q())); hr.budget -= vis;
    for (i = 0; i < vis; i++) {
      an = rnd() * TAU; sp = 80 + 38 * Math.log(1 + hr.rps) + rnd() * 90;
      p = mk(T_SPARK, a.x + cos(an) * a.r * 0.82, a.y + sin(an) * a.r * 0.82, cos(an) * sp - sin(an) * 30, sin(an) * sp + cos(an) * 30 - 40, rr(0.35, 0.7), rr(1, 2.1), pick(GOLDS));
      p.g = 340; p.drag = 1.6;
    }
    if (rnd() < 0.4) {
      an = rnd() * TAU; sp = rr(40, 130);
      p = mk(T_SHAVE, a.x + cos(an) * a.r * 0.85, a.y + sin(an) * a.r * 0.85, cos(an) * sp, sin(an) * sp - 60, rr(0.7, 1.1), rr(3, 5.5), pick(BRASS));
      p.g = 620; p.drag = 0.8; p.vr = rr(-14, 14); p.r = rnd() * TAU;
    }
    if (rnd() < 0.18) glint(a.x + cos(rnd() * TAU) * a.r * 0.9, a.y + sin(rnd() * TAU) * a.r * 0.9, rr(7, 13), 0.45, '#fff1c4');
    if (hr.rps > 5 && clock > hr.glowCd) { hr.glowCd = clock + 0.12; glowBlob(a.x, a.y, a.r * 0.9, a.r * 1.9, 0.3, '#f4d27a', 0.35); }
  }
  function stepHeart(dt) {
    hr.budget = Math.min(80, hr.budget + 200 * dt);
    hr.cd -= dt;
    if (hr.sum != null && hr.cd <= 0) {
      if (!isZero(hr.sum)) {
        var a = heartAnchor();
        var stg = document.getElementById('stage'), top = stg ? stg.getBoundingClientRect().top : -1e9;
        var pp = popup(a.x + rr(-16, 16), a.y - a.r * 0.55, '+' + fmtNum(hr.sum), 'tick', top);
        if (pp && !rm()) {
          if (!hr.homeAt || clock - hr.homeAt > 1) {     // where the Ticks total sits (re-measured at most once a second)
            var tk = document.getElementById('ticks'), tr = tk && tk.offsetParent ? tk.getBoundingClientRect() : null;
            var hd = document.getElementById('hud'), hb = hd ? hd.getBoundingClientRect().bottom : 0;
            hr.home = tr ? { x: tr.left + tr.width / 2, y: tr.top + tr.height * 0.62, clipY: hb } : null; hr.homeAt = clock;
          }
          if (hr.home) { pp.home = hr.home; pp.life = 1.15; }
        }
      }
      hr.sum = null; hr.cd = 0.42;   // spaced so successive popups never overlap while they rise
    }
  }

  function tapAge() { return tap.down ? 0 : clock - tap.t; }
  var buyCd = 0;
  function onBuy(d) {
    if (skip() || !d) return;
    if (d.auto || tapAge() > 0.9 || clock < buyCd) return;
    buyCd = clock + 0.07;
    var n = d.n > 0 ? +d.n || 1 : 1, big = clamp(Math.log(1 + n) / Math.LN10, 0, 2), k = d.k, cols;
    if (k === 'global') cols = ['#7fe3d2', '#f4d27a', '#fff1c4'];
    else if (k === 'workshop') cols = ['#f0b25a', '#f4d27a', '#fff1c4'];
    else if (k === 'chamber') cols = ['#ff9a6a', '#ffd27a', '#fff1c4'];
    else if (k === 'mind') cols = ['#7fe3d2', '#e8f4ff', '#fff1c4'];
    else if (k === 'creature') cols = ['#fff1c4', '#ffd27a', '#ffffff'];
    else cols = ['#f4d27a', '#d9a441', '#fff1c4'];
    burst(tap.x, tap.y, { n: 9 + big * 7, color: cols, speed: 150 + big * 50, life: 0.5, glints: 1 + (big > 1 ? 2 : 0), shavings: 2 });
    if (big > 1.2) ring(tap.x, tap.y, 6, 60, 0.45, cols[0], 2, 0.7);
  }
  function metalSet(tier) { return METAL_SETS[clamp(tier | 0, 0, METAL_SETS.length - 1)]; }
  var METAL_SETS = [
    ['#f4d27a', '#d9a441', '#fff1c4'], ['#e8f2ff', '#a9c9ea', '#ffffff'], ['#4aa8ff', '#7ff0ff', '#cfe8ff'],
    ['#b58cff', '#46e0c8', '#f0e4ff'], ['#fff1c4', '#ffffff', '#9fb6ff']
  ];
  /* Tempers are counted as they happen and drawn once per rendered frame (temperFlush, first thing in frame()).
     In an ordinary frame a gear Tempers once and this draws exactly what the handler used to. A catch-up frame
     runs up to 16 sim steps, and auto-Temper can walk one gear up several metals inside one step: each of those
     events used to stack another burst and ring on the same point at the same instant. Now each gear gets one
     burst and one ring per frame, in the colours of the highest metal it reached; the count still has every event. */
  var tw = { t: -9, n: 0, p: null, tier: 0, q: [], upd: false };
  function onTemper(d) {
    if (skip() || !d || quiet() || clockUp()) return;
    var tier = d.tier | 0, gi = d.i | 0, q = tw.q, k, e = null;
    var first = !(clock - tw.t < 0.4);                 // opens a new group: flash, big burst, shake, engraved popup
    if (first) { tw.n = 1; tw.tier = tier; tw.p = null; }
    else { tw.n++; if (tier > tw.tier) tw.tier = tier; tw.upd = true; }
    tw.t = clock;
    for (k = 0; k < q.length; k++) if (q[k].i === gi) { e = q[k]; break; }
    if (!e) {                                          // where the gear is now, as the handler always read it
      var sr = stageRect();
      q.push({ i: gi, tier: tier, tier0: tier, big: first, a: gearAnchor('main', gi), top: sr ? sr.top : -1e9 });
    } else if (tier > e.tier) e.tier = tier;
  }
  function temperFlush() {
    var q = tw.q, k, e, a, set, top, names;
    if (!q.length) return;
    for (k = 0; k < q.length; k++) {
      e = q[k]; set = metalSet(e.tier); a = e.a; top = e.top;
      if (e.big) {
        flash(metalSet(e.tier0)[0], 420, a.x, a.y);
        burst(a.x, a.y, { n: 62, color: set, speed: 340, life: 0.95, gravity: 300, glints: 8, shavings: e.tier0 ? 6 : 10 });
        ring(a.x, a.y, a.r * 0.5, a.r * 2.8, 0.7, set[0], 3.5, 0.95);
        ring(a.x, a.y, a.r * 0.3, a.r * 1.7, 0.5, '#ffffff', 2, 0.7);
        shake(0.26 + 0.06 * e.tier0);
        names = bal().METALS || [];
        if (names[e.tier0]) tw.p = popup(a.x, Math.max(a.y - a.r - 6, top + 22), names[e.tier0].toUpperCase(), 'gold', top);
      } else {
        /* auto-Temper fires several gears in one pass: one burst each (lite), one shared engraved popup */
        burst(a.x, a.y, { n: 14, color: set, speed: 260, life: 0.7, gravity: 300, glints: 2, shavings: 2 });
        ring(a.x, a.y, a.r * 0.4, a.r * 2, 0.5, set[0], 2.5, 0.8);
      }
    }
    q.length = 0;
    if (tw.upd) {
      tw.upd = false;
      var nm = (bal().METALS || [])[tw.tier];
      if (tw.p && tw.p.on) { tw.p.txt = 'TEMPERED ×' + tw.n + (nm ? ' · ' + nm.toUpperCase() : ''); tw.p.age = Math.min(tw.p.age, 0.2); }
    }
  }
  var guSeen = {};
  function onGearUnlock(d) {
    if (skip() || !d || quiet() || clockUp()) return;
    var gk = (d.t || 'main') + ':' + (d.i | 0);
    if (guSeen[gk] === fno) return;                    // the same gear again inside one frame: the same burst on the same spot
    guSeen[gk] = fno;
    var a = gearAnchor(d.t || 'main', d.i | 0);
    burst(a.x, a.y, { n: 18, color: ['#7fe3d2', '#f4d27a', '#fff1c4'], speed: 210, life: 0.7, glints: 4, shavings: 0 });
    ring(a.x, a.y, a.r * 0.4, a.r * 1.9, 0.6, '#7fe3d2', 2.5, 0.85);
  }
  function onPawl() {
    if (skip() || clockUp()) return;
    var a = heartAnchor();
    burst(a.x, a.y, { n: 44, color: GOLDS, speed: 300, life: 0.85, glints: 6 });
    ring(a.x, a.y, a.r * 0.6, a.r * 3, 0.7, '#f4d27a', 3.5, 0.95);
    flash('#f4d27a', 300, a.x, a.y); shake(0.22);
    popup(a.x, a.y - a.r - 8, 'Pawl set', 'gold');
    var st = I.S;                                    // say once what the rising numbers are
    if (st && st.seen && !st.seen.payHint) { st.seen.payHint = 1; setTimeout(function () { I.emit('toast', { msg: 'Each turn of the Heart Gear pays Ticks: the numbers rising from it are your income, not bonuses.' }); }, 1600); }
  }
  function onOverwind(d) {
    if (skip() || !d || clockUp()) return;
    var a = heartAnchor();
    if (d.on) {
      flash('#fff0b0', 360, a.x, a.y);
      ring(a.x, a.y, a.r * 0.7, Math.max(W, H) * 0.5, 0.8, '#fff1c4', 4, 0.95);
      ring(a.x, a.y, a.r * 0.5, Math.max(W, H) * 0.3, 0.6, '#f4d27a', 2.5, 0.8);
      burst(a.x, a.y, { n: 50, color: GOLDS, speed: 420, life: 0.8, glints: 6, shavings: 0 });
      shake(0.55);
    } else {
      ring(a.x, a.y, a.r * 2.4, a.r * 0.8, 0.6, '#f4d27a', 2.5, 0.6);
    }
  }
  function onBuild(d) {
    if (skip() || !d) return;
    var id = d.part, seen = I.S && I.S.seen && I.S.seen['cine:' + id];
    if (I.S && I.tower && I.tower.skipBuilds(I.S)) return;
    if (seen && quiet()) return;                       // no flash and shake for a body that is rebuilt every minute
    later(0.05, function () {
      if (cine) return;
      if (!seen && partIdx(id) >= 0) cinematic(id);
      else { flash('#f4d27a', 400); shake(0.3); burst(W / 2, H * 0.4, { n: 60, color: GOLDS, speed: 380, life: 0.9, glints: 8 }); }
    });
  }
  function onChallenge(d) {
    if (skip() || !d) return;
    if (d.type === 'done') {
      var x = W / 2, y = H * 0.36;
      flash('#ffd36a', 420, x, y);
      burst(x, y, { n: 130, color: ['#ffe27a', '#fff6c8', '#ffc94a', '#ffffff'], speed: 520, life: 1.2, gravity: 420, glints: 14, shavings: 16 });
      ring(x, y, 12, Math.max(W, H) * 0.55, 0.9, '#ffd36a', 4, 0.95);
      shake(0.4);
      popup(x, y, d.kind === 'dream' ? (d.deep ? 'Deeper Dream cleared' : 'Dream cleared') : 'Journey complete', 'gold');
    } else if (d.type === 'start') {
      flash('#f3e9d2', 320); shake(0.14);
    }
  }
  function onReset(d) {
    if (skip() || !d || (d.tier !== 'awaken' && clockUp())) return;
    if (d.auto && d.tier !== 'awaken' && quiet()) {      // one thin ring now and then, so the train is still seen to turn over
      if (clock - quietT < 2) return;
      quietT = clock;
      var qh = heartAnchor();
      ring(qh.x, qh.y, qh.r * 0.6, qh.r * 1.8, 0.7, d.tier === 'overhaul' ? '#8fc4ff' : '#f0a860', 1.5, 0.4);
      return;
    }
    /* the old run's Tick popups are stale: fade them now, and drop the pending Heart sum */
    hr.sum = null;
    for (var q = 0; q < MAXPOP; q++) { var pp = POP[q]; if (pp.on && pp.k === KIND.tick && pp.age < pp.life * 0.62) pp.age = pp.life * 0.62; }
    if (d.tier === 'awaken' && (d.auto || clockUp())) {   // the Pendulum's own, or one made to swing the clock on the stage: a ring, not the sunrise
      var h = heartAnchor();
      ring(h.x, h.y, h.r * 0.6, h.r * 3.4, 1.1, '#ffd36a', 2.5, 0.7);
      if (!rm()) burst(h.x, h.y, { n: 16, color: PAL_AWAKEN.sparks, speed: 170, life: 0.9, glints: 3, shavings: 0 });
    } else resetFx(d.tier);
    if (isZero(d.gain)) return;
    var kind = d.tier === 'rewind' ? 'cog' : (d.tier === 'overhaul' ? 'blue' : 'spark');
    var label = d.tier === 'rewind' ? ' Cogs' : (d.tier === 'overhaul' ? ' Blueprints' : ' Sparks');
    var a = heartAnchor(), txt = '+' + fmtNum(d.gain) + label;
    later(rm() ? 0.2 : (d.tier === 'rewind' ? 0.8 : (d.tier === 'overhaul' ? 0.9 : 1.6)), function () { popup(a.x, a.y - a.r - 10, txt, kind); });
  }
  var onceF = { unlock: -1, buffEnd: -1 };
  function onUnlock() {
    if (skip()) return;
    if (onceF.unlock === fno) return;                  // several unlocks in one frame land on the same point
    onceF.unlock = fno;
    var x = tapAge() < 1.2 ? tap.x : W / 2, y = tapAge() < 1.2 ? tap.y : H - 60;
    flash('#3fb8a6', 300, x, y);
    burst(x, y, { n: 30, color: ['#7fe3d2', '#fff1c4', '#3fb8a6'], speed: 260, life: 0.8, glints: 6, shavings: 0 });
    ring(x, y, 8, 110, 0.7, '#7fe3d2', 3, 0.9);
  }
  function onBuffEnd() {
    if (skip()) return;
    if (onceF.buffEnd === fno) return;
    onceF.buffEnd = fno;
    burst(W / 2, 40, { n: 14, color: ['#f4d27a', '#fff1c4'], speed: 100, life: 0.7, gravity: 120, glints: 2, shavings: 0 });
  }

  function wire() {
    if (wired || typeof I.on !== 'function') return;
    wired = true;
    I.on('heartRev', onHeartRev);
    I.on('buy', onBuy);
    I.on('temper', onTemper);
    I.on('gearUnlock', onGearUnlock);
    I.on('pawl', onPawl);
    I.on('overwind', onOverwind);
    I.on('build', onBuild);
    I.on('challenge', onChallenge);
    I.on('reset', onReset);
    I.on('unlock', onUnlock);
    I.on('buffEnd', onBuffEnd);
    I.on('golden', onGoldenEvent);
    I.on('swing', onSwing);
    I.on('strike', onStrike);
  }

  /* ================================================================== LIFECYCLE */
  function resize() {
    if (!cv) return;
    W = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 390);
    H = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 844);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    rectCache.t = -1e9;
    dirtyClear = true;
  }
  function init(canvas) {
    if (!hasDoc()) return;
    cv = canvas || document.getElementById('fx');
    if (!cv) return;
    ctx = cv.getContext('2d');
    appEl = document.getElementById('app'); gearsEl = document.getElementById('gears');
    var cs = window.getComputedStyle(cv), s = cv.style;
    if (cs.position !== 'fixed') { s.position = 'fixed'; s.left = '0'; s.top = '0'; s.width = '100%'; s.height = '100%'; }
    if (cs.zIndex === 'auto') s.zIndex = '60';
    if (cs.pointerEvents !== 'none') s.pointerEvents = 'none';
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
    window.addEventListener('pointerdown', function (e) { tap.x = e.clientX; tap.y = e.clientY; tap.t = clock; tap.down = true; }, true);
    window.addEventListener('pointermove', function (e) { if (tap.down) { tap.x = e.clientX; tap.y = e.clientY; } }, true);
    var up = function () { tap.down = false; tap.t = clock; };
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    wire();
  }

  function anyActive() {
    /* only what draws on this canvas: a Golden Cog that has not faded in yet and a shake (which moves #app, not
       this canvas) used to force a full clear and a re-presented canvas with nothing on it */
    return live > 0 || popLive > 0 || FL.length > 0 || SC.length > 0 || !!cine || ow.k > 0 || auraAny || !!(gold && gold.al);
  }
  function frame(nowMs, dtMs) {
    if (!ctx) return;
    temperFlush();                                    // before the clock moves: these belong to the instant they happened
    fno++;
    now = nowMs || now;
    var dt = clamp((dtMs || 16.7) / 1000, 0.0005, 0.1);
    clock += dt;
    emaDt = emaDt * 0.95 + dt * 0.05;
    if (++qFrames >= 40) {
      qFrames = 0;
      if (emaDt > 0.0245 && qAuto > 0.45) qAuto = Math.max(0.45, qAuto - 0.12);
      else if (emaDt < 0.0185 && qAuto < 1) qAuto = Math.min(1, qAuto + 0.06);
    }
    stepLater(dt); stepShake(dt); stepCine(dt); stepScenes(dt); stepFlashes(dt); stepPopups(dt); stepParticles(dt);
    stepHeart(dt); stepOw(dt); stepAuras(dt); stepGold(dt);
    if (!anyActive()) {
      if (dirtyClear) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); dirtyClear = false; }
      return;
    }
    dirtyClear = true;
    setBase();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    drawAuras(); drawOw(); drawScenes('back'); drawGoldHalo();
    if (cine) drawCine(cine);
    ctx.globalCompositeOperation = 'source-over'; drawParticles(false);
    ctx.globalCompositeOperation = 'lighter'; drawParticles(true);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    drawScenes('front'); drawPopups(); drawFlashes();
    ctx.globalAlpha = 1;
  }

  var api = I.fx = I.fx || {};
  api.init = init;
  api.frame = frame;
  api.popup = popup;
  api.burst = burst;
  api.shake = shake;
  api.flash = flash;
  api.cinematic = cinematic;
  api.strike = strikeScene;            // (Hours struck, Chimes) -> Promise
  api.resetFx = resetFx;
  api.drawAutomaton = drawAutomaton;
  api.automatonLayout = automatonLayout;
  api.automatonHit = automatonHit;
  api.anchor = gearAnchor;
  api.buffColor = buffColor;
  api.aura = { set: auraSet, clear: auraClear };
  api.towerOpens = towerScene;         // () -> Promise | null; 31-shell plays it at Lucid and then opens the tab
  api.skipCinematic = function () { if (cine) { cine.t = Math.max(cine.t, 1); cinSkip(); } };
  api.cinematicActive = function () { return !!cine; };
  /* true while the cinematic's backdrop fully covers the screen (from its fade-in until its fade-out): callers
     can skip drawing what is hidden under it */
  api.cinematicOpaque = function () { return !!cine && cine.t >= cine.TL.bg && cine.t < cine.fadeAt; };
  api.goldenActive = function () { return !!gold; };
  api.stats = function () { return { particles: live, popups: popLive, quality: Q(), cinematic: !!cine, golden: !!gold }; };

  wire();
})(globalThis.IDOL = globalThis.IDOL || {});
