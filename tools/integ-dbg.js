/* Tap-target sizes for state-dependent HUD controls and modal sheets. */
const { loadPW, open } = require('./integ-lib');
(async () => {
  const { chromium } = loadPW();
  const b = await chromium.launch();
  const O = await open(b, { wait: 700, state: 'parts', vp: { width: 360, height: 640 } });
  const { p, errs, ev } = O;
  const measure = (sel) => ev(sel => Array.from(document.querySelectorAll(sel)).filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return (e.className || e.tagName) + ' "' + e.textContent.trim().slice(0, 16) + '" ' + Math.round(r.width) + 'x' + Math.round(r.height); }), sel);
  await ev(() => { IDOL.sim.addRes(IDOL.S, 'steam', IDOL.BN.from(500)); IDOL.act(IDOL.S, { k: 'warp', on: true }); IDOL.act(IDOL.S, { k: 'journey', id: 'j3' }); });
  await p.waitForTimeout(500);
  console.log('hud', await measure('.chal-leave, .hud-warp, #wordmark'));
  await ev(() => { IDOL.ui.confirm('T', 'x', 'OK'); });
  await p.waitForTimeout(400);
  console.log('confirm', await measure('.modal button'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await ev(() => IDOL.ui.go('automaton', 'head')); await p.waitForTimeout(400);
  const nd = (await p.$$('.pp-nd'))[0]; await nd.scrollIntoViewIfNeeded(); await nd.click(); await p.waitForTimeout(400);
  console.log('mind sheet', await measure('.modal button'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await ev(() => IDOL.emit('dev')); await p.waitForTimeout(400);
  console.log('workbench', (await measure('.modal button')).filter(s => !/ (4[4-9]|[5-9]\d|\d{3})x(4[4-9]|[5-9]\d|\d{3})$/.test(s)));
  console.log('ERRS', errs);
  await b.close();
})();
