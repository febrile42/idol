const path=require('path');const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const e=[];for(const w of [360,390]){const c=await b.newContext({viewport:{width:w,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();p.on('pageerror',x=>e.push(x.message));
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(600);
await p.evaluate(()=>{const I=IDOL,s=I.S;s.pawl=true;s.counts.rewinds=20;s.counts.overhauls=5;s.built=3;s.trains.main.forEach((g,i)=>{g.lvl=60;g.temper=4;g.star=[12,3,0,140,1,0,0,0][i];});I.sim.addRes(s,'ticks',I.BN.from('1e60'));I.dirty(s);});await p.waitForTimeout(1500);
console.log(w,await p.evaluate(()=>[...document.querySelectorAll('.mech-name')].slice(0,5).map(n=>n.textContent+(n.scrollWidth>n.clientWidth?' [CUT]':'')).join(' | ')));
await p.screenshot({path:'tools/shots/final/star-'+w+'.png',clip:{x:0,y:520,width:w,height:324}});await c.close();}
console.log('errors',e);await b.close();})();
