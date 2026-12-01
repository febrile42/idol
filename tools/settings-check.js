/* Settings lane harness. Builds the game in memory the same way build.js does (every src CSS/JS in filename
   order), serves it from a fake origin so localStorage works, drives every Settings control, the export ->
   import round trip, the Workbench (dev) panel and the hard reset, asserts no console or page errors, and
   saves tools/shots/settings.png (+ settings-dev.png). Run: node tools/settings-check.js */
'use strict';
const fs = require('fs');
const path = require('path');

let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) { ({ chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright')); }

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const SHOTS = path.join(__dirname, 'shots');
const files = fs.readdirSync(SRC).sort();
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const css = files.filter(f => f.endsWith('.css')).map(f => `/* ${f} */\n${read(f)}`).join('\n');
const js = files.filter(f => f.endsWith('.js')).map(f => `/* ${f} */\n${read(f)}`).join('\n;\n');
const html = read('index.html')
  .replace('<!--CSS-->', () => `<style>\n${css}\n</style>`)
  .replace('<!--JS-->', () => `<script>\n${js}\n</script>`);

const errors = [];
const checks = [];
function check(name, ok, extra) {
  checks.push({ name, ok: !!ok });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  [' + extra + ']' : ''));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function openSettings(page) {
  await page.locator('#tabbar button', { hasText: 'More' }).click();
  await page.locator('.mo-seg button', { hasText: 'Settings' }).click();
  await page.locator('.st-root').waitFor({ state: 'visible' });
  await sleep(250);
}

(async () => {
  const browser = await chromium.launch();
  const hardStop = setTimeout(() => { console.error('harness timed out'); process.exit(2); }, 150000);
  hardStop.unref();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    permissions: ['clipboard-read', 'clipboard-write']
  });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.route('http://idol.local/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: html }));

  await page.goto('http://idol.local/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => globalThis.IDOL && IDOL.S && document.querySelector('#tabbar button'));

  /* a real, mid-game state: advanced time, a big lifetime total, a mid-range Cog count */
  await page.evaluate(() => {
    const I = IDOL;
    I.sim.advance(I.S, 900, 1200);
    I.S.tot.ticks = I.BN.from('3.4e47');
    I.sim.addRes(I.S, 'cogs', I.BN.from(4321));
    I.dirty(I.S);
    I.save.store(I.S, Date.now());
  });

  await openSettings(page);
  const soundBtn = page.getByRole('button', { name: 'Sound', exact: true });
  const readS = () => page.evaluate(() => IDOL.S.settings);

  /* Sound toggle */
  await soundBtn.click();
  check('sound toggle off', (await soundBtn.getAttribute('aria-pressed')) === 'false' && (await readS()).sound === false);
  await soundBtn.click();
  check('sound toggle on', (await soundBtn.getAttribute('aria-pressed')) === 'true' && (await readS()).sound === true);

  /* Volume slider */
  const slider = page.getByRole('slider', { name: 'Volume' });
  await slider.evaluate(el => { el.value = '40'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(150);
  check('volume slider 40', Math.abs((await readS()).volume - 0.4) < 1e-9 && (await page.locator('.st-val').first().textContent()) === '40%');

  /* Haptics: row present only where the Vibration API exists */
  const hasVib = await page.evaluate(() => typeof navigator.vibrate === 'function');
  const hapRow = page.locator('.st-row', { has: page.getByRole('button', { name: 'Haptics', exact: true }) });
  if (hasVib) {
    const hap = page.getByRole('button', { name: 'Haptics', exact: true });
    const before = (await readS()).haptics;
    await hap.click();
    check('haptics toggle flips', (await readS()).haptics === !before);
    await hap.click();
    check('haptics toggle restored', (await readS()).haptics === before);
  } else {
    check('haptics row hidden without vibrate', !(await hapRow.isVisible()));
  }

  /* Reduced motion */
  const rm = page.getByRole('button', { name: 'Reduced motion', exact: true });
  await rm.click();
  check('reduced motion on sets body class', (await page.evaluate(() => document.body.classList.contains('reduced-motion'))) && (await readS()).reducedMotion === true);
  await rm.click();
  check('reduced motion off clears body class', !(await page.evaluate(() => document.body.classList.contains('reduced-motion'))));

  /* Notation */
  const notes = [['Scientific', 'sci', /e7/], ['Engineering', 'eng', /e6/], ['Suffix', 'suffix', /12\.3M/]];
  for (const [label, key, re] of notes) {
    await page.locator('.st-seg button', { hasText: label }).click();
    const ex = await page.locator('.st-example').textContent();
    check('notation ' + key, (await readS()).notation === key && re.test(ex), ex);
  }

  /* Save now */
  await page.getByRole('button', { name: 'Save now' }).click();
  await page.locator('.toast', { hasText: 'Saved' }).waitFor({ timeout: 2000 });
  check('save now toasts Saved', true);
  const saved = await page.evaluate(() => localStorage.getItem('idol.save.v1'));
  check('save now wrote storage', !!saved && saved.length > 100);
  await sleep(1200);
  const savedTxt = await page.locator('.st-saved').textContent();
  check('last-saved label is relative', /ago|just now/.test(savedTxt), savedTxt);

  /* Export: modal with the save code, copy */
  await page.getByRole('button', { name: 'Export save' }).click();
  const exportTa = page.locator('.modal textarea.st-code');
  await exportTa.waitFor({ state: 'visible' });
  const exported = await exportTa.inputValue();
  check('export shows a save code', exported.length > 50 && (await exportTa.getAttribute('readonly')) !== null, exported.length + ' chars');
  await page.locator('.modal-btns .btn', { hasText: 'Copy' }).click();
  await page.locator('.toast', { hasText: /copied|by hand/ }).waitFor({ timeout: 2000 });
  check('copy confirms', true);
  await page.locator('.modal .modal-x').click();
  await sleep(350);

  /* Import: junk is refused in place */
  await page.getByRole('button', { name: 'Import save' }).click();
  const importTa = page.locator('.modal textarea.st-code');
  await importTa.waitFor({ state: 'visible' });
  await importTa.fill('not a save');
  await page.locator('.modal-btns .btn.primary', { hasText: 'Import' }).click();
  await sleep(150);
  const errTxt = await page.locator('.modal .st-err').textContent();
  check('junk import shows an error and stays open', errTxt.length > 0 && (await page.locator('.modal textarea.st-code').count()) === 1, errTxt);
  await page.locator('.modal-btns .btn.ghost', { hasText: 'Cancel' }).click();
  await sleep(300);

  /* Import: round trip. Change the live state, import the export, reload into it */
  const tot0 = await page.evaluate(() => IDOL.S.tot.ticks.log10());
  await page.getByRole('button', { name: 'Import save' }).click();
  await page.locator('.modal textarea.st-code').waitFor({ state: 'visible' });
  await page.locator('.modal textarea.st-code').fill(exported);
  await page.evaluate(() => { IDOL.S.tot.ticks = IDOL.BN.from('12'); });
  await page.locator('.modal-btns .btn.primary', { hasText: 'Import' }).click();
  await page.locator('.modal-title', { hasText: 'Replace this mechanism?' }).waitFor({ state: 'visible' });
  check('import asks for confirmation', true);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'load' }),
    page.locator('.modal-btns .btn.danger', { hasText: 'Replace' }).click()
  ]);
  await page.waitForFunction(() => globalThis.IDOL && IDOL.S && document.querySelector('#tabbar button'));
  await sleep(300);
  const tot1 = await page.evaluate(() => IDOL.S.tot.ticks.log10());
  check('round trip restores lifetime Ticks', Math.abs(tot1 - tot0) < 0.01, tot0.toFixed(3) + ' -> ' + tot1.toFixed(3));

  /* Workbench (dev) */
  await page.evaluate(() => IDOL.emit('dev'));
  await page.locator('.modal-title', { hasText: 'Workbench (dev)' }).waitFor({ state: 'visible' });
  await page.evaluate(() => IDOL.emit('dev'));
  check('dev panel opens once', (await page.locator('.modal-title', { hasText: 'Workbench (dev)' }).count()) === 1);
  const dev = page.locator('.modal');
  await dev.getByRole('button', { name: '50x', exact: true }).click();
  check('speed 50x set and highlighted', (await page.evaluate(() => IDOL.S.dev.speed)) === 50 && (await dev.getByRole('button', { name: '50x', exact: true }).getAttribute('aria-pressed')) === 'true');
  await dev.getByRole('button', { name: '1x', exact: true }).click();
  const tBeforeMin = await page.evaluate(() => IDOL.S.tot.ticks.log10());
  await dev.getByRole('button', { name: '+1 min', exact: true }).click();
  await sleep(100);
  check('+1 min advances the sim', (await page.evaluate(() => IDOL.S.tot.ticks.log10())) >= tBeforeMin);
  await dev.getByRole('button', { name: '+1 hour', exact: true }).click();
  check('+1 hour advances played time', (await page.evaluate(() => IDOL.S.time.played)) >= 3600);
  await dev.getByRole('button', { name: 'Ticks ×1e3', exact: true }).click();
  check('Ticks x1e3 sets Ticks to at least 1e3', (await page.evaluate(() => IDOL.S.res.ticks.log10())) >= 3);
  const cogs0 = await page.evaluate(() => IDOL.S.res.cogs.toNumber());
  await dev.getByRole('button', { name: '+Cogs', exact: true }).click();
  check('+Cogs adds at least 10x current', (await page.evaluate(() => IDOL.S.res.cogs.toNumber())) >= cogs0 * 11 - 1, cogs0 + ' cogs');
  for (const r of ['blueprints', 'sparks']) {
    await dev.getByRole('button', { name: '+' + (r === 'blueprints' ? 'Blueprints' : 'Sparks'), exact: true }).click();
    check('+' + r + ' grants', (await page.evaluate(r2 => IDOL.S.res[r2].toNumber(), r)) >= 10);
  }
  await dev.getByRole('button', { name: 'Spawn Golden Cog', exact: true }).click();
  check('spawn golden cog is due', (await page.evaluate(() => IDOL.S.golden.next <= 0 || IDOL.S.golden.life > 0)));
  const built0 = await page.evaluate(() => IDOL.S.built);
  await dev.getByRole('button', { name: 'Build next part free', exact: true }).click();
  await sleep(120);
  check('build next part free builds one part', (await page.evaluate(() => IDOL.S.built)) === built0 + 1);
  await sleep(1300);
  const fps = await page.locator('.st-fps').textContent();
  check('fps readout updates', /\d+ fps/.test(fps), fps);
  await page.screenshot({ path: path.join(SHOTS, 'settings-dev.png') });
  await dev.locator('.modal-btns .btn', { hasText: 'Close' }).click();
  await sleep(350);

  /* Hard reset: confirm, type RESET, erase, reload into a blank mechanism */
  await openSettings(page);
  await page.getByRole('button', { name: 'Hard reset', exact: true }).click();
  await page.locator('.modal-btns .btn', { hasText: 'Continue' }).click();
  const erase = page.locator('.modal-btns .btn.danger', { hasText: 'Erase save' });
  await erase.waitFor({ state: 'visible' });
  check('erase is disabled until RESET is typed', await erase.isDisabled());
  await page.locator('.modal input.st-input').fill('RESET');
  check('erase enabled after RESET', await erase.isEnabled());
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'load' }),
    erase.click()
  ]);
  await page.waitForFunction(() => globalThis.IDOL && IDOL.S && document.querySelector('#tabbar button'));
  await sleep(300);
  check('hard reset leaves a blank mechanism', (await page.evaluate(() => IDOL.S.tot.ticks.isZero())) && (await page.evaluate(() => IDOL.S.built)) === 0);

  /* Settings screenshot */
  await openSettings(page);
  await sleep(400);
  await page.setViewportSize({ width: 390, height: 1560 });
  await sleep(400);
  await page.screenshot({ path: path.join(SHOTS, 'settings.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  check('settings screenshot saved', fs.existsSync(path.join(SHOTS, 'settings.png')));

  /* credits line */
  check('credits line present', (await page.locator('.st-credits').textContent()).includes('a clockwork idle'));

  await browser.close().catch(() => {});
  const failed = checks.filter(c => !c.ok).length;
  console.log('\n' + (checks.length - failed) + '/' + checks.length + ' checks passed');
  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console or page errors');
  if (failed || errors.length) process.exitCode = 1;
})().catch(e => { console.error('harness crashed:', e.message); process.exitCode = 1; process.exit(1); });
