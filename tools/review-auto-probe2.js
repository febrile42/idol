/* review-auto-probe2: Vertebra grant, offline catch-up. node tools/review-auto-probe2.js */
'use strict';
const I = require('./review-logic-lib.js');
const BN = I.BN, L = I.layers;
function line(tag, v) { console.log(tag.padEnd(46), typeof v === 'string' ? v : JSON.stringify(v)); }

(function () {
  const s = I.newState(0); s.built = 6; s.counts.overhauls = 4; I.dirty(s);
  s.res.cogs = BN.from(1e9);
  line('A vertebra4: installed gear7 / global bell', [L.autoInstalled(s, 'gear', 7), L.autoInstalled(s, 'global', 'bell')]);
  line('A vertebra4: autobuy gear0 info', I.info(s, { k: 'autobuy', kind: 'gear', i: 0 }));
  line('A vertebra4: act charges?', [I.act(s, { k: 'autobuy', kind: 'gear', i: 0 }), s.res.cogs.toString()]);
  line('A fitted', L.autoFitted(s));
  s.auto.gearOn[0] = false; s.res.ticks = BN.from(1e40);
  const before = s.trains.main.map(g => g.lvl);
  for (let k = 0; k < 20; k++) L.autoStep(s, 0.05);
  line('A heart off, others on: lvls before', before);
  line('A heart off, others on: lvls after', s.trains.main.map(g => g.lvl));
})();

(function () {
  const s = I.newState(0);
  s.autoOwn.gears[0] = true; s.autoOwn.globals.bell = true; s.auto.globalOn.bell = false;
  s.res.ticks = BN.from(1e40); s.time.lastSeen = 0;
  const r = I.save.offline(s, 3600 * 1000);
  line('B offline 1h: heart lvl / bell', [s.trains.main[0].lvl, s.globals.bell]);
  line('B offline returned', typeof r === 'object' ? Object.keys(r || {}) : r);
})();
