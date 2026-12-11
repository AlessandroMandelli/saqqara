/* Cache scoped to this app, including support for cached GLB byte ranges. */
const CACHE = 'saqqara-atlante-v0.1.0';
const PREFIX = 'saqqara-atlante-';
const SHELL = ['./', './index.html', './styles.css', './app.js', './data.json', './offline-files.json', './manifest.webmanifest', './assets/icons/icon.svg', './assets/icons/icon-192.png', './assets/icons/icon-512.png', './assets/previews/2019.webp', './assets/previews/2025.webp', './assets/previews/model.webp', './assets/vendor/model-viewer.min.js'];
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
async function rangedResponse(response, range) {
  const bytes = await response.arrayBuffer(), match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match) return new Response(null, {status: 416, headers: {'Content-Range': `bytes */${bytes.byteLength}`}});
  let start, end;
  if (!match[1]) { start = Math.max(0, bytes.byteLength - Number(match[2])); end = bytes.byteLength - 1; }
  else { start = Number(match[1]); end = match[2] ? Math.min(Number(match[2]), bytes.byteLength - 1) : bytes.byteLength - 1; }
  if (start >= bytes.byteLength || end < start) return new Response(null, {status: 416, headers: {'Content-Range': `bytes */${bytes.byteLength}`}});
  return new Response(bytes.slice(start, end + 1), {status: 206, headers: {'Content-Type': response.headers.get('Content-Type') || 'model/gltf-binary', 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${bytes.byteLength}`, 'Accept-Ranges': 'bytes'}});
}
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope) || request.cache === 'no-store') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (request.mode === 'navigate') {
      try { const response = await fetch(request); if (response.ok) await cache.put(new URL('index.html', self.registration.scope).href, response.clone()); return response; }
      catch { return (await cache.match(new URL('index.html', self.registration.scope).href)) || Response.error(); }
    }
    const lookup = new Request(request.url, {method: 'GET'}), cached = await cache.match(lookup);
    if (cached) return request.headers.has('Range') ? rangedResponse(cached, request.headers.get('Range')) : cached;
    const response = await fetch(request);
    if (response.ok && response.status === 200) { try { await cache.put(lookup, response.clone()); } catch { /* Browsing remains available when storage is full. */ } }
    return response;
  })());
});
