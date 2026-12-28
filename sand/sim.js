/*
 * The world around Project Sand's engine (engine/*.js, unchanged): its size, the game loop, the spouts, the floor,
 * saving, and two materials of our own, the rocket and the cloner. No page code.
 *
 * The game loop and the spouts come from Project Sand, Copyright (C) 2020, Josh Don, and were changed on 2026-12-28.
 * Free software under the GNU General Public License, version 3 or later. No warranty. See LICENSE.
 */

/* The engine reads these globals. They change when the screen changes size (setSize). */
let width = 1, height = 1, MAX_X_IDX = 0, MAX_Y_IDX = 0, MAX_IDX = 0;
let gameImagedata32 = new Uint32Array(1);   // one color for each grain; the color is also what it is
const MAX_NUM_PARTICLES = 1000;

/* Loaded after the engine, so that its materials keep their numbers */
let Sand;
function startSand() {
  initElements(); initParticles();
  const ROCKET = __inGameColor(238, 70, 130), CLONER = __inGameColor(200, 95, 230);   // the next free numbers
  const ALL = [...elements, ROCKET, CLONER], ACT = [...elementActions, ROCKET_ACTION, CLONER_ACTION];
  const num = e => ((e & 0x30000) >>> 12) + ((e & 0x300) >>> 6) + (e & 3);
  const LOOSE = new Set([SAND, WATER, SALT, SALT_WATER, OIL, LAVA, ACID, CRYO, NITRO, GUNPOWDER, NAPALM, THERMITE, METHANE, CONCRETE, SOIL, MYSTERY, ROCKET, POLLEN, STEAM]);
  const COLORS = ['#FF4F8B', '#FFD23F', '#4CC9F0', '#B388FF', '#7CF07C', '#FFFFFF'];
  let copies = new Uint32Array(1), floor = false;
  const flying = [];   // rockets and their sparks: { x, y, vx, vy, life, color, rocket }

  function setSize(w, h) {
    width = w; height = h; MAX_X_IDX = w - 1; MAX_Y_IDX = h - 1; MAX_IDX = w * h - 1;
    gameImagedata32 = new Uint32Array(w * h).fill(BACKGROUND); copies = new Uint32Array(w * h);
    particles.inactivateAll(); offscreenParticleCanvas.width = w; offscreenParticleCanvas.height = h; flying.length = 0;
  }
  function setFloor(on) { floor = on; gameImagedata32.fill(on ? WALL : BACKGROUND, MAX_Y_IDX * width); }

  /* ---- our own two ---- */
  function CLONER_ACTION(x, y, i) {
    if (copies[i]) { doProducer(x, y, i, copies[i], false, 6); return; }
    for (let b = Math.max(0, y - 1); b <= Math.min(MAX_Y_IDX, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(MAX_X_IDX, x + 1); a++) {
      const j = b * width + a, e = gameImagedata32[j];
      if (e === CLONER) { if (copies[j]) copies[i] = copies[j]; } else if (e !== BACKGROUND && e !== WALL) copies[i] = e;
    }
  }
  function ROCKET_ACTION(x, y, i) {
    if (borderingAdjacent(x, y, i, TORCH) !== -1 || borderingAdjacent(x, y, i, LAVA) !== -1 || (borderingAdjacent(x, y, i, FIRE) !== -1 && random() < 30)) {
      gameImagedata32[i] = FIRE;
      if (flying.length < 1500) flying.push({ x, y, vx: (Math.random() - .5) * 1.6, vy: -3.2 - Math.random() * 2, life: 40 + Math.random() * 45, color: COLORS[Math.random() * COLORS.length | 0], rocket: true });
      return;
    }
    doGravity(x, y, i, true, 95);
  }
  function fly() {
    for (let n = flying.length - 1; n >= 0; n--) {
      const p = flying[n], x = p.x + p.vx, y = p.y + p.vy, i = Math.round(y) * width + Math.round(x), out = x < 0 || y < 0 || x > MAX_X_IDX || y >= MAX_Y_IDX, e = out ? WALL : gameImagedata32[i];
      const hit = e !== BACKGROUND && e !== FIRE && e !== STEAM && e !== METHANE; p.life--;
      if (hit && !p.rocket && !out && e !== WALL && random() < 25) { const j = Math.round(p.y) * width + Math.round(p.x); if (gameImagedata32[j] === BACKGROUND) gameImagedata32[j] = FIRE; }   // a spark can light things
      if (hit || p.life <= 0) {
        flying[n] = flying[flying.length - 1]; flying.pop();
        if (p.rocket) { const s = 1.6 + Math.random() * 1.6; for (let k = 0; k < 70 && flying.length < 2500; k++) { const a = k / 70 * TWO_PI, v = s * (random() < 30 ? .5 : .85 + Math.random() * .25); flying.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .4, life: 35 + Math.random() * 40, color: p.color }); } }
        continue;
      }
      p.x = x; p.y = y;
      if (p.rocket) { p.vx += (Math.random() - .5) * .15; if (e === BACKGROUND) gameImagedata32[i] = FIRE; } else { p.vx *= .96; p.vy = p.vy * .96 + .045; }
    }
  }

  /* ---- one step, as in Project Sand's updateGame and updateSpigots ---- */
  function tick() {
    for (const s of Sand.spouts) if (s.e !== BACKGROUND) for (let h = 0; h < 10; h++) for (let w = 0; w < s.wide; w++) if (random() < 10) { const i = (s.y + h) * width + s.x + w; if (i < MAX_IDX) gameImagedata32[i] = s.e; }
    updateParticles();
    if (floor) gameImagedata32.fill(WALL, MAX_Y_IDX * width);   // the last row is under the edge of the screen
    let i = MAX_IDX;
    for (let y = MAX_Y_IDX; y !== -1; y--) {
      const left = ((MAX_Y_IDX - y) & 1) === 0, step = left ? -1 : 1;
      for (let x = left ? MAX_X_IDX : 0, n = width; n; n--, x += step, i += step) { const e = gameImagedata32[i]; if (e !== BACKGROUND) ACT[((e & 0x30000) >>> 12) + ((e & 0x300) >>> 6) + (e & 3)](x, y, i); }
      i -= step + width;
    }
    if (flying.length) fly();
  }

  /* One dab of the brush: loose things are sprinkled into what is empty, solid things are drawn over anything */
  function paint(cx, cy, r, e) {
    const loose = LOOSE.has(e), some = loose ? (r < 2 ? 40 : 14) : 100;
    for (let y = Math.max(0, cy - r); y <= Math.min(MAX_Y_IDX - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(MAX_X_IDX, cx + r); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r + r * .6 || random() >= some) continue;
      const i = y * width + x, was = gameImagedata32[i]; if (loose && was !== BACKGROUND) continue;
      if (e === FIRE && was === ROCKET && random() < 60) continue;   // fire lights rockets, it must not wipe them out
      gameImagedata32[i] = e; copies[i] = 0;
    }
  }
  function clear() { particles.inactivateAll(); flying.length = 0; gameImagedata32.fill(BACKGROUND); copies.fill(0); setFloor(floor); }

  function save() { const cells = new Uint8Array(MAX_IDX + 1), clones = []; for (let i = 0; i <= MAX_IDX; i++) { cells[i] = num(gameImagedata32[i]); if (gameImagedata32[i] === CLONER && copies[i]) clones.push(i, num(copies[i])); } return { w: width, h: height, floor, cells, clones }; }
  /* A saved world may have another size (the phone was opened or turned): the bottom middle stays the bottom middle */
  function load(o) {
    clear(); const dx = Math.floor((width - o.w) / 2), dy = height - o.h, at = i => { const x = i % o.w + dx, y = Math.floor(i / o.w) + dy; return x < 0 || y < 0 || x > MAX_X_IDX || y >= MAX_Y_IDX ? -1 : y * width + x; };
    for (let i = 0; i < o.cells.length; i++) { const j = at(i); if (j >= 0) gameImagedata32[j] = ALL[o.cells[i]] || BACKGROUND; }
    for (let k = 0; k < o.clones.length; k += 2) { const j = at(o.clones[k]); if (j >= 0) copies[j] = ALL[o.clones[k + 1]] || 0; }
    setFloor(o.floor);
  }
  Sand = { ROCKET, CLONER, ALL, LOOSE, num, flying, spouts: [], setSize, setFloor, tick, paint, clear, save, load, get floor() { return floor; } };
}
