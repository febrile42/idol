/* Beetle auto-builds several parts in a row: cinematics must not stack or wedge the input. */
const { loadPW, open, shot } = require('./integ-lib');
(async () => {
  const { chromium } = loadPW();
  const b = await chromium.launch();
  const O = await open(b, { wait: 800, state: 'lucid' });
  const { p, errs, ev, tab } = O;
  console.log('start built', await ev(() => IDOL.S.built), 'beetle', await ev(() => !!IDOL.S.creatures.beetle));
  await ev(() => { Object.keys(IDOL.S.seen).forEach(k => { if (/^cine:/.test(k)) delete IDOL.S.seen[k]; }); IDOL.sim.addRes(IDOL.S, 'blueprints', IDOL.BN.from('1e12')); });
  const log = [];
  for (let i = 0; i < 70; i++) {
    await p.waitForTimeout(500);
    log.push(await ev(() => IDOL.S.built + (IDOL.fx.cinematicActive() ? 'C' : '-')));
    if (i === 6) await shot(p, '82-autobuild');
    if (i > 10 && (await ev(() => IDOL.S.built >= 7 && !IDOL.fx.cinematicActive()))) break;
  }
  console.log(log.join(' '));
  // input still works afterwards?
  await tab('More'); await p.waitForTimeout(300);
  console.log('tab after', await ev(() => IDOL.ui.tab), 'fx z', await ev(() => document.getElementById('fx').style.zIndex + ' pe ' + document.getElementById('fx').style.pointerEvents));
  console.log('ERRS', errs);
  await b.close();
})();
