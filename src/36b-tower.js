/* idol — Clocktower tab. Lane: screen. CLOCKTOWER.md section 7.
   The clock itself is on the stage (#tower, painted by 23-towerstage.js) while this tab is open. Below it: Strike, the deeper Dreams' line, the tower wheels, the Pendulum, Complications, the
   Procession, the Ninth Gear, Change Ringing. A section appears when its Hour is struck. Reads the engine only through I.tower and BAL.TOWER; I.towerStage.paint draws the stage.
   Registers I.ui.panels.tower = { mount, update, onShow, onHide }. Nothing here touches the DOM until mount(). */
(function (I) {
  'use strict';

  var B = I.BAL || {}, T = B.TOWER || {};
  var BN = I.BN;
  var ui = I.ui = I.ui || {};
  ui.panels = ui.panels || {};
  var doc = typeof document !== 'undefined' ? document : null;

  /* ---------------------------------------------------------------- helpers */
  var errSeen = {};
  function errOnce(tag, e) { if (errSeen[tag]) return; errSeen[tag] = 1; console.error('[idol/tower-ui ' + tag + ']', e); }
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, onTap) {
    var b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', onTap);
    return b;
  }
  function setText(n, t) { if (n._t !== t) { n._t = t; n.textContent = t; } }
  function setCls(n, c, on) { var k = '_c' + c; on = !!on; if (n[k] !== on) { n[k] = on; n.classList.toggle(c, on); } }
  function setVar(n, prop, v) { var k = '_v' + prop; if (n[k] !== v) { n[k] = v; n.style.setProperty(prop, v); } }
  function setHidden(n, h) { h = !!h; if (n._h !== h) { n._h = h; n.hidden = h; } }
  function setAttr(n, a, v) { var k = '_a' + a; if (n[k] !== v) { n[k] = v; n.setAttribute(a, v); } }
  function fmt(x, o) { return I.fmt(x, o); }
  function whole(x) { return fmt(x, { int: true }); }
  function trim1(x) { return String(Math.round(x * 100) / 100); }
  function haptic(k) { try { if (I.haptic) I.haptic(k); } catch (e) { /* optional */ } }
  function emitUi(type) { try { I.emit('ui', { type: type }); } catch (e) { errOnce('emit', e); } }
  function toast(msg, kind) { if (ui.toast) ui.toast(msg, kind); }
  function nowSec() { return (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000; }
  function isReduced() {
    var s = I.S;
    if (s && s.settings && s.settings.reducedMotion) return true;
    try { return !!(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  function can(s, a) { try { return !!I.can(s, a); } catch (e) { errOnce('can:' + a.k, e); return false; } }
  function why(s, a) { try { var i = I.info(s, a); return (i && i.locked) || ''; } catch (e) { errOnce('info:' + a.k, e); return ''; } }
  /* every tap that acts goes through here: it buzzes, or says why not */
  function act(a, denied) {
    var s = I.S, ok = false;
    if (s) { try { ok = !!I.act(s, a); } catch (e) { errOnce('act:' + a.k, e); } }
    if (ok) { haptic('tap'); emitUi('tap'); update(s); }
    else { toast((s && why(s, a)) || denied || 'Not yet.', 'warn'); emitUi('deny'); haptic('tap'); }
    return ok;
  }
  function shake(b) { b.classList.remove('is-deny'); void b.offsetWidth; b.classList.add('is-deny'); }
  function hours() { return T.HOURS || []; }
  function builtHours() { return T.HOURS_BUILT || hours().length; }
  function creature(id) { var c = B.CREATURES || [], i; for (i = 0; i < c.length; i++) if (c[i].id === id) return c[i]; return { name: id }; }
  function does(x) { return x.replace(': The ', ': the '); }              // 'Repeats the Beetle: the wheels grow x3'
  function nth(n) { return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'); }
  function compDef(id) { var c = T.COMPS || [], i; for (i = 0; i < c.length; i++) if (c[i].id === id) return c[i]; return null; }

  /* ----------------------------------------------------------------- the stage: one canvas, one loop, only while shown.
     It lies over the gear canvas, which 99-main does not draw while I.view.train is 'tower'. */
  var P = null;
  var dial = { cv: null, ctx: null, w: 0, h: 0, dpr: 1, raf: 0, last: 0, t: 0, shown: false, swingAt: -1e9, from: null, moonFrom: null, windFrom: 1, chimeAt: -1e9, view: null, sig: '', reduced: false, crossed: null, crossAt: -1e9 };

  function dialView(s) {
    var q = I.tower.quarter(s);
    var v = dial.view || (dial.view = {});
    v.hour = s.tower.hour; v.built = builtHours();
    v.progress = I.tower.hourAt(s) ? I.tower.progress(s) : 0;
    v.quarterPos = q.pos; v.quarterOpen = !!q.open;
    v.quarterNext = !!q.next;
    /* the Complications, as they sit in their slots. The Tourbillon stops where a rule bars Overwind */
    v.slots = s.tower.slots.slice(0, I.tower.slotsOpen(s)).map(function (id) {
      return id ? { id: id, wear: s.tower.comps[id].wear, strength: Math.min(1, I.tower.strength(s, id)), still: id === 'tourbillon' && !!I.mods(s).noOverwind } : null;
    });
    v.spare = (T.COMPS || []).some(function (d) { return s.tower.comps[d.id].own && s.tower.slots.indexOf(d.id) < 0; });
    v.moon = { phase: I.tower.moon(s).phase };
    if (v.ohs != null && s.counts.overhauls > v.ohs && nowSec() - dial.chimeAt > 3) dial.chimeAt = nowSec();   // a hundred Overhauls a minute, once automated: a chime every 3 s is plenty
    v.ohs = s.counts.overhauls;
    /* the machine round it: what a swing now would do, the wheels, and the Idol's climb */
    var pd = I.tower.pendulum(s), away = I.tower.resting(s), at = I.tower.hourAt(s), i, w;
    v.next = at && !away ? I.tower.progress(s, I.tower.swingPreview(s)) : 0;
    v.wind = away ? 0 : Math.min(1, s.time.awaken / (pd.on ? pd.secs + 0.01 : T.ARC_SECS * T.ARC_MAX));
    v.steps = pd.on || away ? 0 : T.ARC_MAX;
    v.swings = s.tower.swingsTotal;
    /* the Procession: who crosses at the coming swing (null: closed, nobody owned, or nothing swings now), and how much of the crossing is done.
       crossed and crossT (paintDial): who crossed last, and seconds since. The Ninth Gear: null before Hour VII */
    var mc = away ? null : I.tower.march(s), nn = I.tower.ninth(s);
    v.walker = mc && mc.open ? mc.next : null; v.walkPart = mc ? mc.part : 0;
    v.ninth = nn.open ? { lvl: nn.lvl, rate: nn.rate, stopped: nn.stopped } : null;
    v.climb = Math.max(0, Math.min(1, s.tot.ticksAwaken.l1p() / B.CAP_E));
    v.wheels = v.wheels || T.WHEELS.map(function () { return {}; });
    for (i = 0; i < v.wheels.length; i++) {
      w = v.wheels[i];
      if (w.lvl != null && s.tower.wheels[i].lvl > w.lvl) w.toldAt = nowSec();
      w.lvl = s.tower.wheels[i].lvl; w.open = !!at && !I.tower.wheelLocked(s, i);
      w.can = !!at && can(s, { k: 'towerWheel', i: i, n: s.buyMode });
    }
    return v;
  }
  function sizeDial() {
    var w = dial.cv.clientWidth, h = dial.cv.clientHeight, d = Math.min(3, window.devicePixelRatio || 1);
    if (!w || !h) return;
    if (w !== dial.w || h !== dial.h || d !== dial.dpr) {
      dial.w = w; dial.h = h; dial.dpr = d;
      dial.cv.width = Math.round(w * d); dial.cv.height = Math.round(h * d);
    }
    dial.sig = '';
  }
  function paintDial() {
    var v = dial.view;
    if (!v || !dial.w || !I.towerStage) return;
    v.swingT = nowSec() - dial.swingAt;
    v.reducedMotion = dial.reduced;
    v.progressFrom = dial.from; v.moonFrom = dial.moonFrom; v.windFrom = dial.windFrom;
    v.chimeT = nowSec() - dial.chimeAt;
    v.crossed = dial.crossed; v.crossT = nowSec() - dial.crossAt;
    v.wheels.forEach(function (w) { w.told = w.toldAt ? nowSec() - w.toldAt : 1e9; });
    if (dial.reduced) {                                                 // reduced motion: a still picture, redrawn when it changes
      v.swingT = v.crossT = 1e9;
      var sig = [v.hour, v.progress.toFixed(3), v.next.toFixed(3), v.wind.toFixed(2), v.climb.toFixed(2), v.quarterPos, v.quarterOpen, v.moon.phase, v.spare, v.walker, v.walkPart.toFixed(2), v.ninth ? v.ninth.lvl + (v.ninth.stopped ? 's' : '') : '', v.slots.map(function (c) { return c ? c.id + c.wear.toFixed(2) + c.still : 'x'; }), dial.w, dial.h].concat(v.wheels.map(function (w) { return w.lvl + (w.open ? 'o' : '') + (w.can ? 'c' : '') + (w.told < I.towerStage.TELL ? 't' : ''); })).join('|');
      if (sig === dial.sig) return;
      dial.sig = sig;
    }
    var c = dial.ctx;
    c.setTransform(dial.dpr, 0, 0, dial.dpr, 0, 0);
    c.clearRect(0, 0, dial.w, dial.h);
    try { I.towerStage.paint(c, dial.w, dial.h, v, dial.reduced ? 0 : dial.t); } catch (e) { errOnce('dial', e); }
  }
  /* the train on the stage turns all the time, in teeth: faster the higher the Idol has climbed and the nearer the swing is */
  function turnTrain(v, dt) {
    var want = 0.7 + 2.6 * v.climb + 2.6 * v.wind;
    v.pace = v.pace == null ? want : v.pace + (want - v.pace) * Math.min(1, dt * 2);
    v.run = ((v.run || 0) + v.pace * dt) % 468;                          // 18 x 26 teeth: whole turns of the wheels and of the Idol
  }
  function frame(ts) {
    dial.raf = requestAnimationFrame(frame);
    var dt = ts - dial.last;
    if (dt < (I.dial && I.dial.rate && dial.view && I.dial.rate(dial.view) > 30 ? 12 : 24)) return;   // 60 fps just after a swing, else 30
    dial.last = ts;
    if ((I.fx && I.fx.cinematicOpaque && I.fx.cinematicOpaque())) return;
    dial.t += Math.min(dt / 1000, 0.1);
    if (dial.view) turnTrain(dial.view, Math.min(dt / 1000, 0.1));
    paintDial();
  }
  function run() { if (dial.raf || !dial.shown || doc.hidden) return; dial.last = 0; dial.raf = requestAnimationFrame(frame); }
  function halt() { if (dial.raf) cancelAnimationFrame(dial.raf); dial.raf = 0; }

  /* a tap: a wheel is bought, a Complication's seat, the creature at the rim and the Ninth Gear lead to their sections below, an engraved Hour says its name, the Idol leads back to its gears */
  function onStageTap(e) {
    var s = I.S, hit = s && dial.w && I.towerStage ? I.towerStage.hit(dial.w, dial.h, e.offsetX, e.offsetY, I.tower.slotsOpen(s), dial.view) : null;
    if (!hit) return;
    if (hit.idol) { emitUi('tap'); haptic('tap'); ui.go('mech'); return; }
    if (hit.slot != null) { emitUi('tap'); haptic('tap'); show(P.compSec); return; }
    if (hit.walker || hit.ninth) { emitUi('tap'); haptic('tap'); show(hit.walker ? P.marchSec : P.ninthSec); return; }
    if (hit.wheel != null) {
      var a = { k: 'towerWheel', i: hit.wheel, n: s.buyMode }, d = T.WHEELS[hit.wheel], c;
      if (!I.tower.hourAt(s)) { toast(d.name + '. There is no Hour to strike yet.'); return; }
      c = I.costOf(s, a);
      act(a, d.name + ': ' + (why(s, a) || (c ? fmt(c.amt) + ' Sparks' : '')));
      update(s);
      return;
    }
    var i = hit.hour, h = hours()[i];
    if (!h) return;
    emitUi('tap'); haptic('tap');
    toast('Hour ' + h.roman + '. ' + h.name + '.' + (i < s.tower.hour ? ' Struck.' : i >= builtHours() ? ' Still being built.' : i === s.tower.hour ? ' The next to strike.' : ''));
  }
  function initStage() {
    if (dial.cv) return;
    dial.cv = doc.getElementById('tower'); dial.ctx = dial.cv.getContext('2d');
    dial.cv.addEventListener('click', onStageTap);
    dial.cv.addEventListener('pointerdown', function (e) { e.stopPropagation(); });      // a tap here is not a hold on the Heart
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(sizeDial).observe(dial.cv);
  }

  /* ---------------------------------------------------------------- building */
  function title(text) { var h = el('h2', 'section-title'); h.appendChild(el('span', '', text)); return h; }
  function section(cls, text) { var n = el('section', 'tw-sec ' + cls); n.appendChild(title(text)); n.hidden = true; n._h = true; return n; }

  function buildTop() {
    var c = el('section', 'card tw-top');
    c.innerHTML =
      '<div class="tw-cap"><div class="tw-kick"></div><h2 class="tw-h"></h2><p class="tw-sub"></p></div>' +
      '<p class="tw-pow" hidden></p>' +
      '<p class="tw-cue tw-bells" hidden><span class="tw-pips" aria-hidden="true"></span><span></span></p>' +
      '<p class="tw-cue tw-walk" hidden></p><p class="tw-line" hidden></p>';
    var q = function (x) { return c.querySelector(x); };
    P.kick = q('.tw-kick'); P.h = q('.tw-h'); P.sub = q('.tw-sub'); P.line = q('.tw-line'); P.pow = q('.tw-pow');
    P.bells = q('.tw-bells'); P.bellT = P.bells.lastChild; P.walk = q('.tw-walk'); P.pips = [];
    for (var k = 0; k < T.QUARTER_EVERY; k++) P.pips.push(P.bells.firstChild.appendChild(el('i')));
    /* the swing itself, while the Pendulum does not make it: no trip to the Menagerie between swings */
    P.swing = c.appendChild(btn('btn tw-swing', null, function () { if (ui.askAwaken) ui.askAwaken(); }));
    var sw = P.swing.appendChild(el('span', 'tw-swing-top'));
    sw.appendChild(el('span', '', 'Awaken')); P.swingN = sw.appendChild(el('span', 'tw-gain num'));
    P.swingWhy = P.swing.appendChild(el('small'));
    /* what the Hour takes and what it pays; Strike takes its place once it can be pressed, so the pay never reads as a price */
    P.toStrike = c.appendChild(el('div', 'tw-goal'));
    P.toStrike.innerHTML = '<p><b class="num"></b> <span></span></p><p class="tw-pay"><span>Reward:</span> ' + ui.icon('chimes') + '<b class="num"></b> <span></span></p>';
    P.goalHave = P.toStrike.querySelector('b'); P.goalFor = P.toStrike.querySelector('span');
    P.goalPay = P.toStrike.querySelector('.tw-pay b'); P.goalRule = P.toStrike.lastChild.lastChild;
    P.strike = btn('btn primary tw-strike', null, onStrike);
    P.strikeT = P.strike.appendChild(el('span'));
    P.strikeG = P.strike.appendChild(el('span', 'tw-gain'));
    P.strikeG.innerHTML = ui.icon('chimes') + '<b class="num"></b>';
    P.strikeN = P.strikeG.lastChild;
    c.insertBefore(P.strike, P.swing);
    c.insertBefore(P.full = el('p', 'tw-desc tw-full'), P.swing);         // whether waiting still raises the pay
    /* every Hour by name: the dial has room only for the symbols. Folded, so it costs one line */
    P.namesBtn = c.appendChild(btn('tw-names-btn', 'The twelve Hours', function () { P.namesOpen = !P.namesOpen; emitUi('tap'); haptic('tap'); update(I.S); }));
    P.namesBox = c.appendChild(el('ol', 'tw-names'));
    P.names = hours().map(function (h) { var li = P.namesBox.appendChild(el('li')); li.appendChild(el('span', '', h.roman)); li.appendChild(el('b', '', h.name)); return li; });
    return c;
  }

  function onStrike() {
    var s = I.S;
    if (!s) return;
    if (!I.tower.canStrike(s)) {
      toast(why(s, { k: 'strike' }) || 'The hand has not reached the Hour yet.', 'warn');
      emitUi('deny'); haptic('tap'); shake(P.strike);
      return;
    }
    var h = I.tower.hourDef(s), n = el('div', 'tw-ask');
    n.appendChild(el('p', 'tw-ask-big', 'You will strike ' + whole(I.tower.chimeGain(s)) + ' Chimes.'));
    n.appendChild(el('p', '', payText(s)));
    n.appendChild(el('p', '', h.desc));
    n.appendChild(el('p', '', 'Your Ticks rise to the power ' + trim1(I.tower.hourPow(s.tower.hour + 1)) + ' for good: ' + pct() + ' more zeros for every Hour struck.'));
    n.appendChild(el('p', '', 'The Sparks you hold, the tower wheels and the Strokes reset.' + (s.tower.hour >= T.MARCH_HOUR ? ' The Procession starts a new round.' : '')));
    n.appendChild(el('p', 'tw-ask-keep', 'Kept: every creature, Dreams, Journeys, the body, this Awakening' + (s.tower.hour >= T.MARCH_HOUR ? ', the creatures\' order and training' : '') + (s.tower.hour >= T.NINTH_HOUR ? ', the Ninth Gear' : '') + ' and your Complications.'));
    ui.modal({ title: 'Strike Hour ' + h.roman + '?', node: n, buttons: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Strike', kind: 'primary', onTap: function () { act({ k: 'strike' }); } }] });
  }

  function payText(s) {
    return I.tower.chimeFull(s) ? 'This Hour pays its most now. More Strokes add no more Chimes.' : 'More Strokes raise the pay, up to ' + whole(maxPay(s)) + ' Chimes.';
  }
  /* what the Hour pays at its mark, and at most */
  function basePay(s) { return I.tower.hourDef(s).chimes * I.tower.pealBonus(s) * (I.tower.deepOpen(s) && s.dreams.deep.d8 ? T.DEEP_CHIMES : 1); }
  function maxPay(s) { return Math.floor(basePay(s) * T.OVERSHOOT_MAX + 1e-6); }

  /* Hour VIII pays in the Menagerie: this line leads there while a deeper Dream is left */
  function buildDeep() {
    var sec = section('tw-deep', 'Deeper Dreams'), c = sec.appendChild(el('div', 'card'));
    c.appendChild(P.deepT = el('p', 'tw-desc'));
    P.deepGo = c.appendChild(btn('btn tw-deep-go', 'Go to the Dreams', function () { ui.go('menagerie', 'dreams'); }));
    return sec;
  }

  function buildWheels() {
    var sec = el('section', 'tw-sec');
    sec.appendChild(title('Tower wheels'));
    sec.appendChild(P.wheelNote = el('p', 'tw-note'));
    sec.appendChild(P.mode = ui.buyModeToggle());
    var list = sec.appendChild(el('div', 'tw-list'));
    P.wheels = (T.WHEELS || []).map(function (def, i) {
      var b = ui.buyButton({
        action: function () { return { k: 'towerWheel', i: i, n: I.S.buyMode }; },
        title: function (s) { var l = s.tower.wheels[i].lvl; return def.name + (l ? ' · Lv ' + l : ''); },
        desc: function (s) {
          var w = s.tower.wheels[i], y = I.tower.wheelYield, info = I.info(s, { k: 'towerWheel', i: i, n: s.buyMode });
          var gain = (w.lvl ? '+' + fmt(y(s, i)) + ' → +' : '+') + fmt(y(s, i, info.batch)) + ' a swing';
          return i ? 'Speeds up the ' + T.WHEELS[i - 1].name + ' ×' + fmt(I.tower.wheelMult(s, i, w.lvl ? 0 : info.batch)) + ', growing ' + gain
            : 'Makes the Strokes: ' + gain;
        },
        showPct: false
      });
      list.appendChild(b);
      return b;
    });
    return sec;
  }

  function share(x) { return x === 0.25 ? 'a quarter' : Math.round(x * 100) + '%'; }          // 'a quarter as often'
  function buildPendulum() {
    var sec = section('tw-pend', 'The Pendulum'), c = sec.appendChild(el('div', 'card'));
    var row = c.appendChild(el('div', 'tw-row')), t = row.appendChild(el('div', 'grow'));
    t.appendChild(el('b', 'tw-name', 'Swing by itself'));
    t.appendChild(P.pendDesc = el('p', 'tw-desc'));
    P.pendOn = row.appendChild(btn('toggle', null, function () { act({ k: 'pendSet', on: !I.S.tower.pend.on }); }));
    P.pendOn.setAttribute('aria-label', 'Swing by itself');
    var seg = c.appendChild(el('div', 'seg tw-seg'));
    seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'How often it swings');
    P.lens = (T.LENGTHS || []).map(function (def) {
      var b = seg.appendChild(btn('', def.name, function () { if (I.S.tower.pend.len !== def.id) act({ k: 'pendSet', len: def.id }); }));
      return { b: b, def: def };
    });
    c.appendChild(P.lenDesc = el('p', 'tw-desc'));
    c.appendChild(el('p', 'tw-desc', 'With the game closed for more than ' + Math.round(T.AWAY_FULL_SECS / 60) + ' minutes, it swings ' + share(T.AWAY_SWINGS) + ' as often.'));
    c.appendChild(P.hands = el('p', 'tw-desc tw-back'));   // what a hands-off climb still lacks
    c.appendChild(P.mind = el('p', 'tw-desc'));
    return sec;
  }

  function buildComps() {
    var sec = section('tw-comps', 'Complications');
    sec.appendChild(P.slotRow = el('div', 'tw-slots'));
    P.slots = (T.SLOT_HOURS || [0]).map(function () {
      var b = P.slotRow.appendChild(el('div', 'tw-slot'));
      b.innerHTML = '<span class="tw-slot-k"></span><b></b>';
      return { b: b, k: b.firstChild, n: b.lastChild };
    });
    var list = sec.appendChild(el('div', 'tw-list'));
    P.comps = (T.COMPS || []).map(function (def) {
      var c = list.appendChild(el('article', 'card tw-comp'));
      var row = c.appendChild(el('div', 'tw-row')), t = row.appendChild(el('div', 'grow'));
      t.appendChild(el('b', 'tw-name', def.name));
      var o = { c: c, def: def, name: t.firstChild };
      o.desc = t.appendChild(el('p', 'tw-desc', def.desc));
      if (def.drawback) o.back = t.appendChild(el('p', 'tw-desc tw-back', def.drawback));
      o.mount = row.appendChild(btn('btn tw-mount', 'Mount', function () { onMount(def.id); }));
      /* with two slots or more, one button a slot: it says where the Complication is and what a tap would do */
      o.puts = c.appendChild(el('div', 'tw-puts'));
      o.put = P.slots.map(function (x, i) {
        var b = o.puts.appendChild(btn('tw-put', null, function () { act({ k: 'compMount', id: I.S.tower.slots[i] === def.id ? null : def.id, slot: i }); }));
        b.innerHTML = '<b></b><small></small>';
        return { b: b, t: b.firstChild, s: b.lastChild };
      });
      o.wear = c.appendChild(el('div', 'tw-wear'));
      o.wear.innerHTML = '<div class="progress"><i></i></div><span class="num"></span>';
      o.bar = o.wear.querySelector('i'); o.pct = o.wear.querySelector('span');
      o.buy = c.appendChild(ui.buyButton({ action: { k: 'compBuy', id: def.id }, title: 'Build the ' + def.name, desc: 'Yours for good once built', showPct: false }));
      o.up = c.appendChild(ui.buyButton({ action: { k: 'compUp', id: def.id }, showPct: false,
        title: function (s) { var l = s.tower.comps[def.id].lvl; return l < T.COMP_UP_MAX ? 'Upgrade to Lv ' + (l + 1) : 'Fully upgraded'; },
        desc: function (s) { return upText(s, def); } }));
      return o;
    });
    sec.appendChild(el('p', 'tw-note', 'Swap whenever you like, at no cost. Wear and upgrades are never lost.'));
    return sec;
  }
  /* what the next level changes, at the wear it has: now -> then (only now, at the last level) */
  function upText(s, def) {
    var l = s.tower.comps[def.id].lvl, last = l >= T.COMP_UP_MAX, a = I.tower.strength(s, def.id), b = I.tower.strength(s, def.id, l + 1);
    function arrow(x, y) { return last ? x : x + ' → ' + y; }
    function eff(key) { var f; def.eff.forEach(function (e) { if (e[0] === key) f = e[1]; }); return arrow('×' + fmt(f(a, s)), '×' + fmt(f(b, s))); }
    if (def.id === 'tourbillon') return 'Overwind ' + arrow('+' + owMore(l, a), '+' + owMore(l + 1, b)) + ', Golden Cogs ' + arrow(goldShare(l), goldShare(l + 1));
    if (def.id === 'fusee') return 'Swings ' + eff('arc') + ' as wide';
    if (def.id === 'repeater') return 'Blueprints ' + eff('blueprints') + ', Sparks ' + eff('sparks');
    return 'Full moon: Strokes ' + arrow('×' + fmt(1 + T.MOON_AMP * a), '×' + fmt(1 + T.MOON_AMP * b));
  }
  function owMore(l, n) { return Math.round(((1 + T.COMP_UP_OW * l) * Math.max(1, n) - 1) * 100) + '%'; }
  function goldShare(l) { return Math.round(T.COMP_UP_GOLD * l * 100) + '%'; }
  /* one slot open: Mount puts it there in place of whatever was, Remove empties it */
  function onMount(id) { act({ k: 'compMount', id: I.S.tower.slots[0] === id ? null : id, slot: 0 }); }

  /* Hour VI: six rows in marching order. A row is built once and only ever moved, so a button keeps its focus and a held Train keeps going */
  function buildMarch() {
    var sec = section('tw-march', 'The Procession');
    sec.appendChild(el('p', 'tw-note', 'Each swing carries the next creature across the dial, and what it does counts for that swing only. When all have crossed, the first comes again. The order is free to change. What the Beetle and the Whale add goes by how wide your swings usually are.'));
    P.marchPart = sec.appendChild(el('p', 'tw-note tw-part'));
    P.marchList = sec.appendChild(el('ol', 'tw-list tw-walkers'));
    P.marchList.setAttribute('role', 'list');                            // Safari drops the role of a list without markers
    P.marchSay = sec.appendChild(el('p', 'sr-only'));
    P.marchSay.setAttribute('aria-live', 'polite');
    P.rows = {};
    T.MARCH.forEach(function (def) {
      var li = P.marchList.appendChild(el('li', 'card tw-walker')), o = P.rows[def.id] = { li: li, id: def.id, nm: creature(def.id).name };
      var top = li.appendChild(el('div', 'tw-row')), cv = o.cv = top.appendChild(el('canvas', 'tw-fig-cv'));
      cv.setAttribute('aria-hidden', 'true');
      var g = top.appendChild(el('div', 'grow'));
      o.place = g.appendChild(el('span', 'tw-place')); g.appendChild(el('b', 'tw-name', o.nm));
      o.mv = [-1, 1].map(function (d) {
        var b = top.appendChild(btn('btn ghost tw-move', null, function () { onMove(o, d); }));
        b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + (d < 0 ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7') + '"/></svg>';
        return b;
      });
      o.text = li.appendChild(el('p', 'tw-does'));
      o.up = li.appendChild(ui.buyButton({ action: { k: 'marchUp', id: def.id }, showPct: false,
        title: function (s) { var l = s.tower.march.lvl[def.id]; return l < T.MARCH_MAX ? 'Train to Lv ' + (l + 1) : 'Fully trained'; },
        desc: function () { return o.upText; } }));
    });
    return sec;
  }
  function onMove(o, d) {
    var s = I.S, from = s.tower.march.order.indexOf(o.id), to = from + d;
    if (to < 0 || to >= T.MARCH.length) { emitUi('deny'); haptic('tap'); return; }
    if (!act({ k: 'marchMove', id: o.id, to: to })) return;
    o.mv[d < 0 ? 0 : 1].focus({ preventScroll: true });                  // moving the row in the page drops the focus
    P.marchSay.textContent = o.nm + ' is now ' + nth(to + 1) + ' of ' + T.MARCH.length + '. ' + o.text.textContent;
  }
  /* the creature's own art, once: a still thumbnail */
  function drawFig(o, own) {
    if (o.own === own || !I.menagerie || !I.menagerie.draw) return;
    var w = 80, h = 45, d = Math.min(3, window.devicePixelRatio || 1);
    o.own = own; o.cv.width = Math.round(w * d); o.cv.height = Math.round(h * d);
    try { I.menagerie.draw(o.id, o.cv.getContext('2d'), w, h, 1.1, { dpr: d, owned: own }); } catch (e) { errOnce('fig', e); }
  }

  /* Hour VII */
  function buildNinth() {
    var sec = section('tw-ninth', 'The Ninth Gear'), c = sec.appendChild(el('div', 'card'));
    c.appendChild(P.nX = el('p', 'tw-big'));
    c.appendChild(P.nWhy = el('p', 'tw-desc'));
    var f = c.appendChild(el('div', 'tw-figs tw-figs3'));
    P.nFig = ['Level', 'Turns made', 'A minute'].map(function (k) { var d = f.appendChild(el('div', 'tw-fig')); d.appendChild(el('span', '', k)); return d.appendChild(el('b', 'num')); });
    var row = c.appendChild(el('div', 'tw-row tw-ninth-auto')), g = row.appendChild(el('div', 'grow'));
    g.appendChild(el('b', 'tw-name', 'Buy levels by itself'));
    g.appendChild(P.nAuto = el('p', 'tw-desc'));
    P.nOn = row.appendChild(btn('toggle', null, function () { act({ k: 'ninthSet', on: !I.S.tower.ninth.on }); }));
    P.nOn.setAttribute('aria-label', 'The Ninth Gear buys levels by itself');
    P.nFar = c.appendChild(el('p', 'tw-desc'));
    P.nBuy = c.appendChild(ui.buyButton({ action: { k: 'ninth' }, showPct: false,
      title: function (s) { return 'Level ' + (s.tower.ninth.lvl + 1); },
      desc: function (s) {
        var n = I.tower.ninth(s), one = n.lvl ? n.rate / n.lvl : 0;
        return n.stopped ? 'It stands still for now, but the level is kept' : 'Turns a minute: ' + fmt(n.rate * 60) + ' → ' + fmt(one * (n.lvl + 1) * 60);
      } }));
    return sec;
  }

  function buildPeal() {
    var sec = section('tw-peal', 'Change Ringing');
    var c = sec.appendChild(el('div', 'card'));
    c.appendChild(P.pealText = el('p', 'tw-desc'));
    var f = c.appendChild(el('div', 'tw-figs'));
    function fig(k) { var d = f.appendChild(el('div', 'tw-fig')); var l = d.appendChild(el('span', '', k)); var b = d.appendChild(el('b', 'num')); return { l: l, b: b }; }
    P.pealA = fig('Chosen'); P.pealB = fig('Bonus');
    P.sel = {};
    var list = P.changeList = c.appendChild(el('div', 'tw-changes'));
    P.changes = (I.tower.changes() || []).map(function (def) {
      var b = list.appendChild(btn('tw-change', null, function () {
        if (I.S.tower.peal.active) return;
        P.sel[def.id] = !P.sel[def.id];
        haptic('tap'); emitUi('tap'); update(I.S);
      }));
      b.innerHTML = '<span class="tw-box">' + ui.icon('check') + '</span><span class="grow"><b></b><small></small></span><em class="num"><b></b><small></small></em>';
      b.querySelector('b').textContent = def.name; b.querySelector('small').textContent = def.desc;
      return { b: b, def: def, best: b.querySelector('em b'), adds: b.querySelector('em small') };
    });
    P.pealBtn = c.appendChild(btn('btn primary tw-pealbtn', '', onPeal));
    c.appendChild(P.pealWhy = el('p', 'tw-desc tw-why'));
    return sec;
  }
  function chosen() { return P.changes.filter(function (o) { return P.sel[o.def.id]; }).map(function (o) { return o.def.id; }); }
  function onPeal() {
    var s = I.S;
    if (s.tower.peal.active) { act({ k: 'pealEnd' }); return; }
    var a = { k: 'pealStart', changes: chosen() };
    if (!can(s, a)) { toast(why(s, a) || 'Choose ' + (T.PEAL_MIN || 2) + ' or more changes.', 'warn'); emitUi('deny'); haptic('tap'); shake(P.pealBtn); return; }
    var n = el('div', 'tw-ask');
    n.appendChild(el('p', '', 'Starting resets like an Awaken and strikes no Sparks. So does ringing out.'));
    n.appendChild(el('p', 'tw-ask-keep', 'A Peal cannot fail. Ring out whenever you like: a lower score takes nothing away.'));
    ui.modal({ title: 'Ring this Peal?', node: n, buttons: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Ring the Peal', kind: 'primary', onTap: function () { act(a); } }] });
  }

  /* ---------------------------------------------------------------- updating */
  /* under Awaken: how wide a swing is by now and when it reaches the next step, x1 a minute up to ARC_MAX (the notches of the gauge) */
  function swingWhy(s, wake) {
    if (!wake) return why(s, { k: 'awaken' }) || 'Not ready to Awaken yet.';
    if (s.tower.wheels[0].lvl === 0) return 'Sparks buy the first wheel';
    var at = Math.min(T.ARC_MAX, Math.floor(s.time.awaken / T.ARC_SECS)), left = Math.ceil((at + 1) * T.ARC_SECS - s.time.awaken);
    if (at >= T.ARC_MAX) return '×' + at + ' swing · full';
    return (at ? '×' + at + ' swing · ' : '') + '×' + (at + 1) + (at ? ' in ' : ' swing in ') + I.fmtTime(left);
  }

  /* what the struck Hours give back to the Idol (BAL.TOWER.HOUR_POW) */
  function powText(n) { return 'Ticks ^' + trim1(I.tower.hourPow(n)); }
  function pct() { return trim1(T.HOUR_POW * 100) + '%'; }

  function updateTop(s) {
    var tw = I.tower, hour = s.tower.hour, at = tw.hourAt(s), h = hours()[hour], last = hours()[hour - 1];
    setHidden(P.pow, !hour); setHidden(P.bells, true); setHidden(P.walk, true); setHidden(P.full, true); if (hour) setText(P.pow, powText(hour) + ' from ' + hour + (hour === 1 ? ' Hour' : ' Hours') + ' struck');
    setHidden(P.strike, !at || !tw.canStrike(s)); setHidden(P.toStrike, !at || tw.canStrike(s));
    var byHand = !!at && !tw.pendulum(s).on && !tw.resting(s);
    setHidden(P.swing, !byHand);
    if (byHand) {
      var wake = can(s, { k: 'awaken' });
      setCls(P.swing, 'is-disabled', !wake); setAttr(P.swing, 'aria-disabled', wake ? 'false' : 'true'); setCls(P.swing, 'primary', wake && !tw.canStrike(s));
      setText(P.swingN, !wake ? '' : s.tower.wheels[0].lvl ? '+' + whole(tw.swingPreview(s)) + ' Strokes' : '+' + whole(I.layers.sparkGain(s)) + ' Sparks');
      setText(P.swingWhy, swingWhy(s, wake));
    }
    if (at) {
      var ready = tw.canStrike(s), q = tw.quarter(s), line = '';
      setText(P.kick, 'Hour ' + h.roman); setText(P.h, h.name); setText(P.sub, 'Unlocks: ' + h.desc.charAt(0).toLowerCase() + h.desc.slice(1));
      if (s.tower.wheels[0].lvl === 0) line = can(s, { k: 'towerWheel', i: 0, n: 1 }) ? 'Buy the ' + T.WHEELS[0].name + ' below, then Awaken to swing the clock.' : 'Awaken for Sparks, then buy the ' + T.WHEELS[0].name + ' below. It makes each Awaken swing the clock.';
      else if (hour === 0) line = mindLine(s) || 'Each Awaken is one swing of the clock, and each swing adds Strokes.';
      else if (hour < T.PEND_HOUR) line = mindLine(s);
      if (q.open) {
        setHidden(P.bells, false);
        P.pips.forEach(function (n, i) { setCls(n, 'is-on', i <= q.pos); setCls(n, 'is-bell', i === T.QUARTER_EVERY - 1); });
        var to = T.QUARTER_EVERY - 1 - q.pos;
        setText(P.bellT, q.next ? 'The next swing rings the Quarter Bells and counts ×' + trim1(tw.quarterMult(s)) + '.' : 'Quarter Bells: ' + to + (to === 1 ? ' swing' : ' swings') + ' first, then one that counts ×' + trim1(tw.quarterMult(s)) + '.');
      }
      var mc = tw.resting(s) ? null : tw.march(s), nx = mc && mc.open && mc.next ? mc.list.filter(function (x) { return x.next; })[0] : null;
      setHidden(P.walk, !nx); if (nx) setText(P.walk, 'Next to cross: the ' + nx.name + '. ' + does(nx.text) + '.');
      setHidden(P.full, !ready); if (ready) setText(P.full, payText(s));
      setText(P.line, line); setHidden(P.line, !line);
      setCls(P.strike, 'is-disabled', !ready); setAttr(P.strike, 'aria-disabled', ready ? 'false' : 'true'); setCls(P.strike, 'afford', ready);
      setText(P.strikeT, 'Strike Hour ' + h.roman);
      var pay = whole(ready ? tw.chimeGain(s) : Math.floor(basePay(s) + 1e-6));
      setText(P.goalHave, fmt(s.tower.strokes) + ' / ' + fmt(at)); setText(P.goalFor, 'Strokes to strike Hour ' + h.roman);
      setText(P.goalPay, pay); setText(P.goalRule, 'Chimes, this unlock and ' + powText(hour + 1));
      setText(P.strikeN, '+' + pay); setAttr(P.strike, 'aria-label', 'Strike Hour ' + h.roman + ' for ' + pay + ' Chimes');
    } else {
      setText(P.kick, last ? 'Hour ' + last.roman + ' struck' : ''); setText(P.h, 'Every Hour built so far is struck');
      setText(P.sub, h ? 'Hour ' + h.roman + ' onward is still being built. Everything you unlocked keeps working.' : 'Everything you unlocked keeps working.');
      setHidden(P.line, true);
    }
    var dp = tw.deepOpen(s) ? tw.deepCount(s) : null;
    setHidden(P.deepSec, !dp);
    if (dp) {
      setText(P.deepT, dp.n < dp.of ? dp.n + ' of ' + dp.of + ' cleared. Every Dream is open again in the Menagerie, with a farther goal and one more reward for the tower.' : 'All ' + dp.of + ' cleared. Their rewards work in the tower for good.');
      setCls(P.deepGo, 'primary', dp.n < dp.of && !tw.resting(s)); setText(P.deepGo, dp.n < dp.of ? 'Go to the Dreams' : 'See the Dreams');
    }
    setHidden(P.namesBox, !P.namesOpen); setAttr(P.namesBtn, 'aria-expanded', P.namesOpen ? 'true' : 'false'); setCls(P.namesBtn, 'is-open', P.namesOpen);
    P.names.forEach(function (li, i) { setCls(li, 'is-lit', i < hour); setCls(li, 'is-next', !!at && i === hour); });
    setAttr(dial.cv, 'aria-label', hour + ' of 12 Hours struck' + (at ? ', the hand is ' + Math.floor(tw.progress(s) * 100) + '% of the way to Hour ' + h.roman : ''));
  }

  /* a Beetle on its way across is already in the gains below, and leaves them again after its swing */
  function turnNote(s) {
    var m = I.tower.resting(s) ? null : I.tower.march(s), x = m && m.open && m.next ? m.list.filter(function (o) { return o.next; })[0] : null;
    return x && (x.id === 'beetle' || (x.id === 'owl' && s.tower.march.last && s.tower.march.last.id === 'beetle')) ? ' The ' + x.name + ' crosses at the next swing: the wheels grow ×' + trim1(1 + x.amt) + ' for that one, counted below.' : '';
  }
  function updateWheels(s) {
    var at = I.tower.hourAt(s), i, shut = false;
    setText(P.wheelNote, at ? 'Paid in Sparks. Each swing makes every wheel stronger, and higher levels grow faster. Gains are for a ×1 swing.' + turnNote(s) : 'There is no Hour to strike yet, so the wheels can rest.');
    setHidden(P.mode, !at);
    for (i = 0; i < P.wheels.length; i++) {
      var lock = !!I.tower.wheelLocked(s, i), show = (!lock || !shut) && (at || s.tower.wheels[i].lvl > 0);   // the first locked wheel shows what opens it, the ones past it stay out of sight
      if (lock) shut = true;
      setHidden(P.wheels[i], !show);
      if (show) P.wheels[i].update(s);
    }
    setHidden(P.wheelSec, !at && !s.tower.wheels[0].lvl);
  }

  /* the last node of the Mind takes a few minutes in one Awakening, so quick swings never reach it, and nothing else would say so */
  function mindLine(s) {
    var m = B.MIND || [], left = m.filter(function (n) { return !s.mind[n.id]; });
    return left.length === 1 && s.creatures.whale && s.creatures.owl ? 'Your Mind has one thought left: ' + left[0].name + '. Stay in one Awakening for a few minutes to reach it.' : '';
  }
  function updatePendulum(s) {
    var p = I.tower.pendulum(s);
    setHidden(P.pendSec, !p.open);
    if (!p.open) return;
    setAttr(P.pendOn, 'aria-pressed', p.on ? 'true' : 'false');
    var rest = s.tower.peal.active || (I.challenge && I.challenge.active && I.challenge.active(s));
    setText(P.pendDesc, !p.on ? 'Off. You Awaken by hand.' : rest ? 'Resting until this challenge ends.' :
      'Awakens at ' + fmt(BN.pow10(p.targetE)) + ' Ticks' + (p.etaText ? ', in about ' + p.etaText : '') + '.');
    var note = p.on && p.hands ? p.hands + '.' : '';
    setText(P.hands, note); setHidden(P.hands, !note);
    note = mindLine(s); if (note && p.on) note += ' Switch the Pendulum off for it.';
    setText(P.mind, note); setHidden(P.mind, !note);
    P.lens.forEach(function (o) {
      var on = p.len === o.def.id;
      setCls(o.b, 'is-on', on); setAttr(o.b, 'aria-pressed', on ? 'true' : 'false');
      if (on) setText(P.lenDesc, o.def.desc);
    });
  }

  function updateComps(s) {
    var n = I.tower.slotsOpen(s), sl = s.tower.slots;
    setHidden(P.compSec, !n);
    if (!n) return;
    P.slots.forEach(function (o, i) {
      setHidden(o.b, i >= n);
      if (i >= n) return;
      var d = sl[i] && compDef(sl[i]);
      setText(o.k, n > 1 ? 'Slot ' + (i + 1) : 'Mounted'); setText(o.n, d ? d.name : 'Empty');
      setCls(o.b, 'is-full', !!d);
    });
    P.comps.forEach(function (o) {
      var st = s.tower.comps[o.def.id], own = !!(st && st.own), on = sl.indexOf(o.def.id) >= 0;
      setHidden(o.buy, own); setHidden(o.mount, !own || n > 1); setHidden(o.puts, !own || n < 2); setHidden(o.wear, !own); setHidden(o.up, !own);
      setCls(o.c, 'is-on', on);
      if (!own) { o.buy.update(s); return; }
      o.up.update(s);
      setText(o.name, o.def.name + (st.lvl ? ' · Lv ' + st.lvl : ''));
      var full = I.tower.strengthFull(s, o.def.id);
      setText(o.desc, (st.lvl || full > 1) && o.def.descAt ? o.def.descAt(full, st.lvl) : o.def.desc);
      if (o.def.id === 'tourbillon') setText(o.back, st.lvl ? 'Golden Cogs come at ' + goldShare(st.lvl) + ' of the usual rate.' : o.def.drawback);
      setText(o.mount, on ? 'Remove' : 'Mount'); setCls(o.mount, 'ghost', on);
      if (n > 1) o.put.forEach(function (b, i) {
        setHidden(b.b, i >= n);
        if (i >= n) return;
        var here = sl[i] === o.def.id, was = sl[i] && !here ? compDef(sl[i]).name : '';
        setCls(b.b, 'is-on', here); setAttr(b.b, 'aria-pressed', here ? 'true' : 'false');
        setText(b.t, (here ? 'In slot ' : 'Put in slot ') + (i + 1));
        setText(b.s, here ? 'Tap to remove' : was ? (on ? 'Trades with ' : 'Replaces ') + was : on ? 'Moves here' : 'Empty now');
        setAttr(b.b, 'aria-label', o.def.name + ': ' + b.t._t + '. ' + b.s._t);
      });
      var str = I.tower.strength(s, o.def.id);
      setVar(o.bar, '--p', (Math.round((st.wear || 0) * 1000) / 10) + '%');
      setText(o.pct, Math.floor(str * 100 + 1e-6) + '% strength' + (st.wear >= 1 ? '' : on ? ', wearing in' : ''));
    });
  }

  function updateMarch(s) {
    var m = I.tower.march(s), rest = I.tower.resting(s), n = m.list.length;
    setHidden(P.marchSec, !m.open);
    if (!m.open) return;
    var part = rest ? 'Nothing swings during a Dream, Journey or Peal, so nobody crosses.' :
      m.next && m.part > 0 ? 'The ' + creature(m.next).name + ' is ' + Math.min(99, Math.floor(m.part * 100)) + '% of the way across. A crossing takes one full width of swing, so short swings share it.' : '';
    setText(P.marchPart, part); setHidden(P.marchPart, !part);
    var key = m.list.map(function (x) { return x.id; }).join();
    if (P.marchKey !== key) { P.marchKey = key; m.list.forEach(function (x) { P.marchList.appendChild(P.rows[x.id].li); }); }
    m.list.forEach(function (x, i) {
      var o = P.rows[x.id], next = x.next && !rest;
      drawFig(o, x.owned);
      setCls(o.li, 'is-next', next); setCls(o.li, 'is-gone', x.gone && !next); setCls(o.li, 'is-out', !x.owned);
      setText(o.place, nth(i + 1) + (next ? ' · next up' : x.gone ? ' · crossed' : ''));
      setText(o.text, x.owned ? does(x.text) : 'Skipped until you wake it in the Menagerie. ' + x.text + '.');
      o.mv.forEach(function (b, k) {
        var end = k ? i === n - 1 : i === 0;
        setCls(b, 'is-disabled', end); setAttr(b, 'aria-disabled', end ? 'true' : 'false');
        setAttr(b, 'aria-label', 'Move the ' + x.name + (k ? ' later' : ' earlier') + ', now ' + nth(i + 1) + ' of ' + n);
      });
      setHidden(o.up, !x.owned);
      o.upText = x.max ? 'It does all it can' : x.nextText === x.text ? 'Changes nothing while it stands here' : 'At Lv ' + (x.lvl + 1) + ': ' + does(x.nextText || '');
      if (x.owned) o.up.update(s);
    });
  }

  function updateNinth(s) {
    var n = I.tower.ninth(s);
    setHidden(P.ninthSec, !n.open);
    if (!n.open) return;
    var M = I.mods(s), felt = n.x.gte(1.01), hold = n.on && M.noAuto;
    setText(P.nX, n.stopped ? 'Standing still' : felt ? 'All eight gears run ×' + fmt(n.x) + ' as fast' : 'It has just begun to turn');
    setText(P.nWhy, n.stopped ? 'It does not turn while a rule holds some of the eight gears still. Its turns are kept.' :
      'Every turn it makes speeds up all eight gears for good. No Awaken, Strike, Dream or Peal takes its level or its turns.');
    setText(P.nFig[0], String(n.lvl)); setText(P.nFig[1], fmt(n.turns)); setText(P.nFig[2], n.stopped ? '0' : fmt(n.rate * 60));
    setAttr(P.nOn, 'aria-pressed', n.on ? 'true' : 'false');
    setText(P.nAuto, hold ? 'Held back by the rule against automation. You can buy by hand.' : n.on ? 'On. It takes level ' + (n.lvl + 1) + ' as soon as you hold ' + fmt(n.cost) + ' Ticks.' : 'Off. You buy each level by hand.');
    var far = s.tower.lastE < n.cost.log10();                            // else a player short of Workshop levels waits on a price no climb of theirs reaches
    setText(P.nFar, 'Your last climb reached ' + fmt(BN.pow10(s.tower.lastE)) + ' Ticks, not enough for level ' + (n.lvl + 1) + '. Workshop levels make climbs reach higher.'); setHidden(P.nFar, !far || hold);
    P.nBuy.update(s);
  }

  function updatePeal(s) {
    var pl = s.tower.peal, on = pl.active, open = s.tower.hour >= (T.PEAL_HOUR || 4), tw = I.tower;
    setHidden(P.pealSec, !open);
    if (!open) return;
    var k = 0, sc = on ? tw.pealScore(s) : 0, up = on ? tw.pealRaises(s) : [];
    P.changes.forEach(function (o) {
      var x = on ? on.indexOf(o.def.id) >= 0 : !!P.sel[o.def.id];
      if (x) k++;
      var best = pl.best[o.def.id], beats = up.indexOf(o.def.id) >= 0;
      setText(o.best, beats ? 'New best' : best ? 'Best ' + whole(best) : 'Not rung yet');
      setText(o.adds, beats || best ? '+' + Math.floor(tw.pealShare(beats ? sc : best) * 100 + 1e-6) + '% Chimes' : '');
      setCls(o.b, 'is-best', beats);
      setCls(o.b, 'is-on', x); setAttr(o.b, 'aria-pressed', x ? 'true' : 'false');
      setHidden(o.b, !!on && !x);                                      // while it rings, only the rules in force
    });
    setCls(P.changeList, 'is-live', !!on);
    if (on) {
      setText(P.pealText, 'Score: ' + k + ' changes × the zeros in your Ticks.');
      setText(P.pealA.l, 'Score now'); setText(P.pealA.b, whole(sc));
      setText(P.pealB.l, up.length ? 'Would set' : 'Bonus stays'); setText(P.pealB.b, tw.pealBonus(s, true) > 1 ? 'Chimes ×' + trim1(tw.pealBonus(s, true)) : 'None yet');
      setText(P.pealBtn, 'Ring out');
      setText(P.pealWhy, up.length ? 'Ring out to keep ' + (up.length === 1 ? 'the new best.' : up.length + ' new bests.') : 'No new best yet.');
      setCls(P.pealBtn, 'is-disabled', false); setAttr(P.pealBtn, 'aria-disabled', 'false');
    } else {
      var min = T.PEAL_MIN || 2, ok = k >= min && can(s, { k: 'pealStart', changes: chosen() });
      setText(P.pealText, 'Choose at least ' + min + '. Score: changes chosen × the zeros in your Ticks. Each change keeps its own best score, and every best raises the Chimes of later Strikes' + (tw.hourAt(s) ? '.' : tw.hourDef(s) ? ', once Hour ' + tw.hourDef(s).roman + ' is built.' : '.'));
      setText(P.pealA.l, 'Chosen'); setText(P.pealA.b, k + (k === 1 ? ' change' : ' changes'));
      setText(P.pealB.l, 'Bonus'); setText(P.pealB.b, tw.pealBonus(s) > 1 ? 'Chimes ×' + trim1(tw.pealBonus(s)) : 'None yet');
      setText(P.pealBtn, 'Ring the Peal');
      setText(P.pealWhy, k < min ? 'Choose at least ' + min + '.' : ok ? '' : why(s, { k: 'pealStart', changes: chosen() }));
      setCls(P.pealBtn, 'is-disabled', !ok); setAttr(P.pealBtn, 'aria-disabled', ok ? 'false' : 'true');
    }
  }

  function update(s) {
    if (!P || !s || !s.tower || !I.tower) return;
    try {
      dial.reduced = isReduced();
      dialView(s);
      updateTop(s);
      updateWheels(s);
      updatePendulum(s);
      updateComps(s);
      updateMarch(s);
      updateNinth(s);
      updatePeal(s);
    } catch (e) { errOnce('update', e); }
  }

  function show(n) {
    n.classList.remove('is-new'); void n.offsetWidth; n.classList.add('is-new');
    n.scrollIntoView({ block: 'start', behavior: dial.reduced ? 'auto' : 'smooth' });
  }
  /* What a Strike has just opened: once its scene is over, bring it into view and let it glow. If the tab is left before that, it waits for the
     next visit */
  function opened(hour) {
    return hour === T.PEND_HOUR ? P.pendSec : (T.SLOT_HOURS || []).indexOf(hour) >= 0 ? P.compSec : hour === T.QUARTER_HOUR ? P.bells : hour === T.PEAL_HOUR ? P.pealSec :
      hour === T.MARCH_HOUR ? P.marchSec : hour === T.NINTH_HOUR ? P.ninthSec : hour === T.DEEP_HOUR ? P.deepSec : null;
  }
  function reveal(hour) { P.fresh = hour; showFresh(600); }
  function showFresh(ms) {
    clearTimeout(P.freshT);
    P.freshT = setTimeout(function wait() {
      if (P.fresh == null || !dial.shown) return;
      if (doc.body.classList.contains('has-modal') || (I.fx && I.fx.cinematicActive && I.fx.cinematicActive())) { P.freshT = setTimeout(wait, 300); return; }
      var n = opened(P.fresh);
      P.fresh = null;
      if (n && !n.hidden) show(n);
    }, ms);
  }

  function mount(root) {
    if (P || !I.tower) return;
    P = { root: root };
    initStage();
    var wrap = root.appendChild(el('div', 'tw'));
    wrap.appendChild(buildTop());
    wrap.appendChild(P.deepSec = buildDeep());
    wrap.appendChild(P.wheelSec = buildWheels());
    wrap.appendChild(P.pendSec = buildPendulum());
    wrap.appendChild(P.compSec = buildComps());
    wrap.appendChild(P.marchSec = buildMarch());
    wrap.appendChild(P.ninthSec = buildNinth());
    wrap.appendChild(P.pealSec = buildPeal());
    doc.addEventListener('visibilitychange', function () { if (doc.hidden) halt(); else run(); });
  }

  /* heard from the start, so a swing on another tab is still moving when the dial comes into view */
  if (I.on) {
    I.on('swing', function () { dial.swingAt = nowSec(); dial.from = dial.view ? dial.view.progress : null; dial.moonFrom = dial.view ? dial.view.moon : null; dial.windFrom = dial.view ? dial.view.wind : 1; });
    /* the Strike's own scene (21-fx) tells what was struck and what it paid */
    I.on('strike', function () {
      if (!P) return;
      dial.from = null;
      update(I.S);
      reveal(I.S.tower.hour);
    });
    I.on('march', function (e) { dial.crossed = e.id; dial.crossAt = nowSec(); });      // after `swing`, in the same step
    I.on('peal', function (e) {
      if (e.type !== 'end') return;
      toast('The Peal scored ' + whole(e.score) + (e.raised ? '. New best for ' + e.raised + (e.raised === 1 ? ' change.' : ' changes.') : '. No new best.'), 'gold');
    });
  }

  ui.panels.tower = {
    mount: mount,
    update: update,
    onShow: function () {
      if (!P) return;
      dial.shown = true; dial.reduced = isReduced(); dial.sig = '';
      if (I.view) I.view.train = 'tower';
      dial.cv.hidden = false;
      if (I.S) update(I.S);
      sizeDial(); run();
      if (P.fresh != null) showFresh(300);
    },
    /* from the goal strip: bring what it named into view */
    go: function (sub) {
      var n = !P ? null : sub === 'strike' ? P.strike : sub === 'wheel' ? P.wheels[0] : null, r, b;
      if (!n || n.hidden) return;
      r = n.getBoundingClientRect(); b = P.root.getBoundingClientRect();
      P.root.scrollTop += r.top + r.height / 2 - b.top - b.height / 2;
    },
    onHide: function () { dial.shown = false; halt(); if (dial.cv) dial.cv.hidden = true; }
  };
})(globalThis.IDOL = globalThis.IDOL || {});
