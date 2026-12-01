const { loadPW, open, shot } = require('./integ-lib');
(async () => {
  const { chromium } = loadPW();
  const b = await chromium.launch();
  const { p, errs, reqs } = await open(b, { wait: 800 });
  const cdp = await p.context().newCDPSession(p);
  const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const tapEl = async (el, hold) => { await el.scrollIntoViewIfNeeded(); const bb = await el.boundingBox(); await touch('touchStart', bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(hold || 60); await touch('touchEnd'); await p.waitForTimeout(150); };
  const tap = async (sel, hold) => { let el = null; for (const e of await p.$$(sel)) { if (await e.isVisible()) { el = e; break; } } if (!el) { console.log('MISSING', sel); return false; } await tapEl(el, hold); return true; };
  const st = () => p.evaluate(() => { const S = IDOL.S; return { t: IDOL.fmt(S.res.ticks), lv: S.trains.main.map(g => g.lvl).join(','), gl: JSON.stringify(S.globals), ow: JSON.stringify(S.overwind) }; });
  const add = (n) => p.evaluate((n) => IDOL.sim.addRes(IDOL.S, 'ticks', IDOL.BN.from(n)), n);
  await add(15);
  await p.waitForTimeout(300);
  await tap('[data-panel=mech] .buy');
  await p.waitForTimeout(1500);
  for (let i = 0; i < 3; i++) { await add(10); await tap('[data-panel=mech] .buy'); }
  console.log('heart taps', JSON.stringify(await st()));
  await add(600);
  await tap('[data-panel=mech] .buy', 1500);
  console.log('hold', JSON.stringify(await st()));
  await shot(p, '06-gear2-unlock');
  await add(5e4);
  await p.waitForTimeout(400);
  await tap('.buymode button:nth-child(3)');
  const btns = await p.$$('[data-panel=mech] .buy');
  console.log('buy buttons', btns.length);
  for (const bt of btns) { if (await bt.isVisible()) await tapEl(bt); }
  console.log('after max', JSON.stringify(await st()));
  await p.evaluate(() => { document.querySelector('[data-panel=mech]').scrollTop = 99999; });
  await p.waitForTimeout(300);
  await shot(p, '07-mech-bottom');
  const names = { workshop: 'Workshop', automaton: 'Automaton', menagerie: 'Menagerie', more: 'More', mech: 'Mechanism' };
  for (const t of ['workshop', 'automaton', 'menagerie', 'more', 'mech']) {
    await tap('#tabbar .tab[aria-label="' + names[t] + '"]');
    await p.waitForTimeout(500);
    await shot(p, '08-tab-' + t);
  }
  await p.evaluate(() => { IDOL.S.overwind.charge = 1; });
  await p.waitForTimeout(300);
  await shot(p, '09-ow-ready');
  await touch('touchStart', 195, 400); await p.waitForTimeout(1000); await shot(p, '10-ow-holding'); await p.waitForTimeout(1300); await touch('touchEnd');
  console.log('ow', JSON.stringify(await st()));
  await p.waitForTimeout(500);
  await shot(p, '11-ow-active');
  await p.evaluate(() => { IDOL.S.golden.next = 0; });
  await p.waitForTimeout(1200);
  await shot(p, '12-golden');
  const g = await p.$('#golden-cog');
  console.log('golden el', !!g, g && await g.boundingBox());
  if (g) { const bb = await g.boundingBox(); await touch('touchStart', bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(50); await touch('touchEnd'); }
  await p.waitForTimeout(600);
  console.log('golden', await p.evaluate(() => JSON.stringify({ g: IDOL.S.golden, b: IDOL.S.buffs, c: IDOL.S.counts.golden })));
  await shot(p, '13-golden-tapped');
  console.log('ERRS', errs, 'REQS', reqs);
  await b.close();
})();
