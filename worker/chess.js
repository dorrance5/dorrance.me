/* Online chess: two phones, one game. Each game is one Durable Object (ChessGame), which holds the moves and passes them
   on over WebSockets. Nothing here needs an account: a seat belongs to whoever has its key.
   POST /api/chess            body { side: 0 white | 1 black, hex: the hexagonal board }  -> { id, key }   makes a game, the maker has the first seat
   GET  /api/chess/ID         WebSocket. The page speaks first:
     hello { key?, hex: this page knows the hexagon }   -> state, or open { free, hex } without a seat, or gone
     join             -> seat { key }, then state (the free seat; the page asks for a tap first, since a link preview may run the page)
     move { n, m }    n: how many moves came before, m: like e2e4. A refused move gets the state back with force: true
     resign, offer { kind: undo | draw | rematch }, answer { yes }
   A game is deleted a day after its last move. */
import Chess from '../chess/rules.js';
import Hex from '../chess/hex.js';

const DAY = 24 * 3600 * 1000, ID = /^[a-km-z2-9]{8}$/, ABC = 'abcdefghijkmnopqrstuvwxyz23456789';
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const word = n => { let s = ''; while (s.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n * 2))) if (b < 231 && s.length < n) s += ABC[b % 33]; return s; };

export async function chess(req, env, url) {
  if (!env.CHESS) return json({ error: 'not set up' }, 503);
  const id = url.pathname.replace(/^\/api\/chess\/?/, '').replace(/\/$/, '');
  if (!id) {
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    let side, hex; try { const b = await req.json(); side = b.side === 1 ? 1 : 0; hex = b.hex === true; } catch { return json({ error: 'body' }, 400); }
    const name = word(8), key = word(24);
    const r = await env.CHESS.get(env.CHESS.idFromName(name)).fetch('https://game/new', { method: 'POST', body: JSON.stringify({ key, side, hex }) });
    return r.ok ? json({ id: name, key }) : json({ error: 'busy' }, 503);
  }
  if (!ID.test(id)) return json({ error: 'not found' }, 404);
  if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'websocket' }, 426);
  return env.CHESS.get(env.CHESS.idFromName(id)).fetch(req);
}

export class ChessGame {
  constructor(ctx) {
    this.ctx = ctx; this.g = null; this.pos = null;
    // Answered without waking the game, so an open page costs nothing while nobody moves
    ctx.setWebSocketAutoResponse?.(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.g = await ctx.storage.get('game') || null; });
  }
  // moves always start from the usual position. white: which of the two keys plays White in this round
  async fetch(req) {
    if (new URL(req.url).pathname === '/new') {
      if (this.g) return new Response(null, { status: 409 });
      const { key, side, hex } = await req.json();
      this.g = { keys: [key, null], white: side, hex: !!hex, round: 0, moves: [], over: null, offer: null, last: Date.now() };
      await this.save(true); return new Response('ok');
    }
    if (this.ctx.getWebSockets().length >= 12) return new Response(null, { status: 429 });
    const [page, mine] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(mine); mine.serializeAttachment({ p: -1 });
    return new Response(null, { status: 101, webSocket: page });
  }
  async save(active) {
    if (active) { this.g.last = Date.now(); await this.ctx.storage.setAlarm(this.g.last + DAY); }
    await this.ctx.storage.put('game', this.g);
  }
  async alarm() {
    if (this.g && Date.now() < this.g.last + DAY) return this.ctx.storage.setAlarm(this.g.last + DAY);
    this.g = null; this.pos = null;
    for (const ws of this.ctx.getWebSockets()) { this.say(ws, { t: 'gone' }); try { ws.close(1000, 'gone'); } catch {} }
    await this.ctx.storage.deleteAll();
  }
  say(ws, m) { try { ws.send(JSON.stringify(m)); } catch {} }
  color(p) { return p === this.g.white ? 0 : 1; }
  state(p, on, force) {
    const g = this.g, o = g.offer;
    return { t: 'state', hex: !!g.hex, you: this.color(p), round: g.round, moves: g.moves, over: g.over, full: !!g.keys[1], here: on.has(1 - p), offer: o && { kind: o.kind, mine: o.p === p }, ...(force && { force: true }) };
  }
  tell(except) {
    const all = this.ctx.getWebSockets().filter(w => w !== except), on = new Set(all.map(w => w.deserializeAttachment()?.p));
    for (const w of all) { const { p } = w.deserializeAttachment() || {}; if (p >= 0) this.say(w, this.state(p, on)); }
  }
  back(ws, p) { this.say(ws, this.state(p, new Set(this.ctx.getWebSockets().map(w => w.deserializeAttachment()?.p)), true)); }
  board() {
    if (!this.pos) { this.pos = new (this.g.hex ? Hex : Chess).Position(); for (const m of this.g.moves) this.pos.make(this.pos.find(m)); }
    return this.pos;
  }
  async webSocketMessage(ws, text) {
    let m; try { m = typeof text === 'string' && text.length < 300 ? JSON.parse(text) : null; } catch {}
    if (!m || typeof m !== 'object') return;
    const g = this.g; if (!g) { this.say(ws, { t: 'gone' }); return ws.close(1000, 'gone'); }
    let { p } = ws.deserializeAttachment() || { p: -1 };
    if (m.t === 'hello') {
      p = typeof m.key === 'string' && m.key ? g.keys.indexOf(m.key) : -1;
      if (p < 0) return this.say(ws, { t: 'open', hex: !!g.hex, free: g.keys[1] || g.hex && !m.hex ? null : this.color(1) });   // a page from before the hexagon can't play it
      ws.serializeAttachment({ p }); return this.tell();
    }
    if (m.t === 'join') {
      if (p >= 0) return;
      if (g.keys[1]) return this.say(ws, { t: 'open', free: null });
      const key = word(24); g.keys[1] = key; ws.serializeAttachment({ p: 1 });
      await this.save(true); this.say(ws, { t: 'seat', key, hex: !!g.hex, side: this.color(1) }); return this.tell();
    }
    if (p < 0) return;
    const c = this.color(p);
    if (m.t === 'move') {
      const pos = this.board(), mv = g.over || m.n !== g.moves.length || pos.turn !== c ? undefined : pos.find(m.m);
      if (mv === undefined) return this.back(ws, p);
      pos.make(mv); g.moves.push(pos.uci(mv)); g.offer = null; g.over = pos.result();
      await this.save(true); return this.tell();
    }
    if (m.t === 'resign' && !g.over) { g.over = { winner: c ^ 1, why: 'resign' }; g.offer = null; await this.save(true); return this.tell(); }
    if (m.t === 'offer' && g.keys[1]) {
      const fits = m.kind === 'rematch' ? g.over : !g.over && (m.kind === 'draw' || m.kind === 'undo' && g.moves.length > c);
      if (!fits) return this.back(ws, p);
      if (g.offer && g.offer.p !== p && g.offer.kind === m.kind) return this.accept();   // both asked for the same thing
      if (g.offer) return this.back(ws, p);
      g.offer = { kind: m.kind, p }; await this.save(); return this.tell();
    }
    if (m.t === 'answer' && g.offer) {
      if (m.yes && g.offer.p !== p) return this.accept();
      g.offer = null; await this.save(); return this.tell();   // no, or the asker took it back
    }
  }
  async accept() {
    const g = this.g, { kind, p } = g.offer; g.offer = null;
    if (kind === 'draw') g.over = { winner: null, why: 'agreed' };
    if (kind === 'undo') { const c = this.color(p); do g.moves.pop(); while (g.moves.length % 2 !== c); this.pos = null; }   // back to before the asker's last move
    if (kind === 'rematch') { g.white = 1 - g.white; g.round++; g.moves = []; g.over = null; this.pos = null; }
    await this.save(true); this.tell();
  }
  webSocketClose(ws) { try { ws.close(); } catch {} if (this.g) this.tell(ws); }
  webSocketError(ws) { if (this.g) this.tell(ws); }
}
