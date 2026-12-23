'use client';

import { Box, Search } from 'lucide-react';
import { memo, useDeferredValue, useMemo, useState } from 'react';
import { Bar, LazyList } from '@/components/ui';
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
    <div>
      <div className="bg-white px-3 pt-3 pb-2">
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="text-lg font-bold">Đi tuyến theo ISO</h1>
          <p className="text-sm font-bold text-slate-700 tabular-nums">
            {all.done}/{all.total} vị trí{all.ng ? ` · ${all.ng} lỗi` : ''}
          </p>
        </div>
        <div className="mt-1.5">
          <Bar {...all} label={`Đã đạt ${all.done} trên ${all.total} vị trí, ${all.ng} lỗi`} />
        </div>
        <div className="mt-3 flex gap-2">
          <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-400 px-3">
            <Search className="h-5 w-5 shrink-0 text-slate-600" aria-hidden />
            <span className="sr-only">Tìm ISO, line, FLJ, van, support</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ISO, line, FLJ, van, support" className="h-full min-w-0 flex-1 bg-transparent text-base outline-none" />
          </label>
          <button type="button" onClick={() => onMap3d({ kind: 'pack', code: packNo })} className="flex h-12 shrink-0 items-center gap-1.5 rounded-lg bg-sky-900 px-3 text-sm font-bold text-white">
            <Box className="h-5 w-5" /> Map 3D
          </button>
        </div>
        <div className="-mx-3 mt-2 flex gap-1.5 overflow-x-auto px-3">
          {chips.map(([f, l]) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`h-11 shrink-0 rounded-lg border px-3 text-sm font-bold tabular-nums ${filter === f ? 'border-sky-900 bg-sky-900 text-white' : 'border-slate-300 bg-white text-slate-800'}`}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <LazyList
        key={`${filter}|${needle}`}
        className="mt-2 divide-y divide-slate-200 border-y border-slate-300 bg-white"
        items={shown}
        render={({ s, p, remove, limit, rev, doc }) => (
          <li key={s.page} className="flex items-stretch">
            <button type="button" onClick={() => onOpen(s.isoDrawing)} className="min-w-0 flex-1 px-3 py-2.5 text-left active:bg-slate-100">
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-base font-bold tabular-nums">
                  {isoKey(s.isoDrawing)} <span className="text-sm font-normal text-slate-600">Rev {s.rev || '?'}</span>
                </span>
                <span className="text-sm font-bold text-slate-700 tabular-nums">
                  {p.done}/{p.total}
                </span>
              </span>
              <span className="block truncate text-sm text-slate-700">{s.lineNo}</span>
              <span className="mt-1.5 block">
                <Bar {...p} label={`${p.done} trên ${p.total} vị trí đạt`} />
              </span>
              {(p.ng > 0 || remove > 0 || limit > 0 || rev || doc > 0) && (
                <span className="mt-1.5 flex flex-wrap gap-1.5 text-xs font-bold">
                  {p.ng > 0 && <span className="rounded border border-red-300 bg-red-100 px-1.5 py-0.5 text-red-900">{p.ng} vị trí lỗi</span>}
                  {remove > 0 && <span className="rounded border border-red-300 bg-red-50 px-1.5 py-0.5 text-red-800">{remove} thứ phải tháo</span>}
                  {limit > 0 && <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-slate-800">{limit} cờ đỏ</span>}
                  {doc > 0 && <span className="rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-amber-950">{doc} sai khác hồ sơ</span>}
                  {rev && <span className="rounded border border-sky-300 bg-sky-50 px-1.5 py-0.5 text-sky-900">Có sửa đổi Rev</span>}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onMap3d({ kind: 'iso', code: s.isoDrawing, isoDrawing: s.isoDrawing, lineNo: s.lineNo })}
              aria-label={`Xem 3D ISO ${isoKey(s.isoDrawing)}`}
              className="flex w-14 shrink-0 flex-col items-center justify-center gap-0.5 border-l border-slate-200 bg-sky-50/70 text-xs font-bold text-sky-900 active:bg-sky-100"
            >
              <Box className="h-4 w-4" aria-hidden />
              3D
            </button>
          </li>
        )}
      />
      {!shown.length && <p className="bg-white px-3 py-8 text-center text-base text-slate-800">Không có ISO nào khớp. Thử xoá ô tìm hoặc chọn “Tất cả”.</p>}
    </div>
  );
}

export default memo(IsoTab);
