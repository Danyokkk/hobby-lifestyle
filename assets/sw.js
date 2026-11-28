// Service worker: makes Hobby Lifestyle installable and lets the app shell
// open without a network. Live data still comes from the server over the
// websocket, which the service worker never touches.

const CACHE = "hobby-lifestyle-v11";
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
  if (/^\/(_event|_upload|_health|ping|calendar\/|auth\/)/.test(url.pathname)) return;
  // Sign-in, invite and calendar-connect addresses carry one-time values: never cached.
  if (url.search && /^\/(login|connect|profile)/.test(url.pathname)) return;

  // Pages and our own unversioned files (styles.css, scripts): network first, so a new
  // version shows at once; the cached copy is only for when there is no network.
  if (request.mode === "navigate" || SHELL.includes(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match("/")))
    );
    return;
  }

  // Reflex's bundles have a hash in their name, so a cached copy is never out of date.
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
