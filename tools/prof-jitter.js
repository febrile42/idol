const path=require('path');const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();
const c=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();
const cdp=await c.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:3});
await p.goto('file://'+path.resolve(process.argv[2]||'dist/idol.html'));await p.waitForTimeout(800);
const r=await p.evaluate(async()=>{const I=IDOL,s=I.S;s.pawl=true;I.sim.addRes(s,'ticks',I.BN.from(1e5));for(let i=0;i<20;i++)I.act(s,{k:'gear',t:'main',i:0,n:1});
 const dts=[],raf=[];let lt=0;const d=I.render.draw;I.render.draw=function(s,v,t,ms){dts.push(ms);if(lt)raf.push(t-lt);lt=t;return d.apply(this,arguments)};
 const el=document.querySelector('#panel .panel')||document.getElementById('panel');let go=true;const t0=performance.now();
 const f=t=>{const ph=((t-t0)/1000)%2;el.scrollTop=(ph<1?ph:2-ph)*(el.scrollHeight-el.clientHeight);const x=performance.now();while(performance.now()-x<(3+Math.random()*6)){}if(go)requestAnimationFrame(f)};requestAnimationFrame(f);
 await new Promise(r=>setTimeout(r,5000));go=false;
 // error between the dt the game used and the true frame interval
 const n=Math.min(dts.length-1,raf.length);let e=0;for(let i=0;i<n;i++)e+=Math.abs(dts[i+1]-raf[i]);return {frames:n,meanAbsErrMs:+(e/n).toFixed(2)};});
console.log(process.argv[2]||'dist',JSON.stringify(r));await b.close();})();
