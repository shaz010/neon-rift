const CACHE = "crown-snooker-music-2-v2";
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
async function putFull(cache, url) {
  let res = await fetch(url, { cache: "reload" });
  if (res.status === 206) {
    const bust = url + (url.indexOf("?") >= 0 ? "&" : "?") + "full=1";
    res = await fetch(bust, { cache: "reload" });
  }
  if (!res.ok || res.status === 206) throw new Error("precache failed " + url + " " + res.status);
  await cache.put(url, res);
}
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.all(FILES.map((url) => putFull(cache, url)))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request, { ignoreSearch: true }).then((hit) => {
    if (hit && event.request.headers.get("range")) {
      return hit.arrayBuffer().then((buf) => {
        const range = event.request.headers.get("range");
        const m = /bytes=(\d+)-(\d*)/.exec(range || "");
        if (!m) return hit;
        const start = Number(m[1]);
        const end = m[2] ? Number(m[2]) : buf.byteLength - 1;
        const slice = buf.slice(start, end + 1);
        return new Response(slice, {
          status: 206,
          headers: {
            "Content-Type": hit.headers.get("Content-Type") || "audio/mpeg",
            "Content-Range": "bytes " + start + "-" + end + "/" + buf.byteLength,
            "Content-Length": String(slice.byteLength),
            "Accept-Ranges": "bytes"
          }
        });
      });
    }
    if (hit) return hit;
    return fetch(event.request).then((res) => {
      if (res.ok && res.status !== 206) {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match("./index.html"));
  }));
});
