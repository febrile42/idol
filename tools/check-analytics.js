/* Play statistics: the live host sends the events in EVENTS.md, any other host sends nothing. Every request is answered here;
   nothing reaches the real site. node tools/check-analytics.js   (TRACKER=file runs a real copy of Umami's script.js) */
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const html = fs.readFileSync(path.resolve(__dirname, '../dist/idol.html'), 'utf8');
/* a stand-in for the tracker: a page view on load, and track() posts like the real one */
const stub = `(()=>{const send=p=>fetch('/u/api/send',{method:'POST',body:JSON.stringify({type:'event',payload:p})}).then(()=>{});
window.umami={track:(name,data)=>send(name?{name,data}:{})};send({});})();`;
const tracker = process.env.TRACKER ? fs.readFileSync(process.env.TRACKER, 'utf8') : stub;
(async () => {
  let fail = 0;
  const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fail++; };
  const b = await chromium.launch();
  async function visit(origin, mode) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const v = { c, sent: [], u: 0, errs: [] };
    await c.route('**/*', async (r) => {
      const u = new URL(r.request().url());
      if (u.pathname.startsWith('/u/')) v.u++;
      if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: html });
      if (u.pathname === '/u/script.js' && mode !== 'blocked') return r.fulfill({ contentType: 'text/javascript', body: tracker });
      if (u.pathname === '/u/api/send') { v.sent.push(r.request().postDataJSON().payload); return r.fulfill({ json: { cache: 'x' } }); }
      return r.fulfill({ status: 404, body: '' });
    });
    v.p = await c.newPage();
    v.p.on('pageerror', e => v.errs.push(String(e)));
    await v.p.clock.install();
    v.open = async () => { await v.p.goto(origin + '/'); await v.p.waitForFunction(() => window.IDOL && IDOL.S); await v.p.clock.runFor(500); await v.p.waitForTimeout(300); };
    v.pass = async (ms) => { await v.p.clock.runFor(ms); await v.p.waitForTimeout(200); };
    v.named = (n) => v.sent.filter(e => e.name === n).map(e => e.data);
    await v.open();
    return v;
  }
  const same = (a, b2) => JSON.stringify(a) === JSON.stringify(b2);

  /* the visits do not depend on each other, so they run side by side */
  async function player() {
  const v = await visit('https://idol.joshgister.com');
  ok(v.sent.filter(e => !e.name).length === 1, 'one page view');
  ok(v.named('game-open').length === 1 && v.named('game-open')[0].save === 'new', 'game-open, new save ' + JSON.stringify(v.named('game-open')));
  await v.pass(65000);
  ok(same(v.named('play-time'), [{ minutes: 1 }]), 'play-time at 1 minute ' + JSON.stringify(v.named('play-time')));
  await v.p.evaluate(() => {
    const I = IDOL, s = I.S;
    s.time.played = 7300; s.counts.rewinds = 1; I.emit('reset', { tier: 'rewind' });
    s.counts.rewinds = 2; I.emit('reset', { tier: 'rewind' });
    s.counts.overhauls = 1; I.emit('reset', { tier: 'overhaul' });
    s.res.blueprints = I.BN.from(1e6); I.act(s, { k: 'build' }); I.act(s, { k: 'build' });
    s.journeys.done.j1 = true;                       // as time away does it: no event
  });
  await v.pass(16000);
  ok(same(v.named('first-rewind'), [{ hours: 2 }]), 'first-rewind once ' + JSON.stringify(v.named('first-rewind')));
  ok(v.named('first-overhaul').length === 1, 'first-overhaul once');
  ok(same(v.named('part-built').map(d => d.part), ['heart', 'lungs']), 'part-built heart, lungs');
  ok(same(v.named('journey-done').map(d => d.id), ['j1']), 'journey-done, though its event was muted');
  await v.p.evaluate(() => {
    const I = IDOL, s = I.S;
    for (let n = 1; n <= 12; n++) { s.counts.awakens = n; s.built = 0; I.emit('reset', { tier: 'awaken' }); }
    s.res.blueprints = I.BN.from(1e6); I.act(s, { k: 'build' });
    s.dreams.done.d3 = true; I.emit('challenge', { type: 'done', kind: 'dream', id: 'd3' });
    s.lucid = true; I.emit('lucid'); I.emit('lucid');
  });
  await v.pass(200);
  ok(same(v.named('awaken').map(d => d.n), [1, 2, 3, 5, 10]), 'awaken at sparse marks ' + JSON.stringify(v.named('awaken').map(d => d.n)));
  ok(v.named('part-built').length === 2, 'rebuilding after an Awaken is not counted');
  ok(v.named('dream-done').length === 1 && v.named('lucid').length === 1, 'dream-done and lucid once');
  /* a deeper Dream (Hour VIII), started and cleared by the game itself */
  const before = v.sent.length;
  const deep = await v.p.evaluate(() => {
    const I = IDOL, s = I.S, seen = [], d = I.BAL.DREAMS.find(x => x.id === 'd3');
    s.tower.hour = I.BAL.TOWER.DEEP_HOUR; s.tower.ninth.lvl = 1; I.dirty(s);
    I.on('challenge', e => seen.push(e));
    I.act(s, { k: 'dream', id: d.id });
    s.tot.ticksAwaken = I.BN.pow10(d.deep.goalE + 1); I.sim.advance(s, 0.05);
    return { cleared: !!s.dreams.deep.d3, ev: seen.map(e => e.type + ':' + !!e.deep) };
  });
  await v.pass(16000);
  ok(deep.cleared && same(deep.ev, ['start:true', 'done:true']) && v.named('dream-done').length === 1 && !v.sent.slice(before).some(e => e.name !== 'play-time'), 'a deeper clear sends nothing ' + JSON.stringify(deep));
  await v.p.evaluate(() => IDOL.save.store(IDOL.S, Date.now()));
  let n = v.sent.length;
  await v.p.clock.fastForward(45 * 60000); await v.pass(16000);
  let more = v.sent.slice(n);
  ok(more.filter(e => !e.name).length === 1 && more.filter(e => e.name === 'game-open').length === 1, 'back after 45 minutes: a new visit');
  ok(!more.some(e => e.name === 'play-time'), 'the 45 minutes are not play time');
  n = v.sent.length; await v.open(); more = v.sent.slice(n);
  ok(more.length === 2 && more.some(e => e.name === 'game-open' && e.data.save === 'returning'), 'reload: returning, and no milestone sent again ' + JSON.stringify(more.map(e => e.name)));
  n = v.sent.length;
  await v.p.evaluate(() => { IDOL.S.dev.speed = 100; IDOL.S.journeys.done.j2 = true; }); await v.pass(65000);
  ok(v.sent.length === n, 'the dev speed-up silences the visit');
  ok(!v.errs.length, 'no page errors ' + JSON.stringify(v.errs));
  await v.c.close();
  }
  async function blocked() {
    const v = await visit('https://idol.joshgister.com', 'blocked'); await v.pass(16000);
    ok(!v.sent.length && !v.errs.length && await v.p.evaluate(() => IDOL.S.time.played > 0), 'tracker blocked: the game plays on, nothing sent');
    await v.c.close();
  }
  async function elsewhere(o) {
    const v = await visit(o); await v.pass(16000);
    ok(v.u === 0, o + ': no request');
    await v.c.close();
  }
  await Promise.all([player(), blocked(), elsewhere('https://idol-staging.joshgister.com'), elsewhere('http://localhost')]);
  await b.close();
  console.log(fail ? 'analytics: ' + fail + ' check(s) FAILED' : 'analytics: all checks passed');
  process.exit(fail ? 1 : 0);
})();
