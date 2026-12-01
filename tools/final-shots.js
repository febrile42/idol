const path=require('path');const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const errs=[];
async function run(name,vp,fn,wait){const c=await b.newContext({viewport:vp,deviceScaleFactor:2,hasTouch:true,isMobile:vp.width<600});const p=await c.newPage();
p.on('console',m=>m.type()==='error'&&errs.push(name+': '+m.text()));p.on('pageerror',e=>errs.push(name+': '+e.message));
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(800);if(fn)await p.evaluate(fn);await p.waitForTimeout(wait||2500);
await p.screenshot({path:'tools/shots/final/'+name+'.png'});await c.close();}
const phone={width:390,height:844};
await run('fresh',phone,null,1500);
const mid=()=>{const I=IDOL,s=I.S;I.act(s,{k:'pawl'})||(I.sim.addRes(s,'ticks',I.BN.from(50)),I.act(s,{k:'pawl'}));s.dev.speed=60;
 window.__t=setInterval(()=>{for(let i=0;i<8;i++){I.act(s,{k:'gear',t:'main',i,n:'max'});if(I.can(s,{k:'temper',i}))I.act(s,{k:'temper',i});}['bell','ratchet','oil','esc'].forEach(id=>I.act(s,{k:'global',id,n:1}));if(I.layers.canRewind(s)&&I.layers.cogGain(s).gte(s.tot.cogs.mul(3).max(2)))I.act(s,{k:'rewind'});I.S.workshop&&I.BAL.WORKSHOP.forEach(w=>I.act(s,{k:'workshop',id:w.id}));if(I.layers.canOverhaul(s)){I.act(s,{k:'overhaul'});}},200);};
await run('mid-8min',phone,mid,9000);
await run('mid-50min',phone,mid,50000);
await run('desktop',{width:1280,height:800},mid,12000);
const hub=()=>{const I=IDOL,s=I.S;I.sim.addRes(s,'blueprints',I.BN.from(500));s.pawl=true;for(let k=0;k<4;k++){s.built++;}I.dirty(s);I.ui.go('automaton');};
await run('hub',phone,hub,2500);
console.log('errors',errs.length,errs.slice(0,5));await b.close();})();
