const { loadPW, open, shot } = require('./integ-lib');
(async () => {
  const { chromium } = loadPW();
  const b = await chromium.launch();
  const { p, errs, reqs } = await open(b, { wait: 800 });
  const cdp = await p.context().newCDPSession(p);
  const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const st = () => p.evaluate(() => ({ t: IDOL.fmt(IDOL.S.res.ticks), pawl: IDOL.S.pawl, mom: IDOL.S.crank.momentum.toFixed(2), hud: document.getElementById('ticks').textContent, rate: document.getElementById('rate').textContent }));
  await touch('touchStart', 195, 270);
  for (let i = 0; i < 12; i++) {
    await p.waitForTimeout(2000);
    await touch('touchMove', 195, 271);
    const s = await st(); console.log(i * 2 + 2, JSON.stringify(s));
    if (i === 2) await shot(p, '02-cranking');
    if (await p.evaluate(() => IDOL.can(IDOL.S, { k: 'pawl' }))) break;
  }
  await touch('touchEnd');
  await p.waitForTimeout(300);
  await shot(p, '03-pawl-affordable');
  // tap the pawl buy button
  const btn = await p.$('.mech-pawl .buy, [data-panel=mech] .buy');
  const bb = await btn.boundingBox(); console.log('pawl btn', bb);
  await touch('touchStart', bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(60); await touch('touchEnd');
  await p.waitForTimeout(1200);
  console.log('after', JSON.stringify(await st()));
  await shot(p, '04-after-pawl');
  await p.waitForTimeout(4000);
  await shot(p, '05-after-pawl-4s');
  console.log('ERRS', errs, 'REQS', reqs);
  await b.close();
})();
