'use client';

import { ArrowLeftRight, Check, CircleAlert, Info } from 'lucide-react';
import { PairState, PidPair, isBad } from '@/lib/pid-compare';

export const PAIR_TEXT: Record<PairState, string> = {
  OK: 'Khớp',
  DIFF: 'Khác thông số',
  ISO: 'Chỉ có trên ISO',
  PID: 'Chỉ có trên P&ID',
  NOTE: 'Cần kiểm mắt',
};

/** Một mục so: luôn hiển thị rõ hai cột ISO và P&ID, màu phân biệt trạng thái và nút lập punch / xem 2 bản vẽ */
export default function PairRow({
  pair: p,
  on,
  punched,
  isoLabel,
  onPick,
  onPunch,
  onOpenIso,
}: {
  pair: PidPair;
  on?: boolean;
  punched?: boolean;
  isoLabel?: string;
  onPick: () => void;
  onPunch: () => void;
  onOpenIso?: () => void;
}) {
  const bad = isBad(p);
  const note = p.state === 'NOTE';
  const Icon = bad ? CircleAlert : note ? Info : Check;
  const badgeClass = bad
    ? 'bg-red-700 text-white'
    : note
      ? 'bg-amber-200 text-amber-950'
      : 'bg-emerald-700 text-white';

  return (
    <li
      data-pair={p.id}
      className={`border-l-4 px-3 py-2 transition-colors ${
        on
          ? 'border-orange-600 bg-orange-50/45'
          : bad
            ? 'border-red-600 bg-red-50/75'
            : note
              ? 'border-amber-500 bg-amber-50/40'
              : 'border-emerald-600/40'
      }`}
    >
      <button type="button" onClick={onPick} aria-pressed={on} className="flex min-h-11 w-full items-start gap-2 py-0.5 text-left">
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${bad ? 'text-red-700' : note ? 'text-amber-700' : 'text-emerald-700'}`} strokeWidth={2.6} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-bold text-slate-800">{p.group}</span>
            <span className="text-base leading-snug font-bold break-words text-slate-950">{p.name}</span>
            <span className={`rounded px-1.5 py-0.5 text-xs font-bold ${badgeClass}`}>{PAIR_TEXT[p.state]}</span>
          </span>

          <span className="mt-1.5 grid grid-cols-2 gap-1.5 text-xs leading-snug">
            <span className={`rounded-lg border px-2 py-1 ${p.isoText ? 'border-sky-300 bg-sky-50/80' : 'border-red-300 bg-white'}`}>
              <span className="block text-[10px] font-bold text-sky-900 uppercase">ISO</span>
              <span className={`font-bold break-words ${p.isoText ? 'text-slate-950' : 'text-red-700'}`}>
                {p.isoText || 'Không vẽ trên ISO'}
              </span>
            </span>
            <span className={`rounded-lg border px-2 py-1 ${p.pidText ? 'border-emerald-300 bg-emerald-50/75' : bad ? 'border-red-300 bg-white' : 'border-amber-300 bg-amber-50/60'}`}>
              <span className="block text-[10px] font-bold text-emerald-900 uppercase">P&amp;ID</span>
              <span className={`font-bold break-words ${p.pidText ? 'text-slate-950' : bad ? 'text-red-700' : 'text-amber-950'}`}>
                {p.pidText || (bad ? 'Không vẽ trên P&ID' : 'Chưa rõ / kiểm mắt')}
              </span>
            </span>
          </span>

          {p.why && (
            <span className={`mt-1 block text-xs font-semibold break-words ${bad ? 'text-red-900' : note ? 'text-amber-950' : 'text-slate-700'}`}>
              {p.why}
            </span>
          )}
        </span>
      </button>

      {(p.punch || onOpenIso) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 pb-0.5 pl-7">
          {p.punch && (
            <>
              <button
                type="button"
                onClick={onPunch}
                className={`h-10 shrink-0 rounded-lg px-3.5 text-sm font-bold ${
                  punched ? 'border-2 border-red-700 bg-white text-red-800' : 'bg-red-700 text-white shadow-xs'
                }`}
              >
                {punched ? 'Đã lập, lập thêm' : 'Lập punch'}
              </button>
              <span className="line-clamp-2 min-w-0 flex-1 text-xs font-medium text-slate-700">{p.punch.title}</span>
            </>
          )}
          {onOpenIso && (
            <button
              type="button"
              onClick={onOpenIso}
              className="flex h-10 shrink-0 items-center gap-1 rounded-lg border border-sky-900 bg-sky-50 px-3 text-xs font-bold text-sky-950"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden /> Xem cạnh ISO {isoLabel || ''}
            </button>
          )}
        </div>
      )}
    </li>
  );
}
