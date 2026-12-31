// The computer player: evaluation and search. No page code (global `Engine`, or require()).
// It is written for this app and runs in worker.js, so the page never waits for it.
(function (root) {
'use strict';
const C = root.Chess || require('./rules.js');
const MATE = 30000, INF = 32000;

// Piece values and square tables for the middlegame and the endgame: the public PeSTO tables by Ronald Friederich
// (chessprogramming.org). Written as you see the board, a8 first, from White's side.
const VAL_MG = [0, 82, 337, 365, 477, 1025, 0], VAL_EG = [0, 94, 281, 297, 512, 936, 0], PHASE = [0, 0, 1, 1, 2, 4, 0];
const T_MG = [[], [0,0,0,0,0,0,0,0, 98,134,61,95,68,126,34,-11, -6,7,26,31,65,56,25,-20, -14,13,6,21,23,12,17,-23, -27,-2,-5,12,17,6,10,-25, -26,-4,-4,-10,3,3,33,-12, -35,-1,-20,-23,-15,24,38,-22, 0,0,0,0,0,0,0,0],
[-167,-89,-34,-49,61,-97,-15,-107, -73,-41,72,36,23,62,7,-17, -47,60,37,65,84,129,73,44, -9,17,19,53,37,69,18,22, -13,4,16,13,28,19,21,-8, -23,-9,12,10,19,17,25,-16, -29,-53,-12,-3,-1,18,-14,-19, -105,-21,-58,-33,-17,-28,-19,-23],
[-29,4,-82,-37,-25,-42,7,-8, -26,16,-18,-13,30,59,18,-47, -16,37,43,40,35,50,37,-2, -4,5,19,50,37,37,7,-2, -6,13,13,26,34,12,10,4, 0,15,15,15,14,27,18,10, 4,15,16,0,7,21,33,1, -33,-3,-14,-21,-13,-12,-39,-21],
[32,42,32,51,63,9,31,43, 27,32,58,62,80,67,26,44, -5,19,26,36,17,45,61,16, -24,-11,7,26,24,35,-8,-20, -36,-26,-12,-1,9,-7,6,-23, -45,-25,-16,-17,3,0,-5,-33, -44,-16,-20,-9,-1,11,-6,-71, -19,-13,1,17,16,7,-37,-26],
[-28,0,29,12,59,44,43,45, -24,-39,-5,1,-16,57,28,54, -13,-17,7,8,29,56,47,57, -27,-27,-16,-16,-1,17,-2,1, -9,-26,-9,-10,-2,-4,3,-3, -14,2,-11,-2,-5,2,14,5, -35,-8,11,2,8,15,-3,1, -1,-18,-9,10,-15,-25,-31,-50],
[-65,23,16,-15,-56,-34,2,13, 29,-1,-20,-7,-8,-4,-38,-29, -9,24,2,-16,-20,6,22,-22, -17,-20,-12,-27,-30,-25,-14,-36, -49,-1,-27,-39,-46,-44,-33,-51, -14,-14,-22,-46,-44,-30,-15,-27, 1,7,-8,-64,-43,-16,9,8, -15,36,12,-54,8,-28,24,14]];
const T_EG = [[], [0,0,0,0,0,0,0,0, 178,173,158,134,147,132,165,187, 94,100,85,67,56,53,82,84, 32,24,13,5,-2,4,17,17, 13,9,-3,-7,-7,-8,3,-1, 4,7,-6,1,0,-5,-1,-8, 13,8,8,10,13,0,2,-7, 0,0,0,0,0,0,0,0],
[-58,-38,-13,-28,-31,-27,-63,-99, -25,-8,-25,-2,-9,-25,-24,-52, -24,-20,10,9,-1,-9,-19,-41, -17,3,22,22,22,11,8,-18, -18,-6,16,25,16,17,4,-18, -23,-3,-1,15,10,-3,-20,-22, -42,-20,-10,-5,-2,-20,-23,-44, -29,-51,-23,-15,-22,-18,-50,-64],
[-14,-21,-11,-8,-7,-9,-17,-24, -8,-4,7,-12,-3,-13,-4,-14, 2,-8,0,-1,-2,6,0,4, -3,9,12,9,14,10,3,2, -6,3,13,19,7,10,-3,-9, -12,-3,8,10,13,3,-7,-15, -14,-18,-7,-1,4,-9,-15,-27, -23,-9,-23,-5,-9,-16,-5,-17],
[13,10,18,15,12,12,8,5, 11,13,13,11,-3,3,8,3, 7,7,7,5,4,-3,-5,-3, 4,3,13,1,2,1,-1,2, 3,5,8,4,-5,-6,-8,-11, -4,0,-5,-1,-7,-12,-8,-16, -6,-6,0,2,-9,-9,-11,-3, -9,2,3,-1,-5,-13,4,-20],
[-9,22,22,27,27,19,10,20, -17,20,32,41,58,25,30,0, -20,6,9,49,47,35,19,9, 3,22,24,45,57,40,57,36, -18,28,19,47,31,34,39,23, -16,-27,15,6,9,17,10,5, -22,-23,-30,-16,-16,-23,-36,-32, -33,-28,-22,-43,-5,-32,-20,-41],
[-74,-35,-18,-18,-11,15,4,-17, -12,17,14,17,17,38,23,11, 10,17,23,15,20,45,44,13, -8,22,24,27,26,33,26,3, -18,-4,21,24,27,23,9,-11, -19,-3,11,21,23,16,7,-9, -27,-11,4,13,14,4,-5,-17, -53,-34,-21,-11,-28,-14,-24,-43]];
// [piece << 7 | square], signed: White adds, Black takes away
const MG = new Int16Array(2048), EG = new Int16Array(2048);
for (let t = 1; t <= 6; t++) for (let s = 0; s < 128; s++) if (!(s & 0x88)) {
  const r = s >> 4, f = s & 7;
  MG[t << 7 | s] = VAL_MG[t] + T_MG[t][(7 - r) * 8 + f]; EG[t << 7 | s] = VAL_EG[t] + T_EG[t][(7 - r) * 8 + f];
  MG[(t | 8) << 7 | s] = -VAL_MG[t] - T_MG[t][r * 8 + f]; EG[(t | 8) << 7 | s] = -VAL_EG[t] - T_EG[t][r * 8 + f];
}
const PASSED = [0, 5, 10, 22, 45, 80, 130, 0];   // endgame bonus by rows walked
const pawns = [new Uint8Array(10), new Uint8Array(10)], low = [new Uint8Array(10), new Uint8Array(10)], high = [new Uint8Array(10), new Uint8Array(10)];
const DIAG = [17, 15, -17, -15], ORTHO = [1, -1, 16, -16];

// Hundredths of a pawn, from the side to move
const evaluate = pos => pos.hex ? hexEval(pos) : squareEval(pos);
function squareEval(pos) {
  const b = pos.board;
  let mg = 0, eg = 0, phase = 0, wb = 0, bb = 0;
  for (let c = 0; c < 2; c++) { pawns[c].fill(0); low[c].fill(9); high[c].fill(0); }
  for (let s = 0; s < 120; s++) {
    if (s & 0x88) { s += 7; continue; }
    const p = b[s]; if (!p) continue;
    const t = p & 7, c = p >> 3, sign = c ? -1 : 1;
    mg += MG[p << 7 | s]; eg += EG[p << 7 | s]; phase += PHASE[t];
    if (t === 1) { const f = (s & 7) + 1, r = s >> 4; pawns[c][f]++; if (r < low[c][f]) low[c][f] = r; if (r > high[c][f]) high[c][f] = r; }
    else if (t === 3) c ? bb++ : wb++;
    if (t === 3 || t === 4) {   // open lines for bishops and rooks
      const ds = t === 3 ? DIAG : ORTHO; let n = 0;
      for (let i = 0; i < 4; i++) for (let q = s + ds[i]; !(q & 0x88); q += ds[i]) { n++; if (b[q]) break; }
      mg += sign * (n - 6) * (t === 3 ? 4 : 2); eg += sign * (n - 6) * 4;
    }
  }
  if (wb > 1) { mg += 25; eg += 45; } if (bb > 1) { mg -= 25; eg -= 45; }
  for (let c = 0; c < 2; c++) {
    const sign = c ? -1 : 1, us = pawns[c], e = c ^ 1;
    for (let f = 1; f < 9; f++) {
      if (!us[f]) continue;
      if (us[f] > 1) { mg -= sign * 10 * (us[f] - 1); eg -= sign * 22 * (us[f] - 1); }
      if (!us[f - 1] && !us[f + 1]) { mg -= sign * 12; eg -= sign * 14; }
      const r = c ? low[1][f] : high[0][f];   // the front pawn: passed when no enemy pawn can stop or take it
      if (c ? low[0][f] >= r && low[0][f - 1] >= r && low[0][f + 1] >= r || !pawns[0][f - 1] && !pawns[0][f] && !pawns[0][f + 1]
        : high[1][f] <= r && high[1][f - 1] <= r && high[1][f + 1] <= r) { const w = PASSED[c ? 7 - r : r]; mg += sign * (w >> 2); eg += sign * w; }
    }
    // pawns in front of the king, while there are pieces to attack it
    const k = pos.kings[c], up = c ? -16 : 16, own = c << 3 | 1; let shield = 0;
    for (let d = -1; d <= 1; d++) { const a = k + up + d; if (a & 0x88) continue; if (b[a] === own) shield += 2; else if (!(a + up & 0x88) && b[a + up] === own) shield++; else if (!us[(a & 7) + 1]) shield -= 2; }
    mg += sign * shield * 6;
  }
  if (phase > 24) phase = 24;
  let v = (mg * phase + eg * (24 - phase)) / 24 | 0;
  // With a won endgame and no pawns: push the lone king to the edge and bring the own king near
  if (phase < 10 && (v > 350 || v < -350)) {
    const win = v > 0 ? 0 : 1, a = pos.kings[win], l = pos.kings[win ^ 1];
    if (!pawns[win ^ 1].some(Boolean)) {
      const edge = Math.max(3 - (l & 7), (l & 7) - 4) + Math.max(3 - (l >> 4), (l >> 4) - 4), near = 14 - Math.abs((a & 7) - (l & 7)) - Math.abs((a >> 4) - (l >> 4));
      v += (win ? -1 : 1) * (edge * 12 + near * 5);
    }
  }
  v = v * (100 - Math.min(pos.half, 100) / 2) / 100 | 0;   // no progress is worth less, so it doesn't shuffle
  return (pos.turn ? -v : v) + 8;
}

/* The hexagon (hex.js). A bishop there sees only a third of the cells and a knight has twelve moves, so the knight is worth
   more. All pawns start six steps from the end. LEFT: bonus by the steps a pawn still has to go. */
const H = root.Hex || (typeof require === 'function' ? require('./hex.js') : null);
const H_MG = [0, 85, 370, 310, 500, 1040, 0], H_EG = [0, 105, 340, 310, 540, 1000, 0], LEFT = [0, 130, 85, 50, 26, 11, 2, 0, 0, 0, 0], HP = new Int16Array(2048), HE = new Int16Array(2048);
for (const s of H.CELLS) for (let c = 0; c < 2; c++) for (let t = 1; t <= 6; t++) {
  const d = H.dist(s, H.MID), left = H.left(s, c), back = left > 6 ? 0 : 7 - left, sign = c ? -1 : 1, i = (c << 3 | t) << 7 | s;
  HP[i] = sign * (H_MG[t] + [0, 14 - 4 * Math.abs(H.file(s) - 5) + (LEFT[left] >> 2), 24 - 11 * d, 8 - 4 * d, 0, 6 - 3 * d, 10 * d - 14 * back][t]);
  HE[i] = sign * (H_EG[t] + [0, LEFT[left], 16 - 9 * d, 6 - 3 * d, 0, 12 - 6 * d, 30 - 13 * d][t]);
}
const hp = [new Uint8Array(16), new Uint8Array(16)];
function hexEval(pos) {
  const b = pos.board, cells = H.CELLS, n = [0, 0]; let mg = 0, eg = 0, phase = 0;
  for (let i = 0; i < 91; i++) {
    const s = cells[i], p = b[s]; if (!p) continue;
    const t = p & 7, c = p >> 3, sign = c ? -1 : 1;
    mg += HP[p << 7 | s]; eg += HE[p << 7 | s]; phase += PHASE[t];
    if (t === 1) hp[c][n[c]++] = s;
    else if (t === 3 || t === 4) {
      const rays = t === 3 ? H.DIAG[s] : H.ORTHO[s]; let k = 0;
      for (let j = 0; j < rays.length; j++) { const r = rays[j]; for (let q = 0; q < r.length; q++) { k++; if (b[r[q]]) break; } }
      mg += sign * (k - 7) * 3; eg += sign * (k - 7) * 4;
    } else if (t === 6) {   // friends next to the king
      const r = H.KING[s]; let k = 0; for (let j = 0; j < r.length; j++) if (b[r[j]] && b[r[j]] >> 3 === c) k++; mg += sign * Math.min(k, 5) * 7;
    }
  }
  for (let c = 0; c < 2; c++) for (let i = 0; i < n[c]; i++) {   // passed: no enemy pawn ahead on its file or beside it
    const s = hp[c][i], f = H.file(s), h = H.height(s), e = c ^ 1; let free = true;
    for (let j = 0; j < n[e] && free; j++) { const q = hp[e][j]; if (Math.abs(H.file(q) - f) < 2 && (c ? H.height(q) < h : H.height(q) > h)) free = false; }
    if (free) { const w = 12 + LEFT[H.left(s, c)] * 3 / 4 | 0; mg += (c ? -1 : 1) * (w >> 2); eg += (c ? -1 : 1) * w; }
  }
  if (phase > 26) phase = 26;
  let v = (mg * phase + eg * (26 - phase)) / 26 | 0;
  if (phase < 10 && (v > 350 || v < -350)) { const w = v > 0 ? 0 : 1; if (!n[w ^ 1]) v += (w ? -1 : 1) * (H.dist(pos.kings[w ^ 1], H.MID) * 14 + (10 - H.dist(pos.kings[0], pos.kings[1])) * 7); }
  v = v * (100 - Math.min(pos.half, 100) / 2) / 100 | 0;
  return (pos.turn ? -v : v) + 8;
}

const TT = 1 << 19, ttKey = new Int32Array(TT), ttMove = new Int32Array(TT), ttInfo = new Int32Array(TT);   // info: score << 16 | depth << 2 | bound
const history = new Int32Array(16 * 128), killers = new Int32Array(256);
let nodes = 0, stopAt = 0, stopped = false, rootDepth = 0;
const now = () => performance.now();
const toTT = (v, ply) => v > MATE - 500 ? v + ply : v < -MATE + 500 ? v - ply : v;
const fromTT = (v, ply) => v > MATE - 500 ? v - ply : v < -MATE + 500 ? v + ply : v;

function order(pos, list, best, ply) {
  const b = pos.board, n = list.length, sc = new Array(n);
  for (let i = 0; i < n; i++) {
    const m = list[i], victim = b[m >> 7 & 127] & 7 || (C.flag(m) === C.EP ? 1 : 0), p = b[m & 127];
    sc[i] = m === best ? 1e9 : victim ? 1e8 + victim * 100 - (p & 7) : m >> 14 & 7 ? (m >> 14 & 7) === 5 ? 9e7 : -1
      : m === killers[ply * 2] ? 8e7 : m === killers[ply * 2 + 1] ? 7e7 : history[p << 7 | m >> 7 & 127];
  }
  return sc;
}
// The next best move, sorted only as far as needed
function pick(list, sc, i) {
  let k = i; for (let j = i + 1; j < list.length; j++) if (sc[j] > sc[k]) k = j;
  if (k !== i) { const m = list[i], s = sc[i]; list[i] = list[k]; sc[i] = sc[k]; list[k] = m; sc[k] = s; }
  return list[i];
}
// Follows captures (and every way out of check) until the position is quiet
function quiet(pos, alpha, beta, ply, qply) {
  if (!(++nodes & 1023) && now() > stopAt) stopped = true;
  if (stopped) return 0;
  const check = qply < 4 && pos.inCheck();
  let best = -INF, stand = 0;
  if (ply > 100) return evaluate(pos);
  if (!check) { stand = best = evaluate(pos); if (best >= beta) return best; if (best > alpha) alpha = best; }
  const list = pos.pseudo(!check), sc = order(pos, list, 0, ply); let legal = 0;
  for (let i = 0; i < list.length; i++) {
    const m = pick(list, sc, i);
    if (!check && !(m >> 14 & 7) && stand + VAL_EG[pos.board[m >> 7 & 127] & 7] + 200 < alpha) continue;
    if (!pos.make(m)) continue;
    legal++;
    const v = -quiet(pos, -beta, -alpha, ply + 1, qply + 1);
    pos.unmake();
    if (stopped) return 0;
    if (v > best) { best = v; if (v > alpha) { alpha = v; if (v >= beta) break; } }
  }
  return check && !legal ? -MATE + ply : best;
}
function repeated(pos) {
  const st = pos.undoStack;
  for (let i = st.length - 2, k = 2; i >= 0 && k <= pos.half; i -= 2, k += 2) if (st[i].h1 === pos.h1 && st[i].h2 === pos.h2) return true;
  return false;
}
function search(pos, depth, alpha, beta, ply, nullOk) {
  if (ply && (repeated(pos) || pos.half >= 100 || (pos.half === 0 && pos.deadDraw()))) return 0;
  const check = pos.inCheck(); if (check && ply < rootDepth * 2) depth++;
  if (depth <= 0) return quiet(pos, alpha, beta, ply, 0);
  if (!(++nodes & 1023) && now() > stopAt) stopped = true;
  if (stopped) return 0;
  if (ply > 100) return evaluate(pos);
  if (-MATE + ply > alpha) { alpha = -MATE + ply; if (alpha >= beta) return alpha; }
  const pv = beta - alpha > 1, slot = pos.h1 & TT - 1; let best = 0;
  if (ttKey[slot] === pos.h2 && ttInfo[slot]) {
    const info = ttInfo[slot], v = fromTT(info >> 16, ply), bound = info & 3; best = ttMove[slot];
    if (!pv && (info >> 2 & 0x3fff) >= depth && (bound === 1 || bound === 2 && v >= beta || bound === 3 && v <= alpha)) return v;
  }
  const still = !pv && !check ? evaluate(pos) : 0;
  if (!pv && !check && Math.abs(beta) < MATE - 500) {
    if (depth <= 4 && still - 90 * depth >= beta) return still;
    if (nullOk && depth >= 3 && still >= beta && hasPieces(pos)) {
      pos.makeNull(); const v = -search(pos, depth - 3 - (depth >> 2), -beta, -beta + 1, ply + 1, false); pos.unmakeNull();
      if (stopped) return 0; if (v >= beta) return v > MATE - 500 ? beta : v;
    }
  }
  const list = pos.pseudo(), sc = order(pos, list, best, ply), a0 = alpha, tried = [];
  let top = -INF, legal = 0;
  for (let i = 0; i < list.length; i++) {
    const m = pick(list, sc, i), calm = !pos.board[m >> 7 & 127] && !(m >> 14 & 7) && C.flag(m) !== C.EP, id = pos.board[m & 127] << 7 | m >> 7 & 127;
    if (!pos.make(m)) continue;
    legal++;
    const gives = pos.inCheck();
    if (calm && !pv && !check && !gives && top > -MATE + 500 && (depth <= 3 && legal > 4 + depth * depth * 4 || depth <= 3 && still + 110 * depth + 60 <= alpha)) { pos.unmake(); continue; }
    let v;
    if (legal === 1) v = -search(pos, depth - 1, -beta, -alpha, ply + 1, true);
    else {
      let r = 0;
      if (calm && depth >= 3 && legal > 3 && !check && !gives) { r = 1 + (Math.log(depth) * Math.log(legal) / 2.2 | 0); if (pv) r--; if (sc[i] >= 7e7) r--; r = Math.max(0, Math.min(r, depth - 2)); }
      v = -search(pos, depth - 1 - r, -alpha - 1, -alpha, ply + 1, true);
      if (v > alpha && r) v = -search(pos, depth - 1, -alpha - 1, -alpha, ply + 1, true);
      if (v > alpha && v < beta) v = -search(pos, depth - 1, -beta, -alpha, ply + 1, true);
    }
    pos.unmake();
    if (stopped) return 0;
    if (v > top) { top = v; if (v > alpha) { best = m; alpha = v; } }
    if (alpha >= beta) {
      if (calm) {
        if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
        const w = Math.min(depth * depth, 400); history[id] += w - (history[id] * w >> 14);
        for (const q of tried) history[q] -= w + (history[q] * w >> 14);
      }
      break;
    }
    if (calm) tried.push(id);
  }
  if (!legal) return check ? -MATE + ply : pos.stale;
  ttKey[slot] = pos.h2; ttMove[slot] = best; ttInfo[slot] = toTT(top, ply) << 16 | Math.min(depth, 200) << 2 | (top >= beta ? 2 : top > a0 ? 1 : 3);
  return top;
}
function hasPieces(pos) { const c = pos.turn << 3; for (let s = 0; s < 121; s++) { const p = pos.board[s]; if (p && p >> 3 << 3 === c && (p & 7) > 1 && (p & 7) < 6) return true; } return false; }

function line(pos, first, max) {   // the moves it expects, read back from the table
  const out = [first]; let made = 0; pos.make(first); made++;
  while (out.length < max) { const slot = pos.h1 & TT - 1, m = ttKey[slot] === pos.h2 ? ttMove[slot] : 0; if (!m || pos.repeats() > 1 || !pos.moves().includes(m)) break; out.push(m); pos.make(m); made++; }
  while (made--) pos.unmake();
  return out.map(m => pos.uci(m));
}
// The best move it finds in `time` ms (or to `depth`): { move, score, depth, nodes, line }. The score is from the side to move.
function think(pos, { time = 1000, depth = 60 } = {}) {
  const t0 = now(), moves = pos.moves(); stopAt = t0 + time; stopped = false; nodes = 0; killers.fill(0);
  for (let i = 0; i < history.length; i++) history[i] >>= 3;
  if (!moves.length) return { move: null, score: pos.inCheck() ? -MATE : 0, depth: 0, nodes: 0, line: [] };
  let best = moves[0], score = evaluate(pos), done = 0;
  for (rootDepth = 1; rootDepth <= depth; rootDepth++) {
    let lo = -INF, hi = INF, w = 30;
    if (rootDepth > 4) { lo = score - w; hi = score + w; }
    for (;;) {
      const v = search(pos, rootDepth, lo, hi, 0, false);
      if (stopped) break;
      if (v <= lo) { lo = Math.max(-INF, lo - (w *= 4)); if (w > 1000) lo = -INF; } else if (v >= hi) { hi = Math.min(INF, hi + (w *= 4)); if (w > 1000) hi = INF; } else { score = v; break; }
    }
    if (stopped) break;
    const slot = pos.h1 & TT - 1; if (ttKey[slot] === pos.h2 && moves.includes(ttMove[slot])) best = ttMove[slot];
    done = rootDepth;
    if (Math.abs(score) > MATE - 500 && rootDepth > MATE - Math.abs(score) + 2) break;
    if (now() - t0 > time * .6) break;
  }
  return { move: pos.uci(best), score, depth: done, nodes, line: line(pos, best, 8) };
}

// How each level plays. noise: how far (hundredths of a pawn) it may misjudge a move. slip: how often it doesn't look at the reply.
const LEVELS = [
  { name: 'First moves', depth: 1, noise: 170, slip: .45 }, { name: 'Beginner', depth: 2, noise: 110, slip: .25 }, { name: 'Casual', depth: 2, noise: 65, slip: .1 },
  { name: 'Improving', depth: 3, noise: 40, slip: .04 }, { name: 'Club player', depth: 4, noise: 22, slip: 0 }, { name: 'Strong club', depth: 6, noise: 8, slip: 0 },
  { name: 'Expert', time: 700 }, { name: 'Full strength', time: 2500 }];
function play(pos, level, random = Math.random) {
  const L = LEVELS[level - 1];
  if (L.time) { const r = think(pos, L); return { move: r.move, score: r.score }; }
  stopAt = now() + 4000; stopped = false; nodes = 0; killers.fill(0);
  let best = null, top = -Infinity;
  const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()), depth = random() < L.slip ? 1 : L.depth;
  // moves far below the best so far need no exact score, even after the noise
  const list = pos.moves(), sc = order(pos, list, 0, 0);
  for (let i = 0; i < list.length; i++) {
    const m = pick(list, sc, i), promote = m >> 14 & 7;
    pos.make(m); rootDepth = depth;
    let v = pos.moves().length ? 0 : pos.inCheck() ? MATE : 0;
    if (!v) v = depth === 1 ? -(L.depth === 1 ? evaluate(pos) : quiet(pos, -INF, INF, 1, 0)) : -search(pos, depth - 1, -INF, best === null ? INF : Math.min(INF, L.noise * 5 + 30 - top | 0), 1, true);
    pos.unmake();
    if (stopped && best !== null) break;
    v += gauss() * L.noise; if (promote && promote !== 5) v -= 500;
    if (v > top) { top = v; best = m; }
  }
  return { move: best === null ? null : pos.uci(best), score: top | 0 };
}
const reset = () => { ttKey.fill(0); ttInfo.fill(0); ttMove.fill(0); history.fill(0); };
const Engine = { think, play, evaluate, reset, LEVELS, MATE };
if (typeof module !== 'undefined' && module.exports) module.exports = Engine; else root.Engine = Engine;
})(typeof self !== 'undefined' ? self : globalThis);
