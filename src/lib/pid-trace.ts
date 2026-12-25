/**
 * Đọc nét vẽ của tờ P&ID từ danh sách lệnh vẽ PDF.
 * Bản CAD của dự án vẽ ống bằng đa giác dẹt tô kín (nét đậm) còn ký hiệu van, khung, dây tín hiệu bằng nét mảnh,
 * nên phải phân biệt hai loại đó mới lần được đường ống.
 */

/** Đoạn thẳng trên P&ID, toạ độ point, gốc trên-trái */
export interface PidLine {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** màu nét, chữ thường */
  c: string;
  /** bề dày nét, point */
  lw: number;
  /** nét đậm vẽ bằng đa giác tô kín */
  solid: boolean;
  /** nét đứt: hai gói thử trùng màu thường phân biệt nhau bằng nét liền và nét đứt */
  dash?: boolean;
}

interface OpList {
  fnArray: number[];
  argsArray: unknown[];
}

type M = number[];

const mul = (a: M, b: M): M => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

const MIN_LEN = 2.5;
/** đa giác dẹt hơn mức này là một nét đậm */
const MAX_THICK = 3.4;

/** Đa giác dài và dẹt thì trả về trục giữa của nó */
function spine(p: number[]): { x0: number; y0: number; x1: number; y1: number; t: number } | null {
  let a = 0;
  let b = 0;
  let far = 0;
  for (let i = 0; i < p.length; i += 2)
    for (let j = i + 2; j < p.length; j += 2) {
      const d = Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1]);
      if (d > far) [far, a, b] = [d, i, j];
    }
  if (far < MIN_LEN) return null;
  const ux = (p[b] - p[a]) / far;
  const uy = (p[b + 1] - p[a + 1]) / far;
  let thick = 0;
  const ends = [
    { x: 0, y: 0, n: 0 },
    { x: 0, y: 0, n: 0 },
  ];
  const seen = new Set<string>();
  for (let i = 0; i < p.length; i += 2) {
    const s = (p[i] - p[a]) * ux + (p[i + 1] - p[a + 1]) * uy;
    thick = Math.max(thick, Math.abs(-(p[i] - p[a]) * uy + (p[i + 1] - p[a + 1]) * ux));
    const k = `${Math.round(p[i] * 10)},${Math.round(p[i + 1] * 10)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const e = ends[s < far / 2 ? 0 : 1];
    e.x += p[i];
    e.y += p[i + 1];
    e.n++;
  }
  if (thick > MAX_THICK || thick * 2 > far || !ends[0].n || !ends[1].n) return null;
  return { x0: ends[0].x / ends[0].n, y0: ends[0].y / ends[0].n, x1: ends[1].x / ends[1].n, y1: ends[1].y / ends[1].n, t: thick };
}

export function createPidTracer(OPS: Record<string, number>, base: number[]): { step: (i: number, list: OpList) => void; lines: PidLine[] } {
  const FILL = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const STROKE = new Set([OPS.stroke, OPS.closeStroke]);
  let m: M = base.slice();
  let color = '#000000';
  let fill = '#000000';
  let lw = 1;
  let dash = false;
  const stack: { m: M; color: string; fill: string; lw: number; dash: boolean }[] = [];
  const lines: PidLine[] = [];
  let last = -1;

  const path = (paint: number, d: ArrayLike<number>) => {
    const solid = FILL.has(paint);
    if (!solid && !STROKE.has(paint)) return;
    const scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
    const parts: number[][] = [];
    const segs: [number, number, number, number][] = [];
    let [x, y, sx, sy] = [0, 0, 0, 0];
    let curved = false;
    const at = (px: number, py: number): [number, number] => [m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]];
    for (let k = 0; k < d.length; ) {
      const op = d[k++];
      if (op === 0) {
        x = sx = d[k++];
        y = sy = d[k++];
        parts.push([...at(x, y)]);
      } else if (op === 1 || op === 4) {
        const nx = op === 1 ? d[k++] : sx;
        const ny = op === 1 ? d[k++] : sy;
        const [x0, y0] = at(x, y);
        const [x1, y1] = at(nx, ny);
        if (op === 1) parts.at(-1)?.push(x1, y1);
        segs.push([x0, y0, x1, y1]);
        x = nx;
        y = ny;
      } else if (op === 2 || op === 3) {
        curved = true;
        k += op === 2 ? 6 : 4;
        x = d[k - 2];
        y = d[k - 1];
      } else break;
    }
    if (solid) {
      // Hình tô có nét cong là chấm tròn, mũi tên, chữ: không phải ống
      if (curved) return;
      // Ống gấp khúc: mỗi đoạn thẳng là hai tam giác nối nhau, cả đường nằm trong một lệnh vẽ
      const triangles = parts.length > 1 && parts.length % 2 === 0 && parts.every((q) => q.length === 6);
      const legs = triangles ? parts.filter((_, i) => i % 2 === 0).map((q, i) => [...q, ...parts[i * 2 + 1]]) : parts.filter((q) => q.length <= 24);
      for (const leg of legs) {
        const s = spine(leg);
        if (s) lines.push({ x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y1, c: fill, lw: s.t, solid: true });
      }
      return;
    }
    for (const [x0, y0, x1, y1] of segs) if (Math.abs(x1 - x0) + Math.abs(y1 - y0) > MIN_LEN) lines.push({ x0, y0, x1, y1, c: color, lw: lw * scale, solid: false, ...(dash ? { dash } : {}) });
  };

  const step = (i: number, list: OpList) => {
    if (i <= last) return;
    last = i;
    const fn = list.fnArray[i];
    const args = list.argsArray[i] as unknown[] | null;
    if (fn === OPS.save) stack.push({ m, color, fill, lw, dash });
    else if (fn === OPS.restore || fn === OPS.paintFormXObjectEnd) {
      const p = stack.pop();
      if (p) ({ m, color, fill, lw, dash } = p);
    } else if (fn === OPS.transform) m = mul(m, args as M);
    else if (fn === OPS.paintFormXObjectBegin) {
      stack.push({ m, color, fill, lw, dash });
      if (args?.[0]) m = mul(m, args[0] as M);
    } else if (fn === OPS.setLineWidth) lw = (args as number[])[0];
    else if (fn === OPS.setDash) dash = Boolean((args as [ArrayLike<number>])[0]?.length);
    else if (fn === OPS.setStrokeRGBColor) color = String((args as string[])[0]).toLowerCase();
    else if (fn === OPS.setFillRGBColor) fill = String((args as string[])[0]).toLowerCase();
    else if (fn === OPS.constructPath) {
      const d = (args?.[1] as ArrayLike<number>[] | undefined)?.[0];
      if (d && typeof d.length === 'number') path(args![0] as number, d);
    }
  };
  return { step, lines };
}
