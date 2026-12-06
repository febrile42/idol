// Layout stability under automation: which elements of a tab change height or appear/disappear? node tools/prof-shift.js [tab] [width] [secs]
const path=require('path');const {chromium}=require('playwright');const TAB=process.argv[2]||'mech',W=+(process.argv[3]||390),SECS=+(process.argv[4]||15);
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:W,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();const e=[];p.on('pageerror',x=>e.push(x.message));
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(600);
await p.evaluate((tab)=>{const I=IDOL,s=I.S;s.pawl=true;s.counts.rewinds=40;s.counts.overhauls=30;s.built=5;['heart','lungs','larm','rarm','legs'].forEach(t=>{s.trains[t][0].lvl=6;s.trains[t][1].lvl=3;});
 I.sim.addRes(s,'reach',I.BN.from(1e7));I.sim.addRes(s,'grip',I.BN.from(1e6));I.sim.addRes(s,'cogs',I.BN.from(1e12));I.sim.addRes(s,'blueprints',I.BN.from(5000));I.sim.addRes(s,'ticks',I.BN.from(1e6));
 for(let i=0;i<8;i++){s.autoOwn.gears[i]=true;s.seen['mech:g'+i]=true;}['bell','ratchet','oil','esc'].forEach(id=>s.autoOwn.globals[id]=true);s.workshop={mainspring:25,fineoil:15,jewels:12,finecut:10,hand:1,apprentice:1,wound:6,cogmemory:1};
 s.auto.rewind.on=true;s.auto.rewind.mode='gain';s.auto.rewind.value=2;s.auto.overhaul.on=true;s.golden.next=9999;I.dirty(s);I.ui.go(tab);},TAB);
await p.waitForTimeout(2500);
const r=await p.evaluate(async(SECS)=>{const I=IDOL,s=I.S;const c0={t:s.counts.tempers,r:s.counts.rewinds,o:s.counts.overhauls};const sc=document.querySelector('#panel .panel:not([hidden])')||document.querySelector('#panel .panel');
 const all=()=>[document.getElementById('hud')].concat([...sc.querySelectorAll('*')]);const st=new Map();const sh={min:1e9,max:0};
 for(let i=0;i<SECS*10;i++){for(const el of all()){const h=el.offsetParent===null&&el.id!=='hud'?0:el.offsetHeight;let q=st.get(el);if(!q){st.set(el,{min:h,max:h,n:0,last:h});continue;}if(h!==q.last){q.n++;q.last=h;}if(h<q.min)q.min=h;if(h>q.max)q.max=h;}
  sh.min=Math.min(sh.min,sc.scrollHeight);sh.max=Math.max(sh.max,sc.scrollHeight);await new Promise(r=>setTimeout(r,100));}
 const changed=[...st.entries()].filter(([el,q])=>q.n>0&&el.isConnected);const set=new Set(changed.map(x=>x[0]));
 const leafmost=changed.filter(([el])=>![...el.children].some(ch=>set.has(ch)));
 return {did:{tempers:s.counts.tempers-c0.t,rewinds:s.counts.rewinds-c0.r,overhauls:s.counts.overhauls-c0.o},scrollHeight:sh,changed:leafmost.filter(([el,q])=>q.max-q.min>3&&!el.closest('.buy')).slice(0,16).map(([el,q])=>(el.id?'#'+el.id:'.'+String(el.className).split(' ')[0])+' '+q.min+'..'+q.max+' ('+q.n+'x) "'+(el.textContent||'').trim().slice(0,40)+'"')};},SECS);
console.log(TAB,W+'px',JSON.stringify(r.did),'scrollHeight',r.scrollHeight.min+'..'+r.scrollHeight.max,'\n  '+(r.changed.length?r.changed.join('\n  '):'nothing changes height'),'\n  errors',e.length);await b.close();})();
