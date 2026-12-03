const path=require('path');const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const e=[];
async function run(name,w,h,fn,after,clip){const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();p.on('pageerror',x=>e.push(name+': '+x.message));p.on('console',m=>m.type()==='error'&&e.push(name+': '+m.text()));
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(600);await p.evaluate(fn);await p.waitForTimeout(1800);if(after){console.log(name,'->',await p.evaluate(after));await p.waitForTimeout(700);}
await p.screenshot({path:'tools/shots/final/'+name+'.png',clip:clip||{x:0,y:0,width:w,height:h}});await c.close();}
const mid=`(()=>{const I=IDOL,s=I.S;s.pawl=true;s.counts.rewinds=20;s.counts.overhauls=4;s.built=2;s.trains.heart[0].lvl=2;s.trains.lungs[0].lvl=3;s.res.blueprints=I.BN.from(3.38);s.time.overhaul=420;I.sim.addRes(s,'ticks',I.BN.from('8.5e62'));for(let i=0;i<8;i++){s.trains.main[i].lvl=20;}I.dirty(s);I.ui.go('automaton');})()`;
await run('goal-390',390,844,mid,null);
await run('goal-360',360,640,mid,null);
await run('goal-locked-tap',390,844,mid,`(()=>{const el=[...document.querySelectorAll('#panel button, #panel [role=button]')].find(x=>/LEGS/i.test(x.textContent));if(el){el.scrollIntoView({block:'center'});el.click();}return (document.querySelector('.toast')||{}).textContent||'no toast';})()`,{x:0,y:0,width:390,height:520});
await run('goal-first',390,844,`(()=>{const I=IDOL,s=I.S;s.pawl=true;s.counts.rewinds=3;I.sim.addRes(s,'ticks',I.BN.from('1e22'));I.dirty(s);})()`,null,{x:0,y:0,width:390,height:330});
await run('goal-mech',390,844,mid.replace("I.ui.go('automaton')","I.ui.go('mech')"),null,{x:0,y:0,width:390,height:330});
console.log('errors',e.length,e.slice(0,3));await b.close();})();
