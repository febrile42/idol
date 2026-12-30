/* idol — Menagerie tab. Lane: panel-menagerie. CONTRACT section 8 ("Shell": panels) and section 6 (creature / dream / awaken actions).
   The endgame showcase: the Awaken card, six clockwork creatures drawn procedurally on their own canvases, the eight Dreams,
   the ring to Lucid, and two doors beyond it: the Clocktower's (opens at Lucid) and the Orrery's (sealed).
   Registers I.ui.panels.menagerie = { mount, update, onShow, onHide }.
   Also exports I.menagerie = { ids, draw(id, ctx, w, h, t, o), stats } so other lanes (cinematics, dev tools) can draw a creature.
   Nothing here touches the DOM until mount(). Animation runs only while the tab is shown, the page is visible and the canvas is on screen. */
(function (I) {
  'use strict';

  var B = I.BAL || {};
  var BN = I.BN;
  var doc = typeof document !== 'undefined' ? document : null;
  var TAU = Math.PI * 2, PI = Math.PI, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max;
  var W = 320, H = 180, FLOOR = 152;              // logical drawing box of every creature case
  var DW = 320, DH = 132;
  var REDUCED = false;                            // set by the panel: fewer particles, slower idle motion                         // logical box of the teaser doors

  /* ====================================================================
     ART TOOLKIT: brass, enamel, gears, jewels, filigree
     ==================================================================== */
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function smooth01(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function bump(x, a, b, c2, d) { return smooth01((x - a) / (b - a)) * (1 - smooth01((x - c2) / (d - c2))); }

  function fillFrom(stops, vertical) {
    return function (c, b) {
      var g = vertical ? c.createLinearGradient(0, b.y0, 0, b.y1) : c.createLinearGradient(b.x0, b.y0, b.x1, b.y1);
      for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
      return g;
    };
  }
  var BRASS = [[0, '#fff4cc'], [0.2, '#f4cf72'], [0.48, '#c8913a'], [0.72, '#7a4c15'], [1, '#d9a441']];
  var DARKB = [[0, '#d8ab55'], [0.35, '#9a6a22'], [0.7, '#4a300e'], [1, '#7a4e16']];
  var STEEL = [[0, '#ffffff'], [0.28, '#cbd5df'], [0.55, '#6f7c89'], [0.78, '#e2e9f0'], [1, '#8794a1']];
  var F = {
    brass: fillFrom(BRASS), dark: fillFrom(DARKB), steel: fillFrom(STEEL),
    brassV: fillFrom(BRASS, true), darkV: fillFrom(DARKB, true),
    ink: function () { return '#120c06'; },
    solid: function (col) { return function () { return col; }; }
  };
  /* enamel: [highlight, body, shadow] */
  var ENM = {
    teal: ['#b4f7ea', '#3fb8a6', '#0c3a34'], cobalt: ['#a6d0ff', '#2f6fd0', '#0c2660'], ember: ['#ffc2a0', '#e2593b', '#561206'],
    violet: ['#e2d4ff', '#8a6be0', '#2a1a66'], pearl: ['#ffffff', '#ebe0c8', '#8d8068'], emerald: ['#b0f5c6', '#2fa86a', '#0a3a22'],
    rose: ['#ffd0da', '#e0707f', '#561424'], navy: ['#7f9ae6', '#2a45a0', '#080e36'], amber: ['#ffe6a8', '#e8a030', '#6a3a08'],
    night: ['#6f86d6', '#25368a', '#070c2c'], cream: ['#fffaf0', '#f0e2c0', '#a8956a']
  };
  var ENF = {};
  Object.keys(ENM).forEach(function (k) {
    ENF[k] = fillFrom([[0, ENM[k][0]], [0.42, ENM[k][1]], [1, ENM[k][2]]]);
    ENF[k + 'V'] = fillFrom([[0, ENM[k][0]], [0.42, ENM[k][1]], [1, ENM[k][2]]], true);
  });
  var JEW = {
    teal: ['#d6fff6', '#3fe0c4', '#0a5a4c', '90,255,225'], amber: ['#fff0b8', '#ffb52e', '#8a3a00', '255,190,70'],
    ruby: ['#ffd2d6', '#ff4a5c', '#6a0a1c', '255,90,110'], cyan: ['#e0fbff', '#4fd8ff', '#0b4f80', '110,225,255'],
    emerald: ['#d8ffe4', '#3fe07a', '#0a5a2a', '110,255,150'], violet: ['#efe4ff', '#a98bff', '#3a1c8a', '190,160,255'],
    ember: ['#ffe0c8', '#ff7a3a', '#7a1a00', '255,130,70']
  };

  function bbox(p) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (var i = 0; i < p.length; i += 2) { if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i]; if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1]; }
    return { x0: x0, y0: y0, x1: x1, y1: y1 };
  }
  /* closed (or open) curve whose control points are the given vertices: smooth organic outlines from a few numbers */
  function smoothPath(c, p, open) {
    var n = p.length >> 1, i, j;
    if (open) {
      c.moveTo(p[0], p[1]);
      for (i = 1; i < n - 1; i++) c.quadraticCurveTo(p[2 * i], p[2 * i + 1], (p[2 * i] + p[2 * i + 2]) / 2, (p[2 * i + 1] + p[2 * i + 3]) / 2);
      c.lineTo(p[2 * n - 2], p[2 * n - 1]);
      return;
    }
    c.moveTo((p[2 * n - 2] + p[0]) / 2, (p[2 * n - 1] + p[1]) / 2);
    for (i = 0; i < n; i++) {
      j = (i + 1) % n;
      c.quadraticCurveTo(p[2 * i], p[2 * i + 1], (p[2 * i] + p[2 * j]) / 2, (p[2 * i + 1] + p[2 * j + 1]) / 2);
    }
    c.closePath();
  }
  function builder(shape) { return typeof shape === 'function' ? shape : function (c) { smoothPath(c, shape, false); }; }

  /* a machined plate: gradient fill, lit upper-left edge, shaded lower-right edge, dark outline */
  function plate(c, shape, fill, o) {
    o = o || {};
    var build = builder(shape), bb = o.bb || bbox(shape);
    c.beginPath(); build(c);
    c.fillStyle = fill(c, bb); c.fill();
    if (!o.flat) {
      c.save(); c.clip();
      var bw = o.bevel || 2.2;
      c.lineWidth = bw; c.lineJoin = 'round';
      c.strokeStyle = 'rgba(255,246,210,.62)'; c.translate(-0.7, -0.8); c.beginPath(); build(c); c.stroke();
      c.strokeStyle = 'rgba(26,12,0,.55)'; c.translate(1.4, 1.6); c.beginPath(); build(c); c.stroke();
      c.translate(-0.7, -0.8);
      if (o.gloss) {
        var gg = c.createLinearGradient(0, bb.y0, 0, bb.y0 + (bb.y1 - bb.y0) * 0.62);
        gg.addColorStop(0, 'rgba(255,255,255,' + o.gloss + ')'); gg.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = gg; c.fillRect(bb.x0 - 1, bb.y0 - 1, bb.x1 - bb.x0 + 2, bb.y1 - bb.y0 + 2);
      }
      c.restore();
    }
    c.lineWidth = o.line == null ? 0.9 : o.line; c.strokeStyle = o.stroke || '#1b1008'; c.lineJoin = 'round';
    c.beginPath(); build(c); c.stroke();
  }
  function disc(c, x, y, r, fill, o) {
    o = o || {}; o.bb = { x0: x - r, y0: y - r, x1: x + r, y1: y + r };
    plate(c, function (cc) { cc.arc(x, y, r, 0, TAU); }, fill, o);
  }
  function oval(c, x, y, rx, ry, rot, fill, o) {
    o = o || {}; var m = max(rx, ry); o.bb = { x0: x - m, y0: y - m, x1: x + m, y1: y + m };
    plate(c, function (cc) { cc.ellipse(x, y, rx, ry, rot || 0, 0, TAU); }, fill, o);
  }
  function line(c, pts, col, w, open) {
    c.beginPath(); smoothPath(c, pts, open !== false); c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
  }
  /* an engraved groove: dark cut with a light lower lip */
  function groove(c, pts, w) {
    line(c, pts, 'rgba(18,9,0,.7)', w || 1);
    c.save(); c.translate(0.5, 0.8); line(c, pts, 'rgba(255,230,160,.28)', (w || 1) * 0.7); c.restore();
  }
  function glow(c, x, y, r, rgb, a) {
    var g = c.createRadialGradient(x, y, 0, x, y, r), o = c.globalCompositeOperation;
    g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); g.addColorStop(0.4, 'rgba(' + rgb + ',' + (a * 0.35) + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
    c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.globalCompositeOperation = o;
  }
  function rivet(c, x, y, r) {
    var g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, '#fff6d0'); g.addColorStop(0.5, '#d9a441'); g.addColorStop(1, '#4a2e0c');
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = g; c.fill();
  }
  /* a cut gem in a brass bezel, optionally lit from within */
  function jewel(c, x, y, r, key, lit, o) {
    var j = JEW[key] || JEW.teal;
    if (lit > 0) glow(c, x, y, r * 4.4, j[3], lit);
    disc(c, x, y, r * 1.3, F.brass, { line: 0.7, bevel: 1.2 });
    c.beginPath(); c.arc(x, y, r * 1.04, 0, TAU); c.fillStyle = '#180c03'; c.fill();
    var g = c.createRadialGradient(x - r * 0.3, y - r * 0.36, r * 0.06, x, y, r);
    g.addColorStop(0, j[0]); g.addColorStop(0.42, j[1]); g.addColorStop(1, j[2]);
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = g; c.fill();
    if (o && o.slit) {
      c.beginPath(); c.ellipse(x + (o.lx || 0), y, r * 0.2, r * 0.82, 0, 0, TAU); c.fillStyle = 'rgba(20,6,0,.88)'; c.fill();
    }
    c.beginPath(); c.ellipse(x - r * 0.3, y - r * 0.42, r * 0.36, r * 0.2, -0.6, 0, TAU); c.fillStyle = 'rgba(255,255,255,.88)'; c.fill();
    c.beginPath(); c.arc(x + r * 0.3, y + r * 0.34, r * 0.14, 0, TAU); c.fillStyle = 'rgba(255,255,255,.4)'; c.fill();
  }
  function gear(c, x, y, r, n, rot, o) {
    o = o || {};
    var step = TAU / n, ri = r * 0.84, hole = r * (o.hole || 0.58), i, a, sp = o.spokes == null ? 5 : o.spokes;
    if (o.back !== false) { c.beginPath(); c.arc(x, y, ri, 0, TAU); c.fillStyle = 'rgba(14,8,2,.9)'; c.fill(); }
    var ring = function (cc) {
      for (var k = 0; k < n; k++) {
        var q = rot + k * step;
        cc[k ? 'lineTo' : 'moveTo'](x + cos(q - step * 0.34) * ri, y + sin(q - step * 0.34) * ri);
        cc.lineTo(x + cos(q - step * 0.17) * r, y + sin(q - step * 0.17) * r);
        cc.lineTo(x + cos(q + step * 0.17) * r, y + sin(q + step * 0.17) * r);
        cc.lineTo(x + cos(q + step * 0.34) * ri, y + sin(q + step * 0.34) * ri);
      }
      cc.closePath(); cc.moveTo(x + hole, y); cc.arc(x, y, hole, 0, TAU, true);
    };
    plate(c, ring, o.fill || F.brass, { bb: { x0: x - r, y0: y - r, x1: x + r, y1: y + r }, bevel: max(1, r * 0.07), line: 0.8 });
    c.lineCap = 'butt';
    for (i = 0; i < sp; i++) {
      a = rot + i * TAU / sp + 0.3;
      c.beginPath(); c.moveTo(x + cos(a) * r * 0.14, y + sin(a) * r * 0.14); c.lineTo(x + cos(a) * (hole + r * 0.04), y + sin(a) * (hole + r * 0.04));
      c.lineWidth = max(1.5, r * 0.16); c.strokeStyle = '#6a4010'; c.stroke();
      c.lineWidth = max(0.9, r * 0.1); c.strokeStyle = '#ecc468'; c.stroke();
    }
    disc(c, x, y, r * 0.21, F.brass, { line: 0.6, bevel: 1 });
    rivet(c, x, y, max(0.8, r * 0.07));
  }
  /* a tapered limb segment with round ends */
  function limb(c, x0, y0, x1, y1, r0, r1, fill, o) {
    var a = Math.atan2(y1 - y0, x1 - x0), nx = -sin(a), ny = cos(a);
    var build = function (cc) {
      cc.moveTo(x0 + nx * r0, y0 + ny * r0); cc.lineTo(x1 + nx * r1, y1 + ny * r1);
      cc.arc(x1, y1, r1, a + PI / 2, a - PI / 2, true);
      cc.lineTo(x0 - nx * r0, y0 - ny * r0); cc.arc(x0, y0, r0, a - PI / 2, a + PI / 2, true); cc.closePath();
    };
    var m = max(r0, r1);
    plate(c, build, fill || F.brass, { bb: { x0: min(x0, x1) - m, y0: min(y0, y1) - m, x1: max(x0, x1) + m, y1: max(y0, y1) + m }, bevel: o && o.bevel || 1.6, line: 0.8 });
  }
  function joint(c, x, y, r, rot) {
    disc(c, x, y, r, F.brass, { line: 0.8, bevel: 1.2 });
    c.beginPath(); c.moveTo(x + cos(rot) * r * 0.7, y + sin(rot) * r * 0.7); c.lineTo(x - cos(rot) * r * 0.7, y - sin(rot) * r * 0.7);
    c.lineWidth = max(0.7, r * 0.2); c.strokeStyle = 'rgba(30,14,0,.8)'; c.lineCap = 'round'; c.stroke();
  }
  /* a gold filigree curl */
  function scroll(c, x, y, s, rot, flip, col, lw) {
    c.save(); c.translate(x, y); c.rotate(rot || 0); c.scale((flip || 1) * s, s);
    c.strokeStyle = col || '#f4d27a'; c.lineWidth = (lw || 1.3) / s; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(9, -1, 17, -9, 13, -16); c.bezierCurveTo(10, -21, 3, -19, 4.5, -13.5); c.bezierCurveTo(5.5, -10.5, 9.5, -11, 9.8, -14);
    c.stroke();
    c.beginPath(); c.arc(9.8, -14.4, 1.3, 0, TAU); c.fillStyle = col || '#f4d27a'; c.fill();
    c.restore();
  }
  /* a pointed leaf: base, tip, half-width, plus control for a curved spine */
  function leafPts(bx, by, tx, ty, w, bend) {
    var dx = tx - bx, dy = ty - by, L = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / L, ny = dx / L, b = bend || 0;
    return [bx, by,
      bx + dx * 0.28 + nx * (w + b), by + dy * 0.28 + ny * (w + b),
      bx + dx * 0.68 + nx * (w * 0.8 + b * 1.4), by + dy * 0.68 + ny * (w * 0.8 + b * 1.4),
      tx + nx * b, ty + ny * b,
      bx + dx * 0.68 - nx * (w * 0.8 - b * 1.4), by + dy * 0.68 - ny * (w * 0.8 - b * 1.4),
      bx + dx * 0.28 - nx * (w - b), by + dy * 0.28 - ny * (w - b)];
  }

  /* ---- layer cache: static art is rendered once into an offscreen bitmap at the device scale and blitted every frame ---- */
  var layerCache = {}, layerKeys = [];
  function scaleOf(c) { var m = c.getTransform(); return Math.sqrt(m.a * m.a + m.b * m.b); }
  function layer(c, key, x, y, w, h, fn, k) {
    k = k || scaleOf(c);
    if (!(k > 0)) return;
    var ck = key + '|' + Math.round(k * 20), cv = layerCache[ck];
    if (!cv) {
      cv = doc.createElement('canvas');
      cv.width = Math.max(1, Math.ceil(w * k)); cv.height = Math.max(1, Math.ceil(h * k));
      var cc = cv.getContext('2d');
      cc.setTransform(k, 0, 0, k, -x * k, -y * k);
      fn(cc);
      cv._k = k;
      layerCache[ck] = cv; layerKeys.push(ck);
      if (layerKeys.length > 150) delete layerCache[layerKeys.shift()];
    }
    c.drawImage(cv, x, y, cv.width / cv._k, cv.height / cv._k);
  }
  function dropLayers() { layerCache = {}; layerKeys = []; }

  /* ====================================================================
     DISPLAY CASE BACKDROP
     ==================================================================== */
  function rnd(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  function motes(c, t, n, rgb, w, h, up) {
    var i, x, y, a, sp;
    if (REDUCED) n = Math.ceil(n * 0.25);
    for (i = 0; i < n; i++) {
      sp = 3 + rnd(i + 3) * 7;
      y = (h - ((t * sp + rnd(i + 11) * h) % h));
      if (!up) y = h - y;
      x = (rnd(i) * w + sin(t * 0.35 + i * 1.7) * 9 + w) % w;
      a = (0.25 + 0.75 * (0.5 + 0.5 * sin(t * (0.8 + rnd(i + 5)) + i))) * smooth01(min(y, h - y) / 24);
      c.fillStyle = 'rgba(' + rgb + ',' + (a * 0.55).toFixed(3) + ')';
      c.beginPath(); c.arc(x, y, 0.5 + rnd(i + 7) * 1.1, 0, TAU); c.fill();
    }
  }

  function backdrop(c, t, o) {
    o = o || {};
    var k0 = scaleOf(c);
    layer(c, 'bg|' + (o.plinth === false ? 0 : 1) + '|' + (o.tint || '') + '|' + (o.cx || 160) + '|' + (o.shadow || 96) + '|' + (o.top || ''), 0, 0, W, H, function (c2) {
      var g = c2.createLinearGradient(0, 0, 0, H), i, fx;
      g.addColorStop(0, o.top || '#1a130b'); g.addColorStop(1, o.bottom || '#070503');
      c2.fillStyle = g; c2.fillRect(0, 0, W, H);
      /* velvet drape: soft vertical folds */
      for (i = 0; i < 9; i++) {
        fx = i * 40 - 8;
        var fg = c2.createLinearGradient(fx, 0, fx + 40, 0);
        fg.addColorStop(0, 'rgba(0,0,0,.20)'); fg.addColorStop(0.5, 'rgba(255,214,150,.05)'); fg.addColorStop(1, 'rgba(0,0,0,.20)');
        c2.fillStyle = fg; c2.fillRect(fx, 0, 40, H);
      }
      if (o.tint) {
        var tg = c2.createRadialGradient(W / 2, 84, 4, W / 2, 84, 150);
        tg.addColorStop(0, 'rgba(' + o.tint + ',.15)'); tg.addColorStop(1, 'rgba(' + o.tint + ',0)');
        c2.fillStyle = tg; c2.fillRect(0, 0, W, H);
      }
      if (o.plinth !== false) {
        /* floor shadow */
        c2.save(); c2.translate(o.cx || 160, FLOOR + 1); c2.scale(1, 0.085);
        var sg = c2.createRadialGradient(0, 0, 4, 0, 0, o.shadow || 96);
        sg.addColorStop(0, 'rgba(0,0,0,.7)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
        c2.fillStyle = sg; c2.beginPath(); c2.arc(0, 0, o.shadow || 96, 0, TAU); c2.fill(); c2.restore();
        /* the dais: a brass tread over a dark wooden plinth */
        var wg = c2.createLinearGradient(0, FLOOR + 7, 0, H);
        wg.addColorStop(0, '#3a2814'); wg.addColorStop(1, '#120b05');
        c2.fillStyle = wg; c2.fillRect(0, FLOOR + 7, W, H - FLOOR - 7);
        c2.fillStyle = 'rgba(255,214,140,.10)'; c2.fillRect(0, FLOOR + 8, W, 1);
        groove(c2, [10, FLOOR + 17, W - 10, FLOOR + 17], 1);
        plate(c2, [-8, FLOOR + 0.5, W * 0.5, FLOOR - 0.5, W + 8, FLOOR + 0.5, W + 8, FLOOR + 8, W * 0.5, FLOOR + 9, -8, FLOOR + 8], F.brassV, { bb: { x0: 0, y0: FLOOR, x1: W, y1: FLOOR + 9 }, line: 0.8, bevel: 1.6 });
        for (i = 0; i < 7; i++) rivet(c2, 22 + i * 46, FLOOR + 4.6, 1.5);
      }
    }, k0);
    /* the lamp above the case breathes a little */
    var pul = 0.94 + 0.06 * sin(t * 0.9);
    var cone = c.createRadialGradient(W / 2, -24, 8, W / 2, 70, 190);
    cone.addColorStop(0, 'rgba(255,220,150,' + (0.36 * pul).toFixed(3) + ')'); cone.addColorStop(0.45, 'rgba(255,190,110,' + (0.13 * pul).toFixed(3) + ')'); cone.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = cone; c.fillRect(0, 0, W, H);
    if (o.motes !== false) motes(c, t, 16, '255,222,160', W, FLOOR, true);
  }

  /* ====================================================================
     THE SIX CREATURES. Each draws only the animal, in the 320x180 box, facing as drawn.
     draw(c, t, st): t in seconds, st = { poke: 0..1, lit: 0..1 (how awake the eyes are) }
     ==================================================================== */
  var ART = {};

  function ocellus(c, x, y, r, a, b, lit) {
    disc(c, x, y, r, F.brass, { line: 0.7, bevel: 1.4 });
    disc(c, x, y, r * 0.8, ENF[a], { line: 0.5, flat: true });
    disc(c, x, y, r * 0.55, ENF[b], { line: 0.5, flat: true });
    jewel(c, x, y, r * 0.28, lit || 'amber', 0);
  }
  function veinsFrom(c, rx, ry, targets, lift, col, w) {
    var i;
    for (i = 0; i < targets.length; i += 2) {
      var tx = targets[i], ty = targets[i + 1], mx = (rx + tx) / 2, my = (ry + ty) / 2, dx = tx - rx, dy = ty - ry;
      c.beginPath(); c.moveTo(rx, ry); c.quadraticCurveTo(mx - dy * lift, my + dx * lift, tx, ty);
      c.lineWidth = (w || 1.2) + 1; c.strokeStyle = 'rgba(20,10,0,.45)'; c.lineCap = 'round'; c.stroke();
      c.lineWidth = w || 1.2; c.strokeStyle = col || '#e8bd5c'; c.stroke();
    }
  }
  function bez(p0, p1, p2, p3, u) {
    var v = 1 - u;
    return [v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0],
      v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1]];
  }

  /* ---------------- MOTH ---------------- */
  var M_FORE = [166, 76, 184, 56, 212, 40, 244, 34, 264, 44, 262, 66, 246, 86, 218, 102, 188, 106, 168, 96];
  var M_HIND = [166, 94, 192, 92, 220, 100, 242, 118, 238, 140, 216, 150, 192, 140, 174, 120];

  function mothWing(c, pts, root, stops, veinT, arcs, spots, ocel, lit) {
    plate(c, pts, F.brass, { gloss: 0.22, bevel: 2.6, line: 1 });
    c.save();
    c.translate(root[0], root[1]); c.scale(0.9, 0.88); c.translate(-root[0], -root[1]);
    c.beginPath(); smoothPath(c, pts);
    var bb = bbox(pts), g = c.createLinearGradient(bb.x0, bb.y0, bb.x1, bb.y1), i;
    for (i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    c.fillStyle = g; c.fill(); c.save(); c.clip();
    veinsFrom(c, root[0] + 4, root[1], veinT, 0.12, '#e8bd5c', 1.1);
    for (i = 0; i < arcs.length; i++) {
      c.beginPath(); c.arc(root[0] + 2, root[1], arcs[i], -1.3, 0.9); c.lineWidth = 1; c.strokeStyle = 'rgba(244,210,122,.38)'; c.stroke();
    }
    c.restore();
    c.lineWidth = 1.2; c.strokeStyle = 'rgba(20,10,0,.55)'; c.beginPath(); smoothPath(c, pts); c.stroke();
    var gl = c.createLinearGradient(0, bb.y0, 0, bb.y1); gl.addColorStop(0, 'rgba(255,255,255,.30)'); gl.addColorStop(0.5, 'rgba(255,255,255,0)');
    c.beginPath(); smoothPath(c, pts); c.fillStyle = gl; c.fill();
    c.restore();
    for (i = 0; i < spots.length; i += 3) {
      c.beginPath(); c.arc(spots[i], spots[i + 1], spots[i + 2], 0, TAU); c.fillStyle = (i / 3) % 2 ? '#7fe3d2' : '#f4d27a'; c.fill();
      c.lineWidth = 0.6; c.strokeStyle = 'rgba(20,10,0,.7)'; c.stroke();
    }
    ocellus(c, ocel[0], ocel[1], ocel[2], ocel[3], ocel[4], lit);
  }

  ART.moth = {
    eyes: [[153.5, 59], [166.5, 59]],
    draw: function (c, t, st) {
      var poke = st.poke || 0, lit = st.lit == null ? 1 : st.lit;
      var f = 0.9 + 0.1 * cos(t * (2.2 + poke * 12));
      var sd, i, u, k0 = scaleOf(c);
      /* pin and plinth collar */
      c.beginPath(); c.moveTo(160, 138); c.lineTo(160, FLOOR); c.lineWidth = 1.6; c.strokeStyle = F.steel(c, { x0: 158, y0: 138, x1: 162, y1: 152 }); c.stroke();
      disc(c, 160, FLOOR - 1.5, 4.6, F.brass, { line: 0.7 });
      /* wings: each is rendered once and flexed by the transform */
      for (sd = -1; sd <= 1; sd += 2) {
        c.save(); c.translate(160, 94); c.scale(sd * f, 1 + (1 - f) * 0.3); c.translate(-160, -94);
        layer(c, 'moth.hind', 160, 86, 92, 68, function (cc) {
          mothWing(cc, M_HIND, [168, 96], [[0, '#7fe3d2'], [0.4, '#3a8fc8'], [0.8, '#4a3aa8'], [1, '#8a6be0']],
            [196, 104, 218, 112, 232, 126, 224, 142, 204, 144, 186, 134], [26, 44, 60], [212, 112, 1.8, 228, 130, 1.8, 206, 142, 1.6, 190, 133, 1.6], [220, 126, 8.5, 'teal', 'cobalt'], 'teal');
        }, k0);
        c.restore();
      }
      for (sd = -1; sd <= 1; sd += 2) {
        c.save(); c.translate(160, 80); c.scale(sd * f, 1 + (1 - f) * 0.25); c.translate(-160, -80);
        layer(c, 'moth.fore', 160, 28, 114, 86, function (cc) {
          mothWing(cc, M_FORE, [168, 82], [[0, '#e6dcff'], [0.3, '#9a7ae8'], [0.62, '#4a56c8'], [1, '#2fa8a0']],
            [190, 44, 214, 38, 240, 38, 256, 50, 258, 66, 248, 84, 226, 98, 198, 102], [30, 52, 74, 96],
            [196, 50, 2, 222, 38, 2, 250, 40, 2, 262, 56, 2, 252, 80, 2, 226, 98, 2, 196, 102, 2], [238, 62, 11, 'cobalt', 'ember'], 'amber');
          scroll(cc, 176, 90, 0.5, -1.1, 1, 'rgba(244,210,122,.8)', 1);
        }, k0);
        c.restore();
      }
      /* abdomen */
      for (i = 6; i >= 0; i--) {
        var yy = 98 + i * 6.3, rx = 9.6 - i * 0.95;
        oval(c, 160, yy, rx, 4.4, 0, i % 2 ? ENF.teal : F.brass, { line: 0.7, bevel: 1.2, gloss: 0.2 });
      }
      /* thorax with its small engine */
      oval(c, 160, 82, 12.5, 16, 0, F.brass, { gloss: 0.3, bevel: 2 });
      for (i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(160 + i * 3.2, 70 + abs(i)); c.lineTo(160 + i * 3.9, 94 - abs(i)); c.lineWidth = 0.6; c.strokeStyle = 'rgba(80,46,8,.55)'; c.stroke(); }
      disc(c, 160, 82, 8, ENF.night, { line: 0.7, bevel: 1.4 });
      gear(c, 160, 82, 6.6, 10, t * 0.9, { spokes: 4 });
      /* head, eyes, antennae, coiled tongue */
      for (sd = -1; sd <= 1; sd += 2) {
        var p0 = [160 + sd * 3.5, 53], p1 = [160 + sd * 14, 34 + sin(t * 1.6 + sd) * 1.5], p2 = [160 + sd * 28, 24], p3 = [160 + sd * 42, 34 + sin(t * 1.3) * 2];
        c.beginPath(); c.moveTo(p0[0], p0[1]); c.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]);
        c.lineWidth = 2.6; c.strokeStyle = '#2a1808'; c.lineCap = 'round'; c.stroke(); c.lineWidth = 1.5; c.strokeStyle = '#e8bd5c'; c.stroke();
        for (i = 1; i < 10; i++) {
          u = i / 10; var q = bez(p0, p1, p2, p3, u), q2 = bez(p0, p1, p2, p3, u + 0.04), nx = -(q2[1] - q[1]), ny = q2[0] - q[0], nl = Math.sqrt(nx * nx + ny * ny) || 1, ln = 5.5 * (1 - u * 0.5);
          c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(q[0] + nx / nl * ln, q[1] + ny / nl * ln); c.lineWidth = 0.9; c.strokeStyle = '#d9a441'; c.stroke();
        }
        c.beginPath(); c.arc(p3[0], p3[1], 2, 0, TAU); c.fillStyle = '#7fe3d2'; c.fill();
      }
      disc(c, 160, 61, 9.6, F.brass, { gloss: 0.3, bevel: 1.8 });
      c.beginPath(); c.arc(160, 69, 3.3, 0.2, PI * 3.4); c.lineWidth = 1; c.strokeStyle = '#9a6a22'; c.stroke();
      jewel(c, 153.6, 59.6, 3.5, 'teal', 0.5 * lit);
      jewel(c, 166.4, 59.6, 3.5, 'teal', 0.5 * lit);
      scroll(c, 160, 52, 0.38, -PI / 2, 1, '#f4d27a', 1);
    }
  };

  /* ---------------- BEETLE (profile, facing left; the elytra lift to show the wing) ---------------- */
  var E_SHELL = [166, 94, 174, 80, 198, 68, 230, 66, 256, 76, 270, 94, 268, 114, 254, 126, 218, 130, 184, 126, 168, 112];
  var E_PIV = [168, 98];

  function beetleLeg(c, hx, hy, kx, ky, fx, fy, far, t, ph) {
    var fill = far ? F.dark : F.brass;
    limb(c, hx, hy, kx, ky, 6.2, 4.8, fill, { bevel: 1.4 });
    limb(c, kx, ky, fx, fy - 2, 4.8, 2.6, far ? F.dark : F.brass, { bevel: 1.2 });
    c.beginPath(); c.moveTo(fx, fy - 2); c.quadraticCurveTo(fx + (fx < kx ? -4 : 4), fy + 1, fx + (fx < kx ? -7 : 7), fy - 1.5);
    c.lineWidth = 1.7; c.strokeStyle = '#2a1808'; c.lineCap = 'round'; c.stroke();
    /* spurs on the tibia */
    var mx = (kx + fx) / 2, my = (ky + fy) / 2;
    c.beginPath(); c.moveTo(mx, my); c.lineTo(mx + (fx < kx ? -3.4 : 3.4), my - 2); c.lineWidth = 1; c.strokeStyle = far ? '#6a4310' : '#f4d27a'; c.stroke();
    joint(c, kx, ky, 3.6, ph + t * 0.4);
    if (!far && ph !== 0.7) gear(c, hx, hy, 6.4, 9, t * 0.9 + ph, { spokes: 4, hole: 0.5 });
  }

  ART.beetle = {
    eyes: [[102.5, 100]],
    draw: function (c, t, st) {
      var poke = st.poke || 0, lit = st.lit == null ? 1 : st.lit, i, k0 = scaleOf(c);
      var ph = ((t % 8.5) / 8.5);
      var open = max(bump(ph, 0.5, 0.6, 0.82, 0.94), smooth01(poke * 1.4));
      var th = open * 0.5;
      var sw = sin(t * 1.3) * 1.6;
      /* far legs, in shadow */
      beetleLeg(c, 136, 116, 120 + sw, 130, 112, 150, true, t, 0.4);
      beetleLeg(c, 170, 122, 176 - sw, 138, 182, 151, true, t, 1.1);
      beetleLeg(c, 204, 120, 232 + sw, 130, 248, 149, true, t, 2);
      /* abdomen underside */
      layer(c, 'beetle.under', 160, 106, 112, 34, function (cc) {
        plate(cc, [168, 110, 200, 116, 238, 118, 264, 112, 258, 128, 218, 136, 182, 130], F.darkV, { bevel: 1.6 });
        for (var q = 0; q < 4; q++) groove(cc, [190 + q * 17, 118 + (q % 2), 188 + q * 17, 131], 1);
      }, k0);
      /* hind wing, unfolding from under the shell */
      c.save(); c.translate(176, 100); c.rotate(-0.12 - open * 1.12);
      layer(c, 'beetle.wing', -2, -26, 118, 50, function (cc) {
        var wp = leafPts(0, 0, 112, 4, 19, -4);
        plate(cc, wp, function (c3) { var g = c3.createLinearGradient(0, -18, 112, 16); g.addColorStop(0, 'rgba(255,226,170,.92)'); g.addColorStop(0.5, 'rgba(210,150,230,.82)'); g.addColorStop(1, 'rgba(110,200,225,.78)'); return g; }, { bb: { x0: 0, y0: -20, x1: 112, y1: 18 }, flat: true, line: 0.9, stroke: '#8a5a1c' });
        cc.save(); cc.beginPath(); smoothPath(cc, wp); cc.clip();
        veinsFrom(cc, 4, 0, [106, -10, 110, -2, 106, 8, 96, 14, 72, 15, 44, 14], 0.04, 'rgba(120,70,20,.85)', 0.9);
        cc.restore();
      }, k0);
      c.restore();
      /* elytra: the domed shell, hinged at the front */
      c.save(); c.translate(E_PIV[0], E_PIV[1]); c.rotate(-th); c.translate(-E_PIV[0], -E_PIV[1]);
      layer(c, 'beetle.shell', 158, 60, 122, 76, function (cc) {
        plate(cc, E_SHELL, function (c3, b2) {
          var g = c3.createLinearGradient(b2.x0 + 10, b2.y0, b2.x1 - 20, b2.y1);
          g.addColorStop(0, '#d2ffe2'); g.addColorStop(0.2, '#35b878'); g.addColorStop(0.55, '#1f64c0'); g.addColorStop(0.85, '#40228f'); g.addColorStop(1, '#1a0f4a');
          return g;
        }, { gloss: 0.3, bevel: 2.8, line: 1.1 });
        cc.save(); cc.beginPath(); smoothPath(cc, E_SHELL); cc.clip();
        for (var q = 0; q < 6; q++) {
          cc.beginPath(); cc.moveTo(172 + q * 2, 100 + q * 5); cc.quadraticCurveTo(210 + q * 4, 56 + q * 8, 274, 108 - q * 1.2);
          cc.lineWidth = 1.1; cc.strokeStyle = 'rgba(6,16,40,.6)'; cc.stroke();
          cc.translate(0.6, 0.9); cc.strokeStyle = 'rgba(190,255,230,.22)'; cc.stroke(); cc.translate(-0.6, -0.9);
        }
        cc.beginPath(); cc.ellipse(212, 80, 34, 8, -0.22, 0, TAU); cc.fillStyle = 'rgba(255,255,255,.26)'; cc.fill();
        cc.restore();
        cc.beginPath(); cc.moveTo(168, 112); cc.quadraticCurveTo(190, 128, 220, 130); cc.quadraticCurveTo(250, 130, 268, 114);
        cc.lineWidth = 3.2; cc.strokeStyle = '#2a1808'; cc.stroke(); cc.lineWidth = 2; cc.strokeStyle = '#e8bd5c'; cc.stroke();
        disc(cc, 226, 100, 13, F.brass, { bevel: 1.8 });
        cc.beginPath(); cc.arc(226, 100, 10, 0, TAU); cc.fillStyle = '#0b0703'; cc.fill();
        for (q = 0; q < 6; q++) rivet(cc, 226 + cos(q * TAU / 6) * 13, 100 + sin(q * TAU / 6) * 13, 1);
        scroll(cc, 196, 112, 0.5, -0.5, 1, 'rgba(244,210,122,.9)', 1.1);
        for (q = 0; q < 4; q++) rivet(cc, 176 + q * 3, 86 + q * 5.5, 1.3);
      }, k0);
      gear(c, 226, 100, 9, 11, -t * 0.7, { back: false, spokes: 4, hole: 0.5 });
      c.beginPath(); c.arc(226, 100, 10, 3.6, 5); c.lineWidth = 1.4; c.strokeStyle = 'rgba(255,255,255,.55)'; c.stroke();
      c.restore();
      /* thorax shield, head, horns, antenna */
      layer(c, 'beetle.front', 68, 44, 112, 84, function (cc) {
        plate(cc, [108, 106, 112, 90, 134, 78, 160, 80, 174, 94, 172, 108, 150, 116, 124, 116], ENF.tealV, { gloss: 0.34, bevel: 2.4, line: 1 });
        cc.beginPath(); cc.moveTo(114, 104); cc.quadraticCurveTo(140, 84, 170, 98); cc.lineWidth = 1.6; cc.strokeStyle = '#e8bd5c'; cc.stroke();
        groove(cc, [124, 112, 150, 108, 168, 104], 1);
        plate(cc, leafPts(136, 84, 126, 62, 5, 2), F.brass, { bevel: 1, line: 0.8 });
        plate(cc, [86, 108, 88, 96, 100, 90, 114, 96, 118, 110, 108, 122, 92, 120], F.brass, { gloss: 0.3, bevel: 2 });
        plate(cc, [112, 96, 100, 90, 90, 80, 84, 66, 86, 50, 92, 56, 96, 70, 104, 82, 114, 90], F.brass, { gloss: 0.3, bevel: 1.8 });
        groove(cc, [102, 86, 94, 76, 91, 62], 1);
        cc.lineJoin = 'round'; cc.lineCap = 'round';
        cc.beginPath(); cc.moveTo(90, 112); cc.quadraticCurveTo(76, 112, 74, 124); cc.lineTo(80, 121); cc.quadraticCurveTo(84, 116, 94, 118);
        cc.fillStyle = '#d9a441'; cc.fill(); cc.lineWidth = 1; cc.strokeStyle = '#1b1008'; cc.stroke();
        cc.beginPath(); cc.moveTo(100, 92); cc.quadraticCurveTo(92, 78, 100, 70); cc.lineWidth = 2.2; cc.strokeStyle = '#2a1808'; cc.stroke(); cc.lineWidth = 1.2; cc.strokeStyle = '#e8bd5c'; cc.stroke();
        for (var q = 0; q < 4; q++) {
          cc.save(); cc.translate(100, 70); cc.rotate(-0.9 + q * 0.5);
          plate(cc, leafPts(0, 0, 0, -11 + q * 0.5, 2.4, 0), ENF.violet, { bevel: 0.8, line: 0.6 });
          cc.restore();
        }
      }, k0);
      gear(c, 144, 98, 7, 9, t * 1.1, { spokes: 4, hole: 0.5 });
      jewel(c, 103, 100.5, 3.4, 'emerald', 0.6 * lit);
      /* near legs */
      beetleLeg(c, 124, 118, 104 - sw, 131, 92, 151, false, t, 0);
      beetleLeg(c, 158, 124, 158 + sw, 140, 154, 152, false, t, 0.7);
      beetleLeg(c, 194, 122, 220 - sw, 133, 236, 151, false, t, 1.5);
    }
  };

  /* ---------------- OWL (front, on a perch; blinks and turns its face) ---------------- */
  var TEAL_BODY = fillFrom([[0, '#3aa898'], [0.5, '#1b5f56'], [1, '#0a2c28']], true);
  function scallop(c, x, y, w, h, fill) {
    plate(c, function (cc) {
      cc.moveTo(x - w, y - h * 0.5); cc.lineTo(x + w, y - h * 0.5); cc.lineTo(x + w, y + h * 0.1);
      cc.quadraticCurveTo(x + w * 0.7, y + h, x, y + h * 1.1); cc.quadraticCurveTo(x - w * 0.7, y + h, x - w, y + h * 0.1); cc.closePath();
    }, fill, { bb: { x0: x - w, y0: y - h * 0.5, x1: x + w, y1: y + h * 1.1 }, bevel: 1.1, line: 0.6, gloss: 0.18 });
    groove(c, [x, y - h * 0.3, x, y + h * 0.65], 0.7);
  }

  ART.owl = {
    eyes: [[143, 52], [177, 52]],
    still: 0.5,
    draw: function (c, t, st) {
      var poke = st.poke || 0, lit = st.lit == null ? 1 : st.lit, i, r, x, sd;
      var g = clamp(sin(t * 0.42) * 1.8, -1, 1) * (1 - clamp(poke * 1.6, 0, 1));
      var bp = t % 4.9, bl = bp < 0.2 ? sin(bp / 0.2 * PI) : 0;
      bl = max(bl, poke > 0 ? abs(sin(t * 10)) * clamp(poke * 1.6, 0, 1) : 0);
      /* the perch stands on two posts, above the plinth */
      for (sd = -1; sd <= 1; sd += 2) {
        plate(c, [160 + sd * 74, 138, 160 + sd * 66, 138, 160 + sd * 66, FLOOR, 160 + sd * 74, FLOOR], F.brass, { bevel: 1.2 });
        disc(c, 160 + sd * 70, FLOOR - 1, 7, F.brass, { bevel: 1.4 });
      }
      c.save(); c.translate(160, 142); c.scale(0.9, 0.9); c.translate(-160, -152);
      var k0 = scaleOf(c);
      /* everything that never moves is rendered once */
      layer(c, 'owl.main', 66, 0, 188, 162, function (cc) {
        var r2_, i2, x2, sd2;
        plate(cc, [76, 146, 160, 144.5, 244, 146, 244, 153, 160, 154.5, 76, 153], F.brassV, { bb: { x0: 76, y0: 144, x1: 244, y1: 155 }, bevel: 1.6 });
        disc(cc, 78, 149.5, 6.5, F.brass, { bevel: 1.4 }); disc(cc, 242, 149.5, 6.5, F.brass, { bevel: 1.4 });
        rivet(cc, 78, 149.5, 1.6); rivet(cc, 242, 149.5, 1.6);
        for (sd2 = -1; sd2 <= 1; sd2 += 2) for (i2 = -1; i2 <= 1; i2++) {
          var tx = 160 + sd2 * 26 + i2 * 7.5, ty = 143;
          limb(cc, 160 + sd2 * 24, 136, tx, ty + 3, 3.4, 2.6, F.brass, { bevel: 1 });
          cc.beginPath(); cc.moveTo(tx, ty + 4); cc.quadraticCurveTo(tx + i2 * 2.4, ty + 11, tx + i2 * 1.4, ty + 12.5); cc.lineWidth = 1.8; cc.strokeStyle = '#2a1808'; cc.lineCap = 'round'; cc.stroke();
          cc.lineWidth = 1; cc.strokeStyle = '#f4d27a'; cc.stroke();
        }
        oval(cc, 160, 106, 45, 47, 0, TEAL_BODY, { bevel: 2.6, line: 1.2 });
        cc.save(); cc.beginPath(); cc.ellipse(160, 106, 44, 46, 0, 0, TAU); cc.clip();
        for (r2_ = 0; r2_ < 9; r2_++) for (i2 = -6; i2 <= 6; i2++) {
          x2 = 160 + i2 * 12 + (r2_ % 2) * 6; if (abs(x2 - 160) > 54) continue;
          scallop(cc, x2, 64 + r2_ * 10, 6.4, 8, abs(x2 - 160) < 21 ? ENF.cream : ((r2_ + i2) % 2 ? F.brass : ENF.tealV));
        }
        var vg = cc.createRadialGradient(160, 100, 20, 160, 100, 62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,10,10,.55)');
        cc.fillStyle = vg; cc.fillRect(100, 56, 120, 100);
        cc.restore();
        disc(cc, 160, 108, 14.5, F.brass, { bevel: 2 });
        cc.beginPath(); cc.arc(160, 108, 11.5, 0, TAU); cc.fillStyle = '#0a0703'; cc.fill();
        for (i2 = 0; i2 < 8; i2++) rivet(cc, 160 + cos(i2 * TAU / 8) * 14.5, 108 + sin(i2 * TAU / 8) * 14.5, 1);
        for (sd2 = -1; sd2 <= 1; sd2 += 2) {
          for (i2 = 0; i2 < 4; i2++) {
            var bx = 160 + sd2 * (38 - i2 * 1.8), by = 74 + i2 * 3;
            plate(cc, leafPts(bx, by, 160 + sd2 * (50 - i2 * 5), 146 - i2 * 2, 11.5 - i2 * 0.6, sd2 * 3), i2 % 2 ? ENF.tealV : TEAL_BODY, { bevel: 1.6, line: 0.9, gloss: 0.2 });
            cc.beginPath(); cc.moveTo(bx + sd2 * 1, by + 8); cc.lineTo(160 + sd2 * (50 - i2 * 5), 140 - i2 * 2); cc.lineWidth = 0.8; cc.strokeStyle = '#e8bd5c'; cc.stroke();
          }
          cc.beginPath(); cc.moveTo(160 + sd2 * 38, 74); cc.quadraticCurveTo(160 + sd2 * 50, 100, 160 + sd2 * 48, 142);
          cc.lineWidth = 2; cc.strokeStyle = '#2a1808'; cc.stroke(); cc.lineWidth = 1.1; cc.strokeStyle = '#f4d27a'; cc.stroke();
        }
        for (sd2 = -1; sd2 <= 1; sd2 += 2) {
          plate(cc, leafPts(160 + sd2 * 34, 34, 160 + sd2 * 46, 4, 8, sd2 * -1.5), TEAL_BODY, { bevel: 1.6, gloss: 0.2 });
          plate(cc, leafPts(160 + sd2 * 35, 33, 160 + sd2 * 44, 10, 3.6, sd2 * -1), F.brass, { bevel: 1, line: 0.6 });
        }
        oval(cc, 160, 52, 48, 34, 0, TEAL_BODY, { bevel: 2.6, line: 1.2, gloss: 0.15 });
        cc.save(); cc.beginPath(); cc.ellipse(160, 52, 47, 33, 0, 0, TAU); cc.clip();
        for (r2_ = 0; r2_ < 3; r2_++) for (i2 = -5; i2 <= 5; i2++) {
          x2 = 160 + i2 * 11 + (r2_ % 2) * 5.5;
          scallop(cc, x2, 24 + r2_ * 7, 5.4, 6, (r2_ + i2) % 2 ? ENF.tealV : F.brass);
        }
        cc.restore();
      }, k0);
      /* the engine behind the breastplate window */
      glow(c, 160, 108, 14, '255,190,90', 0.25 * lit + 0.12);
      gear(c, 160, 108, 10.4, 12, t * 0.8, { back: false, spokes: 5, hole: 0.52 });
      gear(c, 168, 115, 4.6, 8, -t * 1.7 + 0.2, { back: false, spokes: 3, hole: 0.45 });
      c.beginPath(); c.arc(160, 108, 11.5, 3.5, 5.1); c.lineWidth = 1.4; c.strokeStyle = 'rgba(255,255,255,.5)'; c.stroke();
      /* the face: each layer slides a different distance, so the head seems to turn */
      for (sd = -1; sd <= 1; sd += 2) {
        var dx = 160 + sd * 20 + g * 9, dy = 54;
        c.save(); c.translate(dx, dy);
        layer(c, 'owl.disc', -24, -24, 48, 48, function (cc) {
          disc(cc, 0, 0, 22.5, F.brass, { bevel: 2.2, line: 1 });
          disc(cc, 0, 0, 19.4, ENF.cream, { bevel: 1.6, line: 0.7 });
          for (var q = 0; q < 28; q++) {
            var aa = q * TAU / 28;
            cc.beginPath(); cc.moveTo(cos(aa) * 12.5, sin(aa) * 12.5); cc.lineTo(cos(aa) * 19, sin(aa) * 19);
            cc.lineWidth = 0.6; cc.strokeStyle = 'rgba(120,90,40,.5)'; cc.stroke();
          }
          cc.beginPath(); cc.arc(0, 0, 16.8, 0, TAU); cc.lineWidth = 1; cc.strokeStyle = 'rgba(138,90,28,.75)'; cc.stroke();
        }, k0);
        c.restore();
        var ex = dx + g * 2.5, ey = dy;
        jewel(c, ex, ey, 10, 'amber', 0.55 * lit);
        c.beginPath(); c.arc(ex + g * 1.6, ey + 0.4, 4.8, 0, TAU); c.fillStyle = 'rgba(30,8,0,.92)'; c.fill();
        c.beginPath(); c.arc(ex + g * 1.6 - 1.6, ey - 1.8, 1.6, 0, TAU); c.fillStyle = 'rgba(255,255,255,.9)'; c.fill();
        if (bl > 0.01) {
          c.save(); c.beginPath(); c.arc(ex, ey, 13.2, 0, TAU); c.clip();
          var ly = ey - 13.5 + bl * 27;
          var lg2 = c.createLinearGradient(0, ey - 14, 0, ly); lg2.addColorStop(0, '#fff0b8'); lg2.addColorStop(0.7, '#c8913a'); lg2.addColorStop(1, '#8a5a1c');
          c.fillStyle = lg2; c.fillRect(ex - 15, ey - 15, 30, ly - ey + 15);
          c.beginPath(); c.moveTo(ex - 14, ly); c.quadraticCurveTo(ex, ly + 3.5, ex + 14, ly); c.lineWidth = 1.4; c.strokeStyle = '#2a1808'; c.stroke();
          c.restore();
        }
        /* brow plate */
        c.beginPath(); c.arc(dx, dy, 24.5, PI * 1.12, PI * 1.88); c.lineWidth = 3; c.strokeStyle = '#2a1808'; c.stroke(); c.lineWidth = 1.7; c.strokeStyle = '#e8bd5c'; c.stroke();
      }
      var bx2 = 160 + g * 13;
      plate(c, [bx2 - 6, 58, bx2 + 6, 58, bx2 + 4.5, 69, bx2, 79, bx2 - 4.5, 69], F.brass, { bevel: 1.6, gloss: 0.4, line: 1 });
      groove(c, [bx2, 60, bx2, 73], 0.8);
      jewel(c, 160 + g * 8, 31, 3.2, 'teal', 0.35 * lit);
      c.restore();
    }
  };

  /* ---------------- FOX (profile, facing right; the tail sweeps) ---------------- */
  ART.fox = {
    eyes: [[240, 72]],
    draw: function (c, t, st) {
      var poke = st.poke || 0, lit = st.lit == null ? 1 : st.lit, i, k0 = scaleOf(c);
      var sway = sin(t * 1.5) * 0.14 + sin(t * 0.7) * 0.05, flick = poke * sin(t * 11) * 0.22;
      var earT = bump((t % 6.3) / 6.3, 0.62, 0.64, 0.68, 0.7) * sin(t * 40) * 0.18 + poke * sin(t * 14) * 0.12;
      var ember = ENF.emberV, dk = F.dark;
      /* far legs */
      layer(c, 'fox.far', 90, 100, 112, 56, function (cc) {
        limb(cc, 108, 114, 122, 130, 9, 5.5, dk, { bevel: 1.2 }); limb(cc, 122, 130, 100, 142, 5.5, 3.8, dk, { bevel: 1 }); limb(cc, 100, 142, 104, 150, 3.8, 3, dk, { bevel: 1 });
        oval(cc, 108, 151.5, 7, 3.2, 0, dk, { bevel: 1 });
        limb(cc, 180, 112, 178, 130, 6.4, 4.4, dk, { bevel: 1.2 }); limb(cc, 178, 130, 184, 149, 4.4, 3.2, dk, { bevel: 1 });
        oval(cc, 189, 151.5, 7, 3.2, 0, dk, { bevel: 1 });
      }, k0);
      /* tail: a chain of enamelled segments, tip first so the base overlaps */
      var N = 9, len = 10.6, a0 = PI + 0.52, px = 98, py = 108, pts = [], ang, k;
      for (k = 0; k < N; k++) {
        ang = a0 + k * 0.075 + sin(t * 1.55 - k * 0.5) * 0.13 * (0.25 + k / N) + sway * (k / N) + flick * (k / N);
        pts.push([px, py, ang, 6.5 + 15 * sin(PI * (k + 0.6) / (N + 0.9))]);
        px += cos(ang) * len; py += sin(ang) * len;
      }
      for (k = N - 1; k >= 0; k--) {
        var q = pts[k];
        oval(c, q[0] + cos(q[2]) * len * 0.5, q[1] + sin(q[2]) * len * 0.5, len * 0.82, q[3], q[2], k >= N - 3 ? ENF.cream : ENF.ember, { bevel: 1.6, line: 0.9, gloss: 0.22 });
        if (k < N - 3 && k % 2 === 0) {
          c.beginPath(); c.arc(q[0], q[1], q[3] * 0.95, q[2] - PI / 2 + 0.2, q[2] + PI / 2 - 0.2); c.lineWidth = 1.2; c.strokeStyle = '#e8bd5c'; c.stroke();
        }
      }
      /* body, neck and chest */
      layer(c, 'fox.body', 84, 66, 142, 74, function (cc) {
        var q, r, x;
        var outline = [90, 104, 104, 88, 138, 80, 176, 82, 204, 92, 212, 108, 198, 124, 168, 130, 128, 130, 98, 124];
        plate(cc, outline, ember, { bevel: 2.6, line: 1.1, gloss: 0.18 });
        cc.save(); cc.beginPath(); smoothPath(cc, outline); cc.clip();
        for (r = 0; r < 5; r++) for (q = 0; q < 12; q++) {
          x = 96 + q * 10.5 + (r % 2) * 5;
          scallop(cc, x, 82 + r * 9, 5.4, 7, (q + r) % 4 === 0 ? F.brass : ember);
        }
        cc.beginPath(); cc.moveTo(100, 122); cc.quadraticCurveTo(150, 112, 212, 112); cc.lineTo(212, 134); cc.lineTo(90, 134); cc.closePath();
        cc.fillStyle = ENF.cream(cc, { x0: 90, y0: 112, x1: 212, y1: 134 }); cc.fill();
        cc.beginPath(); cc.moveTo(100, 122); cc.quadraticCurveTo(150, 112, 212, 112); cc.lineWidth = 1.8; cc.strokeStyle = '#8a5a1c'; cc.stroke();
        cc.restore();
        plate(cc, [194, 90, 208, 72, 226, 84, 224, 104, 206, 116, 192, 108], ember, { bevel: 2, gloss: 0.2 });
        plate(cc, [198, 106, 212, 98, 220, 108, 212, 124, 198, 122], ENF.cream, { bevel: 1.6, gloss: 0.2 });
      }, k0);
      /* far ear */
      c.save(); c.translate(236, 62); c.rotate(earT * 0.7); c.translate(-236, -62);
      plate(c, leafPts(236, 62, 242, 28, 8, 1.5), dk, { bevel: 1.2 }); c.restore();
      layer(c, 'fox.head', 198, 52, 92, 56, function (cc) {
        plate(cc, [202, 76, 206, 62, 222, 56, 240, 62, 252, 74, 270, 86, 266, 94, 250, 96, 232, 102, 214, 98, 204, 90], ember, { bevel: 2.4, line: 1.1, gloss: 0.26 });
        plate(cc, [214, 99, 232, 103, 250, 97, 266, 95, 259, 90, 242, 90, 226, 92], ENF.cream, { bevel: 1.4, gloss: 0.2 });
        groove(cc, [236, 80, 252, 86, 266, 90], 0.9);
        cc.beginPath(); cc.arc(268.5, 88.5, 3.4, 0, TAU); cc.fillStyle = '#120a05'; cc.fill(); cc.beginPath(); cc.arc(267.5, 87.4, 1, 0, TAU); cc.fillStyle = 'rgba(255,255,255,.7)'; cc.fill();
        scroll(cc, 218, 90, 0.42, -0.6, -1, '#f4d27a', 1);
      }, k0);
      /* near ear with a teal enamel inner */
      c.save(); c.translate(222, 62); c.rotate(-earT); c.translate(-222, -62);
      plate(c, leafPts(222, 63, 216, 24, 9.5, 2), ember, { bevel: 1.6, gloss: 0.2 });
      plate(c, leafPts(222, 60, 217, 33, 4.8, 1.5), ENF.teal, { bevel: 1, line: 0.7 });
      c.beginPath(); c.moveTo(222, 62); c.quadraticCurveTo(219, 44, 217, 30); c.lineWidth = 0.8; c.strokeStyle = '#f4d27a'; c.stroke();
      c.restore();
      /* eye, nose, whiskers */
      jewel(c, 240, 73, 4.4, 'amber', 0.6 * lit, { slit: true });
      for (i = 0; i < 3; i++) {
        c.beginPath(); c.moveTo(258, 92 + i * 1.6); c.quadraticCurveTo(272, 92 + i * 4 + sin(t * 2 + i) * 0.8, 286, 90 + i * 8);
        c.lineWidth = 0.9; c.strokeStyle = 'rgba(244,210,122,.9)'; c.stroke();
      }
      /* collar */
      c.beginPath(); c.moveTo(196, 88); c.quadraticCurveTo(214, 100, 202, 118); c.lineWidth = 3.4; c.strokeStyle = '#2a1808'; c.stroke(); c.lineWidth = 2; c.strokeStyle = '#e8bd5c'; c.stroke();
      jewel(c, 206, 104, 2.8, 'teal', 0.3 * lit);
      /* near hind leg with the great haunch gear */
      layer(c, 'fox.haunch', 86, 82, 66, 62, function (cc) {
        oval(cc, 120, 112, 27, 25, 0, ember, { bevel: 2.4, gloss: 0.22 });
        disc(cc, 120, 112, 21, F.brass, { bevel: 1.8 });
      }, k0);
      gear(c, 120, 112, 17.5, 14, t * 0.55, { spokes: 5, hole: 0.55 });
      layer(c, 'fox.legs', 100, 102, 112, 54, function (cc) {
        limb(cc, 126, 124, 136, 132, 9, 6, ember, { bevel: 1.5 }); limb(cc, 136, 132, 112, 142, 6, 4.2, ember, { bevel: 1.3 }); limb(cc, 112, 142, 118, 150, 4.2, 3.2, F.brass, { bevel: 1 });
        joint(cc, 136, 132, 3.6, 0.5);
        oval(cc, 124, 151.5, 8.5, 3.6, 0, F.brass, { bevel: 1.2 });
        limb(cc, 190, 112, 188, 130, 7.6, 5, ember, { bevel: 1.5 }); limb(cc, 188, 130, 195, 149, 5, 3.4, F.brass, { bevel: 1.2 });
        oval(cc, 200, 151.5, 8, 3.4, 0, F.brass, { bevel: 1.2 });
        joint(cc, 188, 130, 3.2, 0.3);
      }, k0);
      gear(c, 190, 108, 9, 10, -t * 0.8, { spokes: 4, hole: 0.5 });
    }
  };

  /* ---------------- HARE (profile, seated, facing right; the ears twitch) ---------------- */
  ART.hare = {
    eyes: [[211.5, 67.3]],
    draw: function (c, t, st) {
      var poke = st.poke || 0, lit = st.lit == null ? 1 : st.lit, i;
      var ph1 = (t % 5.1) / 5.1, ph2 = (t % 7.3) / 7.3;
      var twA = bump(ph1, 0.7, 0.72, 0.79, 0.81) * sin(t * 38) * 0.17 + poke * sin(t * 15) * 0.15;
      var twB = bump(ph2, 0.3, 0.32, 0.38, 0.4) * sin(t * 34 + 1) * 0.17 - poke * sin(t * 13) * 0.14;
      var lean = 0, k0 = scaleOf(c);
      /* far ear first */
      c.save(); c.translate(196, 60); c.rotate(twA); c.translate(-196, -60);
      plate(c, leafPts(196, 62, 170, 10, 9.5, -3), F.dark, { bevel: 1.4 });
      c.restore();
      /* the body, tail and legs rest in one rendered layer */
      layer(c, 'hare.body', 70, 66, 130, 92, function (cc) {
        var body = [90, 126, 92, 100, 112, 82, 146, 74, 176, 80, 190, 98, 184, 120, 168, 138, 140, 150, 100, 150], q, r, x;
        for (q = 0; q < 3; q++) disc(cc, 87, 128 + q * 0.4, 12 - q * 3, q % 2 ? F.brass : ENF.pearl, { bevel: 1.4, gloss: 0.25 });
        scroll(cc, 84, 130, 0.5, 0.4, 1, '#8a5a1c', 1);
        limb(cc, 168, 108, 172, 130, 6, 4.2, F.dark, { bevel: 1 }); limb(cc, 172, 130, 176, 149, 4.2, 3, F.dark, { bevel: 1 });
        oval(cc, 182, 151.5, 7.5, 3.2, 0, F.dark, { bevel: 1 });
        plate(cc, body, ENF.pearl, { bevel: 2.6, line: 1.1, gloss: 0.3 });
        cc.save(); cc.beginPath(); smoothPath(cc, body); cc.clip();
        for (r = 0; r < 7; r++) for (q = 0; q < 11; q++) {
          x = 90 + q * 10.4 + (r % 2) * 5.2;
          scallop(cc, x, 78 + r * 9.5, 5.3, 7, (q + r) % 7 === 0 ? F.brass : ENF.pearl);
        }
        cc.restore();
        cc.beginPath(); smoothPath(cc, body); cc.lineWidth = 2.4; cc.strokeStyle = '#d9a441'; cc.stroke(); cc.lineWidth = 1; cc.strokeStyle = '#1b1008'; cc.stroke();
        disc(cc, 122, 122, 27, ENF.pearl, { bevel: 2.4, gloss: 0.3 });
        cc.beginPath(); cc.arc(122, 122, 25, 0, TAU); cc.lineWidth = 2; cc.strokeStyle = '#d9a441'; cc.stroke();
        disc(cc, 122, 122, 21, ENF.rose, { bevel: 1.6, line: 0.7 });
      }, k0);
      gear(c, 122, 122, 18, 14, -t * 0.5, { spokes: 5, hole: 0.55 });
      layer(c, 'hare.front', 90, 100, 112, 58, function (cc) {
        var q;
        for (q = 0; q < 10; q++) rivet(cc, 122 + cos(q * TAU / 10 + 0.2) * 24, 122 + sin(q * TAU / 10 + 0.2) * 24, 1.1);
        plate(cc, [100, 146, 130, 144, 174, 146, 182, 150, 176, 153, 130, 154, 100, 153], F.brass, { bevel: 1.6, gloss: 0.3 });
        for (q = 0; q < 4; q++) groove(cc, [150 + q * 8, 147, 150 + q * 8, 153], 0.8);
        limb(cc, 178, 106, 182, 128, 7, 4.8, ENF.pearl, { bevel: 1.5 }); limb(cc, 182, 128, 187, 149, 4.8, 3.4, F.brass, { bevel: 1.2 });
        oval(cc, 194, 151.5, 8, 3.4, 0, F.brass, { bevel: 1.2 });
        joint(cc, 182, 128, 3.4, 0.2);
      }, k0);
      /* head */
      layer(c, 'hare.head', 172, 36, 80, 68, function (cc) {
        cc.save(); cc.translate(200, 88); cc.scale(1.15, 1.15); cc.translate(-200, -88);
        plate(cc, [178, 72, 184, 56, 202, 50, 220, 56, 232, 68, 242, 79, 238, 88, 222, 92, 204, 96, 186, 90, 178, 82], ENF.pearl, { bevel: 2.4, line: 1.1, gloss: 0.34 });
        plate(cc, [216, 70, 226, 70, 238, 78, 240, 86, 224, 90, 214, 82], ENF.rose, { bevel: 1.2, line: 0.7, gloss: 0.3 });
        groove(cc, [226, 80, 236, 86, 240, 92], 0.8);
        cc.beginPath(); cc.arc(241, 80.5, 3, 0, TAU); cc.fillStyle = '#4a0f1c'; cc.fill(); cc.beginPath(); cc.arc(240, 79.5, 1, 0, TAU); cc.fillStyle = 'rgba(255,255,255,.7)'; cc.fill();
        scroll(cc, 188, 66, 0.4, -0.9, 1, '#d9a441', 1);
        cc.restore();
      }, k0);
      c.save(); c.translate(200, 88); c.scale(1.15, 1.15); c.translate(-200, -88);
      jewel(c, 210, 70.5, 5, 'ruby', 0.6 * lit);
      c.beginPath(); c.arc(206.5, 72, 2.2, 0, TAU); c.fillStyle = 'rgba(30,0,6,.75)'; c.fill();
      for (i = 0; i < 3; i++) {
        c.beginPath(); c.moveTo(232, 84 + i * 1.5); c.quadraticCurveTo(248, 84 + i * 4 + sin(t * 2 + i) * 0.8, 262, 80 + i * 8);
        c.lineWidth = 0.9; c.strokeStyle = 'rgba(244,210,122,.9)'; c.stroke();
      }
      gear(c, 196, 84, 6, 9, t * 1.1, { spokes: 3, hole: 0.5 });
      c.restore();
      /* near ears */
      c.save(); c.translate(206, 58); c.rotate(twB + lean); c.translate(-206, -58);
      plate(c, leafPts(206, 60, 209, 5, 10, 2), ENF.pearl, { bevel: 1.6, gloss: 0.3 });
      plate(c, leafPts(206, 56, 209, 14, 5, 1.5), ENF.rose, { bevel: 1, line: 0.7 });
      c.beginPath(); c.moveTo(206, 56); c.quadraticCurveTo(209, 34, 209, 16); c.lineWidth = 0.8; c.strokeStyle = '#f4d27a'; c.stroke();
      c.beginPath(); c.moveTo(206, 60); c.quadraticCurveTo(214, 34, 211, 10); c.lineWidth = 0.7; c.strokeStyle = 'rgba(217,164,65,.9)'; c.stroke();
      c.restore();
      c.save(); c.translate(194, 60); c.rotate(twA + lean); c.translate(-194, -60);
      plate(c, leafPts(194, 62, 173, 9, 10.5, -3), ENF.pearl, { bevel: 1.6, gloss: 0.3 });
      plate(c, leafPts(195, 59, 176, 19, 5.4, -2), ENF.rose, { bevel: 1, line: 0.7 });
      c.beginPath(); c.moveTo(195, 59); c.quadraticCurveTo(184, 40, 177, 22); c.lineWidth = 0.8; c.strokeStyle = '#f4d27a'; c.stroke();
      c.restore();
      jewel(c, 200, 54, 2.6, 'teal', 0.3 * lit);
    }
  };

  /* ---------------- WHALE (profile, facing right, suspended and drifting; the tail gear turns) ---------------- */
  var WHALE = [296, 100, 290, 78, 266, 58, 226, 48, 176, 46, 124, 52, 84, 64, 56, 76, 42, 84, 52, 98, 84, 110, 124, 124, 172, 134, 222, 134, 266, 126, 290, 112];
  var WHALE_SKY = fillFrom([[0, '#6b9cff'], [0.35, '#2f55bc'], [0.7, '#162a78'], [1, '#0a1244']], true);
  var STARS = [[84, 66, 100, 60, 114, 70, 128, 64, 140, 74], [168, 58, 182, 66, 196, 58, 210, 66, 224, 60], [238, 72, 252, 64, 262, 74]];

  ART.whale = {
    eyes: [[263, 92]],
    plinth: false, tint: '90,190,255', still: 1.0,
    draw: function (c, t, st) {
      var poke = st.poke || 0, lit = st.lit == null ? 1 : st.lit, i, k, x, k0 = scaleOf(c);
      var dy = sin(t * 0.7) * 4 - poke * 2, pitch = sin(t * 0.5) * 0.022;
      var gearA = t * 0.9 + poke * t * 1.5;
      c.save(); c.translate(160, 92 + dy); c.rotate(pitch); c.translate(-160, -92);
      /* hanging chains */
      var ch;
      for (ch = 0; ch < 2; ch++) {
        var cx0 = ch ? 214 : 118, cy1 = ch ? 54 : 54, top = -dy - 14;
        for (i = 0; i < 9; i++) {
          var cy = top + i * ((cy1 - top) / 9);
          c.save(); c.translate(cx0 - (ch ? i * 0.4 : -i * 0.4), cy); if (i % 2) c.scale(0.3, 1);
          c.beginPath(); c.ellipse(0, 0, 3.4, 4.6, 0, 0, TAU); c.lineWidth = 1.5; c.strokeStyle = '#8a5a1c'; c.stroke();
          c.lineWidth = 0.7; c.strokeStyle = '#f4d27a'; c.stroke(); c.restore();
        }
        disc(c, cx0, cy1 - 1, 3, F.brass, { bevel: 1 });
      }
      /* flukes on the turning tail gear */
      c.save(); c.translate(42, 86); c.rotate(sin(t * 1.25) * 0.22 + poke * sin(t * 8) * 0.12); c.translate(-42, -86);
      plate(c, leafPts(40, 84, 4, 42, 12, 4), ENF.tealV, { bevel: 1.8, gloss: 0.25 });
      plate(c, leafPts(40, 88, 6, 130, 12, -4), ENF.tealV, { bevel: 1.8, gloss: 0.25 });
      groove(c, [38, 82, 20, 60, 10, 46], 0.9); groove(c, [38, 90, 22, 112, 10, 126], 0.9);
      c.restore();
      /* body: skin, belly, ribs and gloss are rendered once */
      layer(c, 'whale.body', 30, 38, 280, 116, function (cc) {
        var q, xx, kk;
        plate(cc, WHALE, WHALE_SKY, { bevel: 3, line: 1.2, gloss: 0.18 });
        cc.save(); cc.beginPath(); smoothPath(cc, WHALE); cc.clip();
        cc.beginPath(); cc.moveTo(300, 108); cc.quadraticCurveTo(230, 100, 170, 106); cc.quadraticCurveTo(110, 108, 40, 96); cc.lineTo(40, 150); cc.lineTo(300, 150); cc.closePath();
        cc.fillStyle = ENF.creamV(cc, { x0: 0, y0: 100, x1: 0, y1: 138 }); cc.fill();
        cc.beginPath(); cc.moveTo(300, 108); cc.quadraticCurveTo(230, 100, 170, 106); cc.quadraticCurveTo(110, 108, 40, 96); cc.lineWidth = 2; cc.strokeStyle = '#8a5a1c'; cc.stroke();
        for (q = 0; q < 16; q++) { xx = 92 + q * 13; groove(cc, [xx, 108, xx + 5, 120, xx - 2, 134], 0.9); }
        for (q = 0; q < 7; q++) {
          xx = 66 + q * 33;
          cc.beginPath(); cc.moveTo(xx, 40); cc.quadraticCurveTo(xx + 16, 74, xx - 4, 104);
          cc.lineWidth = 3; cc.strokeStyle = '#2a1808'; cc.stroke(); cc.lineWidth = 1.7; cc.strokeStyle = '#d9a441'; cc.stroke();
          for (kk = 0; kk < 4; kk++) { var u = (kk + 0.7) / 4.4; rivet(cc, (1 - u) * (1 - u) * xx + 2 * (1 - u) * u * (xx + 16) + u * u * (xx - 4), (1 - u) * (1 - u) * 40 + 2 * (1 - u) * u * 74 + u * u * 104, 1.2); }
        }
        var gl = cc.createLinearGradient(0, 44, 0, 86); gl.addColorStop(0, 'rgba(255,255,255,.22)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
        cc.fillStyle = gl; cc.fillRect(30, 40, 280, 50);
        cc.restore();
      }, k0);
      /* constellations twinkle */
      for (k = 0; k < STARS.length; k++) {
        var S = STARS[k];
        c.beginPath(); c.moveTo(S[0], S[1]); for (i = 2; i < S.length; i += 2) c.lineTo(S[i], S[i + 1]);
        c.lineWidth = 0.6; c.strokeStyle = 'rgba(255,236,170,.55)'; c.stroke();
        for (i = 0; i < S.length; i += 2) {
          var tw = 0.65 + 0.35 * sin(t * 1.7 + i * 2 + k * 3);
          c.beginPath(); c.arc(S[i], S[i + 1] - 4, 1.2 + tw * 0.5, 0, TAU); c.fillStyle = 'rgba(255,244,200,' + (0.55 + tw * 0.45).toFixed(2) + ')'; c.fill();
        }
      }
      /* portholes with a glow from the engine room */
      layer(c, 'whale.ports', 112, 78, 120, 34, function (cc) {
        for (var q = 0; q < 4; q++) {
          var px = 128 + q * 28, py = 93 + (q === 1 || q === 2 ? 3 : 0);
          disc(cc, px, py, 9.2, F.brass, { bevel: 1.6, line: 0.8 });
          cc.beginPath(); cc.arc(px, py, 6.6, 0, TAU); cc.fillStyle = '#1a0e04'; cc.fill();
          var pg = cc.createRadialGradient(px, py, 1, px, py, 7); pg.addColorStop(0, 'rgba(255,220,130,.9)'); pg.addColorStop(1, 'rgba(180,90,20,.55)');
          cc.fillStyle = pg; cc.beginPath(); cc.arc(px, py, 6.6, 0, TAU); cc.fill();
        }
      }, k0);
      for (i = 0; i < 4; i++) {
        var px = 128 + i * 28, py = 93 + (i === 1 || i === 2 ? 3 : 0);
        glow(c, px, py, 16, '255,190,90', 0.22 * lit + 0.1);
        c.save(); c.beginPath(); c.arc(px, py, 6.6, 0, TAU); c.clip();
        gear(c, px, py, 5.4, 8, (i % 2 ? -1 : 1) * t * 1.1, { back: false, spokes: 3, hole: 0.45, fill: F.dark });
        c.restore();
        c.beginPath(); c.arc(px, py, 6.6, 3.7, 5); c.lineWidth = 1.1; c.strokeStyle = 'rgba(255,255,255,.55)'; c.stroke();
      }
      /* mouth hinge, eye, brow */
      c.beginPath(); c.moveTo(297, 101); c.quadraticCurveTo(268, 108, 236, 110); c.lineWidth = 2.6; c.strokeStyle = '#0a0f30'; c.stroke(); c.lineWidth = 1; c.strokeStyle = '#e8bd5c'; c.stroke();
      gear(c, 232, 110, 6.4, 9, -gearA * 1.2, { spokes: 3, hole: 0.45 });
      jewel(c, 262, 90, 5.6, 'cyan', 0.7 * lit);
      c.beginPath(); c.arc(262, 90, 9.6, PI * 1.1, PI * 1.9); c.lineWidth = 2.6; c.strokeStyle = '#1b1008'; c.stroke(); c.lineWidth = 1.5; c.strokeStyle = '#e8bd5c'; c.stroke();
      /* the tail gear */
      gear(c, 42, 86, 15, 16, gearA, { spokes: 6, hole: 0.55 });
      /* blowhole and steam */
      plate(c, [226, 49, 232, 42, 242, 42, 248, 49], F.brass, { bevel: 1.3, bb: { x0: 226, y0: 42, x1: 248, y1: 49 } });
      for (k = 0; k < 4; k++) {
        var uu = ((t * 0.3 + k / 4) % 1), sr = 3 + uu * 8;
        c.beginPath(); c.arc(237 + sin(uu * 5 + k) * 5 + uu * 12, 40 - uu * 34, sr, 0, TAU);
        c.fillStyle = 'rgba(200,236,255,' + ((1 - uu) * 0.34).toFixed(3) + ')'; c.fill();
        c.lineWidth = 0.8; c.strokeStyle = 'rgba(230,250,255,' + ((1 - uu) * 0.5).toFixed(3) + ')'; c.stroke();
      }
      /* pectoral fin */
      c.save(); c.translate(204, 114); c.rotate(sin(t * 1.1) * 0.14 + poke * sin(t * 7) * 0.1); c.translate(-204, -114);
      plate(c, leafPts(206, 114, 172, 152, 11, 3), ENF.navy, { bevel: 1.8, gloss: 0.2 });
      groove(c, [202, 118, 190, 132, 178, 146], 0.9);
      joint(c, 205, 115, 4.6, 0.6);
      c.restore();
      c.restore();
    }
  };

  /* ====================================================================
     THE TWO DOORS BEYOND (teaser art, 320x132 box)
     ==================================================================== */
  function dialMark(c, x, y, r, n, len, col) {
    var i, a;
    c.strokeStyle = col; c.lineWidth = 0.9;
    for (i = 0; i < n; i++) {
      a = i * TAU / n; c.beginPath(); c.moveTo(x + cos(a) * (r - len), y + sin(a) * (r - len)); c.lineTo(x + cos(a) * r, y + sin(a) * r); c.stroke();
    }
  }

  function paintDoor(c, id, t, rattle, open) {
    var clock = id === 'clocktower';
    var acc = clock ? '255,196,104' : '130,214,255';
    var i, k, x, y;
    var g = c.createLinearGradient(0, 0, 0, DH);
    g.addColorStop(0, '#100c09'); g.addColorStop(1, '#040302'); c.fillStyle = g; c.fillRect(0, 0, DW, DH);
    /* ashlar courses */
    c.lineWidth = 1;
    for (i = 0; i < 8; i++) {
      y = 8 + i * 18; c.strokeStyle = 'rgba(255,226,170,.045)'; c.beginPath(); c.moveTo(0, y); c.lineTo(DW, y); c.stroke();
      for (k = 0; k < 9; k++) { x = k * 42 + (i % 2) * 21; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 18); c.stroke(); }
    }
    var fl = 0.82 + 0.18 * sin(t * 2.3) * sin(t * 0.9 + 1);
    var sh = rattle > 0 ? sin(t * 70) * rattle * 1.6 : 0;
    /* light spilling from under and through the doors */
    var spill = c.createRadialGradient(160, DH, 4, 160, DH, 120);
    spill.addColorStop(0, 'rgba(' + acc + ',' + (0.26 * fl).toFixed(3) + ')'); spill.addColorStop(1, 'rgba(' + acc + ',0)');
    c.fillStyle = spill; c.fillRect(0, 0, DW, DH);
    /* archivolt */
    var R = 50, cy = 62;
    c.save(); c.translate(sh, 0);
    plate(c, function (cc) {
      cc.moveTo(160 - R - 7, DH); cc.lineTo(160 - R - 7, cy); cc.arc(160, cy, R + 7, PI, 0); cc.lineTo(160 + R + 7, DH); cc.lineTo(160 + R, DH); cc.lineTo(160 + R, cy); cc.arc(160, cy, R, 0, PI, true); cc.lineTo(160 - R, DH); cc.closePath();
    }, F.dark, { bb: { x0: 160 - R - 7, y0: cy - R - 7, x1: 160 + R + 7, y1: DH }, bevel: 2, line: 1 });
    for (i = 0; i < 9; i++) { var aa = PI + (i + 0.5) * PI / 9; rivet(c, 160 + cos(aa) * (R + 3.5), cy + sin(aa) * (R + 3.5), 1.5); }
    /* door leaves */
    var sd, lx;
    for (sd = -1; sd <= 1; sd += 2) {
      c.save(); c.beginPath(); c.rect(sd < 0 ? 160 - R : 160, 0, R, DH); c.clip();
      c.beginPath(); c.moveTo(160 - R, DH); c.lineTo(160 - R, cy); c.arc(160, cy, R, PI, 0); c.lineTo(160 + R, DH); c.closePath();
      var dg = c.createLinearGradient(160 - R, 0, 160 + R, 0);
      dg.addColorStop(0, '#0c0907'); dg.addColorStop(0.42, '#1b130d'); dg.addColorStop(0.5, '#3a2a18'); dg.addColorStop(0.58, '#1b130d'); dg.addColorStop(1, '#0c0907');
      c.fillStyle = dg; c.fill();
      /* the seam glows */
      var sg = c.createLinearGradient(160 - sd * 0, 0, 160 + sd * 26, 0);
      sg.addColorStop(0, 'rgba(' + acc + ',' + (0.5 * fl).toFixed(3) + ')'); sg.addColorStop(1, 'rgba(' + acc + ',0)');
      c.fillStyle = sg; c.fillRect(sd < 0 ? 160 - 26 : 160, 0, 26, DH);
      /* engraved panels, lit from the seam */
      lx = 160 + sd * 25;
      c.strokeStyle = 'rgba(' + acc + ',.34)'; c.lineWidth = 1;
      c.strokeRect(lx - 17, 76, 34, 44);
      c.strokeStyle = 'rgba(0,0,0,.5)'; c.strokeRect(lx - 16, 77, 34, 44);
      if (clock) {
        c.strokeStyle = 'rgba(' + acc + ',.45)'; c.beginPath(); c.arc(lx, 38, 17, 0, TAU); c.stroke(); c.beginPath(); c.arc(lx, 38, 12, 0, TAU); c.stroke();
        dialMark(c, lx, 38, 17, 12, 4, 'rgba(' + acc + ',.5)');
        var ha = t * (sd < 0 ? 0.35 : 0.0583) - 1.2;
        c.strokeStyle = 'rgba(' + acc + ',.7)'; c.beginPath(); c.moveTo(lx, 38); c.lineTo(lx + cos(ha) * 9, 38 + sin(ha) * 9); c.stroke();
        c.beginPath(); c.moveTo(lx, 38); c.lineTo(lx + cos(ha * 0.08 + 2) * 6, 38 + sin(ha * 0.08 + 2) * 6); c.stroke();
        gear(c, lx, 98, 11, 12, (sd < 0 ? 1 : -1) * t * 0.3, { fill: fillFrom([[0, 'rgba(255,196,104,.55)'], [1, 'rgba(120,70,20,.35)']]), spokes: 4, back: false, hole: 0.5 });
      } else {
        c.strokeStyle = 'rgba(' + acc + ',.4)';
        for (i = 1; i <= 3; i++) { c.beginPath(); c.ellipse(lx, 38, 4 + i * 4.6, 2.6 + i * 3.2, sd * 0.4, 0, TAU); c.stroke(); }
        for (i = 1; i <= 3; i++) {
          var oa = t * (0.5 - i * 0.12) * sd + i * 2, ox = lx + cos(oa) * (4 + i * 4.6), oy = 38 + sin(oa) * (2.6 + i * 3.2);
          c.beginPath(); c.arc(ox, oy, 1.6, 0, TAU); c.fillStyle = 'rgba(' + acc + ',.85)'; c.fill();
        }
        c.beginPath(); c.arc(lx, 38, 2.4, 0, TAU); c.fillStyle = 'rgba(' + acc + ',.8)'; c.fill();
        c.strokeStyle = 'rgba(' + acc + ',.4)'; c.beginPath(); c.moveTo(lx, 90); c.lineTo(lx + 5, 99); c.lineTo(lx + 14, 100); c.lineTo(lx + 7, 106); c.lineTo(lx + 9, 115); c.lineTo(lx, 109); c.lineTo(lx - 9, 115); c.lineTo(lx - 7, 106); c.lineTo(lx - 14, 100); c.lineTo(lx - 5, 99); c.closePath(); c.stroke();
      }
      c.restore();
    }
    /* the seam itself */
    var sl = c.createLinearGradient(0, 0, 0, DH);
    sl.addColorStop(0, 'rgba(' + acc + ',.0)'); sl.addColorStop(0.5, 'rgba(255,248,226,' + (0.9 * fl).toFixed(3) + ')'); sl.addColorStop(1, 'rgba(' + acc + ',.9)');
    c.fillStyle = sl; c.fillRect(159.2, 14, 1.6, DH - 14);
    /* hasp across both leaves */
    if (open) {                                                    // Lucid: no hasp, and the light pours out between the leaves
      var og = c.createLinearGradient(140, 0, 180, 0);
      og.addColorStop(0, 'rgba(' + acc + ',0)'); og.addColorStop(0.5, 'rgba(255,244,212,' + (0.85 * fl).toFixed(3) + ')'); og.addColorStop(1, 'rgba(' + acc + ',0)');
      c.fillStyle = og; c.fillRect(140, 14, 40, DH - 14);
    } else plate(c, [118, 62, 160, 60.5, 202, 62, 202, 69, 160, 70.5, 118, 69], F.brassV, { bb: { x0: 118, y0: 60, x1: 202, y1: 71 }, bevel: 1.4 });
    if (!open) for (i = 0; i < 5; i++) { rivet(c, 126 + i * 5, 65.5, 1.3); rivet(c, 194 - i * 5, 65.5, 1.3); }
    c.restore();
    /* drifting motes, leaking from the seam and rising off the floor */
    for (i = 0; i < (REDUCED ? 5 : 20); i++) {
      var u = (t * (0.05 + rnd(i + 2) * 0.06) + rnd(i)) % 1;
      var px = 160 + (rnd(i + 9) - 0.5) * (14 + u * 150) + sin(t * 0.8 + i) * 4, py = 112 - u * 100;
      var al = sin(u * PI) * (0.45 + 0.55 * rnd(i + 4));
      c.fillStyle = 'rgba(' + acc + ',' + (al * 0.8).toFixed(3) + ')'; c.beginPath(); c.arc(px, py, 0.6 + rnd(i + 6) * 1.1, 0, TAU); c.fill();
    }
    var vg = c.createRadialGradient(160, 66, 50, 160, 66, 190); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.7)');
    c.fillStyle = vg; c.fillRect(0, 0, DW, DH);
  }

  /* ====================================================================
     PANEL: helpers
     ==================================================================== */
  var ui = I.ui = I.ui || {};
  ui.panels = ui.panels || {};
  var errSeen = {};
  function errOnce(tag, e) { if (errSeen[tag]) return; errSeen[tag] = 1; console.error('[idol/menagerie ' + tag + ']', e); }
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function setText(n, t) { if (n._t !== t) { n._t = t; n.textContent = t; } }
  function setCls(n, c, on) { var k = '_c' + c; on = !!on; if (n[k] !== on) { n[k] = on; n.classList.toggle(c, on); } }
  function setVar(n, prop, v) { var k = '_v' + prop; if (n[k] !== v) { n[k] = v; n.style.setProperty(prop, v); } }
  function setHidden(n, h) { h = !!h; if (n._h !== h) { n._h = h; n.hidden = h; } }
  function setAttr(n, a, v) { var k = '_a' + a; if (n[k] !== v) { n[k] = v; n.setAttribute(a, v); } }
  function num(x) { return x && typeof x.toNumber === 'function' ? x.toNumber() : Number(x) || 0; }
  function fmt(x, o) { return I.fmt ? I.fmt(x, o) : String(num(x)); }
  function icon(name) { return ui.icon ? ui.icon(name) : ''; }
  function haptic(k) { try { if (I.haptic) I.haptic(k); } catch (e) { /* optional */ } }
  function emitUi(type) { try { I.emit('ui', { type: type }); } catch (e) { errOnce('emit', e); } }
  /* a goal of 1e<e> Ticks. A fractional exponent (Stillness, 1e100.5) is written as the number it is (3.16e100), not as 1e100.5 */
  function expStr(e) { return e === Math.round(e) ? '1e' + e : fmt(BN.pow10(e)); }
  function nowSec() { return (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000; }
  function isReduced() {
    var s = I.S;
    if (s && s.settings && s.settings.reducedMotion) return true;
    try { return !!(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  function isLocked(s) { return !(((s.built || 0) >= (B.PARTS ? B.PARTS.length : 7)) || ((s.counts && s.counts.awakens) || 0) >= 1); }
  function capLabel() { try { return fmt(BN.pow10(B.CAP_E)); } catch (e) { return '1.8e308'; } }
  function toast(msg, kind) { if (ui.toast) ui.toast(msg, kind); }

  /* a modal built on the shell's: rich body, explicit buttons */
  function ask(title, lines, okLabel, danger, onOk) {
    var n = el('div', 'mg-ask');
    lines.forEach(function (ln) {
      if (ln && ln.tag === 'list') {
        var ul = el('ul', 'mg-ask-list');
        ln.items.forEach(function (it) { ul.appendChild(el('li', '', it)); });
        n.appendChild(ul);
      } else n.appendChild(el('p', ln && ln.cls || '', ln && ln.text != null ? ln.text : ln));
    });
    ui.modal({
      title: title, node: n,
      buttons: [{ label: 'Cancel', kind: 'ghost' }, { label: okLabel, kind: danger ? 'danger' : 'primary', onTap: function () { try { onOk(); } catch (e) { errOnce('ask', e); } } }]
    });
  }

  /* ====================================================================
     PANEL: the animation engine (one rAF loop for every canvas of the tab)
     ==================================================================== */
  var eng = { items: [], raf: 0, last: 0, t: 0, now: 0, shown: false, io: null, ro: null, reduced: false, root: null };

  function dprNow() { return Math.min(3, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1); }
  function addItem(cv, kind, id) {
    var it = { cv: cv, ctx: cv.getContext('2d'), kind: kind, id: id, cw: 0, ch: 0, dpr: 1, vis: !eng.io, dirty: true, poke: 0, off: rnd(eng.items.length + 3) * 40, wake: -1, owned: false, rattle: 0, rattleAt: -1, still: kind === 'sil', k: 1 };
    cv._it = it;
    eng.items.push(it);
    if (eng.io) eng.io.observe(cv);
    if (eng.ro) eng.ro.observe(cv);
    return it;
  }
  function sizeItem(it) {
    var w = it.cv.clientWidth, h = it.cv.clientHeight;
    if (!w || !h) return false;
    var d = dprNow(), pw = Math.round(w * d), ph = Math.round(h * d);
    if (it.cv.width !== pw || it.cv.height !== ph) { it.cv.width = pw; it.cv.height = ph; }
    it.cw = w; it.ch = h; it.dpr = d; it.dirty = true;
    return true;
  }

  function shimmer(c, t, a) {
    /* a slow band of light sliding across the glass */
    var x = ((t * 0.12) % 1.6 - 0.3) * W;
    var g = c.createLinearGradient(x - 34, 0, x + 34, H);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,' + a + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }

  function drawCase(it, t) {
    var c = it.ctx, a = ART[it.id], pw = it.cv.width, ph = it.cv.height, i;
    if (!a) return;
    if (it.owned) {
      var wk = it.wake >= 0 ? clamp((eng.now - it.wake) / 1.8, 0, 1) : 1;
      var lit = it.wake >= 0 ? smooth01((wk - 0.2) / 0.5) : 1;
      paintCase(c, it.id, t, { poke: it.poke, lit: lit });
      if (wk < 1) {
        /* the silhouette dissolves and the eyes flare */
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalAlpha = 1 - smooth01(wk / 0.7);
        c.drawImage(silhouette(it.id, pw, ph), 0, 0);
        c.globalAlpha = 1;
        c.setTransform(it.dpr * it.k, 0, 0, it.dpr * it.k, 0, 0);
        for (i = 0; i < a.eyes.length; i++) glow(c, a.eyes[i][0], a.eyes[i][1], 10 + wk * 150, '255,236,190', 0.7 * (1 - wk) * (1 - wk));
        glow(c, 160, 90, 40 + wk * 200, '255,214,140', 0.35 * (1 - wk));
      }
    } else {
      backdrop(c, t, { plinth: a.plinth !== false, tint: a.tint, cx: a.cx, shadow: a.shadow, motes: false });
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(silhouette(it.id, pw, ph), 0, 0);
      c.setTransform(it.dpr * it.k, 0, 0, it.dpr * it.k, 0, 0);
      for (i = 0; i < a.eyes.length; i++) {
        var pu = 0.5 + 0.5 * sin(t * 1.1 + i * 1.3 + it.off);
        glow(c, a.eyes[i][0], a.eyes[i][1], 7, '255,150,90', 0.05 + 0.16 * pu * pu);
      }
      shimmer(c, t + it.off, 0.07 + it.poke * 0.2);
    }
  }

  function drawItem(it, t) {
    var c = it.ctx;
    if (!it.cw) return;
    it.k = it.cw / (it.kind === 'door' ? DW : W);
    I.menagerie.stats.draws++;
    c.setTransform(it.dpr * it.k, 0, 0, it.dpr * it.k, 0, 0);
    if (it.kind === 'door') paintDoor(c, it.id, t, it.rattle, it.open);
    else if (it.kind === 'sil') {
      backdrop(c, 0, { plinth: ART[it.id].plinth !== false, tint: ART[it.id].tint, motes: false });
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(silhouette(it.id, it.cv.width, it.cv.height), 0, 0);
    } else drawCase(it, t);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }

  function frame(ts) {
    eng.raf = requestAnimationFrame(frame);
    var dtms = ts - eng.last;
    if (dtms < 24) return;
    if (I.fx && I.fx.cinematicOpaque && I.fx.cinematicOpaque()) return;          // hidden under the cinematic
    eng.last = ts;
    var dt = Math.min(dtms / 1000, 0.1), i, it;
    eng.now = nowSec();
    eng.t += eng.reduced ? dt * 0.4 : dt;
    for (i = 0; i < eng.items.length; i++) {
      it = eng.items[i];
      if (!it.vis || !it.cw) continue;
      if (it.poke > 0) it.poke = Math.max(0, it.poke - dt * 0.5);
      if (it.rattleAt >= 0) { it.rattle = clamp(1 - (eng.now - it.rattleAt) / 0.7, 0, 1); if (it.rattle <= 0) it.rattleAt = -1; }
      if (it.still && !it.dirty) continue;
      drawItem(it, eng.t + it.off);
      it.dirty = false;
    }
  }
  function run() {
    if (eng.raf || !eng.shown || (doc && doc.hidden)) return;
    eng.last = 0;
    eng.raf = requestAnimationFrame(frame);
  }
  function halt() { if (eng.raf) cancelAnimationFrame(eng.raf); eng.raf = 0; }
  function setupObservers(root) {
    eng.root = root;
    if (typeof IntersectionObserver !== 'undefined') {
      eng.io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { var it = e.target._it; if (!it) return; it.vis = e.isIntersecting; if (it.vis) it.dirty = true; });
      }, { root: root, rootMargin: '40px 0px', threshold: 0.01 });
    }
    if (typeof ResizeObserver !== 'undefined') {
      eng.ro = new ResizeObserver(function (es) { es.forEach(function (e) { if (e.target._it) sizeItem(e.target._it); }); });
    }
    if (doc) doc.addEventListener('visibilitychange', function () { if (doc.hidden) halt(); else run(); });
  }

  /* ====================================================================
     PANEL: building the cards
     ==================================================================== */
  var ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  function r2(x) { return Math.round(x * 100) / 100; }

  function emblemSvg() {
    var rays = '', i, a;
    for (i = 0; i < 16; i++) {
      a = i * TAU / 16;
      rays += '<line x1="' + r2(32 + cos(a) * 23.5) + '" y1="' + r2(32 + sin(a) * 23.5) + '" x2="' + r2(32 + cos(a) * (i % 2 ? 27 : 30.5)) + '" y2="' + r2(32 + sin(a) * (i % 2 ? 27 : 30.5)) + '"/>';
    }
    /* three stacked <svg> layers, so the turning rays and the breathing star animate as elements (composited),
       not as SVG children (which force a layout every frame) */
    return '<svg class="mg-em-rays" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g stroke="#d9a441" stroke-width="1.5" stroke-linecap="round">' + rays + '</g></svg>' +
      '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="21" fill="#120c06" stroke="#d9a441" stroke-width="1.6"/><circle cx="32" cy="32" r="18.5" fill="none" stroke="rgba(244,210,122,.35)" stroke-width=".8"/></svg>' +
      '<svg class="mg-em-star" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><defs><radialGradient id="mgEm" cx="50%" cy="38%" r="65%"><stop offset="0" stop-color="#fffbe8"/><stop offset=".45" stop-color="#e2d4ff"/><stop offset="1" stop-color="#7a5be0"/></radialGradient></defs>' +
      '<path d="M32 11.5 35.8 28.2 52.5 32 35.8 35.8 32 52.5 28.2 35.8 11.5 32 28.2 28.2Z" fill="url(#mgEm)" stroke="#fff4cf" stroke-width=".6"/>' +
      '<circle cx="32" cy="32" r="3" fill="#fff"/></svg>';
  }
  function moonSvg(i, n) {
    var f = (i + 1) / n, r = 16.5, cx = 20, cy = 20, rx = abs(1 - 2 * f) * r, sw = f < 0.5 ? 0 : 1;
    var lit = 'M' + cx + ' ' + (cy - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + cx + ' ' + (cy + r) + 'A' + r2(rx) + ' ' + r + ' 0 0 ' + sw + ' ' + cx + ' ' + (cy - r) + 'Z';
    return '<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle class="mg-moon-bg" cx="20" cy="20" r="16.5"/>' +
      '<path class="mg-moon-lit" d="' + lit + '"/><circle class="mg-moon-rim" cx="20" cy="20" r="16.5"/>' +
      '<g class="mg-moon-deep"><circle cx="20" cy="20" r="20"/><path d="M34 1.500l1.700 4.800 4.800 1.700-4.800 1.700L34 14.500l-1.700-4.800L27.500 8l4.800-1.700z"/></g></svg>';
  }
  function padlockSvg(n) {
    return '<svg viewBox="0 0 40 44" aria-hidden="true" focusable="false"><defs><linearGradient id="mgPl' + n + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1c4"/><stop offset=".35" stop-color="#e0ab4c"/><stop offset=".7" stop-color="#8a5a1c"/><stop offset="1" stop-color="#c8913a"/></linearGradient></defs>' +
      '<path d="M11 19V13a9 9 0 0 1 18 0v6" fill="none" stroke="#2a1808" stroke-width="6" stroke-linecap="round"/><path d="M11 19V13a9 9 0 0 1 18 0v6" fill="none" stroke="#c9d3dd" stroke-width="3.4" stroke-linecap="round"/>' +
      '<rect x="5" y="18" width="30" height="22" rx="4.5" fill="url(#mgPl' + n + ')" stroke="#1b1008" stroke-width="1.4"/><rect x="7.5" y="20.5" width="25" height="3" rx="1.5" fill="rgba(255,246,210,.45)"/>' +
      '<circle cx="20" cy="28.5" r="3.4" fill="#1b1008"/><path d="M18.6 29.5h2.8l.9 6h-4.6z" fill="#1b1008"/></svg>';
  }

  function buildAwaken(P) {
    var c = el('section', 'card mg-awaken');
    var rays = '';
    c.innerHTML =
      '<div class="mg-aw-top"><div class="mg-emblem">' + emblemSvg() + '</div>' +
      '<div class="mg-aw-titles"><div class="mg-kick">The third reset</div><h2 class="mg-h">Awaken</h2><p class="mg-sub">Wake the mechanism and strike Sparks. Spend them on creatures, and enter Dreams.</p></div></div>' +
      '<div class="mg-reqs">' +
      '<div class="mg-req" data-k="head"><span class="mg-tick"></span><span class="mg-req-t">The Head, built</span><span class="mg-req-v num"></span></div>' +
      '<div class="mg-req" data-k="ticks"><span class="mg-tick"></span><span class="mg-req-t"></span><span class="mg-req-v num"></span></div></div>' +
      '<div class="mg-meter"><div class="progress"><i></i></div><div class="mg-meter-l"><span>Orders of magnitude toward the limit</span><b class="num"></b></div></div>' +
      '<div class="mg-stats"><div class="mg-stat"><span>Sparks owned</span><b class="res-sparks"><span class="mg-ico">' + icon('sparks') + '</span><em class="num"></em></b></div>' +
      '<div class="mg-stat mg-gain"><span>Awaken now</span><b class="res-sparks"><span class="mg-ico">' + icon('sparks') + '</span><em class="num"></em></b></div>' +
      '<div class="mg-stat mg-limit" hidden><span>At the limit</span><b class="res-sparks"><span class="mg-ico">' + icon('sparks') + '</span><em class="num"></em></b>' +
      '<small class="mg-stat-s">Each Dream you clear doubles the Sparks of every later Awaken.</small></div></div>' +
      '<p class="mg-note" hidden></p>' +
      '<button type="button" class="btn primary mg-awaken-btn"><span>Awaken</span></button>' +
      '<p class="mg-why"></p>';
    var q = function (s) { return c.querySelector(s); };
    var A = P.aw = {
      card: c, reqHead: q('[data-k=head]'), reqTicks: q('[data-k=ticks]'), bar: q('.progress > i'), pct: q('.mg-meter-l b'),
      owned: q('.mg-stat:not(.mg-gain):not(.mg-limit) em'), gain: q('.mg-gain em'), limitBox: q('.mg-limit'), limit: q('.mg-limit em'), note: q('.mg-note'), btn: q('.mg-awaken-btn'), why: q('.mg-why')
    };
    A.headV = A.reqHead.querySelector('.mg-req-v'); A.ticksT = A.reqTicks.querySelector('.mg-req-t'); A.ticksV = A.reqTicks.querySelector('.mg-req-v');
    A.reqHead.querySelector('.mg-tick').innerHTML = icon('check') + icon('lock');
    A.reqTicks.querySelector('.mg-tick').innerHTML = icon('check') + icon('lock');
    A.btn.addEventListener('click', onAwaken);
    return c;
  }

  function awakenInfo(s) {
    var info = null;
    try { info = I.info ? I.info(s, { k: 'awaken' }) : null; } catch (e) { errOnce('info', e); }
    return info || { n: 0, locked: 'Not yet.' };
  }
  function sparkGain(s) { try { return I.layers && I.layers.sparkGain ? I.layers.sparkGain(s) : BN.ZERO; } catch (e) { errOnce('gain', e); return BN.ZERO; } }

  /* also the Clocktower's Awaken button, through ui.askAwaken */
  function onAwaken() {
    var s = I.S;
    if (!s) return;
    var ok = false;
    try { ok = !!I.can(s, { k: 'awaken' }); } catch (e) { errOnce('can', e); }
    if (!ok) {
      toast(awakenInfo(s).locked || 'Not yet.', 'warn');
      emitUi('deny'); haptic('tap');
      var b = P && P.aw && P.aw.btn; if (!b) return; b.classList.remove('is-deny'); void b.offsetWidth; b.classList.add('is-deny');
      return;
    }
    var gain = sparkGain(s), M = {}, kept = ['Journeys', 'Dreams', 'the Menagerie', 'every Spark'];
    try { M = I.mods(s); } catch (e1) { errOnce('mods', e1); }
    if (M.keepMind) kept.push('the Mind');
    if (M.keepSpine) kept.push('the Vertebrae');
    if (M.keepChambers) kept.push('the Chambers');
    if (M.keepWorkshopAw) kept.push('the Workshop, the Masterworks and every fitted auto-buyer');
    var tw = I.tower, hourAt = tw && tw.open(s) && !tw.resting(s) ? tw.hourAt(s) : null, add = hourAt ? tw.swingPreview(s) : BN.ZERO;
    ask('Awaken?', [
      { text: 'You will strike ' + fmt(gain, { int: true }) + (gain.eq(1) ? ' Spark.' : ' Sparks.'), cls: 'mg-ask-big' },
      add.isZero() ? '' : 'The clock swings +' + fmt(add) + ' Strokes, to ' + fmt(s.tower.strokes.add(add)) + ' of ' + fmt(hourAt) + '. Your tower wheels stay, and get stronger.',
      (M.keepWorkshopAw ? 'Gears, Cogs, ' : 'Gears, Cogs, the Workshop, ') + 'Blueprints, the body and everything it breathes, grips, walks and thinks all reset.',
      { text: 'Kept: ' + kept.join(', ') + '.', cls: 'mg-ask-keep' }
    ].filter(Boolean), 'Awaken', true, function () {
      var s2 = I.S;
      if (!I.act(s2, { k: 'awaken' })) toast('Not yet.', 'warn');
    });
  }

  function buildCase(P, i, def) {
    var a = el('article', 'mg-case is-asleep');
    a.setAttribute('data-id', def.id);
    a.innerHTML =
      '<div class="mg-vit"><canvas class="mg-cv" aria-label="' + def.name + '" role="img"></canvas><div class="mg-glass"></div>' +
      '<span class="mg-roman">' + ROMAN[i] + '</span><span class="mg-state"><i></i><b></b></span></div>' +
      '<div class="mg-cbody"><div class="mg-chead"><h3 class="mg-cname"></h3></div><p class="mg-cdesc"></p><div class="mg-cact"></div></div>';
    var cs = { node: a, id: def.id, def: def, owned: null };
    cs.cv = a.querySelector('canvas');
    cs.stateB = a.querySelector('.mg-state b');
    cs.name = a.querySelector('.mg-cname'); cs.desc = a.querySelector('.mg-cdesc');
    cs.name.textContent = def.name; cs.desc.textContent = def.desc;
    cs.item = addItem(cs.cv, 'case', def.id);
    cs.cv.addEventListener('click', function () {
      cs.item.poke = 1; cs.item.dirty = true;
      emitUi('tap'); haptic('tap');
    });
    var bb = ui.buyButton ? ui.buyButton({
      action: function () { return { k: 'creature', id: def.id }; },
      title: 'Wake the ' + def.name,
      desc: function (s) { return 'You hold ' + fmt(s.res.sparks, { int: true }) + (s.res.sparks.eq(1) ? ' Spark' : ' Sparks'); },
      showPct: true
    }) : null;
    cs.buy = bb;
    if (bb) a.querySelector('.mg-cact').appendChild(bb);
    return cs;
  }

  function buildDreams(P) {
    var wrap = el('div', 'mg-dreams');
    var sealed = el('section', 'card mg-sealed');
    sealed.innerHTML = '<div class="mg-seal">' + icon('lock') + '</div><div><h3 class="mg-h">Sleep first</h3><p class="mg-sub">Awaken once, and the Dreams will open. Each one is a harder way to wake the same mechanism.</p></div>';
    var lucid = el('section', 'card mg-lucid');
    var segs = '', i, a0, a1, nd = (B.DREAMS || []).length || 1, step = 360 / nd;
    for (i = 0; i < nd; i++) {
      a0 = (-90 + i * step + step * 0.1) * PI / 180; a1 = (-90 + i * step + step * 0.9) * PI / 180;
      segs += '<path class="mg-seg" d="M' + r2(50 + cos(a0) * 40) + ' ' + r2(50 + sin(a0) * 40) + 'A40 40 0 0 1 ' + r2(50 + cos(a1) * 40) + ' ' + r2(50 + sin(a1) * 40) + '"/>';
    }
    lucid.innerHTML =
      '<div class="mg-rays" aria-hidden="true"></div>' +
      '<div class="mg-ring"><svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><circle class="mg-ring-bed" cx="50" cy="50" r="40"/>' + segs + '</svg><div class="mg-ring-c"><b class="num"></b><span></span></div></div>' +
      '<div class="mg-lucid-t"><div class="mg-kick"></div><h3 class="mg-h"></h3><p class="mg-sub"></p></div>';
    var L = P.lucid = { card: lucid, segs: lucid.querySelectorAll('.mg-seg'), n: lucid.querySelector('.mg-ring-c b'), kick: lucid.querySelector('.mg-kick'), h: lucid.querySelector('.mg-h'), sub: lucid.querySelector('.mg-sub') };
    L.of = lucid.querySelector('.mg-ring-c span');
    P.sealed = sealed;
    wrap.appendChild(sealed); wrap.appendChild(lucid);
    var list = el('div', 'mg-dlist');
    P.tiers = [];
    var lastNeed = -1;
    P.dreamCards = (B.DREAMS || []).map(function (def, k) {
      var need = def.needDone | 0;
      if (need !== lastNeed) {        /* the menu is in tier order: a header opens each tier */
        lastNeed = need;
        var th = el('h4', 'mg-tier', need > 0 ? 'Open at ' + need + ' Dreams cleared' : 'Open after your first Awaken');
        th.setAttribute('data-need', String(need));
        list.appendChild(th);
        P.tiers.push({ node: th, need: need });
      }
      var d = el('article', 'mg-dream is-blocked');
      d.setAttribute('data-id', def.id);
      d.innerHTML =
        '<div class="mg-moon">' + moonSvg(k, B.DREAMS.length) + '</div>' +
        '<div class="mg-dmain"><div class="mg-dtop"><h3 class="mg-dname"></h3><span class="mg-dstate"></span></div><p class="mg-drule"></p>' +
        '<dl class="mg-dfacts"><div class="mg-first"><dt>First</dt><dd>' + icon('check') + '<span></span></dd></div><div><dt>Goal</dt><dd class="mg-goal"></dd></div><div><dt>Reward</dt><dd class="mg-reward"></dd></div></dl>' +
        '<div class="mg-dact"><div class="mg-dbar"><div class="progress"><i></i></div><b class="num"></b></div><p class="mg-dwhy"></p>' +
        '<div class="mg-dbtns"><button type="button" class="btn primary mg-start">Start</button><button type="button" class="btn ghost mg-leave">Leave</button></div>' +
        '<div class="mg-cleared">' + icon('check') + '<span>Reward earned</span></div></div></div>';
      var o = { node: d, def: def, k: k, state: null };
      o.name = d.querySelector('.mg-dname'); o.stateN = d.querySelector('.mg-dstate'); o.rule = d.querySelector('.mg-drule');
      o.goal = d.querySelector('.mg-goal'); o.reward = d.querySelector('.mg-reward'); o.bar = d.querySelector('.progress > i'); o.pct = d.querySelector('.mg-dbar b');
      o.why = d.querySelector('.mg-dwhy'); o.start = d.querySelector('.mg-start'); o.leave = d.querySelector('.mg-leave');
      o.name.textContent = def.name; o.rule.textContent = def.rule;
      o.first = d.querySelector('.mg-first'); o.firstT = o.first.querySelector('span'); o.clearT = d.querySelector('.mg-cleared span');
      o.start.addEventListener('click', function () { onStartDream(o); });
      o.leave.addEventListener('click', function () { onLeave(); });
      list.appendChild(d);
      return o;
    });
    wrap.appendChild(list);
    return wrap;
  }

  function onStartDream(o) {
    var s = I.S, def = o.def;
    if (!s) return;
    var why = null, ok = false;
    try { ok = !!I.can(s, { k: 'dream', id: def.id }); why = I.challenge && I.challenge.reason ? I.challenge.reason(s, 'dream', def.id) : null; } catch (e) { errOnce('dreamcan', e); }
    if (!ok) { toast(why || 'Not yet.', 'warn'); emitUi('deny'); haptic('tap'); return; }
    var deep = !!I.info(s, { k: 'dream', id: def.id }).deep;
    if (deep) ask('Deeper ' + def.name + '?', [
      { text: def.rule, cls: 'mg-ask-rule' },
      'Starting resets like an Awaken and strikes no Sparks. The rule binds you until you reach ' + expStr(def.deep.goalE) + ' Ticks, or leave. No Strokes are made until then.',
      'Your Complications come with you, and can be swapped inside at any time.' + (def.rules.some(function (r) { return r[0] === 'noWorkshop'; }) ? '' : ' Workshop levels count too.'),
      { text: 'Reward: ' + def.deep.reward + ', for good. Your first clear and its reward stay.', cls: 'mg-ask-keep' }
    ], 'Enter the Dream', false, function () {
      if (!I.act(I.S, { k: 'dream', id: def.id })) toast('Not yet.', 'warn');
    });
    else ask(def.name + '?', [
      { text: def.rule, cls: 'mg-ask-rule' },
      'Starting resets like an Awaken and strikes no Sparks now. The rule binds you until you reach ' + expStr(def.goalE) + ' Ticks, or leave.',
      { text: 'Reward: ' + def.reward + '. Each Dream you clear doubles the Sparks of every later Awaken (\u00d7' + B.DREAM_SPARK_MULT + ' each, kept forever). After a clear you may start another Dream at once.', cls: 'mg-ask-keep' }
    ], 'Enter the Dream', false, function () {
      if (!I.act(I.S, { k: 'dream', id: def.id })) toast('Not yet.', 'warn');
    });
  }
  function onLeave() {
    if (!ui.confirm) return;
    ui.confirm('Leave this Dream?', 'The run ends with no reward and the mechanism resets.', 'Leave', { danger: true })
      .then(function (ok) { if (ok && I.act) I.act(I.S, { k: 'leave' }); });
  }

  function buildBeyond(P) {
    var wrap = el('div', 'mg-beyond');
    P.doors = (B.TEASERS || []).map(function (def) {
      var d = el('article', 'mg-door');
      d.setAttribute('data-id', def.id);
      d.innerHTML =
        '<div class="mg-door-art"><canvas class="mg-dcv" role="img" aria-label="A sealed door"></canvas><button type="button" class="mg-lock" aria-label="Locked: ' + def.name + '">' + padlockSvg(def.id) + '</button></div>' +
        '<div class="mg-door-t"><h3 class="mg-dname"></h3><p class="mg-hint"></p><p class="mg-reqline">' + icon('lock') + '<span></span></p></div>';
      d.querySelector('.mg-dname').textContent = def.name;
      d.querySelector('.mg-hint').textContent = def.hint;
      d.querySelector('.mg-reqline span').textContent = def.req;
      var it = addItem(d.querySelector('canvas'), 'door', def.id);
      var o = { node: d, item: it, def: def, hint: d.querySelector('.mg-hint'), req: d.querySelector('.mg-reqline') };
      if (def.id === 'clocktower') buildTowerDoor(o);
      var lock = o.lock = d.querySelector('.mg-lock');
      lock.addEventListener('click', function () {
        lock.classList.remove('is-rattle'); void lock.offsetWidth; lock.classList.add('is-rattle');
        it.rattleAt = nowSec(); it.rattle = 1; it.dirty = true;
        toast('Not yet.', 'warn'); emitUi('deny'); haptic('tap');
      });
      wrap.appendChild(d);
      return o;
    });
    return wrap;
  }

  /* The Clocktower's door: one lamp per Dream, in menu order, lit when it is cleared. Lucid takes the padlock off and the
     whole door becomes the way to the tab. */
  function buildTowerDoor(o) {
    var row = el('div', 'mg-lamps'), dr = B.DREAMS || [];
    row.setAttribute('role', 'img');
    o.lamps = dr.map(function (def) { var l = el('i', 'mg-lamp'); l.title = def.name; row.appendChild(l); return l; });
    o.row = row;
    o.node.querySelector('.mg-door-t').insertBefore(row, o.req);
    o.go = el('button', 'mg-door-go');
    o.go.type = 'button'; o.go.hidden = true;
    o.go.setAttribute('aria-label', 'Go to the Clocktower');
    o.go.addEventListener('click', function () { if (ui.go) ui.go('tower'); });
    o.node.appendChild(o.go);
  }
  function updateDoors(s) {
    P.doors.forEach(function (o) {
      if (!o.lamps) return;
      var done = 0, open = !!(ui.tabState && ui.tabState('tower'));
      (B.DREAMS || []).forEach(function (def, i) {
        var on = !!(s.lucid || (s.dreams && s.dreams.done && s.dreams.done[def.id]));
        if (on) done++;
        setCls(o.lamps[i], 'is-on', on);
      });
      setAttr(o.row, 'aria-label', done + ' of ' + o.lamps.length + ' lamps lit');
      setCls(o.node, 'is-open', open);
      setHidden(o.lock, open); setHidden(o.go, !open);
      if (o.item.open !== open) { o.item.open = open; o.item.dirty = true; }
      setText(o.hint, open ? 'The lamps are lit and the door stands open.' : 'One lamp for each Dream you clear. When all ' + o.lamps.length + ' burn, the door opens.');
      setText(o.req.querySelector('span'), open ? 'Go to the Clocktower' : done + ' of ' + o.lamps.length + ' lamps lit');
      if (o.req._open !== open) { o.req._open = open; o.req.querySelector('.ico').style.display = open ? 'none' : ''; }
    });
  }

  function buildLocked(P) {
    var sec = el('section', 'mg-locked');
    var grid = el('div', 'mg-lgrid');
    IDS.forEach(function (id) {
      var cell = el('div', 'mg-lcell'), cv = el('canvas', 'mg-lcv');
      cell.appendChild(cv); grid.appendChild(cell);
      addItem(cv, 'sil', id);
    });
    sec.appendChild(grid);
    var fr = el('div', 'mg-frost');
    fr.innerHTML = '<div class="mg-frost-in"><div class="mg-seal">' + icon('lock') + '</div><h2 class="mg-h">The Menagerie sleeps</h2><p class="mg-sub">Build the Head, or Awaken, to open it.</p></div>';
    sec.appendChild(fr);
    return sec;
  }

  /* ====================================================================
     PANEL: updating from state, mounting, registering
     ==================================================================== */
  var P = null;

  function updateAwaken(s) {
    var A = P.aw, parts = B.PARTS ? B.PARTS.length : 7, built = s.built || 0, headOk = built >= parts;
    setCls(A.reqHead, 'is-ok', headOk);
    setText(A.headV, headOk ? 'Built' : built + ' of ' + parts);
    var lg = s.res.ticks.l1p(), p = clamp(lg / B.CAP_E, 0, 1), tOk = s.res.ticks.log10() >= B.CAP_E - 1e-6;
    setCls(A.reqTicks, 'is-ok', tOk);
    setText(A.ticksT, capLabel() + ' Ticks');
    setText(A.ticksV, fmt(s.res.ticks));
    setVar(A.bar, '--p', r2(p * 100) + '%');
    setText(A.pct, tOk ? '100%' : min(99, Math.floor(p * 100)) + '%');
    setText(A.owned, fmt(s.res.sparks, { int: true }));
    var gain = sparkGain(s), zero = gain.isZero();
    setText(A.gain, zero ? '+0' : '+' + fmt(gain, { int: true }));
    setCls(A.gain.parentNode.parentNode, 'is-zero', zero);
    /* what the next Awaken pays if you wait for the limit (and, in a Dream, if you clear it): the Spark preview, before Lucid takes over */
    var inDream = false;
    try { var ac = I.challenge && I.challenge.active ? I.challenge.active(s) : null; inDream = !!(ac && ac.kind === 'dream'); } catch (e2) { errOnce('active', e2); }
    var pv = null;
    try { pv = !s.lucid && I.layers && I.layers.sparkPreview ? I.layers.sparkPreview(s, inDream) : null; } catch (e3) { errOnce('preview', e3); }
    setHidden(A.limitBox, !pv);
    if (pv) setText(A.limit, '+' + fmt(pv, { int: true }));
    var info = awakenInfo(s), can = !!(info.n > 0 && !info.locked);
    setCls(A.btn, 'is-disabled', !can); setCls(A.btn, 'afford', can); setAttr(A.btn, 'aria-disabled', can ? 'false' : 'true');
    setCls(A.card, 'is-ready', can);
    setText(A.why, can ? 'The mechanism is at its limit. It is ready to wake.' : (info.locked || ''));
    setHidden(A.note, !s.lucid);
    setText(A.note, 'Lucid: past ' + capLabel() + ', every ×1e' + B.SPARK_DIV + ' Ticks multiplies the Sparks you strike by 10.');
  }

  function updateCases(s) {
    var awake = 0;
    P.cases.forEach(function (cs) {
      var owned = !!(s.creatures && s.creatures[cs.id]);
      if (owned) awake++;
      if (cs.owned !== owned) {
        cs.owned = owned; cs.item.owned = owned; cs.item.dirty = true;
        setCls(cs.node, 'is-awake', owned); setCls(cs.node, 'is-asleep', !owned);
        setText(cs.stateB, owned ? 'Awake' : 'Asleep');
        if (cs.buy) setHidden(cs.buy, owned);
        cs.cv.setAttribute('aria-label', cs.def.name + (owned ? ', awake' : ', asleep under glass'));
      }
      if (!owned && cs.buy) cs.buy.update(s);
    });
    setText(P.count, awake + ' of ' + P.cases.length + ' awake');
  }

  /* deep: the card is about the deeper Dream (Hour VIII): open again, underway or cleared as well. The one underway comes first: a deeper
     Dream's first clear is on record already */
  function dreamStateOf(s, def) {
    var act = null, inf = null;
    try { act = I.challenge && I.challenge.active ? I.challenge.active(s) : null; } catch (e) { errOnce('active', e); }
    if (act && act.kind === 'dream' && act.def.id === def.id) return { st: 'active', deep: !!act.deep };
    var done = !!(s.dreams && s.dreams.done && s.dreams.done[def.id]);
    try { inf = I.info(s, { k: 'dream', id: def.id }); } catch (e1) { errOnce('reason', e1); }
    if (done && !(inf && inf.deep)) return { st: 'done', deep: !!(I.tower && I.tower.deepOpen(s) && s.dreams.deep[def.id]) };
    return !inf || inf.locked ? { st: 'blocked', why: inf ? inf.locked : 'Not yet', deep: done } : { st: 'open', deep: done };
  }

  function updateDreams(s) {
    var awakened = ((s.counts && s.counts.awakens) || 0) >= 1;
    setHidden(P.sealed, awakened);
    setHidden(P.lucid.card, !awakened);
    setHidden(P.dlist, !awakened);
    if (!awakened) return;
    var done = 0, activeK = -1, mult = B.DREAM_SPARK_MULT, below = !!(I.tower && I.tower.deepOpen(s));
    P.dreamCards.forEach(function (o) {
      var d = dreamStateOf(s, o.def), st = d.st;
      if (s.dreams.done[o.def.id]) done++;
      if (st === 'active') activeK = o.k;
      if (o.state !== st + d.deep) {
        o.state = st + d.deep;
        ['done', 'active', 'open', 'blocked'].forEach(function (k) { o.node.classList.toggle('is-' + k, k === st); });
        setCls(o.node, 'is-deep', d.deep); setCls(o.node, 'is-deepdone', d.deep && st === 'done');
        setText(o.stateN, st === 'done' ? (d.deep ? 'Both cleared' : 'Cleared') : st === 'active' ? 'Underway' : st === 'open' ? (d.deep ? 'Open again' : 'Open') : d.deep ? 'Waiting' : 'Sealed');
        /* the first goal and what it gave stay on the card, and the deeper ones take the rows of what is on offer */
        var from = d.deep ? o.def.deep : o.def, first = ' · every later Awaken: Sparks ×' + mult;
        setHidden(o.first, !d.deep);
        setText(o.firstT, 'Cleared at ' + expStr(o.def.goalE) + ' Ticks: ' + o.def.reward + ', and Sparks ×' + mult);
        setText(o.goal, expStr(from.goalE) + ' Ticks'); setText(o.reward, from.reward + (d.deep ? '' : first));
        setText(o.start, d.deep ? 'Dream deeper' : 'Start');
        setText(o.clearT, d.deep ? 'Both rewards earned' : 'Reward earned');
      }
      if (st === 'active') {
        var p = 0;
        try { p = I.challenge.progress(s); } catch (e) { errOnce('progress', e); }
        p = clamp(p || 0, 0, 1);
        setVar(o.bar, '--p', r2(p * 100) + '%');
        setText(o.pct, Math.floor(p * 100) + '%');
      }
      setText(o.why, st === 'blocked' ? d.why : '');
      setCls(o.start, 'is-disabled', st === 'blocked'); setAttr(o.start, 'aria-disabled', st === 'blocked' ? 'true' : 'false');
    });
    P.tiers.forEach(function (tr) { setHidden(tr.node, below); setCls(tr.node, 'is-locked', done < tr.need); });
    var L = P.lucid, total = P.dreamCards.length;
    for (var i = 0; i < L.segs.length; i++) {
      setCls(L.segs[i], 'is-on', i < total && !!(below ? s.dreams.deep : s.dreams.done)[B.DREAMS[i].id]);
      setCls(L.segs[i], 'is-now', i === activeK);
    }
    var dp = below ? I.tower.deepCount(s) : null;
    setText(L.n, String(dp ? dp.n : done)); setText(L.of, 'of ' + total);
    setCls(L.card, 'is-lucid', !!s.lucid);
    if (dp) {
      setText(L.kick, 'Deeper Dreams');
      setText(L.h, dp.n < dp.of ? 'Every Dream opens again.' : 'Every Dream is cleared twice.');
      setText(L.sub, dp.n < dp.of ? 'The same rule, a farther goal, and one reward each for the Clocktower. What you earned the first time stays.' : 'Their rewards work in the Clocktower for good.');
    } else if (s.lucid) {
      setText(L.kick, 'Lucid');
      setText(L.h, 'The cap is gone.');
      setText(L.sub, 'Ticks climb without limit now, and every Dream you cleared still doubles the Sparks of every later Awaken.');
    } else {
      setText(L.kick, 'The way to Lucid');
      setText(L.h, done ? done + ' of ' + total + ' Dreams cleared' : total + ' Dreams wait');
      setText(L.sub, 'Clear all of them and the Tick cap lifts for good. Each clear doubles the Sparks of every later Awaken' + (done ? ' (×' + fmt(Math.pow(mult, done), { int: true }) + ' now).' : '.'));
    }
  }

  function updateLockedView(s) {
    var locked = isLocked(s);
    setHidden(P.lockedView, !locked);
    setHidden(P.mainView, locked);
    return locked;
  }

  function wakeCreature(id) {
    if (!P) return;
    var cs = null;
    P.cases.forEach(function (c) { if (c.id === id) cs = c; });
    if (!cs) return;
    cs.item.wake = nowSec(); cs.item.dirty = true;
    toast('The ' + cs.def.name + ' wakes.', 'gold');
    try {
      var r = cs.cv.getBoundingClientRect();
      if (I.fx && I.fx.burst && r.width) I.fx.burst(r.left + r.width / 2, r.top + r.height * 0.45, { n: 48, color: '#d9c8ff', speed: 240, life: 1.3 });
    } catch (e) { errOnce('burst', e); }
  }

  function mount(root) {
    if (P) return;
    P = { root: root, cases: [] };
    root.classList.add('mg-panel');
    setupObservers(root);
    eng.reduced = REDUCED = isReduced();
    var wrap = el('div', 'mg');
    root.appendChild(wrap);

    P.lockedView = buildLocked(P);
    wrap.appendChild(P.lockedView);
    var main = P.mainView = el('div', 'mg-main');
    wrap.appendChild(main);

    main.appendChild(buildAwaken(P));

    var h1 = el('h2', 'section-title'); h1.appendChild(el('span', '', 'The Menagerie'));
    main.appendChild(h1);
    P.count = el('p', 'mg-count num', '');
    main.appendChild(P.count);
    var cases = el('div', 'mg-cases');
    (B.CREATURES || []).forEach(function (def, i) { var cs = buildCase(P, i, def); P.cases.push(cs); cases.appendChild(cs.node); });
    main.appendChild(cases);

    var h2 = P.dreamsH = el('h2', 'section-title'); h2.appendChild(el('span', '', 'Dreams'));
    main.appendChild(h2);
    var dr = buildDreams(P);
    P.dlist = dr.querySelector('.mg-dlist');
    main.appendChild(dr);

    var h3 = el('h2', 'section-title'); h3.appendChild(el('span', '', 'Beyond'));
    main.appendChild(h3);
    main.appendChild(buildBeyond(P));

    I.on('buy', function (e) { if (e && e.k === 'creature') wakeCreature(e.id); });
    I.on('lucid', function () {
      var c = P.lucid.card; c.classList.remove('mg-pop'); void c.offsetWidth; c.classList.add('mg-pop');
    });
    var s = I.S;
    if (s) update(s);
  }

  function update(s) {
    if (!P || !s) return;
    try {
      eng.reduced = REDUCED = isReduced();
      if (updateLockedView(s)) return;
      updateAwaken(s);
      updateCases(s);
      updateDreams(s);
      updateDoors(s);
    } catch (e) { errOnce('update', e); }
  }

  ui.askAwaken = onAwaken;
  ui.panels.menagerie = {
    mount: mount,
    update: update,
    onShow: function () {
      eng.shown = true; eng.reduced = REDUCED = isReduced();
      eng.items.forEach(function (it) { sizeItem(it); });
      run();
    },
    /* from the goal strip and the Clocktower: the Dream underway, else the head of the Dreams */
    go: function (sub) {
      if (sub !== 'dreams' || !P || !I.S) return;
      update(I.S);                                                       // a hidden panel is not kept up to date: settle its height first
      var n = P.dreamsH;
      P.dreamCards.forEach(function (o) { if (o.node.classList.contains('is-active')) n = o.node; });
      function to() { if (n.getClientRects().length) P.root.scrollTop += n.getBoundingClientRect().top - P.root.getBoundingClientRect().top - 8; }
      to(); setTimeout(to, 60);                                          // again once the cards above have their live figures in
    },
    onHide: function () { eng.shown = false; halt(); dropLayers(); }
  };

  /* ====================================================================
     RENDERING A CASE: backdrop + creature, or the silhouette under glass
     ==================================================================== */
  var IDS = ['moth', 'beetle', 'owl', 'fox', 'hare', 'whale'];
  var silCache = {}, silCount = 0;
  function silhouette(id, pw, ph) {
    var key = id + '|' + pw + 'x' + ph;
    if (silCache[key]) return silCache[key];
    if (silCount > 18) { silCache = {}; silCount = 0; }
    var a = ART[id], k = pw / W;
    var s1 = doc.createElement('canvas'); s1.width = pw; s1.height = ph;
    var x = s1.getContext('2d');
    x.setTransform(k, 0, 0, k, 0, 0);
    a.draw(x, a.still == null ? 1.1 : a.still, { poke: 0, lit: 0, still: true });
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    var g = x.createLinearGradient(0, 0, 0, ph);
    g.addColorStop(0, 'rgba(18,20,34,.93)'); g.addColorStop(1, 'rgba(6,5,10,.95)');
    x.fillStyle = g; x.fillRect(0, 0, pw, ph);
    var s2 = doc.createElement('canvas'); s2.width = pw; s2.height = ph;
    var y = s2.getContext('2d');
    y.shadowColor = 'rgba(130,170,255,.55)'; y.shadowBlur = 6 * k; y.drawImage(s1, 0, 0);
    y.shadowColor = 'transparent'; y.shadowBlur = 0; y.drawImage(s1, 0, 0);
    silCache[key] = s2; silCount++;
    return s2;
  }

  /* draws the case for creature `id` into a context already scaled to the 320x180 box */
  function paintCase(c, id, t, o) {
    var a = ART[id];
    if (!a) return;
    backdrop(c, t, { plinth: a.plinth !== false, tint: a.tint, cx: a.cx, shadow: a.shadow });
    a.draw(c, t, { poke: o.poke || 0, lit: o.lit == null ? 1 : o.lit });
  }

  I.menagerie = I.menagerie || {};
  I.menagerie.ids = IDS.slice();
  I.menagerie.stats = I.menagerie.stats || { draws: 0 };
  /* public: draw creature `id` (owned look, or `o.owned === false` for the glassed silhouette) into ctx at w x h CSS px */
  I.menagerie.draw = function (id, ctx, w, h, t, o) {
    o = o || {};
    var dpr = o.dpr || 1, k = w / W, a = ART[id];
    if (!a) return false;
    ctx.save();
    ctx.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
    if (o.owned === false) {
      backdrop(ctx, t, { plinth: a.plinth !== false, tint: a.tint, cx: a.cx, shadow: a.shadow });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(silhouette(id, Math.round(w * dpr), Math.round(h * dpr)), 0, 0);
    } else paintCase(ctx, id, t, o);
    ctx.restore();
    return true;
  };

})(globalThis.IDOL = globalThis.IDOL || {});
