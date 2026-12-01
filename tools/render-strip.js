const {chromium}=require('playwright');
(async()=>{
  const speeds=process.argv.slice(2); const n=8;
  const b = await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell'});
  const rows=[];
  for (const hs of speeds){
    const p = await (await b.newContext({viewport:{width:430,height:430},deviceScaleFactor:2})).newPage();
    p.on('pageerror',e=>console.log('pageerror',e.message));
    await p.goto('file:///home/shadows/repos/idol/tools/render-harness.html?sc=mid2&hs='+hs);
    await p.waitForFunction('window.__ready');
    await p.evaluate(()=>window.advance(500));
    const pos = await p.evaluate(()=>IDOL.render.gearPos('main',0));
    const bb = await (await p.$('#stage')).boundingBox();
    const frames=[];
    for(let k=0;k<n;k++){ await p.evaluate(()=>window.advance(16.667)); frames.push(await p.screenshot({clip:{x:bb.x+pos.x-45,y:bb.y+pos.y-45,width:90,height:90}})); }
    rows.push(frames);
  }
  require('fs').writeFileSync('/tmp/strip.json',JSON.stringify(rows.map(r=>r.map(f=>f.toString('base64')))));
  await b.close();
})();
