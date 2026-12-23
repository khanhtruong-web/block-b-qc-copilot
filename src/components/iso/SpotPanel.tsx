'use client';

import { AlertTriangle, Box as Cube, Camera, Check, ChevronLeft, ChevronRight, FileText, GitCompareArrows, ScanLine, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { BandRow, BoltColourRow, SpecBlock, SupportCard } from '@/components/iso/SpecBlock';
import PhotoStrip from '@/components/iso/PhotoStrip';
import { boltColour } from '@/data/colour-codes';
import { Finding } from '@/lib/cross-check';
import { SpotMark, SpotPhoto } from '@/lib/db';
import {
  KIND_LABEL,
  MaterialLine,
  PackContext,
  Phase,
  SpotCheck,
  Verdict,
  bandOfLine,
  checksFor,
  explainSequence,
  flangeFacts,
  materialLines,
  shortName,
} from '@/lib/iso-checks';
import { BomRow, IsoSheet, IsoSpot } from '@/lib/iso-parser';
import type { StdDoc } from '@/lib/lookup';
import { SpotStatus } from '@/lib/progress';
import { specGroups } from '@/lib/spec-check';

export const STATUS_TEXT: Record<SpotStatus, string> = { NONE: 'Chưa kiểm', PART: 'Kiểm dở', DONE: 'Đạt', NG: 'Có lỗi' };
export const STATUS_CLASS: Record<SpotStatus, string> = {
  NONE: 'bg-slate-200 text-slate-800',
  PART: 'bg-amber-100 text-amber-900',
  DONE: 'bg-emerald-100 text-emerald-900',
  NG: 'bg-red-100 text-red-900',
};

function Choice({ value, onChange, name, na }: { value?: Verdict; onChange: (v: Verdict | null) => void; name: string; na?: boolean }) {
  const btn = (v: Verdict, on: string, label: string, icon: ReactNode) => (
    <button
      type="button"
      aria-pressed={value === v}
      aria-label={`${label}: ${name}`}
      onClick={() => onChange(value === v ? null : v)}
      className={`flex h-11 w-11 items-center justify-center rounded-lg border-2 text-xs font-bold ${value === v ? on : 'border-slate-300 bg-white text-slate-600'}`}
    >
      {icon}
    </button>
  );
  return (
    <div className="flex shrink-0 gap-1.5">
      {btn('OK', 'border-emerald-700 bg-emerald-700 text-white', 'Đạt', <Check className="h-5 w-5" strokeWidth={3} />)}
      {btn('NG', 'border-red-700 bg-red-700 text-white', 'Không đạt', <X className="h-5 w-5" strokeWidth={3} />)}
      {na && btn('NA', 'border-slate-600 bg-slate-600 text-white', 'Không áp dụng', 'N/A')}
    </div>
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
  canMap3d: boolean;
  onVerdict: (id: string, v: Verdict | null) => void;
  onNote: (text: string) => void;
  onPassRest: () => void;
  onStep: (d: 1 | -1) => void;
  onPick: (id: string) => void;
  onPunch: () => void;
  onOpenPage: (page: number, query?: string) => void;
  onMap3d: () => void;
  photos: SpotPhoto[];
  onPhoto: (f: File) => void;
  onDeletePhoto: (id: string) => void;
  onScan: () => void;
  onLookup: () => void;
  onStd: (doc: StdDoc, page: number) => void;
  onClose: () => void;
}

export default function SpotPanel(p: PanelProps) {
  const { sheet, spot, phase, ctx, mark, status } = p;
  const mats = materialLines(spot, sheet, ctx);
  const checks = checksFor(spot, sheet, phase, ctx);
  const facts = spot.kind === 'FLANGE' ? flangeFacts(spot, sheet, ctx) : null;
  const boltHue = facts?.bolt && boltColour(facts.bolt.desc);
  const specs = specGroups(spot, sheet, ctx);
  const band = phase === 'P05' && (spot.kind === 'PIPE' || spot.kind === 'SPOOL') ? bandOfLine(sheet.lineNo) : undefined;
  const total = mats.length + checks.length;
  const done = [...mats, ...checks].filter((c) => mark?.c[c.id]).length;
  const heading =
    spot.kind === 'FLANGE'
      ? [facts?.sizeText, facts?.rating, facts?.facing, facts?.gre ? 'GRE' : 'kim loại'].filter(Boolean).join(' · ')
      : spot.kind === 'JOINT'
        ? `${spot.lines[0] ?? ''}${spot.spool ? ` · spool ${spot.spool.slice(-6)}` : ''}`
        : KIND_LABEL[spot.kind];
  const lender = spot.kind === 'FLANGE' && spot.mate ? sheet.spots.find((s) => s.id === spot.mate) : undefined;

  return (
    <div className="flex h-full flex-col bg-white" data-testid="spot-panel">
      <div className="flex items-start gap-2 border-b border-slate-200 px-3 pt-2 pb-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2">
            <h2 className="text-lg leading-tight font-bold break-words text-slate-950">{spot.kind === "JOINT" ? spot.title : (spot.tag ?? spot.title)}</h2>
            <span className={`rounded px-1.5 py-0.5 text-xs font-bold ${STATUS_CLASS[status]}`}>{STATUS_TEXT[status]}</span>
          </div>
          <p className="text-sm text-slate-700">{heading}</p>
        </div>
        <button type="button" onClick={p.onClose} aria-label="Đóng bảng kiểm" className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-700">
          <X className="h-6 w-6" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
        {p.nearby.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto py-2" aria-label="Vị trí sát bên">
            {p.nearby.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => p.onPick(s.id)}
                className={`h-9 shrink-0 rounded-lg border px-2.5 text-xs font-bold ${s.id === spot.id ? 'border-orange-600 bg-orange-50 text-orange-900' : 'border-slate-300 text-slate-700'}`}
              >
                {s.tag ? `${s.kind === 'JOINT' ? 'Mối ' : ''}${s.tag.replace(/^CPPT-/, '')}` : s.title}
              </button>
            ))}
          </div>
        )}

        {p.findings.map((f) => (
          <div key={f.id} className={`mt-2 rounded-lg p-2.5 text-sm ${f.level === 'ERROR' ? 'bg-red-50 text-red-950' : 'bg-amber-50 text-amber-950'}`}>
            <p className="flex gap-1.5 font-bold">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {f.title}
            </p>
            <p className="mt-0.5">{f.detail}</p>
            {f.otherPage && (
              <button type="button" onClick={() => p.onOpenPage(f.otherPage!, spot.tag)} className="mt-1 h-9 font-bold underline">
                Mở trang {f.otherPage} để so
              </button>
            )}
          </div>
        ))}

        <SupportCard spot={spot} sheet={sheet} ctx={ctx} onStd={p.onStd} />
        <SpecBlock groups={specs} hasPms={Boolean(ctx.std.pms)} needPms={spot.kind === 'FLANGE' || spot.kind === 'VALVE'} onStd={p.onStd} />

        {mats.length > 0 && (
          <section className="mt-3">
            <h3 className="text-sm font-bold text-slate-950">Vật tư theo BOM – khớp thực tế?</h3>
            {lender && mats.some((m) => m.row.cat === 'BOLTS') && (
              <p className="mt-0.5 text-xs text-slate-600">Bulong xuyên van, ghi ở {lender.tag ?? lender.title} phía đối diện.</p>
            )}
            <ul className="mt-1 divide-y divide-slate-200 border-y border-slate-200">
              {mats.map((m) => (
                <MaterialItem key={m.id} m={m} value={mark?.c[m.id]} onChange={(v) => p.onVerdict(m.id, v)} />
              ))}
            </ul>
            {facts?.std && facts.boltsHere !== null && (
              <p className={`mt-1 text-xs ${facts.std.numBolts === facts.boltsHere ? 'text-slate-600' : 'font-bold text-red-800'}`}>
                Mặt bích {facts.sizeText} {facts.rating || '150#'} chuẩn {facts.std.numBolts} bulong {facts.std.boltSize}
                {facts.std.numBolts === facts.boltsHere ? ' – khớp BOM.' : ` – BOM chia ra ${facts.boltsHere}.`}
              </p>
            )}
            {boltHue && <BoltColourRow colour={boltHue} />}
          </section>
        )}
        {band && <BandRow band={band} />}

        {spot.kind === 'SPOOL' && spot.lines[0] && <SpoolSequence sheet={sheet} seq={spot.lines[0]} />}

        <section className="mt-3">
          <h3 className="text-sm font-bold text-slate-950">{phase === 'P02' ? 'Kiểm theo P02-A' : 'Kiểm theo P05-A'}</h3>
          <ul className="mt-1 divide-y divide-slate-200 border-y border-slate-200">
            {checks.map((c) => (
              <CheckItem key={c.id} c={c} value={mark?.c[c.id]} onChange={(v) => p.onVerdict(c.id, v)} />
            ))}
          </ul>
        </section>

        <label className="mt-3 block text-sm font-bold text-slate-950" htmlFor="spot-note">
          Ghi chú tại chỗ
        </label>
        <textarea
          id="spot-note"
          key={`${sheet.isoDrawing}-${phase}-${spot.id}`}
          defaultValue={mark?.note ?? ''}
          onBlur={(e) => e.target.value !== (mark?.note ?? '') && p.onNote(e.target.value)}
          rows={2}
          className="mt-1 w-full rounded-lg border border-slate-400 p-2 text-base"
        />

        <PhotoStrip photos={p.photos} onPhoto={p.onPhoto} onDelete={p.onDeletePhoto} />

        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={p.onPunch} className="flex h-11 items-center gap-1.5 rounded-lg border-2 border-red-700 px-3 text-sm font-bold text-red-800">
            <Camera className="h-4 w-4" /> Lập punch
          </button>
          <button type="button" onClick={p.onScan} className="flex h-11 items-center gap-1.5 rounded-lg border border-slate-400 px-3 text-sm font-bold text-slate-800">
            <ScanLine className="h-4 w-4" /> So tag, màu bulong
          </button>
          <button type="button" onClick={p.onLookup} className="flex h-11 items-center gap-1.5 rounded-lg border border-slate-400 px-3 text-sm font-bold text-slate-800">
            <GitCompareArrows className="h-4 w-4" /> Đối chiếu hồ sơ
          </button>
          {p.supportPage && (
            <button type="button" onClick={() => p.onOpenPage(p.supportPage!, spot.tag)} className="flex h-11 items-center gap-1.5 rounded-lg border border-slate-400 px-3 text-sm font-bold text-slate-800">
              <FileText className="h-4 w-4" /> Bản vẽ support
            </button>
          )}
          {facts?.record && (
            <button type="button" onClick={() => p.onOpenPage(facts.record!.sourcePage, facts.record!.uniqueTag)} className="flex h-11 items-center gap-1.5 rounded-lg border border-slate-400 px-3 text-sm font-bold text-slate-800">
              <FileText className="h-4 w-4" /> Bảng P-05A
            </button>
          )}
          {p.canMap3d && (
            <button type="button" onClick={p.onMap3d} className="flex h-11 items-center gap-1.5 rounded-lg border border-slate-400 px-3 text-sm font-bold text-slate-800">
              <Cube className="h-4 w-4" /> Map 3D
            </button>
          )}
        </div>
        {mark && (
          <p className="mt-2 text-xs text-slate-600">
            {mark.bulk ? 'Xác nhận theo nhóm' : 'Kiểm từng mục'} · {mark.by || 'chưa ghi tên'} · {new Date(mark.at).toLocaleString('vi-VN')}
          </p>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-slate-300 bg-slate-50 px-3 py-2">
        <button type="button" onClick={() => p.onStep(-1)} aria-label="Vị trí trước" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-slate-400 bg-white">
          <ChevronLeft className="h-6 w-6" />
        </button>
        <button type="button" onClick={p.onPassRest} className="h-12 flex-1 rounded-lg bg-emerald-700 px-2 text-sm font-bold text-white">
          {done === total ? `Tiếp theo (${p.index + 1}/${p.count})` : done ? `Đạt ${total - done} mục còn lại, sang tiếp` : 'Đạt hết, sang tiếp'}
        </button>
        <button type="button" onClick={() => p.onStep(1)} aria-label="Vị trí sau" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-slate-400 bg-white">
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}

function MaterialItem({ m, value, onChange }: { m: MaterialLine; value?: Verdict; onChange: (v: Verdict | null) => void }) {
  return (
    <li className="flex items-start gap-2 py-2.5">
      <span className="mt-0.5 w-10 shrink-0 rounded border-2 border-slate-800 text-center text-sm leading-6 font-bold tabular-nums">{m.letter}</span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-bold text-slate-950">
          {m.name} {m.row.ns && `${m.row.ns}"`} <span className="font-normal">× {m.here}</span>
        </p>
        {m.look.length > 0 && <p className="text-slate-800">{m.look.join(' · ')}</p>}
        <details className="text-xs text-slate-600">
          <summary className="cursor-pointer py-1">Mô tả gốc, item code</summary>
          <p className="break-words">{m.row.desc}</p>
          <p>
            {m.row.code || 'Không có item code'} · QTY cả ISO: {m.row.qty}
          </p>
        </details>
      </div>
      <Choice value={value} onChange={onChange} name={`${m.letter} ${m.name}`} />
    </li>
  );
}

function CheckItem({ c, value, onChange }: { c: SpotCheck; value?: Verdict; onChange: (v: Verdict | null) => void }) {
  return (
    <li className="flex items-start gap-2 py-2.5">
      <span className={`mt-0.5 w-10 shrink-0 text-sm font-bold tabular-nums ${c.critical ? 'text-red-800' : 'text-slate-600'}`}>{c.clause}</span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="text-slate-950">{c.text}</p>
        {c.expect && <p className="font-bold text-sky-900">{c.expect}</p>}
        {c.ref && <p className="text-xs text-slate-600">{c.ref}</p>}
      </div>
      <Choice value={value} onChange={onChange} name={c.text} na />
    </li>
  );
}

function SpoolSequence({ sheet, seq }: { sheet: IsoSheet; seq: string }) {
  return (
    <section className="mt-3">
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
      <div className="flex items-start gap-2 border-b border-slate-200 px-3 py-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-bold">
            PT {row.pt} – {shortName(row)} {row.ns && `${row.ns}"`}
          </h2>
          <p className="text-sm text-slate-700">
            {row.section === 'FABRICATION' ? 'Fabrication materials' : 'Erection materials'} · QTY {row.qty}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-11 w-11 items-center justify-center">
          <X className="h-6 w-6" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-2 text-sm">
        <p className="break-words">{row.desc}</p>
        <p className="mt-1 text-slate-600">
          {row.code || 'Không có item code'} · {row.wt} kg
        </p>
        <h3 className="mt-3 font-bold">Dùng tại {users.length} vị trí trên hình</h3>
        <div className="mt-1 flex flex-wrap gap-2">
          {users.map((u) => (
            <button key={u.id} type="button" onClick={() => onPick(u.id)} className="h-11 rounded-lg border border-slate-400 px-3 font-bold text-sky-900">
              {u.tag ?? u.title}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
