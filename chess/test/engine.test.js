const test = require('node:test'), assert = require('node:assert');
const C = require('../rules.js'), E = require('../engine.js'), O = require('../openings.js');
const at = f => new C.Position(f);

test('every opening line is legal and has a name', () => {
  assert.equal(O.name(at()), null);
  for (const [name, line] of O.LINES) { const p = at(); for (const s of line.split(' ')) p.make(p.parse(s)); assert.ok(O.name(p), name); }
  const p = at(); for (const s of 'd4 e6 e4 d5'.split(' ')) p.make(p.parse(s));   // the same position by other moves
  assert.equal(O.pick(p) !== null, true);
  assert.equal(O.pick(at('4k3/8/8/8/8/8/8/4K2R w - - 0 1')), null);
});
test('the evaluation is the same for both colors', () => {
  const mirror = f => { const [b, t, c] = f.split(' '); const sw = s => [...s].map(x => x === x.toUpperCase() ? x.toLowerCase() : x.toUpperCase()).join(''); return `${b.split('/').reverse().map(sw).join('/')} ${t === 'w' ? 'b' : 'w'} ${sw(c)} - 0 1`; };
  for (const f of ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', '4k3/P7/3p4/8/2P5/8/8/4K3 w - - 0 1', '4k3/8/8/8/8/8/8/R3K3 b - - 0 1'])
    assert.equal(E.evaluate(at(f)), E.evaluate(at(mirror(f))), f);
});
for (const [name, fen, want] of [
  ['mate in one', '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ['a1a8']],
  ['mate in three', '2rr3k/pp3pp1/1nnqbN1p/3pN3/2pP4/2P3Q1/PPB4P/R4RK1 w - - 0 1', ['g3g6']],
  ['a quiet winning move', '5rk1/1ppb3p/p1pb4/6q1/3P1p1r/2P1R2P/PP1BQ1P1/5RKN w - - 0 1', ['e3g3']],
  ['takes a free queen', 'k7/8/8/3q4/8/2N5/8/K7 w - - 0 1', ['c3d5']]
]) test(`finds: ${name}`, () => { E.reset(); const r = E.think(at(fen), { time: 1500 }); assert.ok(want.includes(r.move), JSON.stringify(r)); });
test('does not draw a won game by repeating, and mates with king and rook', () => {
  const p = at('8/8/8/3k4/8/8/8/R3K3 w - - 0 1'); let r;
  while (!(r = p.result())) p.make(p.find(E.think(p, { time: 60 }).move));
  assert.equal(r.why, 'checkmate');
});
test('every level plays legal moves to the end of a game, and leaves the position as it was', () => {
  for (let l = 1; l <= 5; l++) { const p = at(); for (let i = 0; i < 60 && !p.result(); i++) { const f = p.fen(), m = E.play(p, l).move; assert.equal(p.fen(), f); assert.ok(p.find(m) !== undefined); p.make(p.find(m)); } }
});
test('a stronger level beats a weaker one', () => {
  let s = 0; for (let i = 0; i < 6; i++) { const p = at(); let r, n = 0; while (!(r = p.result()) && n++ < 160) p.make(p.find(E.play(p, p.turn === i % 2 ? 4 : 1).move)); s += r && r.winner === i % 2 ? 1 : 0; }
  assert.ok(s >= 4, `${s}/6`);
});
test('no move to make', () => { assert.equal(E.think(at('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).move, null); assert.equal(E.play(at('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 3).move, null); });
