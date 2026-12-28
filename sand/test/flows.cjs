// Plays Sand with touches at the owner's screen sizes. Exits 1 on a failed check or a page error.
//   NODE_PATH=<folder with playwright> node sand/test/flows.cjs [folder for screenshots]
const { webkit } = require('playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { duo, wholeScreen } = require('../../test/devices.cjs'), root = path.join(__dirname, '..', '..'), out = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
let bump = false, failed = 0, done = 0; const errors = [];
const server = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f); if (bump && p === '/sand/sw.js') b = b.toString().replace(/sand-v\d+/, 'sand-v999'); r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(b); });
const check = (n, ok, info) => { done++; if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${ok || info === undefined ? '' : ': ' + JSON.stringify(info)}`); };
(async () => {
  if (out) fs.mkdirSync(out, { recursive: true });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${server.address().port}/sand/`, browser = await webkit.launch();
  const page = async (size, sw = 'block') => { const c = await browser.newContext({ viewport: size, isMobile: true, hasTouch: true, serviceWorkers: sw }), p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.goto(url); await p.waitForFunction(() => ticks > 3); return p; };
  const shot = (p, n) => out && p.screenshot({ path: path.join(out, n + '.png') });
  const count = (p, n) => p.evaluate(n => gameImagedata32.filter(e => e === { SAND, WATER, WALL, PLANT, NITRO }[n]).length, n), pick = (p, n) => p.tap(`.mat:text-is("${n}")`);
  // a drag as pointer events, which is what the page listens to
  const drag = (p, pts, hold = 0, id = 5) => p.evaluate(async ([pts, hold, id]) => { const r = pit.getBoundingClientRect(), ev = (n, [x, y]) => pit.dispatchEvent(new PointerEvent(n, { pointerId: id, clientX: r.left + x * r.width, clientY: r.top + y * r.height, bubbles: true, pointerType: 'touch' })); ev('pointerdown', pts[0]); for (const q of pts.slice(1)) { await new Promise(requestAnimationFrame); ev('pointermove', q); } await new Promise(s => setTimeout(s, hold)); ev('pointerup', pts[pts.length - 1]); }, [pts, hold, id]);

  const sizes = { ...duo, 'closed-whole': wholeScreen.closed, 'open-whole': wholeScreen.open, 'sideways-whole': wholeScreen.openSideways, small: { width: 320, height: 568 }, turned: { width: 844, height: 390 }, desktop: { width: 1280, height: 800 } };
  // the sizes go three at a time, beside the play below
  const todo = Object.entries(sizes), look = async () => { for (let v; v = todo.shift();) await one(...v); };
  const one = async (n, { width, height }) => {
    const p = await page({ width, height }); await p.waitForTimeout(out ? 7000 : 300); await shot(p, n);
    const bad = await p.evaluate(() => [...document.querySelectorAll('#tray button,#tray a')].filter(b => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight || r.top < 0 || r.height < 36 || b.scrollWidth > b.clientWidth + 1; }).map(b => b.textContent));
    if (n === 'closed-whole') { const ms = await p.evaluate(() => { Sand.setFloor(true); gameImagedata32.fill(WATER, width * 100); const t = performance.now(); for (let k = 0; k < 40; k++) { Sand.tick(); draw(); } return (performance.now() - t) / 40; }); check(`a screen of water keeps up (${ms.toFixed(1)} ms)`, ms < 16, ms); }
    check(`${n}: every key fits`, !bad.length, bad); const a = await p.evaluate(() => pit.offsetWidth * pit.offsetHeight / innerWidth / innerHeight); check(`${n}: the sand has most of the screen`, a > .5, a); await p.context().close();
  };
  const looks = Promise.all([look(), look(), look()]);
  const inner = p => p.evaluate(() => { let n = 0; for (let i = 0; i < MAX_Y_IDX * width; i++) n += gameImagedata32[i] === WALL; return n; });
  const play = async () => {
    const p = await page(duo.closed); await p.tap('#spouts'); const before = await inner(p); await p.tap('#clear'); check('Clear empties it', await p.evaluate(() => gameImagedata32.every(e => e === BACKGROUND)));
    await p.tap('#undo'); check('Undo brings it back', await inner(p) >= before - 5 && before > 100, [before, await inner(p)]); await p.tap('#clear'); await p.tap('#floor'); check('the floor closes', await p.evaluate(() => Sand.floor));
    await pick(p, 'Sand'); await drag(p, [[.5, .3]], 500); await p.waitForTimeout(100); const s = await count(p, 'SAND'); check('holding still pours', s > 60, s);
    await pick(p, 'Wall'); await drag(p, [[.1, .3], [.9, .35]]); const gap = await p.evaluate(() => { let g = 0; for (let x = Math.ceil(width * .12); x < width * .88; x++) { let hit = false; for (let y = 0; y < MAX_Y_IDX; y++) hit = hit || gameImagedata32[y * width + x] === WALL; if (!hit) g++; } return g; }); check('a fast stroke has no holes', gap === 0, gap);
    await Promise.all([drag(p, [[.2, .1], [.3, .1]], 200, 7), drag(p, [[.8, .1], [.7, .1]], 200, 8)]); check('two fingers draw at once', await p.evaluate(() => [.25, .75].every(f => gameImagedata32[Math.round(height * .1) * width + Math.round(width * f)] === WALL)));
    await p.tap('#pause'); await pick(p, 'Water'); await drag(p, [[.5, .2]], 200); const still = () => p.evaluate(() => gameImagedata32.join()); const a = await still(); await p.waitForTimeout(200); check('Pause stops it, and you can still draw', a === await still() && await count(p, 'WATER') > 5); await p.tap('#pause');
    await p.setViewportSize(duo.open); await p.waitForTimeout(300); const opened = await inner(p); await p.setViewportSize(duo.closed); await p.waitForTimeout(300); check('opening and closing the phone keeps the drawing', opened > 100 && Math.abs(opened - await inner(p)) < 5, [opened, await inner(p)]);
    await pick(p, 'Plant'); await p.tap('#brush'); const kept = await inner(p); await p.reload(); await p.waitForFunction(() => ticks > 3); check('a reload keeps the world and the tools', kept === await inner(p) && await p.evaluate(() => mat === PLANT && brush === 2 && !spouts && Sand.floor));
    await p.tap('#spouts'); await pick(p, 'Lava'); const at = await p.evaluate(() => [(ports[1].x + 2) * cell / pit.offsetWidth, (ports[1].y - 4) * cell / pit.offsetHeight]); await drag(p, [at]); check('a tap on a spout fills it with the picked material', await p.evaluate(() => ports[1].e === LAVA && ports[0].e === SAND));
    await p.reload(); await p.waitForFunction(() => ticks > 3); check('and it stays that way', await p.evaluate(() => ports[1].e === LAVA)); await p.context().close();
  };
  const bangs = async () => {
    for (const [n, on, kind] of [['star', 'Sand', 'MAGIC1_PARTICLE'], ['spiral', 'Salt', 'MAGIC2_PARTICLE']]) { const m = await page(duo.closed); await m.tap('#spouts'); await m.tap('#clear'); await m.tap('#floor'); await pick(m, on); await drag(m, [[.3, .8], [.7, .8]], 600); await m.waitForTimeout(1500); await pick(m, '???'); await m.evaluate(() => { seen = 0; const t = Sand.tick; Sand.tick = () => { t(); seen = Math.max(seen, particles.particleCounts[MAGIC1_PARTICLE] + particles.particleCounts[MAGIC2_PARTICLE] * 100); }; }); await drag(m, [[.5, .85]], 100); await m.waitForTimeout(1300); await shot(m, n); const seen = await m.evaluate(() => seen); check(`??? on ${on} makes a ${n}`, n === 'star' ? seen >= 5 && seen < 100 : seen >= 100, seen); await m.context().close(); }
    const m = await page(duo.closed); await m.tap('#spouts'); await m.tap('#clear'); await m.tap('#floor'); await m.tap('#brush'); await pick(m, 'Nitro'); await drag(m, [[.3, .7], [.7, .7]], 500); await m.waitForTimeout(1500); const full = await count(m, 'NITRO'); await pick(m, 'Fire'); await drag(m, [[.2, .97], [.8, .97]], 100); await shot(m, 'boom'); await m.waitForTimeout(1500); const left = await count(m, 'NITRO'); check('nitro blows up', full > 800 && left < full / 3, [full, left]);
    await m.tap('#clear'); await pick(m, 'Rocket'); await drag(m, [[.3, .93], [.7, .93]], 150); await m.waitForTimeout(500); await pick(m, 'Fire'); await drag(m, [[.2, .98], [.8, .98]], 60); await m.waitForTimeout(700); await shot(m, 'rockets'); check('rockets fly', await m.evaluate(() => Sand.flying.length > 20)); await m.context().close();
  };
  const saves = async () => {
    const o = await page(duo.closed); const old = v => o.addInitScript(v => localStorage['sand.world'] = v, v);
    await old(await o.evaluate(() => { const W = 128, H = 136, T = new Uint8Array(130 * 138); for (let x = 20; x < 100; x++) T[100 * 130 + x] = 1; return JSON.stringify({ W, H, floor: true, T: text(T), L: text(T), C: text(T), spouts: false, brush: 1, mat: 2 }); })); await o.reload(); await o.waitForFunction(() => ticks > 3); check('a picture from the first day still fills the screen', await o.evaluate(() => { let l = 1e9, r = 0; for (let i = 0; i < MAX_Y_IDX * width; i++) if (gameImagedata32[i] === WALL) { l = Math.min(l, i % width); r = Math.max(r, i % width); } return (r - l) / width > .55 && mat === SAND && !spouts; }));
    await old('{bad'); await o.reload(); await o.waitForFunction(() => ticks > 3); check('a damaged save starts anew', await count(o, 'WALL') > 100); await o.context().close();
  };
  const part = async f => { try { await f(); } catch (e) { check('a part ran to its end', false, e.message.slice(0, 300)); } };
  await part(play); await Promise.all([part(bangs), part(saves)]);
  const o = await page(duo.closed, 'allow'); await o.waitForFunction(() => navigator.serviceWorker.controller); await o.context().setOffline(true); await o.reload(); await o.waitForFunction(() => ticks > 3); check('it opens with no network', true); await o.context().setOffline(false);
  bump = true; await o.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())); await o.waitForFunction(() => fresh, null, { timeout: 8000 }); check('an update waits until the page is out of sight', true);
  await looks; check('no errors on the page', !errors.length, errors); await browser.close(); server.close(); console.log(`\n${done - failed}/${done} checks passed`); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
