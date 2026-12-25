'use client';

import { ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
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
  { id: 'FLANGE', label: 'A. Flange (FLJ)', kinds: ['FLANGE'] },
  { id: 'SUPPORT', label: 'B. Pipe Support', kinds: ['SUPPORT'] },
  { id: 'VALVE', label: 'C. Valve', kinds: ['VALVE'] },
  { id: 'CRITICAL', label: 'D. Phải tháo & Cờ đỏ', kinds: ['REMOVE', 'NOTEST', 'LIMIT'] },
  { id: 'OTHER', label: 'E. Joint, Fitting', kinds: ['JOINT', 'ITEM', 'PENETRATION'] },
];

/**
 * Dashboard Command Center thiết kế theo phong cách bảng điều hành:
 *  - Hàng thẻ KPI viền màu trái rõ ràng (Tổng điểm / P02-A / P05-A / Punch & Hồ sơ)
 *  - Bảng tiến độ tiêu đề xanh navy đậm, dễ đọc 1 lướt trên cả điện thoại và máy tính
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
        if (!bucket || sp.out) continue;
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

  const activeProg = phase === 'P02' ? p02 : p05;
  const pctOf = (done: number, total: number) => (total ? Math.round((done / total) * 100) : 0);
  const isoDone = (left: number) => Math.max(0, sheets.length - left);
  const p02Pct = pctOf(p02.done, p02.total);
  const p05Pct = pctOf(p05.done, p05.total);
  const activePct = pctOf(activeProg.done, activeProg.total);
  const activeLeft = Math.max(0, activeProg.total - activeProg.done - activeProg.ng);

  return (
    <section className="space-y-3" data-testid="pack-dashboard" aria-label="Dashboard tổng quan gói kiểm tra">
      {/* 1. Lưới 4 tag KPI viền màu trái chuẩn Command Center */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:gap-3.5">
        {/* KPI 1: Tổng phạm vi gói */}
        <button
          type="button"
          onClick={p.onIsoTab}
          className="rounded-2xl border border-slate-200/90 border-l-4 border-l-[#0F1E3A] bg-white p-3 text-left shadow-[0_1px_3px_rgba(15,23,42,0.05)] transition active:scale-[0.99]"
        >
          <p className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">Tổng vị trí ISO</p>
          <p className="mt-1 text-2xl leading-none font-bold text-slate-950 tabular-nums">{activeProg.total}</p>
          <div className="mt-2 flex flex-wrap gap-1">
            <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums">
              ISO {sheets.length}
            </span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums">
              Spool {pack.spools.length}
            </span>
          </div>
        </button>

        {/* KPI 2: P02-A Line Check */}
        <button
          type="button"
          onClick={() => {
            p.onSelectPhase('P02');
            p.onIsoTab();
          }}
          className={`rounded-2xl border border-l-4 border-l-amber-500 bg-white p-3 text-left shadow-[0_1px_3px_rgba(15,23,42,0.05)] transition active:scale-[0.99] ${
            phase === 'P02' ? 'border-amber-300 ring-1 ring-amber-200' : 'border-slate-200/90'
          }`}
        >
          <p className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">P02-A Line Check</p>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl leading-none font-bold text-amber-600 tabular-nums">{p02Pct}%</span>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {p02.done}/{p02.total}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-900 tabular-nums">
              ISO {isoDone(p02.left)}/{sheets.length}
            </span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums">
              ITR {itrStats.p02.ok}/{itrStats.p02.total}
            </span>
          </div>
        </button>

        {/* KPI 3: P05-A Reinstatement */}
        <button
          type="button"
          onClick={() => {
            p.onSelectPhase('P05');
            p.onIsoTab();
          }}
          className={`rounded-2xl border border-l-4 border-l-emerald-500 bg-white p-3 text-left shadow-[0_1px_3px_rgba(15,23,42,0.05)] transition active:scale-[0.99] ${
            phase === 'P05' ? 'border-emerald-300 ring-1 ring-emerald-200' : 'border-slate-200/90'
          }`}
        >
          <p className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">P05-A Reinstatement</p>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl leading-none font-bold text-emerald-600 tabular-nums">{p05Pct}%</span>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {p05.done}/{p05.total}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-900 tabular-nums">
              ISO {isoDone(p05.left)}/{sheets.length}
            </span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums">
              ITR {itrStats.p05.ok}/{itrStats.p05.total}
            </span>
          </div>
        </button>

        {/* KPI 4: Punch & Sai khác hồ sơ */}
        <button
          type="button"
          onClick={p.onReportTab}
          className="rounded-2xl border border-slate-200/90 border-l-4 border-l-rose-600 bg-white p-3 text-left shadow-[0_1px_3px_rgba(15,23,42,0.05)] transition active:scale-[0.99]"
        >
          <p className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">Punch mở / Sai khác</p>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className={`text-2xl leading-none font-bold tabular-nums ${punchStats.open > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              {punchStats.open}
            </span>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              / {punchStats.closed} đóng
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            <span className={`rounded-md border px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${punchStats.catA > 0 ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
              Cat A {punchStats.catA}
            </span>
            <span className={`rounded-md border px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${docStats.err > 0 ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
              Hồ sơ {docStats.total}
            </span>
          </div>
        </button>
      </div>

      {/* 2. Bảng tổng hợp theo hạng mục — tiêu đề xanh Navy giống bảng mẫu */}
      {categories.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-2.5">
            <div>
              <h2 className="text-[14px] font-bold text-slate-900">
                Tiến độ theo hạng mục — {phase === 'P02' ? 'P02-A' : 'P05-A'}
              </h2>
              <p className="text-xs text-slate-500">Chạm dòng bất kỳ để mở danh sách ISO kiểm tra</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={p.onCheckTab}
                className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                ITR {phase === 'P02' ? `${itrStats.p02.ok}/${itrStats.p02.total}` : `${itrStats.p05.ok}/${itrStats.p05.total}`}
              </button>
              <button
                type="button"
                onClick={p.onIsoTab}
                className="h-8 rounded-lg bg-[#0F1E3A] px-2.5 text-xs font-bold text-white"
              >
                Mở ISO
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#0F1E3A] text-[11px] font-bold tracking-wider text-slate-100 uppercase">
                  <th className="py-2.5 pr-2 pl-3.5">Hạng mục</th>
                  <th className="px-1.5 py-2.5 text-right">Tổng</th>
                  <th className="px-1.5 py-2.5 text-right">Còn</th>
                  <th className="px-1.5 py-2.5 text-right">Lỗi</th>
                  <th className="px-1.5 py-2.5 text-right">Đạt</th>
                  <th className="py-2.5 pr-3.5 pl-2 text-right">% Đạt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px] tabular-nums lg:text-[14px]">
                {categories.map((c) => {
                  const left = Math.max(0, c.total - c.done - c.ng);
                  const pct = pctOf(c.done, c.total);
                  return (
                    <tr
                      key={c.id}
                      onClick={p.onIsoTab}
                      className="cursor-pointer transition hover:bg-slate-50 active:bg-slate-100"
                    >
                      <td className="py-2.5 pr-2 pl-3.5 font-bold text-slate-900">{c.label}</td>
                      <td className="px-1.5 py-2.5 text-right font-bold text-slate-800">{c.total}</td>
                      <td className="px-1.5 py-2.5 text-right font-bold text-amber-600">{left}</td>
                      <td className={`px-1.5 py-2.5 text-right font-bold ${c.ng > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                        {c.ng}
                      </td>
                      <td className={`px-1.5 py-2.5 text-right font-bold ${c.done > 0 ? 'text-emerald-600' : 'text-slate-500'}`}>
                        {c.done}
                      </td>
                      <td className="py-2.5 pr-3.5 pl-2">
                        <div className="flex items-center justify-end gap-2">
                          <span className="w-8 text-right text-xs font-bold text-slate-700">{pct}%</span>
                          <span className="hidden h-2 w-16 overflow-hidden rounded-full bg-slate-200 sm:flex lg:w-28">
                            <span className="bg-emerald-600" style={{ width: `${(c.done / c.total) * 100}%` }} />
                            <span className="bg-rose-600" style={{ width: `${(c.ng / c.total) * 100}%` }} />
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                        </div>
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-50/90 text-[13px] font-bold">
                  <td className="py-2.5 pr-2 pl-3.5 text-slate-950">Tổng cộng</td>
                  <td className="px-1.5 py-2.5 text-right text-slate-950">{activeProg.total}</td>
                  <td className="px-1.5 py-2.5 text-right text-amber-600">{activeLeft}</td>
                  <td className={`px-1.5 py-2.5 text-right ${activeProg.ng > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                    {activeProg.ng}
                  </td>
                  <td className="px-1.5 py-2.5 text-right text-emerald-600">{activeProg.done}</td>
                  <td className="py-2.5 pr-3.5 pl-2">
                    <div className="flex items-center justify-end gap-2">
                      <span className="w-8 text-right text-xs font-bold text-slate-950">{activePct}%</span>
                      <span className="hidden h-2 w-16 overflow-hidden rounded-full bg-slate-200 sm:flex lg:w-28">
                        <span className="bg-emerald-600" style={{ width: `${activeProg.total ? (activeProg.done / activeProg.total) * 100 : 0}%` }} />
                        <span className="bg-rose-600" style={{ width: `${activeProg.total ? (activeProg.ng / activeProg.total) * 100 : 0}%` }} />
                      </span>
                      <span className="w-3.5 shrink-0" />
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
