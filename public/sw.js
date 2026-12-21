// Minimal network-only service worker (installable shell, never caches auth/API data).
// Online use is required for live Neon Postgres sync across phone & laptop.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.map((name) => caches.delete(name)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', () => {
  // Intentionally pass all requests through to the network so Neon Auth & Data API
  // responses are always fresh and never cached on disk.
});
