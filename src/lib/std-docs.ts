/**
 * Tài liệu chuẩn dự án người dùng nạp một lần trên máy: Pipe Support Standard và Piping Material Specification.
 * PDF giữ lại trên máy để dựng đúng trang bản vẽ khi bấm; không gửi đi đâu.
 */
import { StdLibrary, getStd, savePdf, saveStd, stdPack } from '@/lib/db';
import { buildPipingSpec, isPipingSpec } from '@/lib/piping-class';
import { closeSession, openPdf, readPageText } from '@/lib/pdf-session';
import { ensureStdPage } from '@/lib/prepare';
import { builtinReady, ensureBuiltinStd, isBuiltinRev } from '@/lib/std-builtin';
import { BadCode, hostedOk } from '@/lib/std-pages';
import { StdPage, buildSupportStandard, decodeSupport, isSupportStandard, latestRev } from '@/lib/support-standard';
import type { IsoSheet } from '@/lib/iso-parser';
import { classOfLine } from '@/lib/piping-class';

export type StdId = 'SUP' | 'PMS';

export const STD_NAME: Record<StdId, string> = {
  SUP: 'Pipe Support Standard (STD 00003-00)',
  PMS: 'Piping Material Specification (SPC 00002-00)',
};

/** Nhận ra tài liệu chuẩn từ ba trang đầu; trả null nếu là file khác (ví dụ một gói test pack) */
export async function importStandard(file: File, onProgress: (pct: number, text: string) => void): Promise<StdId | null> {
  const doc = await openPdf(file);
  try {
    const pages: StdPage[] = [];
    const read = async (n: number) => {
      const p = await doc.getPage(n);
      const t = await readPageText(p);
      p.cleanup();
      pages.push({ page: n, w: t.w, h: t.h, toks: t.toks });
    };
    for (let i = 1; i <= Math.min(3, doc.numPages); i++) await read(i);
    // Gói test pack cũng nhắc tới hai số tài liệu này ở khung tên ISO, nên loại trước theo số TP
    if (pages.some((p) => p.toks.some((t) => /^TP-[A-Z]{3,4}-\d{2}-/.test(t.s)))) return null;
    const id: StdId | null = isSupportStandard(pages) ? 'SUP' : isPipingSpec(pages) ? 'PMS' : null;
    if (!id) return null;
    // Đúng Rev đã bóc sẵn trong app: giữ số liệu của app, chỉ lưu PDF để xem bản vẽ khi mất mạng
    if (isBuiltinRev(id, latestRev(pages.slice(0, 1))) && builtinReady(id)) {
      closeSession();
      await savePdf(stdPack(id), file);
      await ensureBuiltinStd(await getStd());
      return id;
    }
    for (let i = 4; i <= doc.numPages; i++) {
      await read(i);
      if (i % 5 === 0 || i === doc.numPages) onProgress(Math.round((i / doc.numPages) * 95), `${STD_NAME[id]}: trang ${i}/${doc.numPages}`);
    }
    const std = id === 'SUP' ? buildSupportStandard(pages, file.name) : buildPipingSpec(pages, file.name);
    const found = std.id === 'SUP' ? Object.keys(std.index).length : Object.keys(std.classes).length;
    if (!found) throw new Error('File đúng tên tài liệu nhưng không có lớp chữ để đọc');
    closeSession();
    await savePdf(stdPack(id), file);
    await saveStd(std);
    return id;
  } finally {
    await doc.loadingTask.destroy();
  }
}

/** Trang tài liệu chuẩn mà gói này cần: dựng sẵn để mở được khi mất mạng và gửi kèm gói .qcpack */
export function stdPagesFor(sheets: IsoSheet[], frames: string[], std: StdLibrary): { id: StdId; page: number }[] {
  const out = new Map<string, { id: StdId; page: number }>();
  const add = (id: StdId, page: number) => out.set(`${id}${page}`, { id, page });
  if (std.sup) {
    const codes = new Set<string>();
    for (const s of sheets) for (const b of s.bom) if (b.cat === 'SUPPORTS') {
      const it = decodeSupport(b.desc);
      if (it) codes.add(it.std);
    }
    for (const c of codes) for (const p of std.sup.index[c]?.pages.slice(0, 2) ?? []) add('SUP', p);
    for (const f of new Set(frames)) for (const p of std.sup.index[f]?.pages.slice(0, 1) ?? []) add('SUP', p);
  }
  if (std.pms) for (const c of new Set(sheets.map((s) => classOfLine(s.lineNo)))) for (const p of std.pms.classes[c]?.pages ?? []) add('PMS', p);
  return [...out.values()];
}

export async function prepareStd(list: { id: StdId; page: number }[], std: StdLibrary, signal: AbortSignal): Promise<void> {
  for (const { id, page } of list) {
    if (signal.aborted) return;
    try {
      await ensureStdPage(id, page, hostedOk(std, id));
    } catch (e) {
      // Mất mạng hoặc khoá đã đổi: thôi, trang nào bấm tới sẽ báo lại
      if (e instanceof BadCode || !navigator.onLine) return;
    }
    await new Promise((r) => setTimeout(r, 30));
  }
}
