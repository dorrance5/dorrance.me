// Sand works with no network. Files are served only from the cache: increase CACHE with any change in sand/, and the ?v= numbers in index.html with it.
const CACHE = 'sand-v5';
const FILES = ['./', './index.html', './sim.js', './engine/matter.min.js', './engine/softBody.js', './engine/zombies.js', './engine/util.js', './engine/elements.js', './engine/particles.js',  './app.js', './manifest.json', './icon-180.png', './icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('sand-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
