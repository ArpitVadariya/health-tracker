// Bump VERSION whenever any app file changes, or phones keep the old copy.
const VERSION = 'v13';
const PREFIX = 'health-tracker-';
const CACHE = PREFIX + VERSION;
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/styles.css',
  'js/app.js',
  'js/db.js',
  'js/logic.js',
  'js/insights.js',
  'js/backup.js',
  'js/ui.js',
  'js/theme.js',
  'js/screens/dashboard.js',
  'js/screens/entry.js',
  'js/screens/history.js',
  'js/screens/reports.js',
  'js/screens/backup.js',
  'vendor/chart.umd.min.js',
  'fonts/inter-400.woff2',
  'fonts/inter-600.woff2',
  'fonts/poppins-400.woff2',
  'fonts/poppins-600.woff2',
  'fonts/nunito-400.woff2',
  'fonts/nunito-600.woff2',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith(PREFIX) && key !== CACHE)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(request, { ignoreSearch: true }))
      .then((hit) => hit || fetch(request)),
  );
});
