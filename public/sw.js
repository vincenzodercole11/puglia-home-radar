const CACHE_NAME = 'puglia-home-radar-v6';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/favicon.png',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

// Network-first strategy
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});

// Handle Background Web Push (VAPID) from GitHub Actions hourly monitor
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Puglia Radar · Nuovo Alert',
    body: 'Nuovo aggiornamento prezzi disponibile in Puglia.',
    url: './',
    listingId: '',
  };

  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const options = {
    body: payload.body,
    icon: './icons/icon-192.png',
    badge: './icons/favicon.png',
    vibrate: [180, 80, 180],
    tag: payload.listingId ? `puglia-radar-${payload.listingId}` : 'puglia-radar-general',
    renotify: true,
    data: {
      url: payload.url || './',
      listingId: payload.listingId || '',
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

// Focus or open Puglia Radar straight on the notified property
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const listingId = event.notification.data?.listingId || '';
  const targetRelative = listingId ? `./?select=${encodeURIComponent(listingId)}` : './';
  const targetUrl = new URL(targetRelative, self.registration.scope).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.focus();
          if (listingId) {
            client.postMessage({ type: 'SELECT_LISTING', listingId });
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
