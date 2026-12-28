/* idol — the Clocktower on the stage. CLOCKTOWER.md §7. Loaded after 22-dial, which paints the dial itself.
   I.towerStage.paint(ctx, w, h, view, t): the dial, the tower wheels hugging its rim and the Idol that drives them.
   view = everything I.dial.paint takes, and:
     next     where the minute hand would stand after a swing now, 0..1 (drawn as a faint hand and groove ahead of the real one)
     wind     how far the coming swing has wound up, 0..1
     wheels   [{ lvl, open, can, told }], the wheel that drives the hand first; can = affordable now, told = seconds since a level was bought
     steps    notches on that gauge, evenly spaced (0 = none)
     swings   swings ever made: each carries the train on by TURN teeth
     run      teeth the train has turned since the stage came up: the Idol drives every wheel that is installed (36b-tower counts them)
     climb    how far the Idol has climbed to the Awaken, 0..1
   layout(w, h) -> { x, y, R, r, wheels: [{x, y}], idol: {x, y, r} };  hit(w, h, x, y, slots) -> { hour } | { slot } | { wheel } | { idol } | null (slots = how many are open)
   No DOM and no game state. The gears are drawn once per size and blitted. */
(function (I) {
  'use strict';

  var PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, min = Math.min, max = Math.max;
  var N = 18, N_IDOL = 26;          // teeth
  var TURN = 3;                     // teeth the train leaps on each swing, over and above its steady turning
  var GROOVE = 0.902;               // the dial's progress groove, in R (22-dial ARC_R)
  var WELL = 0.485;                 // the winding gauge, round the open centre
  var TELL = 1.6;                   // seconds a wheel shows the level just bought
  var TIP = 14;                     // least hit radius beyond a gear's own, px

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ease(x) { x = clamp(x, 0, 1); return 1 - (1 - x) * (1 - x) * (1 - x); }

  /* ------------------------------------------------------------------ where things stand */
  var LAY = { key: '' };
  function layout(w, h) {
    var key = w + 'x' + h;
    if (LAY.key === key) return LAY;
    var R = min(h * 0.462, (w - 16) / 2.37), r = R * 0.172, ri = R * 0.225, k, a;
    var x0 = (w - (2 * R + 2 * r + 6)) / 2 + 2 * r + 6 + R, y0 = h / 2;       // dial and wheels centred together
    var D = R + r + 2, Di = R + ri + 4, step = 2 * Math.asin(min(1, r / D));
    var last = Math.acos(clamp((D * D + Di * Di - (r + ri + 3) * (r + ri + 3)) / (2 * D * Di), -1, 1));
    var top = PI + (4 * step + last) / 2 + 0.05;                              // the arc of gears, centred on nine o'clock and a touch above
    var L = { key: key, x: x0, y: y0, R: R, r: r, ang: [], wheels: [], idol: null };
    for (k = 0; k < 5; k++) { a = top - k * step; L.ang.push(a); L.wheels.push({ x: x0 + cos(a) * D, y: y0 + sin(a) * D }); }
    a = top - 4 * step - last;
    L.idol = { x: x0 + cos(a) * Di, y: y0 + sin(a) * Di, r: ri };
    return (LAY = L);
  }
  function hit(w, h, x, y, slots) {
    var L = layout(w, h), best = null, bd = 1e9, k, d;
    for (k = 0; k < 5; k++) { d = Math.hypot(x - L.wheels[k].x, y - L.wheels[k].y); if (d < bd && d < max(L.r + 2, 22)) { bd = d; best = { wheel: k }; } }
    d = Math.hypot(x - L.idol.x, y - L.idol.y);
    if (d < bd && d < L.idol.r + TIP) return { idol: true };
    if (best) return best;
    var b = box(L);
    k = I.dial.hit(b, b, x - L.x + b / 2, y - L.y + b / 2);
    if (k >= 0) return { hour: k };
    k = slots ? I.dial.seatHit(b, b, x - L.x + b / 2, y - L.y + b / 2, slots) : -1;
    return k >= 0 ? { slot: k } : null;
  }
  function box(L) { return L.R * 2.06; }                                      // 22-dial keeps 3% for its soft edge

  /* ------------------------------------------------------------------ sprites */
  var CACHE = {}, count = 0;
  function sprite(kind, r, dens) {
    var px = Math.round(r * dens * 2) / 2, key = kind + px, c = CACHE[key];
    if (c) return c;
    if (count > 16) { CACHE = {}; count = 0; }
    c = CACHE[key] = document.createElement('canvas'); count++;
    var n = Math.ceil(px * 1.2) * 2, g = c.getContext('2d');
    c.width = c.height = n; g.translate(n / 2, n / 2); g.scale(px, px);
    (kind === 'glow' ? drawGlow : drawGear)(g, kind);
    return c;
  }
  function drawGlow(g) {
    var q = g.createRadialGradient(0, 0, 0.55, 0, 0, 1.2);
    q.addColorStop(0, 'rgba(255,205,110,0)'); q.addColorStop(0.55, 'rgba(255,205,110,0.8)'); q.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = q; g.fillRect(-1.2, -1.2, 2.4, 2.4);
  }
  function teeth(g, n) {
    var k, a, s = TAU / n, r1 = 0.86, r2 = 1.04;
    g.beginPath();
    for (k = 0; k < n; k++) {
      a = k * s;                                                              // a tooth is centred on angle 0
      g.lineTo(cos(a - s * 0.3) * r1, sin(a - s * 0.3) * r1); g.lineTo(cos(a - s * 0.15) * r2, sin(a - s * 0.15) * r2);
      g.lineTo(cos(a + s * 0.15) * r2, sin(a + s * 0.15) * r2); g.lineTo(cos(a + s * 0.3) * r1, sin(a + s * 0.3) * r1);
    }
    g.closePath();
  }
  function drawGear(g, kind) {
    var idol = kind === 'idol', n = idol ? N_IDOL : N, k, a, q;
    if (kind === 'far' || kind === 'open') {                                  // not owned: an outline, brighter once it can be had
      teeth(g, n); g.fillStyle = kind === 'open' ? 'rgba(60,42,20,0.75)' : 'rgba(30,21,12,0.6)'; g.fill();
      g.lineWidth = 0.045; g.strokeStyle = kind === 'open' ? 'rgba(244,210,122,0.75)' : 'rgba(217,164,65,0.28)'; g.stroke();
      g.beginPath(); g.arc(0, 0, 0.62, 0, TAU); g.stroke();
      return;
    }
    g.save(); g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 6; g.shadowOffsetY = 2; teeth(g, n); g.fillStyle = '#3a2208'; g.fill(); g.restore();
    q = g.createLinearGradient(-0.8, -0.9, 0.8, 0.9);
    if (idol) { q.addColorStop(0, '#f2f6ff'); q.addColorStop(0.45, '#7487a8'); q.addColorStop(1, '#232c42'); }      // Star-Iron, as the main train is by now
    else { q.addColorStop(0, '#ffe9ad'); q.addColorStop(0.45, '#c28d35'); q.addColorStop(1, '#5a3710'); }
    teeth(g, n); g.fillStyle = q; g.fill();
    g.lineWidth = 0.03; g.strokeStyle = 'rgba(20,10,2,0.8)'; g.stroke();
    g.beginPath(); g.arc(0, 0, 0.72, 0, TAU); g.fillStyle = idol ? '#141a28' : '#21150a'; g.fill();
    g.lineWidth = 0.05; g.strokeStyle = 'rgba(255,240,200,0.35)'; g.stroke();
    if (idol) {                                                               // an open face for the figure; studs on the rim show it turning
      for (k = 0; k < 5; k++) { a = k * TAU / 5; g.beginPath(); g.arc(cos(a) * 0.79, sin(a) * 0.79, 0.04, 0, TAU); g.fillStyle = '#141a28'; g.fill(); }
      return;
    }
    g.lineCap = 'round';
    for (k = 0; k < 5; k++) {
      a = k * TAU / 5 + 0.2;
      g.beginPath(); g.moveTo(cos(a) * 0.3, sin(a) * 0.3); g.quadraticCurveTo(cos(a + 0.28) * 0.52, sin(a + 0.28) * 0.52, cos(a) * 0.76, sin(a) * 0.76);
      g.lineWidth = 0.13; g.strokeStyle = '#b98632'; g.stroke();
    }
    g.beginPath(); g.arc(0, 0, 0.3, 0, TAU); g.fillStyle = '#c8953d'; g.fill();
    g.lineWidth = 0.05; g.strokeStyle = '#3a2208'; g.stroke();
    g.beginPath(); g.arc(0, 0, 0.12, 0, TAU); g.fillStyle = '#1a1007'; g.fill();
  }
  /* the automaton, standing: the figure of the Automaton tab (21-fx drawAutomaton) cut down to what reads at 36 px. r = the gear's radius */
  function figure(c, r) {
    var k, x;
    c.save(); c.scale(r, r); c.lineCap = c.lineJoin = 'round';
    c.fillStyle = c.strokeStyle = '#f4d27a';
    c.beginPath(); c.moveTo(-0.13, -0.33); c.lineTo(-0.13, -0.47); c.arc(0, -0.47, 0.13, PI, 0); c.lineTo(0.13, -0.33); c.closePath(); c.fill();   // head
    c.beginPath(); c.moveTo(-0.23, -0.26); c.lineTo(0.23, -0.26); c.lineTo(0.13, 0.12); c.lineTo(-0.13, 0.12); c.closePath(); c.fill();          // chest
    c.lineWidth = 0.08; c.stroke();
    for (k = -1; k < 2; k += 2) {
      x = k * 0.36; c.lineWidth = 0.1; c.beginPath(); c.moveTo(x, -0.22); c.lineTo(k * 0.41, 0.17); c.stroke();
      x = k * 0.1; c.lineWidth = 0.13; c.beginPath(); c.moveTo(x, 0.24); c.lineTo(k * 0.13, 0.55); c.stroke();
    }
    c.fillStyle = '#c8402a'; c.beginPath(); c.arc(0, -0.09, 0.085, 0, TAU); c.fill();                                                          // the Heart
    c.restore();
  }
  function blit(ctx, c, r, dens) { var n = c.width / dens; ctx.drawImage(c, -n / 2, -n / 2, n, n); }

  /* ------------------------------------------------------------------ paint */
  /* wheel angles for the first wheel standing at `rot`: each meshes with the one before it (a tooth of one in a gap of the other) */
  function mesh(L, rot) {
    var out = [rot], k, phi, f, s = TAU / N;
    for (k = 1; k < 5; k++) {
      phi = Math.atan2(L.wheels[k].y - L.wheels[k - 1].y, L.wheels[k].x - L.wheels[k - 1].x);
      f = (phi - out[k - 1]) / s;
      out.push(phi + PI - (0.5 - f) * s);
    }
    return out;
  }
  function paint(ctx, w, h, v, t) {
    if (!(w > 40) || !(h > 40) || !I.dial) return;
    var L = layout(w, h), m = ctx.getTransform ? ctx.getTransform() : null, dens = m ? Math.sqrt(m.a * m.a + m.b * m.b) : 1;
    var calm = !!v.reducedMotion, sT = v.swingT >= 0 ? v.swingT : 1e9, b = box(L), k, o, a, c;
    var wind = clamp(+v.wind || 0, 0, 1), e = calm ? 1 : ease(sT / 0.9);
    var run = (((+v.swings || 0) % (N * N_IDOL)) - 1 + e) * TURN + (calm ? 0 : +v.run || 0);          // in teeth, the same for every gear of the train

    /* the Idol first: it drives the train, faster the higher it climbs, and a ring round it fills to the Awaken */
    o = L.idol;
    ctx.save(); ctx.translate(o.x, o.y);
    ctx.save(); ctx.rotate(-run * TAU / N_IDOL); blit(ctx, sprite('idol', o.r * 0.84, dens), 0, dens); ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, o.r * 0.99, 0, TAU); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, o.r * 0.99, -PI / 2, -PI / 2 + TAU * clamp(+v.climb || 0, 0, 1)); ctx.strokeStyle = v.climb >= 1 ? '#b8fff3' : '#5fc9bb'; ctx.stroke();
    figure(ctx, o.r * 0.84);
    ctx.restore();

    /* the wheels, outermost behind */
    var angs = mesh(L, run * TAU / N), still = mesh(L, 0);                     // one not installed yet stands still
    for (k = 4; k >= 0; k--) {
      var wh = v.wheels && v.wheels[k];
      if (!wh) continue;
      o = L.wheels[k];
      ctx.save(); ctx.translate(o.x, o.y);
      if (wh.can) { ctx.globalAlpha = calm ? 0.95 : 0.75 + 0.25 * sin(t * 3); blit(ctx, sprite('glow', L.r * 1.12, dens), 0, dens); ctx.globalAlpha = 1; }
      ctx.save(); ctx.rotate((wh.lvl > 0 ? angs : still)[k]); blit(ctx, sprite(wh.lvl > 0 ? 'gear' : wh.open ? 'open' : 'far', L.r, dens), 0, dens); ctx.restore();
      if (wh.lvl > 0) {
        if (wh.told < TELL) {                                                  // the level, just after it was bought
          ctx.globalAlpha = calm ? 1 : clamp((TELL - wh.told) / 0.4, 0, 1);
          ctx.beginPath(); ctx.arc(0, 0, L.r * 0.56, 0, TAU); ctx.fillStyle = '#1a1007'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#ffe7a6'; ctx.stroke();
          label(ctx, String(wh.lvl), L.r * (wh.lvl > 99 ? 0.5 : 0.66), '#ffeec2'); ctx.globalAlpha = 1;
        }
      } else if (wh.open) label(ctx, '+', L.r * 0.8, '#ffe7a6');
      ctx.restore();
    }

    /* the dial over them */
    ctx.save(); ctx.translate(L.x - b / 2, L.y - b / 2); I.dial.paint(ctx, b, b, v, t); ctx.restore();

    ctx.save(); ctx.translate(L.x, L.y); ctx.lineCap = 'butt';
    /* how far the coming swing has wound up */
    if (wind > 0.004) {
      ctx.beginPath(); ctx.arc(0, 0, L.R * WELL, -PI / 2, -PI / 2 + TAU * wind);
      ctx.lineWidth = max(2, L.R * 0.022); ctx.strokeStyle = wind >= 1 ? '#b8fff3' : '#5fc9bb'; ctx.stroke();
    }
    /* its steps: a notch at each, lit once passed */
    for (k = 1; k <= (v.steps || 0); k++) {
      a = k / v.steps * TAU - PI / 2; c = L.R * WELL;
      ctx.beginPath(); ctx.moveTo(cos(a) * (c - L.R * 0.05), sin(a) * (c - L.R * 0.05)); ctx.lineTo(cos(a) * (c + L.R * 0.022), sin(a) * (c + L.R * 0.022));
      ctx.lineWidth = max(2.5, L.R * 0.024); ctx.strokeStyle = wind >= k / v.steps - 0.001 ? '#e8fffb' : '#f4d27a'; ctx.stroke();
    }
    /* and where it would carry the hand: the groove ahead of it, and a ghost of the hand */
    var from = clamp(+v.progress || 0, 0, 1), to = clamp(+v.next || 0, 0, 1);
    if (to > from + 0.0005 && (calm || sT > 1.1)) {
      a = to * TAU - PI / 2; c = from * TAU - PI / 2;
      ctx.beginPath(); ctx.arc(0, 0, L.R * GROOVE, c, a); ctx.lineWidth = max(2.4, L.R * 0.026); ctx.strokeStyle = 'rgba(127,243,223,0.85)'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cos(a) * L.R * 0.5, sin(a) * L.R * 0.5); ctx.lineTo(cos(a) * L.R * 0.93, sin(a) * L.R * 0.93);
      ctx.lineCap = 'round'; ctx.lineWidth = max(1.5, L.R * 0.014); ctx.strokeStyle = 'rgba(160,250,235,0.75)'; ctx.stroke();
    }
    ctx.restore();
  }
  function label(ctx, text, size, col) {
    ctx.font = '700 ' + size.toFixed(1) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = col; ctx.fillText(text, 0, size * 0.06);
  }

  I.towerStage = { paint: paint, layout: layout, hit: hit, TELL: TELL,
    hourAt: function (w, h, i) { var L = layout(w, h), b = box(L), p = I.dial.hourAt(b, b, i); return { x: L.x - b / 2 + p.x, y: L.y - b / 2 + p.y, r: p.r }; } };
})(globalThis.IDOL = globalThis.IDOL || {});
