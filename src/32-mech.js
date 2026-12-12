/* idol — Mechanism tab. Lane: panel-mech. Contract §8.
   The screen the player lives on: the Ratchet Pawl card before the Pawl, then a sticky buy-mode / Overwind header,
   one row per main gear (buy, Temper, Perfected, teaser, sealed), the four Movements and a Rewind teaser.
   Registers I.ui.panels.mech = { mount, update, onShow, onHide }. DOM is built once; every write is cached.
   Rows are derived from state on every update (never one-way), events only trigger animations. */
(function (I) {
  'use strict';

  var ui = I.ui = I.ui || {};
  ui.panels = ui.panels || {};
  var B = I.BAL || {};
  var doc = typeof document !== 'undefined' ? document : null;
  var TAU = Math.PI * 2;
  var errSeen = {};

  /* ---------- helpers ---------- */
  function errOnce(tag, e) {
    if (errSeen[tag]) return;
    errSeen[tag] = 1;
    console.error('[idol/mech ' + tag + ']', e);
  }
  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function setText(n, t) { if (n._t !== t) { n._t = t; n.textContent = t; } }
  function setCls(n, c, on) {
    var k = '_c' + c;
    on = !!on;
    if (n[k] !== on) { n[k] = on; n.classList.toggle(c, on); }
  }
  function setHidden(n, h) { h = !!h; if (n._h !== h) { n._h = h; n.hidden = h; } }
  function setVar(n, prop, v) {
    var k = '_v' + prop;
    if (n[k] !== v) { n[k] = v; n.style.setProperty(prop, v); }
  }
  function setAttr(n, a, v) {
    var k = '_a' + a;
    if (n[k] !== v) { n[k] = v; n.setAttribute(a, v); }
  }
  function num(x) { return x && typeof x.toNumber === 'function' ? x.toNumber() : Number(x) || 0; }
  function fmt(x, o) { return I.fmt ? I.fmt(x, o) : String(num(x)); }
  function clamp01(x) { return x > 0 ? (x < 1 ? x : 1) : 0; }
  function nowMs() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }
  function haptic(k) { try { if (I.haptic) I.haptic(k); } catch (e) { /* optional */ } }
  function emitUi(type) { try { I.emit('ui', { type: type }); } catch (e) { errOnce('emit', e); } }
  function icon(n) { return ui.icon ? ui.icon(n) : ''; }
  function pctText(f) {
    var t = I.fmtPct ? I.fmtPct(f) : String(Math.round(f * 1000) / 10) + '%';
    return t.charAt(0) === '-' ? '−' + t.slice(1) : t;
  }
  function pctPlain(frac) { return String(Math.floor(clamp01(frac) * 100)) + '%'; }
  function speedText(sp) {
    var x = num(sp);
    if (!(x > 0)) return '0 rev/s';
    if (x < 0.095) return (Math.round(x * 1000) / 1000) + ' rev/s';
    return fmt(sp) + ' rev/s';
  }
  function once(node, cls, ms) {
    /* the layout read is what restarts an animation already running; a node that is not running it needs none */
    if (node.classList.contains(cls)) {
      node.classList.remove(cls);
      void node.offsetWidth;
    }
    node.classList.add(cls);
    var done = false;
    function end() {
      if (done) return;
      done = true;
      node.classList.remove(cls);
      node.removeEventListener('animationend', onEnd);
    }
    function onEnd(e) { if (e.target === node) end(); }
    node.addEventListener('animationend', onEnd);
    setTimeout(end, ms || 1100);
  }
  /* once() for the per-event path (a Temper): the same class, the same end rules, but the restart never reads layout.
     Each call moves the node on to the next of three identically defined keyframe names (cls, cls-1, cls-2 in the
     style sheet), so the name always differs from whatever was styled last and the animation starts over on the next
     painted frame, on the layer it already has.
     hold (ms): when the animation ends the class stays, switched off by cls-off (animation: none, nothing drawn), and
     is only taken away this long after the last call. A row's flash needs a row-sized layer; held, a burst of Tempers
     reuses one layer instead of making one per Temper. */
  function pulse(node, cls, ms, hold) {
    var k = '_p' + cls, v = ((node[k] | 0) + 1) % 3, cl = node.classList;
    node[k] = v;
    cl.remove(cls + '-1', cls + '-2', cls + '-off');
    if (v) cl.add(cls + '-' + v);
    cl.add(cls);
    var done = false;
    function end() {
      if (done) return;
      done = true;
      if (hold) cl.add(cls + '-off'); else cl.remove(cls);
      node.removeEventListener('animationend', onEnd);
    }
    function onEnd(e) { if (e.target === node) end(); }
    node.addEventListener('animationend', onEnd);
    setTimeout(end, ms || 1100);
    if (hold) {
      var g = node[k + 'g'] = (node[k + 'g'] | 0) + 1;
      setTimeout(function () { if (node[k + 'g'] === g) cl.remove(cls, cls + '-1', cls + '-2', cls + '-off'); }, hold);
    }
  }
  var defer = typeof queueMicrotask === 'function' ? queueMicrotask
    : typeof Promise !== 'undefined' ? function (f) { Promise.resolve().then(f); } : function (f) { setTimeout(f, 0); };
  /* the animation clock (the time a CSS animation started this frame begins at) */
  function animNow() {
    var t = doc && doc.timeline ? doc.timeline.currentTime : null;
    return typeof t === 'number' ? t : nowMs();
  }

  /* ---------- metal palettes for the mini gear icons (mirrors the main renderer's tiers) ---------- */
  var METAL = [
    { hi: '#f8e08f', mid: '#d9a441', lo: '#9a6620', deep: '#4a2e0a', rim: '#fff0b8', hub: '#fff3c4' },
    { hi: '#f1f6fb', mid: '#aab6c3', lo: '#68768a', deep: '#222a35', rim: '#eaf3ff', hub: '#d9eaff' },
    { hi: '#79a8ff', mid: '#2f5cc4', lo: '#1a3584', deep: '#071030', rim: '#a8e3ff', hub: '#a6f2ff' },
    { hi: '#c9b9e6', mid: '#836cad', lo: '#4c3f74', deep: '#181129', rim: '#e0d3ff', hub: '#efe6ff' },
    { hi: '#323a58', mid: '#171c30', lo: '#0c0f1b', deep: '#030409', rim: '#ffeeb0', hub: '#fff1c8' }
  ];
  var DIM = { hi: '#5a4a38', mid: '#3c3226', lo: '#261e16', deep: '#120e0a', rim: '#8f7a58', hub: '#b79d70' };
  var ICON_PX = 44;

  function gearPath(g, cx, cy, ro, ri, n) {
    var step = TAU / n, i, k, a, pts, d;
    g.beginPath();
    for (i = 0; i < n; i++) {
      a = i * step - Math.PI / 2;
      pts = [[a - step * 0.31, ri], [a - step * 0.17, ro], [a + step * 0.17, ro], [a + step * 0.31, ri]];
      for (k = 0; k < 4; k++) {
        d = pts[k];
        if (i === 0 && k === 0) g.moveTo(cx + Math.cos(d[0]) * d[1], cy + Math.sin(d[0]) * d[1]);
        else g.lineTo(cx + Math.cos(d[0]) * d[1], cy + Math.sin(d[0]) * d[1]);
      }
    }
    g.closePath();
  }
  function rnd(seed) {
    var x = seed >>> 0;
    return function () { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
  }
  /* one small gear on a 44 CSS px canvas: mode 'metal' | 'dim' (unowned) | 'ghost' (locked outline) */
  function drawGearIcon(cv, teeth, metal, mode, dpr, seed) {
    var S = ICON_PX, px = Math.round(S * dpr), g = cv.getContext('2d');
    if (cv.width !== px) { cv.width = px; cv.height = px; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, px, px);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var c = S / 2, ro = 19.6, ri = 16.0;
    var n = Math.max(8, Math.min(18, Math.round(8 + (teeth - 12) / 52 * 10)));
    var P = mode === 'dim' ? DIM : METAL[Math.max(0, Math.min(4, metal))];
    var gr, i, a;
    if (mode === 'ghost') {
      gearPath(g, c, c, ro, ri, n);
      g.lineJoin = 'round';
      g.setLineDash([3, 2.4]);
      g.strokeStyle = 'rgba(217,164,65,0.55)';
      g.lineWidth = 1.2;
      g.stroke();
      g.setLineDash([1.2, 3.4]);
      g.beginPath(); g.arc(c, c, ri * 0.62, 0, TAU); g.strokeStyle = 'rgba(217,164,65,0.34)'; g.stroke();
      g.setLineDash([]);
      g.beginPath(); g.arc(c, c, 3, 0, TAU); g.strokeStyle = 'rgba(217,164,65,0.4)'; g.stroke();
      return;
    }
    /* body with a soft drop shadow */
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.7)';
    g.shadowBlur = 4;
    g.shadowOffsetY = 1.6;
    gr = g.createLinearGradient(c - ro, c - ro, c + ro, c + ro);
    if (metal === 3 && mode !== 'dim') {
      gr.addColorStop(0, '#d7b6ff'); gr.addColorStop(0.3, '#8fd9e0'); gr.addColorStop(0.55, '#8467c7'); gr.addColorStop(0.8, '#6fd0c4'); gr.addColorStop(1, '#4c3f74');
    } else {
      gr.addColorStop(0, P.hi); gr.addColorStop(0.38, P.mid); gr.addColorStop(0.72, P.lo); gr.addColorStop(1, P.deep);
    }
    gearPath(g, c, c, ro, ri, n);
    g.fillStyle = gr;
    g.fill();
    g.restore();
    /* lit rim: bright upper-left, faint lower-right */
    gr = g.createLinearGradient(c - ro, c - ro, c + ro, c + ro);
    gr.addColorStop(0, P.rim); gr.addColorStop(0.45, 'rgba(255,255,255,0.05)'); gr.addColorStop(1, 'rgba(255,255,255,0.28)');
    gearPath(g, c, c, ro, ri, n);
    g.lineJoin = 'round';
    g.lineWidth = 0.9;
    g.strokeStyle = gr;
    g.globalAlpha = mode === 'dim' ? 0.6 : 0.95;
    g.stroke();
    if (metal === 4 && mode !== 'dim') {
      g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,226,150,0.85)';
      gearPath(g, c, c, ro - 0.4, ri, n); g.stroke();
    }
    g.globalAlpha = 1;
    /* face disc with a turned groove */
    gr = g.createRadialGradient(c - ri * 0.3, c - ri * 0.36, 0, c, c, ri);
    gr.addColorStop(0, P.hi); gr.addColorStop(0.55, P.mid); gr.addColorStop(1, P.lo);
    if (metal === 4 && mode !== 'dim') { gr = g.createRadialGradient(c - 3, c - 4, 0, c, c, ri); gr.addColorStop(0, '#2a3252'); gr.addColorStop(0.6, '#151a2c'); gr.addColorStop(1, '#090b14'); }
    g.beginPath(); g.arc(c, c, ri * 0.93, 0, TAU);
    g.fillStyle = gr; g.globalAlpha = 0.9; g.fill(); g.globalAlpha = 1;
    g.beginPath(); g.arc(c, c, ri * 0.93, 0, TAU);
    g.strokeStyle = 'rgba(0,0,0,0.38)'; g.lineWidth = 0.9; g.stroke();
    g.beginPath(); g.arc(c, c, ri * 0.93 - 0.9, 0, TAU);
    g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 0.6; g.stroke();
    /* five spoke windows punched through to the background */
    var step = TAU / 5, r1 = ri * 0.32, r2 = ri * 0.72, w = step * 0.3;
    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    for (i = 0; i < 5; i++) {
      a = i * step + step / 2 - Math.PI / 2;
      g.beginPath();
      g.arc(c, c, r2, a - w, a + w);
      g.arc(c, c, r1, a + w * 0.9, a - w * 0.9, true);
      g.closePath();
      g.fill();
    }
    g.restore();
    /* window edges: a catch-light below, a shadow above */
    g.lineWidth = 0.8;
    for (i = 0; i < 5; i++) {
      a = i * step + step / 2 - Math.PI / 2;
      g.beginPath();
      g.arc(c, c, r2, a - w, a + w);
      g.arc(c, c, r1, a + w * 0.9, a - w * 0.9, true);
      g.closePath();
      g.strokeStyle = 'rgba(0,0,0,0.5)';
      g.stroke();
    }
    /* hub */
    gr = g.createRadialGradient(c - 1.6, c - 1.8, 0, c, c, ri * 0.3);
    gr.addColorStop(0, P.hi); gr.addColorStop(0.6, P.mid); gr.addColorStop(1, P.deep);
    g.beginPath(); g.arc(c, c, ri * 0.28, 0, TAU);
    g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 0.8; g.stroke();
    g.beginPath(); g.arc(c, c, 1.6, 0, TAU);
    g.fillStyle = P.hub; g.fill();
    if (metal === 4 && mode !== 'dim') {
      var r = rnd(seed * 977 + 13), k;
      g.fillStyle = 'rgba(255,248,220,0.9)';
      for (k = 0; k < 9; k++) {
        a = r() * TAU;
        var rr = ri * (0.35 + r() * 0.55);
        g.globalAlpha = 0.35 + r() * 0.6;
        g.beginPath(); g.arc(c + Math.cos(a) * rr, c + Math.sin(a) * rr, 0.35 + r() * 0.45, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
    }
  }

  /* ---------- state helpers ---------- */
  function mods(s) { try { return I.mods(s); } catch (e) { errOnce('mods', e); return s._m || {}; } }
  function challengeName(s) {
    try {
      var ch = I.challenge && I.challenge.active ? I.challenge.active(s) : null;
      if (ch && ch.def) return ch.def;
    } catch (e) { errOnce('challenge', e); }
    return null;
  }
  function gearDefs() { return B.GEARS || []; }
  function metalName(t) { return (B.METALS && B.METALS[t]) || 'Metal'; }

  /* row layout from state: 'active' | 'teaser' | 'sealed' | 'hidden' for each main gear.
     A gear is shown when owned or unlocked (Temper drops levels below the unlock threshold, so ownership counts);
     the first gear past the last shown one is the teaser. Gears past M.gearLimit show as sealed. */
  function layoutOf(s, M) {
    var gs = s.trains.main, n = gs.length, lim = M.gearLimit == null ? n : M.gearLimit, last = 0, i, out = [];
    /* A row that has once been shown keeps its place for good (s.seen['mech:gN']). Resets used to take the rows
       away and automation brought them back seconds later, which moved the whole list under the player's finger. */
    var seen = s.seen || (s.seen = {});
    for (i = 0; i < n; i++) {
      if (gs[i].lvl > 0 || I.sim.unlocked(s, 'main', i)) { last = i; if (!seen['mech:g' + i]) seen['mech:g' + i] = true; }
      else if (seen['mech:g' + i]) last = i;
    }
    for (i = 0; i < n; i++) {
      var st = 'hidden', own = gs[i].lvl > 0 || I.sim.unlocked(s, 'main', i) || !!seen['mech:g' + i];
      if (i >= lim) {
        if (i <= last || (i === last + 1 && i === lim)) st = 'sealed';
      } else if (own) st = 'active';
      else if (i <= last + 1) st = 'teaser';
      out.push(st);
    }
    return out;
  }

  /* ====================================================================
     Panel
     ==================================================================== */
  var P = {
    root: null, pawl: null, main: null, head: null, rows: [], globals: [], rw: null,
    primed: false, visible: false, hasPawl: null, dpr: 1, eventsBound: false, glNote: null, glAuto: [], autoNote: null, tq: [], io: null
  };

  var PAWL_SVG = (function () {
    var N = 12, cx = 34, cy = 40, Ro = 24, Rr = 19, d = '', k, s = TAU / N;
    function pt(r, a) { return (cx + Math.cos(a) * r).toFixed(2) + ' ' + (cy + Math.sin(a) * r).toFixed(2); }
    for (k = 0; k < N; k++) {
      var a = k * s - Math.PI / 2;
      d += (k === 0 ? 'M' : 'L') + pt(Rr, a) + 'L' + pt(Ro, a + s * 0.8) + 'L' + pt(Rr, a + s * 0.86) + 'L' + pt(Rr, a + s);
    }
    d += 'Z';
    var holes = '';
    for (k = 0; k < 5; k++) {
      var h = k * TAU / 5 - Math.PI / 2 + 0.31, w = 0.5;
      holes += 'M' + pt(6.4, h - w) + 'A6.4 6.4 0 0 1 ' + pt(6.4, h + w) + 'L' + pt(14, h + w * 0.8) + 'A14 14 0 0 0 ' + pt(14, h - w * 0.8) + 'Z';
    }
    /* pawl: a lever from its pivot to a tip seated in a valley of the wheel */
    var ta = -Math.PI / 2 + s + s * 0.93, tx = cx + Math.cos(ta) * (Rr + 0.6), ty = cy + Math.sin(ta) * (Rr + 0.6);
    var px = 68, py = 9, dx = tx - px, dy = ty - py, L = Math.sqrt(dx * dx + dy * dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    function P2(x, y) { return x.toFixed(2) + ' ' + y.toFixed(2); }
    var lever = 'M' + P2(px + nx * 3.6, py + ny * 3.6) + 'L' + P2(tx - ux * 6 + nx * 2.4, ty - uy * 6 + ny * 2.4) +
      'L' + P2(tx + ux * 1.2 + nx * 0.4, ty + uy * 1.2 + ny * 0.4) + 'L' + P2(tx - ux * 3 - nx * 1.6, ty - uy * 3 - ny * 1.6) +
      'L' + P2(px - nx * 3.6, py - ny * 3.6) + 'Z';
    return '<svg viewBox="0 0 76 72" aria-hidden="true" focusable="false">' +
      '<defs><linearGradient id="mechPawlG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8e08f"/><stop offset=".4" stop-color="#d9a441"/><stop offset=".75" stop-color="#9a6620"/><stop offset="1" stop-color="#4a2e0a"/></linearGradient>' +
      '<linearGradient id="mechPawlS" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6eef6"/><stop offset=".5" stop-color="#8795a4"/><stop offset="1" stop-color="#3a444f"/></linearGradient></defs>' +
      '<g class="mech-pawl-wheel"><path d="' + d + holes + '" fill="url(#mechPawlG)" fill-rule="evenodd" stroke="#fff0b8" stroke-opacity=".55" stroke-width=".8" stroke-linejoin="round"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="3.8" fill="#fff3c4" stroke="#4a2e0a" stroke-width=".8"/></g>' +
      '<path d="' + lever + '" fill="url(#mechPawlS)" stroke="#161b22" stroke-width=".9" stroke-linejoin="round"/>' +
      '<circle cx="' + px + '" cy="' + py + '" r="3.6" fill="#d9a441" stroke="#4a2e0a" stroke-width=".9"/>' +
      '<circle cx="' + px + '" cy="' + py + '" r="1.2" fill="#fff3c4"/></svg>';
  })();

  var FORGE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 8.5h13.2c0 2.3-1.6 3.3-3.4 3.6.7.9.7 1.900.1 2.900H16v2.500H8v-2.500h2.600c-.600-1-.600-2 .1-2.900C8.500 11.800 7.200 10.800 7 9.900c-1.500-.1-2.500-.4-3.500-1.400zM16.700 8.500c1.800 0 3.400-.7 4.300-2" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* ---------- Pawl card ---------- */
  function buildPawl() {
    var c = el('section', 'mech-pawl card');
    c.setAttribute('aria-label', 'Ratchet Pawl');
    c.innerHTML =
      '<div class="mech-pawl-top"><div class="mech-pawl-art">' + PAWL_SVG + '</div>' +
      '<div class="mech-pawl-txt"><h2 class="mech-pawl-title">Ratchet Pawl</h2>' +
      '<p class="mech-pawl-sub">Winds the Heart Gear forever</p></div></div>' +
      '<div class="mech-pawl-prog"><div class="progress"><i></i></div>' +
      '<div class="mech-pawl-nums num"><span class="mech-pawl-have"></span><span class="mech-pawl-need"></span></div></div>';
    var cost = I.BAL.PAWL_COST;
    var buy = ui.buyButton({
      action: { k: 'pawl' },
      title: 'Fit the Pawl',
      desc: 'The Heart turns without your hand',
      showPct: true
    });
    buy.classList.add('mech-pawl-buy');
    c.appendChild(buy);
    var hint = el('p', 'mech-hint');
    c.appendChild(hint);
    c._bar = c.querySelector('.progress > i');
    c._have = c.querySelector('.mech-pawl-have');
    c._need = c.querySelector('.mech-pawl-need');
    c._buy = buy;
    c._hint = hint;
    c._cost = cost;
    return c;
  }
  function updatePawl(s) {
    var c = P.pawl, cost = c._cost, have = s.res.ticks, f = 0;
    try { f = clamp01(have.div(cost).toNumber()); } catch (e) { f = 0; }
    setVar(c._bar, '--p', (Math.round(f * 1000) / 10) + '%');
    setText(c._have, fmt(have));
    setText(c._need, '/ ' + fmt(cost) + ' Ticks');
    setCls(c, 'is-ready', f >= 1);
    setText(c._hint, f >= 1
      ? 'Fit the Pawl and the Heart Gear turns on its own.'
      : 'Hold the mainspring above to wind the Heart Gear.');
    c._buy.update(s);
  }

  /* ---------- sticky header ---------- */
  function buildHead() {
    var h = el('div', 'mech-head');
    h.appendChild(ui.buyModeToggle());
    var ow = el('div', 'mech-ow');
    ow.innerHTML = '<span class="mech-ow-clip"><span class="mech-ow-fill"></span></span><span class="mech-ow-ic"></span><span class="mech-ow-lbl">Overwind</span><b class="mech-ow-val num"></b>';
    ow._fill = ow.querySelector('.mech-ow-fill');
    ow._val = ow.querySelector('.mech-ow-val');
    ow._lbl = ow.querySelector('.mech-ow-lbl');
    ow.querySelector('.mech-ow-ic').innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="3.4 2.6"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/></svg>';
    h.appendChild(ow);
    h._ow = ow;
    return h;
  }
  function updateHead(s, M) {
    var ow = P.head._ow, o = s.overwind || {}, st, val, f = 0;
    var dur = B.OVERWIND || { cd: 60, dur: 20 };
    if (M.noOverwind) { st = 'sealed'; val = 'Sealed'; }
    else if (o.active > 0) {
      st = 'active';
      val = Math.ceil(o.active) + 's';
      var total = dur.dur + (M.owDur || 0);
      f = total > 0 ? clamp01(o.active / total) : 1;
    } else if (o.charge >= 1) { st = 'ready'; val = 'Ready'; f = 1; }
    else { st = 'charge'; f = clamp01(o.charge || 0); val = pctPlain(f); }
    setAttr(ow, 'data-st', st);
    setText(ow._val, val);
    var fw = Math.round(f * 200) / 200;
    if (ow._f !== fw) { ow._f = fw; ow._fill.style.transform = 'scaleX(' + fw + ')'; }
    setAttr(ow, 'data-tip', st === 'ready' ? 'Overwind is ready: press and hold the gears' : st === 'sealed' ? 'No Overwind in this challenge' :
      st === 'active' ? 'Overwound: every gear turns faster for a few seconds' : 'Overwind is charging. When it is ready, hold the gears to wind it');
  }

  /* ---------- per-item auto-buyer plate ----------
     One small brass plate per owned gear row and per Movement. Before the first Rewind it is hidden entirely; then it
     is a priced plate (tap to buy with Cogs) that becomes an on/off switch once the auto-buyer is installed. */
  var NO_AUTO_MSG = 'No automation in this challenge';
  function hasRewound(s) {
    var c = s.counts || {};
    return !!(c.rewinds || c.overhauls || c.awakens);
  }
  function autoFn(name) { return I.layers && I.layers[name] ? I.layers[name] : null; }
  function autoInstalled(s, kind, key) {
    var f = autoFn('autoInstalled');
    try { return f ? !!f(s, kind, key) : false; } catch (e) { errOnce('autoInst', e); return false; }
  }
  function autoAct(kind, key) {
    return kind === 'gear' ? { k: 'autobuy', kind: 'gear', i: key } : { k: 'autobuy', kind: 'global', id: key };
  }
  function switchOn(s, kind, key) {
    var a = s.auto || {};
    return kind === 'gear' ? !(a.gearOn && a.gearOn[key] === false) : !(a.globalOn && a.globalOn[key] === false);
  }
  function ownedAuto(s, kind, key) {
    var o = s.autoOwn;
    return !!(o && (kind === 'gear' ? o.gears && o.gears[key] : o.globals && o.globals[key]));
  }
  function autoName(kind, key) {
    if (kind === 'gear') return (gearDefs()[key] || {}).name || 'gear';
    return ((B.GLOBALS || {})[key] || {}).name || String(key);
  }

  function buildAuto(kind, key) {
    var b = el('button', 'mech-auto');
    b.type = 'button';
    b.hidden = true;
    b.innerHTML =
      '<span class="ma-lbl">Auto</span>' +
      '<span class="ma-cost"><span class="ma-ico res-cogs">' + icon('cogs') + '</span><b class="ma-amt num"></b></span>' +
      '<span class="ma-lockic">' + icon('lock') + '</span>' +
      '<span class="ma-sw"><i></i></span>';
    b._amt = b.querySelector('.ma-amt');
    b._kind = kind; b._key = key;
    b._name = autoName(kind, key);
    b.addEventListener('click', function () { onAutoTap(b); });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    return b;
  }

  function autoDeny(b) {
    emitUi('deny'); haptic('tap');
    once(b, 'is-deny', 320);
  }

  function onAutoTap(b) {
    var s = I.S, kind = b._kind, key = b._key, M, inst, ok = false, a, inf;
    if (!s) return;
    M = mods(s);
    if (M.noAuto) { ui.toast && ui.toast(NO_AUTO_MSG, 'warn'); autoDeny(b); return; }
    inst = autoInstalled(s, kind, key);
    if (inst) {
      a = kind === 'gear' ? { k: 'setAuto', key: 'gearOn', i: key, on: !switchOn(s, kind, key) }
        : { k: 'setAuto', key: 'globalOn', id: key, on: !switchOn(s, kind, key) };
      try { ok = !!I.act(s, a); } catch (e) { errOnce('setAuto', e); }
      if (ok) { haptic('tap'); emitUi('tap'); once(b, 'is-flip', 360); } else autoDeny(b);
    } else {
      a = autoAct(kind, key);
      try { inf = I.info(s, a); } catch (e0) { inf = null; }
      if (inf && inf.locked) { ui.toast && ui.toast(inf.locked, 'warn'); autoDeny(b); }
      else {
        try { ok = !!I.act(s, a); } catch (e1) { errOnce('autobuy', e1); }
        if (ok) { haptic('buy'); once(b, 'is-bought', 600); } else autoDeny(b);
      }
    }
    updateAuto(b, s, M, true);
  }

  /* show: false hides the plate (before the first Rewind, or a gear that is neither held nor fitted) */
  function updateAuto(b, s, M, show) {
    var kind = b._kind, key = b._key, st, inst, free, cost = '', label;
    if (!show) { setHidden(b, true); return; }
    inst = autoInstalled(s, kind, key);
    free = inst && !ownedAuto(s, kind, key);
    if (M.noAuto) st = 'sealed';
    else if (inst) st = switchOn(s, kind, key) ? 'on' : 'off';
    else {
      var can = false;
      try { can = !!I.can(s, autoAct(kind, key)); } catch (e) { errOnce('autoCan', e); }
      st = can ? 'buy' : 'poor';
    }
    if (!inst) {
      try {
        var c = I.costOf(s, autoAct(kind, key));
        if (c && c.amt != null) cost = fmt(c.amt, { int: true });
      } catch (e2) { errOnce('autoCost', e2); }
    }
    setHidden(b, false);
    setAttr(b, 'data-st', st);
    setAttr(b, 'data-inst', inst ? '1' : '0');
    setCls(b, 'is-free', free);
    setText(b._amt, cost);
    setAttr(b, 'data-long', cost.length >= 4 ? '1' : '0');
    if (st === 'sealed') {
      label = 'Auto-buyer for ' + b._name + ': ' + NO_AUTO_MSG;
      setAttr(b, 'role', 'button');
    } else if (inst) {
      label = 'Auto-buyer for ' + b._name + (free ? ' (installed by a Vertebra)' : '');
      setAttr(b, 'role', 'switch');
      setAttr(b, 'aria-checked', st === 'on' ? 'true' : 'false');
    } else {
      label = 'Fit an auto-buyer to ' + b._name + ' for ' + cost + (cost === '1' ? ' Cog' : ' Cogs');
      setAttr(b, 'role', 'button');
    }
    setAttr(b, 'aria-label', label);
    setAttr(b, 'aria-disabled', st === 'sealed' || st === 'poor' ? 'true' : 'false');
    setAttr(b, 'title', free ? 'Installed by a Vertebra' : '');
  }

  /* ---------- gear rows ---------- */
  function statCell(label) {
    var c = el('div', 'mech-stat');
    var l = el('span', 'mech-stat-l', label), v = el('b', 'mech-stat-v num');
    c.appendChild(l); c.appendChild(v);
    c._v = v;
    return c;
  }

  function buildRow(i) {
    var def = gearDefs()[i] || { name: 'Gear ' + (i + 1), teeth: 12 };
    var r = el('article', 'mech-row');
    r.setAttribute('data-i', i);
    r.hidden = true;
    r.innerHTML =
      '<div class="mech-hd"><span class="mech-icw"><span class="mech-ico"><canvas></canvas></span></span>' +
      '<div class="mech-id">' +
      '<div class="mech-nm"><span class="mech-name"></span><span class="mech-tag mech-a"></span></div>' +
      '<div class="mech-lvrow mech-a"><span class="mech-lv num"></span><span class="mech-lvbar"><i></i></span></div>' +
      '<div class="mech-lvrow mech-t"><span class="mech-tlv num"></span><span class="mech-lvbar"><i></i></span></div>' +
      '<div class="mech-note mech-t"></div>' +
      '<div class="mech-note mech-s"></div>' +
      '</div></div>' +
      '<div class="mech-stats mech-a"></div>' +
      '<div class="mech-slot mech-a"><div class="mech-buyslot"></div></div>';
    r._def = def;
    r._auto = buildAuto('gear', i);
    r._auto.classList.add('mech-a');
    r.querySelector('.mech-hd').appendChild(r._auto);
    r._cv = r.querySelector('canvas');
    r._ico = r.querySelector('.mech-ico');
    r._name = r.querySelector('.mech-name');
    r._tag = r.querySelector('.mech-tag');
    r._tag._row = r;   // the tag is what the off-window watch observes
    r._lv = r.querySelector('.mech-lv');
    r._bar = r.querySelector('.mech-lvrow.mech-a .mech-lvbar i');
    r._tlv = r.querySelector('.mech-tlv');
    r._tbar = r.querySelector('.mech-lvrow.mech-t .mech-lvbar i');
    r._tnote = r.querySelector('.mech-note.mech-t');
    r._snote = r.querySelector('.mech-note.mech-s');
    setText(r._name, def.name);
    var stats = r.querySelector('.mech-stats');
    r._sMult = statCell('Multiplier'); r._sSpeed = statCell('Speed'); r._sTeeth = statCell('Teeth');
    stats.appendChild(r._sMult); stats.appendChild(r._sSpeed); stats.appendChild(r._sTeeth);
    var slot = r.querySelector('.mech-slot');
    r._buyslot = r.querySelector('.mech-buyslot');
    r._buy = ui.buyButton({
      action: { k: 'gear', t: 'main', i: i },
      title: function (s) {
        var inf = I.info(s, { k: 'gear', t: 'main', i: i });
        var n = inf && inf.n > 0 ? inf.n : (inf && inf.batch) || 1;
        return n === 1 ? 'Level up' : 'Level up ×' + fmt(n, { int: true });
      },
      desc: function (s) {
        var g = s.trains.main[i], inf = I.info(s, { k: 'gear', t: 'main', i: i });
        var n = inf && inf.n > 0 ? inf.n : (inf && inf.batch) || 1;
        return 'Level ' + g.lvl + ' → ' + (g.lvl + n);
      },
      showPct: true
    });
    r._buyslot.appendChild(r._buy);
    r._buyslot.classList.add('mech-buyslot');

    /* Temper */
    var tp = el('button', 'mech-temper');
    tp.type = 'button';
    tp.hidden = true;
    tp.innerHTML =
      '<span class="mt-stripe"></span>' +
      '<span class="mt-l1"><span class="mt-title">' + FORGE_SVG + '<span class="mt-name">Temper</span><span class="mt-next"></span></span>' +
      '<span class="mt-pct num"><b></b><em>Ticks/s</em></span></span>' +
      '<span class="mt-l2"></span><span class="mt-l3"></span>';
    tp._next = tp.querySelector('.mt-next');
    tp._pctB = tp.querySelector('.mt-pct b');
    tp._pctU = tp.querySelector('.mt-pct em');
    tp._pct = tp.querySelector('.mt-pct');
    tp._l2 = tp.querySelector('.mt-l2');
    tp._l3 = tp.querySelector('.mt-l3');
    tp.addEventListener('click', function () {
      var s = I.S, ok = false;
      if (!s) return;
      try { ok = !!I.act(s, { k: 'temper', i: i }); } catch (e) { errOnce('temper', e); }
      if (ok) haptic('big');
      else {
        emitUi('deny'); haptic('tap');
        once(tp, 'is-deny', 400);
        setVar(tp, '--mt-d', '0ms'); r._fe = animNow() + 300;   // the shake holds the forge pulse still; it starts over when the shake ends
      }
      if (ok) updateRow(r, s, mods(s), r._st);
    });
    tp.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    r._temper = tp;
    /* the Level-up button and the Temper plate share one cell, so swapping them never changes the row's height */
    var slots = el('div', 'mech-slots');
    r._buyslot.parentNode.insertBefore(slots, r._buyslot);
    slots.appendChild(r._buyslot);
    slots.appendChild(tp);

    r._st = 'hidden'; r._slot = ''; r._metal = -1; r._mode = '';
    r._tpAt = 0; r._tpRev = -1; r._tpPct = null;
    r._fe = 0; r._ge = 0; r._tq = false; r._far = false;
    return r;
  }

  function ensureRow(i) {
    var r = P.rows[i];
    if (r) return r;
    r = P.rows[i] = buildRow(i);
    var before = null, j;
    for (j = i + 1; j < P.rows.length; j++) if (P.rows[j]) { before = P.rows[j]; break; }
    P.gears.insertBefore(r, before);
    if (P.io) P.io.observe(r._tag);
    return r;
  }

  function drawIcon(r, mode, metal) {
    var key = mode + '|' + metal + '|' + P.dpr;
    if (r._iconKey === key) return;
    r._iconKey = key;
    var i = +r.getAttribute('data-i');
    try { drawGearIcon(r._cv, r._def.teeth, metal, mode, P.dpr, i + 1); } catch (e) { errOnce('icon', e); }
  }

  function spinFor(r, speedNum, on, i) {
    var period = 0;
    if (on && speedNum > 0) period = Math.max(1.8, Math.min(14, 14 / (1 + 2.2 * Math.log10(1 + speedNum * 4))));
    period = Math.round(period * 2) / 2;
    if (r._spin !== period) {
      r._spin = period;
      r._cv.style.animationDuration = period ? period + 's' : '';
      r._cv.style.animationDirection = i % 2 ? 'reverse' : 'normal';
      setCls(r._ico, 'is-spin', period > 0);
    }
  }

  /* ---------- rows outside the list's window ----------
     The Star-Iron tag's glint is a background animation, which the browser repaints on every frame for every row,
     seen or not. A row whose tag is outside the scrolling list's window (the tag itself is what is watched, with a
     64 px margin) has it stopped (.mech-far). When the row comes back the glint
     starts as far into its cycle as it would have been had it never stopped (--tg-d), so tags stay in step. */
  var FORGE_MS = 2600, GLINT_MS = 4200;
  function glintStep(r) {
    if (!r._far) setVar(r, '--tg-d', '-' + Math.round(Math.max(0, animNow() - r._ge) % GLINT_MS) + 'ms');
  }
  function setFar(r, far) {
    if (r._far === far) return;
    r._far = far;
    glintStep(r);
    setCls(r, 'mech-far', far);
  }
  function watchRows(host) {
    if (typeof IntersectionObserver !== 'function' || typeof getComputedStyle !== 'function') return;
    var root = null, n = host, oy;
    try {
      for (; n && n.nodeType === 1; n = n.parentNode) {
        oy = getComputedStyle(n).overflowY;
        if (oy === 'auto' || oy === 'scroll') { root = n; break; }
      }
      if (!root) return;   // no scroller found: leave every row running
      P.io = new IntersectionObserver(function (es) {
        for (var k = 0; k < es.length; k++) if (es[k].target._row) setFar(es[k].target._row, !es[k].isIntersecting);
      }, { root: root, rootMargin: '64px 0px 64px 0px' });
      for (var i = 0; i < P.rows.length; i++) if (P.rows[i]) P.io.observe(P.rows[i]._tag);
    } catch (e) { errOnce('watch', e); P.io = null; }
  }
  function updateRow(r, s, M, st) {
    var i = +r.getAttribute('data-i'), g = s.trains.main[i], B_ = B, prev = r._st;
    if (st !== prev) {
      r._st = st;
      setAttr(r, 'data-st', st);
      setHidden(r, st === 'hidden');
      if (prev === 'hidden') { r._fe = r._ge = animNow(); glintStep(r); }
      if (st !== 'hidden' && P.primed && P.visible) {
        once(r, prev === 'teaser' && st === 'active' ? 'mech-unlock' : 'mech-enter', 1000);
      }
    }
    if (st === 'hidden') return;
    var def = r._def;
    if (st === 'teaser') {
      var pg = s.trains.main[i - 1], pd = gearDefs()[i - 1] || { name: 'the previous gear' };
      var need = B_.UNLOCK_LVL;
      setText(r._tnote, 'Unlocks when ' + pd.name + ' reaches level ' + need);
      setText(r._tlv, 'Lv ' + Math.min(pg ? pg.lvl : 0, need) + '/' + need);
      var tf = pg ? clamp01(pg.lvl / need) : 0, tfr = Math.round(tf * 200) / 200;
      if (r._tbar._f !== tfr) { r._tbar._f = tfr; r._tbar.style.transform = 'scaleX(' + tfr + ')'; }
      drawIcon(r, 'ghost', 0);
      spinFor(r, 0, false, i);
      return;
    }
    if (st === 'sealed') {
      var cd = challengeName(s);
      setText(r._snote, 'Sealed by ' + (cd && cd.name ? cd.name : 'this challenge'));
      drawIcon(r, 'ghost', 0);
      spinFor(r, 0, false, i);
      return;
    }

    /* active */
    var cap = I.sim.cap(s, i), lvl = g.lvl, owned = lvl > 0, temper = g.temper || 0;
    var atCap = lvl >= cap;
    setAttr(r, 'data-m', String(temper));
    var tagCls = 'mech-tag mech-a tag-metal-' + Math.min(4, temper);
    if (r._tag._k !== tagCls) { r._tag._k = tagCls; r._tag.className = tagCls; r._ge = animNow(); glintStep(r); }
    var star = g.star | 0;
    setText(r._tag, metalName(temper) + (star > 0 ? ' ' + starText(star) : ''));
    drawIcon(r, owned ? 'metal' : 'dim', temper);
    setText(r._lv, 'Lv ' + lvl + '/' + cap);
    var lf = Math.round(clamp01(lvl / cap) * 200) / 200;
    if (r._bar._f !== lf) { r._bar._f = lf; r._bar.style.transform = 'scaleX(' + lf + ')'; }
    setCls(r, 'is-cap', atCap);
    updateAuto(r._auto, s, M, hasRewound(s) && (owned || autoInstalled(s, 'gear', i)));

    var sp = I.sim.speed(s, 'main', i);
    setText(r._sMult._v, '×' + fmt(I.sim.gearMult(s, 'main', i)));
    setText(r._sSpeed._v, owned ? speedText(sp) : '—');
    var outer = i >= s.trains.main.length - 1;
    setText(r._sTeeth._v, outer ? '—' : '+' + fmt(g.teeth, { int: true }));
    spinFor(r, num(sp), owned && !!(s.pawl || i > 0), i);

    var slot = atCap ? 'temper' : 'buy';          // a Star-Iron gear at its cap Tempers again (star ranks); before the Heart that button explains why it cannot
    if (r._slot !== slot) {
      r._slot = slot;
      if (r._buyslot.hidden) r._buyslot.hidden = false;
      if (r._temper.hidden) { r._temper.hidden = false; r._fe = animNow(); }
      /* The forge pulse stops while the plate is hidden. It used to run on unseen, so every plate on the tab pulsed
         together: starting it this far into its cycle keeps them together. FORGE_MS is the cycle in 32-mech.css. */
      if (slot === 'temper') setVar(r._temper, '--mt-d', '-' + Math.round(Math.max(0, animNow() - r._fe) % FORGE_MS) + 'ms');
      setCls(r._buyslot, 'is-off', slot !== 'buy');
      setCls(r._temper, 'is-off', slot !== 'temper');
      setAttr(r._buyslot, 'aria-hidden', slot !== 'buy' ? 'true' : 'false');
      setAttr(r._temper, 'aria-hidden', slot !== 'temper' ? 'true' : 'false');
    }
    if (slot === 'buy') {
      r._buy.update(s);
      /* fill the hidden Temper plate's text once per metal, so the shared cell has its full height from the start */
      var pk = temper + '|' + (star > 0 ? 1 : 0);
      if (r._tpPrime !== pk) { r._tpPrime = pk; updateTemper(r, s, i, g, true); }
    } else updateTemper(r, s, i, g);
  }

  function updateTemper(r, s, i, g, prime) {
    var tp = r._temper, isStar = (g.temper || 0) >= maxTemper(), next = Math.min(maxTemper(), (g.temper || 0) + 1), star = g.star | 0;
    var nextName = isStar ? metalName(maxTemper()) + ' ' + starText(star + 1) : metalName(next);
    var lock = null;
    if (isStar) { try { lock = I.info(s, { k: 'temper', i: i }).locked || null; } catch (e0) { errOnce('info', e0); } if (lock && !(g.lvl >= I.sim.cap(s, i))) lock = null; }
    var gain = isStar ? (B.STAR_GAIN != null ? B.STAR_GAIN : B.TEMPER_GAIN) : B.TEMPER_GAIN;
    var mul = isStar ? (B.STAR_COST_MUL != null ? B.STAR_COST_MUL : B.TEMPER_COST_MUL) : B.TEMPER_COST_MUL;
    setText(tp._next, '→ ' + (isStar ? starText(star + 1) : nextName));   // a star rank changes no metal: the short form keeps this line on one row at every width
    setCls(tp, 'is-locked', !!lock);
    setAttr(tp, 'aria-disabled', lock ? 'true' : 'false');
    if (lock) setText(tp._l2, lock);
    else setText(tp._l2, 'Level → ' + B.TEMPER_DROP + ' · Cap +' + B.TEMPER_CAP_ADD + ' · Gain ×' + fmt(gain));   // the same length for every metal: the title already names it, and a longer line wrapped at 360 px for some metals only
    setText(tp._l3, lock ? 'The Heart is the first part the Automaton builds.' : 'Every level then costs ×' + fmt(mul, { int: true }));
    setAttr(tp, 'data-n', String(next));
    var t = nowMs();
    if (!lock && !prime && (r._tpRev !== s._rev || t - r._tpAt > 250)) {
      r._tpRev = s._rev; r._tpAt = t;
      var p = null, u = 'Ticks/s';
      try {
        if (I.econ && I.econ.effect) { var ef = I.econ.effect(s, { k: 'temper', i: i }); p = ef.pct; u = ef.unit; }
        else if (I.econ && I.econ.pct) p = I.econ.pct(s, { k: 'temper', i: i });
      } catch (e) { errOnce('pct', e); }
      r._tpPct = p; r._tpUnit = u;
    }
    var p2 = lock ? null : r._tpPct;
    if (p2 == null) setHidden(tp._pct, true);
    else {
      setHidden(tp._pct, false);
      setText(tp._pctB, pctText(p2));
      setText(tp._pctU, r._tpUnit || 'Ticks/s');
      var sign = p2 > 0.0005 ? 'up' : p2 < -0.0005 ? 'down' : 'flat';
      setAttr(tp._pct, 'data-sign', sign);
    }
    tp.setAttribute('aria-label', lock ? 'Temper locked: ' + lock : 'Temper to ' + nextName);
  }
  function maxTemper() { return B.MAX_TEMPER != null ? B.MAX_TEMPER : 4; }
  /* star rank tag: "★3", compact for big ranks ("★1.2K") */
  function starText(n) { return '★' + (n < 1000 ? String(n) : fmt(n, { int: true })); }

  /* one line, once: the order the auto-buyers work in, with the live interval */
  function updateAutoNote(s, M) {
    var n = P.autoNote, show = hasRewound(s), f = autoFn('autoInterval'), iv = 0;
    setHidden(n, !show);
    if (!show) return;
    try { iv = f ? num(f(s)) : 0; } catch (e) { errOnce('autoIv', e); }
    setCls(n, 'is-sealed', !!M.noAuto);
    if (M.noAuto) setText(n, NO_AUTO_MSG);
    /* same formatting as the Workshop's Automation row (33-workshop.js intervalText) so the two always agree */
    else setText(n, 'Auto-buyers work from the Heart Gear outward, then the Movements, every ' + (iv < 10 ? iv.toFixed(2) : String(Math.round(iv * 10) / 10)) + ' s');
  }

  /* ---------- Movements ---------- */
  function buildGlobals() {
    var order = B.GLOBAL_ORDER || ['bell', 'ratchet', 'oil', 'esc'];
    var wrap = el('div', 'mech-globals');
    order.forEach(function (id) {
      var def = B.GLOBALS[id];
      var b = ui.buyButton({
        action: { k: 'global', id: id },
        title: function (s) { return def.name + ' · Lv ' + (s.globals[id] || 0); },
        desc: def.desc,
        showPct: true
      });
      b.classList.add('mech-glob');
      var row = el('div', 'mech-gl');
      var ab = buildAuto('global', id);
      row.appendChild(b);
      row.appendChild(ab);
      wrap.appendChild(row);
      P.globals.push(b);
      P.glAuto.push(ab);
    });
    return wrap;
  }
  function updateGlobals(s, M) {
    var i, rw = hasRewound(s);
    for (i = 0; i < P.globals.length; i++) P.globals[i].update(s);
    for (i = 0; i < P.glAuto.length; i++) updateAuto(P.glAuto[i], s, M, rw);
    var blocked = !!(M.noGlobals || M.noBell || M.noOil);
    var cd = blocked ? challengeName(s) : null;
    var note = P.glNote;
    setHidden(note, !blocked);
    if (blocked) setText(note, cd ? cd.name + ': ' + (cd.rule || 'Some Movements are held still.') : 'Some Movements are held still.');
  }

  /* ---------- Rewind teaser ---------- */
  function buildRewind() {
    var c = el('section', 'mech-rw card');
    c.hidden = true;
    c.innerHTML =
      '<div class="mech-rw-top"><h3 class="mech-rw-title">Rewind</h3><span class="mech-rw-nums num"></span></div>' +
      '<div class="progress"><i></i></div>' +
      '<p class="mech-rw-txt"></p>' +
      '<button type="button" class="btn mech-rw-btn"><span></span></button>';
    c._bar = c.querySelector('.progress > i');
    c._nums = c.querySelector('.mech-rw-nums');
    c._txt = c.querySelector('.mech-rw-txt');
    c._btn = c.querySelector('.mech-rw-btn');
    c._btnL = c._btn.querySelector('span');
    c._btn.addEventListener('click', function () {
      haptic('tap');
      if (ui.go) ui.go('workshop');
    });
    return c;
  }
  function updateRewind(s) {
    /* once Rewinding has begun the card stays: hiding it after every Rewind changed the list's length each time */
    var c = P.rw, T = s.tot.ticksRewind, show = (!!T && T.gte(1e7)) || (s.counts && s.counts.rewinds > 0);
    setHidden(c, !show);
    if (!show) return;
    var at = B.REWIND_AT || 1e10, hi = Math.log10(at), lo = hi - 4;
    var l = T.log10(), f = clamp01((l - lo) / (hi - lo));
    var ready = T.gte(at);
    setVar(c._bar, '--p', (Math.round(f * 1000) / 10) + '%');
    setText(c._nums, fmt(T) + ' / ' + fmt(at));
    var txt;
    if (ready) {
      var g = null;
      try { g = I.layers && I.layers.cogGain ? I.layers.cogGain(s) : null; } catch (e) { errOnce('cog', e); }
      txt = g && !g.isZero() ? 'Winding back now would leave ' + fmt(g, { int: true }) + (g.eq(1) ? ' Cog' : ' Cogs') + ' in the Workshop.' : 'The mechanism could wind back to the start.';
    } else txt = 'A Rewind returns the mechanism to the start and leaves Cogs behind.';
    setText(c._txt, txt);
    setText(c._btnL, ready ? 'Open the Workshop' : 'Visit the Workshop');
    setCls(c._btn, 'primary', ready);
    setCls(c, 'is-ready', ready);
  }

  /* ---------- mount / update ---------- */
  function mount(host) {
    P.dpr = Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    var root = el('div', 'mech');
    P.root = root;
    P.pawl = buildPawl();
    root.appendChild(P.pawl);

    var main = el('div', 'mech-main');
    main.hidden = true;
    P.main = main;
    P.head = buildHead();
    main.appendChild(P.head);
    P.autoNote = el('p', 'mech-autonote');
    P.autoNote.hidden = true;
    main.appendChild(P.autoNote);
    P.gears = el('div', 'mech-gears');
    main.appendChild(P.gears);
    var st = el('h3', 'section-title mech-sec', 'Movements');
    main.appendChild(st);
    P.glNote = el('p', 'mech-glnote');
    P.glNote.hidden = true;
    main.appendChild(P.glNote);
    main.appendChild(buildGlobals());
    P.rw = buildRewind();
    main.appendChild(P.rw);
    root.appendChild(main);
    host.appendChild(root);

    if (!P.eventsBound && I.on) {
      P.eventsBound = true;
      /* A Rewind without the Spine's keeps Tempers every gear through every metal again: well over a hundred of
         these events inside a second, many of them in one frame. The listener only marks the row. The flush runs as a
         microtask, when the frame's script returns and before that frame is styled and painted, so the row is written
         once and its flash starts on the same painted frame as before. */
      I.on('temper', function (e) {
        var r = e && P.rows[e.i];
        if (!r || !I.S || !P.visible || r._tq) return;
        r._tq = true;
        P.tq.push(r);
        if (P.tq.length === 1) defer(flushTempers);
      });
      I.on('pawl', function () {
        if (P.visible && I.S) update(I.S);
      });
    }
    if (I.S) update(I.S);
    watchRows(host);
  }

  var FLASH_HOLD_MS = 4000;
  function flushTempers() {
    var q = P.tq, s = I.S, M = null, k, r;
    P.tq = [];
    for (k = 0; k < q.length; k++) q[k]._tq = false;
    if (!s || !P.visible) return;
    for (k = 0; k < q.length; k++) {
      r = q[k];
      try { updateRow(r, s, M || (M = mods(s)), r._st); } catch (err) { errOnce('temperEvt', err); }
      try { pulse(r, 'mech-flash', 1100, FLASH_HOLD_MS); pulse(r._ico, 'mech-ping', 800); } catch (err2) { errOnce('temperFx', err2); }
    }
  }

  function update(s) {
    if (!P.root || !s || !s.trains) return;
    var M = mods(s), has = !!s.pawl;
    if (P.hasPawl !== has) {
      var first = P.hasPawl === null;
      P.hasPawl = has;
      if (has) {
        setHidden(P.main, false);
        if (first || !P.visible) { setHidden(P.pawl, true); }
        else {
          P.pawl.classList.add('is-leaving');
          setTimeout(function () { P.pawl.classList.remove('is-leaving'); setHidden(P.pawl, !!(I.S && I.S.pawl)); }, 420);
          once(P.main, 'mech-reveal', 1100);
        }
      } else {
        setHidden(P.main, true);
        setHidden(P.pawl, false);
        P.pawl.classList.remove('is-leaving');
      }
    }
    if (!has) {
      updatePawl(s);
      P.primed = true;
      return;
    }
    if (P.pawl._h !== true && !P.pawl.classList.contains('is-leaving')) setHidden(P.pawl, true);

    var lay = layoutOf(s, M), n = lay.length, i;
    for (i = 0; i < n; i++) {
      if (lay[i] === 'hidden' && !P.rows[i]) continue;
      updateRow(ensureRow(i), s, M, lay[i]);
    }
    updateHead(s, M);
    updateAutoNote(s, M);
    updateGlobals(s, M);
    updateRewind(s);
    P.primed = true;
  }

  ui.panels.mech = {
    mount: mount,
    update: function (s) {
      try { update(s); } catch (e) { errOnce('update', e); }
    },
    onShow: function () {
      P.visible = true;
      /* rows that appeared while another tab was open should not all replay at once */
      P.primed = false;
      var t = animNow(), i, r;
      for (i = 0; i < P.rows.length; i++) if ((r = P.rows[i])) {
        r._fe = r._ge = t;
        if (r._slot === 'temper') setVar(r._temper, '--mt-d', '0ms');
        /* every animation starts over with the panel; rows are judged near or far afresh once it is laid out */
        setFar(r, false); glintStep(r);
        if (P.io) { P.io.unobserve(r._tag); P.io.observe(r._tag); }
      }
      try { if (I.S) update(I.S); } catch (e) { errOnce('onShow', e); }
      P.primed = true;
    },
    onHide: function () { P.visible = false; }
  };
  P.visible = false;

})(globalThis.IDOL = globalThis.IDOL || {});
