// Chép pdf.js (đọc PDF), tesseract (đọc chữ trên ảnh tag) và zxing (đọc mã QR) vào public để dùng được cả khi mất mạng.
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const from = 'node_modules/pdfjs-dist';
const to = 'public/pdfjs';
rmSync(to, { recursive: true, force: true });
mkdirSync(`${to}/wasm`, { recursive: true });
cpSync(`${from}/legacy/build/pdf.worker.min.mjs`, `${to}/pdf.worker.min.mjs`);
cpSync(`${from}/standard_fonts`, `${to}/standard_fonts`, { recursive: true });
for (const f of ['openjpeg.wasm', 'jbig2.wasm', 'qcms_bg.wasm']) cpSync(`${from}/wasm/${f}`, `${to}/wasm/${f}`);

const ocr = 'public/ocr';
rmSync(ocr, { recursive: true, force: true });
mkdirSync(ocr, { recursive: true });
cpSync('node_modules/tesseract.js/dist/worker.min.js', `${ocr}/worker.min.js`);
cpSync('node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', `${ocr}/tesseract-core-simd-lstm.wasm.js`);
cpSync('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', `${ocr}/eng.traineddata.gz`);
cpSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', `${ocr}/zxing_reader.wasm`);
