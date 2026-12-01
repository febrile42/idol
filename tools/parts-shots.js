const { chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const files = fs.readdirSync(path.join(root, 'src')).sort();
const hasHost = files.includes('34-automaton.js');
const scripts = files.filter(f => f.endsWith('.js') && (process.env.HOST ? true : f !== '34-automaton.js'));
const idx = scripts.indexOf('99-main.js');
const list = scripts.slice(0, idx).map(f => '../src/' + f).concat(['parts-mock.js', '../src/99-main.js']);
const css = files.filter(f => f.endsWith('.css')).map(f => `<link rel="stylesheet" href="../src/${f}">`).join('\n');
let html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8').replace('<!--CSS-->', css).replace('<!--JS-->', list.map(s => `<script src="${s}"></script>`).join('\n'));
fs.writeFileSync(path.join(__dirname, 'parts-harness.html'), html);
const url = 'file://' + path.join(__dirname, 'parts-harness.html');
const out = n => path.join(__dirname, 'shots', 'parts-' + n + '.png');

const SCEN = {
  'legs-early': `I.sim.addRes(s,'miles',BN.from(14)); s.res.miles=BN.from(14);`,
  'legs-adv': `s.res.miles=BN.from('3e12'); s.journeys.done={j1:true,j2:true}; s.journeys.active='j3'; s.tot.ticksOverhaul=BN.from('1e17');`,
  'legs-ready': `s.res.miles=BN.from('3e12'); s.journeys.done={j1:true};`,
  'spine-early': `s.counts.overhauls=3;`,
  'spine-adv': `s.counts.overhauls=47;`,
  'spine-whole': `s.counts.overhauls=130;`,
  'head-early': `s.res.thought=BN.from(250); s.mind={m1:true};`,
  'head-adv': `s.res.thought=BN.from('4e9'); s.mind={m1:true,m2:true,m3:true,m4:true,m5:true,m6:true,m7:true,m8:true,m9:true};`
};
(async () => {
  const b = await chromium.launch();
  const errs = [];
  async function open(w, h, scen, touch) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, hasTouch: !!touch, isMobile: !!touch });
    const p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(scen + ' console: ' + m.text() + ' @' + (m.location().url || '').split('/').pop()); });
    p.on('pageerror', e => errs.push(scen + ' pageerror: ' + e.message));
    await p.goto(url);
    await p.waitForTimeout(500);
    const part = scen.split('-')[0];
    await p.evaluate(({ code, part }) => {
      const I = IDOL, BN = I.BN, s = I.S;
      s.dev.speed = 0; s.built = 7; s.seen['tab:automaton'] = true;
      eval(code);
      I.dirty(s);
      I.ui.go('automaton');
      I.ui.panels.automaton.go(part);
      I.ui.update(s);
    }, { code: SCEN[scen], part });
    await p.waitForTimeout(1300);
    return p;
  }
  const only = process.argv[2];
  const tall = process.env.TALL; // unclip panel to see whole view
  for (const scen of Object.keys(SCEN)) {
    if (only && !scen.startsWith(only)) continue;
    const p = await open(390, 844, scen, true);
    await p.screenshot({ path: out(scen + '-vp') });
    // whole view: grow viewport via panel unclip
    const full = await p.evaluate(() => {
      const pe = document.querySelector('.panel[data-panel=automaton]');
      return pe.scrollHeight;
    });
    await p.setViewportSize({ width: 390, height: Math.min(4000, 844 - 450 + full + 80) });
    await p.waitForTimeout(500);
    await p.screenshot({ path: out(scen + '-full') });
    await p.close();
  }
  if (!only || only === 'desk') {
    for (const scen of ['legs-adv', 'spine-adv', 'head-adv']) {
      const p = await open(1280, 800, scen, false);
      await p.screenshot({ path: out(scen + '-desk') });
      await p.close();
    }
  }
  console.log(errs.length ? errs.join('\n') : 'no console errors', hasHost ? '(host present)' : '(stub host)');
  await b.close();
})();
