/* BN.from({m, e}) does not require an integer exponent; a save carrying object-form BNs yields
   non-normalised values: toNumber() -> NaN and add() silently zeroes the resource. */
'use strict';
const I = require('./review-logic-lib');
const BN = I.BN;
const x = BN.from({ m: 5, e: 2.5 });
console.log('BN.from({m:5,e:2.5}) ->', x.m, x.e, ' toNumber', x.toNumber(), ' add(1)', x.add(1).toString(), ' sub(1)', x.sub(1).toString());
const s0 = I.newState(0);
const obj = JSON.parse(I.save.serialize(s0));
obj.res.cogs = { m: 5, e: 30.5 };          // ~1.6e31 Cogs
obj.res.sparks = { m: 2, e: 0.5 };
const s = I.save.parse(JSON.stringify(obj));
console.log('parsed cogs', s.res.cogs, ' log10', s.res.cogs.log10(), ' toNumber sparks', s.res.sparks.toNumber());
console.log('sparks.add(1) ->', s.res.sparks.add(1).toString(), '(sparks wiped by a credit of similar size)');
console.log('creature can buy (sparks ~6.3 >= 1)?', I.can(s, { k: 'creature', id: 'moth' }));
