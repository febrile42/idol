const path=require('path');const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const e=[];let fails=0;const ok=(c,m)=>{console.log((c?'  ok   ':'  FAIL ')+m);if(!c)fails++;};
for(const w of [360,390]){const c=await b.newContext({viewport:{width:w,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();p.on('pageerror',x=>e.push(x.message));p.on('console',m=>m.type()==='error'&&e.push(m.text()));
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(600);
await p.evaluate(()=>{const I=IDOL,s=I.S;s.pawl=true;s.counts.rewinds=9;s.counts.overhauls=9;s.counts.awakens=1;s.creatures.moth=true;s.built=4;['heart','lungs','larm','rarm'].forEach(t=>s.trains[t][0].lvl=2);s.res.blueprints=I.BN.from(4200);s.auto.trains.reserve=true;s.dev.speed=0;I.dirty(s);I.ui.go('workshop');});await p.waitForTimeout(700);
const row=p.locator('[data-auto="trains"]');await row.scrollIntoViewIfNeeded();await p.waitForTimeout(300);
console.log(w+'px:',(await row.innerText()).replace(/\n+/g,' | '));
const h0=await row.evaluate(n=>n.offsetHeight);
ok(await row.locator('.ws-chip:visible').count()===4,'one chip per built train (4)');
await row.locator('.ws-chip',{hasText:'Left Arm'}).tap();await p.waitForTimeout(250);
ok(await p.evaluate(()=>IDOL.S.auto.trains.feed.larm===false&&IDOL.S.auto.trains.feed.heart===true),'tapping Left Arm switches only that train off');
await row.locator('.ws-moth-res').tap();await p.waitForTimeout(250);
ok(await p.evaluate(()=>IDOL.S.auto.trains.reserve===false),'tapping the reserve line switches it off');
console.log('   ',await row.locator('.ws-moth-line').innerText());
await row.locator('.ws-moth-res').tap();await p.waitForTimeout(250);
await p.evaluate(()=>{IDOL.S.res.blueprints=IDOL.BN.from(90000);IDOL.dirty(IDOL.S);IDOL.ui.update(IDOL.S);});await p.waitForTimeout(400);
console.log('   ',await row.locator('.ws-moth-line').innerText());
ok(await row.evaluate(n=>n.offsetHeight)===h0,'the row keeps its height ('+h0+')');
ok(await row.evaluate(n=>[...n.querySelectorAll('.ws-chip,.ws-moth-res')].filter(x=>x.offsetParent).every(x=>x.getBoundingClientRect().height>=44)),'every control is at least 44 px tall');
await p.screenshot({path:'tools/shots/final/moth-'+w+'.png',clip:await row.evaluate(n=>{const r=n.getBoundingClientRect();return {x:0,y:Math.max(0,r.top-8),width:innerWidth,height:Math.min(r.height+16,innerHeight-Math.max(0,r.top-8))};})});
// the same switch on the part screen
await p.evaluate(()=>{IDOL.ui.go('automaton');IDOL.ui.automaton.open('lungs');});await p.waitForTimeout(500);
const feed=p.locator('.am-feed:visible');ok(await feed.count()===1,'the Lungs screen has the Moth switch');
await feed.tap();await p.waitForTimeout(250);ok(await p.evaluate(()=>IDOL.S.auto.trains.feed.lungs===false),'tapping it switches the Lungs train off');
await c.close();}
ok(e.length===0,'no console errors '+JSON.stringify(e.slice(0,2)));await b.close();console.log(fails?'moth: '+fails+' FAILED':'moth: all checks passed');process.exit(fails?1:0);})();
