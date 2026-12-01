const { chromium } = require('/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.goto('file://' + path.join(__dirname, 'menagerie-harness.html') + '#late');
  await p.waitForFunction(() => window.__go);
  await p.waitForTimeout(800);
  for (const id of ['moth', 'beetle', 'owl', 'fox', 'hare', 'whale']) {
    await p.evaluate(id => { document.querySelector('.mg-case[data-id=' + id + ']').scrollIntoView({ block: 'center' }); }, id);
    await p.waitForTimeout(700);
    const d0 = await p.evaluate(() => window.__draws()); await p.waitForTimeout(1500); const d1 = await p.evaluate(() => window.__draws());
    console.log(id, 'draws/s:', ((d1 - d0) / 1.5).toFixed(1));
  }
  await b.close();
})();
