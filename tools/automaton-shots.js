const { chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const url = h => 'file://' + path.join(__dirname, 'automaton-harness.html') + '#' + h;
  const out = n => path.join(__dirname, 'shots', 'automaton-' + n + '.png');
  async function page(w, h, hash, opts = {}) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: opts.dsf || 2, hasTouch: !!opts.touch, isMobile: !!opts.touch });
    const p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(hash + ' console: ' + m.text()); });
    p.on('pageerror', e => errs.push(hash + ' pageerror: ' + e.message));
    await p.goto(url(hash));
    await p.waitForTimeout(500);
    await p.evaluate(() => IDOL.ui.go('automaton'));
    await p.waitForTimeout(opts.wait || 700);
    return p;
  }
  const only = process.argv[2];
  const run = n => !only || only === n;
  // scroll the panel so the element is in view, then shoot the whole phone
  async function shotPanel(p, name, scrollTo) {
    await p.evaluate(y => { document.querySelector('.panel[data-panel=automaton]').scrollTop = y; }, scrollTo || 0);
    await p.waitForTimeout(350);
    await p.screenshot({ path: out(name) });
  }
  // full-height capture of the panel content by enlarging the viewport
  async function tall(hash, name, w, h, setup) {
    const p = await page(w, h, hash, { touch: true });
    if (setup) await setup(p);
    await p.waitForTimeout(500);
    const el = await p.$('.panel[data-panel=automaton]');
    await p.screenshot({ path: out(name) });
    await p.close();
  }
  if (run('hub')) {
    for (const [n, h] of [['0', 'built=0&bp=0&toh=2e12'], ['0b', 'built=0&bp=3'], ['3', 'built=3&bp=30&pulse=1200&steam=400&grip=500'], ['7', 'built=7&bp=1e7&toh=8e55&pulse=9e5&steam=600&grip=4e6&reach=3e9&miles=1e8&thought=1e9&oh=40']]) {
      // tall viewport shows the entire hub: panel is flex-grown
      await tall(h, 'hub' + n + '-tall', 390, 1700, null);
      const p = await page(390, 844, h, { touch: true });
      await shotPanel(p, 'hub' + n + '-top', 0);
      await shotPanel(p, 'hub' + n + '-fig', 330);
      await p.close();
    }
  }
  if (run('desk')) {
    const p = await page(1280, 800, 'built=3&bp=30&pulse=1200', { dsf: 1 });
    await shotPanel(p, 'desktop-hub', 0);
    await shotPanel(p, 'desktop-hub2', 400);
    await p.close();
  }
  if (run('part')) {
    const tallPart = async (hash, part, name, extra) => {
      const p = await page(390, 2000, hash, { touch: true });
      await p.evaluate(id => IDOL.ui.panels.automaton.go(id), part);
      await p.waitForTimeout(600);
      if (extra) await extra(p);
      await p.waitForTimeout(500);
      await p.screenshot({ path: out(name) });
      await p.close();
    };
    await tallPart('built=3&bp=300&pulse=1200&steam=412&grip=900&reach=300&ch=1,0,0,0&lv=heart:0:5,heart:1:3,lungs:0:4,larm:0:2&warp=4', 'heart', 'part-heart', async p => { await p.evaluate(() => { const e = document.querySelector('.panel[data-panel=automaton]'); e.scrollTop = e.scrollHeight; }); });
    await tallPart('built=3&bp=300&pulse=1200&steam=412&grip=900&reach=300&warp=4', 'lungs', 'part-lungs', async p => { await p.evaluate(() => { const e = document.querySelector('.panel[data-panel=automaton]'); e.scrollTop = e.scrollHeight; }); });
    await tallPart('built=3&bp=300&pulse=1200&steam=0&warp=0', 'lungs', 'part-lungs-off', async p => { await p.evaluate(() => { IDOL.S.warp.on = false; const e = document.querySelector('.panel[data-panel=automaton]'); e.scrollTop = e.scrollHeight; }); });
    await tallPart('built=3&bp=300&pulse=1200&steam=412&grip=900&reach=300&lv=larm:0:4', 'larm', 'part-larm', async p => { await p.evaluate(() => { const e = document.querySelector('.panel[data-panel=automaton]'); e.scrollTop = e.scrollHeight; }); });
    await tallPart('built=4&bp=300&pulse=1200&steam=412&grip=9&reach=300&lv=rarm:0:4,rarm:1:1', 'rarm', 'part-rarm', async p => { await p.evaluate(() => { const e = document.querySelector('.panel[data-panel=automaton]'); e.scrollTop = e.scrollHeight; }); });
    // phone viewport shot of a part
    const p = await page(390, 844, 'built=3&bp=300&pulse=1200&steam=412&warp=4', { touch: true });
    await p.evaluate(() => IDOL.ui.panels.automaton.go('lungs'));
    await p.waitForTimeout(500);
    await p.screenshot({ path: out('part-lungs-phone') });
    await p.close();
  }
  console.log(errs.length ? errs.join('\n') : 'no console errors');
  await b.close();
})();
