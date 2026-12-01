/*! Zaplout © 2026 truffyx (Jakub Hloušek). Všechna práva vyhrazena. Viz LICENSE. */
// Zaplout – service worker: rychlé načtení a provoz bez signálu.
const VERSION = 'pm-68';
const SHELL = `${VERSION}-shell`;
const RUNTIME = `${VERSION}-runtime`;
const TILES = 'pm-tiles'; // mapové dlaždice přežívají aktualizace aplikace
const MAX_TILES = 1500; // zhruba Praha a okolí v detailu, desítky MB

const PRECACHE = [
  './',
  'index.html',
  'boot.js?v=1',
  'styles.css?v=51',
  'app.js?v=62',
  'store.js?v=19',
  'firebase-config.js?v=5',
  'manifest.webmanifest',
  'icon.svg',
  'icon-small.svg',
  'logo-tag.svg',
  'icon-192.png',
  'icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key !== SHELL && key !== RUNTIME && key !== TILES) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

let tileHits = 0;
async function trim(cacheName, max) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

// Vrátí uloženou verzi hned a na pozadí ji obnoví.
async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const fresh = fetch(req).then(res => {
    if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
    return res;
  }).catch(() => cached);
  return cached || fresh;
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone()); // jen plné (CORS) odpovědi, kvůli kontrole integrity
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Stránka: nejdřív síť (ať je vidět nejnovější verze), bez signálu z mezipaměti.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      caches.open(SHELL).then(c => c.put('index.html', res.clone()));
      return res;
    }).catch(async () => (await caches.match('index.html')) || (await caches.match('./'))));
    return;
  }

  // Data, která se aktualizují automaticky (kvízy, ceny z webů): nejdřív síť, offline z mezipaměti.
  if (url.origin === location.origin && /\.json$/.test(url.pathname) && !/manifest/.test(url.pathname)) {
    const key = url.origin + url.pathname;
    e.respondWith(fetch(req, { cache: 'no-store' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(key, copy)); }
      return res;
    }).catch(async () => (await caches.match(key)) || Response.error()));
    return;
  }

  // Vlastní soubory (mají číslo verze v adrese).
  if (url.origin === location.origin) {
    e.respondWith(staleWhileRevalidate(req, SHELL));
    return;
  }

  // Mapa: dlaždice, styl a písmena.
  if (url.hostname === 'tiles.openfreemap.org') {
    e.respondWith(staleWhileRevalidate(req, TILES));
    // Úklid starých dlaždic jen občas – procházet celou mezipaměť při každé dlaždici je zbytečně drahé.
    if (++tileHits % 60 === 0) e.waitUntil(trim(TILES, MAX_TILES));
    return;
  }

  // Knihovny a písma s pevnou verzí v adrese.
  if (url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'fonts.gstatic.com'
    || (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'))) {
    e.respondWith(cacheFirst(req, RUNTIME));
    return;
  }
  if (url.hostname === 'fonts.googleapis.com') {
    e.respondWith(staleWhileRevalidate(req, RUNTIME));
    return;
  }
  // Ostatní (Firebase databáze, přihlášení, vyhledávání) jde vždy přímo na síť.
});
