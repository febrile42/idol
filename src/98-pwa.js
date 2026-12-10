/* idol — installable app (PWA). The game is one self-contained file and stays that way: when it is opened from a
   web server (https, or localhost) this adds the manifest link and registers the service worker that sit beside it;
   opened as a plain file it does nothing and requests nothing. Exposes I.pwa for the Settings screen. */
(function (I) {
  'use strict';
  var P = I.pwa = { available: false, installed: false, prompt: null, offlineReady: false };
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof location === 'undefined') return;
  var served = location.protocol === 'https:' || (location.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname));
  if (!served) return;

  function link(rel, href, extra) {
    var l = document.createElement('link');
    l.rel = rel; l.href = href;
    if (extra) for (var k in extra) l.setAttribute(k, extra[k]);
    document.head.appendChild(l);
  }
  link('manifest', 'manifest.webmanifest');
  link('apple-touch-icon', 'apple-touch-icon.png');

  P.installed = !!((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true);

  /* Chrome and Edge on Android and desktop hand over the install prompt; keep it for the Settings button */
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    P.prompt = e; P.available = true;
    if (I.emit) I.emit('pwa', { type: 'available' });
  });
  window.addEventListener('appinstalled', function () {
    P.prompt = null; P.available = false; P.installed = true;
    if (I.emit) I.emit('pwa', { type: 'installed' });
  });
  /* ask the browser to install. Resolves to 'accepted', 'dismissed' or 'unavailable'. */
  P.install = function () {
    var p = P.prompt;
    if (!p) return Promise.resolve('unavailable');
    P.prompt = null; P.available = false;
    try { p.prompt(); } catch (e) { return Promise.resolve('unavailable'); }
    return (p.userChoice || Promise.resolve({ outcome: 'dismissed' })).then(function (c) { return (c && c.outcome) || 'dismissed'; });
  };

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function () { return navigator.serviceWorker.ready; })
        .then(function () { P.offlineReady = true; if (I.emit) I.emit('pwa', { type: 'offline' }); })
        .catch(function () { /* private mode or blocked: the game still plays online */ });
    });
  }
})(globalThis.IDOL = globalThis.IDOL || {});
