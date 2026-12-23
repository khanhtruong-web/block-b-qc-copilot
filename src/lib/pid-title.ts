/** Khung tên của tờ P&ID: số bản vẽ, Rev và tên nằm ngay dưới các nhãn in sẵn */
import type { Tok } from '@/lib/iso-parser';
import type { TestPackData } from '@/types/qc';

const PID_NO = /^PQ-[A-Z0-9]{4}-[A-Z]{3}-PID-[A-Z]{3}-\d{5}-\d{2}$/;

export interface PidTitle {
  pidNo: string;
  rev: string;
  title: string;
}

/** Chữ nằm ngay dưới một nhãn của khung tên */
function below(toks: Tok[], label: RegExp, want: RegExp, reach: number): Tok | undefined {
  const at = toks.filter((t) => label.test(t.s)).sort((a, b) => b.y - a.y)[0];
  if (!at) return undefined;
  return toks
    .filter((t) => want.test(t.s) && t.y > at.y && t.y - at.y < 40 && t.x > at.x - 40 && t.x < at.x + reach)
    .sort((a, b) => a.y - b.y || Math.abs(a.x - at.x) - Math.abs(b.x - at.x))[0];
}

/** null khi trang không có khung tên kiểu này */
export function pidTitle(toks: Tok[]): PidTitle | null {
  const no = below(toks, /DRAWING NUMBER/i, PID_NO, 380);
  if (!no) return null;
  const rev = below(toks, /^REVISION\s*:?$/i, /^[A-Z]\d{2}$/, 90);
  const head = toks.filter((t) => /^PIPING AND INSTRUMENTATION DIAGRAM$/i.test(t.s)).sort((a, b) => b.y - a.y)[0];
  const mid = head && head.x + head.w / 2;
  const name = head
    ? toks
        .filter((t) => t.y > head.y + 4 && t.y < no.y - 14 && Math.abs(t.x + t.w / 2 - mid!) < 60 && Math.abs(t.h - head.h) < 1.5 && Math.abs(t.a) < 4)
        .sort((a, b) => a.y - b.y)
        .map((t) => t.s)
        .join(' ')
    : '';
  return { pidNo: no.s, rev: rev?.s ?? '', title: name };
}

type Read = (page: number) => Promise<Tok[] | null>;

/** Gói lưu từ bản app trước đọc nhầm số P&ID của tờ cầu nối: đọc lại khung tên từ lớp chữ đã có trên máy. null là không có gì đổi */
export async function upgradePids(pack: TestPackData, read: Read): Promise<TestPackData | null> {
  let changed = false;
  const pids = [];
  for (const p of pack.pids) {
    const toks = p.titled ? null : await read(p.sourcePage);
    const t = toks && pidTitle(toks);
    if (!t) {
      pids.push(p);
      continue;
    }
    changed = true;
    pids.push({ ...p, pidNo: t.pidNo, rev: t.rev || p.rev, title: t.title || p.title, titled: true });
  }
  if (!changed) return null;
  const no = new Map(pids.map((p) => [p.sourcePage, p.pidNo]));
  return { ...pack, pids, pageIndex: pack.pageIndex.map((x) => (x.category === 'PID' && no.has(x.pageNumber) ? { ...x, drawingNo: no.get(x.pageNumber) } : x)) };
}
