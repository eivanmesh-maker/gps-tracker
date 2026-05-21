const CACHE_NAME = 'gps-tracker-v1';
const TILE_CACHE = 'osm-tiles-v6';

const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(c => c.addAll(PRECACHE).catch(err => console.log('precache err:', err)))
  );
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys
        .filter(k => k !== CACHE_NAME && k !== TILE_CACHE)
        .map(k => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const url = e.request.url;

  // Map tiles — cache-first, long lived
  if (url.includes('tile.openstreetmap.org') ||
      url.includes('opentopomap.org') ||
      url.includes('arcgisonline.com')) {
    e.respondWith(
      caches.open(TILE_CACHE).then(async cache => {
        const cached = await cache.match(e.request);
        if (cached) return cached;
        try {
          const resp = await fetch(e.request, { mode: 'cors' });
          if (resp.ok) cache.put(e.request, resp.clone());
          return resp;
        } catch {
          return cached || new Response('', { status: 503 });
        }
      })
    );
    return;
  }

  // App shell + Leaflet — cache-first
  if (url.includes('unpkg.com') || url.includes('fonts.googleapis') ||
      url.includes(self.location.origin)) {
    e.respondWith(
      caches.open(CACHE_NAME).then(async cache => {
        const cached = await cache.match(e.request);
        if (cached) return cached;
        try {
          const resp = await fetch(e.request);
          if (resp.ok) cache.put(e.request, resp.clone());
          return resp;
        } catch {
          return cached || new Response('offline', { status: 503 });
        }
      })
    );
    return;
  }

  // Nominatim geocoding — network first, fall back to cache
  if (url.includes('nominatim.openstreetmap.org')) {
    e.respondWith(
      fetch(e.request)
        .then(resp => {
          caches.open(CACHE_NAME).then(c => c.put(e.request, resp.clone()));
          return resp;
        })
        .catch(() => caches.match(e.request))
    );
  }
});
