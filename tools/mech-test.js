const { chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const url = h => 'file://' + path.join(__dirname, 'mech-harness.html') + '#' + h;
  const errs = [];
  async function page(scen, w = 390, h = 844) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(scen + ' console: ' + m.text()); });
    p.on('pageerror', e => errs.push(scen + ' pageerror: ' + e.message));
    await p.goto(url(scen)); await p.waitForTimeout(700);
    return p;
  }
  const out = [];
  // 1. pawl purchase
  let p = await page('prepawlready');
  out.push('pawl card visible: ' + await p.evaluate(() => !document.querySelector('.mech-pawl').hidden));
  await p.tap('.mech-pawl .buy'); await p.waitForTimeout(900);
  out.push('after buy: pawl=' + await p.evaluate(() => IDOL.S.pawl) + ' pawlHidden=' + await p.evaluate(() => document.querySelector('.mech-pawl').hidden) + ' mainHidden=' + await p.evaluate(() => document.querySelector('.mech-main').hidden) + ' rows=' + await p.evaluate(() => document.querySelectorAll('.mech-row:not([hidden])').length));
  await p.screenshot({ path: path.join(__dirname, 'shots', 'mech-after-pawl.png') });
  // reset state back (import-like): swap I.S for a fresh one
  await p.evaluate(() => { const s = IDOL.newState(Date.now()); s.res.ticks = IDOL.BN.from(2); IDOL.S = s; IDOL.dirty(s); });
  await p.waitForTimeout(400);
  out.push('after state swap: pawlHidden=' + await p.evaluate(() => document.querySelector('.mech-pawl').hidden) + ' mainHidden=' + await p.evaluate(() => document.querySelector('.mech-main').hidden));
  await p.close();
  // 2. buy + mode toggle
  p = await page('early');
  const before = await p.evaluate(() => IDOL.S.trains.main[0].lvl);
  await p.tap('.mech-row[data-i="0"] .buy'); await p.waitForTimeout(200);
  out.push('heart lvl ' + before + ' -> ' + await p.evaluate(() => IDOL.S.trains.main[0].lvl));
  await p.tap('.mech-head .seg button:nth-child(2)'); await p.waitForTimeout(400);
  out.push('buyMode=' + await p.evaluate(() => IDOL.S.buyMode) + ' title=' + await p.evaluate(() => document.querySelector('.mech-row[data-i="1"] .buy-title').textContent));
  await p.tap('.mech-head .seg button:nth-child(3)'); await p.waitForTimeout(400);
  out.push('buyMode=' + await p.evaluate(() => IDOL.S.buyMode) + ' title=' + await p.evaluate(() => document.querySelector('.mech-row[data-i="1"] .buy-title').textContent));
  // unlock animation: raise gear 2 to level 10 -> row 3 appears
  const rowsBefore = await p.evaluate(() => document.querySelectorAll('.mech-row:not([hidden])').length);
  await p.evaluate(() => { IDOL.S.trains.main[2].lvl = 10; IDOL.dirty(IDOL.S); });
  await p.waitForTimeout(300);
  out.push('rows ' + rowsBefore + ' -> ' + await p.evaluate(() => document.querySelectorAll('.mech-row:not([hidden])').length) + ' classes: ' + await p.evaluate(() => [...document.querySelectorAll('.mech-row')].map(r => r.getAttribute('data-st') + ':' + r.className.replace('mech-row','').trim()).join(' | ')));
  await p.waitForTimeout(1200);
  out.push('after anim classes: ' + await p.evaluate(() => [...document.querySelectorAll('.mech-row')].map(r => r.className.replace('mech-row','').trim()).join(' | ')));
  // tab switch away and back: no replays
  await p.evaluate(() => IDOL.ui.go('more')); await p.waitForTimeout(200);
  await p.evaluate(() => { IDOL.S.trains.main[3].lvl = 5; IDOL.dirty(IDOL.S); });
  await p.waitForTimeout(300);
  await p.evaluate(() => IDOL.ui.go('mech')); await p.waitForTimeout(150);
  out.push('after return classes: ' + await p.evaluate(() => [...document.querySelectorAll('.mech-row')].map(r => r.className.replace('mech-row','').trim()).join(' | ')));
  await p.close();
  // 3. temper click
  p = await page('late');
  const t0 = await p.evaluate(() => IDOL.S.trains.main[3].temper + '/' + IDOL.S.trains.main[3].lvl);
  await p.tap('.mech-row[data-i="3"] .mech-temper'); await p.waitForTimeout(250);
  out.push('temper ' + t0 + ' -> ' + await p.evaluate(() => IDOL.S.trains.main[3].temper + '/' + IDOL.S.trains.main[3].lvl) + ' row flash=' + await p.evaluate(() => document.querySelector('.mech-row[data-i="3"]').classList.contains('mech-flash')) + ' tag=' + await p.evaluate(() => document.querySelector('.mech-row[data-i="3"] .mech-tag').className + ' ' + document.querySelector('.mech-row[data-i="3"] .mech-tag').textContent));
  await p.screenshot({ path: path.join(__dirname, 'shots', 'mech-temper-flash.png') });
  await p.close();
  // 4. challenge appears / clears mid-session
  p = await page('early');
  await p.evaluate(() => { IDOL.S.journeys.active = 'j3'; IDOL.S.trains.main[3].lvl = 12; IDOL.dirty(IDOL.S); });
  await p.waitForTimeout(400);
  out.push('sealed rows: ' + await p.evaluate(() => [...document.querySelectorAll('.mech-row')].map(r => r.getAttribute('data-st')).join(',')));
  await p.evaluate(() => { IDOL.S.journeys.active = null; IDOL.dirty(IDOL.S); });
  await p.waitForTimeout(400);
  out.push('cleared rows: ' + await p.evaluate(() => [...document.querySelectorAll('.mech-row')].map(r => r.getAttribute('data-st')).join(',')));
  await p.close();
  console.log(out.join('\n'));
  console.log(errs.length ? errs.join('\n') : 'no console errors');
  await b.close();
})();
