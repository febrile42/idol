/* idol — app shell and shared UI kit. Lane: shell. Contract §8 "Layout" and "Shell".
   Owns the HUD, hint line, tab bar, panel host, toasts, modals and the buy button.
   Exposes I.ui: init update panels partViews lastTap go toast modal confirm buyButton icon buyModeToggle
   (plus small helpers: text, tab, tabState). Nothing here touches the DOM until I.ui.init(). */
(function (I) {
  'use strict';

  var ui = I.ui = I.ui || {};
  ui.panels = ui.panels || {};
  ui.partViews = ui.partViews || {};
  ui.lastTap = ui.lastTap || { x: 0, y: 0 };
  ui.tab = null;

  var doc = typeof document !== 'undefined' ? document : null;
  var BAL = I.BAL || {};
  var built = false;
  var errSeen = {};

  /* ---------- tiny helpers ---------- */
  function errOnce(tag, e) {
    if (errSeen[tag]) return;
    errSeen[tag] = 1;
    console.error('[idol/ui ' + tag + ']', e);
  }
  function byId(id) { return doc.getElementById(id); }
  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  /* cached writers: the DOM is only touched when a value actually changes */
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
  function nowMs() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }
  function haptic(k) { try { if (I.haptic) I.haptic(k); } catch (e) { /* optional */ } }
  function emitUi(type) { try { I.emit('ui', { type: type }); } catch (e) { errOnce('emit', e); } }
  function num(x) { return x && typeof x.toNumber === 'function' ? x.toNumber() : Number(x) || 0; }
  function bnGte(x, n) { return x && typeof x.gte === 'function' ? x.gte(n) : Number(x) >= n; }
  function bnZero(x) { return !x || (typeof x.isZero === 'function' ? x.isZero() : !Number(x)); }
  function fmt(x, o) { return I.fmt ? I.fmt(x, o) : String(num(x)); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function resName(res) { return res ? res.charAt(0).toUpperCase() + res.slice(1) : ''; }
  function curState() { return I.S; }
  ui.text = setText;

  /* ---------- icons (inline SVG, currentColor) ---------- */
  function r2(x) { return Math.round(x * 100) / 100; }
  /* toothed wheel outline: n trapezoid teeth between radii ri and ro, optional round hole */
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
    if (hole) d += 'M' + r2(cx + hole) + ' ' + cy + 'a' + hole + ' ' + hole + ' 0 1 0 ' + r2(-2 * hole) + ' 0a' + hole + ' ' + hole + ' 0 1 0 ' + r2(2 * hole) + ' 0Z';
    return d;
  }
  var SK = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
  var ICONS = {
    ticks: '<circle cx="12" cy="13.4" r="7.3" ' + SK + ' stroke-width="2"/><path d="M12 8.8v4.8l3 1.8M9.6 2.7h4.8M12 2.7v2.2" ' + SK + ' stroke-width="2"/>',
    cogs: '<path fill="currentColor" fill-rule="evenodd" d="' + gearD(12, 12, 10.4, 7.7, 9, 3.2) + '"/>',
    blueprints: '<path d="M5 3.5h10.4L19 7.1v13.4H5z" ' + SK + ' stroke-width="2"/><path d="M15.2 3.7v3.6H19M8.4 11.4h7.2M8.4 14.4h7.2M8.4 17.4h4.2" ' + SK + ' stroke-width="1.7"/>',
    sparks: '<path fill="currentColor" d="M10.5 2.5c.6 4.8 2.6 7 7.6 7.6-5 .6-7 2.8-7.6 7.6-.6-4.8-2.6-7-7.6-7.6 5-.6 7-2.8 7.6-7.6z"/><path fill="currentColor" d="M18.2 13.6c.3 2.3 1.2 3.2 3.4 3.5-2.2.3-3.1 1.2-3.4 3.5-.3-2.3-1.2-3.2-3.4-3.5 2.2-.3 3.1-1.2 3.4-3.5z"/>',
    pulse: '<path fill="currentColor" d="M12 20.6C5.3 15.9 3 12.4 3 9.1 3 6.4 5 4.4 7.5 4.4c1.8 0 3.4 1 4.5 2.7 1.1-1.700 2.700-2.700 4.500-2.700C19 4.400 21 6.400 21 9.100c0 3.300-2.300 6.800-9 11.500z"/>',
    steam: '<path d="M6.5 21c-2-2.300 2-4.200 0-6.600s2-4.300 0-6.700M12 20c-2-2.300 2-4.200 0-6.600s2-4.300 0-6.700M17.500 21c-2-2.300 2-4.200 0-6.600s2-4.300 0-6.700" ' + SK + ' stroke-width="2"/>',
    grip: '<path d="M10 4.600C5.800 4.600 4 8 4 12s1.800 7.400 6 7.400M14 4.600c4.200 0 6 3.400 6 7.400s-1.800 7.400-6 7.400" ' + SK + ' stroke-width="2.200"/><circle cx="12" cy="12" r="2.400" fill="currentColor"/>',
    reach: '<path d="M7 12h12M14.500 6.500 20.500 12l-6 5.500" ' + SK + ' stroke-width="2.200"/><circle cx="4.600" cy="12" r="2.300" fill="currentColor"/>',
    miles: '<path d="M8.300 21.200 10.400 3h3.200l2.100 18.200z" ' + SK + ' stroke-width="2"/><path d="M12 6.200v2.600M12 11.200v2.600M12 16.200v2.600" ' + SK + ' stroke-width="1.800"/>',
    thought: '<path d="M12 2.800a6 6 0 0 0-3.700 10.700c.7.600 1.100 1.300 1.100 2.200h5.200c0-.9.400-1.600 1.100-2.200A6 6 0 0 0 12 2.800zM9.600 19h4.800M10.500 21.600h3" ' + SK + ' stroke-width="2"/>',
    chimes: '<path fill="currentColor" d="M12 2.300a1.700 1.700 0 0 0-1.700 1.900C7.400 5 5.900 7.400 5.900 10.300c0 3.900-.9 5.400-2.300 6.700h16.800c-1.400-1.300-2.300-2.800-2.300-6.700 0-2.900-1.500-5.300-4.400-6.100A1.700 1.700 0 0 0 12 2.300z"/><path d="M9.700 19.600a2.400 2.400 0 0 0 4.600 0" ' + SK + ' stroke-width="2"/>',
    lock: '<rect x="5" y="10.500" width="14" height="10" rx="2.300" fill="currentColor"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500" ' + SK + ' stroke-width="2.200"/>',
    check: '<path d="M4.500 12.800l4.800 4.800L19.600 6.800" ' + SK + ' stroke-width="2.800"/>',
    close: '<path d="M6 6l12 12M18 6 6 18" ' + SK + ' stroke-width="2.400"/>'
  };
  function icon(name) {
    var p = ICONS[name];
    if (!p) return '';
    return '<svg class="ico ico-' + name + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + p + '</svg>';
  }

  /* tab icons: stroke style so the selected state can fill them */
  function tabSvg(inner) {
    return '<svg class="tab-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false" ' + SK + ' stroke-width="1.700">' + inner + '</svg>';
  }
  var MOTH_WING = '<path d="M11.300 8.700C9.400 5.300 4.600 4.800 3.100 8c-1.100 2.600 1.600 5.400 8.200 5.600z" class="soft"/><path d="M11.300 14c-3.400 0-5.800 1.800-5.400 4.300.4 2.300 3.500 2.300 5.400-.8z" class="soft"/>';
  var TABICON = {
    mech: tabSvg('<path class="soft" d="' + gearD(12, 12, 9.600, 7.200, 8, 0) + '"/><circle cx="12" cy="12" r="2.800"/>'),
    workshop: tabSvg('<path class="soft" d="M2.500 9.500c3.300-.2 4.700-3.500 8.700-3.500h10.300v4H17.800c-.9 1.500-2.300 2.100-3.700 2.200V14l2.600 2.500V19H7.300v-2.500L9.900 14v-1.800c-3.600-.1-6.300-1.200-7.400-2.700z"/>'),
    automaton: tabSvg('<rect class="soft" x="8" y="2.800" width="8" height="6" rx="2"/><path d="M12 8.800v1.400"/><rect class="soft" x="6.500" y="10.200" width="11" height="6.600" rx="1.800"/><path d="M6.500 11.700 3.300 15M17.500 11.700l3.200 3.300M9.700 16.800v4.500M14.300 16.800v4.500"/><circle cx="12" cy="13.500" r="1.400" fill="currentColor" stroke="none"/><circle cx="10.200" cy="5.800" r=".7" fill="currentColor" stroke="none"/><circle cx="13.800" cy="5.800" r=".7" fill="currentColor" stroke="none"/>'),
    menagerie: tabSvg(MOTH_WING + '<g transform="matrix(-1 0 0 1 24 0)">' + MOTH_WING + '</g><path d="M12 7v12.200"/><circle cx="12" cy="6.200" r="1.300" fill="currentColor"/><path d="M11.300 5.200C10.600 3.600 9.400 3 8.300 3.200M12.700 5.200c.7-1.600 1.900-2.200 3-2"/>'),
    tower: tabSvg('<path class="soft" d="M6.200 21V9.200L12 2.600l5.800 6.600V21z"/><circle cx="12" cy="12" r="3.500"/><path d="M12 10v2l1.300.9M4.300 21h15.400M10 21v-3h4v3"/>'),
    more: tabSvg('<path d="M4.500 16.500 10 9.500l4.500 3.700 5-6.200"/><circle cx="4.500" cy="16.500" r="2.200" fill="currentColor"/><circle cx="10" cy="9.500" r="2.200" fill="currentColor"/><circle cx="14.500" cy="13.200" r="2.200" fill="currentColor"/><circle cx="19.500" cy="7" r="2.200" fill="currentColor"/><path d="M3 21h18" opacity=".45"/>')
  };

  var TABS = [
    { id: 'mech',      label: 'Mechanism' },
    { id: 'workshop',  label: 'Workshop',  lock: 'The Workshop opens at 10M Ticks in a run, or on your first Rewind.' },
    { id: 'automaton', label: 'Automaton', lock: 'The Automaton wakes at 1e30 Ticks in a single Overhaul run.' },
    { id: 'menagerie', label: 'Menagerie', lock: 'Build the Head, or Awaken, to open the Menagerie.' },
    { id: 'tower',     label: 'Clocktower', late: true },   // absent, not locked, until Lucid: nobody else loses tab width
    { id: 'more',      label: 'More' }
  ];
  var TABIDX = {};
  TABS.forEach(function (t, i) { t.i = i; TABIDX[t.id] = t; });

  /* ---------- DOM references (filled in init) ---------- */
  var D = {};
  var panelEls = {}, panelMounted = {}, panelScroll = {};
  var toggles = [];

  /* ====================================================================
     Tabs: unlock rules, badges, switching
     ==================================================================== */
  function tabUnlocked(s, id) {
    if (id === 'mech' || id === 'more') return true;
    if (id === 'tower') return towerOpen(s);             // before `seen`: that only says it was visited
    if (s.seen && s.seen['tab:' + id]) return true;
    var c = s.counts || {}, t = s.tot || {};
    if (id === 'workshop') return (c.rewinds || 0) >= 1 || bnGte(t.ticksRewind, 1e7);
    if (id === 'automaton') return (c.overhauls || 0) >= 1 || bnGte(t.ticksOverhaul, 1e30);
    if (id === 'menagerie') return (s.built || 0) >= 7 || (c.awakens || 0) >= 1;
    return true;
  }
  function towerOpen(s) {
    try { return !!(s && s.tower && I.tower && I.tower.open && I.tower.open(s)); } catch (e) { errOnce('tower.open', e); return false; }
  }
  ui.tabState = function (id) { return tabUnlocked(curState(), id); };

  function checkUnlocks(s) {
    if (!s.seen) s.seen = {};
    for (var i = 0; i < TABS.length; i++) {
      var t = TABS[i];
      if (!t.lock || s.seen['tab:' + t.id]) continue;
      if (tabUnlocked(s, t.id)) {
        s.seen['tab:' + t.id] = true;
        D.popTab = t.id;
        try { I.emit('unlock', { what: t.id }); } catch (e) { errOnce('unlock', e); }
      }
    }
  }

  /* A late tab has no place in the bar until it opens, so the glow under the selected tab counts only the tabs shown. */
  function placeTabs(s) {
    var n = 0, i, t, on = 0;
    for (i = 0; i < TABS.length; i++) {
      t = TABS[i];
      var show = !t.late || tabUnlocked(s, t.id);
      setHidden(t.node, !show);
      if (!show) continue;
      if (ui.tab === t.id) on = n;
      n++;
    }
    setCls(D.tabbar, 'is-six', n > 5);
    /* with six tabs the last one is 0.72 of a tab wide (31-shell.css): the glow keeps its width and centres on it */
    setVar(D.tabbar, '--n', String(n > 5 ? n - 0.28 : n));
    setVar(D.tabbar, '--i', String(n > 5 && on === n - 1 ? on - 0.14 : on));
  }

  function syncTabs(s) {
    /* a reset or an imported save can close the Clocktower while it is on screen */
    if (ui.tab && TABIDX[ui.tab].late && !tabUnlocked(s, ui.tab)) { ui.go('mech'); return; }
    placeTabs(s);
    for (var i = 0; i < TABS.length; i++) {
      var t = TABS[i], n = t.node;
      var open = tabUnlocked(s, t.id);
      setCls(n, 'is-locked', !open);
      setCls(n, 'is-on', ui.tab === t.id);
      if (n._sel !== (ui.tab === t.id)) {
        n._sel = ui.tab === t.id;
        n.setAttribute('aria-selected', n._sel ? 'true' : 'false');
      }
      if (D.popTab === t.id) {
        D.popTab = null;
        n.classList.remove('tab-pop'); void n.offsetWidth; n.classList.add('tab-pop');
      }
    }
  }

  /* the Pendulum makes the Awakens: one that is ready is nothing for the player to do */
  function selfAwaken(s) { return towerOpen(s) && I.tower.pendulum(s).on && !I.tower.resting(s); }
  /* Which purchases are affordable right now, per tab. A dot shows when a key appears that the player has not
     seen since last visiting the tab. */
  function affordKeys(s, tab) {
    var out = {}, i;
    function can(a, key) { try { if (I.can(s, a)) out[key] = 1; } catch (e) { /* ignore */ } }
    if (tab === 'workshop') {
      var ws = BAL.WORKSHOP || [];
      for (i = 0; i < ws.length; i++) can({ k: 'workshop', id: ws[i].id }, 'w:' + ws[i].id);
      try {
        if (I.layers && I.layers.masterworksOpen && I.layers.masterworksOpen(s)) {
          var mw = BAL.MASTERWORKS || [];
          for (i = 0; i < mw.length; i++) can({ k: 'workshop', id: mw[i].id }, 'w:' + mw[i].id);
        }
      } catch (e0) { /* ignore */ }
      try { if (I.layers && I.layers.canRewind(s)) out.rewind = 1; } catch (e1) { /* ignore */ }
      try { if (I.layers && I.layers.canOverhaul(s)) out.overhaul = 1; } catch (e2) { /* ignore */ }
    } else if (tab === 'automaton') {
      can({ k: 'build' }, 'build');
      for (i = 0; i < 4; i++) can({ k: 'chamber', i: i }, 'c:' + i);
      var mind = BAL.MIND || [];
      for (i = 0; i < mind.length; i++) can({ k: 'mind', id: mind[i].id }, 'm:' + mind[i].id);
    } else if (tab === 'menagerie') {
      var cr = BAL.CREATURES || [];
      for (i = 0; i < cr.length; i++) can({ k: 'creature', id: cr[i].id }, 'cr:' + cr[i].id);
      try { if (I.layers && I.layers.canAwaken(s) && !selfAwaken(s)) out.awaken = 1; } catch (e3) { /* ignore */ }
      /* a deeper Dream that can begin now (Hour VIII) */
      var ds = BAL.DREAMS || [];
      if (towerOpen(s) && I.tower.deepOpen(s)) for (i = 0; i < ds.length; i++) can({ k: 'dream', id: ds[i].id }, 'dd:' + ds[i].id);
    } else if (tab === 'tower') {
      var tb = BAL.TOWER || {}, cs = tb.COMPS || [];
      try {
        if (I.tower.hourAt(s)) for (i = 0; i < (tb.WHEELS || []).length; i++) can({ k: 'towerWheel', i: i, n: 1 }, 'tw:' + i);   // no Hour left to strike: nothing to point at
        if (I.tower.slotsOpen(s) > 0) for (i = 0; i < cs.length; i++) { can({ k: 'compBuy', id: cs[i].id }, 'co:' + cs[i].id); can({ k: 'compUp', id: cs[i].id }, 'cu:' + cs[i].id); }
        if (I.tower.march(s).open) for (i = 0; i < tb.MARCH.length; i++) can({ k: 'marchUp', id: tb.MARCH[i].id }, 'mu:' + tb.MARCH[i].id);
        var nn = I.tower.ninth(s);
        if (nn.open && (!nn.on || I.mods(s).noAuto)) can({ k: 'ninth' }, 'ninth');            // it buys its own levels otherwise
      } catch (e5) { /* ignore */ }
      try { if (I.tower.canStrike(s)) out.strike = 1; } catch (e4) { /* ignore */ }
    }
    return out;
  }
  function updateBadges(s) {
    var known = D.known || (D.known = {});
    for (var i = 0; i < TABS.length; i++) {
      var t = TABS[i];
      if (t.id === 'mech' || t.id === 'more') continue;
      var unlocked = tabUnlocked(s, t.id);
      var cur = unlocked ? affordKeys(s, t.id) : {};
      var prev = known[t.id], k, fresh = false;
      if (!prev || ui.tab === t.id) {
        known[t.id] = cur;
      } else {
        var kept = {};
        for (k in cur) { if (prev[k]) kept[k] = 1; else fresh = true; }
        known[t.id] = kept;
      }
      if (t.late && unlocked && !s.seen['tab:' + t.id]) fresh = true;   // opened, never visited
      setCls(t.node, 'has-dot', fresh && unlocked);
    }
  }

  /* ====================================================================
     Back button / back swipe: one history entry per open layer
     ====================================================================
     A layer is anything Back should close: a modal sheet, a body-part screen, a tab other than the Mechanism.
     Opening one pushes a history entry; the system Back (or a back swipe) pops it and runs its undo. A layer closed
     from inside the app drops its own entry, so the two stacks stay the same length. With nothing open, Back leaves
     the app as usual. */
  var navStack = [], navSkip = 0, navBacking = false;
  var navOk = typeof history !== 'undefined' && typeof history.pushState === 'function' && typeof window !== 'undefined';
  ui.navPush = function (kind, undo) {
    var e = { kind: kind, undo: undo, dead: false };
    if (!navOk) return e;
    navStack.push(e);
    try { history.pushState({ idol: navStack.length }, ''); } catch (err) { navStack.pop(); }
    return e;
  };
  /* the layer was closed by a tap inside the app: give its history entry back */
  ui.navDrop = function (e) {
    if (!navOk || !e || navBacking) return;
    var i = navStack.lastIndexOf(e);
    if (i < 0) return;
    if (i === navStack.length - 1) { navStack.pop(); navSkip++; try { history.back(); } catch (err) { navSkip--; } }
    else e.dead = true;                                  // not on top: its entry is consumed when Back reaches it
  };
  ui.navDepth = function () { return navStack.length; };
  if (navOk) {
    window.addEventListener('popstate', function () {
      if (navSkip > 0) { navSkip--; return; }
      var e = navStack.pop();
      if (!e) return;                                    // nothing of ours is open: let the browser have it
      if (e.dead) { try { history.back(); } catch (err) { /* ignore */ } return; }   // already closed: step past it to the next layer
      navBacking = true;
      try { e.undo(); } catch (err2) { errOnce('nav.undo', err2); }
      navBacking = false;
    });
  }
  var tabNav = null;                                     // the entry that means "a tab other than the Mechanism is open"

  ui.go = function (tab, sub) {
    if (!built) return false;
    var t = TABIDX[tab], s = curState();
    if (!t) return false;
    if (t.late && !(s && tabUnlocked(s, tab))) return false;
    if (s && !tabUnlocked(s, tab)) {
      ui.toast(t.lock, 'warn');
      emitUi('deny');
      haptic('tap');
      return false;
    }
    var prev = ui.tab;
    if (prev === tab) {
      var pp = ui.panels[tab];
      if (sub != null && pp && typeof pp.go === 'function') { try { pp.go(sub); } catch (e) { errOnce('panel.go', e); } }
      return true;
    }
    if (prev) {
      var old = ui.panels[prev], oe = panelEls[prev];
      panelScroll[prev] = oe.scrollTop;
      if (old && old.onHide) { try { old.onHide(); } catch (e1) { errOnce('onHide', e1); } }
      oe.hidden = true;
    }
    ui.tab = tab;
    /* Back from any other tab returns to the Mechanism; one entry covers all of them */
    if (tab !== 'mech' && !tabNav) tabNav = ui.navPush('tab', function () { tabNav = null; ui.go('mech'); });
    else if (tab === 'mech' && tabNav) { var te = tabNav; tabNav = null; ui.navDrop(te); }
    if (t.late && s.seen) s.seen['tab:' + tab] = true;
    if (tab !== 'automaton' && I.view) I.view.train = 'main';
    var pe = panelEls[tab], p = ui.panels[tab];
    pe.hidden = false;
    if (!panelMounted[tab]) {
      panelMounted[tab] = true;
      if (p && typeof p.mount === 'function') {
        try { p.mount(pe); } catch (e2) { errOnce('mount:' + tab, e2); }
      } else {
        var c = el('div', 'card');
        c.appendChild(el('div', 'card-title', t.label));
        c.appendChild(el('div', 'muted', 'This part of the mechanism is not installed yet.'));
        pe.appendChild(c);
      }
    }
    pe.scrollTop = panelScroll[tab] || 0;
    pe.classList.remove('panel-in'); void pe.offsetWidth; pe.classList.add('panel-in');
    if (p) {
      try {
        if (p.onShow) p.onShow(sub);
        if (sub != null && typeof p.go === 'function') p.go(sub);
        if (s && p.update) p.update(s);
      } catch (e3) { errOnce('onShow:' + tab, e3); }
    }
    if (s) { syncTabs(s); }
    if (prev) { emitUi('tab'); haptic('tap'); }
    return true;
  };

  /* ====================================================================
     Toasts
     ==================================================================== */
  var toastList = [];
  var held = null;                                       // toasts waiting for the Clocktower's opening scene to end
  ui.toast = function (msg, kind) {
    if (!doc || !D.toasts || !msg) return;
    if (held) { held.push([msg, kind]); return; }
    var i, ex;
    for (i = 0; i < toastList.length; i++) {
      if (toastList[i].msg === msg && !toastList[i].dead) { ex = toastList[i]; break; }
    }
    if (ex) {
      clearTimeout(ex.timer);
      ex.node.classList.remove('toast-bump'); void ex.node.offsetWidth; ex.node.classList.add('toast-bump');
      ex.timer = setTimeout(function () { dismiss(ex); }, ex.life);
      return;
    }
    var n = el('div', 'toast' + (kind ? ' toast-' + kind : ''));
    n.setAttribute('role', 'status');
    n.appendChild(el('span', 'toast-pip'));
    n.appendChild(el('span', 'toast-msg', msg));
    D.toasts.appendChild(n);
    var life = Math.min(5200, 2100 + msg.length * 38);
    var t = { msg: msg, kind: kind, node: n, life: life, dead: false, timer: 0 };
    t.timer = setTimeout(function () { dismiss(t); }, life);
    toastList.push(t);
    while (toastList.filter(function (x) { return !x.dead; }).length > 3) {
      var oldest = toastList.filter(function (x) { return !x.dead; })[0];
      dismiss(oldest);
    }
    requestAnimationFrame(function () { n.classList.add('in'); });
  };
  /* take back what is on screen (the Dream that made the player Lucid has just said so) and keep all that follows until freeToasts */
  function holdToasts() {
    held = [];
    toastList.forEach(function (t) {
      if (t.dead) return;
      held.push([t.msg, t.kind]);
      dismiss(t);
    });
  }
  function freeToasts() {
    var h = held || [];
    held = null;
    h.forEach(function (x) { ui.toast(x[0], x[1]); });
  }
  function dismiss(t) {
    if (t.dead) return;
    t.dead = true;
    clearTimeout(t.timer);
    t.node.classList.remove('in');
    t.node.classList.add('out');
    setTimeout(function () {
      if (t.node.parentNode) t.node.parentNode.removeChild(t.node);
      var k = toastList.indexOf(t);
      if (k >= 0) toastList.splice(k, 1);
    }, 260);
  }

  /* ====================================================================
     Modals
     ==================================================================== */
  var modalStack = [];
  ui.modal = function (o) {
    o = o || {};
    var dismissable = o.dismissable !== false;
    var ov = el('div', 'modal-ov');
    var sheet = el('div', 'modal');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    if (o.title) sheet.setAttribute('aria-label', o.title);
    sheet.tabIndex = -1;
    var head = el('div', 'modal-head');
    if (o.title) head.appendChild(el('h2', 'modal-title', o.title));
    else head.classList.add('no-title');
    var closed = false;
    var handle = { el: sheet, close: close };
    /* Back closes the sheet; one that cannot be dismissed takes its entry again and stays */
    var navE = ui.navPush('modal', function onBack() { if (dismissable) close(); else navE = ui.navPush('modal', onBack); });
    if (dismissable) {
      var x = el('button', 'modal-x');
      x.type = 'button';
      x.setAttribute('aria-label', 'Close');
      x.innerHTML = icon('close');
      x.addEventListener('click', function () { close(); });
      head.appendChild(x);
    }
    sheet.appendChild(head);
    var body = el('div', 'modal-body scroll');
    if (o.node) body.appendChild(o.node);
    else if (o.html != null) body.innerHTML = o.html;
    sheet.appendChild(body);
    if (o.buttons && o.buttons.length) {
      var foot = el('div', 'modal-btns');
      o.buttons.forEach(function (b) {
        var bt = el('button', 'btn ' + (b.kind || ''), b.label);
        bt.type = 'button';
        bt.addEventListener('click', function () {
          haptic('tap');
          var keep = false;
          try { if (b.onTap) keep = b.onTap(handle) === false; } catch (e) { errOnce('modal.onTap', e); }
          if (!keep) close();
        });
        foot.appendChild(bt);
      });
      sheet.appendChild(foot);
    }
    ov.appendChild(sheet);
    if (dismissable) {
      ov.addEventListener('pointerdown', function (e) { ov._bd = e.target === ov; });
      ov.addEventListener('click', function (e) { if (e.target === ov && ov._bd) close(); });
    }
    D.modals.appendChild(ov);
    var rec = { ov: ov, close: close, dismissable: dismissable };
    modalStack.push(rec);
    doc.body.classList.add('has-modal');
    if (I.sim && I.sim.setHold && curState()) { try { I.sim.setHold(curState(), false); } catch (e0) { /* ignore */ } }
    requestAnimationFrame(function () { ov.classList.add('in'); try { sheet.focus({ preventScroll: true }); } catch (e1) { /* ignore */ } });
    emitUi('open');
    function close() {
      if (closed) return;
      closed = true;
      ui.navDrop(navE);
      var k = modalStack.indexOf(rec);
      if (k >= 0) modalStack.splice(k, 1);
      if (!modalStack.length) doc.body.classList.remove('has-modal');
      ov.classList.remove('in');
      ov.classList.add('out');
      setTimeout(function () { if (ov.parentNode) ov.parentNode.removeChild(ov); }, 240);
      emitUi('close');
      if (o.onClose) { try { o.onClose(); } catch (e2) { errOnce('modal.onClose', e2); } }
    }
    return handle;
  };
  ui.confirm = function (title, text, okLabel, opts) {
    return new Promise(function (resolve) {
      var done = false;
      function fin(v) { if (!done) { done = true; resolve(v); } }
      var p = el('p', 'modal-text', text || '');
      ui.modal({
        title: title,
        node: p,
        onClose: function () { fin(false); },
        buttons: [
          { label: 'Cancel', kind: 'ghost', onTap: function () { fin(false); } },
          { label: okLabel || 'Confirm', kind: opts && opts.danger ? 'danger' : 'primary', onTap: function () { fin(true); } }
        ]
      });
    });
  };

  /* ====================================================================
     Buy button
     ==================================================================== */
  var STATES = ['afford', 'poor', 'max', 'locked'];
  ui.buyButton = function (o) {
    o = o || {};
    var b = el('button', 'buy is-poor');
    b.type = 'button';
    b.innerHTML =
      '<span class="buy-l1"><span class="buy-title"></span>' +
      '<span class="buy-cost"><span class="buy-n num"></span><span class="buy-ico"></span><b class="buy-amt num"></b></span></span>' +
      '<span class="buy-l2"><span class="buy-desc"></span><span class="buy-pct num"><b></b><em></em></span></span>' +
      '<span class="buy-bar"><i></i></span>';
    var nTitle = b.querySelector('.buy-title'), nN = b.querySelector('.buy-n'), nIco = b.querySelector('.buy-ico'),
        nAmt = b.querySelector('.buy-amt'), nDesc = b.querySelector('.buy-desc'), nPct = b.querySelector('.buy-pct'),
        nPctB = nPct.firstChild, nPctU = nPct.lastChild, nBar = b.querySelector('.buy-bar i');
    var st = { state: 'poor', ico: '', rev: -1, at: 0, key: '', pct: null };

    function getAction() { return typeof o.action === 'function' ? o.action() : o.action; }

    function update(s) {
      s = s || curState();
      if (!s) return;
      var a = getAction(), info, cost = null, can = false, state, title, desc;
      if (!a) return;
      try { info = I.info ? I.info(s, a) : null; } catch (e) { errOnce('info', e); info = null; }
      info = info || { n: 1, max: false, locked: null };
      try { cost = I.costOf ? I.costOf(s, a) : null; } catch (e1) { errOnce('costOf', e1); }
      if (!info.max && !info.locked) { try { can = !!I.can(s, a); } catch (e2) { errOnce('can', e2); } }
      state = info.max ? 'max' : info.locked ? 'locked' : can ? 'afford' : 'poor';
      if (st.state !== state) {
        st.state = state;
        for (var i = 0; i < STATES.length; i++) b.classList.toggle('is-' + STATES[i], STATES[i] === state);
        b.setAttribute('aria-disabled', state === 'afford' ? 'false' : 'true');
      }
      title = typeof o.title === 'function' ? o.title(s) : o.title;
      setText(nTitle, title == null ? '' : String(title));

      /* cost slot */
      var ico = '', amt = '', mult = '';
      if (state === 'max') { ico = 'check'; amt = 'MAX'; }
      else if (state === 'locked') { ico = 'lock'; amt = ''; }
      else if (cost && cost.amt != null) {
        ico = cost.res; amt = fmt(cost.amt);
        /* until the first Rewind nothing else on screen says that a stopwatch price is Ticks: spell it out */
        if (cost.res === 'ticks' && s.counts && !s.counts.rewinds && !s.counts.overhauls && !s.counts.awakens) amt += ' Ticks';
        var shownN = info.n > 0 ? info.n : (info.batch || 1);
        if (shownN > 1 || (a.n === 'max' && info.n > 0)) mult = '×' + fmt(shownN, { int: true });
      }
      if (st.ico !== ico) { st.ico = ico; nIco.innerHTML = ico ? icon(ico) : ''; nIco.className = 'buy-ico' + (ico ? ' res-' + ico : ''); }
      setText(nAmt, amt);
      setText(nN, mult);

      /* second line */
      if (state === 'locked') desc = info.locked;
      else desc = typeof o.desc === 'function' ? o.desc(s) : o.desc;
      /* In x10 / Max mode the button buys what the purse reaches; show how close the NEXT level is, so the
         player can tell whether waiting a moment buys one more. */
      var nextFrac = -1;
      if (state === 'afford' && I.sim && (a.k === 'gear' || a.k === 'global') && cost && cost.amt != null) {
        try {
          var pl = a.k === 'gear' ? I.sim.plan(s, a.t || 'main', a.i, a.n) : I.sim.globalPlan(s, a.id, a.n);
          if (pl && pl.next && s.res[cost.res]) {
            nextFrac = s.res[cost.res].sub(cost.amt).div(pl.next).toNumber();
            if (!(nextFrac >= 0)) nextFrac = 0;
            if (nextFrac > 0.999) nextFrac = 0.999;
          }
        } catch (e5) { nextFrac = -1; }
      }
      if (nextFrac >= 0 && desc != null) desc = String(desc) + ' · next ' + Math.floor(nextFrac * 100) + '%';
      setText(nDesc, desc == null ? '' : String(desc));

      /* exact "+x% Ticks/s", throttled to ~4 Hz per button */
      var showPct = o.showPct !== false && (state === 'afford' || state === 'poor') && I.econ && (I.econ.effect || I.econ.pct);
      if (showPct) {
        var key = (a.k || '') + (a.t || '') + (a.i == null ? '' : a.i) + (a.id || '') + ':' + (a.n == null ? s.buyMode : a.n);
        var t = nowMs();
        if (st.rev !== s._rev || st.key !== key || t - st.at > 250) {
          st.rev = s._rev; st.key = key; st.at = t;
          var a2 = a, p = null;
          try {
            if (o.res && !a.res) { a2 = {}; for (var kk in a) a2[kk] = a[kk]; a2.res = true; }
            if (I.econ.effect) {
              var ef = I.econ.effect(s, a2);
              p = ef.pct; st.unit = ef.unit;
            } else {
              p = I.econ.pct(s, a2);
              st.unit = (a2.res && a2.t && BAL.PARTS ? partRes(a2.t) : 'Ticks') + '/s';
            }
          } catch (e3) { errOnce('pct', e3); }
          st.pct = p;
        }
        /* a one-off whose effect is not a rate (the Fox's keeps, the Head opening the Mind) prints nothing rather than a
           misleading "+0% Ticks/s"; gears, globals, Temper and the Pawl still show a real zero */
        var zeroHides = st.pct === 0 && !(a.k === 'gear' || a.k === 'global' || a.k === 'temper' || a.k === 'pawl');
        if (st.pct != null && I.fmtPct && !zeroHides) {
          setText(nPctB, I.fmtPct(st.pct).replace(/^-/, '\u2212'));   // a true minus, as on the Temper plate
          setText(nPctU, st.unit);
          setCls(nPct, 'is-zero', !st.pct);
          setHidden(nPct, false);
        } else setHidden(nPct, true);
      } else setHidden(nPct, true);

      /* progress sliver while unaffordable */
      var frac = 0;
      if (state === 'poor' && cost && cost.amt != null && s.res && s.res[cost.res]) {
        try {
          var have = s.res[cost.res];
          if (!bnZero(have)) {
            frac = have.div ? have.div(cost.amt).toNumber() : have / cost.amt;
            if (!(frac > 0)) frac = 0;
            if (frac > 1) frac = 1;
          }
        } catch (e4) { frac = 0; }
      }
      if (nextFrac >= 0) frac = nextFrac;
      frac = Math.round(frac * 200) / 200;
      if (nBar._f !== frac) { nBar._f = frac; nBar.style.transform = 'scaleX(' + frac + ')'; }
      setCls(b, 'has-sliver', frac > 0 || nextFrac >= 0);
    }

    function partRes(t) {
      var ps = BAL.PARTS || [];
      for (var i = 0; i < ps.length; i++) if (ps[i].id === t) return ps[i].resName || 'Ticks';
      return 'Ticks';
    }

    /* press, hold-to-repeat and activation. Pointer events only; buys on release so a scroll swipe never buys. */
    var down = false, holdT = 0, repT = 0, repeating = false, sx = 0, sy = 0, burst = 0;
    function deny() {
      emitUi('deny');
      haptic('tap');
      b.classList.remove('is-deny'); void b.offsetWidth; b.classList.add('is-deny');
    }
    function fire(isRepeat) {
      var a = getAction(), ok = false;
      if (a && I.act) {
        try { ok = !!I.act(curState(), a); } catch (e) { errOnce('act', e); }
      }
      if (ok) {
        if (!isRepeat || burst++ % 4 === 0) haptic('buy');
        b.classList.remove('is-bought'); void b.offsetWidth; b.classList.add('is-bought');
        update(curState());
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
      b.classList.remove('is-pressed');
    }
    b.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      down = true; repeating = false; burst = 0;
      sx = e.clientX; sy = e.clientY;
      b.classList.add('is-pressed');
      clearTimeout(holdT); clearInterval(repT);
      holdT = setTimeout(function () {
        holdT = 0;
        if (!down) return;
        repeating = true;
        if (fire(true)) repT = setInterval(function () { if (!b.isConnected || b.offsetParent === null) { stop(); return; } fire(true); }, 100);
      }, 350);
    });
    b.addEventListener('pointermove', function (e) {
      if (down && Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 14) stop();
    });
    b.addEventListener('pointerup', function () {
      if (!down) return;
      var was = repeating;
      stop();
      if (!was) fire(false);
    });
    b.addEventListener('pointercancel', stop);
    b.addEventListener('pointerleave', stop);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    b.addEventListener('click', function (e) { if (e.detail === 0) fire(false); });   /* keyboard activation */

    b.update = update;
    b.fire = function () { return fire(false); };
    if (curState()) { try { update(curState()); } catch (e) { errOnce('buyButton.init', e); } }
    return b;
  };

  ui.buyModeToggle = function () {
    var seg = el('div', 'seg buymode');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Buy amount');
    var items = [[1, '×1'], [10, '×10'], ['max', 'Max']], btns = [];
    items.forEach(function (it) {
      var bt = el('button', '', it[1]);
      bt.type = 'button';
      bt.addEventListener('click', function () {
        var s = curState();
        if (!s || s.buyMode === it[0]) return;
        s.buyMode = it[0];
        if (I.dirty) I.dirty(s);
        haptic('tap');
        emitUi('tap');
        toggles.forEach(function (t) { if (t.isConnected) t.update(s); });
      });
      btns.push(bt);
      seg.appendChild(bt);
    });
    seg.update = function (s) {
      s = s || curState();
      if (!s) return;
      for (var i = 0; i < btns.length; i++) {
        var on = s.buyMode === items[i][0];
        setCls(btns[i], 'is-on', on);
        if (btns[i]._p !== on) { btns[i]._p = on; btns[i].setAttribute('aria-pressed', on ? 'true' : 'false'); }
      }
    };
    toggles.push(seg);
    if (curState()) seg.update(curState());
    return seg;
  };

  ui.icon = icon;

  /* ====================================================================
     HUD
     ==================================================================== */
  var hero = { cur: null, to: null, from: null, t0: 0, raf: 0, len: 0 };
  function drawHero(v) {
    var t = fmt(v);
    setText(D.ticks, t);
    var l = t.length > 10 ? 3 : t.length > 8 ? 2 : t.length > 6 ? 1 : 0;
    if (hero.len !== l) { hero.len = l; D.ticks.setAttribute('data-len', l); }
  }
  function heroTick() {
    hero.raf = 0;
    var k = (nowMs() - hero.t0) / 150;
    if (k >= 1 || !hero.from) { hero.cur = hero.to; drawHero(hero.cur); return; }
    k = 1 - Math.pow(1 - k, 3);
    try { hero.cur = hero.from.add(hero.to.sub(hero.from).mul(k)); } catch (e) { hero.cur = hero.to; drawHero(hero.cur); return; }
    drawHero(hero.cur);
    hero.raf = requestAnimationFrame(heroTick);
  }
  function setHero(v, still) {
    if (!v) return;
    var nt = I.S && I.S.settings ? I.S.settings.notation : '';
    if (hero.to && hero.to.eq && hero.to.eq(v) && hero.nt === nt) return;   // a notation change must redraw a still value
    hero.nt = nt;
    var smooth = false;
    if (!still && hero.cur && v.gt && v.gt(hero.cur)) {
      try { smooth = v.log10() - hero.cur.log10() < 0.45; } catch (e) { smooth = false; }
    }
    hero.to = v;
    if (!smooth) {
      hero.cur = v; hero.from = null;
      if (hero.raf) { cancelAnimationFrame(hero.raf); hero.raf = 0; }
      drawHero(v);
      return;
    }
    hero.from = hero.cur; hero.t0 = nowMs();
    if (!hero.raf) hero.raf = requestAnimationFrame(heroTick);
  }

  var CURS = ['cogs', 'blueprints', 'sparks', 'chimes'];
  var CUR_USE = { cogs: 'struck by Rewinds, spent in the Workshop', blueprints: 'drawn by Overhauls, spent on the body', sparks: 'struck by Awakening, spent in the Menagerie', chimes: 'struck with each Hour, spent on Complications and the Procession' };
  var curNodes = {};
  function updateCurrencies(s, clock) {
    if (clock || curNodes.ticks) {                         // the clock has the big figure: Ticks take a chip, and what the tower never uses steps aside
      var tk = curNodes.ticks;
      if (!tk) {
        tk = curNodes.ticks = el('div', 'cur res-ticks');
        tk.innerHTML = icon('ticks') + '<b class="num"></b>'; tk._b = tk.lastChild;
        D.cur.insertBefore(tk, D.cur.firstChild);
      }
      setHidden(tk, !clock);
      if (clock) { setText(tk._b, fmt(s.res.ticks)); tk.setAttribute('data-tip', 'Ticks: ' + fmt(s.res.ticks) + ', the height of this climb'); }
      if (curNodes.cogs) setHidden(curNodes.cogs, clock);
      if (curNodes.blueprints) setHidden(curNodes.blueprints, clock);
    }
    for (var i = 0; i < CURS.length; i++) {
      var r = CURS[i], n = curNodes[r];
      var earned = s.tot && s.tot[r] && !bnZero(s.tot[r]);
      if (!n) {
        if (!earned) continue;
        n = curNodes[r] = el('button', 'cur res-' + r + ' fade-in');
        n.type = 'button';
        n.innerHTML = icon(r) + '<b class="num"></b>';
        n._b = n.lastChild;
        n.setAttribute('aria-label', resName(r));
        n._r = r;
        D.cur.appendChild(n);
      }
      setText(n._b, fmt(s.res[r]));
      n.setAttribute('data-tip', resName(r) + ': ' + fmt(s.res[r]) + (CUR_USE[r] ? ', ' + CUR_USE[r] : ''));
    }
    var any = false;
    for (var k in curNodes) { any = true; break; }
    setCls(D.cur, 'has', any);
    setCls(D.cur, 'is-four', !!curNodes.chimes);
  }

  var buffNodes = {}, buffMax = {};
  var RING = 2 * Math.PI * 10;
  function updateBuffs(s) {
    var seen = {}, list = s.buffs || [], i, id, n;
    for (i = 0; i < list.length; i++) {
      var b = list[i];
      if (!(b.t > 0)) continue;
      id = b.id;
      seen[id] = 1;
      n = buffNodes[id];
      if (!n) {
        var def = null, bs = BAL.BUFFS || [];
        for (var j = 0; j < bs.length; j++) if (bs[j].id === id) def = bs[j];
        n = buffNodes[id] = el('div', 'hud-chip hud-buff fade-in');
        n.innerHTML = '<span class="ring"><svg viewBox="0 0 24 24" aria-hidden="true"><circle class="ring-bg" cx="12" cy="12" r="10"/><circle class="ring-fg" cx="12" cy="12" r="10" stroke-dasharray="' + r2(RING) + '"/></svg><b class="num"></b></span><span class="hud-buff-name"></span>';
        n._fg = n.querySelector('.ring-fg'); n._n = n.querySelector('b'); n._nm = n.querySelector('.hud-buff-name');
        setText(n._nm, def ? def.name : id);
        var bdesc = def ? def.desc : '';
        try { if (def && I.golden && I.golden.buffText) bdesc = I.golden.buffText(s, id) || bdesc; } catch (e) { /* base text */ }
        n.setAttribute('data-tip', def ? def.name + ': ' + bdesc : id);
        n.setAttribute('role', 'button');
        n.setAttribute('aria-label', def ? def.name + ': ' + bdesc : id);
        if (def && bdesc) setText(n._nm, def.name + ' · ' + bdesc.replace(/^Ticks /, ''));
        D.chips.insertBefore(n, D.warp);
        buffMax[id] = b.t;
      }
      if (b.t > buffMax[id]) buffMax[id] = b.t;
      var frac = Math.max(0, Math.min(1, b.t / buffMax[id]));
      var off = r2(RING * (1 - frac));
      if (n._off !== off) { n._off = off; n._fg.style.strokeDashoffset = off; }
      setText(n._n, String(Math.ceil(b.t)));
      setCls(n, 'is-low', b.t < 5);
    }
    for (id in buffNodes) {
      if (!seen[id]) {
        if (buffNodes[id].parentNode) buffNodes[id].parentNode.removeChild(buffNodes[id]);
        delete buffNodes[id]; delete buffMax[id];
      }
    }
  }

  /* The standing warp chip (I.body.warpChip): from the Lungs on, the factor and what backs it. Tapping it opens the Lungs. */
  function updateWarp(s) {
    var c = null;
    try { c = I.body && I.body.warpChip ? I.body.warpChip(s) : null; } catch (e) { errOnce('warpChip', e); }
    setHidden(D.warp, !c);
    if (!c) return;
    setText(D.warpF, c.f);
    setText(D.warpS, c.sub);
    if (D.warp._k !== c.cls) { D.warp._k = c.cls; D.warp.setAttribute('data-k', c.cls); }
    var lab = 'Time warp: ' + c.f + ', ' + c.sub + '. Tap to open the Lungs.';
    if (D.warp._lab !== lab) { D.warp._lab = lab; D.warp.setAttribute('aria-label', lab); D.warp.title = lab; }
  }

  /* the standing goal: what the player is working toward, on every tab */
  function updateGoal(s) {
    var box = D.goal;
    if (!box) return;
    var g = null;
    try { g = I.layers && I.layers.nextGoal ? I.layers.nextGoal(s) : null; } catch (e) { errOnce('goal', e); }
    if (!g) { setHidden(box, true); return; }
    setHidden(box, false);
    setText(D.goalName, g.name);
    setText(D.goalV, g.v || '');
    setText(D.goalSub, g.sub || '');
    if (D.goalSub.hidden) D.goalSub.hidden = false;   // the line keeps its place when it has nothing to say: the header must not change height
    setCls(box, 'is-ready', g.ready);
    setCls(box, 'is-bp', g.kind === 'part');
    setCls(box, 'is-tower', towerOpen(s));
    setCls(box, 'is-notch', g.notches);
    var tip = g.notches ? 'Log scale: each third ×10' : '';
    if (D.goalBarBox._tip !== tip) { D.goalBarBox._tip = tip; if (tip) D.goalBarBox.title = tip; else D.goalBarBox.removeAttribute('title'); }
    box._to = g.to && g.to.length ? g.to : ['automaton'];
    var f = Math.round(g.frac * 200) / 200, gh = Math.round(Math.max(g.frac, g.ghost == null ? g.frac : g.ghost) * 200) / 200;
    if (D.goalFill._f !== f) { D.goalFill._f = f; D.goalFill.style.transform = 'scaleX(' + f + ')'; }
    if (D.goalGhost._f !== gh) { D.goalGhost._f = gh; D.goalGhost.style.transform = 'scaleX(' + gh + ')'; }
  }

  /* A Peal uses the Dream's banner. It cannot be failed, so its button rings out at once and the figure is the live score. */
  function updatePeal(s, box) {
    var T = I.tower, on = s.tower.peal.active, k = 'peal:' + on.join('+');
    if (box._k !== k) {
      box._k = k;
      box.innerHTML =
        '<div class="chal-top"><span class="chal-kind">Peal</span><span class="chal-name"></span><button type="button" class="chal-leave">Ring out</button></div>' +
        '<div class="chal-rule"></div>';
      box._name = box.querySelector('.chal-name');
      box.classList.add('is-dream');
      var names = [], defs = T.changes() || [], i;
      for (i = 0; i < defs.length; i++) if (on.indexOf(defs[i].id) >= 0) names.push(defs[i].name);
      setText(box.querySelector('.chal-rule'), names.join(' · '));
      box.querySelector('.chal-leave').addEventListener('click', function () { haptic('tap'); if (I.act) I.act(curState(), { k: 'pealEnd' }); });
    }
    setHidden(box, false);
    var up = T.pealRaises(s).length;
    setText(box._name, 'Score ' + fmt(T.pealScore(s), { int: true }) + (up ? ' · ' + up + (up === 1 ? ' new best' : ' new bests') : ''));
  }

  function updateChallenge(s) {
    if (s.tower && s.tower.peal && s.tower.peal.active && I.tower) {
      try { updatePeal(s, D.chal); return; } catch (e0) { errOnce('peal', e0); }
    }
    var ch = null;
    try { ch = I.challenge && I.challenge.active ? I.challenge.active(s) : null; } catch (e) { errOnce('challenge', e); }
    var box = D.chal;
    if (!ch || !ch.def) { setHidden(box, true); return; }
    var key = ch.kind + ':' + ch.def.id + (ch.deep ? ':deep' : '');
    if (box._k !== key) {
      box._k = key;
      box.innerHTML =
        '<div class="chal-top"><span class="chal-kind"></span><span class="chal-name"></span><button type="button" class="chal-leave">Leave</button></div>' +
        '<div class="chal-rule"></div>' +
        '<div class="chal-bar"><div class="progress"><i></i></div><span class="chal-pct num"></span></div>';
      box._kind = box.querySelector('.chal-kind'); box._name = box.querySelector('.chal-name');
      box._rule = box.querySelector('.chal-rule'); box._bar = box.querySelector('.progress > i');
      box._pct = box.querySelector('.chal-pct');
      setText(box._kind, ch.deep ? 'Deeper' : ch.kind === 'dream' ? 'Dream' : 'Journey');
      setText(box._name, ch.def.name || '');
      setText(box._rule, ch.def.rule || '');
      box.classList.toggle('is-dream', ch.kind === 'dream');
      box.querySelector('.chal-leave').addEventListener('click', function () {
        ui.confirm('Leave this ' + (ch.kind === 'dream' ? 'Dream' : 'Journey') + '?', 'The run ends with no reward and the mechanism resets.', 'Leave', { danger: true })
          .then(function (ok) { if (ok && I.act) I.act(curState(), { k: 'leave' }); });
      });
    }
    setHidden(box, false);
    var p = 0;
    try { p = I.challenge.progress ? I.challenge.progress(s) : 0; } catch (e1) { p = 0; }
    p = Math.max(0, Math.min(1, p || 0));
    setVar(box._bar, '--p', r2(p * 100) + '%');
    setText(box._pct, Math.floor(p * 100) + '%');
  }

  /* the Second Wheel is open to buy: the engine's rule (it sticks once earned), never a copy of it */
  function secondOpen(s) {
    try { return !!(I.sim && I.sim.unlocked && I.sim.unlocked(s, 'main', 1)); } catch (e) { errOnce('unlocked', e); return false; }
  }

  function updateHint(s) {
    var text = '', cls = '', prog = 0, m = s._m || {}, ow = s.overwind || {};
    var main = !I.view || !I.view.train || I.view.train === 'main';
    if (main) {
      var g = (s.trains && s.trains.main) || [], ul = BAL.UNLOCK_LVL || 10;
      var early = !(s.counts && s.counts.rewinds) && g.length > 1 && ui.tab === 'mech';   /* "...below" only makes sense on the Mechanism tab */
      if (!s.pawl) {
        var canPawl = false;
        try { canPawl = I.can(s, { k: 'pawl' }); } catch (e0) { canPawl = false; }
        if (canPawl) { text = ui.tab === 'mech' ? 'Fit the Ratchet Pawl below' : 'The Pawl is ready on the Mechanism tab'; cls = 'ready'; }
        else { text = s.crank && s.crank.held ? 'Keep holding  ·  winding the Heart' : 'Press and hold the mainspring'; cls = 'wind'; }
      }
      else if (ow.active > 0) { text = 'Overwound  ·  ' + Math.ceil(ow.active) + 's'; cls = 'active'; }
      else if (!m.noOverwind && ow.charge >= 1) {
        text = 'Hold to Overwind'; cls = 'ready';
        prog = BAL.OVERWIND && BAL.OVERWIND.hold ? Math.min(1, (ow.hold || 0) / BAL.OVERWIND.hold) : 0;
      }
      /* the first minutes: point at the next thing to do until the Second Wheel is turning */
      else if (early && g[1].lvl === 0 && g[0].lvl < 2) { text = 'Level up the Heart Gear below'; cls = 'guide'; }
      else if (early && g[1].lvl === 0 && !secondOpen(s)) {
        text = 'Level ' + g[0].lvl + '/' + ul + ' unlocks the Second Wheel'; cls = 'guide';
        prog = Math.min(1, g[0].lvl / ul);
      }
      else if (early && g[1].lvl === 0) { text = 'Buy the Second Wheel below'; cls = 'ready'; }
    }
    setText(D.hintText, text);
    setCls(D.hint, 'on', !!text);
    var k = cls;
    if (D.hint._k !== k) { D.hint._k = k; D.hint.setAttribute('data-k', k); }
    var pv = Math.round(prog * 100) / 100;
    if (D.hintFill._p !== pv) { D.hintFill._p = pv; D.hintFill.style.transform = 'scaleX(' + pv + ')'; }
  }

  /* On the Clocktower tab the header reads the clock: Strokes a minute, and the swing to come. In a Dream, Journey or Peal nothing
     swings, past the last built Hour Strokes strike nothing, and the Ticks are what counts, so it reads them as everywhere else. */
  function clockHud(s) {
    var T = I.tower;
    if (ui.tab !== 'tower' || !T || !T.open(s) || T.resting(s) || !T.hourAt(s)) return false;
    setHero(T.pace(s), s.settings && s.settings.reducedMotion);
    setText(D.heroL, 'Strokes a minute');
    var p = T.pendulum(s), q = T.quarter(s).next;
    setText(D.rateB, '+' + fmt(T.swingPreview(s)));
    /* what a swing now would add: it grows until the swing, so it is never called the next one's size */
    setText(D.rateU, p.on && p.left > 0 ? (q ? 'so far, the quarter in ' : 'so far, swings in ') + I.fmtTime(p.left) :
      !p.on && I.layers.canAwaken(s) ? (q ? 'if you Awaken now, a quarter' : 'if you Awaken now') : q ? 'so far, a quarter' : 'so far');
    return true;
  }
  function updateHud(s) {
    var clock = false;
    try { clock = clockHud(s); } catch (e0) { errOnce('clock', e0); }
    if (!clock) {
      setHero(s.res.ticks, s.settings && s.settings.reducedMotion);
      setText(D.heroL, 'Ticks'); setText(D.rateU, 'Ticks/s');
      var rate = null;
      try { rate = I.sim && I.sim.rate ? I.sim.rate(s, 'main') : null; } catch (e) { errOnce('rate', e); }
      if (rate) setText(D.rateB, fmt(rate));
    }
    updateCurrencies(s, clock);
    updateBuffs(s);
    updateWarp(s);
    setCls(D.chips, 'compact', Object.keys(buffNodes).length + (D.warp.hidden ? 0 : 1) >= 3);
    updateChallenge(s);
    updateGoal(s);
    updateHint(s);
  }

  /* ====================================================================
     Update + init
     ==================================================================== */
  var tick = 0;
  ui.update = function (s) {
    if (!built) return;
    s = s || curState();
    if (!s) return;
    tick++;
    var rm = !!(s.settings && s.settings.reducedMotion);
    if (D.rm !== rm) { D.rm = rm; doc.body.classList.toggle('reduced-motion', rm); }
    try { checkUnlocks(s); syncTabs(s); } catch (e) { errOnce('tabs', e); }
    try { updateHud(s); } catch (e1) { errOnce('hud', e1); }
    if (tick % 4 === 1) { try { updateBadges(s); } catch (e2) { errOnce('badges', e2); } }
    for (var i = 0; i < toggles.length; i++) {
      if (toggles[i].isConnected) toggles[i].update(s);
    }
    var p = ui.panels[ui.tab];
    if (p && p.update) { try { p.update(s); } catch (e3) { errOnce('panel.update:' + ui.tab, e3); } }
  };

  ui.init = function () {
    if (built || !doc) return;
    D.app = byId('app'); D.hud = byId('hud'); D.stage = byId('stage'); D.panel = byId('panel'); D.tabbar = byId('tabbar');
    D.ticks = byId('ticks'); D.rate = byId('rate'); D.rateB = D.rate.querySelector('b'); D.rateU = D.rate.querySelector('span'); D.heroL = D.hud.querySelector('.hud-label');
    D.chips = byId('chips'); D.cur = byId('currencies'); D.chal = byId('challenge');
    D.goal = byId('goal');
    if (D.goal) {
      D.goalName = D.goal.querySelector('.goal-name'); D.goalV = D.goal.querySelector('.goal-v'); D.goalSub = D.goal.querySelector('.goal-sub');
      D.goalBarBox = D.goal.querySelector('.goal-bar'); D.goalFill = D.goal.querySelector('.goal-bar > .fl'); D.goalGhost = D.goal.querySelector('.goal-bar > .gh');
      D.goal.addEventListener('click', function () { var to = D.goal._to || ['automaton']; ui.go.apply(ui, to); });
    }
    D.hint = byId('hint'); D.hintText = D.hint.querySelector('.hint-text'); D.hintFill = D.hint.querySelector('.hint-fill');
    D.toasts = byId('toasts'); D.modals = byId('modals');
    built = true;

    /* nothing is hover-only: any control carrying data-tip says it on tap */
    D.app.addEventListener('click', function (e) {
      var tgt = e.target && e.target.closest ? e.target.closest('[data-tip]') : null;
      if (!tgt) return;
      var tip = tgt.getAttribute('data-tip');
      if (tip) { emitUi('tap'); ui.toast(tip); }
    });

    /* warp chip lives at the end of the chip row */
    D.warp = el('button', 'hud-chip hud-warp');
    D.warp.type = 'button';
    D.warp.hidden = true;
    D.warp.innerHTML = icon('steam') + '<span class="warp-f num"></span><span class="warp-s num"></span>';
    D.warpF = D.warp.querySelector('.warp-f'); D.warpS = D.warp.querySelector('.warp-s');
    D.warp.addEventListener('click', function () { haptic('tap'); ui.go('automaton', 'lungs'); });
    /* a new sustainable factor (the engine's own toast tells it): the chip glows for a moment so the eye finds it */
    if (I.on) I.on('warpNotch', function () {
      D.warp.classList.remove('is-notch'); void D.warp.offsetWidth; D.warp.classList.add('is-notch');
      setTimeout(function () { D.warp.classList.remove('is-notch'); }, 2600);
    });
    D.chips.appendChild(D.warp);

    /* tabs */
    D.tabbar.setAttribute('role', 'tablist');
    var ind = el('div', 'tab-ind');
    D.tabbar.appendChild(ind);
    TABS.forEach(function (t) {
      var b = el('button', 'tab');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-label', t.label);
      b.innerHTML = '<span class="tab-ic">' + TABICON[t.id] + '<span class="tab-lock">' + icon('lock') + '</span><span class="dot tab-dot"></span></span><span class="tab-lbl">' + t.label + '</span>';
      b.addEventListener('click', function () { ui.go(t.id); });
      D.tabbar.appendChild(b);
      t.node = b;
    });

    /* panels host */
    TABS.forEach(function (t) {
      var p = el('div', 'panel scroll');
      p.setAttribute('role', 'tabpanel');
      p.setAttribute('data-panel', t.id);
      p.hidden = true;
      D.panel.appendChild(p);
      panelEls[t.id] = p;
    });

    /* toasts sit over the top of the stage, clear of the HUD numbers and of the panel's buttons */
    function placeToasts() {
      var r = D.stage.getBoundingClientRect();
      var top = Math.round(Math.max(r.top + 10, 8));
      if (D.toastTop !== top) { D.toastTop = top; doc.documentElement.style.setProperty('--toast-top', top + 'px'); }
    }
    placeToasts();
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(placeToasts).observe(D.hud);
    window.addEventListener('resize', placeToasts);

    /* wordmark: seven taps within three seconds opens the dev panel */
    var taps = [];
    byId('wordmark').addEventListener('pointerdown', function () {
      var n = nowMs();
      taps.push(n);
      taps = taps.filter(function (t) { return n - t < 3000; });
      var w = byId('wordmark');
      w.classList.remove('tap'); void w.offsetWidth; w.classList.add('tap');
      if (taps.length >= 7) { taps = []; haptic('big'); try { I.emit('dev'); } catch (e) { errOnce('dev', e); } }
    });

    /* viewport coords of the last pointerdown, for fx anchoring */
    doc.addEventListener('pointerdown', function (e) { ui.lastTap.x = e.clientX; ui.lastTap.y = e.clientY; }, true);

    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modalStack.length) {
        var top = modalStack[modalStack.length - 1];
        if (top.dismissable) { e.preventDefault(); top.close(); }
      }
    });

    /* event wiring */
    var on = I.on || function () {};
    on('toast', function (e) { if (e && e.msg) ui.toast(e.msg, e.kind); });
    on('unlock', function (e) {
      var t = e && TABIDX[e.what];
      if (!t || !t.lock) return;
      var s = curState();
      if (s && s.seen) s.seen['tab:' + t.id] = true;
      D.popTab = t.id;
      if (!D.told) D.told = {};
      if (!D.told[t.id]) { D.told[t.id] = 1; ui.toast(t.label + ' unlocked', 'gold'); }
    });
    on('challenge', function (e) {
      if (!e || e.type !== 'done') return;
      var defs = (e.kind === 'dream' ? BAL.DREAMS : BAL.JOURNEYS) || [], nm = e.id;
      if (e.deep) {                                          // no Sparks of its own: what it gives the tower, and how many are left
        var dd = I.challenge.find('dream', e.id), dc = I.tower.deepCount(curState());
        ui.toast('Deeper ' + dd.name + ' cleared. ' + dd.deep.reward + '. ' + (dc.n < dc.of ? dc.n + ' of ' + dc.of + ' deeper Dreams done.' : 'That was the last of them.'), 'gold');
        return;
      }
      for (var i = 0; i < defs.length; i++) if (defs[i].id === e.id) nm = defs[i].name;
      var msg = (e.kind === 'dream' ? 'Dream' : 'Journey') + ' complete: ' + nm + (e.kind === 'dream' ? '.' : '');
      if (e.kind === 'dream') {
        /* what the clear is worth: the next Awaken's Sparks (before Lucid, when the Ticks take over), and whether another Dream can start now */
        var s1 = curState(), L = I.layers, n = null, open = 0;
        try { if (s1 && !s1.lucid && L && L.sparkPreview) n = L.sparkPreview(s1, false); } catch (e1) { errOnce('clear.sparks', e1); }
        try { open = s1 && I.challenge && I.challenge.open ? I.challenge.open(s1, 'dream') : 0; } catch (e2) { errOnce('clear.open', e2); }
        if (n) msg += ' Your next Awaken strikes ' + fmt(n, { int: true }) + (num(n) === 1 ? ' Spark.' : ' Sparks.');
        if (open > 0) msg += ' Another Dream can begin now.';
      }
      ui.toast(msg, 'gold');
    });
    on('lucid', function () {
      /* a new layer gets a scene of its own (21-fx), then the tab it opened */
      var open = towerOpen(curState()), scene = open && I.fx && I.fx.towerOpens ? I.fx.towerOpens() : null;
      if (open) D.popTab = 'tower';
      if (!scene) {
        ui.toast('You are Lucid. The cap is gone.', 'gold');
        if (open) ui.toast('The Clocktower opens.', 'gold');
        return;
      }
      holdToasts();
      scene.then(function () {
        freeToasts();
        if (!modalStack.length) ui.go('tower');
      });
    });

    var s0 = curState();
    if (s0) {
      if (!s0.seen) s0.seen = {};
      try { checkUnlocks(s0); } catch (e0) { errOnce('init.unlocks', e0); }
    }
    ui.go('mech');
    if (s0) { ui.update(s0); updateBadges(s0); }
  };

})(globalThis.IDOL = globalThis.IDOL || {});
