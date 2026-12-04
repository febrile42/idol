// CPU profile of the 6 s after a Rewind: inclusive time of the render functions, and self time of the top natives.
//   node tools/prof-rewind-cpu.js [file] [throttle] [pinQ]
const path = require('path'); const { loadPW, initScript, pinQ } = require('./render-instr');
const { chromium } = loadPW();
const FILE = process.argv[2] || 'dist/idol.html', THR = +(process.argv[3] || 1), PIN = process.argv[4];
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, hasTouch: true, isMobile: true }); const p = await c.newPage();
  const cdp = await c.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: THR });
  await p.addInitScript(initScript);
  await p.goto('file://' + path.resolve(FILE)); await p.waitForTimeout(700); await pinQ(p, PIN);
  await p.evaluate(() => {
    const I = IDOL, s = I.S; s.pawl = true; s.counts.rewinds = 30; s.counts.overhauls = 5; s.built = 4; I.sim.addRes(s, 'reach', I.BN.from(1e6)); I.sim.addRes(s, 'cogs', I.BN.from(1e9)); I.sim.addRes(s, 'ticks', I.BN.from(100));
    for (let i = 0; i < 8; i++)s.autoOwn.gears[i] = true;['bell', 'ratchet', 'oil', 'esc'].forEach(id => s.autoOwn.globals[id] = true); s.workshop = { mainspring: 25, fineoil: 15, jewels: 12, finecut: 10, hand: 1, apprentice: 1, wound: 6 }; s.golden.next = 9999; I.dirty(s);
    for (let k = 0; k < 20 * 240; k++)I.sim.step(s, 0.05);
  });
  await p.waitForTimeout(3000);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await p.evaluate(() => IDOL.act(IDOL.S, { k: 'rewind' }));
  await cdp.send('Profiler.start'); await p.waitForTimeout(6000); const { profile } = await cdp.send('Profiler.stop');
  const byId = {}; profile.nodes.forEach(n => byId[n.id] = n); const parent = {}; profile.nodes.forEach(n => (n.children || []).forEach(ch => parent[ch] = n.id));
  const incl = {}, self = {}; let total = 0; const dt = profile.timeDeltas, sm = profile.samples;
  for (let i = 0; i < sm.length; i++) {
    const d = dt[i] / 1000; total += d; let n = byId[sm[i]]; const f0 = n.callFrame; const sk = f0.functionName || '(anon)'; self[sk] = (self[sk] || 0) + d;
    const seen = new Set(); while (n) { const k = n.callFrame.functionName || '(anon)'; if (!seen.has(k)) { seen.add(k); incl[k] = (incl[k] || 0) + d; } n = byId[parent[n.id]]; }
  }
  const pick = ['draw', 'drawGear', 'blit', 'drawPips', 'getShadow', 'getJewel', 'getStreaks', 'getLight', 'updateGearState', 'drawGuide', 'drawOverwind', 'drawOverwindFx', 'getSprite', 'buildSprite', 'buildBlur', 'bakeDim', 'composeCrisp', 'composeBlur', 'composeBlitCrisp', 'drawStars', 'prewarm', 'runJobs', 'stepJob', 'finishJob', 'gearCache', 'cacheAdd', 'rebuild', 'resize', 'step', 'frame'];
  console.log(FILE, 'x' + THR, 'pinQ', PIN || 'no', 'total', total.toFixed(0), 'ms');
  pick.forEach(k => incl[k] && console.log('  incl', k.padEnd(18), incl[k].toFixed(0).padStart(6), 'ms'));
  Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([k, v]) => console.log('  self', k.padEnd(18), v.toFixed(0).padStart(6), 'ms'));
  await b.close();
})();
