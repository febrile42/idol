// usage: node shot.js name "query" [w h dpr] [ms]
const {chromium}=require('playwright');
(async()=>{
  const [,, name, query, W='390', H='390', DPR='2', MS='600'] = process.argv;
  const b = await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell'});
  const ctx = await b.newContext({viewport:(process.env.VP?{width:+process.env.VP.split(',')[0],height:+process.env.VP.split(',')[1]}:{width:+W<480?+W:+W+20,height:+H+40}),deviceScaleFactor:+DPR,hasTouch:true});
  const p = await ctx.newPage(); const errs=[];
  p.on('console',m=>{ if(m.type()==='error'||m.type()==='warning') errs.push('console.'+m.type()+': '+m.text()); });
  p.on('pageerror',e=>errs.push('pageerror: '+e.message+(e.stack?'\n'+e.stack.split('\n').slice(0,4).join('\n'):'')));
  await p.goto('file:///home/shadows/repos/idol/tools/render-harness.html?w='+W+'&h='+H+'&'+query);
  await p.waitForFunction('window.__ready');
  const t0=Date.now();
  await p.evaluate(ms=>window.advance(ms), +MS);
  const dt=Date.now()-t0;
  const el = await p.$('#stage');
  const opts={path:'/home/shadows/repos/idol/tools/shots/render-'+name+'.png'}; if(process.env.CLIP){const c=process.env.CLIP.split(',').map(Number);const bb=await el.boundingBox();opts.clip={x:bb.x+c[0],y:bb.y+c[1],width:c[2],height:c[3]};await p.screenshot(opts);} else await el.screenshot(opts);
  console.log(name,'ok',dt+'ms for advance', errs.length?errs.join('\n'):'no errors');
  await b.close();
})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});
