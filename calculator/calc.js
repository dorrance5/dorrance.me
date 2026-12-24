/* Calculator's math and what is being typed. No page code here, so it runs in the browser (window.Calc) and in
   node (calculator/test/calc.test.js).

   A value is an exact fraction {n, d, u}. u counts lengths: 0 a plain number, 1 a length in inches (it was typed
   with the feet key), 2 square inches. A plain number added to a length counts as inches. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.Calc = make();
})(this, function () {
  'use strict';

  /* ---- exact fractions: the work is in BigInt, so nothing rounds on the way. A result too big to keep is BIG. ---- */
  const BIG = { big: true };
  const abs = x => x < 0n ? -x : x;
  const gcd = (a, b) => { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a; };
  function F(n, d, u = 0) {
    n = BigInt(n); d = BigInt(d);
    if (d === 0n) return null;
    if (d < 0n) { n = -n; d = -d; }
    const g = gcd(n, d) || 1n, N = Number(n / g), D = Number(d / g);
    return Number.isSafeInteger(N) && Number.isSafeInteger(D) ? { n: N, d: D, u } : BIG;
  }
  const isMul = o => o === '×' || o === '÷';
  function apply(o, a, b) {
    const an = BigInt(a.n), ad = BigInt(a.d), bn = BigInt(b.n), bd = BigInt(b.d), au = a.u || 0, bu = b.u || 0;
    if (o === '×') return F(an * bn, ad * bd, au + bu);
    if (o === '÷') return F(an * bd, ad * bn, au - bu);   // null when b is 0
    return F(o === '+' ? an * bd + bn * ad : an * bd - bn * ad, ad * bd, au || bu);
  }
  const negate = v => ({ ...v, n: v.n ? -v.n : 0 });

  /* × and ÷ before + and −. A chain is terms [{v, op}], each value with the operator after it; the last op is not
     used. The answer is a value, null (divide by zero) or BIG. */
  function evalTerms(list) {
    let total = null, addOp = '+', run = list[0].v;
    for (let i = 1; i < list.length; i++) {
      const o = list[i - 1].op;
      if (isMul(o)) { run = apply(o, run, list[i].v); if (!run || run === BIG) return run; }
      else { total = total ? apply(addOp, total, run) : run; if (total === BIG) return BIG; addOp = o; run = list[i].v; }
    }
    return total ? apply(addOp, total, run) : run;
  }
  // The value on show while the next number is not typed yet: all of the chain after + or −; after × or ÷ only the
  // run of × and ÷ at the end, since a later × or ÷ still belongs to it.
  function runningValue(list) {
    let start = 0;
    if (isMul(list[list.length - 1].op)) for (let i = list.length - 2; i >= 0; i--) if (!isMul(list[i].op)) { start = i + 1; break; }
    return evalTerms(list.slice(start));
  }

  /* ---- how a value reads: its parts, for the page to draw, and as plain text ---- */
  // feet: false gives a length in inches only
  function parts(v, feet = true) {
    const len = v.u === 1, n = Math.abs(v.n);
    let w = Math.floor(n / v.d), ft = 0;
    const r = n % v.d;
    if (len && feet) { ft = Math.floor(w / 12); w -= ft * 12; }
    return { neg: v.n < 0, ft: ft ? String(ft) : '', w: w || (!r && !ft) ? String(w) : '', n: r ? String(r) : '', d: r ? String(v.d) : '', inch: len && !!(w || r || !ft) };
  }
  function text(v, feet) {
    const p = parts(v, feet), frac = p.n && p.n + '/' + p.d;
    return (p.neg ? '−' : '') + [p.ft && p.ft + '′', [p.w, frac].filter(Boolean).join(' ') + (p.inch ? '″' : '')].filter(Boolean).join(' ');
  }
  const near16 = v => F(Math.round(v.n / v.d * 16), 16, v.u);
  const decimal = v => String(+(v.n / v.d).toFixed(4));

  /* ---- the calculator ---- */
  const ZERO_DEN = "A denominator can't be zero.", ZERO_DIV = "Can't divide by zero.", TOO_BIG = 'Too big to show exactly.';
  const NO_BOTTOM = 'The fraction needs a bottom number', NO_TOP = 'The fraction needs a top number';
  const MAX = { w: 7, n: 4, d: 4 };

  // onAnswer(expr, value) runs when = finishes a calculation
  function create(onAnswer) {
    // ent: the number being typed, as strings. val is set instead when it is an answer or came from history.
    // log: the field of each key, so Delete takes back the last one. at: where a keyboard digit goes.
    const fresh = () => ({ ft: '', w: '', n: '', d: '', neg: false, val: null, log: [], at: 'w' });
    let ent = fresh(), terms = [], err = null, nag = false;
    const typed = () => !!(ent.ft || ent.w || ent.n || ent.d);
    const blank = () => !typed() && !ent.neg && !ent.val;
    const unfinished = () => ent.n && !ent.d ? NO_BOTTOM : ent.d && !ent.n ? NO_TOP : '';
    const expr = () => terms.map(t => text(t.v) + ' ' + t.op).join(' ');

    function dec(s) {   // '12.5' as an exact fraction
      const [a, b = ''] = s.split('.');
      return F(BigInt((a || '0') + b), 10n ** BigInt(b.length));
    }
    // the typed number as a value; null for a zero denominator
    function value() {
      if (ent.val) return ent.val;
      const u = ent.ft ? 1 : 0;
      const frac = ent.d ? F(ent.n || 0, ent.d) : F(0, 1);
      if (!frac) return null;
      let v = apply('+', dec(ent.w || '0'), frac);
      if (u && v !== BIG) v = apply('+', v, apply('×', dec(ent.ft), F(12, 1)));
      if (v === BIG) return BIG;
      return { ...(ent.neg ? negate(v) : v), u };
    }
    function fail(msg) { err = msg; ent = fresh(); terms = []; }
    const bad = v => v === null ? (fail(ZERO_DIV), true) : v === BIG ? (fail(TOO_BIG), true) : false;

    // the operand for an operator or =; undefined when there is none to use
    function operand() {
      if (unfinished()) { nag = true; return; }
      const v = value();
      if (v === null) { fail(ZERO_DEN); return; }
      if (v === BIG) { fail(TOO_BIG); return; }
      return v;
    }

    function digit(f, ch) {
      if (ent.val) ent = fresh();
      if (ch === '.') { if (f !== 'w' || ent.w.includes('.') || ent.n || ent.d) return; ent.w = (ent.w || '0') + '.'; }
      else {
        if (ent[f].replace('.', '').length >= MAX[f]) return;
        if (ent[f] === '0') { ent[f] = ch; ent.at = f; return; }   // 0 then 5 is 5
        ent[f] += ch;
      }
      ent.log.push(f); ent.at = f;
    }
    function del() {
      if (ent.val) { if (terms.length) ent = fresh(); return; }
      const f = ent.log.pop();
      if (!f) { ent.neg = false; return; }
      if (f === 'ft') { ent.w = ent.ft; ent.ft = ''; ent.at = 'w'; return; }
      ent[f] = ent[f] === '0.' ? '' : ent[f].slice(0, -1);
      ent.at = f;
    }
    const canFeet = () => !ent.val && !!ent.w && !ent.ft && !ent.n && !ent.d;

    // Keys: w0-w9 n0-n9 d0-d9, . neg ft del clear = + − × ÷; for a keyboard also k0-k9 (the current field),
    // num (on to the numerator) and den (on to the denominator; a whole number becomes the numerator)
    function press(k) {
      const hadErr = err; err = null; nag = false;
      if (k === 'clear') { if (hadErr || blank() || !terms.length) terms = []; ent = fresh(); }
      else if (k === 'del') del();
      else if (k === 'neg') { if (ent.val) ent.val = negate(ent.val); else ent.neg = !ent.neg; }
      else if (k === 'ft') { if (canFeet()) { ent.ft = ent.w.replace(/\.$/, ''); ent.w = ''; ent.log.push('ft'); ent.at = 'w'; } }
      else if (k === '.') { if (!(ent.at !== 'w' && typed())) digit('w', '.'); }
      else if (k === 'num') { if (typed()) ent.at = 'n'; }
      else if (k === 'den') {
        if (ent.at === 'w' && ent.w && !ent.n && !ent.w.includes('.')) {
          ent.n = ent.w.slice(0, MAX.n); ent.w = '';
          ent.log = (ent.ft ? ent.log.slice(0, ent.log.indexOf('ft') + 1) : []).concat([...ent.n].map(() => 'n'));
        }
        if (ent.n) ent.at = 'd';
      }
      else if (k === '=') equals();
      else if ('+−×÷'.includes(k)) operator(k);
      else digit(k[0] === 'k' ? ent.at : k[0], k[1]);
    }
    function operator(op) {
      if (!typed() && !ent.val) {   // no number since the last operator: change that one
        if (terms.length) { terms[terms.length - 1].op = op; ent = fresh(); bad(runningValue(terms)); }
        return;
      }
      const v = operand();
      if (!v) return;
      terms.push({ v, op });
      if (!bad(runningValue(terms))) ent = fresh();
    }
    function equals() {
      if (!terms.length && !typed()) return;
      const v = typed() || ent.val ? operand() : runningValue(terms);   // no number: the one on show
      if (!v) return;
      const chain = terms.concat({ v }), r = evalTerms(chain), said = expr() + ' ' + text(v), calc = terms.length > 0;
      if (bad(r)) return;
      terms = []; ent = fresh(); ent.val = r;
      if (calc && onAnswer) onAnswer(said, r);
    }

    return {
      press,
      // a past answer: the next number of an open calculation, or a new start
      use(v) { err = null; nag = false; ent = fresh(); ent.val = { u: 0, ...v }; },
      /* what to show:
         err       a message instead of everything else
         expr      the calculation so far
         entry     the typed strings {neg, ft, w, n, d}, or null
         value     the value on show when nothing is typed (an answer, or the running value), or null
         total     the answer if = were pressed now, while a calculation is open, or null
         note      what an unfinished fraction needs, nag: = or an operator was just refused for it
         empty, canFeet */
      view() {
        if (err) return { err, expr: '', empty: false, canFeet: false };
        const isTyped = typed() || ent.neg, note = unfinished();
        let v = null, total = null;
        if (isTyped) v = note || !typed() ? null : value(); else v = ent.val || (terms.length ? runningValue(terms) : null);
        if (v === BIG) v = null;
        if (terms.length && v && !blank()) { total = evalTerms(terms.concat({ v })); if (total === BIG) total = null; }
        return { err: null, expr: expr(), entry: isTyped ? { neg: ent.neg, ft: ent.ft, w: ent.w, n: ent.n, d: ent.d } : null,
          value: v, total, note, nag, empty: blank() && !terms.length, canFeet: canFeet() };
      }
    };
  }

  return { F, BIG, apply, evalTerms, parts, text, near16, decimal, create };
});
