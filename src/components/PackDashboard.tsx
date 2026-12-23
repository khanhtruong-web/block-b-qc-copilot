'use client';

import { AlertTriangle, BarChart3, CheckCircle2, ClipboardCheck, ShieldAlert } from 'lucide-react';
import { useMemo } from 'react';
import { Bar } from '@/components/ui';
import { P02A_CHECKLIST_ITEMS, P05A_CHECKLIST_ITEMS } from '@/data/project-standards';
import { Finding } from '@/lib/cross-check';
import { IsoMarks } from '@/lib/db';
import { PackContext, Phase } from '@/lib/iso-checks';
import { IsoSheet, SpotKind } from '@/lib/iso-parser';
import { liveMark, packProgress, planOf, statusOf } from '@/lib/progress';
import { CheckItemState, PunchItem, TestPackData } from '@/types/qc';

interface Props {
  pack: TestPackData;
  sheets: IsoSheet[];
  ctx: PackContext;
  marks: Record<string, IsoMarks>;
  checks: Record<string, CheckItemState>;
  punches: PunchItem[];
  findings: Finding[];
  phase: Phase;
  onSelectPhase: (p: Phase) => void;
  onIsoTab: () => void;
  onCheckTab: () => void;
  onReportTab: () => void;
}

interface CatStat {
  id: string;
  label: string;
  kinds: SpotKind[];
  total: number;
  done: number;
  ng: number;
}

const GROUPS: { id: string; label: string; kinds: SpotKind[] }[] = [
  { id: 'FLANGE', label: 'Mặt bích (FLJ)', kinds: ['FLANGE'] },
  { id: 'SUPPORT', label: 'Pipe Support', kinds: ['SUPPORT'] },
  { id: 'VALVE', label: 'Van (Valve)', kinds: ['VALVE'] },
  { id: 'CRITICAL', label: 'Phải tháo & Cờ đỏ', kinds: ['REMOVE', 'NOTEST', 'LIMIT'] },
  { id: 'OTHER', label: 'Mối nối & Phụ kiện', kinds: ['JOINT', 'ITEM', 'PENETRATION'] },
];

/**
 * Dashboard Summary tổng hợp đơn giản, dễ hiểu nằm cuối màn hình Gói test pack.
 */
export default function PackDashboard(p: Props) {
  const { pack, sheets, ctx, marks, checks, punches, findings, phase } = p;

  const p02 = useMemo(() => packProgress(sheets, 'P02', ctx, marks), [sheets, ctx, marks]);
  const p05 = useMemo(() => packProgress(sheets, 'P05', ctx, marks), [sheets, ctx, marks]);

  const categories = useMemo<CatStat[]>(() => {
    const out: CatStat[] = GROUPS.map((g) => ({ ...g, total: 0, done: 0, ng: 0 }));
    const map = new Map<SpotKind, CatStat>();
    for (const g of out) for (const k of g.kinds) map.set(k, g);

    for (const s of sheets) {
      const plan = planOf(s, phase, ctx);
      const m = marks[s.isoDrawing]?.[phase];
      for (const sp of s.spots) {
        const bucket = map.get(sp.kind);
        if (!bucket) continue;
        bucket.total++;
        const st = statusOf(plan.get(sp.id), liveMark(m?.[sp.id], s));
        if (st === 'DONE') bucket.done++;
        else if (st === 'NG') bucket.ng++;
      }
    }
    return out.filter((g) => g.total > 0);
  }, [sheets, phase, ctx, marks]);

  const itrStats = useMemo(() => {
    const count = (items: typeof P02A_CHECKLIST_ITEMS) => {
      let ok = 0;
      let punch = 0;
      for (const it of items) {
        const st = checks[it.id]?.status;
        if (st === 'PASS' || st === 'NA') ok++;
        else if (st === 'PUNCH') punch++;
      }
      return { ok, punch, total: items.length };
    };
    return { p02: count(P02A_CHECKLIST_ITEMS), p05: count(P05A_CHECKLIST_ITEMS) };
  }, [checks]);

  const punchStats = useMemo(() => {
    const open = punches.filter((x) => x.status === 'OPEN');
    const closed = punches.length - open.length;
    const catA = open.filter((x) => x.category === 'A').length;
    const catB = open.filter((x) => x.category === 'B').length;
    const catC = open.filter((x) => x.category === 'C').length;
    return { total: punches.length, open: open.length, closed, catA, catB, catC };
  }, [punches]);

  const docStats = useMemo(() => {
    const err = findings.filter((f) => f.level === 'ERROR').length;
    const warn = findings.filter((f) => f.level === 'CONFIRM').length;
    const pid = findings.filter((f) => f.group === 'P&ID').length;
    return { total: findings.length, err, warn, pid };
  }, [findings]);

  const pctOf = (done: number, total: number) => (total ? Math.round((done / total) * 100) : 0);
  const isoDone = (left: number) => Math.max(0, sheets.length - left);

  return (
    <section
      className="mt-2 border-y border-slate-300 bg-white px-3 py-3.5"
      data-testid="pack-dashboard"
      aria-label="Dashboard tổng quan gói kiểm tra"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-amber-300">
            <BarChart3 className="h-4.5 w-4.5" aria-hidden />
          </span>
          <div>
            <h2 className="text-base leading-tight font-bold text-slate-950">Dashboard tổng quan</h2>
            <p className="text-xs text-slate-600">
              {pack.cover.testPackNo} · {sheets.length} ISO · {pack.spools.length} spool · {pack.flanges.length} bích · {pack.supports.length} support
            </p>
          </div>
        </div>
      </div>

      {/* 1. Tiến độ 2 giai đoạn P02-A & P05-A song song */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {(
          [
            ['P02', 'P02-A Line Check', p02, 'border-sky-600 bg-sky-50/70', 'text-sky-900'],
            ['P05', 'P05-A Reinstatement', p05, 'border-emerald-600 bg-emerald-50/70', 'text-emerald-900'],
          ] as const
        ).map(([id, title, pr, activeTone, titleTone]) => {
          const pct = pctOf(pr.done, pr.total);
          const isCurrent = phase === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                p.onSelectPhase(id);
                p.onIsoTab();
              }}
              className={`rounded-xl border-2 p-2.5 text-left transition active:opacity-85 ${
                isCurrent ? activeTone : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <div className="flex items-baseline justify-between gap-1">
                <span className={`text-xs font-bold ${isCurrent ? titleTone : 'text-slate-800'}`}>{title}</span>
                <span className="text-lg font-bold text-slate-950 tabular-nums">{pct}%</span>
              </div>
              <div className="mt-1.5">
                <Bar done={pr.done} ng={pr.ng} total={pr.total} label={`${title}: ${pct}%`} />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-xs text-slate-700 tabular-nums">
                <span>
                  <b>{pr.done}</b>/{pr.total} điểm
                </span>
                <span>
                  ISO: <b>{isoDone(pr.left)}</b>/{sheets.length}
                </span>
              </div>
              {pr.ng > 0 && <p className="mt-0.5 text-xs font-bold text-red-700">{pr.ng} điểm đang lỗi</p>}
            </button>
          );
        })}
      </div>

      {/* 2. Tiến độ theo hạng mục trên ISO */}
      {categories.length > 0 && (
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold tracking-wide text-slate-700 uppercase">
              Chi tiết theo hạng mục ({phase === 'P02' ? 'P02-A' : 'P05-A'})
            </h3>
            <button type="button" onClick={p.onIsoTab} className="text-xs font-bold text-sky-900 underline">
              Mở danh sách ISO
            </button>
          </div>
          <ul className="mt-2 space-y-2">
            {categories.map((c) => {
              const pct = pctOf(c.done, c.total);
              return (
                <li key={c.id}>
                  <button type="button" onClick={p.onIsoTab} className="block w-full text-left">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900">{c.label}</span>
                      <span className="tabular-nums text-slate-700">
                        <b className="text-slate-950">{c.done}</b>/{c.total} ({pct}%)
                        {c.ng > 0 && <b className="ml-1.5 text-red-700">· {c.ng} lỗi</b>}
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div className="flex h-full">
                        <div className="bg-emerald-600" style={{ width: `${(c.done / c.total) * 100}%` }} />
                        <div className="bg-red-600" style={{ width: `${(c.ng / c.total) * 100}%` }} />
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* 3. Checksheet ITR, Punch List, Sai khác hồ sơ */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <button
          type="button"
          onClick={p.onCheckTab}
          className="rounded-xl border border-slate-300 bg-white p-2.5 text-left active:bg-slate-50"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <ClipboardCheck className="h-4 w-4 text-sky-800" aria-hidden /> Checksheet ITR
          </div>
          <div className="mt-1.5 space-y-0.5 text-xs tabular-nums">
            <p className="text-slate-900">
              P02-A: <b>{itrStats.p02.ok}/{itrStats.p02.total}</b> đã chốt
              {itrStats.p02.punch > 0 && <span className="ml-1 font-bold text-red-700">({itrStats.p02.punch} punch)</span>}
            </p>
            <p className="text-slate-900">
              P05-A: <b>{itrStats.p05.ok}/{itrStats.p05.total}</b> đã chốt
              {itrStats.p05.punch > 0 && <span className="ml-1 font-bold text-red-700">({itrStats.p05.punch} punch)</span>}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={p.onReportTab}
          className={`rounded-xl border p-2.5 text-left active:opacity-85 ${
            punchStats.open > 0 ? 'border-red-300 bg-red-50/70' : 'border-emerald-300 bg-emerald-50/60'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            {punchStats.open > 0 ? (
              <ShieldAlert className="h-4 w-4 text-red-700" aria-hidden />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden />
            )}
            Punch List
          </div>
          <p className="mt-1 text-base font-bold text-slate-950 tabular-nums">
            {punchStats.open} đang mở{' '}
            <span className="text-xs font-semibold text-slate-600">/ {punchStats.closed} đã đóng</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-700 tabular-nums">
            Cat A: <b className={punchStats.catA ? 'text-red-800' : ''}>{punchStats.catA}</b> · B: <b>{punchStats.catB}</b> · C: <b>{punchStats.catC}</b>
          </p>
        </button>

        <div
          className={`rounded-xl border p-2.5 text-left ${
            docStats.err > 0 ? 'border-amber-400 bg-amber-50/70' : 'border-slate-300 bg-white'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <AlertTriangle className={`h-4 w-4 ${docStats.err > 0 ? 'text-red-700' : 'text-amber-700'}`} aria-hidden />
            Sai khác hồ sơ
          </div>
          <p className="mt-1 text-base font-bold text-slate-950 tabular-nums">
            {docStats.total} mục{' '}
            {docStats.err > 0 && <span className="text-xs font-bold text-red-700">({docStats.err} khác nhau)</span>}
          </p>
          <p className="mt-0.5 text-xs text-slate-700 tabular-nums">
            ISO ↔ P&amp;ID: <b>{docStats.pid}</b> · Xác nhận: <b>{docStats.warn}</b>
          </p>
        </div>
      </div>
    </section>
  );
}
