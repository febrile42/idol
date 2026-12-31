/* idol — audio lane. Every sound is synthesized with WebAudio at runtime: no files, no network.
   Exports I.audio {init, frame, play, setEnabled, setVolume, windup, ...} and I.haptic(kind).
   Graph: per-voice gains -> bus -> master gain -> DynamicsCompressor -> soft clipper -> destination,
   with a node-built Schroeder reverb (parallel damped combs + series allpasses) on a send bus. */
(function (I) {
  'use strict';

  var BAL = I.BAL || {};
  var OW = BAL.OVERWIND || { hold: 2 };

  var ctx = null, G = null;
  var testMode = false, resuming = false, unlocked = false, subscribed = false, wired = false;
  var enabled = true, volume = 0.7;
  var zombies = [], voices = [], hits = {}, lastAt = {};
  var pIdx = 3;
  var W = null, Sh = null, Wd = null;           // continuous voices: whirr, overwind shimmer, wind-up tone
  var T = { next: -1, par: 0, n8: 0 };          // tick scheduler
  var wind = { p: 0, stamp: -9 };
  var LOOK = 0.14;                              // scheduler lookahead, seconds
  var MAXV = 40;                                // simultaneous one-shot voice weight

  var doc = typeof document !== 'undefined' ? document : null;
  var win = typeof window !== 'undefined' ? window : null;

  /* ---------------------------------------------------------------- helpers */
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function smooth(a, b, x) { var u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  var PENTA = [0, 2, 4, 7, 9];
  function penta(idx, root) { var o = Math.floor(idx / 5), k = ((idx % 5) + 5) % 5; return root + o * 12 + PENTA[k]; }
  function cf(f) { return clamp(f, 18, 15000); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function num(x) { return x && typeof x.toNumber === 'function' ? x.toNumber() : +x; }

  /* ---------------------------------------------------------------- context + graph */
  function ensure() {
    if (ctx) return ctx;
    var AC = win && (win.AudioContext || win.webkitAudioContext);
    if (!AC) return null;
    try { ctx = new AC({ latencyHint: 'interactive' }); }
    catch (e) {
      try { ctx = new AC(); } catch (e2) { ctx = null; return null; }
    }
    try { build(); } catch (e3) { console.error('audio build failed', e3); ctx = null; G = null; return null; }
    return ctx;
  }

  function makeNoise(c) {
    var n = Math.floor(c.sampleRate * 2);
    var b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  function clipCurve() {
    var n = 2048, a = new Float32Array(n);
    for (var i = 0; i < n; i++) { var x = (i / (n - 1)) * 2 - 1; a[i] = 0.95 * Math.tanh(x / 0.95); }
    return a;
  }

  function allpass(c, input, D, g) {
    var sum = c.createGain(), del = c.createDelay(0.1), fb = c.createGain(), ff = c.createGain(), out = c.createGain();
    del.delayTime.value = D; fb.gain.value = g; ff.gain.value = -g;
    input.connect(sum); sum.connect(del); del.connect(fb); fb.connect(sum);
    sum.connect(ff); ff.connect(out); del.connect(out);
    return out;
  }

  function buildReverb() {
    var c = ctx;
    var rin = c.createGain();
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 200;
    var pre = c.createDelay(0.1); pre.delayTime.value = 0.016;
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
    rin.connect(hp); hp.connect(pre); pre.connect(lp);
    var delays = [0.0297, 0.0371, 0.0411, 0.0437, 0.0503, 0.0561];
    var sideL = c.createGain(), sideR = c.createGain();
    sideL.gain.value = 0.2; sideR.gain.value = 0.2;
    for (var i = 0; i < delays.length; i++) {
      var sum = c.createGain(), del = c.createDelay(0.2), damp = c.createBiquadFilter(), fb = c.createGain();
      del.delayTime.value = delays[i];
      damp.type = 'lowpass'; damp.frequency.value = 3600; damp.Q.value = -3;
      fb.gain.value = 0.81 - i * 0.008;
      lp.connect(sum); sum.connect(del); del.connect(damp); damp.connect(fb); fb.connect(sum);
      del.connect(i % 2 ? sideR : sideL);
    }
    var aL = allpass(c, allpass(c, sideL, 0.0067, 0.6), 0.0113, 0.55);
    var aR = allpass(c, allpass(c, sideR, 0.0079, 0.6), 0.0127, 0.55);
    var ret = c.createGain(); ret.gain.value = 0.55;
    if (c.createChannelMerger) {
      var m = c.createChannelMerger(2);
      aL.connect(m, 0, 0); aR.connect(m, 0, 1); m.connect(ret);
    } else { aL.connect(ret); aR.connect(ret); }
    ret.connect(G.master);
    G.revIn = rin;
  }

  function build() {
    var c = ctx;
    G = {};
    G.noise = makeNoise(c);
    G.master = c.createGain();
    G.comp = c.createDynamicsCompressor();
    G.comp.threshold.value = -17; G.comp.knee.value = 22; G.comp.ratio.value = 4.5;
    G.comp.attack.value = 0.003; G.comp.release.value = 0.22;
    G.clip = c.createWaveShaper(); G.clip.curve = clipCurve();
    try { G.clip.oversample = '2x'; } catch (e) { /* ignore */ }
    G.bus = c.createGain();
    G.tickBus = c.createGain(); G.tickBus.gain.value = 0.5;
    G.bus.connect(G.master); G.tickBus.connect(G.master);
    G.master.connect(G.comp); G.comp.connect(G.clip); G.clip.connect(c.destination);
    buildReverb();
    var ts = c.createGain(); ts.gain.value = 0.08; G.tickBus.connect(ts); ts.connect(G.revIn);
    var st = I.S && I.S.settings;
    if (st) {
      if (st.sound !== undefined) enabled = !!st.sound;
      if (typeof st.volume === 'number') volume = clamp(st.volume, 0, 1);
    }
    G.master.gain.value = masterTarget();
  }

  function masterTarget() { return enabled ? Math.pow(clamp(volume, 0, 1), 1.7) : 0; }

  function applyMaster() {
    if (!ctx || !G) return;
    try { G.master.gain.setTargetAtTime(masterTarget(), ctx.currentTime, 0.025); } catch (e) { /* ignore */ }
  }

  function syncSettings(st) {
    var ch = false;
    if (st.sound !== undefined && !!st.sound !== enabled) { enabled = !!st.sound; ch = true; }
    if (typeof st.volume === 'number' && st.volume !== volume) { volume = clamp(st.volume, 0, 1); ch = true; }
    if (ch) applyMaster();
  }

  function setEnabled(b) {
    enabled = !!b;
    if (I.S && I.S.settings) I.S.settings.sound = enabled;
    applyMaster();
    if (!enabled && ctx && G) quietAll(ctx.currentTime);
  }
  function setVolume(v) {
    v = +v; if (!(v === v)) return;
    volume = clamp(v, 0, 1);
    if (I.S && I.S.settings) I.S.settings.volume = volume;
    applyMaster();
  }

  /* gesture unlock (iOS: resume() must run inside the gesture) */
  function live() {
    return !!ctx && !!G && (testMode || (!(doc && doc.hidden) && (ctx.state === 'running' || resuming)));
  }

  function resumeCtx() {
    if (!ctx || testMode || ctx.state === 'running') return;
    resuming = true;
    var p = null;
    try { p = ctx.resume(); } catch (e) { /* ignore */ }
    var done = function () { resuming = false; };
    if (p && typeof p.then === 'function') p.then(done, done); else setTimeout(done, 500);
  }

  var gDown = false, gLast = -1e9;
  function nowMs() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
  /* true while a finger/key is down or just was: separates player-made events from automation floods */
  /* a Lucid climb that runs itself: only what the player did makes a sound (I.tower.quiet) */
  function quiet() { return !!(I.S && I.tower && I.tower.quiet && I.tower.quiet(I.S)); }
  function manual() { return gDown || nowMs() - gLast < 1000; }
  function onDown() { gDown = true; gLast = nowMs(); }
  function onUp() { gDown = false; gLast = nowMs(); }

  function onGesture(e) {
    /* a touch pointerdown is not a user activation: creating or resuming the context there only earns a
       console warning and a suspended context, so wait for the pointerup / touchend that follows */
    var ua = typeof navigator !== 'undefined' && navigator.userActivation;
    if (ua && !ua.isActive && (!ctx || ctx.state !== 'running')) return;
    if (!ensure()) return;
    resumeCtx();
    if (!unlocked) {
      unlocked = true;
      try {                       // inaudible one-sample buffer: unlocks the output on old iOS
        var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
        s.buffer = b; s.connect(ctx.destination); s.start(0);
      } catch (e) { /* ignore */ }
    }
  }

  function onVis() {
    if (!ctx || testMode) return;
    if (doc.hidden) {
      try { var p = ctx.suspend(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* ignore */ }
    } else if (unlocked) resumeCtx();
  }

  function wire() {
    if (wired || !doc) return;
    wired = true;
    var opt = { capture: true, passive: true };
    ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach(function (t) {
      doc.addEventListener(t, onGesture, opt);
    });
    ['pointerdown', 'touchstart', 'keydown', 'mousedown'].forEach(function (t) { doc.addEventListener(t, onDown, opt); });
    ['pointerup', 'pointercancel', 'touchend', 'touchcancel', 'keyup', 'mouseup'].forEach(function (t) { doc.addEventListener(t, onUp, opt); });
    doc.addEventListener('visibilitychange', onVis);
    if (win) win.addEventListener('pagehide', function () { if (ctx && !testMode) { try { ctx.suspend(); } catch (e) { /* ignore */ } } });
  }

  /* ---------------------------------------------------------------- voices, limits, cleanup */
  function sweep(now) {
    for (var i = zombies.length - 1; i >= 0; i--) {
      var z = zombies[i];
      if (z.at < now) {
        for (var k = 0; k < z.nodes.length; k++) { try { z.nodes[k].disconnect(); } catch (e) { /* ignore */ } }
        zombies.splice(i, 1);
      }
    }
    for (var j = voices.length - 1; j >= 0; j--) if (voices[j].end < now) voices.splice(j, 1);
  }

  function reserve(w, dur, t, hi) {
    var tot = 0, i;
    for (i = 0; i < voices.length; i++) tot += voices[i].w;
    if (tot + w > MAXV * (hi ? 1.6 : 1)) return false;
    voices.push({ end: t + dur, w: w });
    return true;
  }

  function hit(name, t, perSec) {
    var a = hits[name] || (hits[name] = []);
    while (a.length && a[0] < t - 1) a.shift();
    if (a.length >= perSec) return -1;
    var recent = 0;
    for (var i = a.length - 1; i >= 0 && a[i] > t - 0.3; i--) recent++;
    a.push(t);
    return recent;
  }

  /* a voice = a gain node feeding the bus (optionally panned) and the reverb send */
  function voice(t, dur, o) {
    o = o || {};
    var c = ctx, v = c.createGain(), nodes = [v], tail = v;
    v.gain.value = o.vol == null ? 1 : o.vol;
    if (o.pan && c.createStereoPanner) {
      var p = c.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1);
      v.connect(p); tail = p; nodes.push(p);
    }
    tail.connect(G.bus);
    if (o.rev > 0) {
      var s = c.createGain(); s.gain.value = o.rev;
      tail.connect(s); s.connect(G.revIn); nodes.push(s);
    }
    zombies.push({ at: t + dur + 0.6, nodes: nodes });
    return v;
  }

  /* ---------------------------------------------------------------- synthesis primitives */
  function env(dest, t, a, d, peak, hold) {
    var g = ctx.createGain();
    a = Math.max(a, 0.001);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    var e = t + a;
    if (hold > 0) { e += hold; g.gain.setValueAtTime(Math.max(peak, 0.0002), e); }
    g.gain.exponentialRampToValueAtTime(0.0001, e + Math.max(d, 0.005));
    g.connect(dest);
    return { g: g, end: e + Math.max(d, 0.005) };
  }

  /* oscillator with envelope. o: f1 glide target, glide secs, det cents, hold, lp (static lowpass),
     lp1 (lowpass sweep end), q */
  function osc(dest, type, f, t, a, d, peak, o) {
    o = o || {};
    var x = ctx.createOscillator();
    x.type = type;
    x.frequency.setValueAtTime(cf(f), t);
    if (o.f1) x.frequency.exponentialRampToValueAtTime(cf(o.f1), t + (o.glide || (a + d + (o.hold || 0))));
    if (o.det) x.detune.value = o.det;
    var e = env(dest, t, a, d, peak, o.hold);
    if (o.lp) {
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = o.q || 0.8;
      lp.frequency.setValueAtTime(o.lp, t);
      if (o.lp1) lp.frequency.exponentialRampToValueAtTime(o.lp1, e.end);
      x.connect(lp); lp.connect(e.g);
    } else x.connect(e.g);
    x.start(t); x.stop(e.end + 0.05);
    return e.g;
  }

  /* filtered noise burst/swell. type: biquad type. o: f1 sweep target, glide */
  function noise(dest, t, a, d, type, f, q, peak, o) {
    o = o || {};
    var s = ctx.createBufferSource(), dur = a + d + (o.hold || 0) + 0.06;
    s.buffer = G.noise;
    if (dur > 1.7) { s.loop = true; s.start(t, rnd(0, 1.5)); } else s.start(t, rnd(0, 1.9 - dur));
    var fl = ctx.createBiquadFilter();
    fl.type = type; fl.Q.value = q || 1;
    fl.frequency.setValueAtTime(cf(f), t);
    if (o.f1) fl.frequency.exponentialRampToValueAtTime(cf(o.f1), t + (o.glide || (a + d)));
    var e = env(dest, t, a, d, peak, o.hold);
    s.connect(fl); fl.connect(e.g);
    s.stop(e.end + 0.05);
    return e.g;
  }

  var BELL_R = [1, 2.756, 5.404, 8.933, 13.34, 18.64];
  var BELL_A = [1, 0.55, 0.3, 0.16, 0.08, 0.04];
  var BELL_D = [1, 0.62, 0.38, 0.22, 0.12, 0.07];
  /* inharmonic additive bell with a beating twin of the fundamental */
  function bell(dest, f, t, decay, peak, o) {
    o = o || {};
    var np = o.parts || 5, br = o.bright == null ? 1 : o.bright;
    for (var k = 0; k < np; k++) {
      var fr = f * BELL_R[k];
      if (fr > 11000) break;
      osc(dest, 'sine', fr, t, 0.002, decay * BELL_D[k], peak * BELL_A[k] * (k ? br : 1), { det: k ? rnd(-5, 5) : 0 });
    }
    if (o.beat !== 0) osc(dest, 'sine', f * 1.0045, t, 0.002, decay * 0.85, peak * 0.4);
  }

  function marimba(dest, f, t, peak, o) {
    o = o || {};
    var dec = o.decay || 0.45;
    osc(dest, 'sine', f, t, 0.002, dec, peak);
    if (f * 4 < 8000) osc(dest, 'sine', f * 3.98, t, 0.001, dec * 0.16, peak * 0.32);
    if (f * 9.9 < 9000) osc(dest, 'sine', f * 9.9, t, 0.001, 0.025, peak * 0.1);
    noise(dest, t, 0.001, 0.022, 'bandpass', Math.min(f * 2.2, 4500), 2, peak * 0.55);
  }

  function musicBox(dest, f, t, peak, dec) {
    dec = dec || 0.55;
    osc(dest, 'sine', f, t, 0.002, dec, peak);
    osc(dest, 'sine', f * 2, t, 0.002, dec * 0.45, peak * 0.3);
    osc(dest, 'sine', f * 3.01, t, 0.001, dec * 0.15, peak * 0.1);
    noise(dest, t, 0.0005, 0.01, 'highpass', 5000, 0.7, peak * 0.12);
  }

  function brass(dest, f, t, dur, peak) {
    for (var k = 0; k < 2; k++) {
      var x = ctx.createOscillator(); x.type = 'sawtooth';
      x.frequency.value = cf(f); x.detune.value = k ? 8 : -8;
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.1;
      lp.frequency.setValueAtTime(f * 1.4, t);
      lp.frequency.exponentialRampToValueAtTime(Math.min(f * 5, 6000), t + 0.07);
      lp.frequency.exponentialRampToValueAtTime(f * 2.2, t + dur);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak * 0.5, t + 0.025);
      g.gain.setValueAtTime(peak * 0.42, t + dur * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      x.connect(lp); lp.connect(g); g.connect(dest);
      x.start(t); x.stop(t + dur + 0.05);
    }
  }

  /* slow-bloom pad note: sine + detuned triangle with a long attack and release */
  function padNote(dest, f, t, atk, hold, rel, peak, pan) {
    var out = dest;
    if (pan && ctx.createStereoPanner) {
      var p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); p.connect(dest); out = p;
      zombies.push({ at: t + atk + hold + rel + 0.8, nodes: [p] });
    }
    osc(out, 'sine', f, t, atk, rel, peak, { hold: hold });
    osc(out, 'triangle', f * 1.002, t, atk * 1.1, rel, peak * 0.45, { hold: hold, det: rnd(-4, 4) });
  }

  function rclick(dest, t, peak, pitch) {
    pitch = pitch || 1;
    noise(dest, t, 0.0005, 0.011, 'bandpass', 2800 * pitch, 3, peak);
    osc(dest, 'sine', 1500 * pitch, t, 0.0005, 0.012, peak * 0.28);
  }
  function ratchetRun(dest, t, n, gap0, gap1, peak, pitch) {
    var tt = t;
    for (var i = 0; i < n; i++) {
      var u = n > 1 ? i / (n - 1) : 0;
      rclick(dest, tt, peak * (0.7 + 0.5 * u), (pitch || 1) * (0.9 + 0.4 * u));
      tt += gap0 * Math.pow(gap1 / gap0, u);
    }
  }

  function clack(dest, t, peak, tone) {
    tone = tone || 1;
    noise(dest, t, 0.0006, 0.016, 'bandpass', 1900 * tone, 1.1, peak);
    osc(dest, 'sine', 240 * tone, t, 0.0008, 0.07, peak * 0.9, { f1: 85 * tone, glide: 0.06 });
    osc(dest, 'sine', 3150 * tone, t, 0.0008, 0.09, peak * 0.12);
    osc(dest, 'sine', 3150 * tone * 2.76, t, 0.0008, 0.035, peak * 0.05);
  }

  /* ---------------------------------------------------------------- the tick voice */
  function tickVoice(t, odd, v, vol) {
    var tb = G.tickBus;
    var pm = 1 + 0.11 * Math.log(Math.max(1, v)) / Math.LN2;
    var j = rnd(0.97, 1.03);
    vol = vol * rnd(0.92, 1.05);
    noise(tb, t, 0.0005, 0.012, 'bandpass', (odd ? 2400 : 3300) * pm * j, 1.4, 0.5 * vol);
    var pf = (odd ? 988 : 1319) * pm * j;
    osc(tb, 'sine', pf, t, 0.001, 0.075, 0.1 * vol);
    osc(tb, 'sine', pf * 2.756, t, 0.001, 0.03, 0.035 * vol);
    var kb = (odd ? 98 : 132) * Math.sqrt(pm);
    osc(tb, 'sine', kb, t, 0.001, 0.05, 0.3 * vol, { f1: kb * 0.62, glide: 0.04 });
    noise(tb, t, 0.001, 0.026, 'lowpass', 650, 0.7, 0.11 * vol);
  }

  function crankClick(t, v, accent, vol) {
    var tb = G.tickBus, pm = 0.92 + 0.5 * Math.min(v, 1.2);
    rclick(tb, t, 0.34 * vol, pm);
    if (accent) {
      osc(tb, 'sine', 118, t, 0.001, 0.05, 0.22 * vol, { f1: 76, glide: 0.04 });
      osc(tb, 'sine', 1180 * pm, t, 0.001, 0.05, 0.05 * vol);
    }
  }

  /* ---------------------------------------------------------------- one-shot sounds */
  var SND = {};
  function def(name, rate, w, dur, f, o) {
    var d = { f: f, rate: rate, w: w, dur: dur };
    if (o) for (var k in o) d[k] = o[k];
    SND[name] = d;
  }

  var BUY_KINDS = {
    gear:     { root: 67, tri: 0.13, hi: 1.0, wood: 0 },
    global:   { root: 72, tri: 0.09, hi: 1.5, wood: 0 },
    workshop: { root: 62, tri: 0.12, hi: 0.8, wood: 1 },
    chamber:  { root: 55, tri: 0.16, hi: 0.7, wood: 1 },
    mind:     { root: 76, tri: 0.05, hi: 0.5, wood: 0 },
    creature: { root: 72, tri: 0.05, hi: 0.4, wood: 0 }
  };

  function nextPenta() {
    pIdx += [-2, -1, 1, 1, 2, 3][Math.floor(Math.random() * 6)];
    if (pIdx < 0) pIdx = -pIdx;
    if (pIdx > 9) pIdx = 18 - pIdx;
    pIdx = clamp(pIdx, 0, 9);
    return pIdx;
  }

  function clink(dest, f, t, vol, kind) {
    var K = BUY_KINDS[kind] || BUY_KINDS.gear;
    var hf = f > 900 ? 0.6 : 1;
    osc(dest, 'triangle', f, t, 0.002, 0.2, K.tri * vol);
    osc(dest, 'sine', f * 2, t, 0.001, 0.12, 0.05 * vol);
    osc(dest, 'sine', f * 2.74, t, 0.001, 0.075, 0.045 * K.hi * hf * vol);
    osc(dest, 'sine', f * 5.4, t, 0.001, 0.035, 0.02 * K.hi * hf * vol);
    noise(dest, t, 0.0004, 0.007, 'highpass', 4200, 0.8, 0.12 * vol);
    if (K.wood) osc(dest, 'sine', f * 0.5, t, 0.001, 0.06, 0.1 * vol, { f1: f * 0.34, glide: 0.05 });
  }

  def('buy', 20, 1.2, 0.35, function (t, o) {
    var f = mtof(penta(nextPenta(), 67)) * Math.pow(2, rnd(-6, 6) / 1200);
    var V = voice(t, 0.4, { vol: o.vol, rev: 0.16, pan: rnd(-0.15, 0.15) });
    clink(V, f, t, 1, o.k);
  }, { dens: true });

  function arp(t, o, n, gap, kind) {
    var V = voice(t, n * gap + 0.9, { vol: o.vol, rev: 0.28 });
    var base = Math.floor(rnd(0, 3));
    for (var i = 0; i < n; i++) {
      var f = mtof(penta(base + i, 67));
      var last = i === n - 1;
      clink(V, f, t + i * gap, (0.55 + 0.45 * i / (n - 1)) * (last ? 1.15 : 1), kind);
      if (last) bell(V, f * 2, t + i * gap, 0.7, 0.04, { parts: 3 });
    }
    pIdx = clamp(base + n - 1, 0, 9);
  }
  def('buy10', 8, 3, 0.9, function (t, o) { arp(t, o, 5, 0.045, o.k); }, { dens: true });
  def('max', 6, 4, 1.2, function (t, o) { arp(t, o, 8, 0.036, o.k); }, { dens: true });

  def('deny', 10, 1, 0.3, function (t, o) {
    var V = voice(t, 0.3, { vol: o.vol, rev: 0.03 });
    osc(V, 'sine', 160, t, 0.002, 0.13, 0.26, { f1: 82, glide: 0.1 });
    noise(V, t, 0.002, 0.05, 'lowpass', 420, 0.7, 0.16);
  }, { dens: true });

  def('tab', 14, 1, 0.2, function (t, o) {
    var V = voice(t, 0.2, { vol: o.vol, rev: 0.06 });
    var f = 640 + (o.i ? o.i * 70 : rnd(0, 60));
    osc(V, 'sine', f, t, 0.001, 0.05, 0.12);
    osc(V, 'sine', f * 2.7, t, 0.001, 0.02, 0.03);
    noise(V, t, 0.0005, 0.012, 'bandpass', 2600, 1.6, 0.15);
    osc(V, 'sine', 120, t, 0.001, 0.04, 0.12, { f1: 80, glide: 0.035 });
  }, { dens: true });

  def('tap', 24, 0.6, 0.12, function (t, o) {
    var V = voice(t, 0.12, { vol: o.vol });
    noise(V, t, 0.0005, 0.012, 'bandpass', 2100, 1.4, 0.13);
    osc(V, 'sine', 330, t, 0.001, 0.03, 0.09, { f1: 220, glide: 0.025 });
  }, { dens: true });

  def('open', 8, 1, 0.4, function (t, o) {
    var V = voice(t, 0.4, { vol: o.vol, rev: 0.12 });
    noise(V, t, 0.07, 0.12, 'bandpass', 500, 1.2, 0.07, { f1: 2600, glide: 0.18 });
    osc(V, 'sine', 392, t + 0.07, 0.003, 0.2, 0.06);
    osc(V, 'sine', 587, t + 0.1, 0.003, 0.22, 0.05);
  });
  def('close', 8, 1, 0.35, function (t, o) {
    var V = voice(t, 0.35, { vol: o.vol, rev: 0.1 });
    noise(V, t, 0.02, 0.14, 'bandpass', 2400, 1.2, 0.06, { f1: 420, glide: 0.16 });
    osc(V, 'sine', 523, t, 0.003, 0.14, 0.05, { f1: 392, glide: 0.1 });
  });

  def('tick', 20, 1, 0.2, function (t, o) {
    T.par ^= 1; tickVoice(t, T.par, 1, 0.9 * (o.vol || 1));
  });

  function chimeNotes(t, V, m0, m1, vol) {
    bell(V, mtof(m0), t, 1.1, 0.1 * vol, { parts: 4 });
    bell(V, mtof(m1), t + 0.11, 1.5, 0.11 * vol, { parts: 5 });
  }

  def('gearUnlock', 6, 4, 1.8, function (t, o) {
    var i = clamp(+o.i || 0, 0, 9);
    var V = voice(t, 1.9, { vol: o.vol, rev: 0.32 });
    var m = penta(i, 66);
    chimeNotes(t, V, m + 12, m + 19, 1);
    ratchetRun(V, t, 6, 0.06, 0.022, 0.16, 1);
    osc(V, 'sine', 196, t, 0.003, 0.12, 0.14, { f1: 130, glide: 0.1 });
  }, { hi: true, must: true });

  def('unlock', 4, 4, 2.2, function (t, o) {
    var V = voice(t, 2.4, { vol: o.vol, rev: 0.45 });
    [0, 4, 7, 12].forEach(function (s, k) {
      bell(V, mtof(74 + s), t + k * 0.09, 1.4 + 0.2 * k, 0.07, { parts: 3, beat: 1 });
    });
    osc(V, 'sine', 293.66, t, 0.01, 0.9, 0.05);
  }, { hi: true, must: true });

  def('pawl', 4, 4, 1.4, function (t, o) {
    var V = voice(t, 1.5, { vol: o.vol, rev: 0.14 });
    clack(V, t, 0.42);
    clack(V, t + 0.045, 0.2, 1.25);
    osc(V, 'sine', 62, t, 0.002, 0.28, 0.32, { f1: 40, glide: 0.25 });
    bell(V, 622, t + 0.01, 0.9, 0.05, { parts: 3 });
  }, { hi: true, must: true });

  def('temper', 5, 6, 4.2, function (t, o) {
    var tier = clamp(Math.round(+o.tier || 1), 1, 6);
    var dur = 2.4 + tier * 0.45;
    var V = voice(t, dur + 0.4, { vol: o.vol, rev: 0.34 });
    var br = 0.55 + 0.22 * tier;
    // the anvil strike
    noise(V, t, 0.0006, 0.07, 'bandpass', 1500, 0.9, 0.42);
    noise(V, t, 0.0006, 0.018, 'highpass', 4500, 0.7, 0.22);
    osc(V, 'sine', 190, t, 0.001, 0.14, 0.4, { f1: 62, glide: 0.1 });
    // the ring: brighter and longer each tier
    var f = 349.23 * Math.pow(2, (tier - 1) * 0.14);
    bell(V, f, t + 0.004, dur, 0.17, { parts: Math.min(6, 3 + tier), bright: br });
    bell(V, f * 1.5, t + 0.004, dur * 0.7, 0.07, { parts: 3, bright: br, beat: 0 });
    for (var k = 0; k < tier + 1; k++) {
      var ff = 2200 + rnd(0, 3800);
      osc(V, 'sine', ff, t + 0.08 + rnd(0, 0.9), 0.001, rnd(0.12, 0.3), 0.025 * br, { det: rnd(-8, 8) });
    }
  }, { hi: true, must: true });

  def('overwindRelease', 4, 5, 2.5, function (t, o) {
    var V = voice(t, 2.6, { vol: o.vol, rev: 0.4 });
    noise(V, t, 0.18, 0.5, 'bandpass', 260, 1.3, 0.26, { f1: 5200, glide: 0.5 });
    noise(V, t, 0.01, 0.35, 'lowpass', 900, 0.8, 0.14);
    osc(V, 'sine', 80, t, 0.02, 0.6, 0.3, { f1: 40, glide: 0.5 });
    bell(V, 880, t + 0.16, 1.9, 0.13, { parts: 5 });
    bell(V, 1318.5, t + 0.2, 1.3, 0.07, { parts: 3 });
  }, { hi: true, must: true });
  def('overwindEnd', 4, 2, 1.0, function (t, o) {
    var V = voice(t, 1.0, { vol: o.vol, rev: 0.2 });
    osc(V, 'triangle', 700, t, 0.005, 0.5, 0.07, { f1: 160, glide: 0.45, lp: 1800 });
    noise(V, t, 0.01, 0.3, 'bandpass', 2000, 1, 0.05, { f1: 300, glide: 0.3 });
    clack(V, t + 0.42, 0.1, 0.8);
  });

  def('golden', 3, 5, 2.4, function (t, o) {
    var V = voice(t, 2.4, { vol: o.vol, rev: 0.5 });
    var pat = [0, 2, 4, 2, 5, 7, 9, 7];
    for (var i = 0; i < pat.length; i++) {
      var tt = t + i * 0.075;
      var vv = voice(tt, 1.2, { vol: 0.9, rev: 0.5, pan: rnd(-0.7, 0.7) });
      musicBox(vv, mtof(penta(pat[i], 79)), tt, 0.09 - i * 0.004, 0.6);
    }
    osc(V, 'sine', 1568, t + 0.6, 0.01, 1.2, 0.025);
  }, { hi: true, must: true });

  def('goldenTap', 4, 8, 1.8, function (t, o) {
    var V = voice(t, 1.9, { vol: o.vol, rev: 0.35 });
    bell(V, 1568, t, 1.0, 0.1, { parts: 4 });
    bell(V, 2093, t + 0.07, 1.2, 0.1, { parts: 4 });
    osc(V, 'sine', 392, t, 0.002, 0.12, 0.14, { f1: 270, glide: 0.1 });
    var n = 22;
    for (var i = 0; i < n; i++) {
      var tt = t + 0.04 + Math.pow(i / n, 1.5) * 0.85 + rnd(0, 0.02);
      var f = rnd(2300, 6200), pk = 0.075 * (1 - 0.7 * i / n);
      var vv = voice(tt, 0.4, { vol: 1, rev: 0.28, pan: rnd(-0.8, 0.8) });
      osc(vv, 'sine', f, tt, 0.0008, rnd(0.07, 0.16), pk);
      osc(vv, 'sine', f * 1.51, tt, 0.0008, 0.05, pk * 0.5);
      noise(vv, tt, 0.0004, 0.006, 'highpass', 6000, 0.7, pk * 0.5);
    }
  }, { hi: true, must: true });

  def('goldenMiss', 4, 2, 1.2, function (t, o) {
    var V = voice(t, 1.2, { vol: o.vol, rev: 0.35 });
    osc(V, 'sine', 784, t, 0.01, 0.4, 0.05);
    osc(V, 'sine', 587, t + 0.14, 0.01, 0.6, 0.045);
  });

  def('buffEnd', 6, 1, 0.8, function (t, o) {
    var V = voice(t, 0.8, { vol: o.vol, rev: 0.25 });
    osc(V, 'sine', 988, t, 0.004, 0.18, 0.045);
    osc(V, 'sine', 740, t + 0.08, 0.004, 0.3, 0.04);
  });

  /* --- the three resets --- */
  def('rewind', 3, 8, 3.2, function (t, o) {
    var q = o.lite ? 0.55 : 1;
    var V = voice(t, 3.2, { vol: (o.vol || 1) * q, rev: 0.35 });
    var L = 0.95;
    noise(V, t, 0.85, 0.1, 'bandpass', 4200, 2, 0.2, { f1: 380, glide: L });
    var sw = ctx.createOscillator();                                    // tape spooling up, then cut
    sw.type = 'sawtooth'; sw.frequency.setValueAtTime(140, t);
    sw.frequency.exponentialRampToValueAtTime(1900, t + L);
    var swl = ctx.createBiquadFilter(); swl.type = 'lowpass'; swl.frequency.value = 2200; swl.Q.value = 2;
    var swg = ctx.createGain();
    swg.gain.setValueAtTime(0.0001, t);
    swg.gain.exponentialRampToValueAtTime(0.06, t + L);
    swg.gain.linearRampToValueAtTime(0.0001, t + L + 0.03);
    sw.connect(swl); swl.connect(swg); swg.connect(V); sw.start(t); sw.stop(t + L + 0.08);
    ratchetRun(V, t, 22, 0.085, 0.014, 0.1, 1.1);
    var rb = [523.25, 783.99, 1046.5];                                   // reversed bell swell
    rb.forEach(function (f, k) {
      var x = ctx.createOscillator(), g = ctx.createGain();
      x.type = 'sine'; x.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + 0.1 * k);
      g.gain.exponentialRampToValueAtTime(0.05 / (k + 1), t + L);
      g.gain.linearRampToValueAtTime(0.0001, t + L + 0.03);
      x.connect(g); g.connect(V); x.start(t + 0.1 * k); x.stop(t + L + 0.08);
    });
    var c0 = t + L + 0.02;                                               // clock chime
    bell(V, 783.99, c0, 2.0, 0.13 * q, { parts: 4 });
    bell(V, 587.33, c0 + 0.34, 2.4, 0.13 * q, { parts: 4 });
    osc(V, 'sine', 98, c0 + 0.34, 0.004, 0.25, 0.1 * q, { f1: 72, glide: 0.2 });
  }, { hi: true, must: true });

  var GONG_R = [1, 1.47, 2.09, 2.56, 3.39, 4.05, 5.2];
  var GONG_A = [0.9, 0.6, 0.5, 0.35, 0.3, 0.2, 0.12];
  var GONG_D = [5.2, 4.2, 3.6, 3.0, 2.5, 2.0, 1.5];
  def('overhaul', 2, 12, 6.6, function (t, o) {
    var V = voice(t, 6.6, { vol: o.vol, rev: 0.42 });
    var f0 = 73.42;
    for (var k = 0; k < GONG_R.length; k++) {
      var f = f0 * GONG_R[k];
      osc(V, 'sine', f, t, 0.012, GONG_D[k], 0.12 * GONG_A[k]);
      osc(V, 'sine', f + 1.6 + k * 0.5, t, 0.012, GONG_D[k] * 0.9, 0.07 * GONG_A[k]);   // beating partner
    }
    osc(V, 'sine', 36.7, t, 0.01, 2.4, 0.2, { f1: 34, glide: 2 });
    noise(V, t, 0.02, 1.1, 'lowpass', 1100, 0.7, 0.14, { f1: 300, glide: 1 });
    noise(V, t, 0.0006, 0.05, 'bandpass', 2500, 1, 0.22);
    // the machine rebuilds itself
    var n = 9, tt = t + 0.95, gap = 0.13;
    for (var i = 0; i < n; i++) {
      var m = penta(i, 50) + (i > 4 ? 0 : 0);
      marimba(V, mtof(m + 12), tt, 0.07 + 0.012 * i, { decay: 0.5 });
      if (i % 3 === 0) rclick(V, tt + 0.03, 0.08, 1);
      tt += gap * (1 - 0.03 * i);
    }
    var c0 = tt + 0.05;
    [62, 69, 74, 78].forEach(function (m, k) { bell(V, mtof(m), c0 + k * 0.03, 2.8, 0.07, { parts: 4 }); });
    osc(V, 'sine', 146.8, c0, 0.01, 2.2, 0.1);
  }, { hi: true, must: true });

  def('awaken', 2, 14, 9.5, function (t, o) {
    var V = voice(t, 9.5, { vol: o.vol, rev: 0.6 });
    var fs = [73.42, 110, 146.83, 185, 220, 293.66, 329.63, 369.99, 440, 554.37, 659.25, 880];
    for (var i = 0; i < fs.length; i++) {
      padNote(V, fs[i], t + i * 0.16, 1.5 + i * 0.07, 1.9, 3.8, 0.034 - i * 0.0013, ((i % 5) - 2) * 0.38);
    }
    noise(V, t, 1.8, 3.2, 'bandpass', 500, 0.8, 0.05, { f1: 3800, glide: 2.2 });
    for (var k = 0; k < 14; k++) {
      var tt = t + 1.3 + rnd(0, 4.6);
      var vv = voice(tt, 1.6, { vol: 1, rev: 0.7, pan: rnd(-0.9, 0.9) });
      var f = mtof(penta(Math.floor(rnd(8, 14)), 74));
      osc(vv, 'sine', f, tt, 0.003, rnd(0.5, 1.2), rnd(0.012, 0.03));
      osc(vv, 'sine', f * 2.01, tt, 0.003, 0.3, 0.008);
    }
    osc(V, 'sine', 36.7, t + 0.2, 0.9, 3, 0.1, { hold: 1.5 });
  }, { hi: true, must: true });

  def('build', 2, 12, 7.2, function (t, o) {
    var idx = clamp(+o.idx || 0, 0, 7);
    var R = 130.81 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16][idx] / 12);
    var V = voice(t, 7.2, { vol: o.vol, rev: 0.4 });
    ratchetRun(V, t, 28, 0.2, 0.034, 0.1, 1);
    // drone swell
    osc(V, 'sawtooth', R / 2, t, 2.7, 0.3, 0.1, { lp: 140, lp1: 900, q: 1.2, hold: 0.5 });
    osc(V, 'sine', R / 4, t, 2.7, 1.4, 0.13, { hold: 0.5 });
    // chord swell, full at the lock
    var ch = [1, 1.5, 2, 2.52, 3];
    for (var i = 0; i < ch.length; i++) {
      var f = R * ch[i], tt = t + 1.2 + i * 0.05;
      for (var d = -1; d <= 1; d += 2) {
        osc(V, 'sawtooth', f, tt, 2.0, 1.5, 0.026 / (1 + i * 0.25), { det: d * 7, hold: 0.55, lp: R * 1.4, lp1: Math.min(R * 8, 4800), q: 0.9 });
      }
    }
    // mechanical lock at 3.35 s
    var L = t + 3.35;
    clack(V, L, 0.5, 0.8);
    clack(V, L + 0.07, 0.34, 1.1);
    osc(V, 'sine', 64, L, 0.002, 0.7, 0.4, { f1: 38, glide: 0.6 });
    bell(V, R * 4, L + 0.02, 3.0, 0.1, { parts: 5 });
    bell(V, R * 6, L + 0.06, 2.4, 0.05, { parts: 3 });
    for (var s = 0; s < 6; s++) {
      osc(V, 'sine', rnd(2400, 5200), L + 0.2 + rnd(0, 1.2), 0.002, rnd(0.2, 0.5), 0.016);
    }
  }, { hi: true, must: true });

  def('vertebra', 8, 2, 1.0, function (t, o) {
    var n = Math.max(1, Math.round(+o.n || 1));
    var V = voice(t, 1.0, { vol: o.vol, rev: 0.3 });
    var idx = (n - 1) % 20;                          // rising pentatonic scale, folded so any n stays musical
    var m = 48 + Math.floor(idx / 5) * 12 + PENTA[idx % 5];
    marimba(V, mtof(m), t, 0.22, { decay: 0.5 });
    noise(V, t, 0.001, 0.04, 'lowpass', 500, 0.8, 0.1);
  }, { hi: true, must: true });

  def('challengeStart', 3, 4, 1.6, function (t, o) {
    var V = voice(t, 1.6, { vol: o.vol, rev: 0.3 });
    clack(V, t, 0.3, 0.7);
    osc(V, 'sine', 110, t, 0.005, 0.8, 0.22, { f1: 55, glide: 0.7 });
    ratchetRun(V, t + 0.1, 4, 0.07, 0.04, 0.1, 0.9);
    bell(V, 293.66, t + 0.12, 1.2, 0.06, { parts: 3 });
  }, { hi: true });
  def('challengeExit', 3, 2, 1.0, function (t, o) {
    var V = voice(t, 1.0, { vol: o.vol, rev: 0.2 });
    osc(V, 'sine', 330, t, 0.005, 0.4, 0.08, { f1: 165, glide: 0.35 });
    clack(V, t + 0.1, 0.16, 0.8);
  }, { hi: true });

  def('challengeDone', 2, 10, 4.6, function (t, o) {
    var V = voice(t, 4.6, { vol: o.vol, rev: 0.38 });
    var R = 261.63;
    var seq = [[0, 0, 0.15], [0, 0.17, 0.15], [0, 0.34, 0.15], [5, 0.52, 0.5], [4, 1.05, 0.2], [7, 1.28, 1.7]];
    seq.forEach(function (n) { brass(V, R * Math.pow(2, n[0] / 12), t + n[1], n[2], 0.14); });
    [0, 4, 7].forEach(function (s) { brass(V, R * 2 * Math.pow(2, s / 12), t + 1.28, 1.7, 0.07); });
    clack(V, t, 0.18, 1.1);
    [72, 76, 79, 84].forEach(function (m, k) { bell(V, mtof(m), t + 1.28 + k * 0.05, 2.6, 0.06, { parts: 4 }); });
    for (var i = 0; i < 10; i++) osc(V, 'sine', rnd(2600, 5600), t + 1.3 + rnd(0, 1.6), 0.002, rnd(0.15, 0.4), 0.014);
  }, { hi: true, must: true });

  def('lucid', 1, 14, 9, function (t, o) {
    var V = voice(t, 9, { vol: o.vol, rev: 0.7 });
    for (var i = 0; i < 15; i++) {
      var tt = t + i * 0.16;
      var vv = voice(tt, 2.5, { vol: 1, rev: 0.7, pan: Math.sin(i * 1.3) * 0.7 });
      bell(vv, mtof(penta(i, 64)), tt, 1.8, 0.05, { parts: 3, bright: 0.6 });
    }
    var ch = [329.63, 493.88, 659.25, 830.61, 987.77, 1318.5];
    for (var k = 0; k < ch.length; k++) {
      padNote(V, ch[k], t + 2.2 + k * 0.1, 1.2, 2.2, 3.6, 0.03, ((k % 3) - 1) * 0.5);
    }
    padNote(V, 82.41, t + 2.0, 1.4, 2.4, 3.6, 0.07, 0);
    for (var s = 0; s < 18; s++) {
      var ts = t + 2.4 + rnd(0, 4.5);
      var sv = voice(ts, 1.4, { vol: 1, rev: 0.8, pan: rnd(-1, 1) });
      musicBox(sv, mtof(penta(Math.floor(rnd(10, 16)), 71)), ts, 0.025, 0.9);
    }
  }, { hi: true, must: true });

  /* ---- the Clocktower. A cast bell: hum, prime, the minor third, fifth and nominal, each with a slow-beating twin */
  var TOWER_R = [0.5, 1, 1.2, 1.506, 2, 2.66, 3.01, 4.17, 5.43];
  var TOWER_A = [0.5, 0.75, 0.55, 0.26, 0.6, 0.2, 0.2, 0.13, 0.07];
  var TOWER_D = [1, 0.8, 0.62, 0.42, 0.45, 0.25, 0.22, 0.14, 0.09];
  function towerBell(dest, f, t, decay, peak, parts) {
    for (var k = 0; k < (parts || TOWER_R.length); k++) {
      var fr = f * TOWER_R[k];
      osc(dest, 'sine', fr, t, 0.003, decay * TOWER_D[k], peak * TOWER_A[k]);
      if (k < 3) osc(dest, 'sine', fr + 0.7 + k * 0.35, t, 0.004, decay * TOWER_D[k] * 0.9, peak * TOWER_A[k] * 0.45);
    }
    noise(dest, t, 0.0006, 0.035, 'bandpass', f * 7, 1.2, peak * 0.5);
  }
  /* one swing, every 80 s or so for hours: a wooden tock with a breath of bronze */
  def('swing', 2, 2, 1.8, function (t, o) {
    var V = voice(t, 1.8, { vol: o.vol, rev: 0.25 });
    marimba(V, 146.8, t, 0.07, { decay: 0.3 });
    marimba(V, 110, t + 0.34, 0.05, { decay: 0.35 });
    osc(V, 'sine', 440, t, 0.01, 1.3, 0.016);
  });
  /* the quarter: four small bells coming down to rest */
  def('quarter', 1, 5, 4.2, function (t, o) {
    var V = voice(t, 4.2, { vol: o.vol, rev: 0.4 }), m = [74, 69, 71, 62], i;
    for (i = 0; i < 4; i++) towerBell(V, mtof(m[i]), t + i * 0.27, i === 3 ? 2.8 : 1.6, 0.06 + (i === 3 ? 0.02 : 0), 6);
  }, { hi: true });
  /* a creature of the Procession comes to the end of its track: two soft steps and one small note of its own. It follows the swing's tock */
  var MARCH_NOTE = { moth: 81, beetle: 69, owl: 66, fox: 74, hare: 78, whale: 57 };
  def('march', 2, 2, 1.8, function (t, o) {
    var V = voice(t, 1.8, { vol: o.vol, rev: 0.4 }), f = mtof(MARCH_NOTE[o.id] || 74);
    clack(V, t + 0.5, 0.035, 0.8); clack(V, t + 0.78, 0.03, 0.7);
    musicBox(V, f, t + 1.0, 0.04, 0.8);
  });
  /* the Ninth Gear takes a level: something very large moves on by one tooth */
  def('ninth', 1, 3, 2.6, function (t, o) {
    var V = voice(t, 2.6, { vol: o.vol, rev: 0.4 });
    clack(V, t, 0.22, 0.45);
    osc(V, 'sine', 73.4, t, 0.004, 1.1, 0.2, { f1: 49, glide: 0.5 });
    towerBell(V, 110, t + 0.05, 2.2, 0.05, 5);
  }, { hi: true });
  /* a deeper Dream: the Dream's own sound (challengeStart, challengeDone) with the great bell far below it */
  def('deep', 2, 3, 5, function (t, o) {
    var V = voice(t, 5, { vol: o.vol, rev: 0.6 });
    towerBell(V, o.done ? 146.83 : 110, t, o.done ? 4.4 : 3.2, o.done ? 0.09 : 0.06, 6);
    osc(V, 'sine', 55, t, 0.02, 1.4, 0.1);
  }, { hi: true });
  /* the hand falls home on XII */
  def('handset', 2, 3, 0.8, function (t, o) {
    var V = voice(t, 0.8, { vol: o.vol, rev: 0.25 });
    clack(V, t, 0.3, 0.7); clack(V, t + 0.08, 0.16, 1);
    osc(V, 'sine', 92, t, 0.002, 0.3, 0.18, { f1: 56, glide: 0.2 });
  }, { hi: true });
  /* one count of the Hour; the last one is the great bell, and light gathers over it */
  def('toll', 5, 5, 6.5, function (t, o) {
    var last = !!o.last, V = voice(t, last ? 9 : 5, { vol: o.vol, rev: last ? 0.6 : 0.42 });
    towerBell(V, last ? 146.83 : 174.61, t, last ? 7.5 : 3.8, last ? 0.17 : 0.12);
    osc(V, 'sine', 62, t, 0.004, last ? 1.3 : 0.4, last ? 0.24 : 0.12, { f1: 44, glide: 0.4 });
    if (!last) return;
    [293.66, 369.99, 440, 587.33, 739.99].forEach(function (f, k) { padNote(V, f, t + 0.15 + k * 0.09, 0.7, 1.6, 3.2, 0.03 - k * 0.003, ((k % 3) - 1) * 0.5); });
    for (var i = 0; i < 9; i++) {
      var ts = t + 0.7 + i * 0.13, sv = voice(ts, 1.4, { vol: o.vol, rev: 0.7, pan: Math.sin(i * 1.7) * 0.7 });
      musicBox(sv, mtof(penta(i, 74)), ts, 0.028, 0.9);
    }
  }, { hi: true, must: true });

  var ALIAS = {
    reset: 'rewind', resetLite: 'rewind', goldenSpawn: 'golden', spawn: 'golden', coin: 'goldenTap',
    overwind: 'overwindRelease', temperStrike: 'temper', gear: 'gearUnlock', done: 'challengeDone',
    buyMax: 'max', buy1: 'buy', clink: 'buy', click: 'tap', fanfare: 'challengeDone', chord: 'build'
  };
  var NAMES = Object.keys(SND);

  function play(name, o) {
    var key = ALIAS[name] || name;
    o = o || {};
    if (name === 'reset' && (o.tier === 'overhaul' || o.tier === 'awaken')) key = o.tier;
    var d = SND[key];
    if (!d || !enabled || !live()) return false;
    if (name === 'resetLite') o.lite = true;
    var c = ctx, t = c.currentTime;
    sweep(t);
    if (o.auto) {                                   // automation: sparse, quiet, never stacking long sounds
      if (d.dur >= 2 && t < (lastAt[key] || -9) + d.dur * 0.5) return false;
      if (hit(key + '#a', t, d.autoRate || 3) < 0) return false;
    }
    var r = hit(key, t, d.rate);
    if (r < 0) return false;
    lastAt[key] = t;
    if (d.must) voices.push({ end: t + d.dur, w: Math.min(d.w, 5) });
    else if (!reserve(d.w, d.dur, t, d.hi)) return false;
    var base = t + 0.005;
    var co = {};
    for (var k in o) co[k] = o[k];
    co.vol = (o.vol == null ? 1 : o.vol) * (o.auto ? 0.5 : 1) * (d.dens ? Math.max(0.45, 1 / (1 + 0.14 * r)) : 1);
    try { d.f(base, co); } catch (e) { console.error('audio play ' + key, e); return false; }
    return true;
  }

  /* ---------------------------------------------------------------- continuous voices */
  function makeLoopNoise() {
    var s = ctx.createBufferSource();
    s.buffer = G.noise; s.loop = true; s.start(0, rnd(0, 1.5));
    return s;
  }

  function whirrStart() {
    var c = ctx, w = {};
    w.out = c.createGain(); w.out.gain.value = 0;
    w.out.connect(G.bus);
    var snd = c.createGain(); snd.gain.value = 0.06; w.out.connect(snd); snd.connect(G.revIn);
    w.nodes = [w.out, snd];
    w.lp = c.createBiquadFilter(); w.lp.type = 'lowpass'; w.lp.frequency.value = 6500; w.lp.Q.value = 0.5;
    w.lp.connect(w.out);
    // ratchet purr: LFO shared by both layers (softened sawtooth = slow bite, fast release)
    w.lfo = c.createOscillator(); w.lfo.type = 'sawtooth'; w.lfo.frequency.value = 14;
    var ll = c.createBiquadFilter(); ll.type = 'lowpass'; ll.frequency.value = 320;
    w.lfo.connect(ll);
    // noise layer
    w.ns = makeLoopNoise();
    w.nbp = c.createBiquadFilter(); w.nbp.type = 'bandpass'; w.nbp.Q.value = 0.9; w.nbp.frequency.value = 900;
    w.nam = c.createGain(); w.nam.gain.value = 0.6;
    w.nd = c.createGain(); w.nd.gain.value = 0.4;
    ll.connect(w.nd); w.nd.connect(w.nam.gain);
    w.nl = c.createGain(); w.nl.gain.value = 0.55;
    w.ns.connect(w.nbp); w.nbp.connect(w.nam); w.nam.connect(w.nl); w.nl.connect(w.lp);
    // saw layer
    w.s1 = c.createOscillator(); w.s1.type = 'sawtooth'; w.s1.frequency.value = 70;
    w.s2 = c.createOscillator(); w.s2.type = 'sawtooth'; w.s2.frequency.value = 70; w.s2.detune.value = 9;
    w.sf = c.createBiquadFilter(); w.sf.type = 'lowpass'; w.sf.Q.value = 4; w.sf.frequency.value = 600;
    w.sam = c.createGain(); w.sam.gain.value = 0.75;
    w.sd = c.createGain(); w.sd.gain.value = 0.25;
    ll.connect(w.sd); w.sd.connect(w.sam.gain);
    w.sl = c.createGain(); w.sl.gain.value = 0.13;
    w.s1.connect(w.sf); w.s2.connect(w.sf); w.sf.connect(w.sam); w.sam.connect(w.sl); w.sl.connect(w.lp);
    // slow breathing so a saturated whirr never goes static
    w.br = c.createOscillator(); w.br.type = 'sine'; w.br.frequency.value = 0.29;
    var b1 = c.createGain(); b1.gain.value = 260; var b2 = c.createGain(); b2.gain.value = 140;
    w.br.connect(b1); w.br.connect(b2); b1.connect(w.nbp.frequency); b2.connect(w.sf.frequency);
    w.nodes.push(w.lp, ll, w.nbp, w.nam, w.nd, w.nl, w.sf, w.sam, w.sd, w.sl, b1, b2);
    [w.lfo, w.s1, w.s2, w.br].forEach(function (o) { o.start(); });
    w.srcs = [w.lfo, w.s1, w.s2, w.br, w.ns];
    w.last = ctx.currentTime;
    return w;
  }
  function whirrStop(w, t) {
    if (!w) return;
    w.srcs.forEach(function (s) { try { s.stop(t + 0.1); } catch (e) { /* ignore */ } });
    zombies.push({ at: t + 0.5, nodes: w.nodes });
  }

  function whirrUpdate(t, mix, logv, v) {
    if (mix < 0.004) {
      if (W) {
        W.out.gain.setTargetAtTime(0, t, 0.05);
        if (t - W.last > 1.5) { whirrStop(W, t); W = null; }
      }
      return;
    }
    if (!W) W = whirrStart();
    W.last = t;
    var x = Math.max(0, logv - 1.08), sat = x / (x + 10);
    var tc = 0.07;
    var lfoHz = 14 + 46 * (1 - Math.exp(-Math.max(0, v - 12) / 40));
    W.lfo.frequency.setTargetAtTime(lfoHz, t, tc);
    var dn = 0.42 - 0.18 * sat, ds = 0.3 - 0.12 * sat;
    W.nd.gain.setTargetAtTime(dn, t, tc); W.nam.gain.setTargetAtTime(1 - dn, t, tc);
    W.sd.gain.setTargetAtTime(ds, t, tc); W.sam.gain.setTargetAtTime(1 - ds, t, tc);
    W.nbp.frequency.setTargetAtTime(600 * Math.pow(2, 2.6 * sat), t, 0.1);
    W.sf.frequency.setTargetAtTime(450 + 3200 * sat, t, 0.1);
    var fund = 62 * Math.pow(2, 2.0 * sat);
    W.s1.frequency.setTargetAtTime(fund, t, 0.1);
    W.s2.frequency.setTargetAtTime(fund, t, 0.1);
    W.out.gain.setTargetAtTime(mix * 0.32 * (0.95 - 0.25 * sat), t, 0.06);
  }

  function shimmerUpdate(t, on) {
    if (!on) {
      if (Sh) {
        Sh.out.gain.setTargetAtTime(0, t, 0.2);
        if (t - Sh.last > 2) { Sh.srcs.forEach(function (s) { try { s.stop(t + 0.1); } catch (e) { /* ignore */ } }); zombies.push({ at: t + 0.5, nodes: Sh.nodes }); Sh = null; }
      }
      return;
    }
    if (!Sh) {
      var c = ctx, s = { nodes: [], srcs: [] };
      s.out = c.createGain(); s.out.gain.value = 0;
      s.out.connect(G.bus);
      var snd = c.createGain(); snd.gain.value = 0.5; s.out.connect(snd); snd.connect(G.revIn);
      s.nodes.push(s.out, snd);
      var fr = [1318.5, 1568, 1975.5, 2637], rt = [5.1, 6.3, 7.7, 4.3];
      for (var i = 0; i < fr.length; i++) {
        var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = fr[i]; o.detune.value = (i - 1.5) * 6;
        var g = c.createGain(); g.gain.value = 0.5;
        var l = c.createOscillator(); l.type = 'sine'; l.frequency.value = rt[i];
        var ld = c.createGain(); ld.gain.value = 0.45;
        l.connect(ld); ld.connect(g.gain);
        o.connect(g); g.connect(s.out);
        o.start(); l.start();
        s.srcs.push(o, l); s.nodes.push(g, ld);
      }
      Sh = s;
    }
    Sh.last = t;
    Sh.out.gain.setTargetAtTime(0.016, t, 0.2);
  }

  function windUpdate(t) {
    var p = (t - wind.stamp) > 0.22 ? 0 : wind.p;
    if (p <= 0.001) {
      if (Wd) {
        Wd.g.gain.setTargetAtTime(0, t, 0.04);
        if (t - Wd.last > 0.5) {
          try { Wd.x.stop(t + 0.05); } catch (e) { /* ignore */ }
          zombies.push({ at: t + 0.3, nodes: Wd.nodes }); Wd = null;
        }
      }
      return;
    }
    var c = ctx;
    if (!Wd) {
      var w = { nodes: [], next: -1 };
      w.x = c.createOscillator(); w.x.type = 'sawtooth';
      w.lp = c.createBiquadFilter(); w.lp.type = 'lowpass'; w.lp.Q.value = 3;
      w.g = c.createGain(); w.g.gain.value = 0;
      w.x.connect(w.lp); w.lp.connect(w.g); w.g.connect(G.bus);
      var sd = c.createGain(); sd.gain.value = 0.3; w.g.connect(sd); sd.connect(G.revIn);
      w.x.start();
      w.nodes.push(w.lp, w.g, sd);
      Wd = w;
    }
    Wd.last = t;
    Wd.x.frequency.setTargetAtTime(70 * Math.pow(2, p * 3.4), t, 0.04);
    Wd.lp.frequency.setTargetAtTime(300 + 2600 * p, t, 0.05);
    Wd.g.gain.setTargetAtTime(0.02 + 0.075 * p * p, t, 0.05);
    // crescendo of ratchet clicks
    var rate = 4 + 26 * p;
    if (Wd.next < 0 || Wd.next < t - 0.1) Wd.next = t + 0.01;
    var n = 0;
    while (Wd.next < t + LOOK && n < 4) {
      rclick(G.tickBus, Wd.next, 0.07 + 0.17 * p, 0.85 + 0.6 * p);
      Wd.next += 1 / rate; n++;
    }
    if (p > 0.97 && Wd.armed !== true) {
      Wd.armed = true;
      osc(G.tickBus, 'sine', 1760, t, 0.004, 0.25, 0.04);
    }
  }

  function quietAll(t) {
    whirrUpdate(t, 0, -Infinity, 0);
    shimmerUpdate(t, false);
    wind.p = 0;
    windUpdate(t);
  }

  /* ---------------------------------------------------------------- the frame driver */
  function heartLog(s) {
    var sim = I.sim;
    if (!sim || typeof sim.speed !== 'function' || !s) return -Infinity;
    var l;
    try {
      var sp = sim.speed(s, 'main', 0);
      if (sp && typeof sp.log10 === 'function') l = sp.log10();
      else { var n = +sp; l = n > 0 ? Math.log10(n) : -Infinity; }
      if (typeof sim.timeMul === 'function') {
        var tm = num(sim.timeMul(s, 'main'));
        if (tm > 0 && isFinite(tm)) l += Math.log10(tm);
      }
    } catch (e) { return -Infinity; }
    if (l !== l) return -Infinity;
    return l;
  }

  function schedTicks(s, t, v, pre, mix) {
    if (T.next < 0 || T.next < t - 0.06) {
      T.next = t + 0.01;
      if (!pre && v < 12) {
        var g0 = s.trains && s.trains.main && s.trains.main[0];
        if (g0 && g0.phase > 0 && g0.phase < 1) T.next = t + clamp((1 - g0.phase) / v, 0.01, 1.2);
      }
    }
    var interval = pre ? 1 / (8 * v) : 1 / v;
    var n = 0;
    while (T.next < t + LOOK && n < 4) {
      if (pre) {
        crankClick(T.next, v, (T.n8 & 7) === 0, mix);
        T.n8++;
      } else {
        T.par ^= 1;
        tickVoice(T.next, T.par, v, mix);
      }
      T.next += interval; n++;
    }
    if (T.next < t) T.next = t;
    // gentle phase lock to the visible Heart Gear
    if (!pre && v < 8 && T.next > t + LOOK && s.trains && s.trains.main && s.trains.main[0]) {
      var ph = s.trains.main[0].phase;
      if (ph >= 0 && ph < 1) {
        var err = (t + (1 - ph) / v) - T.next;
        err -= Math.round(err * v) / v;
        T.next += err * 0.02;
      }
    }
  }

  function frame(s, dtMs) {
    s = s || I.S;
    if (!ctx || !G) return;
    var st = s && s.settings;
    if (st) syncSettings(st);
    var t = ctx.currentTime;
    sweep(t);
    if (!enabled || !live()) {
      if (W || Sh || Wd) quietAll(t);
      T.next = -1;
      return;
    }
    if (dtMs > 400) T.next = -1;
    if (!s) return;

    var logv = heartLog(s);
    var v = logv === -Infinity ? 0 : Math.pow(10, Math.min(logv, 6));
    var pre = !s.pawl;
    var tickMix = pre ? 1 : 1 - smooth(8, 16, v);
    var whirrMix = pre ? 0 : smooth(9, 17, v);

    if (pre) {
      if (v >= 0.05) schedTicks(s, t, v, true, 0.55 + 0.45 * Math.min(v, 1));
      else { T.next = -1; T.n8 = 0; }
    } else if (tickMix > 0.02 && v > 0.01) {
      schedTicks(s, t, v, false, 0.85 * tickMix);
    } else T.next = -1;

    whirrUpdate(t, whirrMix, logv, v);

    var ow = s.overwind;
    shimmerUpdate(t, !!(ow && ow.active > 0));
    if (ow && ow.hold > 0 && !(ow.active > 0) && OW.hold > 0) {
      wind.p = clamp(ow.hold / OW.hold, 0, 1); wind.stamp = t;
    }
    windUpdate(t);
  }

  function windup(p) {
    p = clamp(+p || 0, 0, 1);
    if (!ctx || !G || !enabled || !live()) { wind.p = 0; return; }
    wind.p = p; wind.stamp = ctx.currentTime;
    if (p <= 0.001 && Wd) windUpdate(ctx.currentTime);
  }

  /* ---------------------------------------------------------------- haptics */
  var HAP = { tap: 8, buy: 12, big: [20, 30, 40], reset: [30, 40, 30, 40, 80], toll: 18, strike: [40, 50, 120] };
  var hapLast = -1e9;
  function haptic(kind) {
    try {
      if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
      var st = I.S && I.S.settings;
      if (st && !st.haptics) return false;
      var p = HAP[kind];
      if (p === undefined) return false;
      var n = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      if (n - hapLast < 40) return false;
      hapLast = n;
      navigator.vibrate(p);
      return true;
    } catch (e) { return false; }
  }
  I.haptic = haptic;

  /* ---------------------------------------------------------------- event wiring */
  var NO_BUY_SOUND = { pawl: 1, temper: 1, build: 1, golden: 1, rewind: 1, overhaul: 1, awaken: 1, journey: 1, dream: 1, leave: 1, warp: 1, setAuto: 1 };

  function subscribe() {
    if (subscribed || typeof I.on !== 'function') return;
    subscribed = true;
    var on = function (e, fn) {
      I.on(e, function (d) {
        if (I.S && I.S._offline) return;            // offline catch-up is silent
        try { fn(d || {}); } catch (err) { console.error('audio ' + e, err); }
      });
    };
    on('buy', function (d) {
      if (NO_BUY_SOUND[d.k]) return;
      if (d.k === 'ninth') { if (!d.auto) { play('ninth'); haptic('big'); } return; }      // it buys itself levels: those are silent
      var n = d.n === 'max' ? 100 : num(d.n);
      var man = manual();
      var name = !man ? 'buy' : n >= 100 ? 'max' : n >= 10 ? 'buy10' : 'buy';
      play(name, { k: d.k, n: n, auto: !man });
      if (man) haptic('buy');
    });
    on('pawl', function () { play('pawl'); haptic('big'); });
    on('gearUnlock', function (d) { var man = manual(); if (!man && quiet()) return; play('gearUnlock', { i: d.i, t: d.t, auto: !man }); if (man) haptic('buy'); });
    on('temper', function (d) { var man = manual(); if (!man && quiet()) return; play('temper', { tier: d.tier, i: d.i, auto: !man }); if (man) haptic('big'); });
    on('overwind', function (d) {
      if (d.on) { play('overwindRelease'); haptic('big'); } else play('overwindEnd');
    });
    on('reset', function (d) {
      if (d.auto && d.tier !== 'awaken' && quiet()) return;
      if (d.auto && d.tier === 'awaken') return;      // the Pendulum's own Awaken: the swing speaks for it, not the nine-second sunrise
      var lite = !!(d.gain && typeof d.gain.isZero === 'function' && d.gain.isZero());
      var man = manual(), o = { auto: !man };
      if (lite) { o.lite = true; play('rewind', o); }
      else if (d.tier === 'overhaul') play('overhaul', o);
      else if (d.tier === 'awaken') play('awaken', o);
      else play('rewind', o);
      if (man) haptic('reset');
    });
    on('build', function (d) {
      if (!manual() && quiet()) return;
      if (I.S && I.tower && I.tower.skipBuilds(I.S)) { if (manual()) play('buy', {}); return; }      // a click, not the fanfare of a scene that is not shown
      var idx = 0;
      if (BAL.PARTS) for (var i = 0; i < BAL.PARTS.length; i++) if (BAL.PARTS[i].id === d.part) idx = i;
      play('build', { idx: idx });
      haptic('reset');
    });
    on('vertebra', function (d) { play('vertebra', { n: d.n }); });
    on('challenge', function (d) {
      if (d.deep && (d.type === 'done' || d.type === 'start')) play('deep', { done: d.type === 'done' });
      if (d.type === 'done') { play('challengeDone'); haptic('big'); }
      else if (d.type === 'start') play('challengeStart');
      else if (d.type === 'exit') play('challengeExit');
    });
    on('golden', function (d) {
      if (d.type === 'spawn') play('golden');
      else if (d.type === 'tap') { play('goldenTap'); haptic('buy'); }
      else if (d.type === 'miss') play('goldenMiss');
    });
    on('buffEnd', function () { play('buffEnd'); });
    on('lucid', function () { play('lucid'); haptic('big'); });
    on('swing', function (d) { play(d.quarter ? 'quarter' : 'swing'); });   // no buzz: most swings are the Pendulum's. The Strike's bells are rung by the scene (21-fx)
    on('march', function (d) { if (manual() || !quiet()) play('march', { id: d.id }); });      // the Pendulum's own crossings are only seen
    on('comp', function (d) { play('handset', { vol: d.id ? 0.7 : 0.4 }); });
    on('peal', function (d) {
      if (d.type === 'start') play('challengeStart');
      else if (d.raised > 0) { play('challengeDone'); haptic('big'); } else play('challengeExit');
    });
    on('unlock', function () { play('unlock'); });
    on('ui', function (d) {
      if (d.type === 'tab') play('tab', { i: d.i });
      else if (d.type === 'deny') play('deny');
      else if (d.type === 'tap') { play('tap'); haptic('tap'); }
      else if (d.type === 'open') play('open');
      else if (d.type === 'close') play('close');
    });
  }

  /* ---------------------------------------------------------------- public API */
  function init() {
    wire();
    subscribe();
    return !!ctx;
  }

  /* test hook: attach an (Offline)AudioContext and skip the gesture/visibility gating */
  function attach(c) {
    ctx = c; testMode = true; unlocked = true;
    build();
    return G;
  }
  function tap() {
    if (!ctx || !G) return null;
    if (!G.analyser) {
      G.analyser = ctx.createAnalyser(); G.analyser.fftSize = 2048;
      G.clip.connect(G.analyser);
    }
    return G.analyser;
  }

  I.audio = {
    init: init,
    frame: frame,
    play: play,
    setEnabled: setEnabled,
    setVolume: setVolume,
    windup: windup,
    unlock: onGesture,
    tap: tap,
    names: NAMES,
    ready: function () { return !!ctx && live(); },
    context: function () { return ctx; },
    _attach: attach
  };

  wire();
  subscribe();
})(globalThis.IDOL = globalThis.IDOL || {});
