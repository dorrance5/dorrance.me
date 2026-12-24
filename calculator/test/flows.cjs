// Drives Calculator in WebKit at iPhone size and the iPhone Duo sizes: standard order, exact fractions, errors, history, offline and an
// app update. Exits 1 on a failed check or console error.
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
  await page.waitForSelector('#value');
  // Keyboard: digits fill the whole number, space moves to the numerator, "/" to the denominator; ":" divides
  const keys = async s => { for (const ch of s) await page.keyboard.press(ch === ' ' ? 'Space' : ch === '=' ? 'Enter' : ch); };
  const answer = async s => { await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await keys(s); return page.textContent('#value'); };
  const exact = () => page.$eval('#alt b', e => e.textContent);

  // × and ÷ before + and −
  check('2 + 3 × 4 = 14', await answer('2+3*4=') === '14');
  check('2 × 3 + 4 × 5 = 26', await answer('2*3+4*5=') === '26');
  check('10 − 6 ÷ 2 = 7', await answer('10-6:2=') === '7');
  check('8 ÷ 4 ÷ 2 = 1, left to right', await answer('8:4:2=') === '1');
  check('10 − 2 − 3 = 5, left to right', await answer('10-2-3=') === '5');
  check('while typing, 2 + 3 × shows 3', await answer('2+3*') === '3');
  check('while typing, 2 + 3 × 4 + shows 14', await answer('2+3*4+') === '14');
  check('while typing, 2 × 3 × shows 6', await answer('2*3*') === '6');
  check('a new operator replaces the last: 2 + × 3 = 6', await answer('2+*3=') === '6');
  check('= with no number repeats the shown one: 2 + 3 × = 11', await answer('2+3*=') === '11');
  await answer('2+3*4='); await keys('+1=');
  check('an answer goes on: … = + 1 = 15', await page.textContent('#value') === '15');

  // Fractions
  await answer('1 3/4+15/16=');
  check('1 3/4 + 15/16 = 2 11/16', await exact() === '43/16');
  await answer('1/2+1/4*2=');
  check('1/2 + 1/4 × 2 = 1', await page.textContent('#value') === '1');
  await answer('1/3=');
  check('1/3 shows the nearest 1/16', (await page.textContent('#alt')) === '1/3 · 0.3333 · ≈ 5/16 to 1/16', await page.textContent('#alt'));
  await answer('1/9967*1/9949*1/9941*9973*1/9973=');
  check('exact past the largest safe number on the way', await exact() === '1/985766290703', await exact());
  check('an answer too big says so', await answer('1/9973*1/9967*1/9949*1/9941=') === 'Too big to show exactly.');

  // Errors
  check('a zero denominator', await answer('7/0=') === "A denominator can't be zero.");
  check('divide by zero', await answer('5:0=') === "Can't divide by zero.");
  check('divide by zero inside a chain', await answer('2+5:0=') === "Can't divide by zero.");
  check('a number after an error starts over', await answer('5:0=') && (await keys('4='), await page.textContent('#value')) === '4');

  // History
  await answer('6+2*3=');
  const h = await page.evaluate(() => JSON.parse(localStorage.getItem('calculator.hist'))[0]);
  check('history keeps the expression and the answer', h.expr === '6 + 2 × 3' && h.res.n === 12 && h.res.d === 1, h);
  await page.reload(); await page.waitForSelector('#value');
  check('history is kept after a reload', (await page.evaluate(() => JSON.parse(localStorage.getItem('calculator.hist'))[0].expr)) === '6 + 2 × 3');

  // The keys on screen
  const tap = async s => { await page.click('#clearKey'); await page.click('#clearKey'); for (const k of s.split(' ')) await page.click(`.pad [data-k="${k}"]`); return page.innerText('#value'); };
  const alt = () => page.textContent('#alt');
  check('± after an answer flips it, and it goes on from there', await tap('w5 + w3 = neg') === '−8' && await tap('w5 + w3 = neg + w2 =') === '−6');
  check('Delete takes back a whole-number digit', await tap('w1 w2 w5 del') === '12');
  await tap('w1 n3 =');
  check('a fraction with no bottom number is refused, not counted as whole', await alt() === 'The fraction needs a bottom number' && await page.$eval('#alt', e => e.classList.contains('nag')), await alt());
  await tap('w1 n3 d4 + n1 n5 d1 d6');
  check('the running total shows while typing', await alt() === '= 2 11/16 · 2.6875', await alt());
  await tap('w5 ft w3 n1 d4 + w1 w0 =');
  check('feet and inches', await page.textContent('#value .nu') === '1' && await alt() === '73 1/4″ · 73.25″', await alt());
  check('the feet key is off until a whole number is typed', await tap('w5') === '5' && !(await page.isDisabled('#ftKey')) && (await page.click('#clearKey'), await page.isDisabled('#ftKey')));
  await tap('w9 w9 w9 w9 w9 w9 w9 ft w9 w9 w9 w9 w9 w9 w9 n9 n9 n9 n9 d9 d9 d9 d8');
  check('a very long number stays inside the display', await page.$eval('#value', e => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().left >= 0));
  await page.evaluate(() => localStorage.setItem('calculator.hist', JSON.stringify([{ expr: '1 1/2 + 1', res: { n: 5, d: 2 } }])));
  await page.reload(); await page.waitForSelector('#value');
  await tap('w1 w0 −'); await page.click('#menuBtn'); await page.click('#rows .row'); await page.waitForTimeout(400); await page.click('.pad [data-k="="]');
  check('an answer saved by the old version loads, and goes into an open calculation', await exact() === '15/2', await exact());

  // iPhone Duo sizes: closed upright, open upright and sideways (CSS px). The keypad spans the
  // width and fits the height; history stays open on the left only on the open screen sideways.
  for (const [size, docked] of [['closed', false], ['open', false], ['openSideways', true], ['split', false]]) {
    const { width: w, height: h } = duo[size];
    const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = watch(await c.newPage());
    await p.goto(base); await p.waitForSelector('#value');
    const r = await p.evaluate(() => { const box = s => document.querySelector(s).getBoundingClientRect(), pad = box('.pad'), v = box('#value'), pn = box('#panel');
      return { padL: pad.left, padR: pad.right, padB: pad.bottom, vT: v.top, vB: v.bottom, panelR: pn.right, panelL: pn.left, menu: getComputedStyle(document.getElementById('menuBtn')).display !== 'none' }; });
    check(`${w}×${h}: the keypad fits on screen`, r.padB <= h + 0.5 && r.vT >= 0 && r.vB <= h, r);
    check(`${w}×${h}: the keypad spans the width`, w - r.padR <= 13 && r.padL - (docked ? r.panelR : 0) <= 13, r);
    check(`${w}×${h}: ${docked ? 'history open on the left, no menu button' : 'history behind the menu button'}`, docked ? r.panelR > 200 && !r.menu : r.panelR <= 0 && r.menu, r);
    if (!docked) {   // the menu button on the left, and history slides in from the left
      const m = await p.$eval('#menuBtn', el => el.getBoundingClientRect().left);
      await p.tap('#menuBtn'); await p.waitForTimeout(450);
      const pn = await p.$eval('#panel', el => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right }; });
      check(`${w}×${h}: the menu button on the left opens history from the left`, m < w / 2 && Math.abs(pn.l) <= 1 && pn.r < w, { m, pn });
      await p.tap('#scrim', { position: { x: w - 10, y: 10 } });
    }
    await p.waitForTimeout(450);
    const hs = await p.evaluate(() => { const pn = document.getElementById('panel'); return getComputedStyle(pn).visibility; });
    check(`${w}×${h}: history is ${docked ? 'visible' : 'hidden to keyboard and VoiceOver while closed'}`, hs === (docked ? 'visible' : 'hidden'), hs);
    check(`${w}×${h}: no sideways scroll`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (size === 'openSideways') {   // docked history, so only the keys
      const small = await p.evaluate(() => [...document.querySelectorAll('.pad button')].filter(b => b.offsetParent).map(b => { const r = b.getBoundingClientRect(); return [b.dataset.k || b.id, +r.width.toFixed(1), +r.height.toFixed(1)]; }).filter(x => x[1] < 43.99 || x[2] < 43.99));
      check(`${w}×${h}: every key is at least 44 px`, small.length === 0, small);
    }
    if (size === 'closed' || size === 'split') {
      const small = await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.offsetParent && !b.closest('#panel')).map(b => { const r = b.getBoundingClientRect(); return [b.dataset.k || b.id, +r.width.toFixed(1), +r.height.toFixed(1)]; }).filter(x => x[1] < 43.99 || x[2] < 43.99));
      check(`${w}×${h}: every key and the menu button are at least 44 px`, small.length === 0, small);
      await p.tap('#menuBtn'); await p.waitForTimeout(450);
      const ph = await p.evaluate(() => [...document.querySelectorAll('#panel button:not([hidden]), #panel a')].map(b => { const r = b.getBoundingClientRect(); return [b.textContent.trim(), Math.round(r.height)]; }).filter(x => x[1] < 44));
      check(`${w}×${h}: history buttons and the link are at least 44 px high`, ph.length === 0, ph);
      check(`${w}×${h}: history rows are built when it opens`, await p.evaluate(() => document.querySelectorAll('#rows .row, #rows .empty').length > 0));
      await p.tap('#scrim', { position: { x: w - 10, y: 10 } });
    }
    if (docked) {
      await p.evaluate(() => localStorage.setItem('calculator.hist', JSON.stringify([{ expr: '1 + 2', res: { n: 3, d: 1 } }])));
      await p.reload(); await p.waitForSelector('#rows .row');
      await p.tap('#rows .row');
      check(`${w}×${h}: tapping a past answer uses it and history stays open`, await p.textContent('#value') === '3' && (await p.evaluate(() => document.getElementById('panel').getBoundingClientRect().right)) > 200);
    }
    await c.close();
  }

  // Offline, and an update, with the service worker on
  {
    const c = await browser.newContext({ ...devices['iPhone 13'] }), p = watch(await c.newPage());
    await p.goto(base);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload(); await p.waitForSelector('#value');
    check('the service worker is in charge after a reload', (await p.evaluate(() => navigator.serviceWorker.controller?.scriptURL || '')).endsWith('/calculator/sw.js'));
    await p.waitForTimeout(300);
    check('no update notice on the first install', !(await p.$('.toast.tap')));
    await c.setOffline(true);
    const off = await p.reload().then(r => r && r.status(), () => 0);
    check('opens with the network off', off === 200 && !!(await p.$('#value')));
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

  // A browser that uses the whole screen (Lens): the display and every key stay clear of the status strip in the top
  // right corner and of the browser's round buttons under it (home screen apps: test/strip.cjs)
  for (const { width, height, strip } of Object.values(wholeScreen)) {
    const c = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = watch(await c.newPage());
    await p.goto(base); await p.waitForSelector('#value');
    const r = await p.evaluate(() => { const b = e => { const x = e.getBoundingClientRect(); return { k: e.dataset.k || e.id, l: x.left, r: x.right, t: x.top, b: x.bottom, w: x.width, h: x.height }; };
      return { disp: b(document.querySelector('.disp')), keys: [...document.querySelectorAll('.pad button')].map(b), pad: b(document.querySelector('.pad')) }; });
    check(`${width}×${height} whole screen: the display is clear of the status strip`, r.disp.r <= strip.left || r.disp.t >= strip.bottom, r.disp);
    check(`${width}×${height} whole screen: no key is under the strip`, r.keys.every(k => k.t >= strip.bottom || k.r <= strip.left), r.keys.filter(k => k.t < strip.bottom));
    check(`${width}×${height} whole screen: the keypad is clear of the browser's buttons and fits, keys at least 44 px`, (!strip.left || r.pad.r <= strip.left) && r.pad.b <= height && r.keys.every(k => k.w >= 43.99 && k.h >= 43.99), r.keys.filter(k => k.h < 44 || k.w < 44));
    await c.close();
  }

  // A regular iPhone sideways, and small phones upright
  for (const [w, h, min] of [[734, 343, 43], [832, 380, 44], [667, 320, 40], [375, 667, 44], [360, 640, 44]]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = watch(await c.newPage());
    await p.goto(base); await p.waitForSelector('#value');
    const r = await p.evaluate(() => { const k = [...document.querySelectorAll('.pad button')].map(b => b.getBoundingClientRect()), v = document.querySelector('.disp').getBoundingClientRect();
      return { h: Math.min(...k.map(x => x.height)), w: Math.min(...k.map(x => x.width)), b: Math.max(...k.map(x => x.bottom)), t: v.top, over: v.bottom > Math.min(...k.map(x => x.top)) }; });
    check(`${w}×${h}: keys at least ${min} px, all on screen`, r.h >= min - .01 && r.w >= min - .01 && r.b <= h && r.t >= 0 && !r.over, r);
    await c.close();
  }

  // Themes: the picker in the history panel, and the secret Aurora
  {
    const c = await browser.newContext({ viewport: duo.closed, isMobile: true, hasTouch: true, colorScheme: 'light', serviceWorkers: 'block' }), p = watch(await c.newPage());
    await p.goto(base); await p.tap('#menuBtn'); await p.waitForTimeout(400);
    await p.tap('[data-theme="dark"]');
    check('Night turns on and is saved for every app', await p.evaluate(() => document.documentElement.dataset.mode === 'dark' && localStorage.getItem('theme') === 'dark'));
    for (let i = 0; i < 5; i++) await p.tap('[data-theme-label]');
    check('five taps on Theme turn Aurora on', await p.evaluate(() => document.documentElement.dataset.mode === 'aurora' && !document.querySelector('[data-theme="aurora"]').hidden));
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
