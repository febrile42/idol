// The system Back button / back swipe closes the top layer. node tools/check-back.js
const path = require('path'); const { chromium } = require('playwright');
(async () => {
  let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); const p = await c.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('file://' + path.resolve(__dirname, '..', 'dist', 'idol.html')); await p.waitForTimeout(600);
  await p.evaluate(() => { const I = IDOL, s = I.S; s.pawl = true; s.counts.rewinds = 5; s.counts.overhauls = 5; s.built = 5; ['heart', 'lungs', 'larm', 'rarm', 'legs'].forEach(t => { s.trains[t][0].lvl = 3; }); I.sim.addRes(s, 'ticks', I.BN.from('1e45')); I.sim.addRes(s, 'miles', I.BN.from(1e12)); I.dirty(s); });
  await p.waitForTimeout(500);
  const st = () => p.evaluate(() => ({ tab: IDOL.ui.tab, part: (IDOL.view && IDOL.view.train) || 'main', modals: document.querySelectorAll('.modal-ov:not(.out)').length, depth: IDOL.ui.navDepth() }));
  const back = async () => { await p.evaluate(() => history.back()); await p.waitForTimeout(350); };
  const tapTab = async (t) => { await p.evaluate((t) => IDOL.ui.go(t), t); await p.waitForTimeout(250); };
  const openPart = async (id) => { await p.evaluate((id) => IDOL.ui.automaton.open(id), id); await p.waitForTimeout(350); };
  let s;
  s = await st(); ok(s.tab === 'mech' && s.depth === 0, 'starts on the Mechanism with nothing to go back to');
  await tapTab('automaton'); await openPart('lungs'); s = await st();
  ok(s.tab === 'automaton' && s.part === 'lungs' && s.depth === 2, 'Automaton -> Lungs opens two layers (' + JSON.stringify(s) + ')');
  await back(); s = await st(); ok(s.tab === 'automaton' && s.part === 'main' && s.depth === 1, 'Back from the Lungs goes up to the Automaton hub');
  await back(); s = await st(); ok(s.tab === 'mech' && s.depth === 0, 'Back from the Automaton hub goes to the Mechanism');
  // a sheet on top of a part screen
  await tapTab('automaton'); await openPart('legs');
  await p.evaluate(() => IDOL.ui.modal({ title: 'Test sheet', html: '<p>x</p>', buttons: [{ label: 'OK' }] })); await p.waitForTimeout(300);
  s = await st(); ok(s.modals === 1 && s.depth === 3, 'a sheet over the Legs screen is a third layer');
  await back(); s = await st(); ok(s.modals === 0 && s.part === 'legs' && s.depth === 2, 'Back closes the sheet and stays on the Legs');
  // closing things from inside the app keeps the stacks in step
  await p.evaluate(() => { const h = IDOL.ui.modal({ title: 'Second', html: '<p>y</p>' }); setTimeout(() => h.close(), 50); }); await p.waitForTimeout(500);
  s = await st(); ok(s.modals === 0 && s.depth === 2, 'a sheet closed by its own button gives its entry back (' + s.depth + ')');
  await p.evaluate(() => document.querySelector('.am-back').click()); await p.waitForTimeout(400);
  s = await st(); ok(s.part === 'main' && s.tab === 'automaton' && s.depth === 1, 'the on-screen back arrow leaves one layer (' + JSON.stringify(s) + ')');
  await back(); s = await st(); ok(s.tab === 'mech' && s.depth === 0, 'then Back goes to the Mechanism');
  // leaving a tab with a part screen open
  await tapTab('automaton'); await openPart('heart'); await tapTab('workshop'); s = await st();
  ok(s.tab === 'workshop' && s.depth === 1, 'switching tab with a part open leaves a single layer (' + s.depth + ')');
  await back(); s = await st(); ok(s.tab === 'mech' && s.depth === 0, 'one Back from the Workshop reaches the Mechanism');
  await tapTab('automaton'); s = await st(); ok(s.part === 'heart' && s.depth === 2, 'returning to the Automaton shows the Heart again, two layers deep');
  await back(); await back(); s = await st(); ok(s.tab === 'mech' && s.depth === 0, 'two Backs unwind it');
  // tab hopping never piles up entries
  await tapTab('workshop'); await tapTab('more'); await tapTab('automaton'); await tapTab('workshop'); s = await st();
  ok(s.depth === 1, 'hopping between tabs keeps one layer');
  await tapTab('mech'); await p.waitForTimeout(300); s = await st(); ok(s.depth === 0, 'tapping Mechanism clears it');
  // the dev panel and a real game sheet
  await p.evaluate(() => IDOL.emit('dev')); await p.waitForTimeout(400); s = await st(); ok(s.modals === 1, 'the Workbench sheet opens');
  await back(); s = await st(); ok(s.modals === 0 && s.tab === 'mech' && s.depth === 0, 'Back closes it');
  // rapid presses
  await tapTab('automaton'); await openPart('lungs'); await p.evaluate(() => { history.back(); history.back(); }); await p.waitForTimeout(600); s = await st();
  ok(s.tab === 'mech' && s.part === 'main' && s.depth === 0, 'two quick Backs unwind both layers (' + JSON.stringify(s) + ')');
  // the Guide: a topic is a sheet, so Back closes it first and then leaves the tab
  const sheet = () => p.evaluate(() => !!document.querySelector('.modal-ov:not(.out) .gd-modal'));
  await tapTab('more'); await p.evaluate(() => IDOL.ui.go('more', 'guide')); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('.gd-row[data-topic="gains"]').click()); await p.waitForTimeout(400);
  s = await st(); ok(s.tab === 'more' && s.depth === 2 && await sheet(), 'Guide: a topic opened from the list is a second layer (' + JSON.stringify(s) + ')');
  await back(); s = await st(); ok(s.tab === 'more' && s.depth === 1 && !(await sheet()), 'Guide: Back closes the topic and stays on the Guide');
  await back(); s = await st(); ok(s.tab === 'mech' && s.depth === 0, 'Guide: the next Back leaves the More tab');
  await tapTab('more'); await p.evaluate(() => IDOL.ui.guide.open('gains')); await p.waitForTimeout(400);
  await p.evaluate(() => IDOL.ui.guide.open('rewind')); await p.waitForTimeout(300); s = await st();
  ok(s.depth === 2 && await sheet() && await p.evaluate(() => document.querySelector('.gd-title').textContent === IDOL.GUIDE.topics.find(t => t.id === 'rewind').title), 'Guide: opening another topic swaps it in place without a new layer (' + s.depth + ')');
  await p.evaluate(() => document.querySelector('.gd-modal .modal-x').click()); await p.waitForTimeout(400);
  s = await st(); ok(s.tab === 'more' && s.depth === 1 && !(await sheet()), 'Guide: closing a topic with its X gives the entry back (' + s.depth + ')');
  await tapTab('mech'); await p.waitForTimeout(250);
  await tapTab('automaton'); await openPart('lungs'); await p.evaluate(() => IDOL.ui.guide.open('lungs')); await p.waitForTimeout(400); s = await st();
  ok(s.part === 'lungs' && s.depth === 3 && await sheet(), 'Guide: a help button on the Lungs opens the topic over the Lungs (' + JSON.stringify(s) + ')');
  await back(); s = await st(); ok(s.part === 'lungs' && s.depth === 2 && !(await sheet()), 'Guide: Back returns to the Lungs screen');
  await p.evaluate(() => IDOL.ui.guide.open('lungs')); await p.waitForTimeout(400);
  await p.evaluate(() => { history.back(); history.back(); }); await p.waitForTimeout(700); s = await st();
  ok(!(await sheet()) && s.part === 'main' && s.tab === 'automaton' && s.depth === 1, 'Guide: two quick Backs close the topic and the part screen (' + JSON.stringify(s) + ')');
  await back(); s = await st(); ok(s.tab === 'mech' && s.depth === 0, 'Guide: and one more reaches the Mechanism');
  // Import closes two sheets, and each gives an entry back: that must not cancel the reload that shows the imported game
  await p.evaluate(() => { window.__old = 1; IDOL.ui.go('more', 'settings'); const n = IDOL.save.importString(IDOL.save.exportString(IDOL.S)); n.counts.rewinds = 4321; window.__code = IDOL.save.exportString(n); });
  await p.waitForTimeout(400); await p.getByRole('button', { name: 'Import save' }).click(); await p.waitForTimeout(400);
  await p.evaluate(() => { document.querySelector('.modal textarea').value = __code; }); await p.locator('.modal .btn.primary').last().click(); await p.waitForTimeout(400);
  await p.locator('.modal .btn.danger').last().click();
  const fresh = await p.waitForFunction(() => !window.__old && window.IDOL && IDOL.S && IDOL.S.counts.rewinds === 4321, null, { timeout: 6000 }).then(() => true, () => false);
  ok(fresh, 'Import reloads into the imported game');
  ok(errs.length === 0, 'no console errors ' + JSON.stringify(errs.slice(0, 3)));
  await b.close(); console.log(fails ? 'back: ' + fails + ' check(s) FAILED' : 'back: all checks passed'); process.exit(fails ? 1 : 0);
})();
