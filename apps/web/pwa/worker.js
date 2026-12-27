const prefix = "kinezi-shell-";
const version = "__BUILD__";
const cacheName = prefix + version;
const paths = ["__FILES__"];
// Switch caches only after the entire shell is available. Open games keep their running code.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(
          paths.map(
            (path) =>
              new Request(path, { credentials: "omit", cache: "reload", redirect: "error" }),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith(prefix) && k !== cacheName).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const home =
    request.mode === "navigate" && (url.pathname === "/" || url.pathname === "/index.html");
  if (!home && (url.search || !paths.includes(url.pathname))) return;
  // Never persist navigation URLs, profile data, socket traffic or runtime responses.
  if (home) {
    event.respondWith(
      fetch(request, { cache: "no-store" }).catch(
        async () => (await (await caches.open(cacheName)).match("/index.html")) ?? Response.error(),
      ),
    );
    return;
  }
  const path = url.pathname;
  event.respondWith(
    caches.open(cacheName).then(async (cache) => (await cache.match(path)) ?? fetch(request)),
  );
});
