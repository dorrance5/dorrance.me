// The iPhone Duo's whole-screen pages (the Lens browser and home screen apps): no control may start out under the phone's
// status strip or, in Lens, under its round buttons. Checks every app at 100% and 90% zoom. wholeScreen is in devices.cjs.
//   NODE_PATH=<folder with playwright> node test/strip.cjs [folder for screenshots]
const { webkit } = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { wholeScreen } = require('./devices.cjs');
const root = path.join(__dirname, '..'), out = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
// Playwright cannot turn display-mode: standalone on, so /app/... serves the same files with that query always true
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  const app = p.startsWith('/app/');
  if (app) p = p.slice(4);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  let body = fs.readFileSync(f);
  if (app && /\.(html|css)$/.test(f)) body = body.toString().replace(/\(display-mode: ?standalone\)/g, '(min-width:0px)');
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(body);
});
const APPS = ['', 'calculator', 'converter', 'counter', 'parking', 'triangle', 'tvmount', 'roadtrip', 'recipes', 'chess', 'sand'];
// Calculator's keys use the whole screen on purpose: the owner can still press the ones that are partly covered (2026-12-24)
const COVER_OK = ['calculator'];
const VIEWS = [];
for (const [pose, d] of Object.entries(wholeScreen)) for (const zoom of [1, .9]) for (const app of [false, true]) if (!(app && zoom < 1)) VIEWS.push({ pose, zoom, app, ...d, ...(app && d.homeHeight ? { height: d.homeHeight } : {}) });
let failed = 0, done = 0;
(async () => {
  if (out) fs.mkdirSync(out, { recursive: true });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await webkit.launch();
  const one = async v => {
    const k = 1 / v.zoom, width = Math.round(v.width * k), height = Math.round(v.height * k);
    const c = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    await c.route(u => new URL(u).hostname !== '127.0.0.1', r => r.abort());
    for (const a of APPS) {
      const p = await c.newPage();
      await p.goto(`http://127.0.0.1:${server.address().port}${v.app ? '/app' : ''}/${a ? a + '/' : ''}`);
      await p.waitForTimeout(350);
      const zones = [...(v.app && v.homeHeight ? [] : [v.strip]), ...(v.app || !v.buttons ? [] : [v.buttons])].map(z => ({ l: z.left * k, r: (z.right || v.width) * k, t: (z.top || 0) * k, b: z.bottom * k }));
      const hit = await p.evaluate(zones => [...document.querySelectorAll('button,a,input,select,textarea,[role=button]')].filter(e => {
        const r = e.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') return false;
        // the part that shows, and really this element: not scrolled off, not behind something else
        return zones.some(z => { const x1 = Math.max(r.left, z.l), x2 = Math.min(r.right, z.r), y1 = Math.max(r.top, z.t), y2 = Math.min(r.bottom, z.b, innerHeight);
          if (x2 - x1 < 1 || y2 - y1 < 1) return false; const at = document.elementFromPoint((x1 + x2) / 2, (y1 + y2) / 2); return at && (e.contains(at) || at.contains(e) && at.closest('button,a') === e); });
      }).map(e => (e.id || e.getAttribute('aria-label') || e.textContent.trim()).slice(0, 24)), zones);
      const name = `${a || 'home'} ${v.pose} ${width}x${height} ${v.app ? 'home screen' : 'Lens'}`;
      const bad = hit.length && !COVER_OK.includes(a);
      done++; if (bad) failed++;
      console.log(`${bad ? 'FAIL' : 'ok  '} ${name}${hit.length ? ': covered: ' + hit.join(', ') : ''}`);
      if (out) {
        await p.evaluate(zones => zones.forEach(z => { const d = document.createElement('div'); d.style.cssText = `position:fixed;z-index:99;left:${z.l}px;top:${z.t}px;width:${z.r - z.l}px;height:${z.b - z.t}px;background:rgba(255,0,80,.35);border-radius:20px;pointer-events:none`; document.body.append(d); }), zones);
        await p.screenshot({ path: path.join(out, name.replace(/ /g, '-') + '.png') });
      }
      await p.close();
    }
    await c.close();
  };
  for (let i = 0; i < VIEWS.length; i += 3) await Promise.all(VIEWS.slice(i, i + 3).map(one));
  await browser.close(); server.close();
  console.log(`\n${done - failed}/${done} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
