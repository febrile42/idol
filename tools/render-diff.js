// Pixel diff of the gear canvas between two builds, in fixed scenes (dev only, never shipped).
//   node tools/render-diff.js <reference.html> <candidate.html> [outdir] [scene,...]
// Both builds run with the game's own frame loop stopped (requestAnimationFrame stubbed before boot), Math.random
// seeded, performance.now a deterministic counter (1 ms per call, so any time budget in the renderer is exercised
// the same way on every run), and the render quality S.q pinned to 1. Each scene sets up a state, then drives
// IDOL.render.draw(s, view, t, 16.667) itself and reads #gears pixels at chosen frames. Reports per scene/frame: max
// and mean per-channel difference and the % of pixels differing by more than 8/255 in any channel. Writes
// <scene>-<frame>-{ref,new,diff}.png (diff amplified x8) to outdir.
'use strict';
const fs = require('fs'), path = require('path');
const { loadPW } = require('./render-instr');
const { chromium } = loadPW();
const REF = process.argv[2], NEW = process.argv[3], OUT = process.argv[4] || 'render-diff-out';
const ONLY = process.argv[5] ? process.argv[5].split(',') : null;
if (!REF || !NEW) { console.error('usage: node tools/render-diff.js <reference.html> <candidate.html> [outdir] [scenes]'); process.exit(2); }

/* scene: setup (in page, gets I and s), view, warm frames, then optional change() and the frames to capture after it */
const LATE = `s.pawl=true;s.counts.rewinds=50;s.counts.overhauls=30;s.built=7;for(const t in s.trains)s.trains[t].forEach((g,i)=>{g.lvl=20+i;g.temper=t==='main'?4:0;});I.sim.addRes(s,'ticks',I.BN.from('1e120'));I.dirty(s);for(let k=0;k<400;k++)I.sim.step(s,0.05);`;
const SCENES = {
  fresh: { setup: ``, warm: 90, shots: [0] },
  early: { setup: `s.pawl=true;I.sim.addRes(s,'ticks',I.BN.from(1e4));for(let i=0;i<12;i++)I.act(s,{k:'gear',t:'main',i:0,n:1});I.dirty(s);`, warm: 90, shots: [0] },
  mid: {
    setup: `s.pawl=true;s.counts.rewinds=5;const T=[3,3,2,2,1,1,0,0],L=[40,30,30,22,18,9,4,0];s.trains.main.forEach((g,i)=>{g.lvl=L[i];g.temper=T[i];});I.dirty(s);for(let k=0;k<200;k++)I.sim.step(s,0.05);`,
    warm: 120, shots: [0, 7]
  },
  stariron: { setup: LATE + `s.overwind.active=15;s.overwind.charge=1;`, warm: 120, shots: [0, 11] },
  body: { setup: LATE + `s.trains.lungs.forEach((g,i)=>{g.lvl=3+i*4;});I.dirty(s);`, view: { train: 'lungs' }, warm: 120, shots: [0] },
  temper: {   // gear 2 (steel -> cobalt) with its neighbours slow: frames 0, ~83 ms and ~250 ms after the Temper
    setup: `s.pawl=true;const T=[2,1,1,1,0,0,0,0],L=[30,25,24,20,12,6,2,0];s.trains.main.forEach((g,i)=>{g.lvl=L[i];g.temper=T[i];});I.dirty(s);for(let k=0;k<100;k++)I.sim.step(s,0.05);`,
    warm: 90, change: `const g=s.trains.main[2];g.temper++;g.lvl=1;I.dirty(s);`, shots: [0, 5, 15, 40]
  },
  temperfast: {   // a blurred gear tempering (stariron from titanium) with the rest blurred too
    setup: LATE + `s.trains.main.forEach((g,i)=>{g.temper=i===1?3:4;});I.dirty(s);`,
    warm: 120, change: `const g=s.trains.main[1];g.temper=4;I.dirty(s);`, shots: [0, 5, 15, 40]
  },
  buy: {   // gears 4 and 5 bought: one was a silhouette, one a ghost (auto-buyers skip the silhouette)
    setup: `s.pawl=true;const T=[1,1,1,0,0,0,0,0],L=[30,25,20,14,0,0,0,0];s.trains.main.forEach((g,i)=>{g.lvl=L[i];g.temper=T[i];});I.dirty(s);for(let k=0;k<60;k++)I.sim.step(s,0.05);`,
    warm: 90, change: `s.trains.main[4].lvl=1;s.trains.main[5].lvl=1;s.trains.main[4].phase=0;s.trains.main[5].phase=0;I.dirty(s);`, shots: [0, 5, 15, 40]
  },
  buy2: {   // gears 5-7 bought at once; 7 is past the next to unlock (6), so its sprite was not built ahead: it keeps its ghost
    setup: `s.pawl=true;const T=[1,1,1,0,0,0,0,0],L=[30,25,20,14,12,0,0,0];s.trains.main.forEach((g,i)=>{g.lvl=L[i];g.temper=T[i];});I.dirty(s);for(let k=0;k<60;k++)I.sim.step(s,0.05);`,
    warm: 90, change: `[5,6,7].forEach(i=>{s.trains.main[i].lvl=12;s.trains.main[i].phase=0;});I.dirty(s);`, shots: [0, 5, 15, 40]
  },
  rewind: {
    setup: `s.pawl=true;s.counts.rewinds=30;s.counts.overhauls=5;s.built=4;I.sim.addRes(s,'reach',I.BN.from(1e6));I.sim.addRes(s,'cogs',I.BN.from(1e9));I.sim.addRes(s,'ticks',I.BN.from(100));s.workshop={mainspring:25,fineoil:15,jewels:12,finecut:10,hand:1,apprentice:1,wound:6};s.trains.main.forEach((g,i)=>{g.lvl=30+i;g.temper=4;});I.dirty(s);for(let k=0;k<100;k++)I.sim.step(s,0.05);`,
    warm: 90, change: `I.act(s,{k:'rewind'});`, shots: [0, 5, 15, 40]
  }
};

function initScript() {
  let seed = 12345;
  Math.random = function () { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let clk = 1000; performance.now = function () { return (clk += 1); };
  window.requestAnimationFrame = function () { return 0; };
  window.cancelAnimationFrame = function () {};
}

async function runScene(browser, file, name, sc) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(initScript);
  await p.goto('file://' + path.resolve(file)); await p.waitForTimeout(500);
  const frames = await p.evaluate(async ({ setup, view, warm, change, shots }) => {
    const I = IDOL, s = I.S, S = I.render._S;
    Object.defineProperty(S, 'q', { get: () => 1, set: () => {}, configurable: true });
    I.render.resize();
    s.golden.next = 1e9;
    (new Function('I', 's', setup))(I, s);
    const v = view || { train: 'main' };
    let t = 5000; const dt = 1000 / 60;
    const step = () => { t += dt; I.render.draw(s, v, t, dt); };
    for (let k = 0; k < warm; k++) step();
    const out = {}, cv = S.canvas, g = cv.getContext('2d');
    const grab = (k) => { const d = g.getImageData(0, 0, cv.width, cv.height).data; let bin = ''; const CH = 0x8000; for (let i = 0; i < d.length; i += CH) bin += String.fromCharCode.apply(null, d.subarray(i, i + CH)); out[k] = btoa(bin); };
    if (change) (new Function('I', 's', change))(I, s);
    const last = Math.max.apply(null, shots);
    for (let k = 0; k <= last; k++) { step(); if (shots.indexOf(k) >= 0) grab(k); }
    out.w = cv.width; out.h = cv.height; out.q = S.q;
    return out;
  }, { setup: sc.setup, view: sc.view, warm: sc.warm, change: sc.change || '', shots: sc.shots });
  await ctx.close();
  return { frames, errs };
}

async function savePng(page, file, w, h, buf) {
  const b64 = await page.evaluate(({ w, h, data }) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    const bin = atob(data), u = new Uint8ClampedArray(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    g.putImageData(new ImageData(u, w, h), 0, 0); return c.toDataURL('image/png').split(',')[1];
  }, { w, h, data: buf.toString('base64') });
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(); const pp = await browser.newPage();
  const rows = []; let worst = 0;
  for (const name of Object.keys(SCENES)) {
    if (ONLY && ONLY.indexOf(name) < 0) continue;
    const sc = SCENES[name];
    const A = await runScene(browser, REF, name, sc), B = await runScene(browser, NEW, name, sc);
    for (const k of sc.shots) {
      const a = Buffer.from(A.frames[k], 'base64'), b = Buffer.from(B.frames[k], 'base64'), w = A.frames.w, h = A.frames.h;
      const diff = Buffer.alloc(a.length); let max = 0, sum = 0, over = 0, any = 0;
      for (let i = 0; i < a.length; i += 4) {
        let pm = 0;
        for (let c = 0; c < 3; c++) { const d = Math.abs(a[i + c] - b[i + c]); sum += d; if (d > pm) pm = d; diff[i + c] = Math.min(255, d * 8); }
        diff[i + 3] = 255; if (pm > max) max = pm; if (pm > 8) over++; if (pm > 0) any++;
      }
      const npx = a.length / 4;
      const row = { scene: name, frame: k, q: A.frames.q + '/' + B.frames.q, max, mean: +(sum / (npx * 3)).toFixed(4), pctOver8: +(100 * over / npx).toFixed(3), pctAny: +(100 * any / npx).toFixed(2), errors: A.errs.length + B.errs.length };
      rows.push(row); if (max > worst) worst = max;
      const base = path.join(OUT, name + '-' + k);
      await savePng(pp, base + '-ref.png', w, h, a); await savePng(pp, base + '-new.png', w, h, b); await savePng(pp, base + '-diff.png', w, h, diff);
      console.log(JSON.stringify(row));
    }
    if (A.errs.length || B.errs.length) console.log('  errors', A.errs.slice(0, 2), B.errs.slice(0, 2));
  }
  await browser.close();
  console.log('worst max diff', worst);
})();
