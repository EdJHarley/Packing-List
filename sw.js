/* Lets the site open without a connection. It reads index.html to learn which files to keep, so there is no list to update here.
   Site files: the newest copy when online, the saved copy when offline or when the network takes over 3 seconds.
   Firebase and fonts: the saved copy, because each version has its own address. */
const CACHE = 'packing-v1';
const isLibrary = url => url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/') || /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE), page = await fetch('./', { cache: 'no-cache' }), html = await page.clone().text();
  await cache.put('./', page);
  const files = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g)].map(m => m[1].replace(/&amp;/g, '&')).filter(f => !f.includes('fonts.'));
  await cache.addAll(files.map(f => new Request(f, { cache: 'no-cache' })));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('packing-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (isLibrary(url)) e.respondWith(savedFirst(e.request));
  else if (url.origin === location.origin && url.href.startsWith(registration.scope)) e.respondWith(newestFirst(e));
});
async function savedFirst(request) {
  const saved = await caches.match(request); if (saved) return saved;
  const res = await fetch(request);
  if (res.ok || res.type === 'opaque') (await caches.open(CACHE)).put(request, res.clone());
  return res;
}
async function newestFirst(e) {
  const fresh = fetch(e.request.url, { cache: 'no-cache' }).then(async res => { if (res.ok) await (await caches.open(CACHE)).put(e.request.url, res.clone()); return res; });
  e.waitUntil(fresh.catch(() => {}));
  const saved = await caches.match(e.request.url, { ignoreSearch: true });
  if (!saved) return fresh;
  return Promise.race([fresh, new Promise(done => setTimeout(done, 3000, saved))]).catch(() => saved);
}
