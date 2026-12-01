const { chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const url = h => 'file://' + path.join(__dirname, 'mech-harness.html') + '#' + h;
  const out = n => path.join(__dirname, 'shots', 'mech-' + n + '.png');
  const errs = [];
  async function page(w, h, scen, opts = {}) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: opts.dsf || 2, hasTouch: !!opts.touch, isMobile: !!opts.touch });
    const p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(scen + ' console: ' + m.text()); });
    p.on('pageerror', e => errs.push(scen + ' pageerror: ' + e.message));
    await p.goto(url(scen));
    await p.waitForTimeout(opts.wait || 900);
    return p;
  }
  const only = process.argv[2];
  const run = n => !only || only === n;
  const scroll = (p, y) => p.evaluate(v => { document.querySelector('.panel[data-panel=mech]').scrollTop = v; }, y);
  const list = [
    ['prepawl', 'pre'], ['prepawlready', 'pre-ready'], ['early', 'early'], ['late', 'late'],
    ['sealed', 'sealed'], ['j1', 'j1'], ['j4', 'j4'], ['rw7', 'rw7'], ['rw10', 'rw10'], ['ow', 'ow'], ['cap', 'cap']
  ];
  for (const [scen, nm] of list) {
    if (!run(nm) && !run('phone')) continue;
    const p = await page(390, 844, scen, { touch: true });
    await p.screenshot({ path: out(nm + '-top') });
    const h = await p.evaluate(() => document.querySelector('.panel[data-panel=mech]').scrollHeight);
    if (h > 700) {
      await scroll(p, 330); await p.waitForTimeout(250);
      await p.screenshot({ path: out(nm + '-mid') });
      await scroll(p, 99999); await p.waitForTimeout(250);
      await p.screenshot({ path: out(nm + '-end') });
    }
    await p.close();
  }
  if (run('tall')) {
    for (const scen of ['late', 'sealed', 'j1', 'j4', 'cap', 'rw10', 'ow', 'early']) {
      const p = await page(390, 3000, scen, { touch: true, dsf: 1.5 });
      const y = ['cap', 'ow', 'early'].includes(scen) ? 1000 : 1300;
      await p.screenshot({ path: out('tall-' + scen), clip: { x: 0, y, width: 390, height: 1700 } });
      await p.close();
    }
  }
  if (run('desk')) {
    const p = await page(1280, 800, 'late', { dsf: 1 });
    await p.screenshot({ path: out('desktop-late') });
    await p.close();
  }
  if (run('narrow')) {
    const p = await page(360, 740, 'late', { touch: true });
    await scroll(p, 300); await p.waitForTimeout(250);
    await p.screenshot({ path: out('360-late') });
    await p.close();
  }
  console.log(errs.length ? errs.join('\n') : 'no console errors');
  await b.close();
})();
