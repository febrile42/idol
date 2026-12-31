/* A short absence shows a passing line; a long one shows the "While you were away" card. */
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), http = require('http');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  /* over http, as players get it: on a busy machine Chromium can open a file:// page with its localStorage still empty */
  const html = fs.readFileSync(path.resolve(__dirname, '../dist/idol.html'));
  const srv = http.createServer((q, r) => { const page = q.url === '/' || q.url[1] === '?'; r.writeHead(page ? 200 : 404, { 'content-type': 'text/html' }); r.end(page ? html : ''); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + srv.address().port + '/';
  let fail = 0;
  const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fail++; };
  await p.goto(url); await p.waitForFunction(() => window.IDOL && IDOL.S);
  /* ?away=ms moves the stored save's clock back before the game reads it. */
  await p.addInitScript(() => {
    const ms = Number(new URLSearchParams(location.search).get('away') || 0);
    if (!ms) return;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      try {
        const o = JSON.parse(localStorage.getItem(k));
        if (o && o.time && o.time.lastSeen) { o.time.lastSeen -= ms; o.time.lastSave -= ms; localStorage.setItem(k, JSON.stringify(o)); }
      } catch (e) {}
    }
  });
  /* want = what should come up: waited for, so a slow machine is not a failure. Nothing expected: give it time to appear, then look */
  async function away(secs, want) {
    await p.evaluate(() => IDOL.save.store(IDOL.S, Date.now()));
    await p.goto(url + '?away=' + secs * 1000); await p.waitForFunction(() => window.IDOL && IDOL.S);
    if (want) await p.waitForFunction((s) => new RegExp(s).test(document.body.innerText), want, { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(want ? 200 : 1200);
    return p.evaluate(() => ({ card: /While you were away/.test(document.body.innerText), line: /Away \d/.test(document.body.innerText) }));
  }
  await p.evaluate(() => { IDOL.S.res.ticks = IDOL.BN(1000); IDOL.act(IDOL.S, { k: 'pawl' }); });
  ok(await p.evaluate(() => IDOL.S.pawl === true), 'the mechanism runs by itself');
  let r = await away(45, 'Away \\d');  ok(!r.card && r.line, '45 s away: a passing line, no card ' + JSON.stringify(r));
  r = await away(5);       ok(!r.card && !r.line, '5 s away: nothing ' + JSON.stringify(r));
  r = await away(900, 'While you were away');     ok(r.card, '15 min away: the card ' + JSON.stringify(r));
  /* Lucid, the Pendulum on: a quarter of the swings, and the card says what they made */
  await p.evaluate(() => { const I = IDOL, s = I.S, B = I.BAL; s.lucid = true; s.built = 7; s.counts.awakens = 9; s.counts.rewinds = 9; B.DREAMS.forEach(d => { s.dreams.done[d.id] = true; }); B.CREATURES.forEach(c => { s.creatures[c.id] = true; });
    s.tower.hour = 3; s.tower.lastE = 400; s.tower.wheels.forEach(w => { w.lvl = 5; }); I.act(s, { k: 'pendSet', on: true }); s.tower.pend.run = 60; I.dirty(s); });
  r = await away(8 * 3600, 'swings of the tower'); const txt = await p.evaluate(() => document.body.innerText);
  ok(r.card && /12\d swings of the tower \(\+[^)]+ Strokes\)/.test(txt), '8 h away from the tower: ' + (/[^ ]+ swings of the tower[^.]*/.exec(txt) || ['no swings'])[0]);
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  await b.close();
  console.log(fail ? 'away: FAILED' : 'away: all checks passed'); process.exit(fail ? 1 : 0);
})();
