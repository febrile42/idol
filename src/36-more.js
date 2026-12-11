/* idol — panel-more: the More tab. A segmented container (Stats · Settings · Guide) and the Stats screen:
   income-over-time graph (DPR-aware canvas, log10 y axis, scrub crosshair, reset markers) and engraved stat cards.
   Registers I.ui.panels.more = { mount, update, onShow, onHide, go }. Settings and the Guide are rendered by whichever lane
   registers I.ui.moreViews.settings / .guide = { mount(el), update(s), onShow?(), onHide?(), hasNew?(s) }. */
(function (I) {
  'use strict';

  var BN = I.BN, B = I.BAL;
  var ui = I.ui = I.ui || {};
  ui.panels = ui.panels || {};
  ui.moreViews = ui.moreViews || {};

  var MARKS_KEY = 'idol.marks.v1';
  var MARKS_CAP = 40;
  var TIER_GLYPH = { rewind: 'R', overhaul: 'O', awaken: 'A' };
  var TIER_COLOR = { rewind: '#d17c35', overhaul: '#5aa9ff', awaken: '#d9c8ff' };

  /* ---------------------------------------------------------------- helpers */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function fmt(x, o) { try { return I.fmt(x, o); } catch (e) { return '0'; } }
  function fmtTime(x) { try { return I.fmtTime(x); } catch (e) { return '0s'; } }
  function pow10(e) { return BN.pow10(e); }
  function setText(node, t) { if (node._t !== t) { node._t = t; node.textContent = t; } }
  function bn(x) { return BN.from(x || 0); }

  /* ----------------------------------------------------- reset marks (runtime + own storage) */
  function createdOf(s) { return s && s.time ? s.time.created : 0; }
  function loadMarks(s) {
    var st = s.stats;
    if (!st) return [];
    if (Array.isArray(st.marks)) return st.marks;
    st.marks = [];
    try {
      var raw = localStorage.getItem(MARKS_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && o.c === createdOf(s) && Array.isArray(o.m)) {
          st.marks = o.m.filter(function (m) { return Array.isArray(m) && isFinite(m[0]) && TIER_GLYPH[m[1]]; }).slice(-MARKS_CAP);
        }
      }
    } catch (e) { /* storage unavailable or corrupt: start empty */ }
    return st.marks;
  }
  function storeMarks(s) {
    try { localStorage.setItem(MARKS_KEY, JSON.stringify({ c: createdOf(s), m: s.stats.marks })); } catch (e) { /* ignore */ }
  }
  var marksBound = false;
  function bindMarks() {
    if (marksBound || !I.on) return;
    marksBound = true;
    I.on('reset', function (d) {
      var s = I.S;
      if (!s || !s.stats || !d || !TIER_GLYPH[d.tier]) return;
      var marks = loadMarks(s);
      marks.push([Math.round(s.time.played * 10) / 10, d.tier]);
      if (marks.length > MARKS_CAP) marks.splice(0, marks.length - MARKS_CAP);
      storeMarks(s);
    });
  }
  bindMarks();

  /* ------------------------------------------------------- monotone cubic path */
  function tangents(xs, ys) {
    var n = xs.length, d = [], m = [], i;
    for (i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / ((xs[i + 1] - xs[i]) || 1e-9));
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
      var a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
      if (h > 9) { var t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
    }
    return m;
  }
  function tracePath(ctx, px, py, upTo) {
    var m = tangents(px, py), n = px.length;
    ctx.moveTo(px[0], py[0]);
    for (var i = 0; i < n - 1 && i < upTo; i++) {
      var dx = (px[i + 1] - px[i]) / 3;
      ctx.bezierCurveTo(px[i] + dx, py[i] + m[i] * dx, px[i + 1] - dx, py[i + 1] - m[i + 1] * dx, px[i + 1], py[i + 1]);
    }
  }

  /* ----------------------------------------------------------------- the graph */
  var TIME_STEPS = [10, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 21600, 43200, 86400, 172800, 432000, 864000, 2592000, 7776000];

  function Graph(host) {
    var g = this;
    g.host = host;
    g.wrap = el('div', 'mo-plot');
    g.cv = el('canvas', 'mo-cv');
    g.cv.setAttribute('role', 'img');
    g.cv.setAttribute('aria-label', 'Graph of Ticks per second over time, logarithmic');
    g.empty = el('div', 'mo-empty');
    g.empty.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M5 40h38M5 40V8" /><path class="mo-empty-line" d="M8 34c5-1 6-8 11-9s6 5 11 1 6-14 14-17" /></svg>' +
      '<b>The ledger is still blank</b><span>Let the mechanism run. A point is struck every few seconds.</span>';
    g.wrap.appendChild(g.cv);
    g.wrap.appendChild(g.empty);
    host.appendChild(g.wrap);
    g.ctx = g.cv.getContext('2d');
    g.w = 0; g.h = 0; g.dpr = 1;
    g.sig = ''; g.scrub = -1; g.reveal = 1; g.revealAt = 0; g.visible = false; g.raf = 0;
    g.geo = null; g.onReadout = null; g.pts = [];
    g.size = function () {
      var r = g.cv.getBoundingClientRect();
      var w = Math.round(r.width), h = Math.round(r.height);
      var dpr = Math.min(3, window.devicePixelRatio || 1);
      if (w < 2 || h < 2) return false;
      if (w !== g.w || h !== g.h || dpr !== g.dpr) {
        g.w = w; g.h = h; g.dpr = dpr;
        g.cv.width = Math.round(w * dpr); g.cv.height = Math.round(h * dpr);
        g.sig = '';
      }
      return true;
    };
    if (typeof ResizeObserver !== 'undefined') {
      g.ro = new ResizeObserver(function () { if (g.visible) { g.sig = ''; g.maybeDraw(); } });
      g.ro.observe(g.wrap);
    }
    function idxAt(clientX) {
      var geo = g.geo;
      if (!geo || !g.pts.length) return -1;
      var r = g.cv.getBoundingClientRect();
      var x = clientX - r.left;
      var best = 0, bd = 1e9;
      for (var i = 0; i < geo.px.length; i++) {
        var d = Math.abs(geo.px[i] - x);
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    }
    function move(ev) {
      var i = idxAt(ev.clientX);
      if (i !== g.scrub) { g.scrub = i; g.maybeDraw(); }
    }
    function end() { if (g.scrub !== -1) { g.scrub = -1; g.maybeDraw(); } }
    g.cv.addEventListener('pointerdown', function (ev) {
      try { g.cv.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      move(ev);
    });
    g.cv.addEventListener('pointermove', move);
    g.cv.addEventListener('pointerup', end);
    g.cv.addEventListener('pointercancel', end);
    g.cv.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') end(); });
    g.cv.addEventListener('lostpointercapture', end);
  }

  Graph.prototype.setData = function (s) {
    var raw = s.stats && s.stats.graph ? s.stats.graph : [];
    this.pts = raw;
    this.marks = s.stats && Array.isArray(s.stats.marks) ? s.stats.marks : [];
    this.notation = s.settings ? s.settings.notation : '';
    var last = raw.length ? raw[raw.length - 1] : null;
    var nsig = raw.length + '|' + (last ? last[0] + ',' + last[1] : '') + '|' + (raw.length ? raw[0][0] : '') + '|m' + this.marks.length + '|' + this.notation;
    if (nsig !== this.dataSig) { this.dataSig = nsig; }
    var has = raw.length >= 2;
    this.empty.hidden = has;
    this.cv.style.visibility = has ? '' : 'hidden';
    this.hasData = has;
  };

  Graph.prototype.maybeDraw = function () {
    if (!this.visible) return;
    if (!this.hasData) { this.sig = ''; return; }
    if (!this.size()) return;
    var sig = this.dataSig + '|' + this.scrub + '|' + this.w + 'x' + this.h + 'x' + this.dpr + '|' + this.reveal;
    if (sig === this.sig) return;
    this.sig = sig;
    this.draw();
  };

  Graph.prototype.startReveal = function () {
    var g = this;
    var rm = I.S && I.S.settings && I.S.settings.reducedMotion;
    if (rm || typeof requestAnimationFrame !== 'function') { g.reveal = 1; return; }
    g.reveal = 0; g.revealAt = 0;
    if (g.raf) cancelAnimationFrame(g.raf);
    function tick(ts) {
      if (!g.visible) { g.raf = 0; g.reveal = 1; return; }
      if (!g.revealAt) g.revealAt = ts;
      var k = Math.min(1, (ts - g.revealAt) / 750);
      g.reveal = 1 - Math.pow(1 - k, 3);
      g.maybeDraw();
      g.raf = k < 1 ? requestAnimationFrame(tick) : 0;
    }
    g.raf = requestAnimationFrame(tick);
  };

  Graph.prototype.draw = function () {
    var g = this, ctx = g.ctx, W = g.w, H = g.h, pts = g.pts;
    ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var padL = 46, padR = 12, padT = 20, padB = 24;
    var x0 = padL, x1 = W - padR, y0 = padT, y1 = H - padB;
    var n = pts.length;
    var tMin = pts[0][0], tMax = pts[n - 1][0];
    if (tMax - tMin < 1) tMax = tMin + 1;
    var vMin = Infinity, vMax = -Infinity, i;
    for (i = 0; i < n; i++) { if (pts[i][1] < vMin) vMin = pts[i][1]; if (pts[i][1] > vMax) vMax = pts[i][1]; }
    var lo = Math.floor(vMin - 0.05), hi = Math.ceil(vMax + 0.12);
    if (hi - lo < 3) { lo = hi - 3; }
    var span = hi - lo;
    var step = Math.max(1, Math.ceil(span / 5));
    lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    span = hi - lo;
    function X(t) { return x0 + (t - tMin) / (tMax - tMin) * (x1 - x0); }
    function Y(v) { return y1 - (v - lo) / span * (y1 - y0); }

    /* horizontal gridlines + y labels */
    ctx.font = '600 10px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
    var notation = g.notation;
    for (var e = lo; e <= hi; e += step) {
      var yy = Math.round(Y(e)) + 0.5;
      ctx.strokeStyle = e === lo ? 'rgba(217,164,65,0.34)' : 'rgba(217,164,65,0.12)';
      ctx.lineWidth = 1;
      ctx.setLineDash(e === lo ? [] : [2, 4]);
      ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x1, yy); ctx.stroke();
      var lab = e >= 0 ? fmt(pow10(e), { notation: notation, int: true }).replace(/\.0+(?=\D|$)/, '') : '';
      if (e < 0) lab = Math.pow(10, e) >= 0.001 ? String(+Math.pow(10, e).toFixed(3)) : '';
      ctx.fillStyle = 'rgba(196,184,152,0.85)';
      if (lab) ctx.fillText(lab, x0 - 7, yy);
    }
    ctx.setLineDash([]);

    /* time axis */
    var wantTicks = Math.max(2, Math.floor((x1 - x0) / 78));
    var tstep = TIME_STEPS[TIME_STEPS.length - 1];
    for (i = 0; i < TIME_STEPS.length; i++) { if ((tMax - tMin) / TIME_STEPS[i] <= wantTicks) { tstep = TIME_STEPS[i]; break; } }
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(196,184,152,0.75)';
    var firstT = Math.ceil(tMin / tstep) * tstep;
    var lastLabelX = -1e9;
    for (var t = firstT; t <= tMax + 1e-6; t += tstep) {
      var tx = Math.round(X(t)) + 0.5;
      ctx.strokeStyle = 'rgba(217,164,65,0.22)';
      ctx.beginPath(); ctx.moveTo(tx, y1); ctx.lineTo(tx, y1 + 4); ctx.stroke();
      var tl = fmtTime(t);
      var tw = ctx.measureText(tl).width;
      var cx = Math.min(W - tw / 2 - 2, Math.max(tw / 2 + 2, tx));
      if (cx - tw / 2 > lastLabelX + 6) {
        ctx.textAlign = 'center';
        ctx.fillText(tl, cx, y1 + 7);
        lastLabelX = cx + tw / 2;
      }
    }

    /* curve geometry */
    var px = [], py = [];
    for (i = 0; i < n; i++) { px.push(X(pts[i][0])); py.push(Y(pts[i][1])); }
    g.geo = { px: px, py: py, x0: x0, x1: x1, y0: y0, y1: y1 };
    var upTo = n - 1;
    var rv = g.reveal;
    ctx.save();
    if (rv < 1) { ctx.beginPath(); ctx.rect(0, 0, x0 + (x1 - x0 + padR) * rv, H); ctx.clip(); }

    /* gradient fill */
    var grad = ctx.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, 'rgba(244,210,122,0.34)');
    grad.addColorStop(0.55, 'rgba(217,164,65,0.12)');
    grad.addColorStop(1, 'rgba(217,164,65,0)');
    ctx.beginPath();
    tracePath(ctx, px, py, upTo);
    ctx.lineTo(px[n - 1], y1); ctx.lineTo(px[0], y1); ctx.closePath();
    ctx.fillStyle = grad; ctx.fill();

    /* reset markers */
    var marks = g.marks;
    for (i = 0; i < marks.length; i++) {
      var mt = marks[i][0];
      if (mt < tMin || mt > tMax) continue;
      var mx = Math.round(X(mt)) + 0.5, col = TIER_COLOR[marks[i][1]] || '#e2593b';
      ctx.strokeStyle = col; ctx.globalAlpha = 0.55; ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(mx, y0 - 4); ctx.lineTo(mx, y1); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      ctx.fillStyle = '#150f09';
      ctx.beginPath(); ctx.arc(mx, y0 - 8, 6.5, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(mx, y0 - 8, 6.5, 0, 6.2832); ctx.stroke();
      ctx.fillStyle = col; ctx.font = '700 8.5px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(TIER_GLYPH[marks[i][1]] || '?', mx, y0 - 7.6);
    }

    /* the line: dark undercut, glow, bright core */
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); tracePath(ctx, px, py, upTo);
    ctx.strokeStyle = 'rgba(8,5,2,0.8)'; ctx.lineWidth = 5; ctx.stroke();
    ctx.save();
    ctx.shadowColor = 'rgba(244,210,122,0.65)'; ctx.shadowBlur = 10;
    ctx.beginPath(); tracePath(ctx, px, py, upTo);
    var lg = ctx.createLinearGradient(x0, 0, x1, 0);
    lg.addColorStop(0, '#b07a2a'); lg.addColorStop(0.6, '#f4d27a'); lg.addColorStop(1, '#fff4cf');
    ctx.strokeStyle = lg; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.restore();
    ctx.restore();

    /* end cap */
    if (rv >= 1) {
      var ex = px[n - 1], ey = py[n - 1];
      ctx.fillStyle = 'rgba(244,210,122,0.22)';
      ctx.beginPath(); ctx.arc(ex, ey, 7, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#fff4cf';
      ctx.beginPath(); ctx.arc(ex, ey, 3.2, 0, 6.2832); ctx.fill();
    }

    /* crosshair */
    var si = g.scrub;
    if (si >= 0 && si < n) {
      var cxp = px[si], cyp = py[si];
      ctx.strokeStyle = 'rgba(255,244,207,0.7)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(Math.round(cxp) + 0.5, y0 - 2); ctx.lineTo(Math.round(cxp) + 0.5, y1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0, Math.round(cyp) + 0.5); ctx.lineTo(x1, Math.round(cyp) + 0.5);
      ctx.strokeStyle = 'rgba(255,244,207,0.22)'; ctx.stroke();
      ctx.fillStyle = '#150f09'; ctx.strokeStyle = '#fff4cf'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cxp, cyp, 5, 0, 6.2832); ctx.fill(); ctx.stroke();
    }
    if (g.onReadout) g.onReadout(si >= 0 && si < n ? pts[si] : null);
  };

  /* ------------------------------------------------------------ stat card rows */
  function Card(title, cls) {
    var c = this;
    c.root = el('section', 'card mo-card' + (cls ? ' ' + cls : ''));
    c.root.appendChild(el('h3', 'card-title', title));
    c.list = el('div', 'mo-rows');
    c.root.appendChild(c.list);
    c.rows = [];
  }
  Card.prototype.row = function (label, opts) {
    opts = opts || {};
    var r = el('div', 'mo-row' + (opts.cls ? ' ' + opts.cls : ''));
    var l = el('span', 'mo-k', label);
    var lead = el('i', 'mo-lead');
    var v = el('span', 'mo-v num');
    r.appendChild(l); r.appendChild(lead); r.appendChild(v);
    this.list.appendChild(r);
    var row = { root: r, label: l, v: v, set: function (t, dim) {
      setText(v, t);
      var d = !!dim;
      if (v._d !== d) { v._d = d; v.classList.toggle('is-dim', d); }
    }, show: function (on) { if (r._on !== on) { r._on = on; r.hidden = !on; } } };
    this.rows.push(row);
    return row;
  };
  Card.prototype.visible = function () {
    var any = false;
    for (var i = 0; i < this.rows.length; i++) if (this.rows[i].root._on !== false) { any = true; break; }
    this.root.hidden = !any;
  };

  /* --------------------------------------------------------------- the screen */
  var V = {
    el: null, seg: null, segBtns: {}, views: {}, cur: 'stats', mounted: false, shown: false,
    stats: null, mountedViews: {}, graph: null, newTick: 0, newDot: null
  };
  var VIEWS = ['stats', 'settings', 'guide'];

  function setView(name, fromUser) {
    if (VIEWS.indexOf(name) < 0) name = 'stats';
    var prevView = V.cur;
    if (prevView !== name && V.mounted) viewHook(prevView, 'onHide');
    V.cur = name;
    for (var k in V.segBtns) {
      var on = k === name;
      V.segBtns[k].classList.toggle('is-on', on);
      V.segBtns[k].setAttribute('aria-pressed', on ? 'true' : 'false');
      V.views[k].hidden = !on;
    }
    if (V.graph) V.graph.visible = V.shown && name === 'stats';
    if (name !== 'stats') mountView(name);
    if (V.shown && V.mounted && (prevView !== name || fromUser === false)) viewHook(name, 'onShow');
    if (V.graph && V.graph.visible) { V.graph.sig = ''; V.graph.startReveal(); if (I.S) { V.graph.setData(I.S); V.graph.maybeDraw(); } }
    if (fromUser) {
      if (I.emit) I.emit('ui', { type: 'tap' });
      if (V.el) V.el.scrollTop = 0;
    }
    if (I.S) refresh(I.S);
  }

  /* a registered view (Settings, Guide) is built on first use */
  function mountView(name) {
    var v = ui.moreViews[name];
    if (!v || V.mountedViews[name]) return;
    V.mountedViews[name] = true;
    V.views[name].textContent = '';
    try { v.mount(V.views[name]); } catch (e) { console.error('more: ' + name + ' mount failed', e); }
  }
  function viewHook(name, hook) {
    var v = ui.moreViews[name];
    if (v && typeof v[hook] === 'function' && (hook === 'onHide' ? V.mountedViews[name] : true)) {
      try { v[hook](); } catch (e) { console.error('more: ' + name + ' ' + hook + ' failed', e); }
    }
  }
  /* the dot on the Guide segment: a topic opened since the player last looked. Checked about once a second. */
  function refreshNew(s, force) {
    var g = ui.moreViews.guide;
    if (!g || !g.hasNew || !V.newDot) return;
    if (!force && (V.newTick++ % 8) !== 0) return;
    var on = false;
    try { on = V.cur !== 'guide' && !!g.hasNew(s); } catch (e) { on = false; }
    if (V.newDot._on !== on) { V.newDot._on = on; V.newDot.classList.toggle('is-on', on); }
  }

  function buildStats(host) {
    var S = {};
    /* graph card */
    var gc = el('section', 'card mo-card mo-graphcard');
    gc.appendChild(el('h3', 'card-title', 'Income over time'));
    var head = el('div', 'mo-readout');
    var rv = el('div', 'mo-rv num', '');
    var rt = el('div', 'mo-rt', '');
    head.appendChild(rv); head.appendChild(rt);
    gc.appendChild(head);
    var graph = V.graph = new Graph(gc);
    graph.onReadout = function (pt) {
      if (pt) {
        setText(rv, fmt(pow10(pt[1])) + ' /s');
        setText(rt, 'at ' + fmtTime(pt[0]));
        head.classList.add('is-scrub');
      } else { head.classList.remove('is-scrub'); S.readoutNow(); }
    };
    var foot = el('div', 'mo-legend');
    foot.innerHTML = '<span>Ticks/s · log scale</span><span class="mo-keys"><b style="--k:#d17c35">R</b>Rewind <b style="--k:#5aa9ff">O</b>Overhaul <b style="--k:#d9c8ff">A</b>Awaken</span>';
    gc.appendChild(foot);
    S.graphCard = gc; S.rv = rv; S.rt = rt; S.foot = foot;
    S.readoutNow = function () {
      var s = I.S;
      if (!s) return;
      var pts = s.stats && s.stats.graph;
      if (pts && pts.length >= 2) {
        setText(rv, fmt(pow10(pts[pts.length - 1][1])) + ' /s');
        setText(rt, 'now · ' + fmtTime(s.time.played));
      } else {
        setText(rv, '—'); setText(rt, 'no data yet');
      }
    };
    host.appendChild(gc);

    /* this run */
    var run = new Card('This run');
    S.runRewind = run.row('Since Rewind');
    S.runOverhaul = run.row('Since Overhaul');
    S.runAwaken = run.row('Since Awaken');
    S.runTicks = run.row('Ticks earned this Rewind', { cls: 'is-hero' });
    host.appendChild(run.root); S.run = run;

    /* lifetime */
    var life = new Card('Lifetime');
    S.played = life.row('Time played');
    S.totTicks = life.row('Total Ticks');
    S.revs = life.row('Heart revolutions');
    S.rewinds = life.row('Rewinds');
    S.overhauls = life.row('Overhauls');
    S.awakens = life.row('Awakens');
    S.tempers = life.row('Tempers');
    S.overwinds = life.row('Overwinds');
    S.golden = life.row('Golden Cogs tapped');
    host.appendChild(life.root); S.life = life;

    /* records */
    var rec = new Card('Records');
    S.bestRate = rec.row('Best Ticks/s', { cls: 'is-hero' });
    S.maxTicks = rec.row('Most Ticks held at once');
    S.fastRewind = rec.row('Fastest Rewind');
    S.fastOverhaul = rec.row('Fastest Overhaul');
    S.fastAwaken = rec.row('Fastest Awaken');
    host.appendChild(rec.root); S.rec = rec;

    /* multipliers */
    var mu = new Card('Where the income comes from');
    S.rate = mu.row('Ticks per second', { cls: 'is-hero' });
    S.heartSpeed = mu.row('Heart speed');
    S.payout = mu.row('Payout per revolution');
    S.gearRows = [];
    for (var i = 0; i < B.GEARS.length; i++) S.gearRows.push(mu.row(B.GEARS[i].name, { cls: 'is-gear' }));
    var sub = el('div', 'mo-sub', 'Modifiers');
    mu.list.appendChild(sub); S.modSub = sub;
    S.mTick = mu.row('Tick bonus', { cls: 'is-mod' });
    S.mSpeed = mu.row('Speed bonus', { cls: 'is-mod' });
    S.mGain = mu.row('Multiplier gain', { cls: 'is-mod' });
    S.mTeeth = mu.row('Cascade teeth', { cls: 'is-mod' });
    S.mTime = mu.row('Game speed', { cls: 'is-mod' });
    host.appendChild(mu.root); S.mu = mu;
    return S;
  }

  function refreshStats(s) {
    var S = V.stats, st = s.stats || {}, T = s.time, C = s.counts;
    /* This run */
    S.runRewind.set(fmtTime(T.rewind));
    S.runOverhaul.show(C.rewinds > 0 || C.overhauls > 0 || T.overhaul > T.rewind + 1); S.runOverhaul.set(fmtTime(T.overhaul));
    S.runAwaken.show(C.overhauls > 0 || C.awakens > 0); S.runAwaken.set(fmtTime(T.awaken));
    S.runTicks.set(fmt(s.tot.ticksRewind));

    /* Lifetime */
    S.played.set(fmtTime(T.played));
    S.totTicks.set(fmt(s.tot.ticks));
    S.revs.set(fmt(bn(st.heartRevs), { int: true }), st.heartRevs && bn(st.heartRevs).isZero());
    S.rewinds.set(fmt(C.rewinds, { int: true }), C.rewinds === 0);
    var ovShow = C.rewinds > 0 || C.overhauls > 0;
    S.overhauls.show(ovShow); S.overhauls.set(fmt(C.overhauls, { int: true }), C.overhauls === 0);
    var awShow = C.overhauls > 0 || C.awakens > 0;
    S.awakens.show(awShow); S.awakens.set(fmt(C.awakens, { int: true }), C.awakens === 0);
    S.tempers.set(fmt(C.tempers, { int: true }), C.tempers === 0);
    S.overwinds.show(!!s.pawl || C.overwinds > 0); S.overwinds.set(fmt(C.overwinds, { int: true }), C.overwinds === 0);
    S.golden.set(fmt(C.golden, { int: true }), C.golden === 0);
    S.life.visible();

    /* Records */
    var best = st.bestRateE || 0;
    S.bestRate.set(best > 0 ? fmt(pow10(best)) + ' /s' : '—', best <= 0);
    var mx = st.maxTicksE || 0;
    S.maxTicks.set(mx > 0 ? fmt(pow10(mx)) : '—', mx <= 0);
    function fast(row, v, show) { row.show(show); row.set(v > 0 ? fmtTime(v) : '—', !(v > 0)); }
    fast(S.fastRewind, st.fastRewind, true);
    fast(S.fastOverhaul, st.fastOverhaul, ovShow);
    fast(S.fastAwaken, st.fastAwaken, awShow);

    /* Multipliers */
    var M = I.mods(s), sim = I.sim;
    S.rate.set(fmt(sim.rate(s, 'main')) + ' /s');
    S.heartSpeed.set(fmt(sim.speed(s, 'main', 0)) + ' rev/s');
    S.payout.set(fmt(sim.payout(s, 'main')));
    var limit = Math.min(B.GEARS.length, M.gearLimit || B.GEARS.length), any = false;
    for (var i = 0; i < S.gearRows.length; i++) {
      var g = s.trains.main[i], row = S.gearRows[i];
      var owned = i < limit && g && g.lvl > 0;
      row.show(owned);
      if (owned) {
        any = true;
        row.set('×' + fmt(sim.gearMult(s, 'main', i)));
        var lab = B.GEARS[i].name + ' · lv ' + g.lvl + (g.temper ? ' · T' + g.temper : '');
        setText(row.label, lab);
      }
    }
    function mod(row, v, always) {
      var one = bn(v).eq(1);
      row.show(always || !one);
      row.set('×' + fmt(v), one);
    }
    mod(S.mTick, M.tick, true); mod(S.mSpeed, M.speed, true); mod(S.mGain, M.gain, true); mod(S.mTeeth, M.teeth, true);
    var gs = Number(M.gameSpeed) || 1;
    S.mTime.show(gs !== 1 || (s.warp && s.warp.on)); S.mTime.set('×' + fmt(gs * (s.warp && s.warp.on ? s.warp.factor : 1)));
  }

  function refresh(s) {
    if (!V.mounted) return;
    if (V.cur === 'stats') {
      loadMarks(s);
      refreshStats(s);
      var g = V.graph;
      g.setData(s);
      if (g.scrub < 0 && V.stats) V.stats.readoutNow();
      g.maybeDraw();
      var showLegend = g.hasData && g.marks && g.marks.length > 0;
      if (V.stats.foot._m !== showLegend) { V.stats.foot._m = showLegend; V.stats.foot.classList.toggle('has-marks', showLegend); }
    } else {
      var v = ui.moreViews[V.cur];
      if (v) {
        if (!V.mountedViews[V.cur]) mountView(V.cur);
        try { v.update(s); } catch (e) { console.error('more: ' + V.cur + ' update failed', e); }
      }
    }
    refreshNew(s, false);
  }

  ui.panels.more = {
    mount: function (el0) {
      V.el = el0;
      el0.classList.add('mo-root');
      var segWrap = el('div', 'mo-segwrap');
      var seg = el('div', 'seg mo-seg');
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', 'More');
      [['stats', 'Stats'], ['settings', 'Settings'], ['guide', 'Guide']].forEach(function (p) {
        var b = el('button', '', p[1]);
        b.type = 'button';
        b.addEventListener('click', function () { setView(p[0], true); });
        if (p[0] === 'guide') {
          V.newDot = el('i', 'dot mo-newdot');
          V.newDot.setAttribute('aria-label', 'New topics');
          b.appendChild(V.newDot);
        }
        seg.appendChild(b);
        V.segBtns[p[0]] = b;
      });
      segWrap.appendChild(seg);
      el0.appendChild(segWrap);
      V.views.stats = el('div', 'mo-view mo-stats');
      V.views.settings = el('div', 'mo-view mo-settings');
      V.views.guide = el('div', 'mo-view mo-guide');
      el0.appendChild(V.views.stats); el0.appendChild(V.views.settings); el0.appendChild(V.views.guide);
      V.stats = buildStats(V.views.stats);
      V.mounted = true;
      setView(V.cur, false);
    },
    onShow: function (sub) {
      V.shown = true;
      if (VIEWS.indexOf(sub) >= 0) V.cur = sub;
      if (!V.mounted) return;
      setView(V.cur, false);
    },
    onHide: function () {
      V.shown = false;
      if (V.mounted) viewHook(V.cur, 'onHide');
      if (V.graph) { V.graph.visible = false; if (V.graph.raf) { cancelAnimationFrame(V.graph.raf); V.graph.raf = 0; } V.graph.reveal = 1; }
    },
    go: function (sub) { if (V.mounted) setView(sub, false); else V.cur = VIEWS.indexOf(sub) >= 0 ? sub : 'stats'; },
    update: function (s) { refresh(s); }
  };
})(globalThis.IDOL = globalThis.IDOL || {});
