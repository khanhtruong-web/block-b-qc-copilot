'use client';

import { Check, CircleAlert, Info } from 'lucide-react';
import { PairState, PidPair, isBad } from '@/lib/pid-compare';

export const PAIR_TEXT: Record<PairState, string> = { OK: 'Khớp', DIFF: 'Khác nhau', ISO: 'Thiếu trên P&ID', PID: 'Thiếu trên ISO', NOTE: 'Cần xem' };

/** Một mục so: chỗ khác nhau hiện đủ hai bên và nút lập punch, chỗ khớp chỉ một dòng */
export default function PairRow({ pair: p, on, punched, onPick, onPunch }: { pair: PidPair; on?: boolean; punched?: boolean; onPick: () => void; onPunch: () => void }) {
  const bad = isBad(p);
  const note = p.state === 'NOTE';
  const Icon = bad ? CircleAlert : note ? Info : Check;
  return (
    <li data-pair={p.id} className={`border-l-4 px-3 py-1.5 ${on ? 'border-orange-600' : 'border-transparent'} ${bad ? 'bg-red-50' : ''}`}>
      <button type="button" onClick={onPick} aria-pressed={on} className="flex min-h-11 w-full items-start gap-2 py-1 text-left">
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${bad ? 'text-red-700' : note ? 'text-amber-700' : 'text-emerald-700'}`} strokeWidth={2.6} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-base leading-snug font-bold break-words text-slate-950">{p.name}</span>
            {(bad || note) && <span className={`text-sm font-bold ${bad ? 'text-red-800' : 'text-amber-900'}`}>{PAIR_TEXT[p.state]}</span>}
          </span>
          {bad || note ? (
            <>
              <span className="mt-0.5 grid grid-cols-[3rem_1fr] gap-x-2 text-sm leading-snug">
                <b>ISO</b>
                <span className={`break-words ${p.isoText ? '' : 'font-bold text-red-800'}`}>{p.isoText || 'không có'}</span>
                <b>P&amp;ID</b>
                <span className={`break-words ${p.pidText || note ? '' : 'font-bold text-red-800'}`}>{p.pidText || 'không có'}</span>
              </span>
              {p.why && <span className="mt-0.5 block text-sm break-words text-slate-800">{p.why}</span>}
            </>
          ) : (
            <span className="block text-sm break-words text-slate-800">{[p.pidText && p.pidText !== p.isoText ? `ISO ${p.isoText}; P&ID ${p.pidText}` : p.isoText, p.why].filter(Boolean).join('. ')}</span>
          )}
        </span>
      </button>
      {p.punch && (
        <div className="flex items-center gap-2 pb-1 pl-7">
          <button type="button" onClick={onPunch} className={`h-11 shrink-0 rounded-lg px-4 text-sm font-bold ${punched ? 'border border-red-700 text-red-800' : 'bg-red-700 text-white'}`}>
            {punched ? 'Đã lập, lập thêm' : 'Lập punch'}
          </button>
          <span className="line-clamp-2 min-w-0 flex-1 text-sm text-slate-700">{p.punch.title}</span>
        </div>
      )}
    </li>
  );
}
