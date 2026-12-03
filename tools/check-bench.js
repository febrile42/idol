const path=require('path');const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();const e=[];p.on('pageerror',x=>e.push(x.message));p.on('console',m=>m.type()==='error'&&e.push(m.text()));
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(600);
await p.evaluate(()=>{const I=IDOL,s=I.S;s.pawl=true;I.sim.addRes(s,'ticks',I.BN.from(1e5));for(let i=0;i<15;i++)I.act(s,{k:'gear',t:'main',i:0,n:1});I.emit('dev');});await p.waitForTimeout(600);
await p.evaluate(()=>[...document.querySelectorAll('button')].find(x=>/Benchmark/.test(x.textContent)).click());await p.waitForTimeout(11500);
console.log(await p.evaluate(()=>document.querySelector('.st-bench').textContent));console.log('errors',e);await b.close();})();
