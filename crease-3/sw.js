const CACHE = 'crease-3-v1';
const FILES = ['./','./index.html','./a/','./a/index.html','./a/main.js','./b/','./b/index.html','./b/main.js','./c/','./c/index.html','./c/main.js','./shared/kit.js','./shared/fold.js','./shared/swarm.js','./shared/ui.css','./LICENSES.txt'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('crease-3-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => { if (new URL(e.request.url).origin !== self.location.origin) return; e.respondWith((async () => (await caches.match(e.request)) || fetch(e.request))()); });
