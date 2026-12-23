/**
 * Số liệu tài liệu chuẩn bóc sẵn, chép vào máy ở lần mở đầu tiên để dùng khi mất mạng.
 *  - 00003-00: mục lục support và bảng kích thước, ai mở app cũng có. Ý kiến COMPANY chỉ mở trên máy có gói test của dự án.
 *  - 00002-00: bảng piping class, cũng chỉ mở trên máy có gói test. Người dùng tự nạp file PDF cũng được.
 */
import { StdLibrary, saveStd } from '@/lib/db';
import type { PipingSpec } from '@/lib/piping-class';
import { hasCode, hostedData } from '@/lib/std-pages';
import type { StdComments, SupportStandard } from '@/lib/support-standard';

/** v tăng khi số liệu bóc sẵn được sửa: máy đang giữ bản cũ của cùng Rev sẽ tự thay */
const BUILTIN = {
  SUP: { rev: 'N01', v: 1 },
  PMS: { rev: 'N01', v: 1 },
} as const;
const SUP_URL = '/std/sup-00003-00-N01.json';

/** Rev này app có sẵn số liệu đã kiểm, tốt hơn bản tự đọc từ PDF */
export const isBuiltinRev = (id: 'SUP' | 'PMS', rev: string) => rev === BUILTIN[id].rev;
export const builtinReady = (id: 'SUP' | 'PMS') => id === 'SUP' || hasCode();

/** Người dùng nạp Rev khác thì giữ bản của họ */
const stale = (now: { rev: string; v?: number } | null, id: 'SUP' | 'PMS') => !now || (now.rev === BUILTIN[id].rev && (now.v ?? 0) < BUILTIN[id].v);

async function support(now: SupportStandard | null): Promise<SupportStandard | null> {
  let doc = now;
  if (stale(now, 'SUP')) {
    const r = await fetch(SUP_URL).catch(() => null);
    if (r?.ok) doc = { ...((await r.json()) as SupportStandard), builtin: true };
  }
  if (doc && doc.rev === BUILTIN.SUP.rev && !doc.comments) {
    const extra = await hostedData<{ comments: StdComments }>('SUP', BUILTIN.SUP.v).catch(() => null);
    if (extra) doc = { ...doc, ...extra };
  }
  if (doc && doc !== now) await saveStd(doc);
  return doc;
}

async function piping(now: PipingSpec | null): Promise<PipingSpec | null> {
  if (!stale(now, 'PMS')) return now;
  const data = await hostedData<PipingSpec>('PMS', BUILTIN.PMS.v).catch(() => null);
  if (!data) return now;
  const doc = { ...data, builtin: true };
  await saveStd(doc);
  return doc;
}

/** Không có gì mới thì trả lại đúng object cũ, để màn hình khỏi đối chiếu lại cả gói */
export async function ensureBuiltinStd(have: StdLibrary): Promise<StdLibrary> {
  const [sup, pms] = await Promise.all([support(have.sup), piping(have.pms)]);
  return sup === have.sup && pms === have.pms ? have : { sup, pms };
}
