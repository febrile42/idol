// What the browser spends per second of wall time (CDP Performance metrics), with one subsystem switched off at a time.
const path=require('path');const {chromium}=require('playwright');
const FILE=process.argv[2]||'dist/idol.html', ST=process.argv[3]||'mid', TAB=process.argv[4]||'mech', THR=+(process.argv[5]||4);
const STATES={
 early:`s.pawl=true;I.sim.addRes(s,'ticks',I.BN.from(1e4));for(let i=0;i<12;i++)I.act(s,{k:'gear',t:'main',i:0,n:1});`,
 mid:`s.pawl=true;s.counts.rewinds=5;I.sim.addRes(s,'ticks',I.BN.from(100));for(let k=0;k<9000;k++){I.sim.step(s,0.05);if(k%20==0){for(let i=0;i<8;i++){I.act(s,{k:'gear',t:'main',i,n:'max'});if(I.can(s,{k:'temper',i}))I.act(s,{k:'temper',i});}['bell','ratchet','oil','esc'].forEach(id=>I.act(s,{k:'global',id,n:1}));}}`,
 late:`s.pawl=true;s.counts.rewinds=50;s.counts.overhauls=30;s.built=7;for(const t in s.trains)s.trains[t].forEach((g,i)=>{g.lvl=20+i;g.temper=t==='main'?4:0;});s.workshop={mainspring:20,fineoil:10,jewels:10,finecut:10,hand:1,apprentice:1,cogmemory:1};I.sim.addRes(s,'ticks',I.BN.from('1e120'));['cogs','blueprints','pulse','steam','grip','reach','miles','thought'].forEach(r=>I.sim.addRes(s,r,I.BN.from(1e9)));I.dirty(s);for(let k=0;k<400;k++)I.sim.step(s,0.05);`};
const VARIANTS={
 baseline:``,
 'no gear draw':`I.render.draw=function(){};`,
 'no fx frame':`I.fx.frame=function(){};`,
 'no ui update':`I.ui.update=function(){};`,
 'css anim paused':`var st=document.createElement('style');st.textContent='*,*::before,*::after{animation-play-state:paused!important}';document.head.appendChild(st);`,
 'panel hidden':`document.getElementById('panel').style.display='none';`,
 'fx canvas hidden':`document.getElementById('fx').style.display='none';`,
 'all drawing off':`I.render.draw=function(){};I.fx.frame=function(){};I.ui.update=function(){};var st=document.createElement('style');st.textContent='*,*::before,*::after{animation-play-state:paused!important}';document.head.appendChild(st);`};
(async()=>{const b=await chromium.launch();console.log(ST+'/'+TAB+'  throttle x'+THR+'   (ms of browser work per second of wall time)');
for(const [vn,vcode] of Object.entries(VARIANTS)){const c=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,hasTouch:true,isMobile:true});const p=await c.newPage();
const cdp=await c.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:THR});await cdp.send('Performance.enable');
await p.goto('file://'+path.resolve(FILE));await p.waitForTimeout(700);
await p.evaluate(`(()=>{const I=IDOL,s=I.S;${STATES[ST]};s.golden.next=9999;I.dirty(s);I.ui.go('${TAB}');})()`);await p.waitForTimeout(2500);
await p.evaluate(`(()=>{const I=IDOL;${vcode};window.__f=0;const f=()=>{__f++;requestAnimationFrame(f)};requestAnimationFrame(f);})()`);await p.waitForTimeout(500);
const m=async()=>{const r={};(await cdp.send('Performance.getMetrics')).metrics.forEach(x=>r[x.name]=x.value);r.f=await p.evaluate(()=>__f);return r;};
const a=await m();await p.waitForTimeout(5000);const z=await m();const d=k=>((z[k]-a[k])*1000/5).toFixed(0).padStart(5);
console.log(vn.padEnd(18),'fps',((z.f-a.f)/5).toFixed(0).padStart(3),' task',d('TaskDuration'),' script',d('ScriptDuration'),' layout',d('LayoutDuration'),' style',d('RecalcStyleDuration'),' layouts/s',((z.LayoutCount-a.LayoutCount)/5).toFixed(0).padStart(4),' styleRecalcs/s',((z.RecalcStyleCount-a.RecalcStyleCount)/5).toFixed(0).padStart(4));
await c.close();}
await b.close();})();
