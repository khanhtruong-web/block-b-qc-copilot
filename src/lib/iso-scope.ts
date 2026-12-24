/**
 * Hình học tuyến ống trên ISO và phạm vi gói test: đoạn ống vẽ bằng hai tam giác tô kín,
 * phạm vi gói test tô vàng, cờ đỏ cắm ở chỗ gói test kết thúc.
 */

import type { Seg } from '@/lib/iso-parser';

type Pt = [number, number];

/** Tim của một đoạn ống thẳng */
export interface Run {
  a: Pt;
  b: Pt;
}

const gap = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

/** Điểm gần nhất trên đoạn thẳng */
export function footOn(p: Pt, r: Run): Pt {
  const dx = r.b[0] - r.a[0];
  const dy = r.b[1] - r.a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - r.a[0]) * dx + (p[1] - r.a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return [r.a[0] + dx * t, r.a[1] + dy * t];
}

export function pipeRuns(black: Seg[], k = 1): Run[] {
  const out: Run[] = [];
  for (let i = 0; i + 2 < black.length; i++) {
    const p = black[i];
    const q = black[i + 1];
    const r = black[i + 2];
    // Tam giác thứ nhất: đường chéo, cạnh dài, rồi đường chéo vẽ lại lần nữa để mở tam giác thứ hai
    if (gap(p.x0, p.y0, r.x0, r.y0) + gap(p.x1, p.y1, r.x1, r.y1) > 0.1 * k) continue;
    if (gap(p.x1, p.y1, q.x0, q.y0) > 0.1 * k) continue;
    const wide = gap(p.x0, p.y0, q.x1, q.y1);
    if (wide < 0.6 * k || wide > 2.4 * k || gap(p.x0, p.y0, p.x1, p.y1) < 2.4 * k) continue;
    const nx = (p.x0 - q.x1) / 2;
    const ny = (p.y0 - q.y1) / 2;
    out.push({ a: [q.x1 + nx, q.y1 + ny], b: [p.x1 + nx, p.y1 + ny] });
    i += 2;
  }
  return out;
}

/** Hạ một điểm xuống tuyến ống gần nhất; a là góc của dòng chữ (độ) khi chữ viết dọc theo ống */
export function onPipe(p: Pt, runs: Run[], reach: number, a?: number): Pt | undefined {
  let best: Pt | undefined;
  let low = reach;
  for (const r of runs) {
    if (a !== undefined) {
      const dir = (Math.atan2(-(r.b[1] - r.a[1]), r.b[0] - r.a[0]) * 180) / Math.PI;
      const off = Math.abs((((dir - a) % 180) + 270) % 180 - 90);
      if (off > 5) continue;
    }
    const f = footOn(p, r);
    const d = gap(p[0], p[1], f[0], f[1]);
    if (d < low) {
      low = d;
      best = f;
    }
  }
  return best;
}

export interface PackScope {
  /** vệt tô phạm vi thử của gói */
  tape: Run[];
  /** Phần ống ngoài cờ đỏ: gói test khác kiểm. Gồm cả đoạn nối từ chân cờ tới ống */
  out: Run[];
  /** Ống không tô vàng mà cũng không có cờ đỏ chặn: ranh giới gói test không rõ */
  bare: Run[];
}

/** Nét tô phạm vi thử: màu sáng, rực, bề dày từ 2 pt (vàng, xanh lá, cam, hồng…); đỏ là mũi tên và cờ */
function isMarker(s: Seg, k: number): boolean {
  if (s.lw < 2 * k) return false;
  const c = [1, 3, 5].map((i) => parseInt(s.c.slice(i, i + 2), 16));
  const top = Math.max(...c);
  return top > 200 && top - Math.min(...c) > 90 && !(c[0] > 180 && c[1] < 90 && c[2] < 90);
}

const span = (r: Run) => gap(r.a[0], r.a[1], r.b[0], r.b[1]);

function distTo(p: Pt, list: Run[]): number {
  let d = Infinity;
  for (const r of list) {
    const f = footOn(p, r);
    d = Math.min(d, gap(p[0], p[1], f[0], f[1]));
  }
  return d;
}

/** Hai đầu gần nhau nhất giữa hai đoạn ống */
function nearest(a: Run, b: Run): { d: number; link: Run } {
  let best = { d: Infinity, link: a };
  for (const p of [a.a, a.b]) {
    const f = footOn(p, b);
    const d = gap(p[0], p[1], f[0], f[1]);
    if (d < best.d) best = { d, link: { a: p, b: f } };
  }
  for (const p of [b.a, b.b]) {
    const f = footOn(p, a);
    const d = gap(p[0], p[1], f[0], f[1]);
    if (d < best.d) best = { d, link: { a: f, b: p } };
  }
  return best;
}

/**
 * Phạm vi gói test trên một tờ ISO. Vệt tô là phần gói này kiểm, cờ đỏ cắm ở chỗ gói kết thúc.
 * Sau cờ mà còn ống chạy tiếp không tô thì phần đó của gói khác. Van nằm giữa hai cờ, thiết bị gắn ngay
 * sau cờ (SPSV, spray nozzle) không có ống chạy tiếp nên vẫn thuộc gói này, để kiểm khi reinstatement.
 */
export function packScope(segs: Seg[], runs: Run[], flags: Pt[], k = 1): PackScope {
  const tape = segs.filter((s) => isMarker(s, k)).map((s): Run => ({ a: [s.x0, s.y0], b: [s.x1, s.y1] }));
  const res: PackScope = { tape, out: [], bare: [] };
  if (!tape.length) return res;
  const naked = runs.filter((r) => {
    if (span(r) < 4 * k) return false;
    const at = (t: number): Pt => [r.a[0] + (r.b[0] - r.a[0]) * t, r.a[1] + (r.b[1] - r.a[1]) * t];
    return [0.2, 0.35, 0.5, 0.65, 0.8].every((t) => distTo(at(t), tape) > 3 * k);
  });
  const left = new Set(naked);
  while (left.size) {
    // Gom các đoạn liền nhau; khe hở là van, tê, mũi tên chỉ dòng chảy
    const group = [[...left][0]];
    left.delete(group[0]);
    const links: Run[] = [];
    for (let i = 0; i < group.length; i++)
      for (const r of [...left]) {
        const n = nearest(group[i], r);
        if (n.d > 20 * k) continue;
        left.delete(r);
        group.push(r);
        links.push(n.link);
      }
    const gates = flags.filter((f) => distTo(f, group) < 45 * k);
    if (gates.length === 1) {
      const n = group.map((r) => footOn(gates[0], r)).sort((p, q) => gap(p[0], p[1], ...gates[0]) - gap(q[0], q[1], ...gates[0]))[0];
      res.out.push(...group, ...links, { a: gates[0], b: n });
    } else if (!gates.length) res.bare.push(...group);
  }
  return res;
}

/** Vị trí này nằm ngoài cờ đỏ: xa vệt tô và gần phần ống của gói khác hơn */
export function isOutside(p: Pt, scope: PackScope, k = 1): boolean {
  if (!scope.out.length) return false;
  const d = distTo(p, scope.tape);
  return d > 4 * k && distTo(p, scope.out) < d;
}

/** Cách vệt tô bao xa */
export const offTape = (p: Pt, scope: PackScope): number => (scope.tape.length ? distTo(p, scope.tape) : 0);

/** Vật này nằm ngay sau lá cờ, về phía không thử áp */
export function isBeyond(flag: Pt, p: Pt, scope: PackScope, k = 1): boolean {
  const ends = scope.tape.flatMap((r): { end: Pt; from: Pt }[] => [{ end: r.a, from: r.b }, { end: r.b, from: r.a }]);
  const e = ends.map((x) => ({ ...x, d: gap(x.end[0], x.end[1], flag[0], flag[1]) })).sort((a, b) => a.d - b.d)[0];
  if (!e || e.d > 9 * k) return false;
  const l = gap(e.end[0], e.end[1], e.from[0], e.from[1]) || 1;
  const ux = (e.end[0] - e.from[0]) / l;
  const uy = (e.end[1] - e.from[1]) / l;
  const dx = p[0] - e.end[0];
  const dy = p[1] - e.end[1];
  const along = dx * ux + dy * uy;
  return along > 1.5 * k && along < 40 * k && Math.abs(dx * uy - dy * ux) < 12 * k;
}
