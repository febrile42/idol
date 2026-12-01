const path=require('path');const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const p=await c.newPage();
await p.addInitScript(()=>{const raf=window.requestAnimationFrame.bind(window);window.__q=[];window.__paused=false;
 window.requestAnimationFrame=cb=>{ if(window.__paused){window.__q.push(cb);return 0;} return raf(cb); };
 window.__hid=false;Object.defineProperty(document,'hidden',{get:()=>window.__hid});Object.defineProperty(document,'visibilityState',{get:()=>window.__hid?'hidden':'visible'});
 window.__hide=()=>{window.__hid=true;document.dispatchEvent(new Event('visibilitychange'));window.__paused=true;};
 window.__show=(rafFirst)=>{window.__hid=false;window.__paused=false;const q=window.__q;window.__q=[];const flush=()=>q.forEach(cb=>raf(cb));
   if(rafFirst){ q.forEach(cb=>cb(performance.now())); document.dispatchEvent(new Event('visibilitychange')); } else { document.dispatchEvent(new Event('visibilitychange')); flush(); } };});
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(800);
await p.evaluate(()=>{const I=IDOL,s=I.S;s.pawl=true;I.sim.addRes(s,'ticks',I.BN.from(100));for(let k=0;k<8000;k++){I.sim.step(s,0.05);if(k%20==0){for(let i=0;i<8;i++)I.act(s,{k:'gear',t:'main',i,n:'max'});}}s.golden.next=9999;I.dirty(s);});
await p.waitForTimeout(500);
for (const rafFirst of [false,true]) for (const gap of [5,25,70]) {
 const a=await p.evaluate(()=>({t:Date.now(),played:IDOL.S.time.played}));
 await p.evaluate(()=>__hide());await p.waitForTimeout(gap*1000);await p.evaluate(r=>__show(r),rafFirst);await p.waitForTimeout(1500);
 const z=await p.evaluate(()=>({t:Date.now(),played:IDOL.S.time.played}));
 const wall=(z.t-a.t)/1000, sim=z.played-a.played;
 console.log(`${rafFirst?'frame-first':'event-first'} gap ${gap}s: wall ${wall.toFixed(1)}s simulated ${sim.toFixed(1)}s  x${(sim/wall).toFixed(2)}`);
 await p.evaluate(()=>document.querySelectorAll('.modal .btn,.sheet .btn,[role=dialog] button').forEach(x=>x.click()));await p.waitForTimeout(300);
}
await b.close();})();
