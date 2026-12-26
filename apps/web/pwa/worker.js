const prefix = "kinezi-shell-";
const version = "__BUILD__";
const cacheName = prefix + version;
const paths = ["__FILES__"];
// Leave new builds waiting until all clients of the previous build close.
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
      ),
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
      ),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const home = request.mode === "navigate" && url.pathname === "/";
  if (!home && (url.search || !paths.includes(url.pathname))) return;
  // Never persist navigation URLs, profile data, socket traffic or runtime responses.
  const path = home ? "/index.html" : url.pathname;
  event.respondWith(
    caches.open(cacheName).then(async (cache) => (await cache.match(path)) ?? fetch(request)),
  );
});
