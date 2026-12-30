// The Clocktower dial and its effects: shots and paint cost.
// NODE_PATH=... node tools/dial-shots.js <outdir> [dial|fx|strike|audio|perf ...]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const OUT = process.argv[2];
if (!OUT) { console.error('usage: node tools/dial-shots.js <outdir> [dial|fx|strike|audio|perf ...]'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const want = process.argv.slice(3);
const run = (n) => !want.length || want.includes(n);
const URL = 'file://' + path.join(__dirname, 'dial-harness.html');
const V = (o) => Object.assign({ hour: 0, built: 4, progress: 0, quarterPos: 0, quarterOpen: false, moon: null, swingT: 60 }, o);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function mk(w, h, dpr, q) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    await page.goto(URL + (q || ''));
    return page;
  }
  const shot = (p, n, clip) => p.screenshot({ path: path.join(OUT, n + '.png'), clip });
  if (run('dial')) {
    const views = {
      h0: V({ progress: 0.07, swingT: 0.42 }),
      h1: V({ hour: 1, progress: 0.38, swingT: 0.5 }),
      h3: V({ hour: 3, progress: 0.62, quarterOpen: true, quarterPos: 3, moon: { phase: 0.3, mult: 2 }, slots: [{ id: 'moonphase', wear: 0.4, strength: 0.7 }], swingT: 1.4 }),
      h4: V({ hour: 4, progress: 1, quarterOpen: true, quarterPos: 1, moon: { phase: 0.75 }, slots: [null], spare: true, swingT: 60 }),
      h12: V({ hour: 12, built: 12, quarterOpen: true, quarterPos: 2, moon: { phase: 0.5 }, slots: ['tourbillon', 'fusee', 'repeater'].map((id) => ({ id, wear: 1, strength: 1 })) }),
      bad: { hour: 2, moon: 0.05, progress: NaN }
    };
    for (const dpr of [2, 3]) {
      const p = await mk(360, 420, dpr);
      for (const k in views) { await p.evaluate((v) => H.dial(v, 0.4), views[k]); if (dpr === 2 || k === 'h3') await shot(p, `dial-${k}-x${dpr}`, { x: 0, y: 40, width: 360, height: 360 }); }
      await p.context().close();
    }
    const r = await mk(360, 420, 2, '?rm=1');
    await r.evaluate((v) => H.dial(v, 0.4), V({ hour: 2, progress: 0.5, swingT: 0.4 }));
    await shot(r, 'dial-rm');
    await r.context().close();
  }
  if (run('fx')) {
    const p = await mk(360, 760, 2);
    await p.evaluate((v) => H.dial(v, 0.4), V({ hour: 3, progress: 0.6, quarterOpen: true, quarterPos: 2, swingT: 0.4 }));
    for (const q of [false, true]) {
      await p.evaluate((q) => { H.step(6000); H.I.emit('swing', { strokes: H.I.BN.from(1234), quarter: q, n: 4 }); H.step(330); }, q);
      await shot(p, 'fx-' + (q ? 'quarter' : 'swing'));
    }
    await p.context().close();
  }
  if (run('strike')) {
    for (const [hour, times, q] of [[1, [0.9, 1.7, 2.05, 2.6, 3.6, 5.2], ''], [4, [2.3, 3.4, 4.95, 5.4, 7.5], ''], [5, [6.2, 7.6, 9], ''], [6, [7.2, 8.4, 9.6], ''], [7, [7, 9], ''], [8, [7, 9], ''], [12, [3, 6.3, 8.5], ''], [4, [2.4, 5.2, 7.5], '?rm=1'], [6, [9], '?rm=1'], [7, [9], '?rm=1']]) {
      const p = await mk(360, 760, 2, q);
      await p.evaluate((h) => { H.done = false; H.I.fx.strike(h, H.I.BN.from(150)).then(() => { H.done = true; }); }, hour);
      let at = 0;
      for (const T of times) { await p.evaluate((ms) => H.step(ms), (T - at) * 1000); at = T; await shot(p, `strike-${hour}${q ? '-rm' : ''}-${T}`); }
      await p.evaluate(() => H.step(9000));
      console.log('strike', hour, q, 'resolved', await p.evaluate(() => H.done), 'active', await p.evaluate(() => H.I.fx.cinematicActive()));
      await p.context().close();
    }
    // a tap in the middle of the bells ends the scene and the bells
    const p = await mk(360, 760, 2);
    console.log('skip:', JSON.stringify(await p.evaluate(() => {
      const I = H.I, tolls = [], play = I.audio.play; I.audio.play = (n) => { tolls.push(n); return play(n); };
      I.fx.strike(12, null); H.step(3000);
      document.getElementById('fx').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      const before = tolls.length; H.step(600);
      const active = I.fx.cinematicActive(); H.step(9000);
      return { before, after: tolls.length, active, pointer: document.getElementById('fx').style.pointerEvents };
    })));
    // muted and offline make nothing
    console.log('muted/offline:', JSON.stringify(await p.evaluate(() => {
      const I = H.I; H.step(3000);
      I.mute(() => { I.emit('swing', { quarter: true }); I.emit('strike', { hour: 1 }); });
      H.step(20); const muted = I.fx.stats(); I.S._offline = true; I.emit('swing', { quarter: true }); I.emit('strike', { hour: 1 }); delete I.S._offline; H.step(20);
      const off = I.fx.stats(); I.emit('swing', { quarter: true }); H.step(20);
      return { muted, off, heard: I.fx.stats() };
    })));
    await p.context().close();
  }
  if (run('audio')) {
    // each tower sound rendered offline: peak, loudness and length, beside the sounds they replace or follow
    const p = await mk(360, 420, 1);
    console.log('audio', JSON.stringify(await p.evaluate(async () => {
      const out = {}, list = [['swing'], ['quarter'], ['handset'], ['toll', { n: 1 }], ['toll', { last: true }], ['awaken'], ['lucid'], ['buy'], ['march', { id: 'whale' }], ['march', { id: 'moth' }], ['ninth'], ['deep'], ['deep', { done: true }]];
      for (const [n, o] of list) {
        const c = new OfflineAudioContext(2, 48000 * 10, 48000); H.I.audio._attach(c);
        const ok = H.I.audio.play(n, o), b = await c.startRendering(), d = b.getChannelData(0);
        let pk = 0, end = 0, best = 0, acc = 0;
        for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; if (a > 0.002) end = i; acc += d[i] * d[i]; if (i % 4800 === 4799) { best = Math.max(best, Math.sqrt(acc / 4800)); acc = 0; } }
        out[n + (o && o.last ? ' last' : '') + (o && o.done ? ' done' : '') + (o && o.id ? ' ' + o.id : '')] = { ok, peak: +pk.toFixed(3), rms: +best.toFixed(3), secs: +(end / 48000).toFixed(1) };
      }
      return out;
    }), null, 1));
    await p.context().close();
  }
  if (run('perf')) {
    const p = await mk(360, 760, 3);
    const cdp = await p.context().newCDPSession(p);
    for (const rate of [1, 6]) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate });
      console.log('cpu x' + rate, JSON.stringify(await p.evaluate((v) => {
        // getImageData forces the queued drawing to finish, so the numbers include raster
        const c = document.getElementById('dial'), sync = () => c.getContext('2d').getImageData(0, 0, 1, 1);
        const time = (f, n) => { const a = performance.now(); for (let i = 0; i < n; i++) f(i); sync(); return +((performance.now() - a) / n).toFixed(2); };
        H.dial(v, 0); sync(); H.I.dial.drop();
        const cold = time(() => H.dial(v, 0), 1);
        const newHour = time(() => H.dial(Object.assign({}, v, { hour: 2 }), 0), 1);
        H.dial(v, 0); sync();
        const frame = time((i) => H.dial(Object.assign({}, v, { swingT: i / 60 }), i / 60), 120);
        const a = performance.now(); for (let i = 0; i < 120; i++) H.dial(v, i / 60); const issue = +((performance.now() - a) / 120).toFixed(3);
        return { cold, newHour, frame, issueOnly: issue };
      }, V({ hour: 3, progress: 0.6, quarterOpen: true, quarterPos: 2, moon: { phase: 0.3 } }))));
    }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await p.context().close();
  }
  console.log('errors:', errors.length ? '\n' + errors.join('\n') : 'none');
  await browser.close();
})();
