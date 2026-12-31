// Drives Chess with touches at the owner's screen sizes. Exits 1 on a failed check or a console error.
//   NODE_PATH=<folder with playwright> node chess/test/flows.cjs [folder for screenshots]
const { webkit } = require('playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { duo } = require('../../test/devices.cjs');
const root = path.join(__dirname, '..', '..'), out = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
let bump = null, failed = 0, done = 0;
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f); if (bump && p === '/chess/sw.js') b = b.toString().replace(/chess-v\d+/, bump);
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(b);
});
const check = (n, ok, info) => { done++; if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${ok || info === undefined ? '' : ': ' + JSON.stringify(info)}`); };
(async () => {
  if (out) fs.mkdirSync(out, { recursive: true });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/chess/`, browser = await webkit.launch(), errors = [];
  const page = async ({ size = duo.closed, sw = false, game, set, ctx } = {}) => {
    const c = ctx || await browser.newContext({ viewport: size, isMobile: true, hasTouch: true, serviceWorkers: sw ? 'allow' : 'block', permissions: ['clipboard-read', 'clipboard-write'] });
    const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
    await p.addInitScript(o => { if (sessionStorage.t) return; sessionStorage.t = 1; for (const k in o) if (o[k]) localStorage['chess.' + k] = JSON.stringify(o[k]); }, { game, set });
    await p.goto(url); await p.waitForSelector('.pcs svg'); return p;
  };
  const tap = (p, ...l) => l.reduce((a, s) => a.then(() => p.tap(`[data-sq=${s}]`)), Promise.resolve());
  const moves = p => p.evaluate(() => T.slice(1).map(t => t.san).join(' ')), say = p => p.innerText('#say');
  const two = (m, o) => ({ moves: m ? m.split(' ') : [], mode: 'two', level: 2, side: 0, ...o });
  // every piece stands on its square, once the slides are over
  const tidy = async p => { await p.waitForTimeout(330); return p.evaluate(() => { const b = board.getBoundingClientRect(), w = b.width * cw / 100, h = b.height * ch / 100, t = T[ply].board; let n = 0; for (const x of t) if (x) n++;
    return layer.children.length === n && els.size === n && [...els].every(([s, e]) => { const r = e.el.getBoundingClientRect(), [x, y] = xy(s); return e.p === t[s] && Math.abs(r.left - b.left - x * w) < 1.5 && Math.abs(r.top - b.top - y * h) < 1.5; }); }); };
  const touch = async (p, from, to, end = true) => { const c = await p.context().newCDPSession(p), at = s => p.$eval(`[data-sq=${s}]`, e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }), a = await at(from), b = await at(to);
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] }); for (let i = 1; i <= 6; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * i / 6, y: a.y + (b.y - a.y) * i / 6 }] }); if (end) await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); return c; };
  const shot = async (p, n) => out && (await p.waitForTimeout(400), p.screenshot({ path: path.join(out, n + '.png') }));
  const reviewed = p => p.waitForFunction(() => reviewing && progress === null, null, { timeout: 30000 });

  const jobs = {
    async play() {
      const p = await page({ game: two('') });
      await tap(p, 'e2'); check('a tap shows the legal moves', await p.$$eval('.sq.go', l => l.map(e => e.dataset.sq).sort().join()) === 'e3,e4');
      await tap(p, 'd2'); check('a tap on another piece picks that one', await p.$$eval('.sq.go', l => l.map(e => e.dataset.sq).sort().join()) === 'd3,d4');
      await tap(p, 'd2'); check('a second tap lets go', !(await p.$$('.sq.go')).length);
      await tap(p, 'e2', 'e4', 'e7', 'e5'); check('taps move for both sides', await moves(p) === 'e4 e5');
      await touch(p, 'g1', 'f3'); check('a piece can be dragged', await moves(p) === 'e4 e5 Nf3' && await tidy(p));
      await touch(p, 'b8', 'b5'); check('a drag to a wrong square goes back', await moves(p) === 'e4 e5 Nf3' && await tidy(p));
      const c = await touch(p, 'b8', 'c6', false); check('the dragged piece lifts above the finger', await p.$eval('.lift.touch', e => !!e)); await shot(p, 'drag'); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      check('the opening has a name', /Open Game/.test(await say(p)), await say(p));
      await tap(p, 'f1', 'c4', 'g8', 'f6', 'e1', 'g1'); check('castling moves king and rook', /O-O$/.test(await moves(p)) && await tidy(p));
      await p.reload(); await p.waitForSelector('.pcs svg'); check('the game is still there after a reload', /O-O$/.test(await moves(p)) && await tidy(p));
      await p.tap('[data-do=undo]'); await p.tap('[data-do=undo]'); check('undo takes back one move at a time', await moves(p) === 'e4 e5 Nf3 Nc6 Bc4' && await tidy(p));
      for (let i = 0; i < 5; i++) await p.tap('[data-do=prev]'); check('Back walks to the start', await p.evaluate(() => ply) === 0 && await tidy(p));
      await tap(p, 'e2'); check('an earlier move cannot be played over by accident', !(await p.$$('.sq.go')).length && await p.isVisible('#toast.on'));
      await p.tap('[data-do=next]'); await p.tap('[data-do=here]'); check('Play from here drops the later moves', await moves(p) === 'e4' && await tidy(p));
      await p.keyboard.press('Shift'); await p.evaluate(() => { sqEls.get(focusSq = 0x60).focus(); }); for (const k of ['Enter', 'ArrowDown', 'ArrowDown', 'Enter']) await p.keyboard.press(k); check('the keyboard can play', await moves(p) === 'e4 a5', await moves(p));
    },
    async special() {
      let p = await page({ game: two('', { start: '4k3/P7/8/8/8/8/7p/4K1N1 w - - 0 1' }) });
      await tap(p, 'a7', 'a8'); check('a pawn on the last row asks what it becomes', (await p.$$('.promo button')).length === 4); await shot(p, 'promotion');
      await p.tap('.veil'); check('the question can be left', !(await p.$('.promo')) && await moves(p) === '');
      await tap(p, 'a7', 'a8'); await p.tap('.promo [aria-label=knight]'); check('it becomes a knight', await moves(p) === 'a8=N' && await tidy(p));
      await touch(p, 'h2', 'g1'); await p.tap('.promo [aria-label=queen]'); check('black takes and becomes a queen by dragging', await moves(p) === 'a8=N hxg1=Q+' && await tidy(p), await moves(p));
      await p.tap('[data-do=undo]'); check('undo gives the pawn back', await tidy(p));
      p = await page({ game: two('e2e4 a7a6 e4e5 d7d5') }); await tap(p, 'e5', 'd6'); check('en passant removes the pawn', /exd6$/.test(await moves(p)) && await tidy(p));
      p = await page({ game: two('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6') }); await tap(p, 'h5', 'f7'); check('checkmate is announced', /Checkmate\. White wins/.test(await say(p)), await say(p)); await p.waitForSelector('.finale.open .fin-acts .pill'); check('the banner opens clear of the beaten king and shows who gives mate', await p.evaluate(() => { const b = document.querySelector('.band').getBoundingClientRect(), k = sqEls.get(live.kings[1]).getBoundingClientRect(), w = document.querySelector('.words strong'); return (b.top >= k.bottom || b.bottom <= k.top) && document.querySelectorAll('.beams path').length === 1 && w.getBoundingClientRect().right <= b.right && /White wins in 4 moves/.test(document.querySelector('.words').innerText); })); await p.waitForTimeout(500); await shot(p, 'mate');
      await p.tap('.finale', { position: { x: 60, y: 60 } }); check('a tap on the board closes it, and the buttons go below', !(await p.$('.finale')) && (await p.$$('#acts .pill')).length === 2); await p.reload(); await p.waitForSelector('.pcs svg'); await p.waitForTimeout(300); check('it does not play again later', !(await p.$('.finale')));
      await p.tap('[data-do=review]'); await reviewed(p); check('the review finds the blunder and the better move', /Blunder.*Best was/s.test(await say(p)) && await p.evaluate(() => ply) === 6 && await p.$eval('#arrows', e => !!e.innerHTML), await say(p));
      check('both players get an accuracy', (await p.$$eval('.acc b', l => l.map(e => parseInt(e.textContent)))).every(n => n >= 0 && n <= 100)); await shot(p, 'review');
      const r = await (await p.$('#graph')).boundingBox(); await p.touchscreen.tap(r.x + 2, r.y + 20); check('the graph moves through the game', await p.evaluate(() => ply) === 0);
      await p.tap('[data-do=done]'); check('Done goes back to the end', /Checkmate/.test(await say(p)));
      p = await page({ game: two('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1'), set: { turn: true } }); check('the board turns to the side to move', await p.evaluate(() => flipped())); await tap(p, 'f6', 'g8'); check('threefold repetition is a draw', /Draw.*three times/s.test(await say(p)));
      p = await page({ game: two('', { start: '7k/8/5K2/6Q1/8/8/8/8 w - - 0 1' }) }); await tap(p, 'g5', 'g6'); check('stalemate is a draw', /Stalemate/.test(await say(p))); await p.waitForSelector('.finale.open'); await shot(p, 'draw');
    },
    async computer() {
      const p = await page();
      await p.tap('[data-do=new]'); await p.tap('[data-a=level][data-v="3"]'); await shot(p, 'new'); await p.tap('[data-a=side][data-v=b]'); await p.tap('[data-a=start]');
      await p.waitForFunction(() => G.moves.length === 1); check('the computer opens as White, and Black sits below', await p.evaluate(() => flipped() && G.side === 1) && await tidy(p));
      check('there is nothing of yours to undo yet', await p.isDisabled('[data-do=undo]'));
      await tap(p, 'e7', 'e5'); await p.waitForFunction(() => G.moves.length === 3); check('it answers', true);
      await p.tap('[data-do=undo]'); check('undo takes back its move and yours', await p.evaluate(() => G.moves.length) === 1 && await tidy(p));
      await p.tap('[data-do=hint]'); await p.waitForFunction(() => hint); check('a hint names a move and draws it', /Try/.test(await say(p)) && await p.$eval('#arrows', e => !!e.innerHTML)); await shot(p, 'hint');
      await tap(p, 'e7', 'e5'); await p.tap('[data-do=undo]'); await p.waitForTimeout(900); check('undo while it thinks stops it', await p.evaluate(() => G.moves.length) === 1);
      await p.tap('[data-do=menu]'); await p.tap('[data-a=resign]'); await p.tap('[data-a=yes]'); check('resigning ends the game', /computer wins/.test(await say(p)), await say(p));
      check('the result is counted once', await p.evaluate(() => localStorage['chess.rec']) === '{"3":[0,0,1]}'); await p.tap('[data-do=new]'); check('the record shows by the level', /0 won, 0 drawn, 1 lost/.test(await p.innerText('#lvNote')));
      await p.tap('[data-a=side][data-v=w]'); await p.tap('[data-a=level][data-v="8"]'); await p.tap('[data-a=start]'); await tap(p, 'a2', 'a3'); await p.waitForFunction(() => G.moves.length === 2, null, { timeout: 8000 }); check('full strength answers in time', true);
    },
    async files() {
      const p = await page({ game: two('e2e4 e7e5 g1f3') });
      await p.tap('[data-do=menu]'); await p.tap('[data-a=copy]'); const pgn = await p.evaluate(() => navigator.clipboard.readText()); check('Copy game gives a PGN', /1\. e4 e5 2\. Nf3 \*/.test(pgn), pgn);
      const paste = async t => { await p.tap('[data-do=menu]'); await p.tap('[data-a=paste]'); await p.fill('#pgn', t); await p.tap('[data-a=open]'); };
      await paste('1. e4 e5 2. Ke3'); check('a bad move is named', /Ke3.*move 2/.test(await p.innerText('.err')), await p.innerText('.err')); await p.tap('dialog [data-x]');
      await paste('[White "Morphy <b>"]\n[Black "Duke"]\n1. e4 e5 2. Nf3 d6 1-0'); check('a pasted game opens with its names', await moves(p) === 'e4 e5 Nf3 d6' && /Morphy <b>/.test(await p.innerText('#near')) && /Morphy <b> wins/.test(await say(p)), await say(p));
      await paste('4k3/8/8/8/8/8/8/4K2R w K - 0 1'); await tap(p, 'e1', 'g1'); check('a pasted position can be played', /^O-O/.test(await moves(p)));
      await p.tap('[data-do=menu]'); await p.tap('[data-a=past]'); await shot(p, 'past'); check('earlier games are kept', (await p.$$('dialog [data-a=open]')).length === 2);
      await p.tap('dialog [data-a=del]'); check('one can be deleted', (await p.$$('dialog [data-a=open]')).length === 1); await p.tap('dialog [data-a=open]'); check('and opened again', await moves(p) === 'e4 e5 Nf3' && await tidy(p));
      await p.tap('[data-do=menu]'); await p.tap('dialog [data-a=set]'); await p.tap('[data-a=theme][data-v=dark]'); await p.tap('[data-a=board][data-v=sea]'); await p.tap('[data-v=coords]'); await shot(p, 'settings');
      check('settings work at once', await p.evaluate(() => document.documentElement.dataset.mode === 'dark' && document.documentElement.dataset.board === 'sea' && board.classList.contains('nocoord')));
      await p.reload(); await p.waitForSelector('.pcs svg'); check('and stay', await p.evaluate(() => document.documentElement.dataset.mode === 'dark' && document.documentElement.dataset.board === 'sea'));
      const q = await page({ game: { moves: ['e2e4', 'zz'], mode: 'two' } }); check('damaged saved moves are cut off, not fatal', await moves(q) === 'e4');
    },
    async sizes() {
      const g = two('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 f6d5 g5f7 e8f7 d1f3 f7e6 b1c3 c6b4');
      for (const [n, size] of [...Object.entries(duo), ['small phone', { width: 320, height: 568 }], ['desktop', { width: 1280, height: 800 }], ['phone sideways', { width: 844, height: 390 }]]) {
        const p = await page({ size, game: g });
        const bad = async () => p.evaluate(() => { const o = [], b = [...document.querySelectorAll('#board,#far,#near,#status,#moves,#graph,#bar,#bar button')].filter(e => e.offsetParent && e.getClientRects().length).map(e => [e.id || e.dataset.do, e.getBoundingClientRect(), e]);
          for (const [k, r] of b) if (r.left < -.5 || r.top < -.5 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5) o.push(k + ' off screen');
          for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const [k, r, e] = b[i], [l, q, f] = b[j]; if (e.contains(f) || f.contains(e)) continue; if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1) o.push(k + ' over ' + l); }
          for (const e of document.querySelectorAll('#say,.who')) if (e.scrollHeight > e.clientHeight + 2) o.push('cut text: ' + e.innerText); return o; });
        let b = await bad(); check(`${n}: everything fits`, !b.length, b); const w = (await (await p.$('#board')).boundingBox()).width; check(`${n}: the board is as big as it can be`, w >= Math.min(size.width, size.height) * .55 && (size.width > size.height || w >= Math.min(size.width - 100, size.height - 215)), w);
        await shot(p, n.replace(' ', '-')); await p.evaluate(() => review()); await reviewed(p); b = await bad(); check(`${n}: the review fits`, !b.length, b); await shot(p, n.replace(' ', '-') + '-review');
        await p.tap('[data-do=done]'); await p.tap('[data-do=menu]'); await p.waitForTimeout(350); const d = await (await p.$('dialog')).boundingBox(); check(`${n}: the menu fits`, d.x >= 0 && d.y >= 0 && d.y + d.height <= size.height + 1 && d.x + d.width <= size.width + 1, d); await p.context().close();
      }
    },
    async peek() {
      const go = p => p.$$eval('.sq.go', l => l.map(e => e.dataset.sq).sort().join()), red = p => p.$eval('#board', e => e.classList.contains('peek'));
      let p = await page({ game: two('e2e4 d7d5'), set: { dots: false } });
      await tap(p, 'd8'); check('a tap on the other side shows its moves', await go(p) === 'd6,d7' && await red(p) && /Black queen/.test(await say(p)), await go(p));
      await tap(p, 'd6'); check('and moves nothing', await p.evaluate(() => G.moves.length === 2 && live.turn === 0 && !pickedOn));
      await tap(p, 'd8', 'd8'); check('a second tap lets go', !(await go(p))); await tap(p, 'a8'); check('a piece that is shut in says so', /no move/.test(await say(p)));
      await tap(p, 'd5'); check('a pawn shows what it could take', await go(p) === 'd4,e4'); await tap(p, 'e4'); check('then your own piece is picked', await go(p) === 'd5,e5' && !(await red(p))); await tap(p, 'd5'); check('and a tap still takes', await moves(p) === 'e4 d5 exd5');
      await p.context().close(); p = await page({ game: two('e2e4', { mode: 'cpu', level: 8 }) }); const see = await p.evaluate(() => { const a = [[canPeek(R.square('d2')), canPeek(R.square('d7'))]]; stopEngine(); live.makeNull(); a.push([canPeek(R.square('d2')), canPeek(R.square('d7'))]); live.unmakeNull(); return a.join(); }); check('against the computer only its pieces show red, on both turns', see === 'false,true,false,true', see);
      await p.context().close(); p = await page({ game: two('e2e4 e7e5 d1h5 b8c6 h5f7') }); await tap(p, 'f7'); check('the king is never a place to go', !(await go(p)).includes('e8') && (await go(p)).includes('d7')); await p.context().close();
      p = await page({ game: two('f5f6', { hex: true, start: require('../hex.js').START }) }); await tap(p, 'e1'); await p.waitForTimeout(50); const mv = await go(p); check('it works on the hexagon', await red(p) && mv.length > 0, mv); await shot(p, 'peek-hex'); check('and the position is untouched', await p.evaluate(() => { const q = new Hex.Position(live.fen()); return q.h1 === live.h1 && q.h2 === live.h2 && live.undoStack.length === 1; })); await tap(p, 'g7', 'g5'); check('and play goes on', (await moves(p)).split(' ').length === 2); await p.context().close();
    },
    async hexagon() {
      const p = await page({ game: two('e2e4') });
      await p.tap('[data-do=new]'); check('the how-to is only there for the hexagon', !(await p.isVisible('.how'))); await p.tap('[data-a=hex][data-v=true]'); await shot(p, 'hex-new'); await p.tap('.how'); await shot(p, 'hex-how'); await p.tap('[data-a=back]');
      await p.tap('[data-v=two]'); await p.tap('[data-a=start]'); check('the hexagon has 91 cells and 36 pieces, all in place', await p.evaluate(() => sqEls.size === 91 && els.size === 36) && await tidy(p)); await shot(p, 'hex-start');
      const wrong = await p.evaluate(() => { const b = board.getBoundingClientRect(), o = []; for (const [s, e] of sqEls) { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; for (const [i, j] of [[0, 0], [.42, 0], [-.42, 0], [.2, .4], [-.2, -.4]]) if (squareAt({ clientX: x + i * r.width, clientY: y + j * r.height }) !== s) o.push(R.name(s)); } if (squareAt({ clientX: b.left + 3, clientY: b.top + 3 }) !== -1) o.push('corner'); return o; }); check('every cell answers over its whole hexagon', !wrong.length, wrong);
      const go = () => p.$$eval('.sq.go', l => l.map(e => e.dataset.sq).sort().join()); await tap(p, 'e4'); check('a pawn may go one or two', await go() === 'e5,e6'); await tap(p, 'e6'); await tap(p, 'd9'); check('the knight has its moves', (await go()).split(',').length === 4, await go()); await tap(p, 'd9');
      await tap(p, 'g7', 'g5'); await touch(p, 'd1', 'f4'); check('a piece can be dragged there too', /f4/.test(await moves(p)) && await tidy(p), await moves(p)); await shot(p, 'hex-play');
      await p.tap('[data-do=undo]'); check('undo', await tidy(p)); await p.evaluate(() => { G.flip = true; save(); paint(); }); check('turned round', await tidy(p)); await tap(p, 'g1'); check('taps fit the turned board', await p.evaluate(() => picked === R.square('g1') && pickedOn)); await p.reload(); await p.waitForSelector('.pcs svg'); check('it is kept', await p.evaluate(() => G.hex && sqEls.size === 91 && G.moves.length === 2));
      await p.tap('[data-do=menu]'); await p.tap('[data-a=copy]'); const pgn = await p.evaluate(() => navigator.clipboard.readText()); check('it copies as PGN', /Variant "Glinski"/.test(pgn), pgn);
      await p.tap('[data-do=new]'); await p.tap('[data-a=hex][data-v=false]'); await p.tap('[data-a=start]'); check('a square game after it', await p.evaluate(() => sqEls.size) === 64 && await tidy(p)); await p.tap('[data-do=menu]'); await p.tap('[data-a=past]'); check('Past games names the hexagon', /hexagon/.test(await p.innerText('dialog'))); await p.tap('dialog [data-a=open]'); check('and opens it', await p.evaluate(() => sqEls.size) === 91 && await tidy(p));
      await p.tap('[data-do=menu]'); await p.tap('[data-a=paste]'); await p.fill('#pgn', pgn); await p.tap('dialog .big'); check('a pasted hexagon game opens', await p.evaluate(() => G.hex && G.moves.length === 2));
      const paste = async f => { await p.tap('[data-do=menu]'); await p.tap('[data-a=paste]'); await p.fill('#pgn', f); await p.tap('dialog .big'); };
      await paste('1/k2/3P1/7/9/11/11/11/11/11/6K4 w - - 0 1'); await tap(p, 'g9', 'g10'); const box = await (await p.$('.promo')).boundingBox(), bb = await (await p.$('#board')).boundingBox(); check('the choice of a piece fits', box.y >= bb.y - 1 && box.y + box.height <= bb.y + bb.height + 1); await shot(p, 'hex-promo'); await p.tap('.promo button'); check('a pawn turns into a queen', /g10=Q/.test(await moves(p)), await moves(p));
      await paste('k/3/2K2/7/9/11/11/11/11/11/4Q6 w - - 0 1'); await tap(p, 'e1', 'e9'); await p.waitForSelector('.finale.open'); check('checkmate', /Checkmate/.test(await p.innerText('.words'))); await shot(p, 'hex-mate');
      const stale = await p.evaluate(() => { for (const a of ['e1', 'd4', 'f3', 'c2', 'h2', 'a3']) for (const k of Hex.CELLS) { const x = new Hex.Position('k/3/5/7/9/11/11/11/11/11/11 w - - 0 1'); if (k === x.kings[1] || k === R.square(a)) continue; x.put(k, 6); x.kings[0] = k; x.put(R.square(a), 5); if (Hex.fenProblem(x.fen())) continue; for (const m of x.moves()) { x.make(m); const r = x.result(); x.unmake(); if (r?.why === 'stalemate') return [x.fen(), x.name(Hex.from(m)), x.name(Hex.to(m))]; } } }); await paste(stale[0]); await tap(p, stale[1], stale[2]); check('stalemate gives three quarters', /Stalemate. White gets ¾/.test(await say(p)), await say(p)); await p.waitForSelector('.finale.open'); await shot(p, 'hex-stalemate');
      const c = await page({ size: duo.openSideways, game: two('', { mode: 'cpu', level: 3, hex: true, start: require('../hex.js').START }) }); await tap(c, 'f5', 'f6'); await c.waitForFunction(() => G.moves.length === 2, null, { timeout: 15000 }); check('the computer answers on the hexagon', true); await c.tap('[data-do=hint]'); await c.waitForFunction(() => hint, null, { timeout: 5000 }); await shot(c, 'hex-hint'); const h = await c.evaluate(() => R.squares(hint).map(R.name)); await tap(c, ...h); await c.waitForFunction(() => G.moves.length === 4, null, { timeout: 15000 }); await c.evaluate(() => { resign(); }); await c.evaluate(() => review()); await reviewed(c); check('and the review works', await c.evaluate(() => G.review.w.length === 5 && accuracy(0) !== null)); await shot(c, 'hex-review'); check('its results are kept apart', await c.evaluate(() => { const r = store.get('rec', {}); return !!r.hex3 && !r[3]; }));
      for (const [n, size] of [...Object.entries(duo), ['small phone', { width: 320, height: 568 }], ['phone', { width: 393, height: 750 }], ['phone sideways', { width: 844, height: 390 }], ['whole screen', { width: 466, height: 678 }]]) { const q = await page({ size, game: two('', { hex: true, start: require('../hex.js').START }) }); const bad = await q.evaluate(() => { const l = ['board', 'far', 'near', 'status', 'moves', 'bar'].map(i => [i, document.getElementById(i).getBoundingClientRect()]), o = []; for (const [i, r] of l) { if (r.left < -.5 || r.top < -.5 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5) o.push(i + ' off'); for (const [j, s] of l) if (i < j && Math.min(r.right, s.right) - Math.max(r.left, s.left) > 1 && Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 1) o.push(i + ' over ' + j); } return o; }); check(`${n}: the hexagon fits`, !bad.length, bad); await q.context().close(); }
    },
    async offline() {
      const p = await page({ sw: true }); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller); await p.reload(); await p.waitForSelector('.pcs svg');
      await p.context().setOffline(true); await p.reload(); await p.waitForSelector('.pcs svg'); await tap(p, 'e2', 'e4'); await p.waitForFunction(() => G.moves.length === 2); check('it opens and plays with no network', true); await p.context().setOffline(false);
      bump = 'chess-v999'; await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())); await p.waitForSelector('#toast.tap', { timeout: 10000 }); check('an update says so', /Tap to reload/.test(await p.innerText('#toast')));
      await p.tap('#toast'); await p.waitForSelector('.pcs svg'); check('and the game is kept', await p.evaluate(() => G.moves.length) === 2);
    }
  };
  const run = async n => { try { await jobs[n](); } catch (e) { check(`${n} ran to its end`, false, e.message.slice(0, 400)); } };
  await Promise.all([(async () => { await run('play'); await run('special'); })(), (async () => { await run('computer'); await run('files'); })(), run('sizes'), run('hexagon'), run('peek')]); await run('offline');
  check('no errors on the page', !errors.filter(e => !/ERR_INTERNET_DISCONNECTED/.test(e)).length, errors);
  await browser.close(); server.close(); console.log(`\n${done - failed}/${done} checks passed`); process.exit(failed ? 1 : 0);
})();
