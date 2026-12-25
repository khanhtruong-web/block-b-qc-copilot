'use client';

import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Phase } from '@/lib/iso-checks';

/** Màu viền nhấn của giai đoạn đang kiểm */
export const PHASE_LINE: Record<Phase, string> = { P02: 'border-amber-400', P05: 'border-emerald-400' };

/** Thẻ nền trắng chuẩn toàn app — bo góc mềm, đổ bóng nhẹ như giao diện command center */
export const CARD = 'rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]';

export function PhaseSwitch({ value, onChange, short }: { value: Phase; onChange: (p: Phase) => void; short?: boolean }) {
  return (
    <div className="flex shrink-0 rounded-xl border border-white/15 bg-white/10 p-0.5" role="group" aria-label="Giai đoạn kiểm">
      {(['P02', 'P05'] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          aria-label={v === 'P02' ? 'P02-A, trước thử áp' : 'P05-A, sau thử áp'}
          onClick={() => onChange(v)}
          className={`relative h-8 rounded-lg px-2.5 text-xs font-bold transition before:absolute before:-inset-y-1.5 before:inset-x-0 ${
            value === v
              ? v === 'P02'
                ? 'bg-amber-400 text-slate-950 shadow-xs'
                : 'bg-emerald-400 text-slate-950 shadow-xs'
              : 'text-slate-200 hover:text-white'
          }`}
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
    <div className="flex h-2 overflow-hidden rounded-full bg-slate-200/90" role="img" aria-label={label}>
      <span className="bg-emerald-600 transition-all" style={{ width: pct(done) }} />
      <span className="bg-rose-600 transition-all" style={{ width: pct(ng) }} />
    </div>
  );
}

/** Khối gập dạng thẻ sạch sẽ, chỉ dựng nội dung khi mở ra */
export function Fold({ title, count, children, open }: { title: string; count?: number | string; children: ReactNode; open?: boolean }) {
  const [on, setOn] = useState(Boolean(open));
  return (
    <details
      open={on}
      onToggle={(e) => setOn(e.currentTarget.open)}
      className="group overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-[14px] font-bold text-slate-900 select-none [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 leading-snug">{title}</span>
        <span className="flex shrink-0 items-center gap-1.5">
          {count !== undefined && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700 tabular-nums">
              {count}
            </span>
          )}
          <ChevronDown className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-180" aria-hidden />
        </span>
      </summary>
      {on && <div className="border-t border-slate-100 px-3.5 pt-2.5 pb-3.5">{children}</div>}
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
        <li ref={end} className="col-span-full px-3 py-3 text-center text-xs font-semibold text-slate-500">
          Còn {items.length - n} dòng
        </li>
      )}
    </ul>
  );
}

export function ToolButton({ label, onClick, children, on }: { label: string; onClick: () => void; children: ReactNode; on?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={on}
      onClick={onClick}
      className={`flex h-11 w-11 items-center justify-center rounded-xl border shadow-sm transition active:scale-95 ${
        on ? 'border-[#0F1E3A] bg-[#0F1E3A] text-white' : 'border-slate-200 bg-white/95 text-slate-800 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  );
}

export const FIELD = 'mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100';
