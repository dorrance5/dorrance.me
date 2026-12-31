// Hexagonal chess, the rules Władysław Gliński published in 1949: 91 cells, three bishops a side, no castling. No page code.
// It builds on rules.js (global `Hex`, or require()), and a move is the same number there and here, so the engine plays both.
(function (root) {
'use strict';
const C = root.Chess || require('./rules.js');
const { mk, LETTERS, EP, DOUBLE } = C, { ZE1, ZE2, ZT1, ZT2 } = C.KEYS;
// A cell is rank * 11 + file. The files are a to l without j; the f file in the middle has 11 ranks, a and l have 6.
// Every file starts at rank 1 on White's edge, so one step forward is always + 11.
const FILES = 'abcdefghikl', START = 'b/qbk/n1b1n/r5r/ppppppppp/11/5P5/4P1P4/3P1B1P3/2P2B2P2/1PRNQBKNRP1 w - - 0 1', VARIANT = 'Glinski';
const file = s => s % 11, rank = s => s / 11 | 0, long = f => 11 - Math.abs(f - 5);
const CELLS = []; for (let s = 0; s < 121; s++) if (rank(s) < long(file(s))) CELLS.push(s);
const height = s => rank(s) + Math.abs(file(s) - 5) / 2;
const left = (s, c) => c ? rank(s) : long(file(s)) - 1 - rank(s);   // steps to the end of the file
// Slanted axes make every direction one fixed step: q to the right, v up. (0,1) is up, (1,0) up and right, (1,-1) down and right.
const Q = s => file(s) - 5, V = s => rank(s) + Math.max(0, 5 - file(s));
const cell = (q, v) => { const r = v - Math.max(0, -q); return q < -5 || q > 5 || r < 0 || r >= 11 - Math.abs(q) ? -1 : r * 11 + q + 5; };
const dist = (a, b) => { const q = Q(a) - Q(b), v = V(a) - V(b); return Math.max(Math.abs(q), Math.abs(v), Math.abs(q + v)); };
const shade = s => (V(s) - Q(s) + 6) % 3;   // 0 light, 1 dark, 2 between
const turns = l => [...l, ...l.map(([q, v]) => [-q, -v])];
const O = turns([[0, 1], [1, 0], [1, -1]]), D = turns([[1, 1], [2, -1], [1, -2]]), N = turns([[1, 2], [2, 1], [3, -1], [3, -2], [2, -3], [1, -3]]);
const table = f => { const t = []; for (const s of CELLS) t[s] = f(s); return t; };
const hop = dirs => table(s => dirs.map(([q, v]) => cell(Q(s) + q, V(s) + v)).filter(t => t >= 0));
const rays = dirs => table(s => dirs.map(([q, v]) => { const l = []; for (let k = 1, t; (t = cell(Q(s) + q * k, V(s) + v * k)) >= 0; k++) l.push(t); return l; }).filter(l => l.length));
const KNIGHT = hop(N), KING = hop([...O, ...D]), ORTHO = rays(O), DIAG = rays(D);
const TAKE = [hop([[-1, 1], [1, 0]]), hop([[-1, 0], [1, -1]])];   // where a pawn takes: one step forward to the side
const FIRST = [new Set(), new Set()];   // a pawn on any of its side's starting cells may go two steps
const name = s => FILES[file(s)] + (rank(s) + 1);
const square = n => { const f = FILES.indexOf(n[0]), r = +n.slice(1) - 1; return f < 0 || !(r >= 0 && r < long(f)) ? -1 : r * 11 + f; };
for (const n of 'b1 c2 d3 e4 f5 g4 h3 i2 k1'.split(' ')) FIRST[0].add(square(n));
for (const f of 'bcdefghik') FIRST[1].add(square(f + 7));
const uci = m => name(C.from(m)) + name(C.to(m)) + (C.promo(m) ? LETTERS[C.promo(m)].toLowerCase() : '');
const row = r => CELLS.filter(s => rank(s) === r);

class Position extends C.Position {
  constructor(fen) { super(fen || START); this.hex = true; this.stale = -250; }   // giving stalemate is worth 3/4 of a point
  uci(m) { return uci(m); }
  name(s) { return name(s); }
  // The FEN hexagonal chess programs use: ranks 11 to 1, each only as long as the board is there
  load(fen) {
    const [rows, side, , ep, half, full] = fen.trim().split(/\s+/);
    this.board.fill(0); this.h1 = 0x5bd1e995; this.h2 = 0x1b873593; this.undoStack = []; this.castling = 0;
    rows.split('/').forEach((text, i) => {
      const l = row(10 - i); let k = 0;
      for (const w of text.match(/\d+|[a-z]/gi) || []) { if (+w) { k += +w; continue; } const p = LETTERS.indexOf(w), s = l[k++]; this.put(s, p); if ((p & 7) === 6) this.kings[p >> 3] = s; }
    });
    this.turn = side === 'b' ? 1 : 0; const e = /^[a-l]\d+$/.test(ep || '') ? square(ep) : -1;
    this.ep = e > 0 ? this.realEp(e) : 0; this.half = +half || 0; this.full = +full || 1;
    this.h1 ^= ZE1[this.ep] ^ (this.turn ? ZT1 : 0); this.h2 ^= ZE2[this.ep] ^ (this.turn ? ZT2 : 0);
    return this;
  }
  fen() {
    const rows = [];
    for (let r = 10; r >= 0; r--) { let t = '', gap = 0; for (const s of row(r)) { const p = this.board[s]; if (!p) { gap++; continue; } t += (gap || '') + LETTERS[p]; gap = 0; } rows.push(t + (gap || '')); }
    return `${rows.join('/')} ${this.turn ? 'b' : 'w'} - ${this.ep ? name(this.ep) : '-'} ${this.half} ${this.full}`;
  }
  realEp(s) { const us = this.turn, b = this.board; return !b[s] && b[s + (us ? 11 : -11)] === ((us ^ 1) << 3 | 1) && TAKE[us ^ 1][s].some(t => b[t] === (us << 3 | 1)) ? s : 0; }
  attacked(s, by) {
    const b = this.board, c = by << 3, pawns = TAKE[by ^ 1][s], kn = KNIGHT[s], k = KING[s];
    for (let i = 0; i < pawns.length; i++) if (b[pawns[i]] === (c | 1)) return true;
    for (let i = 0; i < kn.length; i++) if (b[kn[i]] === (c | 2)) return true;
    for (let i = 0; i < k.length; i++) if (b[k[i]] === (c | 6)) return true;
    for (let d = 0; d < 2; d++) {
      const l = d ? DIAG[s] : ORTHO[s], slider = c | (d ? 3 : 4);
      for (let i = 0; i < l.length; i++) { const r = l[i]; for (let j = 0; j < r.length; j++) { const p = b[r[j]]; if (p) { if (p === slider || p === (c | 5)) return true; break; } } }
    }
    return false;
  }
  pseudo(captures) {
    const out = [], b = this.board, us = this.turn, up = us ? -11 : 11;
    const pawn = (f, t, fl) => { if (left(t, us)) { out.push(mk(f, t, 0, fl)); return; } out.push(mk(f, t, 5, 0)); if (!captures) out.push(mk(f, t, 2, 0), mk(f, t, 4, 0), mk(f, t, 3, 0)); };
    for (let i = 0; i < 91; i++) {
      const s = CELLS[i], p = b[s]; if (!p || p >> 3 !== us) continue;
      const type = p & 7;
      if (type === 1) {
        for (const t of TAKE[us][s]) if (b[t]) { if (b[t] >> 3 !== us) pawn(s, t, 0); } else if (this.ep && t === this.ep) out.push(mk(s, t, 0, EP));
        if (left(s, us) && !b[s + up]) { if (!captures || !left(s + up, us)) pawn(s, s + up, 0); if (!captures && FIRST[us].has(s) && !b[s + 2 * up]) out.push(mk(s, s + 2 * up, 0, DOUBLE)); }
      } else if (type === 2 || type === 6) {
        const l = type === 2 ? KNIGHT[s] : KING[s];
        for (let j = 0; j < l.length; j++) { const t = l[j]; if (b[t] ? b[t] >> 3 !== us : !captures) out.push(mk(s, t, 0, 0)); }
      } else for (let d = type === 3 ? 1 : 0; d < (type === 4 ? 1 : 2); d++) {
        const l = d ? DIAG[s] : ORTHO[s];
        for (let j = 0; j < l.length; j++) { const r = l[j]; for (let k = 0; k < r.length; k++) { const t = r[k]; if (b[t]) { if (b[t] >> 3 !== us) out.push(mk(s, t, 0, 0)); break; } if (!captures) out.push(mk(s, t, 0, 0)); } }
      }
    }
    return out;
  }
  make(m) {
    const f = m & 127, t = m >> 7 & 127, pr = m >> 14 & 7, fl = m >> 17 & 3, us = this.turn, b = this.board, u = { m, cap: 0, castling: 0, ep: this.ep, half: this.half, h1: this.h1, h2: this.h2 };
    this.undoStack.push(u);
    this.h1 ^= ZE1[this.ep] ^ ZT1; this.h2 ^= ZE2[this.ep] ^ ZT2;
    const p = this.take(f);
    if (fl === EP) u.cap = this.take(us ? t + 11 : t - 11); else if (b[t]) u.cap = this.take(t);
    this.put(t, pr ? us << 3 | pr : p); if ((p & 7) === 6) this.kings[us] = t;
    this.half = (p & 7) === 1 || u.cap ? 0 : this.half + 1; if (us) this.full++;
    this.turn ^= 1; this.ep = fl === DOUBLE ? this.realEp(f + t >> 1) : 0;
    this.h1 ^= ZE1[this.ep]; this.h2 ^= ZE2[this.ep];
    if (this.attacked(this.kings[us], us ^ 1)) { this.unmake(); return false; }
    return true;
  }
  unmake() {
    const u = this.undoStack.pop(), m = u.m, b = this.board, f = m & 127, t = m >> 7 & 127; this.turn ^= 1; const us = this.turn;
    if (us) this.full--;
    b[f] = m >> 14 & 7 ? us << 3 | 1 : b[t]; b[t] = 0;
    if (u.cap) b[(m >> 17 & 3) === EP ? (us ? t + 11 : t - 11) : t] = u.cap;
    if ((b[f] & 7) === 6) this.kings[us] = f;
    this.ep = u.ep; this.half = u.half; this.h1 = u.h1; this.h2 = u.h2;
  }
  // Bare kings, one knight or bishop, or bishops that all stand on one color
  deadDraw() {
    let minor = 0, knights = 0; const shades = new Set();
    for (const s of CELLS) { const t = this.board[s] & 7; if (t === 1 || t === 4 || t === 5) return false; if (t === 2) { knights++; minor++; } if (t === 3) { minor++; shades.add(shade(s)); } }
    return minor < 2 || !knights && shades.size < 2;
  }
}
function fenProblem(fen) {
  const [rows, side] = fen.trim().split(/\s+/), l = rows.split('/');
  if (l.length !== 11 || l.some((t, i) => !/^[pnbrqk\d]+$/i.test(t) || t.match(/\d+|\D/g).reduce((n, w) => n + (+w || 1), 0) !== row(10 - i).length)) return 'That isn’t a full hexagon position.';
  if (side && !/^[wb]$/.test(side)) return 'The side to move must be w or b.';
  if ((rows.match(/K/g) || []).length !== 1 || (rows.match(/k/g) || []).length !== 1) return 'Each side needs exactly one king.';
  const pos = new Position(fen);
  if (CELLS.some(s => (pos.board[s] & 7) === 1 && !left(s, pos.board[s] >> 3))) return 'A pawn can’t stand at the end of its file.';
  if (pos.inCheck(pos.turn ^ 1)) return 'The side that just moved is in check.';
  return null;
}
const squares = u => u.match(/[a-l]\d+/g).map(square);
const Hex = { ...C, Position, START, VARIANT, CELLS, MID: square('f6'), KNIGHT, KING, ORTHO, DIAG, file, rank, long, height, left, dist, shade, name, square, squares, uci, fenProblem };
Object.assign(Hex, C.pgnFor(Hex));
if (typeof module !== 'undefined' && module.exports) module.exports = Hex; else root.Hex = Hex;
})(typeof self !== 'undefined' ? self : globalThis);
