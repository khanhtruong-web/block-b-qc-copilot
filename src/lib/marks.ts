/** Ghi kết quả kiểm vào một vị trí, dùng chung cho danh sách, bảng kiểm và form punch */
import { IsoMarks, SpotMark, deviceId, emptyMarks } from '@/lib/db';
import type { Phase, Verdict } from '@/lib/iso-checks';
import type { IsoSheet } from '@/lib/iso-parser';
import { liveMark } from '@/lib/progress';

export interface Pen {
  packId: string;
  sheet: IsoSheet;
  phase: Phase;
  by: string;
}

/** Trả về bộ kết quả mới; change trả null hoặc rỗng là xoá dấu ở vị trí đó */
export function writeMark(have: IsoMarks | undefined, pen: Pen, id: string, change: (m: SpotMark) => SpotMark | null): IsoMarks {
  const base = have ?? emptyMarks(pen.packId, pen.sheet.isoDrawing);
  const d = deviceId();
  const cur = liveMark(base[pen.phase][id], pen.sheet) ?? { c: {}, by: pen.by, at: '' };
  // Ghi đè kết quả của máy khác thì nhớ lại, để khi gộp hai gói biết đây là lần sửa có chủ ý
  const seen = cur.at && cur.d !== d ? [...(cur.seen ?? []), `${cur.d ?? ''}|${cur.at}`].slice(-20) : cur.seen;
  const next = change({ ...cur, by: pen.by, at: new Date().toISOString(), rev: pen.sheet.rev, d, seen });
  const all = { ...base[pen.phase] };
  if (next && (Object.keys(next.c).length || next.note)) all[id] = next;
  else delete all[id];
  return { ...base, [pen.phase]: all };
}

export const withVerdict = (ids: string[], v: Verdict | null) => (m: SpotMark): SpotMark => {
  const c = { ...m.c };
  for (const id of ids) {
    if (v) c[id] = v;
    else delete c[id];
  }
  return { ...m, c, bulk: false };
};
