const {chromium}=require('playwright');
(async()=>{
  const b = await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell'});
  for (const [sc,dpr,step] of [['full',3,16.667],['mid',1,33.3],['full',3,33.3]]) {
    const p = await (await b.newContext({viewport:{width:430,height:430},deviceScaleFactor:dpr})).newPage();
    const errs=[]; p.on('pageerror',e=>errs.push(e.message));
    await p.goto('file:///home/shadows/repos/idol/tools/render-harness.html?sc='+sc);
    await p.waitForFunction('window.__ready');
    const r = await p.evaluate((step)=>{ const S=IDOL.render._S; window.advance(8000,step); return {q:S.q, dpr:S.dpr, avgDrawMs:+S.avg.toFixed(2)}; }, step);
    console.log(sc,'dpr',dpr,'step',step,JSON.stringify(r),errs.join('|'));
  }
  await b.close();
})();
