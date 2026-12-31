/* Clocktower tab. `node tools/tower-shots.js flow` plays it by touch: open, buy, strike, mount, ring, close.
   Otherwise: screenshots of every Hour state at 360x740, 390x844 and 1280x800 (one device px a css px), plus layout checks (dev only, never shipped).
   node build.js && node tools/tower-shots.js [scenario ...]   ->  tools/shots/tower/<scenario>-<width>.png
   Checks per shot: no horizontal overflow, every control at least 44 px tall (hit area included), tab labels not clipped,
   no em dash on screen, no console errors. Exits 1 on any failure. */
'use strict';
const path = require('path'), fs = require('fs');
const { loadPW, open } = require('./integ-lib');
const OUT = path.join(__dirname, 'shots', 'tower');
const SIZES = [[360, 740], [390, 844], [1280, 800]];

/* one state per scenario: { hour, ...changes }, applied to a fresh game in the page */
const SCEN = {
  new:      { hour: 0 },
  climb:    { hour: 0, wheels: [6, 3, 1], strokes: 0.2, sparks: 3e6 },
  ready:    { hour: 0, wheels: [14, 6, 3], strokes: 1.6 },
  hour1:    { hour: 1, wheels: [3], strokes: 0.01 },
  hour1on:  { hour: 1, wheels: [9, 4, 1], strokes: 0.3, pend: 'medium' },
  hour2:    { hour: 2, wheels: [2], strokes: 0.001 },
  hour2on:  { hour: 2, wheels: [12, 7, 3], strokes: 0.2, comp: 'moonphase', own: ['repeater'], wear: 0.45, pend: 'long' },
  hour3:    { hour: 3, wheels: [18, 11, 6, 3], strokes: 0.3, comp: 'tourbillon', own: ['fusee'], wear: 1, swings: 2, pend: 'short' },
  quarter:  { hour: 3, wheels: [18, 11, 6, 3, 1], strokes: 0.6, comp: 'fusee', wear: 0.2, swings: 3 },
  hour4:    { hour: 4, comp: 'fusee', own: ['tourbillon', 'repeater', 'moonphase'], wear: 1, pend: 'medium' },
  hour4sel: { hour: 4, comp: 'fusee', wear: 1, best: 820, pick: 3, scroll: '.tw-peal' },
  ups:      { hour: 4, comp: 'tourbillon', own: ['fusee', 'repeater', 'moonphase'], wear: 1, lvl: { tourbillon: 1, fusee: 5, repeater: 1 }, scroll: '.tw-comps' },
  peal:     { hour: 4, comp: 'fusee', wear: 1, best: 620, peal: ['hand', 'fog', 'rust'], scroll: '.tw-peal' },
  big:      { hour: 3, wheels: [18, 11, 6, 3, 1], strokes: 0.6, swings: 3, huge: true },
  hour5:    { hour: 5, wheels: [16, 10, 6, 3], strokes: 0.3, comp: 'fusee', comp2: 'repeater', own: ['tourbillon', 'moonphase'], wear: 1, swings: 1, pend: 'long' },
  hour5one: { hour: 5, wheels: [9, 4], strokes: 0.1, comp: 'moonphase', own: ['tourbillon'], wear: 1 },
  hour6:    { hour: 6, wheels: [18, 11, 6, 3, 1], strokes: 0.4, comp: 'tourbillon', comp2: 'moonphase', wear: 1, swings: 2, march: ['moth'], pend: 'short' },
  hour6mid: { hour: 6, wheels: [18, 11, 6, 3, 1], strokes: 0.4, comp: 'tourbillon', comp2: 'repeater', wear: 1, march: ['moth', 'beetle', 'owl', 'fox', 'hare'], part: 0.4 },
  cross:    { hour: 6, wheels: [18, 11, 6, 3, 1], strokes: 0.4, comp: 'tourbillon', comp2: 'repeater', wear: 1, swing: true },
  hour7:    { hour: 7, wheels: [20, 13, 8, 5, 2], strokes: 0.5, comp: 'tourbillon', comp2: 'repeater', wear: 1, march: ['moth', 'beetle', 'owl'], ninth: 4, pend: 'long' },
  hour8:    { hour: 8, comp: 'moonphase', comp2: 'fusee', wear: 1, march: ['moth', 'beetle', 'owl', 'fox'], ninth: 9, pend: 'long' },
  seats:    { hour: 2, wheels: [12, 7], strokes: 0.3 },
  door:     { tab: 'menagerie', lucid: false, dreams: 5, scroll: '.mg-door' },
  dooropen: { tab: 'menagerie', scroll: '.mg-door' },
  nolucid:  { tab: 'mech', lucid: false, dreams: 5 }
};

function seed(o) {
  const I = IDOL, s = I.S, BN = I.BN, T = I.BAL.TOWER, B = I.BAL;
  s.pawl = true; s.built = 7; s.counts.rewinds = 90; s.counts.overhauls = 30; s.counts.awakens = 24;
  s.lucid = o.lucid !== false;
  ['workshop', 'automaton', 'menagerie'].forEach(t => { s.seen['tab:' + t] = true; });
  B.DREAMS.forEach((d, i) => { if (s.lucid || i < o.dreams) s.dreams.done[d.id] = true; });
  B.CREATURES.forEach(c => { s.creatures[c.id] = true; });
  const e = o.huge ? 388 : 41;
  I.sim.addRes(s, 'ticks', BN.pow10(o.huge ? 412 : 317)); I.sim.addRes(s, 'cogs', BN.pow10(e).mul(4.56)); I.sim.addRes(s, 'blueprints', BN.pow10(o.huge ? 112 : 9).mul(7.89));
  s.res.sparks = BN.from(o.sparks || 4.2e6); s.tot.sparks = BN.from(6e9);
  const t = s.tower;
  if (t) {
    t.hour = o.hour || 0; t.swings = o.swings || 0; t.swingsTotal = 5;
    (o.wheels || []).forEach((l, i) => { t.wheels[i].lvl = l; t.wheels[i].mult = BN.from(1 + l * 0.37 * (i + 1)); });
    const at = T.HOURS[t.hour] && T.HOURS[t.hour].at;
    if (at && o.strokes) t.strokes = BN.from(at).mul(o.strokes);
    if (t.hour) { s.tot.chimes = BN.from(200); s.res.chimes = BN.from(o.huge ? 12345678 : 37); }
    (o.own || []).concat(o.comp || []).forEach(id => { t.comps[id] = { own: true, wear: o.wear || 0, lvl: (o.lvl || {})[id] || 0 }; });
    if (o.comp) t.slots[0] = o.comp;
    if (o.comp2) { t.comps[o.comp2] = { own: true, wear: o.wear || 0, lvl: 0 }; t.slots[1] = o.comp2; }
    if (o.march) t.march.gone = o.march;
    if (o.part) { t.march.part = o.part; t.march.on = t.march.order[o.march.length]; }
    if (t.hour >= T.NINTH_HOUR) { t.ninth.lvl = o.ninth || 1; t.ninth.turns = BN.from(4321); }
    if (o.pend) { t.pend.on = true; t.pend.len = o.pend; }
    if (o.best) T.CHANGES.forEach((c, k) => { t.peal.best[c.id] = k % 4 === 3 ? 0 : o.best * (1 - k / 12); });
    if (o.peal) t.peal.active = o.peal;
  }
  I.dirty(s);
  I.ui.update(s);
  I.ui.go(o.tab || 'tower');
  if (o.swing) { s.time.awaken = 90; I.act(s, { k: 'awaken' }); }       // the shot falls about when the creature is over the dial
}
function check() {
  const bad = [], p = document.querySelector('.panel:not([hidden])');
  if (document.documentElement.scrollWidth > innerWidth) bad.push('page overflows sideways');
  if (p.scrollWidth > p.clientWidth) bad.push('panel overflows sideways by ' + (p.scrollWidth - p.clientWidth));
  p.querySelectorAll('.tw *').forEach(n => { const r = n.getBoundingClientRect(); if (r.width && r.right > innerWidth + 0.5) bad.push('past the edge: ' + n.className); });
  p.querySelectorAll('.tw button, .mg-door button').forEach(b => {
    const r = b.getBoundingClientRect(); if (!r.width) return;
    if (r.height < 44 && !b.classList.contains('toggle')) bad.push('short target ' + Math.round(r.height) + ': ' + b.className);
  });
  p.querySelectorAll('.tw-fig b, .tw-slot b, .tw .buy-title').forEach(n => { if (n.offsetWidth && n.scrollWidth > n.clientWidth + 1) bad.push('clipped: ' + n.textContent); });
  const lb = [...document.querySelectorAll('.tab')].filter(n => !n.hidden).map(n => { const l = n.querySelector('.tab-lbl'); const g = document.createRange(); g.selectNodeContents(l); return [l.textContent, g.getBoundingClientRect(), n.getBoundingClientRect()]; });
  lb.forEach(x => { if (x[1].width > x[2].width - 2) bad.push('tab label too wide: ' + x[0] + ' ' + x[1].width.toFixed(1) + '/' + x[2].width.toFixed(1)); });
  const cs = [...document.querySelectorAll('.cur')].map(n => n.getBoundingClientRect()).filter(r => r.width);
  if (cs.length && (Math.max(...cs.map(r => r.top)) - Math.min(...cs.map(r => r.top)) > 2 || cs.some(r => r.right > innerWidth || r.left < 0))) bad.push('currency row wraps or overflows');
  p.querySelectorAll('.tw, .mg-door').forEach(n => { if (n.innerText.includes('\u2014')) bad.push('em dash on screen'); });
  return bad;
}
/* the whole tab by touch, once (`flow 390` for the wider phone); prints one line a step */
async function flow(b) {
let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x === undefined ? '' : JSON.stringify(x)); };
const g=await open(b,{vp:process.argv[3]==='390'?{width:390,height:844}:{width:360,height:740},wait:400});const {p,ev,tap}=g;
await ev(()=>{const s=IDOL.S;s.pawl=true;s.seen['tab:automaton']=true;s.counts.overhauls=1;IDOL.dirty(s);IDOL.ui.go('automaton');IDOL.ui.update(s)});ok('no skip switch before Lucid',!(await g.visible('.am-skip')));await ev(()=>IDOL.ui.go('mech'));
ok('no tower tab before Lucid',await ev(()=>document.querySelector('[aria-label="Clocktower"].tab').offsetWidth===0&&IDOL.ui.go('tower')===false&&IDOL.ui.tab==='mech'));
await ev(()=>{const I=IDOL,s=I.S,BN=I.BN;s.pawl=true;s.built=7;s.counts.rewinds=90;s.counts.overhauls=30;s.counts.awakens=24;I.BAL.DREAMS.forEach(d=>s.dreams.done[d.id]=true);I.BAL.CREATURES.forEach(c=>s.creatures[c.id]=true);
 s.lucid=true;s.res.sparks=BN.from(5e6);s.tot.sparks=BN.from(6e9);s.tower.wheels[0].lvl=9;s.tower.strokes=BN.from(I.BAL.TOWER.HOURS[0].at);['workshop','automaton','menagerie'].forEach(t=>s.seen['tab:'+t]=true);I.dirty(s);I.emit('challenge',{type:'done',kind:'dream',id:I.BAL.DREAMS[0].id});I.emit('lucid',{});});
await p.waitForTimeout(700);
ok('tab appears with a dot',await ev(()=>{const t=document.querySelector('[aria-label="Clocktower"].tab');return t.offsetWidth>0&&t.classList.contains('has-dot')}));
ok('the opening has the screen, and no toast over it',await ev(()=>IDOL.fx.cinematicActive()&&!document.querySelector('#toasts .toast:not(.out)')));
await p.waitForTimeout(2800);await p.screenshot({path:OUT+'/f-opens.png'});
{await g.touch('touchStart',180,400);await p.waitForTimeout(40);await g.touch('touchEnd');}
await p.waitForTimeout(900);
ok('a tap ends it on the Clocktower tab',await ev(()=>!IDOL.fx.cinematicActive()&&IDOL.ui.tab==='tower'));
ok('then the Dream gets its toast',await ev(()=>/^Dream complete/.test(document.getElementById('toasts').innerText)),await ev(()=>document.getElementById('toasts').innerText));
await p.screenshot({path:OUT+'/f-landed.png'});
await tap('.tab[aria-label="Mechanism"]');
const inPanel=q=>ev(q=>{const r=document.querySelector(q).getBoundingClientRect(),b=document.querySelector('.panel:not([hidden])').getBoundingClientRect();return r.height>0&&r.top>=b.top&&r.bottom<=b.bottom},q);
await tap('#goal');await p.waitForTimeout(500);ok('the ready goal opens on Strike',await inPanel('.tw-strike'));await p.screenshot({path:OUT+'/f-goal.png'});
await ev(()=>{document.querySelector('.panel:not([hidden])').scrollTop=0;const w=IDOL.S.tower.wheels[0];w.l0=w.lvl;w.lvl=0});await p.waitForTimeout(400);await tap('#goal');await p.waitForTimeout(400);ok('the wheel goal opens on the wheel',await inPanel('.tw-list .buy'));
await ev(()=>{const w=IDOL.S.tower.wheels[0];w.lvl=w.l0;delete w.l0});
await tap('.tab[aria-label="More"]');await p.waitForTimeout(500);
ok('glow under More',await ev(()=>{const c=q=>{const r=document.querySelector(q).getBoundingClientRect();return r.left+r.width/2};return Math.abs(c('.tab-ind')-c('.tab.is-on'))<1.5}));
await tap('.tab[aria-label="Menagerie"]');await p.waitForTimeout(400);
await tap('.mg-door-go');ok('door leads to tab',await ev(()=>IDOL.ui.tab)==='tower');
await p.goBack();await p.waitForTimeout(300);ok('Back returns to Mechanism',await ev(()=>IDOL.ui.tab)==='mech');
await tap('.tab[aria-label="Clocktower"]');await p.waitForTimeout(300);await ev(()=>document.querySelector('.panel:not([hidden])').scrollTop=0);
ok('dot cleared',await ev(()=>!document.querySelector('[aria-label="Clocktower"].tab').classList.contains('has-dot')));
const lv=()=>ev(()=>IDOL.S.tower.wheels.map(w=>w.lvl).join());const l0=await lv();await tap('.tw-list .buy');ok('wheel buys',(await lv())!==l0,await lv());
await ev(()=>{const c=document.getElementById('tower'),h=IDOL.towerStage.hourAt(c.clientWidth,c.clientHeight,8),r=c.getBoundingClientRect();window.__tap=[r.left+h.x,r.top+h.y]});
{const t=await ev(()=>__tap);await g.touch('touchStart',t[0],t[1]);await p.waitForTimeout(40);await g.touch('touchEnd');await p.waitForTimeout(300);}
ok('dial names an Hour',await ev(()=>/Hour IX\. .*Still being built/.test(document.getElementById('toasts').innerText)),await ev(()=>document.getElementById('toasts').innerText));
await tap('.tw-names-btn');ok('twelve names',await ev(()=>[...document.querySelectorAll('.tw-names li')].filter(n=>n.offsetWidth&&n.scrollWidth<=n.clientWidth).length)===12);await p.screenshot({path:OUT+'/f-names.png'});await tap('.tw-names-btn');
{const build=()=>ev(async()=>{const s=IDOL.S,b=s.built;s.built=1;delete s.seen['cine:'+IDOL.BAL.PARTS[1].id];s.res.blueprints=IDOL.BN.pow10(60);IDOL.dirty(s);const ok=IDOL.act(s,{k:'build'});await new Promise(r=>setTimeout(r,400));const c=IDOL.fx.cinematicActive();s.built=b;IDOL.dirty(s);return [!!ok,c]});
ok('no switch on the Clocktower',!(await g.visible('.tw-skip')));await tap('.tab[aria-label="Automaton"]');await p.waitForTimeout(500);await ev(()=>document.querySelector('.am-skip').scrollIntoView({block:'center'}));await p.waitForTimeout(300);await p.screenshot({path:OUT+'/f-skip.png'});
await tap('.am-skip .toggle');ok('skip build scenes: on, and Settings agrees',await ev(()=>IDOL.S.settings.skipBuilds===true&&document.querySelector('.am-skip .toggle').getAttribute('aria-pressed')==='true'));
const q=await build();ok('a part goes in with no scene',q[0]&&!q[1],q);await tap('.am-skip .toggle');ok('and off again',await ev(()=>IDOL.S.settings.skipBuilds===false));await tap('.tab[aria-label="Clocktower"]');await p.waitForTimeout(300);}
await tap('.tw-strike');await p.waitForTimeout(300);await p.screenshot({path:OUT+'/f-ask.png'});await g.confirm();
await p.waitForTimeout(2500);await p.screenshot({path:OUT+'/f-cine.png'});
ok('struck',await ev(()=>IDOL.S.tower.hour)===1);
await p.waitForFunction(()=>!IDOL.fx.cinematicActive(),null,{timeout:20000});await p.waitForTimeout(1800);await p.screenshot({path:OUT+'/f-reveal.png'});
ok('Pendulum in view',await ev(()=>{const r=document.querySelector('.tw-pend').getBoundingClientRect();return r.top>300&&r.top<600}));
await tap('.tw-pend .toggle');ok('pendulum on',await ev(()=>IDOL.S.tower.pend.on));await tap('.tw-seg button:nth-child(3)');ok('length long',await ev(()=>IDOL.S.tower.pend.len)==='long');
await ev(()=>{const s=IDOL.S;s.tower.pend.on=false;s.tower.hour=4;s.res.chimes=IDOL.BN.from(500);IDOL.dirty(s);IDOL.ui.update(s)});
for(let i=1;i<3;i++)await tap('.tw-comp:nth-child('+i+') .buy:not([hidden])');
ok('two owned',await ev(()=>Object.values(IDOL.S.tower.comps).filter(c=>c.own).length)===2);
await tap('.tw-comp:nth-child(2) .buy:not([hidden])');ok('a second tap upgrades',await ev(()=>IDOL.S.tower.comps.fusee.lvl)===1);
await tap('.tw-comp:nth-child(1) .tw-mount');const a=await ev(()=>IDOL.S.tower.slots[0]);await tap('.tw-comp:nth-child(2) .tw-mount');const c=await ev(()=>IDOL.S.tower.slots[0]);
ok('one-tap swap',a&&c&&a!==c&&!(await g.visible('.modal')),[a,c]);await tap('.tw-comp:nth-child(2) .tw-mount');ok('remove',await ev(()=>IDOL.S.tower.slots[0])===null);
/* the stage: a tap on the empty seat leads to the slot below; the installed wheels and the Idol turn, the rest stand still */
await ev(()=>{const s=IDOL.S;s.tower.hour=3;s.tower.wheels.forEach((w,i)=>{w.l0=w.lvl;w.lvl=i<2?7:0});IDOL.dirty(s);IDOL.ui.update(s);document.querySelector('.panel:not([hidden])').scrollTop=0});await p.waitForTimeout(500);
{const t=await ev(()=>{const c=document.getElementById('tower'),r=c.getBoundingClientRect();for(let y=0;y<r.height;y+=4)for(let x=0;x<r.width;x+=4){const h=IDOL.towerStage.hit(r.width,r.height,x,y,1);if(h&&h.slot===0)return [r.left+x+8,r.top+y+12]}return null});
ok('a seat on the dial',!!t);await g.touch('touchStart',t[0],t[1]);await p.waitForTimeout(40);await g.touch('touchEnd');await p.waitForTimeout(900);
ok('its tap shows the slot',await ev(()=>{const r=document.querySelector('.tw-comp').getBoundingClientRect();return r.top>200&&r.top<innerHeight-60}));}
await ev(()=>{document.querySelector('.panel:not([hidden])').scrollTop=0});await p.waitForTimeout(300);
const turned=()=>ev(async()=>{const patch=()=>{const c=document.getElementById('tower'),L=IDOL.towerStage.layout(c.clientWidth,c.clientHeight),d=c.width/c.clientWidth,o=document.createElement('canvas'),x=o.getContext('2d',{willReadFrequently:true});o.width=c.width;o.height=c.height;x.drawImage(c,0,0);return L.wheels.map(w=>Array.from(x.getImageData((w.x-L.r*.5)*d|0,(w.y-L.r*.5)*d|0,L.r*d|0,L.r*d|0).data).join())};const a=patch();await new Promise(r=>setTimeout(r,400));const b=patch();return a.map((v,i)=>v!==b[i])});
{const w=await turned();ok('installed wheels turn, the rest stand still',w[0]&&w[1]&&!w[3]&&!w[4],w);}
await ev(()=>{const s=IDOL.S;s.tower.hour=4;s.tower.wheels.forEach(w=>{w.lvl=w.l0;delete w.l0});IDOL.dirty(s);IDOL.ui.update(s)});
await tap('.tw-change:nth-child(1)');await tap('.tw-pealbtn');ok('one change refused',!(await g.visible('.modal'))&&await ev(()=>!IDOL.S.tower.peal.active));
await tap('.tw-change:nth-child(6)');await tap('.tw-pealbtn');await p.waitForTimeout(300);await g.confirm();await p.waitForTimeout(600);
ok('peal rings',await ev(()=>IDOL.S.tower.peal.active));ok('banner',!!(await g.visible('.chal-leave')));
await p.waitForTimeout(1500);await tap('.chal-leave');await p.waitForTimeout(400);ok('rung out from banner',await ev(()=>IDOL.S.tower.peal.active===null&&IDOL.S.tower.peal.best.hand>0),await ev(()=>IDOL.S.tower.peal.best));
await p.screenshot({path:OUT+'/f-after.png'});
await ev(()=>document.querySelector('.panel:not([hidden])').scrollTop=0);await p.waitForTimeout(3000);
const cost=await ev(()=>{const c=document.createElement('canvas');c.width=1170;c.height=870;const x=c.getContext('2d'),v={hour:3,built:4,progress:.5,quarterPos:1,quarterOpen:true,moon:{phase:.3},slots:['moonphase','fusee','tourbillon'].map(id=>({id,wear:.5,strength:.5})),swingT:1,next:.6,wind:.5,climb:.5,run:1,swings:3,wheels:[9,4,2,1,0].map(l=>({lvl:l,open:true,can:true}))};IDOL.towerStage.paint(x,390,290,v,0);const t=performance.now();for(let i=0;i<100;i++)IDOL.towerStage.paint(x,390,290,v,i/30);return (performance.now()-t)/100});ok('dial ms a frame',cost<4,cost);
const lr=await ev(async()=>{let n=0;const d=Object.getOwnPropertyDescriptor(Element.prototype,'clientWidth').get,o=Element.prototype.getBoundingClientRect;const dial=document.getElementById('tower');Object.defineProperty(dial,'clientWidth',{get(){n++;return d.call(this)}});dial.getBoundingClientRect=function(){n++;return o.call(this)};await new Promise(r=>setTimeout(r,1000));return n});ok('no layout reads while idle',lr===0,lr);
await ev(()=>{IDOL.S.settings.reducedMotion=true;IDOL.ui.update(IDOL.S)});const n=await ev(async()=>{const o=IDOL.towerStage.paint;let n=0;IDOL.towerStage.paint=function(){n++;return o.apply(this,arguments)};await new Promise(r=>setTimeout(r,1000));IDOL.towerStage.paint=o;return n});ok('reduced motion: still dial',n<=1,n);
await ev(()=>{IDOL.S.lucid=false;IDOL.dirty(IDOL.S);IDOL.ui.update(IDOL.S)});ok('closes if not Lucid',await ev(()=>IDOL.ui.tab)==='mech');
ok('no errors',!g.errs.length,g.errs);
return bad;
}
(async () => {
  if (process.argv[2] === 'flow') {
    fs.mkdirSync(OUT, { recursive: true });
    const fb = await loadPW().chromium.launch(), n = await flow(fb);
    await fb.close();
    process.exit(n ? 1 : 0);
  }
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCEN);
  fs.mkdirSync(OUT, { recursive: true });
  const b = await loadPW().chromium.launch();
  let fail = 0;
  for (const name of names) for (const [w, h] of SIZES) {
    const o = SCEN[name], g = await open(b, { vp: { width: w, height: h }, dsf: 1, desktop: w > 1000, wait: 400 });
    await g.p.evaluate(seed, o);
    if (o.pick) await g.p.evaluate(n => { [...document.querySelectorAll('.tw-change')].slice(0, n).forEach(x => x.click()); }, o.pick);
    await g.p.waitForTimeout(+process.env.SETTLE || 500);           // SETTLE=8000: past the seeded state's own toasts and sparks
    if (o.scroll) await g.p.evaluate(q => document.querySelector(q).scrollIntoView(), o.scroll);
    await g.p.waitForTimeout(500);
    await g.p.screenshot({ path: path.join(OUT, name + '-' + w + '.png') });
    const bad = (await g.p.evaluate(check)).concat(g.errs);
    /* the whole panel in one picture: the viewport grows by what is scrolled away */
    const extra = await g.p.evaluate(() => { const p = document.querySelector('.panel:not([hidden])'); p.scrollTop = 0; return p.scrollHeight - p.clientHeight; });
    if (extra > 0 && (o.tab || 'tower') === 'tower') {
      await g.p.setViewportSize({ width: w, height: h + extra });
      await g.p.waitForTimeout(350);
      await g.p.screenshot({ path: path.join(OUT, name + '-' + w + '-full.png') });
    }
    if (bad.length) { fail++; console.log('FAIL', name, w, '\n  ' + bad.join('\n  ')); } else console.log('ok  ', name, w);
    await g.ctx.close();
  }
  await b.close();
  process.exit(fail ? 1 : 0);
})();
