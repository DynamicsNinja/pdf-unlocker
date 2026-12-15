// Service worker: keeps a copy of the site on the device so it works offline.
// It only ever caches the site's own files; PDFs are never fetched, so never cached.
// Bump VERSION whenever a file in /vendor/ or /fonts/ changes.

const VERSION = 'v1';
const CACHE = `unlock-pdfs-${VERSION}`;

const ASSETS = [
  '/',
  '/app.js',
  '/i18n.js',
  '/zip.js',
  '/pages.css',
  '/how-it-works.html',
  '/privacy.html',
  '/terms.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/favicon-32.png',
  '/apple-touch-icon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/vendor/qpdf.js',
  '/vendor/qpdf.wasm',
  '/fonts/schibsted-grotesk-latin-wght-normal.woff2',
  '/fonts/schibsted-grotesk-latin-ext-wght-normal.woff2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('unlock-pdfs-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // The engine and fonts rarely change and are large: serve them from the cache.
  if (url.pathname.startsWith('/vendor/') || url.pathname.startsWith('/fonts/')) {
    event.respondWith(caches.match(request).then((hit) => hit || fetchAndStore(request)));
    return;
  }

  // Everything else: try the network for the latest version, fall back to the cache offline.
  event.respondWith(
    fetchAndStore(request).catch(() =>
      caches.match(request, { ignoreSearch: true }).then((hit) =>
        hit || (request.mode === 'navigate' ? caches.match('/') : Response.error()))),
  );
});

async function fetchAndStore(request) {
  const response = await fetch(request);
  if (response.ok && response.type === 'basic') {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy));
  }
  return response;
}
