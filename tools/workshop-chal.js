const { chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
  p.on('pageerror', e => errs.push('pageerror ' + e.message));
  await p.goto('file://' + path.join(__dirname, 'workshop-harness.html') + '#mid');
  await p.waitForTimeout(600);
  await p.addStyleTag({ content: '#toasts{display:none!important}' });
  await p.evaluate(() => { IDOL.S.journeys.active = 'j6'; IDOL.S.tot.ticksOverhaul = IDOL.BN.ZERO; IDOL.dirty(IDOL.S); IDOL.ui.go('workshop');  });
  await p.waitForTimeout(700);
  const pe = await p.$('#panel');
  await pe.screenshot({ path: path.join(__dirname, 'shots/workshop-chal-0.png') });
  await p.evaluate(() => { const e = document.querySelector('.panel[data-panel=workshop]'); e.scrollTop = e.scrollHeight; });
  await p.waitForTimeout(300);
  await pe.screenshot({ path: path.join(__dirname, 'shots/workshop-chal-1.png') });
  // narrow phone
  await p.setViewportSize({ width: 320, height: 640 });
  await p.waitForTimeout(500);
  await p.evaluate(() => { document.querySelector('.panel[data-panel=workshop]').scrollTop = 420; });
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(__dirname, 'shots/workshop-narrow.png') });
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
