const { chromium } = require('/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 700, height: 500 } });
  await p.goto('file://' + path.join(__dirname, 'menagerie-art.html') + '?ids=moth&t=1&w=100');
  const res = await p.evaluate(() => {
    const out = {};
    const c = document.createElement('canvas'); c.width = 780; c.height = 439; const x = c.getContext('2d');
    IDOL.menagerie.ids.forEach(id => {
      IDOL.menagerie.draw(id, x, 390, 219, 1, { dpr: 2 });
      const t0 = performance.now();
      for (let i = 0; i < 40; i++) { IDOL.menagerie.draw(id, x, 390, 219, 1 + i * 0.05, { dpr: 2 }); x.getImageData(0, 0, 1, 1); }
      out[id] = +((performance.now() - t0) / 40).toFixed(2);
    });
    return out;
  });
  console.log(JSON.stringify(res), '(ms per frame at 390x219 css, dpr 2)');
  await b.close();
})();
