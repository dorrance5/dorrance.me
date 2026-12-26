// Screenshots of a filled-in job at each of the iPhone Duo's sizes, Day and Night. Exits 1 on a console or page error. Look at them before you push.
//   NODE_PATH=/path/to/node_modules node tvmount/test/shots.cjs <output folder>
const { webkit } = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { duo, wholeScreen } = require('../../test/devices.cjs');
const X = require('../solver.js');

const root = path.join(__dirname, '..', '..'), out = path.resolve(process.argv[2] || path.join(__dirname, 'shots'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let p = new URL(req.url, 'http://x').pathname;
  if (p.startsWith('/api/')) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"tvs":[],"mounts":[]}'); return; }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
const job = (name, o, f) => { const j = Object.assign(X.newJob(name), o); for (const k in f) j.f[k] = X.entry(f[k]); return j; };
const simple = job('Living room', { start: 'mantle', bar: 'wall', center: 'marks' }, { H: 32.75, W: 57.125, ht: 4.5, mantle: 54.25, bBot: 4, bh: 3.25, gap: 2.5, bt: 1.5, bw: 45, m1: 30.25, m2: 96.5, ceiling: 108, wl: 52, wr: 70 });
const pro = job('Bedroom', {}, { H: 32.75, W: 57.125, vt: 7.5, vw: 400, vh: 300, hh: 1.25, av: .5, sag: .125, pw: 26.5, ph: 10.75, pl: .75, ctr: 60, ff: .75, whole: 108, st: -13.5, s2: 2.5, s3: 18.5, rw: 7.5, rh: 7.5, eye: 40, dist: 144, aTop: 77.25 });
const warn = job('Over the mantle', { start: 'mantle' }, { H: 32.75, W: 57.125, ht: 4.5, mantle: 54, hR: 55, bot: .25 });
const doc = (cur, mode) => JSON.stringify({ jobs: [simple, pro, warn], cur, mode, prec: 16, dec: false, shut: { room: 1 } });

(async () => {
  fs.mkdirSync(out, { recursive: true });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await webkit.launch(), problems = [], todo = [];
  const sizes = { ...Object.fromEntries(Object.entries(duo).map(([k, v]) => ['safari-' + k, v])), ...Object.fromEntries(Object.entries(wholeScreen).map(([k, v]) => ['whole-' + k, { width: v.width, height: v.height }])) };
  for (const [n, viewport] of Object.entries(sizes)) for (const [k, cur, mode] of [['simple', 0, 'simple'], ['pro', 1, 'pro'], ['warning', 2, 'pro']]) for (const theme of k === 'simple' ? ['light', 'dark'] : ['light']) todo.push({ name: `${n}-${k}-${theme}`, viewport, seed: doc(cur, mode), theme, acts: k === 'simple' && theme === 'light' });
  const one = async s => {
    const c = await browser.newContext({ viewport: s.viewport, deviceScaleFactor: 1, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage();
    p.on('console', m => { if (m.type() === 'error') problems.push(s.name + ': ' + m.text()); }); p.on('pageerror', e => problems.push(s.name + ': ' + e.message));
    await p.addInitScript(([d, t]) => { localStorage.setItem('tvmount.jobs', d); localStorage.setItem('theme', t); }, [s.seed, s.theme]);
    await p.goto(`http://127.0.0.1:${server.address().port}/tvmount/`); await p.waitForTimeout(250);
    const shot = n => p.screenshot({ path: path.join(out, `${s.name}${n}.png`) });
    await shot('');
    if (s.acts) { await p.tap('#f-bBot'); await p.waitForTimeout(500); await shot('-typing'); await p.tap('#pad [data-v=done]'); await p.evaluate(() => ['main', 'left', 'right'].forEach(i => { document.getElementById(i).scrollTop = 0; })); await p.waitForTimeout(500); await p.locator('[data-a=shot]').first().tap(); await p.waitForTimeout(500); await shot('-screenshot-view'); }
    await c.close();
  };
  for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(one));
  await browser.close(); server.close();
  if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
  console.log('Screenshots in ' + out);
})().catch(e => { console.error(e); process.exit(1); });
