const path=require('path');const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();
const c=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,hasTouch:true,isMobile:true});const p=await c.newPage();
const cdp=await c.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(800);
await p.evaluate(()=>{const I=IDOL,s=I.S;s.pawl=true;I.sim.addRes(s,'ticks',I.BN.from(100));for(let k=0;k<9000;k++){I.sim.step(s,0.05);if(k%20==0){for(let i=0;i<8;i++){I.act(s,{k:'gear',t:'main',i,n:'max'});if(I.can(s,{k:'temper',i}))I.act(s,{k:'temper',i});}['bell','ratchet','oil','esc'].forEach(id=>I.act(s,{k:'global',id,n:1}));}}s.golden.next=9999;I.dirty(s);
 window.__T={};const wrap=(o,k,n)=>{const f=o[k];o[k]=function(){const t=performance.now();const r=f.apply(this,arguments);(__T[n]=__T[n]||[]).push(performance.now()-t);return r;};};
 wrap(I.ui,'update','ui');wrap(I.render,'draw','render');wrap(I.fx,'frame','fx');wrap(I.sim,'step','step');if(I.audio&&I.audio.frame)wrap(I.audio,'frame','audio');});
await p.waitForTimeout(1500);
async function run(label, scroll){ const r=await p.evaluate(async(scroll)=>{for(const k in __T)__T[k]=[];const d=[];let last=performance.now();let go=true;const el=document.getElementById('panel');const sc=[...el.querySelectorAll('*')].concat([el]).find(e=>e.scrollHeight>e.clientHeight+50&&getComputedStyle(e).overflowY!=='visible')||el;
  const t0=performance.now();const f=(t)=>{d.push(t-last);last=t;if(scroll){const ph=((t-t0)/1000)%2;sc.scrollTop=(ph<1?ph:2-ph)*(sc.scrollHeight-sc.clientHeight);}if(go)requestAnimationFrame(f)};requestAnimationFrame(f);
  await new Promise(r=>setTimeout(r,6000));go=false;const st=a=>{a=a.slice().sort((x,y)=>x-y);const sum=a.reduce((x,y)=>x+y,0);return {n:a.length,avg:+(sum/a.length).toFixed(2),p95:+a[Math.floor(a.length*.95)].toFixed(1),max:+a[a.length-1].toFixed(1),tot:+sum.toFixed(0)}};
  const o={frame:st(d),scroller:sc.id||sc.className,range:sc.scrollHeight-sc.clientHeight};for(const k in __T)if(__T[k].length)o[k]=st(__T[k]);return o;},scroll);
 console.log(label,JSON.stringify(r)); }
await run('idle  ',false);await run('scroll',true);
await b.close();})();
