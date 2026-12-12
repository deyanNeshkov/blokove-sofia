// Service worker: приложението се отваря и без интернет; данните и картите се кешират при ползване.
const VER = 'blokove-v10';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'leaflet/leaflet.js', 'leaflet/leaflet.css',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
const TILES = 'blokove-tiles', MAX_TILES = 3000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VER && k !== TILES).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function trimTiles(cache) {
  const keys = await cache.keys();
  if (keys.length > MAX_TILES) for (const k of keys.slice(0, keys.length - MAX_TILES + 300)) await cache.delete(k);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;            // Overpass заявките (POST) минават направо
  const url = new URL(req.url);

  // Карти: първо от кеша, иначе от мрежата (и се запазват)
  if (url.hostname === 'server.arcgisonline.com' || url.hostname === 'tile.openstreetmap.org') {
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') { c.put(req, res.clone()); trimTiles(c); }
      return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return;

  // data.json не минава през service worker-а (стари iPhone-и висяха); приложението само си го пази
  if (url.pathname.endsWith('/data.json') || url.pathname.endsWith('/hydrants.json') || url.pathname.endsWith('/addresses.json')) return;
  // Страница: първо от мрежата, при липса на интернет – от кеша
  if (req.mode === 'navigate' || url.pathname.endsWith('/index.html')) {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const cp = res.clone(); caches.open(VER).then(c => c.put(req.mode === 'navigate' ? 'index.html' : req, cp)); }
      return res;
    }).catch(() => caches.match(req.mode === 'navigate' ? 'index.html' : req).then(r => r || caches.match('./'))));
    return;
  }
  // Останалото (leaflet, иконки): от кеша, иначе от мрежата
  e.respondWith(caches.match(req).then(r => r || fetch(req)));
});
