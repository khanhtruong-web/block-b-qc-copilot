/* Sinh tự động bởi scripts/build-sw.mjs, không sửa tay file public/sw.js */
const CACHE = 'bbqc-__ID__';
// Bộ đọc chữ và mã QR nặng 8 MB, giữ qua các bản cập nhật; đổi phiên bản tesseract hay zxing thì đổi tên này
const OCR = 'bbqc-ocr-t7-z3';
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
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== OCR).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') {
    // /?login: đi qua mạng để Vercel hỏi đăng nhập lại
    if (url.pathname !== '/' || url.search === '?login') return;
    // Sóng yếu ngoài giàn: mở từ máy ngay, không chờ mạng
    event.respondWith(caches.match('/').then((c) => c || fetch(req)));
    return;
  }
  if (url.pathname.startsWith('/ocr/')) {
    event.respondWith(
      caches.open(OCR).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok && !res.redirected) await cache.put(req, res.clone());
        return res;
      })
    );
    return;
  }
  event.respondWith(caches.match(req, { ignoreSearch: url.pathname.startsWith('/_next/static/') }).then((c) => c || fetch(req)));
});
