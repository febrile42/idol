const { chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const fs=require('fs'),path=require('path');
const [,, scen, sel, name] = process.argv;
(async()=>{
  const b=await chromium.launch();
  const ctx=await b.newContext({viewport:{width:390,height:1700},deviceScaleFactor:3,hasTouch:true,isMobile:true});
  const p=await ctx.newPage(); const errs=[];
  p.on('console',m=>{if(m.type()==='error')errs.push(m.text())}); p.on('pageerror',e=>errs.push(e.message));
  await p.goto('file://'+path.join(__dirname,'parts-harness.html'));
  await p.waitForTimeout(400);
  const SC={spine:`s.counts.overhauls=47;`,spine3:`s.counts.overhauls=3;`,spineW:`s.counts.overhauls=130;`,head:`s.res.thought=BN.from('4e9'); s.mind={m1:true,m2:true,m3:true,m4:true,m5:true,m6:true,m7:true,m8:true,m9:true};`,head0:`s.res.thought=BN.from(250); s.mind={m1:true};`};
  const part=scen.replace(/\d|W|0/g,'');
  await p.evaluate(({code,part})=>{const I=IDOL,BN=I.BN,s=I.S;s.dev.speed=0;s.built=7;s.seen['tab:automaton']=true;eval(code);I.dirty(s);I.ui.go('automaton');I.ui.panels.automaton.go(part);I.ui.update(s);},{code:SC[scen],part});
  await p.waitForTimeout(1500);
  await p.evaluate(()=>{document.querySelectorAll('.toast').forEach(t=>t.remove());document.getElementById('toasts').innerHTML='';});
  const h=await p.locator(sel).first();
  await h.screenshot({path:path.join(__dirname,'shots','parts-'+name+'.png')});
  console.log(errs.join('\n')||'ok'); await b.close();
})();
