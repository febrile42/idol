// Does an Overwind ending trigger an automatic reset? Plays a mid-game state with auto-Overhaul on its default rule, with and without an Overwind.
for (const f of ['00-bignum','00-version','01-format','02-balance','03-state','04-sim','05-layers','06-body','07-endgame']) require('../src/'+f+'.js');
const I=IDOL;
function mk(){const s=I.newState(0);s.pawl=true;s.counts.rewinds=40;s.counts.overhauls=30;s.built=5;['heart','lungs','larm','rarm','legs'].forEach(t=>{s.trains[t][0].lvl=6;s.trains[t][1].lvl=3;});
 I.sim.addRes(s,'reach',I.BN.from(1e7));I.sim.addRes(s,'grip',I.BN.from(1e6));I.sim.addRes(s,'cogs',I.BN.from(1e12));I.sim.addRes(s,'blueprints',I.BN.from(3e7));I.sim.addRes(s,'ticks',I.BN.from(1e6));
 for(let i=0;i<8;i++)s.autoOwn.gears[i]=true;['bell','ratchet','oil','esc'].forEach(id=>s.autoOwn.globals[id]=true);s.workshop={mainspring:25,fineoil:15,jewels:12,finecut:10,hand:1,apprentice:1,wound:6,twinbarrel:1};
 s.auto.rewind.on=false;s.auto.overhaul.on=true;s.auto.overhaul.mode='goal';s.golden.next=1e9;I.dirty(s);return s;}
for (const useOW of [false,true]) { const s=mk(); const log=[]; I.on('reset',d=>{ if(I.S===s&&d.tier==='overhaul') log.push('Overhaul at run '+s._lastRun.toFixed(1)+'s (why: '+s._why+')'); });
 I.S=s; let owEnd=null, owStart=null;
 for(let k=0;k<20*900&&log.length<9;k++){ const r=I.layers.ohRule(s); s._lastRun=s.time.overhaul; s._why=r.firesWhy||r.state+(r.pace!=null?' pace '+(r.pace*100).toFixed(0)+'%':'');
   if(useOW && s.overwind.charge>=1 && s.overwind.active<=0 && s.time.overhaul>125){ I.sim.setHold(s,true); }
   const was=s.overwind.active>0; I.sim.step(s,0.05); if(!was&&s.overwind.active>0){owStart=s.time.overhaul;I.sim.setHold(s,false);log.push('Overwind starts at run '+owStart.toFixed(1)+'s, pace '+(I.layers.ohRule(s).pace*100).toFixed(0)+'%');}
   if(was&&s.overwind.active<=0){log.push('Overwind ends at run '+s.time.overhaul.toFixed(1)+'s, pace '+(I.layers.ohRule(s).pace*100).toFixed(0)+'%');} }
 console.log(useOW?'WITH an Overwind:':'no Overwind:'); console.log('  '+log.slice(0,9).join('\n  ')); }
