const { chromium } = require('/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const url = h => 'file://' + path.join(__dirname, 'menagerie-harness.html') + '#' + h;
  const out = n => path.join(__dirname, 'shots', 'menagerie-' + n + '.png');
  async function page(w, h, scen, o = {}) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: o.dsf || 2, hasTouch: !!o.touch, isMobile: !!o.touch, reducedMotion: o.rm ? 'reduce' : 'no-preference' });
    const p = await ctx.newPage();
    p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/vibrate/.test(m.text())) errs.push(scen + ' [' + (m.location().url || '').split('/').pop() + '] ' + m.text()); });
    p.on('pageerror', e => errs.push(scen + ' pageerror: ' + e.message));
    await p.goto(url(scen));
    await p.waitForFunction(() => window.__go);
    await p.waitForTimeout(o.wait || 800);
    await p.addStyleTag({ content: '#stage{display:none!important}' });
    await p.waitForTimeout(300);
    return p;
  }
  const only = process.argv[2];
  const run = n => !only || only === n;
  const shot = async (p, sel, name) => { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await p.waitForTimeout(350); await l.screenshot({ path: out(name) }); };

  if (run('elements')) {
    let p = await page(390, 4700, 'dream', { touch: true });
    await shot(p, '.mg-lucid', 'el-ring-dream');
    await shot(p, '.mg-dream.is-active', 'el-dream-active');
    await shot(p, '.mg-dream.is-blocked', 'el-dream-blocked');
    await shot(p, '.mg-door[data-id=clocktower]', 'el-door-clock');
    await shot(p, '.mg-awaken', 'el-awaken-dream');
    await p.close();
    p = await page(390, 4700, 'lucid', { touch: true });
    await shot(p, '.mg-lucid', 'el-lucid');
    await shot(p, '.mg-awaken', 'el-awaken-lucid');
    await p.close();
    p = await page(390, 4700, 'first', { touch: true });
    await shot(p, '.mg-awaken', 'el-awaken-first');
    await shot(p, '.mg-case[data-id=moth]', 'el-case-first');
    await shot(p, '.mg-dream', 'el-dream-first');
    await p.close();
    p = await page(390, 4700, 'journey', { touch: true });
    await shot(p, '.mg-dream', 'el-dream-journey');
    await p.close();
  }
  if (run('modals')) {
    let p = await page(390, 844, 'ready', { touch: true });
    await p.evaluate(() => document.querySelector('.mg-awaken-btn').click());
    await p.waitForTimeout(600);
    await p.screenshot({ path: out('modal-awaken') });
    await p.close();
    p = await page(390, 844, 'late', { touch: true });
    await p.evaluate(() => { const b = document.querySelector('.mg-dream.is-open .mg-start'); b.scrollIntoView(); b.click(); });
    await p.waitForTimeout(600);
    await p.screenshot({ path: out('modal-dream') });
    await p.close();
    p = await page(390, 844, 'dream', { touch: true });
    await p.evaluate(() => { const b = document.querySelector('.mg-dream.is-active .mg-leave'); b.scrollIntoView(); b.click(); });
    await p.waitForTimeout(600);
    await p.screenshot({ path: out('modal-leave') });
    await p.close();
  }
  if (run('hidden')) {
    const p = await page(390, 4700, 'ready', { touch: true });
    const d = await p.evaluate(() => ['.mg-sealed', '.mg-lucid', '.mg-dlist', '.mg-locked', '.mg-main'].map(s => [s, getComputedStyle(document.querySelector(s)).display]));
    console.log('ready scenario display:', JSON.stringify(d));
    await shot(p, '.mg-sealed', 'el-sealed');
    await p.close();
    const q = await page(390, 844, 'locked', { touch: true });
    console.log('locked scenario display:', JSON.stringify(await q.evaluate(() => ['.mg-locked', '.mg-main'].map(s => [s, getComputedStyle(document.querySelector(s)).display]))));
    await q.close();
  }
  if (run('door')) {
    const p = await page(390, 844, 'late', { touch: true });
    await p.evaluate(() => { document.querySelector('.panel[data-panel=menagerie]').scrollTop = 99999; });
    await p.waitForTimeout(500);
    await p.tap('.mg-door[data-id=orrery] .mg-lock');
    await p.waitForTimeout(220);
    await p.screenshot({ path: out('door-rattle') });
    const toast = await p.evaluate(() => (document.querySelector('.toast-msg') || {}).textContent);
    console.log('toast:', toast);
    await p.close();
  }
  if (run('wake')) {
    const p = await page(390, 4700, 'late', { touch: true });
    await p.evaluate(() => { IDOL.S.res.sparks = IDOL.BN.from(40); });
    await p.waitForTimeout(500);
    const el = p.locator('.mg-case[data-id=hare]');
    await el.scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    await el.screenshot({ path: out('wake-0') });
    for (const [i, off] of [[1, 250], [2, 700], [3, 1200]]) {
      if (i === 1) await p.evaluate(() => { document.querySelector('.mg-case[data-id=hare] .buy').fire(); });
      await p.evaluate(off => { const real = performance.now.bind(performance); const base = real(); window.__fr = base + off; performance.now = () => window.__fr; }, off);
      await p.waitForTimeout(250);
      await el.screenshot({ path: out('wake-' + i) });
    }
    await p.evaluate(() => { delete performance.now; });
    const st = await p.evaluate(() => ({ owned: !!IDOL.S.creatures.hare, sparks: IDOL.S.res.sparks.toNumber() }));
    console.log('after buy', JSON.stringify(st));
    await p.close();
  }
  if (run('gating')) {
    const p = await page(390, 844, 'late', { touch: true });
    const d = () => p.evaluate(() => window.__draws());
    const a = await d(); await p.waitForTimeout(1000); const a2 = await d();
    console.log('visible tab: draws in 1s =', a2 - a);
    await p.evaluate(() => IDOL.ui.go('mech')); await p.waitForTimeout(300);
    const b0 = await d(); await p.waitForTimeout(1000); const b1 = await d();
    console.log('other tab: draws in 1s =', b1 - b0);
    await p.evaluate(() => IDOL.ui.go('menagerie')); await p.waitForTimeout(500);
    const c0 = await d(); await p.waitForTimeout(1000); const c1 = await d();
    console.log('back on tab: draws in 1s =', c1 - c0);
    /* offscreen case: scroll so that only some cases are in view */
    const vis = await p.evaluate(() => { const items = []; document.querySelectorAll('.mg-cv, .mg-dcv').forEach(c => { const r = c.getBoundingClientRect(), pr = document.querySelector('.panel[data-panel=menagerie]').getBoundingClientRect(); items.push(r.bottom > pr.top && r.top < pr.bottom); }); return items; });
    console.log('canvases intersecting panel:', JSON.stringify(vis));
    await p.evaluate(() => { document.querySelector('.panel[data-panel=menagerie]').scrollTop = 99999; }); await p.waitForTimeout(500);
    const e0 = await d(); await p.waitForTimeout(1000); const e1 = await d();
    console.log('scrolled to doors: draws in 1s =', e1 - e0, '(expect ~30 per visible canvas)');
    await p.close();
    const q = await page(390, 844, 'locked', { touch: true });
    const l0 = await q.evaluate(() => window.__draws()); await q.waitForTimeout(1000); const l1 = await q.evaluate(() => window.__draws());
    console.log('locked view: draws in 1s =', l1 - l0, '(expect 0; total so far', l0 + ')');
    await q.close();
    const r = await page(390, 844, 'late', { touch: true, rm: true });
    const r0 = await r.evaluate(() => window.__draws()); await r.waitForTimeout(1000); const r1 = await r.evaluate(() => window.__draws());
    console.log('reduced motion: draws in 1s =', r1 - r0, '(slow idle, expect > 0)');
    await r.close();
  }
  if (run('desk')) {
    const p = await page(1280, 800, 'late', { dsf: 1 });
    await p.addStyleTag({ content: '#stage{display:block!important}' });
    await p.waitForTimeout(300);
    await p.screenshot({ path: out('desktop') });
    await p.close();
  }
  console.log(errs.length ? errs.join('\n') : 'no console errors');
  await b.close();
})();
