const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const p=await c.newPage();const e=[],reqs=[];
p.on('console',m=>m.type()==='error'&&e.push(m.text()));p.on('pageerror',x=>e.push(x.message));p.on('request',r=>reqs.push(r.url()));
await p.goto(process.argv[2],{waitUntil:'load'});await p.waitForTimeout(3000);
console.log('title',await p.title(),'| booted',await p.evaluate(()=>!!(window.IDOL&&IDOL.S)),'| errors',e.length,e.slice(0,3));console.log('requests:',[...new Set(reqs.map(u=>u.split('?')[0]))].join('\n  '));await b.close();})();
