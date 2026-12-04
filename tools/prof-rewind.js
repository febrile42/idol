// Frame times and sprite rebuilds around a Rewind (and the re-Tempering that follows). node tools/prof-rewind.js [file] [throttle]
const path=require('path');const {chromium}=require('playwright');const FILE=process.argv[2]||'dist/idol.html',THR=+(process.argv[3]||4);
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,hasTouch:true,isMobile:true});const p=await c.newPage();const e=[];p.on('pageerror',x=>e.push(x.message));
const cdp=await c.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:THR});
await p.addInitScript(()=>{window.__cc=0;window.__ccPx=0;const oc=document.createElement.bind(document);document.createElement=function(t){const el=oc(t);if(String(t).toLowerCase()==='canvas')window.__cc++;return el;};});
await p.goto('file://'+path.resolve(FILE));await p.waitForTimeout(700);
await p.evaluate(()=>{const I=IDOL,s=I.S;s.pawl=true;s.counts.rewinds=30;s.counts.overhauls=5;s.built=4;I.sim.addRes(s,'reach',I.BN.from(1e6));I.sim.addRes(s,'cogs',I.BN.from(1e9));I.sim.addRes(s,'ticks',I.BN.from(100));
 for(let i=0;i<8;i++)s.autoOwn.gears[i]=true;['bell','ratchet','oil','esc'].forEach(id=>s.autoOwn.globals[id]=true);s.workshop={mainspring:25,fineoil:15,jewels:12,finecut:10,hand:1,apprentice:1,wound:6};s.golden.next=9999;I.dirty(s);
 for(let k=0;k<20*240;k++)I.sim.step(s,0.05);});
await p.waitForTimeout(3000);
const st=await p.evaluate(()=>({tiers:IDOL.S.trains.main.map(g=>g.lvl+'t'+g.temper).join(' '),can:IDOL.layers.canRewind(IDOL.S)}));
const r=await p.evaluate(async()=>{const d=[];let last=0,go=true,mark=0;const f=t=>{if(last)d.push(t-last);last=t;if(go)requestAnimationFrame(f)};requestAnimationFrame(f);
 await new Promise(r=>setTimeout(r,2000));const before=d.slice();const c0=__cc;d.length=0;
 IDOL.act(IDOL.S,{k:'rewind'});
 await new Promise(r=>setTimeout(r,6000));go=false;const stat=a=>{const s=a.slice().sort((x,y)=>x-y);return {n:a.length,p50:+s[Math.floor(s.length*.5)].toFixed(0),p95:+s[Math.floor(s.length*.95)].toFixed(0),max:+s[s.length-1].toFixed(0),over50:a.filter(x=>x>50).length,over100:a.filter(x=>x>100).length}};
 return {before:stat(before),after:stat(d),canvasesCreated:__cc-c0,worst:d.slice().sort((x,y)=>y-x).slice(0,8).map(x=>Math.round(x))};});
console.log(FILE,'throttle x'+THR,'\n state',JSON.stringify(st),'\n',JSON.stringify(r),'\n errors',e.length);await b.close();})();
