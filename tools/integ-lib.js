/* Integration helpers (dev only, never shipped). */
'use strict';
const path = require('path');
const fs = require('fs');
function loadPW() {
  const tries = ['playwright', process.env.PW, '/home/shadows/.gstack/repos/gstack/node_modules/playwright', '/home/shadows/repos/ahead-of-it-tower/node_modules/playwright'];
  for (const t of tries) { if (!t) continue; try { return require(t); } catch (e) { /* next */ } }
  throw new Error('playwright not found');
}
const URL = 'file://' + path.join(__dirname, '..', 'dist', 'idol.html');
const STATE = path.join(__dirname, 'integ-state');
async function open(b, opts = {}) {
  const mobile = opts.desktop ? {} : { hasTouch: true, isMobile: true };
  const ctx = await b.newContext(Object.assign({ viewport: opts.vp || { width: 390, height: 844 }, deviceScaleFactor: opts.dsf || 2 }, mobile));
  const p = await ctx.newPage();
  const errs = [], reqs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push('console.' + m.type() + ': ' + m.text()); });
  p.on('pageerror', e => errs.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
  p.on('requestfailed', r => errs.push('requestfailed: ' + r.url()));
  p.on('request', r => { if (r.url() !== URL && !r.url().startsWith('data:')) reqs.push(r.url()); });
  if (opts.state) {
    const str = fs.readFileSync(path.join(STATE, opts.state + '.json'), 'utf8');
    await p.addInitScript(s => { if (!sessionStorage.getItem('integ-seeded')) { sessionStorage.setItem('integ-seeded', '1'); localStorage.setItem('idol.save.v1', s); } }, str);
  }
  if (opts.init) await p.addInitScript(opts.init);
  await p.goto(URL);
  await p.waitForTimeout(opts.wait || 600);
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  async function visible(sel) { for (const e of await p.$$(sel)) if (await e.isVisible()) return e; return null; }
  async function tap(sel, hold) {
    const e = typeof sel === 'string' ? await visible(sel) : sel;
    if (!e) { console.log('  MISSING', sel); return false; }
    await e.scrollIntoViewIfNeeded();
    const bb = await e.boundingBox();
    await touch('touchStart', bb.x + bb.width / 2, bb.y + bb.height / 2);
    await p.waitForTimeout(hold || 50);
    await touch('touchEnd');
    await p.waitForTimeout(160);
    return true;
  }
  async function tab(label) { return tap('#tabbar .tab[aria-label="' + label + '"]'); }
  async function confirm() { const b = await visible('.modal .modal-btns .btn.danger, .modal .modal-btns .btn.primary'); if (b) { await tap(b); return true; } return false; }
  async function saveState(name) {
    fs.mkdirSync(STATE, { recursive: true });
    fs.writeFileSync(path.join(STATE, name + '.json'), await p.evaluate(() => IDOL.save.serialize(IDOL.S)));
  }
  const ev = (fn, a) => p.evaluate(fn, a);
  if (opts.state && !opts.keepModal) {
    const away = await visible('.modal .modal-btns .btn.primary');
    if (away) { console.log('  (dismissed: ' + await p.evaluate(() => document.querySelector('.modal-title') && document.querySelector('.modal-title').textContent) + ')'); await tap(away); await p.waitForTimeout(300); }
  }
  return { ctx, p, errs, reqs, touch, visible, tap, tab, confirm, saveState, ev };
}
async function shot(p, name, full) { await p.screenshot({ path: path.join(__dirname, 'shots', 'integ-' + name + '.png'), fullPage: !!full }); }
/* screenshot an element's whole scroll content by temporarily growing the viewport */
async function panelShot(p, name) {
  const h = await p.evaluate(() => { const el = document.querySelector('.panel:not([hidden])'); return el ? el.scrollHeight : 0; });
  const vp = p.viewportSize();
  const extra = Math.max(0, h - (await p.evaluate(() => document.querySelector('.panel:not([hidden])').clientHeight)));
  if (extra > 0) await p.setViewportSize({ width: vp.width, height: vp.height + extra });
  await p.waitForTimeout(350);
  await shot(p, name);
  if (extra > 0) await p.setViewportSize(vp);
  await p.waitForTimeout(150);
}
module.exports = { loadPW, URL, open, shot, panelShot };
