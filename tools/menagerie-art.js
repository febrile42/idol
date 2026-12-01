const { chromium } = require('/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const [ids, ts, name, w, extra] = [process.argv[2] || '', process.argv[3] || '1', process.argv[4] || 'art', +(process.argv[5] || 640), process.argv[6] || ''];
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: w + 16, height: 700 }, deviceScaleFactor: +(process.env.DSF || 1) });
  const errs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
  p.on('pageerror', e => errs.push('pageerror ' + e.message));
  await p.goto('file://' + path.join(__dirname, 'menagerie-art.html') + '?ids=' + ids + '&t=' + ts + '&w=' + w + extra);
  await p.waitForFunction(() => window.__ready);
  await p.waitForTimeout(100);
  await p.screenshot({ path: path.join(__dirname, 'shots', 'menagerie-' + name + '.png'), fullPage: true });
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
