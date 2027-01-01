const CACHE = 'mohlatyar-v4';
// Caches left behind by the previous brand name are removed on activate.
const OLD_CACHE_PREFIXES = ['mohlatyar-', 'dadhesab-plus-'];
const ASSETS = [
  './', './index.html', './css/app.css', './manifest.json',
  './js/app.js', './js/jalali.js', './js/calc.js', './js/rules.js', './js/holidays.js',
  './fonts/Vazirmatn-Variable.woff2',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'
];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE)
    .then((cache) => cache.addAll(ASSETS.map((p) => new Request(new URL(p, self.registration.scope), { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => OLD_CACHE_PREFIXES.some((p) => k.startsWith(p)) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && response.ok) cache.put(request, response.clone());
      return response;
    } catch (error) {
      if (request.mode === 'navigate') {
        const home = await cache.match(new URL('./index.html', scope).href);
        if (home) return home;
      }
      throw error;
    }
  })());
});
