/* A page the browser restores (Back, a reopened tab, an app brought back) shows the current release, and still loads offline.
   Runs the real deploy/public/sw.js against a stand-in page. node tools/check-update.js */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const sw = fs.readFileSync(path.join(__dirname, '..', 'deploy', 'public', 'sw.js'), 'utf8');
(async () => {
  let fail = 0, v = 'OLD', log = [];
  const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fail++; };
  const s = http.createServer((q, r) => {
    log.push(q.url);
    const type = q.url === '/sw.js' ? 'text/javascript' : q.url === '/' ? 'text/html' : 'text/plain';
    r.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache', etag: '"' + v + '"' });
    r.end(q.url === '/sw.js' ? sw : q.url === '/' ? '<title>' + v + '</title><script>navigator.serviceWorker.register("sw.js")</script>' : 'x');
  });
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  const url = 'http://localhost:' + s.address().port + '/';
  const b = await chromium.launch(), c = await b.newContext(), p = await c.newPage();
  await p.goto(url); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(300);
  await p.reload(); await p.goto(url + 'other');
  v = 'NEW'; log = [];
  await p.goBack(); await p.waitForTimeout(200);
  ok(await p.title() === 'NEW' && log.includes('/'), 'restored page: the new release, from the server (' + await p.title() + ' ' + JSON.stringify(log) + ')');
  await p.goto(url); ok(await p.title() === 'NEW', 'ordinary visit: the new release');
  await c.setOffline(true); await p.reload(); ok(await p.title() === 'NEW', 'offline: the kept copy');
  await b.close(); s.close();
  console.log(fail ? 'update: ' + fail + ' check(s) FAILED' : 'update: all checks passed');
  process.exit(fail ? 1 : 0);
})();
