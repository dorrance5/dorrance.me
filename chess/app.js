// The Chess page: board, moves, sheets, review and saving. Rules are in rules.js, the computer player in engine.js (through worker.js).
'use strict';
const { Position, uci: toUci, from: mFrom, to: mTo, promo: mPromo, name: sqName, square, START } = Chess;
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const LEVELS = ['First moves', 'Beginner', 'Casual', 'Improving', 'Club player', 'Strong club', 'Expert', 'Full strength'];
const NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'], WORTH = [0, 1, 3, 3, 5, 9, 0];
const SIDE = ['White', 'Black'];
const ic = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  plus: ic('<path d="M12 5v14M5 12h14"/>'), undo: ic('<path d="M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6v1"/>'), bulb: ic('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.7.600 1 1.300 1 2.100h5c0-.800.300-1.500 1-2.100A6 6 0 0 0 12 3z"/>'),
  prev: ic('<path d="m15 5-7 7 7 7"/>'), next: ic('<path d="m9 5 7 7-7 7"/>'), menu: ic('<path d="M4 7h16M4 12h16M4 17h16"/>'), x: ic('<path d="M6 6l12 12M18 6 6 18"/>'), done: ic('<path d="m5 13 5 5L20 7"/>'),
  skip: ic('<path d="M12 4v10M12 19v.500"/><circle cx="12" cy="12" r="10"/>'), flip: ic('<path d="M7 20V5M3.500 8.500 7 5l3.500 3.500M17 4v15M13.500 15.500 17 19l3.500-3.500"/>'), clock: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>'),
  gear: ic('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.600"/><circle cx="8" cy="17" r="2.600"/>'), copy: ic('<rect x="8" y="8" width="12" height="12" rx="2.500"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  paste: ic('<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1.500"/><path d="M9 13h6M9 17h4"/>'),
  chart: ic('<path d="M4 20V4M4 20h16M8 15l4-5 3 3 5-7"/>'), flag: ic('<path d="M6 21V4h12l-3 4 3 4H6"/>'), home: ic('<path d="m4 11 8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>'), bin: ic('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>')
};

/* Saved data. set: choices, rec: results against each level, games: past games, game: the one on the board */
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('chess.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('chess.' + k, JSON.stringify(v)); } catch {} } };
const S = { sound: true, dots: true, coords: true, turn: false, board: 'ochre', mode: 'cpu', level: 2, side: 'w', ...store.get('set', {}) };
const saveSet = () => store.set('set', S);
const blank = o => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), date: Date.now(), start: START, moves: [], mode: 'cpu', level: 2, side: 0, over: null, flip: false, counted: false, review: null, names: null, ...o });

let G, live, T;          // the game, its last position, and per move: { san, cap, name, board, turn, check }
let ply = 0;             // the move that shows (0 = before the first)
let picked = 0, targets = [], pickedOn = false, hint = null, reviewing = false, progress = null, justFell = false;

const snap = san => {
  const u = live.undoStack.at(-1);
  return { san, cap: u ? u.cap : 0, name: Openings.name(live) || (T.length ? T.at(-1).name : null), board: live.board.slice(), turn: live.turn, check: live.inCheck() ? live.kings[live.turn] : -1 };
};
function open(g) {
  stopEngine(); G = g; T = []; live = new Position(G.start); live.undoStack = []; T.push(snap(null));
  G.moves.forEach((u, i) => { const m = live.find(u); if (m === undefined) { G.moves.length = i; return; } const san = live.san(m); live.make(m); T.push(snap(san)); });
  ply = G.moves.length; reviewing = false; clearPick(); hint = null;
  if (!G.over) { const r = live.result(); if (r) G.over = r; }
}
const save = () => store.set('game', G);
const myTurn = () => !G.over && !reviewing && ply === G.moves.length && (G.mode === 'two' || live.turn === G.side);
const flipped = () => S.turn && G.mode === 'two' && !G.over && !reviewing ? !!T[ply].turn !== G.flip : G.flip;

/* The engine: one job at a time */
let W = null, job = null, jobId = 0;
function ask(o) {
  stopEngine();
  if (!W) { W = new Worker('worker.js'); W.onmessage = e => { if (job && e.data.id === job.id) { const j = job; job = null; j.ok(e.data); } }; W.onerror = () => { W = null; job = null; toast('The computer player stopped. Tap Undo, then move again.'); paint(); }; }
  return new Promise(ok => { job = { id: ++jobId, ok, kind: o.job }; W.postMessage({ id: jobId, start: G.start, ...o }); });
}
function stopEngine() { if (job) { W.terminate(); W = null; job = null; } progress = null; }
let cpuTimer = 0;
async function cpu() {
  if (G.mode !== 'cpu' || G.over || live.turn === G.side || reviewing || job) return;
  const t0 = performance.now(), g = G, n = G.moves.length;
  const r = await ask({ job: 'play', level: G.level, moves: G.moves });
  clearTimeout(cpuTimer);
  cpuTimer = setTimeout(() => { if (g === G && G.moves.length === n && !G.over && r.move) commit(live.find(r.move)); }, Math.max(0, 450 - (performance.now() - t0)));
  paint();
}

/* Playing */
function commit(m, { dragged } = {}) {
  const follow = ply === G.moves.length, san = live.san(m);
  if (G.review) G.review = null;
  live.make(m); G.moves.push(toUci(m)); T.push(snap(san)); hint = null; clearPick();
  const r = live.result(); if (r) finish(r);
  if (follow) ply = G.moves.length;
  save(); sound(r ? 'end' : live.inCheck() ? 'check' : T.at(-1).cap ? 'take' : 'move');
  if (dragged) settle(m);
  paint({ hint: { from: mFrom(m), to: mTo(m) } });
  cpu();
}
function finish(r) {
  G.over = r; justFell = r.why === 'checkmate' || r.why === 'resign';
  if (G.mode === 'cpu' && !G.counted) {
    G.counted = true; const rec = store.get('rec', {}), x = rec[G.level] || (rec[G.level] = [0, 0, 0]);
    x[r.winner === null ? 1 : r.winner === G.side ? 0 : 2]++; store.set('rec', rec);
  }
}
const canUndo = () => !reviewing && G.moves.length > (G.mode === 'cpu' && new Position(G.start).turn !== G.side ? 1 : 0);
function undo() {
  if (!canUndo()) return;
  stopEngine(); clearTimeout(cpuTimer);
  const pop = () => { const m = live.undoStack.at(-1).m; live.unmake(); G.moves.pop(); T.pop(); return m; };
  let m = pop(); if (G.mode === 'cpu') while (G.moves.length && live.turn !== G.side) m = pop();
  G.over = null; G.review = null; hint = null; clearPick(); ply = G.moves.length;
  save(); sound('move'); paint({ hint: { from: mTo(m), to: mFrom(m) } }); cpu();
}
function playFromHere() {
  if (G.mode === 'cpu' && G.moves.length > ply + 4) archive({ ...G, id: G.id + '-' + G.moves.length });
  stopEngine(); clearTimeout(cpuTimer);
  while (G.moves.length > ply) { live.unmake(); G.moves.pop(); T.pop(); }
  G.over = null; G.review = null; reviewing = false; hint = null; clearPick(); save(); paint(); cpu();
}
function resign() { stopEngine(); clearTimeout(cpuTimer); ply = G.moves.length; finish({ winner: (G.mode === 'cpu' ? G.side : live.turn) ^ 1, why: 'resign' }); clearPick(); save(); sound('end'); paint(); }
function archive(g = G) {
  if (g.moves.length < 2) return;
  const l = store.get('games', []).filter(x => x.id !== g.id); l.unshift(g); store.set('games', l.slice(0, 60));
}
function start(o) { archive(); clearTimeout(cpuTimer); open(blank(o)); save(); paint(); cpu(); }
function go(n) { n = Math.max(0, Math.min(G.moves.length, n)); if (n === ply) return; const m = n > ply ? G.moves[n - 1] : G.moves[n], f = square(m.slice(0, 2)), t = square(m.slice(2, 4)), one = Math.abs(n - ply) === 1; const fwd = n > ply; ply = n; hint = null; clearPick(); if (one && fwd) sound(T[n].check >= 0 ? 'check' : T[n].cap ? 'take' : 'move'); paint({ hint: one ? fwd ? { from: f, to: t } : { from: t, to: f } : null }); }
async function getHint() {
  if (!myTurn() || job) return;
  clearPick(); const n = G.moves.length, g = G; const p = ask({ job: 'think', time: 900, moves: G.moves }); paint();
  const r = await p; if (g !== G || G.moves.length !== n) return;
  hint = r.move; paint();
}

/* The board */
const board = $('#board'), els = new Map();   // square -> { el, p }
let sqEls, layer, arrows, focusSq = 4;
function buildBoard() {
  board.innerHTML = Pieces.sprite; sqEls = new Map();
  for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++) { const s = r * 16 + f, d = document.createElement('div'); d.className = 'sq' + ((r + f) % 2 ? '' : ' d'); d.dataset.sq = sqName(s); d.setAttribute('role', 'button'); d.tabIndex = -1; board.append(d); sqEls.set(s, d); }
  layer = document.createElement('div'); layer.className = 'pcs'; board.append(layer);
  board.insertAdjacentHTML('beforeend', '<svg id="arrows" viewBox="0 0 8 8" aria-hidden="true"></svg>'); arrows = $('#arrows');
}
const xy = s => flipped() ? [7 - (s & 7), s >> 4] : [s & 7, 7 - (s >> 4)];
const place = (el, s) => { const [x, y] = xy(s); el.style.transform = `translate(${x * 100}%,${y * 100}%)`; };
let shownFlip = null;
function syncPieces(b, h) {
  const need = [], spare = new Map(), turnBoard = shownFlip !== flipped();
  for (const [s, e] of els) if (b[s] !== e.p) { spare.set(s, e); els.delete(s); }
  for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } if (b[s] && !els.has(s)) need.push(s); }
  if (turnBoard) for (const [s, e] of els) { e.el.classList.remove('slide'); place(e.el, s); }
  const use = (s, k) => { const e = spare.get(k); spare.delete(k); if (e.p !== b[s]) { e.p = b[s]; e.el.innerHTML = Pieces.svg(b[s]); } e.el.classList.remove('lift', 'touch', 'fell'); e.el.classList.toggle('slide', !turnBoard); place(e.el, s); els.set(s, e); };
  if (h) { const i = need.indexOf(h.to), e = spare.get(h.from); if (i >= 0 && e && e.p >> 3 === b[h.to] >> 3) { need.splice(i, 1); use(h.to, h.from); } }
  for (const s of need) {
    let k = -1, near = 99;
    for (const [q, e] of spare) if (e.p === b[s]) { const d = Math.abs((q & 7) - (s & 7)) + Math.abs((q >> 4) - (s >> 4)); if (d < near) { near = d; k = q; } }
    if (k >= 0) { use(s, k); continue; }
    const el = document.createElement('div'); el.innerHTML = Pieces.svg(b[s]); place(el, s); layer.append(el); els.set(s, { el, p: b[s] });
  }
  for (const e of spare.values()) { e.el.classList.add('gone'); setTimeout(() => e.el.remove(), 260); }
  shownFlip = flipped();
}
// A dragged piece is already where it belongs, so it must not slide there again
function settle(m) { const e = els.get(mFrom(m)); if (!e) return; e.el.classList.remove('lift', 'touch', 'slide'); const gone = els.get(mTo(m)); if (gone) { gone.el.remove(); } els.delete(mFrom(m)); e.p = live.board[mTo(m)]; e.el.innerHTML = Pieces.svg(e.p); place(e.el, mTo(m)); els.set(mTo(m), e); }
function arrow(u) {
  const c = s => { const [x, y] = xy(s); return [x + .5, y + .5]; }, [x1, y1] = c(square(u.slice(0, 2))), [x2, y2] = c(square(u.slice(2, 4)));
  const L = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / L, dy = (y2 - y1) / L, p = (a, w) => `${(x1 + dx * a - dy * w).toFixed(3)} ${(y1 + dy * a + dx * w).toFixed(3)}`, e = L - .12, a = L < 1.5 ? .05 : .3;
  return `<path d="M${p(a, .09)}L${p(e - .36, .09)}L${p(e - .36, .25)}L${p(e, 0)}L${p(e - .36, -.25)}L${p(e - .36, -.09)}L${p(a, -.09)}z"/>`;
}
function clearPick() { pickedOn = false; targets = []; closePromo(); }
function pick(s) { pickedOn = true; picked = s; targets = live.moves().filter(m => mFrom(m) === s); hint = null; }
const mine = s => myTurn() && live.board[s] && live.board[s] >> 3 === live.turn;
function tryMove(t, opt) {
  const l = targets.filter(m => mTo(m) === t); if (!l.length) return false;
  if (l.length > 1) { askPromo(l, opt); return true; }
  commit(l[0], opt); return true;
}
function askPromo(list, opt) {
  const t = mTo(list[0]), [x, y] = xy(t), c = live.turn << 3, veil = document.createElement('div'), box = document.createElement('div');
  // The touch that moved the pawn ends in a click on what is under the finger by then, and a tap right after a drag may give
  // no click at all. So a touch must start and lift here; a click counts only from the keyboard (detail 0).
  let armed = null; const press = (el, f) => { el.onpointerdown = e => { armed = el; e.stopPropagation(); }; el.onpointerup = () => armed === el && f(); el.onclick = e => { if (!e.detail) f(); }; };
  veil.className = 'veil'; box.className = 'promo' + (y ? ' up' : ''); box.style.left = x * 12.5 + '%'; box.style[y ? 'bottom' : 'top'] = 0;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Turn the pawn into');
  for (const k of [5, 2, 4, 3]) { const b = document.createElement('button'); b.innerHTML = Pieces.svg(c | k); b.setAttribute('aria-label', NAMES[k]); press(b, () => { const m = list.find(m => mPromo(m) === k); closePromo(); commit(m, opt); }); box.append(b); }
  press(veil, () => { clearPick(); paint(); });
  board.append(veil, box); box.firstChild.focus({ preventScroll: true });
}
function closePromo() { board.querySelectorAll('.veil,.promo').forEach(e => e.remove()); }

let drag = null;
const squareAt = e => { const r = board.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8); return x < 0 || y < 0 || x > 7 || y > 7 ? -1 : flipped() ? y * 16 + 7 - x : (7 - y) * 16 + x; };
board.addEventListener('pointerdown', e => {
  if (drag || !e.isPrimary || e.button || e.target.closest('.promo,.veil')) return;
  const s = squareAt(e); if (s < 0) return;
  // iOS opens the sound only inside a touch
  wake();
  if (pickedOn && targets.some(m => mTo(m) === s)) { tryMove(s); return; }
  if (!mine(s)) { if (pickedOn || hint) { hint = null; clearPick(); paint(); } else if (!G.over && !reviewing && ply < G.moves.length) toast('This is an earlier move. Tap Next to go forward.'); return; }
  const was = pickedOn && picked === s; pick(s); drag = { s, was, id: e.pointerId, x: e.clientX, y: e.clientY, el: els.get(s).el, on: false, over: -1, touch: e.pointerType !== 'mouse' };
  try { board.setPointerCapture(e.pointerId); } catch {}
  paint();
});
board.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.on) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return; drag.on = true; drag.el.classList.remove('slide'); drag.el.classList.add('lift'); if (drag.touch) drag.el.classList.add('touch'); }
  const r = board.getBoundingClientRect(), w = r.width / 8;
  drag.el.style.transform = `translate(${e.clientX - r.left - w / 2}px,${e.clientY - r.top - w / 2}px)`;
  const s = squareAt(e); if (s !== drag.over) { sqEls.get(drag.over)?.classList.remove('over'); drag.over = s; if (targets.some(m => mTo(m) === s)) sqEls.get(s).classList.add('over'); }
});
const drop = (e, cancel) => {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag, s = squareAt(e); drag = null; sqEls.get(d.over)?.classList.remove('over');
  if (d.on) {
    d.el.classList.remove('lift', 'touch');
    if (!cancel && s >= 0 && s !== d.s && targets.some(m => mTo(m) === s)) { if (targets.filter(m => mTo(m) === s).length > 1) place(d.el, d.s); tryMove(s, { dragged: true }); return; }
    d.el.classList.add('slide'); place(d.el, d.s);
  } else if (d.was) { clearPick(); paint(); }
};
board.addEventListener('pointerup', e => drop(e)); board.addEventListener('pointercancel', e => drop(e, true));
// Keyboard: arrows move over the squares, Enter picks and moves
board.addEventListener('keydown', e => {
  const cell = e.target.closest('.sq'); if (!cell) return;
  let s = square(cell.dataset.sq); const k = flipped() ? -1 : 1, d = { ArrowUp: 16 * k, ArrowDown: -16 * k, ArrowRight: k, ArrowLeft: -k }[e.key];
  if (d) { e.preventDefault(); e.stopPropagation(); if (!(s + d & 0x88)) { focusSq = s + d; sqEls.forEach((el, q) => el.tabIndex = q === focusSq ? 0 : -1); sqEls.get(focusSq).focus(); } return; }
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wake(); if (pickedOn && tryMove(s)) return; if (mine(s) && !(pickedOn && picked === s)) pick(s); else clearPick(); paint(); }
});

/* Review: how likely White is to win at each move, and what the engine would have played */
const winPct = cp => 50 + 50 * (2 / (1 + Math.exp(-.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1);
const GRADE = { blunder: ['??', 'bad', 'Blunder'], mistake: ['?', 'warn', 'Mistake'], slip: ['?!', 'meh', 'Inaccuracy'] };
function lossAt(i) { const v = G.review; if (!v || v.w[i] === undefined || v.w[i - 1] === undefined) return null; const c = T[i - 1].turn ? -1 : 1; return Math.max(0, c * (winPct(v.w[i - 1]) - winPct(v.w[i]))); }
function grade(i) { const d = lossAt(i); return d === null || G.moves[i - 1] === G.review.best[i - 1] || d < 5 ? null : d >= 15 ? 'blunder' : d >= 10 ? 'mistake' : 'slip'; }
function accuracy(side) { const l = []; for (let i = 1; i < T.length; i++) if (T[i - 1].turn === side) { const d = lossAt(i); if (d === null) return null; l.push(G.moves[i - 1] === G.review.best[i - 1] ? 100 : Math.max(0, Math.min(100, 103.1668 * Math.exp(-.04354 * d) - 3.1669))); } return l.length ? Math.round(l.reduce((a, b) => a + b) / l.length) : null; }
async function review() {
  clearTimeout(cpuTimer); stopEngine(); reviewing = true; clearPick(); hint = null;
  const g = G, n = G.moves.length;
  if (!G.review) G.review = { w: [], best: [] };
  if (G.review.w.length <= n) ply = 0; else ply = nextMistake(0) || n;
  paint();
  while (reviewing && G === g && g.review.w.length <= n) {
    const i = g.review.w.length; progress = i;
    let r = i === n && g.over && g.over.winner === null ? { score: 0, move: null } : null;
    if (!r) { const p = ask({ job: 'think', time: Math.max(120, Math.min(350, 18000 / n)), moves: g.moves.slice(0, i) }); progress = i; r = await p; }
    if (G !== g || !reviewing) return;
    g.review.w.push(T[i].turn ? -r.score : r.score); g.review.best.push(r.move); progress = i + 1;
    if (i === n) { progress = null; save(); if (!ply) ply = nextMistake(0) || n; paint(); } else paintReview();
  }
}
function endReview() { stopEngine(); reviewing = false; if (G.review && G.review.w.length <= G.moves.length) G.review = null; ply = G.moves.length; paint(); cpu(); }
// The next marked move; in a game against the computer only the player's own
function nextMistake(after) { for (let k = 1; k <= G.moves.length; k++) { const i = (after + k - 1) % G.moves.length + 1; if (grade(i) && grade(i) !== 'slip' && (G.mode === 'two' || T[i - 1].turn === G.side)) return i; } return 0; }
function scoreText(i) {
  const v = G.review.w[i]; if (v === undefined) return '';
  if (i === G.moves.length && G.over) return '';
  if (Math.abs(v) > 29000) { const n = Math.ceil((30000 - Math.abs(v)) / 2); return `, ${SIDE[v > 0 ? 0 : 1]} mates in ${n}`; }
  return Math.abs(v) < 40 ? ', even' : `, ${SIDE[v > 0 ? 0 : 1]} +${(Math.abs(v) / 100).toFixed(1)}`;
}

/* Painting */
const youAre = c => G.mode === 'cpu' ? c === G.side ? 'You' : `Computer, level ${G.level}` : G.names?.[c] || SIDE[c];
function overText() {
  const { winner: w, why } = G.over, who = w === null ? '' : G.mode === 'cpu' ? w === G.side ? 'You win' : 'The computer wins' : `${G.names?.[w] || SIDE[w]} ${'wins'}`;
  return { checkmate: `<b>Checkmate.</b> ${esc(who)}.`, resign: `<b>${esc(who)}.</b> ${G.mode === 'cpu' ? w === G.side ? 'The computer resigned.' : 'You resigned.' : `${SIDE[w ^ 1]} resigned.`}`, stalemate: '<b>Draw.</b> Stalemate: no legal move and no check.', material: '<b>Draw.</b> Neither side has enough pieces to mate.', repetition: '<b>Draw.</b> The same position came up three times.', fifty: '<b>Draw.</b> Fifty moves without a capture or pawn move.', given: w === null ? '<b>Draw.</b>' : `<b>${esc(who)}.</b>` }[why];
}
const moveNo = i => { const p = +G.start.split(' ')[5] || 1, b = G.start.split(' ')[1] === 'b' ? 1 : 0; return p + (i - 1 + b >> 1) + (T[i - 1].turn ? '...' : '.'); };
function player(el, c) {
  const t = T[ply], caps = [0, 0, 0, 0, 0, 0]; for (let i = 1; i <= ply; i++) if (T[i].cap && T[i].cap >> 3 !== c) caps[T[i].cap & 7]++;
  let sum = 0; for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } const p = t.board[s]; if (p) sum += (p >> 3 === c ? 1 : -1) * WORTH[p & 7]; }
  let h = ''; for (const k of [1, 2, 3, 4, 5]) for (let i = 0; i < caps[k]; i++) h += Pieces.svg((c ^ 1) << 3 | k).replace('class="piece', `class="${i ? '' : 'gap '}piece`);
  const acc = reviewing && progress === null ? accuracy(c) : null;
  el.className = 'player' + (t.turn === c && !(G.over && ply === G.moves.length) ? ' turn' : '') + (job?.kind === 'play' && live.turn === c ? ' thinking' : '');
  const lost = [1, 2, 3, 4, 5].filter(k => caps[k]).map(k => `${caps[k]} ${NAMES[k]}${caps[k] > 1 ? 's' : ''}`).join(', ');
  const html = `<span class="dot ${c ? 'b' : ''}"></span><span class="who">${esc(youAre(c))}</span><span class="think"><i></i><i></i><i></i></span>` + (reviewing ? acc === null ? '' : `<span class="acc">Accuracy <b>${acc}%</b></span>` : `<span class="caps"${lost ? ` role="img" aria-label="Took ${lost}"` : ''}>${h}${sum > 0 ? `<b>+${sum}</b>` : ''}</span>`);
  if (el._h !== html) { el._h = html; el.innerHTML = html; }
}
function paintBoard(h) {
  const t = T[ply], u = ply ? G.moves[ply - 1] : null, a = u && square(u.slice(0, 2)), b = u && square(u.slice(2, 4)), hits = new Map(targets.map(m => [mTo(m), m]));
  for (const [s, el] of sqEls) {
    const [x, y] = xy(s), pc = t.board[s], go = pickedOn && hits.has(s);
    el.style.left = x * 12.5 + '%'; el.style.top = y * 12.5 + '%';
    el.className = 'sq' + ((s >> 4) + s & 1 ? '' : ' d') + (u && (s === a || s === b) ? ' last' : '') + (pickedOn && s === picked ? ' pick' : '') + (s === t.check ? ' check' : '') + (go ? pc || Chess.flag(hits.get(s)) === Chess.EP ? ' go hit' : ' go' : '');
    const lab = (x ? '' : `<span class="r">${(s >> 4) + 1}</span>`) + (y < 7 ? '' : `<span class="f">${'abcdefgh'[s & 7]}</span>`);
    if (el._l !== lab) { el._l = lab; el.innerHTML = lab; }
    el.setAttribute('aria-label', `${sqName(s)}${pc ? `, ${SIDE[pc >> 3].toLowerCase()} ${NAMES[pc & 7]}` : ''}${go ? ', can move here' : ''}`); el.tabIndex = s === focusSq ? 0 : -1;
  }
  syncPieces(t.board, h);
  for (const e of els.values()) e.el.classList.remove('fell');
  if (G.over && ply === G.moves.length && ['checkmate', 'resign'].includes(G.over.why)) { const e = els.get(live.kings[G.over.winner ^ 1]); if (e) { if (justFell) { void e.el.offsetWidth; setTimeout(() => G.over && ply === G.moves.length && e.el.classList.add('fell'), 260); } else e.el.classList.add('fell'); } }
  justFell = false;
  const best = reviewing && ply && G.review.best[ply - 1] && G.moves[ply - 1] !== G.review.best[ply - 1] && grade(ply) ? G.review.best[ply - 1] : null;
  arrows.innerHTML = hint ? arrow(hint) : best ? arrow(best) : '';
}
const sanOf = (i, u) => { const p = new Position(G.start); for (let k = 0; k < i; k++) p.make(p.find(G.moves[k])); return p.san(p.find(u)); };
function paintStatus() {
  const n = G.moves.length, end = ply === n; let say = '', acts = '';
  if (reviewing) {
    if (progress !== null) say = `<b>Reviewing.</b> Move ${Math.min(progress, n)} of ${n}`;
    else if (!ply) say = 'Start of the game.';
    else {
      const g = grade(ply), best = G.review.best[ply - 1];
      say = g ? `<b class="${GRADE[g][1]}">${GRADE[g][2]}.</b> ${best ? `Best was ${sanOf(ply - 1, best)}.` : ''}<br>${moveNo(ply)} ${T[ply].san}${scoreText(ply)}`
        : `<b class="good">${G.moves[ply - 1] === best ? 'Best move.' : 'Good move.'}</b><br>${moveNo(ply)} ${T[ply].san}${scoreText(ply)}`;
      if (!end || !G.over) acts = '<button class="pill" data-do="here">Play from here</button>';
    }
  } else if (G.over && end) { say = overText(); acts = (n ? '<button class="pill" data-do="review">Review</button>' : '') + '<button class="pill go" data-do="new">New game</button>'; }
  else if (!end) { say = `${ply ? `Move ${moveNo(ply)} ${T[ply].san}` : 'Start of the game'}`; acts = '<button class="pill" data-do="here">Play from here</button><button class="pill go" data-do="last">Latest</button>'; }
  else {
    const t = T[n], turn = job?.kind === 'think' ? 'Looking for a good move' : G.mode === 'cpu' ? t.turn === G.side ? 'Your move' : 'The computer is thinking' : `${G.names?.[t.turn] || SIDE[t.turn]} to move`;
    say = hint ? `Try <b>${sanOf(n, hint)}</b>` : `${t.check >= 0 ? '<b class="bad">Check.</b> ' : ''}${esc(turn)}${t.name ? `<br>${t.name}` : ''}`;
  }
  if ($('#say')._h !== say) { $('#say')._h = say; $('#say').innerHTML = say; }
  if ($('#acts')._h !== acts) { $('#acts')._h = acts; $('#acts').innerHTML = acts; }
}
function paintMoves() {
  const box = $('#moves'); let h = ''; const black = G.start.split(' ')[1] === 'b';
  for (let i = 1; i < T.length; i++) {
    if (!T[i - 1].turn || i === 1) h += `<span class="n">${moveNo(i)}</span>`; if (i === 1 && black) h += '<span class="wide"></span>';
    const g = grade(i); h += `<button data-ply="${i}"${i === ply ? ' class="at" aria-current="true"' : ''}>${T[i].san}${g ? `<i class="${GRADE[g][1]}">${GRADE[g][0]}</i>` : ''}</button>`;
  }
  if (box._h !== h) { box._h = h; box.innerHTML = h || '<span class="none">Moves show here.</span>'; }
  const at = box.querySelector('.at'), a = at?.getBoundingClientRect(), b = box.getBoundingClientRect();
  if (!at) { box.scrollLeft = 0; box.scrollTop = 0; } else { if (a.left < b.left + 12 || a.right > b.right - 12) box.scrollLeft += a.left - b.left - b.width / 2 + a.width / 2; if (a.top < b.top || a.bottom > b.bottom) box.scrollTop += a.top - b.top - b.height / 2 + a.height / 2; }
}
function paintGraph() {
  const el = $('#graph'); el.hidden = !reviewing; if (!reviewing) return;
  const n = Math.max(1, G.moves.length), w = G.review.w.map(v => 100 - (Math.abs(v) > 29000 ? v > 0 ? 100 : 0 : winPct(v)));
  const pts = w.map((y, i) => `${i},${y.toFixed(1)}`).join('L');
  el.innerHTML = `<svg viewBox="0 0 ${n} 100" preserveAspectRatio="none" aria-hidden="true">${pts ? `<path d="M0,100L${pts}L${w.length - 1},100z" fill="#F2EFE6"/>` : ''}<path d="M0 50H${n}" stroke="#E0A02B" stroke-width="1" vector-effect="non-scaling-stroke"/>${progress === null ? `<path d="M${ply} 0V100" stroke="#3D8BFF" stroke-width="3" vector-effect="non-scaling-stroke"/>` : ''}</svg>`
    + w.map((y, i) => { const g = i && grade(i); return g && g !== 'slip' ? `<span style="position:absolute;left:${i / n * 100}%;top:${Math.max(8, Math.min(92, y))}%;width:8px;height:8px;margin:-4px;border-radius:50%;border:1px solid #fff;background:${g === 'blunder' ? '#D93A2F' : '#D97A1B'}"></span>` : ''; }).join('');
  el.setAttribute('role', 'slider'); el.tabIndex = 0; el.setAttribute('aria-label', 'White’s chances through the game'); el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', n); el.setAttribute('aria-valuenow', ply);
}
let barMode = null;
function paintBar() {
  const bar = $('#bar'), b = (a, i, l) => `<button data-do="${a}">${i}<span>${l}</span></button>`;
  if (barMode !== reviewing) { barMode = reviewing; bar.innerHTML = reviewing ? b('done', I.done, 'Done') + b('mistake', I.skip, 'Mistakes') + b('prev', I.prev, 'Back') + b('next', I.next, 'Next') : b('new', I.plus, 'New') + b('undo', I.undo, 'Undo') + b('hint', I.bulb, 'Hint') + b('prev', I.prev, 'Back') + b('next', I.next, 'Next') + b('menu', I.menu, 'Menu'); }
  const off = (a, v) => { const e = bar.querySelector(`[data-do=${a}]`); if (e) e.disabled = v; };
  off('prev', !ply); off('next', ply >= G.moves.length); off('undo', !canUndo()); off('hint', !myTurn() || !!job); off('mistake', progress !== null || !nextMistake(0));
}
function paintReview() { paintGraph(); paintStatus(); }
function paint(o = {}) {
  document.body.classList.toggle('review', reviewing); board.className = (S.coords ? '' : 'nocoord ') + (S.dots ? '' : 'nodots');
  const f = flipped() ? 1 : 0; paintBoard(o.hint); player($('#near'), f); player($('#far'), f ^ 1); paintStatus(); paintMoves(); paintGraph(); paintBar();
}

/* Sound: short wooden knocks, made here, so there is no file to load */
let AC = null;
function wake() { if (!S.sound) return; try { AC ||= new (window.AudioContext || window.webkitAudioContext)(); if (AC.state !== 'running') AC.resume(); } catch {} }
function knock(at, hz, vol, len = .07) {
  const t = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain(), n = AC.createBufferSource(), f = AC.createBiquadFilter(), ng = AC.createGain(), buf = AC.createBuffer(1, AC.sampleRate * .03, AC.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  o.type = 'triangle'; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(hz * .55, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
  f.type = 'bandpass'; f.frequency.value = hz * 6; n.buffer = buf; ng.gain.value = vol * .9; o.connect(g).connect(AC.destination); n.connect(f).connect(ng).connect(AC.destination); o.start(t); o.stop(t + len + .02); n.start(t);
}
function sound(k) { if (!S.sound || !AC || AC.state !== 'running') return; if (k === 'take') { knock(0, 300, .5); knock(.045, 210, .5); } else if (k === 'check') { knock(0, 260, .45); knock(.09, 390, .3, .12); } else if (k === 'end') { knock(0, 260, .5); knock(.14, 200, .5, .1); knock(.3, 130, .6, .25); } else knock(0, 250, .5); }
let toastT; function toast(t, tap) { const e = $('#toast'); clearTimeout(toastT); e.textContent = t; e.className = 'on' + (tap ? ' tap' : ''); e.onclick = tap || null; if (!tap) toastT = setTimeout(() => e.className = '', 2600); }

/* Sheets */
let sheet = null;
function show(title, html, onclick) {
  sheet?.remove(); const d = document.createElement('dialog'); d.setAttribute('aria-label', title);
  d.innerHTML = `<div class="in"><header><h2>${title}</h2><button class="x" data-x aria-label="Close">${I.x}</button></header>${html}</div>`;
  d.onclick = e => { if (e.target === d || e.target.closest('[data-x]')) return hide(); const b = e.target.closest('[data-a]'); if (b) onclick?.(b.dataset.a, b.dataset.v, d); };
  d.onclose = () => { d.remove(); if (sheet === d) sheet = null; };
  document.body.append(d); sheet = d; d.showModal(); d.querySelector('[autofocus]')?.focus(); return d;
}
const hide = () => { const d = sheet; sheet = null; d?.close(); };
const seg = (a, now, l) => `<div class="seg">${l.map(([v, t, label]) => `<button data-a="${a}" data-v="${v}" aria-pressed="${String(v) === String(now)}"${label ? ` aria-label="${label}"` : ''}>${t}</button>`).join('')}</div>`;
const press = (d, a, v) => d.querySelectorAll(`[data-a=${a}]`).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(v)));
function newSheet() {
  const note = () => { const r = store.get('rec', {})[S.level]; return `<b>${LEVELS[S.level - 1]}.</b> <span>${r ? `${r[0]} won, ${r[1]} drawn, ${r[2]} lost` : 'Not played yet'}</span>`; };
  const d = show('New game', `${seg('mode', S.mode, [['cpu', 'Computer'], ['two', 'Two players']])}
    <div id="cpuOpts"><h3>Level</h3>${seg('level', S.level, LEVELS.map((n, i) => [i + 1, i + 1, `Level ${i + 1}, ${n}`]))}<p class="note" id="lvNote">${note()}</p>
    <h3>You play</h3>${seg('side', S.side, [['w', Pieces.svg(6) + 'White'], ['r', 'Random'], ['b', Pieces.svg(14) + 'Black']])}</div>
    <p class="note" id="twoNote">Pass the phone, or lay it between you. Settings can turn the board after each move.</p>
    <button class="big" data-a="start">Start</button>`, (a, v, d) => {
    if (a === 'start') { hide(); wake(); const side = S.mode === 'two' ? 0 : S.side === 'r' ? Math.random() * 2 | 0 : S.side === 'b' ? 1 : 0; return start({ mode: S.mode, level: S.level, side, flip: side === 1 }); }
    S[a] = a === 'level' ? +v : v; saveSet(); press(d, a, v); sync(d);
  });
  const sync = d => { d.querySelector('#cpuOpts').hidden = S.mode !== 'cpu'; d.querySelector('#twoNote').hidden = S.mode === 'cpu'; d.querySelector('#lvNote').innerHTML = note(); };
  sync(d);
}
function menuSheet() {
  const n = G.moves.length, row = (a, i, t, sub = '', off) => `<button class="row" data-a="${a}"${off ? ' disabled' : ''}>${i}<span class="t">${t}${sub ? `<small>${sub}</small>` : ''}</span></button>`;
  const canReview = n && (G.over || G.mode === 'two');
  show('Chess', `<div class="list">${row('review', I.chart, 'Review this game', canReview ? '' : n ? 'When the game is over' : '', !canReview)}${row('flip', I.flip, 'Turn the board')}${G.over ? '' : row('resign', I.flag, 'Resign', '', !n)}</div>
    <div class="list">${row('past', I.clock, 'Past games')}${row('copy', I.copy, 'Copy game', 'As PGN, for other chess apps', !n)}${row('paste', I.paste, 'Open a game', 'Paste a PGN or a FEN position')}</div>
    <div class="list">${row('set', I.gear, 'Settings')}<a class="row" href="/">${I.home}<span class="t">dorrance.me</span></a></div>`, a => {
    if (a === 'past') return pastSheet(); if (a === 'paste') return pasteSheet(); if (a === 'set') return setSheet();
    if (a === 'resign') return show('Resign this game?', `<p class="empty">${G.mode === 'cpu' ? 'It counts as a loss.' : `${SIDE[live.turn ^ 1]} wins.`}</p><button class="big" data-a="yes">Resign</button>`, () => { hide(); resign(); });
    hide(); if (a === 'flip') { G.flip = !G.flip; save(); paint(); } if (a === 'review') review(); if (a === 'copy') copyGame();
  });
}
const resultOf = g => g.over ? g.over.winner === null ? '1/2-1/2' : g.over.winner ? '0-1' : '1-0' : '*';
async function copyGame() {
  const who = c => G.mode === 'cpu' ? c === G.side ? 'You' : `Computer level ${G.level}` : G.names?.[c] || SIDE[c], d = new Date(G.date), p = n => String(n).padStart(2, '0');
  const text = Chess.toPgn({ ...G, result: resultOf(G), tags: { Event: 'Game on dorrance.me', Date: `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`, White: who(0), Black: who(1) } });
  try { await navigator.clipboard.writeText(text); toast('Game copied'); } catch { show('Copy game', `<textarea readonly>${esc(text)}</textarea>`); sheet.querySelector('textarea').select(); }
}
function pasteSheet() {
  show('Open a game', `<textarea id="pgn" autofocus autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="PGN or FEN" placeholder="1. e4 e5 2. Nf3 Nc6"></textarea><p class="err" role="alert"></p><button class="big" data-a="open">Open</button>`, (a, v, d) => {
    const t = d.querySelector('#pgn').value.trim(), err = m => d.querySelector('.err').textContent = m;
    if (!t) return err('Paste a game first.');
    try {
      let g; if (/^\S+\/\S+\/\S+\/\S+\/\S+\/\S+\/\S+\/\S+(\s|$)/.test(t)) { const bad = Chess.fenProblem(t); if (bad) return err(bad); g = { start: new Position(t).fen(), moves: [], result: null, tags: {} }; } else g = Chess.fromPgn(t);
      const nm = [g.tags.White, g.tags.Black].map(x => x && x !== '?' ? x.slice(0, 40) : null), w = { '1-0': 0, '0-1': 1, '1/2-1/2': null }[g.result];
      hide(); const pos = new Position(g.start); g.moves.forEach(u => pos.make(pos.find(u)));
      start({ mode: 'two', start: g.start, moves: g.moves, names: nm[0] || nm[1] ? nm : null, over: pos.result() || (w === undefined ? null : { winner: w, why: 'given' }) }); archive();
    } catch (e) { err(e.message); }
  });
}
function pastSheet() {
  const l = store.get('games', []).filter(g => g.id !== G.id), say = g => !g.over ? 'Not finished' : g.over.winner === null ? 'Draw' : g.mode === 'cpu' ? g.over.winner === g.side ? 'You won' : 'You lost' : `${g.names?.[g.over.winner] || SIDE[g.over.winner]} won`;
  show('Past games', l.length ? `<div class="list">${l.map(g => `<div class="row" style="padding:0"><button class="row" style="border:0" data-a="open" data-v="${esc(g.id)}"><span class="t">${esc(say(g))}<small>${esc(g.mode === 'cpu' ? `Level ${g.level}` : g.names ? `${g.names[0] || 'White'} and ${g.names[1] || 'Black'}` : 'Two players')}, ${Math.ceil(g.moves.length / 2)} move${g.moves.length > 2 ? 's' : ''}, ${new Date(g.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></span></button><button class="x" style="margin:0 4px" data-a="del" data-v="${esc(g.id)}" aria-label="Delete">${I.bin.replace('<svg', '<svg fill="none" stroke-linejoin="round"')}</button></div>`).join('')}</div>` : '<p class="empty">Games you finish or leave are kept here, up to 60.</p>', (a, v) => {
    const all = store.get('games', []);
    if (a === 'del') { store.set('games', all.filter(g => g.id !== v)); return pastSheet(); }
    const g = all.find(g => g.id === v); hide(); archive(); clearTimeout(cpuTimer); open(g); save(); paint(); cpu();
  });
}
function theme(t) { try { t === undefined ? 0 : localStorage.setItem('theme', t); t = localStorage.getItem('theme') || 'auto'; } catch { t = t || 'auto'; } const dark = t === 'auto' ? matchMedia('(prefers-color-scheme: dark)').matches : t !== 'light'; if (dark) document.documentElement.dataset.mode = 'dark'; else delete document.documentElement.dataset.mode; $('meta[name=theme-color]').content = dark ? '#10172B' : '#E8ECF5'; return t === 'aurora' ? 'dark' : t; }
function setSheet() {
  const sw = (k, t, sub = '') => `<button class="row" role="switch" aria-checked="${S[k]}" data-a="sw" data-v="${k}"><span class="t">${t}${sub ? `<small>${sub}</small>` : ''}</span><span class="sw"></span></button>`;
  show('Settings', `${seg('theme', theme(), [['auto', 'Auto'], ['light', 'Day'], ['dark', 'Night']])}
    <h3>Board</h3><div class="boards">${[['ochre', 'Ochre'], ['sea', 'Sea'], ['plum', 'Plum'], ['slate', 'Slate']].map(([v, t]) => `<button data-a="board" data-v="${v}" aria-pressed="${S.board === v}"><span style="${BOARD[v]}"></span>${t}</button>`).join('')}</div>
    <div class="list" style="margin-top:18px">${sw('sound', 'Sound')}${sw('dots', 'Show legal moves')}${sw('coords', 'Letters and numbers')}${sw('turn', 'Turn the board after each move', 'With two players')}</div>`, (a, v, d) => {
    if (a === 'theme') { theme(v); press(d, a, v); }
    if (a === 'board') { S.board = v; document.documentElement.dataset.board = v; press(d, a, v); }
    if (a === 'sw') { S[v] = !S[v]; d.querySelector(`[data-v=${v}]`).setAttribute('aria-checked', S[v]); if (v === 'sound' && S.sound) { wake(); setTimeout(() => sound('move'), 60); } paint(); }
    saveSet();
  });
}
const BOARD = { ochre: '--sq1:#F7E6B8;--sq2:#DDA743', sea: '--sq1:#DCE8EE;--sq2:#6F9DB5', plum: '--sq1:#EEE3EE;--sq2:#A97FA9', slate: '--sq1:#E3E5E9;--sq2:#8E96A5' };

/* Buttons and keys */
const DO = { new: newSheet, undo, hint: getHint, prev: () => go(ply - 1), next: () => go(ply + 1), last: () => go(G.moves.length), menu: menuSheet, review, here: playFromHere, done: endReview, mistake: () => { const i = nextMistake(ply); if (i) go(i); } };
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) { wake(); DO[b.dataset.do](); } });
$('#moves').addEventListener('click', e => { const b = e.target.closest('[data-ply]'); if (b) go(+b.dataset.ply); });
const scrub = e => { if (progress !== null) return; const r = $('#graph').getBoundingClientRect(); go(Math.round((e.clientX - r.left) / r.width * G.moves.length)); };
$('#graph').addEventListener('pointerdown', e => { try { $('#graph').setPointerCapture(e.pointerId); } catch {} scrub(e); });
$('#graph').addEventListener('pointermove', e => { if (e.buttons) scrub(e); });
document.addEventListener('keydown', e => {
  if (sheet || e.altKey || e.target.closest('textarea')) return;
  if (e.key === 'Escape' && board.querySelector('.promo')) { clearPick(); return paint(); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); return undo(); }
  if (e.ctrlKey || e.metaKey) return;
  const k = { ArrowLeft: DO.prev, ArrowRight: DO.next, Home: () => go(0), End: DO.last, u: undo, h: getHint, n: newSheet, f: () => { G.flip = !G.flip; save(); paint(); } }[e.key];
  if (k && (progress === null || !reviewing)) { e.preventDefault(); k(); }
});
addEventListener('resize', () => paintMoves());
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => theme());

/* Start */
document.documentElement.dataset.board = S.board; theme(); buildBoard();
{ const g = store.get('game', null); try { open(g && Array.isArray(g.moves) ? { ...blank(), ...g } : blank({ mode: S.mode, level: S.level })); } catch { open(blank()); } }
paint(); cpu();
if ('serviceWorker' in navigator) {
  if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => toast('Updated · Tap to reload', () => location.reload()), { once: true });
  navigator.serviceWorker.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') r.update().catch(() => {}); })).catch(() => {});
}
