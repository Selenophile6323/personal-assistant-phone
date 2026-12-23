// The "service worker": keeps a copy of the app's files on the phone so it opens with no internet.
// It only handles the app's own files. Your data is saved by js/store.js, not here.

const CACHE = "assistant-v1";
const FILES = ["./", "index.html", "styles.css", "manifest.webmanifest", "icons/icon-192.png", "icons/apple-touch-icon.png",
  "js/app.js", "js/appointments.js", "js/cloud.js", "js/config.js", "js/dates.js", "js/money.js", "js/planner.js",
  "js/sample.js", "js/store.js", "js/ui.js", "js/views/account.js", "js/views/appointments.js", "js/views/budget.js",
  "js/views/debt.js", "js/views/schedule.js", "js/views/settings.js", "js/views/today.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((n) => n.startsWith("assistant-") && n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

// Newest version from the internet when there is one, the saved copy when there isn't (or it's slow).
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const fresh = fetch(e.request, { cache: "no-cache" }).then((res) => {
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    });
    const slow = new Promise((resolve) => { setTimeout(resolve, 3000); });
    const saved = () => cache.match(e.request, { ignoreSearch: true });
    try {
      return (await Promise.race([fresh, slow])) || (await saved()) || (await fresh);
    } catch {
      return (await saved()) || Response.error();
    }
  })());
});
