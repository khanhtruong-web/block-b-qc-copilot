/**
 * Xử lý & đóng dấu ảnh hiện trường sắc nét, giữ đúng tỉ lệ khung hình gốc (không cắt xén).
 * Hỗ trợ đóng dấu đồng hồ, ngày/thứ, GPS, Test Pack, ISO/Vị trí, loại Punch (Cat A/B/C), đội & ghi chú.
 */

export interface PhotoStamp {
  capturedAt?: Date;
  gps?: string;
  projectLine?: string;
  locationLine?: string;
  punchCat?: 'A' | 'B' | 'C';
  teamLine?: string;
  inspector?: string;
  note?: string;
}

const DAYS_EN = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
const two = (n: number) => String(n).padStart(2, '0');

export function formatStampClock(d = new Date()): { time: string; dateStr: string } {
  return {
    time: `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`,
    dateStr: `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} ${DAYS_EN[d.getDay()]}`,
  };
}

/** Ảnh 12–48 MP của điện thoại nặng 4–10 MB: giữ tối đa 2048px, JPEG 0.88 để vẫn đọc rõ tem ron, đầu bulong */
export async function shrink(file: Blob, side = 2048, quality = 0.88): Promise<Blob> {
  let b: ImageBitmap;
  try {
    b = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    b = await createImageBitmap(file);
  }
  const k = Math.min(1, side / Math.max(b.width, b.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(b.width * k));
  c.height = Math.max(1, Math.round(b.height * k));
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(b, 0, 0, c.width, c.height);
  }
  b.close();
  return new Promise((resolve, reject) =>
    c.toBlob((x) => (x ? resolve(x) : reject(new Error('Không nén được ảnh'))), 'image/jpeg', quality)
  );
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth) {
      cur = test;
    } else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  // Nếu chữ cuối vẫn vượt khung thì cắt gọn có dấu …
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    if (last !== lines[maxLines - 1]) lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

const PUNCH_BG: Record<'A' | 'B' | 'C', string> = {
  A: '#DC2626',
  B: '#D97706',
  C: '#0284C7',
};

/**
 * Đóng dấu thời gian, GPS, vị trí ISO, loại Punch và ghi chú lên ảnh.
 * Luôn giữ nguyên tỉ lệ gốc (không cắt khung hình), độ phân giải sắc nét đến 2048px.
 */
export async function stampPhoto(
  source: Blob | HTMLVideoElement,
  stamp: PhotoStamp,
  opts: { maxSide?: number; quality?: number; burnStamp?: boolean } = {}
): Promise<{ blob: Blob; width: number; height: number }> {
  const maxSide = opts.maxSide ?? 2048;
  const quality = opts.quality ?? 0.9;
  const burn = opts.burnStamp ?? true;

  let srcW = 0;
  let srcH = 0;
  let bitmap: ImageBitmap | null = null;

  if (source instanceof Blob) {
    try {
      bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
    } catch {
      bitmap = await createImageBitmap(source);
    }
    srcW = bitmap.width;
    srcH = bitmap.height;
  } else {
    srcW = source.videoWidth;
    srcH = source.videoHeight;
  }

  if (!srcW || !srcH) {
    bitmap?.close();
    throw new Error('Khung hình camera chưa sẵn sàng');
  }

  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) {
    bitmap?.close();
    throw new Error('Không tạo được khung vẽ ảnh');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (bitmap) {
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
  } else {
    ctx.drawImage(source as HTMLVideoElement, 0, 0, w, h);
  }

  if (burn) {
    const base = Math.max(11, Math.min(28, Math.round(Math.min(w, h) * 0.021)));
    const pad = Math.round(base * 1.1);
    const { time, dateStr } = formatStampClock(stamp.capturedAt ?? new Date());

    // Dải chuyển sắc đen mờ ở mép dưới giúp chữ luôn rõ nét trên mọi nền sáng/chói
    const gradH = Math.round(Math.max(h * 0.3, base * 13));
    const grad = ctx.createLinearGradient(0, h - gradH, 0, h);
    grad.addColorStop(0, 'rgba(7, 13, 25, 0)');
    grad.addColorStop(0.55, 'rgba(7, 13, 25, 0.45)');
    grad.addColorStop(1, 'rgba(7, 13, 25, 0.82)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, h - gradH, w, gradH);

    ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = Math.max(2, Math.round(base * 0.25));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1;

    // 1. Góc dưới phải: Đồng hồ lớn + Ngày vàng + GPS + Gói/ISO + Đội + Inspector (giống Timestamp Camera)
    const rightLines: string[] = [];
    if (stamp.gps) rightLines.push(stamp.gps);
    if (stamp.projectLine) rightLines.push(stamp.projectLine);
    if (stamp.locationLine) rightLines.push(stamp.locationLine);
    if (stamp.teamLine) rightLines.push(stamp.teamLine);
    if (stamp.inspector) rightLines.push(`Inspector: ${stamp.inspector}`);

    const metaSize = Math.max(10, Math.round(base * 0.92));
    const metaLH = Math.round(metaSize * 1.32);
    const dateSize = Math.round(base * 1.08);
    const timeSize = Math.round(base * 2.35);

    ctx.textAlign = 'right';
    let ry = h - pad;

    ctx.font = `700 ${metaSize}px Arial, Helvetica, sans-serif`;
    ctx.fillStyle = '#F8FAFC';
    for (let i = rightLines.length - 1; i >= 0; i--) {
      ctx.fillText(rightLines[i], w - pad, ry, Math.round(w * 0.56));
      ry -= metaLH;
    }

    ry -= Math.round(base * 0.22);
    ctx.font = `700 ${dateSize}px Arial, Helvetica, sans-serif`;
    ctx.fillStyle = '#FBBF24';
    ctx.fillText(dateStr, w - pad, ry);
    ry -= Math.round(dateSize * 1.25);

    ctx.font = `700 ${timeSize}px Arial, Helvetica, sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(time, w - pad, ry);

    // 2. Góc dưới trái: Nhãn Punch Cat (nếu có) + Ghi chú hiện trường (note)
    const leftMaxW = Math.round(w * 0.44);
    let ly = h - pad;
    ctx.textAlign = 'left';

    const noteText = stamp.note?.trim();
    if (noteText) {
      const noteSize = Math.max(11, Math.round(base * 1.05));
      const noteLH = Math.round(noteSize * 1.35);
      ctx.font = `700 ${noteSize}px Arial, Helvetica, sans-serif`;
      const wrapped = wrapLines(ctx, noteText, leftMaxW, 3);
      ctx.fillStyle = '#FFFFFF';
      for (let i = wrapped.length - 1; i >= 0; i--) {
        ctx.fillText(wrapped[i], pad, ly);
        ly -= noteLH;
      }
      ly -= Math.round(base * 0.35);
    }

    if (stamp.punchCat) {
      const badgeText = `PUNCH CAT ${stamp.punchCat}`;
      const badgeSize = Math.max(11, Math.round(base * 0.95));
      ctx.font = `700 ${badgeSize}px Arial, Helvetica, sans-serif`;
      const tw = ctx.measureText(badgeText).width;
      const bx = pad;
      const bw = Math.round(tw + base * 1.2);
      const bh = Math.round(badgeSize * 1.65);
      const by = ly - bh;

      ctx.save();
      ctx.shadowBlur = 0;
      ctx.fillStyle = PUNCH_BG[stamp.punchCat];
      roundRectPath(ctx, bx, by, bw, bh, Math.round(base * 0.4));
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, bx + Math.round(base * 0.6), by + bh / 2);
      ctx.restore();
    }
  }

  const blob = await new Promise<Blob>((resolve, reject) =>
    c.toBlob((x) => (x ? resolve(x) : reject(new Error('Không lưu được ảnh JPEG'))), 'image/jpeg', quality)
  );
  return { blob, width: w, height: h };
}

export function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('Không đọc được ảnh'));
    r.readAsDataURL(blob);
  });
}
