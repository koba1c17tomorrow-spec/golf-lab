const VERSION = '061';
const scope = self.registration.scope;
const prefix = `driver-lab:${scope}:`;
const cacheName = prefix + VERSION;
const entry = new URL('index.html', scope).href;
const files = ['index.html', 'app.js', 'styles.css', 'pwa.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'data/causes.js', 'data/glossary.js', 'data/drills.js', 'data/sources.js',
  'engine/diagnosis.js', 'engine/recommendation.js', 'engine/result-view.js',
  'data/physics.js', 'data/interventions.js', 'engine/intervention-session.js', 'engine/intervention-view.js']
  .map(file => new URL(file, scope).href);
const cacheKeys = new Set(files);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(files.map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key === 'driver-lab-v040' ||
      (key.startsWith(prefix) && key !== cacheName)).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const navigation = event.request.mode === 'navigate' &&
    (url.origin + url.pathname === scope || url.origin + url.pathname === entry);
  const key = navigation ? entry : url.href;
  if (!cacheKeys.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(key) || fetch(event.request);
  })());
});

self.addEventListener('message', event => {
  const port = event.ports[0];
  if (event.data !== 'CHECK_OFFLINE' || !port) return;
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(cacheName);
      const responses = await Promise.all(files.map(file => cache.match(file)));
      port.postMessage(responses.every(response => response?.ok));
    } catch {
      port.postMessage(false);
    }
  })());
});
