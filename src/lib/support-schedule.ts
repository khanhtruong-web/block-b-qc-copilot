/**
 * Bóc bảng "CPPT Pipe Support Schedule" theo cột: tiết diện, chiều dài cắt, L/H, lỗ khoan, tấm đế,
 * tăng cứng, toạ độ, hướng nhìn, hàn vào đâu, ghi chú.
 */
import type { Tok } from '@/lib/iso-parser';
import type { SupportFrame } from '@/types/qc';

export interface ScheduleRow {
  tag: string;
  lineNo: string;
  code: string;
  frame: SupportFrame;
  datum: { east: number; north: number; vertical: number } | null;
  orientation: string;
  weldOn: string;
  remarks: string;
}

const mid = (t: Tok) => t.x + t.w / 2;

type Key =
  | 'm1' | 'm2' | 'm3' | 'c1' | 'c2' | 'c3' | 'L' | 'L1' | 'H' | 'H1' | 'H2' | 'kg'
  | 'p1' | 'p1c' | 'p1d' | 'p2' | 'p2c' | 'p2d' | 'p3' | 'p3c' | 'p3d' | 'p4' | 'p4c' | 'p4d'
  | 'plate' | 'sl' | 'sr' | 'e' | 'n' | 'u' | 'ori' | 'weld' | 'code' | 'doc' | 'lot';

function columns(toks: Tok[], yMax: number): { k: Key; x: number }[] {
  const head = toks.filter((t) => t.y < yMax);
  const xs = (re: RegExp) => head.filter((t) => re.test(t.s.trim())).map(mid).sort((a, b) => a - b);
  const out: { k: Key; x: number }[] = [];
  const put = (keys: Key[], list: number[]) => keys.forEach((k, i) => list[i] !== undefined && out.push({ k, x: list[i] }));
  const m = [xs(/^M1$/), xs(/^M2$/), xs(/^M3$/)];
  put(['m1', 'c1'], m[0]);
  put(['m2', 'c2'], m[1]);
  put(['m3', 'c3'], m[2]);
  put(['L'], xs(/^L$/));
  put(['L1'], xs(/^L1$/));
  put(['H'], xs(/^H$/));
  put(['H1'], xs(/^H1$/));
  put(['H2'], xs(/^H2$/));
  put(['kg'], xs(/^\(kg\)$/));
  put(['p1', 'p2', 'p3', 'p4'], xs(/^Length$/));
  put(['p1c', 'p2c', 'p3c', 'p4c'], xs(/^CTRS$/));
  put(['p1d', 'p2d', 'p3d', 'p4d'], xs(/^DIA$/));
  put(['plate'], xs(/^dimension$/));
  put(['sl', 'sr'], xs(/^Type$/));
  put(['e'], xs(/^East$/));
  put(['n'], xs(/^North$/));
  put(['u'], xs(/^Vertical$/));
  put(['ori'], xs(/^Orientation$/));
  put(['weld'], xs(/^Beam$/).slice(-1));
  put(['code'], xs(/^Code$/));
  put(['doc'], xs(/^Doc\. No\.$/));
  put(['lot'], xs(/^LOT$/));
  return out;
}

export function parseSchedule(toks: Tok[]): ScheduleRow[] {
  const flat = toks.filter((t) => Math.abs(t.a) < 3);
  const tags = flat.filter((t) => /^XP[A-Z0-9]{2,5}-(STD|SPS)-\d+([.-]\d+)?$/.test(t.s)).sort((a, b) => a.y - b.y);
  if (!tags.length) return [];
  const cols = columns(flat, tags[0].y - 8);
  if (cols.length < 15) return [];
  const remX = flat.find((t) => /^REMARKS$/.test(t.s))?.x ?? Infinity;
  return tags.map((tag, i) => {
    const up = i ? (tags[i - 1].y + tag.y) / 2 : tag.y - 14;
    const down = i < tags.length - 1 ? (tag.y + tags[i + 1].y) / 2 : tag.y + 16;
    const row = flat.filter((t) => t.y > up && t.y <= down);
    const v: Partial<Record<Key, string>> = {};
    for (const t of row) {
      if (t === tag || mid(t) > remX - 22) continue;
      const c = mid(t);
      let best = cols[0];
      for (const k of cols) if (Math.abs(k.x - c) < Math.abs(best.x - c)) best = k;
      if (Math.abs(best.x - c) < (/^(m1|m2|m3|code|plate|doc)$/.test(best.k) ? 26 : 12)) v[best.k] = v[best.k] ? `${v[best.k]} ${t.s}` : t.s;
    }
    const num = (k: Key) => (v[k] && /^\d+(\.\d+)?$/.test(v[k]!) ? Number(v[k]) : undefined);
    const line = row.find((t) => /^P[A-Z0-9]{3,6}-[A-Z]{1,3}-.*"-[A-Z]{1,4}-\d+-/.test(t.s));
    const hole = (n: 1 | 2 | 3 | 4) => ({ at: num(`p${n}`), ctrs: num(`p${n}c`), dia: num(`p${n}d`) });
    const frame: SupportFrame = {
      members: [v.m1, v.m2, v.m3].map((s) => s?.replace(/\s+/g, '') ?? '').filter(Boolean),
      cuts: [num('c1'), num('c2'), num('c3')].filter((x): x is number => x !== undefined),
      L: num('L'),
      L1: num('L1'),
      H: num('H'),
      H1: num('H1'),
      H2: num('H2'),
      kg: num('kg'),
      holes: ([1, 2, 3, 4] as const).map(hole).filter((h) => h.at || h.ctrs || h.dia),
      plate: v.plate?.replace(/\s+/g, ' '),
      stiffener: [v.sl, v.sr].filter((s) => s && s !== '-').join(' / ') || undefined,
      doc: v.doc,
      lot: v.lot,
    };
    const [east, north, vertical] = [num('e'), num('n'), num('u')];
    return {
      tag: tag.s,
      lineNo: line?.s.replace(/\s+/g, '') ?? '',
      code: (v.code ?? '').replace(/\s+/g, ' '),
      frame,
      datum: east && north && vertical ? { east, north, vertical } : null,
      orientation: v.ori ?? '',
      weldOn: v.weld ?? '',
      remarks: row
        .filter((t) => mid(t) > remX - 22)
        .sort((a, b) => a.y - b.y || a.x - b.x)
        .map((t) => t.s)
        .join(' ')
        // Câu giải thích cột đường kính, lặp ở mọi dòng
        .replace(/P1 to P4 diameter \(DIA\) is refer+ing to rod diameter/gi, '')
        .replace(/\s+/g, ' ')
        .trim(),
    };
  });
}
