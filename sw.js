const CACHE = "easy-en-v1";

const ASSETS = [
  "./",
  "./index.html",
  "./EasyEn.css",
  "./EasyEnWORDS1.js",
  "./EasyEnWORDS.js",
  "./EasyEnWORDS2.js",
  "./EasyEnWORDS3.js",
  "./EasyEnWORDS4.js",
  "./EasyEnLESSONS.js",
  "./EasyEnLESSONS2.js",
  "./EasyEnGQ.js",
  "./EasyEn.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;

  e.respondWith(
    caches.match(e.request).then((cached) => {
      if (cached) return cached;
      return fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      }).catch(() => cached);
    })
  );
});