const {chromium}=require('playwright');
(async()=>{
  const b = await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell'});
  const p = await (await b.newContext({viewport:{width:430,height:430},deviceScaleFactor:2})).newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message+(e.stack||'').split('\n').slice(0,3).join('|'))); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await p.goto('file:///home/shadows/repos/idol/tools/render-real.html'); await p.waitForFunction('window.__ready||false',null,{timeout:5000}).catch(()=>{});
  console.log(await p.evaluate(()=>window.run(20)).catch(e=>'run failed '+e.message));
  await (await p.$('#stage')).screenshot({path:'/home/shadows/repos/idol/tools/shots/render-real.png'});
  console.log(errs.join('\n')||'no errors'); await b.close();
})();
