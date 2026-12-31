// Chess rules: positions, legal moves, notation (FEN, SAN, PGN) and draws. No page code.
// Used by the page, by the engine's worker and by the tests (global `Chess`, or require()).
(function (root) {
'use strict';
// The board is 0x88: square = rank * 16 + file, and (square & 0x88) means off the board.
// Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king. Black adds 8. piece >> 3 is the color.
const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const LETTERS = '.PNBRQK..pnbrqk';
const CASTLE = 1, EP = 2, DOUBLE = 3;
const KNIGHT = [33, 31, 18, 14, -33, -31, -18, -14], KING = [1, -1, 16, -16, 17, 15, -17, -15];
const DIAG = [17, 15, -17, -15], ORTHO = [1, -1, 16, -16];
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// Castling rights lost when a piece leaves or lands on a square (white short 1, long 2, black short 4, long 8)
const RIGHTS = new Uint8Array(128).fill(15);
RIGHTS[4] = 12; RIGHTS[7] = 14; RIGHTS[0] = 13; RIGHTS[0x74] = 3; RIGHTS[0x77] = 11; RIGHTS[0x70] = 7;

// Zobrist keys, two 32-bit halves, from a fixed seed so a position always has the same key
let seed = 0x9E3779B9;
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
const keys = n => { const a = new Int32Array(n); for (let i = 0; i < n; i++) a[i] = rnd(); return a; };
const Z1 = keys(16 * 128), Z2 = keys(16 * 128), ZC1 = keys(16), ZC2 = keys(16), ZE1 = keys(128), ZE2 = keys(128), ZT1 = rnd(), ZT2 = rnd();

// A move is one number: from, to, the piece a pawn turns into, and a flag.
const mk = (f, t, promo, flag) => f | t << 7 | promo << 14 | flag << 17;
const from = m => m & 127, to = m => m >> 7 & 127, promo = m => m >> 14 & 7, flag = m => m >> 17 & 3;
const name = s => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
const square = n => n.charCodeAt(0) - 97 + (n.charCodeAt(1) - 49) * 16;
const uci = m => name(from(m)) + name(to(m)) + (promo(m) ? LETTERS[promo(m)].toLowerCase() : '');

class Position {
  constructor(fen) {
    this.stale = 0;   // what a stalemate is worth to the side that can't move, for the engine
    this.board = new Uint8Array(128);
    this.kings = [0, 0];
    this.load(fen || START);
  }
  load(fen) {
    const [rows, side, castle, ep, half, full] = fen.trim().split(/\s+/);
    this.board.fill(0); this.h1 = 0; this.h2 = 0; this.undoStack = [];
    rows.split('/').forEach((row, i) => {
      let f = 0;
      for (const c of row) {
        if (c >= '1' && c <= '8') { f += +c; continue; }
        const s = (7 - i) * 16 + f++, p = LETTERS.indexOf(c);
        this.board[s] = p; this.h1 ^= Z1[p << 7 | s]; this.h2 ^= Z2[p << 7 | s];
        if ((p & 7) === K) this.kings[p >> 3] = s;
      }
    });
    this.turn = side === 'b' ? 1 : 0;
    this.castling = 0;
    const home = (c, bit, k, r, kp, rp) => { if ((castle || '').includes(c) && this.board[k] === kp && this.board[r] === rp) this.castling |= bit; };
    home('K', 1, 4, 7, 6, 4); home('Q', 2, 4, 0, 6, 4); home('k', 4, 0x74, 0x77, 14, 12); home('q', 8, 0x74, 0x70, 14, 12);
    this.ep = /^[a-h][36]$/.test(ep || '') ? this.realEp(square(ep)) : 0;
    this.half = +half || 0; this.full = +full || 1;
    this.h1 ^= ZC1[this.castling] ^ ZE1[this.ep] ^ (this.turn ? ZT1 : 0);
    this.h2 ^= ZC2[this.castling] ^ ZE2[this.ep] ^ (this.turn ? ZT2 : 0);
    return this;
  }
  // The en passant square counts only when an enemy pawn stands ready to take (0 = none), so repeated positions match.
  realEp(s) {
    const them = this.turn, back = them ? 16 : -16, pawn = them << 3 | P, b = this.board;
    return b[s] === 0 && b[s + back] === ((them ^ 1) << 3 | P) && ((!(s + back + 1 & 0x88) && b[s + back + 1] === pawn) || (!(s + back - 1 & 0x88) && b[s + back - 1] === pawn)) ? s : 0;
  }
  fen() {
    const rows = [];
    for (let r = 7; r >= 0; r--) {
      let row = '', gap = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.board[r * 16 + f];
        if (!p) { gap++; continue; }
        if (gap) row += gap; gap = 0; row += LETTERS[p];
      }
      rows.push(row + (gap || ''));
    }
    const c = ['K', 'Q', 'k', 'q'].filter((_, i) => this.castling & 1 << i).join('') || '-';
    return `${rows.join('/')} ${this.turn ? 'b' : 'w'} ${c} ${this.ep ? name(this.ep) : '-'} ${this.half} ${this.full}`;
  }
  attacked(s, by) {
    const b = this.board, c = by << 3, d = by ? 16 : -16;
    if (!(s + d + 1 & 0x88) && b[s + d + 1] === (c | P)) return true;
    if (!(s + d - 1 & 0x88) && b[s + d - 1] === (c | P)) return true;
    for (let i = 0; i < 8; i++) { const t = s + KNIGHT[i]; if (!(t & 0x88) && b[t] === (c | N)) return true; }
    for (let i = 0; i < 8; i++) { const t = s + KING[i]; if (!(t & 0x88) && b[t] === (c | K)) return true; }
    for (let i = 0; i < 4; i++) {
      let t = s + DIAG[i]; while (!(t & 0x88) && !b[t]) t += DIAG[i];
      if (!(t & 0x88) && (b[t] === (c | B) || b[t] === (c | Q))) return true;
      t = s + ORTHO[i]; while (!(t & 0x88) && !b[t]) t += ORTHO[i];
      if (!(t & 0x88) && (b[t] === (c | R) || b[t] === (c | Q))) return true;
    }
    return false;
  }
  inCheck(side = this.turn) { return this.attacked(this.kings[side], side ^ 1); }
  // Moves that ignore a king left in check. captures: only captures and queen promotions.
  pseudo(captures) {
    const out = [], b = this.board, us = this.turn, c = us << 3, up = us ? -16 : 16, last = us ? 0 : 7, first = us ? 6 : 1;
    const pawn = (f, t, fl) => {
      if (t >> 4 !== last) { out.push(mk(f, t, 0, fl)); return; }
      out.push(mk(f, t, Q, 0)); if (!captures) out.push(mk(f, t, N, 0), mk(f, t, R, 0), mk(f, t, B, 0));
    };
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = b[s]; if (!p || p >> 3 !== us) continue;
      const type = p & 7;
      if (type === P) {
        for (let d = -1; d <= 1; d += 2) {
          const t = s + up + d; if (t & 0x88) continue;
          if (b[t] ? b[t] >> 3 !== us : false) pawn(s, t, 0); else if (this.ep && t === this.ep) out.push(mk(s, t, 0, EP));
        }
        if (!b[s + up]) {
          if (!captures || s + up >> 4 === last) pawn(s, s + up, 0);
          if (!captures && s >> 4 === first && !b[s + 2 * up]) out.push(mk(s, s + 2 * up, 0, DOUBLE));
        }
      } else if (type === N || type === K) {
        const ds = type === N ? KNIGHT : KING;
        for (let i = 0; i < 8; i++) { const t = s + ds[i]; if (!(t & 0x88) && (b[t] ? b[t] >> 3 !== us : !captures)) out.push(mk(s, t, 0, 0)); }
      } else {
        for (let k = type === R ? 1 : 0; k < (type === B ? 1 : 2); k++) for (let i = 0; i < 4; i++) {
          const d = (k ? ORTHO : DIAG)[i];
          for (let t = s + d; !(t & 0x88); t += d) {
            if (b[t]) { if (b[t] >> 3 !== us) out.push(mk(s, t, 0, 0)); break; }
            if (!captures) out.push(mk(s, t, 0, 0));
          }
        }
      }
    }
    if (!captures && this.castling >> 2 * us & 3) {
      const k = us ? 0x74 : 4, them = us ^ 1;
      if (this.castling >> 2 * us & 1 && !b[k + 1] && !b[k + 2] && !this.attacked(k, them) && !this.attacked(k + 1, them)) out.push(mk(k, k + 2, 0, CASTLE));
      if (this.castling >> 2 * us & 2 && !b[k - 1] && !b[k - 2] && !b[k - 3] && !this.attacked(k, them) && !this.attacked(k - 1, them)) out.push(mk(k, k - 2, 0, CASTLE));
    }
    return out;
  }
  put(s, p) { this.board[s] = p; const i = p << 7 | s; this.h1 ^= Z1[i]; this.h2 ^= Z2[i]; }
  take(s) { const p = this.board[s], i = p << 7 | s; this.board[s] = 0; this.h1 ^= Z1[i]; this.h2 ^= Z2[i]; return p; }
  // Plays a pseudo-legal move. False (and taken back) when it leaves the own king in check.
  make(m) {
    const f = m & 127, t = m >> 7 & 127, pr = m >> 14 & 7, fl = m >> 17 & 3, us = this.turn, b = this.board;
    const u = { m, cap: 0, castling: this.castling, ep: this.ep, half: this.half, h1: this.h1, h2: this.h2 };
    this.undoStack.push(u);
    this.h1 ^= ZC1[this.castling] ^ ZE1[this.ep] ^ ZT1; this.h2 ^= ZC2[this.castling] ^ ZE2[this.ep] ^ ZT2;
    const p = this.take(f);
    if (fl === EP) u.cap = this.take(us ? t + 16 : t - 16); else if (b[t]) u.cap = this.take(t);
    this.put(t, pr ? us << 3 | pr : p);
    if ((p & 7) === K) {
      this.kings[us] = t;
      if (fl === CASTLE) { const short = t > f; this.put(short ? t - 1 : t + 1, this.take(short ? t + 1 : t - 2)); }
    }
    this.castling &= RIGHTS[f] & RIGHTS[t];
    this.half = (p & 7) === P || u.cap ? 0 : this.half + 1;
    if (us) this.full++;
    this.turn ^= 1;
    this.ep = fl === DOUBLE ? this.realEp(f + t >> 1) : 0;
    this.h1 ^= ZC1[this.castling] ^ ZE1[this.ep]; this.h2 ^= ZC2[this.castling] ^ ZE2[this.ep];
    if (this.attacked(this.kings[us], us ^ 1)) { this.unmake(); return false; }
    return true;
  }
  unmake() {
    const u = this.undoStack.pop(), m = u.m;
    this.turn ^= 1;
    const us = this.turn, b = this.board, f = m & 127, t = m >> 7 & 127, fl = m >> 17 & 3;
    if (us) this.full--;
    b[f] = m >> 14 & 7 ? us << 3 | P : b[t]; b[t] = 0;
    if (u.cap) b[fl === EP ? (us ? t + 16 : t - 16) : t] = u.cap;
    if ((b[f] & 7) === K) {
      this.kings[us] = f;
      if (fl === CASTLE) { const short = t > f; b[short ? t + 1 : t - 2] = b[short ? t - 1 : t + 1]; b[short ? t - 1 : t + 1] = 0; }
    }
    this.castling = u.castling; this.ep = u.ep; this.half = u.half; this.h1 = u.h1; this.h2 = u.h2;
  }
  // "Pass": the search uses it to see whether a position is good enough to skip a turn.
  makeNull() {
    this.undoStack.push({ m: 0, cap: 0, castling: this.castling, ep: this.ep, half: this.half, h1: this.h1, h2: this.h2 });
    this.h1 ^= ZE1[this.ep] ^ ZE1[0] ^ ZT1; this.h2 ^= ZE2[this.ep] ^ ZE2[0] ^ ZT2;
    this.ep = 0; this.half++; this.turn ^= 1;
  }
  unmakeNull() { const u = this.undoStack.pop(); this.turn ^= 1; this.ep = u.ep; this.half = u.half; this.h1 = u.h1; this.h2 = u.h2; }
  moves() { return this.pseudo().filter(m => { if (!this.make(m)) return false; this.unmake(); return true; }); }
  // hex.js builds on this class and has its own names for the cells
  uci(m) { return uci(m); }
  name(s) { return name(s); }
  find(text) { return this.moves().find(m => this.uci(m) === text); }
  // How often this position has been on the board since the last capture or pawn move, this time included
  repeats() {
    let n = 1; const st = this.undoStack;
    for (let i = st.length - 2, k = 2; i >= 0 && k <= this.half; i -= 2, k += 2) if (st[i].h1 === this.h1 && st[i].h2 === this.h2) n++;
    return n;
  }
  // Neither side can ever give mate: bare kings, one knight or bishop, or bishops that all stand on one color
  deadDraw() {
    let minor = 0, shades = 0, knights = 0;
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const t = this.board[s] & 7;
      if (t === P || t === R || t === Q) return false;
      if (t === N) { knights++; minor++; }
      if (t === B) { minor++; shades |= (s >> 4) + s & 1 ? 1 : 2; }
    }
    return minor < 2 || (!knights && shades !== 3);
  }
  // null while the game goes on, otherwise { winner: 0, 1 or null, why }
  result() {
    if (!this.moves().length) return this.inCheck() ? { winner: this.turn ^ 1, why: 'checkmate' } : { winner: null, why: 'stalemate' };
    if (this.deadDraw()) return { winner: null, why: 'material' };
    if (this.repeats() >= 3) return { winner: null, why: 'repetition' };
    if (this.half >= 100) return { winner: null, why: 'fifty' };
    return null;
  }
  san(m) {
    const f = from(m), t = to(m), p = this.board[f] & 7;
    let s;
    if (flag(m) === CASTLE) s = t > f ? 'O-O' : 'O-O-O';
    else {
      const cap = this.board[t] || flag(m) === EP;
      if (p === P) s = (cap ? this.name(f)[0] + 'x' : '') + this.name(t) + (promo(m) ? '=' + LETTERS[promo(m)] : '');
      else {
        const twins = this.moves().filter(x => to(x) === t && from(x) !== f && (this.board[from(x)] & 7) === p).map(from);
        let who = '';
        if (twins.length) { const me = this.name(f), l = twins.map(x => this.name(x)); who = !l.some(x => x[0] === me[0]) ? me[0] : !l.some(x => x.slice(1) === me.slice(1)) ? me.slice(1) : me; }
        s = LETTERS[p] + who + (cap ? 'x' : '') + this.name(t);
      }
    }
    this.make(m);
    if (this.inCheck()) s += this.moves().length ? '+' : '#';
    this.unmake();
    return s;
  }
  // Reads a move written by a person or another program: e4, Nf3, exd8=Q+, 0-0, e2e4
  parse(text) {
    const clean = s => s.replace(/^0-?0(-?0)?/, (_, l) => l ? 'OOO' : 'OO').replace(/[+#x=!?.\-:]/g, '');
    const w = clean(text), list = this.moves();
    return list.find(m => clean(this.san(m)) === w) ?? list.find(m => this.uci(m) === text.toLowerCase().replace('-', ''))
      // a file or rank too many, as some programs write (Ngf3 when Nf3 is enough)
      ?? (() => { const x = /^([NBRQK])([a-l]?\d*)([a-l]\d+)$/.exec(w); if (!x) return undefined;
        const c = list.filter(m => LETTERS[this.board[from(m)] & 7] === x[1] && this.name(to(m)) === x[3] && [...x[2]].every(q => this.name(from(m)).includes(q))); return c.length === 1 ? c[0] : undefined; })();
  }
}

// Says what is wrong with a FEN in plain words, or null when it can be played
function fenProblem(fen) {
  const parts = fen.trim().split(/\s+/), rows = (parts[0] || '').split('/');
  if (rows.length !== 8 || rows.some(r => !/^[pnbrqkPNBRQK1-8]+$/.test(r) || [...r].reduce((n, c) => n + (+c || 1), 0) !== 8)) return 'That isn’t a full 8 by 8 position.';
  if (parts[1] && !/^[wb]$/.test(parts[1])) return 'The side to move must be w or b.';
  if ((parts[0].match(/K/g) || []).length !== 1 || (parts[0].match(/k/g) || []).length !== 1) return 'Each side needs exactly one king.';
  if (/[pP]/.test(rows[0] + rows[7])) return 'A pawn can’t stand on the first or last row.';
  const pos = new Position(fen);
  if (pos.inCheck(pos.turn ^ 1)) return 'The side that just moved is in check.';
  return null;
}

// Reading and writing games, for these rules (R) or the hexagon's
const pgnFor = R => {
function toPgn({ start, moves, tags, result }) {
  const pos = new R.Position(start), out = [];
  if (R.VARIANT) tags = { ...tags, Variant: R.VARIANT };
  if (start && start !== R.START) tags = { ...tags, SetUp: '1', FEN: start };
  moves.forEach((u, i) => {
    const m = pos.find(u);
    if (!pos.turn) out.push(pos.full + '.'); else if (!i) out.push(pos.full + '...');
    out.push(pos.san(m)); pos.make(m);
  });
  out.push(result || '*');
  let line = '', body = '';
  for (const w of out) { if (line && line.length + w.length > 78) { body += line + '\n'; line = ''; } line += (line ? ' ' : '') + w; }
  return Object.entries({ ...tags, Result: result || '*' }).map(([k, v]) => `[${k} "${String(v).replace(/["\\]/g, '\\$&')}"]`).join('\n') + '\n\n' + body + line + '\n';
}

// { start, moves (as uci), tags, result }. Throws an Error whose message can be shown.
function fromPgn(text) {
  const tags = {};
  text = text.replace(/^\uFEFF/, '').replace(/^\s*\[(\w+)\s+"((?:\\.|[^"\\])*)"\]\s*$/gm, (_, k, v) => { if (!(k in tags)) tags[k] = v.replace(/\\(.)/g, '$1'); return ''; });
  text = text.replace(/\{[^}]*\}/g, ' ').replace(/;.*$/gm, ' ').replace(/\$\d+/g, ' ');
  while (/\([^()]*\)/.test(text)) text = text.replace(/\([^()]*\)/g, ' ');
  if (tags.FEN) { const bad = R.fenProblem(tags.FEN); if (bad) throw new Error(bad); }
  const start = tags.FEN || R.START, pos = new R.Position(start), moves = [];
  let result = null;
  for (let w of text.split(/\s+/)) {
    if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(w)) { result = w; break; }
    w = w.replace(/^\d+\.+/, ''); if (!w || /^(\d+|\.+|[!?]+|e\.p\.)$/.test(w)) continue;
    const m = pos.parse(w);
    if (m === undefined) throw new Error(`Can’t read “${w.slice(0, 20)}” at move ${pos.full}.`);
    moves.push(R.uci(m)); pos.make(m);
  }
  if (!moves.length && !tags.FEN) throw new Error('There are no chess moves in that text.');
  return { start, moves, tags, result };
}
return { toPgn, fromPgn };
};

const squares = u => u.match(/[a-l]\d+/g).map(square);   // the two squares of a move like e2e4
const Chess = { Position, START, LETTERS, mk, from, to, promo, flag, uci, name, square, squares, fenProblem, pgnFor, CASTLE, EP, DOUBLE, KEYS: { ZE1, ZE2, ZT1, ZT2 } };
Object.assign(Chess, pgnFor(Chess));
if (typeof module !== 'undefined' && module.exports) module.exports = Chess; else root.Chess = Chess;
})(typeof self !== 'undefined' ? self : globalThis);
