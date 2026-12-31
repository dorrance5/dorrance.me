const test = require('node:test'), assert = require('node:assert'), Hex = require('../hex.js'), Engine = require('../engine.js');
const { Position, START, square, name } = Hex;
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const play = (...l) => { const p = new Position(); for (const u of l) { const m = p.find(u); assert.ok(m !== undefined, u); p.make(m); } return p; };

// A second move generator that shares nothing with hex.js: cells by their place on the page (x across, y up in half cells).
function slow(p) {
  const P = new Map(), at = (x, y) => P.get(x + ',' + y), F = 'abcdefghikl';
  for (let x = 0; x < 11; x++) for (let r = 0; r < 11 - Math.abs(x - 5); r++) P.set(x + ',' + (2 * r + Math.abs(x - 5)), { x, y: 2 * r + Math.abs(x - 5), n: F[x] + (r + 1), p: p.board[square(F[x] + (r + 1))] });
  const ROOK = [[0, 2], [0, -2], [1, 1], [1, -1], [-1, 1], [-1, -1]], BISHOP = [[2, 0], [-2, 0], [1, 3], [1, -3], [-1, 3], [-1, -3]], KN = [];
  for (const x of [1, 2, 3]) for (const s of [1, -1]) for (const t of [1, -1]) KN.push([s * x, t * { 1: 5, 2: 4, 3: 1 }[x]]);
  const all = c => { const out = []; for (const a of P.values()) { if (!a.p || a.p >> 3 !== c) continue; const t = a.p & 7, go = (dx, dy, far) => { for (let k = 1; k <= far; k++) { const b = at(a.x + dx * k, a.y + dy * k); if (!b || b.p && b.p >> 3 === c) return; out.push([a, b]); if (b.p) return; } };
    if (t === 2) KN.forEach(([x, y]) => go(x, y, 1)); if (t !== 1 && t !== 2) { if (t !== 3) ROOK.forEach(([x, y]) => go(x, y, t === 6 ? 1 : 11)); if (t !== 4) BISHOP.forEach(([x, y]) => go(x, y, t === 6 ? 1 : 11)); }
    if (t === 1) { const d = c ? -1 : 1, one = at(a.x, a.y + 2 * d), two = at(a.x, a.y + 4 * d), home = c ? a.n.slice(1) === '7' : a.y === 8 - Math.abs(a.x - 5) && a.x % 10; if (one && !one.p) { out.push([a, one]); if (home && two && !two.p) out.push([a, two]); } for (const x of [1, -1]) { const b = at(a.x + x, a.y + d); if (b && (b.p ? b.p >> 3 !== c : b.n === (p.ep && name(p.ep)))) out.push([a, b, !b.p && at(b.x, b.y - 2 * d)]); } } } return out; };
  const legal = []; for (const [a, b, ep] of all(p.turn)) { const s = [a.p, b.p, ep && ep.p]; b.p = a.p; a.p = 0; if (ep) ep.p = 0; if (!all(p.turn ^ 1).some(([, t]) => (t.p & 7) === 6 && t.p >> 3 === p.turn)) legal.push([a, b, s[0]]); a.p = s[0]; b.p = s[1]; if (ep) ep.p = s[2]; }
  return legal.flatMap(([a, b, q]) => (q & 7) === 1 && !at(b.x, b.y + (p.turn ? -2 : 2)) ? ['q', 'n', 'r', 'b'].map(k => a.n + b.n + k) : [a.n + b.n]).sort();
}
test('the board and the start', () => {
  const p = new Position(); assert.equal(Hex.CELLS.length, 91); assert.equal(p.fen(), START); assert.equal(p.moves().length, 51);
  for (const [n, c] of Object.entries({ f1: 'B', f2: 'B', f3: 'B', e1: 'Q', g1: 'K', d1: 'N', h1: 'N', c1: 'R', i1: 'R', b1: 'P', f5: 'P', k1: 'P', e10: 'q', g10: 'k', f9: 'b', f11: 'b', d9: 'n', c8: 'r', b7: 'p', k7: 'p' })) assert.equal(Hex.LETTERS[p.board[square(n)]], c, n);
  assert.deepEqual(['f1', 'f2', 'f3'].map(n => Hex.shade(square(n))).sort(), [0, 1, 2]);
  assert.equal(Hex.KNIGHT[square('f6')].length, 12); assert.equal(Hex.KING[square('f6')].length, 12); assert.equal(square('j3'), -1); assert.equal(square('a7'), -1);
});
test('the same moves as a second generator, in random games to the end', () => {
  let ep = 0, promo = 0, ends = 0, n = 0;
  for (let g = 0; g < 60; g++) { const p = new Position(); for (let i = 0; i < 220; i++) {
    const l = p.moves(); if (i % 3 === 0 || p.ep || l.length < 6) { assert.deepEqual(l.map(Hex.uci).sort(), slow(p), p.fen()); n++; } if (!l.length) { ends++; break; } if (p.deadDraw()) break;
    const sharp = l.filter(m => p.board[Hex.to(m)] || Hex.flag(m) === Hex.EP || Hex.promo(m)), m = sharp.length && rnd() < .35 ? sharp[rnd() * sharp.length | 0] : l[rnd() * l.length | 0];
    if (Hex.flag(m) === Hex.EP) ep++; if (Hex.promo(m)) promo++;
    const f = p.fen(), h = [p.h1, p.h2], san = p.san(m); assert.equal(p.parse(san), m, san); p.make(m); p.unmake(); assert.equal(p.fen(), f); assert.deepEqual([p.h1, p.h2], h); p.make(m);
    const q = new Position(p.fen()); assert.deepEqual([q.h1, q.h2, q.fen()], [p.h1, p.h2, p.fen()]);
  } }
  assert.ok(ep > 3 && promo > 10 && ends > 3 && n > 1000, `${ep} ${promo} ${ends} ${n}`);
});
test('pawns: a capture onto a starting cell keeps the two steps, en passant, the end of a file', () => {
  const p = new Position('1/3/2k2/7/9/11/11/5p5/11/11/4P1K4 w - - 0 1'); assert.ok(!p.find('e1e3'));
  const q = new Position('1/3/2k2/7/9/11/5p5/4P6/11/11/6K4 w - - 0 1'); q.make(q.find('e4f5')); q.make(q.find('f9f10')); assert.ok(q.find('f5f7'));
  const r = new Position('1/3/2k2/7/9/11/11/4Pp5/11/11/6K4 w - - 0 1'); r.make(r.find('e4e6')); assert.equal(r.ep, 0);
  const s = new Position('1/3/2k2/7/9/5p5/11/4P6/11/11/6K4 w - - 0 1'); s.make(s.find('e4e6')); assert.equal(name(s.ep), 'e5'); s.make(s.find('f6e5')); assert.equal(s.board[square('e6')], 0);
  const t = new Position('1/3/2k2/7/9/P10/11/11/11/11/6K4 w - - 0 1'); assert.ok(Hex.fenProblem(t.fen()));
});
test('results, PGN and bad positions', () => {
  const g = { start: START, moves: ['e4e6', 'g7g6'], result: '*' }, text = Hex.toPgn(g); assert.match(text, /Variant "Glinski"/); assert.deepEqual(Hex.fromPgn(text).moves, g.moves);
  assert.equal(Hex.fenProblem(START), null); assert.ok(Hex.fenProblem('8/8/8/8/8/8/8/8 w - - 0 1')); assert.equal(new Position('1/1k1/5/7/9/11/11/11/11/11/5KB4 w - - 0 1').result().why, 'material');
});
test('the engine mates with a queen, and beats random moves', () => {
  const p = new Position('k/3/5/7/9/11/5K5/11/11/11/4Q6 w - - 0 1'); let n = 0;
  while (!p.result() && n++ < 60) p.make(p.find(Engine.think(p, { time: 120 }).move)); assert.equal(p.result()?.why, 'checkmate', p.fen());
  const q = new Position(); n = 0; while (!q.result() && n++ < 160) { const l = q.moves(); q.make(q.turn ? l[rnd() * l.length | 0] : q.find(Engine.play(q, 4, rnd).move)); } assert.deepEqual(q.result(), { winner: 0, why: 'checkmate' });
  const r = Engine.think(new Position(), { time: 700 }); console.log('  from the start: depth', r.depth, 'nodes', r.nodes, r.line.join(' ')); assert.ok(r.depth >= 5);
});
