// The sand itself: every material and what it does to the others. No page code, so node can test it.
// The world is a grid of grains with a border one cell wide. The border is wall, and the bottom of it is a drain when the floor is open.
(function (root) {
  const NAMES = ['EMPTY', 'WALL', 'SAND', 'WATER', 'SALT', 'OIL', 'LAVA', 'ACID', 'NITRO', 'WOOD', 'PLANT', 'ICE', 'WAX', 'ROCK', 'GLASS', 'FIRE', 'TORCH', 'FUSE', 'POWDER', 'ROCKET', 'CLONER',
    'BRINE', 'STEAM', 'SMOKE', 'EMBER', 'MELT', 'DRAIN'];   // this row is made by the others, never picked
  const M = {}; NAMES.forEach((n, i) => M[n] = i);
  const { EMPTY, WALL, SAND, WATER, SALT, OIL, LAVA, ACID, NITRO, WOOD, PLANT, ICE, WAX, ROCK, GLASS, FIRE, TORCH, FUSE, POWDER, ROCKET, CLONER, BRINE, STEAM, SMOKE, EMBER, MELT, DRAIN } = M;
  const N = NAMES.length, table = o => { const a = new Float32Array(N); for (const k in o) a[M[k]] = o[k]; return a; };
  const LIQUID = table({ WATER: 1, OIL: 1, LAVA: 1, ACID: 1, NITRO: 1, BRINE: 1, MELT: 1 });
  const GRAIN = table({ SAND: 1, SALT: 1, POWDER: 1, ROCKET: 1, ROCK: 1 });
  const GAS = table({ FIRE: 1, STEAM: 1, SMOKE: 1 });
  const HOT = table({ FIRE: 1, EMBER: 1, LAVA: 1, TORCH: 1 });
  const DENSITY = table({ MELT: 2, OIL: 2.2, WATER: 3, ACID: 3.2, BRINE: 3.5, NITRO: 4, LAVA: 7, SAND: 6, SALT: 5, POWDER: 5, ROCKET: 5, ROCK: 8 });
  const RUN = table({ WATER: 5, OIL: 3, LAVA: 1, ACID: 4, NITRO: 4, BRINE: 5, MELT: 1 });     // how far a liquid runs sideways in one tick
  const LAZY = table({ LAVA: .65, MELT: .7, OIL: .15 });                                     // how often it does not move at all
  const BURNS = table({ OIL: .3, WOOD: .03, PLANT: .16, WAX: .12, MELT: .03, FUSE: .45, POWDER: .5, ROCKET: .3, NITRO: 1 });
  const DISSOLVES = table({ SAND: .06, SALT: .1, WOOD: .05, PLANT: .1, ICE: .05, WAX: .02, ROCK: .03, FUSE: .06, POWDER: .08, ROCKET: .08, OIL: .02, TORCH: .03 });
  const rnd = Math.random;

  function World(W, H) {
    const w = W + 2, size = w * (H + 2);
    // type, life (or a liquid's direction, or what a cloner copies), color, falling speed, last tick it moved
    const T = new Uint8Array(size), L = new Uint8Array(size), C = new Uint8Array(size), V = new Uint8Array(size), S = new Uint8Array(size);
    const near = [-w, w, -1, 1], round = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1];
    let tk = 1, open = false, booms = [];
    const flying = [];   // grains thrown through the air: { x, y, vx, vy, t, c, life }
    const world = { W, H, w, T, L, C, flying, spouts: [], tick, set, paint, load, save, clear, at: (x, y) => T[(y + 1) * w + x + 1],
      get floor() { return !open; }, set floor(on) { open = !on; edge(); } };

    function edge() {
      for (let x = 0; x < w; x++) { T[x] = WALL; T[size - w + x] = open ? DRAIN : WALL; }
      for (let i = 0; i < size; i += w) T[i] = T[i + w - 1] = WALL;
    }
    edge();
    function set(i, t, life) {
      T[i] = t; C[i] = rnd() * 256; V[i] = 0; S[i] = tk;
      L[i] = life !== undefined ? life : t === FIRE ? 18 + rnd() * 30 : t === EMBER ? 110 + rnd() * 140 : t === STEAM ? 150 + rnd() * 100 : t === SMOKE ? 30 + rnd() * 50 : LIQUID[t] ? rnd() * 2 : 0;
    }
    function swap(a, b) {
      let x = T[a]; T[a] = T[b]; T[b] = x; x = L[a]; L[a] = L[b]; L[b] = x; x = C[a]; C[a] = C[b]; C[b] = x; x = V[a]; V[a] = V[b]; V[b] = x;
      S[b] = tk; if (T[a] !== EMPTY) S[a] = tk;
    }
    const sinks = (t, into) => into === EMPTY || GAS[into] || (LIQUID[into] && DENSITY[t] > DENSITY[into] && rnd() < .45);

    // Down, then to a side. True when it moved.
    function fall(i, t) {
      let at = i, steps = 1 + (V[i] >> 2);
      while (steps--) {
        const b = at + w, u = T[b];
        if (u === DRAIN) { set(at, EMPTY, 0); return true; }
        if (!sinks(t, u)) break;
        swap(at, b); at = b;
        if (LIQUID[u]) { V[at] = 0; return true; }
      }
      if (at !== i) { if (V[at] < 12) V[at]++; return true; }
      V[i] = 0;
      if (t === ROCK) return false;
      const d = rnd() < .5 ? 1 : -1;
      for (const s of [d, -d]) if (sinks(t, T[i + w + s]) && (T[i + s] === EMPTY || GAS[T[i + s]] || LIQUID[T[i + s]])) { swap(i, i + w + s); return true; }
      return false;
    }
    function run(i, t) {
      const d = L[i] ? 1 : -1; let to = i;
      for (let k = 1; k <= RUN[t]; k++) { const u = T[i + d * k]; if (u !== EMPTY && !GAS[u]) break; to = i + d * k; if (T[to + w] === EMPTY) break; }
      if (to === i) L[i] = L[i] ? 0 : 1; else swap(i, to);
    }
    function rise(i, chance) {
      if (rnd() > chance) return;
      const j = i - w + ((rnd() * 3) | 0) - 1, k = T[j] === EMPTY ? j : i + (rnd() < .5 ? 1 : -1);
      if (T[k] === EMPTY) swap(i, k);
      else if (T[i] === STEAM && LIQUID[T[i - w]]) swap(i, i - w);
    }

    function ignite(i, sure) {
      const t = T[i]; if (!BURNS[t] || (!sure && rnd() > BURNS[t])) return false;
      if (t === NITRO) { set(i, FIRE); booms.push(i, 10); }
      else if (t === POWDER) { set(i, FIRE); if (rnd() < .22) booms.push(i, 4); }
      else if (t === ROCKET) launch(i);
      else if (t === WOOD) set(i, EMBER);
      else if (t === FUSE) set(i, EMBER, 9);
      else if (t === WAX) set(i, MELT);
      else set(i, FIRE, t === PLANT ? 14 + rnd() * 20 : 40 + rnd() * 50);
      return true;
    }
    function launch(i) {
      const c = C[i]; set(i, FIRE, 8);
      if (flying.length < 1200) flying.push({ x: i % w, y: (i / w) | 0, vx: (rnd() - .5) * .7, vy: -1.6 - rnd() * .9, t: ROCKET, c, life: 34 + rnd() * 34 });
    }
    function burst(p) {
      const n = 46, sp = .7 + rnd() * .6;
      for (let k = 0; k < n && flying.length < 1500; k++) { const a = k / n * 6.283, s = sp * (rnd() < .3 ? .5 : .85 + rnd() * .25); flying.push({ x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - .25, t: FIRE, c: p.c, life: 26 + rnd() * 30 }); }
    }
    function boom(i, r) {
      const cx = i % w, cy = (i / w) | 0, R = r * 1.7;
      for (let y = Math.max(1, Math.ceil(cy - R)); y <= Math.min(H, cy + R); y++) for (let x = Math.max(1, Math.ceil(cx - R)); x <= Math.min(W, cx + R); x++) {
        const j = y * w + x, t = T[j], dx = x - cx, dy = y - cy, d = Math.sqrt(dx * dx + dy * dy) + rnd() * 1.5;
        if (d > R || t === WALL || t === CLONER) continue;
        if (BURNS[t] && t !== WAX && t !== MELT) { if (d < r || rnd() < .3) ignite(j, true); continue; }
        if (t !== EMPTY && !GAS[t] && (GRAIN[t] || LIQUID[t] || d < r) && flying.length < 1200 && rnd() < .75) {
          const f = (1.5 - d / R) * (.9 + rnd() * .9) * Math.min(1.5, r / 6) / (d + .5);
          flying.push({ x, y, vx: dx * f, vy: dy * f - .5, t: t === GLASS ? SAND : t === ICE ? WATER : t, c: C[j], life: 0 }); set(j, EMPTY, 0);
        } else if (d < r * .8 && (t === EMPTY || GAS[t])) set(j, FIRE, 6 + rnd() * 18);
      }
    }
    function fly() {
      for (let n = flying.length - 1; n >= 0; n--) {
        const p = flying[n]; let x = p.x, y = p.y, hit = false; const steps = Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy), 1));
        for (let s = 0; s < steps; s++) {
          const nx = x + p.vx / steps, ny = y + p.vy / steps, u = T[Math.round(ny) * w + Math.round(nx)];
          if (u !== EMPTY && !GAS[u]) { hit = true; if (p.t === FIRE && u !== DRAIN) ignite(Math.round(ny) * w + Math.round(nx)); if (u === DRAIN) p.t = SMOKE; break; }
          x = nx; y = ny;
        }
        p.x = x; p.y = y; let gone = hit;
        if (p.t === ROCKET && p.life) { p.vx += (rnd() - .5) * .12; const j = (Math.round(y) + 1) * w + Math.round(x); if (T[j] === EMPTY) set(j, rnd() < .6 ? FIRE : SMOKE, 10); if (--p.life <= 1 || hit) { gone = true; burst(p); } }
        else { p.vy += p.t === FIRE ? .025 : .07; if (p.t === FIRE) { p.vx *= .96; p.vy *= .96; if (--p.life <= 0) gone = true; } else if (hit && T[Math.round(y) * w + Math.round(x)] !== EMPTY && !GAS[T[Math.round(y) * w + Math.round(x)]]) { gone = false; p.vx = (rnd() - .5); p.vy = -.6; if (++p.life > 40) gone = true; } }
        if (gone) { if (p.t !== FIRE && p.t !== SMOKE && !(p.t === ROCKET && p.life)) { const j = Math.round(y) * w + Math.round(x); if (T[j] === EMPTY || GAS[T[j]]) { set(j, p.t); C[j] = p.c; } } flying[n] = flying[flying.length - 1]; flying.pop(); }
      }
    }

    // What a hot cell does to a neighbor. False when that put the fire out.
    function heat(i, t, j) {
      const u = T[j];
      if (BURNS[u]) { if (t !== FIRE || rnd() < .5) ignite(j); }
      else if (u === WATER || u === BRINE) {
        if (t === TORCH) { if (rnd() < .02) set(j, STEAM); return true; }
        if (t === LAVA) { if (rnd() < .4) { set(j, u === BRINE && rnd() < .3 ? SALT : STEAM); if (rnd() < .6) { set(i, ROCK); return false; } } return true; }
        if (rnd() < .3) set(j, u === BRINE && rnd() < .3 ? SALT : STEAM);
        set(i, t === EMBER ? SMOKE : EMPTY); return false;
      } else if (u === ICE) { if (rnd() < (t === LAVA ? .3 : .08)) set(j, WATER); }
      else if (u === SAND && t === LAVA && rnd() < .012) set(j, GLASS);
      return true;
    }

    function act(i, t) {
      if (LIQUID[t] || GRAIN[t]) {
        if (t === LAVA) { for (const d of near) if (!heat(i, t, i + d)) return; if (rnd() < .004 && T[i - w] === EMPTY) set(i - w, FIRE, 10); }
        else if (t === ACID) { const j = i + near[(rnd() * 4) | 0]; if (rnd() < DISSOLVES[T[j]] * 3) { set(j, rnd() < .3 ? SMOKE : EMPTY); if (rnd() < .45) { set(i, EMPTY, 0); return; } } }
        else if (t === SALT) { const j = i + near[(rnd() * 4) | 0]; if (T[j] === WATER && rnd() < .12) { set(j, BRINE); set(i, EMPTY, 0); return; } if (T[j] === ICE && rnd() < .08) { set(j, BRINE); set(i, EMPTY, 0); return; } }
        else if (t === MELT && rnd() < .006) { let hot = false; for (const d of round) if (HOT[T[i + d]]) hot = true; if (!hot) { set(i, WAX); return; } }
        if (rnd() < LAZY[t]) return;
        if (!fall(i, t) && LIQUID[t]) run(i, t);
      } else if (t === FIRE) {
        for (const d of round) if (HOT[T[i + d]] === 0 && T[i + d] && rnd() < .5 && !heat(i, t, i + d)) return;
        if (L[i] <= 1) { set(i, rnd() < .12 ? SMOKE : EMPTY); return; }
        L[i]--; rise(i, .7);
      } else if (t === EMBER || t === TORCH) {
        for (const d of round) if (T[i + d] && rnd() < .5 && !heat(i, t, i + d)) return;
        const j = i + round[(rnd() * 8) | 0]; if (T[j] === EMPTY && rnd() < (t === TORCH ? .22 : .14)) set(j, FIRE, 8 + rnd() * 18);
        if (t === EMBER && --L[i] <= 1) set(i, rnd() < .3 ? SMOKE : EMPTY);
      } else if (t === STEAM) { if (L[i] <= 1) { set(i, WATER); return; } if (rnd() < .5) L[i]--; rise(i, .75); }
      else if (t === SMOKE) { if (--L[i] <= 1 || L[i] > 250) { set(i, EMPTY, 0); return; } rise(i, .8); }
      else if (t === PLANT) { const j = i + round[(rnd() * 8) | 0]; if (T[j] === WATER && rnd() < .35) { set(j, PLANT); if (rnd() < .4) { const k = i - w + ((rnd() * 3) | 0) - 1; if (T[k] === EMPTY) set(k, PLANT); } } }
      else if (t === ICE) { const j = i + round[(rnd() * 8) | 0]; if (T[j] === WATER && rnd() < .05) set(j, ICE); }
      else if (t === CLONER) {
        const j = i + near[(rnd() * 4) | 0], u = T[j];
        if (!L[i]) { for (const d of round) { const n = T[i + d]; if (n === CLONER) L[i] = L[i + d]; else if (n && n !== WALL && n !== DRAIN && n !== SMOKE) L[i] = n === EMBER ? FIRE : n === MELT ? WAX : n; if (L[i]) break; } }
        else if (u === EMPTY && rnd() < .12) set(j, L[i]);
      }
    }

    function tick() {
      tk = tk % 250 + 1;
      for (const s of world.spouts) for (let k = 0; k < 2; k++) { const i = (s.y + 1) * w + s.x + 1 + k; if (rnd() < .7 && T[i] === EMPTY) { set(i, s.t); C[i] = tint(s.t); V[i] = 3; } }
      const ltr = tk & 1;
      for (let y = H; y > 0; y--) for (let n = 1; n <= W; n++) { const i = y * w + (ltr ? n : W + 1 - n), t = T[i]; if (t > WALL && t !== GLASS && t !== WOOD && t !== WAX && t !== FUSE && S[i] !== tk) act(i, t); }
      if (booms.length) { const b = booms; booms = b.splice(120); for (let k = 0; k < b.length; k += 2) boom(b[k], b[k + 1]); if (booms.length > 4000) booms.length = 0; }
      if (flying.length) fly();
    }

    // Sand changes color as it is poured, so it settles in layers.
    let band = 0;
    const tint = t => t === SAND ? (band += .08) + rnd() * 14 : rnd() * 256;
    // One dab of the brush. Loose things are sprinkled, solid things are drawn. The eraser is EMPTY.
    function paint(cx, cy, r, t) {
      const loose = GRAIN[t] || LIQUID[t], some = loose ? (r < 1 ? .6 : .16) : t === FIRE && r >= 1 ? .3 : 1;
      for (let y = Math.max(0, cy - r); y <= Math.min(H - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(W - 1, cx + r); x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > r * r + r * .6 || rnd() > some) continue;
        const i = (y + 1) * w + x + 1, u = T[i];
        if (t === EMPTY) { if (u) set(i, EMPTY, 0); }
        else if (t === FIRE && BURNS[u]) ignite(i, true);
        else if (u === EMPTY || GAS[u] || (!loose && t !== FIRE && u !== t)) { set(i, t); C[i] = tint(t); }
      }
    }
    function clear() { for (let y = 1; y <= H; y++) for (let x = 1; x <= W; x++) set(y * w + x, EMPTY, 0); flying.length = 0; booms = []; }
    function save() { return { W, H, floor: !open, T: T.slice(), L: L.slice(), C: C.slice() }; }
    // A saved world may have another size (the phone was opened or turned): the bottom middle stays the bottom middle.
    function load(o) {
      clear(); const ow = o.W + 2, dx = Math.floor((W - o.W) / 2), dy = H - o.H;
      for (let y = 0; y < o.H; y++) for (let x = 0; x < o.W; x++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const a = (y + 1) * ow + x + 1, b = (Y + 1) * w + X + 1, t = o.T[a]; if (t < DRAIN) { T[b] = t; L[b] = o.L[a]; C[b] = o.C[a]; } }
      world.floor = o.floor;
    }
    return world;
  }
  const Sand = { M, NAMES, World, HOT, LIQUID };
  if (typeof module !== 'undefined') module.exports = Sand; else root.Sand = Sand;
})(typeof self !== 'undefined' ? self : this);
