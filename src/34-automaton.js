/* idol — the Automaton tab. Lane: panel-automaton. Contract section 8 "Shell" (panels), section 6 (build, chamber, warp, gear).
   The iconic silhouette is both the navigation and the progress bar: the Overhaul card on top, the figure with seven
   tappable callouts below, and a Part screen per built part (header, train, part-specific view).
   Registers I.ui.panels.automaton and the part views heart / lungs / larm / rarm in I.ui.partViews.
   The legs, spine and head views live in 34b-parts.js and register themselves in the same registry.
   Public: I.ui.panels.automaton { mount update onShow onHide go }, I.ui.automaton { open(partId), hub() }. */
(function (I) {
  'use strict';

  var ui = I.ui = I.ui || {};
  ui.panels = ui.panels || {};
  ui.partViews = ui.partViews || {};
  var doc = typeof document !== 'undefined' ? document : null;
  var BAL = I.BAL || {};
  var PARTS = BAL.PARTS || [];
  var TRAINS = BAL.TRAINS || {};

  /* ====================================================================
     small helpers
     ==================================================================== */
  var errSeen = {};
  function errOnce(tag, e) {
    if (errSeen[tag]) return;
    errSeen[tag] = 1;
    console.error('[idol/automaton ' + tag + ']', e);
  }
  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function html(tag, cls, markup) { var e = el(tag, cls); e.innerHTML = markup; return e; }
  function setText(n, t) { if (n._t !== t) { n._t = t; n.textContent = t; } }
  function setCls(n, c, on) {
    var k = '_c' + c;
    on = !!on;
    if (n[k] !== on) { n[k] = on; n.classList.toggle(c, on); }
  }
  function setVar(n, prop, v) {
    var k = '_v' + prop;
    if (n[k] !== v) { n[k] = v; n.style.setProperty(prop, v); }
  }
  function setHidden(n, h) { h = !!h; if (n._h !== h) { n._h = h; n.hidden = h; } }
  function setAttr(n, a, v) { var k = '_a' + a; if (n[k] !== v) { n[k] = v; n.setAttribute(a, v); } }
  function num(x) { return x && typeof x.toNumber === 'function' ? x.toNumber() : Number(x) || 0; }
  function clamp(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }
  function fmt(x, o) { return I.fmt ? I.fmt(x, o) : String(num(x)); }
  /* a Reach threshold (10^k - 1) as the whole number it is: "9,999", not the rounded "10.0K"; past a million, the usual notation */
  function whole(x) {
    var n = num(x);
    return n < 1e6 ? String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : fmt(x);
  }
  function icon(name) { return ui.icon ? ui.icon(name) : ''; }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function haptic(k) { try { if (I.haptic) I.haptic(k); } catch (e) { /* optional */ } }
  function emitUi(type) { try { I.emit('ui', { type: type }); } catch (e) { errOnce('emit', e); } }
  function toast(msg, kind) { if (ui.toast) ui.toast(msg, kind); }
  function cap1(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; }
  function reduced(s) { return !!(s && s.settings && s.settings.reducedMotion); }
  function pow10(x) { return I.BN ? I.BN.pow10(x) : Math.pow(10, x); }
  function mods(s) { try { return I.mods(s); } catch (e) { return {}; } }
  function fmtSecs(x) {
    if (!(x > 0)) return 'Instant';
    if (x < 10) return (Math.round(x * 100) / 100).toFixed(x < 1 ? 2 : 1).replace(/\.?0+$/, function (m) { return m === '.' ? '' : m; }) + ' s';
    return I.fmtTime ? I.fmtTime(x) : Math.round(x) + ' s';
  }
  function deny(node) {
    emitUi('deny');
    haptic('tap');
    if (node) { node.classList.remove('is-deny'); void node.offsetWidth; node.classList.add('is-deny'); }
  }

  var partIdx = {};
  PARTS.forEach(function (p, k) { partIdx[p.id] = k; });
  function partOf(id) { return PARTS[partIdx[id]]; }

  var RGB = {
    ticks: '244,210,122', cogs: '209,124,53', blueprints: '90,169,255', sparks: '217,200,255', pulse: '255,111,125',
    steam: '207,232,238', grip: '201,163,107', reach: '154,209,122', miles: '224,161,90', thought: '127,227,210', spine: '244,210,122'
  };
  function rgbOf(p) { return RGB[p.res || 'spine'] || RGB.spine; }
  function colOf(p) { return 'rgb(' + rgbOf(p) + ')'; }

  /* a button that fires on release and repeats while held (never buys on a scroll swipe). fire(isRepeat) -> bool */
  function pressable(btn, fire) {
    var down = false, holdT = 0, repT = 0, repeating = false, sx = 0, sy = 0;
    function stop() {
      down = false;
      clearTimeout(holdT); clearInterval(repT);
      holdT = 0; repT = 0;
      btn.classList.remove('is-pressed');
    }
    btn.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      down = true; repeating = false; sx = e.clientX; sy = e.clientY;
      btn.classList.add('is-pressed');
      clearTimeout(holdT); clearInterval(repT);
      holdT = setTimeout(function () {
        holdT = 0;
        if (!down) return;
        repeating = true;
        if (fire(true)) repT = setInterval(function () {
          if (!btn.isConnected || btn.offsetParent === null) { stop(); return; }
          if (!fire(true)) { clearInterval(repT); repT = 0; }
        }, 100);
      }, 350);
    });
    btn.addEventListener('pointermove', function (e) {
      if (down && Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 14) stop();
    });
    btn.addEventListener('pointerup', function () {
      if (!down) return;
      var was = repeating;
      stop();
      if (!was) fire(false);
    });
    btn.addEventListener('pointercancel', stop);
    btn.addEventListener('pointerleave', stop);
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    btn.addEventListener('click', function (e) { if (e.detail === 0) fire(false); });   /* keyboard */
  }

  /* smallest log10(x) at which a BAL.DERIVED condition holds, found by bisection on a probe state (the thresholds
     live inside balance closures; this reads them without copying numbers) */
  var probeMemo = {};
  /* what a BAL.DERIVED entry is worth for state s, straight from the manifest's own formula (the same one I.mods folds in);
     1 when the entry is unknown or throws. Shared with the Legs screen in 34b-parts.js. */
  function derivedValue(id, s) {
    var ds = BAL.DERIVED || [], k;
    for (k = 0; k < ds.length; k++) if (ds[k].id === id) {
      try { return num(ds[k].eff[0][1](0, s)); } catch (e) { errOnce('derived-' + id, e); return 1; }
    }
    return 1;
  }
  ui.derivedValue = derivedValue;
  function derivedThreshold(id, res) {
    var key = id + ':' + res;
    if (probeMemo[key] !== undefined) return probeMemo[key];
    var def = null, ds = BAL.DERIVED || [], k, out = null;
    for (k = 0; k < ds.length; k++) if (ds[k].id === id) def = ds[k];
    if (def && I.BN) {
      var test = function (lg) {
        var r = {}; r[res] = I.BN.pow10(lg);
        try { return !!def.when({ built: PARTS.length, res: r, tot: {}, counts: {}, mods: {} }); } catch (e) { return false; }
      };
      if (test(60)) {
        var lo = 0, hi = 60, it;
        if (test(0)) out = 0;
        else {
          for (it = 0; it < 40; it++) { var mid = (lo + hi) / 2; if (test(mid)) hi = mid; else lo = mid; }
          out = Math.round(hi * 1000) / 1000;
        }
      }
    }
    probeMemo[key] = out;
    return out;
  }

  /* ====================================================================
     the figure (shared canvas drawing)
     ==================================================================== */
  /* fallback silhouette when I.fx.drawAutomaton is unavailable: capsules in brass, ghosted when unbuilt */
  function fallbackFigure(c, X, Y, Hh, built, t) {
    var P = PARTS, i, id;
    function lit(id) { return partIdx[id] < built; }
    function capsule(x1, y1, x2, y2, r, id) {
      var a = Math.atan2(y2 - y1, x2 - x1);
      c.beginPath(); c.arc(x1, y1, r, a + Math.PI / 2, a + Math.PI * 1.5); c.arc(x2, y2, r, a - Math.PI / 2, a + Math.PI / 2); c.closePath();
      if (lit(id)) { var g = c.createLinearGradient(x1 - r, y1, x1 + r, y1); g.addColorStop(0, '#fbe6a2'); g.addColorStop(0.5, '#d9a441'); g.addColorStop(1, '#79491a'); c.fillStyle = g; c.fill(); }
      else { c.fillStyle = 'rgba(243,226,190,0.035)'; c.fill(); }
      c.strokeStyle = lit(id) ? 'rgba(251,230,162,0.9)' : 'rgba(217,164,65,0.32)'; c.lineWidth = 1.2; c.stroke();
    }
    c.save(); c.translate(X, Y);
    var u = Hh;
    capsule(-0.07 * u, 0.6 * u, -0.075 * u, 0.93 * u, 0.045 * u, 'legs');
    capsule(0.07 * u, 0.6 * u, 0.075 * u, 0.93 * u, 0.045 * u, 'legs');
    capsule(-0.2 * u, 0.26 * u, -0.25 * u, 0.55 * u, 0.032 * u, 'larm');
    capsule(0.2 * u, 0.26 * u, 0.25 * u, 0.55 * u, 0.032 * u, 'rarm');
    capsule(0, 0.27 * u, 0, 0.55 * u, 0.15 * u, 'lungs');
    capsule(0, 0.3 * u, 0, 0.5 * u, 0.012 * u, 'spine');
    capsule(0, 0.1 * u, 0, 0.12 * u, 0.065 * u, 'head');
    c.beginPath(); c.arc(0, 0.343 * u, 0.04 * u, 0, 6.2832);
    c.fillStyle = lit('heart') ? '#e2593b' : 'rgba(226,89,59,0.18)'; c.fill();
    c.restore();
    void P; void id; void i; void t;
  }

  /* anchors in figure units (x from the centre line, y from the crest: see I.fx.drawAutomaton) for leader dots
     and resource glows */
  var DOT = { head: [0.05, 0.1], heart: [0.018, 0.348], lungs: [-0.085, 0.338], spine: [0, 0.5], larm: [-0.198, 0.565], rarm: [0.198, 0.565], legs: [-0.075, 0.8] };
  var GLOW = {
    head: [[0, 0.115, 0.11]], heart: [[0, 0.343, 0.09]], lungs: [[-0.075, 0.335, 0.095], [0.075, 0.335, 0.095]],
    larm: [[-0.2, 0.47, 0.13]], rarm: [[0.2, 0.47, 0.13]], legs: [[-0.07, 0.78, 0.14], [0.07, 0.78, 0.14]], spine: [[0, 0.46, 0.09]]
  };

  /* ====================================================================
     hub layout: two tidy columns of callouts flanking the figure. Each callout sits level with its part, on
     the part's own side; where plates would collide, the colliding run is spread evenly about the mean of
     its parts' heights, so no one callout drifts far from its part, the leaders stay short and none cross.
     Left: Lungs (chest), Spine (mid-torso), Left Arm (wrist), Legs. Right: Head (crown), Heart (chest),
     Right Arm (wrist) and, level with the feet, the "n / 7 built" engraving.
     ==================================================================== */
  var CH_N = 48, CH_X = 84, CH_P = 44, GAP = 6, EDGE = 2, FIG_HALF = 0.25, FIG_GAP = 8;
  var COLS = {
    L: [{ id: 'lungs' }, { id: 'spine' }, { id: 'larm' }, { id: 'legs' }],
    R: [{ id: 'head', y: 0.02, top: true }, { id: 'heart' }, { id: 'rarm' }, { id: 'plate', y: 0.93 }]
  };
  /* 1-D placement: items (in order) want their centres at .a; returns tops with no overlaps inside [lo, hi] */
  function spreadColumn(items, lo, hi) {
    var blocks = [], k, j;
    function place(bl) {   // least squares: top = mean(anchor - offset of the item inside the block)
      var sum = 0, off = 0, T = 0;
      for (j = 0; j < bl.items.length; j++) { var it = bl.items[j]; sum += it.a - (off + it.h / 2); off += it.h + GAP; }
      T = off - GAP;
      bl.T = T;
      bl.top = clamp(sum / bl.items.length, lo, Math.max(lo, hi - T));
    }
    for (k = 0; k < items.length; k++) {
      var nb = { items: [items[k]] };
      place(nb);
      blocks.push(nb);
      while (blocks.length > 1) {
        var b1 = blocks[blocks.length - 2], b2 = blocks[blocks.length - 1];
        if (b2.top >= b1.top + b1.T + GAP) break;
        b1.items = b1.items.concat(b2.items); blocks.pop(); place(b1);
      }
    }
    blocks.forEach(function (bl) { var y = bl.top; bl.items.forEach(function (it) { it.y = y; y += it.h + GAP; }); });
  }
  function computeLayout(W, kinds) {
    var cw = Math.round(clamp(W * 0.27, 90, 132));
    var fh = Math.round(clamp((W - 2 * EDGE - 2 * cw - 2 * FIG_GAP) / (2 * FIG_HALF), 250, 470));
    var top = 10, cx = W / 2, bottom = top + fh;
    var out = { W: W, fh: fh, top: top, cx: cx, cw: cw, rects: {}, anchors: {} }, maxY = 0;
    ['L', 'R'].forEach(function (side) {
      var col = COLS[side], items = [], k;
      for (k = 0; k < col.length; k++) {
        var id = col[k].id, h = id === 'plate' ? CH_P : (kinds[id] === 'next' ? CH_X : CH_N);
        var ay = top + fh * (col[k].y != null ? col[k].y : DOT[id][1]);
        if (col[k].top) ay += h / 2;   /* the head plate lines up with the crown, not the eyes */
        items.push({ id: id, h: h, a: ay, y: 0 });
        out.anchors[id] = ay;
      }
      spreadColumn(items, 0, bottom + 6);
      items.forEach(function (it) {
        var x = side === 'L' ? EDGE : W - EDGE - cw;
        out.rects[it.id] = { x: x, y: Math.round(it.y), w: cw, h: it.h, side: side };
        maxY = Math.max(maxY, it.y + it.h);
      });
    });
    out.H = Math.round(Math.max(bottom + 16, maxY + 8));
    return out;
  }
  /* the leader for a callout: from the plate's inner edge, a short level stub, then straight to the part */
  function leaderOf(L, id) {
    var r = L.rects[id], d = DOT[id];
    if (!r || !d) return null;
    var dir = r.side === 'L' ? 1 : -1, x0 = r.side === 'L' ? r.x + r.w : r.x, y0 = r.y + r.h / 2;
    return [x0, y0, x0 + dir * 7, y0, L.cx + d[0] * L.fh, L.top + d[1] * L.fh];
  }

  /* ====================================================================
     panel state
     ==================================================================== */
  var P = {
    host: null, root: null, mounted: false, shown: false, view: 'hub', part: null, hubScroll: 0,
    hub: null, partWrap: null, partDom: {}, busy: false, popId: null, popT: 0, visible: true
  };

  function setView(train) {
    var v = I.view || (I.view = { train: 'main' });
    v.train = train;
  }

  /* ====================================================================
     HUB
     ==================================================================== */
  function durText(sec) { return ui.durText ? ui.durText(sec) : (I.fmtTime ? I.fmtTime(sec) : Math.round(sec) + 's'); }
  var OH_LOSES = 'Your Ticks, gears, globals and Cogs reset';
  function overhaulText(s, gain) {
    var M = mods(s);
    var lose = OH_LOSES + ((M.keepWorkshop || M.keepWorkshopAw) ? '.' : ', and so does the Workshop.');
    return lose + ' Your body parts, their trains, Chambers, Mind and Journeys all stay. You receive ' + fmt(gain) + ' Blueprint' + (gain.eq && gain.eq(1) ? '' : 's') + '.';
  }

  function buildHub() {
    var hub = el('div', 'am-hub');
    var H = { root: hub, kinds: {}, chips: {}, layout: null, dpr: 1, ctx: null, raf: 0, lastT: 0, t0: 0, lastKey: '' };

    /* ---- Overhaul card ---- */
    var oh = el('div', 'card am-oh');
    oh.innerHTML =
      '<div class="am-oh-top"><span class="am-oh-title">Overhaul</span><span class="am-oh-owned"><span class="am-oh-ico res-blueprints">' + icon('blueprints') + '</span><b class="num am-oh-bp">0</b><em>Blueprints</em></span></div>' +
      '<div class="am-oh-prog"><div class="progress"><i></i></div><div class="am-oh-prog-l"><span class="num am-oh-now">0</span><span class="am-oh-goal num">of 1e40 Ticks</span></div></div>' +
      '<div class="am-oh-next dim small"></div>' +
      '<div class="am-oh-pace small" hidden><span class="am-oh-rate num"></span><span class="am-oh-past"></span></div>' +
      '<div class="am-oh-grow dim small"></div>' +
      '<div class="am-oh-ledger small" hidden><span class="am-oh-led1"></span><span class="am-oh-led2"></span></div>' +
      '<div class="am-oh-auto small" hidden><div class="am-oh-auto-top"><b class="am-oh-auto-h">Auto-Overhaul</b><span class="am-oh-auto-st"></span></div></div>' +
      '<button type="button" class="btn danger am-oh-btn is-disabled" aria-disabled="true"><span class="am-oh-btn-t">Overhaul</span></button>' +
      '<p class="am-oh-note dim small"></p>';
    H.oh = {
      root: oh, bp: oh.querySelector('.am-oh-bp'), bar: oh.querySelector('.progress > i'),
      now: oh.querySelector('.am-oh-now'), goal: oh.querySelector('.am-oh-goal'), next: oh.querySelector('.am-oh-next'), pace: oh.querySelector('.am-oh-pace'), rate: oh.querySelector('.am-oh-rate'),
      past: oh.querySelector('.am-oh-past'), grow: oh.querySelector('.am-oh-grow'),
      ledger: oh.querySelector('.am-oh-ledger'), led1: oh.querySelector('.am-oh-led1'), led2: oh.querySelector('.am-oh-led2'),
      auto: oh.querySelector('.am-oh-auto'), autoSt: oh.querySelector('.am-oh-auto-st'),
      btn: oh.querySelector('.am-oh-btn'), btnT: oh.querySelector('.am-oh-btn-t'), note: oh.querySelector('.am-oh-note')
    };
    if (ui.ohBox) {                                   // the same readout box as the Workshop's auto-Overhaul row
      H.oh.box = ui.ohBox.build();
      H.oh.auto.appendChild(H.oh.box.node);
    }
    H.oh.btn.addEventListener('click', function () { doOverhaul(); });


    /* ---- figure card ---- */
    var fig = el('div', 'card am-fig');
    var head = el('div', 'am-fig-head');
    head.innerHTML = '<span class="am-fig-title">The Automaton</span><span class="am-fig-sub">Tap a part</span>';
    fig.appendChild(head);
    var stage = el('div', 'am-stage');
    var cv = el('canvas', 'am-cv');
    cv.setAttribute('aria-hidden', 'true');
    stage.appendChild(cv);
    H.stage = stage; H.cv = cv; H.ctx = cv.getContext('2d');

    PARTS.forEach(function (p) {
      var b = el('button', 'am-chip');
      b.type = 'button';
      b.setAttribute('data-part', p.id);
      b.style.setProperty('--rc', colOf(p));
      b.style.setProperty('--rg', rgbOf(p));
      b.addEventListener('click', function () { activate(p.id, b); });
      stage.appendChild(b);
      H.chips[p.id] = b;
      b._k = '';
    });
    var plate = el('div', 'am-plate');
    plate.innerHTML = '<b class="num am-plate-n">0</b><span class="am-plate-of num">/ ' + PARTS.length + '</span><span class="am-plate-l">built</span>';
    plate._n = plate.querySelector('.am-plate-n');
    stage.appendChild(plate);
    H.plate = plate;
    stage.addEventListener('click', function (e) {
      if (e.target !== stage && e.target !== cv) return;
      figureTap(e);
    });
    fig.appendChild(stage);
    var foot = el('div', 'am-fig-foot dim small', 'Built parts glow. Tap one to open its screen.');
    fig.appendChild(foot);
    H.foot = foot;
    /* the same setting as More > Settings; here once the Clocktower is open, when every Awaken builds the body again */
    var skip = el('div', 'am-skip');
    skip.appendChild(el('span', '', 'Skip build scenes'));
    H.skip = skip; H.skipBtn = el('button', 'toggle'); H.skipBtn.type = 'button';
    H.skipBtn.setAttribute('aria-label', 'Skip build scenes');
    H.skipBtn.addEventListener('click', function () {
      I.S.settings.skipBuilds = !I.S.settings.skipBuilds;
      haptic('tap'); I.emit('ui', { type: 'tap' });
      updateSkip(I.S);
    });
    skip.appendChild(H.skipBtn);
    skip.hidden = true; skip._h = true;
    hub.appendChild(fig); hub.appendChild(skip); hub.appendChild(oh);

    P.hub = H;
    if (typeof ResizeObserver !== 'undefined') {
      var ro = new ResizeObserver(function () { if (P.shown && P.view === 'hub') layoutHub(I.S, true); });
      ro.observe(stage);
    }
    if (typeof IntersectionObserver !== 'undefined') {
      var io = new IntersectionObserver(function (es) { P.visible = es[es.length - 1].isIntersecting; if (P.visible) startLoop(); }, { threshold: 0.01 });
      io.observe(stage);
    }
    return hub;
  }

  /* ---- Overhaul action ---- */
  function doOverhaul() {
    var s = I.S, H = P.hub;
    if (!s || !I.layers) return;
    if (!I.layers.canOverhaul(s)) {
      deny(H.oh.btn);
      toast('Earn ' + fmt(pow10(BAL.OVERHAUL_AT_E)) + ' Ticks in one Overhaul run first.', 'warn');
      return;
    }
    var gain = I.layers.bpGain(s);
    var seen = s.seen || (s.seen = {});
    var n = seen['am:ohc'] | 0;
    function go() {
      var cur = I.S;
      if (!I.layers.canOverhaul(cur)) return;
      var ok = I.act(cur, { k: 'overhaul' });
      if (ok) haptic('reset');
      if (P.shown) ui.panels.automaton.update(cur);
    }
    if (n < 3 && ui.confirm) {
      ui.confirm('Overhaul?', overhaulText(s, gain), 'Overhaul', { danger: true }).then(function (ok) {
        if (!ok) return;
        seen['am:ohc'] = n + 1;
        go();
      });
    } else go();
  }

  /* ---- part activation ---- */
  function activate(id, node) {
    var s = I.S;
    if (!s || P.busy) return;
    var idx = partIdx[id];
    if (idx < s.built) { haptic('tap'); emitUi('tap'); openPart(id); return; }
    if (idx === s.built) { tryBuild(node); return; }
    deny(node);
    var nx = partOf(PARTS[s.built].id), lp = PARTS[idx];
    /* a locked part still says what it is for: that is the reason to want it */
    toast(lp.name + ': ' + lp.blurb + ' Costs ' + fmt(I.body && I.body.partCost ? I.body.partCost(idx) : lp.cost) + ' Blueprints, after the ' + nx.name + '.', 'warn');
  }

  function tryBuild(node) {
    var s = I.S, p = I.body && I.body.nextPart ? I.body.nextPart(s) : PARTS[s.built];
    if (!p || P.busy) return;
    if (!I.can(s, { k: 'build' })) {
      deny(node);
      var need = I.body.partCost(s.built).sub(s.res.blueprints);
      toast(p.name + ': ' + p.blurb + ' Needs ' + fmt(need) + ' more Blueprint' + (need.eq && need.eq(1) ? '' : 's') + '.', 'warn');
      return;
    }
    var first = !(I.tower && I.tower.skipBuilds(s));   // a manual build gets its cinematic (Beetle auto-builds get a flash), unless switched off
    P.busy = true;
    var ok = false;
    try { ok = !!I.act(s, { k: 'build' }); } catch (e) { errOnce('build', e); }
    if (!ok) { P.busy = false; deny(node); return; }
    haptic('big');
    P.popId = p.id; P.popT = Date.now();
    var pr = Promise.resolve();
    try { if (I.fx && I.fx.cinematic && first) pr = Promise.resolve(I.fx.cinematic(p.id)); } catch (e1) { errOnce('cinematic', e1); }
    function done() {
      P.busy = false;
      P.popT = Date.now();
      if (P.shown && I.S) ui.panels.automaton.update(I.S);
    }
    pr.then(done, done);
    ui.panels.automaton.update(s);
  }

  function figureTap(e) {
    var H = P.hub, s = I.S;
    if (!s || !I.fx || !I.fx.automatonHit || !H.layout) return;
    var r = H.cv.getBoundingClientRect();
    var id = I.fx.automatonHit(H.layout.cx, H.layout.top, H.layout.fh, e.clientX - r.left, e.clientY - r.top);
    if (!id) return;
    activate(id, H.chips[id]);
  }

  /* ---- layout + chips ---- */
  function kindOf(s, id) {
    var i = partIdx[id];
    return i < s.built ? 'built' : (i === s.built ? 'next' : 'lock');
  }
  function layoutHub(s, force) {
    var H = P.hub;
    if (!s || !H) return;
    var W = Math.round(H.stage.clientWidth);
    if (W < 40) return;
    var kinds = {}, key = W + '|';
    PARTS.forEach(function (p) { kinds[p.id] = kindOf(s, p.id); key += kinds[p.id].charAt(0); });
    if (!force && key === H.lastKey) return;
    H.lastKey = key;
    var L = computeLayout(W, kinds);
    H.layout = L;
    H.stage.style.height = L.H + 'px';
    var dpr = Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    if (H.dpr !== dpr || H.cv._w !== W || H.cv._h !== L.H) {
      H.dpr = dpr; H.cv._w = W; H.cv._h = L.H;
      H.cv.width = Math.round(W * dpr); H.cv.height = Math.round(L.H * dpr);
      H.cv.style.width = W + 'px'; H.cv.style.height = L.H + 'px';
    }
    PARTS.forEach(function (p) {
      var r = L.rects[p.id], b = H.chips[p.id];
      b.style.left = r.x + 'px'; b.style.top = r.y + 'px'; b.style.width = r.w + 'px'; b.style.height = r.h + 'px';
      b.setAttribute('data-side', r.side);
    });
    var pr = L.rects.plate;
    H.plate.style.left = pr.x + 'px'; H.plate.style.top = pr.y + 'px'; H.plate.style.width = pr.w + 'px'; H.plate.style.height = pr.h + 'px';
    H.needDraw = true;
  }

  var SHORT_UNIT = { 'multiplier gain': 'gain', 'Cogs per Rewind': 'Cogs', 'Blueprints per Overhaul': 'BP', 'Sparks per Awaken': 'Sparks', 'cascade teeth': 'teeth', 'gear speed': 'speed', 'body train speed': 'speed', 'auto-buyer speed': 'auto' };
  function shortUnit(u) { return SHORT_UNIT[u] || String(u).replace(/\/s$/, ''); }
  function chipMarkup(p, kind, afford) {
    var name = '<span class="am-chip-name">' + esc(p.name) + '</span>';
    if (kind === 'built') {
      var ic = p.res ? '<span class="am-chip-ico">' + icon(p.res) + '</span>' : '<span class="am-chip-ico am-chip-vert"></span>';
      return name + '<span class="am-chip-val">' + ic + '<b class="num am-chip-amt"></b></span>';
    }
    if (kind === 'next') {
      return name + '<span class="am-chip-val am-chip-cost"><span class="am-chip-pct num"></span><span class="res-blueprints">' + icon('blueprints') + '</span><b class="num am-chip-amt"></b></span>' +
        '<span class="am-chip-build"><span class="am-chip-bt">Build</span></span>';
    }
    return name + '<span class="am-chip-val"><span class="am-chip-lock">' + icon('lock') + '</span><b class="num am-chip-amt"></b></span>';
  }

  function updateChips(s) {
    var H = P.hub, now = Date.now();
    PARTS.forEach(function (p, i) {
      var b = H.chips[p.id], kind = kindOf(s, p.id), afford = false;
      if (kind === 'next') { try { afford = !!I.can(s, { k: 'build' }); } catch (e) { afford = false; } }
      var k = kind + (afford ? 'a' : '');
      if (b._k !== k) {
        b._k = k;
        b.innerHTML = chipMarkup(p, kind, afford);
        b._amt = b.querySelector('.am-chip-amt');
        b._amt._t = null;
        b._pct = b.querySelector('.am-chip-pct');
        b.classList.toggle('is-built', kind === 'built');
        b.classList.toggle('is-next', kind === 'next');
        b.classList.toggle('is-lock', kind === 'lock');
        b.classList.toggle('is-afford', afford);
        b.setAttribute('aria-label', p.name + (kind === 'built' ? ', built. Open.' : kind === 'next' ? ', build it' : ', locked'));
      }
      setCls(b, 'am-pop', P.popId === p.id && now - P.popT < 1100);
      var txt;
      if (kind === 'built') {
        if (p.res) txt = fmt(s.res[p.res]);
        else txt = (I.body && I.body.vertebrae ? I.body.vertebrae(s) : 0) + ' / ' + (BAL.VERTEBRAE ? BAL.VERTEBRAE.length : 0);
      } else txt = fmt(I.body && I.body.partCost ? I.body.partCost(i) : p.cost);
      if (b._pct) {
        var pv = 0, pu = 'Ticks/s';
        try {
          if (I.econ && I.econ.effect) { var ef = I.econ.effect(s, { k: 'build' }); pv = ef.pct; pu = ef.unit; }
          else if (I.econ && I.econ.pct) pv = I.econ.pct(s, { k: 'build' });
        } catch (e2) { pv = 0; }
        var pt = I.fmtPct ? I.fmtPct(pv || 0) : '+0%';
        /* the chip is narrow: a Ticks/s change prints the figure alone (as ever), any other quantity adds a one-word tag */
        setText(b._pct, pu === 'Ticks/s' ? pt : pt + ' ' + shortUnit(pu));
        b._pct.setAttribute('aria-label', pt + ' ' + pu);
        setCls(b._pct, 'is-tag', pu !== 'Ticks/s');
        setHidden(b._pct, pv === 0);                // the Head opens the Mind: no rate to print, so no "+0%"
      }
      setText(b._amt, txt);
      setCls(b, 'is-long', txt.length > 6);
      setCls(b, 'is-xlong', txt.length > 7);
    });
    setText(H.plate._n, String(Math.min(s.built, PARTS.length)));
    setCls(H.plate, 'is-done', s.built >= PARTS.length);
    setText(H.foot, s.built >= PARTS.length ? 'The Automaton is complete. Tap a part to open its screen.' : (s.built > 0 ? 'Built parts glow. Tap one to open its screen.' : 'Spend Blueprints to build the first part, the Heart.'));
  }

  function updateOverhaul(s) {
    var O = P.hub.oh, M = mods(s), L = I.layers;
    var T = s.tot.ticksOverhaul, goalE = BAL.OVERHAUL_AT_E, can = L ? L.canOverhaul(s) : false;
    var gain = L ? L.bpGain(s) : I.BN.ZERO;
    setText(O.bp, fmt(s.res.blueprints));
    var p = T.isZero() ? 0 : clamp(T.log10() / goalE, 0, 1);
    setVar(O.bar, '--p', (Math.round(p * 1000) / 10) + '%');
    setText(O.now, fmt(T));
    setText(O.goal, 'of ' + fmt(pow10(goalE)) + ' Ticks');
    /* what a payout is, in four separately reserved lines (gain, rate, past-its-best, growth): none re-wraps into another's space */
    var out = null;
    try { out = L && L.bpOutlook ? L.bpOutlook(s) : null; } catch (e0) { errOnce('bpOutlook', e0); }
    var next = '', grow = '';
    if (!can) next = 'Reach ' + fmt(pow10(goalE)) + ' Ticks in one run to earn Blueprints (log scale).';
    else {
      try {
        next = 'Overhaul now: +' + fmt(gain) + ' Blueprint' + (gain.eq(1) ? '' : 's') + ', paid at once.';
        if (gain.log10() < 6) {
          var x = gain.add(1).div(M.blueprints).log10();
          grow = 'The next one comes at ' + fmt(pow10(Math.max(goalE, goalE + BAL.BP_DIV * x))) + ' Ticks.';
        } else if (out) {     // one Blueprint more is below the precision of the Tick count: say what a 10% step costs instead
          /* no time estimate: the only one to hand (out.stepSecs) uses the instantaneous Ticks/s, which auto-Rewind swings by orders of
             magnitude every cycle, so "about 1m 19s" and "not within a day" were both false by far (v0.3.4 review) */
          grow = 'The payout grows 10% each time this run\'s Ticks multiply by \u00d7' + fmt(out.stepK) + '.';
        }
      } catch (e) { next = ''; grow = ''; }
    }
    setText(O.next, next);
    setCls(O.next, 'is-pay', can && !!next);
    setText(O.grow, grow);
    /* pace of this run, so "Overhaul now or push on" can be judged, and how far the next part is at this pace */
    var showPace = !!out && out.can && gain.m !== 0;
    /* once Overhauls have begun the pace lines keep their place between runs (blank, not removed): the card must
       not change height every time a run starts over */
    var held = !showPace && s.counts && s.counts.overhauls > 0;
    setHidden(O.pace, !showPace && !held);
    setHidden(O.grow, !showPace && !held);
    setCls(O.pace, 'is-off', held);
    if (showPace) {
      setText(O.rate, 'That is ' + fmt(out.rate) + ' per minute of this run \u00b7 best this run ' + (out.pace == null ? 'not yet measured' : fmt(out.peak) + '/min'));
      setText(O.past, out.past && out.pace != null ? 'This run is past its best pace (' + (ui.pacePct ? ui.pacePct(out.pace) : Math.floor(out.pace * 100)) + '% of best).' : '');
    }
    /* the Blueprint ledger: what the recent Overhauls paid, how long the next part would take at that pace, and what the trains took */
    var pace = null;
    try { pace = L && L.bpPace ? L.bpPace(s) : null; } catch (e2) { pace = null; }
    var l1 = '', l2 = '';
    if (pace) {
      var nx = pace.part ? 'The ' + pace.part + ' needs ' + fmt(pace.short) + ' more' : '';
      if (pace.n > 0) {
        l1 = (pace.mode === 'time' ? 'Last 10 min: +' + fmt(pace.earned) + ' from ' + pace.n + (pace.n === 1 ? ' Overhaul' : ' Overhauls') + '.'
          : 'Last ' + (pace.n === 1 ? 'Overhaul' : pace.n + ' Overhauls') + ': +' + fmt(pace.earned) + ' in ' + durText(pace.span) + '.');
        if (pace.part && pace.short.m === 0) l1 += ' You hold enough for the ' + pace.part + '.';
        else if (nx) l1 += ' ' + nx + (pace.eta != null ? ': about ' + durText(pace.eta) + ' at that pace.' : '.');
      } else if (nx && pace.short.m !== 0) l1 = nx + '.';
      if (pace.since && pace.spent && pace.spent.m !== 0) l2 = 'Spent on body trains since the ' + pace.since + ': ' + fmt(pace.spent) + '.';
    }
    setText(O.led1, l1); setText(O.led2, l2);
    setHidden(O.led1, !l1); setHidden(O.led2, !(l1 || l2));   // the second ledger line keeps its place once the ledger shows: it used to add a line on the first auto-Overhaul
    setHidden(O.ledger, !(l1 || l2));
    var shown = !!(O.box && ui.ohBox && ui.ohBox.update(O.box, s));
    setHidden(O.auto, !shown);
    if (shown) {
      var oc = s.auto && s.auto.overhaul;
      setText(O.autoSt, (oc && oc.on === true ? 'On' : 'Off') + ' \u00b7 ' + (oc && oc.mode === 'time' ? 'Seconds' : oc && oc.mode === 'gain' ? 'Gain \u00d7' : 'Pace'));
    }
    setCls(O.btn, 'is-disabled', !can);
    setCls(O.btn, 'primary', false);
    setAttr(O.btn, 'aria-disabled', can ? 'false' : 'true');
    setText(O.btnT, can ? 'Overhaul  +' + fmt(gain) + (gain.eq(1) ? ' Blueprint' : ' Blueprints') : 'Overhaul');
    setCls(O.btn, 'afford', can);
    var note = 'Resets Ticks, gears, globals, Cogs' + ((M.keepWorkshop || M.keepWorkshopAw) ? '' : ' and the Workshop') + '. Your body stays.';
    setText(O.note, note);
  }

  /* ---- canvas frame ---- */
  function startLoop() {
    var H = P.hub;
    if (!H || H.raf || !P.shown || P.view !== 'hub' || !P.visible) return;
    H.raf = requestAnimationFrame(frame);
  }
  function stopLoop() {
    var H = P.hub;
    if (H && H.raf) { cancelAnimationFrame(H.raf); H.raf = 0; }
  }
  function frame(now) {
    var H = P.hub;
    H.raf = 0;
    if (!P.shown || P.view !== 'hub' || !P.visible) return;
    var s = I.S;
    var covered = !!(I.fx && I.fx.cinematicOpaque && I.fx.cinematicOpaque());   // hidden under the cinematic
    if (covered) H.needDraw = true;                                             // redraw as soon as it fades
    if (s && !covered && !(typeof document !== 'undefined' && document.hidden)) {
      var rm = reduced(s);
      if (!H.t0) H.t0 = now;
      if (rm) {
        if (H.needDraw || H.rmKey !== s.built) { H.rmKey = s.built; drawHub(s, null); H.needDraw = false; }
      } else if (now - H.lastT >= 30 || H.needDraw) {
        H.lastT = now; H.needDraw = false;
        drawHub(s, (now - H.t0) / 1000);
      }
    }
    H.raf = requestAnimationFrame(frame);
  }

  function drawHub(s, t) {
    var H = P.hub, L = H.layout, c = H.ctx;
    if (!L || !c) return;
    var W = L.W, dpr = H.dpr, fh = L.fh, top = L.top, cx = L.cx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, W, L.H);
    var an = t != null, T = an ? t : 0;

    /* spotlight behind the figure */
    var g = c.createRadialGradient(cx, top + fh * 0.4, 0, cx, top + fh * 0.4, fh * 0.66);
    g.addColorStop(0, 'rgba(168,110,40,0.30)'); g.addColorStop(0.55, 'rgba(110,68,22,0.12)'); g.addColorStop(1, 'rgba(110,68,22,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, L.H);

    /* engraved clock ring behind the chest: slow, almost still */
    var rc = [cx, top + fh * 0.4], rr = fh * 0.36, k, a;
    c.save();
    c.translate(rc[0], rc[1]);
    c.rotate(an ? T * 0.012 : 0);
    c.strokeStyle = 'rgba(217,164,65,0.16)'; c.lineWidth = 1;
    c.beginPath(); c.arc(0, 0, rr, 0, 6.2832); c.stroke();
    c.beginPath(); c.arc(0, 0, rr * 0.9, 0, 6.2832); c.strokeStyle = 'rgba(217,164,65,0.09)'; c.stroke();
    c.strokeStyle = 'rgba(217,164,65,0.2)';
    c.beginPath();
    for (k = 0; k < 60; k++) {
      a = k / 60 * 6.2832;
      var r0 = k % 5 === 0 ? rr * 0.9 : rr * 0.95;
      c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    c.stroke();
    c.restore();

    /* the figure, breathing about its feet */
    var next = s.built < PARTS.length ? PARTS[s.built].id : null;
    var br = an ? Math.sin(T * 1.15) : 0;
    c.save();
    c.translate(cx, top + fh); c.scale(1 + br * 0.0016, 1 + br * 0.0042); c.translate(-cx, -(top + fh));
    if (I.fx && I.fx.drawAutomaton) {
      try {
        var o = { built: s.built, highlight: next };
        if (an) o.t = T;
        I.fx.drawAutomaton(c, cx, top, fh, o);
      } catch (e) { errOnce('figure', e); fallbackFigure(c, cx, top, fh, s.built, T); }
    } else fallbackFigure(c, cx, top, fh, s.built, T);
    c.restore();

    /* resource glow on every built part */
    c.globalCompositeOperation = 'lighter';
    PARTS.forEach(function (p, i) {
      if (i >= s.built) return;
      var spots = GLOW[p.id], rgb = rgbOf(p), pul = an ? 0.55 + 0.45 * Math.sin(T * 1.6 + i * 1.3) : 0.7, j;
      for (j = 0; j < spots.length; j++) {
        var sx = cx + spots[j][0] * fh, sy = top + spots[j][1] * fh + (an ? br * 0.4 : 0), rad = spots[j][2] * fh;
        var gg = c.createRadialGradient(sx, sy, 0, sx, sy, rad);
        gg.addColorStop(0, 'rgba(' + rgb + ',' + (0.34 * pul).toFixed(3) + ')'); gg.addColorStop(0.45, 'rgba(' + rgb + ',' + (0.14 * pul).toFixed(3) + ')'); gg.addColorStop(1, 'rgba(' + rgb + ',0)');
        c.fillStyle = gg; c.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
      }
    });
    c.globalCompositeOperation = 'source-over';

    /* leader lines */
    PARTS.forEach(function (p, i) {
      var ld = leaderOf(L, p.id);
      if (!ld) return;
      var tx = ld[4], ty = ld[5];
      var kind = i < s.built ? 'built' : (i === s.built ? 'next' : 'lock');
      var rgb = rgbOf(p);
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(ld[0], ld[1]); c.lineTo(ld[2], ld[3]); c.lineTo(tx, ty);
      c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = kind === 'next' ? 3.6 : 3; c.setLineDash([]); c.stroke();
      c.beginPath(); c.moveTo(ld[0], ld[1]); c.lineTo(ld[2], ld[3]); c.lineTo(tx, ty);
      if (kind === 'built') { c.strokeStyle = 'rgba(' + rgb + ',0.85)'; c.lineWidth = 1.1; }
      else if (kind === 'next') { c.strokeStyle = 'rgba(244,210,122,' + (an ? 0.62 + 0.33 * Math.sin(T * 3.2) : 0.85) + ')'; c.lineWidth = 1.6; }
      else { c.strokeStyle = 'rgba(160,140,100,0.38)'; c.lineWidth = 1; c.setLineDash([3, 3]); }
      c.stroke(); c.setLineDash([]);
      if (kind === 'next') {   /* the part waiting to be built: a slow beacon on the figure */
        var bp = an ? (T * 0.7) % 1 : 0.35;
        c.beginPath(); c.arc(tx, ty, 4 + bp * 14, 0, 6.2832);
        c.strokeStyle = 'rgba(244,210,122,' + (0.55 * (1 - bp)).toFixed(3) + ')'; c.lineWidth = 1.4; c.stroke();
      }
      c.beginPath(); c.arc(tx, ty, kind === 'next' ? 3.6 : 2.6, 0, 6.2832);
      c.fillStyle = kind === 'built' ? 'rgb(' + rgb + ')' : (kind === 'next' ? '#f4d27a' : 'rgba(160,140,100,0.7)');
      c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.75)'; c.lineWidth = 1; c.stroke();
      if (kind === 'built') {
        c.globalCompositeOperation = 'lighter';
        var hg = c.createRadialGradient(tx, ty, 0, tx, ty, 9);
        hg.addColorStop(0, 'rgba(' + rgb + ',0.55)'); hg.addColorStop(1, 'rgba(' + rgb + ',0)');
        c.fillStyle = hg; c.fillRect(tx - 9, ty - 9, 18, 18);
        c.globalCompositeOperation = 'source-over';
      }
    });
  }

  function updateSkip(s) {
    setHidden(P.hub.skip, !(I.tower && I.tower.open(s)));
    setAttr(P.hub.skipBtn, 'aria-pressed', s.settings.skipBuilds ? 'true' : 'false');
  }
  function updateHub(s) {
    var H = P.hub;
    layoutHub(s, false);
    updateOverhaul(s);
    updateChips(s);
    layoutHub(s, false);
    H.needDraw = true;
    startLoop();
  }

  /* ====================================================================
     PART SCREEN
     ==================================================================== */
  function openPart(id) {
    var s = I.S;
    if (!P.mounted || partIdx[id] === undefined || !s || partIdx[id] >= s.built) return;
    P.hubScroll = P.host.scrollTop;
    P.view = 'part'; P.part = id;
    stopLoop();
    setView(id);
    var dom = partDomFor(id);
    P.partWrap.textContent = '';
    P.partWrap.appendChild(dom.root);
    P.hub.root.hidden = true;
    P.partWrap.hidden = false;
    P.host.scrollTop = 0;
    dom.root.classList.remove('am-in'); void dom.root.offsetWidth; dom.root.classList.add('am-in');
    mountPartView(dom, id);
    ui.panels.automaton.update(s);
    partNavOn();
  }
  /* Back (button or swipe) from a part screen goes up to the Automaton hub */
  function partNavOn() { if (!P.navE && ui.navPush && P.shown !== false) P.navE = ui.navPush('part', function () { P.navE = null; closePart(); }); }
  function partNavOff() { if (P.navE && ui.navDrop) { var e = P.navE; P.navE = null; ui.navDrop(e); } }
  function closePart() {
    if (P.view === 'hub') return;
    partNavOff();
    P.view = 'hub'; P.part = null;
    setView('main');
    P.partWrap.hidden = true;
    P.hub.root.hidden = false;
    P.hub.lastKey = '';
    P.host.scrollTop = P.hubScroll || 0;
    P.hub.root.classList.remove('am-in'); void P.hub.root.offsetWidth; P.hub.root.classList.add('am-in');
    if (I.S) ui.panels.automaton.update(I.S);
    startLoop();
  }

  function mountPartView(dom, id) {
    var pv = ui.partViews && ui.partViews[id];
    if (!pv) { dom.pvHost.hidden = true; return; }
    dom.pvHost.hidden = false;
    if (!dom.pvMounted) {
      dom.pvMounted = true;
      try { pv.mount(dom.pvHost); } catch (e) { errOnce('partView.mount:' + id, e); }
    }
  }

  function partDomFor(id) {
    if (P.partDom[id]) return P.partDom[id];
    var p = partOf(id), d = { id: id, rows: [] };
    var root = el('div', 'am-part');
    root.setAttribute('data-part', id);
    root.style.setProperty('--rc', colOf(p));
    root.style.setProperty('--rg', rgbOf(p));

    /* back row */
    var back = el('button', 'am-back');
    back.type = 'button';
    back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Automaton</span>';
    back.addEventListener('click', function () { haptic('tap'); emitUi('tap'); closePart(); });
    root.appendChild(back);

    /* header card */
    var hd = el('div', 'card am-ph');
    hd.innerHTML =
      '<div class="am-ph-top"><canvas class="am-ph-fig" aria-hidden="true"></canvas><div class="am-ph-main"><div class="am-ph-kick"></div><h2 class="am-ph-name"></h2></div></div>' +
      '<p class="am-ph-blurb"></p>' +
      '<div class="am-ph-res"><span class="am-ph-ico">' + (p.res ? icon(p.res) : '') + '</span><div class="am-ph-amtw"><b class="num am-ph-amt">0</b><em class="am-ph-rn"></em></div><span class="am-ph-rate num"></span></div>';
    d.head = hd;
    d.kick = hd.querySelector('.am-ph-kick'); d.name = hd.querySelector('.am-ph-name'); d.blurb = hd.querySelector('.am-ph-blurb');
    d.amt = hd.querySelector('.am-ph-amt'); d.rn = hd.querySelector('.am-ph-rn'); d.rate = hd.querySelector('.am-ph-rate');
    d.fig = hd.querySelector('.am-ph-fig'); d.resBox = hd.querySelector('.am-ph-res');
    setText(d.kick, 'Part ' + (partIdx[id] + 1) + ' of ' + PARTS.length);
    setText(d.name, p.name);
    setText(d.blurb, p.blurb || '');
    if (p.res) setText(d.rn, p.resName || cap1(p.res)); else { d.resBox.classList.add('am-ph-nores'); }
    root.appendChild(hd);

    /* train */
    var defs = TRAINS[id];
    if (defs) {
      var tr = el('div', 'card am-train');
      var th = el('div', 'am-train-head');
      th.innerHTML = '<span class="card-title am-train-title">' + esc(p.name) + ' train</span>';
      if (ui.buyModeToggle) { var bm = ui.buyModeToggle(); bm.classList.add('am-bm'); th.appendChild(bm); }
      tr.appendChild(th);
      var cap = el('p', 'am-train-cap dim small', 'Each gear is bought with Blueprints. It turns the one before it and pays ' + (p.resName || 'its resource') + ' from the first.');
      tr.appendChild(cap);
      /* with the Moth: whether it buys this train's gears (the same switch as in the Workshop) */
      var feed = el('button', 'am-feed');
      feed.type = 'button'; feed.hidden = true;
      feed.setAttribute('role', 'switch');
      feed.innerHTML = '<span class="am-feed-t">The Moth buys this train\'s gears</span><span class="toggle am-feed-tog" aria-hidden="true"></span>';
      feed.addEventListener('click', function () {
        var st = I.S; if (!st || !I.layers || !I.layers.mothFeeds) return;
        var patch = {}; patch[id] = !I.layers.mothFeeds(st, id);
        try { I.act(st, { k: 'setAuto', key: 'trains', patch: { feed: patch } }); } catch (e) { errOnce('feed', e); }
        haptic('tap'); emitUi('tap');
        ui.panels.automaton.update(st);
      });
      tr.appendChild(feed);
      d.feed = feed; d.feedTog = feed.querySelector('.am-feed-tog'); d.feedId = id;
      var list = el('div', 'am-gears');
      defs.forEach(function (def, i) { var row = buildGearRow(id, i, defs, p); d.rows.push(row); list.appendChild(row.root); });
      tr.appendChild(list);
      d.train = tr;
      root.appendChild(tr);
    }

    /* part-specific view */
    d.pvHost = el('div', 'am-pv');
    d.pvMounted = false;
    root.appendChild(d.pvHost);
    d.root = root;
    P.partDom[id] = d;
    return d;
  }

  function buildGearRow(id, i, defs, p) {
    var def = defs[i];
    var row = el('div', 'am-gr');
    row.innerHTML =
      '<div class="am-gr-live">' +
        '<div class="am-gr-head"><span class="am-gr-name"></span><span class="am-gr-lv num"></span></div>' +
        '<div class="am-gr-stats"><span><i>Multiplier</i><b class="num am-s-mult"></b></span><span><i>Speed</i><b class="num am-s-speed"></b></span><span><i>Teeth</i><b class="num am-s-teeth"></b></span></div>' +
      '</div>' +
      '<div class="am-gr-tease"><span class="am-gr-lock">' + icon('lock') + '</span><div class="am-gr-tt"><b></b><span></span><div class="am-gr-bar"><i></i></div></div><span class="am-gr-tlv num"></span></div>';
    var r = { root: row, def: def, i: i, id: id };
    r.live = row.querySelector('.am-gr-live'); r.tease = row.querySelector('.am-gr-tease');
    r.name = row.querySelector('.am-gr-name'); r.lv = row.querySelector('.am-gr-lv');
    r.mult = row.querySelector('.am-s-mult'); r.speed = row.querySelector('.am-s-speed'); r.teeth = row.querySelector('.am-s-teeth');
    r.tt = row.querySelector('.am-gr-tt b'); r.ts = row.querySelector('.am-gr-tt span'); r.bar = row.querySelector('.am-gr-bar i'); r.tlv = row.querySelector('.am-gr-tlv');
    setText(r.name, def.name);
    setText(r.tt, def.name);
    var prev = i > 0 ? defs[i - 1].name : '';
    r.buy = ui.buyButton ? ui.buyButton({
      action: function () { return { k: 'gear', t: id, i: i }; },
      title: function (s) { return s.trains[id][i].lvl > 0 ? 'Level up' : 'Install'; },
      desc: function () { return i === 0 ? 'Pays ' + (p.resName || 'resource') + ' every turn' : 'Each turn feeds teeth to the ' + prev; },
      showPct: true, res: true
    }) : el('div');
    r.live.appendChild(r.buy);
    return r;
  }

  function updateGearRow(s, r) {
    var id = r.id, i = r.i, g = s.trains[id][i], sim = I.sim;
    var open = g.lvl > 0 || sim.unlocked(s, id, i);
    setCls(r.root, 'is-tease', !open);
    setHidden(r.live, !open);
    setHidden(r.tease, open);
    if (open) {
      setText(r.lv, g.lvl > 0 ? 'Lv ' + g.lvl : 'Not installed');
      setCls(r.lv, 'is-zero', g.lvl <= 0);
      setText(r.mult, g.lvl > 0 ? '×' + fmt(sim.gearMult(s, id, i)) : '–');
      setText(r.speed, g.lvl > 0 ? fmt(sim.speed(s, id, i)) + ' rev/s' : '–');
      setText(r.teeth, g.lvl > 0 && !g.teeth.isZero() ? '+' + fmt(g.teeth) : '–');
      r.buy.update(s);
    } else {
      var prev = s.trains[id][i - 1], need = BAL.TRAIN_UNLOCK_LVL, def = r.def;
      var first = i > 0 && (i === 1 || s.trains[id][i - 2].lvl > 0 || sim.unlocked(s, id, i - 1));
      setText(r.ts, 'Opens when the ' + TRAINS[id][i - 1].name + ' reaches level ' + need);
      setText(r.tlv, 'Lv ' + prev.lvl + ' / ' + need);
      var f = clamp(prev.lvl / need, 0, 1);
      if (r.bar._f !== f) { r.bar._f = f; r.bar.style.transform = 'scaleX(' + f + ')'; }
      setCls(r.root, 'is-far', !first);
      void def;
    }
  }

  function drawPartFigure(d, s) {
    var c = d.fig;
    var key = s.built + '|' + d.id;
    if (d._fk === key) return;
    d._fk = key;
    var W = 52, H = 78, dpr = Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = W + 'px'; c.style.height = H + 'px';
    var g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (I.fx && I.fx.drawAutomaton) {
      try { I.fx.drawAutomaton(g, W / 2, 2, H - 4, { built: s.built, highlight: d.id, floor: false, dim: 0.85 }); } catch (e) { errOnce('headfig', e); }
    } else fallbackFigure(g, W / 2, 2, H - 4, s.built, 0);
  }

  function updatePart(s) {
    var id = P.part, d = P.partDom[id], p = partOf(id);
    if (!d) return;
    if (partIdx[id] >= s.built) { closePart(); return; }        /* an Awaken took the part away */
    drawPartFigure(d, s);
    if (p.res) {
      setText(d.amt, fmt(s.res[p.res]));
      var rate = null;
      try { rate = s.trains[id] ? I.sim.rate(s, id) : null; } catch (e) { rate = null; }
      setText(d.rate, rate ? '+' + fmt(rate) + ' / s' : '');
      setCls(d.rate, 'is-still', !rate || rate.isZero());
    } else {
      var n = I.body && I.body.vertebrae ? I.body.vertebrae(s) : 0;
      setText(d.amt, n + ' / ' + (BAL.VERTEBRAE ? BAL.VERTEBRAE.length : 0));
      setText(d.rn, 'Vertebrae');
      setText(d.rate, 'Blueprints earned: ' + fmt(s.tot.blueprintsAw || I.BN.ZERO));
    }
    if (d.feed) {
      var mothOn = !!(mods(s).autoTrains) && !!(I.layers && I.layers.mothFeeds);
      setHidden(d.feed, !mothOn);
      if (mothOn) { var fed = I.layers.mothFeeds(s, d.feedId); setCls(d.feedTog, 'is-on', fed); setAttr(d.feed, 'aria-pressed', fed ? 'true' : 'false'); }
    }
    for (var i = 0; i < d.rows.length; i++) updateGearRow(s, d.rows[i]);
    var pv = ui.partViews && ui.partViews[id];
    if (pv) {
      if (!d.pvMounted) mountPartView(d, id);
      try { if (pv.update) pv.update(s); } catch (e1) { errOnce('partView.update:' + id, e1); }
    }
  }

  /* ====================================================================
     THE PANEL
     ==================================================================== */
  var panel = ui.panels.automaton = {
    mount: function (el0) {
      P.host = el0;
      var root = el('div', 'am');
      P.root = root;
      root.appendChild(buildHub());
      P.partWrap = el('div', 'am-partwrap');
      P.partWrap.hidden = true;
      root.appendChild(P.partWrap);
      el0.appendChild(root);
      P.mounted = true;
    },
    update: function (s) {
      if (!P.mounted) return;
      s = s || I.S;
      if (!s) return;
      try {
        if (P.view === 'hub') { updateSkip(s); updateHub(s); } else updatePart(s);
      } catch (e) { errOnce('update', e); }
    },
    onShow: function () {
      P.shown = true;
      if (P.view === 'part' && P.part) { setView(P.part); partNavOn(); }
      if (P.mounted && P.view === 'hub') { P.hub.lastKey = ''; startLoop(); }
    },
    onHide: function () {
      P.shown = false;
      partNavOff();                      // the part screen stays as it was, but Back now belongs to the tab
      stopLoop();
      setView('main');
    },
    go: function (sub) {
      if (!P.mounted) return;
      var s = I.S;
      if (sub && partIdx[sub] !== undefined && s && partIdx[sub] < s.built) { if (P.view === 'part') closePart(); openPart(sub); }
      else if (P.view === 'part') closePart();
    }
  };
  ui.automaton = {
    open: function (id) { panel.go(id); },
    hub: function () { panel.go('hub'); },
    /* the current hub geometry (stage px): callout rects and leader polylines [x0,y0, x1,y1, x2,y2], for tests */
    geometry: function () {
      var L = P.hub && P.hub.layout, out = { rects: {}, leaders: {} };
      if (!L) return null;
      Object.keys(L.rects).forEach(function (k) { var r = L.rects[k]; out.rects[k] = { x: r.x, y: r.y, w: r.w, h: r.h, side: r.side }; });
      PARTS.forEach(function (p) { out.leaders[p.id] = leaderOf(L, p.id); });
      out.fh = L.fh; out.cx = L.cx; out.top = L.top; out.W = L.W; out.H = L.H; out.anchors = L.anchors;
      return out;
    }
  };

  /* ====================================================================
     PART VIEW: HEART (the four Chambers)
     ==================================================================== */
  var KICK = ['Right Atrium', 'Left Atrium', 'Right Ventricle', 'Left Ventricle'];
  ui.partViews.heart = {
    mount: function (host) {
      var card = el('div', 'card am-hv');
      card.innerHTML = '<div class="am-hv-head"><span class="card-title">Chambers</span><span class="dim small">Pulse buys lasting multipliers</span></div>' +
        '<div class="am-hv-grid"><svg class="am-hv-bg" viewBox="0 0 100 92" preserveAspectRatio="none" aria-hidden="true">' +
        '<path class="am-hv-aura" d="M50 88C16 62 3 44 3 27 3 14 13 5 26 5c10 0 18 5 24 15C56 10 64 5 74 5c13 0 23 9 23 22 0 17-13 35-47 61z"/>' +
        '<path class="am-hv-line" d="M50 88C16 62 3 44 3 27 3 14 13 5 26 5c10 0 18 5 24 15C56 10 64 5 74 5c13 0 23 9 23 22 0 17-13 35-47 61z"/></svg></div>';
      var grid = card.querySelector('.am-hv-grid');
      var cells = [];
      (BAL.CHAMBERS || []).forEach(function (def, i) {
        var b = el('button', 'am-ch is-poor');
        b.type = 'button';
        b.setAttribute('data-i', i);
        b.innerHTML =
          '<span class="am-ch-kick">' + esc(KICK[i] || 'Chamber') + '</span>' +
          '<span class="am-ch-top"><span class="am-ch-name">' + esc(def.name.replace(/^Chamber of /, '')) + '</span><span class="am-ch-lv num">Lv 0</span></span>' +
          '<span class="am-ch-eff">' + esc(def.desc) + '</span>' +
          '<span class="am-ch-now num"></span>' +
          '<span class="am-ch-pct num"><b></b><em></em></span>' +
          '<span class="am-ch-cost"><span class="am-ch-ico res-pulse">' + icon('pulse') + '</span><b class="num"></b></span>';
        var cell = { b: b, lv: b.querySelector('.am-ch-lv'), now: b.querySelector('.am-ch-now'), pct: b.querySelector('.am-ch-pct'),
          pctB: b.querySelector('.am-ch-pct b'), pctU: b.querySelector('.am-ch-pct em'), cost: b.querySelector('.am-ch-cost b'), costBox: b.querySelector('.am-ch-cost'), st: '', i: i, def: def };
        pressable(b, function (rep) {
          var s = I.S, ok = false;
          try { ok = !!I.act(s, { k: 'chamber', i: i }); } catch (e) { errOnce('chamber', e); }
          if (ok) {
            if (!rep) haptic('buy');
            b.classList.remove('is-bought'); void b.offsetWidth; b.classList.add('is-bought');
            ui.panels.automaton.update(s);
          } else deny(b);
          return ok;
        });
        grid.appendChild(b);
        cells.push(cell);
      });
      var hub = el('span', 'am-hv-core');
      hub.innerHTML = icon('pulse');
      grid.appendChild(hub);
      host.appendChild(card);
      this.cells = cells; this.card = card; this.core = hub;
    },
    update: function (s) {
      if (!this.cells) return;
      var rate = null;
      for (var k = 0; k < this.cells.length; k++) {
        var c = this.cells[k], i = c.i, lvl = s.chambers[i] || 0, a = { k: 'chamber', i: i }, info, cost, can = false, state;
        info = I.info(s, a);
        cost = I.costOf(s, a);
        if (!info.locked) can = !!I.can(s, a);
        state = info.locked ? 'locked' : (can ? 'afford' : 'poor');
        if (c.st !== state) {
          c.st = state;
          c.b.classList.toggle('is-afford', state === 'afford');
          c.b.classList.toggle('is-poor', state === 'poor');
          c.b.classList.toggle('is-locked', state === 'locked');
          c.b.setAttribute('aria-disabled', state === 'afford' ? 'false' : 'true');
        }
        setText(c.lv, 'Lv ' + lvl);
        setCls(c.lv, 'is-zero', lvl === 0);
        var eff = 1;
        try { eff = c.def.eff[0][1](lvl, s); } catch (e) { eff = 1; }
        var effKey = c.def.eff[0][0];
        var nxt = 1;
        try { nxt = c.def.eff[0][1](lvl + 1, s); } catch (e0) { nxt = 1; }
        setText(c.now, (lvl > 0 ? 'Now ×' + fmt(eff) : 'Not yet awakened') + (state !== 'locked' ? ' · next ×' + fmt(nxt) : ''));
        setText(c.cost, info.locked ? info.locked : (cost ? fmt(cost.amt) : ''));
        setCls(c.costBox, 'is-text', !!info.locked);
        var p = 0, pu = 'Ticks/s';
        if (state !== 'locked') {
          try {
            if (I.econ.effect) { var ef = I.econ.effect(s, a); p = ef.pct; pu = ef.unit; }
            else p = I.econ.pct(s, a);
          } catch (e1) { p = 0; }
        }
        void effKey;
        if (state !== 'locked') { setText(c.pctB, I.fmtPct(p || 0)); setText(c.pctU, pu); }
        else { setText(c.pctB, ''); setText(c.pctU, ''); }
        setCls(c.pct, 'is-zero', !(p > 0));
      }
      void rate;
      setCls(this.card, 'is-beat', true);
    }
  };

  /* ====================================================================
     PART VIEW: LUNGS (Steam tank, time warp)
     ==================================================================== */
  var G_R = 76, G_C = 100;
  function gArc() {
    var a0 = 135 * Math.PI / 180, a1 = 405 * Math.PI / 180;
    var x0 = G_C + G_R * Math.cos(a0), y0 = G_C + G_R * Math.sin(a0), x1 = G_C + G_R * Math.cos(a1), y1 = G_C + G_R * Math.sin(a1);
    return 'M' + x0.toFixed(2) + ' ' + y0.toFixed(2) + 'A' + G_R + ' ' + G_R + ' 0 1 1 ' + x1.toFixed(2) + ' ' + y1.toFixed(2);
  }
  function gTicks() {
    var out = '', k, a, major, r0, r1;
    for (k = 0; k <= 20; k++) {
      a = (135 + 270 * k / 20) * Math.PI / 180;
      major = k % 5 === 0;
      r0 = G_R - (major ? 17 : 11); r1 = G_R - 5;
      out += '<line x1="' + (G_C + r0 * Math.cos(a)).toFixed(2) + '" y1="' + (G_C + r0 * Math.sin(a)).toFixed(2) + '" x2="' + (G_C + r1 * Math.cos(a)).toFixed(2) + '" y2="' + (G_C + r1 * Math.sin(a)).toFixed(2) + '" class="' + (major ? 'mj' : 'mn') + '"/>';
    }
    return out;
  }
  ui.partViews.lungs = {
    mount: function (host) {
      var self = this;
      var tank = el('div', 'card am-lv');
      tank.innerHTML =
        '<div class="am-lv-title"><span class="card-title">Steam tank</span><span class="am-lv-fill num"></span></div>' +
        '<div class="am-gauge"><svg viewBox="0 0 200 196" aria-hidden="true">' +
          '<defs><linearGradient id="amg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#3fb8a6"/><stop offset="0.6" stop-color="#9fe6da"/><stop offset="1" stop-color="#eaffff"/></linearGradient>' +
          '<radialGradient id="amh" cx="0.35" cy="0.3" r="0.9"><stop offset="0" stop-color="#fff1c4"/><stop offset="0.45" stop-color="#d9a441"/><stop offset="1" stop-color="#6e4612"/></radialGradient></defs>' +
          '<circle cx="100" cy="100" r="92" class="g-bezel"/><circle cx="100" cy="100" r="86" class="g-face"/>' +
          '<path d="' + gArc() + '" pathLength="100" class="g-track"/>' +
          '<path d="' + gArc() + '" pathLength="100" class="g-fill" stroke-dasharray="100" stroke-dashoffset="100"/>' +
          '<g class="g-ticks">' + gTicks() + '</g>' +
          '<text x="45" y="168" class="g-lbl">E</text><text x="155" y="168" class="g-lbl">F</text>' +
          '<g class="g-needle"><path d="M92 97.4L158 100L92 102.6Z"/></g><circle cx="100" cy="100" r="7" fill="url(#amh)" class="g-hub"/>' +
        '</svg>' +
        '<div class="am-g-read"><b class="num am-g-amt">0</b><span class="num am-g-of"></span></div>' +
        '<i class="am-wisp w1"></i><i class="am-wisp w2"></i><i class="am-wisp w3"></i></div>' +
        '<div class="am-lv-stats"><div><i>Capacity</i><b class="num am-s-cap"></b></div><div><i>Breathes</i><b class="num am-s-rate"></b></div><div><i>Away time</i><b class="num am-s-off"></b></div></div>';
      var warp = el('div', 'card am-wv');
      warp.innerHTML =
        '<button type="button" class="am-bt" aria-pressed="false"><span class="am-bt-lab"><b>Time Warp</b><em class="am-bt-sub"></em></span><span class="toggle am-bt-sw" aria-hidden="true"></span></button>' +
        '<div class="am-wv-slide"><div class="am-wv-row"><label for="am-warp-r">Speed</label><b class="num am-wv-x">×2</b></div>' +
        '<input id="am-warp-r" class="slider am-wv-slider" type="range" min="' + BAL.WARP_MIN + '" max="' + BAL.WARP_MAX + '" step="1" value="2" aria-label="Time warp speed">' +
        '<div class="am-wv-scale num"></div></div>' +
        '<div class="am-wv-stats"><div><i>Burns</i><b class="num am-w-drain"></b></div><div><i class="am-w-lasti">Lasts</i><b class="num am-w-last"></b></div><div><i>Steam</i><b class="num am-w-have"></b></div></div>' +
        '<div class="am-wv-next"><p class="am-wv-next-t small"></p><div class="progress"><i></i></div></div>' +
        '<button type="button" class="am-bt am-gov" aria-pressed="false" hidden><span class="am-bt-lab"><b>Governor</b><em class="am-gov-sub"></em></span><span class="toggle am-gov-sw" aria-hidden="true"></span></button>' +
        '<p class="am-wv-note dim small"></p>';
      var scale = warp.querySelector('.am-wv-scale'), n;
      for (n = BAL.WARP_MIN; n <= BAL.WARP_MAX; n++) { var sp = el('span', '', n % 2 === 0 ? String(n) : ''); scale.appendChild(sp); }
      host.appendChild(tank);
      host.appendChild(warp);
      self.tank = tank; self.warp = warp;
      self.fillTxt = tank.querySelector('.am-lv-fill'); self.arc = tank.querySelector('.g-fill'); self.needle = tank.querySelector('.g-needle');
      self.amt = tank.querySelector('.am-g-amt'); self.of = tank.querySelector('.am-g-of'); self.gauge = tank.querySelector('.am-gauge');
      self.sCap = tank.querySelector('.am-s-cap'); self.sRate = tank.querySelector('.am-s-rate'); self.sOff = tank.querySelector('.am-s-off');
      self.bt = warp.querySelector('.am-bt'); self.btSub = warp.querySelector('.am-bt-sub'); self.sw = warp.querySelector('.am-bt-sw');
      self.slider = warp.querySelector('.am-wv-slider'); self.wx = warp.querySelector('.am-wv-x'); self.note = warp.querySelector('.am-wv-note');
      self.drain = warp.querySelector('.am-w-drain'); self.last = warp.querySelector('.am-w-last'); self.lastI = warp.querySelector('.am-w-lasti'); self.have = warp.querySelector('.am-w-have');
      self.nextT = warp.querySelector('.am-wv-next-t'); self.nextBar = warp.querySelector('.am-wv-next .progress > i'); self.nextBox = warp.querySelector('.am-wv-next');
      self.gov = warp.querySelector('.am-gov'); self.govSub = warp.querySelector('.am-gov-sub'); self.govSw = warp.querySelector('.am-gov-sw');
      self.dragging = false;
      self.shown = 0;
      /* why a warp change was refused: the Governor's own sentence if it holds warp, else what keeps warp from starting */
      function refusal(s, a) {
        var info = null;
        try { info = I.info ? I.info(s, a) : null; } catch (e) { info = null; }
        return (info && info.locked) || (I.body && I.body.warpLocked ? I.body.warpLocked(s) : null);
      }
      self.bt.addEventListener('click', function () {
        var s = I.S, on = !s.warp.on;
        var ok = I.act(s, { k: 'warp', on: on });
        if (ok) { haptic(on ? 'big' : 'tap'); emitUi('tap'); ui.panels.automaton.update(s); }
        else {
          deny(self.bt);
          var why = refusal(s, { k: 'warp', on: on });
          if (why) toast(why, 'warn');
        }
      });
      self.gov.addEventListener('click', function () {
        var s = I.S, g = I.body.governor(s);
        if (!g.granted) {
          deny(self.gov);
          toast(mods(s).noAuto ? 'No automation in this challenge.' : 'The Governor needs ' + fmt(pow10(BAL.REACH_AT[2]).sub(1).max(1)) + ' Reach.', 'warn');
          return;
        }
        if (I.act(s, { k: 'setAuto', key: 'warp' })) { haptic('tap'); emitUi('tap'); ui.panels.automaton.update(s); }
      });
      self.slider.addEventListener('pointerdown', function () { self.dragging = true; });
      var endDrag = function () { self.dragging = false; };
      self.slider.addEventListener('pointerup', endDrag);
      self.slider.addEventListener('pointercancel', endDrag);
      self.slider.addEventListener('change', endDrag);
      self.slider.addEventListener('blur', endDrag);
      self.slider.addEventListener('input', function () {
        var s = I.S, v = +self.slider.value;
        if (I.act(s, { k: 'warp', factor: v })) { haptic('tap'); self.update(s); }
        else {
          /* the Governor never lets warp sit under what the Lungs sustain: spring back, and say so once per drag */
          self.slider.value = String(s.warp.factor);
          if (!self.told) { self.told = true; var why = refusal(s, { k: 'warp', factor: v }); if (why) toast(why, 'warn'); }
        }
      });
      self.slider.addEventListener('pointerdown', function () { self.told = false; });
    },
    update: function (s) {
      if (!this.tank) return;
      var M = mods(s), cap = I.body.steamCap(s), have = s.res.steam;
      var p = cap.isZero() ? 0 : clamp(have.div(cap).toNumber(), 0, 1);
      if (!(p === p)) p = 0;
      this.shown += (p - this.shown) * 0.5;               /* eased fill, on top of the CSS transition */
      if (Math.abs(this.shown - p) < 0.002) this.shown = p;
      var sp = Math.round(this.shown * 1000) / 1000;
      if (this.arc._p !== sp) {
        this.arc._p = sp;
        this.arc.setAttribute('stroke-dashoffset', String(Math.round((1 - sp) * 1000) / 10));
        this.needle.style.transform = 'rotate(' + (135 + 270 * sp).toFixed(2) + 'deg)';
      }
      setText(this.amt, fmt(have, { int: true }));
      setText(this.of, '/ ' + fmt(cap, { int: true }) + ' Steam');
      setText(this.fillTxt, Math.round(p * 100) + '% full');
      setCls(this.gauge, 'is-full', p >= 0.995);
      setCls(this.gauge, 'is-warp', !!s.warp.on);
      setCls(this.gauge, 'is-steam', p > 0);
      setText(this.sCap, fmt(cap, { int: true }));
      var rate = null;
      try { rate = I.sim.rate(s, 'lungs'); } catch (e) { rate = null; }
      setText(this.sRate, rate ? fmt(rate) + '/s' : '–');
      setText(this.sOff, ((BAL.OFFLINE_HOURS || 0) + (M.offlineHrs || 0)) + ' h');

      var on = !!s.warp.on, f = s.warp.factor;
      var locked = I.body.warpLocked(s);
      setAttr(this.bt, 'aria-pressed', on ? 'true' : 'false');
      setCls(this.sw, 'is-on', on);
      setCls(this.warp, 'is-on', on);
      setCls(this.bt, 'is-locked', !on && !!locked);
      var gv = I.body.governor ? I.body.governor(s) : { granted: false, on: false, active: false, sus: 1, holding: false };
      var held = gv.holding && on && f === gv.sus;
      setCls(this.bt, 'is-held', gv.holding);
      setText(this.btSub, held ? 'Held by the Governor at ×' + f + '. Slide higher to run on the tank.'
        : on ? (gv.holding ? 'Running at ×' + f + ' on the tank. Never off while the Governor holds.' : 'Running at ×' + f + '. Tap to stop.')
        : (locked ? locked : 'Tap to run the mechanism faster'));
      setText(this.wx, '×' + f);
      if (!this.dragging && document.activeElement !== this.slider && +this.slider.value !== f) this.slider.value = String(f);
      var pct = (f - BAL.WARP_MIN) / (BAL.WARP_MAX - BAL.WARP_MIN) * 100;
      this.slider.style.setProperty('--sp', pct + '%');
      var d = I.body.warpDrain(f);
      setText(this.drain, d > 0 ? fmt(d) + ' Steam/s' : 'Nothing');
      var secs = I.body.warpSecs(s);
      setText(this.last, secs === Infinity ? 'Sustained' : (I.fmtTime ? I.fmtTime(secs) : Math.round(secs) + 's'));
      setText(this.lastI, secs === Infinity ? 'Breathing covers it' : (on ? 'Remaining' : 'Would last'));
      setText(this.have, fmt(have, { int: true }));
      var sus = I.body.warpSustain ? I.body.warpSustain(s) : 1;
      var nw = M.noWarp ? 'Time stands still in this Dream.' : 'Each step faster burns ' + (BAL.WARP_DRAIN_GROWTH < 1e6 ? Math.round(BAL.WARP_DRAIN_GROWTH).toLocaleString('en-US') : fmt(BAL.WARP_DRAIN_GROWTH, { int: true })) + ' times the Steam. ' + (sus >= BAL.WARP_MIN ? 'Your Lungs sustain ×' + sus + ' indefinitely' : 'Your Lungs cannot yet sustain any warp') + '; anything faster runs on the tank. They breathe in real time, and keep filling while you are away.';
      setText(this.note, nw);

      /* the next notch the Lungs have not reached, and how far the breathing is from it (log bar) */
      var nx = I.body.warpNext ? I.body.warpNext(s) : null;
      if (M.noWarp) setHidden(this.nextBox, true);
      else {
        setHidden(this.nextBox, false);
        if (nx) setText(this.nextT, '×' + nx.factor + ' sustained at ' + fmt(nx.drain) + ' Steam/s (now ' + (nx.rate.m === 0 ? '0' : fmt(nx.rate)) + ')');
        else setText(this.nextT, '×' + BAL.WARP_MAX + ' is the fastest warp.');
        var nf = Math.round((nx ? nx.frac : 1) * 200) / 200;
        if (this.nextBar._f !== nf) { this.nextBar._f = nf; this.nextBar.style.width = (nf * 100) + '%'; }
      }

      /* the Governor switch: from the Right Arm on */
      var seen = partIdx.rarm !== undefined && partIdx.rarm < s.built;
      setHidden(this.gov, !seen);
      if (seen) {
        var gon = gv.on && gv.granted;
        setAttr(this.gov, 'aria-pressed', gon ? 'true' : 'false');
        setCls(this.govSw, 'is-on', gon);
        setCls(this.gov, 'is-locked', !gv.granted);
        setText(this.govSub, M.noAuto ? 'No automation in this challenge.'
          : !gv.granted ? 'Needs ' + whole(pow10(BAL.REACH_AT[2]).sub(1).max(1)) + ' Reach (Right Arm)'
          : 'Holds warp at what your Lungs sustain (now ' + (gv.sus >= BAL.WARP_MIN ? '×' + gv.sus : 'none') + ').');
      }
    }
  };

  /* ====================================================================
     PART VIEW: LEFT ARM (Grip: auto-buyer speed, bulk buying)
     ==================================================================== */
  ui.partViews.larm = {
    mount: function (host) {
      var card = el('div', 'card am-av');
      card.innerHTML =
        '<div class="am-av-head"><span class="card-title">Auto-buyers</span><span class="dim small">A steadier Grip works them faster</span></div>' +
        '<div class="am-av-big"><div><i>Interval between passes</i><b class="num am-l-iv"></b></div><div class="am-av-x num"></div></div>' +
        '<div class="am-av-ivbar"><div class="progress"><i></i></div><div class="am-av-ivl num"><span>slow</span><span class="am-l-base"></span><span>instant</span></div></div>' +
        '<div class="am-av-list"></div>' +
        '<div class="am-grow"><div class="am-grow-h"><span class="am-grow-t">Cascade teeth</span><b class="am-grow-v num am-l-teeth"></b></div>' +
        '<div class="am-grow-l dim small">Grip bites more teeth from every gear. It keeps growing with Grip: now <span class="num am-l-grip"></span>.</div></div>' +
        '<div class="am-av-bulk"><div class="am-av-bulk-h"><span class="am-av-bulk-t">Bulk buying</span><span class="am-av-bulk-s"></span></div><div class="progress"><i></i></div><div class="am-av-bulk-l dim small num"></div></div>';
      host.appendChild(card);
      this.card = card;
      this.iv = card.querySelector('.am-l-iv'); this.ivx = card.querySelector('.am-av-x'); this.ivBar = card.querySelector('.am-av-ivbar .progress > i');
      this.base = card.querySelector('.am-l-base');
      this.teeth = card.querySelector('.am-l-teeth'); this.gripNow = card.querySelector('.am-l-grip');
      this.list = card.querySelector('.am-av-list');
      this.bulkS = card.querySelector('.am-av-bulk-s'); this.bulkBar = card.querySelector('.am-av-bulk .progress > i'); this.bulkL = card.querySelector('.am-av-bulk-l'); this.bulk = card.querySelector('.am-av-bulk');
      this.items = {};
      var self = this;
      /* gears and Movements are fitted one by one (counts); the rest are still plain on/off flags */
      [['gears', 'Gears'], ['globals', 'Movements'], ['autoTrains', 'Body trains'], ['autoParts', 'Parts'], ['autoChambers', 'Chambers'], ['autoTemper', 'Temper']].forEach(function (a) {
        var it = el('span', 'am-av-it');
        it.innerHTML = '<span class="am-av-dot"></span><b>' + a[1] + '</b><span class="am-av-n num" style="opacity:.75;font-size:11px"></span>';
        it._n = it.querySelector('.am-av-n'); it._label = a[1];
        self.list.appendChild(it);
        self.items[a[0]] = it;
      });
      setText(this.base, 'base ' + fmtSecs(BAL.AUTO_INTERVAL));
      this.thr = derivedThreshold('gripBulk', 'grip');
    },
    update: function (s) {
      if (!this.card) return;
      var M = mods(s), base = BAL.AUTO_INTERVAL, step = BAL.STEP;
      /* the same interval the Mechanism note and the Workshop row show (at autoInt 0 a pass runs every step) */
      var iv = I.layers.autoInterval ? I.layers.autoInterval(s) : Math.max(step, base * (M.autoInt === undefined ? 1 : M.autoInt));
      var instant = !(M.autoInt > 0);
      setText(this.iv, fmtSecs(iv));
      var speedUp = base / iv;
      setText(this.ivx, instant ? 'every step' : '×' + fmt(speedUp) + ' faster');
      var f = clamp(1 - Math.log(iv / step) / Math.log(base / step), 0, 1);
      if (!(f === f)) f = 0;
      var pw = Math.round(f * 1000) / 10 + '%';
      if (this.ivBar._w !== pw) { this.ivBar._w = pw; this.ivBar.style.width = pw; }
      /* counts the auto-buyers that will actually act: fitted (or Vertebra-granted), switched on, not stilled by a challenge */
      var gf = 0, glf = 0, gi, ki, GO = BAL.GLOBAL_ORDER || [];
      for (gi = 0; gi < BAL.GEARS.length; gi++) if (I.layers.autoGearActive(s, gi)) gf++;
      for (ki = 0; ki < GO.length; ki++) if (I.layers.autoGlobalActive(s, GO[ki])) glf++;
      for (var k in this.items) {
        var it = this.items[k];
        if (k === 'gears' || k === 'globals') {
          var fit = k === 'gears' ? gf : glf, of = k === 'gears' ? BAL.GEARS.length : GO.length;
          setCls(it, 'is-on', fit > 0);
          setText(it._n, fit + '/' + of + ' on');
        } else setCls(it, 'is-on', !!M[k]);
      }
      setText(this.teeth, '×' + fmt(derivedValue('gripTeeth', s)));
      setText(this.gripNow, fmt(s.res.grip) + ' Grip');
      var l = s.res.grip.l1p(), thr = this.thr, bulkOn = !!M.autoBulk;
      if (thr == null) { setHidden(this.bulk, true); return; }
      var bp = clamp(l / thr, 0, 1), bw = Math.round(bp * 1000) / 10 + '%';
      if (this.bulkBar._w !== bw) { this.bulkBar._w = bw; this.bulkBar.style.width = bw; }
      setText(this.bulkS, bulkOn ? 'Active' : 'Locked');
      setCls(this.bulkS, 'is-on', bulkOn);
      setText(this.bulkL, bulkOn ? 'Auto-buyers now buy as many levels as they can afford.' : 'At ' + fmt(pow10(thr).sub(1).max(1)) + ' Grip the auto-buyers buy in bulk. Now ' + fmt(s.res.grip) + '.');
    }
  };

  /* ====================================================================
     PART VIEW: RIGHT ARM (Reach milestones)
     ==================================================================== */
  ui.partViews.rarm = {
    mount: function (host) {
      var card = el('div', 'card am-rv');
      card.innerHTML = '<div class="am-rv-head"><span class="card-title">Reach</span><span class="dim small">Reach far enough and it works by itself</span></div><div class="am-rv-list"></div>' +
        '<div class="am-grow"><div class="am-grow-h"><span class="am-grow-t">Blueprints from Reach</span><b class="am-grow-v num am-r-bp"></b></div>' +
        '<div class="am-grow-l dim small">Every Overhaul draws more Blueprints. It keeps growing with Reach: now <span class="num am-r-reach"></span>.</div></div>' +
        '<button type="button" class="btn ghost am-rv-link">Open automation in the Workshop</button>';
      var list = card.querySelector('.am-rv-list');
      var rows = [];
      (BAL.REACH_NAMES || []).forEach(function (nm, k) {
        var r = el('div', 'am-rr');
        r.innerHTML = '<div class="am-rr-top"><span class="am-rr-ico"><span class="am-rr-lock">' + icon('lock') + '</span><span class="am-rr-ok">' + icon('check') + '</span></span>' +
          '<div class="am-rr-t"><b>' + esc(nm) + '</b><span class="am-rr-d num"></span></div><button type="button" class="am-rr-go" aria-label="Open ' + esc(nm) + ' in the Workshop">Set up</button></div>' +
          '<div class="progress"><i></i></div>';
        r._bar = r.querySelector('.progress > i'); r._d = r.querySelector('.am-rr-d'); r._go = r.querySelector('.am-rr-go');
        var gov = k === 2;      /* the Governor lives in the Lungs; the other three are set up in the Workshop */
        if (gov) r._go.setAttribute('aria-label', 'Open the Governor in the Lungs');
        r._go.addEventListener('click', function () { haptic('tap'); if (!ui.go) return; if (gov) ui.go('automaton', 'lungs'); else ui.go('workshop', 'automation'); });
        list.appendChild(r);
        rows.push(r);
      });
      card.querySelector('.am-rv-link').addEventListener('click', function () { haptic('tap'); if (ui.go) ui.go('workshop', 'automation'); });
      host.appendChild(card);
      this.card = card; this.rows = rows;
      this.bp = card.querySelector('.am-r-bp'); this.reachNow = card.querySelector('.am-r-reach');
    },
    update: function (s) {
      if (!this.card) return;
      setText(this.bp, '×' + fmt(derivedValue('reachBlueprints', s)));
      setText(this.reachNow, fmt(s.res.reach) + ' Reach');
      var l = s.res.reach.l1p(), at = BAL.REACH_AT || [];
      for (var k = 0; k < this.rows.length; k++) {
        var r = this.rows[k], thr = at[k], on = l >= thr;
        setCls(r, 'is-on', on);
        var f = clamp(l / thr, 0, 1), w = Math.round(f * 1000) / 10 + '%';
        if (r._bar._w !== w) { r._bar._w = w; r._bar.style.width = w; }
        var need = pow10(thr).sub(1).max(1);
        setText(r._d, on ? 'Online. Reach passed ' + whole(need) + (k === 2 ? '. Holds time warp at what the Lungs sustain.' : '') : 'Needs ' + whole(need) + ' Reach · now ' + fmt(s.res.reach));
        setHidden(r._go, !on);
      }
    }
  };

})(globalThis.IDOL = globalThis.IDOL || {});
