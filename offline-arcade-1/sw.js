const CACHE = 'offline-arcade-1-v1';
const PRECACHE = [
  './',
  './index.html',
  './sw.js',
  './manifest.webmanifest',
  './apple-touch-icon.png',
  './vendor/three.module.min.js',
  './rd1/',
  './rd1/index.html',
  './rd1/main.js',
  './rd1/rd1.js',
  './rd1/shared.js',
  './rd1/manifest.webmanifest',
  './rd1/apple-touch-icon.png',
  './vb1/',
  './vb1/index.html',
  './vb1/main.js',
  './vb1/vb1.js',
  './vb1/shared.js',
  './vb1/manifest.webmanifest',
  './vb1/apple-touch-icon.png',
  './rv1/',
  './rv1/index.html',
  './rv1/main.js',
  './rv1/manifest.webmanifest',
  './rv1/apple-touch-icon.png',
  './rd2/',
  './rd2/index.html',
  './rd2/main.js',
  './rd2/manifest.webmanifest',
  './rd2/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(PRECACHE);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(event.request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const fresh = await fetch(event.request);
      if (fresh && fresh.ok) cache.put(event.request, fresh.clone());
      return fresh;
    } catch (err) {
      const fallback = await cache.match('./index.html');
      if (fallback) return fallback;
      throw err;
    }
  })());
});
