/* idol — panel-settings: the Settings view (rendered inside the More tab), the save Export / Import /
   Hard reset flows, and the hidden Workbench (dev) panel that opens on I.emit('dev') (seven taps on the
   wordmark). Registers I.ui.moreViews.settings = { mount(el), update(s) } and I.workbench = { open() }.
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
  function copyCode(ta, text) {
    function fallback() {
      var ok = false;
      try {
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        ok = !!(document.execCommand && document.execCommand('copy'));
        ta.blur();
      } catch (e) { say('copy', e); }
      if (ok) toast('Save code copied', 'good');
      else toast('Select the code and copy it by hand', 'warn');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('Save code copied', 'good'); }, fallback);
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
    location.reload();
    return true;
  }

  function openImport() {
    var wrap = el('div', 'st-wrap');
    wrap.appendChild(el('p', 'modal-text', 'Paste a save code. Importing replaces the mechanism on this device, and you will be asked to confirm first.'));
    var ta = el('textarea', 'st-code');
    ta.placeholder = 'idol save code';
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
    location.reload();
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
      aText.appendChild(el('div', 'st-label', 'Install idol'));
      var aDesc = el('div', 'st-desc', '');
      aText.appendChild(aDesc);
      aRow.appendChild(aText);
      var aBtn = btn('Install', 'primary', function () {
        if (!I.pwa.install) return;
        I.pwa.install().then(function (outcome) {
          if (outcome === 'accepted') toast('Installing idol');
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
    cred.appendChild(el('b', '', 'idol'));
    cred.appendChild(document.createTextNode(' — a clockwork idle'));
    if (I.VERSION) cred.appendChild(document.createTextNode('  ·  v' + I.VERSION));
    root.appendChild(cred);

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

    ui.modal({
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
  I.workbench = { open: openWorkbench };
  if (I.on) {
    I.on('dev', function () {
      try { openWorkbench(); } catch (e) { say('dev', e); }
    });
  }
})(globalThis.IDOL = globalThis.IDOL || {});
