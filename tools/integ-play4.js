/* Overhaul layer: Overhaul through the UI, build all 7 parts with their cinematics. Saves state 'built'. */
const { loadPW, open, shot, panelShot } = require('./integ-lib');
(async () => {
  const { chromium } = loadPW();
  const b = await chromium.launch();
  const O = await open(b, { wait: 700, state: 'rewind' });
  const { p, errs, reqs, tap, tab, confirm, ev, visible } = O;
  await ev(() => IDOL.sim.addRes(IDOL.S, 'ticks', IDOL.BN.from('1e45')));
  await p.waitForTimeout(500);
  console.log('automaton unlocked', await ev(() => IDOL.ui.tabState('automaton')));
  await tab('Automaton');
  await p.waitForTimeout(500);
  await shot(p, '30-automaton-first');
  await panelShot(p, '30b-automaton-full');
  await tap('.am-oh-btn');
  await p.waitForTimeout(400);
  await shot(p, '31-overhaul-confirm');
  await confirm();
  await p.waitForTimeout(800);
  console.log('overhauls', await ev(() => IDOL.S.counts.overhauls + ' bp ' + IDOL.fmt(IDOL.S.res.blueprints) + ' tab ' + IDOL.ui.tab));
  await shot(p, '32-after-overhaul');
  const parts = await ev(() => IDOL.BAL.PARTS.map(x => x.id));
  for (let i = 0; i < parts.length; i++) {
    await ev(i => IDOL.sim.addRes(IDOL.S, 'blueprints', IDOL.body.partCost(i).mul(1.5)), i);
    await p.waitForTimeout(300);
    await tab('Automaton');
    // back to the hub if in a part screen
    const back = await visible('.am-back');
    if (back) await tap(back);
    await p.waitForTimeout(200);
    const ok = await tap('.am-chip.is-next');
    await p.waitForTimeout(1500);
    if (i === 0 || i === 6) await shot(p, '33-cine-' + parts[i] + '-a');
    const cine1 = await ev(() => IDOL.fx.cinematicActive && IDOL.fx.cinematicActive());
    await p.waitForTimeout(2500);
    if (i === 0 || i === 6) await shot(p, '33-cine-' + parts[i] + '-b');
    // wait until finished (max 8 s)
    for (let k = 0; k < 16; k++) { if (!(await ev(() => IDOL.fx.cinematicActive && IDOL.fx.cinematicActive()))) break; await p.waitForTimeout(500); }
    const cine2 = await ev(() => IDOL.fx.cinematicActive && IDOL.fx.cinematicActive());
    console.log('build', parts[i], 'tapped', ok, 'built', await ev(() => IDOL.S.built), 'cine during', cine1, 'after', cine2, 'view', await ev(() => IDOL.view.train + ' tab ' + IDOL.ui.tab));
    await p.waitForTimeout(300);
    await shot(p, '34-built-' + parts[i]);
  }
  await O.saveState('built');
  console.log('ERRS', errs, 'REQS', reqs);
  await b.close();
})();
