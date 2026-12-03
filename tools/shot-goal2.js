const path=require('path');const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const e=[];
for(const [w,h] of [[360,640],[412,915]]){const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,hasTouch:true,isMobile:true});const p=await c.newPage();p.on('pageerror',x=>e.push(x.message));p.on('console',m=>m.type()==='error'&&e.push(m.text()));
await p.goto('file://'+path.resolve('dist/idol.html'));await p.waitForTimeout(600);
await p.evaluate(()=>{const I=IDOL,s=I.S;s.pawl=true;s.counts.rewinds=20;s.counts.overhauls=4;s.built=2;s.seen['unlock:rewind']=s.seen['unlock:overhaul']=true;s.trains.heart[0].lvl=2;s.trains.lungs[0].lvl=3;s.res.blueprints=I.BN.from(3.38);s.time.overhaul=420;I.sim.addRes(s,'ticks',I.BN.from('8.5e62'));for(let i=0;i<8;i++)s.trains.main[i].lvl=20;I.dirty(s);I.ui.go('automaton');});
await p.waitForTimeout(5200);
console.log(w,'goal:',await p.evaluate(()=>document.getElementById('goal').innerText.replace(/\n/g,' | ')),'| h',await p.evaluate(()=>Math.round(document.getElementById('goal').getBoundingClientRect().height)));
console.log(w,'pace:',await p.evaluate(()=>{const x=document.querySelector('.am-oh-pace');return x&&!x.hidden?x.innerText.replace(/\n/g,' | '):'hidden'}));
console.log(w,'locked tap:',await p.evaluate(async()=>{document.querySelectorAll('.toast').forEach(t=>t.remove());const el=[...document.querySelectorAll('#panel button, #panel [role=button]')].find(x=>/LEGS/i.test(x.textContent));el.click();await new Promise(r=>setTimeout(r,300));const t=[...document.querySelectorAll('.toast')].pop();return t?t.textContent:'no toast'}));
await p.evaluate(()=>{const x=document.querySelector('.am-oh-pace');x&&x.scrollIntoView({block:'center'});});await p.waitForTimeout(500);
await p.screenshot({path:'tools/shots/final/goal2-'+w+'.png'});
await p.evaluate(()=>document.getElementById('goal').click());await p.waitForTimeout(300);await c.close();}
console.log('errors',e.length,e.slice(0,3));await b.close();})();
