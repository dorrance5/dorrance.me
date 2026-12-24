// Unit tests for the math and the number entry: node --test calculator/test/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const Calc = require('../calc.js');

// 'w1 n3 d4 + w2 =' on a new calculator; gives what the screen says
function run(keys) {
  const hist = [], c = Calc.create((expr, v) => hist.push(expr + ' = ' + Calc.text(v)));
  for (const k of keys.split(' ')) c.press(k);
  const v = c.view();
  return { c, hist, v, says: v.err || (v.value ? Calc.text(v.value) : '') };
}
const says = (keys, want) => assert.strictEqual(run(keys).says, want, keys);

test('order of operations and exact fractions', () => {
  says('w2 + w3 × w4 =', '14');
  says('w8 ÷ w4 ÷ w2 =', '1');
  says('w1 n3 d4 + n1 n5 d1 d6 =', '2 11/16');
  says('w. w1 + w. w2 =', '3/10');
  says('w5 ÷ w0 =', "Can't divide by zero.");
  says('w2 + w5 ÷ w0 +', "Can't divide by zero.");
  says('n7 d0 =', "A denominator can't be zero.");
});

test('± flips an answer and the next calculation uses it', () => {
  says('w5 + w3 = neg', '−8');
  says('w5 + w3 = neg + w2 =', '−6');
  says('w5 + w3 = neg neg', '8');
  says('neg w5', '−5');
  says('w5 + neg w3 =', '2');
  says('w5 − w5 = neg', '0');
});

test('a digit after an answer starts over', () => {
  says('w5 + w3 = w4', '4');
  says('w5 + w3 = neg w4', '4');
});

test('Delete takes back the last key, in any part of the number', () => {
  says('w1 w2 w5 del', '12');
  says('w1 n3 d4 del d8', '1 3/8');
  says('w1 n3 d4 del del', '1');
  says('w1 w2 ft w3 del del', '12');
  says('w1 w2 ft w3 del del del', '1');
  says('w. w5 del del', '');
  says('w5 + w3 = del', '8');
  assert.strictEqual(run('w5 + w3 del').v.expr, '5 +');
  assert.ok(run('neg del').v.empty);
});

test('leading zeros keep Delete in step', () => {
  const v = run('w1 n0 n5 d0 d8 del del').v;
  assert.deepStrictEqual(v.entry, { neg: false, ft: '', w: '1', n: '', d: '' });
});

test('a half-typed fraction is never used as a number', () => {
  let r = run('w1 n3 =');
  assert.strictEqual(r.v.note, 'The fraction needs a bottom number');
  assert.ok(r.v.nag && r.v.value === null);
  assert.strictEqual(r.v.entry.n, '3');
  r = run('w1 n3 + w1 =');   // + is refused, so the 1 joins the whole number and = is refused too
  assert.strictEqual(r.hist.length, 0);
  assert.strictEqual(run('w2 + d4').v.note, 'The fraction needs a top number');
  says('w1 n3 = d4 =', '1 3/4');
});

test('the running total', () => {
  const t = k => { const v = run(k).v.total; return v && Calc.text(v); };
  assert.strictEqual(t('w1 n3 d4 + n1 n5 d1 d6'), '2 11/16');
  assert.strictEqual(t('w2 + w3 × w4'), '14');
  assert.strictEqual(t('w2 + n3'), null);
  assert.strictEqual(t('w2 +'), null);
  assert.strictEqual(t('w5 ÷ w0'), null);
  assert.strictEqual(t('w5'), null);
});

test('feet and inches', () => {
  says('w5 ft w3 n1 d4', '5′ 3 1/4″');
  says('w5 ft w3 n1 d4 + w1 w0 =', '6′ 1 1/4″');
  says('w8 ft ÷ w3 =', '2′ 8″');
  says('w8 ft ÷ w2 ft =', '4');
  says('w2 × w5 ft w6 =', '11′');
  says('w5 ft − w4 w. w5 =', '4′ 7 1/2″');
  says('w5 w. w5 ft', '5′ 6″');
  says('w1 ft − w6 =', '6″');
  says('w5 ft − w6 ft =', '−1′');
  says('w5 ft − w5 ft =', '0″');
  const area = run('w3 ft × w2 ft =').v.value;
  assert.deepStrictEqual(area, { n: 864, d: 1, u: 2 });
  assert.strictEqual(Calc.text({ n: 253, d: 4, u: 1 }, false), '63 1/4″');
});

test('the feet key works only after a whole number', () => {
  assert.strictEqual(run('w5').v.canFeet, true);
  for (const k of ['neg', 'w5 ft', 'w5 ft w3', 'w5 n1', 'w5 + w3 =']) assert.strictEqual(run(k).v.canFeet, false, k);
  says('w5 n1 d2 ft', '5 1/2');
});

test('keyboard fields', () => {
  says('k1 num k3 den k4', '1 3/4');
  says('k1 k5 den k1 k6', '15/16');
  says('k5 ft k3 den k4', '5′ 3/4″');
  says('k1 num k3 den k4 del del k5 den k8', '1 5/8');
  says('k1 num k3 den k4 + k2 =', '3 3/4');
});

test('C clears the number first, then everything', () => {
  assert.strictEqual(run('w5 + w3 clear').v.expr, '5 +');
  assert.ok(run('w5 + w3 clear clear').v.empty);
  assert.ok(run('w5 + w3 = clear').v.empty);
  assert.ok(run('w5 ÷ w0 = clear').v.empty);
});

test('history: what was asked, and a past answer as the next number', () => {
  assert.deepStrictEqual(run('w6 + w2 × w3 =').hist, ['6 + 2 × 3 = 12']);
  assert.deepStrictEqual(run('w5 =').hist, []);
  const { c } = run('w1 w0 −');
  c.use({ n: 5, d: 2 });   // saved before lengths had a u
  c.press('=');
  assert.strictEqual(Calc.text(c.view().value), '7 1/2');
  c.use({ n: 3, d: 1 });
  assert.strictEqual(c.view().expr, '');
  assert.strictEqual(Calc.text(c.view().value), '3');
});

test('too big, and exact on the way', () => {
  const k = s => [...String(s)].map(d => 'd' + d).join(' ');
  says(`n1 ${k(9973)} × n1 ${k(9967)} × n1 ${k(9949)} × n1 ${k(9941)} =`, 'Too big to show exactly.');
});

test('rounded readings', () => {
  assert.strictEqual(Calc.decimal({ n: 1, d: 3 }), '0.3333');
  assert.strictEqual(Calc.decimal({ n: 100, d: 1 }), '100');
  assert.strictEqual(Calc.text(Calc.near16({ n: 1, d: 3 })), '5/16');
});
