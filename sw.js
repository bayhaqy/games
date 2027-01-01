// Network first, cache as offline fallback. Same-origin files under /games/ only.
const CACHE = "arcade-v12";
const CORE = ["/games/", "/games/games.json", "/games/assets/theme.css", "/games/assets/app-shell.js",
  "/games/assets/i18n.js", "/games/assets/catalog.js", "/games/assets/pwa.js", "/games/assets/site.js"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("arcade-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || !url.pathname.startsWith("/games/")
    || url.pathname.startsWith("/games/sekuterz/")) return; // Sekuterz has its own worker and cache
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || Response.error())));
});
