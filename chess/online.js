// The connection to an online game (worker/chess.js). No page code: app.js gives the callbacks.
// It keeps trying while the page shows, because a phone drops the connection whenever the app goes to the background.
(function (root) {
'use strict';
const API = '/api/chess', LINK = /(?:^|[?&/#=\s])([a-km-z2-9]{8})\/?$/;
async function create(side, hex) {
  const r = await fetch(API, { method: 'POST', body: JSON.stringify({ side, hex }) });
  if (!r.ok) throw new Error('status ' + r.status);
  const g = await r.json(); if (!g.id || !g.key) throw new Error('answer'); return g;
}
const url = id => `${location.origin}/chess/?g=${id}`;
// The game's code from a pasted link or the code alone
const code = text => LINK.exec(text.trim().toLowerCase().replace(/&.*$/, ''))?.[1] || null;
// on: { message(m, first), status(up) }. first: the first state since connecting.
function connect(id, key, on) {
  let ws = null, tries = 0, timer = 0, beat = 0, late = 0, ended = false, first = true, up = false;
  const status = v => { if (v !== up) { up = v; on.status?.(v); } };
  const lost = () => { clearInterval(beat); clearTimeout(late); if (ws) { ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(); } catch {} ws = null; } status(false); if (!ended && !document.hidden) { clearTimeout(timer); timer = setTimeout(open, Math.min(15000, 700 * 2 ** tries++)); } };
  const ping = () => { if (ws?.readyState !== 1) return; ws.send('ping'); clearTimeout(late); late = setTimeout(lost, 6000); };
  function open() {
    clearTimeout(timer); if (ws || ended) return; first = true;
    ws = new WebSocket(`${location.protocol === 'http:' ? 'ws' : 'wss'}://${location.host}${API}/${id}`);
    late = setTimeout(lost, 10000);
    ws.onopen = () => { ws.send(JSON.stringify({ t: 'hello', hex: true, ...(key && { key }) })); beat = setInterval(ping, 25000); };
    ws.onmessage = e => { clearTimeout(late); if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch { return; } tries = 0; status(true); const f = first; if (m.t === 'state') first = false; if (m.t === 'gone') close(); on.message(m, f); };
    ws.onclose = ws.onerror = lost;
  }
  const seen = () => { if (ended || document.hidden) return; if (ws?.readyState === 1) ping(); else if (!ws) { tries = 0; open(); } };
  function close() { ended = true; clearTimeout(timer); lost(); document.removeEventListener('visibilitychange', seen); removeEventListener('online', seen); }
  document.addEventListener('visibilitychange', seen); addEventListener('online', seen); open();
  return { id, close, get up() { return up; }, send: m => { if (!up || ws?.readyState !== 1) return false; ws.send(JSON.stringify(m)); return true; } };
}
root.Online = { create, url, code, connect };
})(self);
