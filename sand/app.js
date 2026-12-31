// The page: draws the world, takes the fingers, and has the panel with everything that opens from it. The world is in sim.js,
// the materials and zombies in engine/ (see README.md). Free software under the GNU General Public License, version 3 or later. See LICENSE.
const VERSION = 7;   // the same as CACHE in sw.js; index.html checks it
startSand();
const $ = id => document.getElementById(id), pit = $('pit'), view = $('view'), glow = $('glow'), ink = view.getContext('2d', { alpha: false }), shine = glow.getContext('2d');
const css = e => `rgb(${e & 255},${e >> 8 & 255},${e >> 16 & 255})`, HAND = -1;
const GROUPS = [['Basics', [['Wall', WALL], ['Salt', SALT], ['Water', WATER], ['Plant', PLANT], ['Sand', SAND], ['Oil', OIL], ['Soil', SOIL], ['Concrete', CONCRETE], ['Wax', WAX]]],
  ['Fire & Explosives', [['Fire', FIRE], ['Rocket', Sand.ROCKET], ['Gunpowder', GUNPOWDER], ['Nitro', NITRO], ['Napalm', NAPALM], ['C-4', C4], ['Fuse', FUSE], ['Thermite', THERMITE], ['Methane', METHANE]]],
  ['Hot & Cold', [['Lava', LAVA], ['Ice', ICE], ['Cryo', CRYO]]], ['Generators', [['Spout', SPOUT], ['Well', WELL], ['Torch', TORCH], ['Cloner', Sand.CLONER]]],
  ['Strange', [['Acid', ACID], ['???', MYSTERY]]], ['Tools', [['Eraser', BACKGROUND], ['Hand', HAND]]]];
// These come only from the others, but the dropper can pick them out of the picture
const NAMES = new Map([...GROUPS.flatMap(g => g[1]), ['Salt water', SALT_WATER], ['Hot wax', FALLING_WAX], ['Cold ice', CHILLED_ICE], ['Rock', ROCK], ['Steam', STEAM], ['Wet soil', WET_SOIL], ['Branch', BRANCH], ['Leaf', LEAF], ['Pollen', POLLEN], ['Charged nitro', CHARGED_NITRO], ['Hot thermite', BURNING_THERMITE]].map(([n, e]) => [e, n]));
const LABELS = ['1px', '2px', '4px', '8px', '16px', '32px'], cells = () => 2 << S.size;   // as in Project Sand: 1px is 2 grains wide

const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  up: '<svg class="up" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 16l7-7 7 7"/></svg>', chev: svg('<path d="M9 5l7 7-7 7"/>'), x: svg('<path d="M6 6l12 12M18 6L6 18"/>'), check: svg('<path d="M5 13l5 5L20 6"/>'),
  pick: svg('<path class="f" d="M14 6l2.2-2.2a2.7 2.7 0 0 1 4 4L18 10z"/><path d="M12.5 5.5l6 6M15 9l-8.5 8.5L4 20l.8-3L13 8"/>'), line: svg('<path d="M5 19L19 5"/>'),
  circle: svg('<circle class="f" cx="12" cy="12" r="7"/>'), square: svg('<rect class="f" x="5.5" y="5.5" width="13" height="13" rx="1"/>'), spray: svg('<path stroke-width="3" d="M12 5v0M7 8v0M17 8v0M12 11v0M5 13v0M19 13v0M9 16v0M15 16v0M12 20v0"/>'),
  opts: svg('<path d="M3 6h9M18 6h3M3 12h3M12 12h9M3 18h9M18 18h3"/><circle cx="15" cy="6" r="2.4"/><circle cx="9" cy="12" r="2.4"/><circle cx="15" cy="18" r="2.4"/>'),
  pause: svg('<path stroke-width="4" d="M8 6v12M16 6v12"/>'), play: svg('<path class="f" d="M8 5l11 7-11 7z"/>'), undo: svg('<path d="M9 5L4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3"/>'),
  tap: svg('<path d="M8 4h8M12 4v4"/><path class="f" d="M3 9h11a6 6 0 0 1 6 6v1h-4v-1a2 2 0 0 0-2-2H3z"/><path d="M18 20v1"/>'), man: svg('<circle cx="12" cy="5" r="2.5"/><path d="M5 10h14M12 8v7M12 15l-4 6M12 15l4 6"/>'),
  save: svg('<path d="M4 4h13l3 3v13H4z"/><path class="f" d="M8 4h7v5H8zM8 14h8v6H8z"/>'), flag: svg('<path d="M5 21V4h14v9H5"/><path class="f" stroke-width="0" d="M5 4h4.7v4.5H5zM14.3 4H19v4.5h-4.7zM9.7 8.500h4.600V13H9.700z"/>'), trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path stroke-width="3" d="M12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1 1M17.400 17.400l1 1M5.600 18.400l1-1M17.400 6.600l1-1"/>'),
  hand: svg('<path d="M7 12V6.500a1.500 1.500 0 0 1 3 0V11V4.500a1.500 1.500 0 0 1 3 0V11V5.500a1.500 1.500 0 0 1 3 0V12V8.500a1.500 1.500 0 0 1 3 0V15a6.500 6.500 0 0 1-12 3.500L4 14a1.500 1.500 0 0 1 2.500-1.500z"/>'),
  mirror: svg('<path d="M12 3v18M9 7L3 18h6zM15 7l6 11h-6z"/>'), layers: svg('<path class="f" d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'), speed: svg('<circle cx="12" cy="12" r="9"/><path d="M12 13l4-5"/>'), grid: svg('<path class="f" stroke-width="0" d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>'),
  sun: svg('<circle class="f" cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.500 5.500l1.500 1.500M17 17l1.500 1.500M5.500 18.500L7 17M17 7l1.500-1.500"/>'), floor: svg('<path stroke-width="3" d="M3 20h18"/><path class="f" d="M6 15.500l6-9 6 9z"/>'), star: svg('<path class="f" d="M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/>'), home: svg('<path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6"/>'), info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.1"/>'), minus: svg('<path d="M5 12h14"/>'), plus: svg('<path d="M5 12h14M12 5v14"/>')
};

/* ---- brushes and shapes ---- */
const BRUSHES = { circle: 'Round', square: 'Square', spray: 'Spray', mist: 'Mist', clumps: 'Clumps', checker: 'Checker', stripes: 'Stripes' };
Object.assign(I, { mist: svg('<path stroke-width="2.500" d="M6 6v0M17 8v0M11 13v0M19 17v0M5 18v0"/>'), clumps: svg('<circle class="f" cx="8" cy="8" r="3"/><circle class="f" cx="17" cy="11" r="2"/><circle class="f" cx="10" cy="17" r="2.500"/>'), checker: svg('<path class="f" stroke-width="0" d="M4 4h5.300v5.300H4zM14.700 4H20v5.300h-5.300zM9.300 9.300h5.400v5.400H9.300zM4 14.700h5.300V20H4zM14.700 14.700H20V20h-5.300z"/>'), stripes: svg('<path stroke-width="3" d="M4 6h16M4 12h16M4 18h16"/>') });
// Each shape is lines in a box from -1 to 1, stretched over the box you drag. A line goes from finger to finger instead.
const many = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), TAU = Math.PI * 2, round = (t, r = 1) => [Math.sin(t * TAU) * r, -Math.cos(t * TAU) * r];
const SHAPES = {
  line: ['Line', [[[-1, 1], [1, -1]]]], box: ['Box', [[[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]]], ring: ['Circle', [many(48, t => round(t))]], triangle: ['Triangle', [[[0, -1], [1, 1], [-1, 1], [0, -1]]]],
  cup: ['Cup', [[[-1, -1], [-.75, 1], [.75, 1], [1, -1]]]], funnel: ['Funnel', [[[-1, -1], [-.15, .3], [-.15, 1]], [[1, -1], [.15, .3], [.15, 1]]]],
  bottle: ['Bottle', [[[-.3, -1], [-.3, -.45], [-1, 0], [-1, 1], [1, 1], [1, 0], [.3, -.45], [.3, -1]]]], hourglass: ['Hourglass', [[[-1, -1], [-1, -.8], [-.1, 0], [-1, .8], [-1, 1], [1, 1], [1, .8], [.1, 0], [1, -.8], [1, -1], [-1, -1]]]],
  star: ['Star', [many(10, t => round(t, Math.round(t * 10) % 2 ? .42 : 1))]], heart: ['Heart', [many(48, t => { const a = t * TAU; return [Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2.5) / 14.5]; })]],
  rays: ['Rays', many(11, t => [round(t * 11 / 12, .3), round(t * 11 / 12)])], pegs: ['Pegs', many(4, r => many(r * 4 % 2 ? 3 : 4, c => [r * 4 % 2 ? c * 1.5 - .75 : c * 2 - 1, r * 2 - 1])).flat().map(p => [p, p])],
  stairs: ['Stairs', [many(10, t => { const i = Math.round(t * 10); return [Math.ceil(i / 2) * .4 - 1, Math.floor(i / 2) * .4 - 1]; })]], zigzag: ['Zigzag', [many(6, t => [t * 2 - 1, Math.round(t * 6) % 2 ? 1 : -1])]], wave: ['Wave', [many(48, t => [t * 2 - 1, -Math.sin(t * TAU * 2)])]],
  spiral: ['Spiral', [many(90, t => round(t * 3, .08 + t * .92))]], shelves: ['Shelves', [[[-1, -1], [.4, -.6]], [[1, -.3], [-.4, .1]], [[-1, .4], [.4, .8]]]], maze: ['Grid', [-1, 0, 1].flatMap(v => [[[v, -1], [v, 1]], [[-1, v], [1, v]]])]
};
for (const k in SHAPES) I['s-' + k] = svg(SHAPES[k][1].map(l => k === 'pegs' ? `<circle class="f" stroke-width="0" cx="${12 + l[0][0] * 9}" cy="${12 + l[0][1] * 9}" r="1.4"/>` : `<path d="M${l.map(([x, y]) => (12 + x * 8.5).toFixed(1) + ' ' + (12 + y * 8.5).toFixed(1)).join('L')}"/>`).join(''));
const lines = ({ from: [a, b], to: [c, d] }) => S.figure === 'line' ? [[[a, b], [c, d]]] : SHAPES[S.figure][1].map(l => l.map(([x, y]) => [Math.round((a + c) / 2 + x * Math.abs(c - a) / 2), Math.round((b + d) / 2 + y * Math.abs(d - b) / 2)]));

/* ---- settings, kept between visits ---- */
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem('sand.' + k); localStorage.setItem('sand.' + k, v); } catch (e) { return null; } };
const POURS = [[SAND, 1], [WATER, 1], [SALT, 1], [OIL, 1]];
const S = { mat: SAND, tool: 'brush', shape: 'circle', figure: 'line', size: 1, mirror: false, over: true, speed: 60, chunky: false, glow: true, bars: true, winX: 0, winY: 1, zombies: 4, pours: POURS.map(p => [...p]) };
try {   // only what still makes sense is taken over
  const o = JSON.parse(store('set')) || {}; for (const k in S) if (typeof o[k] === typeof S[k] && k !== 'mat' && k !== 'pours') S[k] = o[k];
  S.size = clamp(S.size | 0, 0, 5); S.speed = clamp(S.speed || 60, 10, 120); S.winX = clamp(S.winX || 0, 0, 1); S.winY = clamp(S.winY || 0, 0, 1); S.zombies = clamp(S.zombies | 0, 0, 60); if (!BRUSHES[S.shape]) S.shape = 'circle'; if (!SHAPES[S.figure]) S.figure = 'line';
  if (o.mat === HAND || NAMES.has(Sand.ALL[o.mat])) S.mat = o.mat === HAND ? HAND : Sand.ALL[o.mat]; (o.pours || []).slice(0, 4).forEach(([n, w], k) => { if (NAMES.has(Sand.ALL[n]) && w >= 0 && w <= 5) S.pours[k] = [Sand.ALL[n], w | 0]; });
} catch (e) {}
try { for (const id of JSON.parse(store('found')) || []) if (Sand.FINDS.some(f => f[0] === id)) Sand.found.add(id); Sand.watch(); } catch (e) {}
const keepSet = () => store('set', JSON.stringify({ ...S, mat: S.mat === HAND ? HAND : Sand.num(S.mat), pours: S.pours.map(([e, w]) => [Sand.num(e), w]) }));
Sand.onfind = f => { store('found', JSON.stringify([...Sand.found])); toast(I.star, `Discovered: ${f[1]}`, 3500); };

/* ---- the world and its size ---- */
let img, px, cell = 1, ready = false, paused = false, ticks = 0, back = [], gw = 1, gh = 1, gimg, Z = { k: 1, x: 0, y: 0 };
function fit() {
  const r = pit.getBoundingClientRect(); if (r.width < 40 || r.height < 40) return;
  // About as many grains on every screen, so opening the phone makes them bigger and keeps the picture. Closed, a grain is one point.
  const dpr = devicePixelRatio || 1, c = Math.max(1, Math.min(3, Math.sqrt(r.width * r.height / 150000))) * (S.chunky ? 2 : 1); cell = Math.max(1, Math.round(c * dpr)) / dpr;
  const W = Math.ceil(r.width / cell), H = Math.ceil(r.height / cell) + 1;   // one row more than shows: the floor, or the drain
  if (!ready || width !== W || height !== H) {
    const old = ready && Sand.save(); Sand.setSize(W, H); if (old) Sand.load(old); view.width = W; view.height = H; img = ink.createImageData(W, H); px = new Uint32Array(img.data.buffer);
    gw = Math.ceil(W / 8); gh = Math.ceil(H / 8); glow.width = gw; glow.height = gh; gimg = shine.createImageData(gw, gh); ready = true;
  }
  view.style.width = W * cell + 'px'; view.style.height = H * cell + 'px'; glow.style.width = gw * 8 * cell + 'px'; glow.style.height = gh * 8 * cell + 'px'; zoom(1, 0, 0); pour(); place();
}
function pour() { Sand.spouts = S.pours.map(([e, n], k) => ({ x: Math.round(width * (k + 1) / 5 - n * 2.5), y: 0, wide: n * 5, e })); }
function zoom(k, x, y) { k = clamp(k, 1, 8); Z = { k, x: clamp(x, pit.clientWidth * (1 - k), 0), y: clamp(y, pit.clientHeight * (1 - k), 0) }; view.style.transform = glow.style.transform = k === 1 ? '' : `translate(${Z.x}px,${Z.y}px) scale(${k})`; }

/* ---- drawing ---- */
function draw() {
  ticks++; px.set(gameImagedata32); ink.putImageData(img, 0, 0);
  for (const p of Sand.flying) { ink.fillStyle = p.rocket ? '#FFF' : p.color; ink.fillRect(Math.round(p.x), Math.round(p.y), p.rocket ? 2 : 1, p.rocket ? 2 : 1); }
  if (stroke && stroke.line) { ink.strokeStyle = S.mat === BACKGROUND ? '#777' : css(S.mat); ink.lineWidth = cells(); ink.lineCap = S.shape === 'square' ? 'square' : 'round'; ink.lineJoin = 'round'; ink.globalAlpha = .7; ink.beginPath(); for (const m of S.mirror ? [0, 1] : [0]) { const f = ([x, y]) => [m ? width - 1 - x : x, y]; for (const l of lines(stroke)) l.concat(l.length < 3 ? [l[1]] : []).forEach((p, i) => i ? ink.lineTo(...f(p)) : ink.moveTo(...f(p))); } ink.stroke(); ink.globalAlpha = 1; }
  if (S.bars) health();
  glow.hidden = !S.glow; if (S.glow) light();
}
// A bar over each zombie's head: green, then yellow, then red
function health() {
  for (const z of zombies) {
    if (z.health === undefined) continue; const b = z.compositeBody.bodies, x = Math.round(b[0].position.x) - 8, y = Math.max(1, Math.round(Math.min(...b.map(b => b.position.y))) - 9), n = clamp(Math.ceil(z.health / 100 * 14), 1, 14);
    ink.fillStyle = '#000'; ink.fillRect(x - 1, y - 1, 18, 5); ink.fillStyle = '#5A5A5D'; ink.fillRect(x, y, 16, 3); ink.fillStyle = '#1B1B1C'; ink.fillRect(x + 1, y, 14, 3); ink.fillStyle = z.health > 60 ? '#5FD068' : z.health > 30 ? '#F2C94C' : '#FF5A4F'; ink.fillRect(x + 1, y, n, 3);
  }
}
// Fire, lava and cryo light up what is around them: a small blurred picture of the hot and cold cells, stretched over the sand
function light() {
  const n = gw * gh; let hot = new Float32Array(n), cold = new Float32Array(n);
  for (let y = 0; y < height; y += 2) for (let x = 0, i = y * width; x < width; x += 2, i += 2) {
    const e = gameImagedata32[i]; if (e === BACKGROUND) continue; const g = (y >> 3) * gw + (x >> 3);
    if (e === FIRE || e === LAVA || e === BURNING_THERMITE || e === TORCH || e === ZOMBIE_BURNING) hot[g] += .14; else if (e === CRYO || e === CHILLED_ICE) cold[g] += .1;
  }
  for (const p of Sand.flying) { const g = (p.y >> 3) * gw + (p.x >> 3); if (g >= 0 && g < n) hot[g] += .1; }
  const blur = a => { const b = new Float32Array(n); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let s = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const X = x + u, Y = y + v; if (X >= 0 && Y >= 0 && X < gw && Y < gh) s += Math.min(1.3, a[Y * gw + X]); } b[y * gw + x] = s / 9; } return b; };
  hot = blur(blur(hot)); cold = blur(blur(cold)); const d = gimg.data;
  for (let i = 0; i < n; i++) { const h = hot[i], c = cold[i], t = h + c || 1; d[i * 4] = 255 * h / t; d[i * 4 + 1] = (110 * h + 190 * c) / t; d[i * 4 + 2] = (30 * h + 255 * c) / t; d[i * 4 + 3] = Math.min(150, (h + c) * 170); }
  shine.putImageData(gimg, 0, 0);
}
let last = 0, owed = 0;
function frame(now) {
  requestAnimationFrame(frame); const ms = Math.min(100, now - last); last = now; owed = Math.min(5, owed + ms * S.speed / 1000); let n = 0; const start = performance.now();
  if (stroke && !stroke.line) dab();
  while (owed >= .98 && performance.now() - start < 12) { owed = Math.max(0, owed - 1); n++; if (!paused) Sand.tick(); }
  if (n && !paused) Sand.animate(n);
  draw();
}

/* ---- fingers: one draws, two zoom and look around ---- */
const downs = new Map(); let stroke = null, pinch = null, picking = false;
const spot = e => { const r = pit.getBoundingClientRect(); return [Math.floor((e.clientX - r.left - Z.x) / Z.k / cell), Math.floor((e.clientY - r.top - Z.y) / Z.k / cell)]; };
const put1 = (x, y) => { Sand.paint(x, y, cells(), S.mat, S.shape, S.over); if (S.mirror) Sand.paint(width - 1 - x + (cells() & 1 ? 0 : 1), y, cells(), S.mat, S.shape, S.over); };
function along(path) { const step = Math.max(1, cells() / 4); let [x, y] = path[0]; put1(x, y); for (const [a, b] of path.slice(1)) { const n = Math.ceil(Math.hypot(a - x, b - y) / step); for (let k = 1; k <= n; k++) put1(Math.round(x + (a - x) * k / n), Math.round(y + (b - y) * k / n)); x = a; y = b; } }
function dab() { along(stroke.path); stroke.path = [stroke.path[stroke.path.length - 1]]; }
function look() { const [a, b] = [...downs.values()], r = pit.getBoundingClientRect(); return { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top }; }
pit.addEventListener('pointerdown', e => {
  if (e.button) return; e.preventDefault(); try { pit.setPointerCapture(e.pointerId); } catch (x) {} downs.set(e.pointerId, [e.clientX, e.clientY]);
  if (downs.size === 2) {   // what the first finger had just drawn is taken back
    if (stroke && performance.now() - stroke.at < 300 && !stroke.line) undo(); stroke = null; Sand.letGo(); pinch = { ...look(), z: Z }; return;
  }
  if (downs.size > 2 || pinch) return;
  if (picking) return; const p = spot(e);
  if (S.mat === HAND) { Sand.grab(...p, Math.max(8, 30 / cell / Z.k)); return; }
  keep(); stroke = S.tool === 'line' ? { id: e.pointerId, line: true, from: p, to: p } : { id: e.pointerId, path: [p], at: performance.now() }; if (stroke.path) dab();
});
pit.addEventListener('pointermove', e => {
  if (!downs.has(e.pointerId)) return; downs.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch) { if (downs.size < 2) return; const n = look(), k = clamp(pinch.z.k * n.d / pinch.d, 1, 8), f = k / pinch.z.k; zoom(k, n.x - (pinch.x - pinch.z.x) * f, n.y - (pinch.y - pinch.z.y) * f); return; }
  if (S.mat === HAND) { Sand.drag(...spot(e)); return; }
  if (!stroke || stroke.id !== e.pointerId) return; if (stroke.line) { stroke.to = spot(e); return; }
  const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const c of l.length ? l : [e]) stroke.path.push(spot(c));
});
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pit.addEventListener(n, e => {
  if (!downs.delete(e.pointerId)) return;
  if (pinch) { if (!downs.size) pinch = null; return; } Sand.letGo();
  if (picking) { if (n === 'pointerup') pickAt(spot(e)); return; }
  if (!stroke || stroke.id !== e.pointerId) return; if (stroke.line) { if (n === 'pointerup') lines(stroke).forEach(along); } else if (stroke.path.length > 1) dab(); stroke = null;
});
pit.addEventListener('touchstart', e => e.preventDefault(), { passive: false });   // no magnifier, no swipe back
document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('gesturestart', e => e.preventDefault());
// The dropper takes the material under the finger, or the nearest one. Empty space gives the eraser.
function pickAt([x, y]) {
  let best = BACKGROUND, near = 99; for (let b = -4; b < 5; b++) for (let a = -4; a < 5; a++) { const X = x + a, Y = y + b, d = a * a + b * b; if (X < 0 || Y < 0 || X >= width || Y >= MAX_Y_IDX || d >= near) continue; const e = gameImagedata32[Y * width + X]; if (e !== BACKGROUND) { near = d; best = e; } }
  picking = false; choose(Sand.ZOMBIES.includes(best) ? HAND : best);
}

/* ---- the panel ---- */
const swatch = e => e === HAND ? I.hand : e === BACKGROUND ? '<i class="sw" style="background:repeating-linear-gradient(135deg,#000 0 4px,#777 4px 6px)"></i>' : `<i class="sw" style="background:${css(e)}"></i>`;
function choose(e) { S.mat = e; show(); }
function show() {
  const hand = S.mat === HAND, set = (id, h) => { if ($(id).innerHTML !== h) $(id).innerHTML = h; };
  set('mat', `${swatch(S.mat)}<b>${NAMES.get(S.mat)}</b>${I.up}`); $('mat').setAttribute('aria-label', `Material: ${NAMES.get(S.mat)}`);
  set('pick', I.pick); $('pick').classList.toggle('on', picking); $('pick').setAttribute('aria-pressed', picking);
  const br = S.tool === 'brush'; set('brush', I[S.shape] + (br && !hand ? I.up : '')); set('line', I['s-' + S.figure] + (!br && !hand ? I.up : '')); $('brush').classList.toggle('on', br && !hand); $('line').classList.toggle('on', !br && !hand); $('brush').setAttribute('aria-pressed', br); $('line').setAttribute('aria-pressed', !br);
  set('size', LABELS[S.size]); set('opts', I.opts); for (const id of ['brush', 'line', 'size', 'opts']) $(id).disabled = hand;
  set('pause', paused ? I.play : I.pause); $('pause').setAttribute('aria-label', paused ? 'Play' : 'Pause'); $('pause').classList.toggle('on', paused); set('undo', I.undo); $('undo').disabled = !back.length;
  if ($('win').dataset.only === 'false') for (const b of $('win').querySelectorAll('.cell')) { b.classList.toggle('on', +b.dataset.a === S.mat); b.setAttribute('aria-pressed', +b.dataset.a === S.mat); }
  set('spigots', I.tap); set('people', I.man); set('floor', I.floor); $('floor').classList.toggle('on', Sand.floor); $('floor').setAttribute('aria-pressed', Sand.floor); set('save', I.save); set('flag', I.flag); set('trash', I.trash); set('gear', I.gear); keepSet();
}
function keep(all) { const o = Sand.save(); if (all) o.set = around(); back.push(o); if (back.length > 12) back.shift(); $('undo').disabled = false; }
function undo() { const o = back.pop(); if (o) { Sand.load(o); if (o.set) arrange(o.set); } show(); }

/* ---- what opens from a button ---- */
let anchor = null;
function shut() { $('pop').hidden = $('veil').hidden = $('sheet').hidden = true; if (anchor) anchor.setAttribute('aria-expanded', false); anchor = null; }
function pop(id, html, act) {   // act gets the name on the tapped button
  const p = $('pop'), b = $(id), again = anchor === b && !p.hidden; shut(); anchor = b; b.setAttribute('aria-expanded', true); p.innerHTML = html; p.style.animation = again ? 'none' : ''; $('veil').hidden = p.hidden = false; p.setAttribute('aria-label', b.getAttribute('aria-label'));
  p.style.left = '0'; const r = b.getBoundingClientRect(), w = p.offsetWidth, most = innerWidth - parseFloat(getComputedStyle($('sheet')).paddingRight || 0) - 8, x = clamp(r.left + r.width / 2 - w / 2, 8, Math.max(8, most - w));
  p.style.left = x + 'px'; p.style.bottom = innerHeight - r.top + 9 + 'px'; p.style.setProperty('--at', clamp(r.left + r.width / 2 - x, 24, w - 24) + 'px');
  p.onclick = e => { const t = e.target.closest('[data-a]'); if (t && !t.disabled) act(t.dataset.a, t); };
}
function sheet(title, html, act, { mid = false, text = '', exit = shut } = {}) {
  const s = $('sheet'); $('pop').hidden = true; $('veil').hidden = true; s.className = mid ? 'mid' : ''; s.setAttribute('aria-label', title); s.innerHTML = `<header><h2>${title}</h2><button class="${text ? 'text' : ''}" aria-label="Close">${text || I.x}</button></header><div id="body">${html}</div>`; s.hidden = false; $('veil').hidden = !mid;
  s.querySelector('header button').onclick = exit; $('body').onclick = e => { const t = e.target.closest('[data-a]'); if (t) act(t.dataset.a, t); };
}
// The elements are in a small window over the sand. The game goes on, you can draw beside it, and it stays open until you close it.
function materials(now, only, done) {
  const w = $('win'), old = !w.hidden && w.dataset.only === String(!!only) && $('list').scrollTop; w.dataset.only = !!only; w.setAttribute('aria-label', 'Elements');
  w.innerHTML = `<header><h3>${only ? 'Pour what?' : 'Elements'}</h3><i></i><button aria-label="Close">${I.x}</button></header><div id="list">` + GROUPS.map(([g, l]) => { const c = l.filter(([, e]) => !only || Sand.LOOSE.has(e)); return c.length ? `<h4>${g}</h4><div class="tiles">${c.map(([n, e]) => `<button class="cell${e === now ? ' on' : ''}" data-a="${e}">${swatch(e)}<span>${n}</span></button>`).join('')}</div>` : ''; }).join('') + '</div>';
  w.hidden = false; $('mat').setAttribute('aria-expanded', !only); place(); $('list').scrollTop = old || 0; if (!old) { const on = w.querySelector('.cell.on'); if (on) $('list').scrollTop = Math.max(0, on.offsetTop - 60); }
  w.querySelector('header button').onclick = () => { hide(); if (only) spigots(); }; $('list').onclick = e => { const t = e.target.closest('[data-a]'); if (t) done(+t.dataset.a); };
  const h = w.querySelector('header'); let from = null;
  h.onpointerdown = e => { if (e.target.closest('button')) return; try { h.setPointerCapture(e.pointerId); } catch (x) {} const r = w.getBoundingClientRect(); from = [e.clientX - r.left, e.clientY - r.top]; };
  h.onpointermove = e => { if (!from) return; const [x, y, a, b] = room(); S.winX = a > x ? clamp((e.clientX - from[0] - x) / (a - x), 0, 1) : 0; S.winY = b > y ? clamp((e.clientY - from[1] - y) / (b - y), 0, 1) : 1; place(); };
  h.onpointerup = h.onpointercancel = () => { if (from) keepSet(); from = null; };
}
// Where the window's corner may go: over the sand, clear of the clock. Its place is kept as a part of that, so it fits every screen.
function room() { const c = getComputedStyle($('sheet')), w = $('win'), x = 8 + (parseFloat(c.paddingLeft) || 0), y = parseFloat(c.paddingTop) || 8; return [x, y, Math.max(x, innerWidth - (parseFloat(c.paddingRight) || 0) - 8 - w.offsetWidth), Math.max(y, pit.getBoundingClientRect().bottom - 8 - w.offsetHeight)]; }
function place() { if ($('win').hidden) return; const [x, y, a, b] = room(); $('win').style.left = Math.round(x + (a - x) * S.winX) + 'px'; $('win').style.top = Math.round(y + (b - y) * S.winY) + 'px'; }
function hide() { $('win').hidden = true; $('mat').setAttribute('aria-expanded', false); }
function spigots() {
  pop('spigots', `<h3>Spigots</h3>${S.pours.map(([e, n], k) => `<div class="spig"><button data-a="e${k}">${swatch(e)}<span>${NAMES.get(e)}</span></button><div class="seg">${[0, 1, 2, 3, 4, 5].map(v => `<button data-a="n${k}${v}" class="${v === n ? 'on' : ''}" aria-pressed="${v === n}">${v || 'Off'}</button>`).join('')}</div></div>`).join('')}<div class="links"><button data-a="off">Turn all off</button><button data-a="reset">Reset</button></div>`, a => {
    if (a[0] === 'e') return shut(), materials(S.pours[a[1]][0], true, e => { S.pours[a[1]][0] = e; hide(); pour(); keepSet(); spigots(); });
    if (a === 'off') S.pours.forEach(p => p[1] = 0); else if (a === 'reset') S.pours = POURS.map(p => [...p]); else S.pours[a[1]][1] = +a[2];
    pour(); keepSet(); spigots();
  });
}
function people() {
  pop('people', `<h3>Zombies</h3><div class="count"><button data-a="-1" aria-label="One less">${I.minus}</button><output>${zombies.length}</output><button data-a="1" aria-label="One more">${I.plus}</button><button data-a="5">+5</button></div><button class="opt" data-a="hand">${I.hand}Drag them</button><button class="opt" data-a="0" ${zombies.length ? '' : 'disabled'}>${I.trash}Remove all</button>`, a => {
    if (a === 'hand') { choose(HAND); return shut(); } S.zombies = a === '0' ? 0 : clamp(zombies.length + +a, 0, 60); Sand.letGo(); setZombieCount(S.zombies); keepSet(); people();
  });
}
const toggle = (a, icon, name, note, on) => `<button class="sw2" role="switch" aria-checked="${on}" data-a="${a}">${icon}<span>${name}<small>${note}</small></span><b class="tog"></b></button>`;
const options = () => pop('opts', `<h3>Drawing</h3>${toggle('mirror', I.mirror, 'Symmetry', 'Mirror everything you draw from left to right', S.mirror)}${toggle('over', I.layers, 'Overwrite', 'When off, drawing only fills empty space', S.over)}`, (a, t) => { S[a] = !S[a]; t.setAttribute('aria-checked', S[a]); keepSet(); });
const OPEN = {
  mat: () => { const w = $('win'); if (!w.hidden && w.dataset.only === 'false') hide(); else materials(S.mat, false, choose); },
  pick: () => { picking = !picking; show(); if (picking) toast(I.pick, 'Tap a material in the picture', 3000); },
  brush: () => { if (S.tool !== 'brush') { S.tool = 'brush'; return show(); } pop('brush', `<h3>Brush</h3>${Object.entries(BRUSHES).map(([k, n]) => `<button class="opt${S.shape === k ? ' on' : ''}" data-a="${k}">${I[k]}${n}${S.shape === k ? `<em>${I.check}</em>` : ''}</button>`).join('')}`, a => { S.shape = a; shut(); show(); }); },
  line: () => { if (S.tool !== 'line') { S.tool = 'line'; return show(); } pop('line', `<h3>Shape</h3><div class="shapes">${Object.entries(SHAPES).map(([k, [n]]) => `<button data-a="${k}" class="${S.figure === k ? 'on' : ''}" aria-pressed="${S.figure === k}">${I['s-' + k]}${n}</button>`).join('')}</div>`, a => { S.figure = a; shut(); show(); }); }, opts: options, spigots, people,
  size: () => pop('size', `<h3>Size</h3>${[5, 4, 3, 2, 1, 0].map(k => `<button class="opt${S.size === k ? ' on' : ''}" data-a="${k}"><span class="dot"><b style="width:${4 + k * 3}px;height:${4 + k * 3}px"></b></span>${LABELS[k]}${S.size === k ? `<em>${I.check}</em>` : ''}</button>`).join('')}`, a => { S.size = +a; shut(); show(); }),
  pause: () => { paused = !paused; show(); }, undo,
  floor: () => { Sand.setFloor(!Sand.floor); show(); toast(I.floor, Sand.floor ? 'Floor on: sand piles up' : 'Floor off: sand falls out', 2000); },
  trash: () => pop('trash', '<h3>Clear the canvas?</h3><button class="opt red" data-a="1">Clear</button>', () => { keep(); Sand.clear(); shut(); show(); }),
  flag: async () => { const c = await disk('readonly', s => s.get('checkpoint')).catch(() => null); pop('flag', `<h3>Checkpoint</h3><p>Remember this moment, and jump back to it as often as you like.</p><button class="opt" data-a="set">${I.flag}Set checkpoint</button><button class="opt" data-a="go" ${c ? '' : 'disabled'}>${I.undo}Go back to it</button>`, async a => {
    shut(); if (a === 'go') { keep(); Sand.load(c.world); show(); } else disk('readwrite', s => s.put({ id: 'checkpoint', world: Sand.save() })).then(() => toast(I.flag, 'Checkpoint set', 2000), noroom); }); },
  save: pictures, gear: settings
};
for (const id in OPEN) $(id).onclick = () => { if (picking && id !== 'pick') picking = false; const open = anchor === $(id) && !$('pop').hidden; if (open) shut(); else OPEN[id](); };
$('veil').onclick = shut;
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('pop').hidden && $('sheet').hidden) hide(); shut(); } if (e.key === ' ' && !e.target.closest('button,a,input')) { e.preventDefault(); OPEN.pause(); } if (e.key === 'z' && (e.metaKey || e.ctrlKey)) undo(); });

/* ---- saved pictures and the checkpoint, on this phone only ---- */
const disk = (mode, go) => new Promise((yes, no) => { const o = indexedDB.open('sand', 1); o.onupgradeneeded = () => o.result.createObjectStore('worlds', { keyPath: 'id' }); o.onerror = () => no(o.error); o.onsuccess = () => { const t = o.result.transaction('worlds', mode), r = go(t.objectStore('worlds')); t.oncomplete = () => { o.result.close(); yes(r.result); }; t.onabort = t.onerror = () => { o.result.close(); no(t.error); }; }; });
const noroom = () => toast(I.info, 'It could not be saved', 3000);
let shelf = 'mine', thumbs = {};
async function pictures() {
  const tabs = `<div class="seg wide">${[['mine', 'My scenes'], ['samples', 'Samples']].map(([k, n]) => `<button data-a="${k}" class="${shelf === k ? 'on' : ''}" aria-pressed="${shelf === k}">${n}</button>`).join('')}</div>`;
  if (shelf === 'samples') return sheet('Scenes', `${tabs}<div class="card">${SAMPLES.map((s, k) => `<button class="row" data-a="${k}"><img alt="" src="${thumb(s)}"><span>${s.name}</span><b class="load">Load</b></button>`).join('')}</div>`, a => { if (a === 'mine') { shelf = a; return pictures(); } if (a !== 'samples') { shut(); sample(SAMPLES[+a]); } });
  const l = (await disk('readonly', s => s.getAll()).catch(() => [])).filter(p => p.id !== 'checkpoint').sort((a, b) => b.id - a.id);
  sheet('Scenes', `${tabs}<button class="opt" data-a="new">${I.save}Save this scene</button>${l.length ? `<div class="pics">${l.map(p => { const d = new Date(p.id); return `<div class="pic"><button data-a="o${p.id}" aria-label="Open the scene of ${d.toLocaleString()}"><img alt="" src="${p.thumb}"></button><div>${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}<button data-a="d${p.id}" aria-label="Delete">${I.trash}</button></div></div>`; }).join('')}</div>` : '<p class="note">Nothing saved yet. Scenes stay on this device.</p>'}`, async (a, t) => {
    if (a === 'samples' || a === 'mine') { shelf = a; return pictures(); }
    if (a === 'new') { const c = document.createElement('canvas'), k = 280 / width; c.width = 280; c.height = Math.round(height * k); c.getContext('2d').drawImage(view, 0, 0, c.width, c.height); await disk('readwrite', s => s.put({ id: Date.now(), thumb: c.toDataURL('image/png'), world: Sand.save(), set: around() })).catch(noroom); return pictures(); }
    const p = l.find(p => p.id === +a.slice(1)); if (a[0] === 'o') { keep(true); Sand.load(p.world); if (p.set) arrange(p.set); shut(); show(); }
    else if (t.dataset.sure) { await disk('readwrite', s => s.delete(p.id)).catch(noroom); pictures(); } else { t.dataset.sure = 1; t.textContent = 'Delete?'; t.style.color = '#FF7A70'; }
  });
}
// The spigots and the number of zombies belong to a scene too
const around = () => ({ pours: S.pours.map(([e, n]) => [Sand.num(e), n]), zombies: zombies.length });
function arrange(o) { S.pours = o.pours.map(([e, n]) => [Sand.ALL[e], n]); pour(); Sand.letGo(); S.zombies = o.zombies; setZombieCount(o.zombies); keepSet(); }
function sample(s) {
  const d = sketch(width, height - 1); s.draw(d); keep(true); Sand.clear(); Sand.setFloor(true); gameImagedata32.set(d.px); Sand.letGo(); setZombieCount(0); arrange({ pours: s.pours.map(([e, n]) => [Sand.num(e), n]), zombies: d.zombies.length });
  d.zombies.forEach(([x, y], k) => { const c = zombies[k].compositeBody, p = c.bodies[0].position; Matter.Composite.translate(c, { x: clamp(x, 14, width - 14) - p.x, y: y - p.y }); }); zoom(1, 0, 0); show();
}
// A small picture of a sample: the same drawing, shrunk so that thin lines stay
function thumb(s) {
  const at = s.name + width + 'x' + height; if (thumbs[at]) return thumbs[at]; const d = sketch(width, height - 1); s.draw(d);
  for (const [x, y] of d.zombies) { d.blob(x, y, 5, ZOMBIE); d.blob(x, y, 2, BACKGROUND); const p = (a, b) => [(x + a) / d.w, (y + b) / d.h]; d.line([p(0, 5), p(0, 18), p(-5, 30)], ZOMBIE, 1); d.line([p(0, 18), p(5, 30)], ZOMBIE, 1); d.line([p(-6, 16), p(0, 8), p(6, 16)], ZOMBIE, 1); }
  const c = document.createElement('canvas'), k = Math.max(1, d.h / 150), g = c.getContext('2d'); c.width = Math.floor(d.w / k); c.height = Math.floor(d.h / k); const im = g.createImageData(c.width, c.height), o = new Uint32Array(im.data.buffer);
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { let e = BACKGROUND; for (let b = Math.floor(y * k); b < (y + 1) * k && e === BACKGROUND; b++) for (let a = Math.floor(x * k); a < (x + 1) * k && e === BACKGROUND; a++) if (a < d.w && b < d.h) e = d.px[b * d.w + a]; o[y * c.width + x] = e; }
  g.putImageData(im, 0, 0); return thumbs[at] = c.toDataURL('image/png');
}

/* ---- settings and discoveries ---- */
function settings() {
  const tile = (c, i) => `<b class="tile" style="background:${c}">${i}</b>`, sw = (a, c, i, n, on) => `<button class="row" role="switch" aria-checked="${on}" data-a="${a}">${tile(c, i)}<span>${n}</span><b class="tog"></b></button>`;
  sheet('Settings', `<h3>Simulation</h3><div class="card"><div class="row">${tile('#4CC35A', I.speed)}<span>Speed</span><em id="rate">${S.speed} / s</em><button class="mini" data-a="speed" ${S.speed === 60 ? 'disabled' : ''}>Reset</button></div><div class="slide"><input type="range" id="speed" min="10" max="120" step="5" value="${S.speed}" aria-label="Speed"></div>
    <div class="row">${tile('#3B8BF5', I.grid)}<span>Pixel size</span><div class="seg"><button data-a="fine" class="${S.chunky ? '' : 'on'}">Fine</button><button data-a="chunky" class="${S.chunky ? 'on' : ''}">Chunky</button></div></div>${sw('glow', '#F29A3F', I.sun, 'Glow', S.glow)}${sw('bars', '#E5534B', I['s-heart'], 'Health bars', S.bars)}</div>
    <p class="note">Chunky pixels are twice as big and use less battery. Glow makes fire, lava and cryo light up what is around them.</p>
    <div class="card"><button class="row" data-a="finds">${tile('#C44DEB', I.star)}<span>Discoveries</span><em>${Sand.found.size} of ${Sand.FINDS.length}</em>${I.chev}</button></div>
    <div class="card"><a class="row" href="/">${tile('#5C5C60', I.home)}<span>dorrance.me</span>${I.chev}</a><a class="row" href="https://github.com/joshdon/ProjectSand" target="_blank" rel="noopener">${tile('#5C5C60', I.info)}<span>Made with Project Sand<small>By Josh Don and Ben Don, GNU GPL 3</small></span>${I.chev}</a></div>`, (a, t) => {
    if (a === 'finds') return finds(); if (a === 'speed') { S.speed = 60; keepSet(); return settings(); }
    if (a === 'fine' || a === 'chunky') { const c = a === 'chunky'; if (c !== S.chunky) { rescale(c); } keepSet(); return settings(); }
    if (a === 'glow' || a === 'bars') { S[a] = !S[a]; t.setAttribute('aria-checked', S[a]); } keepSet();
  }, { mid: true, text: 'Done' });
  $('speed').oninput = e => { S.speed = +e.target.value; $('rate').textContent = S.speed + ' / s'; document.querySelector('[data-a=speed]').disabled = S.speed === 60; keepSet(); };
}
function finds() { sheet('Discoveries', `<div class="card">${Sand.FINDS.map(([id, n, how]) => { const got = Sand.found.has(id); return `<div class="row">${got ? `<b class="tile" style="background:#C44DEB">${I.star}</b>` : '<b class="tile" style="background:#3A3A3C">?</b>'}<span>${got ? n : 'Not found yet'}<small>${how}</small></span></div>`; }).join('')}</div>`, () => {}, { mid: true, text: 'Back', exit: settings }); }
// Bigger or smaller grains: the picture is drawn again at the new size, so it still fills the screen
function sized(o, w) { const k = w / o.w, h = Math.round(o.h * k), c = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c[y * w + x] = o.cells[Math.min(o.h - 1, y / k | 0) * o.w + Math.min(o.w - 1, x / k | 0)]; return { w, h, cells: c, clones: [], floor: o.floor }; }
function rescale(chunky) { const o = Sand.save(); S.chunky = chunky; back = []; fit(); Sand.load(sized(o, width)); show(); }
let timer; function toast(icon, words, ms) { const t = $('toast'); t.innerHTML = `${icon}<span></span><button aria-label="Close">${I.x}</button>`; t.children[1].textContent = words; t.classList.add('on'); clearTimeout(timer); const off = () => t.classList.remove('on'); t.lastChild.onclick = off; timer = setTimeout(off, ms); }

/* ---- the world is kept when the page closes ---- */
const text = a => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); }, bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function put() { const o = Sand.save(); store('world', JSON.stringify({ ...o, v: 3, cells: text(o.cells) })); keepSet(); }
function get() {
  try { let o = JSON.parse(store('world')); if (!o) return; if (!o.v) o = first(o); else o.cells = bytes(o.cells); if (o.cells.length === o.w * o.h) Sand.load(o); } catch (e) {}
}
// A picture from the first day had its own materials and bigger grains
function first(o) {
  const NOW = [BACKGROUND, WALL, SAND, WATER, SALT, OIL, LAVA, ACID, NITRO, BRANCH, PLANT, ICE, WAX, ROCK, WALL, FIRE, TORCH, FUSE, GUNPOWDER, Sand.ROCKET, Sand.CLONER, SALT_WATER, STEAM, BACKGROUND, FIRE, FALLING_WAX].map(Sand.num), T = bytes(o.T), c = new Uint8Array(o.W * o.H);
  for (let y = 0; y < o.H; y++) for (let x = 0; x < o.W; x++) c[y * o.W + x] = NOW[T[(y + 1) * (o.W + 2) + x + 1]] || 0;
  return sized({ w: o.W, h: o.H, cells: c, floor: o.floor }, width);
}
let fresh = false;
addEventListener('pagehide', put);
document.addEventListener('visibilitychange', () => { if (document.hidden) { downs.clear(); stroke = pinch = null; Sand.letGo(); put(); if (fresh) location.reload(); } else if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {}); });
if ('serviceWorker' in navigator) { const had = navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) fresh = true; }); }   // a new version loads once the page is out of sight

show(); fit(); get(); show(); setZombieCount(S.zombies); new ResizeObserver(fit).observe(pit); requestAnimationFrame(t => { last = t; frame(t); });
if (!store('tip')) { store('tip', '1'); toast(I.plus, 'Pinch to zoom, then drag with two fingers', 6000); }
