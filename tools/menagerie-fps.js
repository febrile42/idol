const { chromium } = require('/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.goto('file://' + path.join(__dirname, 'menagerie-harness.html') + '#late');
  await p.waitForFunction(() => window.__go);
  await p.waitForTimeout(800);
  const r = await p.evaluate(() => new Promise(res => { let n = 0, t0 = performance.now(); (function f() { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else res(n); })(); }));
  console.log('rAF frames per second in harness (whole game running):', r);
  await b.close();
})();
