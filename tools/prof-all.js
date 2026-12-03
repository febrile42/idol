// Per-subsystem main-thread cost per frame, in several game states. Usage: node tools/prof-all.js [file] [throttle]
const path=require('path');const {chromium}=require('playwright');
const FILE=process.argv[2]||'dist/idol.html', THR=+(process.argv[3]||4);
const STATES={
 early:`s.pawl=true;I.sim.addRes(s,'ticks',I.BN.from(1e4));for(let i=0;i<12;i++)I.act(s,{k:'gear',t:'main',i:0,n:1});`,
 mid:`s.pawl=true;s.counts.rewinds=5;I.sim.addRes(s,'ticks',I.BN.from(100));for(let k=0;k<9000;k++){I.sim.step(s,0.05);if(k%20==0){for(let i=0;i<8;i++){I.act(s,{k:'gear',t:'main',i,n:'max'});if(I.can(s,{k:'temper',i}))I.act(s,{k:'temper',i});}['bell','ratchet','oil','esc'].forEach(id=>I.act(s,{k:'global',id,n:1}));}}`,
 late:`s.pawl=true;s.counts.rewinds=50;s.counts.overhauls=30;s.built=7;for(const t in s.trains)s.trains[t].forEach((g,i)=>{g.lvl=20+i;g.temper=t==='main'?4:0;});s.workshop={mainspring:20,fineoil:10,jewels:10,finecut:10,hand:1,apprentice:1,cogmemory:1};I.sim.addRes(s,'ticks',I.BN.from('1e120'));['cogs','blueprints','pulse','steam','grip','reach','miles','thought'].forEach(r=>I.sim.addRes(s,r,I.BN.from(1e9)));for(let i=0;i<8;i++)s.autoOwn&&(s.autoOwn.gears[i]=true);I.dirty(s);for(let k=0;k<400;k++)I.sim.step(s,0.05);`};
(async()=>{const b=await chromium.launch();const out={};
for(const [name,setup] of Object.entries(STATES)) for(const tab of ['mech','automaton']) {
 const c=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,hasTouch:true,isMobile:true});const p=await c.newPage();
 const cdp=await c.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:THR});
 await p.goto('file://'+path.resolve(FILE));await p.waitForTimeout(700);
 await p.evaluate(`(()=>{const I=IDOL,s=I.S;${setup};s.golden.next=9999;I.dirty(s);I.ui.go('${tab}');window.__T={};const wrap=(o,k,n)=>{if(!o||!o[k])return;const f=o[k];o[k]=function(){const t=performance.now();const r=f.apply(this,arguments);(__T[n]=__T[n]||[]).push(performance.now()-t);return r;};};wrap(I.ui,'update','ui');wrap(I.render,'draw','render');wrap(I.fx,'frame','fx');wrap(I.sim,'step','step');wrap(I.audio,'frame','audio');wrap(I.econ,'pct','pct');})()`);
 await p.waitForTimeout(2500);
 const r=await p.evaluate(async()=>{for(const k in __T)__T[k]=[];const d=[];let last=0,go=true;const f=t=>{if(last)d.push(t-last);last=t;if(go)requestAnimationFrame(f)};requestAnimationFrame(f);await new Promise(r=>setTimeout(r,5000));go=false;
  const secs=d.reduce((x,y)=>x+y,0)/1000;const o={fps:+(d.length/secs).toFixed(1)};let tot=0;for(const k in __T){const sum=__T[k].reduce((x,y)=>x+y,0);o[k]=+(sum/secs).toFixed(1)+'ms/s ('+__T[k].length+')';if(k!=='pct')tot+=sum;}o.jsTotal=+(tot/secs).toFixed(1)+'ms/s';return o;});
 console.log((name+'/'+tab).padEnd(16),JSON.stringify(r));await c.close();}
await b.close();})();
