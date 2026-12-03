for (const f of ['00-bignum','01-format','02-balance','03-state','04-sim','05-layers','06-body','07-endgame']) require('../src/'+f+'.js');
const I=IDOL;
function buyAll(s,temper){for(let i=0;i<8;i++){I.act(s,{k:'gear',t:'main',i,n:'max'});if(temper&&I.can(s,{k:'temper',i}))I.act(s,{k:'temper',i});}['bell','ratchet','oil','esc'].forEach(id=>I.act(s,{k:'global',id,n:'max'}));}
// reach a state where the Heart is Titanium at its cap and can Temper
const s=I.newState(0);s.pawl=true;I.sim.addRes(s,'ticks',I.BN.from(100));
let found=null;for(let k=0;k<20*6000&&!found;k++){I.sim.step(s,0.05);if(k%20===0){for(let i=0;i<8;i++){I.act(s,{k:'gear',t:'main',i,n:'max'});const g=s.trains.main[i];if(I.can(s,{k:'temper',i})){if(i===0&&g.temper===3){found=k/20;break;}I.act(s,{k:'temper',i});}}['bell','ratchet','oil','esc'].forEach(id=>I.act(s,{k:'global',id,n:'max'}));}}
const g=s.trains.main[0];console.log('state at',found,'s: Heart lvl',g.lvl,'/',I.sim.cap(s,0),'tier',g.temper,' rate',I.fmt(I.sim.rate(s,'main')),' instant pct',(I.econ.pct(s,{k:'temper',i:0})*100).toFixed(1)+'%');
const A=I.util.clone(s),Bs=I.util.clone(s);I.act(Bs,{k:'temper',i:0});
// both keep buying everything else; A never tempers the Heart, B did
const row=[];for(let t=1;t<=1800;t++){for(let k=0;k<20;k++){I.sim.step(A,0.05);I.sim.step(Bs,0.05);} for(const [st,isA] of [[A,1],[Bs,0]]){for(let i=0;i<8;i++){I.act(st,{k:'gear',t:'main',i,n:'max'});if(i>0&&I.can(st,{k:'temper',i}))I.act(st,{k:'temper',i});}['bell','ratchet','oil','esc'].forEach(id=>I.act(st,{k:'global',id,n:'max'}));}
 if([5,15,30,60,120,300,600,1200,1800].includes(t)) row.push(String(t).padStart(5)+'s  hold: '+I.fmt(I.sim.rate(A,'main')).padStart(8)+'/s total '+I.fmt(A.tot.ticks).padStart(8)+'   temper: '+I.fmt(I.sim.rate(Bs,'main')).padStart(8)+'/s total '+I.fmt(Bs.tot.ticks).padStart(8)+'  Heart lvl '+Bs.trains.main[0].lvl+'/'+I.sim.cap(Bs,0));}
console.log(row.join('\n'));
