const {chromium}=require('playwright');
(async()=>{
  const b = await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell'});
  const out=[];
  async function run(label, q, fn){
    const p = await (await b.newContext({viewport:{width:430,height:430},deviceScaleFactor:2})).newPage();
    const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errs.push(m.text())});
    await p.goto('file:///home/shadows/repos/idol/tools/render-harness.html?'+q);
    await p.waitForFunction('window.__ready');
    const r = fn? await p.evaluate(fn):null;
    out.push(label+': '+(errs.length?'ERRORS '+errs.join('|'):'ok')+' '+(r==null?'':JSON.stringify(r)));
    return p;
  }
  await run('nosim mid', 'sc=mid&nosim=1', ()=>{window.advance(800); return IDOL.render.gearPos('main',2);});
  await run('nosim full', 'sc=full&nosim=1', ()=>{window.advance(800);return 1});
  await run('reduced', 'sc=full', ()=>{S.settings.reducedMotion=true; window.advance(800);return 1});
  await run('spine', 'sc=train&train=heart', ()=>{ setView('spine'); window.advance(300); return [IDOL.render.gearPos('spine',0), IDOL.render.hit(100,100)]; });
  await run('unbuilt', 'sc=fresh', ()=>{ S.built=0; setView('lungs'); window.advance(300); return IDOL.render.hit(10,10);});
  await run('hit', 'sc=full', ()=>{ window.advance(100); const g=[0,1,7].map(i=>IDOL.render.gearPos('main',i)); return {g, h0:IDOL.render.hit(g[0].x,g[0].y), h7:IDOL.render.hit(g[2].x,g[2].y), miss:IDOL.render.hit(1,1)};});
  await run('resize', 'sc=mid', ()=>{ window.advance(100); document.getElementById('stage').style.setProperty('--w','300px'); document.getElementById('stage').style.setProperty('--h','500px'); IDOL.render.resize(); window.advance(200); return IDOL.render.gearPos('main',0);});
  await run('temper pop', 'sc=mid', ()=>{ window.advance(300); S.trains.main[5].lvl=3; window.advance(100); S.trains.main[0].temper=1; S.trains.main[0].lvl=5; window.advance(100); S.trains.main[0].lvl=6; window.advance(100); return 1;});
  console.log(out.join('\n')); await b.close();
})();
