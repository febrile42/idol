for (const f of ['00-bignum','01-format','02-balance','03-state','04-sim','05-layers','06-body','07-endgame']) require('../src/'+f+'.js');
const I=IDOL, s=I.newState(0); s.pawl=true;
I.sim.addRes(s,'ticks',I.BN.from(1e6));
for(let k=0;k<4000;k++){ I.sim.step(s,0.05); if(k%20==0){for(let i=0;i<8;i++){I.act(s,{k:'gear',t:'main',i,n:'max'}); if(I.can(s,{k:'temper',i}))I.act(s,{k:'temper',i});} ['bell','ratchet','oil','esc'].forEach(id=>I.act(s,{k:'global',id,n:1}));} }
I.sim.addRes(s,'ticks',I.BN.from(4e10)); s.res.cogs=I.BN.from(0);
console.log('ticks',I.fmt(s.res.ticks),'rate',I.fmt(I.sim.rate(s,'main')));
for(let r=0;r<6;r++){ for(let k=0;k<5;k++) I.sim.step(s,0.05);
  console.log(['mainspring','hand','wound','fineoil'].map(id=>id+' '+(I.econ.pct(s,{k:'workshop',id})*100).toFixed(3)).join(' | '),' ow',s.overwind.charge.toFixed(2), 'tr',s.time.rewind.toFixed(1)); }
const cl=I.util.clone(s); const b=I.sim.rate(cl,'main'); cl.res.cogs=I.BN.from(1); const b2=I.sim.rate(cl,'main'); console.log('rate w/ 0 cogs',b.toJSON(),'w/ 1 cog',b2.toJSON());
console.log(JSON.stringify(Object.keys(I.mods(s)).filter(k=>false)));
