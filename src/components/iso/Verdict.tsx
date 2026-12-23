'use client';

import { Check, X } from 'lucide-react';
import type { Verdict } from '@/lib/iso-checks';

/** Hai nút to để bấm bằng ngón cái hoặc khi đeo găng: đạt, có lỗi */
export default function VerdictButtons({ name, value, onOk, onNg }: { name: string; value?: Verdict | 'PART'; onOk: () => void; onNg: () => void }) {
  const base = 'flex h-12 w-12 items-center justify-center rounded-xl border-2';
  const off = 'border-slate-400 bg-white text-slate-700';
  const ok = value === 'OK' || value === 'NA';
  return (
    <div className="flex shrink-0 gap-1.5">
      <button
        type="button"
        aria-pressed={ok}
        aria-label={`Đạt: ${name}`}
        onClick={() => {
          navigator.vibrate?.(12);
          onOk();
        }}
        className={`${base} ${ok ? 'border-emerald-700 bg-emerald-700 text-white' : value === 'PART' ? 'border-amber-600 bg-amber-50 text-amber-900' : off}`}
      >
        <Check className="h-6 w-6" strokeWidth={3} />
      </button>
      <button
        type="button"
        aria-pressed={value === 'NG'}
        aria-label={`Có lỗi: ${name}`}
        onClick={() => {
          navigator.vibrate?.([18, 40, 18]);
          onNg();
        }}
        className={`${base} ${value === 'NG' ? 'border-red-700 bg-red-700 text-white' : off}`}
      >
        <X className="h-6 w-6" strokeWidth={3} />
      </button>
    </div>
  );
}
