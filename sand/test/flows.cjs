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
  const count = (p, n) => p.evaluate(n => world.T.filter(t => t === M[n]).length, n), pick = (p, n) => p.tap(`.mat:has-text("${n}")`);
  // a drag as pointer events, which is what the page listens to
  const drag = (p, pts, hold = 0, id = 5) => p.evaluate(async ([pts, hold, id]) => { const r = pit.getBoundingClientRect(), ev = (n, [x, y]) => pit.dispatchEvent(new PointerEvent(n, { pointerId: id, clientX: r.left + x * r.width, clientY: r.top + y * r.height, bubbles: true, pointerType: 'touch' })); ev('pointerdown', pts[0]); for (const q of pts.slice(1)) { await new Promise(requestAnimationFrame); ev('pointermove', q); } await new Promise(s => setTimeout(s, hold)); ev('pointerup', pts[pts.length - 1]); }, [pts, hold, id]);

  const sizes = { ...duo, 'closed-whole': wholeScreen.closed, 'open-whole': wholeScreen.open, 'sideways-whole': wholeScreen.openSideways, small: { width: 320, height: 568 }, turned: { width: 844, height: 390 }, desktop: { width: 1280, height: 800 } };
  // the sizes go three at a time, beside the play below
  const todo = Object.entries(sizes), look = async () => { for (let v; v = todo.shift();) await one(...v); };
  const one = async (n, { width, height }) => {
    const p = await page({ width, height }); await p.waitForTimeout(out ? 7000 : 300); await shot(p, n);
    const bad = await p.evaluate(() => [...document.querySelectorAll('#tray button,#tray a')].filter(b => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight || r.top < 0 || r.height < 36 || b.scrollWidth > b.clientWidth + 1; }).map(b => b.textContent));
    check(`${n}: every key fits`, !bad.length, bad); const a = await p.evaluate(() => pit.offsetWidth * pit.offsetHeight / innerWidth / innerHeight); check(`${n}: the sand has most of the screen`, a > .55, a); await p.context().close();
  };
  const looks = Promise.all([look(), look(), look()]);
  const p = await page(duo.closed);
  await p.tap('#spouts'); await p.tap('#clear'); check('Clear empties it', await p.evaluate(() => !world.T.some((t, i) => t > 1 && t < M.DRAIN)));
  await p.tap('#undo'); check('Undo brings it back', await count(p, 'WOOD') > 5); await p.tap('#clear'); await p.tap('#floor'); check('the floor closes', await p.evaluate(() => world.floor));
  await pick(p, 'Sand'); await drag(p, [[.5, .3]], 500); await p.waitForTimeout(100); const s = await count(p, 'SAND'); check('holding still pours', s > 60, s);
  await pick(p, 'Wall'); await drag(p, [[.1, .3], [.9, .35]]); const gap = await p.evaluate(() => { let g = 0; for (let x = Math.ceil(world.W * .12); x < world.W * .88; x++) { let hit = false; for (let y = 0; y < world.H; y++) hit = hit || world.at(x, y) === M.WALL; if (!hit) g++; } return g; }); check('a fast stroke has no holes', gap === 0, gap);
  await Promise.all([drag(p, [[.2, .1], [.3, .1]], 200, 7), drag(p, [[.8, .1], [.7, .1]], 200, 8)]); check('two fingers draw at once', await p.evaluate(() => world.at(Math.round(world.W * .25), Math.round(world.H * .1)) === M.WALL && world.at(Math.round(world.W * .75), Math.round(world.H * .1)) === M.WALL));
  await p.tap('#pause'); await pick(p, 'Water'); await drag(p, [[.5, .2]], 200); const still = () => p.evaluate(() => world.T.join('')); const a = await still(); await p.waitForTimeout(200); check('Pause stops it, and you can still draw', a === await still() && await count(p, 'WATER') > 5); await p.tap('#pause');
  await p.tap('#brush'); await p.tap('#brush'); await pick(p, 'Eraser'); await drag(p, [[.1, .3], [.9, .35]]); 
  await pick(p, 'Nitro'); await drag(p, [[.3, .6], [.7, .6]], 500); await pick(p, 'Fire'); await drag(p, [[.2, .9], [.8, .9]], 250); await shot(p, 'boom'); await pick(p, 'Rocket'); await p.tap('#clear'); await drag(p, [[.3, .9], [.7, .9]], 200); await pick(p, 'Fire'); await p.waitForTimeout(400); await drag(p, [[.2, .97], [.8, .97]], 100); await p.waitForTimeout(650); await shot(p, 'rockets');
  await p.waitForTimeout(500); await pick(p, 'Wall'); await drag(p, [[.4, .5], [.6, .5]]); const walls = await count(p, 'WALL');
  await p.setViewportSize(duo.open); await p.waitForTimeout(300); const inner = () => p.evaluate(() => { let n = 0; for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) if (world.at(x, y) === M.WALL) n++; return n; }); const opened = await inner(); await p.setViewportSize(duo.closed); await p.waitForTimeout(300); check('opening and closing the phone keeps the drawing', opened > 100 && opened === await inner() && walls > 0, [opened, await inner()]);
  await p.reload(); await p.waitForFunction(() => ticks > 3); check('a reload keeps the world and the tools', opened === await inner() && await p.evaluate(() => mat === M.WALL && brush === 3 && !spouts && world.floor));
  await p.addInitScript(() => localStorage['sand.world'] = '{bad'); await p.reload(); await p.waitForFunction(() => ticks > 3); check('a damaged save starts anew', await count(p, 'WOOD') > 5); await p.context().close();
  const o = await page(duo.closed, 'allow'); await o.waitForFunction(() => navigator.serviceWorker.controller); await o.context().setOffline(true); await o.reload(); await o.waitForFunction(() => ticks > 3); check('it opens with no network', true); await o.context().setOffline(false);
  bump = true; await o.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())); await o.waitForFunction(() => fresh, null, { timeout: 8000 }); check('an update waits until the page is out of sight', true);
  await looks; check('no errors on the page', !errors.length, errors); await browser.close(); server.close(); console.log(`\n${done - failed}/${done} checks passed`); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
