// Retire the cache from earlier versions, including any offline data package.
self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('saqqara-atlante-')).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
