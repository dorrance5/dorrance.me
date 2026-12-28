// The page: draws the world, takes the fingers, keeps the tray. The rules of the sand are in sim.js.
const { M, World, HOT } = Sand, $ = id => document.getElementById(id), pit = $('pit'), view = $('view'), glow = $('glow');
const TRAY = ['Sand', 'Water', 'Salt', 'Oil', 'Lava', 'Acid', 'Nitro', 'Wall', 'Wood', 'Plant', 'Ice', 'Wax', 'Rock', 'Glass', 'Fire', 'Torch', 'Fuse', 'Powder', 'Rocket', 'Cloner', 'Eraser'];
const SIZES = [0, 2, 4, 8];

/* ---- colors: 256 shades for each material, picked by the grain's own number ---- */
const COLORS = {   // the shades a material is mixed from
  WALL: ['#8C8494', '#7B7384', '#968E9D'], WATER: ['#3D8FD6', '#4397DC', '#3888CF'], SALT: ['#F4F1F2', '#DCD9E2', '#FFFFFF'], OIL: ['#94683A', '#A07342', '#875D32'],
  LAVA: ['#F2541B', '#FF7A1F', '#E03E14', '#FFA02E'], ACID: ['#A6E22E', '#B8EE45', '#97D322'], NITRO: ['#1F8F6A', '#27A27A', '#1A7F5E'], WOOD: ['#8A5A35', '#7B4E2D', '#966540', '#704627'],
  PLANT: ['#3F9B45', '#57B14E', '#2F833E', '#7CC35A'], ICE: ['#B5E3F2', '#CDEEF8', '#A3D8EC'], WAX: ['#EADFB8', '#F2E9C8', '#E2D5A8'], ROCK: ['#6A6570', '#58535F', '#79737E', '#4C4853'],
  GLASS: ['#7FA9A8', '#8FB9B6', '#A9D0CB'], TORCH: ['#C9402B', '#DB5236', '#B83524'], FUSE: ['#C7A27A', '#A67F58', '#D8B68F'], POWDER: ['#4A4658', '#3B3848', '#5B566A'],
  ROCKET: ['#E8447A', '#F2C230', '#4BB4E6', '#B06CE0', '#5CCB78'], CLONER: ['#D06FC2', '#B959AC', '#E085D3'], BRINE: ['#5FA7C9', '#69B0D0', '#589FC2'], STEAM: ['#5E5A6B', '#6B6778', '#524E5F'],
  SMOKE: ['#3A323F', '#443B49', '#332B38'], EMBER: ['#D9481C', '#FF7F2A', '#A3300F'], MELT: ['#F0D27A', '#F5DB8C', '#E9C868'], DRAIN: ['#000000']
};
const STRATA = ['#F3C66B', '#EE9F58', '#DF6B52', '#B64C63', '#8F4A72', '#D98C7A', '#F4DDB0'];
const NIGHT = [27, 20, 32], rgb = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)), pack = (r, g, b) => (255 << 24 | b << 16 | g << 8 | r) >>> 0;
const LUT = Sand.NAMES.map((n, t) => Uint32Array.from({ length: 256 }, (_, k) => {
  if (n === 'EMPTY') return pack(...NIGHT);
  if (n === 'SAND') { const p = k / 256 * STRATA.length, a = rgb(STRATA[p | 0]), b = rgb(STRATA[((p | 0) + 1) % STRATA.length]), f = p % 1, s = [1, .93, 1.05, .97][k % 4]; return pack(...a.map((v, i) => Math.min(255, (v + (b[i] - v) * f) * s) | 0)); }
  if (n === 'FIRE') { const f = Math.min(1, k / 45), c = f > .55 ? [255, 190 + f * 50, 90 + f * 70] : [215 + f * 70, 50 + f * 230, 20 + f * 90]; return pack(...c.map(v => Math.min(255, v) | 0)); }
  const l = COLORS[n]; return pack(...rgb(l[k % l.length]));
}));

/* ---- the world and its size ---- */
let world, img, px, gl, gw, gh, gimg, heat, warm, cell = 3, mat = M.SAND, brush = 1, paused = false, spouts = true, ticks = 0, back = [];
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem('sand.' + k); localStorage.setItem('sand.' + k, v); } catch (e) { return null; } };
const inset = v => { const e = document.createElement('div'); e.style.cssText = `position:absolute;width:var(${v})`; document.body.append(e); const r = e.getBoundingClientRect().width; e.remove(); return r; };
function fit() {
  const r = pit.getBoundingClientRect(); if (r.width < 40 || r.height < 40) return;
  // About as many grains on every screen, so opening the phone makes them bigger and keeps the picture
  const dpr = devicePixelRatio || 1, c = Math.max(2.5, Math.min(5, Math.sqrt(r.width * r.height / 26000))); cell = Math.max(1, Math.round(c * dpr)) / dpr;
  const W = Math.ceil(r.width / cell), H = Math.ceil(r.height / cell);
  if (!world || world.W !== W || world.H !== H) {
    const old = world && world.save(); world = World(W, H); if (old) world.load(old);
    view.width = W; view.height = H; img = view.getContext('2d').createImageData(W, H); px = new Uint32Array(img.data.buffer);
    gw = Math.ceil(W / 4); gh = Math.ceil(H / 4); glow.width = gw; glow.height = gh; gimg = glow.getContext('2d').createImageData(gw, gh); heat = new Float32Array(gw * gh); warm = new Float32Array(gw * gh);
  }
  view.style.width = W * cell + 'px'; view.style.height = H * cell + 'px'; glow.style.width = gw * 4 * cell + 'px'; glow.style.height = gh * 4 * cell + 'px';
  pour();
}
// The four spouts along the top, clear of the clock
const POURS = [M.WATER, M.SAND, M.SALT, M.OIL];
let ports = [];
function pour() {
  const side = matchMedia('(min-width:640px) and (min-aspect-ratio:11/10)').matches, use = world.W - (side ? 0 : inset('--band') / cell), y = Math.ceil(inset('--top') / cell);
  ports = POURS.map((t, n) => ({ x: Math.round(use * (n * 2 + 1) / 8) - 1, y: y + 4, t })); world.spouts = spouts ? ports : [];
}
// What the first visit opens on: ledges for the four streams, a planter, and a torch where the oil comes down.
function scene() {
  const { W, H } = world, line = (x1, y1, x2, y2, r, t) => { const n = Math.ceil(Math.hypot((x2 - x1) * W, (y2 - y1) * H)); for (let k = 0; k <= n; k++) world.paint(Math.round((x1 + (x2 - x1) * k / n) * W), Math.round((y1 + (y2 - y1) * k / n) * H), r, t); };
  const p = ports.map(s => s.x / W);
  line(p[0] - .05, .3, p[0] + .1, .37, 1, M.WALL); line(p[1] + .06, .42, p[1] - .06, .47, 1, M.WALL);
  line(.08, .66, .08, .82, 1, M.WALL); line(.08, .82, .46, .82, 1, M.WALL); line(.46, .82, .46, .7, 1, M.WALL); line(.12, .8, .2, .8, 1, M.PLANT);
  line(p[2] - .06, .5, p[2] + .05, .5, 1, M.WOOD); line(p[3] + .04, .34, p[3] - .1, .41, 1, M.WALL); line(p[3] - .17, .74, p[3] - .03, .74, 1, M.WALL); world.paint(Math.round((p[3] - .1) * W), Math.round(.72 * H), 1, M.TORCH);
  world.floor = false;
}

/* ---- drawing ---- */
function draw() {
  const { W, H, w, T, L, C } = world; heat.fill(0); ticks++;
  for (let y = 0, o = 0; y < H; y++) for (let x = 0, i = (y + 1) * w + 1; x < W; x++, i++, o++) {
    const t = T[i]; if (!t) { px[o] = LUT[0][0]; continue; }
    if (t === M.FIRE) px[o] = LUT[t][L[i]];
    else if (t === M.LAVA || t === M.EMBER) px[o] = LUT[t][(C[i] + (ticks >> 3) * (1 + (C[i] & 1))) & 255];
    else if (t === M.CLONER && L[i] && C[i] & 1) px[o] = LUT[L[i]][L[i] === M.FIRE ? 40 : C[i]];
    else px[o] = LUT[t][C[i]];
    if (HOT[t]) heat[(y >> 2) * gw + (x >> 2)] += t === M.FIRE ? .13 : .07;
    else if (!T[i - w] && (t === M.WATER || t === M.BRINE)) px[o] = 0xFFF0C48A;   // a light line where water meets the air
  }
  for (const p of world.flying) { const x = Math.round(p.x) - 1, y = Math.round(p.y) - 1; if (x < 0 || y < 0 || x >= W || y >= H) continue; px[y * W + x] = p.t === M.FIRE ? LUT[M.ROCKET][p.c] : LUT[p.t][p.c]; if (p.t === M.FIRE || p.t === M.ROCKET) heat[(y >> 2) * gw + (x >> 2)] += .25; }
  if (spouts) for (const s of ports) for (let y = -4; y < 0; y++) for (let x = y < -2 ? -2 : -1; x < (y < -2 ? 4 : 3); x++) if (s.y + y >= 0) px[(s.y + y) * W + s.x + x] = y < -2 ? LUT[s.t][40 + x & 255] : 0xFFA79BA0;
  view.getContext('2d').putImageData(img, 0, 0);
  for (let pass = 0; pass < 2; pass++) { for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let s = 0, n = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < gw && Y < gh) { s += Math.min(1.2, heat[Y * gw + X]); n++; } } warm[y * gw + x] = s / n; } [heat, warm] = [warm, heat]; }
  const g = gimg.data; for (let i = 0; i < heat.length; i++) { g[i * 4] = 255; g[i * 4 + 1] = 120; g[i * 4 + 2] = 45; g[i * 4 + 3] = Math.min(150, heat[i] * 170); }
  glow.getContext('2d').putImageData(gimg, 0, 0);
}
let last = 0, owed = 0;
function frame(now) {
  owed = Math.min(50, owed + now - last); last = now; let any = false;
  for (let n = 0; owed >= 16 && n < 3; n++) { owed -= 16.667; any = true; if (!paused) world.tick(); for (const f of fingers.values()) dab(f); }
  if (any) draw(); requestAnimationFrame(frame);
}

/* ---- fingers: each one pours by itself, and holding still keeps pouring ---- */
const fingers = new Map(), spot = e => { const r = pit.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / cell), Math.floor((e.clientY - r.top) / cell)]; };
function dab(f) {
  const r = SIZES[brush], [x1, y1] = f.path[0], step = Math.max(1, r / 2); let [x, y] = [x1, y1];
  for (const [a, b] of f.path) { const n = Math.ceil(Math.hypot(a - x, b - y) / step); for (let k = 1; k <= n; k++) world.paint(Math.round(x + (a - x) * k / n), Math.round(y + (b - y) * k / n), r, mat); if (!n && f.path.length === 1) world.paint(a, b, r, mat); x = a; y = b; }
  f.path = [[x, y]];
}
pit.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); if (!fingers.size) keep(); try { pit.setPointerCapture(e.pointerId); } catch (x) {} const f = { path: [spot(e)] }; fingers.set(e.pointerId, f); dab(f); });
pit.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (f) for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) f.path.push(spot(c)); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pit.addEventListener(n, e => { const f = fingers.get(e.pointerId); if (f && f.path.length > 1) dab(f); fingers.delete(e.pointerId); });
pit.addEventListener('touchstart', e => e.preventDefault(), { passive: false });   // no magnifier, no swipe back
document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('gesturestart', e => e.preventDefault());

/* ---- the tray ---- */
function keep() { back.push(world.save()); if (back.length > 12) back.shift(); $('undo').disabled = false; }
const TOOLS = {
  undo: ['Undo', () => { const o = back.pop(); if (o) world.load(o); }], clear: ['Clear', () => { keep(); world.clear(); }],
  pause: ['Pause', () => paused = !paused], size: ['Brush', () => brush = (brush + 1) % SIZES.length],
  spouts: ['Spouts', () => { spouts = !spouts; pour(); }], floor: ['Floor', () => world.floor = !world.floor], home: ['Home']
};
function tray() {
  for (const n of TRAY) {
    const t = n === 'Eraser' ? M.EMPTY : M[n.toUpperCase()], b = document.createElement('button'), c = document.createElement('canvas'); c.width = 18; c.height = 9; b.className = 'mat'; b.dataset.m = t;
    const g = c.getContext('2d'), d = g.createImageData(18, 9), p = new Uint32Array(d.data.buffer);
    for (let i = 0; i < p.length; i++) { const x = i % 18, y = i / 18 | 0, k = Math.random() * 256 | 0;
      p[i] = n === 'Eraser' ? ((x + y) % 6 < 2 ? 0xFF6B5A73 : LUT[0][0]) : LUT[t][n === 'Sand' ? (y * 24 + k % 14) & 255 : n === 'Fire' ? Math.max(0, y * 6 + k % 12 - 4) : k]; }
    g.putImageData(d, 0, 0); b.append(c, n); b.onclick = () => { mat = t; show(); }; $('tray').append(b);
  }
  for (const id in TOOLS) {
    const [name, go] = TOOLS[id], b = document.createElement(go ? 'button' : 'a'); b.className = 'tool'; b.id = id; b.textContent = name;
    if (!go) b.href = '/'; else b.onclick = () => { go(); show(); };
    if (id === 'size') { b.id = 'brush'; b.innerHTML = '<span id="size"><b></b></span>Brush'; } else if (['pause', 'spouts', 'floor'].includes(id)) b.prepend(document.createElement('i'));
    $('tray').append(b);
  }
}
function show() {
  for (const b of document.querySelectorAll('.mat')) b.setAttribute('aria-pressed', +b.dataset.m === mat);
  $('pause').setAttribute('aria-pressed', paused); $('spouts').setAttribute('aria-pressed', spouts); $('floor').setAttribute('aria-pressed', world.floor); $('undo').disabled = !back.length;
  const d = [3, 6, 10, 14][brush]; $('size').firstChild.style.cssText = `width:${d}px;height:${d}px`; $('brush').setAttribute('aria-label', `Brush, size ${brush + 1} of 4`);
}
document.addEventListener('keydown', e => { if (e.key === ' ' && !e.target.closest('button,a')) { e.preventDefault(); $('pause').click(); } if (e.key === 'z' && (e.metaKey || e.ctrlKey)) $('undo').click(); });

/* ---- the world is kept when the page closes ---- */
const text = a => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); }, bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function put() { const o = world.save(); store('world', JSON.stringify({ ...o, T: text(o.T), L: text(o.L), C: text(o.C), spouts, brush, mat })); }
function get() { try { const o = JSON.parse(store('world')), n = (o.W + 2) * (o.H + 2); for (const k of 'TLC') { o[k] = bytes(o[k]); if (o[k].length !== n) return false; } world.load(o); spouts = !!o.spouts; brush = SIZES[o.brush] === undefined ? 1 : o.brush; mat = o.mat | 0; pour(); return true; } catch (e) { return false; } }
let fresh = false;
addEventListener('pagehide', put);
document.addEventListener('visibilitychange', () => { if (document.hidden) { fingers.clear(); put(); if (fresh) location.reload(); } else if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {}); });
if ('serviceWorker' in navigator) { const had = navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) fresh = true; }); }   // a new version loads once the page is out of sight

tray(); fit(); if (!get()) scene(); show(); new ResizeObserver(fit).observe(pit); requestAnimationFrame(t => { last = t; frame(t); });
