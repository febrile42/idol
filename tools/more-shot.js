const {chromium}=require(process.env.PW||'/home/shadows/.gstack/repos/gstack/node_modules/playwright');
(async()=>{const b=await chromium.launch();const errs=[];
async function run(name,vp,hash,fn,mobile){const c=await b.newContext({viewport:vp,deviceScaleFactor:mobile?2:1,hasTouch:!!mobile,isMobile:!!mobile});const p=await c.newPage();
p.on('console',m=>{if(m.type()==='error')errs.push(name+': '+m.text())});p.on('pageerror',e=>errs.push(name+': '+e.message));
await p.goto('file:///home/shadows/repos/idol/tools/more-harness.html#'+hash);await p.waitForTimeout(1200);if(fn)await fn(p);
await p.screenshot({path:'/home/shadows/repos/idol/tools/shots/more-'+name+'.png'});
if(name==='phone'){await p.evaluate(()=>{document.getElementById('p-more').scrollTop=9999});await p.waitForTimeout(200);await p.screenshot({path:'/home/shadows/repos/idol/tools/shots/more-phone-bottom.png'});}
await c.close();}
await run('phone',{width:390,height:844},'full',null,true);
await run('scrub',{width:390,height:844},'full',async p=>{const r=await p.locator('.mo-cv').boundingBox();await p.mouse.move(r.x+r.width*0.62,r.y+60);},false);
await run('empty',{width:390,height:844},'empty',null,true);
await run('settings',{width:390,height:844},'settings',null,true);
await run('desktop',{width:1280,height:800},'full',null,false);
console.log(errs.join('\n')||'no errors');await b.close();})();
