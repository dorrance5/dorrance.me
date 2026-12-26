// Drives Calculator in WebKit at iPhone size and the iPhone Duo sizes: standard order, fractions, refusals, undo, past
// answers, layout, theme, offline and an app update. Exits 1 on a failed check or console error.
//   NODE_PATH=/path/to/node_modules node calculator/test/flows.cjs
const { webkit, devices } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { duo, wholeScreen } = require('../../test/devices.cjs');

const root = path.join(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
let swBump = null;   // when set, sw.js is served with this cache name, like a deploy would
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  let body = fs.readFileSync(f);
  if (swBump && p === '/calculator/sw.js') body = Buffer.from(body.toString().replace(/const CACHE = (['"])[^'"]+\1/, `const CACHE = '${swBump}'`));
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(body);
});

const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== undefined && !ok ? ' — ' + JSON.stringify(info) : ''}`); };

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/calculator/`;
  const browser = await webkit.launch();
  const errors = [];
  const watch = p => { p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('pageerror', e => errors.push(e.message)); return p; };
  // Routes and the clock need no service worker; the offline checks at the end turn it on.
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  const page = watch(await ctx.newPage());

  await page.goto(base);
  // What a line reads, with fractions as n/d
  const read = (id, p = page) => p.$eval(id, e => { const c = e.cloneNode(true); c.querySelectorAll('.f').forEach(f => f.replaceWith(' ' + [...f.children].map(b => b.textContent.trim() || '?').join('/') + ' ')); return c.textContent.replace(/\s+/g, ' ').trim(); });
  const tap = async (s, p = page) => { for (const k of s.split(' ')) await p.tap(`[data-k="${k}"]`); return read('#now', p); };
  const keys = async s => { await page.keyboard.press('Escape'); for (const ch of s) await page.keyboard.press(ch === ' ' ? 'Space' : ch); return read('#now'); };

  check('2 + 3 × 4 = 14', await tap('C w2 + w3 × w4 =') === '14', await read('#now'));
  check('the whole calculation stays above the answer', await read('#past') === '2 + 3 × 4 =', await read('#past'));
  check('12 3/8 + 5 1/16 = 17 7/16', await tap('C w1 w2 n3 d8 + w5 n1 d1 d6 =') === '17 7/16', await read('#now'));
  check('with its decimal', await read('#aux') === '= 17.4375', await read('#aux'));
  check('undo takes back =', await tap('⌫') === '5 1/16' && await read('#past') === '12 3/8 +', await read('#past'));
  check('undo takes back a digit', await tap('⌫') === '5 1/1', await read('#now'));
  await tap('C w1 + w2 = ±');
  check('± on an answer drops the calculation it no longer matches', await read('#now') === '−3' && await read('#past') === '', await read('#past'));
  check('a long decimal that is exact has no ≈', await tap('C w3 . w1 w4 w1 w5 w9 × w2 =') === '6.28318' && await read('#past') === '3.14159 × 2 =', await read('#past'));
  check('two quick taps never zoom', await page.$$eval('.k', l => l.every(k => getComputedStyle(k).touchAction === 'manipulation')));
  { await tap('C'); const b = await (await page.$('[data-k="w5"]')).boundingBox(); await page.mouse.move(b.x + 20, b.y + 20); await page.mouse.down(); await page.waitForTimeout(1100); await page.mouse.up(); check('a key held down counts once', await read('#now') === '5', await read('#now')); }
  await tap('C w1 n3 =');
  check('a fraction with no denominator is refused, with a box where it goes', await read('#aux') === 'Add a denominator' && await read('#now') === '1 3/?' && !!(await page.$('#now .gap')));
  await tap('C w2 + w5 ÷ w0 =');
  check('divide by zero is refused and keeps the calculation', /divide by 0/.test(await read('#aux')) && await read('#past') === '2 + 5 ÷', await read('#past'));
  check('the waiting operator is outlined', await tap('C w2 ×') === '0' && await page.$eval('[data-k="×"]', e => e.classList.contains('on')));
  check('keyboard: 1 3/4 + 15/16', await keys('1 3/4+15/16=') === '2 11/16', await read('#now'));
  check('there is no feet key', !(await page.$('[data-k="ft"]')));
  await tap('C w9 w9 w9 w9 w9 w9 w9 n9 n9 n9 n9 d9 d9 d9 d8');
  check('a very long number stays inside the display', await page.$eval('#now', e => e.firstElementChild.getBoundingClientRect().left >= e.getBoundingClientRect().left - 1));
  await tap('C w5 n3 d8 × w2 + w1');
  await page.reload();
  check('the calculation is still there after a reload', await read('#past') === '5 3/8 × 2 +' && await read('#now') === '1', await read('#past'));
  check('and ⌫ still goes back one step', await tap('⌫') === '0' && await read('#past') === '5 3/8 × 2 +', await read('#past'));

  // The menu: history, theme, the way home
  const open = async (p = page) => { await p.tap('#menuB'); await p.waitForTimeout(400); };
  await tap('C w2 + w3 × w4 ='); await tap('C w1 w0 −'); await open();
  check('history lists the whole calculation', (await page.innerText('#rows [data-h="0"]')).replace(/\s+/g, ' ').trim() === '2 + 3 × 4 14', await page.innerText('#rows [data-h="0"]'));
  await page.tap('#rows [data-h="0"]'); await page.waitForTimeout(400);
  check('a past answer goes into the open calculation, and the menu closes', await tap('=') === '−4', await read('#now'));
  await open();
  await page.tap('[data-theme="dark"]');
  check('Night turns on and is saved for every app', await page.evaluate(() => document.documentElement.dataset.mode === 'dark' && localStorage.getItem('theme') === 'dark' && getComputedStyle(document.body).backgroundColor === 'rgb(21, 27, 27)'));
  await page.tap('[data-theme="light"]');
  check('Day turns back on', await page.evaluate(() => !document.documentElement.dataset.mode && getComputedStyle(document.body).backgroundColor === 'rgb(228, 230, 227)'));
  check('the menu links to dorrance.me', await page.$eval('#panel a', a => new URL(a.href).pathname === '/'));
  await page.evaluate(() => { App.copied = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { App.copied = t; } } }); });
  await page.tap('#copyBtn');
  check('Copy puts the calculations on the clipboard', await page.waitForFunction(() => App.copied, null, { timeout: 2000 }).then(() => page.evaluate(() => /^Calculations\n\n/.test(App.copied) && /\n2 \+ 3 × 4 = 14\n/.test(App.copied)), () => false), await page.evaluate(() => App.copied));
  await page.tap('#wipeBtn');
  check('Clear empties it', !!(await page.$('#rows .empty')) && await page.evaluate(() => localStorage.getItem('calculator.past') === '[]'));
  await page.tap('#scrim', { position: { x: page.viewportSize().width - 8, y: 300 } }); await page.waitForTimeout(400);
  check('a tap beside the menu closes it', await page.$eval('#panel', e => e.getBoundingClientRect().right <= 0 && getComputedStyle(e).visibility === 'hidden'));

  // Layout: every key on screen, at least 44 px, none over another, and the display clear of the keys. The phone's clock and
  // Lens's buttons may cover keys here; the owner chose full-size keys over keeping them clear (2026-12-24)
  const sizes = [...Object.values(duo), ...Object.values(wholeScreen)].map(d => [d.width, d.height]).concat([[518, 753], [1057, 721], [832, 380], [375, 667], [360, 640], [1440, 800]]);
  for (const [w, h] of sizes) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 1200, hasTouch: true, serviceWorkers: 'block' }), p = watch(await c.newPage());
    await p.goto(base);
    const min = w < 375 ? 40 : 43.9;   // the smallest phones get slightly narrower fraction keys
    const r = await p.evaluate(min => { const b = e => { const x = e.getBoundingClientRect(); return { k: e.dataset.k || e.id, l: x.left, r: x.right, t: x.top, b: x.bottom }; };
      const all = [...document.querySelectorAll('[data-k],#disp')].map(b), bad = [];
      all.forEach((a, i) => { if (a.l < 0 || a.t < 0 || a.r > innerWidth + .5 || a.b > innerHeight + .5) bad.push('off ' + a.k); if (a.r - a.l < min || a.b - a.t < min) bad.push('small ' + a.k);
        all.slice(i + 1).forEach(o => { if (Math.min(a.r, o.r) - Math.max(a.l, o.l) > .5 && Math.min(a.b, o.b) - Math.max(a.t, o.t) > .5) bad.push(a.k + ' over ' + o.k); }); });
      return { bad, n: all.length, scroll: document.documentElement.scrollHeight > innerHeight + 1 }; }, min);
    check(`${w}×${h}: every key on screen, at least ${Math.round(min)} px, none overlapping`, r.n === 40 && !r.bad.length && !r.scroll, r);
    await c.close();
  }

  // Lens moves the buttons that lie under its controls 18% of the page to the left. This does the same in every way a page
  // can be changed from outside, and the keys must stay where they were
  const at = [[444, 29, 485, 98], [443, 484, 499, 722]], atSide = [[988, 474, 1044, 712]];
  for (const [w, h, zones] of [[518, 753, at], [466, 678, at.map(z => z.map(v => v * .9))], [1057, 721, atSide], [951, 669, atSide.map(z => z.map(v => v * .9))]])
    for (const how of ['inline', 'inline important', 'rule']) for (const who of ['button,a,[role=button]', '*']) {
      const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = watch(await c.newPage());
      await p.goto(base);
      const rects = () => p.evaluate(() => [...document.querySelectorAll('[data-k],#disp')].map(e => { const r = e.getBoundingClientRect(); return [e.dataset.k || 'display', r.left, r.top, r.right, r.bottom].map(v => typeof v === 'number' ? Math.round(v) : v); }));
      const before = await rects();
      await p.evaluate(({ zones, how, who }) => {
        document.head.insertAdjacentHTML('beforeend', '<style>.lens-moved{transform:translateX(-18vw)!important}</style>');
        document.querySelectorAll(who === '*' ? '#app *' : who).forEach(e => { const r = e.getBoundingClientRect();
          if (!zones.some(z => r.left < z[2] && r.right > z[0] && r.top < z[3] && r.bottom > z[1])) return;
          if (how === 'rule') e.classList.add('lens-moved'); else e.style.setProperty('transform', 'translateX(-18vw)', how === 'inline' ? '' : 'important'); });
      }, { zones, how, who });
      await p.waitForTimeout(60);
      const after = await rects(), moved = after.filter((a, i) => String(a) !== String(before[i]));
      check(`${w}×${h}: keys stay put when the browser moves ${who === '*' ? 'everything' : 'buttons'} under its controls (${how})`, !moved.length, moved);
      await c.close();
    }

  // Offline, and an update, with the service worker on
  {
    const c = await browser.newContext({ ...devices['iPhone 13'] }), p = watch(await c.newPage());
    await p.goto(base);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload(); await p.waitForSelector('#now');
    check('the service worker is in charge after a reload', (await p.evaluate(() => navigator.serviceWorker.controller?.scriptURL || '')).endsWith('/calculator/sw.js'));
    await p.waitForTimeout(300);
    check('no update notice on the first install', !(await p.$('.toast.tap')));
    await c.setOffline(true);
    const off = await p.reload().then(r => r && r.status(), () => 0);
    check('opens with the network off', off === 200 && !!(await p.$('#now')));
    await c.setOffline(false);
    swBump = 'calculator-v999';
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));   // the app comes back from the background
    const notice = await p.waitForSelector('.toast.tap.on', { timeout: 8000 }).then(() => p.textContent('.toast'), () => null);
    check('an update, found when the app comes back, says "Updated · Tap to reload"', notice === 'Updated · Tap to reload', notice);
    if (notice) {
      await Promise.all([p.waitForEvent('load'), p.tap('.toast')]);
      const keys = await p.evaluate(() => caches.keys());
      check('tapping it reloads, on the new cache only', keys.includes('calculator-v999') && !keys.some(k => k.startsWith('calculator-') && k !== 'calculator-v999'), keys);
    }
    swBump = null;
    await c.close();
  }

  const swSrc = fs.readFileSync(path.join(root, 'calculator', 'sw.js'), 'utf8');
  check('sw.js refreshes past the browser\'s copy (no-cache) inside waitUntil', /no-cache/.test(swSrc) && /waitUntil\(net/.test(swSrc));

  check('no console errors', errors.length === 0, errors);
  await browser.close();
  server.close();
  const failed = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
