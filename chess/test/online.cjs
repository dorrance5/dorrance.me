// Two phones play an online game through the real Worker, run on this computer by wrangler (nothing is deployed).
//   NODE_PATH=<folder with playwright> node chess/test/online.cjs [folder for screenshots]
const { webkit } = require('playwright'), http = require('node:http'), net = require('node:net'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const { duo } = require('../../test/devices.cjs');
const root = path.join(__dirname, '..', '..'), out = process.argv[2], API = 8791, TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
let failed = 0, done = 0, down = false; const pipes = new Set();
const check = (n, ok, info) => { done++; if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${ok || info === undefined ? '' : ': ' + JSON.stringify(info)}`); };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.startsWith('/api/')) { if (down) return q.socket.destroy(); const x = http.request({ port: API, host: '127.0.0.1', path: q.url, method: q.method, headers: q.headers }, a => { r.writeHead(a.statusCode, a.headers); a.pipe(r); }); x.on('error', () => { r.writeHead(502); r.end(); }); return q.pipe(x); }
  if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
server.on('upgrade', (q, s, head) => { if (down) return s.destroy(); const u = net.connect(API, '127.0.0.1', () => { u.write(`${q.method} ${q.url} HTTP/1.1\r\n` + Object.entries(q.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n'); u.write(head); s.pipe(u).pipe(s); }); pipes.add(s); const end = () => { pipes.delete(s); s.destroy(); u.destroy(); }; for (const x of [s, u]) { x.on('error', end); x.on('close', end); } });
const cut = v => { down = v; if (v) for (const s of pipes) s.destroy(); };
(async () => {
  if (out) fs.mkdirSync(out, { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-')), env = { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' }; delete env.CLOUDFLARE_API_TOKEN;
  const w = spawn('npx', ['--yes', 'wrangler', 'dev', '--local', '--port', API, '--ip', '127.0.0.1', '--persist-to', dir], { cwd: path.join(root, 'worker'), env, detached: true }); let log = ''; w.stdout.on('data', d => log += d); w.stderr.on('data', d => log += d);
  const stop = () => { try { process.kill(-w.pid); } catch {} fs.rmSync(dir, { recursive: true, force: true }); };
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`, browser = await webkit.launch(), errors = [];
  try {
    for (let i = 0; ; i++) { try { if ((await fetch(base + '/api/chess')).status === 405) break; } catch {} if (i > 90) throw new Error('wrangler did not start: ' + log.slice(-600)); await new Promise(r => setTimeout(r, 500)); }
    const phone = async (size = duo.closed) => { const c = await browser.newContext({ viewport: size, isMobile: true, hasTouch: true, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); return p; };
    const tap = async (p, ...l) => { for (const s of l) await p.tap(`[data-sq=${s}]`); }, n = (p, k) => p.waitForFunction(k => G.moves.length === k, k, { timeout: 8000 }), says = (p, t) => p.waitForFunction(t => document.querySelector('#say').innerText.includes(t), t, { timeout: 12000 }).then(() => true, async () => (console.log('  it said:', await p.innerText('#say')), false));
    const shot = async (p, x) => out && (await p.waitForTimeout(350), p.screenshot({ path: path.join(out, x + '.png') })), ok = (n, p) => p.then(() => check(n, true), e => check(n, false, e.message.slice(0, 200)));
    const a = await phone(), b = await phone(duo.openSideways);
    await a.goto(base + '/chess/'); await a.tap('[data-do=new]'); await a.tap('[data-v=net]'); await shot(a, 'online-new'); await a.tap('[data-a=start]'); await a.waitForSelector('[data-invite]'); await shot(a, 'invite');
    await a.tap('[data-a=copy]'); const link = await a.evaluate(() => navigator.clipboard.readText()); check('the link has a code', /\/chess\/\?g=[a-km-z2-9]{8}$/.test(link), link);
    check('the maker waits', await says(a, 'Your move')); await tap(a, 'e2', 'e4'); check('and may move before anyone joins', await says(a, 'Waiting for someone'));
    await b.goto(link); await b.waitForSelector('[data-a=join]:not([disabled])'); await shot(b, 'join'); check('opening the link asks first, and names the color', /You play Black/.test(await b.innerText('dialog'))); check('the seat is not taken by looking', await a.evaluate(() => !G.net.full)); check('the code leaves the address', !(await b.url()).includes('g='));
    await b.tap('[data-a=join]'); await n(b, 1); check('the guest sees the first move, from the black side', await b.evaluate(() => flipped() && G.side === 1)); await a.waitForFunction(() => G.net.full && G.net.here); check('the maker sees the guest arrive', /here/.test(await a.innerText('#far')));
    const t0 = Date.now(); await tap(b, 'e7', 'e5'); await n(a, 2); console.log(`  a move took ${Date.now() - t0} ms with both taps`); check('a move arrives', true);
    await tap(b, 'd7'); check('you cannot move on the other’s turn', !(await b.$$('.sq.go')).length); check('hints are off', await a.isDisabled('[data-do=hint]')); await shot(a, 'online-play'); await shot(b, 'online-play-wide');
    const c = await phone(); await c.goto(link); await c.waitForSelector('dialog'); await c.waitForFunction(() => /already has two/.test(document.querySelector('dialog').innerText)); check('a third person is turned away', await c.isDisabled('[data-a=join]')); await c.context().close();
    await tap(a, 'g1', 'f3'); await n(b, 3); await a.tap('[data-do=undo]'); check('undo asks', await says(b, 'wants to take back')); await shot(b, 'undo'); await b.tap('[data-do=yes]'); await n(a, 2); await n(b, 2); check('and takes back on both phones', true);
    await a.tap('[data-do=menu]'); await a.tap('[data-a=draw]'); await says(b, 'Draw?'); await b.tap('[data-do=no]'); check('a draw can be refused', await says(a, 'Your move'));
    cut(true); check('a lost connection shows', await says(b, 'Connecting')); await tap(a, 'g1', 'f3'); await a.waitForTimeout(300); cut(false); await ok('a move made while disconnected arrives after', n(b, 3)); check('and both are connected again', await says(a, 'Waiting for your opponent'));
    await b.reload(); await b.waitForFunction(() => link?.up); await tap(b, 'b8', 'c6'); await ok('a reload keeps the seat', n(a, 4));
    await b.goto('about:blank'); await a.waitForFunction(() => /away/.test(document.querySelector('#far').innerText)); check('leaving shows as away', true); await b.goto(link); await b.waitForFunction(() => link?.up && G.moves.length === 4); check('the link goes straight back to the game', !(await b.$('dialog')));
    await a.tap('[data-do=new]'); await a.tap('[data-v=two]'); await a.tap('[data-a=start]'); await a.tap('[data-do=menu]'); await a.tap('[data-a=past]'); await a.tap('dialog [data-a=open]'); await a.waitForFunction(() => link?.up); check('another game in between does not lose it', await a.evaluate(() => G.moves.length) === 4);
    await tap(a, 'f1', 'c4'); await n(b, 5); await tap(b, 'c6', 'd4'); await n(a, 6); await tap(a, 'f3', 'e5'); await n(b, 7); await b.tap('[data-do=menu]'); await b.tap('[data-a=resign]'); await b.tap('[data-a=yes]'); check('resigning tells the other', await says(a, 'Your opponent resigned'));
    await a.tap('[data-do=rematch]'); check('a rematch asks', await says(b, 'Rematch?')); await shot(b, 'rematch'); await b.tap('[data-do=yes]'); await n(a, 0); check('and swaps the colors', await a.evaluate(() => G.side) === 1 && await b.evaluate(() => G.side) === 0);
    check('the finished game is in Past games', await a.evaluate(() => store.get('games', []).filter(g => g.over && g.net).length) === 1);
    let k = 0; for (const [p, q, f, t] of [[b, a, 'f2', 'f3'], [a, b, 'e7', 'e5'], [b, a, 'g2', 'g4'], [a, b, 'd8', 'h4']]) { await tap(p, f, t); await n(q, ++k); } check('checkmate shows on both', await says(a, 'You win') && await says(b, 'Your opponent wins'));
    await b.tap('[data-do=review]'); await b.waitForFunction(() => reviewing && progress === null, null, { timeout: 20000 }); check('the review works on an online game', /Accuracy/.test(await b.innerText('#far')));
    const d = await phone(); await d.goto(base + '/chess/?g=abcdefgh'); await d.waitForFunction(() => /is gone/.test(document.querySelector('dialog').innerText)); check('a deleted game says so', true); await d.tap('dialog [data-x]'); await d.tap('[data-do=new]'); await d.tap('[data-v=net]'); await d.tap('[data-a=join]'); await d.fill('#code', 'nope'); await d.tap('dialog .big'); check('a wrong link is refused', /isn’t a link/.test(await d.innerText('.err'))); await d.fill('#code', link); await d.tap('dialog .big'); await d.waitForFunction(() => /already has two/.test(document.querySelector('dialog').innerText)); check('a link can be pasted', true);
    cut(true); await d.tap('dialog [data-x]'); await d.tap('[data-do=new]'); await d.tap('[data-a=start]'); await d.waitForFunction(() => /Can’t reach/.test(document.querySelector('#toast').innerText)); check('no server: it says so and keeps the game', await d.evaluate(() => G.mode === 'cpu'));
  } catch (e) { check('ran to its end', false, e.message.slice(0, 500)); }
  check('no errors on the pages', !errors.length, errors);
  await browser.close(); server.close(); stop(); console.log(`\n${done - failed}/${done} checks passed`); process.exit(failed ? 1 : 0);
})();
