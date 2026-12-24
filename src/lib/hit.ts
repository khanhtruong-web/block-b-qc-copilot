/** Bấm trúng cái gì trên bản vẽ: tính cả hộp chữ của callout lẫn điểm thật trên ống */
import type { Box } from '@/lib/iso-parser';

export type Pt = [number, number];

export const boxGap = (x: number, y: number, b: Box): number => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));

/** Khoảng cách từ ngón tay tới một mục; cộng rất ít theo khoảng tới tâm hộp để hai hộp chồng nhau vẫn phân biệt được */
export function reach(x: number, y: number, box?: Box, at?: Pt): number {
  const byBox = box ? boxGap(x, y, box) + Math.hypot(x - (box[0] + box[2]) / 2, y - (box[1] + box[3]) / 2) * 0.05 : Infinity;
  return Math.min(byBox, at ? Math.hypot(x - at[0], y - at[1]) : Infinity);
}

/** Vùng phải thấy khi đưa một mục vào giữa màn hình: cả chữ lẫn điểm trên ống */
export function around(box: Box, at?: Pt): Box {
  return at ? [Math.min(box[0], at[0]), Math.min(box[1], at[1]), Math.max(box[2], at[0]), Math.max(box[3], at[1])] : box;
}
