/* Офлайн-кэш: сначала сеть (чтобы обновления приходили сразу), без сети — сохранённая копия. */
const CACHE = 'tms-mobile-v4';
const FILES = ['./', './index.html', './css/mobile.css', './js/engine.js', './js/store.js', './js/mp4.js', './js/source.js',
  './js/export.js', './js/icons.js', './js/drafts.js', './js/mobile.js', './manifest.webmanifest', './icon-180.png', './icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
