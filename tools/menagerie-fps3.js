const { chromium } = require('/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.goto('file://' + path.join(__dirname, 'menagerie-harness.html') + '#late');
  await p.waitForFunction(() => window.__go);
  await p.waitForTimeout(3000);
  const r = await p.evaluate(() => new Promise(res => { let n = 0, d0 = window.__draws(), t0 = performance.now(); (function f() { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res({ raf: n / 2, draws: (window.__draws() - d0) / 2 }); })(); }));
  console.log(JSON.stringify(r));
  const vis = await p.evaluate(() => { const pr = document.querySelector('.panel[data-panel=menagerie]').getBoundingClientRect(); return [...document.querySelectorAll('canvas.mg-cv')].map(c => { const r = c.getBoundingClientRect(); return [Math.round(r.top - pr.top), Math.round(r.bottom - pr.top)]; }).slice(0, 2).concat([[pr.height]]); });
  console.log(JSON.stringify(vis));
  await b.close();
})();
