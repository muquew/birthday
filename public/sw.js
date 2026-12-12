/* 星星生日墙 service worker — offline shell + snapshot.
 * Rules:
 * - navigations: network-first, fall back to the cached shell offline
 * - hashed static assets: cache-first (immutable by filename)
 * - public snapshot: network-first, fall back to last good copy
 * - admin/auth and every non-GET: never cached, straight to network
 */
const VERSION = "xingxing-v7.8.0";
const SHELL_CACHE = `${VERSION}-shell`;
const ASSET_CACHE = `${VERSION}-assets`;
const DATA_CACHE = `${VERSION}-data`;
const SHELL_URL = "/xingxing/";
const SNAPSHOT_URL = "/xingxing/api/public/snapshot";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.add(SHELL_URL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    // Revalidate (ETag) rather than serving HTTP max-age copies:
    // navigations pick up new deploys, snapshot picks up admin edits.
    const response = await fetch(request, { cache: "no-cache" });
    if (response.ok) cache.put(fallbackUrl ?? request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(fallbackUrl ?? request, { ignoreSearch: true });
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith("/xingxing/")) return;

  // Admin/auth data must never be served from a cache.
  if (url.pathname.startsWith("/xingxing/api/admin") || url.pathname.startsWith("/xingxing/api/auth")) return;

  if (url.pathname === SNAPSHOT_URL) {
    event.respondWith(networkFirst(request, DATA_CACHE, SNAPSHOT_URL));
    return;
  }
  if (url.pathname.startsWith("/xingxing/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, SHELL_CACHE, SHELL_URL));
    return;
  }
  event.respondWith(cacheFirst(request));
});
