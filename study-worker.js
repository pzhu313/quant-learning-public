// Only the practice app shell is cached here. Course downloads are opt-in.
const shell = 'quant-study-shell-20261226-4';
const files = [
  './app.html', './study.js', './study.css', './install.js', './install.css',
  './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'
].map(name => new URL(name, self.location).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(shell);
    await cache.addAll(files.map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('quant-study-shell-') && key !== shell) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  if (!files.includes(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(shell);
    try {
      const response = await fetch(request, { cache: 'no-cache' });
      if (response.ok && !response.redirected) {
        await cache.put(url.href, response.clone()).catch(() => {});
        return response;
      }
      return (await cache.match(url.href)) || response;
    } catch {
      return (await cache.match(url.href)) || Response.error();
    }
  })());
});
