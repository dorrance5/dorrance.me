// The online chess game object, with a stand-in for Cloudflare's storage and sockets
import test from 'node:test';
import assert from 'node:assert/strict';
import { chess, ChessGame } from '../chess.js';

globalThis.WebSocketRequestResponsePair ??= class {};
async function game(side = 0, hex) {
  const store = new Map(), socks = []; let alarm = null;
  const ctx = { setWebSocketAutoResponse() {}, blockConcurrencyWhile: f => f(), getWebSockets: () => socks.filter(s => s.open),
    storage: { get: async k => structuredClone(store.get(k)), put: async (k, v) => void store.set(k, structuredClone(v)), setAlarm: async t => void (alarm = t), deleteAll: async () => store.clear() } };
  let g = new ChessGame(ctx); await 0;
  await g.fetch(new Request('https://game/new', { method: 'POST', body: JSON.stringify({ key: 'maker', side, hex }) }));
  const sock = () => { const s = { open: true, a: { p: -1 }, got: [], send: m => s.got.push(JSON.parse(m)), close: () => { s.open = false; }, serializeAttachment: a => { s.a = a; }, deserializeAttachment: () => s.a,
    say: async m => { await g.webSocketMessage(s, JSON.stringify(m)); return s.got.at(-1); }, get last() { return s.got.at(-1); } }; socks.push(s); return s; };
  return { sock, store, alarm: () => alarm, get g() { return g; }, sleep: async () => { g = new ChessGame(ctx); await 0; await 0; } };
}
async function pair(side) {
  const t = await game(side), a = t.sock(), b = t.sock();
  await a.say({ t: 'hello', key: 'maker' }); await b.say({ t: 'hello' }); await b.say({ t: 'join' });
  return { t, a, b, w: side ? b : a, k: side ? a : b, key: b.got.find(m => m.t === 'seat').key };
}
const play = async (w, k, list) => { let n = 0; for (const m of list.split(' ')) await (n % 2 ? k : w).say({ t: 'move', n: n++, m }); };

test('the maker sits, a guest sees the free seat, joins, and a third is turned away', async () => {
  const t = await game(1), a = t.sock(), b = t.sock(), c = t.sock();
  assert.deepEqual([(await a.say({ t: 'hello', key: 'maker' })).you, a.last.full], [1, false]);
  assert.deepEqual(await b.say({ t: 'hello' }), { t: 'open', hex: false, free: 0 });
  assert.equal(t.g.g.keys[1], null, 'looking does not take the seat');
  assert.equal((await b.say({ t: 'join' })).you, 0); assert.equal(a.last.full && a.last.here, true);
  assert.equal((await c.say({ t: 'hello' })).free, null); assert.equal((await c.say({ t: 'join' })).free, null);
  assert.ok(!JSON.stringify(a.got).includes(t.g.g.keys[1]), 'no player sees the other key');
  await c.say({ t: 'move', n: 0, m: 'e2e4' }); assert.equal(t.g.g.moves.length, 0);
});
test('a game on the hexagon', async () => {
  const t = await game(0, true), a = t.sock(), b = t.sock(); await a.say({ t: 'hello', key: 'maker', hex: true });
  assert.equal((await b.say({ t: 'hello' })).free, null, 'an older page is not let in');
  assert.deepEqual(await b.say({ t: 'hello', hex: true }), { t: 'open', hex: true, free: 1 }); await b.say({ t: 'join' }); assert.equal(b.last.hex, true);
  await play(a, b, 'f5f6 b7b5 f1l4'); assert.equal(t.g.g.moves.length, 2, 'the bishop is blocked'); assert.equal(a.last.force, true);
  await t.sleep(); await a.say({ t: 'move', n: 2, m: 'd1f4' }); assert.deepEqual(b.last.moves, ['f5f6', 'b7b5', 'd1f4']);
});
test('moves reach both, wrong ones come back', async () => {
  const { t, w, k } = await pair(1);
  await w.say({ t: 'move', n: 0, m: 'e2e4' }); assert.deepEqual(k.last.moves, ['e2e4']);
  for (const [s, m] of [[w, { n: 1, m: 'd2d4' }], [k, { n: 1, m: 'e7e4' }], [k, { n: 0, m: 'e7e5' }], [k, { n: 1, m: null }], [k, { n: 1 }]]) { assert.equal((await s.say({ t: 'move', ...m })).force, true); assert.equal(t.g.g.moves.length, 1); }
  for (const x of ['', 'null', '[]', '{', '5', 'x'.repeat(400)]) await t.g.webSocketMessage(k, x);
  await t.sleep(); await k.say({ t: 'move', n: 1, m: 'e7e5' }); assert.deepEqual(w.last.moves, ['e2e4', 'e7e5']);
});
test('mate ends it, and a rematch swaps the colors', async () => {
  const { t, a, b } = await pair(0); await play(a, b, 'f2f3 e7e5 g2g4 d8h4');
  assert.deepEqual(a.last.over, { winner: 1, why: 'checkmate' });
  assert.equal((await a.say({ t: 'move', n: 4, m: 'e2e4' })).force, true);
  await a.say({ t: 'offer', kind: 'rematch' }); assert.deepEqual(b.last.offer, { kind: 'rematch', mine: false });
  await b.say({ t: 'answer', yes: true }); assert.deepEqual([a.last.you, b.last.you, a.last.round, a.last.moves.length, a.last.over], [1, 0, 1, 0, null]);
  await b.say({ t: 'move', n: 0, m: 'd2d4' }); assert.equal(t.g.g.moves.length, 1);
});
test('undo, draw and resign', async () => {
  const { t, a, b } = await pair(0);
  assert.equal((await b.say({ t: 'offer', kind: 'undo' })).force, true, 'nothing to take back');
  await play(a, b, 'e2e4 e7e5 g1f3');
  await a.say({ t: 'offer', kind: 'undo' }); await a.say({ t: 'answer', yes: true }); assert.equal(t.g.g.moves.length, 3, 'you cannot say yes to yourself'); assert.equal(a.last.offer, null);
  await a.say({ t: 'offer', kind: 'undo' }); await b.say({ t: 'answer', yes: true }); assert.deepEqual(a.last.moves, ['e2e4', 'e7e5']);
  await a.say({ t: 'offer', kind: 'undo' }); await b.say({ t: 'answer', yes: true }); assert.deepEqual(a.last.moves, []);
  await play(a, b, 'e2e4'); await b.say({ t: 'offer', kind: 'undo' }); assert.equal(b.last.force, true);
  await b.say({ t: 'offer', kind: 'draw' }); await b.say({ t: 'move', n: 1, m: 'e7e5' }); assert.equal(a.last.offer, null, 'a move ends an offer');
  await a.say({ t: 'offer', kind: 'draw' }); await b.say({ t: 'offer', kind: 'draw' }); assert.deepEqual(a.last.over, { winner: null, why: 'agreed' });
  const q = await pair(0); await q.b.say({ t: 'resign' }); assert.deepEqual(q.a.last.over, { winner: 0, why: 'resign' });
});
test('leaving and coming back', async () => {
  const { t, a, b, key } = await pair(0); await play(a, b, 'e2e4'); b.open = false; t.g.webSocketClose(b); assert.equal(a.last.here, false);
  const b2 = t.sock(), s = await b2.say({ t: 'hello', key }); assert.deepEqual([s.you, s.moves, s.here, a.last.here], [1, ['e2e4'], true, true]);
});
test('a game is deleted a day after its last move', async () => {
  const { t, a, b } = await pair(0), now = Date.now, t0 = now(), H = 3600e3;
  try {
    Date.now = () => t0 + 20 * H; await a.say({ t: 'move', n: 0, m: 'e2e4' }); assert.equal(t.alarm(), t0 + 44 * H);
    Date.now = () => t0 + 24 * H; await t.g.alarm(); assert.ok(t.store.size); assert.equal(t.alarm(), t0 + 44 * H);
    Date.now = () => t0 + 44 * H; await t.g.alarm(); assert.equal(t.store.size, 0); assert.equal(a.last.t, 'gone'); assert.equal(b.open, false);
    assert.equal((await t.sock().say({ t: 'hello', key: 'maker' })).t, 'gone');
  } finally { Date.now = now; }
});
test('the routes', async () => {
  const made = [], env = { CHESS: { idFromName: n => n, get: n => ({ fetch: async (u, o) => { made.push([n, o && JSON.parse(o.body)]); return new Response('ok'); } }) } };
  const go = (m, p, body, h) => { const r = new Request('https://dorrance.me/api/chess' + p, { method: m, body, headers: h }); return chess(r, env, new URL(r.url)); };
  const r = await (await go('POST', '', '{"side":1}')).json(); assert.match(r.id, /^[a-km-z2-9]{8}$/); assert.equal(made[0][0], r.id); assert.deepEqual(made[0][1], { key: r.key, side: 1, hex: false });
  assert.equal((await go('GET', '')).status, 405); assert.equal((await go('POST', '', 'x')).status, 400); assert.equal((await go('GET', '/abc')).status, 404); assert.equal((await go('GET', '/' + r.id)).status, 426);
  assert.equal((await chess(new Request('https://x/api/chess'), {}, new URL('https://x/api/chess'))).status, 503);
});
