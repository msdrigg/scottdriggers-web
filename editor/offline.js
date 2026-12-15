// Keep only this build's shell. No authenticated HTTP responses from /api/.
const cacheName = "editor-BUILD_ID";
const assets = SHELL_FILES;
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      for (const path of assets) {
        const res = await fetch(path, { redirect: "error" });
        if (!res.ok) throw Error("Could not cache editor");
        await cache.put(path, res);
      }
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith("editor-") && name !== cacheName)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    url.origin !== location.origin ||
    !assets.includes(url.pathname)
  )
    return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match(url.pathname)),
  );
});
