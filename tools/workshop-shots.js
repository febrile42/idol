const { chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const url = h => 'file://' + path.join(__dirname, 'workshop-harness.html') + '#' + h;
  const out = n => path.join(__dirname, 'shots', 'workshop-' + n + '.png');
  const errs = [];
  async function page(w, h, scen, opts = {}) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: opts.dsf || 2, hasTouch: !!opts.touch, isMobile: !!opts.touch });
    const p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(scen + ' console: ' + m.text() + ' ' + (m.location().url||'').split('/').pop()); });
    p.on('pageerror', e => errs.push(scen + ' pageerror: ' + e.message + ' ' + (e.stack||'').split('\n').slice(0,3).join('|')));
    await p.goto(url(scen));
    await p.waitForTimeout(600);
    await p.addStyleTag({content:'#toasts{display:none!important}'});
    await p.evaluate(() => IDOL.ui.go('workshop'));
    await p.waitForTimeout(700);
    return p;
  }
  const only = process.argv[2];
  const run = n => !only || only === n;
  const scrolls = async (p, name, steps) => {
    const h = await p.evaluate(() => { const e = document.querySelector('.panel[data-panel=workshop]'); return [e.clientHeight, e.scrollHeight]; });
    console.log(name, 'panel client/scroll', h.join('/'));
    for (let i = 0; i < steps; i++) {
      await p.evaluate(k => { const e = document.querySelector('.panel[data-panel=workshop]'); e.scrollTop = k * (e.clientHeight - 40); }, i);
      await p.waitForTimeout(250);
      await p.screenshot({ path: out(name + '-' + i) });
      const pe = await p.$('#panel'); await pe.screenshot({ path: out(name + '-p' + i) });
    }
  };
  for (const sc of ['locked', 'ready', 'notready', 'mid']) {
    if (!run(sc)) continue;
    const p = await page(390, 844, sc, { touch: true });
    await scrolls(p, 'phone-' + sc, sc === 'locked' ? 1 : sc === 'mid' ? 8 : 4);
    await p.close();
  }
  if (run('desk')) {
    const p = await page(1280, 800, 'mid', { dsf: 1 });
    await scrolls(p, 'desk-mid', 3);
    await p.close();
  }
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
