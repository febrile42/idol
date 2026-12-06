/* review v0.3 B: run a real save under the auto-Overhaul goal rule and log what fires */
'use strict';
const fs = require('fs');
const I = require('./review-logic-lib.js'); const B = I.BAL, BN = I.BN, L = I.layers;
const file = process.argv[2], hours = +(process.argv[3] || 1), mode = process.argv[4] || 'goal';
const raw = fs.readFileSync(file, 'utf8');
const s = I.save.parse(raw);
console.log('raw v', JSON.parse(raw).v, 'raw auto.overhaul', JSON.stringify(JSON.parse(raw).auto.overhaul), '-> now', JSON.stringify(s.auto.overhaul), 'seen note', s.seen['note:oh03'], 'warp.best', s.warp.best);
if (process.env.MOTH) { s.creatures.moth = true; I.dirty(s); }
s.auto.overhaul.on = true; if (mode !== 'keep') { s.auto.overhaul.mode = mode; if (mode === 'gain') s.auto.overhaul.value = 2; }
const M = I.mods(s);
console.log('built', s.built, 'autoOverhaul', M.autoOverhaul, 'autoTrains', M.autoTrains, 'autoBulk', M.autoBulk, 'autoParts', M.autoParts, 'held', s.res.blueprints.toString(), 'clock', s.time.overhaul);
const log = []; let lastHeld = null;
const off = I.on('reset', d => {});
let prevOh = s.counts.overhauls, t = 0, step = B.STEP, end = hours * 3600, lastT = 0, maxGap = 0, gains = [];
let before = null;
const orig = I.actions.overhaul; I.actions.overhaul = function (st, a) { const r = L.ohRule(st); before = { held: r.held.toPrecision ? r.held.toString() : String(r.held), gain: r.gain.toString(), why: r.firesWhy, clock: +r.clock.toFixed(1), pace: r.pace == null ? null : +r.pace.toFixed(2), state: r.state }; return orig(st, a); };
while (t < end) {
  const r = L.ohRule(s);
  I.sim.step(s, step); t += step;
  if (s.counts.overhauls !== prevOh) {
    const gap = t - lastT; if (lastT > 0 && gap > maxGap) maxGap = gap; lastT = t;
    gains.push(before);
    prevOh = s.counts.overhauls;
  }
}
console.log('overhauls in', hours, 'h:', gains.length, 'max gap s', maxGap.toFixed(0), 'built now', s.built, 'held', s.res.blueprints.toString());
gains.slice(0, 8).forEach(g => console.log('  first', JSON.stringify(g)));
gains.slice(-5).forEach(g => console.log('  last ', JSON.stringify(g)));
const clocks = gains.filter(Boolean).map(g => g.clock); clocks.sort((a,b)=>a-b);
console.log('run length median s', clocks[clocks.length >> 1], 'min', clocks[0], 'max', clocks[clocks.length-1]);
const why = {}; gains.filter(Boolean).forEach(g => { const k = (BN.from(g.gain).gte(BN.from(g.held).mul(2).max(1)) ? 'double' : g.pace != null && g.pace < 0.8 ? 'pace' : 'part/other'); why[k] = (why[k] || 0) + 1; });
console.log('firesWhy at fire', JSON.stringify(why));
