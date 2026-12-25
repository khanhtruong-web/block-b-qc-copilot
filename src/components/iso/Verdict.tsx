'use client';

import { Check, X } from 'lucide-react';
import type { Verdict } from '@/lib/iso-checks';

/** Hai nút to để bấm bằng ngón cái hoặc khi đeo găng: đạt, có lỗi */
export default function VerdictButtons({ name, value, onOk, onNg }: { name: string; value?: Verdict | 'PART'; onOk: () => void; onNg: () => void }) {
  const base = 'flex h-12 w-12 items-center justify-center rounded-xl border-2 transition-colors';
  const ok = value === 'OK' || value === 'NA';
  const ng = value === 'NG';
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
        className={`${base} ${
          ok
            ? 'border-emerald-800 bg-emerald-700 text-white shadow-xs'
            : value === 'PART'
              ? 'border-amber-700 bg-amber-100 text-amber-950'
              : 'border-emerald-700 bg-white text-emerald-900 hover:bg-emerald-50'
        }`}
      >
        <Check className="h-6 w-6" strokeWidth={3} />
      </button>
      <button
        type="button"
        aria-pressed={ng}
        aria-label={`Có lỗi: ${name}`}
        onClick={() => {
          navigator.vibrate?.([18, 40, 18]);
          onNg();
        }}
        className={`${base} ${
          ng
            ? 'border-red-800 bg-red-700 text-white shadow-xs'
            : 'border-red-700 bg-white text-red-800 hover:bg-red-50'
        }`}
      >
        <X className="h-6 w-6" strokeWidth={3} />
      </button>
    </div>
  );
}
