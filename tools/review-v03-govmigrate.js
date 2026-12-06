/* review v0.3 D/save: a v1 save past the Right Arm, warp switched OFF by the player. After loading, the Governor
   (default on, no v1 setting to migrate) switches warp on at the first step, and no notice says so (the notch record is read silently) */
'use strict';
const fs = require('fs');
const I = require('./review-logic-lib.js'); const B = I.BAL, BN = I.BN;
const raw = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
raw.warp = Object.assign({}, raw.warp, { on: false });           // the player had turned warp off
const s = I.save.parse(JSON.stringify(raw));
console.log('raw v', raw.v, 'raw warp', JSON.stringify(raw.warp), 'raw auto.warp', JSON.stringify(raw.auto && raw.auto.warp));
console.log('loaded: warp', JSON.stringify(s.warp), 'auto.warp', JSON.stringify(s.auto.warp), 'Reach log10', s.res.reach.l1p().toFixed(2), 'autoWarp', I.mods(s).autoWarp, 'sustain x' + I.body.warpSustain(s));
const toasts = [], notches = [];
const o1 = I.on('toast', d => toasts.push(d.msg)), o2 = I.on('warpNotch', d => notches.push(d));
for (let k = 0; k < 40; k++) I.sim.step(s, B.STEP);
o1(); o2();
console.log('after 40 live steps: warp', JSON.stringify(s.warp));
console.log('toasts:', JSON.stringify(toasts));
console.log('warpNotch events:', notches.length);
