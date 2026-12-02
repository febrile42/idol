/* review-auto-probe: logic probes for per-item auto-buyers. node tools/review-auto-probe.js */
'use strict';
const I = require('./review-logic-lib.js');
const BN = I.BN, B = I.BAL, L = I.layers;
function line(tag, v) { console.log(tag.padEnd(46), typeof v === 'string' ? v : JSON.stringify(v)); }
function fresh() { const s = I.newState(0); I.dirty(s); return s; }

/* 1. migration: old save, Vertebra-granted gear auto (built 6, overhauls 4), no Hand, master switch OFF */
(function () {
  const s = fresh();
  s.built = 7; s.counts.overhauls = 20; s.counts.rewinds = 50;
  const obj = JSON.parse(I.save.serialize(s));
  delete obj.autoOwn; delete obj.auto.gearOn; delete obj.auto.globalOn;
  obj.auto.gears.on = false; obj.auto.globals.on = false;     // the player had switched the Vertebra buyers off
  const t = I.save.parse(JSON.stringify(obj));
  line('1 old Vertebra save, master off: gearOn', t.auto.gearOn);
  line('1 old Vertebra save, master off: globalOn', t.auto.globalOn);
  line('1 autoGearActive(0) after load', L.autoGearActive(t, 0));
  line('1 autoGlobalActive(bell) after load', L.autoGlobalActive(t, 'bell'));
})();

/* 2. migration with Hand + master off is handled (control) */
(function () {
  const s = fresh();
  s.workshop.hand = 1; s.workshop.apprentice = 1;
  const obj = JSON.parse(I.save.serialize(s));
  delete obj.autoOwn; delete obj.auto.gearOn; delete obj.auto.globalOn;
  obj.auto.gears.on = false;
  const t = I.save.parse(JSON.stringify(obj));
  line('2 old Hand save master off: autoOwn', t.autoOwn);
  line('2 gearOn', t.auto.gearOn);
})();

/* 3. crafted import */
(function () {
  const s = fresh();
  const obj = JSON.parse(I.save.serialize(s));
  obj.autoOwn = { gears: [1, 'yes', true, null, true, true, true, true, true, true, true], globals: { bell: true, zzz: true, __proto__x: true, oil: 'true' } };
  obj.auto.gearOn = [false, 0, 'x'];
  obj.auto.globalOn = { bell: false, nope: false };
  const t = I.save.parse(JSON.stringify(obj));
  line('3 crafted autoOwn.gears', t.autoOwn.gears);
  line('3 crafted autoOwn.globals', t.autoOwn.globals);
  line('3 crafted gearOn', t.auto.gearOn);
  line('3 crafted globalOn', t.auto.globalOn);
})();

/* 4. autobuy exploits: double buy, insufficient, locked gear, bad index */
(function () {
  const s = fresh();
  s.res.cogs = BN.from(1);
  line('4 can autobuy gear 0 w/ 1 cog', I.can(s, { k: 'autobuy', kind: 'gear', i: 0 }));
  line('4 act', I.act(s, { k: 'autobuy', kind: 'gear', i: 0 }));
  line('4 cogs after', s.res.cogs.toString());
  s.res.cogs = BN.from(100);
  line('4 double buy act', I.act(s, { k: 'autobuy', kind: 'gear', i: 0 }));
  line('4 cogs after double', s.res.cogs.toString());
  line('4 info gear 1 (lvl 0)', I.info(s, { k: 'autobuy', kind: 'gear', i: 1 }));
  line('4 act gear 1 (lvl 0)', I.act(s, { k: 'autobuy', kind: 'gear', i: 1 }));
  line('4 act gear "0"', I.act(s, { k: 'autobuy', kind: 'gear', i: '0' }));
  line('4 act gear 1.5', I.act(s, { k: 'autobuy', kind: 'gear', i: 1.5 }));
  line('4 act global __proto__', I.act(s, { k: 'autobuy', kind: 'global', id: '__proto__' }));
  line('4 act global toString', I.act(s, { k: 'autobuy', kind: 'global', id: 'toString' }));
})();

/* 5. noAuto: j6 active with owned buyers */
(function () {
  const s = fresh();
  s.autoOwn.gears[0] = true; s.autoOwn.globals.bell = true;
  s.journeys.active = 'j6'; I.dirty(s);
  s.res.ticks = BN.from(1e30); s.res.cogs = BN.from(1e9);
  const lv = s.trains.main[0].lvl, bell = s.globals.bell;
  for (let k = 0; k < 400; k++) L.autoStep(s, 0.05);
  line('5 j6: heart lvl / bell before->after', [lv, s.trains.main[0].lvl, bell, s.globals.bell]);
  line('5 j6: autobuy global oil can', I.can(s, { k: 'autobuy', kind: 'global', id: 'oil' }));
  line('5 j6: autoInstalled gear0 (owned)', L.autoInstalled(s, 'gear', 0));
})();

/* 6. installed but switched off never buys; not installed never buys */
(function () {
  const s = fresh();
  s.autoOwn.gears[0] = true; s.auto.gearOn[0] = false;
  s.autoOwn.globals.bell = true; s.auto.globalOn.bell = false;
  s.autoOwn.globals.oil = true;
  s.res.ticks = BN.from(1e30);
  const lv = s.trains.main[0].lvl;
  for (let k = 0; k < 40; k++) L.autoStep(s, 0.05);
  line('6 off heart lvl before/after', [lv, s.trains.main[0].lvl]);
  line('6 globals after (bell off, oil on, others not owned)', s.globals);
})();

/* 7. bulk split over active only */
(function () {
  const s = fresh();
  s.autoOwn.globals.bell = true; s.autoOwn.globals.ratchet = true;
  s.res.ticks = BN.from(1e12);
  const M = I.mods(s); M.autoBulk = 1;
  // run one pass directly via autoStep with forced bulk: patch mods cache
  s._m = M; s._mt = s.time.played; s._dm = false;
  L.autoStep(s, 1);
  line('7 bulk: globals after (bell+ratchet active)', s.globals);
})();

/* 8. resets */
(function () {
  const s = fresh();
  s.autoOwn.gears[0] = true; s.autoOwn.globals.esc = true; s.auto.gearOn[3] = false; s.auto.globalOn.oil = false;
  L.reset(s, 'rewind');
  line('8 after rewind autoOwn', [s.autoOwn.gears[0], s.autoOwn.globals.esc]);
  L.reset(s, 'overhaul');
  line('8 after overhaul autoOwn', [s.autoOwn.gears[0], s.autoOwn.globals.esc]);
  line('8 switches kept', [s.auto.gearOn[3], s.auto.globalOn.oil]);
  s.autoOwn.gears[0] = true; s.creatures = {};
  // challenge start: j1
  const st = I.act(s, { k: 'journey', id: 'j1' });
  line('8 journey j1 start ok / autoOwn.gears[0]', [st, s.autoOwn.gears[0]]);
})();

/* 9. setAuto */
(function () {
  const s = fresh();
  line('9 setAuto gearOn i=8', I.act(s, { k: 'setAuto', key: 'gearOn', i: 8, on: false }));
  line('9 setAuto globalOn id=hasOwnProperty', I.act(s, { k: 'setAuto', key: 'globalOn', id: 'hasOwnProperty', on: false }));
  I.act(s, { k: 'setAuto', key: 'gearOn', i: 2 });
  line('9 toggle gearOn[2]', s.auto.gearOn[2]);
  I.act(s, { k: 'setAuto', key: 'gearOn', i: 2, on: 'false' });
  line('9 on:"false" -> gearOn[2]', s.auto.gearOn[2]);
  line('9 old key still works', I.act(s, { k: 'setAuto', key: 'temper', patch: { on: false } }) && s.auto.temper.on);
})();

/* 10. pct + cost */
(function () {
  const s = fresh();
  line('10 pct autobuy', I.econ.pct(s, { k: 'autobuy', kind: 'gear', i: 0 }));
  line('10 costOf autobuy gear 7', I.costOf(s, { k: 'autobuy', kind: 'gear', i: 7 }) && I.costOf(s, { k: 'autobuy', kind: 'gear', i: 7 }).amt.toString());
})();

/* 11. noWorkshop (Dream of Fog?) autobuy allowed */
(function () {
  const fog = B.DREAMS.find(d => d.rules.some(r => r[0] === 'noWorkshop'));
  const s = fresh();
  s.dreams.active = fog.id; I.dirty(s);
  s.res.cogs = BN.from(1e6);
  line('11 ' + fog.id + ' (' + fog.name + ') autobuy gear0 can', I.can(s, { k: 'autobuy', kind: 'gear', i: 0 }));
  line('11 workshop hand can', I.can(s, { k: 'workshop', id: 'hand' }));
})();
