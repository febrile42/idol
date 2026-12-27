/* A short absence shows a passing line; a long one shows the "While you were away" card. */
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  const url = 'file://' + path.resolve(__dirname, '../dist/idol.html');
  let fail = 0;
  const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fail++; };
  await p.goto(url); await p.waitForFunction(() => window.IDOL && IDOL.S);
  /* on the next load only, move the stored save's clock back before the game reads it */
  await p.addInitScript(() => {
    const ms = Number(sessionStorage.getItem('awayMs') || 0);
    if (!ms) return;
    sessionStorage.removeItem('awayMs');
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
    await p.evaluate((ms) => { IDOL.save.store(IDOL.S, Date.now()); sessionStorage.setItem('awayMs', String(ms)); }, secs * 1000);
    await p.reload(); await p.waitForFunction(() => window.IDOL && IDOL.S);
    if (want) await p.waitForFunction((s) => new RegExp(s).test(document.body.innerText), want, { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(want ? 200 : 1200);
    return p.evaluate(() => ({ card: /While you were away/.test(document.body.innerText), line: /Away \d/.test(document.body.innerText) }));
  }
  await p.evaluate(() => { IDOL.S.res.ticks = IDOL.BN(1000); IDOL.act(IDOL.S, { k: 'pawl' }); });
  ok(await p.evaluate(() => IDOL.S.pawl === true), 'the mechanism runs by itself');
  let r = await away(45, 'Away \\d');  ok(!r.card && r.line, '45 s away: a passing line, no card ' + JSON.stringify(r));
  r = await away(5);       ok(!r.card && !r.line, '5 s away: nothing ' + JSON.stringify(r));
  r = await away(900, 'While you were away');     ok(r.card, '15 min away: the card ' + JSON.stringify(r));
  ok(!errs.length, 'no page errors ' + JSON.stringify(errs));
  await b.close();
  console.log(fail ? 'away: FAILED' : 'away: all checks passed'); process.exit(fail ? 1 : 0);
})();
