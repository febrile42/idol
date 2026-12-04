// CPU profile of the real page: where main-thread time goes, by function and by category. node tools/prof-cpu.js [file] [state] [tab] [throttle] [pinQ]
const path=require('path');const {loadPW,pinQ}=require('./render-instr');const {chromium}=loadPW();
const FILE=process.argv[2]||'dist/idol.html', ST=process.argv[3]||'mid', TAB=process.argv[4]||'mech', THR=+(process.argv[5]||4), PIN=process.argv[6];
const STATES={
 early:`s.pawl=true;I.sim.addRes(s,'ticks',I.BN.from(1e4));for(let i=0;i<12;i++)I.act(s,{k:'gear',t:'main',i:0,n:1});`,
 mid:`s.pawl=true;s.counts.rewinds=5;I.sim.addRes(s,'ticks',I.BN.from(100));for(let k=0;k<9000;k++){I.sim.step(s,0.05);if(k%20==0){for(let i=0;i<8;i++){I.act(s,{k:'gear',t:'main',i,n:'max'});if(I.can(s,{k:'temper',i}))I.act(s,{k:'temper',i});}['bell','ratchet','oil','esc'].forEach(id=>I.act(s,{k:'global',id,n:1}));}}`,
 late:`s.pawl=true;s.counts.rewinds=50;s.counts.overhauls=30;s.built=7;for(const t in s.trains)s.trains[t].forEach((g,i)=>{g.lvl=20+i;g.temper=t==='main'?4:0;});s.workshop={mainspring:20,fineoil:10,jewels:10,finecut:10,hand:1,apprentice:1,cogmemory:1};I.sim.addRes(s,'ticks',I.BN.from('1e120'));['cogs','blueprints','pulse','steam','grip','reach','miles','thought'].forEach(r=>I.sim.addRes(s,r,I.BN.from(1e9)));I.dirty(s);for(let k=0;k<400;k++)I.sim.step(s,0.05);`};
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,hasTouch:true,isMobile:true});const p=await c.newPage();
const cdp=await c.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:THR});
await p.goto('file://'+path.resolve(FILE));await p.waitForTimeout(700);await pinQ(p,PIN);
await p.evaluate(`(()=>{const I=IDOL,s=I.S;${STATES[ST]};s.golden.next=9999;I.dirty(s);I.ui.go('${TAB}');})()`);await p.waitForTimeout(2500);
await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:200});await cdp.send('Profiler.start');
await p.waitForTimeout(5000);const {profile}=await cdp.send('Profiler.stop');
const self={},byId={};profile.nodes.forEach(n=>byId[n.id]=n);const dt=profile.timeDeltas,sm=profile.samples;let total=0;
for(let i=0;i<sm.length;i++){const n=byId[sm[i]],d=dt[i]/1000;total+=d;const f=n.callFrame;const k=(f.functionName||'(anon)')+' :'+f.lineNumber;self[k]=(self[k]||0)+d;}
const rows=Object.entries(self).sort((a,b)=>b[1]-a[1]).slice(0,28);
const q=await p.evaluate(()=>IDOL.render._S.q);
console.log(ST+'/'+TAB,'S.q',q,'profile total',total.toFixed(0),'ms over 5000 ms wall');rows.forEach(([k,v])=>console.log(v.toFixed(0).padStart(6),'ms ',(v/total*100).toFixed(1).padStart(5)+'%',k));
await b.close();})();
