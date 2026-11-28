const CACHE_NAME = 'iron-log-v3:' + self.registration.scope;
const SCOPE_URL = new URL(self.registration.scope);
const APP_SHELL = [
  '',
  'index.html',
  'styles.css',
  'app.js',
  'manifest.json',
  'fonts/bebas-neue.woff2',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'icons/favicon-16.png'
].map(function (path) { return new URL(path, SCOPE_URL).toString(); });

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(APP_SHELL.map(function (url) { return new Request(url, { cache: 'reload' }); })); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k === 'iron-log-v2' || (k.startsWith('iron-log-') && k.endsWith(':' + SCOPE_URL.href) && k !== CACHE_NAME); }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(SCOPE_URL.href)) return;

  // Serve the same installed release for navigation and its static assets.
  var url = event.request.mode === 'navigate'
    ? new URL('index.html', SCOPE_URL).href
    : event.request.url;
  if (!APP_SHELL.includes(url)) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.match(url);
    }).then(function (cached) {
      return cached || fetch(event.request);
    })
  );
});
