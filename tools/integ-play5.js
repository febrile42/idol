/* Part screens: trains, Chambers, Steam warp, Journeys start/leave/complete, Vertebrae, Mind tree. Saves 'parts'. */
const { loadPW, open, shot, panelShot } = require('./integ-lib');
(async () => {
  const { chromium } = loadPW();
  const b = await chromium.launch();
  const O = await open(b, { wait: 700, state: 'built' });
  const { p, errs, reqs, tap, tab, confirm, ev, visible } = O;
  const give = (r, n) => ev(([r, n]) => IDOL.sim.addRes(IDOL.S, r, IDOL.BN.from(n)), [r, n]);
  await give('blueprints', '1e12'); await give('pulse', '1e9'); await give('thought', '1e25'); await give('miles', '1e30');
  await give('steam', 500);
  await tab('Automaton');
  const parts = ['heart', 'lungs', 'larm', 'rarm', 'legs', 'spine', 'head'];
  for (const id of parts) {
    const back = await visible('.am-back'); if (back) { await tap(back); await p.waitForTimeout(250); }
    await tap('.am-chip[data-part="' + id + '"]');
    await p.waitForTimeout(600);
    console.log('open', id, await ev(() => IDOL.view.train + ' ' + (document.querySelector('.am-pv') ? 'pv' : '')));
    await shot(p, '40-part-' + id);
    // train buy buttons
    const bt0 = await ev(id => (IDOL.S.trains[id] || []).map(g => g.lvl).join(','), id);
    const buys = await p.$$('[data-panel=automaton] .buy');
    let nb = 0; for (const x of buys) { if (await x.isVisible() && nb < 3) { await tap(x); nb++; } }
    const bt1 = await ev(id => (IDOL.S.trains[id] || []).map(g => g.lvl).join(','), id);
    console.log('  train', bt0, '->', bt1, 'buttons', buys.length);
    if (id === 'heart') {
      const c0 = await ev(() => IDOL.S.chambers.join(','));
      for (const c of await p.$$('.am-ch')) await tap(c);
      console.log('  chambers', c0, '->', await ev(() => IDOL.S.chambers.join(',')));
    }
    if (id === 'lungs') {
      await tap('.am-bt');
      console.log('  warp on', await ev(() => JSON.stringify(IDOL.S.warp)));
      await p.fill('.am-wv-slider', '6').catch(e => console.log('  slider fill failed', e.message.split('\n')[0]));
      await p.waitForTimeout(200);
      console.log('  warp after slider', await ev(() => JSON.stringify(IDOL.S.warp)));
      await shot(p, '41-warp-on');
      await tap('.hud-warp');
      console.log('  warp chip off', await ev(() => JSON.stringify(IDOL.S.warp)));
    }
    if (id === 'rarm') {
      const go = await visible('.am-rr-go, .am-rv-link');
      if (go) { await tap(go); await p.waitForTimeout(800); console.log('  reach link -> tab', await ev(() => IDOL.ui.tab)); await shot(p, '42-reach-link'); await tab('Automaton'); await p.waitForTimeout(300); }
      else console.log('  no reach link visible');
    }
    if (id === 'legs') {
      await panelShot(p, '43-legs-full');
      await tap('.pp-start'); await p.waitForTimeout(300); await confirm(); await p.waitForTimeout(600);
      console.log('  journey active', await ev(() => IDOL.S.journeys.active));
      await shot(p, '44-journey-active');
      await tap('.pp-leave'); await p.waitForTimeout(300); await confirm(); await p.waitForTimeout(600);
      console.log('  after leave', await ev(() => IDOL.S.journeys.active));
      await tap('.pp-start'); await p.waitForTimeout(300); await confirm(); await p.waitForTimeout(400);
      await give('ticks', '1e50'); await p.waitForTimeout(800);
      console.log('  after goal', await ev(() => JSON.stringify(IDOL.S.journeys)));
      await shot(p, '45-journey-done');
      // challenge banner leave button in HUD
      await tap('.pp-start'); await p.waitForTimeout(300); await confirm(); await p.waitForTimeout(400);
      await shot(p, '45b-banner');
      await tap('.chal-leave'); await p.waitForTimeout(300); await confirm(); await p.waitForTimeout(400);
      console.log('  banner leave', await ev(() => IDOL.S.journeys.active));
    }
    if (id === 'spine') await panelShot(p, '46-spine-full');
    if (id === 'head') {
      await panelShot(p, '47-head-full');
      const nodes = await ev(() => IDOL.BAL.MIND.map(m => m.id));
      for (let k = 0; k < nodes.length; k++) {
        const nd = (await p.$$('.pp-nd'))[k];
        await tap(nd); await p.waitForTimeout(300);
        if (k === 0) await shot(p, '48-mind-sheet');
        const buy = await visible('.pp-sh-buy');
        if (buy) await tap(buy);
        await p.waitForTimeout(150);
        const x = await visible('.modal-x'); if (x) await tap(x);
        await p.waitForTimeout(250);
      }
      console.log('  mind', await ev(() => JSON.stringify(IDOL.S.mind)));
      await panelShot(p, '49-head-owned');
    }
  }
  await O.saveState('parts');
  console.log('ERRS', errs, 'REQS', reqs);
  await b.close();
})();
