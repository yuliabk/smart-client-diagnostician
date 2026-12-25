const id = "brichka-shell-v5.8.1",
  files = [
    "./",
    "./index.html",
    "./brand.png",
    "./icon192.png",
    "./icon512.png",
    "./hub.css",
    "./hub.js",
    "./tools.js",
    "./actions.js",
    "./cloud.js",
    "./live.js",
    "./results.js",
    "./picks.js",
    "./mcp.js",
    "./pack.js",
    "./journey.js",
    "./roads-worker.js",
    "./assets/world-cities.bin",
    "./assets/drive-he.json",
    "./link.js",
    "./driving.js",
    "./navigation.js",
    "./scan.js",
    "./vault.js",
    "./places.js",
    "./smart.js",
    "./offline.html",
    "./offline-sw.js",
    "./language.js",
    "./manifest.webmanifest",
    "./assets/geo.json",
    "./assets/pdf.min.mjs",
    "./assets/pdf.worker.min.mjs",
    "./assets/zip.mjs",
    "./assets/streets.mjs",
  ];
const root = self.registration.scope;
self.addEventListener("install", (ev) =>
  ev.waitUntil(
    caches
      .open(id)
      .then((c) =>
        c.addAll(
          files.map((f) => new Request(new URL(f, root), { cache: "reload" })),
        ),
      )
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (ev) =>
  ev.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("brichka-shell-") && k !== id)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (ev) => {
  const req = ev.request;
  const file = files.find(
    (f) => new URL(f, root).href === req.url.split("?")[0],
  );
  if (req.method !== "GET" || !file) return;
  ev.respondWith(
    fetch(req, { cache: "no-cache" }).catch(() =>
      caches.open(id).then((c) => c.match(new URL(file, root).href)),
    ),
  );
});
