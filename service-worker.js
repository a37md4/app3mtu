/* Smart Teacher Pro — offline app shell service worker */
const APP_CACHE = 'smart-teacher-pro-app-v1';
const RUNTIME_CACHE = 'smart-teacher-pro-runtime-v1';
const APP_FILE = './smart_teacher_pro_customer_pwa.html';
const CORE_FILES = [
  APP_FILE,
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png'
];
const EXTERNAL_ASSETS = [
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css',
  'https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&display=swap'
];

async function cacheExternalAsset(cache, url) {
  try {
    const request = new Request(url, { mode: 'no-cors', credentials: 'omit' });
    const response = await fetch(request);
    if (response && (response.ok || response.type === 'opaque')) {
      await cache.put(request, response.clone());
    }
  } catch (error) {
    // Optional CDN resources are retried on the first online page visit.
    console.info('Optional offline asset was not cached:', url, error);
  }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const appCache = await caches.open(APP_CACHE);
    await Promise.all(CORE_FILES.map(path => appCache.add(path).catch(error => {
      console.warn('Core file could not be precached:', path, error);
    })));
    const runtimeCache = await caches.open(RUNTIME_CACHE);
    await Promise.all(EXTERNAL_ASSETS.map(url => cacheExternalAsset(runtimeCache, url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name =>
      name.startsWith('smart-teacher-pro-') && name !== APP_CACHE && name !== RUNTIME_CACHE
    ).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Cache external CSS, scripts, fonts and icons so the already-opened app can work offline.
  if (url.origin !== self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(RUNTIME_CACHE);
      const cached = await cache.match(request, { ignoreVary: true });
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && (response.ok || response.type === 'opaque')) {
          cache.put(request, response.clone()).catch(() => undefined);
        }
        return response;
      } catch (error) {
        return new Response('', { status: 504, statusText: 'Offline resource unavailable' });
      }
    })());
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(APP_CACHE);
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          cache.put(request, response.clone()).catch(() => undefined);
          const appUrl = new URL(APP_FILE, self.registration.scope).href;
          if (new URL(request.url).pathname.endsWith('/smart_teacher_pro_customer_pwa.html')) {
            cache.put(appUrl, response.clone()).catch(() => undefined);
          }
        }
        return response;
      } catch (error) {
        return (await cache.match(request)) ||
          (await cache.match(new URL(APP_FILE, self.registration.scope).href)) ||
          new Response('البرنامج غير متاح في ذاكرة التخزين بعد. افتحه مرة واحدة مع اتصال بالإنترنت.', {
            status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
      }
    })());
    return;
  }

  // Same-origin application assets are served cache-first and refreshed online.
  event.respondWith((async () => {
    const cache = await caches.open(APP_CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && response.ok) cache.put(request, response.clone()).catch(() => undefined);
      return response;
    } catch (error) {
      return new Response('', { status: 504, statusText: 'Offline resource unavailable' });
    }
  })());
});
