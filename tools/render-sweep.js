const {chromium}=require('playwright');
(async()=>{
  const b = await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell'});
  const p = await (await b.newContext({viewport:{width:430,height:600},deviceScaleFactor:2})).newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await p.goto('file:///home/shadows/repos/idol/tools/render-harness.html?sc=rest&w=390&h=390');
  await p.waitForFunction('window.__ready');
  const r = await p.evaluate(()=>{ const S=IDOL.render._S, sigs={}, pos=[];
    for(let h=360;h<=400;h+=2){ document.getElementById('stage').style.setProperty('--h',h+'px'); IDOL.render.resize(); window.advance(32); const sig=S.dirs.main.ph.map(x=>x.toFixed(3)).join(','); sigs[sig]=(sigs[sig]||0)+1; const g=IDOL.render.gearPos('main',0); pos.push(Math.round(g.x)+','+Math.round(g.y)+'/'+Math.round(g.r)); }
    document.getElementById('stage').style.setProperty('--h','390px'); IDOL.render.resize();
    const b0=S.builds; IDOL.render.resize(); IDOL.render.resize(); window.advance(32);
    return {uniqueDirectionSets:Object.keys(sigs).length, heartTrail:pos.join(' '), rebuildOnNoopResize:S.builds-b0}; });
  console.log(JSON.stringify(r)); console.log(errs.join('|')||'no errors'); await b.close();
})();
