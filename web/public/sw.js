// Service worker: keeps a copy of the page for offline use, and shows wicket alerts.
const CACHE = "krikbuzz-3";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const html = await (await fetch("/")).text();
    await cache.addAll(["/", ...(html.match(/\/assets\/[^"]+/g) ?? [])]);
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);      // old versions
  await self.clients.claim();
})()));

// Internet first; the saved copy only when the network fails. Live data (/api) is never saved.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api")) return;
  event.respondWith(fetch(request).then((response) => {
    if (response.ok) { const copy = response.clone(); caches.open(CACHE).then((c) => c.put(request, copy)); }
    return response;
  }).catch(async () => (await caches.match(request)) ?? caches.match("/")));
});

self.addEventListener("push", (event) => {
  const { title, body } = event.data.json();
  event.waitUntil(self.registration.showNotification(title, { body, icon: "/icon.svg" }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/"));
});
