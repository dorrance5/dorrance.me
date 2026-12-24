// Unit tests for calc.js: node --test calculator/test/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../calc.js');

// Keys as on the pads: w7 whole, n7 numerator, d7 denominator. Returns the state after them, and the last refusal
function run(keys, s = C.fresh()) {
  let err = null, rec = null;
  for (const k of keys.split(' ')) { const r = C.press(s, k); err = r?.err || null; if (r?.s) s = r.s; if (r?.rec) rec = r.rec; }
  return { s, err, rec };
}
const ans = keys => { const { s, err } = run(keys); return err || (s.e.val ? `${s.e.val.v.n}/${s.e.val.v.d}` : null); };

test('× and ÷ go before + and −', () => {
  assert.equal(ans('w2 + w3 × w4 ='), '14/1');
  assert.equal(ans('w2 × w3 + w4 × w5 ='), '26/1');
  assert.equal(ans('w1 w0 − w6 ÷ w2 ='), '7/1');
  assert.equal(ans('w1 + w2 × w3 − w4 ÷ w2 + w1 ='), '6/1');
  assert.equal(ans('n1 d2 + n1 d4 × w2 ='), '1/1');
});
test('equal operators go left to right', () => {
  assert.equal(ans('w8 ÷ w4 ÷ w2 ='), '1/1');
  assert.equal(ans('w1 w0 − w2 − w3 ='), '5/1');
});
test('random chains match a second way of working them out', () => {
  let seed = 7; const rnd = n => (seed = seed * 48271 % 2147483647) % n;
  for (let t = 0; t < 3000; t++) {
    const m = 2 + rnd(4), keys = [], vals = [], ops = [];
    for (let i = 0; i < m; i++) {
      const w = 1 + rnd(60), d = [2, 4, 8, 16, 3][rnd(5)], n = 1 + rnd(d), frac = rnd(3) > 0, neg = !rnd(6);
      keys.push(...String(w).split('').map(x => 'w' + x));
      if (frac) keys.push(...String(n).split('').map(x => 'n' + x), ...String(d).split('').map(x => 'd' + x));
      if (neg) keys.push('±');
      const v = frac ? C.R(w * d + n, d) : C.R(w); vals.push(neg ? C.neg(v) : v);
      if (i < m - 1) { ops.push('+−×÷'[rnd(4)]); keys.push(ops[i]); }
    }
    // a stack: − pushes the negative, × and ÷ change the top, then everything is added up
    const st = [vals[0]];
    ops.forEach((o, i) => { const v = vals[i + 1]; if (o === '+') st.push(v); else if (o === '−') st.push(C.neg(v)); else st.push(C[o === '×' ? 'mul' : 'div'](st.pop(), v)); });
    const want = st.reduce(C.add);
    assert.equal(ans(keys.join(' ') + ' ='), `${want.n}/${want.d}`, keys.join(' '));
  }
});
test('an answer goes on, and a digit after it starts over', () => {
  assert.equal(ans('w2 + w3 × w4 = + w1 ='), '15/1');
  assert.equal(ans('w5 + w3 = ± + w2 ='), '-6/1');
  assert.equal(ans('w2 + w3 = w7 × w2 ='), '14/1');
});
test('a new operator replaces the last one', () => assert.equal(ans('w2 + × w3 ='), '6/1'));
test('refusals leave the calculation as it was', () => {
  const need = (keys, msg) => { const r = run(keys); assert.match(r.err, msg); return r.s; };
  need('w1 n3 =', /Add a denominator/); need('w1 d4 +', /Add a numerator/); need('n1 d0 =', /denominator can/);
  need('w3 + =', /Enter a number first/); need('w2 . w5 n1', /decimal or a fraction/); need('w9 w9 w9 w9 w9 w9 w9 × w9 w9 w9 w9 w9 w9 w9 =', /too large/);
  const s = need('w2 + w5 ÷ w0 +', /divide by 0/);
  assert.equal(s.chain.length, 2);
  need('w2 + w5 ÷ w0 =', /divide by 0/);
});
test('decimals are exact', () => assert.equal(ans('. w1 + . w2 ='), '3/10'));
test('one past answer for a whole chain', () => {
  const { rec } = run('w2 + w3 × w4 =');
  assert.deepEqual([rec.chain.map(x => x.op), rec.r.v.n], [['+', '×'], 14n]);
  assert.equal(run('w2 + w3 ×').rec, null);
});
test('keyboard: space and / reach the fraction', () => {
  let s = C.fresh();
  for (const k of ['w1', ' ']) s = C.press(s, k).s;
  assert.equal(s.at, 'n');
  s = C.press(C.press(s, 'n3').s, '/').s;
  assert.equal(s.at, 'd');
  s = C.press(run('w3').s, '/').s;   // 3 / turns the whole number into the numerator
  assert.deepEqual([s.e.cur, s.at], [{ w: '', n: '3', d: '' }, 'd']);
});
test('decimal readout says when it is rounded', () => {
  assert.deepEqual(C.decimal(C.R(7, 16), 4), { text: '0.4375', exact: true });
  assert.deepEqual(C.decimal(C.R(-1, 3), 4), { text: '−0.3333', exact: false });
});
