#!/usr/bin/env node
/* review probe (read-only on src): ohRule opts.asIf / conds and L.bpOutlook boundaries.
   usage: node tools/review-oh-logic.js <checkpoint.json written by bot --save-at> */
'use strict';
const path = require('path'), fs = require('fs');
const src = n => path.join(__dirname, '..', 'src', n);
['00-bignum.js', '01-format.js', '02-balance.js', '03-state.js', '04-sim.js', '05-layers.js', '06-body.js', '07-endgame.js', '10-save.js']
  .forEach(f => require(src(f)));
const I = globalThis.IDOL, BN = I.BN, B = I.BAL, L = I.layers;
const out = (k, v) => console.log(k.padEnd(48), typeof v === 'object' && v !== null ? JSON.stringify(v) : v);
const cond = (r, id) => r.conds.find(c => c.id === id);

const reachBpPow = B.REACH_BP_POW; B.REACH_BP_POW = 0;
const eFor = g => B.OVERHAUL_AT_E + B.BP_DIV * Math.log10(g);
const mk = (o) => {
  const s = I.newState(0); s.pawl = true; s.built = o.built === undefined ? 4 : o.built; s.res.reach = BN.from('1e12');
  I.act(s, { k: 'setAuto', key: 'overhaul', patch: { on: o.on !== false, mode: 'goal', value: 2 } });
  s.res.blueprints = BN.from(o.held || 0);
  s.tot.ticksOverhaul = o.T ? BN.from(o.T) : BN.pow10(eFor(o.gain || 1)); s.time.overhaul = o.clock === undefined ? 5 : o.clock;
  if (o.peak) s.stats.bpPeak = Math.log10(1 + o.peak * 1000);
  I.dirty(s); return s;
};

console.log('--- A. boundaries in ohRule conds (synthetic states)');
const cost4 = B.PARTS[4].cost;
let s = mk({ held: cost4 - 49000, gain: 49000 }), r = L.ohRule(s);
out('exactly at part cost: gain, part.met, needs', [r.gain.toString(), cond(r, 'part').met, String(cond(r, 'part').needs), r.due]);
s = mk({ held: cost4 - 49001, gain: 49000 }); r = L.ohRule(s);
out('1 short of part cost: part.met, needs', [cond(r, 'part').met, String(cond(r, 'part').needs)]);
s = mk({ held: 500, gain: 1000 }); r = L.ohRule(s);
out('exactly double: double.met', [r.gain.toString(), cond(r, 'double').met]);
s = mk({ held: 0, gain: 1 }); r = L.ohRule(s);
out('zero held, gain 1: double.met, needs', [cond(r, 'double').met, String(cond(r, 'double').needs)]);
// pace exactly 80%: rate = gain*60/clock. gain 1600, clock 120 -> 800/min; peak 1000
for (const [g, pk, ck] of [[1600, 1000, 120], [1599, 1000, 120], [1599, 1000, 119.999], [1599, 1000, 120.0001]]) {
  s = mk({ held: 1e12, gain: g, clock: ck, peak: pk }); r = L.ohRule(s); const pc = cond(r, 'pace'), o = L.bpOutlook(s);
  out(`pace g${g} peak${pk} clock${ck}: met armed pace | past`, [pc.met, pc.armed, pc.pace, o.past]);
}
// huge values
s = mk({ held: '1e3000', T: '1e100000', clock: 1e7, peak: 1 }); r = L.ohRule(s);
let o = L.bpOutlook(s);
out('huge: gain, part, double, pace', [r.gain.toString(), cond(r, 'part').met, cond(r, 'double').met, cond(r, 'pace').pace, cond(r, 'pace').met]);
out('huge: outlook', { rate: o.rate.toString(), peak: o.peak.toString(), pace: o.pace, past: o.past, stepK: o.stepK, stepSecs: o.stepSecs });
s = mk({ held: 0, T: '1e40', clock: 300 }); o = L.bpOutlook(s);
out('exactly 1e40 Ticks: outlook', { can: o.can, gain: o.gain.toString(), rate: o.rate.toString(), pace: o.pace, past: o.past, stepSecs: o.stepSecs });

console.log('--- B. no mutation, asIf does not leak (synthetic + checkpoint)');
const ck = process.argv[2];
const real = ck ? I.save.parse(fs.readFileSync(ck, 'utf8')) : null;
for (const st of [mk({ on: false, held: 5, gain: 100, clock: 200, peak: 5000 }), real].filter(Boolean)) {
  const before = I.save.serialize(st), modsBefore = JSON.stringify(Object.keys(I.mods(st)));
  const a0 = L.ohRule(st);
  for (let k = 0; k < 50; k++) { L.ohRule(st, { asIf: true }); L.bpOutlook(st); }
  const a1 = L.ohRule(st);
  out('serialized state unchanged after 100 calls', I.save.serialize(st) === before);
  out('default call identical before/after asIf calls', JSON.stringify([a0.state, a0.due, String(a0.firesAt), a0.pace]) === JSON.stringify([a1.state, a1.due, String(a1.firesAt), a1.pace]));
  out('mods unchanged', JSON.stringify(Object.keys(I.mods(st))) === modsBefore);
}

if (real) {
  console.log('--- C. checkpoint ' + path.basename(ck));
  B.REACH_BP_POW = reachBpPow; I.dirty(real);
  const st = real;
  st.auto.overhaul.on = false; I.dirty(st);                      // keep the engine from firing while we measure
  o = L.bpOutlook(st); r = L.ohRule(st, { asIf: true });
  out('ticksOverhaul, clock', [st.tot.ticksOverhaul.toString(), st.time.overhaul]);
  out('outlook', { can: o.can, gain: o.gain.toString(), rate: o.rate.toString(), peak: o.peak.toString(), pace: o.pace, past: o.past, stepK: o.stepK, stepSecs: o.stepSecs });
  out('asIf rule', { state: r.state, conds: r.conds.map(c => [c.id, c.met]) });
  const tps = I.sim.rate(st, 'main');
  const T0 = st.tot.ticksOverhaul, t0 = st.time.overhaul;
  I.sim.advance(st, 5);
  const dT = st.tot.ticksOverhaul.sub(T0), dt = st.time.overhaul - t0;
  out('sim.rate main x 5 s vs actual ticksOverhaul growth', [tps.mul(dt).toString(), dT.toString(), 'ratio', dT.div(tps.mul(dt)).toNumber()]);
  // timing on a real state
  let t = process.hrtime.bigint();
  for (let k = 0; k < 10000; k++) { L.ohRule(st, { asIf: true }); L.bpOutlook(st); }
  out('10000 x (ohRule asIf + bpOutlook), ms', (Number(process.hrtime.bigint() - t) / 1e6).toFixed(1));
}

console.log('--- D. stepK');
out('stepK vs 1.1^30', [L.bpOutlook(mk({ gain: 5 })).stepK, Math.pow(1.1, B.BP_DIV)]);
// does multiplying Ticks by stepK raise bpGain by 10%? (large gain so floor does not matter)
s = mk({ gain: 1e9 }); const g0 = L.bpGain(s); s.tot.ticksOverhaul = s.tot.ticksOverhaul.mul(L.bpOutlook(s).stepK); I.dirty(s);
out('bpGain after Ticks x K / before', L.bpGain(s).div(g0).toNumber());
