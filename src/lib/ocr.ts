/** Đọc chữ và mã QR ngay trên máy. Bộ đọc chữ nằm ở public/ocr, tải một lần rồi dùng được khi mất mạng. */
import type { Worker } from 'tesseract.js';

const FILES = ['/ocr/worker.min.js', '/ocr/tesseract-core-simd-lstm.wasm.js', '/ocr/eng.traineddata.gz', '/ocr/zxing_reader.wasm'];

/** Tải sẵn khi còn mạng, để ra công trường mở máy ảnh là đọc được */
export async function preloadOcr(): Promise<void> {
  const link = (navigator as { connection?: { saveData?: boolean } }).connection;
  if (!navigator.onLine || link?.saveData || !navigator.serviceWorker?.controller) return;
  for (const f of FILES) await fetch(f).then((r) => r.arrayBuffer());
}

let worker: Promise<Worker> | null = null;

function engine(): Promise<Worker> {
  worker ??= (async () => {
    const { createWorker, PSM, OEM } = await import('tesseract.js');
    const at = (f: string) => new URL(f, location.origin).href;
    const w = await createWorker('eng', OEM.LSTM_ONLY, { workerPath: at(FILES[0]), corePath: at(FILES[1]), langPath: at('/ocr'), workerBlobURL: false, cacheMethod: 'none' });
    await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-./"()<>= ', debug_file: '/dev/null' });
    return w;
  })();
  worker.catch(() => {
    worker = null;
  });
  return worker;
}

/** Chia cho nền tại chỗ: xoá bóng đổ và vệt nắng trên ống tròn, chữ còn lại đen trên trắng */
function flatten(gray: Uint8ClampedArray, w: number, h: number): void {
  const cell = Math.max(8, Math.round(Math.max(w, h) / 40));
  const gw = Math.ceil(w / cell);
  const gh = Math.ceil(h / cell);
  const top = new Float32Array(gw * gh);
  for (let y = 0; y < h; y++)
    for (let x = 0, g = Math.floor(y / cell) * gw; x < w; x++) {
      const i = g + Math.floor(x / cell);
      const v = gray[y * w + x];
      if (v > top[i]) top[i] = v;
    }
  const soft = top.map((_, i) => {
    const cx = i % gw;
    const cy = (i - cx) / gw;
    let sum = 0;
    let n = 0;
    for (let y = Math.max(0, cy - 1); y <= Math.min(gh - 1, cy + 1); y++)
      for (let x = Math.max(0, cx - 1); x <= Math.min(gw - 1, cx + 1); x++) {
        sum += top[y * gw + x];
        n++;
      }
    return sum / n;
  });
  for (let y = 0; y < h; y++) {
    const fy = Math.max(0, Math.min(gh - 1.001, y / cell - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(gh - 1, y0 + 1);
    for (let x = 0; x < w; x++) {
      const fx = Math.max(0, Math.min(gw - 1.001, x / cell - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(gw - 1, x0 + 1);
      const tx = fx - x0;
      const ty = fy - y0;
      const bg = (soft[y0 * gw + x0] * (1 - tx) + soft[y0 * gw + x1] * tx) * (1 - ty) + (soft[y1 * gw + x0] * (1 - tx) + soft[y1 * gw + x1] * tx) * ty;
      gray[y * w + x] = (gray[y * w + x] / Math.max(40, bg)) * 255;
    }
  }
}

/** Cắt vùng chọn, xoay thẳng, phóng lên cỡ máy đọc tốt nhất rồi làm phẳng nền */
function prepare(src: ImageBitmap, box: [number, number, number, number], deg: number): HTMLCanvasElement {
  const [x0, y0, x1, y1] = box;
  const w = Math.max(8, x1 - x0);
  const h = Math.max(8, y1 - y0);
  const k = Math.max(0.3, Math.min(3, 1300 / Math.max(w, h)));
  const c = document.createElement('canvas');
  const side = Math.abs(Math.round(deg / 90)) % 2 === 1;
  c.width = Math.round((side ? h : w) * k);
  c.height = Math.round((side ? w : h) * k);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#999';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.translate(c.width / 2, c.height / 2);
  g.rotate((deg * Math.PI) / 180);
  g.drawImage(src, x0, y0, w, h, (-w * k) / 2, (-h * k) / 2, w * k, h * k);
  const d = g.getImageData(0, 0, c.width, c.height);
  const gray = new Uint8ClampedArray(c.width * c.height);
  for (let i = 0; i < gray.length; i++) gray[i] = (d.data[i * 4] * 77 + d.data[i * 4 + 1] * 150 + d.data[i * 4 + 2] * 29) >> 8;
  flatten(gray, c.width, c.height);
  for (let i = 0; i < gray.length; i++) d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = gray[i];
  g.putImageData(d, 0, 0);
  return c;
}

/** Lượng chữ trông như mã số: dùng để biết đang đọc đúng chiều hay ngược chiều */
function codeLike(text: string): number {
  return (text.match(/[A-Z0-9][A-Z0-9\-./"()]{4,}/g) ?? []).filter((t) => (t.match(/\d/g) ?? []).length >= 3).reduce((n, t) => n + t.length, 0);
}

/**
 * Tag có thể treo ngược, dựng đứng hoặc hơi xiên: đọc bốn chiều, rồi nắn thêm vài độ ở chiều có nhiều mã số nhất.
 * rate() trả 0–1, từ 1 trở lên là đã chắc nên dừng luôn.
 */
export async function readLabel(src: ImageBitmap, box: [number, number, number, number], rate: (text: string) => number, onStep: (done: number, total: number) => void, stop: () => boolean): Promise<string> {
  const w = await engine();
  const wide = box[2] - box[0] >= box[3] - box[1];
  let best = { text: '', turn: 0, score: -1 };
  let done = 0;
  const pass = async (turn: number, skew: number): Promise<boolean> => {
    if (stop()) return true;
    onStep(++done, 8);
    const { data } = await w.recognize(prepare(src, box, turn + skew));
    const text = data.text.replace(/\s*\n\s*/g, ' ').trim();
    const sure = rate(text);
    const score = sure * 1000 + codeLike(text);
    if (score > best.score) best = { text, turn, score };
    return sure >= 1;
  };
  for (const turn of wide ? [0, 180, 90, 270] : [90, 270, 0, 180]) if (await pass(turn, 0)) return best.text;
  const turn = best.turn;
  for (const skew of [3, -3, 6, -6]) if (await pass(turn, skew)) return best.text;
  // Chữ viết tay hoặc dập nổi ra toàn ký tự rời: trả rỗng, để người kiểm gõ tay
  return best.score > 0 ? best.text : '';
}

let qrReady = false;

/** Đọc được mã QR trên ảnh chụp cả tờ A3, không cần đưa máy sát khung tên */
export async function readQr(src: ImageBitmap): Promise<string[]> {
  const { prepareZXingModule, readBarcodes } = await import('zxing-wasm/reader');
  if (!qrReady) {
    prepareZXingModule({ overrides: { locateFile: (f: string) => `/ocr/${f}` } });
    qrReady = true;
  }
  const k = Math.min(1, 4000 / Math.max(src.width, src.height));
  const c = document.createElement('canvas');
  c.width = Math.round(src.width * k);
  c.height = Math.round(src.height * k);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(src, 0, 0, c.width, c.height);
  const found = await readBarcodes(g.getImageData(0, 0, c.width, c.height), { formats: ['QRCode'], tryHarder: true, tryRotate: true, maxNumberOfSymbols: 3 });
  return found.filter((r) => r.isValid && r.text).map((r) => r.text);
}
