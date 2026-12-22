// Sahne Akor: uygulama dosyaları cihazda saklanır, internetsiz açılır.
// Önce cihazdaki kopya gösterilir; internet varsa arkadan yenisi indirilir (bir sonraki açılışta görünür).
const C = 'sahne-akor-v10';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon7-180.png', 'icon7-mac-192.png', 'icon7-mac-512.png', 'icon7-mask-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // GitHub eşitlemesine dokunma
  const key = e.request.mode === 'navigate' ? 'index.html' : e.request;
  e.respondWith(caches.open(C).then(async (c) => {
    const hit = await c.match(key, { ignoreSearch: true });
    const net = fetch(e.request).then((r) => { if (r.ok) c.put(key, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
