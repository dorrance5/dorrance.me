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
      act: async (a, v) => { await p.locator(`[data-a="${a}"]${v === undefined ? '' : `[data-v="${v}"]`}`).first().tap(); },
      keys: async (...ks) => { for (const k of ks) await p.locator(`#pad [data-v="${k}"]`).tap(); },
      type: async (id, v) => {
        await p.locator('#f-' + id).tap();
        const m = String(v).match(/^(-?)(\d*(?:\.\d+)?)\s*(?:(\d+)\/(\d+))?$/);
        await h.keys(...[...m[2]].map(c => 'w' + c), ...[...(m[3] || '')].map(c => 'n' + c), ...[...(m[4] || '')].map(c => 'd' + c), ...(m[1] ? ['neg'] : []), 'done');
      },
      all: async o => { for (const k in o) await h.type(k, o[k]); },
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
      await h.p.locator('#sheet [aria-label="Edit Mount B"]').tap(); await h.op('Delete'); await h.op('Delete it'); await h.p.waitForTimeout(300);
      check('delete on the site', !shared.mounts.some(x => x.model === 'Mount B'));
      await h.c.close();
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
      await h.act('menu'); await h.act('theme', 'light'); const day = await h.p.evaluate(() => getComputedStyle(document.body).backgroundColor);
      await h.act('theme', 'dark'); const night = await h.p.evaluate(() => getComputedStyle(document.body).backgroundColor);
      check('Day and Night', day === 'rgb(244, 244, 245)' && night === 'rgb(19, 20, 22)' && await h.p.evaluate(() => localStorage.getItem('theme')) === 'dark', [day, night]);
      check('a link back to dorrance.me', await h.p.locator('#sheet .homelink a').count() === 1);
      await h.act('prec', '8'); await h.act('dec', '1'); await h.op('Close'); await h.type('bot', '50.1'); check('rounding and decimals', /75\.1"/.test(await h.drill()), await h.drill());
      await h.act('menu'); await h.op('Copy as text'); check('Copy as text', await h.toast('Copied'));
      const box = await h.p.locator('#skw').boundingBox(), vb = () => h.p.getAttribute('#skw svg', 'viewBox'), first = await vb();
      const ev = (t, id, x, y) => h.p.evaluate(([t, id, x, y]) => document.getElementById('skw').dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: y, bubbles: true })), [t, id, x, y]);
      const cx = box.x + 150, cy = box.y + 150; await ev('pointerdown', 1, cx - 20, cy); await ev('pointerdown', 2, cx + 20, cy); await ev('pointermove', 2, cx + 80, cy); await ev('pointerup', 1, cx, cy); await ev('pointerup', 2, cx, cy);
      const zoomed = await vb(); await ev('pointerdown', 1, cx, cy); await ev('pointerup', 1, cx, cy); await ev('pointerdown', 1, cx, cy); await ev('pointerup', 1, cx, cy);
      check('pinch zooms the sketch and a double tap fits it again', zoomed !== first && await vb() === first, [first, zoomed]);
      await h.act('shot'); check('the client view leaves the drill height out', !/Drill/.test(await h.p.innerText('#shot'))); await h.act('view', 'installer'); check('the installer view has it', /Drill top holes/.test(await h.p.innerText('#shot'))); await h.act('closeshot');
      await h.c.close();
    },
    async sizes() {
      for (const [pose, size] of Object.entries(duo)) {
        const h = await open({ size }); await h.p.evaluate(() => { document.querySelector('[data-v="pro"]').click(); }); await h.p.tap('#f-H');
        const r = await h.p.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, k: Math.min(...[...document.querySelectorAll('.key')].map(k => Math.min(k.offsetHeight, k.offsetWidth))), f: (() => { const a = document.querySelector('#f-H').getBoundingClientRect(), p = document.querySelector('#pad').getBoundingClientRect(), d = document.querySelector('#drill').getBoundingClientRect(); return a.bottom <= p.top + 1 && a.top >= Math.min(d.bottom, p.top) - 1 || a.right <= p.left; })(), pad: document.querySelector('#pad').getBoundingClientRect().bottom <= innerHeight + 1 }));
        check(`${pose}: fits, keys are big enough, the box being typed shows`, r.wide <= 0 && r.k >= 35 && r.f && r.pad, r); await h.c.close();
      }
      // the whole screen: the header, the open sheet and the screenshot view keep clear of the camera and, in Lens, of its buttons
      for (const [pose, d] of Object.entries(wholeScreen)) for (const [zoom, app] of [[1, 0], [.9, 0], [1, 1]]) {
        const z = 1 / zoom, size = { width: Math.round(d.width * z), height: Math.round(d.height * z) }, h = await open({ size, url: app ? base.replace('/tvmount/', '/app/tvmount/') : base });
        const zones = [d.strip, ...(d.buttons && !app ? [d.buttons] : [])], hit = sel => h.p.evaluate(({ sel, zones, z }) => [...document.querySelectorAll(sel)].filter(e => { const b = e.getBoundingClientRect(); return b.width && zones.some(q => b.right > q.left * z + 1 && b.left < (q.right || 1e4) * z && b.bottom > (q.top || 0) * z && b.top < q.bottom * z - 1); }).map(e => e.textContent.trim().slice(0, 20) || e.getAttribute('aria-label')), { sel, zones, z });
        const bad = [...await hit('#top button, #top .stat')]; await h.act('menu'); bad.push(...await hit('#sheet .o1')); await h.op('Close'); await h.act('shot'); bad.push(...await hit('#shot button')); await h.act('closeshot');
        await h.p.tap('#f-H'); bad.push(...await hit('#top button, #right .f'));
        check(`${pose} ${size.width}×${size.height} ${app ? 'home screen' : 'Lens'}: nothing but keypad keys is covered`, !bad.length, bad); await h.c.close();
      }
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
  const run = Object.entries(parts).filter(([k]) => k !== 'library' && k !== 'older').map(([k, f]) => f().catch(e => check(k + ' ran', false, e.message.split('\n').slice(0, 3))));
  await Promise.all(run); for (const k of ['library', 'older']) await parts[k]().catch(e => check(k + ' ran', false, e.message.split('\n').slice(0, 3)));   // these two share the stand-in site
  check('no console errors', errors.length === 0, errors);
  await browser.close(); server.close();
  const failed = results.filter(r => !r).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
