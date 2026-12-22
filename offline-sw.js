const cacheKey = "brichka-locked-reader-v1",
  reader = new URL("./offline.html", self.registration.scope).href;
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(cacheKey)
      .then((cache) => cache.add(new Request(reader, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  if (event.request.method === "GET" && event.request.url === reader)
    event.respondWith(
      fetch(event.request, { cache: "no-cache" }).catch(() =>
        caches.open(cacheKey).then((c) => c.match(reader)),
      ),
    );
});
