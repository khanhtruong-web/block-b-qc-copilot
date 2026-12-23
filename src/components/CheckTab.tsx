'use client';

import { useMemo, useState } from 'react';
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
  PENDING: 'bg-slate-200 text-slate-800',
  PASS: 'bg-emerald-100 text-emerald-900',
  NA: 'bg-slate-600 text-white',
  PUNCH: 'bg-red-100 text-red-900',
};

export default function CheckTab({ phase, sheets, ctx, marks, checks, onCheck, onIso, onPunch }: Props) {
  const items = phase === 'P02' ? P02A_CHECKLIST_ITEMS : P05A_CHECKLIST_ITEMS;
  const [open, setOpen] = useState<string | null>(null);
  const ev = useMemo(() => clauseEvidence(sheets, phase, ctx, marks), [sheets, phase, ctx, marks]);
  const st = (id: string): CheckStatus => checks[id]?.status ?? 'PENDING';
  const settled = items.filter((c) => st(c.id) === 'PASS' || st(c.id) === 'NA').length;

  return (
    <div>
      <div className="bg-white px-3 py-3">
        <h1 className="text-lg font-bold">{phase === 'P02' ? 'P02-A Pre-Test Check Sheet' : 'P05-A Re-Instatement Certificate'}</h1>
        <p className="text-sm text-slate-700">
          ITP {phase === 'P02' ? 'QC-P13' : 'QC-P16'}: nhà thầu giữ điểm H, chủ đầu tư chứng kiến (W). Đã chốt {settled}/{items.length} mục.
        </p>
      </div>
      {(['Preparatory Checks', 'Inspection Checks'] as const).map((sec, i) => (
        <section key={sec} className="mt-2">
          <h2 className="px-3 py-1.5 text-sm font-bold text-slate-700">
            {i + 1}. {sec}
          </h2>
          <ul className="divide-y divide-slate-200 border-y border-slate-300 bg-white">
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
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-2 px-3 py-3 text-left active:bg-slate-100">
        <span className="w-10 shrink-0 text-base font-bold tabular-nums">{c.clauseNo}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-base text-slate-950">{c.titleVi}</span>
          {ev && (
            <span className={`block text-sm tabular-nums ${ev.ng ? 'font-bold text-red-800' : 'text-slate-700'}`}>
              Trên ISO: {ev.done}/{ev.total} đạt{ev.ng ? `, ${ev.ng} lỗi` : ''}
            </span>
          )}
        </span>
        <span className={`shrink-0 rounded px-1.5 py-0.5 text-xs font-bold ${TONE[status]}`}>{TEXT[status]}</span>
      </button>
      {open && (
        <div className="space-y-2.5 px-3 pb-4 text-sm">
          <p className="border-l-4 border-slate-300 pl-2 text-slate-700 italic">{c.officialTextEn}</p>
          <p>{c.howToCheckVi}</p>
          {c.juniorTrapWarningVi && <p className="rounded-lg bg-amber-50 p-2.5 font-bold text-amber-950">{c.juniorTrapWarningVi}</p>}
          <p className="text-xs text-slate-600">{c.specReferences.join(' · ')}</p>
          {ev && (ev.firstNg || ev.next) && (
            <div className="flex flex-wrap gap-2">
              {ev.firstNg && (
                <button type="button" onClick={() => onIso(ev.firstNg!.iso, ev.firstNg!.spotId)} className="h-11 rounded-lg border-2 border-red-700 px-3 font-bold text-red-800">
                  Xem chỗ lỗi
                </button>
              )}
              {ev.next && (
                <button type="button" onClick={() => onIso(ev.next!.iso, ev.next!.spotId)} className="h-11 rounded-lg border border-slate-400 px-3 font-bold text-sky-900">
                  Tới chỗ chưa kiểm ({left})
                </button>
              )}
            </div>
          )}
          <label className="block font-bold">
            Ghi chú / PL no.
            <input defaultValue={note} key={note} onBlur={(e) => e.target.value !== note && onCheck(status, e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-400 px-2 text-base font-normal" />
          </label>
          {ev && ev.ng > 0 && <p className="font-bold text-red-800">Còn {ev.ng} mục lỗi trên ISO nên chưa thể chốt OK. Sửa xong hoặc lập punch.</p>}
          {ev && ev.ng === 0 && left > 0 && <p className="font-bold text-amber-800">Còn {left} mục chưa kiểm. Nếu vẫn chốt OK, báo cáo sẽ ghi rõ số này.</p>}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['PASS', 'OK', 'border-emerald-700 bg-emerald-700 text-white', 'border-emerald-700 text-emerald-800'],
                ['NA', 'N/A', 'border-slate-600 bg-slate-600 text-white', 'border-slate-400 text-slate-800'],
                ['PUNCH', 'Punch', 'border-red-700 bg-red-700 text-white', 'border-red-700 text-red-800'],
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
                className={`h-12 rounded-lg border-2 text-base font-bold disabled:opacity-40 ${status === s ? on : off}`}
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
