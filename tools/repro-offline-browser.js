const path=require('path');const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();
for (const throttle of [1,6]) for (const auto of [false,true]) {
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:3,hasTouch:true,isMobile:true});const p=await c.newPage();
const cdp=await c.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:throttle});
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(800);
const save=await p.evaluate((auto)=>{const I=IDOL,s=I.S;s.pawl=true;I.sim.addRes(s,'ticks',I.BN.from(100));
 for(let k=0;k<8000;k++){I.sim.step(s,0.05);if(k%20==0){for(let i=0;i<8;i++){I.act(s,{k:'gear',t:'main',i,n:'max'});if(I.can(s,{k:'temper',i}))I.act(s,{k:'temper',i});}['bell','ratchet','oil','esc'].forEach(id=>I.act(s,{k:'global',id,n:1}));}}
 if(auto){s.workshop.hand=1;s.workshop.apprentice=1;} s.golden.next=9999; I.dirty(s); s.time.lastSeen=Date.now(); s.time.lastSave=Date.now(); return I.save.serialize(s);},auto);
// live: 40 s wall
const r=await p.evaluate(async()=>{const I=IDOL,s=I.S;const t0=performance.now(),a=s.tot.ticks,p0=s.time.played;let frames=0;const f=()=>{frames++;requestAnimationFrame(f)};requestAnimationFrame(f);await new Promise(r=>setTimeout(r,40000));
 const wall=(performance.now()-t0)/1000;return {wall,played:s.time.played-p0,gain:s.tot.ticks.sub(a).log10(),fps:frames/wall};});
// offline: same start state, same seconds
const off=await p.evaluate(({save,secs})=>{const I=IDOL;const s=I.save.parse(save);const now=Date.now();s.time.lastSeen=now-secs*1000;const a=s.tot.ticks;const sum=I.save.offline(s,now);return {secs:sum.secs,gain:s.tot.ticks.sub(a).log10()};},{save,secs:r.wall});
console.log(`throttle x${throttle} auto=${auto}: live wall ${r.wall.toFixed(1)}s simulated ${r.played.toFixed(1)}s fps ${r.fps.toFixed(0)} gain e${r.gain.toFixed(3)} | offline ${off.secs.toFixed(1)}s gain e${off.gain.toFixed(3)} | offline/live x${Math.pow(10,off.gain-r.gain).toFixed(3)}`);
await c.close();}
await b.close();})();
