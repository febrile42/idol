/* Workshop Automation section, per-item auto-buyer model: early / late screenshots, jump button, console errors. */
const path = require('path');
const { chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const URL = 'file://' + path.join(__dirname, '..', 'dist', 'idol.html');
let fails = 0;
const check = (ok, m) => { console.log((ok ? '  ok   ' : '  FAIL ') + m); if (!ok) fails++; };
(async () => {
  const b = await chromium.launch();
  const errs = [];
  for (const [w, h] of [[360, 640], [390, 844]]) {
    for (const phase of ['early', 'late']) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
      const p = await ctx.newPage();
      p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`${w} ${phase}: ${m.text()}`); });
      p.on('pageerror', e => errs.push(`${w} ${phase} pageerror: ${e.message}`));
      await p.goto(URL); await p.waitForTimeout(700);
      await p.evaluate(phase => {
        const s = IDOL.S;
        s.counts.rewinds = 1; s.tot.cogs = IDOL.BN.from(50); s.res.cogs = IDOL.BN.from(50);
        if (phase === 'late') {
          s.built = 4; s.res.reach = IDOL.BN.from(1e40); s.counts.rewinds = 5; s.counts.overhauls = 3;
          s.autoOwn.gears[0] = s.autoOwn.gears[1] = s.autoOwn.gears[2] = true; s.autoOwn.globals.bell = true; s.autoOwn.globals.oil = true;
          s.workshop.hand = 1;
        }
      }, phase);
      await p.waitForTimeout(500);
      await p.evaluate(() => IDOL.ui.go('workshop')); await p.waitForTimeout(700);
      const info = await p.evaluate(() => {
        const M = IDOL.mods(IDOL.S);
        return { rows: [...document.querySelectorAll('.ws-arow')].filter(r => !r.hidden).map(r => r.getAttribute('data-auto')),
          txt: (document.querySelector('.ws-ainfo') || {}).innerText, tem: !!M.autoTemper, rew: !!M.autoRewind, ovh: !!M.autoOverhaul,
          sec: !document.querySelector('.ws-auto').hidden, btnH: document.querySelector('.ws-ainfo-go').getBoundingClientRect().height,
          over: document.querySelector('.ws-ainfo').scrollWidth > document.querySelector('.ws-ainfo').clientWidth };
      });
      console.log(w, phase, JSON.stringify(info));
      check(info.sec && info.rows[0] === 'fitted', `${w} ${phase}: info row first, section visible`);
      check(info.btnH >= 44 && !info.over, `${w} ${phase}: button >= 44px, no overflow`);
      if (phase === 'early') check(info.rows.length === 1, `${w} early: only the explanatory row (${info.rows})`);
      else check(['temper', 'rewind', 'overhaul'].every(k => info.rows.includes(k)) && !info.rows.includes('gears') && !info.rows.includes('globals'), `${w} late: temper/rewind/overhaul present, no gears/globals (${info.rows})`);
      if (phase === 'late') check(/5 of 12 fitted/.test(info.txt), 'late count text: ' + JSON.stringify(info.txt));
      await p.evaluate((phaseLate) => { document.querySelector('#toasts') && (document.querySelector('#toasts').style.display = 'none'); const a = document.querySelector('.ws-auto'); const pn = a.closest('.panel'); pn.scrollTop = phaseLate ? pn.scrollHeight : a.getBoundingClientRect().top - pn.getBoundingClientRect().top + pn.scrollTop - 60; }, phase === 'late');
      await p.waitForTimeout(400);
      await p.screenshot({ path: path.join(__dirname, 'shots', `autows-${phase}-${w}.png`) });
      if (phase === 'late') {
        await p.setViewportSize({ width: w, height: 1700 }); await p.waitForTimeout(400);
        await p.evaluate(() => { const a = document.querySelector('.ws-auto'), pn = a.closest('.panel'); pn.scrollTop = pn.scrollHeight; });
        await p.waitForTimeout(300);
        await p.screenshot({ path: path.join(__dirname, 'shots', `autows-section-${w}.png`) });
        await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300);
        const cards = await p.evaluate(() => [...document.querySelectorAll('.ws-item')].filter(c => /hand|apprentice/.test(c.getAttribute('data-id') || '')).map(c => c.innerText.replace(/\n+/g, ' | ')));
        console.log('cards', cards);
      }
      // jump
      const btn = await p.$('.ws-ainfo-go');
      await btn.scrollIntoViewIfNeeded();
      const bb = await btn.boundingBox();
      await p.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await p.waitForTimeout(600);
      const tab = await p.evaluate(() => IDOL.ui.tab);
      check(tab === 'mech', `${w} ${phase}: jump button went to the Mechanism tab (${tab})`);
      await ctx.close();
    }
  }
  await b.close();
  errs.forEach(e => console.log('  ERR ' + e));
  check(errs.length === 0, 'zero console errors');
  process.exit(fails ? 1 : 0);
})();
