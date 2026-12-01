/* First-minutes guidance: the hint line walks the player from the crank to the Second Wheel. */
const { loadPW, open, shot } = require('./integ-lib');
(async () => {
  const { chromium } = loadPW();
  const b = await chromium.launch();
  const O = await open(b, { wait: 700, vp: { width: 360, height: 640 } });
  const { p, errs, ev, touch, tap } = O;
  const hint = () => ev(() => document.getElementById('hint').textContent + ' [' + document.getElementById('hint').getAttribute('data-k') + ']');
  console.log('0', await hint());
  await touch('touchStart', 180, 250); await p.waitForTimeout(800);
  console.log('holding', await hint()); await shot(p, '90-hint-hold-360');
  await touch('touchEnd');
  await ev(() => IDOL.sim.addRes(IDOL.S, 'ticks', IDOL.BN.from(15))); await p.waitForTimeout(300);
  console.log('pawl ready', await hint());
  await tap('[data-panel=mech] .buy'); await p.waitForTimeout(500);
  console.log('after pawl', await hint()); await shot(p, '91-hint-afterpawl-360');
  await ev(() => IDOL.sim.addRes(IDOL.S, 'ticks', IDOL.BN.from(10))); await tap('[data-panel=mech] .buy'); await p.waitForTimeout(300);
  console.log('lvl2', await hint());
  await ev(() => { IDOL.sim.addRes(IDOL.S, 'ticks', IDOL.BN.from(500)); IDOL.act(IDOL.S, { k: 'gear', t: 'main', i: 0, n: 10 }); }); await p.waitForTimeout(300);
  console.log('lvl10', await hint(), await ev(() => IDOL.S.trains.main[0].lvl)); await shot(p, '92-hint-wheel-360');
  console.log('ERRS', errs);
  await b.close();
})();
