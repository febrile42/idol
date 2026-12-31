/* idol — the Clocktower dial. Lane: art. CLOCKTOWER.md §7.
   I.dial.paint(ctx, w, h, view, t): a brass and enamel tower dial, centred in w x h (a square is ideal).
   view = { hour, built, progress, quarterPos, quarterOpen, swingT } and, optional:
     slots          the open Complication slots in order, each null (empty) or { id, wear 0..1, strength, still }; none: backing gears only.
                    Each has a seat of its own in the open centre: three o'clock, then nine, then twelve
     moon           { phase 0..1 }, 0 the new moon and 0.5 the full one; moonFrom = the phase the last swing turned it from
     wind, windFrom how far the coming swing has wound up, and how far the last one had
     chimeT         seconds since the last Overhaul the Repeater answers
     spare          a Complication is owned and not mounted: an empty seat breathes
     progressFrom   the hand sweeps from here to `progress` over the first moment of swingT
     quarterNext    the next swing is the quarter (default: quarterPos is the last pip)
     reducedMotion  default: the player's setting
     lit            how many Hours glow (default `hour`; the Strike scene lights them bell by bell)
     hot, hotK      an Hour (0-based) being forged, 0..1
     density        device px per css px, for a caller that is animating its scale (else read from the transform)
   t = seconds.
   No DOM reads, no game state. Everything that does not move is drawn once into an offscreen face; a frame is a few
   blits and arcs. Inside, the dial is drawn in units of a hundredth of its radius. */
(function (I) {
  'use strict';

  var PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, min = Math.min, max = Math.max, exp = Math.exp;
  var SERIF = '"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif';
  var ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  var SYMS = ['pendulum', 'slot', 'bells', 'changes', 'slot2', 'procession', 'ninth', 'dreams', 'watch', 'slot3', 'roof', 'midnight'];

  /* geometry, in units of R / 100 */
  var EXT = 103;                    // half the sprite: the rim plus its soft edge
  var R_MED = 65, MED = 13;       // medallion ring and medallion radius
  var R_IN = 47;                    // the open centre
  /* the seats: right first, since the hand spends most of an Hour on the left; twelve last, since it rests there */
  var SEATS = [8, 172, 270].map(function (d) { return [cos(d * PI / 180) * 26.5, sin(d * PI / 180) * 26.5]; });
  var SEAT = 16.5, WELL_R = 13.6;   // a seat's bezel and the well inside it
  var ROD = 24.5, BOB = 7.4;
  var R_PIP = 41.5, PIP = 3;
  var ARC_R = 90.2;                 // the progress groove
  var MAXPX = 1100;                 // widest face, device px
  /* motion */
  var OMEGA = 3.3, KICK = 0.42, DAMP = 7, IDLE = 0.035;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function sm(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function angOf(i) { return (i + 1) * TAU / 12 - PI / 2; }      // Hour i (0-based) on the ring

  function canvas(w, h) {
    w = max(1, Math.ceil(w)); h = max(1, Math.ceil(h));
    if (typeof document !== 'undefined') { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
    return new OffscreenCanvas(w, h);
  }
  /* a canvas whittled to units: origin at (ox, oy), `k` device px a unit */
  function unitCanvas(wU, hU, ox, oy, k) {
    var c = canvas(wU * k, hU * k), g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, ox * k, oy * k);
    g.lineCap = 'round'; g.lineJoin = 'round';
    c.wU = c.width / k; c.hU = c.height / k; c.ox = ox; c.oy = oy;
    return { c: c, g: g };
  }
  function blit(g, s, x, y) { g.drawImage(s, (x || 0) - s.ox, (y || 0) - s.oy, s.wU, s.hU); }

  function disc(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
  function annulus(g, r0, r1) { g.beginPath(); g.arc(0, 0, r1, 0, TAU); g.arc(0, 0, r0, 0, TAU, true); }
  function radial(g, x, y, r0, r1, stops, fx, fy) {
    var gr = g.createRadialGradient(fx == null ? x : fx, fy == null ? y : fy, r0, x, y, r1), i;
    for (i = 0; i < stops.length; i += 2) gr.addColorStop(stops[i], stops[i + 1]);
    return gr;
  }
  function linear(g, x0, y0, x1, y1, stops) {
    var gr = g.createLinearGradient(x0, y0, x1, y1), i;
    for (i = 0; i < stops.length; i += 2) gr.addColorStop(stops[i], stops[i + 1]);
    return gr;
  }
  /* turned metal: bright where the key light (upper left) and its reflection fall */
  function turned(g, hi, mid, lo) {
    if (!g.createConicGradient) return linear(g, -70, -80, 70, 80, [0, hi, 0.45, mid, 1, lo]);
    var gr = g.createConicGradient(-PI * 0.75, 0, 0);
    gr.addColorStop(0, hi); gr.addColorStop(0.1, mid); gr.addColorStop(0.24, lo); gr.addColorStop(0.36, mid);
    gr.addColorStop(0.5, hi); gr.addColorStop(0.6, mid); gr.addColorStop(0.76, lo); gr.addColorStop(0.9, mid); gr.addColorStop(1, hi);
    return gr;
  }
  function cogPath(g, x, y, r, n, h, rot) {
    var st = TAU / n, k, a;
    g.beginPath();
    for (k = 0; k < n; k++) {
      a = rot + k * st;
      g.lineTo(x + cos(a - st * 0.3) * r, y + sin(a - st * 0.3) * r);
      g.lineTo(x + cos(a - st * 0.14) * (r + h), y + sin(a - st * 0.14) * (r + h));
      g.lineTo(x + cos(a + st * 0.14) * (r + h), y + sin(a + st * 0.14) * (r + h));
      g.lineTo(x + cos(a + st * 0.3) * r, y + sin(a + st * 0.3) * r);
    }
    g.closePath();
  }

  /* ------------------------------------------------------------------ the twelve symbols
     Each fits a circle of radius 10 and uses only the current stroke and fill (one ink). */
  function ln(g, p) { g.beginPath(); g.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }
  function ringS(g, x, y, r) { disc(g, x, y, r); g.stroke(); }
  function dot(g, x, y, r) { disc(g, x, y, r); g.fill(); }
  function star4(g, x, y, r, w) {
    g.beginPath(); g.moveTo(x, y - r);
    g.quadraticCurveTo(x + w, y - w, x + r, y); g.quadraticCurveTo(x + w, y + w, x, y + r);
    g.quadraticCurveTo(x - w, y + w, x - r, y); g.quadraticCurveTo(x - w, y - w, x, y - r); g.closePath(); g.fill();
  }
  var DRAW = {
    pendulum: function (g) {                    // a bob mid-swing, and where it swung from
      ln(g, [-4.5, -8.6, 4.5, -8.6]);
      ln(g, [0, -8.6, 3.3, 1.4]); dot(g, 4.3, 4.3, 3.7);
      var lw = g.lineWidth; g.lineWidth = lw * 0.62;
      ln(g, [0, -8.6, -3.7, 2.2]); ringS(g, -4.6, 4.8, 2.4); g.lineWidth = lw;
    },
    slot: function (g) {                        // one subdial, its hand set where you like
      ringS(g, 0, 0, 8.6); ln(g, [0, 0, 2.9, -3.6]); dot(g, 0, 0, 1.6);
      for (var k = 0; k < 4; k++) { var a = k * PI / 2; dot(g, cos(a) * 5.6, sin(a) * 5.6, 0.95); }
    },
    bells: function (g) {                       // a bell and its four quarters
      g.beginPath(); g.moveTo(-6.8, 3.2);
      g.bezierCurveTo(-4.2, 1.2, -4.8, -7.2, 0, -7.2); g.bezierCurveTo(4.8, -7.2, 4.2, 1.2, 6.8, 3.2); g.closePath(); g.fill(); g.stroke();
      ln(g, [0, -7.2, 0, -9.2]);
      for (var k = 0; k < 4; k++) dot(g, -5.1 + k * 3.4, 7.6, 1.25);
    },
    changes: function (g) {                     // two bells on crossed ropes, changing places
      var lw = g.lineWidth; g.lineWidth = lw * 0.6; ln(g, [-5.4, -9.2, 5, 0]); ln(g, [5.4, -9.2, -5, 0]); g.lineWidth = lw;
      function bl(x) { g.beginPath(); g.moveTo(x - 4.3, 6); g.bezierCurveTo(x - 2.2, 4.4, x - 3.8, -1.8, x, -1.8); g.bezierCurveTo(x + 3.8, -1.8, x + 2.2, 4.4, x + 4.3, 6); g.closePath(); g.fill(); dot(g, x, 8.1, 1.3); }
      bl(-5); bl(5);
    },
    slot2: function (g) {                       // two subdials, linked
      ringS(g, -3.4, 0, 5.4); ringS(g, 3.4, 0, 5.4); dot(g, -4.6, 0, 1.1); dot(g, 4.6, 0, 1.1);
    },
    procession: function (g) {                  // figures filing out along a track
      g.beginPath(); g.arc(0, 15, 12.4, -PI * 0.5 - 0.78, -PI * 0.5 + 0.78); g.stroke();
      function fig(x, y, s) { dot(g, x, y - 5.4 * s, 1.9 * s); g.beginPath(); g.moveTo(x - 2.3 * s, y); g.quadraticCurveTo(x, y - 7 * s, x + 2.3 * s, y); g.closePath(); g.fill(); }
      fig(0, 0.6, 1.25); fig(-6.4, 2.8, 0.95); fig(6.4, 2.8, 0.95);
    },
    ninth: function (g) {                       // a nine-toothed gear
      cogPath(g, 0, 0, 6.2, 9, 2.6, -PI / 2); g.stroke(); ringS(g, 0, 0, 2.3);
    },
    dreams: function (g) {                      // a closed eye under a small moon
      g.beginPath(); g.moveTo(-8.6, 0.4); g.quadraticCurveTo(0, 7.6, 8.6, 0.4); g.stroke();
      ln(g, [-5.4, 3.3, -6.8, 6]); ln(g, [0, 4.4, 0, 7.6]); ln(g, [5.4, 3.3, 6.8, 6]);
      g.beginPath(); g.arc(0, -4.6, 3.7, -PI * 0.28, PI * 1.1); g.quadraticCurveTo(0.2, -4.2, 2.35, -7.4); g.closePath(); g.fill();
    },
    watch: function (g) {                       // the watchman's lantern
      g.beginPath(); g.arc(0, -6.6, 2.6, PI, 0); g.stroke();
      ln(g, [-4.6, -4.8, 4.6, -4.8]); ln(g, [-5.2, 8, 5.2, 8]); ln(g, [-4, -4.8, -4.6, 8]); ln(g, [4, -4.8, 4.6, 8]);
      g.beginPath(); g.moveTo(0, -2.6); g.quadraticCurveTo(3.6, 2.4, 0, 5.2); g.quadraticCurveTo(-3.6, 2.4, 0, -2.6); g.fill();
    },
    slot3: function (g) {                       // three subdials, a trefoil
      ringS(g, 0, -3.7, 4.3); ringS(g, -3.7, 3, 4.3); ringS(g, 3.7, 3, 4.3); dot(g, 0, 0.8, 1.1);
    },
    roof: function (g) {                        // a dome parting on a star
      g.beginPath(); g.moveTo(-8.4, 7.4); g.lineTo(-8.4, 3.4); g.quadraticCurveTo(-8, -4, -3.6, -6); g.lineTo(-3.6, 7.4); g.closePath(); g.stroke();
      g.beginPath(); g.moveTo(8.4, 7.4); g.lineTo(8.4, 3.4); g.quadraticCurveTo(8, -4, 3.6, -6); g.lineTo(3.6, 7.4); g.closePath(); g.stroke();
      star4(g, 0, -4.4, 4.6, 0.8);
    },
    midnight: function (g) {                    // both hands upright in a star
      for (var k = 0; k < 8; k++) { var a = k * PI / 4, r0 = 6.2, r1 = k % 2 ? 7.8 : 9.4; if (k !== 6) ln(g, [cos(a) * r0, sin(a) * r0, cos(a) * r1, sin(a) * r1]); }
      g.beginPath(); g.moveTo(0, -9.8); g.lineTo(2, 0); g.lineTo(0, 3.4); g.lineTo(-2, 0); g.closePath(); g.fill();
      ringS(g, 0, 0, 4.1);
    }
  };
  function symKey(i) {
    if (typeof i === 'string') return DRAW[i] ? i : 'pendulum';
    var hs = I.BAL && I.BAL.TOWER && I.BAL.TOWER.HOURS, k = hs && hs[i] && hs[i].sym;
    return DRAW[k] ? k : SYMS[clamp(i | 0, 0, 11)];
  }
  /* one symbol in one ink, radius r (for lists and headings too) */
  function symbol(g, i, x, y, r, ink, weight) {
    g.save();
    g.translate(x, y); g.scale(r / 10, r / 10);
    g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = weight || 1.7;
    g.strokeStyle = g.fillStyle = ink || '#e9c46a';
    DRAW[symKey(i)](g);
    g.restore();
  }

  /* ------------------------------------------------------------------ the six creatures of the Procession
     The Menagerie's animals (35-menagerie) cut down to what reads at 40 px, in the same enamels. Each fits a circle of radius 10 and faces left,
     the way it crosses the dial. */
  function path(g, p) {                                            // [x, y, then quadratic (cx, cy, x, y) ...], closed
    g.beginPath(); g.moveTo(p[0], p[1]);
    for (var i = 2; i < p.length; i += 4) g.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]);
    g.closePath();
  }
  var EDGE = '#150b03', GOLD = '#f4cf72';
  function enamel(g, fill) { g.fillStyle = fill; g.fill(); g.lineWidth = 0.55; g.strokeStyle = EDGE; g.stroke(); }
  function gemEye(g, x, y, r, c) { dot0(g, x, y, r + 0.45, EDGE); dot0(g, x, y, r, c); }
  function dot0(g, x, y, r, c) { disc(g, x, y, r); g.fillStyle = c; g.fill(); }
  function wire(g, p, w, c) { g.lineWidth = w + 0.8; g.strokeStyle = EDGE; ln(g, p); g.lineWidth = w; g.strokeStyle = c || GOLD; ln(g, p); }
  var CREATURE = {
    moth: function (g) {
      for (var k = -1; k < 2; k += 2) {
        g.save(); g.scale(k, 1);
        path(g, [0.6, 0.6, 5, -0.4, 6.8, 3, 7.6, 7.2, 4.4, 7.8, 1.6, 6.6, 0.6, 0.6]); enamel(g, linear(g, 0, 0, 5, 8, [0, '#7fe3d2', 0.5, '#3a8fc8', 1, '#4a3aa8']));
        path(g, [0.6, 0.8, 2, -5.4, 7.6, -7.2, 10.4, -7, 9.4, -2.6, 7.4, 1.8, 0.6, 0.8]); enamel(g, linear(g, 0, 0, 9, -7, [0, '#e6dcff', 0.4, '#a98bff', 1, '#6a5be0']));
        dot0(g, 6.7, -3.8, 1.5, GOLD); dot0(g, 6.7, -3.8, 0.8, '#c8402a'); dot0(g, 4.2, 4.7, 1.1, '#7ff3df');
        g.beginPath(); g.moveTo(0.4, -4.6); g.quadraticCurveTo(1, -8.2, 3.6, -8.6); g.lineWidth = 0.7; g.strokeStyle = GOLD; g.stroke();
        g.restore();
      }
      g.beginPath(); g.ellipse(0, 1, 1.35, 5.6, 0, 0, TAU); enamel(g, GOLD); dot0(g, 0, -4.4, 1.5, '#7fe3d2');
    },
    beetle: function (g) {
      wire(g, [-3.4, 1.6, -5.4, 6.6], 0.9); wire(g, [0.6, 2, -0.4, 6.8], 0.9); wire(g, [4.4, 2, 6.8, 6.6], 0.9);
      wire(g, [-7.4, -1, -8.6, -4.6, -6.6, -6.4], 0.9);
      path(g, [-2.6, 1.8, -2.4, -6.6, 3.8, -6.4, 9.8, -5.6, 9.6, 0.6, 6, 4.4, 0.6, 3.8, -2, 3.4, -2.6, 1.8]); enamel(g, linear(g, -1, -6, 8, 4, [0, '#7fe3d2', 0.45, '#2f6fd0', 1, '#4a3aa8']));
      g.beginPath(); g.moveTo(-2.2, 0.8); g.quadraticCurveTo(3, -2.4, 9.2, 0.4); g.lineWidth = 0.6; g.strokeStyle = GOLD; g.stroke();
      g.beginPath(); g.ellipse(-4.2, -0.6, 2.7, 3, 0, 0, TAU); enamel(g, linear(g, -6, -4, -3, 3, [0, '#b4f7ea', 0.5, '#3fb8a6', 1, '#14695e']));
      disc(g, -7.4, 0.6, 2); enamel(g, GOLD); gemEye(g, -7.8, 0.2, 0.6, '#3fe07a'); dot0(g, 4, -2.8, 1.1, GOLD);
    },
    owl: function (g) {
      path(g, [-5, -6, -6.4, -9.2, -5.6, -9.9, -3, -8.6, 0, -8.2, 3, -8.6, 5.6, -9.9, 6.4, -9.2, 5, -6, 8.2, 2, 4.6, 7.4, 0, 10.4, -4.6, 7.4, -8.2, 2, -5, -6]);
      enamel(g, linear(g, -6, -9, 6, 9, [0, '#5fd8c4', 0.5, '#2c9385', 1, '#0f4a44']));
      g.beginPath(); g.ellipse(0, 3.4, 3.4, 4.6, 0, 0, TAU); enamel(g, '#ebe0c8');
      g.lineWidth = 0.55; g.strokeStyle = '#9d8a63'; ln(g, [-2.4, 2.2, 0, 3.4, 2.4, 2.2]); ln(g, [-2.6, 4.6, 0, 5.8, 2.6, 4.6]);
      for (var k = -1; k < 2; k += 2) { disc(g, k * 2.7, -4.2, 2.9); enamel(g, '#fff0bd'); dot0(g, k * 2.6, -4.2, 1.75, '#f0901e'); dot0(g, k * 2.5, -4.2, 0.95, EDGE); wire(g, [k * 1.6, 8.6, k * 1.6, 9.6], 0.9); }
      path(g, [-0.9, -3, 0, -3.8, 0.9, -3, 0.5, -1.4, 0, -0.8, -0.5, -1.4, -0.9, -3]); enamel(g, GOLD);
    },
    fox: function (g) {
      wire(g, [-1.6, 3, -2, 7.4], 1.2); wire(g, [4, 3, 4.8, 7.4], 1.2);
      path(g, [3.6, 1.4, 7, 1.4, 6.6, -3, 6.2, -7.6, 9.2, -8.2, 11.4, -3, 8.6, 1.4, 6.6, 4.2, 3.6, 1.4]); enamel(g, linear(g, 8, -8, 6, 3, [0, '#fff3dc', 0.34, '#fbe2c0', 0.4, '#f07a52', 1, '#b83a20']));
      path(g, [-4.6, -1.6, 0, -2.4, 4.4, -1, 7, 1.4, 5.4, 4, 1, 4.8, -2.8, 4.2, -5, 2, -4.6, -1.6]); enamel(g, linear(g, 0, -2, 0, 5, [0, '#ff9a70', 0.5, '#e2593b', 1, '#8f2a14']));
      path(g, [-5, -4.4, -5, -8.4, -3.4, -9.4, -1.4, -7, -2, -4, -5, -4.4]); enamel(g, '#e2593b'); dot0(g, -3.5, -6.2, 0.7, '#7fe3d2');
      path(g, [-10, -0.8, -7.6, -4.6, -4.6, -5.4, -1.4, -5.2, -1.4, -2.4, -2, 0.8, -5, 0.6, -7.6, 0.6, -10, -0.8]); enamel(g, linear(g, 0, -5, 0, 1, [0, '#ff9a70', 0.55, '#e2593b', 0.6, '#fff3dc', 1, '#ebd3b0']));
      dot0(g, -9.7, -1, 0.7, EDGE); gemEye(g, -5.4, -3, 0.7, '#ffd36a'); dot0(g, 2.6, 1.4, 1.7, GOLD); dot0(g, 2.6, 1.4, 0.7, EDGE);
    },
    hare: function (g) {
      path(g, [-3, -4, -3.8, -9.6, -1.8, -10, 0.6, -9, -0.4, -3.6, -3, -4]); enamel(g, '#f6ecd8');
      path(g, [-5, -3.6, -7.2, -8.8, -5.4, -9.8, -3, -9, -2.6, -3.6, -5, -3.6]); enamel(g, '#f6ecd8'); g.lineWidth = 1; g.strokeStyle = '#e0707f'; ln(g, [-5, -8, -4, -4.6]);
      dot0(g, 8.2, 4.8, 1.9, EDGE); dot0(g, 8.2, 4.8, 1.4, '#ffffff');
      wire(g, [-3.2, 2, -3.6, 7.4], 1.2);
      path(g, [-3.6, 1, -1, -2.6, 3, -2.2, 8.4, -1.4, 8.4, 4, 8, 8, 3, 7.8, -2.4, 8, -3.6, 1]); enamel(g, linear(g, 0, -2, 2, 8, [0, '#ffffff', 0.5, '#ebe0c8', 1, '#a8956a']));
      disc(g, 4.4, 3.8, 2.7); enamel(g, GOLD); dot0(g, 4.4, 3.8, 1.5, '#a8344a'); dot0(g, 4.4, 3.8, 0.6, GOLD);
      path(g, [-8.6, -0.6, -8, -4.6, -4.4, -4.8, -0.6, -4.6, -0.8, -1.2, -1.2, 2, -4.6, 1.8, -8, 1.8, -8.6, -0.6]); enamel(g, linear(g, 0, -5, 0, 2, [0, '#ffffff', 0.6, '#f0e6d0', 1, '#c4b28c']));
      dot0(g, -7.5, 0, 1.1, '#e8909c'); gemEye(g, -4.8, -1.8, 0.85, '#ff4a5c');
    },
    whale: function (g) {
      path(g, [6.4, -0.6, 6.6, -5.4, 9.4, -6.4, 9.6, -3, 7.8, -0.8, 10.4, 0.4, 9.8, 4, 7, 3.6, 6.4, -0.6]); enamel(g, linear(g, 0, -6, 0, 4, [0, '#7fe3d2', 1, '#1f7568']));
      path(g, [7.4, -0.8, 3, -5, -3, -5, -9.8, -4.6, -10, 0.2, -9.4, 4.4, -3.4, 4.8, 3, 4.8, 7.4, -0.8]); enamel(g, linear(g, 0, -5, 0, 5, [0, '#8fb4ff', 0.3, '#3f6be0', 0.62, '#1c3796', 1, '#12246a']));
      path(g, [-9.6, 1.4, -4, 2.6, 4.6, 1.4, 1, 4.6, -3.4, 4.5, -8.6, 4.2, -9.6, 1.4]); g.fillStyle = '#f0e2c0'; g.fill();
      g.lineWidth = 0.55; g.strokeStyle = GOLD; [-4.4, -0.6, 3].forEach(function (x) { g.beginPath(); g.moveTo(x, -4.6 + Math.abs(x + 1) * 0.12); g.quadraticCurveTo(x + 1.2, -1.6, x + 0.5, 1.6); g.stroke(); });
      path(g, [-3.4, 2.6, -1, 3, -0.6, 4.2, -0.6, 7, 0.8, 8, -3, 7.6, -3.4, 2.6]); enamel(g, '#2a55c4');
      gemEye(g, -7.2, -0.6, 0.9, '#7ff0ff');
    }
  };
  /* one creature in colour, radius r. false when there is no such creature */
  function creature(g, id, x, y, r) {
    if (!CREATURE[id]) return false;
    g.save(); g.translate(x, y); g.scale(r / 10, r / 10); g.lineCap = 'round'; g.lineJoin = 'round';
    CREATURE[id](g);
    g.restore();
    return true;
  }

  /* ------------------------------------------------------------------ the face (static) */
  var MST = { far: 0, next: 1, lit: 2 };
  function medallion(g, i, x, y, st) {
    var r = MED;
    disc(g, x, y + 0.9, r + 1.5); g.fillStyle = 'rgba(0,0,0,0.55)'; g.fill();
    /* brass bezel */
    disc(g, x, y, r + 0.9);
    g.fillStyle = st === MST.far ? linear(g, x - r, y - r, x + r, y + r, [0, '#8d6a33', 0.5, '#5a3f1a', 1, '#3a2810'])
      : linear(g, x - r, y - r, x + r, y + r, [0, '#fff0bd', 0.4, '#d9a441', 0.75, '#80561c', 1, '#c08f3a']);
    g.fill();
    /* enamel */
    disc(g, x, y, r - 0.7);
    g.fillStyle = st === MST.lit
      ? radial(g, x, y, 0, r, [0, '#fff6d2', 0.45, '#ffd978', 0.85, '#eb9c35', 1, '#b3651a'])
      : radial(g, x, y, 1, r * 1.25, st === MST.next ? [0, '#1f5a63', 0.6, '#113b44', 1, '#07191f'] : [0, '#16343b', 0.6, '#0d2329', 1, '#060f12'], x - r * 0.3, y - r * 0.4);
    g.fill();
    g.lineWidth = 0.8; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.stroke();
    /* the engraving: a cut edge, then the ink */
    var s = r * 0.73;
    if (st === MST.lit) { symbol(g, i, x, y + 0.45, s, 'rgba(255,255,255,0.55)', 1.8); symbol(g, i, x, y, s, '#4a2208', 1.8); }
    else {
      symbol(g, i, x, y + 0.5, s, 'rgba(0,0,0,0.7)', 1.7);
      symbol(g, i, x, y, s, st === MST.next ? '#ffe2a0' : '#8a7348', 1.7);
    }
    /* glaze */
    g.save(); disc(g, x, y, r - 1.1); g.clip();
    g.beginPath(); g.ellipse(x - r * 0.15, y - r * 0.78, r * 0.95, r * 0.55, -0.15, 0, TAU);
    g.fillStyle = linear(g, x, y - r, x, y - r * 0.2, [0, st === MST.lit ? 'rgba(255,255,255,0.42)' : 'rgba(190,235,240,0.2)', 1, 'rgba(255,255,255,0)']); g.fill();
    g.restore();
  }
  function numeral(g, i, ink) {
    var a = angOf(i), r = 84.9;
    g.save(); g.rotate(a + PI / 2); g.translate(0, -r);
    if (sin(a) > 0.3) g.rotate(PI);                                // the lower numerals stand upright
    g.font = '700 8.4px ' + SERIF; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillText(ROMAN[i], 0, 3.45);
    g.fillStyle = ink; g.fillText(ROMAN[i], 0, 2.9);
    g.restore();
  }
  var INK = ['#8f7a4e', '#ffe2a0', '#ffd36a'];

  function drawPlate(g) {
    var k, a, i;
    /* soft contact shadow, then the turned bezel */
    disc(g, 0, 0, EXT); g.fillStyle = radial(g, 0, 0, 97, EXT, [0, 'rgba(0,0,0,0.8)', 1, 'rgba(0,0,0,0)']); g.fill();
    disc(g, 0, 0, 100); g.fillStyle = turned(g, '#ffeab0', '#c48f38', '#5e3d14'); g.fill();
    g.lineWidth = 0.7; g.strokeStyle = '#2a1905'; g.stroke();
    annulus(g, 95.2, 98.4); g.fillStyle = '#3c260c'; g.fill();
    g.lineWidth = 0.75; g.lineCap = 'butt'; g.strokeStyle = turned(g, '#ffe6a4', '#a87527', '#543610'); g.beginPath();
    for (k = 0; k < 180; k++) { a = k * TAU / 180; g.moveTo(cos(a) * 95.5, sin(a) * 95.5); g.lineTo(cos(a + 0.016) * 98.1, sin(a + 0.016) * 98.1); }
    g.stroke();
    disc(g, 0, 0, 93.2); g.lineWidth = 1; g.strokeStyle = 'rgba(40,22,4,0.85)'; g.stroke();
    /* chapter ring: midnight enamel */
    annulus(g, 79.6, 92.8); g.fillStyle = radial(g, 0, 0, 78, 93, [0, '#0b2028', 0.5, '#123640', 1, '#071419']); g.fill();
    disc(g, 0, 0, ARC_R); g.lineWidth = 2.6; g.strokeStyle = '#040b0e'; g.stroke();
    disc(g, 0, 0, ARC_R - 1.5); g.lineWidth = 0.3; g.strokeStyle = 'rgba(217,164,65,0.5)'; g.stroke();
    for (k = 0; k < 60; k++) {                                     // minute beads, clear of the numerals
      a = k * TAU / 60;
      if (k % 5 === 0) continue;
      disc(g, cos(a) * 84.9, sin(a) * 84.9, (k % 5 === 1 || k % 5 === 4) ? 0 : 0.75); g.fillStyle = '#a98643'; g.fill();
    }
    annulus(g, 78.6, 80.2); g.fillStyle = turned(g, '#ffe3a0', '#b07c2c', '#5c3b12'); g.fill();
    /* the medallion ground: engine-turned bronze */
    annulus(g, 51, 78.8); g.fillStyle = turned(g, '#7a5524', '#4c3212', '#2a1a08'); g.fill();
    g.save(); annulus(g, 51, 78.8); g.clip();
    g.lineWidth = 0.28;
    for (k = 0; k < 96; k++) {
      a = k * TAU / 96;
      g.strokeStyle = k % 2 ? 'rgba(255,220,140,0.13)' : 'rgba(0,0,0,0.3)';
      g.beginPath(); g.arc(cos(a) * 42, sin(a) * 42, 38, a - 1.25, a + 1.25); g.stroke();
    }
    annulus(g, 51, 78.8); g.fillStyle = radial(g, 0, 0, 51, 79, [0, 'rgba(0,0,0,0.5)', 0.16, 'rgba(0,0,0,0)', 0.86, 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,0.5)']); g.fill();
    g.restore();
    for (i = 0; i < 12; i++) {                                     // studs between the Hours
      a = angOf(i) + PI / 12;
      disc(g, cos(a) * 73, sin(a) * 73 + 0.35, 1.7); g.fillStyle = 'rgba(0,0,0,0.6)'; g.fill();
      disc(g, cos(a) * 73, sin(a) * 73, 1.45); g.fillStyle = radial(g, cos(a) * 73, sin(a) * 73, 0.1, 1.6, [0, '#fff3c6', 0.5, '#c8953d', 1, '#5c3b12'], cos(a) * 73 - 0.5, sin(a) * 73 - 0.5); g.fill();
    }
    /* inner bezel and the open centre with the works behind it */
    disc(g, 0, 0, 51.4); g.fillStyle = turned(g, '#ffe9ae', '#bd8834', '#5a3a12'); g.fill();
    disc(g, 0, 0, 48.6); g.fillStyle = '#24150460'; g.fill();
    disc(g, 0, 0, R_IN); g.fillStyle = radial(g, 0, 8, 2, 52, [0, '#2a1c0d', 0.55, '#150d06', 1, '#050302']); g.fill();
  }
  function behindGear(g, x, y, r, n) {
    cogPath(g, x, y, r, n, 2.1, 0.2);
    g.fillStyle = linear(g, x - r, y - r, x + r, y + r, [0, '#5f4320', 0.5, '#3a270f', 1, '#1b1106']); g.fill();
    g.lineWidth = 0.35; g.strokeStyle = 'rgba(255,214,130,0.22)'; g.stroke();
    disc(g, x, y, r * 0.72); g.fillStyle = '#120b05'; g.fill();
    g.strokeStyle = '#46300f'; g.lineWidth = r * 0.15; g.beginPath();
    for (var k = 0; k < 5; k++) { var a = 0.5 + k * TAU / 5; g.moveTo(x, y); g.lineTo(x + cos(a) * r * 0.76, y + sin(a) * r * 0.76); }
    g.stroke();
    disc(g, x, y, r * 0.2); g.fillStyle = '#6f4e22'; g.fill();
  }
  /* the open centre: a seat for every open slot, a backing gear where one is still to come; and the four quarter seats */
  function drawFittings(g, seats, quarterOpen) {
    var k, p;
    g.save(); disc(g, 0, 0, R_IN); g.clip();
    if (seats < 3) { behindGear(g, -20, -24, 8, 12); behindGear(g, 21, -23, 9, 13); behindGear(g, 0, -32, 10, 14); }
    if (seats < 2) behindGear(g, -30, 5, 15, 20);
    if (seats < 1) behindGear(g, 30, 5, 15, 20);
    disc(g, 0, 0, R_IN); g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.4)'; g.stroke(); g.lineWidth = 3; g.stroke();
    g.restore();
    for (k = 0; k < seats; k++) { g.save(); g.translate(SEATS[k][0], SEATS[k][1]); drawSeat(g); g.restore(); }
    if (quarterOpen) for (k = 0; k < 4; k++) {
      p = pipAt(k);
      disc(g, p[0], p[1] + 0.5, PIP + 1.3); g.fillStyle = 'rgba(0,0,0,0.6)'; g.fill();
      disc(g, p[0], p[1], PIP + 1); g.fillStyle = linear(g, p[0] - 3, p[1] - 3, p[0] + 3, p[1] + 3, [0, '#ffeab0', 0.5, '#b98432', 1, '#5c3b12']); g.fill();
      disc(g, p[0], p[1], PIP); g.fillStyle = '#071215'; g.fill();
    }
  }
  /* a bare seat: a dull bronze bezel round a dark well, with three screw holes where a Complication would be fixed */
  function drawSeat(g) {
    var k, a;
    disc(g, 0, 0.8, SEAT + 0.9); g.fillStyle = 'rgba(0,0,0,0.6)'; g.fill();
    disc(g, 0, 0, SEAT); g.fillStyle = linear(g, -SEAT, -SEAT, SEAT, SEAT, [0, '#6a4c22', 0.5, '#432d11', 1, '#2c1c0a']); g.fill();
    g.lineWidth = 0.4; g.strokeStyle = '#1a0f04'; g.stroke();
    disc(g, 0, 0, WELL_R); g.fillStyle = radial(g, 0, 0, 1, WELL_R, [0, '#10232c', 0.7, '#0a171e', 1, '#04090c']); g.fill();
    g.lineWidth = 0.6; g.strokeStyle = '#120a03'; g.stroke();
  }
  function emptySprite(k) {
    var u = unitCanvas(30, 30, 15, 15, k), g = u.g, i, a;
    for (i = 0; i < 3; i++) {
      a = -PI / 2 + i * TAU / 3; g.lineWidth = 3.4; g.strokeStyle = '#7a5a2b'; ln(g, [cos(a) * 3.4, sin(a) * 3.4, cos(a) * 9.4, sin(a) * 9.4]);
    }
    disc(g, 0, 0, 4.2); g.fillStyle = '#7a5a2b'; g.fill();
    for (i = 0; i < 3; i++) { a = -PI / 2 + i * TAU / 3; disc(g, cos(a) * 9, sin(a) * 9, 1.15); g.fillStyle = '#060a0c'; g.fill(); g.lineWidth = 0.4; g.strokeStyle = '#d0a45a'; g.stroke(); }
    disc(g, 0, 0, 2); g.fillStyle = '#060a0c'; g.fill(); g.lineWidth = 0.5; g.strokeStyle = '#d0a45a'; g.stroke();
    return u.c;
  }

  /* ------------------------------------------------------------------ the Complications: each fills a well of radius WELL_R round 0,0 */
  function steel(g, r) { return linear(g, -r, -r, r, r, [0, '#f4f8ff', 0.45, '#a9b8d0', 1, '#5c6c88']); }
  function brass(g, r) { return linear(g, -r, -r, r, r, [0, '#fff0bd', 0.45, '#e0ab4a', 1, '#8a5d20']); }
  /* Tourbillon: a steel cage, which turns, round a brass balance, which beats */
  function cageSprite(k) {
    var u = unitCanvas(28, 28, 14, 14, k), g = u.g, i, a;
    g.strokeStyle = steel(g, 12); g.lineWidth = 1.7; disc(g, 0, 0, 11.6); g.stroke();
    g.lineWidth = 2.1;
    for (i = 0; i < 3; i++) {
      a = i * TAU / 3 - PI / 2;
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(cos(a + 0.5) * 6, sin(a + 0.5) * 6, cos(a) * 11.4, sin(a) * 11.4); g.stroke();
      disc(g, cos(a) * 11.6, sin(a) * 11.6, i ? 1.5 : 2.1); g.fillStyle = i ? '#dfe7f4' : '#ffd36a'; g.fill();         // one brass foot, so the turn shows
    }
    disc(g, 0, 0, 2.7); g.fillStyle = '#dfe7f4'; g.fill(); disc(g, 0, 0, 1.4); g.fillStyle = '#3fb8a6'; g.fill();
    return u.c;
  }
  function balanceSprite(k) {
    var u = unitCanvas(20, 20, 10, 10, k), g = u.g, i, a;
    g.strokeStyle = brass(g, 8); g.lineWidth = 1.8; disc(g, 0, 0, 7.4); g.stroke();
    g.lineWidth = 1.2; ln(g, [-7, 0, 7, 0]);
    for (i = 0; i < 4; i++) { a = PI / 4 + i * PI / 2; disc(g, cos(a) * 7.4, sin(a) * 7.4, 1.1); g.fillStyle = '#ffe7a6'; g.fill(); }
    g.lineWidth = 0.5; g.strokeStyle = '#7ff3df'; g.beginPath();
    for (i = 0; i < 40; i++) { a = i * 0.42; g.lineTo(cos(a) * (1 + i * 0.1), sin(a) * (1 + i * 0.1)); } g.stroke();
    return u.c;
  }
  /* Fusee: a barrel, a stepped cone and the chain between them. Step 0 is the widest, at the foot */
  var STEPS = 5;
  function stepAt(i) { return { y: 7.2 - i * 3.7, w: 6.4 - i * 1.05 }; }
  function fuseeSprite(k) {
    var u = unitCanvas(28, 28, 14, 14, k), g = u.g, i, q;
    g.fillStyle = linear(g, -11, 0, -3.6, 0, [0, '#7a5320', 0.3, '#ffe7a6', 0.6, '#c8953d', 1, '#5a3a12']);
    g.beginPath(); g.rect(-10.6, -6.4, 6.4, 15.2); g.fill(); g.lineWidth = 0.5; g.strokeStyle = '#2a1905'; g.stroke();
    g.fillStyle = '#e0ab4a'; g.fillRect(-11.4, -7.6, 8, 1.8); g.fillRect(-11.4, 8, 8, 1.8);
    g.fillStyle = linear(g, -2, 0, 10.8, 0, [0, '#6b4516', 0.35, '#ffe0a0', 0.6, '#c28d35', 1, '#4a2f0d']);
    g.beginPath(); g.moveTo(-2.4, 9.8); g.lineTo(11.2, 9.8); g.lineTo(6.6, -9.4); g.lineTo(2.2, -9.4); g.closePath(); g.fill(); g.lineWidth = 0.5; g.stroke();
    g.strokeStyle = 'rgba(50,28,6,0.8)'; g.lineWidth = 1.5;
    for (i = 0; i < STEPS; i++) { q = stepAt(i); ln(g, [4.4 - q.w, q.y, 4.4 + q.w, q.y]); }        // the grooves the chain lies in
    g.lineWidth = 1.3; g.strokeStyle = '#ffe7a6'; ln(g, [4.4, -8.8, 4.4, -10.6]);
    return u.c;
  }
  function drawFusee(g, S, c, v, calm, sT) {
    var kept = 0.4 * num(c.strength, 1), wind = clamp(num(v.wind, 0), 0, 1), from = clamp(num(v.windFrom, 1), 0, 1), a = clamp(sT / 0.9, 0, 1), lvl, n, i, q, y;
    if (!calm && a < 1) wind = max(wind, from * (1 - a * a * (3 - 2 * a)));
    lvl = kept + (1 - kept) * wind; n = lvl * STEPS; kept = max(1, Math.round(kept * STEPS));
    blit(g, S.art.fusee);
    g.lineCap = 'butt';
    for (i = 0; i < n; i++) {                                      // the chain on the cone: what is kept in teal, what this climb adds in ivory
      q = stepAt(i); a = min(1, n - i);
      g.lineWidth = 1.7; g.strokeStyle = i < kept ? '#46cdb8' : '#fdf3d6';
      ln(g, [4.4 - q.w, q.y, 4.4 - q.w + q.w * 2 * a, q.y]);
    }
    q = stepAt(clamp(n - 0.5, 0, STEPS - 1)); y = q.y;
    g.lineWidth = 1.5; g.strokeStyle = '#dfe7f4'; g.setLineDash([1.7, 0.7]); g.lineDashOffset = calm ? 0 : -n * 6;
    ln(g, [-4.6, y, 4.4 - q.w, y]); g.setLineDash([]);
  }
  /* Repeater: two hammers and two gongs. They ring twice over at a swing, once at an Overhaul */
  function gongSprite(k, lit) {
    var u = unitCanvas(28, 28, 14, 14, k), g = u.g;
    g.lineWidth = lit ? 2.6 : 2; g.strokeStyle = lit ? '#fffbe6' : steel(g, 12);
    g.beginPath(); g.arc(0, 0, 11.3, PI * 0.76, PI * 1.43); g.stroke();                    // the left one; the right is its mirror
    if (!lit) { disc(g, cos(PI * 0.76) * 11.3, sin(PI * 0.76) * 11.3, 1.9); g.fillStyle = '#8d9cb6'; g.fill(); }
    return u.c;
  }
  function hammerSprite(k) {                                       // pivot at 0,0, arm up, the head lying across it toward its gong
    var u = unitCanvas(18, 22, 12, 18, k), g = u.g;
    g.lineWidth = 2; g.strokeStyle = '#e0ab4a'; ln(g, [0, 0, 0, -10]);
    g.fillStyle = linear(g, 0, -13.5, 0, -7, [0, '#fffbe6', 0.5, '#f0c264', 1, '#9a6a22']);
    g.beginPath(); g.moveTo(-5.2, -13.2); g.lineTo(-3.4, -13.2); g.lineTo(-3.4, -12.2); g.lineTo(2, -12.2); g.lineTo(2, -8); g.lineTo(-3.4, -8); g.lineTo(-3.4, -7); g.lineTo(-5.2, -7); g.closePath(); g.fill();
    g.lineWidth = 0.5; g.strokeStyle = '#3a2208'; g.stroke();
    disc(g, 0, 0, 1.9); g.fillStyle = '#ffe7a6'; g.fill(); g.stroke();
    return u.c;
  }
  var BLOW = 0.34;                                                 // seconds between blows, left then right
  function drawRepeater(g, S, v, calm, sT) {
    var ch = num(v.chimeT, 1e9), n = 4, T = sT, side, k, hit, x, d;
    if (ch < sT && ch < 1.2 && sT > 2.6) { T = ch; n = 2; }
    for (side = 0; side < 2; side++) {
      hit = 0; x = 0;
      if (!calm) for (k = side; k < n; k += 2) {
        d = T - (k + 0.6) * BLOW;                                   // 0 at the blow
        if (d > -0.2 && d <= 0) x = max(x, 1 + d / 0.2); else if (d > 0 && d < 1.3) { x = max(x, 1 - d / 0.24); hit = max(hit, exp(-d * 3.4)); }
      }
      g.save(); if (side) g.scale(-1, 1);
      blit(g, S.art.gong);
      if (hit > 0.02) { d = g.globalAlpha; g.globalAlpha = d * hit; blit(g, S.art.gongLit); g.globalAlpha = d; }
      g.save(); g.translate(-3.2, 9); g.rotate(0.06 - 0.22 * max(0, x)); blit(g, S.art.hammer); g.restore();
      g.restore();
    }
  }
  /* Moonphase: the moon itself, turned a step by each swing */
  function drawMoon(g, S, v, calm, t, sT) {
    var ph = moonPhase(v.moon) || 0, f = moonPhase(v.moonFrom), r = 9.8, d, k, full;
    if (!calm && f != null && sT < 1.6) { d = ((ph - f) % 1 + 1) % 1; ph = (f + d * sm(sT / 1.6)) % 1; }
    k = cos(ph * TAU); full = (1 - k) / 2;                          // k: 1 new, -1 full
    if (full > 0.3) { d = g.globalAlpha; g.globalCompositeOperation = 'lighter'; g.globalAlpha = d * (full - 0.3) * (calm ? 0.7 : 0.7 + 0.12 * sin(t * 1.3)); g.drawImage(S.warm, -16, -16, 32, 32); g.globalAlpha = d; g.globalCompositeOperation = 'source-over'; }
    blit(g, S.art.moonDark);
    if (k > 0.995) return;
    g.save();
    g.beginPath(); g.arc(0, 0, r, -PI / 2, PI / 2, ph >= 0.5);
    g.ellipse(0, 0, Math.abs(k) * r, r, 0, PI / 2, -PI / 2, ph < 0.5 ? k > 0 : k < 0);
    g.closePath(); g.clip(); blit(g, S.art.moonLit); g.restore();
  }
  function moonSprite(k, lit) {
    var u = unitCanvas(28, 28, 14, 14, k), g = u.g, r = 9.8;
    disc(g, 0, 0, r); g.fillStyle = lit ? radial(g, 0, 0, 1, r * 1.1, [0, '#fffbe6', 0.6, '#fbeec6', 1, '#d8bd7e'], -3, -3) : radial(g, 0, 0, 1, r, [0, '#34566f', 1, '#1d3648']); g.fill();
    g.fillStyle = lit ? 'rgba(190,150,84,0.5)' : 'rgba(10,24,34,0.4)';
    [[-3, -2.8, 2.3], [3.4, 0.8, 1.7], [-1.2, 4.7, 1.9], [3.8, -5.2, 1.1]].forEach(function (c) { disc(g, c[0], c[1], c[2]); g.fill(); });
    if (!lit) {
      disc(g, 0, 0, r); g.lineWidth = 0.7; g.strokeStyle = 'rgba(200,220,255,0.6)'; g.stroke();
      g.fillStyle = 'rgba(220,232,255,0.9)'; [[-10.6, -6.2, 0.7], [11, 5.4, 0.6], [9.4, -8, 0.5], [-9.6, 8, 0.5]].forEach(function (c) { disc(g, c[0], c[1], c[2]); g.fill(); });
    }
    return u.c;
  }
  function artFor(S) {
    var k = S.k;
    return S.art || (S.art = { empty: emptySprite(k), cage: cageSprite(k), balance: balanceSprite(k), fusee: fuseeSprite(k), gong: gongSprite(k, false), gongLit: gongSprite(k, true),
      hammer: hammerSprite(k), moonDark: moonSprite(k, false), moonLit: moonSprite(k, true), bezel: bezelSprite(k) });
  }
  function bezelSprite(k) {                                        // the bezel worn bright
    var u = unitCanvas(36, 36, 18, 18, k), g = u.g;
    g.beginPath(); g.arc(0, 0, SEAT, 0, TAU); g.arc(0, 0, WELL_R + 0.3, 0, TAU, true); g.fillStyle = turned(g, '#fff3c6', '#f0c264', '#d9a441'); g.fill();
    g.lineWidth = 0.4; g.strokeStyle = '#3a2208'; disc(g, 0, 0, SEAT - 0.2); g.stroke();
    return u.c;
  }
  /* what sits in one seat, round 0,0. Wearing in polishes the dull bezel bright, clockwise from the top */
  function drawSlot(g, S, c, v, calm, t, sT) {
    var ga = g.globalAlpha, w, a;
    artFor(S);
    if (!c) {
      blit(g, S.art.empty);
      if (v.spare) { disc(g, 0, 0, SEAT - 1.4); g.lineWidth = 1.1; g.strokeStyle = '#ffd98a'; g.globalAlpha = ga * (calm ? 0.6 : 0.65 + 0.3 * sin(t * 2)); g.stroke(); g.globalAlpha = ga; }
      return;
    }
    w = clamp(num(c.wear, 1), 0, 1);
    if (w >= 1) blit(g, S.art.bezel);
    else if (w > 0.004) {
      a = w * TAU - PI / 2;
      g.save(); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, SEAT + 1, -PI / 2, a); g.closePath(); g.clip(); blit(g, S.art.bezel); g.restore();
    }
    if (c.still) { calm = true; g.globalAlpha = ga * 0.45; }       // barred by a rule in force: it stops and dims
    if (c.id === 'tourbillon') {
      g.save(); g.rotate(calm ? 0.35 : 1.5 * sin(t * 9)); blit(g, S.art.balance); g.restore();
      g.save(); g.rotate(calm ? 0 : t * TAU / 8); blit(g, S.art.cage); g.restore();
    } else if (c.id === 'fusee') drawFusee(g, S, c, v, calm, sT);
    else if (c.id === 'repeater') drawRepeater(g, S, v, calm, sT);
    else if (c.id === 'moonphase') drawMoon(g, S, v, calm, t, sT);
    g.globalAlpha = ga; g.lineCap = 'round';
  }
  function pipAt(k) { var a = PI / 2 + (1.5 - k) * 0.27; return [cos(a) * R_PIP, sin(a) * R_PIP]; }

  /* ------------------------------------------------------------------ moving sprites */
  function glowSprite(rgb, r, k, core) {
    var u = unitCanvas(r * 2, r * 2, r, r, k), g = u.g;
    g.fillStyle = radial(g, 0, 0, 0, r, [0, 'rgba(' + rgb + ',' + core + ')', 0.35, 'rgba(' + rgb + ',' + core * 0.5 + ')', 0.7, 'rgba(' + rgb + ',' + core * 0.12 + ')', 1, 'rgba(' + rgb + ',0)']);
    g.fillRect(-r, -r, r * 2, r * 2);
    return u.c;
  }
  function bobSprite(k) {
    var u = unitCanvas(24, 50, 12, 4, k), g = u.g, y = ROD;
    g.lineWidth = 1.9; g.strokeStyle = '#2a1905'; ln(g, [0, 0, 0, y]);
    g.lineWidth = 1.2; g.strokeStyle = linear(g, -0.7, 0, 0.7, 0, [0, '#fff0bd', 0.5, '#d9a441', 1, '#7c5319']); ln(g, [0, 0, 0, y]);
    disc(g, 0, y + 0.6, BOB + 0.6); g.fillStyle = 'rgba(0,0,0,0.55)'; g.fill();
    disc(g, 0, y, BOB); g.fillStyle = radial(g, 0, y, 0.5, BOB * 1.25, [0, '#fffbe0', 0.3, '#f7d47a', 0.7, '#c08a31', 1, '#5f3d13'], -BOB * 0.35, y - BOB * 0.4); g.fill();
    g.lineWidth = 0.5; g.strokeStyle = '#4a2f0d'; g.stroke();
    disc(g, 0, y, BOB * 0.68); g.lineWidth = 0.5; g.strokeStyle = 'rgba(90,55,14,0.8)'; g.stroke();
    disc(g, 0, y, BOB * 0.3); g.fillStyle = radial(g, 0, y, 0.2, BOB * 0.34, [0, '#b8fff3', 0.5, '#3fb8a6', 1, '#0f4a44'], -0.8, y - 0.9); g.fill(); g.stroke();
    ln(g, [0, y + BOB, 0, y + BOB + 2.4]);
    return u.c;
  }
  function wheelSprite(k) {                                        // the escape wheel behind the hub: 15 raked teeth
    var u = unitCanvas(28, 28, 14, 14, k), g = u.g, n = 15, i, a, st = TAU / n;
    g.beginPath();
    for (i = 0; i < n; i++) { a = i * st; g.lineTo(cos(a) * 9.6, sin(a) * 9.6); g.lineTo(cos(a + st * 0.72) * 12.7, sin(a + st * 0.72) * 12.7); g.lineTo(cos(a + st * 0.8) * 12.6, sin(a + st * 0.8) * 12.6); }
    g.closePath(); g.arc(0, 0, 8, 0, TAU, true);
    g.fillStyle = linear(g, -15, -15, 15, 15, [0, '#c8964a', 0.5, '#80592a', 1, '#4a3114']); g.fill();
    g.lineWidth = 0.35; g.strokeStyle = 'rgba(20,10,2,0.8)'; g.stroke();
    g.lineWidth = 1.2; g.strokeStyle = '#7d5828';
    for (i = 0; i < 5; i++) { a = i * TAU / 5; ln(g, [cos(a) * 3, sin(a) * 3, cos(a) * 8.6, sin(a) * 8.6]); }
    return u.c;
  }
  /* the hand points up; drawn twice, once as its own shadow */
  function handSprite(k, shadow) {
    var u = unitCanvas(18, 112, 9, 92, k), g = u.g;
    function shape() {
      g.beginPath(); g.moveTo(0, -89.4); g.lineTo(1.15, -80); g.lineTo(1.25, -52);
      g.quadraticCurveTo(1.3, -47.5, 4.8, -42.5); g.quadraticCurveTo(5.8, -37.5, 1.5, -32.5); g.lineTo(2, -4); g.lineTo(1.7, 5);
      g.quadraticCurveTo(3.8, 7.5, 0, 10.6); g.quadraticCurveTo(-3.8, 7.5, -1.7, 5);   // a short tail: it stays off the seats
      g.lineTo(-2, -4); g.lineTo(-1.5, -32.5);
      g.quadraticCurveTo(-5.8, -37.5, -4.8, -42.5); g.quadraticCurveTo(-1.3, -47.5, -1.25, -52); g.lineTo(-1.15, -80); g.closePath();
      g.moveTo(0, -46.2); g.quadraticCurveTo(-3.1, -41.5, -2.7, -39); g.quadraticCurveTo(-1.8, -36.4, 0, -35.4); g.quadraticCurveTo(1.8, -36.4, 2.7, -39); g.quadraticCurveTo(3.1, -41.5, 0, -46.2); g.closePath();
    }
    shape();
    if (shadow) { g.fillStyle = 'rgba(0,0,0,0.42)'; g.fill('evenodd'); return u.c; }
    g.fillStyle = linear(g, -3, 0, 3, 0, [0, '#fffbe6', 0.49, '#ffe7a6', 0.51, '#d9a441', 1, '#9a6a22']); g.fill('evenodd');
    g.lineWidth = 0.55; g.strokeStyle = '#3a2208'; g.stroke();
    return u.c;
  }

  /* ------------------------------------------------------------------ caches: two sizes (the tab, the Strike scene) */
  var SETS = [];
  function setFor(px) {
    var i, S;
    for (i = 0; i < SETS.length; i++) if (SETS[i].px === px) { S = SETS[i]; if (i) { SETS.splice(i, 1); SETS.unshift(S); } return S; }
    var k = px / (EXT * 2);
    S = { px: px, k: k, plate: null, face: null, key: '', sub: '', n: 0, lit: {},
      bob: bobSprite(k), wheel: wheelSprite(k), hand: handSprite(k, false), shade: handSprite(k, true),
      amber: glowSprite('255,190,90', 26, min(k, 1.5), 0.8), teal: glowSprite('110,240,220', 9, min(k, 2), 0.75), warm: glowSprite('255,214,130', 12, min(k, 2), 0.6) };
    SETS.unshift(S);
    while (SETS.length > 2) SETS.pop();
    return S;
  }
  function plate(S) {
    if (S.plate) return S.plate;
    var u = unitCanvas(EXT * 2, EXT * 2, EXT, EXT, S.k);
    drawPlate(u.g);
    for (var i = 0; i < 12; i++) { medallion(u.g, i, cos(angOf(i)) * R_MED, sin(angOf(i)) * R_MED, MST.far); numeral(u.g, i, INK[0]); }
    return (S.plate = u.c);
  }
  function drawHour(g, S, i, st) {
    var a = angOf(i), x = cos(a) * R_MED, y = sin(a) * R_MED;
    if (st === MST.lit) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.6; blit(g, S.amber, x, y); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    medallion(g, i, x, y, st);
    numeral(g, i, INK[st]);
  }
  function face(S, lit, next, seats, quarterOpen) {
    var sub = next + '|' + seats + '|' + (quarterOpen ? 1 : 0), key = lit + '|' + sub, i, u, g;
    if (S.key === key) return S.face;
    if (S.sub === sub && S.n === lit - 1 && lit - 1 !== next) {      // one more lamp on the same face (the Strike scene counting)
      drawHour(S.g, S, lit - 1, MST.lit); S.n = lit; S.key = key;
      return S.face;
    }
    var p = plate(S);
    if (!S.face) { u = unitCanvas(EXT * 2, EXT * 2, EXT, EXT, S.k); S.face = u.c; S.g = u.g; }
    g = S.g;
    g.clearRect(-EXT, -EXT, EXT * 2, EXT * 2);
    blit(g, p);
    for (i = 0; i < lit; i++) drawHour(g, S, i, MST.lit);
    if (next >= 0) drawHour(g, S, next, MST.next);
    drawFittings(g, seats, quarterOpen);
    S.key = key; S.sub = sub; S.n = lit;
    return S.face;
  }
  /* one lit Hour as its own sprite, for the Strike scene to fade in over a dark one */
  function litSprite(S, i) {
    if (S.lit[i]) return S.lit[i];
    var a = angOf(i), r = 26, u = unitCanvas(r * 2, r * 2, r - cos(a) * R_MED, r - sin(a) * R_MED, S.k);
    drawHour(u.g, S, i, MST.lit);
    return (S.lit[i] = u.c);
  }

  /* ------------------------------------------------------------------ motion: pure functions of time */
  function swingAngle(sT, t, still) {
    if (still) return 0;
    var a = IDLE * sin(OMEGA * t);
    if (sT >= 0 && sT < DAMP * 6) a += KICK * exp(-sT / DAMP) * sin(OMEGA * sT);
    return a;
  }
  function still(view) {
    if (view && view.reducedMotion != null) return !!view.reducedMotion;
    var s = I.S;
    return !!(s && s.settings && s.settings.reducedMotion);
  }
  function moonPhase(m) {
    if (m == null || m === false) return null;
    var p = num(typeof m === 'object' ? m.phase : m, null);
    return p == null ? null : ((p % 1) + 1) % 1;
  }
  /* ------------------------------------------------------------------ paint */
  function layout(w, h) { var R = min(w, h) / 2 * 100 / EXT; return { x: w / 2, y: h / 2, R: R }; }

  function paint(ctx, w, h, view, t) {
    if (!ctx || !(w > 8) || !(h > 8)) return;
    view = view || {}; t = num(t, 0);
    var L = layout(w, h), m = ctx.getTransform ? ctx.getTransform() : null, scale = view.density || (m ? Math.sqrt(m.a * m.a + m.b * m.b) : 1);
    var S = setFor(clamp(Math.round(L.R * EXT / 50 * (scale || 1)), 40, MAXPX));
    var built = clamp(num(view.built, 12) | 0, 0, 12), hour = clamp(num(view.hour, 0) | 0, 0, 12);
    var lit = view.lit == null ? hour : clamp(view.lit | 0, 0, 12), next = hour < built ? hour : -1;
    var calm = still(view), sT = num(view.swingT, 1e9), slots = view.slots || [], k, a, p;
    var target = clamp(num(view.progress, 0), 0, 1), prog = target;
    if (sT < 0) sT = 1e9;
    if (!calm && view.progressFrom != null && sT < 1.1) {          // the hand is carried, then settles against its stop
      p = clamp(num(view.progressFrom, target), 0, 1); a = sT / 1.1;
      prog = clamp(p + (target - p) * (sm(a * 1.35) + 0.05 * sin(a * PI * 4) * (1 - a)), 0, 1);
    }
    if (next < 0 && view.lit == null) prog = 0;                    // nothing further is built: the hand rests, no target shown

    ctx.save();
    ctx.translate(L.x, L.y); ctx.scale(L.R / 100, L.R / 100);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var ga = ctx.globalAlpha;
    /* the face at its own size and on whole device pixels: a plain copy, where a hair's shift would have every pixel of it filtered (12 times the
       cost where canvas is drawn in software). Not for a caller that animates its scale: the face would jump */
    p = face(S, lit, next, min(3, slots.length), !!view.quarterOpen);
    if (m && !view.density && !m.b && !m.c && m.a === m.d) {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, Math.round(m.a * L.x + m.e - S.px / 2), Math.round(m.d * L.y + m.f - S.px / 2)); ctx.drawImage(p, 0, 0); ctx.restore();
    } else blit(ctx, p);

    /* the newest lit Hour breathes; the next one waits with a thin bright rim */
    if (!calm) {
      ctx.globalCompositeOperation = 'lighter';
      if (lit > 0) { a = angOf(lit - 1); ctx.globalAlpha = ga * (0.2 + 0.14 * sin(t * 1.6)); blit(ctx, S.amber, cos(a) * R_MED, sin(a) * R_MED); }
      if (sT < 1.2) { ctx.globalAlpha = ga * 0.5 * (1 - sT / 1.2); ctx.drawImage(S.warm, -R_IN, -R_IN, R_IN * 2, R_IN * 2); }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = ga;
    }
    if (view.hot != null && view.hotK > 0) {                       // an Hour catching light
      ctx.globalAlpha = ga * clamp(view.hotK, 0, 1); blit(ctx, litSprite(S, view.hot | 0)); ctx.globalAlpha = ga;
    }

    /* the Complications, one to a seat */
    for (k = 0; k < slots.length && k < 3; k++) { ctx.save(); ctx.translate(SEATS[k][0], SEATS[k][1]); drawSlot(ctx, S, slots[k], view, calm, t, sT); ctx.restore(); }

    /* escape wheel (one tooth a swing) and the pendulum */
    ctx.save(); ctx.rotate(calm ? 0 : sm(sT / 0.45) * TAU / 15); ctx.scale(0.74, 0.74); blit(ctx, S.wheel); ctx.restore();
    ctx.save(); ctx.rotate(swingAngle(sT, t, calm)); blit(ctx, S.bob); ctx.restore();

    /* quarter pips */
    if (view.quarterOpen) {
      var pos = clamp(num(view.quarterPos, 0) | 0, 0, 3), soon = view.quarterNext == null ? pos === 3 : !!view.quarterNext;
      for (k = 0; k < 4; k++) {
        p = pipAt(k);
        if (k < pos) {
          ctx.fillStyle = '#46cdb8'; disc(ctx, p[0], p[1], PIP - 0.3); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.75)'; disc(ctx, p[0] - 0.8, p[1] - 0.9, 0.8); ctx.fill();
          ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * 0.28; blit(ctx, S.teal, p[0], p[1]); ctx.globalAlpha = ga; ctx.globalCompositeOperation = 'source-over';
        } else if (k === 3 && soon) {                              // the next swing is the quarter
          ctx.globalAlpha = ga * (calm ? 0.85 : 0.65 + 0.3 * sin(t * 4.2)); ctx.fillStyle = '#ffd36a'; disc(ctx, p[0], p[1], PIP - 0.3); ctx.fill();
          ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.6; blit(ctx, S.warm, p[0], p[1]); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = ga;
        } else if (k === 3) { ctx.fillStyle = '#6f531f'; disc(ctx, p[0], p[1], 1.1); ctx.fill(); }
      }
    }

    /* the groove fills to the hand */
    if (prog > 0.002) {
      a = prog * TAU - PI / 2;
      ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.arc(0, 0, ARC_R, -PI / 2, a); ctx.lineWidth = 1.9; ctx.strokeStyle = '#e8a53a'; ctx.stroke();
      ctx.lineWidth = 0.7; ctx.strokeStyle = '#fff0b8'; ctx.stroke();
      ctx.lineCap = 'round';
      ctx.globalCompositeOperation = 'lighter'; blit(ctx, S.warm, cos(a) * ARC_R, sin(a) * ARC_R); ctx.globalCompositeOperation = 'source-over';
    }
    /* minute hand and hub */
    ctx.save(); ctx.translate(0.9, 1.6); ctx.rotate(prog * TAU); blit(ctx, S.shade); ctx.restore();
    ctx.save(); ctx.rotate(prog * TAU); blit(ctx, S.hand); ctx.restore();
    disc(ctx, 0, 0, 4.6); ctx.fillStyle = '#c08a31'; ctx.fill(); ctx.lineWidth = 0.6; ctx.strokeStyle = '#3a2208'; ctx.stroke();
    disc(ctx, -0.5, -0.5, 3.1); ctx.fillStyle = '#ffe7a6'; ctx.fill();
    disc(ctx, 0, 0, 1.5); ctx.fillStyle = '#2a1905'; ctx.fill();
    ctx.restore();
  }

  /* where Hour i sits, in the same w x h as paint: { x, y, r } */
  function hourAt(w, h, i) { var L = layout(w, h), a = angOf(i); return { x: L.x + cos(a) * R_MED * L.R / 100, y: L.y + sin(a) * R_MED * L.R / 100, r: MED * L.R / 100 }; }
  /* the Hour under a point (0-based), or -1 */
  function hit(w, h, x, y) {
    for (var i = 0, p, d; i < 12; i++) { p = hourAt(w, h, i); d = p.r * 1.2; if ((x - p.x) * (x - p.x) + (y - p.y) * (y - p.y) <= d * d) return i; }
    return -1;
  }
  /* the open slot under a point, or -1: the nearest seat, with a finger's width round it. Never past the medallions' own ring */
  var FINGER = 22;
  function seatAt(w, h, i) { var L = layout(w, h), u = L.R / 100; return { x: L.x + SEATS[i][0] * u, y: L.y + SEATS[i][1] * u, r: max(SEAT * u, FINGER) }; }
  function seatHit(w, h, x, y, n) {
    for (var i = 0, best = -1, bd = 1e9, p, d; i < n && i < 3; i++) { p = seatAt(w, h, i); d = Math.hypot(x - p.x, y - p.y); if (d <= p.r && d < bd) { bd = d; best = i; } }
    return best;
  }
  /* frames a second worth painting: 60 while something moves, 30 for the idle sway, 0 when still (repaint on change) */
  function rate(view) { return still(view) ? 0 : (num(view && view.swingT, 1e9) < DAMP * 3 ? 60 : 30); }

  I.dial = { paint: paint, symbol: symbol, creature: creature, hourAt: hourAt, hit: hit, seatAt: seatAt, seatHit: seatHit, rate: rate, layout: layout, drop: function () { SETS.length = 0; } };
})(globalThis.IDOL = globalThis.IDOL || {});
