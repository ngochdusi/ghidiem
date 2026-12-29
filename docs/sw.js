const CACHE_NAME = 'ghidiem-bai-pro-v4';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/favicon.png',
  './js/store.js',
  './js/icons.js',
  './js/core/index.js',
  './js/core/constants.js',
  './js/core/validators.js',
  './js/core/games/tienLen.js',
  './js/core/games/xiLach.js',
  './js/core/eventCalculator.js',
  './js/core/scoreEngine.js',
  './js/core/ranking.js',
  './js/core/aggregator.js',
  './js/core/settlement.js',
  './js/core/debtEngine.js',
  './js/core/auditDiff.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Network-first so users always get the newest version when online, while staying 100% offline-capable
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
