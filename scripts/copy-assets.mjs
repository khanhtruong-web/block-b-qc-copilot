// Chép pdf.js (đọc PDF) vào public để dùng được cả khi mất mạng.
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const from = 'node_modules/pdfjs-dist';
const to = 'public/pdfjs';
rmSync(to, { recursive: true, force: true });
mkdirSync(`${to}/wasm`, { recursive: true });
cpSync(`${from}/legacy/build/pdf.worker.min.mjs`, `${to}/pdf.worker.min.mjs`);
cpSync(`${from}/standard_fonts`, `${to}/standard_fonts`, { recursive: true });
for (const f of ['openjpeg.wasm', 'jbig2.wasm', 'qcms_bg.wasm']) cpSync(`${from}/wasm/${f}`, `${to}/wasm/${f}`);

rmSync('public/ocr', { recursive: true, force: true });
