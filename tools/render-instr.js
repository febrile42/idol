// Shared render instrumentation for the profiling scripts (dev only, never shipped).
//   initScript: counts canvases created, tracks pixels held by every live offscreen canvas (a killed canvas,
//     width 0, holds none), and, when window.__mpOn is set, drawImage calls and destination megapixels split by
//     target canvas (the visible ones by id, everything else "offscreen").
//   pinQ(page, q): pins the render quality governor (IDOL.render._S.q) so runs compare like with like.
//   Playwright: NODE_PATH=/path/to/node_modules, or PW=/path/to/node_modules/playwright.
'use strict';
function loadPW() {
  const tries = ['playwright', process.env.PW, '/home/shadows/.gstack/repos/gstack/node_modules/playwright'];
  for (const t of tries) { if (!t) continue; try { return require(t); } catch (e) { /* next */ } }
  throw new Error('playwright not found (set NODE_PATH or PW)');
}
function initScript() {
  window.__cc = 0; window.__cvs = []; window.__mpOn = false; window.__d = {}; window.__peakPx = 0;
  const oc = Document.prototype.createElement;
  Document.prototype.createElement = function (t) {
    const el = oc.apply(this, arguments);
    if (String(t).toLowerCase() === 'canvas') { window.__cc++; window.__cvs.push(el); }
    return el;
  };
  window.__heldPx = function () {   // pixels held by offscreen canvases (not in the document)
    let px = 0;
    for (const c of window.__cvs) if (!c.isConnected) px += c.width * c.height;
    if (px > window.__peakPx) window.__peakPx = px;
    return px;
  };
  const P = CanvasRenderingContext2D.prototype, di = P.drawImage;
  P.drawImage = function (img) {
    if (window.__mpOn) {
      const a = arguments; let w, h;
      if (a.length >= 9) { w = a[7]; h = a[8]; } else if (a.length >= 5) { w = a[3]; h = a[4]; } else { w = img.width; h = img.height; }
      const m = this.getTransform(), sx = Math.hypot(m.a, m.b), sy = Math.hypot(m.c, m.d);
      const id = this.canvas.id || 'offscreen', r = (window.__d[id] = window.__d[id] || { n: 0, mp: 0 });
      r.n++; r.mp += Math.abs(w * sx * h * sy) / 1e6;
    }
    return di.apply(this, arguments);
  };
}
async function pinQ(page, q) {
  if (q == null || q === '' || isNaN(+q)) return;
  await page.evaluate((Q) => {
    const S = IDOL.render._S;
    Object.defineProperty(S, 'q', { get: () => Q, set: () => {}, configurable: true });
    IDOL.render.resize();
  }, +q);
}
module.exports = { loadPW, initScript, pinQ };
