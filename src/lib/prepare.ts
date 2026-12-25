/**
 * Dựng sẵn ảnh bản vẽ để ra công trường mở tức thì, không cần PDF và không cần mạng.
 * Chạy nền từng trang một; trang inspector đang mở luôn được ưu tiên.
 */
import { PageImage, getImage, getPdf, getPidMaps, getSheets, getTestPack, getText, listImagePages, saveImage, savePidMaps, saveSheets, stdPack } from '@/lib/db';
import { ISO_TRACE_V, IsoSheet, buildIsoSheet } from '@/lib/iso-parser';
import { unpack } from '@/lib/page-text';
import { readPageText, renderPage, sessionFor, traceIso, tracePid } from '@/lib/pdf-session';
import { PID_MAP_V, PidMap, readPidMap } from '@/lib/pid-map';
import { hostedPage } from '@/lib/std-pages';
import { TestPackData } from '@/types/qc';

let urgent = 0;
/** tờ ISO inspector vừa mở, được đọc lại trước */
let viewing = 0;
let chain: Promise<unknown> = Promise.resolve();

function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn);
  chain = next.catch(() => undefined);
  return next;
}

/** Chờ trang đang dựng dở xong hẳn, để không ghi đè ảnh cũ lên gói vừa nạp lại */
export function settled(): Promise<unknown> {
  return chain;
}

export type PageKind = 'ISO' | 'PID' | 'OTHER';

export interface BuiltPage {
  image: PageImage;
  sheet: IsoSheet | null;
  map?: PidMap;
}

export const kindOf = (pack: TestPackData, page: number): PageKind => {
  const c = pack.pageIndex.find((p) => p.pageNumber === page)?.category;
  return c === 'ISO' || c === 'PID' ? c : 'OTHER';
};

async function build(packId: string, page: number, kind: PageKind): Promise<BuiltPage | null> {
  const doc = await sessionFor(packId, () => getPdf(packId));
  if (!doc) return null;
  const p = await doc.getPage(page);
  const text = kind === 'OTHER' ? null : await readPageText(p);
  const r = await renderPage(p, { trace: kind === 'OTHER' ? undefined : kind });
  const image: PageImage = { packId, page, w: r.w, h: r.h, blob: r.blob };
  const sheet = text && kind === 'ISO' ? buildIsoSheet({ page, w: text.w, h: text.h, toks: text.toks, segs: r.segs }) : null;
  // Tờ P&ID có khi tô nhiều gói: phải biết số gói này mới lấy đúng phần của nó
  const map = text && kind === 'PID' ? readPidMap({ page, w: text.w, h: text.h, toks: text.toks, lines: r.lines, pack: (await getTestPack(packId))?.cover.testPackNo }) : undefined;
  await saveImage(image);
  if (sheet) await saveSheets(packId, [sheet]);
  if (map) await savePidMaps(packId, [map]);
  return { image, sheet, map };
}

/**
 * Bản đồ P&ID của gói: tờ nào chưa có, hoặc do bản app cũ đọc, thì đọc lại.
 * Còn PDF thì lần theo nét vẽ nên biết van, vent, drain nằm trên line nào; hết PDF thì chỉ đọc được chữ,
 * nên máy chỉ nhận file .qcpack giữ nguyên bản đã lần nét của người gửi, dù do bản app cũ đọc.
 */
export async function ensurePidMaps(pack: TestPackData, hasPdf: boolean, signal: AbortSignal, onMap: (m: PidMap) => void): Promise<void> {
  const have = new Map((await getPidMaps(pack.id)).map((m) => [m.page, m]));
  for (const { sourcePage: page } of pack.pids) {
    const old = have.get(page);
    if (old && (old.v === PID_MAP_V ? old.traced || old.tried || !hasPdf : old.traced && !hasPdf)) continue;
    while (urgent > 0 && !signal.aborted) await new Promise((r) => setTimeout(r, 120));
    if (signal.aborted) return;
    const map = await exclusive(async () => {
      if (signal.aborted) return null;
      const doc = hasPdf ? await sessionFor(pack.id, () => getPdf(pack.id)) : null;
      if (doc) {
        const p = await doc.getPage(page);
        const t = await readPageText(p);
        return readPidMap({ page, w: t.w, h: t.h, toks: t.toks, lines: await tracePid(p), pack: pack.cover.testPackNo });
      }
      const t = await getText(pack.id, page);
      return t && readPidMap({ page, w: t.w, h: t.h, toks: unpack(t) });
    }).catch(() => null);
    if (!map || signal.aborted) continue;
    await savePidMaps(pack.id, [map]);
    onMap(map);
    await new Promise((r) => setTimeout(r, 30));
  }
}

/** Tờ ISO do bản app trước đọc: điểm bấm còn lệch, chưa biết phạm vi cờ đỏ */
export const oldSheet = (s: IsoSheet) => (s.v ?? 0) < ISO_TRACE_V;

/**
 * Đọc lại nét vẽ của các tờ ISO cũ từ PDF để điểm bấm và phạm vi cờ đỏ đúng.
 * Không dựng lại ảnh; mã từng vị trí giữ nguyên nên kết quả đã kiểm không mất.
 */
export async function ensureIsoSheets(pack: TestPackData, signal: AbortSignal, onSheet: (s: IsoSheet) => void): Promise<void> {
  const images = new Set(await listImagePages(pack.id));
  const todo = new Map((await getSheets(pack.id)).filter((s) => images.has(s.page) && oldSheet(s)).map((s) => [s.page, s]));
  while (todo.size) {
    const page = todo.has(viewing) ? viewing : [...todo.keys()][0];
    const old = todo.get(page)!;
    todo.delete(page);
    while (urgent > 0 && !signal.aborted) await new Promise((r) => setTimeout(r, 120));
    if (signal.aborted) return;
    const sheet = await exclusive(async () => {
      const doc = signal.aborted ? null : await sessionFor(pack.id, () => getPdf(pack.id));
      if (!doc) return null;
      const p = await doc.getPage(page);
      const t = await readPageText(p);
      const made = buildIsoSheet({ page, w: t.w, h: t.h, toks: t.toks, segs: await traceIso(p) });
      // PDF trên máy là Rev khác với bản vẽ đang dùng (nhận từ đồng nghiệp) thì giữ bản đang dùng.
      // Trường hợp nào cũng ghi số phiên bản, để lần sau mở gói không thử lại nữa
      const same = made.isoDrawing === old.isoDrawing && made.rev === old.rev && made.traced;
      return { ...(same ? made : old), v: ISO_TRACE_V };
    }).catch(() => null);
    if (!sheet || signal.aborted) continue;
    await saveSheets(pack.id, [sheet]);
    onSheet(sheet);
    await new Promise((r) => setTimeout(r, 30));
  }
}

/** Lấy ảnh một trang; chưa có thì dựng ngay, chen trước hàng đợi nền */
export async function ensurePage(packId: string, page: number, kind: PageKind): Promise<BuiltPage | null> {
  if (kind === 'ISO') viewing = page;
  const cached = await getImage(packId, page);
  if (cached) return { image: cached, sheet: null };
  urgent++;
  try {
    return await exclusive(async () => {
      const again = await getImage(packId, page);
      return again ? { image: again, sheet: null } : build(packId, page, kind);
    });
  } finally {
    urgent--;
  }
}

/**
 * Một trang của tài liệu chuẩn: ảnh đã lưu, rồi PDF người dùng nạp, rồi ảnh trên máy chủ.
 * null: máy không có PDF và cũng chưa nạp gói nào của dự án.
 */
export async function ensureStdPage(doc: 'SUP' | 'PMS', page: number, hosted: boolean): Promise<PageImage | null> {
  const local = await ensurePage(stdPack(doc), page, 'OTHER');
  return local?.image ?? (hosted ? hostedPage(doc, page) : null);
}

/** P&ID làm trước vì mọi tờ ISO đều cần để so; ISO đang mở vẫn được chen lên đầu */
export function pagesToPrepare(pack: TestPackData): { page: number; kind: PageKind }[] {
  const by = (cats: string[]) => pack.pageIndex.filter((p) => cats.includes(p.category));
  return [
    ...by(['PID']).map((p) => ({ page: p.pageNumber, kind: 'PID' as const })),
    ...by(['ISO']).map((p) => ({ page: p.pageNumber, kind: 'ISO' as const })),
    ...by(['SUPPORT_SPS', 'SUPPORT_STD', 'P05_A_BOLT']).map((p) => ({ page: p.pageNumber, kind: 'OTHER' as const })),
  ];
}

export async function preparePack(
  pack: TestPackData,
  signal: AbortSignal,
  onStep: (done: number, total: number, made: BuiltPage | null) => void
): Promise<void> {
  const all = pagesToPrepare(pack);
  const have = new Set(await listImagePages(pack.id));
  const todo = all.filter((p) => !have.has(p.page));
  let done = all.length - todo.length;
  const failed: number[] = [];
  onStep(done, all.length, null);
  for (const t of todo) {
    while (urgent > 0 && !signal.aborted) await new Promise((r) => setTimeout(r, 120));
    if (signal.aborted) return;
    let r: BuiltPage | null;
    try {
      r = await exclusive(async () => {
        if (signal.aborted) return null;
        return (await getImage(pack.id, t.page)) ? null : build(pack.id, t.page, t.kind);
      });
    } catch (e) {
      // Hết bộ nhớ hay file hỏng thì trang nào cũng lỗi: dừng. Riêng một vài trang thì bỏ qua, dựng tiếp các trang sau
      failed.push(t.page);
      if ((e as { name?: string }).name === 'QuotaExceededError' || failed.length > 5) throw e;
      continue;
    }
    if (signal.aborted) return;
    done++;
    onStep(done, all.length, r);
    // Nhường luồng chính cho thao tác chạm
    await new Promise((r2) => setTimeout(r2, 30));
  }
  if (failed.length) throw new Error(`trang ${failed.join(', ')} của PDF không vẽ ra được`);
}
