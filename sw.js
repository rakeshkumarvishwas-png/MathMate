// MathMate v13 service worker.
// App files: network-first (always the latest version online, cache when offline).
// CDN libraries (Tailwind, Tesseract, PDF.js, fonts): cache-first, so they work offline after first load.
// Bump CACHE when releasing a new version.
const CACHE = 'mathmate-v29-cache-1';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './edge-ai.mjs',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon.svg'
];
const CDN_HOSTS = [
  'cdn.tailwindcss.com',
  'cdn.jsdelivr.net',
  'cdnjs.cloudflare.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'tessdata.projectnaptha.com',
  'unpkg.com'
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE_ASSETS)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Script tags without crossorigin give "opaque" responses (status 0); cache those too.
const cacheable = (res) => res && (res.ok || res.type === 'opaque');

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const isLocal = url.origin === self.location.origin;
  const isCdn = CDN_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith('.' + h));
  if (!isLocal && !isCdn) return; // Gemini API etc. go straight to network

  if (isLocal) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  e.respondWith(
    caches.match(e.request).then((cached) => {
      if (cached) return cached;
      return fetch(e.request).then((res) => {
        if (cacheable(res)) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      });
    })
  );
});
