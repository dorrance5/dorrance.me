// Screenshots of Calculator: NODE_PATH=<folder with playwright> node calculator/test/shots.cjs <output folder>
// On a whole-screen page a gray box stands for the phone's status strip.
const { webkit } = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { duo, wholeScreen } = require('../../test/devices.cjs');
const root = path.join(__dirname, '..', '..'), out = process.argv[2];
if (!out) { console.error('Give an output folder.'); process.exit(1); }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (f.endsWith(path.sep)) f += 'index.html';
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
const HIST = [{ expr: '5′ 3 1/4″ + 10', res: { n: 293, d: 4, u: 1 } }, { expr: '6 + 2 × 3', res: { n: 12, d: 1 } }, { expr: '42 1/2 ÷ 2', res: { n: 85, d: 4 } }];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = await webkit.launch();
  const sizes = { ...duo, lens: wholeScreen.closed, lensOpen: wholeScreen.open, lensSideways: wholeScreen.openSideways, sideways: { width: 734, height: 343 }, computer: { width: 1440, height: 800 } };
  for (const [name, { width, height, strip }] of Object.entries(sizes)) for (const colorScheme of ['light', 'dark']) {
    const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: name !== 'computer', hasTouch: true, colorScheme, serviceWorkers: 'block' }), p = await c.newPage();
    await p.addInitScript(h => localStorage.setItem('calculator.hist', JSON.stringify(h)), HIST);
    await p.goto(`http://127.0.0.1:${server.address().port}/calculator/`);
    if (strip) await p.evaluate(s => { const d = document.createElement('div'); d.style.cssText = `position:fixed;z-index:99;left:${s.left ? s.left + 9 : 560}px;width:55px;top:12px;height:${s.bottom - 12}px;border-radius:28px;background:#888`; document.body.append(d); }, strip);
    for (const k of 'w1 n3 d4 + n1 n5 d1 d6'.split(' ')) await p.click(`.pad [data-k="${k}"]`);
    await p.waitForTimeout(150);
    await p.screenshot({ path: path.join(out, `${name}-${colorScheme}-typing.png`) });
    for (const k of 'clear clear w5 ft w3 n1 d4'.split(' ')) await p.click(`.pad [data-k="${k}"]`);
    if (await p.isVisible('#menuBtn') && name === 'closed') { await p.click('#menuBtn'); await p.waitForTimeout(400); }
    await p.screenshot({ path: path.join(out, `${name}-${colorScheme}-feet.png`) });
    await c.close();
  }
  await b.close(); server.close();
})();
