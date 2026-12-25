'use client';

import { Box, Search } from 'lucide-react';
import { memo, useDeferredValue, useMemo, useState } from 'react';
import { Bar, CARD, LazyList } from '@/components/ui';
import { Finding } from '@/lib/cross-check';
import { IsoMarks } from '@/lib/db';
import { PackContext, Phase, isoKey } from '@/lib/iso-checks';
import { IsoSheet } from '@/lib/iso-parser';
import { sheetProgress } from '@/lib/progress';
import { Map3DTarget } from '@/types/qc';

type Filter = 'ALL' | 'LEFT' | 'NG' | 'REMOVE' | 'DOC';

const flat = (t: string) => t.toUpperCase().replace(/[\s"-]/g, '');

interface Props {
  sheets: IsoSheet[];
  phase: Phase;
  ctx: PackContext;
  marks: Record<string, IsoMarks>;
  findings: Finding[];
  onOpen: (iso: string) => void;
  onMap3d: (t: Map3DTarget) => void;
  packNo: string;
}

function IsoTab({ sheets, phase, ctx, marks, findings, onOpen, onMap3d, packNo }: Props) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');

  // Phần không đổi khi tick: chỉ tính một lần cho mỗi gói
  const fixed = useMemo(() => {
    const doc = new Map<string, number>();
    for (const f of findings) if (f.iso) doc.set(f.iso, (doc.get(f.iso) ?? 0) + 1);
    return sheets.map((s) => ({
      s,
      remove: s.spots.filter((x) => x.kind === 'REMOVE' || x.kind === 'NOTEST').length,
      limit: s.spots.filter((x) => x.kind === 'LIMIT').length,
      rev: s.spots.some((x) => x.kind === 'REVISION'),
      doc: doc.get(s.isoDrawing) ?? 0,
      find: [flat(s.isoDrawing + s.lineNo), ...s.spots.filter((x) => x.tag && x.kind !== 'JOINT').map((x) => flat(`${isoKey(s.isoDrawing)}${x.tag}`))].join('|'),
    }));
  }, [sheets, findings]);
  const rows = useMemo(() => fixed.map((r) => ({ ...r, p: sheetProgress(r.s, phase, ctx, marks[r.s.isoDrawing]) })), [fixed, phase, ctx, marks]);

  const needle = flat(useDeferredValue(q));
  const shown = rows.filter((r) => {
    if (filter === 'LEFT' && r.p.done + r.p.ng >= r.p.total) return false;
    if (filter === 'NG' && !r.p.ng) return false;
    if (filter === 'REMOVE' && !r.remove) return false;
    if (filter === 'DOC' && !r.doc) return false;
    return !needle || r.find.includes(needle);
  });
  const all = rows.reduce((a, r) => ({ total: a.total + r.p.total, done: a.done + r.p.done, ng: a.ng + r.p.ng }), { total: 0, done: 0, ng: 0 });
  const n = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  const chips: [Filter, string][] = [
    ['ALL', `Tất cả ${rows.length}`],
    ['LEFT', `Chưa xong ${n((r) => r.p.done + r.p.ng < r.p.total)}`],
    ['NG', `Có lỗi ${n((r) => r.p.ng > 0)}`],
    ['REMOVE', `Phải tháo ${n((r) => r.remove > 0)}`],
    ['DOC', `Sai khác hồ sơ ${n((r) => r.doc > 0)}`],
  ];

  return (
    <div className="space-y-3 px-3 py-3 lg:space-y-4 lg:py-5">
      <div className={`${CARD} p-3.5 lg:p-5`}>
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="text-[16px] font-bold text-black lg:text-lg">Line walk theo ISO</h1>
          <p className="text-xs font-bold text-slate-900 tabular-nums lg:text-sm">
            <span className="text-black">{all.done}</span>/{all.total} vị trí
            {all.ng ? <span className="text-red-700"> · {all.ng} lỗi</span> : ''}
          </p>
        </div>
        <div className="mt-2">
          <Bar {...all} label={`Đã đạt ${all.done} trên ${all.total} vị trí, ${all.ng} lỗi`} />
        </div>
        <div className="mt-3 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:gap-3">
          <div className="flex min-w-0 flex-1 gap-2">
            <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border-2 border-slate-500 bg-white px-3">
              <Search className="h-4 w-4 shrink-0 text-slate-800" aria-hidden />
              <span className="sr-only">Tìm ISO, line, FLJ, valve, support</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm ISO, line, FLJ, valve, support..." className="h-full min-w-0 flex-1 bg-transparent text-sm font-medium text-black placeholder:text-slate-600 outline-none" />
            </label>
            <button type="button" onClick={() => onMap3d({ kind: 'pack', code: packNo })} className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[#0F1E3A] px-3.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800">
              <Box className="h-4 w-4" /> Map 3D
            </button>
          </div>
          <div className="-mx-3.5 flex gap-1.5 overflow-x-auto px-3.5 lg:mx-0 lg:shrink-0 lg:px-0">
            {chips.map(([f, l]) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
                className={`h-9 shrink-0 rounded-xl border-2 px-3 text-xs font-bold tabular-nums transition lg:h-10 ${
                  filter === f ? 'border-[#0F1E3A] bg-[#0F1E3A] text-white' : 'border-slate-400 bg-white text-slate-950 hover:bg-slate-50'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      </div>

      {shown.length > 0 ? (
        <LazyList
          key={`${filter}|${needle}`}
          className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-3 2xl:grid-cols-3"
          items={shown}
          render={({ s, p, remove, limit, rev, doc }) => (
            <li key={s.page} className={`${CARD} flex items-stretch overflow-hidden transition hover:border-sky-300 hover:shadow-md`}>
              <button type="button" onClick={() => onOpen(s.isoDrawing)} className="min-w-0 flex-1 px-3.5 py-3 text-left transition hover:bg-slate-50/70 active:bg-slate-50">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-[14px] font-bold text-black tabular-nums lg:text-[15px]">
                    {isoKey(s.isoDrawing)} <span className="text-xs font-semibold text-slate-800">Rev {s.rev || '?'}</span>
                  </span>
                  <span className="text-xs font-bold text-slate-950 tabular-nums">
                    {p.done}/{p.total}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-xs font-semibold text-slate-900">{s.lineNo}</span>
                <span className="mt-2 block">
                  <Bar {...p} label={`${p.done} trên ${p.total} vị trí đạt`} />
                </span>
                {(p.ng > 0 || remove > 0 || limit > 0 || rev || doc > 0) && (
                  <span className="mt-2 flex flex-wrap gap-1 text-[11px] font-bold">
                    {p.ng > 0 && <span className="rounded-md border border-red-600 bg-red-100 px-1.5 py-0.5 text-red-950">{p.ng} vị trí lỗi</span>}
                    {remove > 0 && <span className="rounded-md border border-red-500 bg-red-50 px-1.5 py-0.5 text-red-900">{remove} phải tháo</span>}
                    {limit > 0 && <span className="rounded-md border border-slate-500 bg-slate-200 px-1.5 py-0.5 text-slate-950">{limit} cờ đỏ</span>}
                    {doc > 0 && <span className="rounded-md border border-amber-600 bg-amber-100 px-1.5 py-0.5 text-amber-950">{doc} sai khác hồ sơ</span>}
                    {rev && <span className="rounded-md border border-sky-600 bg-sky-100 px-1.5 py-0.5 text-sky-950">Có sửa đổi Rev</span>}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onMap3d({ kind: 'iso', code: s.isoDrawing, isoDrawing: s.isoDrawing, lineNo: s.lineNo })}
                aria-label={`Xem 3D ISO ${isoKey(s.isoDrawing)}`}
                className="flex w-13 shrink-0 flex-col items-center justify-center gap-0.5 border-l border-slate-100 bg-sky-50/50 text-[11px] font-bold text-sky-900 hover:bg-sky-100 active:bg-sky-100"
              >
                <Box className="h-4 w-4" aria-hidden />
                3D
              </button>
            </li>
          )}
        />
      ) : (
        <p className={`${CARD} px-4 py-8 text-center text-sm text-slate-600`}>Không có ISO nào khớp. Thử xoá ô tìm hoặc chọn “Tất cả”.</p>
      )}
    </div>
  );
}

export default memo(IsoTab);
