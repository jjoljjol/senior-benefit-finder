const CACHE = 'aiorsi-v0.2.3';
const SHELL = [
  './', './index.html', './styles.css?v=0.2.3', './app.js?v=0.2.3', './app-core.js', './app-render.js', './app-share.js', './finder-core.js',
  './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './privacy.html', './terms.html',
  './data/regions.json', './data/benefits-1.json', './data/benefits-2.json', './data/benefits-3.json', './data/benefits-local.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// App shell: network-first, fall back to the cache only when offline.
async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const fresh = req.mode === 'navigate'
      ? await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      : await fetch(req, { cache: 'no-cache' });
    if (fresh && fresh.ok) await cache.put(req, fresh.clone());
    return fresh;
  } catch (err) {
    const hit = await cache.match(req);
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const shell = await cache.match('./index.html');
      if (shell) return shell;
    }
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(networkFirst(req));
});
