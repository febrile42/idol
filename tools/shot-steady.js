const path=require('path');const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const e=[];for(const w of [360,390]){const c=await b.newContext({viewport:{width:w,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();p.on('pageerror',x=>e.push(x.message));p.on('console',m=>m.type()==='error'&&e.push(m.text()));
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(600);
await p.evaluate(()=>{const I=IDOL,s=I.S;s.pawl=true;s.counts.rewinds=20;s.counts.overhauls=5;s.built=3;s.trains.main.forEach((g,i)=>{g.lvl=[60,65,30,0,0,0,0,0][i];g.temper=[4,4,2,0,0,0,0,0][i];g.star=[12,3,0,0,0,0,0,0][i];});for(let i=0;i<6;i++)s.seen['mech:g'+i]=true;s.autoOwn.gears[0]=true;I.sim.addRes(s,'ticks',I.BN.from('1e30'));I.dirty(s);});await p.waitForTimeout(1500);
await p.evaluate(()=>{const sc=document.querySelector('#panel .panel:not([hidden])');sc.scrollTop=260;});await p.waitForTimeout(400);
await p.screenshot({path:'tools/shots/final/steady-'+w+'-a.png',clip:{x:0,y:420,width:w,height:424}});
await p.evaluate(()=>{const sc=document.querySelector('#panel .panel:not([hidden])');sc.scrollTop=760;});await p.waitForTimeout(400);
await p.screenshot({path:'tools/shots/final/steady-'+w+'-b.png',clip:{x:0,y:420,width:w,height:424}});await c.close();}
console.log('errors',e);await b.close();})();
