const CACHE = 'crease-1-v1';
const FILES = [
  './',
  './index.html',
  './a/',
  './a/index.html',
  './a/main.js',
  './b/',
  './b/index.html',
  './b/main.js',
  './c/',
  './c/index.html',
  './c/main.js',
  './x/',
  './x/index.html',
  './x/main.js',
  './shared/kit.js',
  './shared/crease.js',
  './shared/ui.css',
  './LICENSES.txt',
];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith('crease-1-') && k !== CACHE).map((k) => caches.delete(k))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  if (new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    return fetch(event.request);
  })());
});
