/*
 * The world around Project Sand's engine (engine/*.js, unchanged): its size, the game loop, the spouts, the floor,
 * saving, the zombies' ground and the hand that drags them, the discoveries, and two materials of our own, the rocket
 * and the cloner. No page code. Loaded before the engine, which reads the names below as it starts.
 *
 * The game loop and the spouts come from Project Sand, Copyright (C) 2020, Josh Don, and were changed on 2026-12-28.
 * Free software under the GNU General Public License, version 3 or later. No warranty. See LICENSE.
 */

/* The engine reads these globals. They change when the screen changes size (setSize). */
let width = 1, height = 1, MAX_X_IDX = 0, MAX_Y_IDX = 0, MAX_IDX = 0;
let gameImagedata32 = new Uint32Array(1);   // one color for each grain; the color is also what it is
const MAX_NUM_PARTICLES = 1000;

function drawZombieCount() {}   // the engine calls this for its own menu

let Sand;
function startSand() {
  initElements(); initParticles();
  const ROCKET = __inGameColor(238, 70, 130), CLONER = __inGameColor(200, 95, 230);   // the next free numbers
  const ALL = [...elements, ROCKET, CLONER], ACT = [...elementActions, ROCKET_ACTION, CLONER_ACTION];
  const num = e => ((e & 0x30000) >>> 12) + ((e & 0x300) >>> 6) + (e & 3);
  const LOOSE = new Set([SAND, WATER, SALT, SALT_WATER, OIL, LAVA, ACID, CRYO, NITRO, GUNPOWDER, NAPALM, THERMITE, METHANE, CONCRETE, SOIL, MYSTERY, ROCKET, POLLEN, STEAM]);
  const ZOMBIES = [ZOMBIE, ZOMBIE_WET, ZOMBIE_BURNING, ZOMBIE_FROZEN];
  const COLORS = ['#FF4F8B', '#FFD23F', '#4CC9F0', '#B388FF', '#7CF07C', '#FFFFFF'];
  let copies = new Uint32Array(1), floor = false, ground = [], held = null;
  const flying = [];   // rockets and their sparks: { x, y, vx, vy, life, color, rocket }

  function setSize(w, h) {
    const dx = Math.floor((w - width) / 2), dy = h - height;
    width = w; height = h; MAX_X_IDX = w - 1; MAX_Y_IDX = h - 1; MAX_IDX = w * h - 1;
    gameImagedata32 = new Uint32Array(w * h).fill(BACKGROUND); copies = new Uint32Array(w * h);
    particles.inactivateAll(); offscreenParticleCanvas.width = w; offscreenParticleCanvas.height = h; flying.length = 0; softBodyCanvas.width = w; softBodyCanvas.height = h;
    // four walls around the zombies, as in Project Sand's initSoftBody
    const wall = (x, y, a, b) => Matter.Bodies.rectangle(x, y, a, b, { isStatic: true }); letGo();
    Matter.Composite.remove(softBodyEngine.world, ground); ground = [wall(w / 2, -30, w * 1.2, 60), wall(w / 2, h + 29, w * 1.2, 60), wall(-30, h / 2, 60, h * 1.2), wall(w + 30, h / 2, 60, h * 1.2)]; Matter.Composite.add(softBodyEngine.world, ground);
    for (const z of zombies) { const p = z.compositeBody.bodies[0].position; Matter.Composite.translate(z.compositeBody, { x: clamp(p.x + dx, 20, w - 20) - p.x, y: clamp(p.y + dy, 20, h - 50) - p.y }); }
  }
  function setFloor(on) { floor = on; gameImagedata32.fill(on ? WALL : BACKGROUND, MAX_Y_IDX * width); }

  /* ---- the hand: it holds the nearest zombie by the part you touched ---- */
  softBodyEngine.gravity.scale = 0.0002;
  function grab(x, y, reach) {
    letGo(); let best = null, near = reach;
    for (const z of zombies) for (const b of z.compositeBody.bodies) { const d = distance(b.position.x, b.position.y, x, y); if (d < near) { near = d; best = b; } }
    if (!best) return false;
    held = Matter.Constraint.create({ pointA: { x, y }, bodyB: best, stiffness: .2, length: .01 }); Matter.Composite.add(softBodyEngine.world, held);
    softBodyMouseConstraint = { body: best }; softBodyDragStart = Date.now(); softBodyFreeDrag = false; return true;
  }
  function drag(x, y) { if (held) { held.pointA.x = x; held.pointA.y = y; } }
  function letGo() { if (held) Matter.Composite.remove(softBodyEngine.world, held); held = null; softBodyDragStart = 0; softBodyMouseConstraint = null; }
  function animate(ticks) {
    // The engine swaps a burning zombie for a new one after a second. Here it burns until its health is gone, or until water puts it out.
    for (const z of zombies) { if (z.health === undefined) { z.health = 100; z.rest = 0; } z.burnRespawnTime = 1e9; const v = z.compositeBody.bodies[0].velocity; z.was = [v.x, v.y]; }
    softBodyAnimate(ticks * 12); for (let n = zombies.length - 1; n >= 0; n--) if (zombies[n].was) wear(zombies[n], n, ticks); softBodyRender();
    for (const z of zombies) if (z.state) find(['', 'zfire', 'zwet', 'zice'][z.state]);
  }

  /* ---- a zombie's health, 0 to 100: hot, sharp and hard things take it, rest brings it back ---- */
  function hurt(z, n) { if (z.health > 0) { z.health -= n; z.rest = 0; } }
  function wear(z, n, ticks) {
    let pain = z.state === ZOMBIE_STATE_BURNING ? .35 : z.state === ZOMBIE_STATE_FROZEN ? .05 : 0; const all = z.compositeBody.bodies, head = all[0], mine = z.isDragging();
    for (const b of all) if (b.__interactsWithMainCanvas) {
      const x1 = clamp(Math.floor(b.position.x) - 2, 0, width - 5), y1 = clamp(Math.floor(b.position.y) - 2, 0, height - 5); let bad = 0;
      for (let k = 0; k < 25; k++) { const e = gameImagedata32[(y1 + (k / 5 | 0)) * width + x1 + k % 5]; if (e === ACID || e === LAVA || e === BURNING_THERMITE) bad = .3; else if (e === CRYO && !bad) bad = .1; } pain += bad;
    }
    for (const p of flying) if (!p.rocket && Math.abs(p.x - head.position.x) < 6 && Math.abs(p.y - head.position.y - 10) < 16) pain += .15;   // fireworks
    const hit = Math.hypot(z.was[0], z.was[1]) - Math.hypot(head.velocity.x, head.velocity.y); if (!mine && hit > 3) hurt(z, hit * 5);   // thrown at something
    if (pain) hurt(z, pain * ticks); else if ((z.rest += ticks) > 240) z.health = Math.min(100, z.health + .05 * ticks);
    if (z.health <= 0) { if (mine) letGo(); replaceZombie(n); zombies[n].health = 100; zombies[n].rest = 0; if (Sand.onfall) Sand.onfall(); }
  }
  // An explosion hurts who is near it, a big one more
  const BANGS = [NITRO_PARTICLE, NAPALM_PARTICLE, C4_PARTICLE, METHANE_PARTICLE, CHARGED_NITRO_PARTICLE];
  function blast(t, p) {
    if (t === NUKE_PARTICLE) for (const z of zombies) hurt(z, 100);
    else if (BANGS.includes(t)) for (const z of zombies) { const b = z.compositeBody.bodies[0].position; if (distance(b.x, b.y, p.x, p.y) < p.size + 14) hurt(z, Math.min(35, 2 + p.size * .5)); }
  }

  /* ---- discoveries: what the materials do to each other, noticed the first time ---- */
  const FINDS = [['brine', 'Salt water', 'Pour salt into water'], ['grow', 'Growing', 'Give a plant water'], ['steam', 'Steam', 'Boil some water'], ['rock', 'Lava rock', 'Cool lava down with water'], ['spray', 'Lava spray', 'Pour oil next to lava'],
    ['wildfire', 'Wildfire', 'Set fire to a plant'], ['slick', 'Oil fire', 'Set fire to oil'], ['fuse', 'Lit fuse', 'Set fire to a fuse'], ['drip', 'Dripping wax', 'Hold fire to wax'], ['thaw', 'Salted ice', 'Put salt on ice'],
    ['chill', 'Deep freeze', 'Pour cryo on water or a wall'], ['quench', 'Frozen lava', 'Pour cryo on lava'], ['gas', 'Natural gas', 'Leave oil on lava rock'], ['set', 'Set concrete', 'Leave concrete alone for a while'], ['mud', 'Wet soil', 'Water some soil'],
    ['tree', 'A tree', 'Keep the soil wet, and wait'], ['pollen', 'Pollen', 'Look closely at the leaves'], ['charged', 'Charged nitro', 'Mix nitro into soil'], ['column', 'Pillar of fire', 'Set fire to charged nitro'], ['powder', 'Gunpowder', 'Set fire to gunpowder'],
    ['nitro', 'Nitro', 'Set fire to nitro'], ['napalm', 'Napalm', 'Set fire to napalm'], ['c4', 'C-4', 'Set fire to C-4'], ['methane', 'Gas explosion', 'Set fire to methane'], ['thermite', 'Burning thermite', 'Set fire to thermite'],
    ['breach', 'Through the wall', 'Burn thermite on a wall'], ['acid', 'Eaten away', 'Pour acid on a wall'], ['star', '??? star', '??? likes something from the beach'], ['spiral', '??? spiral', '??? likes something from the kitchen'], ['shuffle', '??? shuffle', '??? does not like the heat'],
    ['nuke', '??? nuke', '??? is allergic to something that trees make'], ['rocket', 'Fireworks', 'Light a rocket'], ['clone', 'Copycat', 'Touch a cloner with anything'], ['zfire', 'Hot foot', 'Let a zombie meet fire'], ['zwet', 'Wet feet', 'Let a zombie meet water'], ['zice', 'Cold feet', 'Let a zombie meet ice']];
  const found = new Set();
  function find(id) { if (!found.has(id)) { found.add(id); if (Sand.onfind) Sand.onfind(FINDS.find(f => f[0] === id)); } }
  function watch() {
    const is = i => gameImagedata32[i], rules = new Map(), on = (e, r) => rules.set(e, [...(rules.get(e) || []), r]);
    const seen = (e, id) => on(e, [id, null, () => true]), turns = (e, to, id) => on(e, [id, null, (j, i) => is(i) === to]), makes = (e, near, id, ok) => on(e, [id, near, ok]);
    for (const [e, id] of [[SALT_WATER, 'brine'], [STEAM, 'steam'], [ROCK, 'rock'], [FALLING_WAX, 'drip'], [CHILLED_ICE, 'chill'], [WET_SOIL, 'mud'], [POLLEN, 'pollen'], [CHARGED_NITRO, 'charged'], [BURNING_THERMITE, 'thermite']]) seen(e, id);
    turns(OIL, FIRE, 'slick'); turns(ROCK, METHANE, 'gas'); turns(CONCRETE, WALL, 'set'); turns(GUNPOWDER, FIRE, 'powder');
    makes(PLANT, WATER, 'grow', j => is(j) === PLANT); makes(FIRE, PLANT, 'wildfire', j => is(j) === FIRE); makes(FIRE, FUSE, 'fuse', j => is(j) === FIRE); makes(ICE, SALT, 'thaw', (j, i) => is(i) === WATER);
    makes(CRYO, LAVA, 'quench', j => is(j) === ROCK); makes(BURNING_THERMITE, WALL, 'breach', j => is(j) === BACKGROUND); makes(ACID, WALL, 'acid', j => is(j) !== WALL); makes(MYSTERY, FIRE, 'shuffle', j => is(j) === BACKGROUND);
    for (const [e, all] of rules) {
      const n = num(e), act = elementActions[n]; let left = all.filter(r => !found.has(r[0])), k = 0; ACT[n] = act; if (!left.length) continue;
      ACT[n] = (x, y, i) => {
        const r = left[k = (k + 1) % left.length], j = r[1] ? borderingAdjacent(x, y, i, r[1]) : i; act(x, y, i);
        if (j !== -1 && r[2](j, i)) { find(r[0]); left = left.filter(o => o !== r); if (!left.length) ACT[n] = act; }
      };
    }
  }
  const PARTS = { [NITRO_PARTICLE]: 'nitro', [NAPALM_PARTICLE]: 'napalm', [C4_PARTICLE]: 'c4', [LAVA_PARTICLE]: 'spray', [MAGIC1_PARTICLE]: 'star', [MAGIC2_PARTICLE]: 'spiral', [METHANE_PARTICLE]: 'methane', [TREE_PARTICLE]: 'tree', [CHARGED_NITRO_PARTICLE]: 'column', [NUKE_PARTICLE]: 'nuke' };
  const add = particles.addActiveParticle.bind(particles); particles.addActiveParticle = (t, x, y, i) => { const p = add(t, x, y, i); if (p) { if (PARTS[t]) find(PARTS[t]); if (zombies.length) blast(t, p); } return p; };

  /* ---- our own two ---- */
  function CLONER_ACTION(x, y, i) {
    if (copies[i]) { doProducer(x, y, i, copies[i], false, 6); return; }
    for (let b = Math.max(0, y - 1); b <= Math.min(MAX_Y_IDX, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(MAX_X_IDX, x + 1); a++) {
      const j = b * width + a, e = gameImagedata32[j];
      if (e === CLONER) { if (copies[j]) copies[i] = copies[j]; } else if (e !== BACKGROUND && e !== WALL && !ZOMBIES.includes(e)) { copies[i] = e; find('clone'); }
    }
  }
  function ROCKET_ACTION(x, y, i) {
    if (borderingAdjacent(x, y, i, TORCH) !== -1 || borderingAdjacent(x, y, i, LAVA) !== -1 || (borderingAdjacent(x, y, i, FIRE) !== -1 && random() < 30)) {
      find('rocket');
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

  /* One dab of the brush, size cells wide. shape: circle, square, spray, mist, clumps, checker or stripes. The eraser always works, also when overwrite is off. */
  function paint(cx, cy, size, e, shape = 'circle', over = true) {
    const x1 = cx - (size >> 1), y1 = cy - (size >> 1), c = (size - 1) / 2, r2 = size * size / 4 + .3, some = shape === 'spray' ? Math.max(4, 40 / size) : shape === 'mist' ? Math.max(.4, 4 / size) : 100, grid = clamp(size >> 2, 2, 6);
    if (shape === 'clumps') { const s = Math.max(2, Math.round(size * .3)); if (Math.random() < .3) paint(cx + Math.round((Math.random() - .5) * (size - s)), cy + Math.round((Math.random() - .5) * (size - s)), s, e, 'circle', over); return; }
    for (let b = 0; b < size; b++) for (let a = 0; a < size; a++) {
      const x = x1 + a, y = y1 + b; if (x < 0 || y < 0 || x > MAX_X_IDX || y >= MAX_Y_IDX) continue;
      if ((shape !== 'square' && (a - c) ** 2 + (b - c) ** 2 > r2) || (shape === 'checker' && (Math.floor(x / grid) + Math.floor(y / grid)) % 2) || (shape === 'stripes' && Math.floor(y / grid) % 2) || (some < 100 && Math.random() * 100 >= some)) continue;
      const i = y * width + x, was = gameImagedata32[i]; if (was === e || (!over && was !== BACKGROUND && e !== BACKGROUND)) continue;
      if (e === FIRE && was === ROCKET && random() < 60) continue;   // fire lights rockets, it must not wipe them out
      gameImagedata32[i] = e; copies[i] = 0;
    }
  }
  function clear() { particles.inactivateAll(); flying.length = 0; gameImagedata32.fill(BACKGROUND); copies.fill(0); setFloor(floor); }

  function save() { const cells = new Uint8Array(MAX_IDX + 1), clones = []; for (let i = 0; i <= MAX_IDX; i++) { cells[i] = ZOMBIES.includes(gameImagedata32[i]) ? 0 : num(gameImagedata32[i]); if (gameImagedata32[i] === CLONER && copies[i]) clones.push(i, num(copies[i])); } return { w: width, h: height, floor, cells, clones }; }
  /* A saved world may have another size (the phone was opened or turned): the bottom middle stays the bottom middle */
  function load(o) {
    clear(); const dx = Math.floor((width - o.w) / 2), dy = height - o.h, at = i => { const x = i % o.w + dx, y = Math.floor(i / o.w) + dy; return x < 0 || y < 0 || x > MAX_X_IDX || y >= MAX_Y_IDX ? -1 : y * width + x; };
    for (let i = 0; i < o.cells.length; i++) { const j = at(i); if (j >= 0) gameImagedata32[j] = ALL[o.cells[i]] || BACKGROUND; }
    for (let k = 0; k < o.clones.length; k += 2) { const j = at(o.clones[k]); if (j >= 0) copies[j] = ALL[o.clones[k + 1]] || 0; }
    setFloor(o.floor);
  }
  watch();
  Sand = { ROCKET, CLONER, ZOMBIES, FINDS, found, watch, animate, grab, drag, letGo, ALL, LOOSE, num, flying, spouts: [], setSize, setFloor, tick, paint, clear, save, load, get floor() { return floor; } };
}
