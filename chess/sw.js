// Chess works with no network. Every file comes from one cache version, so files never mix. Increase CACHE with any change.
const CACHE = 'chess-v4';
const FILES = ['./', './index.html', './style.css', './rules.js', './hex.js', './engine.js', './openings.js', './pieces.js', './online.js', './app.js', './worker.js', './manifest.json', './icon-180.png', './icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('chess-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request).catch(async err => {
    if (e.request.mode === 'navigate') return (await caches.open(CACHE)).match('./index.html'); throw err; })));
});
