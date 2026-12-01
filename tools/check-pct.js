const path=require('path');const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const p=await c.newPage();
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(500);
await p.evaluate(()=>{const I=IDOL,s=I.S;s.pawl=true;I.sim.addRes(s,'ticks',I.BN.from(1e6));for(let k=0;k<3000;k++){I.sim.step(s,0.05);if(k%20==0)for(let i=0;i<8;i++)I.act(s,{k:'gear',t:'main',i,n:'max'});}I.sim.addRes(s,'ticks',I.BN.from(4e10));I.ui.go('workshop');});
const seen=new Set();for(let i=0;i<60;i++){await p.waitForTimeout(100);(await p.evaluate(()=>[...document.querySelectorAll('#panel *')].filter(e=>!e.children.length&&/^[+×][\d.]+.*%$/.test(e.textContent.trim())&&e.offsetParent).slice(0,4).map(e=>e.textContent.trim()).join(' , '))).split('|').forEach(x=>seen.add(x));}
console.log([...seen]);await b.close();})();
