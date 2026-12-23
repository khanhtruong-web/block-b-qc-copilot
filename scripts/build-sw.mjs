// Sinh public/sw.js sau mỗi lần build, kèm danh sách file của đúng bản build đó.
// Nhờ vậy lần mở đầu tiên đã tải đủ app để ra công trường dùng khi mất mạng.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const web = (f, root, base) => base + f.slice(root.length).split('\\').join('/');

const chunks = walk('.next/static')
  .filter((f) => /\.(js|css|woff2?)$/.test(f))
  .map((f) => web(f, '.next/static', '/_next/static'));
const fonts = walk('public/fonts').filter((f) => f.endsWith('.woff2')).map((f) => web(f, 'public', ''));
const core = ['/', '/manifest.json', '/icon-192.png', '/pdfjs/pdf.worker.min.mjs', ...fonts, ...chunks];
// Ảnh từng trang tài liệu (public/std/p, 30 MB) không tải trước: app tải khi bấm và giữ trong IndexedDB
const extra = ['/icon-512.png', '/apple-touch-icon.png', '/icon.svg', ...walk('public/std').filter((f) => f.endsWith('.json')).map((f) => web(f, 'public', '')), ...walk('public/pdfjs').map((f) => web(f, 'public', '')).filter((f) => !/worker|LICENSE/.test(f))];
const template = readFileSync('scripts/sw.template.js', 'utf8');
const id = createHash('sha256').update(JSON.stringify([core, extra, template, readFileSync('.next/BUILD_ID', 'utf8')])).digest('hex').slice(0, 12);
writeFileSync('public/sw.js', template.replace('__ID__', id).replace('__CORE__', JSON.stringify(core)).replace('__EXTRA__', JSON.stringify(extra)));
console.log(`sw.js ${id}: ${core.length} file chính, ${extra.length} file phụ`);
