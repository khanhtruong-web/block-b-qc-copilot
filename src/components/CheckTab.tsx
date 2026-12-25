'use client';

import { useMemo, useState } from 'react';
import { Bar, CARD } from '@/components/ui';
import { P02A_CHECKLIST_ITEMS, P05A_CHECKLIST_ITEMS } from '@/data/project-standards';
import { IsoMarks } from '@/lib/db';
import { PackContext, Phase } from '@/lib/iso-checks';
import { IsoSheet } from '@/lib/iso-parser';
import { ClauseEvidence, clauseEvidence } from '@/lib/progress';
import { CheckItemState, CheckStatus, ChecksheetClauseDefinition } from '@/types/qc';

interface Props {
  phase: Phase;
  sheets: IsoSheet[];
  ctx: PackContext;
  marks: Record<string, IsoMarks>;
  checks: Record<string, CheckItemState>;
  onCheck: (id: string, status: CheckStatus, notes?: string) => void;
  onIso: (iso: string, spotId: string) => void;
  onPunch: (c: ChecksheetClauseDefinition) => void;
}

const TEXT: Record<CheckStatus, string> = { PENDING: 'Chưa chốt', PASS: 'OK', NA: 'N/A', PUNCH: 'Punch' };
const TONE: Record<CheckStatus, string> = {
  PENDING: 'border border-slate-200 bg-slate-100 text-slate-600',
  PASS: 'border border-emerald-200 bg-emerald-50 text-emerald-800',
  NA: 'bg-slate-600 text-white',
  PUNCH: 'border border-rose-200 bg-rose-50 text-rose-800',
};

export default function CheckTab({ phase, sheets, ctx, marks, checks, onCheck, onIso, onPunch }: Props) {
  const items = phase === 'P02' ? P02A_CHECKLIST_ITEMS : P05A_CHECKLIST_ITEMS;
  const [open, setOpen] = useState<string | null>(null);
  const ev = useMemo(() => clauseEvidence(sheets, phase, ctx, marks), [sheets, phase, ctx, marks]);
  const st = (id: string): CheckStatus => checks[id]?.status ?? 'PENDING';
  const settled = items.filter((c) => st(c.id) === 'PASS' || st(c.id) === 'NA').length;
  const punched = items.filter((c) => st(c.id) === 'PUNCH').length;

  return (
    <div className="space-y-3 px-3 py-3 lg:space-y-4 lg:py-5">
      <div className={`${CARD} border-l-4 p-3.5 lg:p-5 ${phase === 'P02' ? 'border-l-amber-500' : 'border-l-emerald-500'}`}>
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="text-[16px] font-bold text-slate-950 lg:text-lg">
            {phase === 'P02' ? 'P02-A Pre-Test Check Sheet' : 'P05-A Re-Instatement Certificate'}
          </h1>
          <span className="shrink-0 text-xs font-bold text-slate-700 tabular-nums lg:text-sm">
            {settled}/{items.length} chốt
          </span>
        </div>
        <p className="mt-0.5 text-xs text-slate-600 lg:text-sm">
          ITP {phase === 'P02' ? 'QC-P13' : 'QC-P16'}: nhà thầu giữ điểm H, chủ đầu tư chứng kiến (W).
        </p>
        <div className="mt-2">
          <Bar done={settled} ng={punched} total={items.length} label={`Đã chốt ${settled}/${items.length} mục`} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start lg:gap-5">
        {(['Preparatory Checks', 'Inspection Checks'] as const).map((sec, i) => (
          <section key={sec} className={`${CARD} overflow-hidden`}>
            <h2 className="bg-[#0F1E3A] px-3.5 py-2.5 text-[11px] font-bold tracking-wider text-slate-100 uppercase lg:text-xs">
              {i + 1}. {sec}
            </h2>
            <ul className="divide-y divide-slate-100">
              {items
                .filter((c) => c.section === sec)
                .map((c) => (
                  <ClauseRow
                    key={c.id}
                    c={c}
                    status={st(c.id)}
                    note={checks[c.id]?.notes ?? ''}
                    ev={ev.get(c.clauseNo)}
                    open={open === c.id}
                    onToggle={() => setOpen(open === c.id ? null : c.id)}
                    onCheck={(s, n) => onCheck(c.id, s, n)}
                    onIso={onIso}
                    onPunch={() => onPunch(c)}
                  />
                ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function ClauseRow({ c, status, note, ev, open, onToggle, onCheck, onIso, onPunch }: {
  c: ChecksheetClauseDefinition;
  status: CheckStatus;
  note: string;
  ev?: ClauseEvidence;
  open: boolean;
  onToggle: () => void;
  onCheck: (s: CheckStatus, notes?: string) => void;
  onIso: (iso: string, spotId: string) => void;
  onPunch: () => void;
}) {
  const left = ev ? ev.total - ev.done - ev.ng : 0;
  return (
    <li>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition active:bg-slate-50">
        <span className="w-9 shrink-0 pt-0.5 text-[13px] font-bold text-[#0F1E3A] tabular-nums">{c.clauseNo}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] leading-snug font-medium text-slate-950">{c.titleVi}</span>
          {ev && (
            <span className={`mt-0.5 block text-xs tabular-nums ${ev.ng ? 'font-bold text-rose-700' : 'text-slate-500'}`}>
              Trên ISO: {ev.done}/{ev.total} đạt{ev.ng ? `, ${ev.ng} lỗi` : ''}
            </span>
          )}
        </span>
        <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${TONE[status]}`}>{TEXT[status]}</span>
      </button>
      {open && (
        <div className="space-y-2.5 border-t border-slate-100 bg-slate-50/60 px-3.5 py-3 text-xs">
          <p className="border-l-3 border-slate-300 pl-2.5 text-slate-600 italic">{c.officialTextEn}</p>
          <p className="text-[13px] leading-relaxed text-slate-800">{c.howToCheckVi}</p>
          {c.juniorTrapWarningVi && <p className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs font-bold text-amber-950">{c.juniorTrapWarningVi}</p>}
          <p className="text-[11px] text-slate-500">{c.specReferences.join(' · ')}</p>
          {ev && (ev.firstNg || ev.next) && (
            <div className="flex flex-wrap gap-2">
              {ev.firstNg && (
                <button type="button" onClick={() => onIso(ev.firstNg!.iso, ev.firstNg!.spotId)} className="h-10 rounded-xl border-2 border-rose-600 bg-white px-3 text-xs font-bold text-rose-700">
                  Xem chỗ lỗi
                </button>
              )}
              {ev.next && (
                <button type="button" onClick={() => onIso(ev.next!.iso, ev.next!.spotId)} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-[#0F1E3A]">
                  Tới chỗ chưa kiểm ({left})
                </button>
              )}
            </div>
          )}
          <label className="block text-xs font-bold text-slate-700">
            Ghi chú / PL no.
            <input defaultValue={note} key={note} onBlur={(e) => e.target.value !== note && onCheck(status, e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal" />
          </label>
          {ev && ev.ng > 0 && <p className="font-bold text-rose-700">Còn {ev.ng} mục lỗi trên ISO nên chưa thể chốt OK. Sửa xong hoặc lập punch.</p>}
          {ev && ev.ng === 0 && left > 0 && <p className="font-bold text-amber-800">Còn {left} mục chưa kiểm. Nếu vẫn chốt OK, báo cáo sẽ ghi rõ số này.</p>}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['PASS', 'OK', 'border-emerald-700 bg-emerald-700 text-white', 'border-emerald-600 bg-white text-emerald-800'],
                ['NA', 'N/A', 'border-slate-600 bg-slate-600 text-white', 'border-slate-300 bg-white text-slate-700'],
                ['PUNCH', 'Punch', 'border-rose-700 bg-rose-700 text-white', 'border-rose-600 bg-white text-rose-700'],
              ] as const
            ).map(([s, l, on, off]) => (
              <button
                key={s}
                type="button"
                aria-pressed={status === s}
                disabled={s === 'PASS' && Boolean(ev?.ng)}
                onClick={() => {
                  onCheck(status === s ? 'PENDING' : s);
                  if (s === 'PUNCH' && status !== s) onPunch();
                }}
                className={`h-11 rounded-xl border-2 text-sm font-bold disabled:opacity-40 ${status === s ? on : off}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      )}
    </li>
  );
}
