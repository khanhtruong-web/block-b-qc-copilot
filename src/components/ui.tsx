'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Phase } from '@/lib/iso-checks';

/** Màu của giai đoạn đang kiểm: thấy ngay mình đang ghi vào P02-A hay P05-A */
export const PHASE_LINE: Record<Phase, string> = { P02: 'border-amber-400', P05: 'border-emerald-400' };

export function PhaseSwitch({ value, onChange, short }: { value: Phase; onChange: (p: Phase) => void; short?: boolean }) {
  return (
    <div className="flex shrink-0 rounded-lg border border-slate-500 p-0.5" role="group" aria-label="Giai đoạn kiểm">
      {(['P02', 'P05'] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          aria-label={v === 'P02' ? 'P02-A, trước thử áp' : 'P05-A, sau thử áp'}
          onClick={() => onChange(v)}
          className={`h-11 rounded-md px-2.5 text-sm font-bold ${value === v ? (v === 'P02' ? 'bg-amber-400 text-slate-950' : 'bg-emerald-400 text-slate-950') : 'text-slate-200'}`}
        >
          {short ? v : `${v}-A`}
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

/** Phần bên trong chỉ dựng khi mở ra, nên trang nhiều mục vẫn nhẹ */
export function Fold({ title, count, children, open }: { title: string; count?: number | string; children: ReactNode; open?: boolean }) {
  const [on, setOn] = useState(Boolean(open));
  return (
    <details open={on} onToggle={(e) => setOn(e.currentTarget.open)} className="border-b border-slate-300 bg-white">
      <summary className="flex min-h-13 cursor-pointer items-center justify-between gap-2 px-3 py-2 text-base font-bold text-slate-950">
        <span>{title}</span>
        {count !== undefined && <span className="shrink-0 text-sm font-bold text-slate-600 tabular-nums">{count}</span>}
      </summary>
      {on && <div className="px-3 pb-3">{children}</div>}
    </details>
  );
}

/** Danh sách dài: dựng dần khi cuộn tới, gói vài trăm ISO vẫn mở tức thì */
export function LazyList<T>({ items, render, step = 40, className }: { items: T[]; render: (item: T, i: number) => ReactNode; step?: number; className?: string }) {
  const [n, setN] = useState(step);
  const end = useRef<HTMLLIElement>(null);
  const more = n < items.length;
  useEffect(() => {
    const el = end.current;
    if (!el || !more) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setN((x) => x + step), { rootMargin: '900px' });
    io.observe(el);
    return () => io.disconnect();
  }, [more, n, step]);
  return (
    <ul className={className}>
      {items.slice(0, n).map(render)}
      {more && (
        <li ref={end} className="px-3 py-4 text-center text-sm text-slate-700">
          Còn {items.length - n} dòng
        </li>
      )}
    </ul>
  );
}

export function ToolButton({ label, onClick, children, on }: { label: string; onClick: () => void; children: ReactNode; on?: boolean }) {
  return (
    <button type="button" aria-label={label} aria-expanded={on} onClick={onClick} className={`flex h-12 w-12 items-center justify-center rounded-xl border shadow-md ${on ? 'border-sky-900 bg-sky-900 text-white' : 'border-slate-300 bg-white text-slate-900'}`}>
      {children}
    </button>
  );
}

export const FIELD = 'mt-1 h-12 w-full rounded-lg border border-slate-400 bg-white px-3 text-base font-normal';
