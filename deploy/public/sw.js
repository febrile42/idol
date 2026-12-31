/* idol service worker: makes the game installable and playable with no connection.
   Network first, so a new release is picked up on the next visit; the cached copy answers when offline. */
'use strict';
var CACHE = 'idol-shell-v1';
var SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;               // never touch third-party requests
  if (url.pathname.indexOf('/cdn-cgi/') === 0) return;           // Cloudflare's own endpoints
  var nav = req.mode === 'navigate';
  e.respondWith(
    /* a restored tab or app asks for the page "from cache, however old", and fetch(req) would obey: it kept players on an old
       release for days. no-cache always asks the server, which answers 304 when nothing changed. */
    (nav ? fetch(req, { cache: 'no-cache' }) : fetch(req)).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(nav ? '/' : req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(nav ? '/' : req).then(function (hit) { return hit || Response.error(); });
    })
  );
});
