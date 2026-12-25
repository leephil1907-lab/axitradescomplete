/* AxiTrades PWA service worker.
 * Cache only compiled public assets and fixed brand icons. Never cache API,
 * authenticated pages, uploaded files, account data, payments or trading activity.
 */
const CACHE_NAME = "axitrades-static-v2";
const OFFLINE_URL = "/offline.html";
const PRECACHE_URLS = [
  OFFLINE_URL,
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
  "/favicon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith("axitrades-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

function isPrivateOrDynamicPath(pathname) {
  return ["/api", "/admin", "/auth", "/account", "/trading", "/payments", "/uploads", "/kyc", "/documents", "/files"]
    .some((prefix) => pathname === prefix || pathname.startsWith(prefix + "/"));
}

function isPublicStaticAsset(url) {
  if (url.origin !== self.location.origin || isPrivateOrDynamicPath(url.pathname)) return false;
  return url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/fonts/") ||
    [
      "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png",
      "/favicon.svg", "/favicon-16.png", "/favicon-32.png",
      "/axi-app-icon.svg"
    ].includes(url.pathname);
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isPrivateOrDynamicPath(url.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedOffline = await caches.match(OFFLINE_URL);
        return cachedOffline || new Response(
          "AxiTrades is offline. Reconnect to the internet to access your account and trading services.",
          { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }
        );
      })
    );
    return;
  }

  if (!isPublicStaticAsset(url)) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok && response.type === "basic") await cache.put(request, response.clone());
        return response;
      } catch {
        return Response.error();
      }
    })
  );
});
