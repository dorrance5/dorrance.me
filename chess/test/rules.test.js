const test = require('node:test'), assert = require('node:assert');
const C = require('../rules.js');
const perft = (p, d) => { let n = 0; for (const m of p.pseudo()) if (p.make(m)) { n += d > 1 ? perft(p, d - 1) : 1; p.unmake(); } return n; };
const play = (list, fen) => { const p = new C.Position(fen); for (const s of list.split(' ')) { const m = p.parse(s); assert.ok(m !== undefined, s); p.make(m); } return p; };

// Published move counts (chessprogramming.org/Perft_Results): every rule must be right to match them.
for (const [name, fen, depth, want] of [
  ['start', C.START, 4, 197281],
  ['kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
  ['pins and en passant', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 5, 674624],
  ['promotions', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 4, 422333],
  ['position 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379]
]) test(`move count: ${name}`, () => {
  const p = new C.Position(fen), f = p.fen(), k = [p.h1, p.h2];
  assert.equal(perft(p, depth), want);
  assert.equal(p.fen(), f); assert.deepEqual([p.h1, p.h2], k);
});

test('the running key equals the key of the same position loaded fresh', () => {
  const p = new C.Position('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  for (let i = 0; i < 60; i++) { const l = p.moves(); if (!l.length) break; p.make(l[i * 7 % l.length]); const q = new C.Position(p.fen()); assert.deepEqual([p.h1, p.h2], [q.h1, q.h2]); }
});
test('how games end', () => {
  assert.deepEqual(play('f3 e5 g4 Qh4').result(), { winner: 1, why: 'checkmate' });
  assert.equal(new C.Position('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').result().why, 'stalemate');
  assert.equal(play('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1').result(), null);
  assert.equal(play('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8').result().why, 'repetition');
  assert.equal(new C.Position('7k/8/8/8/8/8/8/KR6 w - - 100 90').result().why, 'fifty');
  for (const [f, dead] of [['7k/8/8/8/8/8/8/K7', 1], ['7k/8/8/8/8/8/8/KN6', 1], ['6bk/8/8/8/8/8/8/KB6', 1], ['5b1k/8/8/8/8/8/8/KB6', 0], ['6nk/8/8/8/8/8/8/KN6', 0], ['7k/7p/8/8/8/8/8/K7', 0]])
    assert.equal(!!new C.Position(f + ' w - - 0 1').deadDraw(), !!dead, f);
});
test('notation', () => {
  const p = new C.Position('1k6/8/8/8/R6R/8/8/K2R3R w - - 0 1');
  assert.equal(p.san(p.find('a4d4')), 'Rad4'); assert.equal(p.san(p.find('h1h3')), 'R1h3'); assert.equal(p.san(p.find('d1f1')), 'Rdf1');
  assert.equal(play('e4 e5 Bc4 Nc6 Qh5 Nf6').san(play('e4 e5 Bc4 Nc6 Qh5 Nf6').find('h5f7')), 'Qxf7#');
  const q = play('e4 a6 e5 d5'); assert.equal(q.san(q.find('e5d6')), 'exd6');
  assert.equal(C.uci(play('e4 e5 Nf3 Nc6 Bb5 a6').parse('0-0')), 'e1g1');
  assert.equal(C.uci(new C.Position().parse('Ngf3')), 'g1f3');
});
test('PGN goes out and comes back', () => {
  const src = '[Event "A \\"test\\""]\n\n1. e4 {best} e5 2.Nf3 (2. f4 exf4 (2... d5)) Nc6 $1 3. Bb5 a6 ; note\n4. Bxc6 dxc6 5. O-O! 1/2-1/2';
  const g = C.fromPgn(src); assert.equal(g.moves.length, 9); assert.equal(g.result, '1/2-1/2'); assert.equal(g.tags.Event, 'A "test"');
  assert.deepEqual(C.fromPgn(C.toPgn(g)).moves, g.moves);
  const fen = '4k3/P7/8/8/8/8/8/4K3 w - - 0 30', h = C.fromPgn(C.toPgn({ start: fen, moves: ['a7a8q'], tags: {} }));
  assert.equal(h.start, fen); assert.deepEqual(h.moves, ['a7a8q']);
  assert.throws(() => C.fromPgn('1. e4 e5 2. Ke3'), /Ke3.*move 2/); assert.throws(() => C.fromPgn('hello'), /hello/); assert.throws(() => C.fromPgn(''), /no chess moves/);
});
test('a bad position is refused', () => {
  assert.equal(C.fenProblem(C.START), null);
  for (const f of ['', 'abc', '8/8/8/8/8/8/8/8 w - - 0 1', 'k7/8/8/8/8/8/8/KP6 w - - 0 1', 'k6R/8/8/8/8/8/8/K7 w - - 0 1']) assert.ok(C.fenProblem(f), f);
});
