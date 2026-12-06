/* Remaining UI actions: Temper by tap, a second body-train gear, auto-Rewind/Overhaul controls firing,
   Workbench game-speed buttons (main-loop catch-up at 100x / 1000x), modal sheets. */
const fs = require('fs'), path = require('path');
const { loadPW, open, shot } = require('./integ-lib');
(async () => {
  const { chromium } = loadPW();
  const b = await chromium.launch();
  const O = await open(b, { wait: 800, state: 'parts' });
  const { p, errs, reqs, tap, tab, confirm, ev, visible } = O;
  const elShot = async (sel, name) => { const e = await visible(sel); if (e) await e.screenshot({ path: path.join(__dirname, 'shots', 'integ-' + name + '.png') }); else console.log('  no', sel); };
  // Temper by tap: turn off auto temper (Reach is low) and push the Heart Gear to its cap
  await ev(() => { const S = IDOL.S; S.auto.temper.on = false; S.auto.gears.on = false; S.trains.main[0].temper = 0; S.trains.main[0].lvl = IDOL.sim.cap(S, 0); IDOL.dirty(S); });
  await tab('Mechanism'); await p.waitForTimeout(500);
  await ev(() => { document.querySelector('[data-panel=mech]').scrollTop = 0; });
  await p.waitForTimeout(200);
  const t0 = await ev(() => IDOL.S.trains.main[0].temper);
  await tap('.mech-temper'); await p.waitForTimeout(500);
  console.log('temper by tap', t0, '->', await ev(() => IDOL.S.trains.main[0].temper + ' lvl ' + IDOL.S.trains.main[0].lvl));
  await shot(p, '94-after-temper');
  // second body-train gear on the Heart train
  await ev(() => IDOL.sim.addRes(IDOL.S, 'blueprints', IDOL.BN.from('1e15')));
  await tab('Automaton'); await p.waitForTimeout(300);
  await ev(() => IDOL.ui.go('automaton', 'heart')); await p.waitForTimeout(400);
  await tap('.am-train-head .seg button:nth-child(3)');
  for (let k = 0; k < 4; k++) { for (const x of await p.$$('[data-panel=automaton] .am-train .buy')) { if (await x.isVisible() && /is-afford/.test(await x.getAttribute('class'))) { await tap(x); break; } } }
  console.log('heart train', await ev(() => IDOL.S.trains.heart.map(g => g.lvl).join(',')));
  await p.waitForTimeout(400);
  await shot(p, '95-heart-train-multi');
  // auto-Rewind controls: grant Reach for autoRewind
  await ev(() => { IDOL.sim.addRes(IDOL.S, 'reach', IDOL.BN.pow10(IDOL.BAL.REACH_AT[3] + 0.5)); IDOL.dirty(IDOL.S); });
  await p.waitForTimeout(400);
  await ev(() => IDOL.ui.go('workshop', 'automation')); await p.waitForTimeout(900);
  const row = '[data-auto="rewind"]';
  await tap(row + ' .ws-tog');
  await tap(row + ' .ws-seg button[data-m="time"]');
  await tap(row + ' .ws-step-b[data-d="-1"]');
  const chip = await visible(row + ' .ws-chip'); if (chip) await tap(chip);
  console.log('auto.rewind', await ev(() => JSON.stringify(IDOL.S.auto.rewind)), 'overhaul row visible', !!(await visible('[data-auto="overhaul"] .ws-tog')));
  await shot(p, '96-auto-rewind-ctl');
  const r0 = await ev(() => IDOL.S.counts.rewinds);
  await ev(() => { IDOL.S.auto.rewind.value = 1; IDOL.sim.addRes(IDOL.S, 'ticks', IDOL.BN.from('1e12')); });
  await p.waitForTimeout(3500);
  console.log('auto-rewinds fired', r0, '->', await ev(() => IDOL.S.counts.rewinds));
  await tap(row + ' .ws-tog');
  // Workbench speed buttons
  for (let i = 0; i < 7; i++) await tap('#wordmark', 20);
  await p.waitForTimeout(400);
  await elShot('.modal', '97-workbench-sheet');
  for (const lab of ['100x', '1000x']) {
    for (const e of await p.$$('.modal .seg button')) if ((await e.textContent()).trim() === lab) { await tap(e); break; }
    const before = await ev(() => IDOL.S.time.played);
    await p.waitForTimeout(2000);
    console.log('speed', lab, 'dev.speed', await ev(() => IDOL.S.dev.speed), 'played +', (await ev(() => IDOL.S.time.played) - before).toFixed(0), 's in 2 s');
  }
  for (const e of await p.$$('.modal .seg button')) if ((await e.textContent()).trim() === '1x') { await tap(e); break; }
  const x = await visible('.modal-x'); if (x) await tap(x);
  await p.waitForTimeout(300);
  // confirm sheets
  await ev(() => { IDOL.S.counts.rewinds = 0; IDOL.sim.addRes(IDOL.S, 'ticks', IDOL.BN.from('1e20')); });
  await tab('Workshop'); await p.waitForTimeout(300);
  await tap('.ws-rewind'); await p.waitForTimeout(400); await elShot('.modal', '98-sheet-rewind'); await tap('.modal .btn.ghost'); await p.waitForTimeout(300);
  await tab('Automaton'); await ev(() => IDOL.ui.go('automaton', 'hub')); await p.waitForTimeout(300);
  await ev(() => { IDOL.S.seen['am:ohc'] = 0; });
  await tap('.am-oh-btn'); await p.waitForTimeout(400); await elShot('.modal', '98-sheet-overhaul'); await tap('.modal .btn.ghost'); await p.waitForTimeout(300);
  console.log('ERRS', errs, 'REQS', reqs);
  await b.close();
})();
