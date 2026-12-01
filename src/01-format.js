/* idol — number formatting. Lane: format. Contract §2 ("Formatting").
   DOM-free; runs under Node. Accepts BN-shaped objects ({m, e}), plain Numbers and numeric strings.
   Notation is read lazily from I.S.settings.notation unless opts.notation is given. */
(function (I) {
  'use strict';

  var SUFFIX = ['K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  var SUFFIX_TOP = 36;          // suffix mode switches to scientific from 1e36
  var NESTED_ABOVE = 999999;    // exponents beyond this are written in nested form: 1.23e1.2e4

  var ZERO = { zero: true, inf: false, neg: false, m: 0, e: 0 };

  function pow10(k) { return Math.pow(10, k); }

  /* Build a normalised {neg, m, e} with 1 <= m < 10 from a non-negative magnitude and an exponent. */
  function build(neg, a, e) {
    if (a !== a || a === 0 || e !== e || e === -Infinity) return ZERO;
    if (a === Infinity || e === Infinity) return { zero: false, inf: true, neg: neg, m: 0, e: 0 };
    e = Math.round(e);
    var k = Math.floor(Math.log10(a));
    var m = k < -300 ? (a * 1e300) / pow10(k + 300) : a / pow10(k);
    e += k;
    if (m >= 10) { m /= 10; e += 1; } else if (m < 1) { m *= 10; e -= 1; }
    return { zero: false, inf: false, neg: neg, m: m, e: e };
  }

  /* Any supported input -> normalised value. Never throws, never yields NaN. */
  function norm(x) {
    var t = typeof x;
    if (t === 'number') return build(x < 0, Math.abs(x), 0);
    if (t === 'string') {
      var s = /^\s*([+-]?)(\d+\.?\d*|\.\d+)(?:e([+-]?\d+))?\s*$/i.exec(x);
      if (s) return build(s[1] === '-', parseFloat(s[2]), s[3] ? parseInt(s[3], 10) : 0);
      var c = /^\s*([+-]?)(\d+\.?\d*|\.\d+)\s*:\s*([+-]?\d+)\s*$/.exec(x);
      if (c) return build(c[1] === '-', parseFloat(c[2]), parseInt(c[3], 10));
      return ZERO;
    }
    if (x && t === 'object') {
      if (x.m !== undefined && x.e !== undefined) {
        var m = Number(x.m);
        return build(m < 0, Math.abs(m), Number(x.e));
      }
      if (typeof x.toNumber === 'function') return norm(x.toNumber());
    }
    return ZERO;
  }

  /* Number view of any input (used by fmtTime / fmtPct). */
  function toNum(x) {
    if (typeof x === 'number') return x;
    var n = norm(x);
    if (n.zero) return 0;
    if (n.inf) return n.neg ? -Infinity : Infinity;
    var v = n.m * pow10(n.e);
    return n.neg ? -v : v;
  }

  /* "2.50" -> "2.5", "5.00" -> "5", "1.20e6" -> "1.2e6" (trailing zeros of the leading number only). */
  function trimZeros(s) {
    var mt = /^(\d+(?:\.\d+)?)(.*)$/.exec(s);
    if (!mt) return s;
    var num = mt[1];
    if (num.indexOf('.') >= 0) num = num.replace(/0+$/, '').replace(/\.$/, '');
    return num + mt[2];
  }

  function notationOf(opts) {
    var n = (opts && opts.notation) || (I.S && I.S.settings && I.S.settings.notation) || 'suffix';
    return n === 'sci' || n === 'eng' ? n : 'suffix';
  }

  /* Exponent text. Above NESTED_ABOVE the exponent itself is written as mantissa-e-exponent. */
  function expStr(e) {
    var a = Math.abs(e);
    if (a <= NESTED_ABOVE) return String(e);
    var p = Math.floor(Math.log10(a));
    var qq = Number((a / pow10(p)).toFixed(2));
    if (qq >= 10) { qq = 1; p += 1; }
    return (e < 0 ? '-' : '') + trimZeros(qq.toFixed(2)) + 'e' + p;
  }

  /* Scientific: 1.23e36 (3 significant figures). */
  function sciStr(m, e) {
    var mm = Number(m.toFixed(2));
    if (mm >= 10) { mm = 1; e += 1; }
    return mm.toFixed(2) + 'e' + expStr(e);
  }

  /* Values in [1e-4, 1): three significant figures, trailing zeros dropped. Below that, scientific. */
  function smallStr(m, e) {
    if (e >= -4) return String(Number((m * pow10(e)).toPrecision(3)));
    return sciStr(m, e);
  }

  /* Plain integers/decimals below 10^upTo, or null when the value needs a larger notation
     (including rounding carry, e.g. 999.6 -> 1000). */
  function plain(m, e, int, upTo) {
    if (e < 0) return int ? '0' : smallStr(m, e);
    if (e >= upTo) return null;
    var v = m * pow10(e);
    if (!int && v < 100) {
      var r = Math.round(v * 100) / 100;
      if (r < 100) return trimZeros(r.toFixed(2));
    }
    var k = Math.round(v);
    return k < pow10(upTo) ? String(k) : null;
  }

  /* Suffix tiers K..Dc (e 3..35), three significant figures; carry moves to the next tier. */
  function suffixTier(m, e) {
    if (e >= SUFFIX_TOP) return sciStr(m, e);
    var t = Math.floor(e / 3);                 // 1..11
    var x = m * pow10(e - 3 * t);              // 1..1000
    var s = x.toPrecision(3);
    if (Number(s) >= 1000) return suffixTier(1, 3 * (t + 1));
    return s + SUFFIX[t - 1];
  }

  /* Engineering: exponent a multiple of 3, e.g. 12.3e12. */
  function engStr(m, e) {
    var k = 3 * Math.floor(e / 3);
    var s = (m * pow10(e - k)).toPrecision(3);
    if (Number(s) >= 1000) return engStr(1, k + 3);
    return s + 'e' + expStr(k);
  }

  function absStr(m, e, mode, int) {
    var upTo = mode === 'suffix' ? 3 : 6;
    var p = plain(m, e, int, upTo);
    if (p !== null) return p;
    if (e >= 0 && e < upTo) return absStr(1, upTo, mode, int);   // carry into the next notation
    if (mode === 'suffix') return suffixTier(m, e);
    if (mode === 'eng') return engStr(m, e);
    return sciStr(m, e);
  }

  /* I.fmt(x, opts?) — opts.notation: 'suffix' | 'sci' | 'eng'; opts.int: no decimals below 1000. */
  I.fmt = function (x, opts) {
    var mode = notationOf(opts);
    var n = norm(x);
    if (n.inf) return n.neg ? '-∞' : '∞';
    if (n.zero) return '0';
    var int = !!(opts && opts.int);
    return (n.neg ? '-' : '') + absStr(n.m, n.e, mode, int);
  };

  /* I.fmtTime(secs) -> "42s", "3m 05s", "2h 14m", "3d 4h". */
  I.fmtTime = function (secs) {
    var s = toNum(secs);
    if (s !== s) s = 0;
    if (s === Infinity) return '∞';
    if (s < 0) s = 0;
    s = Math.floor(s);
    if (s < 60) return s + 's';
    var m = Math.floor(s / 60);
    var sec = s % 60;
    if (m < 60) return m + 'm ' + (sec < 10 ? '0' : '') + sec + 's';
    var h = Math.floor(m / 60);
    var mins = m % 60;
    if (h < 24) return h + 'h ' + (mins < 10 ? '0' : '') + mins + 'm';
    var d = Math.floor(h / 24);
    var hh = h % 24;
    var dText = d < 1e15 ? String(d) : I.fmt(d, { notation: 'sci' });
    return dText + 'd ' + hh + 'h';
  };

  /* I.fmtPct(frac) -> "+12.4%", "+1.2K%", "+0%", "×1.2e6" (frac >= 1e6). */
  I.fmtPct = function (frac) {
    var f = toNum(frac);
    if (f !== f) return '+0%';
    if (f === Infinity) return '×∞';
    if (f === -Infinity) return '-∞%';
    if (f >= 1e6) return '×' + trimZeros(I.fmt(1 + f, { notation: 'sci' }));
    var sign = f < 0 ? '-' : '+';
    var p = Math.abs(f) * 100;
    if (p < 999.5) {
      var r = Math.round(p * 10) / 10;
      if (r === 0) return '+0%';
      return sign + (r < 100 ? String(r) : String(Math.round(p))) + '%';
    }
    return sign + trimZeros(I.fmt(p, { notation: 'suffix' })) + '%';
  };
})(globalThis.IDOL = globalThis.IDOL || {});
