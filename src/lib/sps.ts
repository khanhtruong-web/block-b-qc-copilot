/**
 * SPS – bản vẽ "SPECIAL SUPPORT PIPE DETAIL – XP…-SPS-…" kèm trong gói test pack.
 * Các support này làm riêng cho từng vị trí nên không có trong Pipe Support Standard 00003-00:
 * số liệu để kiểm (thép, chiều dài cắt, cao độ, ống nằm trên support) chỉ có trên chính tờ SPS.
 */
import type { Tok } from '@/lib/iso-parser';
import type { PipeSupportRecord, SpsDetail, TestPackData } from '@/types/qc';

const TITLE = /SPECIAL (?:PIPE )?SUPPORT (?:PIPE )?DETAIL\s*-?\s*(XP[A-Z0-9]{2,5}-SPS-\d+(?:\.\d+)?)/;
const near = (a: number, b: number, d: number) => Math.abs(a - b) <= d;

export interface SpsPage {
  tag: string;
  datum: { east: number; north: number; vertical: number } | null;
  detail: SpsDetail;
}

export function parseSps(p: { w: number; h: number; toks: Tok[] }): SpsPage | null {
  const tag = p.toks.map((t) => t.s.match(TITLE)?.[1]).find(Boolean) ?? p.toks.find((t) => t.y < p.h * 0.12 && /^XP[A-Z0-9]{2,5}-SPS-\d+(\.\d+)?$/.test(t.s))?.s;
  if (!tag) return null;
  const flat = p.toks.filter((t) => Math.abs(t.a) < 3);
  const find = (re: RegExp) => flat.find((t) => re.test(t.s));

  // Bảng ống nằm trên support
  const lineHead = find(/^LINE NUMBER$/);
  const calcHead = find(/^CACL|^CALC/);
  const lines = lineHead
    ? flat
        .filter((t) => /^PP[A-Z0-9]+-.*"/.test(t.s) && t.y > lineHead.y && t.y < p.h * 0.35 && near(t.x, lineHead.x, 90))
        .sort((a, b) => a.y - b.y)
        .map((t) => {
          const row = flat.filter((q) => q !== t && near(q.y, t.y, 4));
          return {
            no: row.filter((q) => q.x < t.x && q.x > t.x - 70 && /^\d+$/.test(q.s)).pop()?.s ?? '',
            line: t.s.replace(/\s+/g, ''),
            calc: (calcHead && row.find((q) => q.x > t.x + t.w && q.x < calcHead.x + 90)?.s) || '',
          };
        })
    : [];

  // Material list: mỗi dòng có mã F1, P1…; mô tả dài có thể xuống dòng
  const itemHead = find(/^ITEM NO\.?$/);
  const matHead = flat.filter((t) => t.s === 'MATERIAL').sort((a, b) => b.x - a.x)[0];
  const materials: SpsDetail['materials'] = [];
  let totalKg: number | undefined;
  if (itemHead && matHead) {
    const body = flat.filter((t) => t.y > itemHead.y + 6 && t.y < p.h * 0.7 && t.x > itemHead.x - 8);
    const total = body.filter((t) => /^TOTAL$/.test(t.s)).sort((a, b) => a.y - b.y)[0];
    const end = total ? total.y - 3 : p.h * 0.62;
    totalKg = total && Number(body.find((t) => near(t.y, total.y, 4) && t.x > total.x + total.w && /^[\d.]+$/.test(t.s))?.s);
    for (const it of body.filter((t) => t.y < end && t.x < itemHead.x + 40 && /^[A-Z]{1,2}\d{1,2}[A-Z]?$/.test(t.s)).sort((a, b) => a.y - b.y)) {
      const row = body.filter((t) => t !== it && near(t.y, it.y, 4.5)).sort((a, b) => a.x - b.x);
      const nums = row.filter((t) => t.x > matHead.x + 20 && /^\d/.test(t.s));
      const rest = row.filter((t) => !nums.includes(t));
      const join = (l: Tok[]) => l.map((t) => t.s).join(' ').replace(/\s+/g, ' ').trim();
      let desc = join(rest.filter((t) => t.x < matHead.x - 28));
      let mat = join(rest.filter((t) => t.x >= matHead.x - 28));
      // Vài tờ gõ liền mác thép vào ô mô tả
      const glued = mat ? null : desc.match(/^(.*\S)\s+((?:ASTM )?A\d{2,3}\b.*|API .*|CS A36.*)$/i);
      if (glued) [desc, mat] = [glued[1], glued[2]];
      materials.push({
        no: it.s,
        desc,
        mat,
        qty: nums[0]?.s ?? '',
        kg: nums.length > 1 ? nums[nums.length - 1].s : '',
      });
    }
  }

  const east = find(/^DATUM\s+E\s*\d+/)?.s.match(/E\s*(\d+)/)?.[1] ?? find(/^E\s*\d{4,6}$/)?.s.replace(/\D/g, '');
  const north = find(/^N\s*\d{4,6}$/)?.s.replace(/\D/g, '');
  const up = find(/^U\s*\d{4,6}$/)?.s.replace(/\D/g, '');

  const existing = flat
    .filter((t) => /^EXISTING (STRUCTURE|EQUIPMENT|PLATE)$/.test(t.s))
    .map((t) => flat.find((q) => q !== t && near(q.x, t.x, 4) && q.y > t.y + 4 && q.y < t.y + 22 && !/^EXISTING/.test(q.s))?.s.replace(/^\//, '') ?? '')
    .filter(Boolean);

  const all = p.toks.map((t) => t.s).join(' ');
  const notes: string[] = [];
  if (/WING PLATE AND/.test(all) && /SHALL BE DESIGNED/.test(all)) notes.push('Wing plate và stiffener plate do Structure thiết kế và cấp, không nằm trong Material list này');
  if (/SUITE? (TO|AT) SITE/.test(all)) notes.push('Có chi tiết cắt theo thực tế tại chỗ (SUIT TO SITE)');

  return {
    tag,
    datum: east && north && up ? { east: Number(east), north: Number(north), vertical: Number(up) } : null,
    detail: {
      drawingNo: find(/^PQ-[A-Z0-9]{4}-PIP-DTL-/)?.s ?? '',
      rev: flat.filter((t) => /^[A-Z]\d\d$/.test(t.s) && t.x > p.w * 0.9 && t.y > p.h * 0.9)[0]?.s ?? '',
      lines,
      materials,
      totalKg: totalKg || undefined,
      levels: [...new Set(flat.filter((t) => /^(TOS|BOS|COS)\s*EL/.test(t.s)).map((t) => t.s.replace(/\s*EL\s*\+?\s*/, ' EL +')))],
      existing: [...new Set(existing)],
      notes,
    },
  };
}

/** Ghi số liệu đọc được từ tờ SPS vào hồ sơ support */
export function withSps(rec: PipeSupportRecord, s: SpsPage): PipeSupportRecord {
  const sizes = s.detail.materials.map((m) => m.desc.split(' ')[0]).filter((d) => /^(W|L|C|HSS|Ø)\d/.test(d));
  const lineNo = s.detail.lines[0]?.line ?? rec.lineNo;
  return {
    ...rec,
    tag: s.tag,
    lineNo,
    memberSizes: sizes.length ? [...new Set(sizes)] : rec.memberSizes,
    datum: s.datum ?? rec.datum,
    isGrePipe: /-A(?:9|10|12)\b/.test(lineNo),
    isFpSupport: /-A12\b/.test(lineNo),
    sps: s.detail,
  };
}

/** Support ghi đuôi .1, .2 trên ISO nằm chung một tờ với mã gốc */
export function findSupport(all: Map<string, PipeSupportRecord>, tag: string | undefined): PipeSupportRecord | undefined {
  if (!tag) return undefined;
  return all.get(tag) ?? (/-SPS-/.test(tag) ? all.get(tag.replace(/[.-]\d{1,2}$/, '')) : undefined);
}

/** Tờ SPS nằm trong gói khác đã nạp trên cùng máy: vẫn mở được khi gói đang kiểm không kèm */
export interface FarSupport {
  rec: PipeSupportRecord;
  packId: string;
  packNo: string;
}

export function farSupports(others: TestPackData[]): Map<string, FarSupport> {
  const out = new Map<string, FarSupport>();
  for (const p of others) for (const rec of spsRecords(p)) if (!out.has(rec.tag)) out.set(rec.tag, { rec, packId: p.id, packNo: p.cover.testPackNo });
  return out;
}

export const spsRecords = (pack: TestPackData | null | undefined): PipeSupportRecord[] => pack?.supports.filter((s) => s.category === 'PIPING_SPS') ?? [];

/** Gói lưu bằng bản app trước chưa có số liệu SPS: đọc lại từ lớp chữ đã lưu, không cần file PDF */
export async function upgradeSps(pack: TestPackData, text: (page: number) => Promise<{ w: number; h: number; toks: Tok[] } | null>): Promise<TestPackData | null> {
  const todo = spsRecords(pack).filter((s) => !s.sps);
  if (!todo.length) return null;
  const done = new Map<PipeSupportRecord, PipeSupportRecord>();
  for (const rec of todo) {
    const t = await text(rec.sourcePage);
    const s = t && parseSps(t);
    if (s) done.set(rec, withSps(rec, s));
  }
  return done.size ? { ...pack, supports: pack.supports.map((s) => done.get(s) ?? s) } : null;
}

/** "PPMDD-FW-16\"-FW-80062-A10.004-01" → phần nhận dạng line: FW-80062-A10 */
export const lineKey = (line: string) => line.match(/"-?([A-Z]{1,4}-\d+-[A-Z0-9]+)/)?.[1] ?? '';

/** Tờ SPS có liệt kê line của ISO này không; undefined nếu tờ SPS không ghi line nào */
export function spsHasLine(d: SpsDetail, isoLine: string): boolean | undefined {
  const key = lineKey(isoLine);
  if (!d.lines.length || !key) return undefined;
  return d.lines.some((l) => lineKey(l.line) === key);
}
