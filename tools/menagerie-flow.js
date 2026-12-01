const { chromium } = require('/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const url = h => 'file://' + path.join(__dirname, 'menagerie-harness.html') + '#' + h;
  async function page(scen) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/vibrate/.test(m.text())) errs.push(scen + ': ' + m.text()); });
    p.on('pageerror', e => errs.push(scen + ' pageerror: ' + e.message));
    await p.goto(url(scen)); await p.waitForFunction(() => window.__go); await p.waitForTimeout(600);
    return p;
  }
  /* buy a creature with a real tap */
  let p = await page('late');
  await p.evaluate(() => { IDOL.S.res.sparks = IDOL.BN.from(40); });
  await p.waitForTimeout(400);
  await p.locator('.mg-case[data-id=hare] .buy').scrollIntoViewIfNeeded();
  await p.tap('.mg-case[data-id=hare] .buy');
  await p.waitForTimeout(500);
  console.log('hare owned after tap:', await p.evaluate(() => !!IDOL.S.creatures.hare), 'card awake:', await p.evaluate(() => document.querySelector('.mg-case[data-id=hare]').classList.contains('is-awake')), 'buy hidden:', await p.evaluate(() => document.querySelector('.mg-case[data-id=hare] .buy').hidden));
  /* poke an owned creature */
  await p.tap('.mg-case[data-id=hare] canvas');
  console.log('toast text(s):', await p.evaluate(() => [...document.querySelectorAll('.toast-msg')].map(e => e.textContent)));
  /* not enough sparks: deny */
  await p.evaluate(() => { IDOL.S.res.sparks = IDOL.BN.from(0); }); await p.waitForTimeout(400);
  await p.locator('.mg-case[data-id=whale] .buy').scrollIntoViewIfNeeded();
  await p.tap('.mg-case[data-id=whale] .buy'); await p.waitForTimeout(300);
  console.log('whale owned after poor tap:', await p.evaluate(() => !!IDOL.S.creatures.whale));
  /* start a dream */
  await p.evaluate(() => { const b = document.querySelector('.mg-dream.is-open .mg-start'); b.scrollIntoView({ block: 'center' }); });
  await p.waitForTimeout(300);
  await p.tap('.mg-dream.is-open .mg-start'); await p.waitForTimeout(500);
  await p.getByRole('button', { name: 'Enter the Dream' }).tap(); await p.waitForTimeout(800);
  console.log('dream active:', await p.evaluate(() => IDOL.S.dreams.active), 'card state:', await p.evaluate(() => document.querySelector('.mg-dream.is-active .mg-dname') && document.querySelector('.mg-dream.is-active .mg-dname').textContent));
  /* leave it */
  await p.evaluate(() => { document.querySelector('.mg-dream.is-active .mg-leave').scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(300);
  await p.tap('.mg-dream.is-active .mg-leave'); await p.waitForTimeout(500);
  await p.locator('.modal .btn.danger').tap(); await p.waitForTimeout(800);
  console.log('after leave active:', await p.evaluate(() => IDOL.S.dreams.active));
  await p.close();
  /* awaken */
  p = await page('ready');
  await p.tap('.mg-awaken-btn'); await p.waitForTimeout(500);
  await p.locator('.modal .btn.danger').tap(); await p.waitForTimeout(900);
  console.log('awakens:', await p.evaluate(() => IDOL.S.counts.awakens), 'sparks:', await p.evaluate(() => IDOL.S.res.sparks.toString()), 'dreams visible:', await p.evaluate(() => !document.querySelector('.mg-dlist').hidden));
  await p.close();
  /* blocked awaken toast */
  p = await page('late');
  await p.evaluate(() => document.querySelector('.mg-awaken-btn').click()); await p.waitForTimeout(300);
  console.log('deny toast:', await p.evaluate(() => [...document.querySelectorAll('.toast-msg')].map(e => e.textContent)));
  await p.close();
  console.log(errs.length ? errs.join('\n') : 'no console errors');
  await b.close();
})();
