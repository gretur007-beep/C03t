// ============================================================
//  IND-CHAT P2P PRO - Service Worker v2.0
//  Strategy: Cache-first untuk file lokal, network-first untuk CDN
// ============================================================

const CACHE_NAME = 'ind-chat-v2';

// File lokal yang di-cache saat install
const PRECACHE_URLS = [
    './',
    './index.html',
];

// CDN domain yang menggunakan network-first
const CDN_HOSTS = [
    'unpkg.com',
    'cdnjs.cloudflare.com',
    'cdn.jsdelivr.net',
];

// ---- INSTALL: pre-cache file lokal ----
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(PRECACHE_URLS))
            .then(() => self.skipWaiting())
    );
});

// ---- ACTIVATE: hapus cache lama ----
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys
                    .filter(key => key !== CACHE_NAME)
                    .map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

// ---- FETCH: strategi cache hybrid ----
self.addEventListener('fetch', event => {
    const url = new URL(event.request.url);

    // Abaikan non-GET dan request browser-extension
    if (event.request.method !== 'GET') return;
    if (!url.protocol.startsWith('http')) return;

    // CDN → Network-first (butuh versi terbaru library)
    if (CDN_HOSTS.some(h => url.hostname.includes(h))) {
        event.respondWith(networkFirst(event.request));
        return;
    }

    // File lokal → Cache-first (performa optimal offline)
    event.respondWith(cacheFirst(event.request));
});

// Cache-first: kembalikan cache, jika miss fetch & simpan
async function cacheFirst(request) {
    const cached = await caches.match(request);
    if (cached) return cached;

    try {
        const response = await fetch(request);
        if (response && response.status === 200) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(request, response.clone());
        }
        return response;
    } catch {
        // Offline dan tidak ada cache → kembalikan halaman utama (SPA fallback)
        const fallback = await caches.match('./index.html');
        return fallback || new Response('Offline', { status: 503 });
    }
}

// Network-first: fetch dulu, gagal → pakai cache
async function networkFirst(request) {
    try {
        const response = await fetch(request);
        if (response && response.status === 200) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(request, response.clone());
        }
        return response;
    } catch {
        const cached = await caches.match(request);
        return cached || new Response('Resource tidak tersedia offline', { status: 503 });
    }
}
