for (const f of ['00-bignum','01-format','02-balance','03-state','04-sim','05-layers','06-body','07-endgame','10-save']) require('../src/'+f+'.js');
const I=IDOL;
function play(secs, auto){ const s=I.newState(0); s.pawl=true; I.sim.addRes(s,'ticks',I.BN.from(100));
  for(let k=0;k<secs*20;k++){ I.sim.step(s,0.05); if(k%20==0){ for(let i=0;i<8;i++){I.act(s,{k:'gear',t:'main',i,n:'max'}); if(I.can(s,{k:'temper',i}))I.act(s,{k:'temper',i});} ['bell','ratchet','oil','esc'].forEach(id=>I.act(s,{k:'global',id,n:1})); } }
  if(auto){ s.workshop.hand=1; s.workshop.apprentice=1; I.dirty(s);} return s; }
function cmp(label, s0, T){ const a=I.util.clone(s0), b=I.util.clone(s0);
  const t0=a.tot.ticks.log10();
  for(let k=0;k<T*20;k++) I.sim.step(a,0.05);
  b._offline=true; I.sim.advance(b,T,I.BAL.OFFLINE_STEPS); b._offline=false;
  console.log(label.padEnd(34),'T='+String(T).padStart(6),'start e'+t0.toFixed(2),' live e'+a.tot.ticks.log10().toFixed(3),' offline e'+b.tot.ticks.log10().toFixed(3),' ratio x'+b.tot.ticks.div(a.tot.ticks).toNumber().toPrecision(4), ' step='+(T/Math.min(I.BAL.OFFLINE_STEPS,Math.ceil(T/0.05))).toFixed(2)+'s'); }
for (const [secs,auto] of [[120,false],[400,false],[400,true],[1500,true]]) { const s=play(secs,auto);
  for (const T of [600,3600,28800]) cmp(`played ${secs}s auto=${auto}`, s, T); }
