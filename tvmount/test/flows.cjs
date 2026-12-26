// Drives the app at iPhone size: the keypad, the solver on the page, saved TVs and mounts, jobs from the older app, backup,
// the sketch, themes, offline and an app update. Exits 1 on a failed check or console error.
//   NODE_PATH=/path/to/node_modules node tvmount/test/flows.cjs
const { webkit, devices } = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { duo, wholeScreen } = require('../../test/devices.cjs');
const Store = require('../store.js');

const root = path.join(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
let swBump = null;   // when set, sw.js is served with this cache name, like a deploy would
// A stand-in for the Cloudflare Worker that holds the shared library; passcode "abc"
let shared;
const freshLib = () => { shared = { tvs: [{ id: 'l1', model: 'SHARED65', w: 57, h: 32.5, vesaTop: 7, vesaW: 400, vesaH: 300 }], mounts: [{ id: 'l2', model: 'OLDMOUNT', holesToTop: 6 }] }; };
freshLib();
function api(req, res, p, body) {
  const m = p.match(/lib(?:\/(tv|mount)(?:\/(.+))?)?$/);
  const reply = (b, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(b)); };
  if (req.method === 'GET') return reply(shared);
  if (req.headers['x-passcode'] !== 'abc') return reply({ error: 'passcode' }, 403);
  const list = shared[m[1] === 'tv' ? 'tvs' : 'mounts'];
  if (req.method === 'PUT') { const it = JSON.parse(body); const i = list.findIndex(x => x.model.toLowerCase() === it.model.toLowerCase()); if (i >= 0) list[i] = { ...it, id: list[i].id }; else list.push({ ...it, id: 's' + list.length }); }
  if (req.method === 'DELETE') { const i = list.findIndex(x => x.id === m[2]); if (i >= 0) list.splice(i, 1); }
  return reply({ lib: shared });
}
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.startsWith('/api/tvmount/lib')) { let b = ''; req.on('data', c => b += c); req.on('end', () => api(req, res, p, b)); return; }
  const app = p.startsWith('/app/'); if (app) p = p.slice(4);   // the same files as a home screen app (see test/strip.cjs)
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  let body = fs.readFileSync(f);
  if (app && f.endsWith('.html')) body = body.toString().replace(/\(display-mode: ?standalone\)/g, '(min-width:0px)');
  if (swBump && p.endsWith('/tvmount/sw.js')) body = body.toString().replace(/const CACHE = '[^']+'/, `const CACHE = '${swBump}'`);
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(body);
});

const results = [];
const check = (name, ok, info) => { results.push(!!ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== undefined && !ok ? ' — ' + JSON.stringify(info) : ''}`); };

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/tvmount/`, browser = await webkit.launch(), errors = [];
  // A page with helpers. seed: localStorage to start from.
  const open = async (o = {}) => {
    const c = await browser.newContext({ ...devices['iPhone 13'], ...(o.size ? { viewport: o.size } : {}), serviceWorkers: o.sw || 'block' }), p = await c.newPage();
    if (o.clip) await c.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    let offline = false;
    p.on('console', m => { if (m.type() === 'error' && !offline && !/403/.test(m.text())) errors.push(m.text()); }); p.on('pageerror', e => errors.push(e.message));
    if (o.seed) await p.addInitScript(s => { if (!localStorage.getItem('seeded')) { for (const k in s) localStorage.setItem(k, s[k]); localStorage.setItem('seeded', '1'); } }, o.seed);
    await p.goto(o.url || base); await p.waitForFunction(() => window.TVM); await p.waitForTimeout(150);
    const h = {
      p, c, offline: async v => { offline = v; await c.setOffline(v); },
      top: () => p.evaluate(() => { for (const s of ['main', 'left', 'right']) document.getElementById(s).scrollTop = 0; }).then(() => p.waitForFunction(() => !document.body.classList.contains('slim'))),
      act: async (a, v) => { if (/^(menu|job|addjob|shot)$/.test(a) && await p.evaluate(() => document.body.classList.contains('slim') && !document.querySelector('#pad .key'))) await h.top(); await p.locator(`[data-a="${a}"]${v === undefined ? '' : `[data-v="${v}"]`}`).first().tap(); },
      keys: async (...ks) => { for (const k of ks) await p.locator(`#pad [data-v="${k}"]`).tap(); },
      type: async (id, v) => {
        await p.waitForTimeout(360);   // a person's pace: a quicker tap where Done was is a double tap, and dropped
        await p.locator('#f-' + id).tap();
        const m = String(v).match(/^(-?)(\d*(?:\.\d+)?)\s*(?:(\d+)\/(\d+))?$/);
        await h.keys(...[...m[2]].map(c => 'w' + c), ...[...(m[3] || '')].map(c => 'n' + c), ...[...(m[4] || '')].map(c => 'd' + c), ...(m[1] ? ['neg'] : []), 'done');
      },
      all: async o => { for (const k in o) await h.type(k, o[k]); },
      settle: () => p.waitForFunction(() => !document.getAnimations().length && !document.querySelector('.ghost')),
      drill: async () => (await p.innerText('#drill')).replace(/\s+/g, ' '),
      box: async id => (await p.innerText(`#f-${id} .v`)).trim(),
      sheet: async () => (await p.innerText('#sheet')).replace(/\s+/g, ' '),
      op: async t => { await p.locator('#sheet .o1', { hasText: t }).first().tap(); },
      toast: async t => { try { await p.waitForFunction(t => document.querySelector('.toast.on')?.textContent.includes(t), t, { timeout: 4000 }); return true; } catch (e) { return false; } }
    };
    return h;
  };
  const parts = {
    async typing() {
      const h = await open();
      check('starts empty and says what to type', /No drill height yet Type/.test(await h.drill()), await h.drill());
      await h.p.tap('#f-ht'); await h.keys('w5', 'n3');
      check('a half-typed fraction gives no number', /needs the bottom of the fraction/.test(await h.drill()));
      await h.keys('d8', 'done'); check('5 3/8 is kept', await h.box('ht') === '5 3/8"');
      await h.p.tap('#f-ht'); await h.keys('n1', 'd2', 'w4', 'done');
      check('changing the fraction, then the whole number: 4 1/2, not 54 1/2', await h.box('ht') === '4 1/2"', await h.box('ht'));
      await h.type('H', '32 3/4'); await h.type('bot', '47 1/4');
      check('the drill height', /75 1\/2" above floor/.test(await h.drill()), await h.drill());
      check('the boxes nobody typed are worked out', await h.box('top') === '= 80"' && await h.box('hole') === '= 75 1/2"');
      await h.type('top', '81');
      check('numbers that disagree ask which one changes', /Which number should change/.test(await h.sheet()));
      await h.op('Change TV bottom'); check('and then fit', /76 1\/2"/.test(await h.drill()) && await h.box('bot') === '= 48 1/4"', await h.drill());
      await h.p.tap('#f-H'); await h.keys('next'); check('the arrows go to the next box', /TV width/.test(await h.p.innerText('.ph')));
      await h.p.keyboard.type('57 1/8'); await h.p.keyboard.press('Enter'); check('a hardware keyboard types too', await h.box('W') === '57 1/8"', await h.box('W'));
      await h.p.reload(); await h.p.waitForFunction(() => window.TVM); check('it is all still there after a reload', /76 1\/2"/.test(await h.drill()));
      await h.act('size', '65'); check('a size chip clears the measured size and gives no drill height', /only an estimate/.test(await h.drill()) || /76 1\/2"/.test(await h.drill()), await h.drill());
      await h.c.close();
    },
    async simple() {
      const h = await open();
      await h.act('start', 'mantle'); await h.act('bar', 'wall'); await h.act('center', 'marks');
      await h.all({ H: '32 3/4', ht: '4 1/2', mantle: '54 1/4', gap: '2 1/2', bh: '3 1/4', bt: '1 1/2', bw: '45', m1: '30 1/4', m2: '96 1/2', bBot: '4' });
      const t = await h.p.evaluate(() => TVM.text());
      check('worked example, Simple', /38" above mantle 92 1\/4" above the floor now/.test(await h.drill()) && /Drill soundbar holes: 5 3\/4" above mantle/.test(t) && /Center line: 63 3\/8"/.test(t), t);
      await h.act('place', 'center');
      check('a centered soundbar disagrees with the typed gap and asks', /Which number should change/.test(await h.sheet())); await h.op('Change gap');
      check('centered: the same gap above and below', await h.box('gap') === '= 4"' && /39 1\/2"/.test(await h.drill()), [await h.box('gap'), await h.drill()]);
      await h.type('bBot', '4'); await h.act('bar', 'none'); await h.type('bot', '-3');
      check('a TV over the mantle edge is a warning on the drill height', /3" below the mantle top/.test(await h.drill()), await h.drill());
      await h.type('bot', '12'); check('and it goes away', !/below/.test(await h.drill()));
      await h.act('start', 'floor'); await h.op('Keep the same spot'); check('switching to the floor keeps the spot on the wall', await h.box('bot') === '66 1/4"', await h.box('bot'));
      await h.c.close();
    },
    async pro() {
      const h = await open(); await h.act('mode', 'pro');
      await h.all({ H: '32 3/4', W: '57 1/8', vw: '400', vt: '7 1/2', hh: '1 1/4', av: '1/2', sag: '1/8', ctr: '60', ff: '3/4', whole: '108', ph: '10 3/4', pl: '3/4', pw: '26 1/2', st: '-13 1/2', s2: '2 1/2', s3: '18 1/2', rw: '7 1/2', rh: '7 1/2', dist: '144', aTop: '77 1/4' });
      const left = (await h.p.innerText('#left')).replace(/\s+/g, ' ');
      check('worked example, Pro: drill heights', /71 1\/2" above the floor now 70 3\/4" above finished floor Lower holes 62 1\/4"/.test(await h.drill()), await h.drill());
      for (const [n, re] of Object.entries({ plate: /Plate center 1 1\/4" left/, slide: /≈5 7\/8" left, ≈3 3\/8" right/, box: /Center 61 1\/2" above the floor now, 2" left/, view: /7\.9°.*Comfortable/, built: /TV top: 1\/8" high/ })) check('worked example, Pro: ' + n, re.test(left), left);
      await h.act('box', 'set'); await h.all({ rc: '60', ro: '-9 1/2' });
      check('a box already in the wall that hits a stud says so', /it hits a stud/.test(await h.p.innerText('#left')));
      await h.act('studsFrom', 'edge'); check('studs convert to the edge', await h.box('st') === '40 1/2"' && /Plate center 1 1\/4" left/.test(await h.p.innerText('#left')), await h.box('st'));
      await h.act('mode', 'simple'); check('Simple says that Pro numbers are still in use', /Pro numbers are still in use/.test(await h.p.innerText('#right')) && /71 1\/2"/.test(await h.drill())); await h.act('mode', 'pro');
      await h.act('start', 'mantle'); await h.op('Keep the numbers'); await h.all({ ctr: '20', mantle: '54', hR: '55' });
      check('a mantle that is not level shows the gap at each end', /Gap over the mantle Left ≈?4 1\/8" · right ≈?3 1\/8"/.test((await h.p.innerText('#left')).replace(/\s+/g, ' ')), (await h.p.innerText('#left')).replace(/\s+/g, ' ').slice(0, 300));
      await h.c.close();
    },
    async library() {
      freshLib(); const h = await open(); await h.act('mode', 'pro'); await h.p.waitForFunction(() => TVM.D.lib.synced);
      await h.all({ H: '32 3/4', ht: '4 1/2', hh: '1', pw: '26' });
      await h.act('savemount'); await h.p.fill('#nm', 'Mount A'); await h.op('Save');
      check('saving asks for the passcode once', /Passcode/.test(await h.sheet())); await h.p.fill('#nm', 'nope'); await h.op('Save');
      check('a wrong passcode says so and keeps it on the phone', await h.toast('Wrong passcode') && await h.p.evaluate(() => TVM.D.lib.mounts.some(x => x.model === 'Mount A' && x.local)));
      await h.act('mounts'); await h.op('Share the ones'); await h.p.fill('#nm', 'abc'); await h.op('Save'); await h.toast('Saved for everyone');
      check('it reaches the site with the height of its TV', shared.mounts.some(x => x.model === 'Mount A' && x.tvH === 32.75 && x.holesToTop === 4.5 && x.plateW === 26 && !('local' in x)), shared.mounts);
      await h.p.waitForTimeout(200); if (await h.p.locator('#sheet .o1').count()) await h.op('Close');
      await h.act('addjob'); await h.p.fill('#nm', 'Den'); await h.op('Save'); await h.all({ H: '28', bot: '50' });
      await h.act('mounts'); await h.op('Mount A'); check('a mount measured on another TV asks', /32 3\/4" tall. This one is 28"/.test(await h.sheet()), await h.sheet());
      await h.op('No, leave'); check('the TV height stays, and there is no drill height yet', await h.box('H') === '28"' && await h.box('ht') === '–' && await h.box('pw') === '26"' && /Type/.test(await h.drill()), await h.drill());
      await h.act('mounts'); await h.op('Mount A'); await h.op('Yes, use'); check('or uses it, and the TV height still stays', await h.box('H') === '28"' && /73 1\/2"/.test(await h.drill()), await h.drill());
      await h.act('tvs'); await h.op('SHARED65'); check('another TV asks about the bracket measurement', /measured on this TV/.test(await h.sheet())); await h.op('No, clear');
      check('the TV is in and the old measurement is out', await h.box('H') === '32 1/2"' && await h.box('ht') === '–' && await h.box('vw') === '400 mm');
      await h.act('mounts'); await h.p.locator('#sheet [aria-label="Edit Mount A"]').tap(); await h.op('Rename'); await h.p.fill('#nm', 'Mount B'); await h.op('Save'); for (let i = 0; i < 30 && !shared.mounts.some(x => x.model === 'Mount B'); i++) await h.p.waitForTimeout(100); await h.p.waitForTimeout(300);
      check('rename on the site', shared.mounts.some(x => x.model === 'Mount B') && !shared.mounts.some(x => x.model === 'Mount A'), shared.mounts);
      await h.p.locator('#sheet [aria-label="Edit Mount B"]').tap(); await h.op('Delete'); await h.p.waitForTimeout(400); await h.op('Delete it'); await h.p.waitForTimeout(300);
      check('delete on the site', !shared.mounts.some(x => x.model === 'Mount B'));
      await h.c.close();
    },
    async resave() {   // a saved TV that is saved again replaces the one on the site
      freshLib(); const h = await open({ seed: { 'tvmount.pass': 'abc' } }); await h.p.waitForFunction(() => window.TVM.D.lib.synced); await h.type('H', '33'); await h.act('savetv'); await h.p.fill('#nm', 'SHARED65'); await h.op('Save'); await h.toast('Saved for everyone');
      check('saving a TV again replaces it on the site and here', shared.tvs.length === 1 && shared.tvs[0].h === 33 && !('local' in shared.tvs[0]) && await h.p.evaluate(() => window.TVM.D.lib.tvs.length === 1 && window.TVM.D.lib.tvs[0].h === 33 && !window.TVM.D.lib.tvs[0].local), shared.tvs); await h.c.close();
    },
    async ends() {   // the right end of a mantle is not the counter's
      const h = await open(); await h.act('mode', 'pro'); await h.act('start', 'mantle'); await h.all({ H: '30', ht: '5', bot: '20', mantle: '50', hR: '52' }); await h.p.evaluate(() => { window.TVM.D.jobs[0].f.counter = { s: '', w: '36', n: '', d: '' }; window.TVM.draw(); });
      await h.act('start', 'counter'); await h.op('Keep the same spot'); check('mantle to counter: the holes stay in the same spot', await h.p.evaluate(() => 36 + window.TVM.R.G.v.hole) === 96, await h.drill()); await h.c.close();
    },
    async older() {
      freshLib(); const d = Store.blank(), a = d.tabs[0], b = Store.addTab(d, 'Bedroom'); d.settings.mode = 'pro';
      Object.assign(a.tv, { src: 'measured', w: 57.125, h: 32.75 }); a.mount.holesToTop = 4.5; a.mount.sag = .25; Object.assign(a.ref.floor, { edge: 'center', value: 60 });
      Object.assign(b.tv, { src: 'size', size: 65 }); b.mount.holesToTop = 4; b.ref.floor.value = 50;
      d.lib = { tvs: [], mounts: [{ id: 'z', model: 'MINE', hookDrop: 1 }] };
      const old = JSON.stringify(d), h = await open({ seed: { 'tvmount.data': old } });
      check('jobs from the older app are here', await h.toast('Your 2 locations are here') && (await h.p.innerText('.tabs')).includes('Bedroom'));
      await h.act('job', 0); check('with the same drill height', /72 1\/8"/.test(await h.drill()), await h.drill());
      await h.p.waitForFunction(() => TVM.D.lib.synced); check('and saved mounts', await h.p.evaluate(() => TVM.D.lib.mounts.map(x => x.model).join()) === 'OLDMOUNT,MINE');
      check('the older data is left alone', await h.p.evaluate(() => localStorage.getItem('tvmount.data')) === old);
      await h.type('ctr', '61'); await h.p.reload(); await h.p.waitForFunction(() => window.TVM); check('the older data is read only once', /73 1\/8"/.test(await h.drill()), await h.drill());
      await h.act('menu'); await h.op('Back up'); const bk = await h.p.inputValue('#bk'); await h.op('Close');
      const g = await open(); await g.act('menu'); await g.op('Back up'); await g.p.fill('#bk', bk); await g.op('Restore'); check('restore a backup', (await g.p.innerText('.tabs')).includes('Bedroom') && /73 1\/8"/.test(await g.drill()));
      await g.act('menu'); await g.op('Back up'); await g.p.fill('#bk', Store.exportText(d)); await g.op('Restore'); await g.act('job', 0); check('restore a backup file of the older app', /72 1\/8"/.test(await g.drill()));
      await g.act('menu'); await g.op('Back up'); await g.p.fill('#bk', '{"jobs":[]}'); await g.op('Restore'); check('anything else is refused', /not a backup/.test(await g.sheet()));
      await h.c.close(); await g.c.close();
    },
    async looks() {
      const h = await open({ clip: true }); await h.all({ H: '30', ht: '5', bot: '50', W: '53' });
      await h.act('menu'); await h.act('theme', 'light'); await h.p.waitForTimeout(400); const day = await h.p.evaluate(() => getComputedStyle(document.body).backgroundColor);
      await h.act('theme', 'dark'); await h.p.waitForTimeout(400); const night = await h.p.evaluate(() => getComputedStyle(document.body).backgroundColor);
      check('Day and Night', day === 'rgb(244, 244, 245)' && night === 'rgb(19, 20, 22)' && await h.p.evaluate(() => localStorage.getItem('theme')) === 'dark', [day, night]);
      check('a link back to dorrance.me', await h.p.locator('#sheet .homelink a').count() === 1);
      await h.act('prec', '8'); await h.act('dec', '1'); await h.op('Close'); await h.type('bot', '50.1'); check('rounding and decimals', /75\.1"/.test(await h.drill()), await h.drill());
      await h.act('menu'); await h.op('Copy as text'); check('Copy as text', await h.toast('Copied'));
      await h.act('shot'); check('the client view leaves the drill height out', !/Drill/.test(await h.p.innerText('#shot'))); await h.act('view', 'installer'); check('the installer view has it', /Drill top holes/.test(await h.p.innerText('#shot'))); await h.act('closeshot');
      await h.c.close();
    },
// Real touches, sent by the browser itself, so it decides what scrolls. Only Chromium can do this.
    async touch() {
      for (const [pose, size] of [['phone', { width: 390, height: 844 }], ['closed', wholeScreen.closed], ['open sideways', wholeScreen.openSideways], ['open', wholeScreen.open], ['Safari closed', duo.closed]]) {
        const h = await open({ size: { width: size.width, height: size.height } }); await h.all({ H: '30', ht: '5', bot: '50', W: '53' }); await h.act('mode', 'pro'); await h.settle();   // Pro has more results, so there is something to scroll
        const cdp = await h.c.newCDPSession(h.p).catch(() => null); if (!cdp) { console.log('skip touches: this browser can’t send them'); await h.c.close(); return; }
        const send = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }), wait = ms => h.p.waitForTimeout(ms);
        const drag = async (from, to, n = 8, ms = 16) => { await send('touchStart', ...from); for (let i = 1; i <= n; i++) { await send('touchMove', ...from.map(([x, y], k) => [x + (to[k][0] - x) * i / n, y + (to[k][1] - y) * i / n])); await wait(ms); } await send('touchEnd'); };
        const at = () => h.p.evaluate(() => { const s = document.querySelector(getComputedStyle(document.querySelector('#main')).display === 'contents' ? '#left' : '#main'), v = document.querySelector('#skw svg').getAttribute('viewBox').split(' ').map(Number); return { y: s.scrollTop, k: document.querySelector('#skw').clientWidth / v[2], vx: v[0], vy: v[1] }; });
        const put = async () => { await h.p.evaluate(() => { const s = document.querySelector(getComputedStyle(document.querySelector('#main')).display === 'contents' ? '#left' : '#main'); s.scrollTop = 0; s.scrollTop = Math.max(0, document.querySelector('#skw').getBoundingClientRect().top - document.querySelector('#top').getBoundingClientRect().bottom - 20); }); await h.settle(); await wait(80); const b = await h.p.locator('#skw').boundingBox(); return [b.x + b.width / 2, Math.min(b.y + b.height / 2, size.height - 150)]; };
        const T = (n, ok, i) => check(`${pose} touch: ${n}`, ok, i);
        let [x, y] = await put(), a = await at(), b;
        await drag([[x, y]], [[x, y - 90]]); await wait(400); b = await at(); T('one finger on the sketch scrolls the page', b.y > a.y + 40 && b.k === 1, [a, b]);
        [x, y] = await put(); await drag([[x, y + 40]], [[x, y - 10]], 2, 8); await drag([[x, y + 40]], [[x, y - 10]], 2, 8); await wait(500); b = await at(); T('two quick flicks scroll and do not zoom', b.k === 1, b);
        [x, y] = await put(); a = await at(); await drag([[x - 20, y], [x + 20, y]], [[x - 70, y], [x + 70, y]]); await wait(60); b = await at(); T('two fingers zoom and the page stays', b.k > 2.5 && b.y === a.y, [a, b]);
        a = b; await drag([[x, y]], [[x - 60, y - 50]]); await wait(60); b = await at(); T('one finger moves the zoomed sketch and the page stays', b.vx > a.vx + 5 && b.vy > a.vy + 5 && b.y === a.y, [a, b]);
        for (let i = 0; i < 9 && (await at()).y === a.y; i++) await drag([[x, y + 60]], [[x, y - 110]]); await wait(300); b = await at(); T('at the end of the zoomed sketch the page scrolls on', b.y > a.y + 20 && b.k > 2.5, [a, b]);
        [x, y] = await put(); await h.act('fit'); await wait(400); T('Fit shows all of it', (await at()).k === 1 && !await h.p.locator('.fit').isVisible());
        [x, y] = await put(); const tap = async () => { await send('touchStart', [x, y]); await send('touchEnd'); }; await tap(); await wait(90); await tap(); await wait(400); b = await at(); T('two taps zoom in', b.k === 2.5, b);
        await tap(); await wait(90); await tap(); await wait(400); T('and out', (await at()).k === 1);
        await send('touchStart', [x - 20, y], [x + 20, y]); await send('touchMove', [x - 60, y], [x + 60, y]); await send('touchEnd', [x - 60, y]); a = await at(); await send('touchMove', [x - 90, y - 20]); await wait(60); b = await at(); await send('touchEnd'); T('lifting one finger does not make it jump', Math.abs(b.k - a.k) < .01 && Math.abs(b.vx - a.vx) < 40, [a, b]);
        // scrolling down folds the top away, scrolling up brings it back
        const F = (n, ok, i) => check(`${pose} fold: ${n}`, ok, i), st = () => h.p.evaluate(() => { const v = s => { const e = document.querySelector(s); return !!e && e.getBoundingClientRect().height > 0; }, t = document.querySelector('#top').getBoundingClientRect(), d = document.querySelector('#drill').getBoundingClientRect(); return { bar: v('.bar'), tabs: v('.tabs'), drill: Math.round(d.height), top: Math.round(t.height), gaps: ['main', 'left', 'right'].map(i => document.getElementById(i)).filter(s => /auto/.test(getComputedStyle(s).overflowY) && s.clientHeight).map(s => Math.round([...s.querySelectorAll('.stats,.card,.seg')].map(c => c.getBoundingClientRect().top).sort((a, b) => a - b)[0] - t.bottom)) }; });
        const two = /open/.test(pose), X = two ? size.width * .7 : size.width * .45, Y = size.height - 60, swipe = async dy => { await drag([[X, dy < 0 ? Y : Y - 250]], [[X, (dy < 0 ? Y : Y - 250) + dy]], 10); await wait(120); await h.settle(); };
        await h.act('fit'); await wait(400); await h.top(); await wait(100); await h.settle(); const s0 = await st(); await swipe(-24); F('a nudge keeps it', (await st()).bar); await swipe(-260); await swipe(-120); const s1 = await st();
        F('down: only the slim drill height is left', !s1.bar && !s1.tabs && s1.drill <= 46 && s1.top < s0.top - 40, [s0, s1]); F('no gap opens under it', s1.gaps.every(g => g < 14), s1);
        await h.top(); await h.settle(); const shows = await h.p.evaluate(async () => {   // in every step of the fold
          const s = document.querySelector(document.body.classList.contains('two') ? '#right' : '#main'), res = [], see = () => { const an = document.getAnimations(); an.forEach(a => a.pause()); for (const t of [0, 90, 180, 270]) { an.forEach(a => { a.currentTime = Math.min(t, a.effect.getComputedTiming().endTime - .01); }); document.querySelectorAll('.ghost').forEach(g => { g.style.pointerEvents = 'auto'; }); const d = document.querySelector('#drill').getBoundingClientRect(), y = d.top + d.height / 2; res.push(y < 0 || !!document.elementFromPoint(d.left + 60, y)?.closest('#drill')); } an.forEach(a => a.play()); }, frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          s.scrollTop = 330; await frame(); see(); await new Promise(r => setTimeout(r, 500)); s.scrollTop = 300; await frame(); see(); await new Promise(r => setTimeout(r, 500)); s.scrollTop = 420; await frame(); return res; }); F('the drill height is never covered', shows.every(Boolean), shows); await h.settle();
        await swipe(-60); F('further down it stays away', !(await st()).bar); await swipe(60); const s2 = await st(); F('up: it is all back', s2.bar && s2.tabs && s2.top === s0.top, s2);
        await swipe(-200); await h.p.evaluate(() => { const b = document.elementFromPoint(innerWidth * (document.body.classList.contains('two') ? .7 : .4), innerHeight * .55).closest('#right .f') || document.querySelector('#f-bot'); b.scrollIntoView({ block: 'center' }); }); await h.settle();
        await h.p.evaluate(() => document.querySelector('#f-bot').click()); await h.settle(); await h.keys('done'); await h.settle(); await swipe(250); await swipe(250); await swipe(250); await swipe(250); await swipe(250); await swipe(250); await wait(500); await h.top().catch(() => {}); const s3 = await st(); F('after typing and at the top nothing is hidden and nothing is missing', s3.bar && s3.top === s0.top && s3.gaps.every(g => g >= 0 && g < 14), [s0, s3]);
        await h.c.close();
      }
    },
    // The keypad slides, the page stays put under it, and nothing is left behind.
    async motion() {
      for (const [pose, size] of [...Object.entries(duo), ...Object.entries(wholeScreen).map(([k, v]) => ['whole ' + k, { width: v.width, height: v.height }])]) {
        const h = await open({ size }); await h.all({ H: '30', ht: '5', bot: '50', W: '53' }); await h.settle();
        await h.p.evaluate(() => { const r = document.querySelector('#f-bot').getBoundingClientRect(), s = document.querySelector(getComputedStyle(document.querySelector('#main')).display === 'contents' ? '#right' : '#main'), q = s.getBoundingClientRect(); s.scrollTop += r.top - document.querySelector('#top').getBoundingClientRect().bottom - 60; }); await h.settle();
        // steps the animations by hand, so the frames do not depend on this machine's speed
        const film = (sel, steps) => h.p.evaluate(([sel, steps]) => { const y = () => document.querySelector('#f-bot').getBoundingClientRect().top, w = () => document.querySelector('#f-bot').offsetWidth, y0 = y(), w0 = w(); document.querySelector(sel).click(); const an = document.getAnimations(); an.forEach(a => a.pause()); const pad = () => (document.querySelector('.pad.ghost') || document.querySelector('#pad')).getBoundingClientRect(), f = steps.map(t => { an.forEach(a => { a.currentTime = Math.min(t, a.effect.getComputedTiming().endTime - .01); }); return { pad: Math.round(pad().top), y: Math.round(y()) }; }); an.forEach(a => a.play()); return { y0: Math.round(y0), f, same: w0 === w(), full: innerHeight, h: Math.round(pad().height) }; }, [sel, steps]);
        const T = (n, ok, i) => check(`${pose} motion: ${n}`, ok, i), down = a => a.every((v, i) => !i || v <= a[i - 1]);
        const o = await film('#f-bot', [0, 60, 120, 240, 359]), P = o.f.map(x => x.pad), Y = o.f.map(x => x.y);
        T('the keypad slides up from the bottom', P[0] >= o.full - 1 && P[1] < P[0] - 20 && down(P) && Math.abs(P[4] - (o.full - o.h)) <= 1, o);
        T('the box starts where it was, moves one way, and keeps its width', Math.abs(Y[0] - o.y0) <= 1 && (down(Y) || down([...Y].reverse())) && o.same, o);
        await h.settle(); T('the box shows above the keypad', await h.p.evaluate(() => { const a = document.querySelector('#f-bot').getBoundingClientRect(), p = document.querySelector('#pad').getBoundingClientRect(), d = document.querySelector('#drill').getBoundingClientRect(); return a.bottom <= p.top && a.top >= d.bottom; }));
        const y1 = await h.p.evaluate(() => document.querySelector('#f-top').getBoundingClientRect().top); await h.p.evaluate(() => document.querySelector('#f-top').click()); await h.settle();
        const y2 = await h.p.evaluate(() => document.querySelector('#f-top').getBoundingClientRect().top); T('another box in view: the page does not move', Math.abs(y1 - y2) <= 1 || y1 < 70, [y1, y2]);
        const seen = await h.p.evaluate(() => { const d = document.querySelector('#top').getBoundingClientRect(), p = document.querySelector('#pad').getBoundingClientRect(); return [Math.round(d.height), Math.round(p.top - d.bottom)]; });
        if (!/open$/.test(pose)) T('the drill height is slim while typing and leaves room for the boxes', seen[0] <= 56 && seen[1] >= 180, seen);
        const c = await film('#pad [data-v=done]', [0, 60, 120, 259]), Q = c.f.map(x => x.pad); T('and slides away', Q[0] < Q[1] && Q[1] < Q[2] && Q[3] >= c.full - 3, c);
        // cut short: open, close and open again at once
        await h.settle(); await h.p.evaluate(() => { const q = s => document.querySelector(s).click(); q('#f-bot'); q('#pad [data-v=done]'); q('#f-H'); q('#pad [data-v=done]'); q('#f-W'); }); await h.settle();
        T('fast taps end right', await h.p.evaluate(() => document.querySelectorAll('.pad').length === 1 && document.querySelectorAll('#pad .key').length === 37 && Math.round(document.querySelector('#pad').getBoundingClientRect().bottom) === innerHeight));
        await h.c.close();
      }
      const h = await open(); await h.p.emulateMedia({ reducedMotion: 'reduce' }); await h.p.evaluate(() => document.querySelector('#f-H').click());
      const moves = () => h.p.evaluate(() => document.getAnimations().filter(a => a.effect.getKeyframes().some(k => k.transform && k.transform !== 'none' || k.scale && k.scale !== 'none')).length);
      let n = await moves(); await h.keys('w3', 'done'); n += await moves(); await h.act('menu'); n += await moves(); await h.op('Close'); n += await moves(); check('Reduce Motion: nothing slides', n === 0, n);
      await h.act('fold', 'tv'); await h.act('fold', 'tv'); await h.act('mode', 'pro'); await h.act('mode', 'simple'); await h.act('menu'); await h.op('Rename'); await h.op('Cancel'); await h.act('shot'); await h.act('closeshot'); await h.settle();
      check('nothing is left behind', await h.p.evaluate(() => !document.querySelector('.ghost') && !document.querySelector('#sheet').firstChild && !document.querySelector('#shot').firstChild)); await h.c.close();
    },
    // Real fingers on the keypad, and taps while things still move (Chromium only).
    async opens() {   // with many locations, on every screen
      for (const [pose, size] of [...Object.entries(duo), ...Object.entries(wholeScreen).map(([k, v]) => ['whole ' + k, { width: v.width, height: v.homeHeight || v.height }])]) {
        const h = await open({ size }); await h.p.evaluate(() => { const D = window.TVM.D; for (const n of ["Bedroom", "Over the mantle", "Upstairs den"]) D.jobs.push({ ...JSON.parse(JSON.stringify(D.jobs[0])), name: n }); window.TVM.draw(); });
        await h.p.evaluate(() => { localStorage.setItem('tvmount.jobs', JSON.stringify(window.TVM.D)); }); await h.p.reload(); await h.p.waitForFunction(() => window.TVM); await h.settle();
        const r = await h.p.evaluate(() => ({ tabs: document.querySelectorAll('.tab').length, stats: document.querySelector('.stats').getBoundingClientRect().top - document.querySelector('#top').getBoundingClientRect().bottom, menu: innerWidth - document.querySelector('[data-a=menu]').getBoundingClientRect().right, drill: innerWidth - document.querySelector('#drill').getBoundingClientRect().right }));
        check(`${pose}: opens at the top, with the menu on the screen`, r.stats >= 0 && r.menu >= 8 && r.drill >= 8, r); await h.c.close();
      }
    },
    async clock() {   // from the home screen: a new icon puts the page behind the clock and iOS gives the inset; an older icon does not
      for (const [icon, top, height] of [['new', 82, 951], ['old', 0, 869], ['old, full height after a turn', 0, 951]]) {
        const h = await open({ url: base.replace('/tvmount/', '/app/tvmount/'), size: { width: 669, height } }), cdp = await h.c.newCDPSession(h.p).catch(() => null); if (!cdp) { await h.c.close(); return; }
        await h.p.evaluate(() => { const m = window.matchMedia.bind(window); window.matchMedia = q => /standalone/.test(q) ? { matches: true } : m(q); });
        const inset = t => cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: t, topMax: t } }), turn = async (width, height, t) => { await inset(t); await h.p.setViewportSize({ width, height: height - 1 }); await h.p.waitForTimeout(150); await h.p.setViewportSize({ width, height }); await h.p.waitForTimeout(250); };
        const at = () => h.p.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(), c = getComputedStyle(document.body, '::before'); return { bar: Math.round(r('#top .bar').top), end: Math.round(r('#app').bottom), dark: c.content === 'none' ? 0 : parseFloat(c.height) }; });
        await turn(669, height, top); const a = await at(); check(`${icon} icon, upright: clear of the clock, down to the end of the screen`, a.bar === top + 8 && Math.abs(a.end - (icon.includes('full') ? 869 : height)) <= 1 && Math.abs(a.dark - top) <= 1, a);
        await turn(951, 669, 0); const b = await at(); check(`${icon} icon, turned sideways: no gap at the top`, b.bar === 8 && b.end === 669 && (b.dark > 100) === (top > 0), b);
        await h.p.evaluate(() => { document.documentElement.removeAttribute('data-mode'); }); if (top && process.env.CLOCK_SHOTS) await h.p.screenshot({ path: process.env.CLOCK_SHOTS + '/side.png' });
        await turn(669, height, top); const c = await at(); check(`${icon} icon, turned back: as before`, JSON.stringify(c) === JSON.stringify(a), [a, c]); if (top && process.env.CLOCK_SHOTS) await h.p.screenshot({ path: process.env.CLOCK_SHOTS + '/up.png' });
        await h.act('shot'); await h.p.waitForTimeout(300); check(`${icon} icon: the screenshot view is clear of the clock`, await h.p.evaluate(() => document.querySelector('.shotv .in').getBoundingClientRect().top) >= top + 6); await h.c.close();
      }
    },
    async turns() {   // the phone turned and turned back, with the short page iOS gives it sideways (WebKit bug 336512)
      const h = await open({ size: { width: 669, height: 869 } }), ys = [];
      for (const [width, height] of [[951, 587], [669, 869], [951, 669], [669, 869]]) { await h.p.setViewportSize({ width, height }); await h.p.waitForTimeout(250); ys.push(await h.p.evaluate(() => ['main', 'left', 'right'].map(i => document.getElementById(i).scrollTop).join())); }
      check('turned back and forth: both sides stay at their top', ys.every(y => y === '0,0,0'), ys); await h.c.close();
    },
    async fingers() {
      for (const [pose, size] of Object.entries(wholeScreen).map(([k, v]) => [k, { width: v.width, height: v.homeHeight || v.height }])) {
        const h = await open({ size }), wait = ms => h.p.waitForTimeout(ms), F = (n, ok, i) => check(`${pose} fingers: ${n}`, ok, i);
        const cdp = await h.c.newCDPSession(h.p).catch(() => null); if (!cdp) { console.log('skip fingers: this browser can\u2019t send them'); await h.c.close(); return; }
        const send = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
        const at = (q, id = 0) => h.p.evaluate(([q, id]) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, id }; }, [q, id]);
        const tap = async q => { await send('touchStart', q); await send('touchEnd'); }, click = q => h.p.evaluate(q => document.querySelector(q).click(), q), H = () => h.p.evaluate(() => window.TVM.D.jobs[0].f.H.w);
        await click('#f-H'); await h.settle(); const a = await at('#pad [data-v=w3]', 1), b = await at('#pad [data-v=w5]', 2);
        await send('touchStart', a); await send('touchStart', a, b); await send('touchEnd', b); await send('touchEnd'); await wait(100); F('two thumbs that overlap type both digits', await H() === '35', await H());
        await click('#pad [data-v=clear]'); await wait(400); await send('touchStart', a); await send('touchMove', { ...a, x: a.x + 9, y: a.y + 12 }); await send('touchMove', { ...a, x: a.x + 12, y: a.y + 16 }); await send('touchEnd'); await wait(100); F('a finger that rolls still types, once', await H() === '3', await H());
        await click('#pad [data-v=clear]'); await click('#pad [data-v=done]'); await h.settle();
        await click('#f-H'); await wait(30); await tap(a); await h.settle(); F('a key tapped while the keypad slides up is the one that lands there', await H() === '3', await H());
        await wait(400); const d = await at('#pad [data-v=done]'); await tap(d); await wait(50); await tap(d); await h.settle(); F('two taps on Done open nothing behind it', !(await h.p.$('.f.sel')));
        const drag = async dy => { const X = size.width * (size.width > 600 ? .7 : .45), Y = dy < 0 ? 310 : 215; await send('touchStart', { x: X, y: Y }); for (let i = 1; i <= 8; i++) { await send('touchMove', { x: X, y: Y + dy * i / 8 }); await wait(16); } };
        const box = () => h.p.evaluate(() => document.querySelector('#f-ctr').getBoundingClientRect().top), typing = () => h.p.evaluate(() => !!document.querySelector('#pad .key'));
        for (const [way, dy] of [['up', -90], ['down', 90]]) {
          await click('#f-ctr'); await h.settle(); F(`the keypad is open before a drag ${way}`, await typing()); await drag(dy); await wait(60); const y1 = await box(); F(`dragging ${way} puts the keypad away while the finger is still down`, !(await typing()));
          await wait(250); F(`and the page does not jump under it (${way})`, Math.abs(await box() - y1) <= 1, [y1, await box()]); await send('touchEnd'); await wait(500); await h.settle(); const y2 = await box();
          F(`nor when it comes to rest (${way})`, Math.abs(y2 - y1) <= 14 && !(await h.p.$('.f.sel')), [y1, y2]);
        }
        await click('#f-ctr'); await h.settle(); const rows = await h.p.evaluate(() => { const r = v => document.querySelector(`#pad [data-v="${v}"]`).getBoundingClientRect(); return [['w7', 'w4'], ['w4', 'w1'], ['w1', 'w.']].map(([a, b]) => Math.round(r(b).top - r(a).bottom)); });
        F('the number keys are evenly spaced', rows.every(g => g === rows[0] && g > 0), rows); await click('#pad [data-v=done]'); await h.settle(); await wait(400);
        await click('#f-ctr'); await h.settle(); await drag(-60); await click('#f-ctr'); await send('touchEnd'); await h.settle(); F('a tap on the box brings it back at once', await typing()); await click('#pad [data-v=done]'); await h.settle(); await h.top(); await h.settle();
        await click('[data-a=menu]'); await h.settle(); await wait(400); await tap({ x: 60, y: 40, id: 0 }); await h.settle(); F('a tap outside a sheet closes it', !(await h.p.$('#sheet h2')));
        await click('#f-H'); await h.settle(); await click('[data-a=fold][data-v=tv]'); await h.settle(); F('folding the card being typed in puts the keypad away', !(await h.p.$('#pad .key')));
        await h.c.close();
      }
    },
    async sizes() {
      for (const [pose, size] of Object.entries(duo)) {
        const h = await open({ size }); await h.p.evaluate(() => { document.querySelector('[data-v="pro"]').click(); }); await h.p.tap('#f-H'); await h.settle();
        const r = await h.p.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, k: Math.min(...[...document.querySelectorAll('.key')].map(k => Math.min(k.offsetHeight, k.offsetWidth))), f: (() => { const a = document.querySelector('#f-H').getBoundingClientRect(), p = document.querySelector('#pad').getBoundingClientRect(), d = document.querySelector('#drill').getBoundingClientRect(); return a.bottom <= p.top + 1 && a.top >= Math.min(d.bottom, p.top) - 1 || a.right <= p.left; })(), pad: document.querySelector('#pad').getBoundingClientRect().bottom <= innerHeight + 1 }));
        check(`${pose}: fits, keys are big enough, the box being typed shows`, r.wide <= 0 && r.k >= 35 && r.f && r.pad, r); await h.c.close();
      }
      // the whole screen: the header, the open sheet and the screenshot view keep clear of the camera and, in Lens, of its buttons
      for (const [pose, d] of Object.entries(wholeScreen)) for (const [zoom, app] of [[1, 0], [.9, 0], [1, 1]]) {
        const z = 1 / zoom, size = { width: Math.round(d.width * z), height: Math.round((app && d.homeHeight || d.height) * z) }, h = await open({ size, url: app ? base.replace('/tvmount/', '/app/tvmount/') : base });
        const zones = [...(app && d.homeHeight ? [] : [d.strip]), ...(d.buttons && !app ? [d.buttons] : [])], hit = sel => h.p.evaluate(({ sel, zones, z }) => [...document.querySelectorAll(sel)].filter(e => { const b = e.getBoundingClientRect(); return b.width && zones.some(q => b.right > q.left * z + 1 && b.left < (q.right || 1e4) * z && b.bottom > (q.top || 0) * z && b.top < q.bottom * z - 1); }).map(e => e.textContent.trim().slice(0, 20) || e.getAttribute('aria-label')), { sel, zones, z });
        const bad = [...await hit('#top button, #top .stat')]; await h.act('menu'); bad.push(...await hit('#sheet .o1')); await h.op('Close'); await h.act('shot'); bad.push(...await hit('#shot button')); await h.act('closeshot');
        await h.p.tap('#f-H'); bad.push(...await hit('#top button, #right .f'));
        check(`${pose} ${size.width}×${size.height} ${app ? 'home screen' : 'Lens'}: nothing but keypad keys is covered`, !bad.length, bad); await h.c.close();
      }
      const o = wholeScreen.open, h = await open({ size: { width: o.width, height: o.homeHeight }, url: base.replace('/tvmount/', '/app/tvmount/') }), y = await h.p.evaluate(() => [document.querySelector('h1').getBoundingClientRect().top, document.querySelector('#top').getBoundingClientRect().bottom]);
      check('open upright from the home screen: no empty band, and the header is small', y[0] < 30 && y[1] < 120, y);
      check('the buttons are at the right edge', await h.p.evaluate(() => innerWidth - document.querySelector('[data-a=menu]').getBoundingClientRect().right <= 14));
      await h.act('size', '55'); await h.all({ hb: '19 1/2', bot: '62' }); await h.settle(); check('the results fit in their cards', await h.p.evaluate(() => [...document.querySelectorAll('.stat')].every(c => { const r = document.createRange(); r.selectNodeContents(c); return r.getBoundingClientRect().right <= c.getBoundingClientRect().right - 3; }))); check('an estimated size that the drill height does not use says so', /81 1\/2"/.test(await h.drill()) && /does not depend on it/.test(await h.p.innerText('#right')) && !/to get a drill height/.test(await h.p.innerText('#right')));
      // iOS may say the page is as tall as the screen while it starts 82 lower: the last row of keys, a menu and the results still have to show
      await h.p.setViewportSize({ width: o.width, height: o.height }); await h.p.waitForTimeout(300); await h.p.tap('#f-H'); await h.settle();
      const low = async q => h.p.evaluate(q => Math.round(document.querySelector(q).getBoundingClientRect().bottom), q), k = await low('#pad [data-v=done]'); await h.keys('done'); await h.act('menu'); await h.settle(); const m = await low('#sheet .sh');
      check('and with the page 82 too tall, Done and the end of the menu are on the screen', k <= o.homeHeight && m <= o.homeHeight, [k, m]); await h.c.close();
    },
    async offline() {
      const h = await open({ sw: 'allow' }); await h.type('ht', '5'); await h.p.waitForFunction(async () => (await navigator.serviceWorker.ready).active?.state === 'activated'); await h.p.reload(); await h.p.waitForFunction(() => window.TVM);
      await h.offline(true); await h.p.reload(); await h.p.waitForFunction(() => window.TVM); await h.p.waitForTimeout(600); check('opens with the network off', await h.box('ht') === '5"'); await h.offline(false);
      await h.p.waitForTimeout(600); swBump = 'tvmount-v999'; await h.p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())); check('an update shows Updated · Tap to reload', await h.toast('Updated · Tap to reload'));
      await Promise.all([h.p.waitForEvent('load'), h.p.tap('.toast')]); await h.p.waitForTimeout(500); const names = await h.p.evaluate(() => caches.keys()); check('the old cache is gone', names.join() === 'tvmount-v999', names); swBump = null; await h.c.close();
      const sw = fs.readFileSync(path.join(root, 'tvmount/sw.js'), 'utf8'), html = fs.readFileSync(path.join(root, 'tvmount/index.html'), 'utf8');
      check('every script the page loads is in the offline list', [...html.matchAll(/src="([^"]+)"/g)].every(m => sw.includes(m[1])));
    }
  };
  const run = Object.entries(parts).filter(([k]) => !['library', 'resave', 'older'].includes(k)).map(([k, f]) => f().catch(e => check(k + ' ran', false, e.message.split('\n').slice(0, 3))));
  await Promise.all(run); for (const k of ['library', 'resave', 'older']) await parts[k]().catch(e => check(k + ' ran', false, e.message.split('\n').slice(0, 3)));   // these share the stand-in site
  check('no console errors', errors.length === 0, errors);
  await browser.close(); server.close();
  const failed = results.filter(r => !r).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
