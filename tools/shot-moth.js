const path=require('path');const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const e=[];for(const w of [360,390]){const c=await b.newContext({viewport:{width:w,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();p.on('pageerror',x=>e.push(x.message));p.on('console',m=>m.type()==='error'&&e.push(m.text()));
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(600);
await p.evaluate(()=>{const I=IDOL,s=I.S;s.pawl=true;s.counts.rewinds=9;s.counts.overhauls=9;s.counts.awakens=1;s.creatures.moth=true;s.built=3;['heart','lungs','larm'].forEach(t=>s.trains[t][0].lvl=2);s.res.blueprints=I.BN.from(4200);s.auto.trains.pool=I.BN.from(310);s.dev.speed=0;I.dirty(s);I.ui.go('workshop');});await p.waitForTimeout(700);
const row=p.locator('[data-auto="trains"]');await row.scrollIntoViewIfNeeded();await p.waitForTimeout(300);
console.log(w,'before:',(await row.innerText()).replace(/\n+/g,' | '));
const h0=await row.evaluate(n=>n.offsetHeight);
await row.locator('.ws-chip',{hasText:'50%'}).tap();await p.waitForTimeout(300);
console.log(w,'share now',await p.evaluate(()=>IDOL.S.auto.trains.share),'| chip targets',await row.evaluate(n=>[...n.querySelectorAll('.ws-chip')].map(x=>Math.round(x.getBoundingClientRect().height)).join(',')));
await row.locator('.ws-chip',{hasText:'All'}).tap();await p.waitForTimeout(300);
console.log(w,'all:',await row.locator('.ws-moth-line').innerText(),'| row height',h0,'->',await row.evaluate(n=>n.offsetHeight));
await row.locator('.ws-chip',{hasText:'25%'}).tap();await p.waitForTimeout(300);
await p.screenshot({path:'tools/shots/final/moth-'+w+'.png',clip:await row.evaluate(n=>{const r=n.getBoundingClientRect();return {x:0,y:Math.max(0,r.top-10),width:innerWidth,height:r.height+20};})});await c.close();}
console.log('errors',e);await b.close();})();
