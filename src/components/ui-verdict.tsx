'use client';

import { CircleCheck, CircleX, Info, TriangleAlert } from 'lucide-react';
import type { SpecVerdict } from '@/lib/piping-class';

const LOOK = {
  OK: { icon: CircleCheck, box: 'text-slate-900', mark: 'text-emerald-700', label: 'Khớp' },
  WARN: { icon: TriangleAlert, box: 'rounded-lg bg-amber-50 px-2 text-amber-950', mark: 'text-amber-700', label: 'Cần xác nhận' },
  NG: { icon: CircleX, box: 'rounded-lg bg-red-50 px-2 text-red-950', mark: 'text-red-700', label: 'Không khớp' },
  INFO: { icon: Info, box: 'text-slate-700', mark: 'text-slate-500', label: 'Thông tin' },
} as const;

const ORDER = { NG: 0, WARN: 1, OK: 2, INFO: 3 } as const;

export function VerdictList({ list, onPage }: { list: SpecVerdict[]; onPage?: (page: number) => void }) {
  if (!list.length) return null;
  return (
    <ul className="mt-1 space-y-1 text-sm">
      {[...list]
        .sort((a, b) => ORDER[a.level] - ORDER[b.level])
        .map((v) => {
          const { icon: Icon, box, mark, label } = LOOK[v.level];
          return (
            <li key={v.text} className={`flex gap-2 py-1 ${box}`} data-level={v.level}>
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${mark}`} aria-label={label} />
              <div className="min-w-0 flex-1">
                <p className={v.level === 'NG' || v.level === 'WARN' ? 'font-bold' : ''}>{v.text}</p>
                {v.detail && <p className="text-xs break-words opacity-80">{v.detail}</p>}
              </div>
              {v.page && onPage && (
                <button type="button" onClick={() => onPage(v.page!)} className="h-11 shrink-0 px-2 text-xs font-bold text-sky-900 underline">
                  Tr.{v.page}
                </button>
              )}
            </li>
          );
        })}
    </ul>
  );
}

export function Swatch({ hex, label }: { hex: string; label: string }) {
  return <span role="img" aria-label={label} className="inline-block h-7 w-12 shrink-0 rounded border border-slate-500 align-middle" style={{ backgroundColor: hex }} />;
}
