/* idol — I.BN: immutable big numbers { m, e }, mantissa 1 <= m < 10 (or m = 0, e = 0), integer exponent e.
   Non-negative only: negatives clamp to zero, NaN becomes zero, +Infinity saturates to BN.MAX (10^1e15),
   so nothing ever poisons state. Exponents are clamped to +-1e15 so exponent arithmetic stays exact. */
(function (I) {
  'use strict';

  var EMAX = 1e15;
  var LN10 = Math.LN10;

  /* exact powers of ten: P10[d + 323] = 10^d for d in [-323, 308] */
  var P10 = [];
  (function () {
    for (var d = -323; d <= 308; d++) P10.push(Number('1e' + d));
  })();
  function pw(d) { return P10[d + 323]; }

  function BN(m, e) { this.m = m; this.e = e; }

  var ZERO = new BN(0, 0);
  var ONE = new BN(1, 0);
  var MAX = new BN(1, EMAX);

  /* normalise an arbitrary positive finite-or-not mantissa m and integer exponent e */
  function mkSlow(m, e) {
    if (!(m > 0)) return ZERO;
    if (m === Infinity) return MAX;
    if (m < 1e-250) { m *= 1e100; e -= 100; }
    if (m >= 10 || m < 1) {
      var d = Math.floor(Math.log10(m));
      m = d >= 0 ? m / pw(d) : m * pw(-d);
      e += d;
      if (m >= 10) { m /= 10; e += 1; } else if (m < 1) { m *= 10; e -= 1; }
    }
    if (!(e <= EMAX)) return e > EMAX ? MAX : ZERO;
    if (!(e >= -EMAX)) return ZERO;
    return new BN(m, e);
  }
  function mk(m, e) {
    if (m >= 10) {
      if (m < 100) { m /= 10; e += 1; } else return mkSlow(m, e);
    } else if (!(m >= 1)) return mkSlow(m, e);
    if (!(e <= EMAX)) return e > EMAX ? MAX : ZERO;
    if (!(e >= -EMAX)) return ZERO;
    return new BN(m, e);
  }

  function fromNum(x) {
    if (!(x > 0)) return ZERO;                     // NaN, 0, negatives
    if (x === Infinity) return MAX;
    if (x < 1e-300) { var b = fromNum(x * 1e100); return b.m === 0 ? b : mk(b.m, b.e - 100); }
    var d = Math.floor(Math.log10(x));
    var m = d >= 0 ? x / pw(d) : x * pw(-d);
    if (m >= 10) { m /= 10; d += 1; } else if (m < 1) { m *= 10; d -= 1; }
    /* snap 1-ulp noise (0.07 * 100 = 7.000000000000001) back onto the short decimal it came from */
    var m2 = Math.round(m * 1e12) / 1e12;
    if (m2 !== m && Math.abs(m2 - m) < 4e-16 * m) { m = m2; if (m >= 10) { m = 1; d += 1; } }
    return new BN(m, d);
  }

  var JSON_RE = /^\s*(-?[0-9]*\.?[0-9]+(?:[eE][+-]?[0-9]+)?)\s*:\s*(-?[0-9]+)\s*$/;
  function fromStr(str) {
    str = String(str).trim();
    if (!str) return ZERO;
    var j = JSON_RE.exec(str);
    if (j) return mk(parseFloat(j[1]), parseInt(j[2], 10));
    var low = str.toLowerCase();
    if (low === 'infinity' || low === '+infinity' || low === 'inf') return MAX;
    var k = low.indexOf('e');
    if (k < 0) {
      var plain = Number(low);
      if (plain === plain && plain !== Infinity) return fromNum(plain);
      if (/^\+?[0-9]+(\.[0-9]*)?$/.test(low)) {            // huge plain digit string
        var intPart = low.split('.')[0].replace(/^\+/, '').replace(/^0+/, '');
        if (!intPart) return ZERO;
        return mk(parseFloat(intPart.slice(0, 17) + '.' + (intPart.slice(17) || '0')) / Math.pow(10, Math.min(16, intPart.length - 1)),
                  intPart.length - 1);
      }
      return ZERO;
    }
    var mant = parseFloat(low.slice(0, k));
    var ex = parseInt(low.slice(k + 1), 10);
    if (mant !== mant || ex !== ex) return ZERO;
    if (!(mant > 0)) return ZERO;
    if (mant === Infinity) return MAX;
    return mk(mant, ex);
  }

  function from(x) {
    if (x instanceof BN) return x;
    if (typeof x === 'number') return fromNum(x);
    if (typeof x === 'string') return fromStr(x);
    if (x && typeof x === 'object' && typeof x.m === 'number' && typeof x.e === 'number') {
      if (!isFinite(x.m) || !isFinite(x.e)) return x.m > 0 && x.e === Infinity ? MAX : ZERO;
      if (x.e !== Math.floor(x.e)) {                 // crafted/foreign input: fold the fractional exponent into m
        var fe = Math.floor(x.e);
        return x.m > 0 ? mk(x.m * Math.pow(10, x.e - fe), fe) : ZERO;
      }
      return mk(x.m, x.e);
    }
    if (typeof x === 'boolean') return x ? ONE : ZERO;
    return ZERO;
  }
  function co(x) { return x instanceof BN ? x : from(x); }

  var proto = BN.prototype;

  proto.isZero = function () { return this.m === 0; };

  proto.add = function (b) {
    b = co(b);
    var a = this;
    if (a.m === 0) return b;
    if (b.m === 0) return a;
    var d = a.e - b.e;
    if (d >= 0) {
      if (d > 17) return a;
      return mk(a.m + b.m * pw(-d), a.e);
    }
    if (d < -17) return b;
    return mk(b.m + a.m * pw(d), b.e);
  };

  proto.sub = function (b) {
    b = co(b);
    var a = this;
    if (b.m === 0) return a;
    if (a.m === 0) return ZERO;
    if (a.e < b.e || (a.e === b.e && a.m <= b.m)) return ZERO;
    var d = a.e - b.e;
    if (d > 17) return a;
    return mk(a.m - b.m * pw(-d), a.e);
  };

  proto.mul = function (b) {
    b = co(b);
    if (this.m === 0 || b.m === 0) return ZERO;
    return mk(this.m * b.m, this.e + b.e);
  };

  proto.div = function (b) {
    b = co(b);
    if (b.m === 0) return this.m === 0 ? ZERO : MAX;
    if (this.m === 0) return ZERO;
    return mk(this.m / b.m, this.e - b.e);
  };

  proto.pow = function (p) {
    if (typeof p !== 'number') p = co(p).toNumber();
    if (p !== p) return ZERO;
    if (p === 1) return this;
    if (p === 0) return ONE;
    if (this.m === 0) return p > 0 ? ZERO : MAX;
    if (this.m === 1 && this.e === 0) return ONE;
    if (p > 0 && p <= 16 && p === Math.floor(p)) {                // exact-ish integer powers
      var r = 1, base = this.m, k = p;
      while (k > 0) { if (k & 1) r *= base; base *= base; k >>= 1; }
      return mk(r, this.e * p);
    }
    var lm = Math.log10(this.m) * p;
    var ep = this.e * p;
    var tot = lm + ep;
    if (tot !== tot) return ZERO;
    if (tot > EMAX * 2) return MAX;
    if (tot < -EMAX * 2) return ZERO;
    var ei = Math.floor(ep);
    var f = lm + (ep - ei);
    var fi = Math.floor(f);
    return mk(Math.pow(10, f - fi), ei + fi);
  };

  proto.sqrt = function () {
    if (this.m === 0) return ZERO;
    if ((this.e & 1) === 0) return mk(Math.sqrt(this.m), this.e / 2);
    return mk(Math.sqrt(this.m * 10), (this.e - 1) / 2);
  };

  proto.floor = function () {
    if (this.e >= 16 || this.m === 0) return this;
    if (this.e < 0) return ZERO;
    var x = Number(this.m + 'e' + this.e);            // exact decimal path: m * 10^e is inexact (1.15 * 100 = 114.99999999999999)
    var v = Math.floor(x);
    return v === x ? this : mk(v, 0);
  };

  proto.cmp = function (b) {
    b = co(b);
    var a = this;
    if (a.m === 0) return b.m === 0 ? 0 : -1;
    if (b.m === 0) return 1;
    if (a.e !== b.e) return a.e > b.e ? 1 : -1;
    return a.m > b.m ? 1 : (a.m < b.m ? -1 : 0);
  };
  proto.gt = function (b) { return this.cmp(b) > 0; };
  proto.gte = function (b) { return this.cmp(b) >= 0; };
  proto.lt = function (b) { return this.cmp(b) < 0; };
  proto.lte = function (b) { return this.cmp(b) <= 0; };
  proto.eq = function (b) { return this.cmp(b) === 0; };
  proto.max = function (b) { b = co(b); return this.cmp(b) >= 0 ? this : b; };
  proto.min = function (b) { b = co(b); return this.cmp(b) <= 0 ? this : b; };

  proto.log10 = function () { return this.m === 0 ? -Infinity : Math.log10(this.m) + this.e; };

  /* log10(1 + a), never negative, zero -> 0 */
  proto.l1p = function () {
    if (this.m === 0) return 0;
    if (this.e > 15) return Math.log10(this.m) + this.e;
    if (this.e < -300) return 0;
    return Math.log1p(this.m * pw(this.e)) / LN10;
  };

  /* exact round trip for short decimals: goes through the decimal string */
  proto.toNumber = function () {
    if (this.m === 0) return 0;
    if (this.e > 308) return Infinity;
    if (this.e < -324) return 0;
    return Number(this.m + 'e' + this.e);
  };

  /* fast, possibly 1-ulp-off Number for inner loops (Infinity above 1e308, 0 below 1e-323) */
  proto.num = function () {
    if (this.m === 0) return 0;
    if (this.e > 308) return Infinity;
    if (this.e < -323) return 0;
    return this.m * pw(this.e);
  };

  proto.toJSON = function () { return this.m + ':' + this.e; };
  proto.toString = function () { return this.m === 0 ? '0' : this.m + 'e' + this.e; };

  function pow10(x) {
    if (typeof x !== 'number') x = co(x).toNumber();
    if (x !== x || x === -Infinity) return ZERO;
    if (x === Infinity) return MAX;
    var f = Math.floor(x);
    return mk(Math.pow(10, x - f), f);
  }

  /* does this string look like the output of toJSON ("m:e")? (helper for the save lane's reviver) */
  function isJSON(s) { return typeof s === 'string' && JSON_RE.test(s); }

  from.prototype = BN.prototype;
  from.from = from;
  from.ZERO = ZERO;
  from.ONE = ONE;
  from.MAX = MAX;
  from.pow10 = pow10;
  from.isBN = function (x) { return x instanceof BN; };
  from.isJSON = isJSON;
  from.EMAX = EMAX;
  from.BN = BN;
  I.BN = from;
})(globalThis.IDOL = globalThis.IDOL || {});
