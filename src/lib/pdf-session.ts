/**
 * Phiên làm việc với PDF, tối ưu cho điện thoại:
 *  - Đọc thẳng từ Blob theo từng khoảng byte, không nạp cả file 40 MB vào RAM.
 *  - Giữ đúng một tài liệu đang mở.
 *  - Dựng ảnh và lấy nét vẽ (để tìm đầu đường dẫn) trong cùng một lượt.
 */
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { Seg, Tok } from '@/lib/iso-parser';
import { PidLine, createPidTracer } from '@/lib/pid-trace';

type PdfJs = typeof import('pdfjs-dist');

export interface PositionedItem {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PageText {
  page: number;
  w: number;
  h: number;
  /** toạ độ gốc PDF (y hướng lên), dùng cho các bảng biểu mẫu */
  items: PositionedItem[];
  /** toạ độ màn hình (y hướng xuống), dùng cho bản vẽ */
  toks: Tok[];
}

let libPromise: Promise<PdfJs> | null = null;

export function getPdfJs(): Promise<PdfJs> {
  if (!libPromise) {
    libPromise = import('pdfjs-dist/legacy/build/pdf.mjs').then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
      return lib as unknown as PdfJs;
    });
  }
  return libPromise;
}

const CHUNK = 256 * 1024;

export async function openPdf(blob: Blob): Promise<PDFDocumentProxy> {
  const lib = await getPdfJs();
  class BlobTransport extends lib.PDFDataRangeTransport {
    requestDataRange(begin: number, end: number) {
      blob
        .slice(begin, end)
        .arrayBuffer()
        .then((buf) => this.onDataRange(begin, new Uint8Array(buf)));
    }
  }
  const head = new Uint8Array(await blob.slice(0, CHUNK).arrayBuffer());
  const range = new BlobTransport(blob.size, head);
  return lib.getDocument({
    range,
    rangeChunkSize: CHUNK,
    disableAutoFetch: true,
    disableStream: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
    wasmUrl: '/pdfjs/wasm/',
    verbosity: 0,
  }).promise;
}

let current: { id: string; doc: Promise<PDFDocumentProxy> } | null = null;

/** Mở (hoặc dùng lại) tài liệu của một gói */
export function sessionFor(packId: string, load: () => Promise<Blob | null>): Promise<PDFDocumentProxy | null> {
  if (current?.id === packId) return current.doc;
  closeSession();
  return load().then((blob) => {
    if (!blob) return null;
    if (current?.id === packId) return current.doc;
    const doc = openPdf(blob);
    current = { id: packId, doc };
    doc.catch(() => {
      if (current?.doc === doc) current = null;
    });
    return doc;
  });
}

export function closeSession(): void {
  const old = current;
  current = null;
  old?.doc.then((d) => d.loadingTask.destroy()).catch(() => undefined);
}

export async function readPageText(page: PDFPageProxy): Promise<PageText> {
  const vp = page.getViewport({ scale: 1 });
  const v = vp.transform;
  const tc = await page.getTextContent();
  const items: PositionedItem[] = [];
  const toks: Tok[] = [];
  for (const it of tc.items) {
    if (!('str' in it) || !it.str.trim()) continue;
    const t = it.transform as number[];
    items.push({ str: it.str, x: t[4], y: t[5], w: it.width || 0, h: it.height || 0 });
    const a = v[0] * t[0] + v[2] * t[1];
    const b = v[1] * t[0] + v[3] * t[1];
    toks.push({
      s: it.str.trim(),
      x: v[0] * t[4] + v[2] * t[5] + v[4],
      y: v[1] * t[4] + v[3] * t[5] + v[5],
      w: it.width || 0,
      h: Math.hypot(t[2], t[3]),
      a: Math.round((Math.atan2(-b, a) * 180) / Math.PI),
    });
  }
  return { page: page.pageNumber, w: vp.width, h: vp.height, items, toks };
}

interface OpList {
  fnArray: number[];
  argsArray: unknown[];
}

/** Đi theo danh sách lệnh vẽ, chỉ giữ các đoạn thẳng đủ dài để làm đường dẫn / khung / cờ đỏ */
function createTracer(OPS: Record<string, number>, base: number[]) {
  type M = number[];
  const mul = (a: M, b: M): M => [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
  let m: M = base.slice();
  let color = '#000000';
  let lw = 1;
  const stack: { m: M; color: string; lw: number }[] = [];
  const segs: Seg[] = [];
  let last = -1;

  const step = (i: number, list: OpList) => {
    if (i <= last) return;
    last = i;
    const fn = list.fnArray[i];
    const args = list.argsArray[i] as unknown[] | null;
    if (fn === OPS.save) stack.push({ m, color, lw });
    else if (fn === OPS.restore || fn === OPS.paintFormXObjectEnd) {
      const p = stack.pop();
      if (p) ({ m, color, lw } = p);
    } else if (fn === OPS.transform) m = mul(m, args as M);
    else if (fn === OPS.paintFormXObjectBegin) {
      stack.push({ m, color, lw });
      if (args?.[0]) m = mul(m, args[0] as M);
    } else if (fn === OPS.setLineWidth) lw = (args as number[])[0];
    else if (fn === OPS.setStrokeRGBColor) color = String((args as string[])[0]);
    else if (fn === OPS.constructPath) {
      const d = (args?.[1] as ArrayLike<number>[] | undefined)?.[0];
      if (!d || typeof d.length !== 'number') return;
      const scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
      let x = 0;
      let y = 0;
      let sx = 0;
      let sy = 0;
      for (let k = 0; k < d.length; ) {
        const op = d[k++];
        if (op === 0) {
          x = sx = d[k++];
          y = sy = d[k++];
        } else if (op === 1 || op === 4) {
          const nx = op === 1 ? d[k++] : sx;
          const ny = op === 1 ? d[k++] : sy;
          const x0 = m[0] * x + m[2] * y + m[4];
          const y0 = m[1] * x + m[3] * y + m[5];
          const x1 = m[0] * nx + m[2] * ny + m[4];
          const y1 = m[1] * nx + m[3] * ny + m[5];
          // Cánh mũi tên của đường dẫn dài 2,2 pt: bỏ mất thì không biết callout chỉ vào đâu
          if (Math.abs(x1 - x0) + Math.abs(y1 - y0) > 2) segs.push({ x0, y0, x1, y1, c: color, lw: lw * scale });
          x = nx;
          y = ny;
        } else if (op === 2) {
          k += 6;
          x = d[k - 2];
          y = d[k - 1];
        } else if (op === 3) {
          k += 4;
          x = d[k - 2];
          y = d[k - 1];
        } else break;
      }
    }
  };
  return { step, segs };
}

export interface RenderedPage {
  blob: Blob;
  /** kích thước trang, point */
  w: number;
  h: number;
  /** nét vẽ của tờ ISO */
  segs: Seg[];
  /** nét vẽ của tờ P&ID, gồm cả ống vẽ bằng mảng tô */
  lines: PidLine[];
}

/** Cạnh dài tối đa của ảnh dựng sẵn. 4096 nằm đúng giới hạn texture GPU điện thoại, đọc chữ BOM rõ hơn */
export const MAX_SIDE = 4096;

export async function renderPage(page: PDFPageProxy, opts: { maxSide?: number; trace?: 'ISO' | 'PID' } = {}): Promise<RenderedPage> {
  const lib = await getPdfJs();
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(3, (opts.maxSide ?? MAX_SIDE) / Math.max(base.width, base.height));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const OPS = lib.OPS as unknown as Record<string, number>;
  const iso = opts.trace === 'ISO' ? createTracer(OPS, base.transform) : null;
  const pid = opts.trace === 'PID' ? createPidTracer(OPS, base.transform) : null;
  const tracer = iso ?? pid;
  /** nét vẽ lạ làm hỏng bước lần nét thì thôi lần, trang vẫn phải vẽ ra được */
  let tracing = Boolean(tracer);
  try {
    await page.render({
      canvas,
      viewport,
      background: '#ffffff',
      ...(tracer
        ? {
            operationsFilter: ((i: number, list: OpList) => {
              try {
                if (tracing) tracer.step(i, list);
              } catch {
                tracing = false;
              }
              return true;
            }) as unknown as (index: number) => boolean,
          }
        : {}),
    }).promise;
    const blob = await toBlob(canvas);
    return { blob, w: base.width, h: base.height, segs: (tracing && iso?.segs) || [], lines: (tracing && pid?.lines) || [] };
  } finally {
    canvas.width = canvas.height = 0;
    page.cleanup();
  }
}

/** Chỉ lần nét của tờ ISO, không dựng ảnh: cho gói do bản app trước đọc */
export async function traceIso(page: PDFPageProxy): Promise<Seg[]> {
  const lib = await getPdfJs();
  const list = (await page.getOperatorList()) as unknown as OpList;
  const t = createTracer(lib.OPS as unknown as Record<string, number>, page.getViewport({ scale: 1 }).transform);
  try {
    for (let i = 0; i < list.fnArray.length; i++) t.step(i, list);
    return t.segs;
  } catch {
    return [];
  } finally {
    page.cleanup();
  }
}

/** Chỉ lần nét của tờ P&ID, không dựng ảnh: cho gói đã có ảnh từ bản app trước */
export async function tracePid(page: PDFPageProxy): Promise<PidLine[]> {
  const lib = await getPdfJs();
  const list = (await page.getOperatorList()) as unknown as OpList;
  const t = createPidTracer(lib.OPS as unknown as Record<string, number>, page.getViewport({ scale: 1 }).transform);
  try {
    for (let i = 0; i < list.fnArray.length; i++) t.step(i, list);
    return t.lines;
  } catch {
    return [];
  } finally {
    page.cleanup();
  }
}

/**
 * Vẽ nét trực tiếp từ vector PDF cho đúng vùng khung nhìn khi zoom sâu (> 2.6x) để chữ không bao giờ bị vỡ.
 */
export async function renderRegion(
  packId: string,
  loadPdf: () => Promise<Blob | null>,
  pageNo: number,
  rect: [number, number, number, number],
  pixelW: number,
  pixelH: number,
  signal: AbortSignal
): Promise<{ canvas: HTMLCanvasElement; box: [number, number, number, number]; scale: number } | null> {
  if (signal.aborted) return null;
  const doc = await sessionFor(packId, loadPdf);
  if (!doc || signal.aborted) return null;
  const page = await doc.getPage(pageNo);
  if (signal.aborted) {
    page.cleanup();
    return null;
  }
  const base = page.getViewport({ scale: 1 });
  const rx0 = Math.max(0, Math.min(base.width, rect[0]));
  const ry0 = Math.max(0, Math.min(base.height, rect[1]));
  const rx1 = Math.max(rx0 + 1, Math.min(base.width, rect[2]));
  const ry1 = Math.max(ry0 + 1, Math.min(base.height, rect[3]));
  const rw = rx1 - rx0;
  const rh = ry1 - ry0;
  const maxDim = 2048;
  const scale = Math.min(10, pixelW / rw, pixelH / rh, maxDim / rw, maxDim / rh);
  const cw = Math.max(1, Math.round(rw * scale));
  const ch = Math.max(1, Math.round(rh * scale));
  const viewport = page.getViewport({ scale, offsetX: -rx0 * scale, offsetY: -ry0 * scale });
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const task = page.render({ canvas, viewport, background: '#ffffff' });
  const onAbort = () => {
    try {
      task.cancel();
    } catch {}
  };
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    await task.promise;
    if (signal.aborted) {
      canvas.width = canvas.height = 0;
      return null;
    }
    return { canvas, box: [rx0, ry0, rx1, ry1], scale };
  } catch {
    canvas.width = canvas.height = 0;
    return null;
  } finally {
    signal.removeEventListener('abort', onAbort);
    page.cleanup();
  }
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Không tạo được ảnh bản vẽ'))), type, quality);
  });
}

async function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const b = await encode(canvas, 'image/webp', 0.9);
  if (b.type === 'image/webp' || b.size < 1_100_000) return b;
  // Safari không mã hoá được WebP và trả về PNG; trang nhiều ảnh thì JPEG nhẹ hơn hẳn
  const j = await encode(canvas, 'image/jpeg', 0.9);
  return j.size < b.size ? j : b;
}
