const CACHE = "crown-snooker-music-2-v1";
const FILES = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./apple-touch-icon.png",
  "./icon-512.png",
  "./audio/pick_a.mp3",
  "./audio/pick_b.mp3",
  "./audio/pick_c.mp3",
  "./audio/pick_d1.mp3",
  "./audio/pick_d2.mp3",
  "./audio/pick_e.mp3",
  "./audio/pick_f.mp3",
  "./audio/pick_g.mp3",
  "./audio/pick_h.mp3",
  "./audio/pick_i.mp3",
  "./audio/pick_j.mp3",
  "./audio/pick_k.mp3"
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request).then((hit) => hit || fetch(event.request).then((res) => {
    const copy = res.clone();
    caches.open(CACHE).then((cache) => cache.put(event.request, copy)).catch(() => {});
    return res;
  }).catch(() => caches.match("./index.html"))));
});
