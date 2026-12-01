// throwaway visual harness for the fx lane. NODE_PATH=/home/shadows/.gstack/repos/gstack/node_modules node tools/fx-shots.js [scenario...]
const { chromium } = require('playwright');
const path = require('path');
const OUT = path.join(__dirname, 'shots');
const URL = 'file://' + path.join(__dirname, 'fx-harness.html');
const want = process.argv.slice(2);
const run = (n) => !want.length || want.includes(n);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function mk(w, h, q, mobile) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: !!mobile, isMobile: !!mobile });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(w + 'x' + h + ' console ' + m.type() + ': ' + m.text()); });
    page.on('pageerror', (e) => errors.push(w + 'x' + h + ' pageerror: ' + e.message));
    await page.goto(URL + (q || ''));
    await page.waitForTimeout(150);
    return { ctx, page };
  }
  const shot = (page, name) => page.screenshot({ path: path.join(OUT, 'fx-' + name + '.png') });

  // ---- mobile
  const { page } = await mk(390, 844, '', true);
  if (run('burst')) {
    await page.evaluate(() => {
      const I = H.I; I.S.golden.life = 0;
      for (let k = 0; k < 14; k++) { I.emit('heartRev', { n: 1, payout: I.BN.from(1234.5 * (k + 1)) }); H.step(70); }
      I.fx.burst(120, 560, { n: 40, color: ['#f4d27a', '#fff1c4'], speed: 300 });
      I.fx.popup(260, 640, '+4.56K', 'tick'); I.fx.popup(120, 700, '+12 Cogs', 'cog'); I.fx.popup(200, 720, '+3 Blueprints', 'blue'); I.fx.popup(300, 560, '+1.2 Sparks', 'spark'); I.fx.popup(200, 600, 'FRENZY', 'gold');
      H.step(260);
    });
    await shot(page, 'burst');
    await page.evaluate(() => { H.I.emit('temper', { i: 0, tier: 2 }); H.step(220); });
    await shot(page, 'temper');
  }
  if (run('golden')) {
    await page.evaluate(() => { const I = H.I; I.S.golden.life = 13; I.emit('golden', { type: 'spawn' }); H.step(2600); });
    await shot(page, 'golden');
    await page.evaluate(() => { H.step(900); });
    await shot(page, 'golden2');
    const box = await page.evaluate(() => { const b = document.getElementById('golden-cog').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height }; });
    console.log('golden box', JSON.stringify(box));
    await page.touchscreen.tap(box.x, box.y);
    await page.evaluate(() => { H.step(180); });
    await shot(page, 'golden-tap');
    console.log('golden removed:', await page.evaluate(() => { H.step(400); return !document.getElementById('golden-cog'); }));
  }
  const cines = ['heart', 'head', 'lungs', 'larm', 'legs', 'spine', 'rarm'];
  for (const part of cines) {
    if (!run('cine') && !run('cine-' + part)) continue;
    const times = (part === 'heart' || part === 'head') ? [1.9, 2.95, 3.6, 5.0] : [2.0, 3.0, 3.8, 4.6];
    await page.evaluate((p) => { const I = H.I; I.S.built = ['heart', 'lungs', 'larm', 'rarm', 'legs', 'spine', 'head'].indexOf(p); I.S.seen = {}; H.__cp = I.fx.cinematic(p); H.__done = false; H.__cp.then(() => { H.__done = true; }); H.__t = 0; }, part);
    let k = 0;
    for (const T of times) {
      await page.evaluate((T) => { const dt = (T - H.__t) * 1000; H.step(dt); H.__t = T; }, T);
      await shot(page, 'cine-' + part + '-' + (++k));
    }
    await page.evaluate(() => { H.step(1500); });
    console.log('cine', part, 'resolved:', await page.evaluate(() => H.__done));
  }
  if (run('resets')) {
    for (const tier of ['rewind', 'overhaul', 'awaken']) {
      await page.evaluate((tr) => { H.I.emit('reset', { tier: tr, gain: H.I.BN.from(1234) }); H.step(500); }, tier);
      await shot(page, 'reset-' + tier + '-a');
      await page.evaluate(() => H.step(420));
      await shot(page, 'reset-' + tier + '-b');
      await page.evaluate(() => H.step(1200));
      await shot(page, 'reset-' + tier + '-c');
      await page.evaluate(() => H.step(2500));
    }
  }
  if (run('overwind')) {
    await page.evaluate(() => { const I = H.I; I.S.overwind.active = 20; I.emit('overwind', { on: true }); H.step(1200); I.S.buffs.push({ id: 'frenzy', t: 20 }); H.step(1500); });
    await shot(page, 'overwind');
    await page.evaluate(() => { const I = H.I; I.S.overwind.active = 0; I.S.buffs = []; H.step(4000); });
  }
  // ---- figures
  if (run('figure')) {
    await page.evaluate(() => {
      const c = document.getElementById('fig'); c.style.display = 'block'; c.style.background = '#0b0806'; c.style.zIndex = 200;
      const dpr = 2; c.width = 390 * dpr; c.height = 844 * dpr; c.style.width = '390px'; c.style.height = '844px';
      const g = c.getContext('2d'); g.scale(dpr, dpr);
      g.fillStyle = '#0b0806'; g.fillRect(0, 0, 390, 844);
      const I = H.I;
      I.fx.drawAutomaton(g, 100, 30, 380, { built: 0, t: 1 });
      I.fx.drawAutomaton(g, 290, 30, 380, { built: 7, t: 1.3, highlight: 'heart' });
      I.fx.drawAutomaton(g, 100, 460, 300, { built: 3, t: 0.4, highlight: 'larm' });
      I.fx.drawAutomaton(g, 290, 470, 200, { built: 5, t: 2 });
      I.fx.drawAutomaton(g, 340, 700, 120, { built: 7 });
    });
    await shot(page, 'figures');
    await page.evaluate(() => { document.getElementById('fig').style.display = 'none'; });
  }
  // ---- desktop
  if (run('desktop')) {
    const d = await mk(1280, 800, '', false);
    await d.page.evaluate(() => { const I = H.I; I.S.built = 4; I.S.seen = {}; H.__cp = I.fx.cinematic('legs'); H.step(2900); });
    await shot(d.page, 'desktop-cine-impact');
    await d.page.evaluate(() => { H.step(1600); });
    await shot(d.page, 'desktop-cine-name');
    await d.page.evaluate(() => { H.step(3000); const I = H.I; I.S.golden.life = 13; I.emit('golden', { type: 'spawn' }); for (let i = 0; i < 12; i++) { I.emit('heartRev', { n: 1, payout: I.BN.from(5000 * (i + 1)) }); H.step(120); } });
    await shot(d.page, 'desktop-golden');
    await d.ctx.close();
  }
  if (run('rm')) {
    const r = await mk(390, 844, '?rm=1', true);
    await r.page.evaluate(() => { const I = H.I; I.S.built = 6; I.S.seen = {}; I.fx.cinematic('head'); H.step(1500); });
    await shot(r.page, 'rm-cine-1');
    await r.page.evaluate(() => { H.step(1800); });
    await shot(r.page, 'rm-cine-2');
    await r.page.evaluate(() => { H.step(1000); });
    await shot(r.page, 'rm-cine-3');
    await r.ctx.close();
  }
  console.log('errors:', errors.length ? '\n' + errors.join('\n') : 'none');
  await browser.close();
})();
