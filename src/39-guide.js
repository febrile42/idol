/* idol — the Guide: the third view of the More tab (Stats · Settings · Guide).
   Registers I.ui.moreViews.guide = { mount(el), update(s), onShow(), onHide(), hasNew(s) } and I.ui.guide = { open(id), isOpen() }.
   The content is I.GUIDE (38-guide-content.js): this file only draws it. The list shows topics under their group titles;
   a topic opens as a full-height sheet (ui.modal), so the system Back button closes it first and a "?" help button on
   another screen can open the same sheet in place. The "Right now, for you" rows are re-measured at the 8 Hz UI refresh
   while a sheet is open and written only where the text changed. Open topics are listed first, under their groups; a locked
   topic is never rendered or named: locked topics fold into one entry per locked title (I.GUIDE topic.lockedTitle, "The
   Workshop · 2 topics") at the foot of the list, under "Opens as you play", and a tap shows its "Opens when" line
   (topic.why). "New" dots live in s.seen['guide:<id>'] (flat flags, which the save keeps). */
(function (I) {
  'use strict';

  var ui = I.ui = I.ui || {};
  ui.moreViews = ui.moreViews || {};
  var doc = typeof document !== 'undefined' ? document : null;
  var G = I.GUIDE;

  /* ---------------------------------------------------------------- helpers */
  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function setText(node, t) { if (node._t !== t) { node._t = t; node.textContent = t; } }
  function setCls(node, cls, on) { var k = '_c' + cls; if (node[k] !== !!on) { node[k] = !!on; node.classList.toggle(cls, !!on); } }
  function curS() { return I.S || null; }
  function reduced(s) { return !!(s && s.settings && s.settings.reducedMotion); }
  function errOnce(k, e) { if (!errOnce.seen) errOnce.seen = {}; if (!errOnce.seen[k]) { errOnce.seen[k] = 1; try { console.error('guide: ' + k, e); } catch (x) { /* ignore */ } } }
  function topicById(id) { if (G) for (var i = 0; i < G.topics.length; i++) if (G.topics[i].id === id) return G.topics[i]; return null; }
  function open(t, s) { try { return !!t.unlocked(s); } catch (e) { errOnce('unlocked:' + t.id, e); return false; } }
  function seenKey(id) { return 'guide:' + id; }
  function isSeen(s, id) { return !!(s.seen && s.seen[seenKey(id)]); }
  function markSeen(s, id) { if (!s.seen) s.seen = {}; s.seen[seenKey(id)] = true; }

  /* ---------------------------------------------------------------- rendering blocks into a host, updating in place */
  /* A block list is drawn into `host`. Rendering the same shape again only rewrites the text that changed; a different shape
     (a paragraph appeared, a row left) rebuilds the host. Consecutive formula lines share one engraved box. */
  function shapeOf(blocks) {
    var out = [];
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (b.p != null) out.push('p');
      else if (b.h != null) out.push('h');
      else if (b.rule != null) out.push('r');
      else if (b.list) out.push('l' + b.list.length);
      else if (b.now) out.push('n' + b.now.map(function (r) { return r[0]; }).join('\u0001'));
      else out.push('?');
    }
    return out.join('|');
  }

  function build(host, blocks) {
    host.textContent = '';
    var nodes = [], box = null;
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i], n = null;
      if (b.rule == null) box = null;
      if (b.p != null) { n = el('p', 'gd-p'); host.appendChild(n); nodes.push({ k: 'p', n: n }); }
      else if (b.h != null) { n = el('h4', 'gd-h'); host.appendChild(n); nodes.push({ k: 'h', n: n }); }
      else if (b.rule != null) {
        if (!box) { box = el('div', 'gd-rules'); host.appendChild(box); }
        n = el('div', 'gd-rule'); box.appendChild(n); nodes.push({ k: 'r', n: n });
      }
      else if (b.list) {
        n = el('ul', 'gd-list'); var li = [];
        for (var j = 0; j < b.list.length; j++) { var l = el('li'); n.appendChild(l); li.push(l); }
        host.appendChild(n); nodes.push({ k: 'l', n: n, li: li });
      }
      else if (b.now) {
        n = el('div', 'gd-now');
        n.appendChild(el('div', 'gd-now-t', 'Right now, for you'));
        var rows = [];
        for (var q = 0; q < b.now.length; q++) {
          var r = el('div', 'gd-now-r'), k = el('span', 'gd-now-k', b.now[q][0]), v = el('b', 'gd-now-v num');
          r.appendChild(k); r.appendChild(v); n.appendChild(r); rows.push(v);
        }
        host.appendChild(n); nodes.push({ k: 'n', n: n, v: rows });
      }
      else nodes.push({ k: '?', n: null });
    }
    return nodes;
  }

  function fill(nodes, blocks) {
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i], d = nodes[i];
      if (!d || !d.n) continue;
      if (d.k === 'p') setText(d.n, b.p);
      else if (d.k === 'h') setText(d.n, b.h);
      else if (d.k === 'r') setText(d.n, b.rule);
      else if (d.k === 'l') { for (var j = 0; j < d.li.length; j++) setText(d.li[j], b.list[j]); }
      else if (d.k === 'n') { for (var q = 0; q < d.v.length; q++) setText(d.v[q], b.now[q][1]); }
    }
  }

  /* a Painter owns one host and one shape. The content keeps its shape through resets and Tempers; when it does change
     (an Overhaul, a part built), the reader's scroll position is put back, so the text does not jump under them */
  function Painter(host, scroller) { this.host = host; this.scroller = scroller || null; this.sig = null; this.nodes = null; }
  Painter.prototype.paint = function (blocks) {
    var sig = shapeOf(blocks);
    if (sig !== this.sig) {
      var sc = this.scroller, top = sc && this.sig !== null ? sc.scrollTop : null;
      this.sig = sig; this.nodes = build(this.host, blocks);
      fill(this.nodes, blocks);
      if (top !== null && sc.scrollTop !== top) sc.scrollTop = top;
      return;
    }
    fill(this.nodes, blocks);
  };

  /* ---------------------------------------------------------------- the sheet (one topic, full height) */
  var SHEET = null;     // { h: modal handle, id, painter, title, scroller, err }

  function renderBody(t, s) {
    var blocks;
    try { blocks = t.body(s); } catch (e) { errOnce('body:' + t.id, e); blocks = [{ p: G.FAIL || '—' }]; }
    return blocks;
  }

  /* Live values change length as the game runs (a row wraps to two lines, then back), which would move the bottom of the
     text and, when the reader is at the end, the text itself. The body's height only ever grows while one topic is open. */
  function sheetPaint(s) {
    if (!SHEET) return;
    var t = topicById(SHEET.id);
    if (!t) return;
    SHEET.painter.paint(renderBody(t, s));
    var h = SHEET.body.offsetHeight;
    if (h > (SHEET.minH || 0)) { SHEET.minH = h; SHEET.body.style.minHeight = h + 'px'; }
  }

  function openSheet(t, s) {
    markSeen(s, t.id);
    if (SHEET) {                                       // swap the topic inside the sheet already open: one Back entry, always
      SHEET.id = t.id;
      setText(SHEET.head, t.group);
      setText(SHEET.title, t.titleOf(s));
      SHEET.painter = new Painter(SHEET.body, SHEET.scroller);
      SHEET.minH = 0; SHEET.body.style.minHeight = '';
      sheetPaint(s);
      if (SHEET.scroller) SHEET.scroller.scrollTop = 0;
      V.dirty = true;
      return;
    }
    var wrap = el('div', 'gd-sheet');
    var title = el('h3', 'gd-title', t.titleOf(s));
    var body = el('div', 'gd-body');
    wrap.appendChild(title); wrap.appendChild(body);
    var rec = { id: t.id, title: title, body: body, painter: new Painter(body), head: null, scroller: null, h: null };
    SHEET = rec;
    rec.h = ui.modal({
      title: t.group, node: wrap,
      onClose: function () { if (SHEET === rec) SHEET = null; V.dirty = true; if (V.shown) V.after && V.after(); }
    });
    rec.head = rec.h.el.querySelector('.modal-title');
    rec.scroller = rec.h.el.querySelector('.modal-body');
    rec.painter.scroller = rec.scroller;
    rec.h.el.classList.add('gd-modal');
    sheetPaint(s);
    V.dirty = true;
  }

  /* ---------------------------------------------------------------- the list view */
  var V = { root: null, intro: null, groups: {}, rows: {}, later: {}, laterT: null, laterCard: null, mounted: false, shown: false, dirty: true, tick: 0, lastNew: 0, open: null, after: null, shownIds: {} };

  function mount(host) {
    if (V.mounted || !G) return;
    V.mounted = true;
    V.root = host;
    host.classList.add('gd-root');
    V.intro = el('p', 'gd-intro');
    host.appendChild(V.intro);
    var byGroup = {};
    G.groups.forEach(function (gt) {
      var title = el('h3', 'section-title gd-group-t', '');      // named only once one of its topics is open
      var card = el('section', 'card gd-card');
      title.hidden = true; card.hidden = true;
      host.appendChild(title); host.appendChild(card);
      byGroup[gt] = card;
      V.groups[gt] = { title: title, card: card };
    });
    G.topics.forEach(function (t) {
      var wrap = el('div', 'gd-item');
      var b = el('button', 'gd-row');
      b.type = 'button';
      b.setAttribute('data-topic', t.id);
      var ttl = el('span', 'gd-row-t', '');              // the question is written in only once the topic opens
      var dot = el('i', 'dot gd-dot');
      dot.setAttribute('aria-label', 'New');
      var chev = el('span', 'gd-chev');
      chev.setAttribute('aria-hidden', 'true');
      b.appendChild(ttl); b.appendChild(dot); b.appendChild(chev);
      wrap.appendChild(b);
      wrap.hidden = true;
      byGroup[t.group].appendChild(wrap);
      var rec = { t: t, wrap: wrap, b: b, ttl: ttl, dot: dot };
      V.rows[t.id] = rec;
      b.addEventListener('click', function () { tapRow(rec); });
    });
    /* the locked topics, one entry per locked title, after everything that is open */
    V.laterT = el('h3', 'section-title gd-group-t', G.lockedHead || 'Opens as you play');
    V.laterCard = el('section', 'card gd-card gd-later');
    V.laterCard.setAttribute('aria-label', G.lockedHead || 'Opens as you play');
    host.appendChild(V.laterT); host.appendChild(V.laterCard);
    G.topics.forEach(function (t) {
      if (V.later[t.lockedTitle]) return;
      var wrap = el('div', 'gd-item');
      var b = el('button', 'gd-row is-locked');
      b.type = 'button';
      b.setAttribute('data-locked', t.lockedTitle);
      b.setAttribute('aria-disabled', 'true');
      b.setAttribute('aria-expanded', 'false');
      var lock = el('span', 'gd-lock');
      lock.innerHTML = ui.icon ? ui.icon('lock') : '';
      lock.setAttribute('aria-hidden', 'true');
      var ttl = el('span', 'gd-row-t', t.lockedTitle);
      var n = el('span', 'gd-count num');
      b.appendChild(lock); b.appendChild(ttl); b.appendChild(n);
      var why = el('p', 'gd-why', '');
      why.hidden = true;
      wrap.appendChild(b); wrap.appendChild(why);
      wrap.hidden = true;
      V.laterCard.appendChild(wrap);
      var rec = { title: t.lockedTitle, wrap: wrap, b: b, n: n, why: why };
      V.later[t.lockedTitle] = rec;
      b.addEventListener('click', function () { tapLater(rec); });
    });
  }

  function tapRow(rec) {
    var s = curS();
    if (!s) return;
    if (I.emit) I.emit('ui', { type: 'tap' });
    if (open(rec.t, s)) openSheet(rec.t, s);
  }
  function tapLater(rec, quiet) {
    var s = curS();
    if (!s) return;
    if (!quiet && I.emit) I.emit('ui', { type: 'tap' });
    var on = !rec.why.hidden;
    for (var k in V.later) { var o = V.later[k]; if (o !== rec && !o.why.hidden) { o.why.hidden = true; o.b.setAttribute('aria-expanded', 'false'); } }
    rec.why.hidden = on;
    rec.b.setAttribute('aria-expanded', on ? 'false' : 'true');
    if (!on && rec.wrap.scrollIntoView) {
      try { rec.wrap.scrollIntoView({ block: 'nearest', behavior: reduced(s) ? 'auto' : 'smooth' }); } catch (e) { /* ignore */ }
    }
  }

  function newIds(s) {
    var out = [];
    if (!G) return out;
    for (var i = 0; i < G.topics.length; i++) { var t = G.topics[i]; if (open(t, s) && !isSeen(s, t.id)) out.push(t.id); }
    return out;
  }

  function paintList(s) {
    if (!V.mounted) return;
    setText(V.intro, G.intro(s));
    var met = false;                                   // the intro is shown until the player has opened a topic, then gives its room to the list
    if (s.seen) for (var k in s.seen) if (k.indexOf('guide:') === 0 && s.seen[k]) { met = true; break; }
    if (V.intro.hidden !== met) V.intro.hidden = met;
    var groupOpen = {}, later = {}, laterWhy = {}, anyLater = false;
    for (var id in V.rows) {
      var r = V.rows[id], on = open(r.t, s);
      if (r.wrap.hidden === on) r.wrap.hidden = !on;
      if (on) {
        groupOpen[r.t.group] = true;
        setText(r.ttl, r.t.titleOf(s));
        V.shownIds[id] = true;
      } else {
        later[r.t.lockedTitle] = (later[r.t.lockedTitle] || 0) + 1;
        if (!laterWhy[r.t.lockedTitle]) laterWhy[r.t.lockedTitle] = r.t.whyOf ? r.t.whyOf(s) : r.t.why;
        anyLater = true;
      }
      setCls(r.dot, 'is-on', on && !isSeen(s, id));
    }
    for (var gt in V.groups) {
      var g = V.groups[gt], show = !!groupOpen[gt];
      if (show) { setText(g.title, gt); if (!g.card.getAttribute('aria-label')) g.card.setAttribute('aria-label', gt); }
      if (g.card.hidden === show) { g.card.hidden = !show; g.title.hidden = !show; }
    }
    for (var lt in V.later) {
      var L = V.later[lt], n = later[lt] || 0;
      if (L.wrap.hidden === (n > 0)) { L.wrap.hidden = !(n > 0); if (!n) { L.why.hidden = true; L.b.setAttribute('aria-expanded', 'false'); } }
      setText(L.n, n === 1 ? '1 topic' : n + ' topics');
      setText(L.why, laterWhy[lt] || '');
    }
    if (V.laterCard.hidden === anyLater) { V.laterCard.hidden = !anyLater; V.laterT.hidden = !anyLater; }
  }

  /* what the player has had in view since entering the Guide counts as seen when they leave it */
  function leave() {
    var s = curS();
    if (s) for (var id in V.shownIds) markSeen(s, id);
    V.shownIds = {};
    V.dirty = true;
  }

  ui.moreViews.guide = {
    mount: mount,
    onShow: function () {
      V.shown = true; V.dirty = true;
      var s = curS();
      if (s) { paintList(s); V.dirty = false; }
    },
    onHide: function () { V.shown = false; leave(); },
    update: function (s) {
      if (!V.mounted) return;
      V.tick++;
      if (V.dirty || V.tick % 8 === 1) { paintList(s); V.dirty = false; }
    },
    hasNew: function (s) { return newIds(s).length > 0; }
  };
  V.after = function () { var s = curS(); if (s && V.mounted) paintList(s); };

  /* ---------------------------------------------------------------- the 8 Hz refresh of an open sheet (ui.update only drives the current tab) */
  var origUpdate = ui.update;
  if (typeof origUpdate === 'function') {
    ui.update = function (s, t) {
      var r = origUpdate.apply(this, arguments);
      if (helpPending) queueHelp();
      if (SHEET) { try { sheetPaint(s || curS()); } catch (e) { errOnce('sheet.update', e); } }
      return r;
    };
  }

  /* ---------------------------------------------------------------- deep links */
  ui.guide = {
    /* open a topic's sheet in place; a locked topic goes to the Guide list and shows its reason */
    open: function (id) {
      var s = curS(), t = topicById(id);
      if (!s || !t) return false;
      if (open(t, s)) { openSheet(t, s); return true; }
      if (ui.go) ui.go('more', 'guide');
      paintList(s);
      var rec = V.later[t.lockedTitle];
      if (rec) { rec.why.hidden = true; tapLater(rec, true); }
      return false;
    },
    isOpen: function () { return !!SHEET; },
    close: function () { if (SHEET) SHEET.h.close(); }
  };

  /* ---------------------------------------------------------------- "?" help buttons on other screens (added here, so no row or card changes height) */
  /* where={host,btn} puts the button in; text= the element whose text the disc must clear (measured, so another font cannot make them collide) */
  var HELPS = [
    { sel: '.ws-hero', topic: 'rewind', cls: 'gd-help-hero', label: 'How the Rewind works', text: '.ws-eyebrow', where: function (host, b) { host.appendChild(b); } },
    { sel: '.am-oh', topic: 'overhaul', cls: 'gd-help-badge', label: 'How the Overhaul works', where: function (host, b) { host.appendChild(b); } },
    /* on the card's top edge, clear of the Time Warp toggle that fills the card's first row */
    { sel: '.am-wv', topic: 'lungs', cls: 'gd-help-warp', label: 'What time warp costs', where: function (host, b) { host.appendChild(b); } },
    { sel: '.tw-top', topic: 'strokes', cls: 'gd-help-tower', label: 'What Strokes do', where: function (host, b) { host.appendChild(b); } },
    { sel: '.tw-pend', topic: 'pendulum', cls: 'gd-help-sec', label: 'How the Pendulum works', where: function (host, b) { host.appendChild(b); } },
    { sel: '.tw-comps', topic: 'complications', cls: 'gd-help-sec', label: 'How Complications work', where: function (host, b) { host.appendChild(b); } },
    { sel: '.tw-peal', topic: 'peals', cls: 'gd-help-sec', label: 'How a Peal works', where: function (host, b) { host.appendChild(b); } },
    { sel: '.tw-march', topic: 'procession', cls: 'gd-help-sec', label: 'How the Procession works', where: function (host, b) { host.appendChild(b); } },
    { sel: '.tw-ninth', topic: 'ninth', cls: 'gd-help-sec', label: 'How the Ninth Gear works', where: function (host, b) { host.appendChild(b); } },
    { sel: '.tw-deep', topic: 'deeper', cls: 'gd-help-sec', label: 'How deeper Dreams work', where: function (host, b) { host.appendChild(b); } }
  ];
  var helpPending = false;
  /* the disc sits just after the title's last glyph (the 44 px target is 9 px wider than the disc on each side) */
  function placeHelp(host, btn, h) {
    if (!h.text) return true;
    var t = host.querySelector(h.text);
    if (!t || !doc.createRange) return true;
    var r = doc.createRange();
    r.selectNodeContents(t);
    var tr = r.getBoundingClientRect(), hr = host.getBoundingClientRect();
    if (!(tr.width > 0) || !(hr.width > 0)) return false;          // hidden right now: place it when it shows
    var left = Math.round(tr.right - hr.left + 8 - 9);
    var maxLeft = hr.width - 44 - 4;
    btn.style.left = Math.min(left, maxLeft) + 'px';
    return true;
  }
  function makeHelp(h) {
    var b = el('button', 'gd-help ' + h.cls);
    b.type = 'button';
    b.setAttribute('aria-label', h.label);
    b.innerHTML = '<span aria-hidden="true">?</span>';
    b.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (I.emit) I.emit('ui', { type: 'tap' });
      ui.guide.open(h.topic);
    });
    return b;
  }
  function ensureHelp() {
    if (!doc) return;
    helpPending = false;
    for (var i = 0; i < HELPS.length; i++) {
      var h = HELPS[i], hosts = doc.querySelectorAll(h.sel);
      for (var k = 0; k < hosts.length; k++) {
        var host = hosts[k], btn = host.querySelector(':scope > .gd-help');
        try {
          if (!btn) { btn = makeHelp(h); h.where(host, btn); btn._h = h; }
          if (!placeHelp(host, btn, h)) helpPending = true;
        } catch (e) { errOnce('help:' + h.sel, e); }
      }
    }
  }
  var helpQueued = false;
  function queueHelp() {
    if (helpQueued) return;
    helpQueued = true;
    var run = function () { helpQueued = false; ensureHelp(); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run); else setTimeout(run, 0);
  }
  if (doc && typeof MutationObserver !== 'undefined') {
    var startObs = function () {
      var host = doc.getElementById('panel');
      if (!host) return false;
      new MutationObserver(queueHelp).observe(host, { childList: true, subtree: true });
      queueHelp();
      return true;
    };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { startObs(); });
    else startObs();
    window.addEventListener('resize', queueHelp);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(queueHelp);
  }
})(globalThis.IDOL = globalThis.IDOL || {});
