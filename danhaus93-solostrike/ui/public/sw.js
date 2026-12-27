// LoneStrike service worker
// Caches the app shell so the dashboard opens on a shaky connection. API,
// WebSocket and /metrics traffic is never cached.
//
// v3.7.7:
//  - The cache name is stamped per build by vite.config.js (replacing the
//    __LS_BUILD__ marker below), so each release starts a fresh cache and the
//    old one is deleted. It used to be fixed at 'solostrike-v3.1.2-c1'.
//  - Install can't fail on one missing file any more. The list named
//    /sw-register.js, which no longer exists, so cache.addAll() rejected and no
//    new service worker had installed since that file went.
//  - The page itself is network first: a new release shows on the next load,
//    and the cached copy is only used when the network is down.
//  - A new worker takes over at once; nothing in the page waits for it.

const CACHE_NAME = 'lonestrike-__LS_BUILD__';
// v3.9.14: the icons and manifest at the addresses the page names (?v=2)
const SHELL_ASSETS = [
  '/',
  '/manifest.webmanifest?v=2',
  '/favicon-32.png?v=2',
  '/apple-touch-icon.png?v=2',
  '/icon-192.png?v=2',
  '/icon-512.png?v=2',
  '/pickaxe-icon.png',
  '/btc-glyph.png',
  '/btc-glyph-celebrate.png',
  '/splash-btc.png',
  '/splash-pickaxe.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(SHELL_ASSETS.map((url) =>
      cache.add(new Request(url, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => (key.startsWith('lonestrike-') || key.startsWith('solostrike-')) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws') || url.pathname === '/metrics') return;
  // 3.9.53: what asks for a part of a file (a film: Safari wants just that part), and what the page asks for past every
  // cache (wall mode looks whether there is a newer version: each look had left a copy of the page behind)
  if (request.headers.has('range') || request.cache === 'no-store') return;

  // The page: network first; the cached copy only when offline.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(request);
        if (res && res.ok && res.type === 'basic' && !res.redirected) {
          const cache = await caches.open(CACHE_NAME);
          cache.put('/', res.clone()).catch(() => {});
        }
        return res;
      } catch (err) {
        const cached = await caches.match('/');
        if (cached) return cached;
        throw err;
      }
    })());
    return;
  }

  // Built files under /assets/ carry a content hash in their names and never
  // change, so the cached copy is final. Everything else (icons, manifest) is
  // served from the cache and refreshed in the background.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    const network = fetch(request).then((res) => {
      if (res && res.status === 200 && res.type === 'basic') cache.put(request, res.clone()).catch(() => {});
      return res;
    });
    if (cached) {
      network.catch(() => {});
      return cached;
    }
    return network;
  })());
});
