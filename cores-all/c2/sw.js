/* CORE offline cache. Scope is this folder only. */
const CACHE = 'cores-all-c2-v1';
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-180.png',
  './icon-192.png',
  './LICENSES.txt',
  './a/',
  './a/index.html',
  './a/main.js',
  './b/',
  './b/index.html',
  './b/main.js',
  './c/',
  './c/index.html',
  './c/main.js',
  './shared/world.js',
  './shared/volley.js',
  './shared/ui.css',
  './shared/vendor/three.module.min.js',
  './shared/vendor/jsm/loaders/GLTFLoader.js',
  './shared/vendor/jsm/utils/BufferGeometryUtils.js',
  './shared/models/f35.glb',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('cores-all-c2-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    const loose = await caches.match(event.request, { ignoreSearch: true });
    if (loose) return loose;
    try {
      return await fetch(event.request);
    } catch (err) {
      if (event.request.mode === 'navigate') {
        const home = await caches.match('./index.html');
        if (home) return home;
      }
      throw err;
    }
  })());
});
