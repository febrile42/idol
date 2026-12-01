/* Node test for src/01-format.js. Run: node tools/test-format.js  (exits 1 on any failure). */
'use strict';
var path = require('path');

globalThis.IDOL = {};
require(path.join(__dirname, '..', 'src', '01-format.js'));
var I = globalThis.IDOL;

var pass = 0;
var fails = [];

function eq(name, got, want) {
  if (got === want) { pass++; return; }
  fails.push(name + ': got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want));
}

function clean(s) {
  return typeof s === 'string' && !/NaN|undefined|Infinity|null/.test(s);
}

function setNotation(n) { I.S = n ? { settings: { notation: n } } : undefined; }

setNotation(null);

/* ---- suffix (default) ---- */
eq('zero', I.fmt(0), '0');
eq('five', I.fmt(5), '5');
eq('12.5', I.fmt(12.5), '12.5');
eq('42', I.fmt(42), '42');
eq('99', I.fmt(99), '99');
eq('100', I.fmt(100), '100');
eq('999', I.fmt(999), '999');
eq('1234 -> 1.23K', I.fmt(1234), '1.23K');
eq('12345 -> 12.3K', I.fmt(12345), '12.3K');
eq('123456 -> 123K', I.fmt(123456), '123K');
eq('999.95 carries to 1.00K', I.fmt(999.95), '1.00K');
eq('999949 carries to 1.00M', I.fmt(999949), '1.00M');
eq('45.6e6 -> 45.6M', I.fmt(45.6e6), '45.6M');
eq('7.89e14 -> 789T', I.fmt(7.89e14), '789T');
eq('1e15 -> 1.00Qa', I.fmt(1e15), '1.00Qa');
eq('1.5e18 -> 1.50Qi', I.fmt(1.5e18), '1.50Qi');
eq('1e21 -> 1.00Sx', I.fmt(1e21), '1.00Sx');
eq('2.5e24 -> 2.50Sp', I.fmt(2.5e24), '2.50Sp');
eq('1e33 -> 1.00Dc', I.fmt(1e33), '1.00Dc');
eq('1e35 -> 100Dc', I.fmt(1e35), '100Dc');
eq('1e36 -> sci', I.fmt(1e36), '1.00e36');
eq('1.23e36', I.fmt({ m: 1.23, e: 36 }), '1.23e36');
eq('1e100', I.fmt(1e100), '1.00e100');
eq('BN 1.5e123456', I.fmt({ m: 1.5, e: 123456 }), '1.50e123456');
eq('BN nested above 999999', I.fmt({ m: 1.23, e: 1000000 }), '1.23e1e6');
eq('BN 2e-3', I.fmt({ m: 2, e: -3 }), '0.002');
eq('0.05', I.fmt(0.05), '0.05');
eq('0.004', I.fmt(0.004), '0.004');
eq('0.5', I.fmt(0.5), '0.5');
eq('0.123456 -> 0.123', I.fmt(0.123456), '0.123');
eq('1e-5 -> sci', I.fmt(1e-5), '1.00e-5');
eq('Infinity', I.fmt(Infinity), '∞');
eq('-Infinity', I.fmt(-Infinity), '-∞');
eq('NaN -> 0', I.fmt(NaN), '0');
eq('undefined -> 0', I.fmt(undefined), '0');
eq('string 1.5e400', I.fmt('1.5e400'), '1.50e400');
eq('NaN mantissa -> 0', I.fmt({ m: NaN, e: 3 }), '0');
eq('infinite exponent -> ∞', I.fmt({ m: 1.5, e: Infinity }), '∞');
eq('1e308', I.fmt(1e308), '1.00e308');
eq('MAX_VALUE', I.fmt(Number.MAX_VALUE), '1.80e308');
eq('int 12.345 -> 12', I.fmt(12.345, { int: true }), '12');
eq('int 999.6 carries to 1.00K', I.fmt(999.6, { int: true }), '1.00K');
eq('int 0.4 -> 0', I.fmt(0.4, { int: true }), '0');
eq('int 1234 -> 1.23K', I.fmt(1234, { int: true }), '1.23K');
eq('suffix 0.3 -> 0.3', I.fmt(0.3), '0.3');

/* ---- sci ---- */
eq('sci 1234 plain', I.fmt(1234, { notation: 'sci' }), '1234');
eq('sci 1e6', I.fmt(1e6, { notation: 'sci' }), '1.00e6');
eq('sci 1.23e12', I.fmt({ m: 1.23, e: 12 }, { notation: 'sci' }), '1.23e12');
eq('sci 999999.6 carries', I.fmt(999999.6, { notation: 'sci' }), '1.00e6');
eq('sci 45.6e6', I.fmt(45.6e6, { notation: 'sci' }), '4.56e7');
eq('sci 0.05', I.fmt(0.05, { notation: 'sci' }), '0.05');
eq('sci BN 1.5e123456', I.fmt({ m: 1.5, e: 123456 }, { notation: 'sci' }), '1.50e123456');
eq('sci BN nested', I.fmt({ m: 1.5, e: 1000000 }, { notation: 'sci' }), '1.50e1e6');
eq('sci Infinity', I.fmt(Infinity, { notation: 'sci' }), '∞');
eq('sci zero', I.fmt(0, { notation: 'sci' }), '0');
eq('sci 1e-5', I.fmt(1e-5, { notation: 'sci' }), '1.00e-5');

/* ---- eng ---- */
eq('eng 1.23e13', I.fmt({ m: 1.23, e: 13 }, { notation: 'eng' }), '12.3e12');
eq('eng 1e6', I.fmt(1e6, { notation: 'eng' }), '1.00e6');
eq('eng carry 999.95e12', I.fmt({ m: 9.9995, e: 14 }, { notation: 'eng' }), '1.00e15');
eq('eng 1.5e15', I.fmt(1.5e15, { notation: 'eng' }), '1.50e15');
eq('eng 987654321', I.fmt(987654321, { notation: 'eng' }), '988e6');
eq('eng 42', I.fmt(42, { notation: 'eng' }), '42');
eq('eng 0.004', I.fmt(0.004, { notation: 'eng' }), '0.004');
eq('eng BN 1e1000000 -> 10.0e999999', I.fmt({ m: 1, e: 1000000 }, { notation: 'eng' }), '10.0e999999');
eq('eng BN nested exponent', I.fmt({ m: 1, e: 1000002 }, { notation: 'eng' }), '1.00e1e6');

/* ---- notation from I.S.settings ---- */
setNotation('sci');
eq('settings sci 1e6', I.fmt(1e6), '1.00e6');
eq('opts override suffix', I.fmt(1234, { notation: 'suffix' }), '1.23K');
setNotation('eng');
eq('settings eng 1.23e13', I.fmt({ m: 1.23, e: 13 }), '12.3e12');
setNotation('bogus');
eq('unknown notation -> suffix', I.fmt(1234), '1.23K');
setNotation(null);
eq('no state -> suffix', I.fmt(1234), '1.23K');

/* ---- time ---- */
eq('time 0', I.fmtTime(0), '0s');
eq('time 42', I.fmtTime(42), '42s');
eq('time 42.9 floors', I.fmtTime(42.9), '42s');
eq('time 185', I.fmtTime(185), '3m 05s');
eq('time 3599', I.fmtTime(3599), '59m 59s');
eq('time 3600', I.fmtTime(3600), '1h 00m');
eq('time 8040', I.fmtTime(8040), '2h 14m');
eq('time 273600', I.fmtTime(273600), '3d 4h');
eq('time 400 days', I.fmtTime(86400 * 400), '400d 0h');
eq('time negative', I.fmtTime(-5), '0s');
eq('time NaN', I.fmtTime(NaN), '0s');
eq('time Infinity', I.fmtTime(Infinity), '∞');
eq('time BN', I.fmtTime({ m: 4.2, e: 1 }), '42s');

/* ---- pct ---- */
eq('pct 0.124', I.fmtPct(0.124), '+12.4%');
eq('pct 0', I.fmtPct(0), '+0%');
eq('pct 0.0004 rounds to +0%', I.fmtPct(0.0004), '+0%');
eq('pct 0.0123', I.fmtPct(0.0123), '+1.2%');
eq('pct 0.5', I.fmtPct(0.5), '+50%');
eq('pct 1.5', I.fmtPct(1.5), '+150%');
eq('pct 9.99 -> +999%', I.fmtPct(9.99), '+999%');
eq('pct 9.999 -> +1K%', I.fmtPct(9.999), '+1K%');
eq('pct 12 -> +1.2K%', I.fmtPct(12), '+1.2K%');
eq('pct -0.1', I.fmtPct(-0.1), '-10%');
eq('pct -1.5', I.fmtPct(-1.5), '-150%');
eq('pct 1.2e6 multiplier', I.fmtPct(1.2e6), '×1.2e6');
eq('pct 1e6 multiplier', I.fmtPct(1e6), '×1e6');
eq('pct 2.5e6 multiplier', I.fmtPct(2.5e6), '×2.5e6');
eq('pct NaN', I.fmtPct(NaN), '+0%');
eq('pct Infinity', I.fmtPct(Infinity), '×∞');
eq('pct BN 0.124', I.fmtPct({ m: 1.24, e: -1 }), '+12.4%');

/* ---- sweeps: never NaN / undefined / Infinity, always a string ---- */
var bad = [];
var seed = 12345;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
var modes = [undefined, 'suffix', 'sci', 'eng'];
for (var i = 0; i < 4000; i++) {
  var mag = Math.floor(rnd() * 620) - 310;
  var v = (rnd() * 9 + 1) * Math.pow(10, mag);
  var mode = modes[i % 4];
  var opts = mode ? { notation: mode, int: i % 3 === 0 } : { int: i % 3 === 0 };
  var out = I.fmt(v, opts);
  if (!clean(out)) bad.push('Number ' + v + ' ' + mode + ' -> ' + out);
  var bn = I.fmt({ m: rnd() * 9 + 1, e: Math.floor(rnd() * 400000) - 200000 }, opts);
  if (!clean(bn)) bad.push('BN ' + mode + ' -> ' + bn);
  var t = I.fmtTime(rnd() * 1e9);
  if (!clean(t)) bad.push('time -> ' + t);
  var p = I.fmtPct((rnd() - 0.3) * Math.pow(10, Math.floor(rnd() * 9) - 3));
  if (!clean(p)) bad.push('pct -> ' + p);
}
eq('sweep: no NaN/undefined/Infinity', bad.length, 0);
if (bad.length) fails.push('first bad: ' + bad[0]);

/* carry monotonicity in suffix mode: rounding never shows "1000" in a tier */
var noThousand = true;
for (var k = 3; k < 36; k += 3) {
  var s1 = I.fmt(Math.pow(10, k) * 999.96);
  if (/^1000/.test(s1) || /1000[KMBTQS]/.test(s1)) noThousand = false;
}
eq('no 1000 shown in suffix carry', noThousand, true);

var total = pass + fails.length;
if (fails.length) {
  console.error('FAIL ' + fails.length + ' of ' + total + ' assertions');
  fails.forEach(function (f) { console.error('  - ' + f); });
  process.exit(1);
}
console.log('format: ' + pass + ' assertions passed');
