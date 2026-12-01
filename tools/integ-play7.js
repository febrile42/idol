/* Offline summary, Stats graph, every Settings control, export/import, dev panel, hard reset. */
const fs = require('fs'), path = require('path');
const { loadPW, open, shot, panelShot } = require('./integ-lib');
(async () => {
  const st = JSON.parse(fs.readFileSync(path.join(__dirname, 'integ-state', 'lucid.json'), 'utf8'));
  st.time.lastSeen = Date.now() - 3 * 3600e3;
  fs.writeFileSync(path.join(__dirname, 'integ-state', 'offline.json'), JSON.stringify(st));
  const { chromium } = loadPW();
  const b = await chromium.launch();
  const O = await open(b, { wait: 900, state: 'offline', keepModal: true, init: () => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.resolve() }, configurable: true }); } });
  const { p, errs, reqs, tap, tab, confirm, ev, visible } = O;
  await shot(p, '60-offline');
  console.log('modal', await ev(() => document.querySelector('.modal-title') && document.querySelector('.modal-title').textContent));
  await tap('.modal .btn.primary'); await p.waitForTimeout(400);
  await tab('More'); await p.waitForTimeout(600);
  await panelShot(p, '61-stats');
  const cv = await p.$('[data-panel=more] canvas');
  if (cv) { const bb = await cv.boundingBox(); await O.touch('touchStart', bb.x + bb.width * 0.5, bb.y + bb.height * 0.5); await O.touch('touchMove', bb.x + bb.width * 0.7, bb.y + bb.height * 0.5); await p.waitForTimeout(200); await shot(p, '62-graph-scrub'); await O.touch('touchEnd'); }
  await tap('[data-panel=more] .seg button:nth-child(2)'); await p.waitForTimeout(400);
  await panelShot(p, '63-settings');
  const s0 = await ev(() => JSON.stringify(IDOL.S.settings));
  for (const t of await p.$$('.st-toggle')) if (await t.isVisible()) await tap(t);
  const s1 = await ev(() => JSON.stringify(IDOL.S.settings));
  console.log('settings toggles', s0, '->', s1, 'body rm', await ev(() => document.body.classList.contains('reduced-motion')));
  for (const t of await p.$$('.st-toggle')) if (await t.isVisible()) await tap(t);
  await p.fill('.st-slider', '30').catch(e => console.log('slider', e.message.split('\n')[0]));
  console.log('volume', await ev(() => IDOL.S.settings.volume));
  // notation segment buttons
  const notBtns = await ev(() => Array.from(document.querySelectorAll('[data-panel=more] .seg button')).map(b => b.textContent));
  console.log('seg buttons', notBtns);
  for (const lab of ['Scientific', 'Engineering', 'Suffix', 'sci', 'eng']) {
    const bt = await p.$('[data-panel=more] .seg button:text-is("' + lab + '")');
    if (bt) { await tap(bt); console.log('  notation', lab, await ev(() => IDOL.S.settings.notation + ' ' + document.getElementById('ticks').textContent)); }
  }
  // buttons by label
  const btnLabels = await ev(() => Array.from(document.querySelectorAll('.st-root .btn')).map(b => b.textContent));
  console.log('setting buttons', btnLabels);
  const byText = async (txt) => { for (const e of await p.$$('.st-root .btn')) if ((await e.textContent()).trim() === txt) return e; return null; };
  const saveBtn = await byText('Save now'); if (saveBtn) { await tap(saveBtn); console.log('  saved now'); }
  const exp = await byText('Export save'); let code = null;
  if (exp) { await tap(exp); await p.waitForTimeout(300); await shot(p, '64-export'); code = await ev(() => { const t = document.querySelector('.modal textarea'); return t && t.value; }); await tap('.modal .btn.primary'); await p.waitForTimeout(200); await tap('.modal .btn.ghost'); await p.waitForTimeout(300); }
  console.log('export code', code ? code.slice(0, 30) + '... len ' + code.length : null);
  const imp = await byText('Import save');
  if (imp) {
    await tap(imp); await p.waitForTimeout(300);
    await p.fill('.modal textarea', 'junk'); await tap('.modal .btn.primary'); await p.waitForTimeout(300);
    console.log('  junk err', await ev(() => document.querySelector('.st-err') && document.querySelector('.st-err').textContent));
    await shot(p, '65-import-err');
    // import a fresh small save: use an export of a fresh state
    const fresh = await ev(() => IDOL.save.exportString(IDOL.newState(Date.now())));
    await p.fill('.modal textarea', fresh); await tap('.modal .btn.primary'); await p.waitForTimeout(400);
    await shot(p, '66-import-confirm');
    await Promise.all([p.waitForNavigation({ timeout: 8000 }).catch(() => null), confirm()]);
    await p.waitForTimeout(1200);
    console.log('  after import: lucid', await ev(() => IDOL.S.lucid), 'pawl', await ev(() => IDOL.S.pawl), 'stored lucid', await ev(() => JSON.parse(localStorage.getItem('idol.save.v1')).lucid));
  }
  // dev panel: 7 taps on wordmark
  for (let i = 0; i < 7; i++) { await tap('#wordmark', 20); }
  await p.waitForTimeout(500);
  await shot(p, '67-dev');
  console.log('dev modal', await ev(() => document.querySelector('.modal-title') && document.querySelector('.modal-title').textContent));
  const devBtns = await ev(() => Array.from(document.querySelectorAll('.modal .st-dev-btn, .modal .seg button')).map(b => b.textContent));
  console.log('dev buttons', devBtns);
  for (const e of await p.$$('.modal .st-dev-btn')) { const t = (await e.textContent()).trim(); if (/reset|wipe/i.test(t)) continue; await tap(e); }
  console.log('after dev buttons ticks', await ev(() => IDOL.fmt(IDOL.S.res.ticks) + ' speed ' + IDOL.S.dev.speed));
  await shot(p, '68-dev-after');
  const x = await visible('.modal-x'); if (x) await tap(x);
  await p.waitForTimeout(300);
  await ev(() => { IDOL.S.dev.speed = 1; });
  // hard reset
  await tab('More'); await tap('[data-panel=more] .seg button:nth-child(2)');
  const hr = await byText('Hard reset') || await byText('Erase everything') || await byText('Start over');
  console.log('hard reset btn', !!hr);
  if (hr) {
    await tap(hr); await p.waitForTimeout(300); await confirm(); await p.waitForTimeout(300);
    await p.fill('.st-input', 'RESET');
    await shot(p, '69-reset-type');
    await Promise.all([p.waitForNavigation({ timeout: 8000 }).catch(() => null), tap('.modal .btn.danger')]);
    await p.waitForTimeout(1500);
    console.log('after reset', await ev(() => JSON.stringify({ pawl: IDOL.S.pawl, rw: IDOL.S.counts.rewinds, t: IDOL.fmt(IDOL.S.res.ticks), keys: Object.keys(localStorage) })));
    await shot(p, '70-after-reset');
  }
  console.log('ERRS', errs, 'REQS', reqs);
  await b.close();
})();
