/* review v0.3 C: cost of the per-refresh readouts on a real late save */
'use strict';
const I = require('./review-logic-lib.js'); const L = I.layers;
const s = I.save.parse(require('fs').readFileSync(process.argv[2], 'utf8'));
for (const [name, fn] of [['nextGoal', () => L.nextGoal(s)], ['ohRule', () => L.ohRule(s)], ['bpPace', () => L.bpPace(s)], ['warpChip', () => I.body.warpChip(s)], ['governor', () => I.body.governor(s)], ['sparkPreview', () => L.sparkPreview(s, true)]]) {
  for (let k = 0; k < 2000; k++) fn();
  const t0 = process.hrtime.bigint(); const N = 20000; for (let k = 0; k < N; k++) fn();
  console.log(name.padEnd(12), (Number(process.hrtime.bigint() - t0) / N / 1000).toFixed(2), 'us/call');
}
