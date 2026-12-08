/* idol — Automaton part screens: Legs (Journeys), Spine (Vertebrae), Head (Mind).
   Lane: panel-parts. Registers I.ui.partViews.legs / .spine / .head = { mount(el), update(s) }.
   The host screen (34-automaton.js) mounts a view once into a container and calls update(s) at ~8 Hz while visible.
   DOM is built once and diffed on update; nothing here measures layout or runs its own animation loop
   (all motion is CSS, and it is switched off by body.reduced-motion). All class names are prefixed pp-. */
(function (I) {
  'use strict';
  var B = I.BAL;
  var ui = I.ui = I.ui || {};
  ui.partViews = ui.partViews || {};
  var doc = typeof document !== 'undefined' ? document : null;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var seq = 0;

  /* ---------------------------------------------------------------- helpers */
  function el(tag, cls, text, parent) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function sv(tag, attrs, parent) {
    var e = doc.createElementNS(SVGNS, tag);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function setText(n, t) { if (n._t !== t) { n._t = t; n.textContent = t; } }
  function setCls(n, c, on) {
    var k = '_c' + c;
    on = !!on;
    if (n[k] !== on) { n[k] = on; n.classList.toggle(c, on); }
  }
  function setAttr(n, a, v) {
    var k = '_a' + a;
    if (n[k] !== v) { n[k] = v; n.setAttribute(a, v); }
  }
  function setHidden(n, h) { h = !!h; if (n._h !== h) { n._h = h; n.hidden = h; } }
  function setVar(n, p, v) {
    var k = '_v' + p;
    if (n[k] !== v) { n[k] = v; n.style.setProperty(p, v); }
  }
  function r1(x) { return Math.round(x * 10) / 10; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function clamp01(x) { return x !== x ? 0 : (x < 0 ? 0 : (x > 1 ? 1 : x)); }
  function coinText(x) { return String(fmt(x)).replace(/\.0+(?=[A-Za-z]|$)/, '').replace(/(\.\d*?)0+(?=[A-Za-z]|$)/, '$1'); }   // 10.0B -> 10B, 1.00K -> 1K
  function fmt(x, o) { return I.fmt ? I.fmt(x, o) : String(x && x.toNumber ? x.toNumber() : x); }
  function icon(name) { return ui.icon ? ui.icon(name) : ''; }
  function expStr(e) { return '1e' + (Math.round(e * 100) / 100); }
  function haptic(k) { try { if (I.haptic) I.haptic(k); } catch (e) { /* optional */ } }
  function emitUi(type) { try { if (I.emit) I.emit('ui', { type: type }); } catch (e) { /* optional */ } }
  function bnNum(x) { return x && typeof x.toNumber === 'function' ? x.toNumber() : (Number(x) || 0); }
  function l1p(x) { return x && typeof x.l1p === 'function' ? x.l1p() : 0; }
  function state() { return I.S; }
  function reduced(s) { return !!(s && s.settings && s.settings.reducedMotion); }
  function pctText(f) { var p = Math.round(clamp01(f) * 100); return (p === 0 && f > 0 ? '<1' : p) + '%'; }

  /* a progress bar built from the base .progress component */
  function bar(parent) {
    var b = el('div', 'progress pp-bar', null, parent);
    var f = el('i', null, null, b);
    b.setFill = function (frac) { setVar(b, '--p', r1(clamp01(frac) * 100) + '%'); };
    b._fill = f;
    return b;
  }

  /* run an action; deny feedback when it fails */
  function act(a) {
    var s = state(), ok = false;
    try { ok = !!(I.act && s && I.act(s, a)); } catch (e) { console.error('[idol/parts]', e); }
    if (ok) haptic('buy'); else { emitUi('deny'); haptic('tap'); }
    return ok;
  }
  function confirmThen(title, text, label, fn) {
    if (!ui.confirm) { fn(); return; }
    ui.confirm(title, text, label, { danger: true }).then(function (yes) { if (yes) fn(); });
  }

  /* =========================================================================
     LEGS — the Miles odometer and the six Journeys along a winding road
     ========================================================================= */
  var ROAD_X = [20, 42, 22, 44, 20, 40, 22, 42];   // centre of the road in each stop's gutter (px), meanders left and right
  var MED_Y = 38;                                   // medallion centre, px from the top of a stop

  function legsView() {
    var V = { root: null, stops: [], odo: null };

    V.mount = function (host) {
      if (V.root) { if (V.root.parentNode !== host) host.appendChild(V.root); return; }
      var root = V.root = el('div', 'pp-view pp-legs');
      host.appendChild(root);

      /* --- Miles readout: a mechanical odometer --- */
      var hero = el('div', 'card pp-hero', null, root);
      var top = el('div', 'pp-hero-top', null, hero);
      var lab = el('div', 'pp-hero-lab', null, top);
      lab.innerHTML = icon('miles') + '<span>Miles</span>';
      V.pips = el('div', 'pp-pips', null, top);
      V.pipEls = [];
      for (var i = 0; i < B.JOURNEYS.length; i++) V.pipEls.push(el('i', 'pp-pip', null, V.pips));
      V.odo = el('div', 'pp-odo', null, hero);
      V.odo.setAttribute('role', 'img');
      V.odoStr = null;
      var sub = el('div', 'pp-hero-sub', null, hero);
      V.rate = el('span', 'pp-rate num', null, sub);
      V.open = el('span', 'pp-open', null, sub);

      /* --- what the Miles give the gears: not a footnote, the reason to keep walking --- */
      var mom = el('div', 'pp-mom', null, hero);
      var momH = el('div', 'pp-mom-h', null, mom);
      el('span', 'pp-mom-t', 'Gear speed', momH);
      V.mom = el('b', 'pp-mom-v num', null, momH);
      el('span', 'pp-mom-f', 'from Miles', momH);
      V.momL = el('div', 'pp-mom-l', null, mom);

      /* --- the road --- */
      var road = V.road = el('div', 'pp-road', null, root);
      var n = B.JOURNEYS.length;
      B.JOURNEYS.forEach(function (d, k) {
        var st = { def: d, k: k };
        var row = st.row = el('div', 'pp-stop', null, road);
        row.setAttribute('data-state', 'locked');

        /* gutter: the road itself */
        var gut = el('div', 'pp-gut', null, row);
        var xs = ROAD_X[k % ROAD_X.length], xn = ROAD_X[(k + 1) % ROAD_X.length];
        var stub = sv('svg', { 'class': 'pp-stub', viewBox: '0 0 64 ' + MED_Y, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, gut);
        sv('path', { 'class': 'pp-rd-bed', d: 'M' + xs + ' 0V' + MED_Y }, stub);
        sv('path', { 'class': 'pp-rd-mid', d: 'M' + xs + ' 0V' + MED_Y }, stub);
        st.stub = stub;
        var seg = sv('svg', { 'class': 'pp-seg', viewBox: '0 0 64 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, gut);
        var curve = 'M' + xs + ' 0C' + xs + ' 55 ' + xn + ' 45 ' + xn + ' 100';
        if (k === n - 1) curve = 'M' + xs + ' 0V100';
        sv('path', { 'class': 'pp-rd-bed', d: curve }, seg);
        sv('path', { 'class': 'pp-rd-mid', d: curve }, seg);
        st.seg = seg;
        if (k === n - 1) seg.classList.add('pp-seg-end');
        var med = st.med = el('div', 'pp-med', null, gut);
        med.style.left = xs + 'px';
        st.medNum = el('span', 'pp-med-n', String(k + 1), med);
        st.medIcon = el('span', 'pp-med-i', null, med);

        /* card */
        var card = st.card = el('div', 'pp-jc', null, row);
        var hd = el('div', 'pp-jc-hd', null, card);
        st.name = el('h3', 'pp-jc-name', d.name, hd);
        st.tag = el('span', 'pp-tag', null, hd);
        el('p', 'pp-jc-rule', d.rule, card);
        var facts = el('div', 'pp-facts', null, card);
        var g = el('div', 'pp-fact', null, facts);
        el('b', null, 'Goal', g);
        el('span', null, 'Reach ' + expStr(d.goalE) + ' Ticks', g);
        var rw = el('div', 'pp-fact pp-fact-rw', null, facts);
        el('b', null, 'Reward', rw);
        el('span', null, d.reward, rw);

        /* state areas (all built once, shown by state) */
        var lk = st.lockBox = el('div', 'pp-box pp-box-lock', null, card);
        st.lockLine = el('div', 'pp-box-line', null, lk);
        st.lockBar = bar(lk);
        st.lockFoot = el('div', 'pp-box-foot num', null, lk);

        var rd = st.readyBox = el('div', 'pp-box pp-box-ready', null, card);
        st.start = el('button', 'btn primary pp-start', 'START', rd);
        st.start.type = 'button';
        st.start.addEventListener('click', function () { onStart(st); });
        st.readyNote = el('div', 'pp-box-note', null, rd);

        var ac = st.activeBox = el('div', 'pp-box pp-box-active', null, card);
        var al = el('div', 'pp-box-line', null, ac);
        el('span', 'pp-live', 'Underway', al);
        st.actPct = el('b', 'pp-box-pct num', null, al);
        st.actBar = bar(ac);
        var af = el('div', 'pp-box-foot pp-box-actfoot', null, ac);
        st.actFoot = el('span', 'num', null, af);
        st.leave = el('button', 'btn danger pp-leave', 'LEAVE', af);
        st.leave.type = 'button';
        st.leave.addEventListener('click', function () { onLeave(st); });

        var dn = st.doneBox = el('div', 'pp-box pp-box-done', null, card);
        st.stamp = el('div', 'pp-stamp', null, dn);
        st.stamp.innerHTML = '<span class="pp-stamp-ic">' + icon('check') + '</span><span class="pp-stamp-t">Walked</span>';
        el('div', 'pp-done-note', 'Reward earned. It stays with you through every reset.', dn);
        V.stops.push(st);
      });
    };

    function onStart(st) {
      var d = st.def;
      if (st.state !== 'ready') return;
      confirmThen('Begin ' + d.name + '?',
        'This forces an Overhaul reset right now, with no Blueprints in return. ' + d.rule + ' Reach ' + expStr(d.goalE) + ' Ticks to earn: ' + d.reward + '.',
        'Start Journey',
        function () { act({ k: 'journey', id: d.id }); if (state() && V.update) V.update(state()); });
    }
    function onLeave(st) {
      var d = st.def;
      confirmThen('Leave ' + d.name + '?',
        'This forces an Overhaul reset with no reward, and the Journey stays unfinished.',
        'Leave',
        function () { act({ k: 'leave' }); if (state() && V.update) V.update(state()); });
    }

    function jState(s, d) {
      if (s.journeys && s.journeys.done && s.journeys.done[d.id]) return { k: 'done' };
      var ch = I.challenge;
      if (!ch) return { k: 'locked', why: 'Not available' };
      var a = ch.active(s);
      if (a && a.kind === 'journey' && a.def.id === d.id) return { k: 'active' };
      var why = ch.reason(s, 'journey', d.id);
      if (!why) return { k: 'ready' };
      if (!ch.unlocked(s, 'journey', d.id)) return { k: 'locked', why: why };
      return { k: 'blocked', why: why };
    }

    V.update = function (s) {
      if (!V.root || !s) return;
      var miles = s.res.miles;

      /* odometer: one drum per character, rebuilt only when the string changes */
      var str = fmt(miles);
      if (str !== V.odoStr) {
        V.odoStr = str;
        V.odo.setAttribute('aria-label', str + ' Miles');
        V.odo.textContent = '';
        for (var c = 0; c < str.length; c++) {
          var ch = str.charAt(c);
          var kind = /[0-9]/.test(ch) ? 'pp-dg' : (ch === '.' ? 'pp-dg pp-dot' : 'pp-dg pp-unit');
          el('span', kind, ch, V.odo);
        }
      }
      var rate = null;
      try { rate = I.sim && I.sim.rate && s.built > 4 ? I.sim.rate(s, 'legs') : null; } catch (e) { rate = null; }
      setText(V.rate, rate && !rate.isZero() ? '+' + fmt(rate) + ' Miles/s' : (s.built > 4 ? 'Standing still' : 'Legs not built'));
      var gm = ui.derivedValue ? ui.derivedValue('milesMomentum', s) : 1;
      setText(V.mom, '×' + fmt(gm));
      setText(V.momL, 'Every Mile adds momentum to the gears, and it keeps growing the further you walk.');
      var slots = I.body && I.body.journeySlots ? I.body.journeySlots(s) : 0;
      var doneN = 0;
      B.JOURNEYS.forEach(function (d) { if (s.journeys.done[d.id]) doneN++; });
      setText(V.open, doneN + ' of ' + B.JOURNEYS.length + ' walked');
      for (var p = 0; p < V.pipEls.length; p++) {
        var dn = !!s.journeys.done[B.JOURNEYS[p].id];
        setCls(V.pipEls[p], 'is-done', dn);
        setCls(V.pipEls[p], 'is-open', !dn && p < slots);
      }

      var prog = I.challenge && I.challenge.progress ? I.challenge.progress(s) : 0;
      var ml = l1p(miles);
      for (var i = 0; i < V.stops.length; i++) {
        var st = V.stops[i], d = st.def;
        var js = jState(s, d);
        st.state = js.k;
        setAttr(st.row, 'data-state', js.k);
        setCls(st.row, 'is-walked', js.k === 'done');

        var tag = js.k === 'done' ? 'Complete' : js.k === 'active' ? 'Underway' : js.k === 'ready' ? 'Open' : js.k === 'blocked' ? 'Open' : 'Locked';
        setText(st.tag, tag);
        setHidden(st.lockBox, js.k !== 'locked');
        setHidden(st.readyBox, js.k !== 'ready' && js.k !== 'blocked');
        setHidden(st.activeBox, js.k !== 'active');
        setHidden(st.doneBox, js.k !== 'done');
        var mi = js.k === 'locked' ? 'lock' : js.k === 'done' ? 'check' : '';
        if (st.medKey !== mi) { st.medKey = mi; st.medIcon.innerHTML = mi ? icon(mi) : ''; }
        setHidden(st.medIcon, !mi);
        setHidden(st.medNum, !!mi);
        /* road: lit once walked, flowing while underway */
        setCls(st.seg, 'is-done', js.k === 'done');
        setCls(st.seg, 'is-flow', js.k === 'active');
        setCls(st.stub, 'is-done', js.k === 'done' || js.k === 'active' || js.k === 'ready' || js.k === 'blocked');
        if (i > 0) {
          var pk = V.stops[i - 1].state;
          setCls(st.stub, 'is-done', pk === 'done');
        } else setCls(st.stub, 'is-done', true);

        if (js.k === 'locked') {
          var f = d.atE > 0 ? clamp01(ml / d.atE) : 0;
          st.lockBar.setFill(f);
          setText(st.lockLine, s.built < 5 ? 'Build the Legs first' : 'Requires ' + expStr(d.atE) + ' Miles');
          setText(st.lockFoot, fmt(miles) + ' of ' + expStr(d.atE) + ' · ' + pctText(f));
        } else if (js.k === 'ready' || js.k === 'blocked') {
          var can = js.k === 'ready';
          setCls(st.start, 'is-disabled', !can);
          setCls(st.start, 'afford', can);
          setAttr(st.start, 'aria-disabled', can ? 'false' : 'true');
          setText(st.readyNote, can ? 'Forces an Overhaul reset. No reward until the goal is reached.' : js.why);
          setCls(st.readyNote, 'is-warn', !can);
        } else if (js.k === 'active') {
          st.actBar.setFill(prog);
          setText(st.actPct, pctText(prog));
          setText(st.actFoot, fmt(s.tot.ticksOverhaul) + ' of ' + expStr(d.goalE) + ' Ticks');
        }
      }
    };
    return V;
  }

  /* =========================================================================
     SPINE — 24 brass Vertebrae, lit from the base by Blueprints earned this Awakening
     ========================================================================= */
  var SP_W = 112, SP_H = 384, SP_TOP = 34, SP_BOT = 40;   // drawing box; margins above/below the column

  function spinePt(t) {
    var y = SP_H - SP_BOT - t * (SP_H - SP_TOP - SP_BOT);
    var x = SP_W / 2 + 10 * Math.sin(t * 6.28 + 0.2);
    var dx = 10 * 6.28 * Math.cos(t * 6.28 + 0.2);
    var dy = -(SP_H - SP_TOP - SP_BOT);
    return { x: x, y: y, a: Math.atan2(dx, -dy) * 180 / Math.PI };
  }

  function spineView() {
    var V = { root: null };
    var N = B.VERTEBRAE.length;

    V.mount = function (host) {
      if (V.root) { if (V.root.parentNode !== host) host.appendChild(V.root); return; }
      var root = V.root = el('div', 'pp-view pp-spine');
      host.appendChild(root);
      var id = 'pps' + (++seq);

      /* header */
      var hd = el('div', 'card pp-sp-head', null, root);
      var l1 = el('div', 'pp-sp-l1', null, hd);
      V.title = el('h3', 'pp-sp-title', null, l1);
      V.titleLab = el('span', 'pp-sp-lab', 'Earned: ', V.title);
      V.titleNum = el('b', 'pp-sp-num num', '0', V.title);
      V.count = el('span', 'pp-pill-lit num', null, l1);
      V.nextLine = el('div', 'pp-sp-next', null, hd);
      V.nextBar = bar(hd);
      V.nextFoot = el('div', 'pp-sp-foot num', null, hd);
      V.unbuilt = el('div', 'pp-note', 'The Spine is not built yet. Vertebrae wake as soon as it is.', hd);

      /* column + list */
      var wrap = el('div', 'card pp-sp-wrap', null, root);
      var colBox = el('div', 'pp-sp-col', null, wrap);
      var svg = V.svg = sv('svg', { 'class': 'pp-sp-svg', viewBox: '0 0 ' + SP_W + ' ' + SP_H, 'aria-hidden': 'true' }, colBox);
      var defs = sv('defs', null, svg);
      function grad(gid, stops, o) {
        var g = sv('linearGradient', o || { x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
        g.id = id + gid;
        stops.forEach(function (s0) { sv('stop', { offset: s0[0], 'stop-color': s0[1] }, g); });
        return g;
      }
      grad('lit', [['0', '#fff0b8'], ['0.35', '#e9bd5a'], ['0.75', '#b07a26'], ['1', '#6d4512']]);
      grad('dim', [['0', '#463b30'], ['0.5', '#2b231b'], ['1', '#17120d']]);
      grad('wing', [['0', '#c99530'], ['1', '#6a4513']], { x1: 0, y1: 0, x2: 0, y2: 1 });
      var halo = sv('radialGradient', null, defs);
      halo.id = id + 'halo';
      sv('stop', { offset: '0', 'stop-color': '#ffd986', 'stop-opacity': '0.55' }, halo);
      sv('stop', { offset: '1', 'stop-color': '#ffd986', 'stop-opacity': '0' }, halo);
      grad('plate', [['0', '#8f6320'], ['0.5', '#c79535'], ['1', '#5b3b0f']], { x1: 0, y1: 0, x2: 1, y2: 0 });
      V.clip = sv('clipPath', null, defs);
      V.clip.id = id + 'clip';
      V.clipRect = sv('rect', { x: 0, y: SP_H, width: SP_W, height: SP_H }, V.clip);

      /* spinal cord: dim full path, lit overlay and a travelling spark, all clipped to the lit height */
      var pts = [];
      for (var q = 0; q <= 48; q++) { var tt = -0.045 + (q / 48) * 1.09; var pp = spinePt(tt); pts.push(r1(pp.x) + ' ' + r1(pp.y)); }
      var cordD = 'M' + pts.join('L');
      sv('path', { 'class': 'pp-cord', d: cordD, pathLength: '1' }, svg);
      var litG = sv('g', { 'clip-path': 'url(#' + id + 'clip)' }, svg);
      sv('path', { 'class': 'pp-cord-lit', d: cordD, pathLength: '1' }, litG);
      sv('path', { 'class': 'pp-cord-spark', d: cordD, pathLength: '1' }, litG);

      /* pedestal at the base */
      var b0 = spinePt(-0.045);
      var ped = sv('g', { 'class': 'pp-ped', transform: 'translate(' + r1(b0.x) + ' ' + (SP_H - 20) + ')' }, svg);
      sv('path', { 'class': 'pp-ped-body', d: 'M-30 4q0-10 10-11h40q10 1 10 11v5H-30z', fill: 'url(#' + id + 'plate)' }, ped);
      sv('path', { 'class': 'pp-ped-top', d: 'M-22-7q22-7 44 0' }, ped);
      [-23, -8, 8, 23].forEach(function (rx) { sv('circle', { 'class': 'pp-rivet', cx: rx, cy: 3, r: 1.8 }, ped); });

      /* skull socket at the top */
      var tp = spinePt(1.0);
      V.cap = sv('g', { 'class': 'pp-cap', transform: 'translate(' + r1(tp.x + 1) + ' ' + r1(tp.y - 17) + ') rotate(' + r1(tp.a) + ')' }, svg);
      sv('circle', { 'class': 'pp-cap-ring', r: 11, cy: -2 }, V.cap);
      sv('circle', { 'class': 'pp-cap-eye', r: 3.6, cy: -2 }, V.cap);
      sv('path', { 'class': 'pp-cap-arc', d: 'M-15 6A15 15 0 0 1 15 6' }, V.cap);

      /* discs, then vertebrae */
      V.vs = [];
      V.ds = [];
      var i, t, p, w, h;
      for (i = 0; i < N - 1; i++) {
        t = (i + 1) / N; p = spinePt(t);
        w = 36 - 20 * Math.pow(t, 0.9);
        var dg = sv('g', { 'class': 'pp-disc', transform: 'translate(' + r1(p.x) + ' ' + r1(p.y) + ') rotate(' + r1(p.a) + ')' }, svg);
        sv('ellipse', { rx: r1(w * 0.36), ry: 1.9 }, dg);
        V.ds.push(dg);
      }
      for (i = 0; i < N; i++) {
        t = (i + 0.5) / N; p = spinePt(t);
        w = 38 - 22 * Math.pow(t, 0.9);
        h = 10.6 - 3.4 * t;
        var g = sv('g', { 'class': 'pp-vert', transform: 'translate(' + r1(p.x) + ' ' + r1(p.y) + ') rotate(' + r1(p.a) + ')', 'data-i': i }, svg);
        g.style.setProperty('--i', i);
        sv('circle', { 'class': 'pp-halo', r: r1(w * 0.95), fill: 'url(#' + id + 'halo)' }, g);
        var ww = 7 + (1 - t) * 5;
        [-1, 1].forEach(function (sd) {
          var x0 = sd * (w / 2 - 2), x1 = sd * (w / 2 + ww * 0.55), x2 = sd * (w / 2 + ww);
          sv('path', { 'class': 'pp-wing', d: 'M' + r1(x0) + ' ' + r1(-h * 0.2) + 'Q' + r1(x1) + ' ' + r1(-h * 0.95) + ' ' + r1(x2) + ' ' + r1(-h * 0.85) + 'Q' + r1(sd * (w / 2 + ww * 0.8)) + ' ' + r1(h * 0.1) + ' ' + r1(x0) + ' ' + r1(h * 0.3) + 'Z', fill: 'url(#' + id + 'wing)' }, g);
        });
        sv('rect', { 'class': 'pp-vb-dim', x: r1(-w / 2), y: r1(-h / 2), width: r1(w), height: r1(h), rx: r1(h * 0.42), fill: 'url(#' + id + 'dim)' }, g);
        var lit = sv('g', { 'class': 'pp-vb-lit' }, g);
        sv('rect', { x: r1(-w / 2), y: r1(-h / 2), width: r1(w), height: r1(h), rx: r1(h * 0.42), fill: 'url(#' + id + 'lit)' }, lit);
        sv('path', { 'class': 'pp-vb-shine', d: 'M' + r1(-w / 2 + h * 0.45) + ' ' + r1(-h / 2 + 1.6) + 'H' + r1(w / 2 - h * 0.45) }, lit);
        sv('circle', { 'class': 'pp-stud', r: r1(Math.max(1.5, h * 0.2)) }, g);
        var hw = Math.max(w + 16, 46);                 // small top vertebrae still get a full-width target (rows below are the other path)
        sv('rect', { 'class': 'pp-vhit', x: r1(-hw / 2), y: -11, width: r1(hw), height: 22 }, g);
        (function (idx) { g.addEventListener('click', function () { V.select(idx, true); }); })(i);
        V.vs.push(g);
      }

      /* the list */
      var list = V.list = el('div', 'pp-vlist', null, wrap);
      list.setAttribute('role', 'list');
      V.rows = [];
      B.VERTEBRAE.forEach(function (d, k) {
        var r = el('div', 'pp-vrow', null, list);
        r.setAttribute('role', 'listitem');
        var coin = el('div', 'pp-coin', null, r);
        var coinB = el('b', 'num', coinText(I.BN.pow10(d.atE)), coin);
        var tx = el('div', 'pp-vtx', null, r);
        el('div', 'pp-vdesc', d.desc, tx);
        var st = el('div', 'pp-vstat num', null, tx);
        var ck = el('div', 'pp-vck', null, r);
        ck.innerHTML = '<span class="pp-ck-on">' + icon('check') + '</span><span class="pp-ck-off">' + icon('lock') + '</span>';
        r.addEventListener('click', function () { V.select(k, false); });
        V.rows.push({ row: r, stat: st, coinB: coinB });
      });
      V.sel = -1;
      V.lit = -1;
      V.needScroll = true;
    };

    V.select = function (k, scrollList) {
      V.sel = V.sel === k ? -1 : k;
      for (var i = 0; i < N; i++) {
        setCls(V.vs[i], 'is-sel', i === V.sel);
        setCls(V.rows[i].row, 'is-sel', i === V.sel);
      }
      emitUi('tap');
      haptic('tap');
      if (V.sel >= 0 && scrollList) scrollRow(V.sel, true);
    };
    function scrollRow(k, smooth) {
      var list = V.list, row = V.rows[k].row;
      if (!list || !list.clientHeight) { V.needScroll = true; return; }
      var target = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
      var max = list.scrollHeight - list.clientHeight;
      target = Math.max(0, Math.min(max, target));
      if (smooth && list.scrollTo) list.scrollTo({ top: target, behavior: 'smooth' }); else list.scrollTop = target;
    }

    V.update = function (s) {
      if (!V.root || !s) return;
      /* Vertebrae light on Blueprints earned in this Awakening (log scale), not on how often Overhaul is pressed */
      var earned = s.tot.blueprintsAw || I.BN.ZERO, eE = earned.l1p();
      var built = !!(I.body && I.body.has ? I.body.has(s, 'spine') : s.built > 5);
      var n = I.body && I.body.vertebrae ? I.body.vertebrae(s) : 0;
      setText(V.titleNum, fmt(earned));
      setText(V.count, n + ' / ' + N + ' lit');
      setHidden(V.unbuilt, built);
      var next = n < N ? B.VERTEBRAE[n] : null;
      var prevAt = n > 0 ? I.sim.vertE(s, n - 1) : 0;
      if (next) {
        setText(V.nextLine, 'Next Vertebra at ' + fmt(I.BN.pow10(I.sim.vertE(s, n))) + ' Blueprints earned · ' + next.desc);
        V.nextBar.setFill(clamp01((eE - prevAt) / Math.max(1e-9, I.sim.vertE(s, n) - prevAt)));
        setText(V.nextFoot, fmt(I.BN.pow10(I.sim.vertE(s, n)).sub(earned)) + ' more Blueprints to go');
      } else {
        setText(V.nextLine, 'Every Vertebra is lit. The column is whole.');
        V.nextBar.setFill(1);
        setText(V.nextFoot, 'Complete');
      }
      setCls(V.root, 'is-whole', !next && built);
      setCls(V.root, 'is-dormant', !built);

      if (n !== V.lit) {
        var first = V.lit < 0;
        for (var i = 0; i < N; i++) {
          setCls(V.vs[i], 'is-lit', i < n);
          setCls(V.vs[i], 'is-next', i === n);
          if (!first && i >= V.lit && i < n) {
            (function (g) { g.classList.remove('pp-flash'); void g.getBoundingClientRect(); g.classList.add('pp-flash'); })(V.vs[i]);
          }
          if (i < N - 1) setCls(V.ds[i], 'is-lit', i + 1 < n);
          var rw = V.rows[i];
          setCls(rw.row, 'is-lit', i < n);
          setCls(rw.row, 'is-next', i === n);
        }
        var yLit = n <= 0 ? SP_H : (n >= N ? 0 : spinePt(n / N).y);
        setAttr(V.clipRect, 'y', String(r1(yLit)));
        setCls(V.cap, 'is-lit', n >= N);
        V.lit = n;
        V.needScroll = true;
      }
      for (var j = 0; j < N; j++) {
        if (V.rows[j].coinB) setText(V.rows[j].coinB, coinText(I.BN.pow10(I.sim.vertE(s, j))));   // the last Vertebrae ask for more in each later Awakening
        setText(V.rows[j].stat, j < n ? 'Lit' : fmt(I.BN.pow10(I.sim.vertE(s, j)).sub(earned)) + ' Blueprints to go');
      }
      if (V.needScroll && V.list.clientHeight) {
        V.needScroll = false;
        scrollRow(Math.min(n, N - 1), false);
      }
    };
    return V;
  }

  /* =========================================================================
     HEAD — Thought and the Mind tree
     ========================================================================= */
  var GLYPH = {
    m1: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>',
    m2: '<path d="M20 12a8 8 0 1 1-2.600-5.900"/><path d="M20 4v5h-5"/>',
    m3: '<path d="M8 21 10 4h4l2 17z"/><path d="M12 17.500 16 8"/><circle cx="16" cy="8" r="1.200" fill="currentColor"/>',
    m4: '<circle cx="10.500" cy="10.500" r="6.200"/><path d="m15.200 15.200 5.800 5.800M8 10.500h5M10.500 8v5"/>',
    m5: '<path d="M7.500 12.500V6.500a1.500 1.500 0 0 1 3 0v4.500M10.500 11V4.500a1.500 1.500 0 0 1 3 0V11M13.500 11V5.500a1.500 1.500 0 0 1 3 0V12M16.500 12V8.500a1.500 1.500 0 0 1 3 0V15c0 4-2.500 6-6 6h-1c-2.400 0-3.800-.9-5-2.700L4.300 14.600a1.500 1.500 0 0 1 2.400-1.800l.8.900"/>',
    m6: '<circle cx="12" cy="12" r="9"/><path d="m15.600 8.400-2.100 5.100-5.100 2.100 2.100-5.100z"/>',
    m7: '<path d="M6.500 21c-2-2.300 2-4.200 0-6.600s2-4.300 0-6.700M12 20c-2-2.300 2-4.200 0-6.600s2-4.300 0-6.700M17.500 21c-2-2.300 2-4.200 0-6.600s2-4.300 0-6.700"/>',
    m8: '<path d="M12 20.500C5.500 15.900 3 12.500 3 9.200 3 6.500 5 4.500 7.500 4.500c1.800 0 3.400 1 4.500 2.700 1.100-1.700 2.700-2.700 4.500-2.700C19 4.500 21 6.500 21 9.200c0 3.300-2.500 6.700-9 11.300z"/><path d="M6 11.500h3l1.500-2.500 2 5 1.500-2.500h3"/>',
    m9: '<path d="M12 12.200a1.400 1.400 0 0 1 2.700.2 3.100 3.100 0 0 1-5.700.6 4.800 4.800 0 0 1 8.700-2.500 6.400 6.400 0 0 1-11.400 3.800 8 8 0 0 1 3.600-11.700"/>',
    m10: '<path d="M12 3 20 10 12 21 4 10z"/><path d="M4 10h16M9 10l3-7 3 7M9 10l3 11 3-11"/>',
    m11: '<path d="M12 2.800a6 6 0 0 0-3.700 10.700c.7.600 1.100 1.300 1.100 2.200h5.200c0-.9.400-1.600 1.100-2.200A6 6 0 0 0 12 2.800zM9.600 19h4.800M10.500 21.600h3"/>',
    m12: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.600" fill="currentColor"/>'
  };
  function glyph(id) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (GLYPH[id] || GLYPH.m11) + '</svg>';
  }

  var MC = 100, MR = 98;   // viewBox units per grid column / row; node percentages derive from the same grid

  function headView() {
    var V = { root: null, sheet: null };
    var cols = 1, rows = 1;
    B.MIND.forEach(function (d) { if (d.x + 1 > cols) cols = d.x + 1; if (d.y + 1 > rows) rows = d.y + 1; });
    var byId = {};
    B.MIND.forEach(function (d) { byId[d.id] = d; });

    function cx(d) { return (d.x + 0.5) * MC; }
    function cy(d) { return (d.y + 0.5) * MR; }

    V.mount = function (host) {
      if (V.root) { if (V.root.parentNode !== host) host.appendChild(V.root); return; }
      var root = V.root = el('div', 'pp-view pp-head');
      host.appendChild(root);

      /* Thought readout */
      var hero = el('div', 'card pp-th', null, root);
      var top = el('div', 'pp-th-top', null, hero);
      var lab = el('div', 'pp-hero-lab pp-th-lab', null, top);
      lab.innerHTML = icon('thought') + '<span>Thought</span>';
      V.owned = el('span', 'pp-pill-lit num', null, top);
      V.thought = el('div', 'pp-th-num num', '0', hero);
      var sub = el('div', 'pp-hero-sub', null, hero);
      V.rate = el('span', 'pp-rate num', null, sub);
      V.note = el('span', 'pp-th-note', null, sub);

      /* the tree */
      var card = el('div', 'card pp-tree-card', null, root);
      var tree = V.tree = el('div', 'pp-tree', null, card);
      tree.style.aspectRatio = (cols * MC) + ' / ' + (rows * MR);
      var svg = sv('svg', { 'class': 'pp-tree-svg', viewBox: '0 0 ' + cols * MC + ' ' + rows * MR, 'aria-hidden': 'true' }, tree);
      var defs = sv('defs', null, svg);
      var rg = sv('radialGradient', { cx: '50%', cy: '50%', r: '50%' }, defs);
      rg.id = 'ppmglow';
      sv('stop', { offset: '0', 'stop-color': '#3fb8a6', 'stop-opacity': '0.22' }, rg);
      sv('stop', { offset: '1', 'stop-color': '#3fb8a6', 'stop-opacity': '0' }, rg);
      /* faint engraved grid rings behind the tree */
      for (var gy = 0; gy < rows; gy++) {
        sv('path', { 'class': 'pp-tree-rule', d: 'M10 ' + r1(gy * MR + MR * 0.5) + 'H' + (cols * MC - 10) }, svg);
      }
      V.edges = [];
      B.MIND.forEach(function (d) {
        d.req.forEach(function (rid, ri) {
          var p = byId[rid];
          if (!p) return;
          var x0 = cx(p), y0 = cy(p), x1 = cx(d), y1 = cy(d);
          var dx = x1 - x0, dy = y1 - y0, dd;
          if (Math.abs(dy) >= Math.abs(dx) * 0.6) dd = 'M' + x0 + ' ' + y0 + 'C' + x0 + ' ' + r1(y0 + dy * 0.55) + ' ' + x1 + ' ' + r1(y1 - dy * 0.55) + ' ' + x1 + ' ' + y1;
          else dd = 'M' + x0 + ' ' + y0 + 'C' + r1(x0 + dx * 0.55) + ' ' + y0 + ' ' + r1(x1 - dx * 0.55) + ' ' + y1 + ' ' + x1 + ' ' + y1;
          var g = sv('g', { 'class': 'pp-edge' }, svg);
          sv('path', { 'class': 'pp-e-groove', d: dd }, g);
          sv('path', { 'class': 'pp-e-wire', d: dd }, g);
          var pulse = sv('path', { 'class': 'pp-e-pulse', d: dd, pathLength: '1' }, g);
          pulse.style.animationDelay = (-((V.edges.length * 0.73 + ri * 0.4) % 3.2)).toFixed(2) + 's';
          V.edges.push({ g: g, from: rid, to: d.id });
        });
      });

      V.nodes = {};
      B.MIND.forEach(function (d) {
        var b = el('button', 'pp-nd', null, tree);
        b.type = 'button';
        b.style.left = r2((d.x + 0.5) / cols * 100) + '%';
        b.style.top = r2((d.y + 0.5) / rows * 100) + '%';
        b.setAttribute('data-id', d.id);
        var orb = el('span', 'pp-orb', null, b);
        el('span', 'pp-orb-ring', null, orb);
        var face = el('span', 'pp-orb-face', null, orb);
        var ic = el('span', 'pp-orb-ic', null, face);
        ic.innerHTML = glyph(d.id);
        var badge = el('span', 'pp-orb-badge', null, orb);
        var lbl = el('span', 'pp-nd-lbl', null, b);
        var nm = el('span', 'pp-nd-name', d.name, lbl);
        var cost = el('span', 'pp-nd-cost num', null, lbl);
        b.addEventListener('click', function () { openSheet(d); });
        V.nodes[d.id] = { b: b, badge: badge, cost: cost, name: nm, st: '' };
      });
    };

    function nodeState(s, d) {
      if (s.mind[d.id]) return 'owned';
      var avail = I.body && I.body.mindAvail ? I.body.mindAvail(s, d.id) : false;
      if (!avail) return 'locked';
      return s.res.thought.gte(d.cost) ? 'ready' : 'avail';
    }

    /* ---------- detail sheet ---------- */
    function openSheet(d) {
      if (!ui.modal) return;
      if (V.sheet) { try { V.sheet.handle.close(); } catch (e) { /* already closed */ } }
      var body = el('div', 'pp-sheet');
      var top = el('div', 'pp-sh-top', null, body);
      var orb = el('div', 'pp-sh-orb', null, top);
      orb.innerHTML = glyph(d.id);
      var tx = el('div', 'pp-sh-tx', null, top);
      var tag = el('span', 'pp-tag', null, tx);
      el('p', 'pp-sh-desc', d.desc, tx);
      var costRow = el('div', 'pp-sh-cost', null, body);
      el('span', 'pp-sh-cl', 'Cost', costRow);
      var cv = el('span', 'pp-sh-cv num', null, costRow);
      var have = el('span', 'pp-sh-have num', null, costRow);
      var reqs = el('ul', 'pp-sh-reqs', null, body);
      var reqEls = [];
      if (d.req.length) {
        d.req.forEach(function (rid) {
          var li = el('li', null, null, reqs);
          li.innerHTML = '<span class="pp-rq-ic"></span><span class="pp-rq-n"></span>';
          li._ic = li.firstChild; li._n = li.lastChild;
          li._n.textContent = byId[rid] ? byId[rid].name : rid;
          reqEls.push({ li: li, id: rid });
        });
      } else {
        reqs.hidden = true;
      }
      var note = el('div', 'pp-sh-note', null, body);
      var buy = el('button', 'btn primary pp-sh-buy', 'BUY', body);
      buy.type = 'button';
      var pct = el('span', 'pp-sh-pct num', null, buy);
      buy.addEventListener('click', function () {
        if (buy._owned) return;
        if (act({ k: 'mind', id: d.id })) { refresh(I.S); V.update(I.S); }
      });
      var rec = { id: d.id, refresh: null, handle: null };
      function refresh(s) {
        if (!s) return;
        var stt = nodeState(s, d);
        var owned = stt === 'owned';
        setText(tag, owned ? 'Owned' : stt === 'locked' ? 'Locked' : stt === 'ready' ? 'Ready' : 'Out of reach');
        setCls(tag, 'is-on', owned);
        setCls(tag, 'is-warn', stt === 'locked');
        setText(cv, fmt(d.cost));
        setText(have, 'You have ' + fmt(s.res.thought));
        setCls(have, 'is-short', !owned && !s.res.thought.gte(d.cost));
        setHidden(costRow, owned);
        reqEls.forEach(function (r) {
          var ok = !!s.mind[r.id];
          setCls(r.li, 'is-ok', ok);
          var t = ok ? 'check' : 'lock';
          if (r.li._k !== t) { r.li._k = t; r.li._ic.innerHTML = icon(t); }
        });
        var info = I.info ? I.info(s, { k: 'mind', id: d.id }) : { locked: null };
        var lockedMsg = info && info.locked;
        buy._owned = owned;
        setHidden(buy, owned);
        var can = !owned && I.can && I.can(s, { k: 'mind', id: d.id });
        setCls(buy, 'is-disabled', !can);
        setCls(buy, 'afford', !!can);
        setAttr(buy, 'aria-disabled', can ? 'false' : 'true');
        var listed = !!lockedMsg && reqEls.length > 0 && !!(I.body && I.body.has && I.body.has(s, 'head'));   // the list above already says it
        setText(note, owned ? 'This thought is part of you now.' : (lockedMsg ? lockedMsg + '.' : (can ? '' : 'Not enough Thought yet.')));
        setHidden(note, listed || !(owned || lockedMsg || !can));
        var pv = 0, pu = 'Ticks/s';
        if (!owned && I.econ && (I.econ.effect || I.econ.pct)) {
          try {
            if (I.econ.effect) { var ef = I.econ.effect(s, { k: 'mind', id: d.id }); pv = ef.pct; pu = ef.unit; }
            else pv = I.econ.pct(s, { k: 'mind', id: d.id });
          } catch (e) { pv = 0; }
        }
        if (!owned && pv !== 0) { setText(pct, (I.fmtPct ? I.fmtPct(pv || 0) : '+' + Math.round((pv || 0) * 100) + '%') + ' ' + pu); setHidden(pct, false); } else setHidden(pct, true);
        setCls(orb, 'is-owned', owned);
        setCls(orb, 'is-locked', stt === 'locked');
      }
      rec.refresh = refresh;
      rec.handle = ui.modal({
        title: d.name,
        node: body,
        onClose: function () { if (V.sheet === rec) V.sheet = null; }
      });
      V.sheet = rec;
      if (rec.handle && rec.handle.el) rec.handle.el.classList.add('pp-modal');
      refresh(I.S);
    }

    V.update = function (s) {
      if (!V.root || !s) return;
      var built = !!(I.body && I.body.has ? I.body.has(s, 'head') : s.built > 6);
      var thought = s.res.thought;
      setText(V.thought, fmt(thought));
      var nOwned = 0;
      B.MIND.forEach(function (d) { if (s.mind[d.id]) nOwned++; });
      setText(V.owned, nOwned + ' / ' + B.MIND.length + ' thoughts');
      var rate = null;
      try { rate = I.sim && I.sim.rate && built ? I.sim.rate(s, 'head') : null; } catch (e) { rate = null; }
      setText(V.rate, built ? (rate && !rate.isZero() ? '+' + fmt(rate) + ' Thought/s' : 'Quiet') : 'Head not built');
      setText(V.note, built ? '' : 'Build the Head to begin thinking.');
      setCls(V.root, 'is-dormant', !built);

      var states = {};
      for (var i = 0; i < B.MIND.length; i++) {
        var d = B.MIND[i], n = V.nodes[d.id], st = nodeState(s, d);
        states[d.id] = st;
        if (n.st !== st) {
          n.st = st;
          n.b.setAttribute('data-st', st);
          n.b.setAttribute('aria-label', d.name + ', ' + (st === 'owned' ? 'owned' : st === 'locked' ? 'locked' : st === 'ready' ? 'ready to buy' : 'not yet affordable'));
          n.badge.innerHTML = st === 'owned' ? icon('check') : st === 'locked' ? icon('lock') : '';
        }
        setText(n.cost, st === 'owned' ? 'Owned' : fmt(d.cost));
      }
      for (var e = 0; e < V.edges.length; e++) {
        var ed = V.edges[e];
        var a = states[ed.from] === 'owned', b = states[ed.to] === 'owned';
        var k = a && b ? 'live' : (a ? 'open' : 'dead');
        if (ed.k !== k) { ed.k = k; ed.g.setAttribute('data-k', k); }
      }
      if (V.sheet && V.sheet.refresh) V.sheet.refresh(s);
    };
    return V;
  }

  ui.partViews.legs = legsView();
  ui.partViews.spine = spineView();
  ui.partViews.head = headView();
})(globalThis.IDOL = globalThis.IDOL || {});
