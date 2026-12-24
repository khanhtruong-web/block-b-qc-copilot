/**
 * Đường dẫn (leader) của callout trên ISO. E3D / ISODRAFT luôn vẽ liền nhau theo một thứ tự:
 * 2 cánh mũi tên chụm ở điểm thật trên ống → thân đường dẫn → khung của số vật tư (nếu có).
 * Đọc đúng thứ tự đó thì biết chắc callout nào chỉ vào đâu, không phải đoán theo nét nào nằm gần.
 */

import type { Box, Seg, Tok } from '@/lib/iso-parser';

export type Pt = [number, number];

export interface Leader {
  /** đầu mũi tên: điểm thật trên tuyến ống */
  tip: Pt;
  /** đầu nằm sát callout */
  end: Pt;
  /** mũi tên dài 3,1 pt của số mối nối và nhãn spool; mũi tên của callout vật tư dài 2,2 pt */
  round: boolean;
  /** khung chữ nhật vẽ ngay sau đường dẫn, bao số vật tư hoặc ô F.. G.. B.. */
  frame?: Box;
}

const len = (s: Seg) => Math.hypot(s.x1 - s.x0, s.y1 - s.y0);
const gap = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

/** Bốn nét liền nhau khép thành hình chữ nhật nằm ngang */
function frameAt(b: Seg[], i: number, k: number): Box | undefined {
  if (i + 3 >= b.length) return undefined;
  for (let j = 0; j < 4; j++) {
    const s = b[i + j];
    const n = b[i + ((j + 1) % 4)];
    if (gap(s.x1, s.y1, n.x0, n.y0) > 0.15 * k) return undefined;
    if (Math.abs(s.x0 - s.x1) > 0.1 * k && Math.abs(s.y0 - s.y1) > 0.1 * k) return undefined;
  }
  const q = b.slice(i, i + 4);
  return [Math.min(...q.map((s) => s.x0)), Math.min(...q.map((s) => s.y0)), Math.max(...q.map((s) => s.x0)), Math.max(...q.map((s) => s.y0))];
}

/** black: các nét đen theo đúng thứ tự vẽ trong PDF; k: tỉ lệ khổ giấy so với A3 */
export function leadersOf(black: Seg[], k = 1): Leader[] {
  const out: Leader[] = [];
  for (let i = 0; i + 2 < black.length; i++) {
    const a = black[i];
    const b = black[i + 1];
    const la = len(a);
    const lb = len(b);
    if (la < 1.6 * k || la > 3.6 * k || lb < 1.6 * k || lb > 3.6 * k) continue;
    if (gap(a.x1, a.y1, b.x0, b.y0) > 0.12 * k) continue;
    const open = gap(a.x0, a.y0, b.x1, b.y1);
    if (open < 0.3 * k || open > 1.9 * k) continue;
    const tip: Pt = [a.x1, a.y1];
    const s = black[i + 2];
    const round = gap(s.x0, s.y0, (a.x0 + b.x1) / 2, (a.y0 + b.y1) / 2) < 0.35 * k;
    if (!round && gap(s.x0, s.y0, tip[0], tip[1]) > 0.12 * k) continue;
    let j = i + 2;
    let end: Pt = [s.x1, s.y1];
    // Thân đường dẫn có thể gấp khúc
    while (j + 1 < black.length && !frameAt(black, j + 1, k)) {
      const n = black[j + 1];
      if (gap(n.x0, n.y0, end[0], end[1]) > 0.12 * k || len(n) < 0.8 * k) break;
      end = [n.x1, n.y1];
      j++;
    }
    out.push({ tip, end, round, frame: frameAt(black, j + 1, k) });
    i = j;
  }
  return out;
}

export interface Anchor {
  /** hộp chữ của callout */
  box: Box;
  /** các chữ của callout; chữ nằm trong khung của đường dẫn nào thì đó là đường dẫn của nó */
  toks: Tok[];
  /** số mối nối: bong bóng tròn, đường dẫn dừng ở mép bong bóng */
  round?: boolean;
  /** nhãn spool: dùng mũi tên dài như số mối nối nhưng khung là hình chữ nhật */
  label?: boolean;
  set: (tip: Pt) => void;
}

/** Bán kính bong bóng số mối nối */
const BUBBLE = 3.9;

/** Ghép mỗi callout với đúng một đường dẫn; trả về các callout không tìm thấy đường dẫn */
export function bindLeaders(leaders: Leader[], anchors: Anchor[], k = 1): Anchor[] {
  const free = new Set(leaders);
  const left = new Set(anchors);
  const take = (a: Anchor, l: Leader) => {
    if (!left.has(a) || !free.has(l)) return;
    a.set(l.tip);
    left.delete(a);
    free.delete(l);
  };
  // Chắc chắn nhất: khung vẽ ngay sau đường dẫn đang bao một chữ của callout
  for (const l of leaders) {
    const f = l.frame;
    if (!f || l.round) continue;
    const own = anchors.find(
      (a) =>
        !a.round &&
        !a.label &&
        a.toks.some((t) => t.x + t.w / 2 > f[0] && t.x + t.w / 2 < f[2] && t.y - t.h * 0.35 > f[1] && t.y - t.h * 0.35 < f[3])
    );
    if (own) take(own, l);
  }
  // Còn lại: đầu đường dẫn nằm sát hộp chữ nhất
  const cost = (a: Anchor, l: Leader): number => {
    if (Boolean(a.round || a.label) !== l.round) return Infinity;
    if (a.round) {
      const d = Math.abs(gap(l.end[0], l.end[1], (a.box[0] + a.box[2]) / 2, (a.box[1] + a.box[3]) / 2) - BUBBLE * k);
      return d < 1.4 * k ? d : Infinity;
    }
    const d = Math.hypot(Math.max(a.box[0] - l.end[0], 0, l.end[0] - a.box[2]), Math.max(a.box[1] - l.end[1], 0, l.end[1] - a.box[3]));
    return d < (a.label ? 4 : 3.4) * k ? d : Infinity;
  };
  const pairs: { a: Anchor; l: Leader; d: number }[] = [];
  for (const a of left)
    for (const l of free) {
      const d = cost(a, l);
      if (d < Infinity) pairs.push({ a, l, d });
    }
  for (const p of pairs.sort((x, y) => x.d - y.d)) take(p.a, p.l);
  return [...left];
}
