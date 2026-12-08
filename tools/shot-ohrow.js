const path=require('path');const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const e=[];const c=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();p.on('pageerror',x=>e.push(x.message));
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(600);
for (const on of [true,false]) for (const mode of ['goal','gain']) {
 await p.evaluate(([on,mode])=>{const I=IDOL,s=I.S;s.pawl=true;s.counts.rewinds=40;s.counts.overhauls=30;s.built=5;I.sim.addRes(s,'reach',I.BN.from(1e7));s.res.blueprints=I.BN.from(6.97e7);s.tot.blueprintsAw=I.BN.from(2e8);s.time.overhaul=3490;s.tot.ticksOverhaul=I.BN.from('3.42e217');s.stats.bpPeak=Math.log10(1+1.91e6*1000);s.auto.overhaul.on=on;s.auto.overhaul.mode=mode;s.auto.rewind.on=false;s.dev.speed=0;I.dirty(s);I.ui.go('workshop');},[on,mode]);
 await p.waitForTimeout(900);
 const t=await p.evaluate(()=>{const rows=[...document.querySelectorAll('#panel *')].filter(x=>/^Auto-Overhaul/.test(x.textContent.trim())&&x.offsetHeight>40&&x.offsetHeight<600);const r=rows[rows.length-1];if(!r)return 'row not found';r.scrollIntoView({block:'center'});return r.innerText.replace(/\n+/g,' | ');});
 console.log('on='+on,'mode='+mode,'->',t.slice(0,420));
 if(on&&mode==='goal'){await p.waitForTimeout(300);await p.screenshot({path:'tools/shots/final/ohrow.png'});}
}
console.log('errors',e);await b.close();})();
