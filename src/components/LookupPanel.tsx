'use client';

import { ArrowRight, X } from 'lucide-react';
import { VerdictList } from '@/components/ui-verdict';
import type { LookupLink, LookupResult } from '@/lib/lookup';

interface Props {
  result: LookupResult;
  onLink: (l: LookupLink) => void;
  onClose: () => void;
}

/** Kết quả tra chéo của chữ vừa bấm trên bản vẽ */
export default function LookupPanel({ result: r, onLink, onClose }: Props) {
  const bad = r.verdicts.filter((v) => v.level === 'NG').length;
  const ok = r.verdicts.some((v) => v.level === 'OK');
  const head = bad ? { t: 'Không khớp', c: 'bg-red-100 text-red-900' } : ok && !r.verdicts.some((v) => v.level === 'WARN') ? { t: 'Khớp', c: 'bg-emerald-100 text-emerald-900' } : r.verdicts.some((v) => v.level === 'WARN') ? { t: 'Cần xem lại', c: 'bg-amber-100 text-amber-900' } : null;
  return (
    <div className="flex h-full flex-col bg-white" data-testid="lookup-panel">
      <div data-drag className="flex touch-none items-start gap-2 border-b-2 border-slate-300 px-3 pb-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2">
            <h2 className="text-lg leading-tight font-extrabold break-all text-black">{r.title}</h2>
            {head && <span className={`rounded px-1.5 py-0.5 text-xs font-bold ${head.c}`}>{head.t}</span>}
          </div>
          <p className="text-sm font-semibold text-slate-900">{r.kind}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng tra cứu" className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-950">
          <X className="h-6 w-6" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-2">
        <VerdictList list={r.verdicts} />
        {r.links.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {r.links.map((l) => (
              <button key={l.label} type="button" onClick={() => onLink(l)} className="flex min-h-11 items-center gap-1.5 rounded-lg bg-sky-900 px-3 py-1 text-left text-sm font-bold text-white">
                {l.label} <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
            ))}
          </div>
        )}
        {r.facts.length > 0 && (
          <dl className="mt-2 divide-y divide-slate-300 border-y border-slate-300 text-sm">
            {r.facts.map(([k, v]) => (
              <div key={k} className="flex gap-3 py-1.5">
                <dt className="w-28 shrink-0 font-semibold text-slate-800">{k}</dt>
                <dd className="min-w-0 flex-1 font-bold break-words text-black">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {r.seen.length > 0 && (
          <section className="mt-3">
            <h3 className="text-sm font-bold">Cũng ghi ở {r.seen.length} trang khác</h3>
            <div className="mt-1 flex flex-wrap gap-2">
              {r.seen.slice(0, 24).map((l) => (
                <button key={`${l.page}-${l.label}`} type="button" onClick={() => onLink(l)} className="h-11 rounded-lg border border-slate-400 px-3 text-sm font-bold text-sky-900">
                  {l.label}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
