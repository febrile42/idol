const { loadPW, open, shot } = require('./integ-lib');
(async () => {
  const { chromium } = loadPW();
  const b = await chromium.launch();
  const { p, errs, reqs } = await open(b, { wait: 1500 });
  await shot(p, '01-boot');
  console.log(JSON.stringify(await p.evaluate(() => ({ ticks: String(IDOL.S.res.ticks), keys: Object.keys(IDOL).join(','), panels: Object.keys(IDOL.ui.panels).join(','), pv: Object.keys(IDOL.ui.partViews).join(',') }))));
  console.log('ERRS', errs, 'REQS', reqs);
  await b.close();
})();
