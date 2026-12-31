// Sand works with no network. Files are served only from the cache: increase CACHE with any change in sand/, and the ?v= numbers in index.html with it, and VERSION in app.js.
// While an update is published the files can be of two versions. Then the install stops and is tried again at the next visit.
const CACHE = 'sand-v7';
const FILES = ['./', './index.html', './sim.js', './engine/matter.min.js', './engine/softBody.js', './engine/zombies.js', './engine/util.js', './engine/elements.js', './engine/particles.js',  './scenes.js', './app.js', './manifest.json', './icon-180.png', './icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))).then(() => Promise.all([c.match('./app.js'), c.match('./index.html')])).then(l => Promise.all(l.map(r => r.text()))).then(([app, page]) => { const v = CACHE.slice(6); if (!app.includes(`VERSION = ${v};`) || !page.includes(`?v=${v}"`)) return caches.delete(CACHE).then(() => { throw new Error('the update is not all there yet'); }); })).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('sand-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
