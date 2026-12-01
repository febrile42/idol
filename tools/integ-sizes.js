/* Layout audit: each tab at 360x640, 390x844 and 1280x800 for a given saved state. Reports horizontal
   overflow, clipped text and tap targets under 44 px. Usage: node tools/integ-sizes.js <state|fresh> [w h] */
const { loadPW, open, shot, panelShot } = require('./integ-lib');
(async () => {
  const state = process.argv[2] || 'fresh';
  const sizes = process.argv[3] ? [[+process.argv[3], +process.argv[4]]] : [[360, 640], [1280, 800]];
  const { chromium } = loadPW();
  const b = await chromium.launch();
  for (const [w, h] of sizes) {
    const O = await open(b, { wait: 900, state: state === 'fresh' ? null : state, vp: { width: w, height: h }, desktop: w > 800 });
    const { p, errs, tab, ev } = O;
    const tabs = await ev(() => ['mech', 'workshop', 'automaton', 'menagerie', 'more'].filter(t => IDOL.ui.tabState(t)));
    for (const t of tabs) {
      await ev(t => IDOL.ui.go(t), t);
      await p.waitForTimeout(500);
      let subs = t === 'more' ? [1, 2] : [0];
      if (t === 'automaton') subs = [0].concat(await ev(() => IDOL.BAL.PARTS.slice(0, IDOL.S.built).map(x => x.id)));
      for (const sub of subs) {
        if (sub && t === 'more') { await ev(n => { const b = document.querySelectorAll('[data-panel=more] .seg button')[n - 1]; b && b.click(); }, sub); await p.waitForTimeout(400); }
        if (sub && t === 'automaton') { await ev(id => IDOL.ui.go('automaton', id), sub); await p.waitForTimeout(500); }
        const tag = state + '-' + w + '-' + t + (sub ? sub : '');
        await panelShot(p, 'size-' + tag);
        const rep = await ev(() => {
          const out = { over: [], small: [] };
          const panel = document.querySelector('.panel:not([hidden])');
          const roots = [document.getElementById('hud'), document.getElementById('tabbar'), panel];
          const desc = e => (e.className && e.className.baseVal === undefined ? '.' + String(e.className).trim().split(/\s+/).join('.') : e.tagName) + ' "' + (e.textContent || '').trim().slice(0, 30) + '"';
          roots.forEach(r => r && r.querySelectorAll('*').forEach(e => {
            if (!e.offsetParent && e !== r) return;
            const cs = getComputedStyle(e);
            if (cs.visibility === 'hidden' || +cs.opacity === 0) return;
            const hasText = Array.from(e.childNodes).some(n => n.nodeType === 3 && n.textContent.trim());
            if (hasText && e.scrollWidth > e.clientWidth + 1 && cs.overflow !== 'visible' && e.clientWidth > 0) out.over.push(desc(e) + ' ' + e.scrollWidth + '>' + e.clientWidth);
            const rr = e.getBoundingClientRect();
            if (hasText && rr.right > window.innerWidth + 1 && rr.width > 0) out.over.push('offscreen ' + desc(e) + ' right=' + Math.round(rr.right));
            const tapable = e.tagName === 'BUTTON' || e.getAttribute('role') === 'button' || e.tagName === 'INPUT' || e.tagName === 'SELECT' || e.tagName === 'TEXTAREA';
            if (tapable && rr.width > 0) {
              // a ::before hit-area extension counts (the .toggle trick)
              const bf = getComputedStyle(e, '::before');
              const ext = bf && bf.content !== 'none' && bf.position === 'absolute' ? 12 : 0;
              if (Math.min(rr.width, rr.height) + ext < 43.5) out.small.push(desc(e) + ' ' + Math.round(rr.width) + 'x' + Math.round(rr.height));
            }
          }));
          return out;
        });
        if (rep.over.length || rep.small.length) console.log(tag, JSON.stringify(rep, null, 1));
        else console.log(tag, 'clean');
      }
    }
    console.log(w + 'x' + h, 'ERRS', errs);
    await O.ctx.close();
  }
  await b.close();
})();
