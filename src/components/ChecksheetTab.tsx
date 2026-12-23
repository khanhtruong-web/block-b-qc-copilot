'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Eye,
  FileWarning,
  Layers,
  ListChecks,
  MinusCircle,
  ShieldAlert,
} from 'lucide-react';
import { P02A_CHECKLIST_ITEMS, P05A_CHECKLIST_ITEMS } from '@/data/project-standards';
import { getClauseEvidence } from '@/lib/rules-engine';
import {
  CheckItemState,
  CheckStatus,
  ChecksheetClauseDefinition,
  PunchItem,
  TestPackData,
} from '@/types/qc';

interface ChecksheetTabProps {
  sheet: 'P02-A' | 'P05-A';
  pack: TestPackData | null;
  checkStates: Record<string, CheckItemState>;
  onUpdateCheck: (clauseId: string, status: CheckStatus, notes?: string) => void;
  onRaisePunch: (data: {
    clauseId?: string;
    isoDrawing?: string;
    lineNo?: string;
    tagNo?: string;
    sourcePage?: number;
    discipline?: PunchItem['discipline'];
    title?: string;
    specRef?: string;
  }) => void;
  onOpenPdfPage: (page: number, query?: string) => void;
  onOpenMap3D: (code: string) => void;
}

export default function ChecksheetTab({
  sheet,
  pack,
  checkStates,
  onUpdateCheck,
  onRaisePunch,
  onOpenPdfPage,
  onOpenMap3D,
}: ChecksheetTabProps) {
  const [walkMode, setWalkMode] = useState<'CHECKSHEET' | 'ISO_WALK'>('CHECKSHEET');
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'TRAP_OR_PUNCH'>('ALL');

  const clauses = sheet === 'P02-A' ? P02A_CHECKLIST_ITEMS : P05A_CHECKLIST_ITEMS;

  const stats = useMemo(() => {
    let pass = 0;
    let na = 0;
    let punch = 0;
    let pending = 0;
    for (const c of clauses) {
      const st = checkStates[c.id]?.status || 'PENDING';
      if (st === 'PASS') pass++;
      else if (st === 'NA') na++;
      else if (st === 'PUNCH') punch++;
      else pending++;
    }
    const donePct = Math.round(((pass + na) / clauses.length) * 100);
    return { pass, na, punch, pending, total: clauses.length, donePct };
  }, [clauses, checkStates]);

  const filteredClauses = useMemo(() => {
    return clauses.filter((c) => {
      const st = checkStates[c.id]?.status || 'PENDING';
      if (filter === 'PENDING') return st === 'PENDING';
      if (filter === 'TRAP_OR_PUNCH') return Boolean(c.juniorTrapWarningVi) || st === 'PUNCH';
      return true;
    });
  }, [clauses, checkStates, filter]);

  if (!pack) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-8 text-center">
        <p className="text-sm font-bold text-slate-700">
          Chưa chọn gói Test Pack. Vui lòng quay lại tab [1. Test Pack] để nạp PDF hoặc chọn gói
          mẫu.
        </p>
      </div>
    );
  }

  const isA12 =
    pack.cover.pipeSpecs.includes('A12') ||
    pack.isos.some((i) => i.flags.hasFpPpG || i.flags.hasFpPpB);

  const renderClauseCard = (c: ChecksheetClauseDefinition) => {
    const st = checkStates[c.id]?.status || 'PENDING';
    const note = checkStates[c.id]?.notes || '';
    const evidence = getClauseEvidence(pack, c);

    return (
      <div
        key={c.id}
        className={`rounded-2xl border-2 bg-white p-4 shadow-sm transition ${
          st === 'PASS'
            ? 'border-emerald-500'
            : st === 'PUNCH'
              ? 'border-red-600'
              : st === 'NA'
                ? 'border-slate-300 opacity-85'
                : 'border-slate-300'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
              {c.sheet} • {c.clauseNo}
            </span>
            <span className="text-[11px] font-bold uppercase text-slate-500">{c.section}</span>
          </div>
          <span
            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
              st === 'PASS'
                ? 'bg-emerald-100 text-emerald-900'
                : st === 'PUNCH'
                  ? 'bg-red-100 text-red-900'
                  : st === 'NA'
                    ? 'bg-slate-200 text-slate-700'
                    : 'bg-amber-100 text-amber-900'
            }`}
          >
            {st}
          </span>
        </div>

        <h3 className="mt-2 text-sm font-bold text-slate-950">{c.titleVi}</h3>
        <p className="mt-0.5 text-xs italic text-slate-500">{c.officialTextEn}</p>

        {/* Plain language field guide */}
        <div className="mt-2.5 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs leading-relaxed text-slate-900">
          <span className="font-bold text-sky-900">Cách kiểm ngoài bãi: </span>
          {c.howToCheckVi}
        </div>

        {/* Junior Trap Alert */}
        {c.juniorTrapWarningVi && (
          <div className="mt-2 rounded-xl border border-red-300 bg-red-50 p-2.5 text-xs font-semibold text-red-900">
            <AlertTriangle className="mr-1 inline h-4 w-4 text-red-600" />
            <span>Bẫy hay sót: {c.juniorTrapWarningVi}</span>
          </div>
        )}

        {/* Auto-linked PDF Evidence */}
        {evidence.length > 0 && (
          <div className="mt-2.5 space-y-1.5">
            <div className="text-[11px] font-bold uppercase text-slate-500">
              Dữ liệu bóc tự động từ gói PDF ({evidence.length}):
            </div>
            {evidence.slice(0, 5).map((ev, idx) => (
              <div
                key={idx}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs ${
                  ev.highlightType === 'CRITICAL'
                    ? 'border-red-300 bg-red-50/70'
                    : ev.highlightType === 'WARNING'
                      ? 'border-amber-300 bg-amber-50/70'
                      : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold text-slate-900">{ev.label}</div>
                  <div className="text-[11px] text-slate-700">{ev.detail}</div>
                </div>
                <div className="flex shrink-0 gap-1">
                  {ev.page && (
                    <button
                      type="button"
                      onClick={() => onOpenPdfPage(ev.page!, ev.lineNo || ev.label)}
                      className="flex min-h-[34px] items-center gap-1 rounded-lg bg-slate-900 px-2 text-[11px] font-bold text-white"
                    >
                      <Eye className="h-3.5 w-3.5" /> Tr.{ev.page}
                    </button>
                  )}
                  {ev.lineNo && (
                    <button
                      type="button"
                      onClick={() => onOpenMap3D(ev.lineNo!)}
                      className="flex min-h-[34px] items-center gap-1 rounded-lg bg-sky-600 px-2 text-[11px] font-bold text-white"
                    >
                      <Box className="h-3.5 w-3.5" /> 3D
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Site notes */}
        <input
          type="text"
          value={note}
          onChange={(e) => onUpdateCheck(c.id, st, e.target.value)}
          placeholder="Ghi chú hiện trường (VD: Đã check đủ 12 bích, Tag...)"
          className="mt-2.5 h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs"
        />

        {/* Large Touch Action Buttons >= 44px */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onUpdateCheck(c.id, 'PASS', note)}
            className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border-2 text-xs font-bold ${
              st === 'PASS'
                ? 'border-emerald-700 bg-emerald-600 text-white'
                : 'border-emerald-600 bg-white text-emerald-800'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" /> PASS
          </button>
          <button
            type="button"
            onClick={() => onUpdateCheck(c.id, 'NA', note)}
            className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border-2 text-xs font-bold ${
              st === 'NA'
                ? 'border-slate-700 bg-slate-700 text-white'
                : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            <MinusCircle className="h-4 w-4" /> N/A
          </button>
          <button
            type="button"
            onClick={() => {
              onUpdateCheck(c.id, 'PUNCH', note);
              onRaisePunch({
                clauseId: c.id,
                title: `Không đạt ${c.sheet} (${c.clauseNo}): ${c.titleVi}`,
                specRef: c.specReferences.join(', '),
                sourcePage: evidence[0]?.page,
                lineNo: evidence[0]?.lineNo,
              });
            }}
            className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border-2 text-xs font-bold ${
              st === 'PUNCH'
                ? 'border-red-700 bg-red-600 text-white'
                : 'border-red-600 bg-white text-red-700'
            }`}
          >
            <FileWarning className="h-4 w-4" /> PUNCH
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header Progress Banner */}
      <div className="rounded-2xl border-2 border-slate-800 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-950">
              {sheet === 'P02-A'
                ? 'P02-A: Pre-Test Line Check (ITP QC-P13)'
                : 'P05-A: Re-Instatement Certificate (ITP QC-P16 / P34)'}
            </h2>
            <p className="text-xs text-slate-600">
              {pack.cover.testPackNo} • {pack.cover.testMedium}{' '}
              {pack.cover.testPressureBarg ?? '-'} Barg
            </p>
          </div>
          <div className="text-right">
            <div className="text-lg font-bold text-emerald-700">{stats.donePct}%</div>
            <div className="text-[11px] font-semibold text-slate-600">
              {stats.pass} Pass • {stats.na} N/A • {stats.punch} Punch
            </div>
          </div>
        </div>

        <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full bg-emerald-600 transition-all"
            style={{ width: `${stats.donePct}%` }}
          />
        </div>

        {/* Spec A12 Phase Gate */}
        {isA12 && (
          <div
            className={`mt-3 rounded-xl border-2 p-3 text-xs font-bold ${
              sheet === 'P02-A'
                ? 'border-amber-500 bg-amber-50 text-amber-950'
                : 'border-red-600 bg-red-50 text-red-950'
            }`}
          >
            <ShieldAlert className="mr-1.5 inline h-4 w-4" />
            {sheet === 'P02-A'
              ? 'CỔNG A12 (TRƯỚC THỬ ÁP): KHÔNG bọc Flange Cover để soi rò rỉ bích! Nhưng phải xong lớp phủ chống cháy mép dán PSX-111 (>=7mm) / RP-10 (>=2mm).'
              : 'CỔNG A12 (RE-INSTATEMENT P05-A): Bắt buộc kiểm tra 100% mặt bích GRE A12 đã bọc Flange Cover (Pitt-Char XP, cure 5–6h) trước khi ký P05-A!'}
          </div>
        )}

        {/* Mode & Filter Switcher */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setWalkMode('CHECKSHEET')}
              className={`flex min-h-[40px] items-center gap-1 rounded-lg px-3 text-xs font-bold ${
                walkMode === 'CHECKSHEET' ? 'bg-slate-900 text-white' : 'text-slate-700'
              }`}
            >
              <ListChecks className="h-4 w-4" /> Theo Checksheet
            </button>
            <button
              type="button"
              onClick={() => setWalkMode('ISO_WALK')}
              className={`flex min-h-[40px] items-center gap-1 rounded-lg px-3 text-xs font-bold ${
                walkMode === 'ISO_WALK' ? 'bg-slate-900 text-white' : 'text-slate-700'
              }`}
            >
              <Layers className="h-4 w-4" /> Đi theo từng ISO ({pack.isos.length})
            </button>
          </div>

          {walkMode === 'CHECKSHEET' && (
            <div className="flex gap-1.5">
              {[
                { id: 'ALL', label: `Tất cả (${clauses.length})` },
                { id: 'PENDING', label: `Chưa kiểm (${stats.pending})` },
                { id: 'TRAP_OR_PUNCH', label: 'Có Bẫy/Punch' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id as typeof filter)}
                  className={`min-h-[38px] rounded-lg px-2.5 text-xs font-bold ${
                    filter === f.id
                      ? 'bg-sky-700 text-white'
                      : 'border border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mode 1: Checksheet Walkthrough */}
      {walkMode === 'CHECKSHEET' && (
        <div className="space-y-3">{filteredClauses.map(renderClauseCard)}</div>
      )}

      {/* Mode 2: ISO-by-ISO Walk Mode */}
      {walkMode === 'ISO_WALK' && (
        <div className="space-y-3">
          {pack.isos.map((iso) => {
            const isoFlanges = pack.flanges.filter(
              (f) => f.isoDrawing === iso.isoDrawing || iso.isoDrawing.includes(f.uniqueTag.slice(0, 8))
            );
            const isoSupports = pack.supports.filter(
              (s) => s.lineNo === iso.lineNo || iso.supportTags.includes(s.tag)
            );

            return (
              <div
                key={`${iso.isoDrawing}-${iso.sourcePage}`}
                className="rounded-2xl border-2 border-slate-300 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-950">{iso.isoDrawing}</div>
                    <div className="text-xs font-semibold text-sky-800">
                      {iso.lineNo} • Trang {iso.sourcePage}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenPdfPage(iso.sourcePage, iso.lineNo)}
                      className="flex h-10 items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-xs font-bold text-white"
                    >
                      <Eye className="h-4 w-4" /> Soi ISO
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenMap3D(iso.lineNo || iso.isoDrawing)}
                      className="flex h-10 items-center gap-1 rounded-lg bg-sky-600 px-2.5 text-xs font-bold text-white"
                    >
                      <Box className="h-4 w-4" /> 3D
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onRaisePunch({
                          isoDrawing: iso.isoDrawing,
                          lineNo: iso.lineNo,
                          sourcePage: iso.sourcePage,
                          title: `Lỗi thực địa trên ${iso.isoDrawing}`,
                        })
                      }
                      className="flex h-10 items-center gap-1 rounded-lg border border-red-600 px-2.5 text-xs font-bold text-red-700"
                    >
                      + Punch
                    </button>
                  </div>
                </div>

                {/* Actionable instructions for this ISO */}
                <ul className="mt-2.5 space-y-1.5 text-xs text-slate-800">
                  <li>
                    • <b>Vật tư:</b>{' '}
                    {iso.flags.hasFpPpG || iso.flags.hasFpPpB
                      ? 'GRE Chống cháy A12 (2000M-FP) — Check PSX-111/RP-10 & Flange Cover (P05-A).'
                      : iso.flags.hasGre2420
                        ? 'GRE Bondstrand 2420 — Check Fully Cured & Sơn BD-12.'
                        : 'Kiểm tra đúng spec theo BOM.'}
                    {iso.flags.hasCuNiHybrid && (
                      <span className="ml-1 font-bold text-red-700">
                        + Nhánh lai Cu-Ni 90/10 (Check NDT/PMI!).
                      </span>
                    )}
                  </li>
                  <li>
                    • <b>Van trên ISO ({iso.valveTags.length}):</b>{' '}
                    {iso.valveTags.length > 0
                      ? iso.valveTags
                          .map(
                            (v) =>
                              `${v.tag} (${
                                sheet === 'P02-A'
                                  ? v.kind === 'BALL'
                                    ? 'Mở 50% thử áp'
                                    : 'Mở/Cô lập theo P&ID'
                                  : 'Trả vị trí P&ID + Khóa CSO/CSC'
                              })`
                          )
                          .join(', ')
                      : 'Không có van.'}
                  </li>
                  {iso.removeItems.length > 0 && (
                    <li className="font-bold text-red-700">
                      • {sheet === 'P02-A' ? 'PHẢI THÁO & BỊT KÍN:' : 'PHẢI LẮP LẠI + RON MỚI:'}{' '}
                      {iso.removeItems.map((r) => r.tagOrDesc).join(', ')}
                    </li>
                  )}
                  <li>
                    • <b>Mặt bích ({isoFlanges.length}):</b>{' '}
                    {isoFlanges.map((f) => `${f.jointTagNumber} (${f.sizeClassType})`).join(', ') ||
                      'Xem bảng P-05A'}
                  </li>
                  <li>
                    • <b>Gối đỡ ({isoSupports.length}):</b>{' '}
                    {isoSupports.map((s) => `${s.tag} [${s.supportCode}]`).join(', ') ||
                      iso.supportTags.join(', ') ||
                      'Không'}
                  </li>
                  {iso.deckPenetrations.length > 0 && (
                    <li className="font-semibold text-amber-900">
                      • <b>Cổ xuyên sàn (P05-A 2.05):</b> {iso.deckPenetrations.join(', ')}
                    </li>
                  )}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
