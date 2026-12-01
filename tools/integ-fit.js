/* Stage fit: every owned gear's circle (gearPos x±r, y±r) must lie inside the gear canvas, for the main spiral
   with all 8 owned and for each body train with all gears owned, at three viewports. */
const { loadPW, open, shot } = require('./integ-lib');
(async () => {
  const { chromium } = loadPW();
  const b = await chromium.launch();
  for (const [w, h] of [[360, 640], [390, 844], [1280, 800]]) {
    const O = await open(b, { wait: 700, state: 'parts', vp: { width: w, height: h }, desktop: w > 800 });
    const { p, ev } = O;
    await ev(() => { const S = IDOL.S; Object.keys(S.trains).forEach(t => S.trains[t].forEach(g => { if (g.lvl < 3) g.lvl = 3; })); IDOL.dirty(S); });
    for (const t of ['main', 'heart', 'lungs', 'larm', 'rarm', 'legs', 'head']) {
      if (t === 'main') await ev(() => IDOL.ui.go('mech'));
      else await ev(t => IDOL.ui.go('automaton', t), t);
      await p.waitForTimeout(500);
      const r = await ev(t => {
        const cv = document.getElementById('gears'), W = cv.clientWidth, H = cv.clientHeight, out = [];
        const n = IDOL.S.trains[t].length;
        for (let i = 0; i < n; i++) {
          const g = IDOL.render.gearPos(t, i);
          if (!g) { out.push(i + ':null'); continue; }
          const m = Math.min(g.x - g.r, g.y - g.r, W - g.x - g.r, H - g.y - g.r);
          if (m < -1) out.push(i + ':' + Math.round(m) + 'px');
        }
        return { W, H, view: IDOL.view.train, out };
      }, t);
      console.log(w + 'x' + h, t, r.view, r.W + 'x' + r.H, r.out.length ? 'CLIPPED ' + r.out.join(' ') : 'fits');
      if (r.out.length && w === 390) await shot(p, 'fit-' + t);
    }
    await O.ctx.close();
  }
  await b.close();
})();
