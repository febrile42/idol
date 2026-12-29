/* idol — panel-settings: the Settings view (rendered inside the More tab), the save Export / Import /
   Hard reset flows, and the hidden Workbench (dev) panel that opens on I.emit('dev') (seven taps on the
   wordmark). Registers I.ui.moreViews.settings = { mount(el), update(s) } and I.workbench = { open(), lab }.
   The Workbench carries the Performance lab: a 15 s frame recording taken with the panel CLOSED, and
   session-only switches that hide one layer at a time (classes on <html>, rules in 37-settings.css).
   Unused, the lab adds no listener, no node and no class.
   Loads after 36-more.js. Every optional module is guarded. */
(function (I) {
  'use strict';

  var BN = I.BN;
  var B = I.BAL || {};
  var ui = I.ui = I.ui || {};
  ui.moreViews = ui.moreViews || {};

  var SPEEDS = [1, 2, 5, 10, 50, 100, 1000];
  var NOTATIONS = [['suffix', 'Suffix'], ['sci', 'Scientific'], ['eng', 'Engineering']];
  var NOTATION_EG = 12345678;      // sample number shown under the notation switch
  var RESET_WORD = 'RESET';
  var DEV_STEPS = 1200;            // max sim steps for a dev time skip
  var hasVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  var V = null;                    // the mounted Settings view, once
  var devOpen = null;              // the open Workbench record, or null

  /* ---------- helpers ---------- */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function st() { return (I.S && I.S.settings) || null; }
  function say(tag, e) { console.error('[idol/settings ' + tag + ']', e); }
  function toast(msg, kind) {
    if (!ui.toast) return;
    try { ui.toast(msg, kind); } catch (e) { say('toast', e); }
  }
  function tapFx() { if (I.emit) I.emit('ui', { type: 'tap' }); }
  function haptic(kind) { if (I.haptic) { try { I.haptic(kind); } catch (e) { say('haptic', e); } } }
  function fmt(x, opts) { return I.fmt ? I.fmt(x, opts) : String(x); }
  function fmtTime(secs) { return I.fmtTime ? I.fmtTime(secs || 0) : (secs || 0) + 's'; }
  function setPressed(btn, on) {
    on = !!on;
    if (btn._p !== on) { btn._p = on; btn.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  }
  function setText(node, txt) {
    if (node._t !== txt) { node._t = txt; node.textContent = txt; }
  }
  function clock(ms) {
    try { return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
  }
  function ago(ms, now) {
    if (!(ms > 0)) return 'never';
    var d = Math.max(0, Math.floor((now - ms) / 1000));
    if (d < 5) return 'just now';
    if (d < 60) return d + 's ago';
    if (d < 3600) return Math.floor(d / 60) + 'm ago';
    if (d < 86400) return Math.floor(d / 3600) + 'h ago';
    return Math.floor(d / 86400) + 'd ago';
  }
  /* once the live state is replaced and about to be reloaded, the page's own pagehide autosave must not
     write the old state back over it */
  function stopAutosave() {
    if (I.save) I.save.store = function () { return false; };
  }

  /* ---------- row builders ---------- */
  function card(root, title) {
    var c = el('section', 'card st-card');
    c.appendChild(el('h3', 'card-title', title));
    var list = el('div', 'st-list');
    c.appendChild(list);
    root.appendChild(c);
    return list;
  }

  /* the whole row is the tap target (44 px min); the switch inside is the visual and the accessible control */
  function toggleRow(list, key, label, desc, onChange) {
    var row = el('div', 'row st-row');
    var text = el('div', 'st-text');
    var lab = el('div', 'st-label', label);
    lab.id = 'st-' + key + '-l';
    text.appendChild(lab);
    if (desc) text.appendChild(el('div', 'st-desc', desc));
    var btn = el('button', 'toggle st-toggle');
    btn.type = 'button';
    btn.setAttribute('aria-labelledby', lab.id);
    row.appendChild(text);
    row.appendChild(btn);
    row.addEventListener('click', function () {
      var set = st();
      if (!set) return;
      set[key] = !set[key];
      setPressed(btn, set[key]);
      if (onChange) { try { onChange(set[key]); } catch (e) { say(key, e); } }
      tapFx();
    });
    list.appendChild(row);
    V.toggles.push({ key: key, btn: btn });
    return row;
  }

  function btn(label, kind, onTap, cls) {
    var b = el('button', 'btn ' + (kind || '') + (cls ? ' ' + cls : ''), label);
    b.type = 'button';
    b.addEventListener('click', function () {
      try { onTap(); } catch (e) { say('button:' + label, e); }
    });
    return b;
  }

  /* ---------- clipboard, export, import ---------- */
  function copyCode(ta, text, okMsg, failMsg) {
    okMsg = okMsg || 'Save code copied';
    failMsg = failMsg || 'Select the code and copy it by hand';
    function fallback() {
      var ok = false;
      try {
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        ok = !!(document.execCommand && document.execCommand('copy'));
        if (ok) ta.blur();          /* on failure the text stays selected, ready to copy by hand */
      } catch (e) { say('copy', e); }
      if (ok) toast(okMsg, 'good');
      else toast(failMsg, 'warn');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg, 'good'); }, fallback);
    } else {
      fallback();
    }
  }

  function openExport() {
    var code;
    try { code = I.save.exportString(I.S); } catch (e) {
      say('export', e);
      toast('This save could not be encoded.', 'bad');
      return;
    }
    var wrap = el('div', 'st-wrap');
    wrap.appendChild(el('p', 'modal-text', 'This code holds your whole mechanism. Keep it somewhere safe, then paste it into Import save on any device to carry it across.'));
    var ta = el('textarea', 'st-code');
    ta.readOnly = true;
    ta.value = code;
    ta.spellcheck = false;
    ta.setAttribute('aria-label', 'Save code');
    wrap.appendChild(ta);
    ui.modal({
      title: 'Export save',
      node: wrap,
      buttons: [
        { label: 'Close', kind: 'ghost' },
        { label: 'Copy', kind: 'primary', onTap: function () { copyCode(ta, code); return false; } }
      ]
    });
  }

  function describe(next) {
    var t = next && next.res && next.res.ticks ? fmt(next.res.ticks) : '0';
    var p = next && next.time ? fmtTime(next.time.played) : '0s';
    return 'This code holds ' + t + ' Ticks after ' + p + ' of play. Your current mechanism will be overwritten. Export it first if you want to keep it.';
  }

  /* A closing dialog gives its history entry back (31-shell navDrop), and that step cancels a reload asked for in the same moment:
     the import was stored but the old game stayed on screen. So reload once history has settled, and ask again if it did not take. */
  function reloadPage() {
    setTimeout(function go() { setTimeout(go, 5000); location.reload(); }, 400);     // well apart, so a slow page is not started over
  }

  function applyImport(next) {
    if (typeof I.loadState === 'function') {
      try {
        I.loadState(next);
        if (I.save && I.save.store) I.save.store(I.S || next, Date.now());
        toast('Save imported', 'gold');
      } catch (e) {
        say('loadState', e);
        toast('The import failed.', 'bad');
      }
      return true;
    }
    /* no live loader: persist first, freeze autosave, then reload into the stored save */
    var stored = false;
    try { stored = !!(I.save && I.save.store && I.save.store(next, Date.now())); } catch (e2) { say('import', e2); }
    if (!stored) {
      toast('The import could not be written to storage, so nothing changed.', 'bad');
      return false;
    }
    I.S = next;
    stopAutosave();
    reloadPage();
    return true;
  }

  function openImport() {
    var wrap = el('div', 'st-wrap');
    wrap.appendChild(el('p', 'modal-text', 'Paste a save code. Importing replaces the mechanism on this device, and you will be asked to confirm first.'));
    var ta = el('textarea', 'st-code');
    ta.placeholder = 'Clockwork Idol save code';
    ta.spellcheck = false;
    ta.autocomplete = 'off';
    ta.autocapitalize = 'off';
    ta.setAttribute('aria-label', 'Save code to import');
    wrap.appendChild(ta);
    var err = el('p', 'st-err');
    err.setAttribute('role', 'alert');
    wrap.appendChild(err);

    function tryImport(h) {
      err.textContent = '';
      var next;
      try {
        next = I.save.importString(ta.value);
      } catch (e) {
        err.textContent = (e && e.message) || 'That save code could not be read.';
        return false;
      }
      ui.confirm('Replace this mechanism?', describe(next), 'Replace', { danger: true }).then(function (ok) {
        if (!ok) return;
        if (applyImport(next)) h.close();
        else err.textContent = 'The import could not be written to storage.';
      });
      return false;
    }

    var handle = ui.modal({
      title: 'Import save',
      node: wrap,
      buttons: [
        { label: 'Cancel', kind: 'ghost' },
        { label: 'Import', kind: 'primary', onTap: function (h) { return tryImport(h || handle); } }
      ]
    });
    try { ta.focus({ preventScroll: true }); } catch (e3) { /* ignore */ }
  }

  /* ---------- hard reset ---------- */
  function hardReset() {
    ui.confirm(
      'Hard reset?',
      'This erases the mechanism, every run, every Cog, Blueprint, Spark, creature and Mind node on this device. Nothing carries over, and it cannot be undone.',
      'Continue',
      { danger: true }
    ).then(function (ok) { if (ok) typeReset(); });
  }

  function typeReset() {
    var wrap = el('div', 'st-wrap');
    wrap.appendChild(el('p', 'modal-text', 'Type RESET in capitals to erase this device\'s save and start again.'));
    var input = el('input', 'st-input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.autocapitalize = 'characters';
    input.spellcheck = false;
    input.placeholder = RESET_WORD;
    input.setAttribute('aria-label', 'Type RESET to confirm');
    wrap.appendChild(input);

    var handle = ui.modal({
      title: 'Erase everything',
      node: wrap,
      buttons: [
        { label: 'Keep my mechanism', kind: 'ghost' },
        { label: 'Erase save', kind: 'danger', onTap: function () { return eraseNow(); } }
      ]
    });
    var go = handle.el.querySelector('.modal-btns .btn.danger');
    if (go) go.disabled = true;
    function sync() { if (go) go.disabled = input.value.trim() !== RESET_WORD; }
    input.addEventListener('input', sync);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && input.value.trim() === RESET_WORD) eraseNow();
    });
    try { input.focus({ preventScroll: true }); } catch (e2) { /* ignore */ }
  }

  function eraseNow() {
    try {
      if (!I.save || !I.save.wipe) throw new Error('no save module');
      I.save.wipe();
    } catch (e) {
      say('wipe', e);
      toast('The save could not be erased.', 'bad');
      return false;
    }
    stopAutosave();
    reloadPage();
    return false;
  }

  /* ---------- Settings view ---------- */
  function paintNotation(cur) {
    cur = cur || 'suffix';
    if (V.notCur === cur) return;
    V.notCur = cur;
    V.notation.forEach(function (x) { setPressed(x.btn, x.key === cur); });
    setText(V.eg, '12,345,678 reads as ' + fmt(NOTATION_EG, { notation: cur }));
  }

  function mount(host) {
    if (V) return;
    V = { toggles: [], notation: [], notCur: null };
    var root = el('div', 'st-root');
    host.appendChild(root);
    V.root = root;

    /* Sound */
    var sound = card(root, 'Sound');
    toggleRow(sound, 'sound', 'Sound', 'Ticks, chimes and the overwind whirr.', function (on) {
      if (I.audio && I.audio.setEnabled) I.audio.setEnabled(on);
    });
    var volWrap = el('div', 'st-stack');
    var volHead = el('div', 'st-head');
    var volLab = el('div', 'st-label', 'Volume');
    volLab.id = 'st-volume-l';
    V.volVal = el('span', 'st-val', '70%');
    volHead.appendChild(volLab);
    volHead.appendChild(V.volVal);
    var slider = el('input', 'slider st-slider');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.step = '1';
    slider.setAttribute('aria-labelledby', volLab.id);
    slider.addEventListener('input', function () {
      var pct = Math.max(0, Math.min(100, Math.round(Number(slider.value))));
      var v = pct / 100;
      var set = st();
      if (set) set.volume = v;
      if (I.audio && I.audio.setVolume) { try { I.audio.setVolume(v); } catch (e) { say('volume', e); } }
      setText(V.volVal, pct + '%');
    });
    V.slider = slider;
    volWrap.appendChild(volHead);
    volWrap.appendChild(slider);
    sound.appendChild(volWrap);

    /* Feedback */
    var feel = card(root, 'Feel');
    var hRow = toggleRow(feel, 'haptics', 'Haptics', 'A short buzz on taps, buys and resets.', function (on) {
      if (on) haptic('tap');
    });
    if (!hasVibrate) {
      hRow.hidden = true;
      feel.appendChild(el('p', 'st-note', 'Haptics are unavailable: this browser has no vibration support, so the setting has no effect here.'));
    }
    toggleRow(feel, 'reducedMotion', 'Reduced motion', 'No shake or camera moves; gears still turn.', function (on) {
      document.body.classList.toggle('reduced-motion', !!on);
    });

    V.skipRow = toggleRow(feel, 'skipBuilds', 'Skip build scenes', 'Body parts go in at once. Stays as you set it through every reset.');

    /* Numbers */
    var nums = card(root, 'Numbers');
    var nWrap = el('div', 'st-stack');
    var nLab = el('div', 'st-label', 'Notation');
    nLab.id = 'st-notation-l';
    nWrap.appendChild(nLab);
    nWrap.appendChild(el('div', 'st-desc', 'How large numbers are written across the game.'));
    var seg = el('div', 'seg st-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-labelledby', nLab.id);
    NOTATIONS.forEach(function (p) {
      var b = el('button', '', p[1]);
      b.type = 'button';
      b.addEventListener('click', function () {
        var set = st();
        if (!set) return;
        set.notation = p[0];
        paintNotation(p[0]);
        tapFx();
      });
      seg.appendChild(b);
      V.notation.push({ key: p[0], btn: b });
    });
    nWrap.appendChild(seg);
    V.eg = el('div', 'st-example num');
    nWrap.appendChild(V.eg);
    nums.appendChild(nWrap);

    /* Your save */
    var keep = card(root, 'Your save');
    var savedWrap = el('div', 'st-stack');
    var savedHead = el('div', 'st-head');
    savedHead.appendChild(el('div', 'st-label', 'Last saved'));
    V.savedEl = el('span', 'st-saved num', 'never');
    savedHead.appendChild(V.savedEl);
    savedWrap.appendChild(savedHead);
    keep.appendChild(savedWrap);
    var acts = el('div', 'st-actions');
    acts.style.marginTop = '12px';
    acts.appendChild(btn('Save now', 'primary', saveNow, 'wide'));
    acts.appendChild(btn('Export save', '', openExport));
    acts.appendChild(btn('Import save', '', openImport));
    keep.appendChild(acts);

    /* App: install to the home screen (only when the game is opened from a web server, see 98-pwa.js) */
    if (I.pwa && (location.protocol === 'https:' || location.protocol === 'http:')) {
      var appCard = card(root, 'App');
      var aRow = el('div', 'row st-row');
      var aText = el('div', 'st-text');
      aText.appendChild(el('div', 'st-label', 'Install Clockwork Idol'));
      var aDesc = el('div', 'st-desc', '');
      aText.appendChild(aDesc);
      aRow.appendChild(aText);
      var aBtn = btn('Install', 'primary', function () {
        if (!I.pwa.install) return;
        I.pwa.install().then(function (outcome) {
          if (outcome === 'accepted') toast('Installing Clockwork Idol');
          else if (outcome === 'unavailable') toast('Use your browser\'s menu: Add to Home screen');
          syncApp();
        });
      }, 'st-install');
      aRow.appendChild(aBtn);
      appCard.appendChild(aRow);
      var syncApp = function () {
        var P = I.pwa;
        aBtn.hidden = !(P.available && !P.installed);
        aDesc.textContent = P.installed ? 'Installed. It runs full screen and keeps this device\'s save.'
          : P.available ? 'Add it to your home screen. It runs full screen' + (P.offlineReady ? ' and plays with no connection.' : '.')
          : 'In your browser\'s menu choose "Add to Home screen" or "Install app".' + (P.offlineReady ? ' Once loaded it plays with no connection.' : '');
      };
      syncApp();
      if (I.on) I.on('pwa', syncApp);
    }

    /* Danger */
    var danger = card(root, 'Start over');
    var dRow = el('div', 'row st-row');
    var dText = el('div', 'st-text');
    dText.appendChild(el('div', 'st-label', 'Hard reset'));
    dText.appendChild(el('div', 'st-desc', 'Erase this device\'s save and start from nothing.'));
    dRow.appendChild(dText);
    dRow.appendChild(btn('Hard reset', 'danger', hardReset, 'st-reset'));
    danger.appendChild(dRow);

    /* Credits */
    var cred = el('p', 'st-credits');
    cred.appendChild(el('b', '', 'Clockwork Idol'));
    cred.appendChild(document.createTextNode(' — an idle game'));
    if (I.VERSION) cred.appendChild(document.createTextNode('  ·  v' + I.VERSION));
    root.appendChild(cred);
    if (I.analytics && I.analytics.on) root.appendChild(el('p', 'st-credits', 'This site counts visits and milestones anonymously, without cookies.'));

    if (I.S) document.body.classList.toggle('reduced-motion', !!(st() && st().reducedMotion));
  }

  function saveNow() {
    var ok = false;
    try { ok = !!(I.save && I.save.store(I.S, Date.now())); } catch (e) { say('save', e); }
    if (ok) { toast('Saved', 'good'); haptic('tap'); }
    else toast('The save could not be written. Storage may be full or blocked.', 'bad');
    if (V && I.S) setText(V.savedEl, ago(I.S.time.lastSave, Date.now()) + ' · ' + clock(I.S.time.lastSave));
  }

  function update(s) {
    if (!V) return;
    s = s || I.S;
    if (!s) return;
    var set = s.settings || {};
    V.toggles.forEach(function (t) { setPressed(t.btn, !!set[t.key]); });
    V.skipRow.hidden = !(I.tower && I.tower.open(s));                   // parts are rebuilt too rarely to matter before the Clocktower
    var pct = Math.round((Number(set.volume) || 0) * 100);
    if (document.activeElement !== V.slider && V.slider.value !== String(pct)) V.slider.value = String(pct);
    setText(V.volVal, pct + '%');
    paintNotation(set.notation);
    var when = s.time ? s.time.lastSave : 0;
    setText(V.savedEl, when > 0 ? ago(when, Date.now()) + ' · ' + clock(when) : 'never');
  }

  /* ---------- Workbench (dev) ---------- */
  function advance(s, secs) {
    if (!I.sim || !I.sim.advance) return;
    I.sim.advance(s, secs, DEV_STEPS);
    toast('Advanced ' + fmtTime(secs));
  }

  function grant(s, r) {
    if (!I.sim || !I.sim.addRes) return;
    var cur = s.res[r] || BN.ZERO;
    var add = BN.from(10).max(BN.from(cur).mul(10));
    I.sim.addRes(s, r, add);
    toast('+' + fmt(add) + ' ' + r);
  }

  function buildNext(s) {
    var part = I.body && I.body.nextPart ? I.body.nextPart(s) : (B.PARTS || [])[s.built];
    if (!part) { toast('Every part is already built'); return; }
    var cost = I.body && I.body.partCost ? I.body.partCost(s.built) : BN.from(part.cost);
    if (I.sim && I.sim.addRes) I.sim.addRes(s, 'blueprints', BN.from(cost));
    var ok = I.act ? !!I.act(s, { k: 'build' }) : false;
    toast(ok ? part.name + ' built' : 'Could not build ' + part.name, ok ? 'gold' : 'bad');
  }

  /* ---------- Performance lab (dev) ----------
     The slowdown this hunts disappears under an open sheet, so the recording runs with the Workbench closed
     and nothing on screen but a 6 px dot. While recording, each frame costs one typed-array write; nothing in
     the game is wrapped or patched. The layer switches are classes on <html>, never saved, gone on reload. */
  var LAB_SWITCHES = [
    ['lab-nogears', 'Hide the gear canvas', 'The big gear picture. It is still drawn, only not shown.'],
    ['lab-nofx', 'Hide the effects canvas', 'Sparks, flashes and bursts. Still drawn, only not shown.'],
    ['lab-nolist', 'Hide the gear list', 'The gear rows go blank and cannot be tapped. Rewind still can.'],
    ['lab-noanim', 'Stop CSS animations', 'No glows, pulses or bar slides in the interface.']
  ];
  var LAB = { ms: 15000, settle: 400, windowMs: 2000, rec: null, last: null };

  function labSwitchesOn() {
    var c = document.documentElement.classList, on = [];
    LAB_SWITCHES.forEach(function (x) { if (c.contains(x[0])) on.push(x[1].toLowerCase()); });
    return on;
  }

  /* the renderer's counters as a flat { name: number } map. I.render.perf (a function or an object) when the
     renderer has it, else the counters it has always kept on I.render._S. Never throws. */
  function labCounters() {
    var out = {}, src = null, R = I.render;
    function walk(o, pre, depth) {
      if (!o || typeof o !== 'object' || depth > 3) return;
      Object.keys(o).forEach(function (k) {
        var v = o[k];
        if (typeof v === 'number' && isFinite(v)) out[pre + k] = v;
        else if (v && typeof v === 'object' && !Array.isArray(v) && !v.nodeType) walk(v, pre + k + '.', depth + 1);
      });
    }
    try {
      if (R && R.perf) src = typeof R.perf === 'function' ? R.perf() : R.perf;
      if (src && typeof src === 'object') walk(src, '', 0);
      else if (R && R._S) {
        var S = R._S;
        if (typeof S.builds === 'number') out.builds = S.builds;
        if (typeof S.syncBuilds === 'number') out.syncBuilds = S.syncBuilds;
        walk(S.mk, 'canvases.', 2);
        walk(S.st, 'build.', 2);
      }
    } catch (e) { say('lab counters', e); }
    return out;
  }

  function labStats(a) {
    var n = a.length, b = a.slice().sort(function (x, y) { return x - y; }), r = { n: n, med: 0, p95: 0, max: 0, o50: 0, o100: 0, o250: 0 };
    if (!n) return r;
    r.med = b[Math.min(n - 1, Math.floor(n * 0.5))];
    r.p95 = b[Math.min(n - 1, Math.floor(n * 0.95))];
    r.max = b[n - 1];
    for (var k = 0; k < n; k++) { if (a[k] > 50) r.o50++; if (a[k] > 100) r.o100++; if (a[k] > 250) r.o250++; }
    return r;
  }

  function labBrowser() {
    var ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    var m = /(?:Chrome|CriOS|Firefox|FxiOS|EdgA?)\/[\d.]+/.exec(ua) || /Version\/[\d.]+(?= .*Safari)/.exec(ua);
    var dev = /\(([^)]*)\)/.exec(ua);
    if (!m) return ua.slice(0, 90) || '?';
    return m[0] + (dev ? '  (' + dev[1] + ')' : '');
  }

  function labReport(rec) {
    var ts = rec.ts, n = rec.n, k, i, f1 = function (x) { return (x || 0).toFixed(1); };
    var gaps = [];
    for (k = 1; k < n; k++) gaps.push(ts[k] - ts[k - 1]);
    var all = labStats(gaps), span = n > 1 ? ts[n - 1] - ts[0] : 0, W = LAB.windowMs;

    /* the fewest frames shown in any one second: for each frame, how many more arrive in the second after it */
    var worstSec = -1, j = 0;
    for (i = 0; i < n && ts[i] + 1000 <= ts[n - 1]; i++) {
      if (j < i) j = i;
      while (j + 1 < n && ts[j + 1] <= ts[i] + 1000) j++;
      if (worstSec < 0 || j - i < worstSec) worstSec = j - i;
    }

    /* a reset's own cost lands in the gap that ENDS at the first frame after it, so a gap belongs to an event's
       window when it ends after the event and starts before event + 2 s */
    function windowOf(e) {
      var w = [];
      for (var q = 1; q < n; q++) if (ts[q] > e && ts[q - 1] < e + W) w.push(ts[q] - ts[q - 1]);
      return w;
    }
    function firstAfter(e) { for (var q = 1; q < n; q++) if (ts[q] > e) return ts[q] - ts[q - 1]; return 0; }
    var resets = rec.ev.filter(function (e) { return e.k !== 'temper'; });
    var tempers = rec.ev.filter(function (e) { return e.k === 'temper'; });
    var inReset = [], rest = [];
    for (k = 1; k < n; k++) {
      var hit = false;
      for (i = 0; i < resets.length && !hit; i++) hit = ts[k] > resets[i].t && ts[k - 1] < resets[i].t + W;
      (hit ? inReset : rest).push(ts[k] - ts[k - 1]);
    }
    function line(tag, s) {
      return tag + '\n  frames ' + s.n + '  median ' + f1(s.med) + '  95% ' + f1(s.p95) + '  worst ' + f1(s.max) + '  >50: ' + s.o50;
    }

    var L = [];
    L.push('idol performance lab' + (I.VERSION ? '  v' + I.VERSION : ''));
    L.push('recorded   ' + f1(span / 1000) + ' s   frames ' + all.n + '   (' + (span > 0 ? f1(all.n / (span / 1000)) : '0') + ' fps average)');
    L.push('interval   median ' + f1(all.med) + '   95% ' + f1(all.p95) + '   worst ' + f1(all.max) + ' ms');
    L.push('long gaps  >50 ms: ' + all.o50 + '   >100 ms: ' + all.o100 + '   >250 ms: ' + all.o250);
    L.push('           (each count includes the longer ones)');
    L.push('worst 1 s  ' + (worstSec < 0 ? '?' : worstSec + ' frames') + '   (fewest in any one second)');
    if (rec.hidden) L.push('NOTE       the page was hidden during this recording; discard it');
    if (rec.cut) L.push('NOTE       frames stopped arriving; the recording was ended by a timer');

    L.push('resets     ' + resets.length + (rec.evDropped ? '  (+' + rec.evDropped + ' not listed)' : ''));
    resets.slice(0, 12).forEach(function (e) {
      var s = labStats(windowOf(e.t));
      L.push('  ' + e.k + (e.c > 1 ? ' x' + e.c : '') + ' at ' + f1((e.t - ts[0]) / 1000) + ' s   first ' + f1(firstAfter(e.t)) + '   worst ' + f1(s.max) + ' ms');
      L.push('    next 2 s: frames ' + s.n + '  median ' + f1(s.med) + '  >50: ' + s.o50 + '  >100: ' + s.o100);
    });
    if (resets.length > 12) L.push('  (' + (resets.length - 12) + ' more not listed)');
    if (resets.length) {
      L.push(line('2 s after resets', labStats(inReset)));
      L.push(line('all the rest', labStats(rest)));
    } else {
      L.push('  none seen: Rewind or Overhaul while the dot is showing');
    }
    if (tempers.length) {
      var tn = 0, tw = 0;
      tempers.forEach(function (e) { tn += e.c; var s = labStats(windowOf(e.t)); if (s.max > tw) tw = s.max; });
      L.push('tempers    ' + tn + '   worst frame in the 2 s after: ' + f1(tw) + ' ms');
    }

    var keys = Object.keys(rec.c1 || {});
    if (keys.length) {
      /* running totals read as "during the recording / total"; levels (what is held now) have no "during" */
      var LEVEL = { mpHeld: 1, mpPeak: 1, mpBudget: 1, jobs: 1, sprites: 1, quality: 1, frame: 1 };
      var r = function (x) { return Math.abs(x - Math.round(x)) < 1e-9 ? String(Math.round(x)) : x.toFixed(2); };
      var shown = keys.slice(0, 40);
      L.push('renderer   ' + (rec.perfSrc ? 'I.render.perf' : 'built-in counters'));
      L.push('  (during the recording / total)');
      shown.forEach(function (key) {
        if (LEVEL[key]) return;
        var b = rec.c1[key], a = rec.c0 && typeof rec.c0[key] === 'number' ? rec.c0[key] : 0;
        L.push('  ' + key + '  ' + r(b - a) + ' / ' + r(b));
      });
      var lv = shown.filter(function (key) { return LEVEL[key]; });
      if (lv.length) {
        L.push('  (at the start -> at the end)');
        lv.forEach(function (key) {
          var b = rec.c1[key], a = rec.c0 && typeof rec.c0[key] === 'number' ? rec.c0[key] : null;
          L.push('  ' + key + '  ' + (a === null ? '?' : r(a)) + ' -> ' + r(b));
        });
      }
      if (keys.length > 40) L.push('  (' + (keys.length - 40) + ' more counters not listed)');
    } else {
      L.push('renderer   no counters available');
    }

    var on = rec.switches;
    L.push('switches   ' + (on.length ? on.join(', ') : 'none'));
    var dpr = window.devicePixelRatio || 1;
    L.push('screen     ' + window.innerWidth + 'x' + window.innerHeight + '   pixel ratio ' + dpr);
    var cv = document.getElementById('gears'), fx = document.getElementById('fx');
    var size = function (c) { return c ? c.width + 'x' + c.height + ' (' + (c.width * c.height / 1e6).toFixed(2) + ' MP)' : '?'; };
    L.push('canvases   gears ' + size(cv));
    L.push('           effects ' + size(fx));
    var S = I.render && I.render._S, set = st();
    L.push('state      tab ' + (ui.tab || '?') + '   speed x' + (I.S && I.S.dev && I.S.dev.speed ? I.S.dev.speed : 1) +
      '   quality ' + (S && S.q !== undefined ? S.q : '?'));
    L.push('           reduced motion ' + (set && set.reducedMotion ? 'on' : 'off'));
    L.push('browser    ' + labBrowser());
    return L.join('\n');
  }

  function labShow(text) {
    if (!ui.modal) return;
    var wrap = el('div', 'st-wrap');
    var ta = el('textarea', 'st-code st-lab-out');
    ta.readOnly = true;
    ta.value = text;
    ta.spellcheck = false;
    ta.wrap = 'off';
    ta.setAttribute('aria-label', 'Performance recording');
    wrap.appendChild(ta);
    ui.modal({
      title: 'Performance lab',
      node: wrap,
      buttons: [
        { label: 'Close', kind: 'ghost' },
        { label: 'Copy', kind: 'primary', onTap: function () { copyCode(ta, text, 'Recording copied', 'Select the text and copy it by hand'); return false; } }
      ]
    });
  }

  function labStart() {
    if (LAB.rec || typeof requestAnimationFrame !== 'function') return false;
    var dur = Math.max(200, Number(LAB.ms) || 15000);
    var rec = LAB.rec = {
      ts: new Float64Array(Math.ceil(dur / 1000 * 260) + 512), n: 0, ev: [], evDropped: 0, off: [],
      hidden: false, cut: false, done: false, c0: null, c1: null, perfSrc: !!(I.render && I.render.perf),
      switches: labSwitchesOn(), dot: null, t0: 0, guard: 0
    };
    if (devOpen && devOpen.handle) { try { devOpen.handle.close(); } catch (e) { say('lab close', e); } }
    var dot = el('i', 'st-lab-dot');
    dot.setAttribute('aria-hidden', 'true');
    document.body.appendChild(dot);
    rec.dot = dot;

    function note(kind) {
      var t = performance.now(), ev = rec.ev, last = ev.length ? ev[ev.length - 1] : null;
      if (last && last.k === kind && t - last.t < LAB.windowMs) { last.c++; return; }   /* a burst (auto-Temper) is one entry */
      if (ev.length >= 400) { rec.evDropped++; return; }
      ev.push({ k: kind, t: t, c: 1 });
    }
    function onVis() { if (document.hidden) rec.hidden = true; }
    function frame(t) {
      if (rec.done) return;
      if (rec.n < rec.ts.length) rec.ts[rec.n++] = t;
      if (t - rec.t0 >= dur) { finish(); return; }
      requestAnimationFrame(frame);
    }
    function finish() {
      if (rec.done) return;
      rec.done = true;
      clearTimeout(rec.guard);
      rec.off.forEach(function (f) { try { f(); } catch (e) { /* ignore */ } });
      document.removeEventListener('visibilitychange', onVis);
      if (dot.parentNode) dot.parentNode.removeChild(dot);
      rec.c1 = labCounters();
      var text;
      try { text = labReport(rec); } catch (e) { say('lab report', e); text = 'The recording could not be summarised: ' + (e && e.message); }
      LAB.last = text;
      LAB.rec = null;
      present(text, 0);
    }
    /* never open over a sheet the player is in the middle of (an Overhaul confirmation, say) */
    function present(text, tries) {
      if (document.body.classList.contains('has-modal') && tries < 240) {
        if (!tries) toast('Recording finished. The result opens when this sheet closes.');
        setTimeout(function () { present(text, tries + 1); }, 250);
        return;
      }
      labShow(text);
    }
    /* let the Workbench finish sliding away (the sheet is removed 240 ms after closing) before the clock starts */
    setTimeout(function () {
      if (I.on) {
        rec.off.push(I.on('reset', function (d) { note((d && d.tier) || 'reset'); }));
        rec.off.push(I.on('temper', function () { note('temper'); }));
      }
      document.addEventListener('visibilitychange', onVis);
      rec.c0 = labCounters();
      rec.t0 = performance.now();
      rec.guard = setTimeout(function () { rec.cut = true; finish(); }, dur + 3000);   /* a backgrounded tab gets no frames */
      requestAnimationFrame(frame);
    }, Math.max(0, Number(LAB.settle) || 0));
    return true;
  }

  function buildLab(wrap) {
    wrap.appendChild(el('div', 'st-dev-h', 'Performance lab'));
    wrap.appendChild(el('p', 'st-note', 'Record closes this panel and measures every frame for ' + Math.round(LAB.ms / 1000) +
      ' s while you play. Rewind or Overhaul while the small dot in the corner is showing. The result opens by itself.'));
    var grid = el('div', 'st-dev-grid');
    var recBtn = btn('Record ' + Math.round(LAB.ms / 1000) + ' s', 'primary', function () { tapFx(); labStart(); }, 'st-dev-btn st-lab-rec');
    grid.appendChild(recBtn);
    var lastBtn = btn('Last result', '', function () { if (LAB.last) labShow(LAB.last); }, 'st-dev-btn st-lab-last');
    lastBtn.disabled = !LAB.last;
    grid.appendChild(lastBtn);
    wrap.appendChild(grid);

    wrap.appendChild(el('div', 'st-dev-h st-lab-warn', 'Hide one layer: testing only'));
    wrap.appendChild(el('p', 'st-note', 'Not saved; all off after a reload. Switch one on, close this panel and Rewind. If the stutter goes, that layer costs the frames. Then record with it on.'));
    var root = document.documentElement, list = el('div', 'st-lab-sw');
    LAB_SWITCHES.forEach(function (x, k) {
      var row = el('div', 'row st-row');
      var text = el('div', 'st-text');
      var lab = el('div', 'st-label', x[1]);
      lab.id = 'st-lab-' + k + '-l';
      text.appendChild(lab);
      text.appendChild(el('div', 'st-desc', x[2]));
      var tg = el('button', 'toggle st-toggle');
      tg.type = 'button';
      tg.setAttribute('aria-labelledby', lab.id);
      tg.setAttribute('data-lab', x[0]);
      setPressed(tg, root.classList.contains(x[0]));
      row.appendChild(text);
      row.appendChild(tg);
      row.addEventListener('click', function () {
        var on = !root.classList.contains(x[0]);
        root.classList.toggle(x[0], on);
        setPressed(tg, on);
        tapFx();
      });
      list.appendChild(row);
    });
    wrap.appendChild(list);
  }

  function openWorkbench() {
    if (devOpen || !I.S || !ui.modal) return;
    var rec = { alive: true, raf: 0, timer: 0, speeds: [] };
    var wrap = el('div', 'st-dev');

    wrap.appendChild(el('div', 'st-dev-h', 'Game speed'));
    var seg = el('div', 'seg st-seg st-dev-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Game speed');
    SPEEDS.forEach(function (n) {
      var b = el('button', '', n + 'x');
      b.type = 'button';
      b.addEventListener('click', function () {
        var s = I.S;
        if (s) { s.dev = s.dev || {}; s.dev.speed = n; }
        paintSpeed();
        tapFx();
      });
      seg.appendChild(b);
      rec.speeds.push({ n: n, btn: b });
    });
    wrap.appendChild(seg);

    function paintSpeed() {
      var cur = I.S && I.S.dev ? Number(I.S.dev.speed) : 1;
      rec.speeds.forEach(function (x) { setPressed(x.btn, x.n === cur); });
    }

    wrap.appendChild(el('div', 'st-dev-h', 'Time and resources'));
    var grid = el('div', 'st-dev-grid');
    function act(label, fn) {
      var b = el('button', 'btn st-dev-btn', label);
      b.type = 'button';
      b.addEventListener('click', function () {
        var s = I.S;
        if (!s) return;
        try { fn(s); } catch (e) { say('workbench:' + label, e); toast('That did not work. See the console.', 'bad'); }
        if (I.dirty) { try { I.dirty(s); } catch (e2) { say('dirty', e2); } }
        tapFx();
      });
      grid.appendChild(b);
    }
    act('+1 min', function (s) { advance(s, 60); });
    act('+1 hour', function (s) { advance(s, 3600); });
    act('Ticks ×1e3', function (s) {
      if (I.sim && I.sim.addRes) I.sim.addRes(s, 'ticks', s.res.ticks.mul(1e3).add(1e3));
    });
    act('+Cogs', function (s) { grant(s, 'cogs'); });
    act('+Blueprints', function (s) { grant(s, 'blueprints'); });
    act('+Sparks', function (s) { grant(s, 'sparks'); });
    act('Spawn Golden Cog', function (s) {
      if (s.golden) s.golden.next = 0;
      toast('A Golden Cog is due');
    });
    act('Build next part free', function (s) { buildNext(s); });
    wrap.appendChild(grid);

    wrap.appendChild(el('div', 'st-dev-h', 'Diagnostics'));
    /* A 10 s measurement on THIS device: real frame times and where the main thread's share of each frame goes.
       Headless test machines rasterise in software, so only a number taken on the phone itself means anything. */
    var benchBtn = el('button', 'btn st-dev-btn', 'Benchmark (10 s)');
    benchBtn.type = 'button';
    var benchOut = el('pre', 'st-bench');
    benchOut.hidden = true;
    benchBtn.addEventListener('click', function () {
      if (benchBtn._busy) return;
      benchBtn._busy = true; benchBtn.textContent = 'Measuring…';
      var T = {}, restore = [], frames = [], last = 0, t0 = performance.now(), layouts = 0;
      function wrapFn(obj, key, name) {
        if (!obj || typeof obj[key] !== 'function') return;
        var f = obj[key];
        obj[key] = function () { var a = performance.now(); var r = f.apply(this, arguments); T[name] = (T[name] || 0) + performance.now() - a; return r; };
        restore.push(function () { obj[key] = f; });
      }
      wrapFn(I.sim, 'step', 'sim'); wrapFn(I.render, 'draw', 'gears'); wrapFn(I.fx, 'frame', 'effects'); wrapFn(I.ui, 'update', 'interface'); wrapFn(I.audio, 'frame', 'audio');
      function tick(t) {
        if (last) frames.push(t - last);
        last = t;
        if (performance.now() - t0 < 10000) { requestAnimationFrame(tick); return; }
        restore.forEach(function (r) { r(); });
        frames.sort(function (a, b) { return a - b; });
        var n = frames.length || 1, sum = 0, k;
        for (k = 0; k < frames.length; k++) sum += frames[k];
        var q = function (p) { return (frames[Math.min(n - 1, Math.floor(n * p))] || 0).toFixed(1); };
        var slow = 0; for (k = 0; k < frames.length; k++) if (frames[k] > 25) slow++;
        var S = I.render && I.render._S, cv = document.getElementById('gears'), fx = document.getElementById('fx');
        var lines = ['frames      ' + n + ' in 10 s  (' + (n / (sum / 1000)).toFixed(1) + ' fps)',
          'frame ms    median ' + q(0.5) + '   95% ' + q(0.95) + '   worst ' + (frames[n - 1] || 0).toFixed(1),
          'slow frames ' + slow + ' over 25 ms', 'main thread, ms per frame:'];
        var tot = 0;
        ['gears', 'effects', 'interface', 'sim', 'audio'].forEach(function (name) { var v = (T[name] || 0) / n; tot += v; lines.push('  ' + (name + '          ').slice(0, 10) + v.toFixed(2)); });
        lines.push('  ' + 'total     ' + tot.toFixed(2) + '  of ' + (sum / n).toFixed(1) + ' per frame');
        lines.push('quality     ' + (S && S.q !== undefined ? S.q : '?') + '   pixel ratio ' + (window.devicePixelRatio || 1));
        lines.push('canvases    gears ' + (cv ? cv.width + 'x' + cv.height : '?') + '   effects ' + (fx ? fx.width + 'x' + fx.height : '?'));
        lines.push('tab ' + (I.ui && I.ui.tab) + '   speed x' + (I.S && I.S.dev ? I.S.dev.speed : 1) + '   ' + (I.VERSION ? 'v' + I.VERSION : ''));
        benchOut.textContent = lines.join('\n'); benchOut.hidden = false;
        benchBtn._busy = false; benchBtn.textContent = 'Benchmark (10 s)';
      }
      requestAnimationFrame(tick);
    });
    wrap.appendChild(benchBtn);
    wrap.appendChild(benchOut);
    try { buildLab(wrap); } catch (eLab) { say('lab', eLab); }
    var fpsRow = el('div', 'row st-row st-dev-fps');
    fpsRow.appendChild(el('span', 'st-label', 'Frame rate'));
    var fpsEl = el('span', 'st-val st-fps num', '-- fps');
    fpsRow.appendChild(fpsEl);
    wrap.appendChild(fpsRow);
    var frames = 0;
    function frame() {
      frames++;
      if (rec.alive) rec.raf = requestAnimationFrame(frame);
    }
    rec.raf = requestAnimationFrame(frame);
    rec.timer = setInterval(function () {
      setText(fpsEl, frames + ' fps');
      frames = 0;
      paintSpeed();
    }, 1000);

    rec.handle = ui.modal({
      title: 'Workbench (dev)',
      node: wrap,
      onClose: function () {
        rec.alive = false;
        if (rec.raf) cancelAnimationFrame(rec.raf);
        clearInterval(rec.timer);
        devOpen = null;
      },
      buttons: [{ label: 'Close', kind: 'ghost' }]
    });
    devOpen = rec;
    paintSpeed();
  }

  /* ---------- registration ---------- */
  ui.moreViews.settings = { mount: mount, update: update };
  /* lab: ms / settle are read when a recording starts (the check script shortens them); start() records without the panel */
  I.workbench = { open: openWorkbench, lab: LAB };
  LAB.start = labStart;
  if (I.on) {
    I.on('dev', function () {
      try { openWorkbench(); } catch (e) { say('dev', e); }
    });
  }
})(globalThis.IDOL = globalThis.IDOL || {});
