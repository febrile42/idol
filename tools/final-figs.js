const path=require('path');const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const errs=[];
async function shot(name,w,h,fn,after){const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();
p.on('console',m=>m.type()==='error'&&errs.push(name+': '+m.text()));p.on('pageerror',e=>errs.push(name+': '+e.message));
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(700);await p.evaluate(fn);await p.waitForTimeout(1500);if(after){await p.evaluate(after);await p.waitForTimeout(1200);}
await p.screenshot({path:'tools/shots/final/'+name+'.png'});await c.close();}
const mk=n=>`(()=>{const I=IDOL,s=I.S;s.pawl=true;s.counts.overhauls=3;s.counts.rewinds=5;I.sim.addRes(s,'ticks',I.BN.from('1e45'));I.sim.addRes(s,'blueprints',I.BN.from(1e9));for(let k=0;k<${n};k++)I.mute(()=>I.act(s,{k:'build'}));I.dirty(s);I.ui.go('automaton');})()`;
for(const [w,h] of [[360,640],[390,844],[430,932]]) for(const n of [0,3,7]) await shot(`fig-${w}-${n}`,w,h,mk(n));
await shot('creatures',390,844,`(()=>{const I=IDOL,s=I.S;s.pawl=true;s.built=7;s.counts.awakens=2;I.sim.addRes(s,'sparks',I.BN.from(50));['moth','beetle','owl'].forEach(id=>I.act(s,{k:'creature',id}));I.dirty(s);I.ui.go('menagerie');})()`,`(()=>{const el=[...document.querySelectorAll('#panel *')].find(e=>/Moth/.test(e.textContent)&&e.children.length<12&&e.offsetHeight>60);el&&el.scrollIntoView({block:'start'});})()`);
// cinematic frames
{const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();p.on('pageerror',e=>errs.push('cine: '+e.message));
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(700);await p.evaluate(()=>{IDOL.S.built=2;IDOL.fx.cinematic('larm');});
await p.waitForTimeout(2200);await p.screenshot({path:'tools/shots/final/cine-a.png'});await p.waitForTimeout(1800);await p.screenshot({path:'tools/shots/final/cine-b.png'});await c.close();}
console.log('errors',errs.length,errs.slice(0,4));await b.close();})();
