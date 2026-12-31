// The sample scenes. Each one is drawn by code at the size of the screen, so it fits every screen. No page code. Free software under the
// GNU General Public License, version 3 or later. See LICENSE.
// How the materials shape them: lava eats walls but not rock, rock and soil fall when nothing holds them, ice, wax, walls, fuses and wood stay put.

// A drawing: x and y go from 0 to 1 over the screen, thickness and radius are in hundredths of its shorter side. px is one material for each grain.
function sketch(w, h) {
  const px = new Uint32Array(w * h).fill(BACKGROUND), u = Math.min(w, h) / 100; let seed = 7;
  const d = {
    w, h, u, px, zombies: [], rnd: () => (seed = seed * 16807 % 2147483647) / 2147483647, X: v => Math.round(v * w), Y: v => Math.round(v * h),
    dot(x, y, e, only) { if (x >= 0 && y >= 0 && x < w && y < h && (only === undefined || px[y * w + x] === only)) px[y * w + x] = e; },
    rect(x, y, x2, y2, e) { for (let b = d.Y(y); b < d.Y(y2); b++) for (let a = d.X(x); a < d.X(x2); a++) d.dot(a, b, e); },
    disc(x, y, r, e, only) { d.blob(x * w, y * h, r * u, e, only); },
    blob(cx, cy, r, e, only) { for (let b = Math.floor(cy - r); b <= cy + r; b++) for (let a = Math.floor(cx - r); a <= cx + r; a++) if ((a - cx) ** 2 + (b - cy) ** 2 <= r * r + .3) d.dot(a, b, e, only); },
    line(l, e, t = 1.5, only) { const r = Math.max(1, t * u / 2); for (let k = 1; k < l.length; k++) { const [x, y] = l[k - 1], [x2, y2] = l[k], n = Math.ceil(Math.hypot((x2 - x) * w, (y2 - y) * h)) || 1; for (let s = 0; s <= n; s++) d.blob((x + (x2 - x) * s / n) * w, (y + (y2 - y) * s / n) * h, r, e, only); } },
    // a filled outline
    poly(l, e) { const p = l.map(([x, y]) => [x * w, y * h]); for (let b = 0; b < h; b++) { const c = []; p.forEach(([x, y], k) => { const [x2, y2] = p[(k + 1) % p.length]; if ((y <= b) !== (y2 <= b)) c.push(x + (b - y) / (y2 - y) * (x2 - x)); }); c.sort((a, b) => a - b); for (let k = 0; k + 1 < c.length; k += 2) for (let a = Math.ceil(c[k]); a <= c[k + 1]; a++) d.dot(a, b, e); } },
    // points around x, y, in hundredths of the shorter side
    around(x, y, l) { return l.map(([a, b]) => [x + a * u / w, y + b * u / h]); },
    star(x, y, r) { return d.around(x, y, Array.from({ length: 10 }, (_, k) => [Math.sin(k * Math.PI / 5) * r * (k % 2 ? .42 : 1), -Math.cos(k * Math.PI / 5) * r * (k % 2 ? .42 : 1)])); },
    heart(x, y, r) { return d.around(x, y, Array.from({ length: 40 }, (_, k) => { const a = k * Math.PI / 20; return [Math.sin(a) ** 3 * r, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 15 * r]; })); },
    bowl(x, y, a, b) { const l = Array.from({ length: 41 }, (_, k) => [x - Math.cos(k * Math.PI / 40) * a, y + Math.sin(k * Math.PI / 40) * b]); d.line(l, WALL, 1.6); },
    tree(x, y, size) { const grow = (a, b, len, dir, n) => { const a2 = a + Math.sin(dir) * len, b2 = b - Math.cos(dir) * len; d.line([[a / w, b / h], [a2 / w, b2 / h]], n > 1 ? BRANCH : LEAF, n > 3 ? 1.3 : .4, BACKGROUND); if (n > 1) for (const s of [-1, 1]) grow(a2, b2, len * (.7 + d.rnd() * .15), dir + s * (.25 + d.rnd() * .35), n - 1); }; grow(x * w, y * h, size * u * .28, (d.rnd() - .5) * .2, 6); },
    icicles(y, n, long, e = ICE) { for (let k = 0; k < n; k++) { const x = (k + .5 + (d.rnd() - .5) * .5) / n, l = long * (.4 + d.rnd() * .6), t = .35 / n; d.poly([[x - t, y - .01], [x + t, y - .01], [x, y + l]], e); } },
    drops(y, y2, n, e) { for (let k = 0; k < n; k++) d.blob(d.rnd() * w, (y + d.rnd() * (y2 - y)) * h, 1, e); },
    zombie(x, y) { d.zombies.push([Math.round(x * w), Math.round(y * h)]); }
  };
  return d;
}

const OFF = [[SAND, 0], [WATER, 0], [SALT, 0], [OIL, 0]];
const SAMPLES = [
  { name: 'Lava cascade', pours: [[LAVA, 1], [WATER, 0], [SALT, 0], [OIL, 0]], draw(d) {
    for (let k = 0; k < 6; k++) { const y = .1 + k * .115, l = k % 2 ? [[1, y], [.2, y + .07]] : [[0, y], [.8, y + .07]]; d.line(l.map(([a, b]) => [a, b - 1.6 * d.u / d.h]), ROCK, 1.8); d.line(l, WALL, 1.6); }
    d.rect(0, .86, 1, 1, WATER); } },
  { name: 'Volcano', pours: OFF, draw(d) {
    d.rect(0, .9, 1, 1, SOIL); d.poly([[.2, .9], [.43, .45], [.57, .45], [.8, .9]], WALL); d.line([[.2, .895], [.42, .465]], PLANT, 1); d.line([[.58, .465], [.8, .895]], PLANT, 1); d.rect(0, .893, .2, .9, PLANT); d.rect(.8, .893, 1, .9, PLANT);
    d.poly([[.44, .44], [.56, .44], [.545, .74], [.455, .74]], ROCK); d.poly([[.455, .44], [.545, .44], [.53, .72], [.47, .72]], LAVA); d.rect(.47, .6, .53, .72, OIL); d.rect(.47, .71, .53, .72, WELL);
    for (const [x, s] of [[.06, 40], [.15, 28], [.86, 30], [.95, 42]]) d.tree(x, .9, s); } },
  { name: 'Fire and ice', pours: OFF, draw(d) { d.rect(0, .28, 1, .48, ICE); d.drops(.5, .6, 24, WATER); d.rect(0, .78, 1, 1, LAVA); d.line([[.2, .78], [.8, .78]], ROCK, 1.2); } },
  { name: 'Acid rain', pours: [[ACID, 1], [ACID, 1], [ACID, 1], [ACID, 1]], draw(d) {
    d.rect(0, .95, 1, 1, WALL); let x = .05; while (x < .9) { const wide = .09 + d.rnd() * .07, top = .35 + d.rnd() * .35, y = d.Y(top), a = d.X(x), b = d.X(Math.min(.96, x + wide)); d.rect(x, top, Math.min(.96, x + wide), .95, WALL);
      const g = Math.max(3, Math.round(d.u * 1.6)); for (let m = y + g; m < d.Y(.93) - g; m += g * 2) for (let n = a + g; n < b - g; n += g * 2) for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) d.dot(n + i, m + j, BACKGROUND); if (d.rnd() < .5) d.line([[(a + b) / 2 / d.w, top], [(a + b) / 2 / d.w, top - .05]], WALL, .6); x += wide + .012; }
    d.drops(0, .28, 40, ACID); d.zombie(.02, .85); d.zombie(.98, .85); } },
  { name: 'Forest', pours: OFF, draw(d) {
    const hill = x => .86 + Math.sin(x * 9) * .02 + Math.sin(x * 4 + 1) * .015, l = Array.from({ length: 51 }, (_, k) => [k / 50, hill(k / 50)]); for (const [x, s] of [[.07, 58], [.24, 74], [.42, 56], [.58, 80], [.93, 70]]) d.tree(x, hill(x), s);
    d.poly([...l, [1, 1], [0, 1]], SOIL); d.line(l.filter(([x]) => x < .65), PLANT, .8); d.line(l.filter(([x]) => x > .87), PLANT, .8); const p = Array.from({ length: 21 }, (_, k) => [.68 + k * .008, hill(.68) + Math.sin(k * Math.PI / 20) * .07]); d.poly(p, WATER); d.line(p, WALL, 1); d.zombie(.33, .7); } },
  { name: 'Ice cave', pours: OFF, draw(d) {
    d.rect(0, 0, 1, .06, WALL); d.rect(0, 0, .02, 1, WALL); d.rect(.98, 0, 1, 1, WALL); d.icicles(.06, 11, .1, WALL); d.icicles(.06, 14, .3); d.rect(.02, .06, .08, .9, ICE); d.rect(.92, .06, .98, .8, ICE); d.rect(.02, .88, .98, 1, ICE); for (let k = 0; k < 6; k++) if (k % 2) d.rect(.12 + k * .13, .83, .22 + k * .13, .89, ICE);
    for (let k = 0; k < 9; k++) d.poly([[k / 9, 1.01], [(k + 1) / 9, 1.01], [(k + .5) / 9, .94]], WALL); for (const x of [.17, .43, .69, .87]) d.zombie(x, .72); } },
  { name: 'Density tower', pours: OFF, draw(d) {
    const t = (24 * d.u) / d.w; [[NITRO, .2], [SALT_WATER, .39], [WATER, .58], [OIL, .77]].forEach(([e, y]) => d.rect(.5 - t, y, .5 + t, y + .19, e)); d.line([[.5 - t * 1.12, .14], [.5 - t, .18], [.5 - t, .96], [.5 + t, .96], [.5 + t, .18], [.5 + t * 1.12, .14]], WALL, 1.6);
    const s = 9 * d.u / d.w; for (const [x, a, b] of [[(.5 - t * 1.12) / 2, SAND, WATER], [1 - (.5 - t * 1.12) / 2, ROCK, OIL]]) { d.rect(x - s, .66, x + s, .8, a); d.rect(x - s, .8, x + s, .96, b); d.line([[x - s * .35, .46], [x - s * .35, .54], [x - s, .61], [x - s, .96], [x + s, .96], [x + s, .61], [x + s * .35, .54], [x + s * .35, .46]], WALL, 1.6); } } },
  { name: 'Mixing bowl', pours: [[SAND, 1], [WATER, 1], [SALT, 1], [OIL, 1]], draw(d) {
    const n = 2.2 * d.u / d.w; for (const x of [.3, .7]) for (const s of [-1, 1]) d.line([[x + s * .17, .1], [x + s * n, .22], [x + s * n, .28]], WALL, 1.4);
    const g = 5 * d.u; for (let y = d.Y(.35), r = 0; y < d.Y(.56); y += g, r++) for (let x = d.X(.12) + r % 2 * g / 2; x < d.X(.88); x += g) d.blob(x, y, Math.max(1, d.u * .5), WALL); d.bowl(.5, .6, .46, .37); } },
  { name: 'Melting stars', pours: OFF, draw(d) {
    for (const [x, y, r] of [[.5, .36, 22], [.14, .2, 9], [.86, .2, 9], [.14, .56, 8], [.86, .56, 8]]) { const l = d.star(x, y, r); d.poly(l, WAX); for (const k of [2, 4, 6, 8]) d.disc(l[k][0], l[k][1] + 1.2 * d.u / d.h, .7, TORCH); }
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; d.line(d.around(.5, .09, [[Math.sin(a) * 2, Math.cos(a) * 2], [Math.sin(a) * 7, Math.cos(a) * 7]]), FUSE, .7); } d.disc(.5, .09, 1, TORCH); d.bowl(.5, .68, .42, .28); } },
  { name: 'Zombie maze', pours: OFF, draw(d) {
    const n = Math.max(3, Math.floor(d.w / 56)), m = Math.max(3, Math.floor(d.h / 54)), seen = new Set(), t = 6, cx = d.w / n, cy = d.h / m; d.px.fill(WAX); const room = (a, b, a2, b2) => { for (let y = Math.round(Math.min(b, b2) * cy + t / 2); y < Math.round((Math.max(b, b2) + 1) * cy - t / 2); y++) for (let x = Math.round(Math.min(a, a2) * cx + t / 2); x < Math.round((Math.max(a, a2) + 1) * cx - t / 2); x++) d.dot(x, y, BACKGROUND); };
    const go = (a, b) => { seen.add(a + ',' + b); room(a, b, a, b); const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(v => [d.rnd(), v]).sort((p, q) => p[0] - q[0]); for (const [, [x, y]] of next) { const p = a + x, q = b + y; if (p >= 0 && q >= 0 && p < n && q < m && (!seen.has(p + ',' + q) || d.rnd() < .06)) { room(a, b, p, q); if (!seen.has(p + ',' + q)) go(p, q); } } }; go(0, 0);
    for (let k = 0; k < 8; k++) d.zombie((Math.floor(d.rnd() * n) + .5) / n, (Math.floor(d.rnd() * m) + .35) / m); } },
  { name: 'Fireworks', pours: OFF, draw(d) {
    const base = .93; [[.1, .42, Sand.ROCKET], [.3, .56, NAPALM], [.5, .68, Sand.ROCKET], [.7, .56, NITRO], [.9, .42, Sand.ROCKET]].forEach(([x, y, e]) => {
      const s = 5 * d.u / d.w, c = 4 * d.u / d.h; d.poly([[x - s, y - c], [x + s, y - c], [x + s * .7, y], [x - s * .7, y]], e); d.line([[x - s * 1.15, y - c * 1.3], [x - s * .7, y], [x + s * .7, y], [x + s * 1.15, y - c * 1.3]], WALL, 1);
      const l = [[x, y - c * .5], [x, y + .01]]; for (let v = y + .02, k = 0; v < base - .01; v += .02, k++) l.push([x + (k % 2 ? 1 : -1) * .9 * d.u / d.w, v]); l.push([x, base]); d.line(l, FUSE, .7); });
    d.line([[.1, base], [.9, base]], FUSE, .7); d.disc(.5, base + 1.4 * d.u / d.h, 1, TORCH); } },
  { name: 'Lava ice cave', pours: OFF, draw(d) {
    d.px.fill(ICE); const l = []; for (let k = 0; k <= 60; k++) { const t = k / 60; l.push([.5 - Math.cos(t * Math.PI * 5) * .36, .05 + t * .84 + Math.sin(k * 1.7) * .008]); } l.unshift([.14, 0]);
    d.line(l.map(([x, y]) => [x, y + 2.4 * d.u / d.h]), ROCK, 8); d.line(l, BACKGROUND, 8); d.line(l.map(([x, y]) => [x, y + 2.4 * d.u / d.h]), LAVA, 2.4); d.disc(.86, .93, 8, ROCK); d.disc(.86, .92, 6.5, LAVA); d.rect(.6, .8, 1, .915, ICE); d.line(l, BACKGROUND, 5, ICE); } },
  { name: 'Steam room', pours: OFF, draw(d) { d.rect(0, 0, 1, .14, ICE); d.icicles(.14, 16, .2); d.drops(.38, .65, 30, WATER); d.rect(0, .8, 1, 1, LAVA); for (const x of [.2, .5, .8]) d.rect(x - .05, .775, x + .05, .81, ROCK); } },
  { name: 'Ice sculptures', pours: OFF, draw(d) {
    d.rect(0, .95, 1, 1, WALL); const stand = (x, y) => d.line(d.around(x, y, [[-7, 11], [7, 11]]), WALL, 1.4); for (const [x, y] of [[.16, .16], [.5, .16], [.33, .46], [.7, .46]]) stand(x, y);
    d.disc(.16, .16, 10, ICE); d.disc(.16, .16, 7, BACKGROUND); d.disc(.5, .16, 10, ICE); d.disc(.5 + 7 * d.u / d.w, .16 - 3 * d.u / d.h, 5, BACKGROUND); d.poly(d.heart(.33, .46, 10), ICE); d.line(d.around(.33, .46, [[0, 8], [0, 11]]), ICE, 2); d.poly(d.star(.7, .46, 12), ICE); d.line(d.around(.7, .46, [[-6, 10.3], [6, 10.3]]), ICE, 1);
    for (let k = 0; k < 5; k++) { const x = .1 + k * .2, f = .95 * d.h / d.h; for (const [y, r] of [[6, 6.5], [14, 4.6], [20, 3]]) d.disc(x, f - y * d.u / d.h, r, ICE); for (const s of [-1, 1]) d.disc(x + s * 1.1 * d.u / d.w, f - 20.5 * d.u / d.h, .5, BACKGROUND); } } },
  { name: 'Fireballs', pours: OFF, draw(d) { d.rect(0, .5, .5, 1, LAVA); d.rect(.5, .5, 1, 1, OIL); d.line([[.505, .45], [.505, 1]], WALL, 1.4); } }
];
