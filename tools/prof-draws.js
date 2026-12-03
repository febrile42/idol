// Per-frame canvas work: drawImage calls and destination megapixels, split by canvas; plus forced-layout reads.
const path=require('path');const {chromium}=require('playwright');
const FILE=process.argv[2]||'dist/idol.html', ST=process.argv[3]||'mid';
const STATES={
 early:`s.pawl=true;I.sim.addRes(s,'ticks',I.BN.from(1e4));for(let i=0;i<12;i++)I.act(s,{k:'gear',t:'main',i:0,n:1});`,
 mid:`s.pawl=true;s.counts.rewinds=5;I.sim.addRes(s,'ticks',I.BN.from(100));for(let k=0;k<9000;k++){I.sim.step(s,0.05);if(k%20==0){for(let i=0;i<8;i++){I.act(s,{k:'gear',t:'main',i,n:'max'});if(I.can(s,{k:'temper',i}))I.act(s,{k:'temper',i});}['bell','ratchet','oil','esc'].forEach(id=>I.act(s,{k:'global',id,n:1}));}}`,
 late:`s.pawl=true;s.counts.rewinds=50;s.counts.overhauls=30;s.built=7;for(const t in s.trains)s.trains[t].forEach((g,i)=>{g.lvl=20+i;g.temper=t==='main'?4:0;});I.sim.addRes(s,'ticks',I.BN.from('1e120'));I.dirty(s);for(let k=0;k<400;k++)I.sim.step(s,0.05);`};
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,hasTouch:true,isMobile:true});const p=await c.newPage();
await p.addInitScript(()=>{const P=CanvasRenderingContext2D.prototype,di=P.drawImage;window.__d={};window.__gb=0;
 P.drawImage=function(img){const a=arguments;let w,h;if(a.length>=9){w=a[7];h=a[8];}else if(a.length>=5){w=a[3];h=a[4];}else{w=img.width;h=img.height;}const m=this.getTransform();const sx=Math.hypot(m.a,m.b),sy=Math.hypot(m.c,m.d);const id=this.canvas.id||'offscreen';const r=(__d[id]=__d[id]||{n:0,mp:0});r.n++;r.mp+=Math.abs(w*sx*h*sy)/1e6;return di.apply(this,a);};
 const g=Element.prototype.getBoundingClientRect;Element.prototype.getBoundingClientRect=function(){window.__gb++;return g.apply(this,arguments);};});
await p.goto('file://'+path.resolve(FILE));await p.waitForTimeout(700);
await p.evaluate(`(()=>{const I=IDOL,s=I.S;${STATES[ST]};s.golden.next=9999;I.dirty(s);})()`);await p.waitForTimeout(3000);
const r=await p.evaluate(async()=>{for(const k in __d)delete __d[k];__gb=0;let f=0,go=true;const t=()=>{f++;if(go)requestAnimationFrame(t)};requestAnimationFrame(t);await new Promise(r=>setTimeout(r,4000));go=false;const o={frames:f,gbcrPerFrame:+(__gb/f).toFixed(2)};for(const k in __d)o[k]={callsPerFrame:+(__d[k].n/f).toFixed(1),megapixelsPerFrame:+(__d[k].mp/f).toFixed(2)};const g=document.getElementById('gears'),x=document.getElementById('fx');o.gearsCanvas=g.width+'x'+g.height;o.fxCanvas=x.width+'x'+x.height;return o;});
console.log(ST,JSON.stringify(r,null,1));await b.close();})();
