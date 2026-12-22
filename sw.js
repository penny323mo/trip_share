// 離線都開到：有網就攞最新，冇網（或者太慢）就用上次存低嗰份
const PREFIX = 'trip-share-', CACHE = PREFIX + 'v8';
const FILES = ['./', './index.html', './manifest.webmanifest', './apple-touch-icon.png', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {   // 淨係清自己嘅舊快取，唔掂同一網址下其他 project
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await cache.match('./index.html') : undefined);
    const net = fetch(req.url, { cache: 'no-cache' });   // 唔好用瀏覽器 10 分鐘內嘅舊版
    e.waitUntil(net.then(res => res.ok ? cache.put(req, res.clone()) : null).catch(() => {}));
    if (!saved) return net;
    net.catch(() => {});
    const slow = new Promise(r => setTimeout(r, 4000));
    const res = await Promise.race([net.catch(() => null), slow]);
    return res && res.ok ? res : saved;
  })());
});
