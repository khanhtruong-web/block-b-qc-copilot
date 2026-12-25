/**
 * Gói công trường (.qcpack): một người chuẩn bị trên máy tính, cả đội nạp vào điện thoại trong vài giây.
 * Cấu trúc: "BBQC1" + độ dài header (uint32) + header JSON + các ảnh nối tiếp nhau.
 */
import {
  IsoMarks,
  PageImage,
  SpotMark,
  SpotPhoto,
  StdLibrary,
  fixClauseIds,
  getAllA12Records,
  getAllPunchItems,
  getCheckStates,
  getImage,
  getMarks,
  getPhotoBlob,
  getPidMaps,
  getSheets,
  getStd,
  getTexts,
  listImagePages,
  listPhotos,
  replaceSheets,
  replaceTexts,
  saveA12Record,
  saveCheckStates,
  saveImage,
  saveMarks,
  savePhoto,
  savePidMaps,
  savePunchItem,
  saveSheets,
  saveStd,
  saveTestPack,
  stampRev,
  stdPack,
  getAllTestPacks,
} from '@/lib/db';
import { IsoSheet } from '@/lib/iso-parser';
import { PageTokens } from '@/lib/page-text';
import type { PidMap } from '@/lib/pid-map';
import type { PipingSpec } from '@/lib/piping-class';
import { stdPagesFor } from '@/lib/std-docs';
import { A12CoatingRecord, CheckItemState, PunchItem, TestPackData } from '@/types/qc';

const MAGIC = 'BBQC1';

interface Header {
  exportedAt: string;
  by: string;
  pack: TestPackData;
  sheets: IsoSheet[];
  /** doc: ảnh thuộc tài liệu chuẩn chứ không thuộc gói */
  images: { page: number; w: number; h: number; type: string; size: number; doc?: string }[];
  checks: Record<string, CheckItemState>;
  punches: PunchItem[];
  marks: IsoMarks[];
  a12?: A12CoatingRecord[];
  texts?: PageTokens[];
  /** line, van, thiết bị đọc từ P&ID: máy nhận không có PDF vẫn so được với ISO */
  pids?: PidMap[];
  std?: StdLibrary;
  photos?: (Omit<SpotPhoto, 'blob'> & { type: string; size: number })[];
}

export async function buildPackFile(pack: TestPackData, by: string, opts?: { includePhotos?: boolean }): Promise<Blob> {
  const includePhotos = opts?.includePhotos ?? true;
  const [sheets, pages, checks, punches, marks, a12, texts, std, photos, pids] = await Promise.all([
    getSheets(pack.id),
    listImagePages(pack.id),
    getCheckStates(pack.id),
    getAllPunchItems(),
    getMarks(pack.id),
    getAllA12Records(),
    getTexts(pack.id),
    getStd(),
    includePhotos ? listPhotos(pack.id) : Promise.resolve([]),
    getPidMaps(pack.id),
  ]);
  // Chỉ kèm trang chuẩn mà gói này dùng tới, máy đã tải cả tài liệu thì file cũng không phình ra
  const library: PageImage[] = [];
  const frames = pack.supports.map((s) => s.supportCode.match(/SP-\d+/)?.[0] ?? '').filter(Boolean);
  for (const { id, page } of stdPagesFor(sheets, frames, std)) {
    const img = await getImage(stdPack(id), page);
    if (img) library.push(img);
  }
  const imgs = (await Promise.all(pages.map((p) => getImage(pack.id, p)))).filter((x): x is PageImage => Boolean(x));
  const shots: SpotPhoto[] = [];
  for (const p of photos) {
    const blob = await getPhotoBlob(p.id);
    if (blob) shots.push({ ...p, blob });
  }
  const header: Header = {
    exportedAt: new Date().toISOString(),
    by,
    pack,
    sheets,
    images: [...imgs, ...library].map((i) => ({ page: i.page, w: i.w, h: i.h, type: i.blob.type, size: i.blob.size, doc: i.packId === pack.id ? undefined : i.packId })),
    checks,
    punches: punches.filter((p) => p.packId === pack.id),
    marks: Object.values(marks),
    a12: a12.filter((r) => r.packId === pack.id),
    texts,
    pids,
    std,
    photos: shots.map(({ blob, ...p }) => ({ ...p, type: blob.type, size: blob.size })),
  };
  const json = new TextEncoder().encode(JSON.stringify(header));
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, json.length);
  return new Blob([MAGIC, len, json, ...imgs.map((i) => i.blob), ...library.map((i) => i.blob), ...shots.map((p) => p.blob)], { type: 'application/octet-stream' });
}

/** Tài liệu chuẩn người gửi kèm có mới hoặc đầy đủ hơn bản đang có trên máy không */
function better(theirs: StdMeta, mine: StdMeta | null): boolean {
  if (!mine) return true;
  if (theirs.rev !== mine.rev) return theirs.rev > mine.rev;
  const [a, b] = [theirs.v ?? 0, mine.v ?? 0];
  return a > b || (a === b && Boolean(theirs.comments) && !mine.comments);
}
type StdMeta = Pick<PipingSpec, 'rev' | 'v' | 'comments'>;

const RANK: Record<string, number> = { NG: 3, OK: 2, NA: 1 };

/** b đã xem kết quả a rồi mới ghi đè, hoặc cùng một máy ghi sau */
const replaces = (b: SpotMark, a: SpotMark): boolean => {
  if (b.at < a.at) return false;
  if ((a.d ?? '') === (b.d ?? '')) return true;
  return (b.seen ?? []).some((x) => {
    const [d, at] = x.split('|');
    return d === (a.d ?? '') && at >= a.at;
  });
};

/**
 * Hai người cùng kiểm một vị trí mà không biết kết quả của nhau: giữ cả hai.
 * Mục nào có người báo lỗi thì giữ là lỗi, để không ai vô tình xoá lỗi của người kia.
 */
export function mergeMark(a: SpotMark | undefined, b: SpotMark | undefined): SpotMark {
  if (!a) return b!;
  if (!b) return a;
  if (replaces(b, a)) return b;
  if (replaces(a, b)) return a;
  const [old, last] = a.at < b.at ? [a, b] : [b, a];
  // Khác Rev thì không trộn: kết quả ở bản vẽ cũ không nói gì về bản vẽ mới
  if (old.rev !== last.rev) return last;
  const c = { ...old.c };
  for (const [k, v] of Object.entries(last.c)) if (!c[k] || RANK[v] >= RANK[c[k]]) c[k] = v;
  const join = (x?: string, y?: string, by = ' + ') => [...new Set([x, y].filter(Boolean))].join(by);
  return {
    ...last,
    c,
    by: join(old.by, last.by),
    note: join(old.note, last.note, '\n') || undefined,
    bulk: Boolean(old.bulk && last.bulk),
    d: last.d,
    seen: [...new Set([...(old.seen ?? []), ...(last.seen ?? []), `${old.d ?? ''}|${old.at}`])].slice(-20),
  };
}

export function mergeMarks(mine: IsoMarks | undefined, theirs: IsoMarks): IsoMarks {
  if (!mine) return theirs;
  const phase = (a: IsoMarks['P02'], b: IsoMarks['P02']) =>
    Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, mergeMark(a[k], b[k])]));
  return { ...mine, P02: phase(mine.P02, theirs.P02), P05: phase(mine.P05, theirs.P05) };
}

const revOrder = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });

/** Bản vẽ nào được giữ khi gói nhận về khác gói đang có */
export function pickDrawings(mine: { v?: number; parsedAt: string; sheets: IsoSheet[] } | null, theirs: { v?: number; parsedAt: string; sheets: IsoSheet[] }): { use: 'MINE' | 'THEIRS' | 'SAME'; differ: string[] } {
  if (!mine || !mine.sheets.length) return { use: 'THEIRS', differ: [] };
  const have = new Map(mine.sheets.map((s) => [s.isoDrawing, s]));
  const differ = theirs.sheets.filter((s) => have.has(s.isoDrawing) && have.get(s.isoDrawing)!.rev !== s.rev);
  const newer = differ.filter((s) => revOrder(s.rev, have.get(s.isoDrawing)!.rev) > 0).length;
  const names = differ.map((s) => s.isoDrawing);
  if (newer) return { use: newer * 2 >= differ.length ? 'THEIRS' : 'MINE', differ: names };
  if (differ.length) return { use: 'MINE', differ: names };
  const same = mine.sheets.length === theirs.sheets.length && theirs.sheets.every((s) => have.get(s.isoDrawing)?.page === s.page);
  if (!same) return { use: theirs.sheets.length >= mine.sheets.length ? 'THEIRS' : 'MINE', differ: [] };
  return { use: (theirs.v ?? 0) > (mine.v ?? 0) ? 'THEIRS' : 'SAME', differ: [] };
}

const touched = (p: PunchItem) => p.updatedAt ?? p.closedAt ?? p.createdAt;

export interface ImportResult {
  pack: TestPackData;
  /** điều người nhận cần biết */
  note: string;
}

export async function importPackFile(file: Blob, onStep: (pct: number) => void = () => undefined): Promise<ImportResult> {
  const head = new Uint8Array(await file.slice(0, 9).arrayBuffer());
  if (new TextDecoder().decode(head.slice(0, 5)) !== MAGIC) throw new Error('File không phải gói công trường .qcpack');
  const size = new DataView(head.buffer).getUint32(5);
  const h = JSON.parse(await file.slice(9, 9 + size).text()) as Header;
  const id = h.pack.id;

  const old = (await getAllTestPacks()).find((p) => p.id === id);
  const oldSheets = old ? await getSheets(id) : [];
  const oldMarks = await getMarks(id);
  const { use, differ } = pickDrawings(old ? { ...old, sheets: oldSheets } : null, { ...h.pack, sheets: h.sheets });
  const short = differ.map((x) => x.replace(/^.*-MPC-/, '').replace(/-SD-\d+$/, '')).join(', ');
  const note = !differ.length ? '' : use === 'MINE' ? `Gói nhận về dùng ISO Rev cũ hơn (${short}). App giữ bản vẽ mới đang có trên máy.` : `ISO đã đổi Rev, cần kiểm lại: ${short}.`;

  if (use === 'THEIRS') {
    await saveTestPack(h.pack);
    await replaceSheets(id, h.sheets);
    if (h.texts) await replaceTexts(id, h.texts);
  }
  // Bản vẽ giống hệt nhau mà người gửi đọc nét ISO bằng bản app mới hơn thì lấy điểm bấm của họ
  if (use === 'SAME') {
    const mine = new Map(oldSheets.map((s) => [s.page, s]));
    await saveSheets(id, h.sheets.filter((s) => (s.v ?? 0) > (mine.get(s.page)?.v ?? 0)));
  }
  // Bản vẽ trên máy giống hệt mà máy chưa đọc được nét P&ID thì lấy bản của người gửi
  if (h.pids?.length && use !== 'MINE') {
    const have = new Map((await getPidMaps(id)).map((m) => [m.page, m]));
    await savePidMaps(id, h.pids.filter((m) => (have.get(m.page)?.v ?? 0) < m.v || (m.traced && !have.get(m.page)?.traced)));
  }
  if (h.std) {
    const have = await getStd();
    if (h.std.sup && better(h.std.sup, have.sup)) await saveStd(h.std.sup);
    if (h.std.pms && better(h.std.pms, have.pms)) await saveStd(h.std.pms);
  }
  const skip = new Set(use === 'THEIRS' ? [] : await listImagePages(id));
  let at = 9 + size;
  for (const [n, i] of h.images.entries()) {
    const wanted = i.doc ? !(await getImage(i.doc, i.page)) : use !== 'MINE' && !skip.has(i.page);
    // Đọc hẳn vào bộ nhớ rồi mới lưu: Blob cắt từ file gốc sẽ hỏng nếu người dùng xoá file sau khi nạp
    if (wanted) await saveImage({ packId: i.doc ?? id, page: i.page, w: i.w, h: i.h, blob: new Blob([await file.slice(at, at + i.size).arrayBuffer()], { type: i.type }) });
    at += i.size;
    if (n % 5 === 0) onStep(Math.round(10 + (n / h.images.length) * 80));
  }
  for (const { type, size: bytes, ...p } of h.photos ?? []) {
    await savePhoto({ ...p, blob: new Blob([await file.slice(at, at + bytes).arrayBuffer()], { type }) });
    at += bytes;
  }
  const revOf = (all: IsoSheet[]) => new Map(all.map((s) => [s.isoDrawing, s.rev]));
  const mineRev = revOf(oldSheets);
  const theirRev = revOf(h.sheets);
  const theirs = new Map(h.marks.map((m) => [m.iso, stampRev(m, theirRev.get(m.iso) ?? '')]));
  for (const iso of new Set([...Object.keys(oldMarks), ...theirs.keys()])) {
    const a = oldMarks[iso] && stampRev(oldMarks[iso], mineRev.get(iso) ?? '');
    const b = theirs.get(iso);
    await saveMarks(b ? mergeMarks(a, b) : a);
  }
  const checks = await getCheckStates(id);
  const merged = { ...h.checks };
  for (const [k, v] of Object.entries(checks)) if (!merged[k] || merged[k].updatedAt < v.updatedAt) merged[k] = v;
  await saveCheckStates(id, merged);
  const mine = new Map((await getAllPunchItems()).map((p) => [p.id, p]));
  for (const p of h.punches) {
    const x = mine.get(p.id);
    if (!x || touched(x) < touched(p)) await savePunchItem(p);
  }
  if (h.a12?.length) {
    const mineA12 = new Map((await getAllA12Records()).map((r) => [r.id, r]));
    for (const r of h.a12) {
      const x = mineA12.get(r.id);
      if (!x || x.updatedAt < r.updatedAt) await saveA12Record(r);
    }
  }
  return { pack: use === 'THEIRS' ? h.pack : old!, note };
}

/** File JSON backup của bản app cũ */
export async function importLegacyBackup(text: string): Promise<TestPackData | null> {
  const j = JSON.parse(text) as { pack?: TestPackData; checkStates?: Record<string, CheckItemState>; punches?: PunchItem[] };
  if (!j.pack?.id) return null;
  await saveTestPack(j.pack);
  if (j.checkStates) await saveCheckStates(j.pack.id, fixClauseIds(j.checkStates));
  for (const p of j.punches ?? []) await savePunchItem(p);
  return j.pack;
}
