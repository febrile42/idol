const {chromium}=require('playwright');
(async()=>{
  const b = await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell'});
  for (const [sc,dpr,w,h] of [['mid2',3,390,390],['full',3,390,390],['full',2,480,368],['metals',3,390,390]]) {
    const p = await (await b.newContext({viewport:{width:430,height:430},deviceScaleFactor:dpr})).newPage();
    const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
    await p.goto('file:///home/shadows/repos/idol/tools/render-harness.html?sc='+sc+'&w='+w+'&h='+h);
    await p.waitForFunction('window.__ready');
    const r = await p.evaluate(()=>{ const t0=performance.now(); window.advance(16.667); const first=performance.now()-t0; const t1=performance.now(); window.advance(16.667*300); const avg=(performance.now()-t1)/300;
      const S=IDOL.render._S; return {first:first.toFixed(1), avg:avg.toFixed(2), cachePx:S.cachePx, entries:S.cacheList.length}; });
    console.log(sc,'dpr',dpr,JSON.stringify(r), errs.join('|'));
  }
  await b.close();
})();
