/* idol — Workshop tab. Lane: panel-workshop. Contract §6 (Layers API, actions), §8 (Shell, panels).
   Registers I.ui.panels.workshop: the Rewind card, the twelve Workshop upgrades, the Automation controls and a
   pointer to the Automaton. Everything is built once in mount(); update(s) only writes values that changed. */
(function (I) {
  'use strict';

  var ui = I.ui = I.ui || {};
  ui.panels = ui.panels || {};
  var doc = typeof document !== 'undefined' ? document : null;
  var B = I.BAL || {};
  var NS = 'http://www.w3.org/2000/svg';
  var errSeen = {};

  /* ---------- tiny helpers ---------- */
  function errOnce(tag, e) {
    if (errSeen[tag]) return;
    errSeen[tag] = 1;
    console.error('[idol/workshop ' + tag + ']', e);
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
  function setHtml(n, h) { if (n._ht !== h) { n._ht = h; n.innerHTML = h; } }
  function setAttr(n, k, v) { var c = '_a' + k; if (n[c] !== v) { n[c] = v; n.setAttribute(k, v); } }
  function setVar(n, prop, v) { var k = '_v' + prop; if (n[k] !== v) { n[k] = v; n.style.setProperty(prop, v); } }
  function nowMs() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }
  function num(x) { return x && typeof x.toNumber === 'function' ? x.toNumber() : Number(x) || 0; }
  function fmt(x, o) { return I.fmt ? I.fmt(x, o) : String(num(x)); }
  function fmtTime(x) { return I.fmtTime ? I.fmtTime(x) : Math.round(x) + 's'; }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function haptic(k) { try { if (I.haptic) I.haptic(k); } catch (e) { /* optional */ } }
  function emitUi(type) { try { I.emit('ui', { type: type }); } catch (e) { errOnce('emit', e); } }
  function uiIcon(name) { return ui.icon ? ui.icon(name) : ''; }
  function cur() { return I.S; }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

  /* ---------- SVG building blocks ---------- */
  /* toothed wheel outline: n trapezoid teeth between radii ri and ro; optional round hole */
  function gearD(cx, cy, ro, ri, n, hole) {
    var step = Math.PI * 2 / n, d = '', i, k, a, pts;
    for (i = 0; i < n; i++) {
      a = i * step - Math.PI / 2;
      pts = [[a - step * 0.31, ri], [a - step * 0.17, ro], [a + step * 0.17, ro], [a + step * 0.31, ri]];
      for (k = 0; k < 4; k++) {
        d += (i === 0 && k === 0 ? 'M' : 'L') + r2(cx + Math.cos(pts[k][0]) * pts[k][1]) + ' ' + r2(cy + Math.sin(pts[k][0]) * pts[k][1]);
      }
    }
    d += 'Z';
    if (hole) d += circleD(cx, cy, hole);
    return d;
  }
  function circleD(cx, cy, r) {
    return 'M' + r2(cx + r) + ' ' + r2(cy) + 'a' + r + ' ' + r + ' 0 1 0 ' + r2(-2 * r) + ' 0a' + r + ' ' + r + ' 0 1 0 ' + r2(2 * r) + ' 0Z';
  }
  /* a spoked wheel: toothed rim, round windows between the spokes, hub hole */
  function wheelD(cx, cy, ro, ri, n, windows, hub) {
    var d = gearD(cx, cy, ro, ri, n, hub), k, a, wr = ri * 0.3, wd = ri * 0.58;
    for (k = 0; k < windows; k++) {
      a = k * Math.PI * 2 / windows - Math.PI / 2;
      d += circleD(cx + Math.cos(a) * wd, cy + Math.sin(a) * wd, wr);
    }
    return d;
  }

  var SK = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"';
  function svg24(inner) { return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" ' + SK + '>' + inner + '</svg>'; }
  /* one inline icon per Workshop upgrade; unknown ids fall back to a plain gear */
  var WICON = {
    mainspring: svg24('<path d="M12 12a1 1 0 0 1 1 1a2 2 0 0 1-2 2a3 3 0 0 1-3-3a4 4 0 0 1 4-4a5 5 0 0 1 5 5a6 6 0 0 1-6 6a7 7 0 0 1-7-7"/><path d="M5 12c0-1.600.4-3 1.200-4.200M4 20.500h4"/>'),
    hand: svg24('<circle cx="12" cy="12" r="9"/><path d="M12 3.800v1.600M12 18.600v1.600M3.800 12h1.600M18.600 12h1.600"/><path d="M12 12V6.800M12 12l4 2.300"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>'),
    wound: svg24('<circle cx="7.200" cy="7.200" r="3.600"/><path d="M9.800 9.800 20 20M15.500 15.500l2.700-2.700M18.300 18.300l2.500-2.500"/>'),
    fineoil: svg24('<path d="M12 3.200c-3 4-5.600 6.800-5.600 10.400a5.600 5.600 0 0 0 11.200 0C17.600 10 15 7.200 12 3.200z"/><path d="M9.300 14.200a2.800 2.800 0 0 0 2.300 2.700"/>'),
    jewels: svg24('<path d="M7 4h10l4 5-9 11L3 9z"/><path d="M3 9h18M9.500 9 12 20l2.500-11L12 4zM7 4l2.500 5M17 4l-2.500 5"/>'),
    finecut: svg24('<path d="' + gearD(12, 12, 10.400, 8.600, 16, 0) + '"/><circle cx="12" cy="12" r="5.200"/><circle cx="12" cy="12" r="1.600"/>'),
    apprentice: svg24('<path d="M8.300 8.400C8.500 5.800 10 4.200 12 4.200s3.500 1.600 3.700 4.200"/><path d="M6.800 8.600h10.400"/><circle cx="12" cy="11.600" r="2.800"/><path d="M4.500 20.500c.6-3.800 3.600-6 7.500-6s6.900 2.200 7.500 6"/>'),
    twinbarrel: svg24('<ellipse cx="7.500" cy="6.400" rx="3.900" ry="1.600"/><path d="M3.600 6.400v11.200c0 .9 1.700 1.600 3.900 1.600s3.900-.7 3.900-1.600V6.400M3.600 11.800c0 .9 1.700 1.600 3.900 1.600s3.900-.7 3.900-1.600"/><ellipse cx="16.500" cy="6.400" rx="3.900" ry="1.600"/><path d="M12.600 6.400v11.200c0 .9 1.700 1.600 3.900 1.600s3.900-.7 3.900-1.600V6.400M12.600 11.800c0 .9 1.700 1.600 3.900 1.600s3.900-.7 3.900-1.600"/>'),
    cogmemory: svg24('<path d="' + gearD(12, 12, 5.400, 4, 8, 1.500) + '"/><path d="M20.200 12a8.200 8.200 0 1 1-2.600-6"/><path d="M20.800 3.800v3.800h-3.800"/>'),
    gilded: svg24('<path d="M11 3 13.100 9 19 11l-5.900 2L11 19 8.900 13 3 11l5.900-2z"/><path d="M18.500 14.500l.9 2.100 2.100.9-2.100.9-.9 2.100-.9-2.100-2.100-.9 2.100-.9z"/>'),
    annealing: svg24('<path d="M12 2.800c.7 3.400 5 5.200 5 10.200a5 5 0 0 1-10 0c0-2.200 1.100-3.700 2.200-4.800.1 1.700.8 2.400 1.500 2.800C10.400 8.200 11.400 5.800 12 2.800z"/><path d="M12 20.200a2.400 2.400 0 0 1-2.400-2.400c0-1.500 1.200-2.200 2.400-3.600 1.200 1.400 2.400 2.100 2.400 3.600A2.400 2.400 0 0 1 12 20.200z"/>'),
    drafting: svg24('<path d="M4 20.500 20.500 4 20.500 20.500z"/><path d="M8.800 20.500v-1.800M12.600 20.500v-3.200M16.400 20.500v-5M20.500 12.500l-2.200 2.200"/><circle cx="7.200" cy="7.200" r="2.600"/><path d="M7.200 4.600v5.200M4.600 7.200h5.200"/>'),
    lathe: svg24('<path d="M3 17.500h18M5 17.500V9.500h7v8"/><path d="M12 11.500h4.500l2-1.800v7.800"/><path d="M7.500 9.500V6.500h2.500v3M16.500 11.500v-3"/><circle cx="8.500" cy="13.500" r="1.200"/>'),
    starspring: svg24('<path d="M12 2.800 14 8l5.400.4-4.200 3.400 1.400 5.300L12 14.200 7.400 17.100l1.400-5.300L4.600 8.400 10 8z"/><path d="M12 20.500c-1.600 0-2.800-.6-2.800-1.600s1.200-1.600 2.800-1.600 2.800.6 2.800 1.600-1.200 1.600-2.800 1.600z"/>'),
    compound: svg24('<circle cx="5.600" cy="18" r="2.600"/><circle cx="11.200" cy="13" r="3.800"/><circle cx="18" cy="7" r="4.800"/><path d="M5.600 16.400v-.4M11.200 11.400v3.200M18 5v4"/>')
  };
  var FALLBACK_ICON = svg24('<path d="' + gearD(12, 12, 9.600, 7.600, 10, 2.800) + '"/>');
  var REWIND_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" ' + SK.replace('1.6', '2') + '><path d="M4.500 12a7.500 7.500 0 1 0 2.300-5.400"/><path d="M4.200 3.600v4.200h4.200"/><path d="M12 8.200V12l2.600 1.700"/></svg>';
  var CHEV_UP = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.500 7.800 6 4.200l3.500 3.600" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var CHEV_DOWN = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.500 4.200 6 7.800l3.500-3.600" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* hero motif: two meshed wheels turning against each other (periods keep the tooth ratio, so they stay meshed) */
  function heroCogs() {
    /* each wheel is its own <svg>, rotated as an element: a CSS transform on an SVG child is not composited in
       Chromium and forces a layout every frame, a transform on the <svg> box is */
    var big = wheelD(46, 54, 36, 30, 14, 5, 6.500), small = wheelD(94, 30, 22, 17.500, 8, 4, 4);
    function hub(id) { return '<radialGradient id="' + id + '" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#fff4cf"/><stop offset=".5" stop-color="#d9a441"/><stop offset="1" stop-color="#6e4612"/></radialGradient>'; }
    return '<div class="ws-cogs" aria-hidden="true">' +
      '<svg class="ws-spin-a" viewBox="9 17 74 74" focusable="false" style="left:' + (9 / 1.3) + '%;top:17%;width:' + (74 / 1.3) + '%;height:74%">' +
      '<defs><linearGradient id="ws-brass-a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4d27a"/><stop offset=".45" stop-color="#b8832f"/><stop offset="1" stop-color="#6e4612"/></linearGradient>' + hub('ws-hub-a') + '</defs>' +
      '<path d="' + big + '" fill="url(#ws-brass-a)" fill-rule="evenodd" stroke="#2a1a0a" stroke-width="1"/>' +
      '<circle cx="46" cy="54" r="11" fill="url(#ws-hub-a)" stroke="#2a1a0a" stroke-width="1"/><circle cx="46" cy="54" r="3.600" fill="#2a1a0a"/></svg>' +
      '<svg class="ws-spin-b" viewBox="71 7 46 46" focusable="false" style="left:' + (71 / 1.3) + '%;top:7%;width:' + (46 / 1.3) + '%;height:46%">' +
      '<defs><linearGradient id="ws-brass-b" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb08a"/><stop offset=".5" stop-color="#d17c35"/><stop offset="1" stop-color="#7a3a14"/></linearGradient>' + hub('ws-hub-b') + '</defs>' +
      '<g transform="rotate(-20 94 30)"><path d="' + small + '" fill="url(#ws-brass-b)" fill-rule="evenodd" stroke="#2a1a0a" stroke-width="1"/>' +
      '<circle cx="94" cy="30" r="7" fill="url(#ws-hub-b)" stroke="#2a1a0a" stroke-width="1"/><circle cx="94" cy="30" r="2.400" fill="#2a1a0a"/></g></svg>' +
      '</div>';
  }

  /* the sealed workshop: an arched door, banded and padlocked, light leaking from the seam, wheels turning in the dark */
  function sealedArt() {
    var w1 = gearD(34, 128, 26, 21, 12, 7), w2 = gearD(208, 130, 20, 16, 10, 5);
    return '<svg class="ws-sealed-art" viewBox="0 0 240 156" aria-hidden="true" focusable="false">' +
      '<defs>' +
      '<radialGradient id="ws-glow" cx=".5" cy=".62" r=".6"><stop offset="0" stop-color="#e2893b" stop-opacity=".5"/><stop offset=".6" stop-color="#8a5a1c" stop-opacity=".12"/><stop offset="1" stop-color="#8a5a1c" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="ws-door" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2a1d11"/><stop offset=".5" stop-color="#3a2916"/><stop offset="1" stop-color="#241810"/></linearGradient>' +
      '<linearGradient id="ws-band" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4a1f"/><stop offset=".5" stop-color="#3d2a12"/><stop offset="1" stop-color="#241808"/></linearGradient>' +
      '<linearGradient id="ws-lock" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe39a"/><stop offset=".5" stop-color="#c88d33"/><stop offset="1" stop-color="#7a4d14"/></linearGradient>' +
      '<linearGradient id="ws-seam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8" stop-opacity="0"/><stop offset=".5" stop-color="#ffcf6a" stop-opacity=".95"/><stop offset="1" stop-color="#ffcf6a" stop-opacity="0"/></linearGradient>' +
      '</defs>' +
      '<ellipse cx="120" cy="92" rx="118" ry="70" fill="url(#ws-glow)"/>' +
      '<path class="ws-wheel-l" d="' + w1 + '" fill="#1a120a" stroke="#6b4a1f" stroke-width="1.400" fill-rule="evenodd"/>' +
      '<path class="ws-wheel-r" d="' + w2 + '" fill="#1a120a" stroke="#6b4a1f" stroke-width="1.400" fill-rule="evenodd"/>' +
      '<path d="M58 146V74a62 62 0 0 1 124 0v72z" fill="url(#ws-door)" stroke="#8a5a1c" stroke-width="2"/>' +
      '<path d="M66 146V74a54 54 0 0 1 108 0v72" fill="none" stroke="#d9a441" stroke-opacity=".28" stroke-width="1"/>' +
      '<path d="M90 146V25M150 146V25" stroke="#0d0a07" stroke-opacity=".55" stroke-width="1.400"/>' +
      '<rect class="ws-seam" x="119" y="22" width="2" height="124" fill="url(#ws-seam)"/>' +
      '<path d="M58 80h124v14H58z" fill="url(#ws-band)" stroke="#0d0a07" stroke-width="1"/>' +
      '<path d="M58 118h124v14H58z" fill="url(#ws-band)" stroke="#0d0a07" stroke-width="1"/>' +
      '<g fill="#d9a441" fill-opacity=".75"><circle cx="68" cy="87" r="1.700"/><circle cx="90" cy="87" r="1.700"/><circle cx="150" cy="87" r="1.700"/><circle cx="172" cy="87" r="1.700"/>' +
      '<circle cx="68" cy="125" r="1.700"/><circle cx="90" cy="125" r="1.700"/><circle cx="150" cy="125" r="1.700"/><circle cx="172" cy="125" r="1.700"/></g>' +
      '<path d="M108 100V92a12 12 0 0 1 24 0v8" fill="none" stroke="#c9ccd1" stroke-width="4.400" stroke-linecap="round"/>' +
      '<path d="M108 100V92a12 12 0 0 1 24 0v8" fill="none" stroke="#6f7c89" stroke-width="1.200" stroke-linecap="round" stroke-opacity=".8"/>' +
      '<rect x="102" y="98" width="36" height="28" rx="5" fill="url(#ws-lock)" stroke="#2a1906" stroke-width="1.400"/>' +
      '<rect x="105" y="101" width="30" height="5" rx="2.500" fill="#fff4cf" fill-opacity=".35"/>' +
      '<circle cx="120" cy="110" r="3.600" fill="#2a1906"/><path d="M118.600 112h2.800l1 7h-4.800z" fill="#2a1906"/>' +
      '<g class="ws-motes" fill="#ffe9a8"><circle cx="112" cy="40" r="1.200"/><circle cx="130" cy="58" r="1"/><circle cx="116" cy="70" r=".9"/><circle cx="126" cy="30" r=".9"/></g>' +
      '<path d="M20 148h200" stroke="#8a5a1c" stroke-opacity=".5" stroke-width="1"/>' +
      '</svg>';
  }

  /* ---------- derived numbers ---------- */
  var INCOME_KEYS = { tick: 1, speed: 1, gain: 1, teeth: 1 };
  var MUL_LABEL = { tick: 'Ticks', speed: 'Gear speed', gain: 'Multiplier gain', teeth: 'Teeth', cogs: 'Cogs', goldFreq: 'Golden Cog rate', goldDur: 'Buff length', blueprints: 'Blueprints', trainSpeed: 'Body train speed' };

  function isIncome(def) {
    for (var k = 0; k < def.eff.length; k++) if (INCOME_KEYS[def.eff[k][0]]) return true;
    return false;
  }
  function effValue(def, lvl, s) {
    try {
      var v = def.eff[0][1](lvl, s);
      return v;
    } catch (e) { errOnce('eff', e); return null; }
  }
  /* what the upgrade is worth right now, in the manifest's own terms */
  function nowText(def, lvl, s) {
    if (def.max === 1) {
      var k1 = def.eff[0][0];
      if (lvl && (k1 === 'tick' || k1 === 'cogs')) {
        var v1 = effValue(def, lvl, s);
        return v1 == null ? '' : MUL_LABEL[k1] + ' ×' + fmt(v1);
      }
      return '';
    }
    if (!lvl) return 'Not yet fitted';
    var key = def.eff[0][0], v = effValue(def, lvl, s);
    if (v == null) return '';
    if (key === 'startTicks') return 'Start with ' + fmt(v) + ' Ticks';
    if (key === 'capAdd') return 'Gear cap +' + fmt(v);
    return (MUL_LABEL[key] || 'Effect') + ' ×' + fmt(v);
  }

  /* peak Cogs per minute of the current run, so the player can judge timing for themselves */
  var peak = { key: '', v: 0, t: 0 };
  function runKey(s) { var c = s.counts; return c.rewinds + ':' + c.overhauls + ':' + c.awakens; }
  function cogsPerMin(s, gain) {
    var t = s.time.rewind;
    if (!(t >= 5)) return null;
    return num(gain) / (t / 60);
  }
  function trackPeak(s, rate) {
    var key = runKey(s), t = s.time.rewind;
    if (peak.key !== key || t < peak.t) { peak.key = key; peak.v = 0; }
    peak.t = t;
    if (rate != null && rate > peak.v) peak.v = rate;
  }
  function fmtRate(r) {
    if (r == null) return '—';
    if (r >= 1000) return fmt(r);
    if (r >= 100) return String(Math.round(r));
    if (r >= 10) return (Math.round(r * 10) / 10).toFixed(1);
    return (Math.round(r * 100) / 100).toFixed(2);
  }

  /* ---------- Rewind confirm dialog ---------- */
  function listHtml(items) {
    return '<ul>' + items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
  }
  function confirmNode(s, gain) {
    var M = I.mods(s), lost = ['Your Ticks, and the multiplier on every gear', 'Gear levels and cascade teeth'], kept = [];
    if (M.keepGlobals) kept.push('Your global upgrades (Bell, Ratchet, Oil, Escapement)'); else lost.push('Global upgrades: Bell, Ratchet, Oil, Escapement');
    if (M.keepTemper) kept.push('Tempered metal'); else lost.push('Tempered metal');
    lost.push('The Overwind charge');
    if (M.keepLvl > 0) kept.push('Gear levels up to ' + fmt(M.keepLvl, { int: true }));
    kept.push('All your Cogs, plus the ' + fmt(gain, { int: true }) + ' you earn now');
    kept.push('Every Workshop upgrade');
    kept.push('The Ratchet Pawl');
    kept.push('Blueprints, body parts and everything beyond');
    var starts = [];
    if (M.startGears > 0) starts.push('the first ' + plural(num(M.startGears), 'gear') + ' at level 10');
    if (num(M.startTicks) > 0) starts.push(fmt(M.startTicks) + ' Ticks in the barrel');
    var n = el('div', 'ws-confirm');
    n.innerHTML = '<p class="ws-c-lead">Wind everything back to the start and strike <b>' + esc(fmt(gain, { int: true })) + ' Cogs</b> from the Ticks you earned this run.</p>' +
      '<div class="ws-c-h ws-c-lost">Goes back to the start</div>' + listHtml(lost) +
      '<div class="ws-c-h ws-c-kept">Stays with you</div>' + listHtml(kept) +
      (starts.length ? '<p class="ws-c-note">You begin the next run with ' + esc(starts.join(' and ')) + '.</p>' : '') +
      '<p class="ws-c-note">This reminder appears for your first three Rewinds.</p>';
    return n;
  }

  /* ---------- automation definitions ---------- */
  var AUTO_ROWS = [
    { key: 'temper',   flag: 'autoTemper',   title: 'Auto-Temper',       what: 'Tempers any gear at its level cap' },
    { key: 'trains',   flag: 'autoTrains',   title: 'Train auto-buyer',  what: 'Buys body-train gears', timed: true },
    { key: 'parts',    flag: 'autoParts',    title: 'Part auto-builder', what: 'Builds each part as soon as you can afford it' },
    { key: 'chambers', flag: 'autoChambers', title: 'Chamber auto-buyer', what: 'Buys Heart Chambers with Pulse, cheapest first' },
    { key: 'rewind',   flag: 'autoRewind',   title: 'Auto-Rewind',       reset: true, noun: 'Cogs',       verb: 'Rewind' },
    { key: 'overhaul', flag: 'autoOverhaul', title: 'Auto-Overhaul',     reset: true, noun: 'Blueprints', verb: 'Overhaul', goal: true }
  ];
  var GAIN_LADDER = [1, 1.5, 2, 3, 5, 10, 25, 100, 1e3, 1e4, 1e6, 1e9];
  var TIME_LADDER = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400];
  /* an Overhaul every few seconds soft-locks the run before the Legs, so its interval starts at AUTO_OH_TIME_MIN */
  var OH_TIME_MIN = B.AUTO_OH_TIME_MIN || 300;
  var TIME_LADDER_OH = TIME_LADDER.filter(function (v) { return v >= OH_TIME_MIN; });
  var GAIN_PRESETS = [2, 5, 10, 100];
  var TIME_PRESETS = { rewind: [30, 60, 300, 900], overhaul: [OH_TIME_MIN, 900] };
  var DEFAULT_VALUE = { rewind: { gain: 2, time: 60 }, overhaul: { gain: 2, time: OH_TIME_MIN } };
  var memo = { rewind: { gain: 2, time: 60 }, overhaul: { gain: 2, time: OH_TIME_MIN } };
  var RULE_SUB = 'Overhauls for you, by the rule below.';

  function ladderStep(ladder, v, dir) {
    var i;
    if (dir > 0) { for (i = 0; i < ladder.length; i++) if (ladder[i] > v * 1.0000001) return ladder[i]; return ladder[ladder.length - 1]; }
    for (i = ladder.length - 1; i >= 0; i--) if (ladder[i] < v / 1.0000001) return ladder[i];
    return ladder[0];
  }
  function fmtValue(mode, v) { return mode === 'time' ? fmtTime(v) : '×' + fmt(v); }
  function intervalText(M, s) {
    var iv = s && I.layers && I.layers.autoInterval ? I.layers.autoInterval(s) : Math.max(B.STEP || 0.05, (B.AUTO_INTERVAL || 1) * M.autoInt);
    var t = iv < 10 ? iv.toFixed(2) : String(Math.round(iv * 10) / 10);
    return 'every ' + t + ' s' + (M.autoBulk ? ' · bulk' : '');
  }

  /* ---------- the auto-Overhaul readout: what the rule is waiting for (L.ohRule is the only source) ---------- */
  function mmss(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), r = sec % 60, p = function (n) { return (n < 10 ? '0' : '') + n; };
    if (m >= 60) return Math.floor(m / 60) + ':' + p(m % 60) + ':' + p(r);
    return m + ':' + p(r);
  }
  function durText(sec) {
    sec = Math.max(0, Math.round(sec));
    if (sec < 60) return sec + ' s';
    var m = Math.round(sec / 60);
    if (m < 60) return m + ' m';
    return Math.floor(m / 60) + ' h ' + (m % 60) + ' m';
  }
  ui.durText = durText;
  /* ---------- the auto-Overhaul readout box: one implementation, two places (the Workshop row and the Overhaul card) ---------- */
  /* The box has a fixed height in every mode, state and width (see .oh-box in 33-workshop.css): a status line, three checklist
     slots, one warning slot. A slot with nothing to say stays, empty. The percentage is rounded, but never across the trigger line, here and on the card. */
  function pacePct(p) {
    var f = Math.round((B.AUTO_OH_PACE_FRAC || 0.8) * 100), n = Math.round(p * 100);
    if (p < (B.AUTO_OH_PACE_FRAC || 0.8)) n = Math.min(n, f - 1);        // 79.6% reads 79%, never "80%" next to a met "below 80%"
    else n = Math.max(n, f);
    return Math.min(100, Math.max(0, n));
  }
  ui.pacePct = pacePct;
  /* the trigger is a payout of AUTO_OH_DOUBLE x the Blueprints held (which leaves three times as many): say what it pays, not "doubles" */
  function holdWhat(s) { return I.layers.ohEarned(s) ? 'this climb earned' : 'you hold'; }          // L.ohBase
  function holdText(s) { return (B.AUTO_OH_DOUBLE === 2 ? 'Pays twice what ' : 'Pays \u00d7' + B.AUTO_OH_DOUBLE + ' what ') + holdWhat(s); }
  /* { on, state, head, items: [{ met, lab, val }], warn } for the auto-Overhaul rule as the player has it set, switch on or not; null without the Reach grant */
  function ohView(s) {
    var r = null;
    try { r = I.layers && I.layers.ohRule ? I.layers.ohRule(s, { asIf: true }) : null; } catch (e) { errOnce('ohRule', e); }
    if (!r || r.state === 'off') return null;                    // under asIf, 'off' only means no Reach grant
    var on = s.auto.overhaul.on === true, off = on ? '' : 'Off. ';
    var v = { on: on, state: r.state, head: '', items: [], warn: '' };
    if (r.state === 'journey') v.head = on ? 'Paused during a Journey.' : off + 'It would pause during a Journey.';
    else if (r.state === 'locked') {
      var lk = fmt(I.BN.pow10(B.OVERHAUL_AT_E)) + ' Ticks this run (now ' + fmt(s.tot.ticksOverhaul) + ').';
      v.head = on ? 'Waiting for ' + lk : off + 'It would wait for ' + lk;
    }
    else if (r.state === 'cap') v.head = on ? 'Holding: the Ticks are at the limit. Awaken is ready.' : off + 'It would hold: the Ticks are at the limit. Awaken is ready.';
    else if (r.state === 'overwind') v.head = on ? 'Ready to Overhaul. Waiting for the Overwind to finish.' : off + 'It would fire now, but wait for the Overwind to finish.';
    else if (r.mode === 'goal') {
      var c = r.conds, part = c[0], dbl = c[1], pc = c[2];
      if (r.state === 'due') {                                   // say it outright: with the switch off this is the answer to "what would it do now"
        var met = c.filter(function (x) { return x.met; });
        var why = met.length > 1 ? met.length + ' of these are met.'
          : met[0].id === 'part' ? 'it finishes the ' + (part.partName || 'next part') + '.'
          : met[0].id === 'double' ? 'it ' + holdText(s).toLowerCase() + '.'
          : 'the pace is below ' + Math.round(pc.frac * 100) + '%.';
        v.head = on ? 'Overhauling now: ' + why : off + 'It would Overhaul now: ' + why;
      } else v.head = on ? 'Waiting on any one of these:' : off + 'It would fire on any one of these:';
      v.items.push({ met: part.met, lab: part.partName ? 'Finishes the ' + part.partName + ':' : 'Finishes the next part:',
        val: !part.partName ? 'none left to build' : part.needs ? 'this run pays +' + fmt(part.pays) + ', needs +' + fmt(part.needs) : 'you already hold enough' });
      v.items.push({ met: dbl.met, lab: holdText(s) + ':', val: 'needs +' + fmt(dbl.needs) });
      v.items.push({ met: pc.met, lab: 'Pace:', val: !pc.armed ? 'checked from ' + mmss(pc.min) + ', run ' + mmss(pc.clock)
        : pc.pace == null ? 'measuring (fires below ' + Math.round(pc.frac * 100) + '%)'
        : pacePct(pc.pace) + '% of this run\'s best (fires below ' + Math.round(pc.frac * 100) + '%)' });
    } else if (r.mode === 'gain') {
      v.head = r.state === 'due' ? (on ? 'Overhauling now.' : off + 'It would Overhaul now.') : on ? 'Waiting on this:' : off + 'It would fire on this:';
      v.items.push({ met: r.gain.gte(r.firesAt), lab: 'Payout:', val: 'this run pays +' + fmt(r.gain) + ', needs +' + fmt(r.firesAt) });
    } else {
      v.head = r.state === 'due' ? (on ? 'Overhauling now.' : off + 'It would Overhaul now.') : on ? 'Waiting on this:' : off + 'It would fire on this:';
      v.items.push({ met: r.timeLeft === 0, lab: 'Timer:', val: r.timeLeft == null ? 'no interval set' : 'fires in ' + mmss(r.timeLeft) + ', this run pays +' + fmt(r.gain) });
    }
    if (r.long && r.usual != null) v.warn = 'Last Overhaul ' + durText(r.clock) + ' ago · usually ' + durText(r.usual);
    return v;
  }
  function ohBoxBuild() {
    var n = el('div', 'oh-box');
    n.innerHTML = '<p class="oh-head"></p><ul class="oh-items"></ul><p class="oh-warn"></p>';
    var b = { node: n, head: n.querySelector('.oh-head'), warn: n.querySelector('.oh-warn'), items: [] };
    var ul = n.querySelector('.oh-items');
    for (var k = 0; k < 3; k++) {
      var li = el('li', 'oh-item is-empty');
      li.innerHTML = '<i class="oh-mark" role="img" aria-label="Not met"></i><p class="oh-txt"><b class="oh-lab"></b> <span class="oh-val"></span></p>';
      ul.appendChild(li);
      b.items.push({ li: li, mark: li.querySelector('.oh-mark'), lab: li.querySelector('.oh-lab'), val: li.querySelector('.oh-val') });
    }
    return b;
  }
  /* writes only what changed; returns false when the rule has no readout (no Reach grant) */
  function ohBoxUpdate(b, s) {
    var v = ohView(s);
    if (!v) return false;
    setCls(b.node, 'is-off', !v.on);
    setText(b.head, v.head);
    for (var k = 0; k < b.items.length; k++) {
      var it = b.items[k], d = v.items[k];
      setCls(it.li, 'is-empty', !d);
      setCls(it.li, 'is-met', !!(d && d.met));
      setText(it.lab, d ? d.lab : ''); setText(it.val, d ? d.val : '');
      setAttr(it.mark, 'aria-label', d && d.met ? 'Met' : 'Not met');
    }
    setText(b.warn, v.warn);
    return true;
  }
  ui.ohBox = { build: ohBoxBuild, update: ohBoxUpdate, view: ohView };

  function setAuto(key, patch) {
    var s = cur();
    if (!s) return false;
    var ok = false;
    try { ok = !!I.act(s, { k: 'setAuto', key: key, patch: patch }); } catch (e) { errOnce('setAuto', e); }
    return ok;
  }

  /* ====================================================================== */
  /* the panel                                                              */
  /* ====================================================================== */
  var P = {};
  var R = null;               // DOM references, filled in mount()
  var cards = [];             // one per BAL.WORKSHOP entry
  var mwCards = [];           // one per BAL.MASTERWORKS entry
  var autoRows = [];
  var offReset = null;

  /* ---------- Rewind hero ---------- */
  function buildHero() {
    var hero = el('section', 'ws-hero');
    hero.setAttribute('aria-label', 'Rewind');
    hero.innerHTML =
      '<div class="ws-hero-glow"></div>' +
      '<div class="ws-hero-cogs">' + heroCogs() + '</div>' +
      '<div class="ws-eyebrow">Rewind</div>' +
      '<h2 class="ws-hero-title">Rewind the mechanism</h2>' +
      '<p class="ws-hero-text">Wind it all back to the start and strike Cogs from the Ticks you earned. Cogs buy lasting upgrades below.</p>' +
      '<div class="ws-tiles">' +
        '<div class="ws-tile ws-tile-cogs"><span class="ws-tile-k">Your Cogs</span><span class="ws-tile-v"><span class="ws-tile-ico res-cogs">' + uiIcon('cogs') + '</span><b class="num ws-have"></b></span></div>' +
        '<div class="ws-tile ws-tile-gain"><span class="ws-tile-k">On Rewind</span><span class="ws-tile-v"><span class="ws-tile-ico res-cogs">' + uiIcon('cogs') + '</span><b class="num ws-gain"></b></span></div>' +
      '</div>' +
      '<div class="ws-req">' +
        '<div class="ws-req-row"><span class="ws-req-k">Ticks this run</span><span class="ws-req-v num"></span></div>' +
        '<div class="ws-bar"><i></i></div>' + barScale() +
      '</div>' +
      '<button type="button" class="ws-rewind"><span class="ws-rw-ico">' + REWIND_ICON + '</span><span class="ws-rw-main">Rewind</span><span class="ws-rw-sub num"></span></button>' +
      '<div class="ws-timing">' +
        '<div class="ws-tile ws-tile-sm"><span class="ws-tile-k">This run</span><span class="ws-tile-v"><b class="num ws-time"></b></span><span class="ws-tile-s">since the last Rewind</span></div>' +
        '<div class="ws-tile ws-tile-sm"><span class="ws-tile-k">Cogs per minute</span><span class="ws-tile-v"><b class="num ws-cpm"></b><span class="ws-trend"></span></span><span class="ws-tile-s num ws-peak"></span></div>' +
      '</div>';
    R.hero = hero;
    R.have = hero.querySelector('.ws-have');
    R.gain = hero.querySelector('.ws-gain');
    R.req = hero.querySelector('.ws-req');
    R.reqV = hero.querySelector('.ws-req-v');
    R.bar = hero.querySelector('.ws-bar i');
    R.rw = hero.querySelector('.ws-rewind');
    R.rwSub = hero.querySelector('.ws-rw-sub');
    R.time = hero.querySelector('.ws-time');
    R.cpm = hero.querySelector('.ws-cpm');
    R.trend = hero.querySelector('.ws-trend');
    R.peak = hero.querySelector('.ws-peak');
    R.timing = hero.querySelector('.ws-timing');
    var swap = document.createElement('div');
    swap.className = 'ws-swap';
    R.req.parentNode.insertBefore(swap, R.req);
    swap.appendChild(R.req); swap.appendChild(R.timing);
    R.gainTile = hero.querySelector('.ws-tile-gain');
    bindPlain(R.rw, onRewind);
    return hero;
  }

  /* simple press-and-release button: fires on pointer up, never on a scroll swipe */
  function bindPlain(b, fn) {
    var down = false, sx = 0, sy = 0;
    b.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      down = true; sx = e.clientX; sy = e.clientY;
      b.classList.add('is-pressed');
    });
    b.addEventListener('pointermove', function (e) {
      if (down && Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 14) { down = false; b.classList.remove('is-pressed'); }
    });
    function cancel() { down = false; b.classList.remove('is-pressed'); }
    b.addEventListener('pointercancel', cancel);
    b.addEventListener('pointerleave', cancel);
    b.addEventListener('pointerup', function () { if (!down) return; cancel(); fn(); });
    b.addEventListener('click', function (e) { if (e.detail === 0) fn(); });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function doRewind() {
    var s = cur();
    if (!s) return;
    var ok = false;
    try { ok = !!I.act(s, { k: 'rewind' }); } catch (e) { errOnce('rewind', e); }
    if (ok) { haptic('reset'); peak.v = 0; }
    else { emitUi('deny'); haptic('tap'); }
    P.update(s);
  }
  function onRewind() {
    var s = cur();
    if (!s) return;
    var can = false;
    try { can = !!I.can(s, { k: 'rewind' }); } catch (e) { errOnce('can', e); }
    if (!can) {
      emitUi('deny'); haptic('tap');
      R.rw.classList.remove('is-deny'); void R.rw.offsetWidth; R.rw.classList.add('is-deny');
      return;
    }
    if (s.counts.rewinds < 3 && ui.modal) {
      var gain = I.layers.cogGain(s);
      ui.modal({
        title: 'Rewind the mechanism?',
        node: confirmNode(s, gain),
        buttons: [
          { label: 'Not yet', kind: 'ghost' },
          { label: 'Rewind', kind: 'danger', onTap: function () { doRewind(); } }
        ]
      });
      return;
    }
    doRewind();
  }

  function updateHero(s, M) {
    var canR = I.layers.canRewind(s), gain = I.layers.cogGain(s);
    var rate = canR ? cogsPerMin(s, gain) : null;
    trackPeak(s, rate);
    setText(R.have, fmt(s.res.cogs));
    setText(R.gain, canR ? '+' + fmt(gain, { int: true }) : '+0');
    setCls(R.gainTile, 'is-ready', canR);
    setCls(R.hero, 'is-ready', canR);
    /* the requirement bar and the timing tiles share one cell (see .ws-swap): the card keeps its height across Rewinds */
    if (R.req.hidden) R.req.hidden = false;
    if (R.timing.hidden) R.timing.hidden = false;
    setCls(R.req, 'is-off', canR);
    setCls(R.timing, 'is-off', !canR);
    if (!canR) {
      var T = s.tot.ticksRewind, need = B.REWIND_AT, f = 0;
      if (!T.isZero() && T.log10() > 0) f = clamp01(T.log10() / Math.log10(need));
      f = Math.round(f * 500) / 500;
      if (R.bar._f !== f) { R.bar._f = f; R.bar.style.transform = 'scaleX(' + f + ')'; }
      setText(R.reqV, fmt(T) + ' / ' + fmt(need));
      setText(R.rwSub, 'needs ' + fmt(need) + ' Ticks');
    } else {
      setText(R.time, fmtTime(s.time.rewind));
      setText(R.cpm, fmtRate(rate));
      if (rate == null) {
        setText(R.peak, 'measuring…'); setHtml(R.trend, '');
      } else {
        var past = peak.v > 0 && rate < peak.v * 0.92;
        setText(R.peak, (past ? 'below peak ' : 'peak ') + fmtRate(peak.v));
        setHtml(R.trend, past ? CHEV_DOWN : CHEV_UP);
        setCls(R.trend, 'is-down', past);
        setAttr(R.trend, 'aria-label', past ? 'Below this run’s peak' : 'At or near this run’s peak');
      }
      setText(R.rwSub, '+' + fmt(gain, { int: true }) + ' Cogs');
    }
    setCls(R.rw, 'is-off', !canR);
    setAttr(R.rw, 'aria-disabled', canR ? 'false' : 'true');
  }

  /* ---------- sealed state ---------- */
  function buildSealed() {
    var n = el('section', 'ws-sealed');
    n.innerHTML = sealedArt() +
      '<h2 class="ws-sealed-title">The Workshop is sealed</h2>' +
      '<div class="ws-sealed-req"><span class="ws-sealed-ico res-ticks">' + uiIcon('ticks') + '</span><span class="ws-sealed-need">Earn <b class="num">' + esc(fmt(B.REWIND_AT)) + '</b> Ticks in a single run</span></div>' +
      '<div class="ws-req"><div class="ws-req-row"><span class="ws-req-k">Ticks this run</span><span class="ws-req-v num"></span></div><div class="ws-bar"><i></i></div>' + barScale() + '</div>' +
      '<p class="ws-sealed-text">Behind the door hang ' + esc(plural(B.WORKSHOP ? B.WORKSHOP.length : 12, 'drawer')) + ' of tools, paid for in Cogs. Your first Rewind strikes the key.</p>';
    R.sealed = n;
    R.sBar = n.querySelector('.ws-bar i');
    R.sV = n.querySelector('.ws-req-v');
    return n;
  }
  /* The bar is logarithmic (each third is a thousandfold), so it carries a labelled scale. */
  function barScale() {
    var needE = Math.log10(B.REWIND_AT), h = '<div class="ws-scale" aria-hidden="true">';
    for (var k = 3; k < needE - 0.5; k += 3) h += '<span style="left:' + (k / needE * 100).toFixed(2) + '%">' + esc(String(fmt(Math.pow(10, k))).replace('.00', '')) + '</span>';
    return h + '</div>';
  }
  function updateSealed(s) {
    var T = s.tot.ticksRewind, f = 0;
    if (!T.isZero() && T.log10() > 0) f = clamp01(T.log10() / Math.log10(B.REWIND_AT));
    f = Math.round(f * 500) / 500;
    if (R.sBar._f !== f) { R.sBar._f = f; R.sBar.style.transform = 'scaleX(' + f + ')'; }
    setText(R.sV, fmt(T) + ' / ' + fmt(B.REWIND_AT));
  }

  /* ---------- Workshop cards ---------- */
  function buildCard(def) {
    var n = el('div', 'ws-item is-poor');
    n.setAttribute('data-id', def.id);
    n.tabIndex = 0;
    n.setAttribute('role', 'button');
    n.setAttribute('aria-label', def.name);
    var inc = isIncome(def);
    n.innerHTML =
      '<div class="ws-item-top"><span class="ws-medal">' + (WICON[def.id] || FALLBACK_ICON) + '</span>' +
      '<span class="ws-item-name"></span></div>' +
      '<div class="ws-pips"><span class="ws-pipbar"></span><span class="ws-lvl num"></span></div>' +
      '<div class="ws-item-desc"></div>' +
      '<div class="ws-item-now"></div>' +
      '<div class="ws-item-foot"><span class="ws-cost"><span class="ws-cost-ico"></span><b class="num ws-cost-amt"></b></span>' +
      '<span class="ws-pct num" hidden><b></b><em>Ticks/s</em></span></div>' +
      '<i class="ws-sliver"><u></u></i>';
    var c = {
      def: def, node: n, income: inc, lvl: -1, state: '', ico: '',
      name: n.querySelector('.ws-item-name'), pipbar: n.querySelector('.ws-pipbar'), lvlTxt: n.querySelector('.ws-lvl'),
      desc: n.querySelector('.ws-item-desc'), now: n.querySelector('.ws-item-now'),
      costIco: n.querySelector('.ws-cost-ico'), cost: n.querySelector('.ws-cost-amt'),
      pct: n.querySelector('.ws-pct'), pctB: n.querySelector('.ws-pct b'), pctU: n.querySelector('.ws-pct em'), pctUnit: null, foot: n.querySelector('.ws-item-foot'), sliver: n.querySelector('.ws-sliver u'),
      pips: [], pctAt: 0, pctRev: -1, pctVal: null
    };
    c.name.textContent = def.name;
    c.desc.textContent = def.desc;
    var finite = def.max <= 24;
    if (finite) {
      for (var k = 0; k < def.max; k++) { var p = el('i', 'ws-pip'); c.pips.push(p); c.pipbar.appendChild(p); }
      if (def.max === 1) c.pipbar.classList.add('is-single');
    } else {
      c.pipbar.hidden = true;
    }
    c.finite = finite;
    bindCard(c);
    return c;
  }

  /* press, hold-to-repeat (multi-level upgrades only), keyboard. Buys on release so a scroll swipe never buys. */
  function bindCard(c) {
    var n = c.node, def = c.def, multi = def.max !== 1;
    var down = false, holdT = 0, repT = 0, repeating = false, sx = 0, sy = 0, burst = 0;
    function action() { return { k: 'workshop', id: def.id }; }
    function deny() {
      emitUi('deny'); haptic('tap');
      n.classList.remove('is-deny'); void n.offsetWidth; n.classList.add('is-deny');
    }
    function fire(isRepeat) {
      var s = cur(), ok = false;
      if (!s) return false;
      try { ok = !!I.act(s, action()); } catch (e) { errOnce('buy', e); }
      if (ok) {
        if (!isRepeat || burst++ % 4 === 0) haptic('buy');
        n.classList.remove('is-bought'); void n.offsetWidth; n.classList.add('is-bought');
        P.update(s);
      } else {
        deny();
        if (isRepeat) { clearInterval(repT); repT = 0; }
      }
      return ok;
    }
    function stop() {
      down = false;
      clearTimeout(holdT); clearInterval(repT);
      holdT = 0; repT = 0;
      n.classList.remove('is-pressed');
    }
    n.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      down = true; repeating = false; burst = 0;
      sx = e.clientX; sy = e.clientY;
      n.classList.add('is-pressed');
      clearTimeout(holdT); clearInterval(repT);
      if (!multi) return;
      holdT = setTimeout(function () {
        holdT = 0;
        if (!down) return;
        repeating = true;
        if (fire(true)) repT = setInterval(function () { if (!n.isConnected || n.offsetParent === null) { stop(); return; } fire(true); }, 110);
      }, 350);
    });
    n.addEventListener('pointermove', function (e) {
      if (down && Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 14) stop();
    });
    n.addEventListener('pointerup', function () {
      if (!down) return;
      var was = repeating;
      stop();
      if (!was) fire(false);
    });
    n.addEventListener('pointercancel', stop);
    n.addEventListener('pointerleave', stop);
    n.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    n.addEventListener('click', function (e) { if (e.detail === 0) fire(false); });
    n.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) fire(false); }
    });
  }

  function updateCard(c, s) {
    var def = c.def, a = { k: 'workshop', id: def.id }, info, cost = null, can = false, state;
    var lvl = s.workshop[def.id] || 0;
    try { info = I.info(s, a); } catch (e) { errOnce('info', e); info = null; }
    info = info || { n: 1, max: false, locked: null };
    try { cost = I.costOf(s, a); } catch (e1) { errOnce('costOf', e1); }
    if (!info.max && !info.locked) { try { can = !!I.can(s, a); } catch (e2) { errOnce('can', e2); } }
    state = info.max ? 'max' : info.locked ? 'locked' : can ? 'afford' : 'poor';
    if (c.state !== state) {
      c.state = state;
      ['afford', 'poor', 'max', 'locked'].forEach(function (k) { c.node.classList.toggle('is-' + k, k === state); });
      c.node.setAttribute('aria-disabled', state === 'afford' ? 'false' : 'true');
    }
    /* level and pips */
    if (c.lvl !== lvl) {
      var grew = c.lvl >= 0 && lvl > c.lvl;
      if (c.finite) {
        for (var k = 0; k < c.pips.length; k++) {
          var on = k < lvl;
          if (c.pips[k]._on !== on) {
            c.pips[k]._on = on;
            c.pips[k].classList.toggle('is-on', on);
            if (on && grew) { c.pips[k].classList.remove('is-new'); void c.pips[k].offsetWidth; c.pips[k].classList.add('is-new'); }
          }
        }
      }
      c.lvl = lvl;
    }
    var lvlText = def.max === 1 ? (lvl ? 'Owned' : 'Not owned') : c.finite ? lvl + '/' + def.max : 'Lv ' + fmt(lvl, { int: true });
    setText(c.lvlTxt, lvlText);
    setText(c.now, nowText(def, lvl, s));
    setCls(c.node, 'is-owned', lvl > 0);

    /* cost slot */
    var ico = '', amt = '';
    if (state === 'max') { ico = 'check'; amt = 'MAX'; }
    else if (state === 'locked') { ico = 'lock'; amt = 'Sealed'; }
    else if (cost && cost.amt != null) { ico = cost.res || 'cogs'; amt = fmt(cost.amt, { int: true }); }
    if (c.ico !== ico) { c.ico = ico; c.costIco.innerHTML = ico ? uiIcon(ico) : ''; c.costIco.className = 'ws-cost-ico' + (ico ? ' res-' + (ico === 'check' ? 'check' : ico) : ''); }
    setText(c.cost, amt);

    /* exact +x% Ticks/s, throttled; always shown while the item can be bought */
    var wantPct = state === 'afford' || state === 'poor';
    var pctShown = false;
    if (wantPct && I.econ && (I.econ.effect || I.econ.pct)) {
      var t = nowMs();
      if (c.pctRev !== s._rev || t - c.pctAt > 250) {
        c.pctRev = s._rev; c.pctAt = t;
        try {
          if (I.econ.effect) { var ef = I.econ.effect(s, a); c.pctVal = ef.pct; c.pctUnit = ef.unit; }
          else { c.pctVal = I.econ.pct(s, a); c.pctUnit = 'Ticks/s'; }
        } catch (e3) { errOnce('pct', e3); c.pctVal = null; }
      }
      var p = c.pctVal;
      if (p != null && p !== 0 && I.fmtPct) {   // every buyable shows its exact figure; a flat 0 (Annealing's cap, Gilded Luck) shows none (CONTRACT §6)
        pctShown = true;
        setText(c.pctB, I.fmtPct(p).replace(/^-/, '\u2212'));
        setText(c.pctU, c.pctUnit || 'Ticks/s');
        setCls(c.foot, 'is-long', (c.pctUnit || 'Ticks/s').length > 9 || String(amt).length > 6);   // e-notation prices squeeze the unit too
        setCls(c.pct, 'is-zero', !p);
        setCls(c.pct, 'is-neg', p < 0);
      }
    }
    setHidden(c.pct, !pctShown);

    /* progress sliver while unaffordable */
    var frac = 0;
    if (state === 'poor' && cost && cost.amt != null && s.res[cost.res] && !s.res[cost.res].isZero()) {
      try { frac = s.res[cost.res].div(cost.amt).toNumber(); } catch (e4) { frac = 0; }
      if (!(frac > 0)) frac = 0;
      if (frac > 1) frac = 1;
    }
    frac = Math.round(frac * 200) / 200;
    if (c.sliver._f !== frac) { c.sliver._f = frac; c.sliver.style.transform = 'scaleX(' + frac + ')'; }
  }

  /* ---------- Masterworks: the Workshop's second act ---------- */
  function buildMasterworks() {
    var wrap = el('section', 'ws-mw');
    wrap.innerHTML = '<div class="ws-sec"><span class="ws-sec-t">Masterworks</span><i class="ws-sec-rule"></i></div>' +
      '<div class="ws-mw-seal">' +
        '<span class="ws-mw-seal-ico">' + uiIcon('lock') + '</span>' +
        '<div class="ws-mw-seal-txt"><div class="ws-mw-seal-t">Sealed</div>' +
        '<div class="ws-mw-seal-s">Raise <b>Tempered Mainspring</b> to level <b class="num ws-mw-at"></b> to open the Masterworks.</div>' +
        '<div class="ws-mw-seal-bar"><i></i></div><div class="ws-mw-seal-v num"></div></div></div>' +
      '<p class="ws-mw-text">Repeatable, with no ceiling. Each level costs ×' + fmt(B.MASTERWORKS && B.MASTERWORKS[0] ? B.MASTERWORKS[0].growth : 0) + ' the Cogs of the last.</p>' +
      '<div class="ws-grid ws-mw-grid"></div>';
    R.mw = wrap;
    R.mwSeal = wrap.querySelector('.ws-mw-seal');
    R.mwBar = wrap.querySelector('.ws-mw-seal-bar i');
    R.mwV = wrap.querySelector('.ws-mw-seal-v');
    R.mwText = wrap.querySelector('.ws-mw-text');
    R.mwGrid = wrap.querySelector('.ws-mw-grid');
    wrap.querySelector('.ws-mw-at').textContent = String(B.MASTERWORKS_AT || 20);
    (B.MASTERWORKS || []).forEach(function (def) {
      var c = buildCard(def);
      mwCards.push(c);
      R.mwGrid.appendChild(c.node);
    });
    return wrap;
  }
  function updateMasterworks(s) {
    var list = B.MASTERWORKS || [];
    setHidden(R.mw, !list.length);
    if (!list.length) return;
    var at = B.MASTERWORKS_AT || 20, lvl = s.workshop.mainspring || 0;
    var open = I.layers.masterworksOpen ? !!I.layers.masterworksOpen(s) : lvl >= at;
    setHidden(R.mwSeal, open);
    setHidden(R.mwText, !open);
    setHidden(R.mwGrid, !open);
    if (!open) {
      var f = Math.round(clamp01(lvl / at) * 200) / 200;
      if (R.mwBar._f !== f) { R.mwBar._f = f; R.mwBar.style.transform = 'scaleX(' + f + ')'; }
      setText(R.mwV, 'Tempered Mainspring ' + lvl + ' / ' + at);
      return;
    }
    for (var i = 0; i < mwCards.length; i++) updateCard(mwCards[i], s);
  }

  /* ---------- Automation ---------- */
  function buildAuto() {
    var wrap = el('section', 'ws-auto');
    wrap.innerHTML = '<div class="ws-sec"><span class="ws-sec-t">Automation</span><i class="ws-sec-rule"></i></div>';
    var card = el('div', 'ws-auto-card');
    wrap.appendChild(card);
    R.autoCard = card;
    R.autoNote = el('div', 'ws-auto-note');
    R.autoNote.hidden = true;
    R.autoNote.textContent = 'Every auto-buyer is stilled while this challenge lasts.';
    card.appendChild(R.autoNote);
    card.appendChild(buildAutoInfo());
    AUTO_ROWS.forEach(function (def) {
      var r = buildAutoRow(def);
      autoRows.push(r);
      card.appendChild(r.node);
    });
    R.auto = wrap;
    return wrap;
  }

  /* the one explanatory row: per-item auto-buyers live on the Mechanism tab rows, this only points there and counts them */
  function buildAutoInfo() {
    var n = el('div', 'ws-arow ws-ainfo');
    n.setAttribute('data-auto', 'fitted');
    n.innerHTML = '<div class="ws-arow-main ws-ainfo-main"><div class="ws-arow-txt">' +
      '<div class="ws-arow-title ws-ainfo-title">Gear and upgrade auto-buyers are fitted on each row in the Mechanism tab</div>' +
      '<div class="ws-arow-sub ws-ainfo-sub"><b class="num ws-ainfo-n"></b><span class="ws-ainfo-iv num"></span></div></div>' +
      '<button type="button" class="btn ws-ainfo-go">Mechanism</button></div>';
    R.ainfo = n;
    R.afit = n.querySelector('.ws-ainfo-n');
    R.aiv = n.querySelector('.ws-ainfo-iv');
    R.ago = n.querySelector('.ws-ainfo-go');
    bindPlain(R.ago, function () { if (ui.go) ui.go('mech'); });
    return n;
  }
  function updateAutoInfo(s, M) {
    var f = I.layers.autoFitted ? I.layers.autoFitted(s) : { n: 0, of: 12 };
    setText(R.afit, f.n + ' of ' + f.of + ' fitted');
    setText(R.aiv, ' · ' + intervalText(M, s));
    setCls(R.ainfo, 'is-all', f.n >= f.of);
  }

  function buildAutoRow(def) {
    var n = el('div', 'ws-arow');
    n.hidden = true;
    n.setAttribute('data-auto', def.key);
    n.innerHTML = '<div class="ws-arow-main"><div class="ws-arow-txt"><div class="ws-arow-title"></div><div class="ws-arow-sub"></div></div>' +
      '<button type="button" class="toggle ws-tog" role="switch" aria-pressed="false"></button></div>';
    var r = { def: def, node: n, title: n.querySelector('.ws-arow-title'), sub: n.querySelector('.ws-arow-sub'), tog: n.querySelector('.ws-tog') };
    r.title.textContent = def.title;
    r.tog.setAttribute('aria-label', def.title);
    /* the whole row label is the control, not just the 52 px switch */
    n.querySelector('.ws-arow-main').addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('.ws-tog')) return;
      r.tog.click();
    });
    r.tog.addEventListener('click', function () {
      var s = cur();
      if (!s || !s.auto || !s.auto[def.key]) return;
      var c = s.auto[def.key], on = def.reset ? !c.on : c.on === false;
      setAuto(def.key, { on: on });
      emitUi('tap'); haptic('tap');
      P.update(s);
    });
    if (def.key === 'trains') {
      /* the Moth is directed: which trains it feeds, and whether it keeps the next part's cost in hand */
      var mb = el('div', 'ws-moth');
      mb.innerHTML = '<div class="ws-moth-k">Feeds these trains</div><div class="ws-chips ws-moth-chips" role="group" aria-label="Trains the Moth buys for"></div>' +
        '<button type="button" class="ws-moth-res" role="switch" aria-pressed="false"><span class="ws-moth-res-t">Keep the next part\'s cost in hand</span><span class="toggle ws-moth-tog" aria-hidden="true"></span></button>' +
        '<p class="ws-moth-line"></p>';
      r.mothChips = [];
      (B.PARTS || []).forEach(function (pt) {
        if (!pt.res || !B.TRAINS[pt.id]) return;                       // the Spine has no train
        var cb = el('button', 'ws-chip', pt.name);
        cb.type = 'button'; cb._id = pt.id;
        cb.setAttribute('role', 'switch');
        cb.addEventListener('click', function () {
          var st = cur(); if (!st) return;
          var feed = {}; feed[pt.id] = !(I.layers.mothFeeds(st, pt.id));
          if (setAuto('trains', { feed: feed })) { emitUi('tap'); haptic('tap'); }
          P.update(st);
        });
        mb.querySelector('.ws-moth-chips').appendChild(cb);
        r.mothChips.push(cb);
      });
      r.mothRes = mb.querySelector('.ws-moth-res'); r.mothTog = mb.querySelector('.ws-moth-tog');
      r.mothRes.addEventListener('click', function () {
        var st = cur(); if (!st) return;
        if (setAuto('trains', { reserve: st.auto.trains.reserve === false })) { emitUi('tap'); haptic('tap'); }
        P.update(st);
      });
      r.mothLine = mb.querySelector('.ws-moth-line');
      n.appendChild(mb);
    }
    if (def.reset) {
      var ctl = el('div', 'ws-actl');
      ctl.innerHTML =
        '<div class="seg ws-seg" role="group" aria-label="' + esc(def.title) + ' trigger">' + (def.goal ? '<button type="button" data-m="goal">Pace</button>' : '') +
        '<button type="button" data-m="gain">' + (def.goal ? 'Gain \u00d7' : 'gain \u00d7') + '</button><button type="button" data-m="time">' + (def.goal ? 'Seconds' : 'seconds') + '</button></div>' +
        '<div class="ws-swap ws-edit"><div class="ws-editor">' +
        '<div class="ws-step"><button type="button" class="ws-step-b" data-d="-1" aria-label="Lower">&minus;</button><div class="ws-step-v num"></div><button type="button" class="ws-step-b" data-d="1" aria-label="Higher">+</button></div>' +
        '<div class="ws-chips"></div></div>' +
        (def.goal ? '<div class="ws-noedit">Pace has no number to set: its ' + Math.round((B.AUTO_OH_PACE_MIN || 120) / 60) + ' min and ' +
          Math.round((B.AUTO_OH_PACE_FRAC || 0.8) * 100) + '% are fixed.</div>' : '') + '</div>';
      n.appendChild(ctl);
      r.ctl = ctl;
      r.segBtns = [].slice.call(ctl.querySelectorAll('.ws-seg button'));
      r.step = ctl.querySelector('.ws-step');
      r.stepV = ctl.querySelector('.ws-step-v');
      r.chipBox = ctl.querySelector('.ws-chips');
      r.editor = ctl.querySelector('.ws-editor');
      r.noedit = ctl.querySelector('.ws-noedit');
      r.chipMode = '';
      if (def.goal) {
        /* what each mode does (always all three, the selected one lit), then what the rule is waiting for, live, switch on or off */
        var modes = el('div', 'oh-modes');
        modes.setAttribute('role', 'group'); modes.setAttribute('aria-label', 'What each mode does');
        modes.innerHTML = ['goal', 'gain', 'time'].map(function (m) {
          return '<p class="oh-mode" data-m="' + m + '"><b>' + (m === 'goal' ? 'Pace' : m === 'gain' ? 'Gain \u00d7' : 'Seconds') + '</b><span></span></p>';
        }).join('');
        n.appendChild(modes);
        r.modes = {};
        [].forEach.call(modes.querySelectorAll('.oh-mode'), function (p) { r.modes[p.getAttribute('data-m')] = { p: p, t: p.querySelector('span') }; });
        r.box = ohBoxBuild();
        r.live = r.box.node;
        n.appendChild(r.live);
        /* the rule and its readout come straight under the segments (on a 640 px phone they are on the first screen);
           the stepper and chips (or the Pace note) follow, in their own dimmed block */
        var tail = el('div', 'ws-actl ws-actl-tail');
        tail.appendChild(ctl.querySelector('.ws-swap'));
        n.appendChild(tail);
      }
      r.segBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          var s = cur(), m = b.getAttribute('data-m');
          if (!s || !s.auto[def.key] || s.auto[def.key].mode === m) return;
          var patch = { mode: m };
          if (m !== 'goal') patch.value = memo[def.key][m] || DEFAULT_VALUE[def.key][m];
          setAuto(def.key, patch);
          emitUi('tap'); haptic('tap');
          P.update(s);
        });
      });
      [].forEach.call(ctl.querySelectorAll('.ws-step-b'), function (b) {
        bindRepeat(b, function () {
          var s = cur();
          if (!s || !s.auto[def.key]) return false;
          var c = s.auto[def.key], mode = modeOf(def, c), ladder = mode === 'time' ? (def.key === 'overhaul' ? TIME_LADDER_OH : TIME_LADDER) : GAIN_LADDER;
          if (mode === 'goal') return false;
          var v = ladderStep(ladder, +c.value || DEFAULT_VALUE[def.key][mode], +b.getAttribute('data-d'));
          if (v === c.value) return false;
          setAuto(def.key, { value: v });
          emitUi('tap');
          P.update(s);
          return true;
        });
      });
    }
    return r;
  }

  /* the mode as the row shows it: Overhaul has goal | gain | time, Rewind gain | time */
  function modeOf(def, c) {
    if (c.mode === 'time') return 'time';
    if (def.goal && c.mode !== 'gain') return 'goal';
    return 'gain';
  }

  /* small stepper button with hold-to-repeat */
  function bindRepeat(b, fn) {
    var down = false, holdT = 0, repT = 0, repeating = false;
    function stop() { down = false; clearTimeout(holdT); clearInterval(repT); holdT = 0; repT = 0; b.classList.remove('is-pressed'); }
    b.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      down = true; repeating = false;
      b.classList.add('is-pressed');
      holdT = setTimeout(function () {
        holdT = 0;
        if (!down) return;
        repeating = true;
        repT = setInterval(function () { if (!fn()) stop(); }, 120);
      }, 380);
    });
    b.addEventListener('pointerup', function () {
      if (!down) return;
      var was = repeating;
      stop();
      if (!was && !fn()) { emitUi('deny'); }
      else if (!was) haptic('tap');
    });
    b.addEventListener('pointercancel', stop);
    b.addEventListener('pointerleave', stop);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    b.addEventListener('click', function (e) { if (e.detail === 0) fn(); });
  }

  function updateAutoRow(r, s, M) {
    var def = r.def, c = s.auto && s.auto[def.key], has = !!M[def.flag] && !!c;
    setHidden(r.node, !has);
    if (!has) return false;
    var on = def.reset ? c.on === true : c.on !== false;
    setCls(r.tog, 'is-on', on);
    setAttr(r.tog, 'aria-pressed', on ? 'true' : 'false');
    setCls(r.node, 'is-off', !on);
    if (!def.reset) {
      setText(r.sub, def.timed ? def.what + ' · ' + intervalText(M, s) : def.what);
      if (r.mothChips) {
        var L = I.layers;
        for (var mi = 0; mi < r.mothChips.length; mi++) {
          var mc = r.mothChips[mi], isBuilt = I.sim.trainActive(s, mc._id), fed = L.mothFeeds(s, mc._id);
          setHidden(mc, !isBuilt);                                     // only trains that exist can be fed
          setCls(mc, 'is-on', fed); setAttr(mc, 'aria-pressed', fed ? 'true' : 'false');
        }
        var resOn = s.auto.trains.reserve !== false;
        setCls(r.mothTog, 'is-on', resOn); setAttr(r.mothRes, 'aria-pressed', resOn ? 'true' : 'false');
        var held = s.res.blueprints, kept = L.mothKept(s), free = L.mothBudget(s), np = s.built < B.PARTS.length ? B.PARTS[s.built] : null;
        setText(r.mothLine, (!np ? 'Every part is built: it may spend all ' + fmt(held) + ' Blueprints you hold.'
          : resOn ? (free.m === 0 ? 'Saving for the ' + np.name + ' (' + fmt(kept) + '): nothing is spent until you hold more than that.'
                                  : 'Free to spend: ' + fmt(free) + '. ' + fmt(kept) + ' is kept for the ' + np.name + '.')
          : 'It may spend all ' + fmt(held) + ' Blueprints you hold, including what the ' + np.name + ' needs.') + (L.mothFeeds(s, 'lungs') && L.mothFull(s, 'lungs') ? ' The Lungs already hold ×' + B.WARP_MAX + ' warp, so it leaves them alone.' : ''));
      }
      return true;
    }
    var mode = modeOf(def, c), goal = mode === 'goal', v = +c.value > 0 ? +c.value : DEFAULT_VALUE[def.key][goal ? 'gain' : mode];
    if (!goal) memo[def.key][mode] = v;
    if (def.goal) setText(r.sub, RULE_SUB);
    else if (mode === 'time') setText(r.sub, def.verb + 's every ' + fmtTime(v) + ' of a run');
    else setText(r.sub, def.verb + 's once the gain is ' + fmtValue('gain', v) + ' the ' + def.noun + ' you hold');
    r.segBtns.forEach(function (b) {
      var m = b.getAttribute('data-m') === mode;
      setCls(b, 'is-on', m);
      setAttr(b, 'aria-pressed', m ? 'true' : 'false');
    });
    /* the stepper and chips keep their space in Pace mode (a note takes it): choosing a mode never changes the row's height */
    setCls(r.editor, 'is-off', goal);
    if (r.noedit) setCls(r.noedit, 'is-off', !goal);
    var cm = goal ? 'gain' : mode;                     // Pace has no number: its hidden editor keeps the Gain × controls, so no rebuild when you pick Gain ×
    setText(r.stepV, fmtValue(cm, goal ? (memo[def.key].gain || DEFAULT_VALUE[def.key].gain) : v));
    if (r.chipMode !== cm) {
      r.chipMode = cm;
      r.chipBox.innerHTML = '';
      r.chips = [];
      (cm === 'time' ? TIME_PRESETS[def.key] : GAIN_PRESETS).forEach(function (pv) {
        var b = el('button', 'ws-chip num', fmtValue(cm, pv));
        b.type = 'button';
        b._v = pv;
        b.addEventListener('click', function () {
          setAuto(def.key, { value: pv });
          emitUi('tap'); haptic('tap');
          P.update(cur());
        });
        r.chips.push(b);
        r.chipBox.appendChild(b);
      });
    }
    var cv = goal ? (memo[def.key].gain || DEFAULT_VALUE[def.key].gain) : v;
    r.chips.forEach(function (b) { setCls(b, 'is-on', Math.abs(b._v - cv) < 1e-9 * Math.max(1, cv)); });
    if (r.box) {
      var gv = mode === 'gain' ? v : (memo[def.key].gain || DEFAULT_VALUE[def.key].gain), tv = mode === 'time' ? v : (memo[def.key].time || DEFAULT_VALUE[def.key].time);
      var pm = Math.round((B.AUTO_OH_PACE_MIN || 120) / 60), pf = Math.round((B.AUTO_OH_PACE_FRAC || 0.8) * 100);
      setText(r.modes.goal.t, 'When an Overhaul would finish the next part or ' + (B.AUTO_OH_DOUBLE === 2 ? 'pay twice what ' : 'pay \u00d7' + B.AUTO_OH_DOUBLE + ' what ') + holdWhat(s) +
        ', or, after ' + pm + ' min, when Blueprints/min drops below ' + pf + '% of the run\'s best.');
      setText(r.modes.gain.t, 'When the payout is ' + fmtValue('gain', gv) + ' what you hold.');
      setText(r.modes.time.t, 'Every ' + fmtTime(tv) + '.');
      for (var mk in r.modes) setCls(r.modes[mk].p, 'is-on', mk === mode);
      ohBoxUpdate(r.box, s);
    }
    return true;
  }

  /* ---------- Automaton pointer ---------- */
  function buildAutomatonCard() {
    var n = el('section', 'ws-auto-pointer');
    n.innerHTML =
      '<span class="ws-ap-ico res-blueprints">' + uiIcon('blueprints') + '</span>' +
      '<div class="ws-ap-txt"><div class="ws-ap-title">The Automaton</div><div class="ws-ap-sub"></div></div>' +
      '<button type="button" class="btn ws-ap-go">Open</button>';
    R.ap = n;
    R.apSub = n.querySelector('.ws-ap-sub');
    R.apGo = n.querySelector('.ws-ap-go');
    bindPlain(R.apGo, function () { if (ui.go) ui.go('automaton'); });
    return n;
  }
  function updateAutomatonCard(s) {
    var show = I.layers.canOverhaul(s) || s.counts.overhauls > 0;
    setHidden(R.ap, !show);
    if (!show) return;
    var ready = I.layers.canOverhaul(s);
    setCls(R.ap, 'is-ready', ready);
    if (ready) setText(R.apSub, 'An Overhaul is ready: +' + fmt(I.layers.bpGain(s), { int: true }) + ' Blueprints to build a body.');
    else setText(R.apSub, plural(s.counts.overhauls, 'Overhaul') + ' so far · ' + fmt(s.res.blueprints, { int: true }) + ' Blueprints to spend.');
  }

  /* ---------- mount / update ---------- */
  P.mount = function (host) {
    R = {};
    var root = el('div', 'ws');
    host.appendChild(root);
    R.root = root;
    root.appendChild(buildSealed());

    var live = el('div', 'ws-live');
    R.live = live;
    live.appendChild(buildHero());

    var sec = el('div', 'ws-sec');
    sec.innerHTML = '<span class="ws-sec-t">Workshop</span><i class="ws-sec-rule"></i><span class="ws-sec-chip res-cogs">' + uiIcon('cogs') + '<b class="num"></b></span>';
    R.wsCogs = sec.querySelector('.ws-sec-chip b');
    live.appendChild(sec);
    R.sealNote = el('div', 'ws-note', 'The Workshop is sealed while this challenge lasts.');
    R.sealNote.hidden = true;
    live.appendChild(R.sealNote);
    var grid = el('div', 'ws-grid');
    (B.WORKSHOP || []).forEach(function (def) {
      var c = buildCard(def);
      cards.push(c);
      grid.appendChild(c.node);
    });
    live.appendChild(grid);
    live.appendChild(buildMasterworks());
    live.appendChild(buildAuto());
    live.appendChild(buildAutomatonCard());
    root.appendChild(live);

    if (offReset) offReset();
    offReset = I.on ? I.on('reset', function (d) {
      peak.v = 0;
      if (d && d.tier === 'rewind' && R && R.hero) {
        R.hero.classList.remove('ws-struck'); void R.hero.offsetWidth; R.hero.classList.add('ws-struck');
      }
    }) : null;
    if (cur()) P.update(cur());
  };

  P.update = function (s) {
    if (!R || !s || !I.layers) return;
    var M = I.mods(s);
    var sealed = s.counts.rewinds < 1 && !I.layers.canRewind(s) && s.tot.cogs.isZero();
    setHidden(R.sealed, !sealed);
    setHidden(R.live, sealed);
    if (sealed) { updateSealed(s); return; }
    updateHero(s, M);
    setText(R.wsCogs, fmt(s.res.cogs));
    setHidden(R.sealNote, !M.noWorkshop);
    for (var i = 0; i < cards.length; i++) updateCard(cards[i], s);
    updateMasterworks(s);
    for (var j = 0; j < autoRows.length; j++) updateAutoRow(autoRows[j], s, M);
    setHidden(R.autoNote, !M.noAuto);
    updateAutoInfo(s, M);
    setHidden(R.auto, false);
    updateAutomatonCard(s);
  };

  P.onShow = function () { if (R && cur()) P.update(cur()); };
  /* deep link from the Automaton's Reach screen: ui.go('workshop', 'automation') scrolls the automation rows into view */
  P.go = function (sub) {
    if (!R || sub !== 'automation' || !R.auto) return;
    if (cur()) P.update(cur());
    var host = R.auto.closest ? R.auto.closest('.panel') : null;
    if (!host || R.auto.hidden) return;
    var top = R.auto.getBoundingClientRect().top - host.getBoundingClientRect().top + host.scrollTop - 56;
    try { host.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); } catch (e) { host.scrollTop = Math.max(0, top); }
    R.auto.classList.remove('ws-flash'); void R.auto.offsetWidth; R.auto.classList.add('ws-flash');
  };

  ui.panels.workshop = P;
})(globalThis.IDOL = globalThis.IDOL || {});
