const { chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 4 });
  const p = await ctx.newPage();
  await p.goto('file://' + path.join(__dirname, 'shell-harness.html') + '#late');
  await p.waitForTimeout(800);
  await p.evaluate(() => {
    const w = document.createElement('div');
    w.style.cssText = 'position:fixed;left:0;top:0;z-index:999;background:#1a130c;padding:12px;display:flex;gap:14px;flex-wrap:wrap;width:390px;color:#f4d27a';
    ['ticks','cogs','blueprints','sparks','pulse','steam','grip','reach','miles','thought','lock','check'].forEach(n => { const d = document.createElement('div'); d.innerHTML = IDOL.ui.icon(n); d.firstChild.style.cssText='width:36px;height:36px'; w.appendChild(d); });
    document.body.appendChild(w);
    const t = document.querySelector('#tabbar').cloneNode(true); t.style.cssText='position:fixed;left:0;top:90px;width:390px;z-index:999'; document.body.appendChild(t);
  });
  await p.screenshot({ path: path.join(__dirname, 'shots', 'shell-icons.png'), clip: { x: 0, y: 0, width: 390, height: 170 } });
  await b.close();
})();
