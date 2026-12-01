/* Awaken layer: Awaken, creatures, Dreams start/leave/complete, Lucid, teasers. Saves 'lucid'. */
const { loadPW, open, shot, panelShot } = require('./integ-lib');
(async () => {
  const { chromium } = loadPW();
  const b = await chromium.launch();
  const O = await open(b, { wait: 700, state: 'parts' });
  const { p, errs, reqs, tap, tab, confirm, ev, visible } = O;
  const give = (r, n) => ev(([r, n]) => IDOL.sim.addRes(IDOL.S, r, IDOL.BN.from(n)), [r, n]);
  await give('ticks', '1e309');
  await p.waitForTimeout(500);
  console.log('menagerie unlocked', await ev(() => IDOL.ui.tabState('menagerie')), 'canAwaken', await ev(() => IDOL.layers.canAwaken(IDOL.S)));
  await tab('Menagerie');
  await p.waitForTimeout(600);
  await shot(p, '50-menagerie-first');
  await panelShot(p, '50b-menagerie-full');
  await tap('.mg-awaken-btn'); await p.waitForTimeout(400);
  await shot(p, '51-awaken-confirm');
  await confirm(); await p.waitForTimeout(2500);
  await shot(p, '52-after-awaken');
  console.log('awakens', await ev(() => IDOL.S.counts.awakens + ' sparks ' + IDOL.fmt(IDOL.S.res.sparks) + ' built ' + IDOL.S.built + ' tab ' + IDOL.ui.tab));
  await give('sparks', 1000);
  await tab('Menagerie'); await p.waitForTimeout(400);
  const ids = await ev(() => IDOL.BAL.CREATURES.map(c => c.id));
  for (const id of ids) {
    const bb = await p.$('.mg-case[data-id="' + id + '"] .buy');
    if (bb) await tap(bb); else console.log('  no buy for', id);
    await p.waitForTimeout(250);
  }
  console.log('creatures', await ev(() => JSON.stringify(IDOL.S.creatures)));
  await p.waitForTimeout(800);
  await panelShot(p, '53-creatures-owned');
  // poke a creature
  const cv = await p.$('.mg-case[data-id="owl"] canvas');
  if (cv) { await cv.click(); }
  // Dreams
  const dreams = await ev(() => IDOL.BAL.DREAMS.map(d => d.id));
  for (let i = 0; i < dreams.length; i++) {
    const start = await p.$('[data-id="' + dreams[i] + '"] .mg-start');
    if (!start) { console.log('  no start for', dreams[i]); continue; }
    await tap(start); await p.waitForTimeout(300); await confirm(); await p.waitForTimeout(500);
    const act = await ev(() => IDOL.S.dreams.active);
    if (i === 0) {
      await shot(p, '54-dream-active');
      const lv = await p.$('[data-id="' + dreams[i] + '"] .mg-leave');
      if (lv) { await tap(lv); await p.waitForTimeout(300); await confirm(); await p.waitForTimeout(400); }
      console.log('  left dream ->', await ev(() => IDOL.S.dreams.active));
      await tap('[data-id="' + dreams[i] + '"] .mg-start'); await p.waitForTimeout(300); await confirm(); await p.waitForTimeout(400);
    }
    await give('ticks', '1e309'); await p.waitForTimeout(700);
    console.log('  dream', dreams[i], 'started', act, 'done', await ev(id => !!IDOL.S.dreams.done[id], dreams[i]));
  }
  console.log('lucid', await ev(() => IDOL.S.lucid));
  await p.waitForTimeout(1500);
  await shot(p, '55-lucid');
  await panelShot(p, '56-menagerie-lucid');
  const locks = await p.$$('.mg-lock');
  for (const l of locks) await tap(l);
  await O.saveState('lucid');
  console.log('ERRS', errs, 'REQS', reqs);
  await b.close();
})();
