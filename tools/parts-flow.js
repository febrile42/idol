const { chromium } = require(process.env.PW || '/home/shadows/.gstack/repos/gstack/node_modules/playwright');
const path=require('path');
(async()=>{
  const b=await chromium.launch(); const errs=[];
  async function open(part, code, w=390, h=844){
    const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,hasTouch:true,isMobile:true});
    const p=await ctx.newPage();
    p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errs.push(part+': '+m.text())}); p.on('pageerror',e=>errs.push(part+' pageerror '+e.message));
    await p.goto('file://'+path.join(__dirname,'parts-harness.html')); await p.waitForTimeout(400);
    await p.evaluate(({code,part})=>{const I=IDOL,BN=I.BN,s=I.S;s.dev.speed=0;s.built=7;s.seen['tab:automaton']=true;eval(code);I.dirty(s);I.ui.go('automaton');I.ui.panels.automaton.go(part);I.ui.update(s);document.getElementById('toasts').innerHTML='';},{code,part});
    await p.waitForTimeout(900); return p;
  }
  const shot=(p,n)=>p.screenshot({path:path.join(__dirname,'shots','parts-'+n+'.png')});
  // HEAD: tap m3 (Rhythm, cost 1e3) with thought 5000 => ready
  let p=await open('head',`s.res.thought=BN.from(5000); s.mind={m1:true};`);
  await p.evaluate(()=>document.querySelector('.panel[data-panel=automaton]').scrollTop=330);
  await p.waitForTimeout(300); await shot(p,'head-early-vp');
  await p.tap('.pp-nd[data-id=m3]'); await p.waitForTimeout(700); await shot(p,'head-sheet');
  await p.tap('.pp-sh-buy'); await p.waitForTimeout(700);
  console.log('m3 owned:', await p.evaluate(()=>IDOL.S.mind.m3), 'thought:', await p.evaluate(()=>IDOL.fmt(IDOL.S.res.thought)));
  await shot(p,'head-sheet-owned');
  await p.close();
  // locked sheet
  p=await open('head',`s.res.thought=BN.from(5); s.mind={};`);
  await p.tap('.pp-nd[data-id=m4]'); await p.waitForTimeout(700); await shot(p,'head-sheet-locked'); await p.close();
  // LEGS flow
  p=await open('legs',`s.res.miles=BN.from('3e12'); s.journeys.done={j1:true};`);
  await p.evaluate(()=>document.querySelector('.panel[data-panel=automaton]').scrollTop=520);
  await p.waitForTimeout(300);
  await p.tap('.pp-stop[data-state=ready] .pp-start >> nth=0'); await p.waitForTimeout(700); await shot(p,'legs-confirm');
  await p.tap('.modal-btns .btn.danger'); await p.waitForTimeout(900);
  console.log('active:', await p.evaluate(()=>IDOL.S.journeys.active));
  await shot(p,'legs-after-start');
  await p.tap('.pp-stop[data-state=active] .pp-leave'); await p.waitForTimeout(700);
  await p.tap('.modal-btns .btn.danger'); await p.waitForTimeout(900);
  console.log('active after leave:', await p.evaluate(()=>IDOL.S.journeys.active));
  await p.close();
  // spine tap vertebra
  p=await open('spine',`s.counts.overhauls=12;`);
  await p.evaluate(()=>document.querySelector('.panel[data-panel=automaton]').scrollTop=260); await p.waitForTimeout(300);
  await shot(p,'spine-early-vp');
  console.log(errs.join('\n')||'no errors'); await b.close();
})();
