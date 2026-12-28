// The page: draws the world, takes the fingers, keeps the tray. The world is in sim.js, the materials in engine/ (see README.md).
// Free software under the GNU General Public License, version 3 or later. See LICENSE.
startSand();
const $ = id => document.getElementById(id), pit = $('pit'), view = $('view'), ink = view.getContext('2d', { alpha: false });
const TRAY = [['Sand', SAND], ['Water', WATER], ['Salt', SALT], ['Oil', OIL], ['Lava', LAVA], ['Acid', ACID], ['Cryo', CRYO],
  ['Nitro', NITRO], ['Powder', GUNPOWDER], ['Napalm', NAPALM], ['C-4', C4], ['Thermite', THERMITE], ['Methane', METHANE], ['Rocket', Sand.ROCKET],
  ['Wall', WALL], ['Concrete', CONCRETE], ['Soil', SOIL], ['Plant', PLANT], ['Wax', WAX], ['Ice', ICE], ['Fuse', FUSE],
  ['Fire', FIRE], ['Torch', TORCH], ['Spout', SPOUT], ['Well', WELL], ['Cloner', Sand.CLONER], ['???', MYSTERY], ['Eraser', BACKGROUND]];
const SIZES = [1, 3, 7, 15], WIDE = 5, css = e => `rgb(${e & 255},${e >> 8 & 255},${e >> 16 & 255})`;

/* ---- the world and its size ---- */
let img, px, cell = 1, ready = false, mat = SAND, brush = 1, paused = false, spouts = true, ticks = 0, back = [];
const POURS = [SAND, WATER, SALT, OIL];
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem('sand.' + k); localStorage.setItem('sand.' + k, v); } catch (e) { return null; } };
const inset = v => { const e = document.createElement('div'); e.style.cssText = `position:absolute;width:var(${v})`; document.body.append(e); const r = e.getBoundingClientRect().width; e.remove(); return r; };
function fit() {
  const r = pit.getBoundingClientRect(); if (r.width < 40 || r.height < 40) return;
  // About as many grains on every screen, so opening the phone makes them bigger and keeps the picture. Closed, a grain is one point.
  const dpr = devicePixelRatio || 1, c = Math.max(1, Math.min(3, Math.sqrt(r.width * r.height / 150000))); cell = Math.max(1, Math.round(c * dpr)) / dpr;
  const W = Math.ceil(r.width / cell), H = Math.ceil(r.height / cell) + 1;   // one row more than shows: the floor, or the drain
  if (!ready || width !== W || height !== H) { const old = ready && Sand.save(); Sand.setSize(W, H); if (old) Sand.load(old); view.width = W; view.height = H; img = ink.createImageData(W, H); px = new Uint32Array(img.data.buffer); ready = true; }
  view.style.width = W * cell + 'px'; view.style.height = H * cell + 'px'; pour();
}
// The four spouts along the top, clear of the clock
let ports = [];
function pour() {
  const side = matchMedia('(min-width:640px) and (min-aspect-ratio:11/10)').matches, use = width - (side ? 0 : inset('--band') / cell), y = Math.ceil(inset('--top') / cell);
  ports = POURS.map((e, n) => ({ x: Math.round(use * (n * 2 + 1) / 8 - WIDE / 2), y: y + 8, wide: WIDE, e })); Sand.spouts = spouts ? ports : [];
}
// What the first visit opens on: sand and water into one planter with soil, salt on a ledge, oil down to a torch
function scene() {
  const W = width, H = height, p = ports.map(s => (s.x + WIDE / 2) / W), line = (x1, y1, x2, y2, r, e) => { const n = Math.ceil(Math.hypot((x2 - x1) * W, (y2 - y1) * H)); for (let k = 0; k <= n; k++) Sand.paint(Math.round((x1 + (x2 - x1) * k / n) * W), Math.round((y1 + (y2 - y1) * k / n) * H), r, e); };
  line(p[0] - .07, .3, p[0] + .05, .35, 2, WALL); line(p[1] + .08, .4, p[1] - .06, .46, 2, WALL);
  line(.05, .68, .05, .84, 2, WALL); line(.05, .84, .47, .84, 2, WALL); line(.47, .84, .47, .7, 2, WALL); line(.3, .82, .43, .82, 2, PLANT);
  line(p[2] - .06, .5, p[2] + .06, .5, 2, WALL); line(p[3] + .05, .34, p[3] - .1, .41, 2, WALL); line(p[3] - .18, .78, p[3] - .02, .78, 2, WALL); Sand.paint(Math.round((p[3] - .12) * W), Math.round(.75 * H), 2, TORCH);
}

/* ---- drawing ---- */
function draw() {
  ticks++; px.set(gameImagedata32); ink.putImageData(img, 0, 0);
  for (const p of Sand.flying) { ink.fillStyle = p.rocket ? '#FFF' : p.color; ink.fillRect(Math.round(p.x), Math.round(p.y), p.rocket ? 2 : 1, p.rocket ? 2 : 1); }
  if (spouts) for (const s of ports) { ink.fillStyle = s.e === BACKGROUND ? '#3A2D42' : css(s.e); ink.fillRect(s.x - 4, s.y - 8, s.wide + 8, 5); ink.fillStyle = '#A79BA0'; ink.fillRect(s.x - 1, s.y - 3, s.wide + 2, 3); }
}
let last = 0, owed = 0;
function frame(now) {
  owed = Math.min(50, owed + now - last); last = now; let any = false;
  for (let n = 0; owed >= 16 && n < 3; n++) { owed -= 16.667; any = true; if (!paused) Sand.tick(); for (const f of fingers.values()) dab(f); }
  if (any) draw(); requestAnimationFrame(frame);
}

/* ---- fingers: each one pours by itself, and holding still keeps pouring ---- */
const fingers = new Map(), spot = e => { const r = pit.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / cell), Math.floor((e.clientY - r.top) / cell)]; };
function dab(f) {
  const r = SIZES[brush], [x1, y1] = f.path[0], step = Math.max(1, r / 2); let [x, y] = [x1, y1];
  for (const [a, b] of f.path) { const n = Math.ceil(Math.hypot(a - x, b - y) / step); for (let k = 1; k <= n; k++) Sand.paint(Math.round(x + (a - x) * k / n), Math.round(y + (b - y) * k / n), r, mat); if (!n && f.path.length === 1) Sand.paint(a, b, r, mat); x = a; y = b; }
  f.path = [[x, y]];
}
pit.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); if (!fingers.size) keep(); try { pit.setPointerCapture(e.pointerId); } catch (x) {} const f = { path: [spot(e)], t: performance.now(), at: [e.clientX, e.clientY] }; fingers.set(e.pointerId, f); dab(f); });
pit.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (f) for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) f.path.push(spot(c)); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pit.addEventListener(n, e => { const f = fingers.get(e.pointerId); if (!f) return; if (f.path.length > 1) dab(f); fingers.delete(e.pointerId); if (n === 'pointerup' && performance.now() - f.t < 350 && Math.hypot(e.clientX - f.at[0], e.clientY - f.at[1]) < 10) refill(spot(e)); });
// A quick tap on a spout fills it with the picked material. The eraser shuts it.
function refill([x, y]) {
  if (!spouts || !(Sand.LOOSE.has(mat) || mat === BACKGROUND)) return; const n = ports.findIndex(s => Math.abs(x - s.x - WIDE / 2) * cell < 24 && y < s.y + 6 && y * cell > s.y * cell - 40);
  if (n >= 0) { POURS[n] = mat; pour(); }
}
pit.addEventListener('touchstart', e => e.preventDefault(), { passive: false });   // no magnifier, no swipe back
document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('gesturestart', e => e.preventDefault());

/* ---- the tray ---- */
function keep() { back.push(Sand.save()); if (back.length > 12) back.shift(); $('undo').disabled = false; }
const TOOLS = {
  undo: ['Undo', () => { const o = back.pop(); if (o) Sand.load(o); }], clear: ['Clear', () => { keep(); Sand.clear(); }],
  pause: ['Pause', () => paused = !paused], size: ['Brush', () => brush = (brush + 1) % SIZES.length],
  spouts: ['Spouts', () => { spouts = !spouts; pour(); }], floor: ['Floor', () => Sand.setFloor(!Sand.floor)], home: ['Home']
};
function tray() {
  const tools = document.createElement('div'); tools.id = 'tools';
  for (const [n, e] of TRAY) {
    const b = document.createElement('button'), i = document.createElement('i'); b.className = 'mat'; b.dataset.m = e; if (e === BACKGROUND) i.className = 'none'; else i.style.background = css(e);
    b.append(i, n); b.onclick = () => { mat = e; show(); }; $('tray').append(b);
  }
  $('tray').append(tools);
  for (const id in TOOLS) {
    const [name, go] = TOOLS[id], b = document.createElement(go ? 'button' : 'a'); b.className = 'tool'; b.id = id; b.textContent = name;
    if (!go) b.href = '/'; else b.onclick = () => { go(); show(); };
    if (id === 'size') { b.id = 'brush'; b.innerHTML = '<span id="size"><b></b></span>Brush'; } else if (['pause', 'spouts', 'floor'].includes(id)) b.prepend(document.createElement('i'));
    $('tools').append(b);
  }
}
function show() {
  for (const b of document.querySelectorAll('.mat')) b.setAttribute('aria-pressed', +b.dataset.m === mat);
  $('pause').setAttribute('aria-pressed', paused); $('spouts').setAttribute('aria-pressed', spouts); $('floor').setAttribute('aria-pressed', Sand.floor); $('undo').disabled = !back.length;
  const d = [3, 6, 10, 14][brush]; $('size').firstChild.style.cssText = `width:${d}px;height:${d}px`; $('brush').setAttribute('aria-label', `Brush, size ${brush + 1} of 4`);
}
document.addEventListener('keydown', e => { if (e.key === ' ' && !e.target.closest('button,a')) { e.preventDefault(); $('pause').click(); } if (e.key === 'z' && (e.metaKey || e.ctrlKey)) $('undo').click(); });

/* ---- the world is kept when the page closes ---- */
const text = a => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); }, bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function put() { const o = Sand.save(); store('world', JSON.stringify({ ...o, v: 3, cells: text(o.cells), spouts, pours: POURS.map(Sand.num), brush, mat: Sand.num(mat) })); }
function get() {
  try {
    let o = JSON.parse(store('world')); if (!o.v) o = first(o); else { if (o.v !== 3) return false; o.cells = bytes(o.cells); }
    if (o.cells.length !== o.w * o.h) return false;
    Sand.load(o); spouts = !!o.spouts; brush = SIZES[o.brush] === undefined ? 1 : o.brush; mat = Sand.ALL[o.mat]; if (!TRAY.some(t => t[1] === mat)) mat = SAND;
    (o.pours || []).forEach((n, k) => { if (k < 4 && Sand.ALL[n]) POURS[k] = Sand.ALL[n]; }); pour(); return true;
  } catch (e) { return false; }
}
// A picture from the first day had its own materials and bigger grains: draw each grain as several small ones of the nearest material
function first(o) {
  const NOW = [BACKGROUND, WALL, SAND, WATER, SALT, OIL, LAVA, ACID, NITRO, BRANCH, PLANT, ICE, WAX, ROCK, WALL, FIRE, TORCH, FUSE, GUNPOWDER, Sand.ROCKET, Sand.CLONER, SALT_WATER, STEAM, BACKGROUND, FIRE, FALLING_WAX].map(Sand.num);
  const T = bytes(o.T), k = width / o.W, w = width, h = Math.round(o.H * k), cells = new Uint8Array(w * h); if (T.length !== (o.W + 2) * (o.H + 2)) return { cells: [], w: 1, h: 1 };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells[y * w + x] = NOW[T[(Math.min(o.H - 1, y / k | 0) + 1) * (o.W + 2) + Math.min(o.W - 1, x / k | 0) + 1]] || 0;
  return { w, h, cells, clones: [], floor: o.floor, spouts: o.spouts, brush: o.brush, mat: NOW[o.mat] };
}
let fresh = false;
addEventListener('pagehide', put);
document.addEventListener('visibilitychange', () => { if (document.hidden) { fingers.clear(); put(); if (fresh) location.reload(); } else if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {}); });
if ('serviceWorker' in navigator) { const had = navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) fresh = true; }); }   // a new version loads once the page is out of sight

tray(); fit(); if (!get()) scene(); show(); new ResizeObserver(fit).observe(pit); requestAnimationFrame(t => { last = t; frame(t); });
