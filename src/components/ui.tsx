'use client';

import type { ReactNode } from 'react';
import { Phase } from '@/lib/iso-checks';

export function PhaseSwitch({ value, onChange }: { value: Phase; onChange: (p: Phase) => void }) {
  return (
    <div className="flex shrink-0 rounded-lg border border-slate-500 p-0.5" role="group" aria-label="Giai đoạn kiểm">
      {(['P02', 'P05'] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={`h-10 rounded-md px-2.5 text-sm font-bold ${value === v ? (v === 'P02' ? 'bg-amber-400 text-slate-950' : 'bg-emerald-400 text-slate-950') : 'text-slate-200'}`}
        >
          {v === 'P02' ? 'P02-A' : 'P05-A'}
        </button>
      ))}
    </div>
  );
}

export function Bar({ done, ng, total, label }: { done: number; ng: number; total: number; label: string }) {
  const pct = (n: number) => (total ? `${(n / total) * 100}%` : '0%');
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-slate-200" role="img" aria-label={label}>
      <span className="bg-emerald-700" style={{ width: pct(done) }} />
      <span className="bg-red-700" style={{ width: pct(ng) }} />
    </div>
  );
}

export function Fold({ title, count, children, open }: { title: string; count?: number | string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="border-b border-slate-300 bg-white">
      <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 px-3 py-2 text-base font-bold text-slate-950">
        <span>{title}</span>
        {count !== undefined && <span className="shrink-0 text-sm font-bold text-slate-600 tabular-nums">{count}</span>}
      </summary>
      <div className="px-3 pb-3">{children}</div>
    </details>
  );
}

/** pinch: nút thay cho thao tác chụm hai ngón, ẩn khi xoay ngang máy vì hết chỗ */
export function ToolButton({ label, onClick, children, pinch }: { label: string; onClick: () => void; children: ReactNode; pinch?: boolean }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className={`h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-900 shadow ${pinch ? 'hidden [@media(min-height:480px)]:flex' : 'flex'}`}>
      {children}
    </button>
  );
}
