'use client';

import { AlertTriangle, Box as Cube, Camera, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Flag, GitCompareArrows, TriangleAlert, Wrench, X } from 'lucide-react';
import { useState } from 'react';
import { PAIR_TEXT } from '@/components/PairRow';
import PhotoStrip from '@/components/iso/PhotoStrip';
import { BandRow, OpenPage, SupportDocs } from '@/components/iso/SupportDocs';
import VerdictButtons from '@/components/iso/Verdict';
import { Finding } from '@/lib/cross-check';
import { PhotoInfo, SpotMark } from '@/lib/db';
import { KIND_LABEL, PackContext, Phase, Verdict, bandOfLine, explainSequence, faceClash, flangeFacts, flangeRefs, inch, shortName } from '@/lib/iso-checks';
import { BomRow, IsoSheet, IsoSpot, SpotKind } from '@/lib/iso-parser';
import type { StdDoc } from '@/lib/lookup';
import { PidPair, isBad } from '@/lib/pid-compare';
import { SpotStatus } from '@/lib/progress';
import { Fact, QuickRow, briefOf, rowVerdict, rowsFor } from '@/lib/quick';
import { BOLT_DOC_NO, BOLT_DOC_REV } from '@/lib/torque';

export const STATUS_TEXT: Record<SpotStatus, string> = { NONE: 'Chưa kiểm', PART: 'Kiểm dở', DONE: 'Đạt', NG: 'Có lỗi' };
export const STATUS_CLASS: Record<SpotStatus, string> = {
  NONE: 'bg-slate-200 text-slate-800',
  PART: 'bg-amber-100 text-amber-950 border border-amber-400',
  DONE: 'bg-emerald-700 text-white',
  NG: 'bg-red-700 text-white',
};

const KIND_BADGE: Partial<Record<SpotKind, string>> = {
  REMOVE: 'bg-red-100 text-red-900 border-red-300',
  NOTEST: 'bg-red-100 text-red-900 border-red-300',
  LIMIT: 'bg-red-100 text-red-900 border-red-300',
  FLANGE: 'bg-sky-100 text-sky-950 border-sky-300',
  SUPPORT: 'bg-purple-100 text-purple-950 border-purple-300',
  VALVE: 'bg-teal-100 text-teal-950 border-teal-300',
  JOINT: 'bg-indigo-100 text-indigo-950 border-indigo-300',
};

/** Thẻ thông tin gọn như bảng mẫu: badge vị trí + tên đậm + thông số + Code sạch + mô tả gốc 1 chạm */
function FactLine({ f, expandAll }: { f: Fact; expandAll: boolean }) {
  const [openRaw, setOpenRaw] = useState(false);
  const showRaw = expandAll || openRaw;
  const badgeText = f.code ? (/^\d+$/.test(f.code) ? `PT ${f.code}` : f.code) : '';

  if (f.bom) {
    return (
      <div className="space-y-0.5 py-0.5" data-testid="bom-fact">
        <div className="flex flex-wrap items-center gap-2 leading-snug">
          {badgeText && (
            <span className="shrink-0 rounded-md border-[1.5px] border-slate-800 bg-white px-1.5 py-0.5 text-xs font-bold text-slate-950 tabular-nums">
              {badgeText}
            </span>
          )}
          <span className="min-w-0 flex-1 text-[14px] leading-snug text-slate-950">
            <b className="font-bold">{f.text.split(' · ')[0]}</b>
            {f.text.includes(' · ') && (
              <span className="block text-[13px] font-normal text-slate-600">
                {f.text.split(' · ').slice(1).join(' · ')}
              </span>
            )}
          </span>
          {f.hex && (
            <span
              aria-hidden
              className="h-3.5 w-6 shrink-0 rounded-xs border border-slate-700"
              style={{ backgroundColor: f.hex }}
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pl-0.5 text-xs">
          {f.bom.code && (
            <span className="font-semibold text-[#0E4D64] tabular-nums" data-testid="bom-item-code">
              Code: {f.bom.code}
            </span>
          )}
          <button
            type="button"
            onClick={() => setOpenRaw((v) => !v)}
            data-testid="bom-raw-toggle"
            className="inline-flex items-center gap-0.5 font-medium text-slate-500 hover:text-[#0E4D64]"
          >
            {showRaw ? '▾ Ẩn mô tả gốc' : '▸ Mô tả gốc'}
          </button>
        </div>

        {f.bom.borrowedFrom && (
          <p className="text-xs font-semibold text-amber-800">
            ↳ Bolt xuyên valve (lấy theo bảng ISO từ {f.bom.borrowedFrom})
          </p>
        )}

        {showRaw && (
          <div className="mt-1 rounded-lg border border-slate-200 bg-slate-50/90 px-2.5 py-1.5 text-xs leading-relaxed break-words text-slate-600" data-testid="bom-raw-detail">
            <p>{f.bom.desc || 'Không có mô tả gốc'}</p>
            {(f.bom.qty || (f.bom.wt && f.bom.wt !== '0.00')) && (
              <p className="mt-0.5 font-semibold text-slate-500 tabular-nums">
                {f.bom.qty ? `QTY cả ISO: ${f.bom.qty}` : ''}
                {f.bom.qty && f.bom.wt && f.bom.wt !== '0.00' ? ' · ' : ''}
                {f.bom.wt && f.bom.wt !== '0.00' ? `${f.bom.wt} kg` : ''}
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  if (f.tone === 'DANGER') {
    return (
      <p className="rounded-r-md border-l-[3px] border-rose-600 bg-rose-50/85 px-2.5 py-1 text-xs leading-snug font-bold break-words text-rose-900">
        {f.text}
      </p>
    );
  }
  if (f.tone === 'WARN') {
    return (
      <p className="rounded-r-md border-l-[3px] border-amber-500 bg-amber-50/75 px-2.5 py-1 text-xs leading-snug font-semibold break-words text-amber-950">
        {f.text}
      </p>
    );
  }
  if (f.tone === 'SPEC') {
    return (
      <p className="text-[13px] leading-snug font-bold break-words text-[#0E4D64]">
        {badgeText && <span className="mr-1.5 rounded bg-[#0F1E3A] px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums">{badgeText}</span>}
        {f.text}
      </p>
    );
  }

  return (
    <p className={`text-[13px] leading-snug break-words ${f.strong ? 'font-bold text-slate-900' : 'text-slate-600'}`}>
      {badgeText && <span className="mr-1.5 rounded border border-slate-600 px-1 text-xs font-bold tabular-nums">{badgeText}</span>}
      {f.text}
      {f.hex && <span aria-hidden className="ml-1.5 inline-block h-3 w-5 rounded-xs border border-slate-600 align-baseline" style={{ backgroundColor: f.hex }} />}
    </p>
  );
}

function Row({ row, mark, expandAll, away, onSet, onFail }: { row: QuickRow; mark?: SpotMark; expandAll: boolean; away?: boolean; onSet: (v: Verdict | null) => void; onFail: () => void }) {
  const v = rowVerdict(row, mark);
  // Đã kiểm theo số lực siết cũ, bản này sửa số: phải kiểm lại
  const redo = Boolean(mark?.c.torque) && !mark?.c.torque2 && row.parts.some((x) => x.id === 'torque2');
  return (
    <li
      data-row={row.key}
      className={`px-3 py-2.5 transition-colors ${
        v === 'NG'
          ? 'border-l-4 border-l-rose-600 bg-rose-50/55'
          : v === 'OK' || v === 'NA'
            ? 'border-l-4 border-l-emerald-600 bg-emerald-50/45'
            : 'border-l-4 border-l-transparent'
      }`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <span
            className={`mt-0.5 shrink-0 text-[13px] font-bold tabular-nums ${
              row.critical ? 'rounded bg-rose-600 px-1.5 py-0.5 text-[11px] text-white' : 'min-w-8 text-slate-500'
            }`}
          >
            {row.clause}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] leading-snug font-medium text-slate-950">{row.text}</p>
            {redo && <p className="mt-1 rounded bg-rose-700 px-2 py-1 text-[13px] font-bold text-white">App đã sửa số lực siết của joint này. Kết quả cũ không còn tính, kiểm lại theo số dưới đây.</p>}
          {row.facts.length > 0 && (
              <div className="mt-1 space-y-1.5">
                {row.facts.map((f, i) => (
                  <FactLine key={i} f={f} expandAll={expandAll} />
                ))}
              </div>
            )}
            {row.ref && <p className="mt-1 text-xs text-slate-500">{row.ref}</p>}
          </div>
        </div>
        {!away && <VerdictButtons name={row.text} value={v} onOk={() => onSet(v === 'OK' || v === 'NA' ? null : 'OK')} onNg={onFail} />}
      </div>
    </li>
  );
}

interface PanelProps {
  sheet: IsoSheet;
  spot: IsoSpot;
  phase: Phase;
  ctx: PackContext;
  mark?: SpotMark;
  status: SpotStatus;
  findings: Finding[];
  nearby: IsoSpot[];
  index: number;
  count: number;
  supportPage?: number;
  /** cặp so với P&ID của chính vị trí này */
  pair?: PidPair;
  canMap3d: boolean;
  onRow: (row: QuickRow, v: Verdict | null) => void;
  /** row: dòng vừa bấm lỗi; không có là lập punch chung cho vị trí */
  onFail: (row?: QuickRow) => void;
  onNote: (text: string) => void;
  onPassRest: () => void;
  onStep: (d: 1 | -1) => void;
  onPick: (id: string) => void;
  onOpenPage: OpenPage;
  onCompare: () => void;
  onFinding: (f: Finding) => void;
  onMap3d: () => void;
  photos: PhotoInfo[];
  /** kết quả ghi ở Rev cũ của ISO, chỉ để biết */
  stale?: SpotMark;
  hasPunch: boolean;
  onOpenCamera: () => void;
  onUpdatePhoto: (id: string, patch: { text?: string; punchCat?: 'A' | 'B' | 'C' }) => void;
  onDeletePhoto: (id: string) => void;
  onBoltProcedure: () => void;
  onStd: (doc: StdDoc, page: number) => void;
  onClose: () => void;
}

const TOOL = 'relative flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border text-xs font-bold active:opacity-80';

export default function SpotPanel(p: PanelProps) {
  const { sheet, spot, phase, ctx, mark, status } = p;
  const [expandAllBom, setExpandAllBom] = useState(false);
  const rows = rowsFor(spot, sheet, phase, ctx);
  const hasBomDetails = rows.some((r) => r.facts.some((f) => Boolean(f.bom)));
  const facts = spot.kind === 'FLANGE' ? flangeFacts(spot, sheet, ctx) : null;
  const band = phase === 'P05' && (spot.kind === 'PIPE' || spot.kind === 'SPOOL') ? bandOfLine(sheet.lineNo) : undefined;
  const done = rows.filter((r) => ['OK', 'NA', 'NG'].includes(rowVerdict(r, mark) ?? '')).length;
  const bad = status === 'NG';
  const brief = briefOf(spot, sheet, phase, ctx);
  const heading =
    spot.kind === 'FLANGE'
      ? [facts?.sizeText, facts?.rating, facts?.pairing, facts?.material].filter(Boolean).join(' · ')
      : spot.kind === 'JOINT'
        ? `${spot.lines[0] ?? ''}${spot.spool ? ` · spool ${spot.spool.slice(-6)}` : ''}`
        : KIND_LABEL[spot.kind];
  const callout = spot.kind === 'FLANGE' ? spot.lines.join(' ') : '';
  const rec = facts?.record;
  const recBad = rec && ((facts!.size && rec.sizeInch && Math.abs(inch(rec.sizeInch) - facts!.size) > 0.01) || faceClash(facts!));
  const flangeCodes = spot.kind === 'FLANGE' ? [...flangeRefs(spot, sheet).own, ...flangeRefs(spot, sheet).borrowed].map((r) => r.code).filter(Boolean) : [];
  const pidBad = Boolean(p.pair && isBad(p.pair));

  return (
    <div className="flex h-full flex-col bg-white" data-testid="spot-panel">
      {/* Đầu bảng gọn gàng như hình mẫu */}
      <div data-drag className="flex touch-none items-center gap-2 border-b border-slate-200 pr-1 pb-2 pl-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="text-lg leading-tight font-bold break-words text-slate-950">{spot.kind === 'JOINT' ? spot.title : brief.title}</h2>
            {callout && callout !== brief.title && (
              <span className="rounded bg-slate-900 px-1.5 py-0.5 text-xs font-bold text-amber-300 tabular-nums">{callout}</span>
            )}
            {spot.out ? (
              <span className="rounded bg-slate-700 px-2 py-0.5 text-xs font-bold text-white">Gói test khác</span>
            ) : (
              <span className={`rounded px-2 py-0.5 text-xs font-bold ${STATUS_CLASS[status]}`}>
                {STATUS_TEXT[status]}
                {status === 'PART' ? ` ${done}/${rows.length}` : ''}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <span className={`rounded border px-1.5 py-0.5 text-[11px] font-bold ${KIND_BADGE[spot.kind] ?? 'border-slate-300 bg-slate-100 text-slate-800'}`}>
              {KIND_LABEL[spot.kind]}
            </span>
            {heading !== brief.title && heading !== KIND_LABEL[spot.kind] && (
              <span className="truncate text-xs font-semibold text-slate-700">{heading}</span>
            )}
          </div>
        </div>
        <button type="button" onClick={p.onClose} aria-label="Về danh sách" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-700">
          <X className="h-6 w-6" />
        </button>
      </div>

      {/* Thân bảng kiểm: thoáng mắt, giữ nguyên 100% link Support / 50010-00 / P&ID / BOM */}
      <div className="flex-1 overflow-y-auto overscroll-contain pb-3" key={spot.id}>
        {p.nearby.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto px-3 pt-2" aria-label="Vị trí sát bên">
            {p.nearby.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => p.onPick(s.id)}
                className={`h-10 shrink-0 rounded-lg border px-2.5 text-xs font-bold ${s.id === spot.id ? 'border-orange-600 bg-orange-50 text-orange-900' : 'border-slate-300 text-slate-700'}`}
              >
                {s.kind === 'JOINT' ? `Joint ${s.tag ?? ''}` : briefOf(s, sheet, phase, ctx).title}
              </button>
            ))}
          </div>
        )}

        {spot.out && (
          <p className="mx-3 mt-2 flex items-start gap-2 rounded-lg border border-slate-400 bg-slate-100 p-2.5 text-sm font-bold text-slate-900" data-testid="spot-out">
            <Flag className="mt-0.5 h-4 w-4 shrink-0 fill-red-600 text-red-600" aria-hidden />
            <span>Nằm ngoài cờ đỏ, gói test khác kiểm. Thông tin dưới đây chỉ để tra cứu, không tính vào gói này.</span>
          </p>
        )}

        {p.stale && (
          <p className="mx-3 mt-2 rounded-lg border border-amber-400 bg-amber-100 p-2.5 text-sm font-bold text-amber-950" data-testid="stale">
            Đã kiểm ở Rev {p.stale.rev || '?'} ({p.stale.by || 'chưa ghi tên'}, {new Date(p.stale.at).toLocaleDateString('vi-VN')}). ISO nay là Rev {sheet.rev || '?'}, phải kiểm lại.
          </p>
        )}

        {p.pair && (
          <div
            data-testid="spot-pid-card"
            className={`mx-3 mt-2 rounded-xl border p-2.5 ${
              pidBad
                ? 'border-red-400 bg-red-50'
                : p.pair.state === 'NOTE'
                  ? 'border-amber-400 bg-amber-50'
                  : 'border-emerald-300 bg-emerald-50/60'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <GitCompareArrows
                  className={`h-4 w-4 shrink-0 ${pidBad ? 'text-red-700' : p.pair.state === 'NOTE' ? 'text-amber-800' : 'text-emerald-700'}`}
                  aria-hidden
                />
                <span className="text-xs font-bold text-slate-800">Đối chiếu P&amp;ID</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                    pidBad
                      ? 'bg-red-700 text-white'
                      : p.pair.state === 'NOTE'
                        ? 'bg-amber-200 text-amber-950'
                        : 'bg-emerald-700 text-white'
                  }`}
                >
                  {PAIR_TEXT[p.pair.state]}
                </span>
              </div>
              <button
                type="button"
                onClick={p.onCompare}
                className="flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-white px-2 text-xs font-bold text-slate-900"
              >
                So 2 bản vẽ <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-xs">
              <div className={`rounded border px-2 py-1 ${p.pair.isoText ? 'border-sky-200 bg-white' : 'border-red-300 bg-white'}`}>
                <span className="block text-[10px] font-bold text-sky-900 uppercase">ISO ghi</span>
                <span className={`font-bold break-words ${p.pair.isoText ? 'text-slate-950' : 'text-red-700'}`}>
                  {p.pair.isoText || 'Không vẽ trên ISO'}
                </span>
              </div>
              <div className={`rounded border px-2 py-1 ${p.pair.pidText ? 'border-emerald-200 bg-white' : 'border-red-300 bg-white'}`}>
                <span className="block text-[10px] font-bold text-emerald-900 uppercase">P&amp;ID ghi</span>
                <span className={`font-bold break-words ${p.pair.pidText ? 'text-slate-950' : 'text-red-700'}`}>
                  {p.pair.pidText || 'Không có trên P&ID'}
                </span>
              </div>
            </div>
            {p.pair.why && (
              <p className={`mt-1 text-xs font-bold ${pidBad ? 'text-red-900' : p.pair.state === 'NOTE' ? 'text-amber-950' : 'text-slate-700'}`}>
                {p.pair.why}
              </p>
            )}
          </div>
        )}

        {p.findings
          .filter((f) => !(f.pair && p.pair && f.pair === p.pair.id))
          .map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => p.onFinding(f)}
              data-testid="spot-finding"
              className={`mx-3 mt-2 flex w-[calc(100%-1.5rem)] items-start gap-2 rounded-lg border p-2 text-left text-sm ${
                f.level === 'ERROR' ? 'border-red-300 bg-red-50 text-red-950' : 'border-amber-300 bg-amber-50 text-amber-950'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{f.title.replace(/^\d{5}-\d{2}: /, '')}</span>
                {f.detail && <span className="block break-words text-xs">{f.detail}</span>}
              </span>
              {(f.pair || f.otherPage) && <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />}
            </button>
          ))}

        {band && (
          <div className="px-3">
            <BandRow band={band} />
          </div>
        )}
        {spot.kind === 'SPOOL' && spot.lines[0] && <SpoolSequence sheet={sheet} seq={spot.lines[0]} />}

        {/* Tiêu đề mục kiểm + nút mở/thu gọn toàn bộ mô tả gốc */}
          <div className="flex items-center justify-between border-y border-slate-200 bg-slate-50/90 px-3 py-1.5">
            <span className="text-[13px] font-bold text-slate-800">
              {spot.out ? 'Thông tin theo ISO' : `Kiểm theo ${phase === 'P02' ? 'P02-A' : 'P05-A'} (${done}/${rows.length})`}
            </span>
            {hasBomDetails && (
              <button
                type="button"
                data-testid="toggle-bom-raw"
                onClick={() => setExpandAllBom((v) => !v)}
                className="flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-[#075985]"
              >
                {expandAllBom ? <ChevronUp className="h-3.5 w-3.5" aria-hidden /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden />}
                {expandAllBom ? 'Thu gọn mô tả gốc' : 'Mở hết mô tả gốc'}
              </button>
            )}
          </div>

        <ul className="divide-y divide-slate-200 border-b border-slate-200" data-testid="rows">
          {rows.map((r) => (
            <Row key={r.key} row={r} mark={mark} expandAll={expandAllBom} away={spot.out} onSet={(v) => p.onRow(r, v)} onFail={() => p.onFail(r)} />
          ))}
        </ul>

        {/* Link tài liệu kỹ thuật: 50010-00 (Mặt flange) & SupportDocs 00003-00 / SP-xx / SPS / Schedule */}
        <div className="px-3">
          {facts && (
            <button
              type="button"
              onClick={p.onBoltProcedure}
              data-testid="bolt-50010-link"
              className={`mt-2.5 flex w-full items-start gap-2.5 rounded-xl border-2 p-2.5 text-left transition active:opacity-85 ${
                recBad
                  ? 'border-red-500 bg-red-50'
                  : 'border-amber-500 bg-amber-50/80'
              }`}
            >
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-amber-300">
                <Wrench className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-bold text-slate-950">
                    {facts.torque.proc.rev ? `Bảng lực siết ${BOLT_DOC_NO} (${BOLT_DOC_REV})` : 'Bảng lực siết GRE FF–RF, gasket cao su'}
                  </span>
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-bold text-amber-300">
                    {facts.torque.proc.appendix}
                  </span>
                </span>
                <span className="mt-0.5 block text-xs font-bold text-sky-950">
                  {facts.torque.nm !== undefined
                    ? `${facts.torque.proc.rev ? 'Chuẩn 50010-00' : 'Theo KUKIL INNTOT'}: ${facts.torque.nm} Nm${facts.torque.max ? ` (tối đa ${facts.torque.max} Nm)` : ''}`
                    : facts.torque.proc.tableTitle}
                  {flangeCodes.length > 0 ? ` · Item Code: ${flangeCodes[0]}` : ''}
                </span>
                <span className={`mt-0.5 block text-xs ${recBad ? 'font-bold text-red-800' : 'text-slate-700'}`}>
                  {rec
                    ? `Đối chiếu P-05A: ${[rec.sizeClassType, rec.torqueLoadSpec, rec.testedOrWitness !== 'Pending' && rec.testedOrWitness].filter(Boolean).join(', ')}`
                    : 'Bấm để tra đúng bảng lực siết theo Item Code trong ISO'}
                </span>
              </span>
              <ChevronRight className="mt-2 h-5 w-5 shrink-0 text-slate-800" aria-hidden />
            </button>
          )}
          {spot.kind === 'SUPPORT' && <SupportDocs spot={spot} sheet={sheet} ctx={ctx} page={p.supportPage} onStd={p.onStd} onPage={p.onOpenPage} />}
          {p.photos.length > 0 && <PhotoStrip photos={p.photos} onOpenCamera={p.onOpenCamera} onUpdate={p.onUpdatePhoto} onDelete={p.onDeletePhoto} />}
          <label className="mt-3 block text-sm font-bold text-slate-950" htmlFor="spot-note">
            Ghi chú tại chỗ
          </label>
          <textarea
            id="spot-note"
            key={`${sheet.isoDrawing}-${phase}-${spot.id}`}
            defaultValue={mark?.note ?? ''}
            onBlur={(e) => e.target.value !== (mark?.note ?? '') && p.onNote(e.target.value)}
            rows={1}
            className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 p-2 text-sm"
          />
          {mark && (
            <p className="mt-1 text-xs text-slate-600">
              {mark.bulk ? 'Xác nhận theo nhóm' : 'Kiểm từng vị trí'}, {mark.by || 'chưa ghi tên'}, {new Date(mark.at).toLocaleString('vi-VN')}
            </p>
          )}
        </div>
      </div>

      {/* Vùng ngón cái 1 tay ở đáy: hàng nút thao tác nhanh + nút bước tới/đạt hết */}
      <div className="border-t border-slate-300 bg-slate-50 px-2 pt-1.5 pb-[max(6px,env(safe-area-inset-bottom))]">
        <div className="mb-1.5 flex gap-1.5" data-testid="spot-tools">
          <button type="button" onClick={() => p.onFail()} className={`${TOOL} border-red-700 bg-white text-red-900`}>
            <TriangleAlert className="h-4 w-4" aria-hidden /> Lập punch
          </button>
          <button type="button" onClick={p.onOpenCamera} data-testid="spot-photo-btn" className={`${TOOL} border-slate-400 bg-white text-slate-800`}>
            <Camera className="h-4 w-4" aria-hidden /> Ảnh{p.photos.length > 0 ? ` (${p.photos.length})` : ''}
          </button>
          <button
            type="button"
            onClick={p.onCompare}
            className={`${TOOL} ${
              pidBad
                ? 'border-red-600 bg-red-50 text-red-900'
                : p.pair
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                  : 'border-slate-400 bg-white text-slate-800'
            }`}
          >
            {pidBad && <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-red-600" aria-hidden />}
            <GitCompareArrows className="h-4 w-4" aria-hidden /> P&amp;ID
          </button>
          {p.canMap3d && (
            <button type="button" onClick={p.onMap3d} className={`${TOOL} border-sky-600 bg-sky-50 text-sky-950`}>
              <Cube className="h-4 w-4" aria-hidden /> Map 3D
            </button>
          )}
        </div>

        {spot.out ? (
          <button type="button" onClick={p.onClose} className="h-12 w-full rounded-xl border-2 border-slate-700 bg-white px-2 text-base font-bold text-slate-900">
            Về danh sách của gói này
          </button>
        ) : (
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => p.onStep(-1)} aria-label="Vị trí trước" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-400 bg-white">
            <ChevronLeft className="h-6 w-6" />
          </button>
          {bad && !p.hasPunch ? (
            <button type="button" onClick={() => p.onFail()} className="h-12 min-w-0 flex-1 rounded-xl bg-red-700 px-2 text-base font-bold text-white">
              Lập punch cho lỗi này
            </button>
          ) : (
            <button type="button" onClick={p.onPassRest} className="h-12 min-w-0 flex-1 rounded-xl bg-emerald-700 px-2 text-base leading-tight font-bold text-white">
              {done === rows.length ? `Tiếp theo (${p.index + 1}/${p.count})` : done ? 'Còn lại đạt, sang tiếp' : 'Đạt hết, sang tiếp'}
            </button>
          )}
          <button type="button" onClick={() => p.onStep(1)} aria-label="Vị trí sau" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-400 bg-white">
            <ChevronRight className="h-6 w-6" />
          </button>
        </div>
        )}
      </div>
    </div>
  );
}

function SpoolSequence({ sheet, seq }: { sheet: IsoSheet; seq: string }) {
  return (
    <section className="mt-3 px-3">
      <h3 className="text-sm font-bold text-slate-950">Thứ tự cấu kiện trong spool</h3>
      <ol className="mt-1 divide-y divide-slate-200 border-y border-slate-200 text-sm">
        {explainSequence(seq, sheet).map((s, i) => (
          <li key={i} className="flex gap-2 py-2">
            <span className="w-24 shrink-0 font-bold">{s.label}</span>
            <span>{s.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Bấm vào một dòng của bảng vật tư trên bản vẽ */
export function BomPanel({ row, users, onPick, onClose }: { row: BomRow; users: IsoSpot[]; onPick: (id: string) => void; onClose: () => void }) {
  return (
    <div className="flex h-full flex-col bg-white" data-testid="bom-panel">
      <div data-drag className="flex touch-none items-start gap-2 border-b border-slate-200 px-3 pb-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] leading-tight font-bold text-slate-950">
            {shortName(row)} {row.ns && `${row.ns}"`}
          </h2>
          {row.code && (
            <p className="mt-0.5 text-xs font-bold text-[#075985] tabular-nums">Code: {row.code}</p>
          )}
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-11 w-11 items-center justify-center text-slate-700">
          <X className="h-6 w-6" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-2.5 text-sm">
        <p className="text-xs leading-relaxed break-words text-slate-600">{row.desc}</p>
        <p className="mt-1 text-xs font-semibold text-slate-500">
          {row.qty ? `QTY cả ISO: ${row.qty}` : ''}
          {row.wt && row.wt !== '0.00' ? ` · ${row.wt} kg` : ''}
        </p>
        <h3 className="mt-3 text-sm font-bold text-slate-900">Dùng tại {users.length} vị trí trên hình</h3>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {users.map((u) => (
            <button key={u.id} type="button" onClick={() => onPick(u.id)} className="h-10 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-[#075985]">
              {u.tag ?? u.title}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
