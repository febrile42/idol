/* idol — boot and loops. Lane: shell. Contract §8 "Main".
   Loads the save, shows the "While you were away" card, initialises render / fx / audio / ui (each optional),
   then drives the fixed-step simulation from requestAnimationFrame. Exposes I.boot(). */
(function (I) {
  'use strict';

  var booted = false;
  var errSeen = {};
  var MAX_STEPS = 8;           // fixed steps per frame before the rest is folded into one advance()
  var UI_EVERY = 0.125;        // 8 Hz
  var SAVE_EVERY = 10;         // seconds
  var SAMPLE_EVERY = 5;        // seconds of play between graph points
  var AWAY_AT = 10;            // a frame gap longer than this many seconds counts as being away

  var s = null;                // live state (also I.S)
  var last = 0, lastT = 0, acc = 0, uiAcc = 0, saveAcc = 0, sampleAcc = 0, played = 0;
  var holding = false, keyHold = false, ptrHold = false;
  var hiddenAt = 0;
  var rafId = 0;

  function errOnce(tag, e) {
    if (errSeen[tag]) return;
    errSeen[tag] = 1;
    console.error('[idol/main ' + tag + ']', e);
  }
  function $(id) { return document.getElementById(id); }
  function bal() { return I.BAL || {}; }

  /* ---------- hold input ---------- */
  function setHold(on) {
    on = !!on;
    if (holding === on) return;
    holding = on;
    if (s && I.sim && I.sim.setHold) {
      try { I.sim.setHold(s, on); } catch (e) { errOnce('setHold', e); }
    }
  }
  function syncHold() { setHold(ptrHold || keyHold); }

  function bindInput() {
    var stage = $('stage');
    stage.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { stage.setPointerCapture(e.pointerId); } catch (e1) { /* not capturable */ }
      ptrHold = true;
      syncHold();
    });
    function release() { ptrHold = false; syncHold(); }
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);
    stage.addEventListener('lostpointercapture', release);
    stage.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('blur', function () { ptrHold = false; keyHold = false; syncHold(); });

    /* number keys follow the tab bar, left to right: the Clocktower takes 5 once it is there */
    function tabKeys() {
      return ['mech', 'workshop', 'automaton', 'menagerie'].concat(I.tower && s && I.tower.open(s) ? ['tower'] : [], ['more']);
    }
    function typing(t) {
      return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    }
    function modalOpen() { return document.body.classList.contains('has-modal'); }
    window.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (e.code === 'Space' || e.key === ' ') {
        if (modalOpen()) return;
        e.preventDefault();
        if (!e.repeat) { keyHold = true; syncHold(); }
        return;
      }
      if (e.key >= '1' && e.key <= '6' && !modalOpen()) {
        var to = tabKeys()[+e.key - 1];
        if (to && I.ui && I.ui.go) I.ui.go(to);
      }
    });
    window.addEventListener('keyup', function (e) {
      if (e.code === 'Space' || e.key === ' ') {
        if (!typing(e.target) && !modalOpen()) e.preventDefault();   // stops a focused button firing on key-up
        keyHold = false; syncHold();
      }
    });
  }

  /* ---------- the "While you were away" card ---------- */
  var AWAY_ORDER = ['ticks', 'cogs', 'blueprints', 'sparks', 'pulse', 'steam', 'grip', 'reach', 'miles', 'thought'];
  var AWAY_NAME = { ticks: 'Ticks', cogs: 'Cogs', blueprints: 'Blueprints', sparks: 'Sparks', pulse: 'Pulse', steam: 'Steam', grip: 'Grip', reach: 'Reach', miles: 'Miles', thought: 'Thought' };
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function isZero(x) {
    if (x == null) return true;
    if (typeof x.isZero === 'function') return x.isZero();
    return !Number(x);
  }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

  function showAway(sum) {
    if (!sum || !I.ui || !I.ui.modal) return;
    var ic = I.ui.icon, f = I.fmt;
    var gained = sum.gained || {}, before = sum.before || {};
    /* a short absence (switching apps and back) is told in one passing line; the card is for a real absence */
    if ((sum.away || sum.secs) < (bal().AWAY_CARD_SECS || 300) && !sum.capped && I.emit) {
      var bits = [];
      if (!isZero(gained.ticks)) bits.push('+' + f(gained.ticks) + ' Ticks');
      if (sum.rewinds > 0) bits.push(plural(sum.rewinds, 'Rewind'));
      if (sum.overhauls > 0) bits.push(plural(sum.overhauls, 'Overhaul'));
      if (sum.awakens > 0) bits.push(plural(sum.awakens, 'swing'));
      if (bits.length) I.emit('toast', { msg: 'Away ' + I.fmtTime(sum.secs) + ': ' + bits.join(' · ') });
      return;
    }
    var rows = '', n = 0;
    AWAY_ORDER.forEach(function (k) {
      if (isZero(gained[k])) return;
      var after = s && s.res && s.res[k];
      var vals;
      if (before[k] != null && after != null) {
        vals = '<span class="from num">' + esc(f(before[k])) + '</span><span class="arr">&rarr;</span><span class="to num">' + esc(f(after)) + '</span>' +
               '<span class="plus num">+' + esc(f(gained[k])) + '</span>';
      } else {
        vals = '<span class="plus num">+' + esc(f(gained[k])) + '</span>';
      }
      rows += '<li class="away-row res-' + k + '" style="--n:' + (n++) + '">' + ic(k) + '<span class="away-name">' + AWAY_NAME[k] + '</span><span class="away-vals">' + vals + '</span></li>';
    });
    var events = [];
    if (sum.rewinds > 0) events.push('<b>' + plural(sum.rewinds, 'Rewind') + '</b>');
    if (sum.overhauls > 0) events.push('<b>' + plural(sum.overhauls, 'Overhaul') + '</b>');
    if (sum.awakens > 0) events.push('<b>' + plural(sum.awakens, 'swing') + ' of the tower</b>' + (isZero(sum.strokes) ? '' : ' (+' + esc(f(sum.strokes)) + ' Strokes)'));
    var hours = (bal().OFFLINE_HOURS || 8) + ((s && s._m && s._m.offlineHrs) || 0);
    var html = '<div class="away">' +
      '<div class="away-hero"><span class="away-clock">' + ic('ticks') + '</span>' +
      '<div class="away-time num">' + esc(I.fmtTime(sum.secs)) + '</div>' +
      '<div class="away-sub">' + 'the mechanism ran on without you' + '</div></div>' +
      (sum.capped ? '<p class="away-note">The mainspring only holds enough tension for ' + hours + ' hours of unattended running, so the rest of your absence went unwound.</p>' : '') +
      (rows ? '<ul class="away-list">' + rows + '</ul>' : '<p class="away-note">Nothing new worth counting: what it earned is too small to show beside what you already hold.</p>') +
      (events.length ? '<div class="away-events">While you were gone the mechanism performed ' + events.join(', ').replace(/, ([^,]*)$/, ' and $1') + '.</div>' : '') +
      '</div>';
    I.ui.modal({
      title: 'While you were away',
      html: html,
      buttons: [{ label: 'Wind on', kind: 'primary' }]
    });
  }

  function goneAway() {
    /* the only place offline catch-up runs after boot: waking from sleep or a long-hidden tab */
    var now = Date.now(), sum = null;
    if (I.save && I.save.offline) {
      try { sum = I.save.offline(s, now); } catch (e) { errOnce('offline', e); }
      save();
    }
    if (sum) showAway(sum);
    return sum;
  }

  /* ---------- save, stats ---------- */
  function save() {
    if (!s || !I.save || !I.save.store) return;
    try { I.save.store(s, Date.now()); } catch (e) { errOnce('save', e); }
  }

  function sampleStats() {
    var st = s.stats;
    if (!st) return;
    if (!st.graph) st.graph = [];
    var rate = null;
    try { rate = I.sim.rate(s, 'main'); } catch (e) { errOnce('sample', e); }
    if (!rate || rate.isZero()) return;
    var lg = rate.log10();
    var x = s.time && s.time.played > 0 ? s.time.played : played;
    st.graph.push([Math.round(x * 10) / 10, Math.round(lg * 100) / 100]);
    if (st.graph.length > 240) st.graph.splice(0, st.graph.length - 240);
    if (lg > (st.bestRateE || 0)) st.bestRateE = lg;
    var te = s.tot && s.tot.ticks && !s.tot.ticks.isZero() ? s.tot.ticks.log10() : 0;
    if (te > (st.maxTicksE || 0)) st.maxTicksE = te;
  }

  /* ---------- the frame loop ---------- */
  function guard(tag, fn) {
    try { fn(); } catch (e) { errOnce(tag, e); }
  }

  function frame(t) {
    rafId = requestAnimationFrame(frame);
    /* One wall-clock ledger for every way time passes (frames, a hidden tab, sleep): each frame credits exactly
       the time since the previous credited frame, so no gap can be counted by two paths. */
    var wallNow = Date.now();
    if (!last) { last = wallNow; lastT = t; }
    var realDt = (wallNow - last) / 1000;
    var prevWall = last;
    last = wallNow;
    /* Ordinary frames are timed by the frame clock: it is vsync-aligned, where the wall clock reports when this
       callback happened to run and jitters by several ms whenever the main thread is busy (e.g. during a scroll),
       which shows up as stuttering gears and popups. The wall clock only measures real gaps (hidden tab, sleep). */
    if (realDt < 1) realDt = (t - lastT) / 1000;
    lastT = t;
    if (!(realDt > 0)) realDt = 0;
    if (realDt > 1 && (wallNow - prevWall) < 1000) realDt = (wallNow - prevWall) / 1000;
    var B = bal(), STEP = B.STEP || 0.05;

    if (realDt >= AWAY_AT) {
      /* asleep or backgrounded: hand the gap to the offline catch-up instead of simulating it frame by frame */
      if (s.time) s.time.lastSeen = prevWall;      // credited up to the previous frame, and no further
      var sum = goneAway();
      if (!sum && !(I.save && I.save.offline)) {
        guard('gap', function () { I.sim.advance(s, Math.min(realDt, 3600), 24); });
      }
      acc = 0;
      realDt = 0;
    }

    var speed = s.dev && typeof s.dev.speed === 'number' ? s.dev.speed : 1;
    var dt = realDt * speed;
    acc += dt;
    var n = 0;
    guard('step', function () {
      while (acc >= STEP && n < MAX_STEPS) { I.sim.step(s, STEP); acc -= STEP; n++; }
      if (acc >= STEP) {
        var rest = Math.min(Math.floor(acc / STEP) * STEP, 600);
        acc = 0;
        I.sim.advance(s, rest, MAX_STEPS);
      }
    });
    played += dt;
    I.loop.alpha = acc / STEP;

    var ms = Math.min(realDt * 1000, 250);
    /* behind an opaque cinematic the gear canvas cannot be seen: keep stepping the sim, skip its drawing */
    var hidden = !!(I.fx && I.fx.cinematicOpaque && I.fx.cinematicOpaque()) || !!(I.view && I.view.train === 'tower');   // the Clocktower tab has the stage
    if (I.render && I.render.draw && !hidden) guard('render', function () { I.render.draw(s, I.view, t, ms); });
    if (I.fx && I.fx.frame) guard('fx', function () { I.fx.frame(t, ms); });
    if (I.audio && I.audio.frame) guard('audio', function () { I.audio.frame(s, ms); });

    uiAcc += realDt;
    if (uiAcc >= UI_EVERY) {
      uiAcc = uiAcc % UI_EVERY;
      guard('ui', function () { I.ui.update(s, t); });
    }
    sampleAcc += dt;
    if (sampleAcc >= SAMPLE_EVERY) {
      sampleAcc = sampleAcc % SAMPLE_EVERY;
      guard('stats', sampleStats);
    }
    saveAcc += realDt;
    if (saveAcc >= SAVE_EVERY) { saveAcc = 0; save(); }
  }

  /* ---------- boot ---------- */
  function fatal(msg, e) {
    console.error('[idol/main] ' + msg, e);
    var app = $('app');
    if (app) app.innerHTML = '<div style="margin:auto;padding:32px;text-align:center;font:16px Georgia,serif;color:#f3e9d2">' +
      '<p style="font-size:22px;color:#f4d27a;margin:0 0 8px">The mechanism jammed.</p><p style="margin:0;color:#c4b898">' + esc(msg) + '</p></div>';
  }

  I.loop = I.loop || { alpha: 0 };

  I.boot = function () {
    if (booted) return;
    booted = true;
    var now = Date.now(), loaded = null, summary = null;

    if (I.save && I.save.load) {
      try { loaded = I.save.load(now); } catch (e) { errOnce('load', e); loaded = null; }
    }
    try {
      s = loaded || I.newState(now);
    } catch (e1) { fatal('The game state could not be created.', e1); return; }
    I.S = s;
    I.view = I.view || { train: 'main' };
    if (!s.seen) s.seen = {};
    if (!s.stats) s.stats = { graph: [] };
    I.emit('loaded', { fresh: !loaded });        // before time away is credited: 97-analytics takes its first look here

    if (loaded && I.save && I.save.offline) {
      try { summary = I.save.offline(s, now); } catch (e2) { errOnce('offline', e2); }
    }

    try { I.ui.init(); } catch (e3) { fatal('The interface could not be assembled.', e3); return; }
    if (I.render && I.render.init) guard('render.init', function () { I.render.init($('gears')); });
    if (I.fx && I.fx.init) guard('fx.init', function () { I.fx.init($('fx')); });
    if (I.audio && I.audio.init) guard('audio.init', function () { I.audio.init(); });
    bindInput();

    /* keep the gear canvas sharp through resizes and rotation */
    function resize() {
      if (I.render && I.render.resize) guard('render.resize', function () { I.render.resize(); });
      if (I.fx && I.fx.resize) guard('fx.resize', function () { I.fx.resize(); });
    }
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe($('stage'));
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
    resize();

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        ptrHold = false; keyHold = false; syncHold();
        hiddenAt = Date.now();
        save();
      } else {
        /* nothing to credit here: the next frame measures the whole gap on the wall clock, short or long */
        hiddenAt = 0;
      }
    });
    window.addEventListener('pagehide', save);

    guard('ui', function () { I.ui.update(s, 0); });
    if (summary) showAway(summary);
    last = 0;
    rafId = requestAnimationFrame(frame);
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', I.boot);
    else I.boot();
  }
})(globalThis.IDOL = globalThis.IDOL || {});
