/**
 * Dựng sẵn ảnh bản vẽ để ra công trường mở tức thì, không cần PDF và không cần mạng.
 * Chạy nền từng trang một; trang inspector đang mở luôn được ưu tiên.
 */
import { PageImage, getImage, getPdf, listImagePages, saveImage, saveSheets, stdPack } from '@/lib/db';
import { IsoSheet, buildIsoSheet } from '@/lib/iso-parser';
import { readPageText, renderPage, sessionFor } from '@/lib/pdf-session';
import { hostedPage } from '@/lib/std-pages';
import { TestPackData } from '@/types/qc';

let urgent = 0;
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

export interface BuiltPage {
  image: PageImage;
  sheet: IsoSheet | null;
}

async function build(packId: string, page: number, isIso: boolean): Promise<BuiltPage | null> {
  const doc = await sessionFor(packId, () => getPdf(packId));
  if (!doc) return null;
  const p = await doc.getPage(page);
  const text = isIso ? await readPageText(p) : null;
  const r = await renderPage(p, { trace: isIso });
  const image: PageImage = { packId, page, w: r.w, h: r.h, blob: r.blob };
  const sheet = text ? buildIsoSheet({ page, w: text.w, h: text.h, toks: text.toks, segs: r.segs }) : null;
  await saveImage(image);
  if (sheet) await saveSheets(packId, [sheet]);
  return { image, sheet };
}

/** Lấy ảnh một trang; chưa có thì dựng ngay, chen trước hàng đợi nền */
export async function ensurePage(packId: string, page: number, isIso: boolean): Promise<BuiltPage | null> {
  const cached = await getImage(packId, page);
  if (cached) return { image: cached, sheet: null };
  urgent++;
  try {
    return await exclusive(async () => {
      const again = await getImage(packId, page);
      return again ? { image: again, sheet: null } : build(packId, page, isIso);
    });
  } finally {
    urgent--;
  }
}

/**
 * Một trang của tài liệu chuẩn: ảnh đã lưu, rồi PDF người dùng nạp, rồi ảnh trên máy chủ.
 * null: máy không có PDF và cũng chưa có mã đội.
 */
export async function ensureStdPage(doc: 'SUP' | 'PMS', page: number, hosted: boolean): Promise<PageImage | null> {
  const local = await ensurePage(stdPack(doc), page, false);
  return local?.image ?? (hosted ? hostedPage(doc, page) : null);
}

export function pagesToPrepare(pack: TestPackData): { page: number; iso: boolean }[] {
  const by = (cats: string[]) => pack.pageIndex.filter((p) => cats.includes(p.category));
  return [
    ...by(['ISO']).map((p) => ({ page: p.pageNumber, iso: true })),
    ...by(['PID']).map((p) => ({ page: p.pageNumber, iso: false })),
    ...by(['SUPPORT_SPS', 'SUPPORT_STD', 'P05_A_BOLT']).map((p) => ({ page: p.pageNumber, iso: false })),
  ];
}

export async function preparePack(
  pack: TestPackData,
  signal: AbortSignal,
  onStep: (done: number, total: number, sheet: IsoSheet | null) => void
): Promise<void> {
  const all = pagesToPrepare(pack);
  const have = new Set(await listImagePages(pack.id));
  const todo = all.filter((p) => !have.has(p.page));
  let done = all.length - todo.length;
  onStep(done, all.length, null);
  for (const t of todo) {
    while (urgent > 0 && !signal.aborted) await new Promise((r) => setTimeout(r, 120));
    if (signal.aborted) return;
    const r = await exclusive(async () => {
      if (signal.aborted) return null;
      return (await getImage(pack.id, t.page)) ? null : build(pack.id, t.page, t.iso);
    });
    if (signal.aborted) return;
    done++;
    onStep(done, all.length, r?.sheet ?? null);
    // Nhường luồng chính cho thao tác chạm
    await new Promise((r2) => setTimeout(r2, 30));
  }
}
