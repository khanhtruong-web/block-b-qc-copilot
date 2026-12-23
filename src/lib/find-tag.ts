/**
 * Tìm vị trí trên ISO từ chữ đọc được trên tag ngoài hiện trường: chụp, quét QR hoặc gõ tay.
 * Chữ trên tag thường mờ, bẩn hoặc bị che một phần nên so gần đúng, luôn đưa ra vài kết quả để người kiểm chọn.
 */
import { isoKey } from '@/lib/iso-checks';
import type { IsoSheet } from '@/lib/iso-parser';
import type { TestPackData } from '@/types/qc';

export interface TagEntry {
  /** chữ để so, đã bỏ dấu và quy về cùng nét */
  key: string;
  label: string;
  kind: string;
  note: string;
  iso: string;
  spot?: string;
}

export interface TagHit extends TagEntry {
  /** 0 tới 1 */
  score: number;
  /** số ký tự lệch; -1 là mới khớp một phần vì chữ gõ hoặc đọc được còn thiếu */
  off: number;
}

export interface QrDrawing {
  drawing: string;
  rev: string;
  sheetOf: string;
}

/** Máy đọc chữ hay nhầm O với 0, I với 1, S với 5…: quy về một nét trước khi so */
const LOOKALIKE: Record<string, string> = { O: '0', Q: '0', D: '0', I: '1', L: '1', S: '5', B: '8', Z: '2', G: '6' };

export function skeleton(s: string): string {
  return s
    .toUpperCase()
    .replace(/[|!]/g, '1')
    .replace(/[^A-Z0-9]/g, '')
    .replace(/[OQDILSBZG]/g, (c) => LOOKALIKE[c]);
}

export function tagEntries(pack: TestPackData, sheets: IsoSheet[]): TagEntry[] {
  const out: TagEntry[] = [];
  const add = (text: string, e: Omit<TagEntry, 'key'>) => out.push({ key: skeleton(text), ...e });
  for (const s of sheets) {
    const no = isoKey(s.isoDrawing);
    add(no, { label: `ISO ${no}`, kind: 'ISO', note: s.lineNo, iso: s.isoDrawing });
    add(s.isoDrawing.replace(/-SD-\d+$/, ''), { label: `ISO ${no}`, kind: 'ISO', note: s.lineNo, iso: s.isoDrawing });
    const line = s.lineNo.replace(/\s/g, '').match(/\d[\d/]*"-[A-Z]+-\d+-[A-Z0-9]+/)?.[0];
    if (line) add(line, { label: `ISO ${no}`, kind: 'Số line', note: line, iso: s.isoDrawing });
    for (const q of s.spots) {
      if (q.kind === 'FLANGE' && q.tag) add(`${no}${q.tag}`, { label: `${no} ${q.tag}`, kind: 'Mối bích', note: q.lines[0] ?? '', iso: s.isoDrawing, spot: q.id });
      if (q.kind === 'SUPPORT' && q.tag) {
        add(q.tag, { label: q.tag, kind: 'Support', note: `ISO ${no}`, iso: s.isoDrawing, spot: q.id });
        const n = q.tag.match(/\d{4,}.*$/)?.[0];
        if (n) add(n, { label: q.tag, kind: 'Support', note: `ISO ${no}`, iso: s.isoDrawing, spot: q.id });
      }
      if (q.kind === 'VALVE' && q.tag) add(q.tag.replace(/^CPPT-/, ''), { label: q.tag, kind: 'Van', note: `ISO ${no}`, iso: s.isoDrawing, spot: q.id });
      if (q.kind === 'ITEM' && q.tag && /\d{3}/.test(q.tag)) add(q.tag.replace(/^CPPT-/, ''), { label: q.tag, kind: 'Thiết bị', note: `ISO ${no}`, iso: s.isoDrawing, spot: q.id });
    }
    for (const q of s.spools) {
      const spot = s.spots.find((x) => x.kind === 'SPOOL' && x.tag === q.spool)?.id ?? `SP-${q.spool}`;
      const e = { label: q.spool, kind: 'Spool', note: `ISO ${no}`, iso: s.isoDrawing, spot };
      add(q.spool, e);
      // Nhãn dán trên ống ghi gọn (05882-06)PF…-A12.001-01
      const tail = q.spool.match(/-([A-Z]+-\d[\d/]*"-.*)$/)?.[1];
      if (tail) add(`${no}${q.spool}`, e);
    }
  }
  const known = new Set(out.map((e) => `${e.key}|${e.iso}|${e.spot}`));
  for (const f of pack.flanges) {
    const s = sheets.find((x) => f.uniqueTag.startsWith(isoKey(x.isoDrawing)));
    if (s && !known.has(`${skeleton(f.uniqueTag)}|${s.isoDrawing}|undefined`) && !out.some((e) => e.key === skeleton(f.uniqueTag)))
      out.push({ key: skeleton(f.uniqueTag), label: f.uniqueTag, kind: 'Mối bích', note: 'Chỉ có ở bảng P-05A', iso: s.isoDrawing });
  }
  return out.filter((e) => e.key.length >= 4);
}

/** Số lỗi ít nhất khi đặt key vào một đoạn bất kỳ của text (thuật toán Sellers) */
function distanceIn(text: string, key: string, limit: number): number {
  let prev = new Uint8Array(text.length + 1);
  let cur = new Uint8Array(text.length + 1);
  for (let i = 1; i <= key.length; i++) {
    cur[0] = i;
    let low = i;
    for (let j = 1; j <= text.length; j++) {
      const v = Math.min(prev[j - 1] + (key[i - 1] === text[j - 1] ? 0 : 1), prev[j] + 1, cur[j - 1] + 1);
      cur[j] = v;
      if (v < low) low = v;
    }
    if (low > limit) return limit + 1;
    [prev, cur] = [cur, prev];
  }
  return Math.min(...prev);
}

export function findTags(entries: TagEntry[], raw: string, max = 8): TagHit[] {
  const text = skeleton(raw);
  if (text.length < 3) return [];
  const best = new Map<string, TagHit>();
  const put = (e: TagEntry, score: number, off: number) => {
    const id = `${e.iso}|${e.spot ?? ''}`;
    const old = best.get(id);
    if (!old || old.score < score) best.set(id, { ...e, score, off });
  };
  for (const e of entries) {
    // Gõ dở: "9342" hay "05362" cũng phải ra
    if (text.length <= e.key.length && e.key.includes(text)) {
      put(e, 0.7 + 0.3 * (text.length / e.key.length), text.length === e.key.length ? 0 : -1);
      continue;
    }
    if (e.key.length < 5) continue;
    // Mã 5–6 số mà cho lệch thì chữ nào cũng ra kết quả: chỉ nhận khi khớp trọn
    const limit = e.key.length < 7 ? 0 : Math.floor(e.key.length * 0.2);
    const d = distanceIn(text, e.key, limit);
    // Key dài khớp trọn đáng tin hơn key ngắn khớp trọn
    if (d <= limit) put(e, (1 - d / e.key.length) * (0.9 + 0.1 * Math.min(1, e.key.length / 14)), d);
  }
  // Đã có cái khớp trọn thì bỏ các số chỉ gần giống cho đỡ rối
  const all = [...best.values()];
  const exact = all.some((h) => h.off === 0);
  return all
    .filter((h) => !exact || h.off <= 0)
    .sort((a, b) => b.score - a.score || b.key.length - a.key.length || a.label.localeCompare(b.label, 'en', { numeric: true }))
    .slice(0, max);
}

/** Số ISO ghi trên tag nhưng không thuộc gói này: tag của gói khác, đừng để kết quả gần giống đánh lừa */
export function foreignIso(raw: string, sheets: IsoSheet[]): string {
  const no = raw.match(/\b\d{5}\s*-\s*\d{2}\b/)?.[0].replace(/\s/g, '');
  return no && !sheets.some((s) => isoKey(s.isoDrawing) === no) ? no : '';
}

/** Mã QR trên khung tên ISO: PQ-CPPT-PIP-ISO-MPC-01388-01-SD-0001_1 OF 1_S03 */
export function parseQr(text: string): QrDrawing | null {
  const m = text.toUpperCase().match(/(PQ-[A-Z0-9]+(?:-[A-Z0-9]+)+)_([^_]*)_([A-Z]?\d+[A-Z]?)\s*$/);
  return m && { drawing: m[1], sheetOf: m[2].trim(), rev: m[3] };
}
