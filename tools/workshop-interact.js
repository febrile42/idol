const { chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const errs = [];
  async function open(scen, w = 390, h = 844) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(scen + ' console: ' + m.text()); });
    p.on('pageerror', e => errs.push(scen + ' pageerror: ' + e.message));
    await p.goto('file://' + path.join(__dirname, 'workshop-harness.html') + '#' + scen);
    await p.waitForTimeout(600);
    await p.addStyleTag({ content: '#toasts{display:none!important}' });
    await p.evaluate(() => IDOL.ui.go('workshop'));
    await p.waitForTimeout(500);
    return p;
  }
  // 1. first rewind with confirm
  let p = await open('ready');
  await p.evaluate(() => { document.querySelector('.panel[data-panel=workshop]').scrollTop = 150; });
  await p.waitForTimeout(200);
  await p.tap('.ws-rewind');
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(__dirname, 'shots/workshop-confirm.png') });
  console.log('before', await p.evaluate(() => [IDOL.S.counts.rewinds, IDOL.S.res.cogs.toJSON()]));
  await p.click('.modal-btns .btn.danger');
  await p.waitForTimeout(600);
  console.log('after', await p.evaluate(() => [IDOL.S.counts.rewinds, IDOL.S.res.cogs.toJSON(), IDOL.S.time.rewind]));
  await p.screenshot({ path: path.join(__dirname, 'shots/workshop-after-rewind.png') });
  // buy with cogs: mainspring hold
  await p.evaluate(() => { IDOL.sim.addRes(IDOL.S, 'cogs', IDOL.BN.from(5000)); });
  await p.evaluate(() => { document.querySelector('.panel[data-panel=workshop]').scrollTop = 520; });
  await p.waitForTimeout(400);
  const box = await p.evaluate(() => { const r = document.querySelector('.ws-item').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  console.log('lvl before', await p.evaluate(() => IDOL.S.workshop.mainspring || 0));
  await p.tap('.ws-item');
  await p.waitForTimeout(150);
  console.log('lvl after tap', await p.evaluate(() => IDOL.S.workshop.mainspring || 0));
  // hold via CDP touch
  const box2 = await p.evaluate(() => { const r = document.querySelector('.ws-item').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  box[0] = box2[0]; box[1] = box2[1];
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box[0], y: box[1] }] });
  await p.waitForTimeout(1200);
  console.log('mid-hold lvl', await p.evaluate(() => IDOL.S.workshop.mainspring || 0));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(200);
  console.log('lvl after hold', await p.evaluate(() => IDOL.S.workshop.mainspring || 0), await p.evaluate(() => IDOL.S.res.cogs.toJSON()));
  // rewind again 2 more times without confirm after 3
  await p.close();
  // 2. mid: automation controls
  p = await open('mid');
  await p.evaluate(() => { const e = document.querySelector('.panel[data-panel=workshop]'); e.scrollTop = e.scrollHeight; });
  await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(__dirname, 'shots/workshop-mid-end.png') });
  await p.tap('.ws-arow[data-auto=rewind] .ws-step-b[data-d="1"]');
  await p.tap('.ws-arow[data-auto=rewind] .ws-seg button[data-m="time"]');
  await p.waitForTimeout(300);
  console.log('auto rewind', await p.evaluate(() => JSON.stringify(IDOL.S.auto.rewind)));
  await p.tap('.ws-arow[data-auto=rewind] .ws-chips button:nth-child(3)');
  await p.tap('.ws-arow[data-auto=rewind] .ws-tog');
  await p.waitForTimeout(300);
  console.log('auto rewind', await p.evaluate(() => JSON.stringify(IDOL.S.auto.rewind)));
  await p.tap('.ws-arow[data-auto=gears] .ws-tog');
  console.log('gears', await p.evaluate(() => JSON.stringify(IDOL.S.auto.gears)));
  await p.screenshot({ path: path.join(__dirname, 'shots/workshop-mid-end2.png') });
  await p.close();
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
