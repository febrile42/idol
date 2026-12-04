#!/usr/bin/env node
/* review (no-dead-ends): 2 h offline catch-up vs 2 h live with auto-Temper star ranks */
'use strict';
const I = require('./review-logic-lib.js');
const B = I.BAL, BN = I.BN;
const mkSrc = require('fs').readFileSync(__dirname + '/review-nde-autotemper.js', 'utf8');
const mk = new Function('I', 'B', 'BN', mkSrc.slice(mkSrc.indexOf('function mk'), mkSrc.indexOf('for (const on')) + 'return mk;')(I, B, BN);
const H = 2;
const a = mk(true); let t0 = Date.now(); I.sim.advance(a, H * 3600); const msL = Date.now() - t0;
const b = mk(true); b.time.lastSeen = 1; t0 = Date.now(); const sum = I.save.offline(b, 1 + H * 3600 * 1000); const msO = Date.now() - t0;
for (const [lab, s, ms] of [['live   ', a, msL], ['offline', b, msO]])
  console.log(lab, ms + ' ms', 'stars', JSON.stringify(s.trains.main.map(g => g.star)), 'log10 ticks', s.res.ticks.log10().toFixed(2), 'log10 Ticks/s', I.sim.rate(s, 'main').log10().toFixed(2), 'played', s.time.played.toFixed(0));
