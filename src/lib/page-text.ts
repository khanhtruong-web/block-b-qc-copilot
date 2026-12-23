/** Lớp chữ của một trang, nén gọn để lưu trên điện thoại (khoảng 30 KB mỗi trang) */
import type { Box, Tok } from '@/lib/iso-parser';
import { tokBox } from '@/lib/iso-parser';

/** Tăng khi bộ đọc PDF bóc thêm dữ liệu: gói lưu bằng bản cũ sẽ tự đọc lại nếu còn PDF */
export const PARSER_VERSION = 3;

export interface PageTokens {
  page: number;
  w: number;
  h: number;
  /** [chữ, x, y, rộng, cao, góc] */
  t: [string, number, number, number, number, number][];
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function packTokens(p: { page: number; w: number; h: number; toks: Tok[] }): PageTokens {
  return { page: p.page, w: p.w, h: p.h, t: p.toks.filter((k) => k.w > 0.5 && k.s).map((k) => [k.s, r1(k.x), r1(k.y), r1(k.w), r1(k.h), k.a]) };
}

export function unpack(p: PageTokens): Tok[] {
  return p.t.map(([s, x, y, w, h, a]) => ({ s, x, y, w, h, a }));
}

function gap(x: number, y: number, b: Box): number {
  return Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));
}

/** Chữ gần điểm chạm nhất; bỏ dòng CONFIDENTIAL và chữ mờ khổng lồ in chìm */
export function tokenAt(toks: Tok[], x: number, y: number, r: number): { tok: Tok; box: Box } | null {
  let best: { tok: Tok; box: Box; d: number } | null = null;
  for (const tok of toks) {
    if (tok.h > 60 || /^CONFIDENTIAL/.test(tok.s)) continue;
    const box = tokBox(tok);
    const d = gap(x, y, box);
    if (d < r && (!best || d < best.d || (d === best.d && tok.w < best.tok.w))) best = { tok, box, d };
  }
  return best && { tok: best.tok, box: best.box };
}
