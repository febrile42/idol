const path=require('path');const {chromium}=require('playwright');const W=+(process.argv[2]||360);
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:W,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(600);
await p.evaluate(()=>{const I=IDOL,s=I.S;s.pawl=true;s.counts.rewinds=40;s.counts.overhauls=30;s.built=5;['heart','lungs','larm','rarm','legs'].forEach(t=>{s.trains[t][0].lvl=6;s.trains[t][1].lvl=3;});I.sim.addRes(s,'blueprints',I.BN.from(5000));s.auto.overhaul.on=true;I.sim.addRes(s,'reach',I.BN.from(1e7));I.sim.addRes(s,'grip',I.BN.from(1e6));I.sim.addRes(s,'cogs',I.BN.from(1e12));I.sim.addRes(s,'ticks',I.BN.from(1e6));
 for(let i=0;i<8;i++){s.autoOwn.gears[i]=true;}['bell','ratchet','oil','esc'].forEach(id=>s.autoOwn.globals[id]=true);s.workshop={mainspring:25,fineoil:15,jewels:12,finecut:10,hand:1,apprentice:1,wound:6};
 s.auto.rewind.on=true;s.auto.rewind.mode='gain';s.auto.rewind.value=2;s.golden.next=9999;I.dirty(s);I.ui.go('mech');});
await p.waitForTimeout(1500);
const r=await p.evaluate(async([process_sel,process_idx])=>{const seen={};for(let i=0;i<120;i++){await new Promise(r=>setTimeout(r,100));const row=document.querySelectorAll(process_sel)[process_idx];const h=Math.round(row.getBoundingClientRect().height);
  const leaf=[...row.querySelectorAll('*')].filter(e=>e.offsetParent!==null&&(e.children.length===0?e.textContent.trim():true)).map(e=>(e.className||e.tagName).toString().split(' ')[0]+':'+Math.round(e.getBoundingClientRect().height)+':'+e.textContent.trim().slice(0,34));
  const k=h;if(!seen[k])seen[k]=leaf;}
 const ks=Object.keys(seen);if(ks.length<2)return ['stable '+ks];const kk=ks.map(Number).sort((x,y)=>x-y);const a=seen[kk[0]],bb=seen[kk[kk.length-1]];const out=['heights '+ks.join(',')];
 out.push('n '+a.length+' vs '+bb.length);for(let i=0;i<Math.max(a.length,bb.length);i++){const x=a[i]||'-',y=bb[i]||'-';if(x.split(':')[1]!==y.split(':')[1]||x.split(':')[0]!==y.split(':')[0])out.push(x+'   VS   '+y);}return out.slice(0,14);},[process.argv[3]||'.mech-row',+(process.argv[4]||1)]);
console.log(r.join('\n'));await b.close();})();
