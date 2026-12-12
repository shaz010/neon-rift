/* GRAZE 5 offline cache. Scope is this folder only (/graze-5/ on GitHub Pages). */
const CACHE = 'graze-5-v1';
const FILES = [
  './',
  './index.html',
  './main.js',
  './manifest.webmanifest',
  './icon-180.png',
  './icon-192.png',
  './LICENSES.txt',
  './vendor/three.module.min.js',
  './vendor/jsm/loaders/GLTFLoader.js',
  './vendor/jsm/utils/BufferGeometryUtils.js',
  './models/f35.glb',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('graze-5-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.includes('/graze-5/')) return;
  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    const loose = await caches.match(event.request, { ignoreSearch: true });
    if (loose) return loose;
    try {
      return await fetch(event.request);
    } catch (err) {
      if (event.request.mode === 'navigate') {
        const page = await caches.match('./index.html');
        if (page) return page;
      }
      throw err;
    }
  })());
});
