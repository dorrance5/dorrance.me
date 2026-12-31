// The Chess page: board, moves, sheets, review and saving. Rules are in rules.js, the computer player in engine.js (through worker.js).
'use strict';
const { from: mFrom, to: mTo, promo: mPromo } = Chess;   // a move is the same number on both boards
let R = Chess;   // the rules of the game on the board: Chess, or Hex for the hexagon
const rules = g => g.hex ? Hex : Chess, from = u => R.squares(u)[0], to = u => R.squares(u)[1];
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const LEVELS = ['First moves', 'Beginner', 'Casual', 'Improving', 'Club player', 'Strong club', 'Expert', 'Full strength'];
const NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'], WORTH = [0, 1, 3, 3, 5, 9, 0];
const SIDE = ['White', 'Black'];
const ic = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  plus: ic('<path d="M12 5v14M5 12h14"/>'), undo: ic('<path d="M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6v1"/>'), bulb: ic('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.7.600 1 1.300 1 2.100h5c0-.800.300-1.500 1-2.100A6 6 0 0 0 12 3z"/>'),
  prev: ic('<path d="m15 5-7 7 7 7"/>'), next: ic('<path d="m9 5 7 7-7 7"/>'), menu: ic('<path d="M4 7h16M4 12h16M4 17h16"/>'), x: ic('<path d="M6 6l12 12M18 6 6 18"/>'), done: ic('<path d="m5 13 5 5L20 7"/>'),
  skip: ic('<path d="M12 4v10M12 19v.500"/><circle cx="12" cy="12" r="10"/>'), flip: ic('<path d="M7 20V5M3.500 8.500 7 5l3.500 3.500M17 4v15M13.500 15.500 17 19l3.500-3.500"/>'), clock: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>'),
  share: ic('<path d="M12 15V4M8 7.500 12 4l4 3.500M6 11H5v9h14v-9h-1"/>'), shake: ic('<path d="M5 9h14M5 15h14"/>'),
  gear: ic('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.600"/><circle cx="8" cy="17" r="2.600"/>'), copy: ic('<rect x="8" y="8" width="12" height="12" rx="2.500"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  paste: ic('<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1.500"/><path d="M9 13h6M9 17h4"/>'),
  chart: ic('<path d="M4 20V4M4 20h16M8 15l4-5 3 3 5-7"/>'), flag: ic('<path d="M6 21V4h12l-3 4 3 4H6"/>'), home: ic('<path d="m4 11 8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>'), bin: ic('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>')
};

/* Saved data. set: choices, rec: results against each level, games: past games, game: the one on the board */
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('chess.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('chess.' + k, JSON.stringify(v)); } catch {} } };
const S = { sound: true, dots: true, coords: true, turn: false, board: 'ochre', hex: false, mode: 'cpu', level: 2, side: 'w', ...store.get('set', {}) };
const saveSet = () => store.set('set', S);
const blank = o => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), date: Date.now(), hex: false, start: rules(o || {}).START, moves: [], mode: 'cpu', level: 2, side: 0, over: null, flip: false, counted: false, review: null, names: null, net: null, ...o });
const online = () => G.mode === 'net' && !G.net.gone;

let G, live, T;          // the game, its last position, and per move: { san, cap, name, board, turn, check }
let ply = 0;             // the move that shows (0 = before the first)
let picked = 0, targets = [], pickedOn = false, peek = false, hint = null, reviewing = false, progress = null, justFell = false, endsNow = false, finale = null;

const snap = san => {
  const u = live.undoStack.at(-1);
  return { san, cap: u ? u.cap : 0, name: G.hex ? null : Openings.name(live) || (T.length ? T.at(-1).name : null), board: live.board.slice(), turn: live.turn, check: live.inCheck() ? live.kings[live.turn] : -1 };
};
function open(g) {
  endFinale(); endsNow = false; stopEngine(); G = g; R = rules(g); if (shownHex !== !!g.hex) buildBoard(); T = []; live = new R.Position(G.start); T.push(snap(null));
  G.moves.forEach((u, i) => { const m = live.find(u); if (m === undefined) { G.moves.length = i; return; } const san = live.san(m); live.make(m); T.push(snap(san)); });
  ply = G.moves.length; reviewing = false; clearPick(); hint = null;
  if (!G.over) { const r = live.result(); if (r) G.over = r; }
  joinNet();
}
const save = () => store.set('game', G);
const myTurn = () => !G.over && !G.net?.gone && !reviewing && ply === G.moves.length && (G.mode === 'two' || live.turn === G.side);
const flipped = () => S.turn && G.mode === 'two' && !G.over && !reviewing ? !!T[ply].turn !== G.flip : G.flip;

/* The engine: one job at a time */
let W = null, job = null, jobId = 0;
function ask(o) {
  stopEngine();
  if (!W) { W = new Worker('worker.js'); W.onmessage = e => { if (job && e.data.id === job.id) { const j = job; job = null; j.ok(e.data); } }; W.onerror = () => { W = null; job = null; toast('The computer player stopped. Tap Undo, then move again.'); paint(); }; }
  return new Promise(ok => { job = { id: ++jobId, ok, kind: o.job }; W.postMessage({ id: jobId, hex: G.hex, start: G.start, ...o }); });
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
function commit(m, { dragged, remote } = {}) {
  const follow = ply === G.moves.length, san = live.san(m);
  if (G.review) G.review = null;
  live.make(m); G.moves.push(live.uci(m)); T.push(snap(san)); hint = null; clearPick();
  const r = live.result(); if (r) finish(r);
  if (follow) ply = G.moves.length;
  if (G.mode === 'net' && !remote) { G.net.offer = null; link?.send({ t: 'move', n: G.moves.length - 1, m: G.moves.at(-1) }); }
  save(); sound(r ? 'end' : live.inCheck() ? 'check' : T.at(-1).cap ? 'take' : 'move');
  if (dragged) settle(m);
  paint({ hint: { from: mFrom(m), to: mTo(m) } });
  cpu();
}
const recKey = g => (g.hex ? 'hex' : '') + g.level;
function finish(r) {
  G.over = r; justFell = r.why === 'checkmate' || r.why === 'resign'; endsNow = true;
  if (G.mode === 'cpu' && !G.counted) {
    G.counted = true; const rec = store.get('rec', {}), x = rec[recKey(G)] || (rec[recKey(G)] = [0, 0, 0]);
    x[r.winner === null ? 1 : r.winner === G.side ? 0 : 2]++; store.set('rec', rec);
  }
}
const canUndo = () => G.mode === 'net' ? online() && !reviewing && !G.over && link?.up && G.net.full && !G.net.offer && G.moves.length > G.side : !reviewing && G.moves.length > (G.mode === 'cpu' && new R.Position(G.start).turn !== G.side ? 1 : 0);
function undo() {
  if (!canUndo()) return;
  if (G.mode === 'net') { link.send({ t: 'offer', kind: 'undo' }); return; }
  stopEngine(); clearTimeout(cpuTimer);
  const pop = () => { const m = live.undoStack.at(-1).m; live.unmake(); G.moves.pop(); T.pop(); return m; };
  let m = pop(); if (G.mode === 'cpu') while (G.moves.length && live.turn !== G.side) m = pop();
  G.over = null; G.review = null; hint = null; clearPick(); ply = G.moves.length;
  save(); sound('move'); paint({ hint: { from: mTo(m), to: mFrom(m) } }); cpu();
}
function playFromHere() {
  // An online game stays as it was played: going on from it is a new game on this phone
  if (G.mode === 'net') return start({ mode: 'two', hex: G.hex, moves: G.moves.slice(0, ply), flip: G.flip });
  if (G.mode === 'cpu' && G.moves.length > ply + 4) archive({ ...G, id: G.id + '-' + G.moves.length });
  stopEngine(); clearTimeout(cpuTimer);
  while (G.moves.length > ply) { live.unmake(); G.moves.pop(); T.pop(); }
  G.over = null; G.review = null; reviewing = false; hint = null; clearPick(); save(); paint(); cpu();
}
function resign() { if (G.mode === 'net') { if (!link?.send({ t: 'resign' })) toast('Not connected. Try again in a moment.'); return; } stopEngine(); clearTimeout(cpuTimer); ply = G.moves.length; finish({ winner: (G.mode === 'cpu' ? G.side : live.turn) ^ 1, why: 'resign' }); clearPick(); save(); sound('end'); paint(); }
function archive(g = G) {
  if (g.moves.length < 2 && !(g.net && !g.net.gone && !g.over)) return;
  const l = store.get('games', []).filter(x => x.id !== g.id); l.unshift(g); store.set('games', l.slice(0, 60));
}
function start(o) { archive(); clearTimeout(cpuTimer); open(blank(o)); save(); paint(); cpu(); }
function go(n) { n = Math.max(0, Math.min(G.moves.length, n)); if (n === ply) return; const m = n > ply ? G.moves[n - 1] : G.moves[n], [f, t] = R.squares(m), one = Math.abs(n - ply) === 1; const fwd = n > ply; ply = n; hint = null; clearPick(); if (one && fwd) sound(T[n].check >= 0 ? 'check' : T[n].cap ? 'take' : 'move'); paint({ hint: one ? fwd ? { from: f, to: t } : { from: t, to: f } : null }); }
async function getHint() {
  if (!myTurn() || job || G.mode === 'net') return;
  clearPick(); const n = G.moves.length, g = G; const p = ask({ job: 'think', time: 900, moves: G.moves }); paint();
  const r = await p; if (g !== G || G.moves.length !== n) return;
  hint = r.move; paint();
}

/* Online: the other player is on another phone. The game on the server is the true one; a move shows here at once and is
   sent, and it comes back in the next state. */
let link = null;
function joinNet() {
  const want = G.mode === 'net' && !G.net.gone && !G.net.old ? G.net.id : null;
  if (link && link.id === want) return;
  link?.close(); link = null;
  if (want) link = Online.connect(want, G.net.key, { message: heard, status: () => { paintStatus(); paintBar(); player($('#far'), flipped() ? 0 : 1); } });
}
function heard(m, first) {
  if (G.mode !== 'net') return;
  if (m.t === 'gone' || m.t === 'open') { if (!G.over) G.net.gone = true; else G.net.old = true; clearPick(); save(); return paint(); }
  if (m.t !== 'state') return;
  const waiting = !G.net.full;
  if (m.round !== G.net.round) {   // a rematch: the finished game goes to Past games
    archive(); const net = { ...G.net, round: m.round, offer: null, full: true, here: m.here };
    hide(); open(blank({ mode: 'net', hex: !!m.hex, id: `${net.id}-${net.round}`, side: m.you, flip: m.you === 1, net })); toast(`New game. You play ${SIDE[m.you]}.`);
  }
  Object.assign(G.net, { full: m.full, here: m.here, offer: m.offer });
  const a = G.moves, b = m.moves, same = (n) => { for (let i = 0; i < n; i++) if (a[i] !== b[i]) return false; return true; };
  if (a.length === b.length + 1 && same(b.length) && live.turn !== G.side && (G.net.seen || 0) < a.length && !m.force && !m.over) {
    if (first) link.send({ t: 'move', n: b.length, m: a.at(-1) });   // the connection dropped before this move arrived; otherwise it is on its way
  } else if (b.length === a.length + 1 && same(a.length)) commit(live.find(b.at(-1)), { remote: true });
  else if (b.length !== a.length || !same(a.length)) {
    const back = b.length < a.length, last = a.at(-1); live = new R.Position(G.start); T = [snap(null)]; G.moves = [];
    for (const u of b) { const mv = live.find(u), san = live.san(mv); live.make(mv); G.moves.push(u); T.push(snap(san)); }
    G.over = null; G.review = null; reviewing = false; ply = b.length; clearPick(); if (back) sound('move'); paint(back ? { hint: { from: to(last), to: from(last) } } : {});
  }
  if (m.over && !G.over) { finish(m.over); ply = G.moves.length; clearPick(); sound('end'); }
  G.net.seen = b.length;   // what the server has had: one move more here is on its way, unless it was there already and was taken back
  if (waiting && m.full) { if (sheet?.dataset.invite) hide(); toast('Your opponent joined'); sound('move'); }
  save(); paint();
}
async function newOnline(side) {
  toast('Making a link');
  let g; try { g = await Online.create(side, S.hex); } catch { return toast('Can’t reach the game server. Check your connection and try again.'); }
  start({ mode: 'net', hex: S.hex, id: g.id + '-0', side, flip: side === 1, net: { id: g.id, key: g.key, round: 0, full: false, here: false, offer: null } }); toast('', null, true); inviteSheet();
}
function inviteSheet() {
  const u = Online.url(G.net.id);
  const d = show('Invite a friend', `<p class="empty">Send this link. The first person to join it plays ${SIDE[G.side ^ 1]}.</p><p class="link">${esc(u.replace(/^https?:\/\//, ''))}</p>
    ${navigator.share ? '<button class="big" data-a="share">Send link</button>' : ''}<button class="big${navigator.share ? ' second' : ''}" data-a="copy">Copy link</button>
    <p class="note"><span>The game is deleted a day after its last move.</span></p>`, async a => {
    if (a === 'share') try { await navigator.share({ title: 'Play chess with me', url: u }); } catch {}
    if (a === 'copy') try { await navigator.clipboard.writeText(u); toast('Link copied'); hide(); } catch { toast('Can’t copy. Press and hold the link.'); }
  });
  d.dataset.invite = 1;
}
const known = id => G.net?.id === id ? G : store.get('games', []).find(g => g.net?.id === id && !g.over && !g.net.gone);
function joinSheet(id) {
  const mine = known(id); if (mine) { if (mine !== G) { archive(); clearTimeout(cpuTimer); open(mine); save(); paint(); } return; }
  let c = null; const d = show('Join a game', '<p class="empty" role="status">Looking for the game</p><button class="big" data-a="join" disabled>Join</button>', a => { if (a === 'join') { wake(); c.send({ t: 'join' }); } });
  const say = (t, ok) => { d.querySelector('.empty').textContent = t; d.querySelector('.big').disabled = !ok; };
  c = Online.connect(id, null, { status: up => { if (!up && sheet === d) say('Can’t reach the game. Trying again', false); }, message: m => {
    if (sheet !== d) return c?.close();
    if (m.t === 'gone') say('This game is gone. Games are deleted a day after the last move. Ask for a new link.');
    if (m.t === 'open') m.free === null ? say('This game already has two players.') : say(`You’re invited to a game${m.hex ? ' on the hexagonal board' : ''}. You play ${SIDE[m.free]}.`, true);
    if (m.t === 'seat') { c.close(); hide(); start({ mode: 'net', hex: !!m.hex, id: id + '-0', side: m.side, flip: m.side === 1, net: { id, key: m.key, round: 0, full: true, here: true, offer: null } }); }
  } });
  d.addEventListener('close', () => c.close());
}
function codeSheet() {
  show('Join a game', '<input id="code" class="field" autofocus autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" aria-label="Link or code" placeholder="Paste the link you got"><p class="err" role="alert"></p><button class="big" data-a="go">Next</button>', (a, v, d) => {
    const id = Online.code(d.querySelector('#code').value); if (!id) return d.querySelector('.err').textContent = 'That isn’t a link to a game.'; hide(); joinSheet(id);
  }).addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'code') { e.preventDefault(); sheet.querySelector('.big').click(); } });
}

/* The board */
const board = $('#board'), els = new Map();   // square -> { el, p }
let sqEls, layer, arrows, focusSq = 4, shownHex = null, cw, ch, rows, unit;   // cw, ch: a cell's box in % of the board. unit: how wide it is when it is 1 high
function buildBoard() {
  const hex = shownHex = !!G.hex; finale = null; els.clear(); shownFlip = null; focusSq = 4;
  // Eleven columns of hexagons, each three quarters of a cell further: 8.5 cells wide, 11 high
  [cw, ch, rows, unit] = hex ? [100 / 8.5, 100 / 11, 11, 2 / Math.sqrt(3)] : [12.5, 12.5, 8, 1];
  if (hex) document.documentElement.dataset.hex = ''; else delete document.documentElement.dataset.hex;
  board.innerHTML = Pieces.sprite; board.style.setProperty('--cw', cw + '%'); board.style.setProperty('--ch', ch + '%'); sqEls = new Map();
  const cells = hex ? Hex.CELLS : Array.from({ length: 64 }, (_, i) => (7 - (i >> 3)) * 16 + (i & 7));
  for (const s of cells) { const d = document.createElement('div'); d.dataset.sq = R.name(s); d.setAttribute('role', 'button'); d.tabIndex = -1; board.append(d); sqEls.set(s, d); }
  layer = document.createElement('div'); layer.className = 'pcs'; board.append(layer);
  board.insertAdjacentHTML('beforeend', '<svg id="arrows" viewBox="' + viewBox() + '" aria-hidden="true"></svg>'); arrows = $('#arrows');
}
const viewBox = () => G.hex ? `0 0 ${8.5 * unit} 11` : '0 0 8 8';
// Where a cell is, from the top left, counted in cells
const xy = s => G.hex ? flipped() ? [7.5 - Hex.file(s) * .75, Hex.height(s)] : [Hex.file(s) * .75, 10 - Hex.height(s)] : flipped() ? [7 - (s & 7), s >> 4] : [s & 7, 7 - (s >> 4)];
const mid = s => { const [x, y] = xy(s); return [(x + .5) * unit, y + .5]; };
const shade = s => G.hex ? ['', ' d', ' m'][Hex.shade(s)] : (s >> 4) + s & 1 ? '' : ' d';
const cells = b => [...sqEls.keys()].filter(s => b[s]);
const place = (el, s) => { const [x, y] = xy(s); el.style.transform = `translate(${x * 100}%,${y * 100}%)`; };
let shownFlip = null;
function syncPieces(b, h) {
  const need = [], spare = new Map(), turnBoard = shownFlip !== flipped();
  for (const [s, e] of els) if (b[s] !== e.p) { spare.set(s, e); els.delete(s); }
  for (const s of cells(b)) if (!els.has(s)) need.push(s);
  if (turnBoard) for (const [s, e] of els) { e.el.classList.remove('slide'); place(e.el, s); }
  const use = (s, k) => { const e = spare.get(k); spare.delete(k); if (e.p !== b[s]) { e.p = b[s]; e.el.innerHTML = Pieces.svg(b[s]); } e.el.classList.remove('lift', 'touch', 'fell'); e.el.classList.toggle('slide', !turnBoard); place(e.el, s); els.set(s, e); };
  if (h) { const i = need.indexOf(h.to), e = spare.get(h.from); if (i >= 0 && e && e.p >> 3 === b[h.to] >> 3) { need.splice(i, 1); use(h.to, h.from); } }
  for (const s of need) {
    let k = -1, near = 99;
    for (const [q, e] of spare) if (e.p === b[s]) { const [x1, y1] = xy(q), [x2, y2] = xy(s), d = Math.abs(x1 - x2) + Math.abs(y1 - y2); if (d < near) { near = d; k = q; } }
    if (k >= 0) { use(s, k); continue; }
    const el = document.createElement('div'); el.innerHTML = Pieces.svg(b[s]); place(el, s); layer.append(el); els.set(s, { el, p: b[s] });
  }
  for (const e of spare.values()) { e.el.classList.add('gone'); setTimeout(() => e.el.remove(), 260); }
  shownFlip = flipped();
}
// A dragged piece is already where it belongs, so it must not slide there again
function settle(m) { const e = els.get(mFrom(m)); if (!e) return; e.el.classList.remove('lift', 'touch', 'slide'); const gone = els.get(mTo(m)); if (gone) { gone.el.remove(); } els.delete(mFrom(m)); e.p = live.board[mTo(m)]; e.el.innerHTML = Pieces.svg(e.p); place(e.el, mTo(m)); els.set(mTo(m), e); }
function arrow(u) {
  const [x1, y1] = mid(from(u)), [x2, y2] = mid(to(u));
  const L = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / L, dy = (y2 - y1) / L, p = (a, w) => `${(x1 + dx * a - dy * w).toFixed(3)} ${(y1 + dy * a + dx * w).toFixed(3)}`, e = L - .12, a = L < 1.5 ? .05 : .3;
  return `<path d="M${p(a, .09)}L${p(e - .36, .09)}L${p(e - .36, .25)}L${p(e, 0)}L${p(e - .36, -.25)}L${p(e - .36, -.09)}L${p(a, -.09)}z"/>`;
}
function clearPick() { pickedOn = peek = false; targets = []; closePromo(); }
function pick(s) { pickedOn = true; peek = false; picked = s; targets = live.moves().filter(m => mFrom(m) === s); hint = null; }
// Where a piece of the other side could go. Only to look at, and never for your own pieces.
const canPeek = s => live.board[s] && live.board[s] >> 3 !== (G.mode === 'two' ? live.turn : G.side) && !G.over && !G.net?.gone && !reviewing && ply === G.moves.length;
function look(s) {
  const other = live.board[s] >> 3 !== live.turn; clearPick(); hint = null; pickedOn = peek = true; picked = s;
  if (other) live.makeNull();
  targets = live.moves().filter(m => mFrom(m) === s && (live.board[mTo(m)] & 7) !== 6);
  if (other) live.unmakeNull();
}
const mine = s => myTurn() && live.board[s] && live.board[s] >> 3 === live.turn;
function tryMove(t, opt) {
  if (peek) return false;
  const l = targets.filter(m => mTo(m) === t); if (!l.length) return false;
  if (l.length > 1) { askPromo(l, opt); return true; }
  commit(l[0], opt); return true;
}
function askPromo(list, opt) {
  const t = mTo(list[0]), [x, y] = xy(t), c = live.turn << 3, veil = document.createElement('div'), box = document.createElement('div');
  // The touch that moved the pawn ends in a click on what is under the finger by then, and a tap right after a drag may give
  // no click at all. So a touch must start and lift here; a click counts only from the keyboard (detail 0).
  let armed = null; const press = (el, f) => { el.onpointerdown = e => { armed = el; e.stopPropagation(); }; el.onpointerup = () => armed === el && f(); el.onclick = e => { if (!e.detail) f(); }; };
  veil.className = 'veil'; box.className = 'promo' + (y > rows / 2 ? ' up' : ''); box.style.left = x * cw + '%'; if (y > rows / 2) box.style.bottom = (rows - 1 - y) * ch + '%'; else box.style.top = y * ch + '%';
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Turn the pawn into');
  for (const k of [5, 2, 4, 3]) { const b = document.createElement('button'); b.innerHTML = Pieces.svg(c | k); b.setAttribute('aria-label', NAMES[k]); press(b, () => { const m = list.find(m => mPromo(m) === k); closePromo(); commit(m, opt); }); box.append(b); }
  press(veil, () => { clearPick(); paint(); });
  board.append(veil, box); box.firstChild.focus({ preventScroll: true });
}
function closePromo() { board.querySelectorAll('.veil,.promo').forEach(e => e.remove()); }

let drag = null;
// The nearest middle is the hexagon under the finger; a little past the edge still counts
const hexAt = (x, y) => { let best = -1, near = .65; for (const s of sqEls.keys()) { const [a, b] = mid(s), d = Math.hypot(a - x, b - y); if (d < near) { near = d; best = s; } } return best; };
const squareAt = e => { const r = board.getBoundingClientRect(); if (G.hex) return hexAt((e.clientX - r.left) / r.width * 8.5 * unit, (e.clientY - r.top) / r.height * 11); const x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8); return x < 0 || y < 0 || x > 7 || y > 7 ? -1 : flipped() ? y * 16 + 7 - x : (7 - y) * 16 + x; };
board.addEventListener('pointerdown', e => {
  if (drag || !e.isPrimary || e.button || e.target.closest('.promo,.veil')) return;
  const s = squareAt(e); if (s < 0) return;
  if (finale) { if (e.target.closest('.band')) return; endFinale(); return paint(); }
  // iOS opens the sound only inside a touch
  wake();
  if (pickedOn && !peek && targets.some(m => mTo(m) === s)) { tryMove(s); return; }
  if (!mine(s) && canPeek(s) && !(peek && picked === s)) { look(s); return paint(); }
  if (!mine(s)) { if (pickedOn || hint) { hint = null; clearPick(); paint(); } else if (!G.over && !reviewing && ply < G.moves.length) toast('This is an earlier move. Tap Next to go forward.'); return; }
  const was = pickedOn && picked === s; pick(s); drag = { s, was, id: e.pointerId, x: e.clientX, y: e.clientY, el: els.get(s).el, on: false, over: -1, touch: e.pointerType !== 'mouse' };
  try { board.setPointerCapture(e.pointerId); } catch {}
  paint();
});
board.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.on) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return; drag.on = true; drag.el.classList.remove('slide'); drag.el.classList.add('lift'); if (drag.touch) drag.el.classList.add('touch'); }
  const r = board.getBoundingClientRect();
  drag.el.style.transform = `translate(${e.clientX - r.left - r.width * cw / 200}px,${e.clientY - r.top - r.height * ch / 200}px)`;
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
  let s = R.square(cell.dataset.sq); const k = flipped() ? -1 : 1, up = G.hex ? 11 : 16, d = { ArrowUp: up * k, ArrowDown: -up * k, ArrowRight: k, ArrowLeft: -k }[e.key];
  if (d) { e.preventDefault(); e.stopPropagation(); if (sqEls.has(s + d) && Math.abs(xy(s + d)[0] - xy(s)[0]) <= 1) { focusSq = s + d; sqEls.forEach((el, q) => el.tabIndex = q === focusSq ? 0 : -1); sqEls.get(focusSq).focus(); } return; }
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wake(); if (pickedOn && tryMove(s)) return; if (pickedOn && picked === s) clearPick(); else if (mine(s)) pick(s); else if (canPeek(s)) look(s); else clearPick(); paint(); }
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
const youAre = c => G.mode === 'net' ? c === G.side ? 'You' : 'Opponent' : G.mode === 'cpu' ? c === G.side ? 'You' : `Computer, level ${G.level}` : G.names?.[c] || SIDE[c];
function overText() {
  const { winner: w, why } = G.over, who = w === null ? '' : G.mode === 'net' ? w === G.side ? 'You win' : 'Your opponent wins' : G.mode === 'cpu' ? w === G.side ? 'You win' : 'The computer wins' : `${G.names?.[w] || SIDE[w]} ${'wins'}`;
  return { checkmate: `<b>Checkmate.</b> ${esc(who)}.`, resign: `<b>${esc(who)}.</b> ${G.mode !== 'two' ? w === G.side ? `${G.mode === 'cpu' ? 'The computer' : 'Your opponent'} resigned.` : 'You resigned.' : `${SIDE[w ^ 1]} resigned.`}`, stalemate: G.hex ? `<b>Stalemate.</b> ${SIDE[live.turn ^ 1]} gets ¾ of the point, ${SIDE[live.turn]} ¼.` : '<b>Draw.</b> Stalemate: no legal move and no check.', material: '<b>Draw.</b> Neither side has enough pieces to mate.', repetition: '<b>Draw.</b> The same position came up three times.', fifty: '<b>Draw.</b> Fifty moves without a capture or pawn move.', agreed: '<b>Draw.</b> You both agreed.', given: w === null ? '<b>Draw.</b>' : `<b>${esc(who)}.</b>` }[why];
}
const moveNo = i => { const p = +G.start.split(' ')[5] || 1, b = G.start.split(' ')[1] === 'b' ? 1 : 0; return p + (i - 1 + b >> 1) + (T[i - 1].turn ? '...' : '.'); };
function player(el, c) {
  const t = T[ply], caps = [0, 0, 0, 0, 0, 0]; for (let i = 1; i <= ply; i++) if (T[i].cap && T[i].cap >> 3 !== c) caps[T[i].cap & 7]++;
  let sum = 0; for (const s of cells(t.board)) { const p = t.board[s]; sum += (p >> 3 === c ? 1 : -1) * WORTH[p & 7]; }
  let h = ''; for (const k of [1, 2, 3, 4, 5]) for (let i = 0; i < caps[k]; i++) h += Pieces.svg((c ^ 1) << 3 | k).replace('class="piece', `class="${i ? '' : 'gap '}piece`);
  const acc = reviewing && progress === null ? accuracy(c) : null;
  el.className = 'player' + (t.turn === c && !(G.over && ply === G.moves.length) ? ' turn' : '') + (job?.kind === 'play' && live.turn === c ? ' thinking' : '');
  const lost = [1, 2, 3, 4, 5].filter(k => caps[k]).map(k => `${caps[k]} ${NAMES[k]}${caps[k] > 1 ? 's' : ''}`).join(', ');
  const html = `<span class="dot ${c ? 'b' : ''}"></span><span class="who">${esc(youAre(c))}</span><span class="think"><i></i><i></i><i></i></span>${online() && c !== G.side && link?.up ? `<span class="tag${G.net.here ? ' here' : ''}">${G.net.here ? 'here' : G.net.full ? 'away' : 'not joined'}</span>` : ''}` + (reviewing ? acc === null ? '' : `<span class="acc">Accuracy <b>${acc}%</b></span>` : `<span class="caps"${lost ? ` role="img" aria-label="Took ${lost}"` : ''}>${h}${sum > 0 ? `<b>+${sum}</b>` : ''}</span>`);
  if (el._h !== html) { el._h = html; el.innerHTML = html; }
}
// Whether a cell carries the number of its row and the letter of its file: the left edge and the bottom edge
function edges(s, x, y) {
  if (!G.hex) return [!x, y === 7];
  const f = Hex.file(s), r = Hex.rank(s), side = flipped() ? f + 1 : f - 1;
  return [side < 0 || side > 10 || (flipped() ? f >= 5 : f <= 5) && r >= Hex.long(side), flipped() ? r === Hex.long(f) - 1 : !r];
}
function paintBoard(h) {
  const t = T[ply], u = ply ? G.moves[ply - 1] : null, [a, b] = u ? R.squares(u) : [], hits = new Map(targets.map(m => [mTo(m), m]));
  for (const [s, el] of sqEls) {
    const [x, y] = xy(s), pc = t.board[s], go = pickedOn && hits.has(s);
    el.style.left = x * cw + '%'; el.style.top = y * ch + '%';
    el.className = 'sq' + shade(s) + (u && (s === a || s === b) ? ' last' : '') + (pickedOn && s === picked ? ' pick' : '') + (s === t.check ? ' check' : '') + (go ? pc || Chess.flag(hits.get(s)) === Chess.EP ? ' go hit' : ' go' : '');
    const nm = R.name(s), [row, col] = G.hex && pc ? [] : edges(s, x, y), lab = (row ? `<span class="r">${nm.slice(1)}</span>` : '') + (col ? `<span class="f">${nm[0]}</span>` : '');
    if (el._l !== lab) { el._l = lab; el.innerHTML = lab; }
    el.setAttribute('aria-label', `${nm}${pc ? `, ${SIDE[pc >> 3].toLowerCase()} ${NAMES[pc & 7]}` : ''}${go ? ', can move here' : ''}`); el.tabIndex = s === focusSq ? 0 : -1;
  }
  syncPieces(t.board, h);
  for (const e of els.values()) e.el.classList.remove('fell');
  if (G.over && ply === G.moves.length && ['checkmate', 'resign'].includes(G.over.why)) { const e = els.get(live.kings[G.over.winner ^ 1]); if (e) { if (justFell) { void e.el.offsetWidth; setTimeout(() => G.over && ply === G.moves.length && e.el.classList.add('fell'), 260); } else e.el.classList.add('fell'); } }
  justFell = false;
  const best = reviewing && ply && G.review.best[ply - 1] && G.moves[ply - 1] !== G.review.best[ply - 1] && grade(ply) ? G.review.best[ply - 1] : null;
  arrows.innerHTML = hint ? arrow(hint) : best ? arrow(best) : '';
}
const sanOf = (i, u) => { const p = new R.Position(G.start); for (let k = 0; k < i; k++) p.make(p.find(G.moves[k])); return p.san(p.find(u)); };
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
  } else if (G.over && end && online() && !G.net.old) {
    const o = G.net.offer?.kind === 'rematch' ? G.net.offer : null; say = o && !o.mine ? '<b>Rematch?</b> Your opponent wants to play again.' : overText();
    acts = '<button class="pill" data-do="review">Review</button>' + (o?.mine ? '<button class="pill" disabled>Asked</button>' : `<button class="pill go" data-do="${o ? 'yes' : 'rematch'}"${link?.up ? '' : ' disabled'}>${o ? 'Play' : 'Rematch'}</button>`);
  } else if (G.over && end) { say = overText(); acts = (n ? '<button class="pill" data-do="review">Review</button>' : '') + '<button class="pill go" data-do="new">New game</button>'; }
  else if (!end) { say = `${ply ? `Move ${moveNo(ply)} ${T[ply].san}` : 'Start of the game'}`; acts = (online() && !G.over ? '' : '<button class="pill" data-do="here">Play from here</button>') + '<button class="pill go" data-do="last">Latest</button>'; }
  else if (G.mode === 'net' && G.net.gone) { say = '<b>This game has ended.</b> A day went by without a move.'; acts = n ? '<button class="pill" data-do="here">Play from here</button>' : ''; }
  else if (online() && link?.up && G.net.offer) {
    const o = G.net.offer; say = o.mine ? o.kind === 'draw' ? 'You offered a draw.' : 'You asked to take back your move.' : o.kind === 'draw' ? '<b>Draw?</b> Your opponent offers one.' : '<b>Undo?</b> Your opponent wants to take back a move.';
    acts = o.mine ? '<button class="pill" data-do="no">Cancel</button>' : '<button class="pill" data-do="no">No</button><button class="pill go" data-do="yes">Yes</button>';
  }
  else {
    const t = T[n], turn = job?.kind === 'think' ? 'Looking for a good move' : G.mode === 'cpu' ? t.turn === G.side ? 'Your move' : 'The computer is thinking' : G.mode === 'net' ? !link?.up ? 'Connecting' : t.turn === G.side ? 'Your move' : G.net.full ? 'Waiting for your opponent' : 'Waiting for someone to join' : `${G.names?.[t.turn] || SIDE[t.turn]} to move`;
    const p = peek && live.board[picked], c = new Set(targets.map(mTo)).size;
    say = p ? `<b>${SIDE[p >> 3]} ${NAMES[p & 7]}.</b> ${c ? `Could go to ${c} place${c > 1 ? 's' : ''}` : 'It has no move'}` : hint ? `Try <b>${sanOf(n, hint)}</b>` : `${t.check >= 0 ? '<b class="bad">Check.</b> ' : ''}${esc(turn)}${t.name ? `<br>${t.name}` : ''}`;
    if (online() && !G.net.full) acts = '<button class="pill go" data-do="invite">Invite</button>';
  }
  document.title = online() && myTurn() ? 'Your move · Chess' : 'Chess';
  if ($('#say')._h !== say) { $('#say')._h = say; $('#say').innerHTML = say; }
  const here = finale?.el.classList.contains('open') ? finale.el.querySelector('.fin-acts') : null;   // the banner has the buttons while it is open
  if (here && here._h !== acts) { here._h = acts; here.innerHTML = acts; }
  if (finale) acts = '';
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
  off('prev', !ply); off('next', ply >= G.moves.length); off('undo', !canUndo()); off('hint', !myTurn() || !!job || G.mode === 'net'); off('mistake', progress !== null || !nextMistake(0));
}
function paintReview() { paintGraph(); paintStatus(); }
function paint(o = {}) {
  if (finale && (!G.over || reviewing || ply !== G.moves.length)) endFinale();
  document.body.classList.toggle('review', reviewing); board.className = (S.coords ? '' : 'nocoord ') + (S.dots ? '' : 'nodots') + (peek ? ' peek' : '');
  const f = flipped() ? 1 : 0; paintBoard(o.hint); player($('#near'), f); player($('#far'), f ^ 1); paintStatus(); paintMoves(); paintGraph(); paintBar();
  if (endsNow) { endsNow = false; if (G.over && ply === G.moves.length && G.over.why !== 'given') { playFinale(); paintStatus(); } }
}

/* The end of a game: lines show who gives mate, the king falls, then a banner opens over the half of the board without the king */
const matedBy = () => { live.makeNull(); const k = live.kings[live.turn ^ 1], l = live.pseudo(true).filter(m => mTo(m) === k).map(mFrom); live.unmakeNull(); return [...new Set(l)]; };
function endFinale() { if (!finale) return; clearTimeout(finale.t); finale.el.remove(); finale = null; document.querySelector('.confetti')?.remove(); board.classList.remove('hit'); }
function playFinale() {
  endFinale();
  const { winner: w, why } = G.over, mine = G.mode === 'two' ? null : w === G.side, win = w !== null && mine !== false, n = Math.ceil(G.moves.length / 2), mate = why === 'checkmate', el = document.createElement('div');
  const rec = G.mode === 'cpu' && store.get('rec', {})[recKey(G)], first = win && rec && rec[0] === 1 && G.counted;
  const title = mate ? 'Checkmate' : w === null ? G.hex && why === 'stalemate' ? 'Stalemate' : 'Draw' : mine === null ? `${SIDE[w]} wins` : win ? 'You win' : 'Game over', moves = `${n} move${n === 1 ? '' : 's'}`;
  const sub = w === null ? overText().replace(/<b>.*?<\/b> /, '') : why === 'resign' ? overText().replace(/<b>.*?<\/b> /, '') : mine === null ? `${esc(youAre(w))} wins in ${moves}` : G.mode === 'cpu' ? win ? `You beat level ${G.level} in ${moves}` : `Level ${G.level} wins in ${moves}` : win ? `You win in ${moves}` : `Your opponent wins in ${moves}`;
  const lost = w === null ? live.kings[0] : live.kings[w ^ 1], low = xy(lost)[1] < rows / 2 - .5;
  el.className = `finale ${low ? 'low' : 'high'}${win ? ' won' : ''}`;
  el.innerHTML = `<svg class="beams" viewBox="${viewBox()}" aria-hidden="true">${mate ? matedBy().map(s => `<path pathLength="1" d="M${mid(s).join(' ')}L${mid(lost).join(' ')}"/>`).join('') : ''}</svg>
    <div class="band"><div class="kings">${w === null ? Pieces.svg(6) + Pieces.svg(14) : Pieces.svg(w << 3 | 6)}</div><div class="words"><strong>${title}</strong><span>${sub}</span>${first ? `<em>First win at this level</em>` : ''}</div><div class="fin-acts"></div></div>`;
  const wait = mate ? 1050 : 450; finale = { el, t: setTimeout(() => { el.classList.add('open'); sound(w === null ? 'end' : win ? 'win' : 'lose'); if (win) confetti(); paintStatus(); }, wait) };
  board.append(el); if (mate) { void board.offsetWidth; board.classList.add('hit'); }
}
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('div'), css = getComputedStyle(document.documentElement), col = ['--sq1', '--sq2', '--last2', '--pick2', '--paper'].map(k => css.getPropertyValue(k)), R = Math.random;
  c.className = 'confetti'; c.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 54; i++) { const s = 7 + R() * 9, d = document.createElement('i'); d.style.cssText = `left:${R() * 100}%;width:${s}px;height:${s}px;background:${col[i % 5]};--x:${(R() - .5) * 160}px;--r:${(R() - .5) * 1400}deg;animation-duration:${1.7 + R() * 1.5}s;animation-delay:${R() * .5}s`; c.append(d); }
  $('#app').append(c); setTimeout(() => c.remove(), 4200);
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
function tone(at, hz, len) { const t = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain(); o.type = 'triangle'; o.frequency.value = hz; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.22, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + len + .02); }
function sound(k) { if (!S.sound || !AC || AC.state !== 'running') return; if (k === 'take') { knock(0, 300, .5); knock(.045, 210, .5); } else if (k === 'check') { knock(0, 260, .45); knock(.09, 390, .3, .12); } else if (k === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(i * .11, f, i === 3 ? .7 : .28)); else if (k === 'lose') [330, 262, 196].forEach((f, i) => tone(i * .17, f, i === 2 ? .7 : .3)); else if (k === 'end') { knock(0, 260, .5); knock(.14, 200, .5, .1); knock(.3, 130, .6, .25); } else knock(0, 250, .5); }
let toastT; function toast(t, tap, off) { const e = $('#toast'); clearTimeout(toastT); if (off) { e.className = ''; return; } e.textContent = t; e.className = 'on' + (tap ? ' tap' : ''); e.onclick = tap || null; if (!tap) toastT = setTimeout(() => e.className = '', 2600); }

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
  const note = () => { const r = store.get('rec', {})[recKey(S)]; return `<b>${LEVELS[S.level - 1]}.</b> <span>${r ? `${r[0]} won, ${r[1]} drawn, ${r[2]} lost` : 'Not played yet'}</span>`; };
  const d = show('New game', `${seg('hex', S.hex, [['false', SHAPE[0] + 'Square'], ['true', SHAPE[1] + 'Hexagon']])}<div style="height:8px"></div>${seg('mode', S.mode, [['cpu', 'Computer'], ['two', 'Same phone'], ['net', 'Online']])}
    <div id="lvOpts"><h3>Level</h3>${seg('level', S.level, LEVELS.map((n, i) => [i + 1, i + 1, `Level ${i + 1}, ${n}`]))}<p class="note" id="lvNote">${note()}</p></div>
    <div id="sideOpts"><h3>You play</h3>${seg('side', S.side, [['w', Pieces.svg(6) + 'White'], ['r', 'Random'], ['b', Pieces.svg(14) + 'Black']])}</div>
    <p class="note" id="twoNote">Pass the phone, or lay it between you. Settings can turn the board after each move.</p>
    <p class="note" id="netNote">You get a link to send to your friend. Each of you plays on your own phone.</p>
    <button class="how" data-a="how">How the hexagon is played</button>
    <button class="big" data-a="start">Start</button><button class="big second" data-a="join" id="joinBtn">Join with a link</button>`, (a, v, d) => {
    if (a === 'join') return codeSheet(); if (a === 'how') return howSheet(newSheet);
    if (a === 'start') { hide(); wake(); const side = S.mode === 'two' ? 0 : S.side === 'r' ? Math.random() * 2 | 0 : S.side === 'b' ? 1 : 0; if (S.mode === 'net') return newOnline(side); return start({ mode: S.mode, hex: S.hex, level: S.level, side, flip: side === 1 }); }
    S[a] = a === 'level' ? +v : a === 'hex' ? v === 'true' : v; saveSet(); press(d, a, v); sync(d);
  });
  const sync = d => { d.querySelector('.how').hidden = !S.hex; d.querySelector('#lvOpts').hidden = S.mode !== 'cpu'; d.querySelector('#sideOpts').hidden = S.mode === 'two'; d.querySelector('#twoNote').hidden = S.mode !== 'two'; d.querySelector('#netNote').hidden = d.querySelector('#joinBtn').hidden = S.mode !== 'net'; d.querySelector('[data-a=start]').textContent = S.mode === 'net' ? 'Make a link' : 'Start'; d.querySelector('#lvNote').innerHTML = note(); };
  sync(d);
}
const SHAPE = [ic('<rect x="4" y="4" width="16" height="16" rx="2"/>'), ic('<path d="M7.500 4h9L21 12l-4.500 8h-9L3 12z"/>')];
function howSheet(back) {
  show('The hexagon', `<div class="rules">
    <p>This is Gliński’s hexagonal chess. The board has 91 cells in three colors, and each side has three bishops and nine pawns.</p>
    <ul><li>${Pieces.svg(4)}<span>The rook goes straight through the sides of its cell, in six directions.</span></li>
    <li>${Pieces.svg(3)}<span>The bishop goes out through the corners and stays on its color, in six directions.</span></li>
    <li>${Pieces.svg(5)}<span>The queen goes like a rook or a bishop. The king does too, one step at a time. There is no castling.</span></li>
    <li>${Pieces.svg(2)}<span>The knight goes two steps like a rook, then one step to the side. It jumps over pieces.</span></li>
    <li>${Pieces.svg(1)}<span>The pawn goes straight ahead, and may go two from a cell where one of its pawns starts. It takes one step forward to either side. At the end of its file it turns into another piece.</span></li></ul>
    <p>Checkmate wins. Stalemate isn’t quite a draw: whoever gives it gets ¾ of the point.</p></div>${back ? '<button class="big" data-a="back">Back</button>' : ''}`, a => { if (a === 'back') back(); });
}
function menuSheet() {
  const n = G.moves.length, row = (a, i, t, sub = '', off) => `<button class="row" data-a="${a}"${off ? ' disabled' : ''}>${i}<span class="t">${t}${sub ? `<small>${sub}</small>` : ''}</span></button>`;
  const canReview = n && (G.over || G.mode === 'two');
  show('Chess', `<div class="list">${row('review', I.chart, 'Review this game', canReview ? '' : n ? 'When the game is over' : '', !canReview)}${row('flip', I.flip, 'Turn the board')}${online() && !G.over ? G.net.full ? row('draw', I.shake, 'Offer a draw', '', !link?.up || !!G.net.offer) : row('invite', I.share, 'Send the link again') : ''}${G.over || G.net?.gone ? '' : row('resign', I.flag, 'Resign', '', !n)}</div>
    <div class="list">${row('past', I.clock, 'Past games')}${row('copy', I.copy, 'Copy game', 'As PGN, for other chess apps', !n)}${row('paste', I.paste, 'Open a game', 'Paste a PGN or a FEN position')}</div>
    <div class="list">${G.hex ? row('how', SHAPE[1], 'How the hexagon is played') : ''}${row('set', I.gear, 'Settings')}<a class="row" href="/">${I.home}<span class="t">dorrance.me</span></a></div>`, a => {
    if (a === 'past') return pastSheet(); if (a === 'paste') return pasteSheet(); if (a === 'set') return setSheet(); if (a === 'how') return howSheet(); if (a === 'invite') return inviteSheet();
    if (a === 'resign') return show('Resign this game?', `<p class="empty">${G.mode === 'cpu' ? 'It counts as a loss.' : G.mode === 'net' ? 'Your opponent wins.' : `${SIDE[live.turn ^ 1]} wins.`}</p><button class="big" data-a="yes">Resign</button>`, () => { hide(); resign(); });
    hide(); if (a === 'flip') { G.flip = !G.flip; save(); paint(); } if (a === 'review') review(); if (a === 'copy') copyGame(); if (a === 'draw') link?.send({ t: 'offer', kind: 'draw' });
  });
}
const resultOf = g => g.over ? g.over.winner === null ? '1/2-1/2' : g.over.winner ? '0-1' : '1-0' : '*';
async function copyGame() {
  const who = c => G.mode === 'net' ? youAre(c) : G.mode === 'cpu' ? c === G.side ? 'You' : `Computer level ${G.level}` : G.names?.[c] || SIDE[c], d = new Date(G.date), p = n => String(n).padStart(2, '0');
  const text = R.toPgn({ ...G, result: resultOf(G), tags: { Event: 'Game on dorrance.me', Date: `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`, White: who(0), Black: who(1) } });
  try { await navigator.clipboard.writeText(text); toast('Game copied'); } catch { show('Copy game', `<textarea readonly>${esc(text)}</textarea>`); sheet.querySelector('textarea').select(); }
}
function pasteSheet() {
  show('Open a game', `<textarea id="pgn" autofocus autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="PGN or FEN" placeholder="1. e4 e5 2. Nf3 Nc6"></textarea><p class="err" role="alert"></p><button class="big" data-a="open">Open</button>`, (a, v, d) => {
    const t = d.querySelector('#pgn').value.trim(), err = m => d.querySelector('.err').textContent = m;
    if (!t) return err('Paste a game first.');
    try {
      let g; const fen = /^\S+(\/\S+){7,}(\s|$)/.test(t), P = (fen ? t.split(/\s/)[0].split('/').length === 11 : /^\s*\[Variant\s+"[^"]*(gli|hex)/im.test(t)) ? Hex : Chess;
      if (fen) { const bad = P.fenProblem(t); if (bad) return err(bad); g = { start: new P.Position(t).fen(), moves: [], result: null, tags: {} }; } else g = P.fromPgn(t);
      const nm = [g.tags.White, g.tags.Black].map(x => x && x !== '?' ? x.slice(0, 40) : null), w = { '1-0': 0, '0-1': 1, '1/2-1/2': null }[g.result];
      hide(); const pos = new P.Position(g.start); g.moves.forEach(u => pos.make(pos.find(u)));
      start({ mode: 'two', hex: P === Hex, start: g.start, moves: g.moves, names: nm[0] || nm[1] ? nm : null, over: pos.result() || (w === undefined ? null : { winner: w, why: 'given' }) }); archive();
    } catch (e) { err(e.message); }
  });
}
function pastSheet() {
  const l = store.get('games', []).filter(g => g.id !== G.id), say = g => !g.over ? 'Not finished' : g.over.winner === null ? 'Draw' : g.mode !== 'two' ? g.over.winner === g.side ? 'You won' : 'You lost' : `${g.names?.[g.over.winner] || SIDE[g.over.winner]} won`;
  show('Past games', l.length ? `<div class="list">${l.map(g => `<div class="row" style="padding:0"><button class="row" style="border:0" data-a="open" data-v="${esc(g.id)}"><span class="t">${esc(say(g))}<small>${esc(g.mode === 'net' ? 'Online' : g.mode === 'cpu' ? `Level ${g.level}` : g.names ? `${g.names[0] || 'White'} and ${g.names[1] || 'Black'}` : 'Two players')}${g.hex ? ', hexagon' : ''}, ${Math.ceil(g.moves.length / 2)} move${Math.ceil(g.moves.length / 2) === 1 ? '' : 's'}, ${new Date(g.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></span></button><button class="x" style="margin:0 4px" data-a="del" data-v="${esc(g.id)}" aria-label="Delete">${I.bin.replace('<svg', '<svg fill="none" stroke-linejoin="round"')}</button></div>`).join('')}</div>` : '<p class="empty">Games you finish or leave are kept here, up to 60.</p>', (a, v) => {
    const all = store.get('games', []);
    if (a === 'del') { store.set('games', all.filter(g => g.id !== v)); return pastSheet(); }
    const g = all.find(g => g.id === v); if (g.net && g.over) g.net.old = true; hide(); archive(); clearTimeout(cpuTimer); open(g); save(); paint(); cpu();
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
const DO = { invite: inviteSheet, rematch: () => link?.send({ t: 'offer', kind: 'rematch' }), yes: () => link?.send({ t: 'answer', yes: true }), no: () => link?.send({ t: 'answer', yes: false }), new: newSheet, undo, hint: getHint, prev: () => go(ply - 1), next: () => go(ply + 1), last: () => go(G.moves.length), menu: menuSheet, review, here: playFromHere, done: endReview, mistake: () => { const i = nextMistake(ply); if (i) go(i); } };
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) { wake(); DO[b.dataset.do](); } });
$('#moves').addEventListener('click', e => { const b = e.target.closest('[data-ply]'); if (b) go(+b.dataset.ply); });
const scrub = e => { if (progress !== null) return; const r = $('#graph').getBoundingClientRect(); go(Math.round((e.clientX - r.left) / r.width * G.moves.length)); };
$('#graph').addEventListener('pointerdown', e => { try { $('#graph').setPointerCapture(e.pointerId); } catch {} scrub(e); });
$('#graph').addEventListener('pointermove', e => { if (e.buttons) scrub(e); });
document.addEventListener('keydown', e => {
  if (sheet || e.altKey || e.target.closest('textarea,input')) return;
  if (e.key === 'Escape' && finale) { endFinale(); return paint(); }
  if (e.key === 'Escape' && board.querySelector('.promo')) { clearPick(); return paint(); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); return undo(); }
  if (e.ctrlKey || e.metaKey) return;
  const k = { ArrowLeft: DO.prev, ArrowRight: DO.next, Home: () => go(0), End: DO.last, u: undo, h: getHint, n: newSheet, f: () => { G.flip = !G.flip; save(); paint(); } }[e.key];
  if (k && (progress === null || !reviewing)) { e.preventDefault(); k(); }
});
addEventListener('resize', () => paintMoves());
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => theme());

/* Start */
document.documentElement.dataset.board = S.board; theme();
{ const g = store.get('game', null); try { open(g && Array.isArray(g.moves) ? { ...blank(g), ...g } : blank({ mode: S.mode === 'two' ? 'two' : 'cpu', level: S.level })); } catch { open(blank({})); } }
paint(); cpu();
{ const id = Online.code(new URLSearchParams(location.search).get('g') || ''); if (location.search) history.replaceState(null, '', location.pathname); if (id) joinSheet(id); }
if ('serviceWorker' in navigator) {
  if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => toast('Updated · Tap to reload', () => location.reload()), { once: true });
  navigator.serviceWorker.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') r.update().catch(() => {}); })).catch(() => {});
}
