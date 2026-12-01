const path=require('path');const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const errs=[];
for(const [name,file,tab] of [['hub','built.json','automaton'],['menagerie','lucid.json','menagerie'],['workshop','rewind.json','workshop']]){
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();
p.on('console',m=>m.type()==='error'&&errs.push(name+': '+m.text()));p.on('pageerror',e=>errs.push(name+': '+e.message));
const raw=require('fs').readFileSync('tools/integ-state/'+file,'utf8');
await p.addInitScript(r=>{try{const j=JSON.parse(r);const s=typeof j==='string'?j:(j['idol.save.v1']||r);const o=JSON.parse(s);if(o.time)o.time.lastSeen=Date.now();localStorage.setItem('idol.save.v1',JSON.stringify(o));}catch(e){localStorage.setItem('idol.save.v1',r);}},raw);
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(1200);
await p.evaluate(t=>{document.querySelectorAll('.modal .btn,.sheet .btn').forEach(x=>x.click());IDOL.ui.go(t);},tab);await p.waitForTimeout(1800);
await p.screenshot({path:'tools/shots/final/'+name+'.png',fullPage:false});await c.close();}
console.log('errors',errs.length,errs.slice(0,4));await b.close();})();
