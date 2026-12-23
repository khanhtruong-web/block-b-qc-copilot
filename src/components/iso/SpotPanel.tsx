'use client';

import { AlertTriangle, Box as Cube, Check, ChevronLeft, ChevronRight, FileText, GitCompareArrows, ScanLine, TriangleAlert, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { BandRow, BoltColourRow, OpenPage, SpecBlock, SupportCard, SupportFacts } from '@/components/iso/SpecBlock';
import { Fold } from '@/components/ui';
import PhotoStrip from '@/components/iso/PhotoStrip';
import { BoltColour, boltColour } from '@/data/colour-codes';
import { Finding } from '@/lib/cross-check';
import { PhotoInfo, SpotMark } from '@/lib/db';
import {
  FlangeFacts,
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

const ON: Record<Verdict, string> = {
  OK: 'border-emerald-700 bg-emerald-700 text-white',
  NG: 'border-red-700 bg-red-700 text-white',
  NA: 'border-slate-600 bg-slate-600 text-white',
};

/** Một dòng kiểm: chữ bên trái, hai nút to bên phải để bấm bằng ngón cái hoặc khi đeo găng */
function Row({ name, value, onChange, na, foot, children }: { name: string; value?: Verdict; onChange: (v: Verdict | null) => void; na?: boolean; foot?: ReactNode; children: ReactNode }) {
  const set = (v: Verdict) => {
    navigator.vibrate?.(v === 'NG' ? [18, 40, 18] : 12);
    onChange(value === v ? null : v);
  };
  return (
    <li className={`py-2.5 ${value === 'NG' ? 'bg-red-50' : ''}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 text-base leading-snug">{children}</div>
        <div className="flex shrink-0 gap-2">
          <button type="button" aria-pressed={value === 'OK'} aria-label={`Đạt: ${name}`} onClick={() => set('OK')} className={`flex h-12 w-12 items-center justify-center rounded-xl border-2 ${value === 'OK' ? ON.OK : 'border-slate-400 bg-white text-slate-700'}`}>
            <Check className="h-6 w-6" strokeWidth={3} />
          </button>
          <button type="button" aria-pressed={value === 'NG'} aria-label={`Không đạt: ${name}`} onClick={() => set('NG')} className={`flex h-12 w-12 items-center justify-center rounded-xl border-2 ${value === 'NG' ? ON.NG : 'border-slate-400 bg-white text-slate-700'}`}>
            <X className="h-6 w-6" strokeWidth={3} />
          </button>
        </div>
      </div>
      {(foot || na) && (
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1 text-xs text-slate-600">{foot}</div>
          {na && (
            <button type="button" aria-pressed={value === 'NA'} aria-label={`Không áp dụng: ${name}`} onClick={() => set('NA')} className="flex h-11 w-26 shrink-0 items-center justify-center">
              <span className={`flex h-8 w-full items-center justify-center rounded-lg border text-xs font-bold ${value === 'NA' ? ON.NA : 'border-slate-300 bg-white text-slate-700'}`}>Không áp dụng</span>
            </button>
          )}
        </div>
      )}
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
  canMap3d: boolean;
  onVerdict: (id: string, v: Verdict | null) => void;
  onNote: (text: string) => void;
  onPassRest: () => void;
  onStep: (d: 1 | -1) => void;
  onPick: (id: string) => void;
  onPunch: () => void;
  onOpenPage: OpenPage;
  onMap3d: () => void;
  photos: PhotoInfo[];
  /** kết quả ghi ở Rev cũ của ISO, chỉ để biết */
  stale?: SpotMark;
  hasPunch: boolean;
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
  const all = [...mats, ...checks];
  const total = all.length;
  const done = all.filter((c) => mark?.c[c.id]).length;
  const bad = all.some((c) => mark?.c[c.id] === 'NG');
  const heading =
    spot.kind === 'FLANGE'
      ? [facts?.sizeText, facts?.rating, facts?.facing, facts?.gre ? 'GRE' : facts?.cuni ? 'Cu-Ni' : 'kim loại'].filter(Boolean).join(' · ')
      : spot.kind === 'JOINT'
        ? `${spot.lines[0] ?? ''}${spot.spool ? ` · spool ${spot.spool.slice(-6)}` : ''}`
        : KIND_LABEL[spot.kind];
  const lender = spot.kind === 'FLANGE' && spot.mate ? sheet.spots.find((s) => s.id === spot.mate) : undefined;
  const specBad = specs.some((g) => g.list.some((v) => v.level === 'NG' || v.level === 'WARN'));
  const needPms = spot.kind === 'FLANGE' || spot.kind === 'VALVE';
  const spec = <SpecBlock groups={specs} hasPms={Boolean(ctx.std.pms)} needPms={needPms} onStd={p.onStd} />;
  const link = 'flex min-h-12 items-center gap-1.5 rounded-lg border border-slate-400 px-3 py-1 text-left text-sm font-bold text-slate-900';

  return (
    <div className="flex h-full flex-col bg-white" data-testid="spot-panel">
      <div data-drag className="flex touch-none items-center gap-2 border-b border-slate-200 pr-1 pb-1.5 pl-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2">
            <h2 className="text-lg leading-tight font-bold break-words text-slate-950">{spot.kind === 'JOINT' ? spot.title : (spot.tag ?? spot.title)}</h2>
            <span className={`rounded px-1.5 py-0.5 text-xs font-bold ${STATUS_CLASS[status]}`}>
              {STATUS_TEXT[status]}
              {status === 'PART' ? ` ${done}/${total}` : ''}
            </span>
          </div>
          <p className="truncate text-sm text-slate-700">{heading}</p>
        </div>
        <button type="button" onClick={p.onClose} aria-label="Đóng bảng kiểm" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-slate-700">
          <X className="h-6 w-6" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain pb-3" key={spot.id}>
        <div className="px-3">
          {p.nearby.length > 1 && (
            <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pt-2" aria-label="Vị trí sát bên">
              {p.nearby.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => p.onPick(s.id)}
                  className={`h-11 shrink-0 rounded-lg border px-3 text-sm font-bold ${s.id === spot.id ? 'border-orange-600 bg-orange-50 text-orange-900' : 'border-slate-300 text-slate-700'}`}
                >
                  {s.tag ? `${s.kind === 'JOINT' ? 'Mối ' : ''}${s.tag.replace(/^CPPT-/, '')}` : s.title}
                </button>
              ))}
            </div>
          )}

          {p.stale && (
            <p className="mt-2 rounded-lg bg-amber-100 p-2.5 text-sm font-bold text-amber-950" data-testid="stale">
              Đã kiểm ở Rev {p.stale.rev || '?'} ({p.stale.by || 'chưa ghi tên'}, {new Date(p.stale.at).toLocaleDateString('vi-VN')}). ISO nay là Rev {sheet.rev || '?'}, phải kiểm lại.
            </p>
          )}

          {p.findings.map((f) => (
            <details key={f.id} className={`mt-2 rounded-lg text-sm ${f.level === 'ERROR' ? 'bg-red-50 text-red-950' : 'bg-amber-50 text-amber-950'}`}>
              <summary className="flex min-h-11 cursor-pointer items-center gap-1.5 px-2.5 py-1.5 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1">{f.title}</span>
              </summary>
              <div className="px-2.5 pb-2.5">
                <p>{f.detail}</p>
                {f.otherPage && (
                  <button type="button" onClick={() => p.onOpenPage(f.otherPage!, spot.tag)} className="mt-1 h-11 font-bold underline">
                    Mở trang {f.otherPage} để so
                  </button>
                )}
              </div>
            </details>
          ))}

          <SupportFacts spot={spot} sheet={sheet} ctx={ctx} onStd={p.onStd} onPage={p.onOpenPage} />
          {facts && <FlangeStrip facts={facts} hue={boltHue} />}
          {specBad && spec}
          {band && <BandRow band={band} />}

          {mats.length > 0 && (
            <section className="mt-3">
              <h3 className="text-sm font-bold text-slate-950">Vật tư theo BOM, có khớp thực tế?</h3>
              {lender && mats.some((m) => m.row.cat === 'BOLTS') && <p className="mt-0.5 text-sm text-slate-700">Bulong xuyên van, ghi ở {lender.tag ?? lender.title} phía đối diện.</p>}
              <ul className="mt-1 divide-y divide-slate-200 border-y border-slate-200">
                {mats.map((m) => (
                  <MaterialItem key={m.id} m={m} value={mark?.c[m.id]} onChange={(v) => p.onVerdict(m.id, v)} />
                ))}
              </ul>
              {facts?.std && facts.boltsHere !== null && facts.std.numBolts !== facts.boltsHere && (
                <p className="mt-1 text-sm font-bold text-red-800">
                  Mặt bích {facts.sizeText} {facts.rating || '150#'} chuẩn {facts.std.numBolts} bulong {facts.std.boltSize}, BOM chia ra {+facts.boltsHere.toFixed(1)}.
                </p>
              )}
            </section>
          )}

          {spot.kind === 'SPOOL' && spot.lines[0] && <SpoolSequence sheet={sheet} seq={spot.lines[0]} />}

          <section className="mt-3">
            <h3 className="text-sm font-bold text-slate-950">{phase === 'P02' ? 'Kiểm theo P02-A' : 'Kiểm theo P05-A'}</h3>
            <ul className="mt-1 divide-y divide-slate-200 border-y border-slate-200">
              {checks.map((c) => (
                <CheckItem key={c.id} c={c} value={mark?.c[c.id]} onChange={(v) => p.onVerdict(c.id, v)} />
              ))}
            </ul>
          </section>

          <PhotoStrip photos={p.photos} onPhoto={p.onPhoto} onDelete={p.onDeletePhoto} />
          <label className="mt-2 block text-sm font-bold text-slate-950" htmlFor="spot-note">
            Ghi chú tại chỗ
          </label>
          <textarea
            id="spot-note"
            key={`${sheet.isoDrawing}-${phase}-${spot.id}`}
            defaultValue={mark?.note ?? ''}
            onBlur={(e) => e.target.value !== (mark?.note ?? '') && p.onNote(e.target.value)}
            rows={2}
            className="mt-1 mb-3 w-full rounded-lg border border-slate-400 p-2 text-base"
          />
        </div>

        <div className="border-t border-slate-300">
          {spot.kind === 'SUPPORT' && (
            <Fold title="Kích thước và bản vẽ support">
              <SupportCard spot={spot} sheet={sheet} ctx={ctx} onStd={p.onStd} onPage={p.onOpenPage} />
            </Fold>
          )}
          {!specBad && (specs.length > 0 || (needPms && !ctx.std.pms)) && <div className="border-b border-slate-300 px-3 pb-3">{spec}</div>}
          {boltHue && (
            <Fold title="Màu và mác bulong">
              <BoltColourRow colour={boltHue} />
            </Fold>
          )}
          <Fold title="Hồ sơ và công cụ">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={p.onPunch} className={`${link} border-red-700 text-red-800`}>
                <TriangleAlert className="h-4 w-4 shrink-0" /> Lập punch
              </button>
              <button type="button" onClick={p.onScan} className={link}>
                <ScanLine className="h-4 w-4 shrink-0" /> So tag, màu bulong
              </button>
              <button type="button" onClick={p.onLookup} className={link}>
                <GitCompareArrows className="h-4 w-4 shrink-0" /> Đối chiếu hồ sơ
              </button>
              {p.supportPage && (
                <button type="button" onClick={() => p.onOpenPage(p.supportPage!, spot.tag)} className={link}>
                  <FileText className="h-4 w-4 shrink-0" /> Bản vẽ support
                </button>
              )}
              {facts?.record && (
                <button type="button" onClick={() => p.onOpenPage(facts.record!.sourcePage, facts.record!.uniqueTag)} className={link}>
                  <FileText className="h-4 w-4 shrink-0" /> Bảng P-05A
                </button>
              )}
              {p.canMap3d && (
                <button type="button" onClick={p.onMap3d} className={link}>
                  <Cube className="h-4 w-4 shrink-0" /> Map 3D
                </button>
              )}
            </div>
            {mark && (
              <p className="mt-2 text-sm text-slate-700">
                {mark.bulk ? 'Xác nhận theo nhóm' : 'Kiểm từng mục'} · {mark.by || 'chưa ghi tên'} · {new Date(mark.at).toLocaleString('vi-VN')}
              </p>
            )}
          </Fold>
        </div>
      </div>

      <div className="flex items-center gap-2 border-t border-slate-300 bg-slate-50 px-3 py-2 pb-[max(8px,env(safe-area-inset-bottom))]">
        <button type="button" onClick={() => p.onStep(-1)} aria-label="Vị trí trước" className="flex h-13 w-13 shrink-0 items-center justify-center rounded-xl border border-slate-400 bg-white">
          <ChevronLeft className="h-6 w-6" />
        </button>
        {bad && !p.hasPunch ? (
          <button type="button" onClick={p.onPunch} className="h-13 flex-1 rounded-xl bg-red-700 px-2 text-base font-bold text-white">
            Lập punch cho lỗi này
          </button>
        ) : (
          <button type="button" onClick={p.onPassRest} className="h-13 flex-1 rounded-xl bg-emerald-700 px-2 text-base leading-tight font-bold text-white">
            {done === total ? `Tiếp theo (${p.index + 1}/${p.count})` : done ? `Đạt ${total - done} mục còn lại, sang tiếp` : 'Đạt hết, sang tiếp'}
          </button>
        )}
        <button type="button" onClick={() => p.onStep(1)} aria-label="Vị trí sau" className="flex h-13 w-13 shrink-0 items-center justify-center rounded-xl border border-slate-400 bg-white">
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}

/** Số phải nhớ khi đứng trước mối bích: lực siết, bulong, màu */
function FlangeStrip({ facts: f, hue }: { facts: FlangeFacts; hue?: BoltColour }) {
  const t = f.torque;
  return (
    <div className="mt-2 rounded-lg border-2 border-slate-800 p-2.5" data-testid="flange-strip">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="text-xl leading-tight font-bold tabular-nums">
          {t.nm !== undefined ? `${t.nm} Nm` : 'Lực siết theo hãng'}
          {t.max && <span className="ml-1.5 text-sm text-red-800">tối đa {t.max}</span>}
        </p>
        {f.bolt && (
          <p className="flex items-center gap-1.5 text-sm font-bold">
            {hue && <span role="img" aria-label={`Bulong màu ${hue.vi}`} className="inline-block h-5 w-7 rounded border border-slate-600" style={{ backgroundColor: hue.hex }} />}
            {f.boltsHere ? `${+f.boltsHere.toFixed(1)} × ` : ''}
            {f.bolt.ns}&quot; {hue ? hue.vi.toLowerCase() : ''}
          </p>
        )}
      </div>
      <p className="mt-0.5 text-sm text-slate-800">
        {t.initial && t.step ? `Bắt đầu ${t.initial} Nm, mỗi bước thêm ${t.step} Nm. ` : ''}
        {t.tension ? `Tensioner ${t.tension.tool}: P1 ${t.tension.p1}, P2 ${t.tension.p2} bar. ` : ''}
        {t.nm === undefined || (!t.initial && !t.tension) ? t.note : ''}
      </p>
      <p className="text-xs text-slate-600">{t.ref}</p>
    </div>
  );
}

function MaterialItem({ m, value, onChange }: { m: MaterialLine; value?: Verdict; onChange: (v: Verdict | null) => void }) {
  return (
    <Row name={`${m.letter} ${m.name}`} value={value} onChange={onChange}>
      <p className="font-bold text-slate-950">
        <span className="mr-1.5 inline-block rounded border-2 border-slate-800 px-1.5 text-sm tabular-nums">{m.letter}</span>
        {m.name} {m.row.ns && `${m.row.ns}"`} {m.here !== '1 cái' && <span className="font-normal whitespace-nowrap">× {m.here}</span>}
      </p>
      <details className="text-sm text-slate-800">
        <summary className="cursor-pointer py-1">{m.look.join(' · ') || 'Mô tả gốc'}</summary>
        <p className="text-xs break-words text-slate-700">
          {m.row.desc}. {m.row.code || 'Không có item code'}, QTY cả ISO {m.row.qty}.
        </p>
      </details>
    </Row>
  );
}

function CheckItem({ c, value, onChange }: { c: SpotCheck; value?: Verdict; onChange: (v: Verdict | null) => void }) {
  return (
    <Row
      name={c.text}
      value={value}
      onChange={onChange}
      na
      foot={
        <>
          <span className={`font-bold ${c.critical ? 'text-red-800' : ''}`}>Mục {c.clause}</span>
          {c.ref ? ` · ${c.ref}` : ''}
        </>
      }
    >
      <p className="text-slate-950">{c.text}</p>
      {c.expect && <p className="text-sm font-bold text-sky-900">{c.expect}</p>}
    </Row>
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
      <div data-drag className="flex touch-none items-start gap-2 border-b border-slate-200 px-3 pb-2">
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
