const CACHE = 'vb29-offline-v1';
const PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './sw.js',
  './manifest.webmanifest',
  './apple-touch-icon.png',
  './icon-512.png',
  './vendor/three.module.min.js',
  './src/main.js',
  './src/constants.js',
  './src/rules.js',
  './src/physics.js',
  './src/table-room.js',
  './src/camera.js',
  './src/controls.js',
  './src/audio.js',
  './src/hud.js',
  './src/ai.js',
  './audio/ball_clack.mp3',
  './audio/ball_clack_2.mp3',
  './audio/cue_hit.mp3',
  './audio/cushion_thud.mp3',
  './audio/pocket_drop_1.mp3',
  './audio/pocket_drop_2.mp3',
  './audio/pocket_drop_3.mp3',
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
      if (event.request.mode === 'navigate') {
        const fallback = await cache.match('./index.html') || await cache.match('./');
        if (fallback) return fallback;
      }
      throw err;
    }
  })());
});
