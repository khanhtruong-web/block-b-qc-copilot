'use client';

import { ScanLine, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Bar } from '@/components/ui';
import { Finding } from '@/lib/cross-check';
import { IsoMarks } from '@/lib/db';
import { PackContext, Phase, isoKey } from '@/lib/iso-checks';
import { IsoSheet } from '@/lib/iso-parser';
import { sheetProgress } from '@/lib/progress';

type Filter = 'ALL' | 'LEFT' | 'NG' | 'REMOVE' | 'DOC';

interface Props {
  sheets: IsoSheet[];
  phase: Phase;
  ctx: PackContext;
  marks: Record<string, IsoMarks>;
  findings: Finding[];
  onOpen: (iso: string) => void;
  onScan: () => void;
}

export default function IsoTab({ sheets, phase, ctx, marks, findings, onOpen, onScan }: Props) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');

  const rows = useMemo(
    () =>
      sheets.map((s) => ({
        s,
        p: sheetProgress(s, phase, ctx, marks[s.isoDrawing]),
        remove: s.spots.filter((x) => x.kind === 'REMOVE' || x.kind === 'NOTEST').length,
        limit: s.spots.filter((x) => x.kind === 'LIMIT').length,
        rev: s.spots.some((x) => x.kind === 'REVISION'),
        doc: findings.filter((f) => f.iso === s.isoDrawing),
      })),
    [sheets, phase, ctx, marks, findings]
  );

  const flat = (t: string) => t.toUpperCase().replace(/[\s"-]/g, '');
  const needle = flat(q);
  const shown = rows.filter((r) => {
    if (filter === 'LEFT' && r.p.done + r.p.ng >= r.p.total) return false;
    if (filter === 'NG' && !r.p.ng) return false;
    if (filter === 'REMOVE' && !r.remove) return false;
    if (filter === 'DOC' && !r.doc.length) return false;
    if (!needle) return true;
    return flat(r.s.isoDrawing + r.s.lineNo).includes(needle) || r.s.spots.some((x) => x.tag && x.kind !== 'JOINT' && flat(`${isoKey(r.s.isoDrawing)}${x.tag}`).includes(needle));
  });
  const all = rows.reduce((a, r) => ({ total: a.total + r.p.total, done: a.done + r.p.done, ng: a.ng + r.p.ng }), { total: 0, done: 0, ng: 0 });
  const n = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  const chips: [Filter, string][] = [
    ['ALL', `Tất cả ${rows.length}`],
    ['LEFT', `Chưa xong ${n((r) => r.p.done + r.p.ng < r.p.total)}`],
    ['NG', `Có lỗi ${n((r) => r.p.ng > 0)}`],
    ['REMOVE', `Phải tháo ${n((r) => r.remove > 0)}`],
    ['DOC', `Sai khác hồ sơ ${n((r) => r.doc.length > 0)}`],
  ];

  return (
    <div>
      <div className="bg-white px-3 pt-3 pb-2">
        <div className="flex items-baseline justify-between">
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
          <button type="button" onClick={onScan} className="flex h-12 shrink-0 items-center gap-1.5 rounded-lg bg-sky-900 px-3 text-sm font-bold text-white">
            <ScanLine className="h-5 w-5" /> Chụp tag
          </button>
        </div>
        <div className="-mx-3 mt-2 flex gap-1.5 overflow-x-auto px-3">
          {chips.map(([f, l]) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`h-10 shrink-0 rounded-lg border px-3 text-sm font-bold tabular-nums ${filter === f ? 'border-sky-900 bg-sky-900 text-white' : 'border-slate-300 bg-white text-slate-800'}`}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <ul className="mt-2 divide-y divide-slate-200 border-y border-slate-300 bg-white">
        {shown.map(({ s, p, remove, limit, rev, doc }) => (
          <li key={s.page} className="[contain-intrinsic-size:auto_92px] [content-visibility:auto]">
            <button type="button" onClick={() => onOpen(s.isoDrawing)} className="block w-full px-3 py-2.5 text-left active:bg-slate-100">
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
              {(p.ng > 0 || remove > 0 || limit > 0 || rev || doc.length > 0) && (
                <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs font-bold">
                  {p.ng > 0 && <span className="text-red-800">{p.ng} vị trí lỗi</span>}
                  {remove > 0 && <span className="text-red-800">{remove} thứ phải tháo</span>}
                  {limit > 0 && <span className="text-slate-700">{limit} cờ đỏ</span>}
                  {doc.length > 0 && <span className="text-amber-800">{doc.length} sai khác hồ sơ</span>}
                  {rev && <span className="text-slate-600">Có sửa đổi Rev</span>}
                </span>
              )}
            </button>
          </li>
        ))}
        {!shown.length && <li className="px-3 py-8 text-center text-sm text-slate-700">Không có ISO nào khớp. Thử xoá ô tìm hoặc chọn “Tất cả”.</li>}
      </ul>
    </div>
  );
}
