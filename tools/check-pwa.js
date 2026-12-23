// Installability and offline check. node tools/check-pwa.js [url]   (default: serves deploy/public on localhost)
const path = require('path'); const http = require('http'); const fs = require('fs'); const { chromium } = require('playwright');
(async () => {
  let url = process.argv[2], server = null; let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
  if (!url) {
    const root = path.join(__dirname, '..', 'deploy', 'public');
    const types = { '.html': 'text/html', '.png': 'image/png', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json' };
    server = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]); if (f === '/') f = '/index.html'; const fp = path.join(root, f);
      if (!fp.startsWith(root) || !fs.existsSync(fp)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': types[path.extname(fp)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); fs.createReadStream(fp).pipe(r); });
    await new Promise(res => server.listen(0, '127.0.0.1', res)); url = 'http://localhost:' + server.address().port + '/';
  }
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); const p = await c.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(url, { waitUntil: 'load' });
  await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(1200);
  const cdp = await c.newCDPSession(p);
  const man = await cdp.send('Page.getAppManifest');
  const m = man.data ? JSON.parse(man.data) : {};
  ok(!!man.url && (man.errors || []).length === 0, 'manifest found and parsed without errors (' + man.url + ')');
  ok(m.display === 'standalone' && m.start_url === '/' && m.name === 'Clockwork Idol', 'manifest: standalone, start_url /, name Clockwork Idol');
  ok((m.icons || []).some(i => i.sizes === '192x192') && (m.icons || []).some(i => i.sizes === '512x512' && i.purpose === 'any') && (m.icons || []).some(i => i.purpose === 'maskable'), 'manifest lists 192, 512 and a maskable icon');
  for (const ic of (m.icons || [])) { const r = await p.evaluate(async (src) => { const x = await fetch(src); const bm = await createImageBitmap(await x.blob()); return x.status + ' ' + bm.width + 'x' + bm.height; }, ic.src); ok(r === '200 ' + ic.sizes, 'icon ' + ic.src + ' loads at ' + r); }
  const inst = await cdp.send('Page.getInstallabilityErrors');
  ok((inst.installabilityErrors || []).length === 0, 'Chrome reports no installability errors ' + JSON.stringify(inst.installabilityErrors || []));
  const sw = await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { active: !!(r && r.active), scope: r && r.scope, controlled: !!navigator.serviceWorker.controller }; });
  ok(sw.active, 'service worker active, scope ' + sw.scope);
  ok(await p.evaluate(() => !!(window.IDOL && IDOL.S && IDOL.pwa && IDOL.pwa.offlineReady)), 'game booted and reports offline-ready');
  // make some progress, save, then go offline and reload
  await p.evaluate(() => { const I = IDOL; I.sim.addRes(I.S, 'ticks', I.BN.from(12345)); I.save.store(I.S, Date.now()); });
  await c.setOffline(true); await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(800);
  ok(await p.evaluate(() => !!(window.IDOL && IDOL.S)), 'offline: the game loads from the service worker');
  ok(await p.evaluate(() => IDOL.S.res.ticks.toNumber() >= 12345), 'offline: the save is intact');
  await c.setOffline(false);
  await p.evaluate(() => IDOL.ui.go('more')); await p.waitForTimeout(400);
  await p.evaluate(() => { const seg = [...document.querySelectorAll('#panel button')].find(x => /^Settings$/i.test(x.textContent.trim())); seg && seg.click(); }); await p.waitForTimeout(500);
  const app = await p.evaluate(() => { const l = [...document.querySelectorAll('.st-label')].find(x => x.textContent === 'Install Clockwork Idol'); if (!l) return null; l.scrollIntoView({ block: 'center' }); return l.parentNode.querySelector('.st-desc').textContent; });
  ok(!!app, 'Settings shows the App card: "' + app + '"');
  await p.screenshot({ path: path.join(__dirname, 'shots', 'final', 'pwa-settings.png') });
  ok(errs.length === 0, 'no console errors ' + JSON.stringify(errs.slice(0, 3)));
  await b.close(); if (server) server.close(); console.log(fails ? 'pwa: ' + fails + ' check(s) FAILED' : 'pwa: all checks passed'); process.exit(fails ? 1 : 0);
})();
