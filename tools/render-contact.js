const {chromium}=require('playwright');
(async()=>{
  const b = await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell'});
  const p = await (await b.newContext({viewport:{width:800,height:800},deviceScaleFactor:3})).newPage();
  await p.goto('file:///home/shadows/repos/idol/tools/render-harness.html?sc=rest&w=780&h=780');
  await p.waitForFunction('window.__ready'); await p.evaluate(()=>window.advance(100));
  const bb = await (await p.$('#stage')).boundingBox();
  const pairs=[[0,1],[2,3],[5,6]]; const out=[];
  for (const [a,c] of pairs){ const [A,B]=await p.evaluate(([a,c])=>[IDOL.render.gearPos('main',a),IDOL.render.gearPos('main',c)],[a,c]);
    const mx=(A.x+B.x)/2, my=(A.y+B.y)/2, hw=70;
    out.push((await p.screenshot({clip:{x:bb.x+mx-hw,y:bb.y+my-hw,width:hw*2,height:hw*2}})).toString('base64')); }
  require('fs').writeFileSync('/tmp/contact.json',JSON.stringify(out)); await b.close();
})();
