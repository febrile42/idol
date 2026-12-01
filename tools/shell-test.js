const { chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', e => errs.push('pageerror ' + e.message));
  await p.goto('file://' + path.join(__dirname, 'shell-harness.html') + '#mid');
  await p.waitForTimeout(600);
  const gl = () => p.evaluate(() => IDOL.S.globals.bell);
  const ev = [];
  await p.evaluate(() => { window.__ev = []; IDOL.on('ui', e => __ev.push(e.type)); IDOL.on('dev', () => __ev.push('dev')); IDOL.on('buy', e => __ev.push('buy')); });
  // scroll buttons into view then tap Bell Cam
  const bell = p.locator('.buy', { hasText: 'Bell Cam' });
  await bell.scrollIntoViewIfNeeded();
  await bell.tap();
  await p.waitForTimeout(100);
  console.log('after tap bell level', await gl());
  // hold with mouse-like pointer events: use CDP touch? use dispatch via mouse
  const box = await bell.boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  await p.waitForTimeout(1250);
  await p.mouse.up();
  console.log('after 1.25s hold bell level', await gl());
  // locked/deny
  const esc = p.locator('.buy', { hasText: 'Great Wheel' });
  await esc.scrollIntoViewIfNeeded();
  await esc.click({ force: true });
  console.log('events', JSON.stringify(await p.evaluate(() => __ev.slice(0, 40))));
  // hold stage
  await p.keyboard.down('Space');
  await p.waitForTimeout(100);
  console.log('crank held (space)', await p.evaluate(() => IDOL.S.crank.held));
  await p.keyboard.up('Space');
  console.log('crank released', await p.evaluate(() => IDOL.S.crank.held));
  // tab key
  await p.keyboard.press('2'); await p.waitForTimeout(300);
  console.log('tab after 2:', await p.evaluate(() => IDOL.ui.tab));
  await p.keyboard.press('1'); await p.waitForTimeout(300);
  // modal + escape
  await p.evaluate(() => { window.__r = null; IDOL.ui.confirm('X?', 'y', 'ok').then(v => window.__r = v); });
  await p.waitForTimeout(400);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  console.log('confirm result after Escape', await p.evaluate(() => window.__r), 'modals left', await p.locator('.modal-ov').count());
  // wordmark x7
  for (let i = 0; i < 7; i++) await p.locator('#wordmark').tap();
  console.log('dev emitted', await p.evaluate(() => __ev.includes('dev')));
  // stage hold via pointer
  const st = await p.locator('#stage').boundingBox();
  await p.mouse.move(st.x + 100, st.y + 100); await p.mouse.down(); await p.waitForTimeout(100);
  console.log('stage hold', await p.evaluate(() => IDOL.S.crank.held)); await p.mouse.up(); await p.waitForTimeout(100);
  console.log('stage release', await p.evaluate(() => IDOL.S.crank.held));
  // lastTap
  console.log('lastTap', JSON.stringify(await p.evaluate(() => IDOL.ui.lastTap)));
  // run for a while and check scroll state / errors
  await p.waitForTimeout(1500);
  console.log('played ticks', await p.evaluate(() => IDOL.fmt(IDOL.S.res.ticks)), 'graph pts', await p.evaluate(() => IDOL.S.stats.graph.length));
  console.log(errs.length ? errs.join('\n') : 'no errors');
  await b.close();
})();
