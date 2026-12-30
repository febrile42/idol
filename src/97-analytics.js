/* idol — play statistics (self-hosted Umami, no cookies). Only the live site sends anything: on any other host (staging,
   localhost) and in the saved single file this adds no script and makes no request. /u/* is a Cloudflare Worker route
   (repo umami-homelab), not a file in deploy/public. If the tracker is blocked, offline or slow, the game carries on.

   What is sent (the whole list; EVENTS.md says how to read it):
     game-open       { save: new|returning, app: installed|browser, version }   once per visit (a page load, or a return after 30 minutes)
     play-time       { minutes }        minutes with the game on screen this visit: 1, 5, 10, 20, then every 20
     first-rewind, first-overhaul       { hours }
     part-built      { part, hours }    first body only, before any Awaken
     awaken          { n, hours }       n = 1, 2, 3, 5, 10, 25, 50, 100 (sparse: a later layer may Awaken by itself)
     journey-done, dream-done           { id, hours }                 the first clear only: a deeper Dream (Hour VIII) sends nothing
     lucid           { hours }
     app-installed
   hours = whole hours on the save's own clock, which includes credited time away.

   Milestones are found by comparing the state with the last look, not by trusting one event each: progress made while
   away is simulated with events muted. */
(function (I) {
  'use strict';
  var HOST = 'idol.joshgister.com';
  var SITE = '531b0cb2-c2cc-4edc-b53a-18a6f4caca16';
  var AWAKENS = [1, 2, 3, 5, 10, 25, 50, 100];
  var LOOK_MS = 15000;
  var NEW_VISIT_MS = 30 * 60000;    // Umami's own visit gap. An installed app can stay loaded for days, so a page load is not enough

  var A = I.analytics = { on: false };
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof location === 'undefined') return;
  if (location.protocol !== 'https:' || location.hostname !== HOST) return;
  A.on = true;

  var held = [], over = false, dev = false;

  /* ---------- sending ---------- */
  function deliver(e) {
    try {
      var r = window.umami.track(e[0], e[1]);
      if (r && typeof r.catch === 'function') r.catch(function () { /* nobody's business here */ });
    } catch (err) { /* statistics never break the game */ }
  }
  function track(name, data) {
    if (over || dev) return;
    if (window.umami) deliver([name, data]);
    else if (held.length < 32) held.push([name, data]);       // the tracker is still on its way
  }
  function addTag() {
    var t = document.createElement('script'), k;
    var attrs = { 'data-website-id': SITE, 'data-domains': HOST, 'data-exclude-hash': 'true', 'data-exclude-search': 'true', 'data-cfasync': 'false' };
    for (k in attrs) t.setAttribute(k, attrs[k]);
    t.async = true;
    t.onload = function () {
      var q = held;
      held = [];
      if (window.umami) q.forEach(deliver); else over = true;
    };
    t.onerror = function () { over = true; held = []; };
    t.src = '/u/script.js';
    document.head.appendChild(t);
  }

  /* ---------- milestones ---------- */
  var was = null, wasState = null;
  function look(s) {
    var c = s.counts;
    return { rewinds: c.rewinds, overhauls: c.overhauls, awakens: c.awakens, built: s.built, lucid: !!s.lucid,
             journeys: Object.keys(s.journeys.done), dreams: Object.keys(s.dreams.done) };          // not dreams.deep: see above
  }
  function check() {
    var s = I.S;
    if (!s) return;
    if (s.dev && s.dev.speed !== 1) dev = true;                // the dev panel's speed-up is not play: silent until the next load
    var now = look(s), old = was, same = s === wasState;
    was = now; wasState = s;
    if (!old || !same) return;                                 // first look, or another save took over: nothing was achieved
    var hours = Math.floor(s.time.played / 3600);
    if (!old.rewinds && now.rewinds) track('first-rewind', { hours: hours });
    if (!old.overhauls && now.overhauls) track('first-overhaul', { hours: hours });
    if (!now.awakens) for (var k = old.built; k < now.built; k++) track('part-built', { part: I.BAL.PARTS[k].id, hours: hours });
    AWAKENS.forEach(function (n) { if (old.awakens < n && now.awakens >= n) track('awaken', { n: n, hours: hours }); });
    now.journeys.forEach(function (id) { if (old.journeys.indexOf(id) < 0) track('journey-done', { id: id, hours: hours }); });
    now.dreams.forEach(function (id) { if (old.dreams.indexOf(id) < 0) track('dream-done', { id: id, hours: hours }); });
    if (!old.lucid && now.lucid) track('lucid', { hours: hours });
  }

  /* ---------- time on screen ---------- */
  var seenMs = 0, lastAt = 0, shownAt = 0, nextMin = 1;
  function open(fresh) {
    track('game-open', { save: fresh ? 'new' : 'returning', app: I.pwa && I.pwa.installed ? 'installed' : 'browser', version: I.VERSION });
  }
  function clock() {
    var t = Date.now();
    if (!document.hidden) {
      if (shownAt && t - shownAt >= NEW_VISIT_MS) {
        seenMs = 0; lastAt = 0; nextMin = 1;
        track();                                               // no name: a page view, which is what Umami counts visitors by
        open(false);
      }
      shownAt = t;
    }
    if (lastAt) seenMs += Math.max(0, Math.min(t - lastAt, 2 * LOOK_MS));      // a sleeping phone is not play
    lastAt = document.hidden ? 0 : t;
    while (seenMs >= nextMin * 60000) {
      track('play-time', { minutes: nextMin });
      nextMin = nextMin < 5 ? 5 : nextMin < 10 ? 10 : nextMin < 20 ? 20 : nextMin + 20;
    }
  }

  /* 'loaded' comes from 99-main once the state exists and before time away is credited, so that progress counts too */
  I.on('loaded', function (d) {
    check();
    open(d && d.fresh);
    clock();
    setInterval(function () { clock(); check(); }, LOOK_MS);
  });
  ['reset', 'build', 'challenge', 'lucid'].forEach(function (e) { I.on(e, check); });
  I.on('pwa', function (d) { if (d && d.type === 'installed') track('app-installed'); });
  document.addEventListener('visibilitychange', clock);
  if (document.readyState === 'complete') addTag(); else window.addEventListener('load', addTag);
})(globalThis.IDOL = globalThis.IDOL || {});
