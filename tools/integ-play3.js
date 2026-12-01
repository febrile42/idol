/* Rewind layer: rewinds, every Workshop upgrade, automation toggles. Saves state 'rewind'. */
const { loadPW, open, shot, panelShot } = require('./integ-lib');
(async () => {
  const { chromium } = loadPW();
  const b = await chromium.launch();
  const O = await open(b, { wait: 700 });
  const { p, errs, reqs, tap, tab, confirm, ev, visible } = O;
  await ev(() => { IDOL.sim.addRes(IDOL.S, 'ticks', IDOL.BN.from(15)); IDOL.act(IDOL.S, { k: 'pawl' }); });
  await ev(() => IDOL.sim.addRes(IDOL.S, 'ticks', IDOL.BN.from(5e10)));
  await p.waitForTimeout(400);
  await tab('Workshop');
  await panelShot(p, '20-workshop-first');
  for (let r = 0; r < 4; r++) {
    await ev(() => IDOL.sim.addRes(IDOL.S, 'ticks', IDOL.BN.from(1e13)));
    await p.waitForTimeout(200);
    await tap('.ws-rewind');
    await p.waitForTimeout(350);
    if (r === 0) await shot(p, '21-rewind-confirm');
    await confirm();
    await p.waitForTimeout(500);
    console.log('rewinds', await ev(() => IDOL.S.counts.rewinds + ' cogs ' + IDOL.fmt(IDOL.S.res.cogs)));
  }
  await shot(p, '22-after-rewinds');
  await ev(() => IDOL.sim.addRes(IDOL.S, 'cogs', IDOL.BN.from(1e6)));
  await p.waitForTimeout(300);
  const ids = await ev(() => IDOL.BAL.WORKSHOP.map(w => w.id));
  for (const id of ids) {
    const before = await ev(id => IDOL.S.workshop[id] || 0, id);
    await tap('.ws-item[data-id="' + id + '"]');
    const after = await ev(id => IDOL.S.workshop[id] || 0, id);
    if (after <= before) console.log('  WORKSHOP BUY FAILED', id);
  }
  console.log('workshop', await ev(() => JSON.stringify(IDOL.S.workshop)));
  await p.waitForTimeout(500);
  await panelShot(p, '23-workshop-all');
  // automation rows: toggle each toggle twice via tap
  const toggles = await p.$$('[data-panel=workshop] .toggle, [data-panel=workshop] [aria-pressed]');
  console.log('auto toggles', toggles.length);
  const autoBefore = await ev(() => JSON.stringify(IDOL.S.auto));
  for (const t of toggles) { if (await t.isVisible()) { await tap(t); } }
  const autoAfter = await ev(() => JSON.stringify(IDOL.S.auto));
  console.log('auto before', autoBefore, '\nauto after ', autoAfter);
  await panelShot(p, '24-workshop-auto');
  for (const t of toggles) { if (await t.isVisible()) { await tap(t); } }
  // keyboard 1-5, escape
  await p.keyboard.press('1'); await p.waitForTimeout(200);
  await p.keyboard.press('2'); await p.waitForTimeout(200);
  console.log('tab after keys', await ev(() => IDOL.ui.tab));
  await O.saveState('rewind');
  console.log('ERRS', errs, 'REQS', reqs);
  await b.close();
})();
