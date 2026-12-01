const { chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); const errs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
  p.on('pageerror', e => errs.push('pageerror ' + e.message));
  await p.goto('file://' + path.join(__dirname, 'automaton-harness.html') + '#built=1&bp=30&pulse=500&toh=2e41&oh=0&steam=300');
  await p.waitForTimeout(500);
  await p.evaluate(() => IDOL.ui.go('automaton')); await p.waitForTimeout(500);
  const st = () => p.evaluate(() => ({ built: IDOL.S.built, bp: IDOL.S.res.blueprints.toString(), view: IDOL.view.train, ohc: IDOL.S.seen['am:ohc'], chips: [...document.querySelectorAll('.am-chip')].map(c => c.className.replace('am-chip ', '')).join('|') }));
  console.log('start', JSON.stringify(await st()));
  // tap next chip (lungs) to build
  await p.tap('.am-chip[data-part=lungs]'); await p.waitForTimeout(400);
  console.log('after build tap', JSON.stringify(await st()));
  await p.screenshot({ path: path.join(__dirname, 'shots', 'automaton-cinematic.png') });
  await p.evaluate(() => IDOL.fx.skipCinematic && IDOL.fx.skipCinematic()); await p.waitForTimeout(3500);
  console.log('after cine', JSON.stringify(await st()));
  // tap built heart
  await p.evaluate(() => { document.querySelector('.panel[data-panel=automaton]').scrollTop = 600; });
  await p.tap('.am-chip[data-part=heart]'); await p.waitForTimeout(500);
  console.log('part open', JSON.stringify(await st()));
  await p.tap('.am-ch[data-i="0"]'); await p.waitForTimeout(200);
  console.log('chamber', await p.evaluate(() => IDOL.S.chambers.join(',')));
  await p.tap('.am-back'); await p.waitForTimeout(400);
  console.log('back', JSON.stringify(await st()));
  // overhaul confirm
  await p.evaluate(() => { document.querySelector('.panel[data-panel=automaton]').scrollTop = 0; });
  await p.tap('.am-oh-btn'); await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(__dirname, 'shots', 'automaton-confirm.png') });
  await p.tap('.modal-btns .btn.danger'); await p.waitForTimeout(600);
  console.log('after overhaul', JSON.stringify(await st()));
  // locked tap, unaffordable tap
  await p.tap('.am-chip[data-part=legs]'); await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(__dirname, 'shots', 'automaton-toast.png') });
  // go away and back with part open
  await p.evaluate(() => IDOL.ui.panels.automaton.go('heart')); await p.waitForTimeout(300);
  await p.evaluate(() => IDOL.ui.go('mech')); await p.waitForTimeout(300);
  console.log('mech', await p.evaluate(() => IDOL.view.train));
  await p.evaluate(() => IDOL.ui.go('automaton')); await p.waitForTimeout(300);
  console.log('return', await p.evaluate(() => IDOL.view.train));
  console.log(errs.length ? errs.join('\n') : 'no console errors');
  await b.close();
})();
