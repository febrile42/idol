const path=require('path');const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const e=[];const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();p.on('pageerror',x=>e.push(x.message));p.on('console',m=>m.type()==='error'&&e.push(m.text()));
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(600);
await p.evaluate(()=>{const I=IDOL,s=I.S;s.pawl=true;s.counts.rewinds=20;s.counts.overhauls=4;s.built=2;s.seen['unlock:rewind']=s.seen['unlock:overhaul']=true;s.res.blueprints=I.BN.from(3.38);s.time.overhaul=420;I.sim.addRes(s,'ticks',I.BN.from('8.5e62'));for(let i=0;i<8;i++)s.trains.main[i].lvl=20;I.dirty(s);});
await p.waitForTimeout(5000);for(let i=0;i<4;i++){await p.screenshot({path:'tools/shots/final/under-'+i+'.png',clip:{x:0,y:0,width:390,height:330}});await p.waitForTimeout(170);}
console.log('errors',e);await b.close();})();
