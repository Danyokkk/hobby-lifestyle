// Service worker: makes Hobby Lifestyle installable and lets the app shell
// open without a network. Live data still comes from the server over the
// websocket, which the service worker never touches.

const CACHE = "hobby-lifestyle-v4";
const SHELL = ["/", "/styles.css", "/pwa.js", "/motion.js", "/streak.js", "/vendor/gsap.min.js", "/manifest.json", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  // Drop caches from older versions.
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // Only same-origin GETs; never the backend routes (events, uploads, health).
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (/^\/(_event|_upload|_health|ping|calendar\/)/.test(url.pathname)) return;

  if (request.mode === "navigate") {
    // Pages: network first so updates show at once, cache when offline.
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match("/")))
    );
    return;
  }

  // Scripts, styles, fonts, icons: cache first, then refresh in the background.
  event.respondWith(
    caches.match(request).then((hit) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
