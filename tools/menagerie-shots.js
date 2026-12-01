const { chromium } = require('/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const url = h => 'file://' + path.join(__dirname, 'menagerie-harness.html') + '#' + h;
  const out = n => path.join(__dirname, 'shots', 'menagerie-' + n + '.png');
  async function page(w, h, scen, o = {}) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: o.dsf || 2, hasTouch: !!o.touch, isMobile: !!o.touch, reducedMotion: o.rm ? 'reduce' : 'no-preference' });
    const p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(scen + ' [' + (m.location().url || '').split('/').pop() + '] ' + m.text()); });
    p.on('pageerror', e => errs.push(scen + ' pageerror: ' + e.message));
    await p.goto(url(scen));
    await p.waitForFunction(() => window.__go);
    await p.waitForTimeout(o.wait || 900);
    return p;
  }
  const only = process.argv[2];
  const run = n => !only || only === n;
  /* tall viewports: the whole tab in one image */
  if (run('tall')) {
    for (const scen of ['locked', 'ready', 'late', 'dream', 'lucid', 'first']) {
      const p = await page(390, 4700, scen, { touch: true, dsf: 1.5 });
      await p.addStyleTag({ content: '#stage{display:none!important}' });
      await p.waitForTimeout(500);
      await p.screenshot({ path: out('tall-' + scen) });
      await p.close();
    }
  }
  if (run('phone')) {
    for (const scen of ['locked', 'ready', 'late']) {
      const p = await page(390, 844, scen, { touch: true });
      await p.screenshot({ path: out('phone-' + scen) });
      await p.evaluate(() => { document.querySelector('.panel[data-panel=menagerie]').scrollTop = 520; });
      await p.waitForTimeout(500);
      await p.screenshot({ path: out('phone-' + scen + '-2') });
      await p.evaluate(() => { document.querySelector('.panel[data-panel=menagerie]').scrollTop = 99999; });
      await p.waitForTimeout(700);
      await p.screenshot({ path: out('phone-' + scen + '-end') });
      await p.close();
    }
  }
  if (run('desk')) {
    const p = await page(1280, 800, 'late', { dsf: 1 });
    await p.screenshot({ path: out('desktop') });
    await p.close();
  }
  console.log(errs.length ? errs.join('\n') : 'no console errors');
  await b.close();
})();
