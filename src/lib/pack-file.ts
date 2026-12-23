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
  getAllPunchItems,
  getCheckStates,
  getImage,
  getMarks,
  getPhotos,
  getSheets,
  getStd,
  getTexts,
  listImagePages,
  replaceSheets,
  replaceTexts,
  saveCheckStates,
  saveImage,
  saveMarks,
  savePhoto,
  savePunchItem,
  saveStd,
  saveTestPack,
  stdPack,
} from '@/lib/db';
import { IsoSheet } from '@/lib/iso-parser';
import { PageTokens } from '@/lib/page-text';
import { CheckItemState, PunchItem, TestPackData } from '@/types/qc';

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
  texts?: PageTokens[];
  std?: StdLibrary;
  photos?: (Omit<SpotPhoto, 'blob'> & { type: string; size: number })[];
}

export async function buildPackFile(pack: TestPackData, by: string): Promise<Blob> {
  const [sheets, pages, checks, punches, marks, texts, std, photos] = await Promise.all([
    getSheets(pack.id),
    listImagePages(pack.id),
    getCheckStates(pack.id),
    getAllPunchItems(),
    getMarks(pack.id),
    getTexts(pack.id),
    getStd(),
    getPhotos(pack.id),
  ]);
  const library: PageImage[] = [];
  for (const id of ['SUP', 'PMS'] as const)
    for (const n of await listImagePages(stdPack(id))) {
      const img = await getImage(stdPack(id), n);
      if (img) library.push(img);
    }
  const imgs = (await Promise.all(pages.map((p) => getImage(pack.id, p)))).filter((x): x is PageImage => Boolean(x));
  const header: Header = {
    exportedAt: new Date().toISOString(),
    by,
    pack,
    sheets,
    images: [...imgs, ...library].map((i) => ({ page: i.page, w: i.w, h: i.h, type: i.blob.type, size: i.blob.size, doc: i.packId === pack.id ? undefined : i.packId })),
    checks,
    punches: punches.filter((p) => p.packId === pack.id),
    marks: Object.values(marks),
    texts,
    std,
    photos: photos.map(({ blob, ...p }) => ({ ...p, type: blob.type, size: blob.size })),
  };
  const json = new TextEncoder().encode(JSON.stringify(header));
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, json.length);
  return new Blob([MAGIC, len, json, ...imgs.map((i) => i.blob), ...library.map((i) => i.blob), ...photos.map((p) => p.blob)], { type: 'application/octet-stream' });
}

const newer = (a: SpotMark | undefined, b: SpotMark | undefined): SpotMark => (!a ? b! : !b ? a : a.at >= b.at ? a : b);

/** Gộp kết quả của hai người cùng kiểm một gói: mỗi vị trí giữ lần ghi mới nhất */
export function mergeMarks(mine: IsoMarks | undefined, theirs: IsoMarks): IsoMarks {
  if (!mine) return theirs;
  const phase = (a: IsoMarks['P02'], b: IsoMarks['P02']) =>
    Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, newer(a[k], b[k])]));
  return { ...mine, P02: phase(mine.P02, theirs.P02), P05: phase(mine.P05, theirs.P05) };
}

export async function importPackFile(file: Blob): Promise<TestPackData> {
  const head = new Uint8Array(await file.slice(0, 9).arrayBuffer());
  if (new TextDecoder().decode(head.slice(0, 5)) !== MAGIC) throw new Error('File không phải gói công trường .qcpack');
  const size = new DataView(head.buffer).getUint32(5);
  const h = JSON.parse(await file.slice(9, 9 + size).text()) as Header;
  const id = h.pack.id;

  await saveTestPack(h.pack);
  await replaceSheets(id, h.sheets);
  if (h.texts) await replaceTexts(id, h.texts);
  if (h.std) {
    const have = await getStd();
    if (h.std.sup && !have.sup) await saveStd(h.std.sup);
    if (h.std.pms && !have.pms) await saveStd(h.std.pms);
  }
  let at = 9 + size;
  for (const i of h.images) {
    // Đọc hẳn vào bộ nhớ rồi mới lưu: Blob cắt từ file gốc sẽ hỏng nếu người dùng xoá file sau khi nạp
    const blob = new Blob([await file.slice(at, at + i.size).arrayBuffer()], { type: i.type });
    await saveImage({ packId: i.doc ?? id, page: i.page, w: i.w, h: i.h, blob });
    at += i.size;
  }
  for (const { type, size: bytes, ...p } of h.photos ?? []) {
    await savePhoto({ ...p, blob: new Blob([await file.slice(at, at + bytes).arrayBuffer()], { type }) });
    at += bytes;
  }
  const mine = await getMarks(id);
  for (const m of h.marks) await saveMarks(mergeMarks(mine[m.iso], m));
  const checks = await getCheckStates(id);
  const merged = { ...h.checks };
  for (const [k, v] of Object.entries(checks)) if (!merged[k] || merged[k].updatedAt < v.updatedAt) merged[k] = v;
  await saveCheckStates(id, merged);
  for (const p of h.punches) await savePunchItem(p);
  return h.pack;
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
