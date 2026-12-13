/* Performance lab check (dev only, never shipped). Builds the game in memory the way build.js does, seeds the
   late-game save the perf2 bench uses, opens the dev panel by tapping the wordmark seven times, and checks:
     - the lab adds nothing (no class, no node, no event listener) until it is used;
     - each layer switch sets its class on <html>, hides exactly its layer, moves no box, and is gone after reload;
     - a recording (shortened through IDOL.workbench.lab.ms) closes the panel, shows only the dot, sees a real
       Rewind and a Temper burst, and reopens a sheet with a complete report; Copy puts it on the clipboard and,
       when the clipboard is refused, leaves the text selected;
     - I.render.perf absent, present (function), and throwing.
   Exits non-zero on any failed check, console error or page error.
   Run: NODE_PATH=/home/shadows/.gstack/repos/gstack/node_modules node tools/perf2-lab-check.js [--shots=dir] [--src=dir] */
'use strict';
const fs = require('fs');
const path = require('path');

let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) { ({ chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright')); }

const ROOT = path.join(__dirname, '..');
const srcArg = process.argv.find(a => a.startsWith('--src='));      // another source tree (main's src plus this lane's two files)
const SRC = srcArg ? path.resolve(srcArg.slice(6)) : path.join(ROOT, 'src');
const shotArg = process.argv.find(a => a.startsWith('--shots='));
const SHOTS = shotArg ? shotArg.slice(8) : null;
const files = fs.readdirSync(SRC).sort();
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const css = files.filter(f => f.endsWith('.css')).map(f => `/* ${f} */\n${read(f)}`).join('\n');
const js = files.filter(f => f.endsWith('.js')).map(f => `/* ${f} */\n${read(f)}`).join('\n;\n');
const html = read('index.html')
  .replace('<!--CSS-->', () => `<style>\n${css}\n</style>`)
  .replace('<!--JS-->', () => `<script>\n${js}\n</script>`);

const errors = [];
let expectErr = null;            // a console error this phase provokes on purpose
const checks = [];
function check(name, ok, extra) {
  checks.push({ name, ok: !!ok });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  [' + extra + ']' : ''));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SW = ['lab-nogears', 'lab-nofx', 'lab-nolist', 'lab-noanim'];

function seed(arg) {
  if (!sessionStorage.getItem('lab-seeded')) {
    sessionStorage.setItem('lab-seeded', '1');
    const o = JSON.parse(arg), n = Date.now();
    o.time.lastSave = n; o.time.lastSeen = n;
    localStorage.setItem('idol.save.v1', JSON.stringify(o));
  }
}

async function openDev(page) {
  const w = page.locator('#wordmark');
  for (let k = 0; k < 7; k++) await w.dispatchEvent('pointerdown');
  await page.locator('.modal-title', { hasText: 'Workbench (dev)' }).waitFor({ state: 'visible' });
  await sleep(350);
}
async function closeModals(page) {
  for (let k = 0; k < 4 && await page.locator('.modal-ov:not(.out)').count(); k++) {
    await page.locator('.modal-ov:not(.out) .modal-x').last().click();
    await sleep(320);
  }
}
const rects = page => page.evaluate(() => {
  /* layout boxes (offset*), not getBoundingClientRect: the game's screen shake is a transform and moves no box */
  const r = s => { const e = document.querySelector(s); if (!e) return null; const cs = getComputedStyle(e); return [e.offsetLeft, e.offsetTop, cs.width, cs.height].join(','); };
  return ['#hud', '#stage', '#gears', '#fx', '#panel', '.mech-head', '.mech-gears', '.mech-row', '.mech-globals', '.mech-rw', '#tabbar'].map(r).join(' | ') +
    ' | scroll ' + document.querySelector('#panel').scrollHeight;
});
const vis = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return e ? getComputedStyle(e).visibility : 'missing'; }, sel);
const report = page => page.locator('.st-lab-out').last().inputValue();
async function waitReport(page, ms) {
  await page.locator('.modal-title', { hasText: 'Performance lab' }).waitFor({ state: 'visible', timeout: ms || 8000 });
  await sleep(300);
}

(async () => {
  const browser = await chromium.launch();
  const hardStop = setTimeout(() => { console.error('harness timed out'); process.exit(2); }, 150000);
  hardStop.unref();
  const ctx = await browser.newContext({
    viewport: { width: 412, height: 915 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    permissions: ['clipboard-read', 'clipboard-write'], serviceWorkers: 'block'
  });
  const page = await ctx.newPage();
  page.on('console', m => {
    if (m.type() !== 'error') return;
    if (expectErr && m.text().indexOf(expectErr) >= 0) return;
    errors.push('console: ' + m.text());
  });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.route('https://idol.local/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: html }));
  await page.addInitScript(seed, JSON.stringify(require('./perf2-state.js')));
  await page.goto('https://idol.local/');
  await page.waitForFunction(() => globalThis.IDOL && IDOL.S && document.querySelector('#tabbar button') && document.querySelector('.mech-row'));
  await sleep(600);

  /* count subscriptions from here on: the lab may subscribe only while it records */
  await page.evaluate(() => {
    const I = IDOL, on = I.on, off = I.off;
    window.__lab = { on: [], off: [] };
    I.on = function (evt, fn) { window.__lab.on.push(evt); return on.call(I, evt, fn); };
    I.off = function (evt, fn) { window.__lab.off.push(evt); return off.call(I, evt, fn); };
  });
  const idle = () => page.evaluate(sw => ({
    cls: sw.filter(c => document.documentElement.classList.contains(c)).length,
    htmlCls: document.documentElement.className,
    dot: document.querySelectorAll('.st-lab-dot').length,
    nodes: document.querySelectorAll('[class*="st-lab"]').length,
    on: window.__lab ? window.__lab.on.length : 0
  }), SW);

  let s0 = await idle();
  check('unused: no class, node or listener', s0.cls === 0 && s0.dot === 0 && s0.nodes === 0 && s0.on === 0 && s0.htmlCls === '', JSON.stringify(s0));
  check('test hook exposed', await page.evaluate(() => IDOL.workbench && IDOL.workbench.lab && IDOL.workbench.lab.ms === 15000 && typeof IDOL.workbench.lab.start === 'function'));

  /* ---- the panel ---- */
  const base = await rects(page);
  await openDev(page);
  check('dev panel opens on seven taps', (await page.locator('.modal-title', { hasText: 'Workbench (dev)' }).count()) === 1);
  check('Benchmark kept', (await page.locator('.st-dev-btn', { hasText: 'Benchmark (10 s)' }).count()) === 1);
  check('lab block present', (await page.locator('.st-dev-h', { hasText: 'Performance lab' }).count()) === 1 &&
    (await page.locator('.st-lab-rec', { hasText: 'Record 15 s' }).count()) === 1);
  check('switches marked testing only', (await page.locator('.st-lab-warn').innerText()).toLowerCase().indexOf('testing only') >= 0);
  check('four switches, all off', (await page.locator('.st-lab-sw [data-lab]').count()) === 4 &&
    (await page.locator('.st-lab-sw [data-lab][aria-pressed="true"]').count()) === 0);
  check('Last result disabled before any recording', await page.locator('.st-lab-last').isDisabled());
  s0 = await idle();
  check('opening the panel subscribes to nothing', s0.on === 0 && s0.cls === 0 && s0.dot === 0, JSON.stringify(s0));
  if (SHOTS) { await page.locator('.st-lab-rec').scrollIntoViewIfNeeded(); await sleep(200); await page.screenshot({ path: path.join(SHOTS, 'lab-panel.png') }); }

  /* ---- each switch: class on, its layer hidden, the others shown, no box moved ---- */
  const target = { 'lab-nogears': '#gears', 'lab-nofx': '#fx', 'lab-nolist': '.mech-gears' };
  for (const c of SW) {
    const tg = page.locator('.st-lab-sw [data-lab="' + c + '"]');
    await tg.scrollIntoViewIfNeeded();
    const before = await rects(page);
    await tg.click();
    const on = await page.evaluate(x => document.documentElement.classList.contains(x), c);
    const pressed = (await tg.getAttribute('aria-pressed')) === 'true';
    let ok = on && pressed, extra = '';
    if (target[c]) {
      const v = {};
      for (const k of Object.keys(target)) v[k] = await vis(page, target[k]);
      extra = JSON.stringify(v);
      ok = ok && Object.keys(target).every(k => v[k] === (k === c ? 'hidden' : 'visible'));
      if (c === 'lab-nolist') ok = ok && (await vis(page, '.mech-row')) === 'hidden' && (await vis(page, '.mech-rw')) === 'visible' && (await vis(page, '.mech-rw button')) === 'visible';
    } else {
      const a = await page.evaluate(() => {
        let anim = 0, trans = 0; const left = [];
        document.querySelectorAll('*').forEach(e => {
          for (const p of [null, '::before', '::after']) {
            const cs = getComputedStyle(e, p);
            if (cs.animationName !== 'none') anim++;
            if (cs.transitionProperty !== 'none' && /[1-9]/.test(cs.transitionDuration)) { trans++; left.push(e.tagName + '.' + e.className + (p || '') + ' ' + cs.transitionProperty + ' ' + cs.transitionDuration); }
          }
        });
        return { anim, trans, left };
      });
      extra = JSON.stringify(a);
      ok = ok && a.anim === 0 && a.trans === 0;
    }
    const now = await rects(page), moved = now !== before;
    check('switch ' + c + ' on', ok && !moved, extra + (moved ? ' LAYOUT MOVED\n' + before + '\n' + now : ''));
    if (c === 'lab-noanim') {
      /* with the switch off again the page animates as before */
      await tg.click();
      const back = await page.evaluate(() => { let n = 0; document.querySelectorAll('*').forEach(e => { if (/[1-9]/.test(getComputedStyle(e).transitionDuration)) n++; }); return n; });
      check('switch lab-noanim off restores transitions', back > 0 && !(await page.evaluate(x => document.documentElement.classList.contains(x), c)), back);
    } else {
      await tg.click();
      check('switch ' + c + ' off', !(await page.evaluate(x => document.documentElement.classList.contains(x), c)) && (await vis(page, target[c])) === 'visible' && (await tg.getAttribute('aria-pressed')) === 'false');
    }
  }
  check('switches never touch the saved settings', await page.evaluate(() => Object.keys(IDOL.S.settings).join() === 'sound,volume,haptics,notation,reducedMotion' && JSON.stringify(IDOL.S).indexOf('lab-') < 0));

  /* a switch left on survives closing and reopening the panel (same page load), and the panel shows it */
  await page.locator('.st-lab-sw [data-lab="lab-nolist"]').click();
  await closeModals(page);
  check('gear list hidden with the panel closed, Rewind still tappable', (await vis(page, '.mech-row')) === 'hidden' && await page.evaluate(() => {
    const b = document.querySelector('.mech-rw button'); if (!b) return false;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !!e && (e === b || b.contains(e));
  }));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'lab-nolist.png') });
  await page.evaluate(() => { document.querySelector('#panel').scrollTop = 0; });
  await openDev(page);
  check('reopened panel shows the switch on', (await page.locator('.st-lab-sw [data-lab="lab-nolist"]').getAttribute('aria-pressed')) === 'true');
  await page.locator('.st-lab-sw [data-lab="lab-nolist"]').click();
  await page.locator('.st-lab-sw [data-lab="lab-nofx"]').click();          // recorded below with one switch on

  /* ---- a recording, through the button ---- */
  await page.evaluate(() => { IDOL.workbench.lab.ms = 2600; });
  const builtIn = await page.evaluate(() => !(IDOL.render && IDOL.render.perf));
  await page.locator('.st-lab-rec').scrollIntoViewIfNeeded();
  await page.locator('.st-lab-rec').click();
  await sleep(330);
  const during = await page.evaluate(() => ({
    sheets: document.querySelectorAll('.modal-ov').length,
    dot: document.querySelectorAll('.st-lab-dot').length,
    box: (() => { const d = document.querySelector('.st-lab-dot'); if (!d) return null; const b = d.getBoundingClientRect(), cs = getComputedStyle(d); return [b.width, b.height, cs.pointerEvents, cs.animationName].join(','); })()
  }));
  check('recording: panel closed, only the dot on screen', during.sheets === 0 && during.dot === 1 && during.box === '6,6,none,none', JSON.stringify(during));
  check('a second start is refused while recording', (await page.evaluate(() => IDOL.workbench.lab.start())) === false);
  await sleep(500);
  check('recording subscribes to reset and temper only', await page.evaluate(() => window.__lab.on.join() === 'reset,temper'), await page.evaluate(() => window.__lab.on.join()));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'lab-recording.png') });
  const acted = await page.evaluate(() => {
    const I = IDOL, s = I.S, out = {};
    out.rewind = !!I.act(s, { k: 'rewind' });
    if (!out.rewind) I.emit('reset', { tier: 'rewind', gain: I.BN.ZERO });
    for (let k = 0; k < 5; k++) I.emit('temper', { i: 0, tier: 1, star: 0 });      // a burst reads as one entry
    return out;
  });
  await waitReport(page, 9000);
  let text = await report(page);
  console.log('---- report ----\n' + text + '\n----------------');
  const has = (re) => re.test(text);
  check('report: frames and intervals', has(/^recorded\s+\d+\.\d s\s+frames \d+\s+\(\d+\.\d fps average\)$/m) && has(/^interval\s+median \d+\.\d\s+95% \d+\.\d\s+worst \d+\.\d ms$/m));
  check('report: long gaps and worst second', has(/^long gaps\s+>50 ms: \d+\s+>100 ms: \d+\s+>250 ms: \d+$/m) && has(/^worst 1 s\s+\d+ frames/m));
  check('report: the reset, its first frame and its 2 s', has(/^resets\s+1$/m) && has(/^ {2}rewind at \d+\.\d s\s+first \d+\.\d\s+worst \d+\.\d ms$/m) &&
    has(/^ {4}next 2 s: frames \d+/m) && has(/^2 s after resets\n {2}frames \d+ {2}median \d+\.\d {2}95% \d+\.\d {2}worst \d+\.\d {2}>50: \d+$/m) && has(/^all the rest\n {2}frames \d+/m), 'real rewind: ' + acted.rewind);
  check('report: temper burst counted', has(/^tempers\s+[5-9]\d*\s+worst frame in the 2 s after: \d+\.\d ms$/m));
  check('report: renderer counters', builtIn ? has(/^renderer\s+built-in counters/m) && has(/^ {2}builds {2}\d+ \/ \d+$/m) : has(/^renderer\s+I\.render\.perf/m) && has(/^ {2}builds {2}\d+ \/ \d+$/m) && has(/^ {2}mpHeld {2}[\d.]+ -> [\d.]+$/m), builtIn ? 'built-in' : 'I.render.perf');
  check('report: switches, screen, canvases, browser', has(/^switches\s+hide the effects canvas$/m) && has(/^screen\s+412x915\s+pixel ratio 3$/m) &&
    has(/^canvases\s+gears \d+x\d+ \(\d+\.\d\d MP\)\n\s+effects \d+x\d+ \(\d+\.\d\d MP\)$/m) && has(/^browser\s+(Headless)?Chrome\/[\d.]+ {2}\(.+\)$/m) && has(/^state\s+tab mech\s+speed x1/m));
  const split = (() => {
    const a = /^2 s after resets\n\s+frames (\d+)/m.exec(text), b = /^all the rest\n\s+frames (\d+)/m.exec(text), c = /^recorded.*frames (\d+)/m.exec(text);
    return a && b && c && (+a[1] + +b[1] === +c[1]) && +a[1] > 0 && +b[1] > 0;
  })();
  check('report: reset frames + the rest = all frames', split);
  const widest = Math.max(...text.split('\n').filter(l => !/^browser/.test(l)).map(l => l.length));
  check('report: lines fit a phone screen (56 characters)', widest <= 56, widest + ': ' + text.split('\n').filter(l => l.length > 56 && !/^browser/.test(l)).join(' // '));
  const after = await idle();
  check('after recording: dot gone, listeners removed', after.dot === 0 && await page.evaluate(() => window.__lab.off.join() === 'reset,temper'), JSON.stringify(after));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'lab-report.png') });

  /* Copy */
  await page.locator('.modal-btns .btn', { hasText: 'Copy' }).last().click();
  await sleep(250);
  check('Copy puts the report on the clipboard', (await page.evaluate(() => navigator.clipboard.readText())) === text);
  check('Copy keeps the sheet open', (await page.locator('.modal-title', { hasText: 'Performance lab' }).count()) === 1);
  await page.evaluate(() => { window.__wt = navigator.clipboard.writeText; navigator.clipboard.writeText = () => Promise.reject(new Error('refused')); document.execCommand = () => false; });
  await page.locator('.modal-btns .btn', { hasText: 'Copy' }).last().click();
  await sleep(250);
  check('clipboard refused: the text is left selected', await page.evaluate(() => { const t = [...document.querySelectorAll('.st-lab-out')].pop(); return document.activeElement === t && t.selectionStart === 0 && t.selectionEnd === t.value.length && t.value.length > 200; }));
  await closeModals(page);

  /* Last result survives a dismissed sheet */
  await openDev(page);
  check('Last result enabled after a recording', !(await page.locator('.st-lab-last').isDisabled()));
  await page.locator('.st-lab-last').scrollIntoViewIfNeeded();
  await page.locator('.st-lab-last').click();
  await sleep(350);
  check('Last result shows the same report', (await report(page)) === text);
  await closeModals(page);

  /* ---- I.render.perf present (a function), and the result waits for an open sheet to close ---- */
  await page.evaluate(() => {
    const L = IDOL.workbench.lab; L.ms = 500; L.settle = 0;
    let n = 0;
    window.__perf0 = IDOL.render.perf;
    IDOL.render.perf = () => { n++; return { builds: 10 * n, syncBuilds: n, megapixels: 1.25 * n, readBacks: 0, canvases: { sprite: 3 * n }, list: [1, 2], name: 'x' }; };
    L.start();
  });
  await sleep(150);
  const hold = await page.evaluate(() => { window.__hold = IDOL.ui.modal({ title: 'In the way', html: '<p>busy</p>' }); return true; });
  await sleep(1200);
  check('result waits while another sheet is open', hold && (await page.locator('.modal-title', { hasText: 'Performance lab' }).count()) === 0 && (await idle()).dot === 0);
  await page.evaluate(() => window.__hold.close());
  await waitReport(page, 4000);
  text = await report(page);
  check('report: I.render.perf counters as during / since load', /^renderer\s+I\.render\.perf/m.test(text) && /^ {2}builds {2}10 \/ 20$/m.test(text) && /^ {2}syncBuilds {2}1 \/ 2$/m.test(text) &&
    /^ {2}megapixels {2}1\.25 \/ 2\.50$/m.test(text) && /^ {2}canvases\.sprite {2}3 \/ 6$/m.test(text) && /^resets\s+0$/m.test(text) && /none seen/.test(text), (/renderer[^]*?(?=\nswitches)/.exec(text) || [''])[0].replace(/\n/g, ' ; '));
  await closeModals(page);

  /* ---- one short recording per switch, each with a real Rewind (or the event when the save cannot): the panel
     must close, the report must open and name that switch, also with CSS animations stopped ---- */
  await page.evaluate(() => { IDOL.render.perf = window.__perf0; const L = IDOL.workbench.lab; L.ms = 900; L.settle = 400; });
  const labels = { 'lab-nogears': 'hide the gear canvas', 'lab-nofx': 'hide the effects canvas', 'lab-nolist': 'hide the gear list', 'lab-noanim': 'stop css animations' };
  await page.evaluate(sw => sw.forEach(c => document.documentElement.classList.remove(c)), SW);
  for (const c of SW) {
    await openDev(page);
    const tg = page.locator('.st-lab-sw [data-lab="' + c + '"]');
    await tg.scrollIntoViewIfNeeded();
    await tg.click();
    await page.locator('.st-lab-rec').scrollIntoViewIfNeeded();
    await page.locator('.st-lab-rec').click();
    await sleep(700);
    const mid = await page.evaluate(() => ({ sheets: document.querySelectorAll('.modal-ov').length, dot: document.querySelectorAll('.st-lab-dot').length }));
    const real = await page.evaluate(() => { const I = IDOL; const ok = !!I.act(I.S, { k: 'rewind' }); if (!ok) I.emit('reset', { tier: 'rewind', gain: I.BN.ZERO }); return ok; });
    await waitReport(page, 6000);
    const t = await report(page);
    const sheets = await page.locator('.modal-ov:not(.out)').count();
    check('recording with ' + c + ' on', mid.sheets === 0 && mid.dot === 1 && sheets === 1 && new RegExp('^switches\\s+' + labels[c] + '$', 'm').test(t) &&
      /^resets\s+1$/m.test(t) && /^ {2}rewind at /m.test(t) && /^renderer\s+I\.render\.perf|^renderer\s+built-in/m.test(t),
      JSON.stringify(mid) + ' sheets ' + sheets + ' real rewind ' + real + ' ; ' + (/^switches.*$/m.exec(t) || [''])[0]);
    /* really on screen (Playwright's "visible" ignores opacity and transforms): matters most with animations stopped */
    const seen = () => page.evaluate(() => {
      const ov = [...document.querySelectorAll('.modal-ov:not(.out)')].pop(); if (!ov) return 'no sheet';
      const b = [...ov.querySelectorAll('.modal-btns .btn, .modal-x')].pop(), r = b.getBoundingClientRect();
      for (let e = b; e && e.nodeType === 1; e = e.parentElement) { const cs = getComputedStyle(e); if (+cs.opacity < 0.99 || cs.visibility !== 'visible' || cs.display === 'none') return 'hidden at ' + e.className + ' opacity ' + cs.opacity; }
      if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight || r.width < 20) return 'off screen ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(',');
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return hit && (hit === b || b.contains(hit)) ? 'ok' : 'covered by ' + (hit && hit.className);
    });
    const seenReport = await seen();
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'rec-' + c + '-report.png') });
    await closeModals(page);
    await openDev(page);
    const seenDev = await seen();
    const swHit = await page.evaluate(x => { const t = document.querySelector('.st-lab-sw [data-lab="' + x + '"]'); t.scrollIntoView({ block: 'center' }); const r = t.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (h === t || t.contains(h)) && t.getAttribute('aria-pressed') === 'true'; }, c);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'rec-' + c + '-panel.png') });
    check('report and panel really on screen, switch reachable (' + c + ')', seenReport === 'ok' && seenDev === 'ok' && swHit, seenReport + ' / ' + seenDev + ' / ' + swHit);
    await closeModals(page);
    check('after it: no sheet or dot left (' + c + ')', (await page.locator('.modal-ov').count()) === 0 && (await idle()).dot === 0);
    await page.evaluate(x => document.documentElement.classList.remove(x), c);
  }
  await page.evaluate(() => { document.documentElement.classList.add('lab-nofx'); const L = IDOL.workbench.lab; L.ms = 500; L.settle = 0; });

  /* ---- I.render.perf throwing: still a report ---- */
  expectErr = '[idol/settings lab counters]';
  await page.evaluate(() => { IDOL.render.perf = () => { throw new Error('boom'); }; IDOL.workbench.lab.start(); });
  await waitReport(page, 4000);
  text = await report(page);
  check('report survives a throwing I.render.perf', /^renderer\s+no counters available$/m.test(text) && /^recorded/m.test(text));
  await closeModals(page);
  expectErr = null;
  await page.evaluate(() => { if (window.__perf0 === undefined) delete IDOL.render.perf; else IDOL.render.perf = window.__perf0; });

  /* ---- reload: every switch off, nothing stored ---- */
  check('a switch is still on before the reload', await page.evaluate(() => document.documentElement.classList.contains('lab-nofx')));
  await page.evaluate(() => IDOL.save.store(IDOL.S, Date.now()));
  await page.reload();
  await page.waitForFunction(() => globalThis.IDOL && IDOL.S && document.querySelector('.mech-row'));
  await sleep(400);
  const re = await page.evaluate(sw => ({
    cls: document.documentElement.className, dot: document.querySelectorAll('.st-lab-dot').length,
    vis: ['#gears', '#fx', '.mech-gears'].map(s => getComputedStyle(document.querySelector(s)).visibility).join(),
    stored: Object.keys(localStorage).map(k => localStorage.getItem(k)).join('').indexOf('lab-') >= 0,
    last: IDOL.workbench.lab.last, ms: IDOL.workbench.lab.ms
  }), SW);
  check('after reload: all switches off, nothing stored', re.cls === '' && re.dot === 0 && re.vis === 'visible,visible,visible' && !re.stored && re.last === null && re.ms === 15000, JSON.stringify(re));
  check('layout after reload matches the start', (await rects(page)) === base);

  check('no console or page errors', errors.length === 0, errors.join(' || ').slice(0, 600));
  await browser.close();
  const failed = checks.filter(c => !c.ok);
  console.log((failed.length ? 'FAILED ' + failed.length + ' of ' : 'ok ') + checks.length + ' checks');
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
