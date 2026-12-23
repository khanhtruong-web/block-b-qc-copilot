/* Sinh tự động bởi scripts/build-sw.mjs, không sửa tay file public/sw.js */
const CACHE = 'bbqc-__ID__';
const CORE = __CORE__;
const EXTRA = __EXTRA__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      await cache.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })));
      await Promise.allSettled(EXTRA.map((u) => cache.add(u)));
    })
  );
});

// Bản mới chỉ thay bản cũ khi người dùng bấm "Cập nhật", tránh đổi app giữa lúc đang kiểm
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') {
    if (url.pathname !== '/') return;
    // Sóng yếu ngoài giàn: mở từ máy ngay, không chờ mạng
    event.respondWith(caches.match('/').then((c) => c || fetch(req)));
    return;
  }
  event.respondWith(caches.match(req, { ignoreSearch: url.pathname.startsWith('/_next/static/') }).then((c) => c || fetch(req)));
});
