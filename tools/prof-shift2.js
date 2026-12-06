const path=require('path');const {chromium}=require('playwright');const W=+(process.argv[2]||390);
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:W,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();const e=[];p.on('pageerror',x=>e.push(x.message));
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(600);
await p.evaluate(()=>{const I=IDOL,s=I.S;s.pawl=true;s.counts.rewinds=40;s.counts.overhauls=30;s.built=5;['heart','lungs','larm','rarm','legs'].forEach(t=>{s.trains[t][0].lvl=6;s.trains[t][1].lvl=3;});
 I.sim.addRes(s,'reach',I.BN.from(1e7));I.sim.addRes(s,'grip',I.BN.from(1e6));I.sim.addRes(s,'cogs',I.BN.from(1e12));I.sim.addRes(s,'blueprints',I.BN.from(5000));I.sim.addRes(s,'ticks',I.BN.from(1e6));
 for(let i=0;i<8;i++)s.autoOwn.gears[i]=true;['bell','ratchet','oil','esc'].forEach(id=>s.autoOwn.globals[id]=true);s.workshop={mainspring:25,fineoil:15,jewels:12,finecut:10,hand:1,apprentice:1,wound:6};
 s.auto.rewind.on=true;s.auto.rewind.mode='gain';s.auto.rewind.value=2;s.auto.overhaul.on=true;s.golden.next=9999;I.dirty(s);I.ui.go('mech');});
await p.waitForTimeout(1500);
const r=await p.evaluate(async()=>{const I=IDOL,s=I.S;const M=I.mods(s);const c0={t:s.counts.tempers,r:s.counts.rewinds,o:s.counts.overhauls};
 const rows=()=>[...document.querySelectorAll('.mech-row')];const snap=()=>rows().map(r=>({k:(r.querySelector('.mech-name')||{}).textContent||r.className,h:Math.round(r.getBoundingClientRect().height),st:r.getAttribute('data-st'),vis:r.offsetParent!==null}));
 const first=snap();const stat={};first.forEach(x=>stat[x.k]={hmin:x.h,hmax:x.h,n:0,last:x.h,states:new Set([x.st])});const hud={min:1e9,max:0},sh={min:1e9,max:0};let rowCount=new Set([first.length]);
 const sc=document.querySelector('#panel .panel:not([hidden])');
 for(let i=0;i<150;i++){await new Promise(r=>setTimeout(r,100));const cur=snap();rowCount.add(cur.filter(x=>x.vis).length);cur.forEach(x=>{const q=stat[x.k]||(stat[x.k]={hmin:x.h,hmax:x.h,n:0,last:x.h,states:new Set()});q.states.add(x.st);if(x.h!==q.last){q.n++;q.last=x.h;}q.hmin=Math.min(q.hmin,x.h);q.hmax=Math.max(q.hmax,x.h);});
  const hh=Math.round(document.getElementById('hud').getBoundingClientRect().height);hud.min=Math.min(hud.min,hh);hud.max=Math.max(hud.max,hh);sh.min=Math.min(sh.min,sc.scrollHeight);sh.max=Math.max(sh.max,sc.scrollHeight);}
 return {auto:{temper:M.autoTemper,rewind:M.autoRewind,overhaul:M.autoOverhaul},did:{tempers:s.counts.tempers-c0.t,rewinds:s.counts.rewinds-c0.r,overhauls:s.counts.overhauls-c0.o},hud,scrollHeight:sh,visibleRows:[...rowCount],rows:Object.entries(stat).map(([k,v])=>k+': '+v.hmin+'..'+v.hmax+' ('+v.n+' changes) states '+[...v.states].join('/'))};});
console.log(W+'px',JSON.stringify(r,null,1));console.log('errors',e.length);await b.close();})();
