const CACHE_NAME = 'salis-dine-v15';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/css/salis.built.css',
  '/js/vendor/gsap.min.js',
  '/js/vendor/ScrollTrigger.min.js',
  '/js/vendor/Flip.min.js',
  '/js/vendor/motion.min.js',
  '/js/vendor/chart.umd.min.js',
  '/js/vendor/lucide.min.js',
  '/js/vendor/Sortable.min.js',
  '/js/vendor/confetti.browser.min.js',
  '/js/vendor/auto-animate.min.mjs',
  '/js/vendor/auto-animate-bridge.mjs',
  '/js/vendor/three.core.js',
  '/js/vendor/three.module.js',
  '/js/vendor/three-bridge.mjs',
  '/js/liquid-glass.js',
  '/js/three-stage.js',
  '/js/translations.js',
  '/js/theme.js',
  '/js/socket.js',
  '/js/games.js',
  '/js/importer.js',
  '/js/mise.js',
  '/js/admin.js',
  '/js/kds.js',
  '/js/app.js',
  '/images/default_logo.svg',
  '/images/dish_placeholder.svg',
  '/images/bg_obsidian_bistro.svg',
  '/images/bg_amber_ember.svg',
  '/images/bg_ivory_marble.svg',
  '/manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => console.warn('Cache warm warning:', err));
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || event.request.url.includes('/api/')) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseToCache));
        }
        return networkResponse;
      })
      .catch(() => caches.match(event.request))
  );
});
