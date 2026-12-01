const { chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const url = h => 'file://' + path.join(__dirname, 'shell-harness.html') + '#' + h;
  const out = n => path.join(__dirname, 'shots', 'shell-' + n + '.png');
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
  const run = (n) => !only || only === n;
  if (run('phone')) {
    const p = await page(390, 844, 'mid', { touch: true });
    await p.screenshot({ path: out('phone-mid') });
    await p.close();
    const f = await page(390, 844, 'fresh', { touch: true });
    await f.screenshot({ path: out('phone-fresh') });
    await f.close();
    const l = await page(390, 844, 'late', { touch: true });
    await l.screenshot({ path: out('phone-late') });
    await l.close();
    const c = await page(390, 844, 'chal', { touch: true });
    await c.screenshot({ path: out('phone-chal') });
    await c.close();
  }
  if (run('buy')) {
    const p = await page(390, 844, 'fresh', { touch: true });
    await p.evaluate(() => { const el = document.querySelector('.panel[data-panel=mech]'); el.scrollTop = 120; });
    await p.waitForTimeout(500);
    await p.screenshot({ path: out('buy-states') });
    await p.close();
  }
  if (run('worst')) {
    const p = await page(360, 640, 'worst', { touch: true, dsf: 2 });
    await p.screenshot({ path: out('worst-360x640') });
    await p.close();
    const q = await page(430, 932, 'late', { touch: true, dsf: 2 });
    await q.screenshot({ path: out('phone-430') });
    await q.close();
  }
  if (run('desk')) {
    const p = await page(1280, 800, 'late', { dsf: 1 });
    await p.screenshot({ path: out('desktop') });
    await p.close();
  }
  if (run('modal')) {
    const p = await page(390, 844, 'mid', { touch: true });
    await p.evaluate(() => { IDOL.ui.toast('Workshop unlocked', 'gold'); IDOL.ui.toast('The Automaton wakes at 1e30 Ticks in a single Overhaul run.', 'warn'); });
    await p.waitForTimeout(500);
    await p.screenshot({ path: out('toast') });
    await p.evaluate(() => { IDOL.ui.confirm('Rewind?', 'You will gain 12 Cogs and the mechanism will reset.', 'Rewind', { danger: true }); });
    await p.waitForTimeout(600);
    await p.screenshot({ path: out('modal') });
    await p.close();
    const d = await page(1280, 800, 'mid', { dsf: 1 });
    await d.evaluate(() => { IDOL.ui.confirm('Rewind?', 'You will gain 12 Cogs.', 'Rewind', { danger: true }); });
    await d.waitForTimeout(600);
    await d.screenshot({ path: out('modal-desktop') });
    await d.close();
  }
  if (run('away')) {
    const p = await page(390, 844, 'away', { touch: true, wait: 1500 });
    await p.screenshot({ path: out('away') });
    await p.close();
  }
  if (run('tabs')) {
    const p = await page(390, 844, 'late', { touch: true });
    await p.click('button.tab:nth-of-type(5)');
    await p.waitForTimeout(500);
    await p.screenshot({ path: out('tab-more') });
    await p.click('button.tab:nth-of-type(3)');
    await p.waitForTimeout(300);
    await p.screenshot({ path: out('tab-auto') });
    await p.close();
    const q = await page(390, 844, 'fresh', { touch: true });
    await q.click('button.tab:nth-of-type(2)');
    await q.waitForTimeout(500);
    await q.screenshot({ path: out('tab-locked') });
    await q.close();
  }
  console.log(errs.length ? errs.join('\n') : 'no console errors');
  await b.close();
})();
