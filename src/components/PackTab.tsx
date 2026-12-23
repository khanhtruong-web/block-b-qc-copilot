'use client';

import { AlertTriangle, FileUp, PackageOpen, Share2, Trash2 } from 'lucide-react';
import { useRef } from 'react';
import AiPanel from '@/components/AiPanel';
import { Bar, Fold } from '@/components/ui';
import { Finding } from '@/lib/cross-check';
import type { StdLibrary } from '@/lib/db';
import { isoKey } from '@/lib/iso-checks';
import type { StdDoc } from '@/lib/lookup';
import { AppSettings, Map3DTarget, TestPackData } from '@/types/qc';

export interface PrepState {
  packId: string;
  done: number;
  total: number;
  error?: string;
}

interface Props {
  packs: TestPackData[];
  active: TestPackData | null;
  sheetCount: number;
  pdfIds: string[];
  prep: PrepState | null;
  busy: { pct: number; text: string } | null;
  message: string;
  findings: Finding[];
  std: StdLibrary;
  onStd: (doc: StdDoc, page: number) => void;
  onDeleteStd: (id: StdDoc) => void;
  settings: AppSettings;
  onSettings: (s: AppSettings) => void;
  onPdf: (files: File[]) => void;
  onPackFile: (file: File) => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onFreePdf: (id: string) => void;
  onShare: () => void;
  onFinding: (f: Finding) => void;
  onPage: (page: number, query?: string) => void;
  onIsoTab: () => void;
  onMap3d: (t: Map3DTarget) => void;
  onPack: (p: TestPackData) => void;
}

export default function PackTab(p: Props) {
  const pdf = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const a = p.active;
  const prep = p.prep && a && p.prep.packId === a.id ? p.prep : null;
  const ready = Boolean(prep && prep.total > 0 && prep.done >= prep.total);
  const errors = p.findings.filter((f) => f.level === 'ERROR');
  const confirms = p.findings.filter((f) => f.level === 'CONFIRM');

  return (
    <div>
      <input ref={pdf} type="file" accept="application/pdf" multiple hidden data-testid="pdf-input" onChange={(e) => { p.onPdf(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      <input ref={file} type="file" accept=".qcpack,.json,application/octet-stream,application/json" hidden data-testid="pack-input" onChange={(e) => { const f = e.target.files?.[0]; if (f) p.onPackFile(f); e.target.value = ''; }} />

      {!p.packs.length && !p.busy && (
        <div className="bg-white px-4 pt-8 pb-4">
          <h1 className="text-2xl leading-tight font-bold text-balance">Nạp gói Test Pack để bắt đầu line check</h1>
          <p className="mt-2 text-base text-slate-700">App đọc PDF ngay trên máy này: BOM, mối bích, van, support, mối nối của từng ISO. File không gửi đi đâu.</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 bg-white px-3 py-3">
        <button type="button" disabled={Boolean(p.busy)} onClick={() => pdf.current?.click()} className="flex min-h-14 flex-col items-center justify-center rounded-lg bg-sky-900 px-2 py-2 text-sm font-bold text-white disabled:opacity-50">
          <FileUp className="mb-1 h-5 w-5" /> Nạp Test Pack PDF
        </button>
        <button type="button" disabled={Boolean(p.busy)} onClick={() => file.current?.click()} className="flex min-h-14 flex-col items-center justify-center rounded-lg border-2 border-sky-900 px-2 py-2 text-sm font-bold text-sky-900 disabled:opacity-50">
          <PackageOpen className="mb-1 h-5 w-5" /> Nạp gói .qcpack
        </button>
      </div>

      {p.busy && (
        <div className="bg-white px-3 pb-3" role="status">
          <Bar done={p.busy.pct} ng={0} total={100} label={`${p.busy.pct}%`} />
          <p className="mt-1 truncate text-sm text-slate-700">{p.busy.text}</p>
        </div>
      )}
      {p.message && <p className="bg-amber-50 px-3 py-2.5 text-sm font-bold text-amber-950 whitespace-pre-line" role="alert">{p.message}</p>}

      {p.packs.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-200 border-y border-slate-300 bg-white">
          {p.packs.map((k) => (
            <li key={k.id} className={`flex items-center ${k.id === a?.id ? 'bg-sky-50' : ''}`}>
              <button type="button" onClick={() => p.onSelect(k.id)} aria-current={k.id === a?.id} className="min-h-14 min-w-0 flex-1 px-3 py-2 text-left">
                <span className="block truncate text-base font-bold">{k.cover.testPackNo}</span>
                <span className="block text-sm text-slate-700">
                  Spec {k.cover.pipeSpecs.join(', ') || '?'} · {k.isos.length} ISO · {k.flanges.length} mối bích
                </span>
              </button>
              <button type="button" onClick={() => p.onDelete(k.id)} aria-label={`Xoá gói ${k.cover.testPackNo}`} className="flex h-14 w-14 shrink-0 items-center justify-center text-slate-600">
                <Trash2 className="h-5 w-5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <section className="mt-2 border-y border-slate-300 bg-white" data-testid="std-docs">
        <div className="px-3 pt-3">
          <h2 className="text-base font-bold">Tài liệu chuẩn</h2>
          {(!p.std.sup || !p.std.pms) && <p className="text-sm text-slate-700">Nạp một lần bằng nút “Nạp Test Pack PDF”. Người khác nhận gói .qcpack là có sẵn, không phải nạp lại.</p>}
        </div>
        <ul className="divide-y divide-slate-200">
          {(
            [
              ['SUP', 'Pipe Support Standard (STD 00003-00)', p.std.sup ? `Rev ${p.std.sup.rev || '?'} · ${Object.keys(p.std.sup.index).length} loại support` : '', 'Để biết loại support, hàn hay không hàn, kích thước'],
              ['PMS', 'Piping Material Specification (SPC 00002-00)', p.std.pms ? `Rev ${p.std.pms.rev || '?'} · ${Object.keys(p.std.pms.classes).length} piping class` : '', 'Để kiểm loại van, gasket, bulong theo class'],
            ] as const
          ).map(([id, name, have, why]) => (
            <li key={id} className="flex items-center">
              <button type="button" disabled={!have} onClick={() => p.onStd(id, 1)} className="min-h-14 min-w-0 flex-1 px-3 py-2 text-left text-sm">
                <span className={`block font-bold ${have ? 'text-sky-900' : ''}`}>{name}</span>
                <span className={`block ${have ? 'text-slate-700' : 'text-amber-900'}`}>{have || `Chưa nạp. ${why}`}</span>
              </button>
              {have && (
                <button type="button" onClick={() => p.onDeleteStd(id)} aria-label={`Xoá ${name}`} className="flex h-14 w-14 shrink-0 items-center justify-center text-slate-600">
                  <Trash2 className="h-5 w-5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {a && (
        <>
          <section className="mt-2 bg-white px-3 py-3">
            <h2 className="text-lg font-bold">{a.cover.subSystemDesc}</h2>
            <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
              {(
                [
                  ['Sub-system', a.cover.subSystem],
                  ['Môi chất thử', a.cover.testMedium],
                  ['Áp suất thử', a.cover.testPressureBarg ? `${a.cover.testPressureBarg} barg` : 'Chưa đọc được'],
                  ['Spool / support', `${a.spools.length} / ${a.supports.length}`],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-slate-600">{k}</dt>
                  <dd className="font-bold tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            {prep && (
              <div className="mt-3" data-testid="prep" data-ready={ready}>
                <Bar done={prep.done} ng={0} total={prep.total} label={`Đã dựng ${prep.done} trên ${prep.total} trang`} />
                <p className="mt-1 text-sm text-slate-700">
                  {prep.error
                    ? prep.error
                    : ready
                      ? 'Bản vẽ đã sẵn sàng dùng khi mất mạng.'
                      : p.pdfIds.includes(a.id)
                        ? `Đang dựng sẵn bản vẽ ${prep.done}/${prep.total}. Vẫn dùng được, hãy giữ app mở.`
                        : `Mới có ${prep.done}/${prep.total} trang bản vẽ. Nạp file PDF gốc để dựng phần còn lại.`}
                </p>
              </div>
            )}
            {!p.settings.inspectorName && (
              <label className="mt-3 block text-sm font-bold">
                Họ tên người kiểm (ghi vào từng vị trí)
                <input onBlur={(e) => e.target.value.trim() && p.onSettings({ ...p.settings, inspectorName: e.target.value.trim() })} autoComplete="name" className="mt-1 h-12 w-full rounded-lg border border-slate-400 px-3 text-base font-normal" />
              </label>
            )}
            <button type="button" disabled={!p.sheetCount} onClick={p.onIsoTab} className="mt-3 h-14 w-full rounded-lg bg-sky-900 text-base font-bold text-white disabled:opacity-40">
              Đi tuyến {p.sheetCount || a.isos.length} ISO
            </button>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={p.onShare} className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-400 px-2 text-sm font-bold whitespace-nowrap">
                <Share2 className="h-4 w-4" /> Chia sẻ cho đội
              </button>
              {ready && p.pdfIds.includes(a.id) && (
                <button type="button" onClick={() => p.onFreePdf(a.id)} className="h-12 flex-1 rounded-lg border border-slate-400 px-2 text-sm font-bold whitespace-nowrap">
                  Xoá PDF, giữ ảnh
                </button>
              )}
            </div>
          </section>

          <div className="mt-2 border-t border-slate-300">
            <Fold title="Sai khác hồ sơ cần hỏi nhà thầu" count={p.findings.length} open={errors.length > 0}>
              {!p.findings.length && <p className="text-sm text-slate-700">Không thấy sai khác giữa ISO, P-05A, BOM, P&amp;ID, P01-A và bản vẽ support.</p>}
              {errors.length > 0 && <FindingList title="Hai tài liệu ghi khác nhau" list={errors} onOpen={p.onFinding} />}
              {confirms.length > 0 && <FindingList title="Cần xác nhận" list={confirms} onOpen={p.onFinding} />}
            </Fold>
            <Fold title="Điểm dễ sót của gói này" count={a.traps.length}>
              <ul className="space-y-3 text-sm">
                {a.traps.map((t) => (
                  <li key={t.id}>
                    <p className={`font-bold ${t.severity === 'CRITICAL' ? 'text-red-800' : 'text-slate-950'}`}>{t.title}</p>
                    <p>{t.actionRequired}</p>
                    <p className="flex flex-wrap gap-x-3">
                      {t.sourcePages.slice(0, 6).map((n) => (
                        <button key={n} type="button" onClick={() => p.onPage(n)} className="min-h-10 font-bold text-sky-900 underline">
                          Tr.{n}
                        </button>
                      ))}
                    </p>
                  </li>
                ))}
              </ul>
            </Fold>
            <Fold title="P&ID" count={a.pids.length}>
              <ul className="divide-y divide-slate-200 text-sm">
                {a.pids.map((d) => (
                  <li key={d.sourcePage}>
                    <button type="button" onClick={() => p.onPage(d.sourcePage)} className="min-h-12 w-full py-2 text-left">
                      <span className="block font-bold text-sky-900">{d.pidNo}</span>
                      <span className="block text-slate-700">
                        {d.lockingValves.length} van có trạng thái{d.mocRefs.length ? ` · ${d.mocRefs.join(', ')}` : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Fold>
            <Fold title="Line list" count={a.lineList.length}>
              <ul className="divide-y divide-slate-200 text-sm">
                {a.lineList.map((l) => (
                  <li key={l.lineNo} className="flex min-h-12 items-center justify-between gap-2">
                    <span>
                      <span className="font-bold">{l.lineNo}</span> {l.pipeSpec}
                      {l.stressCritical && <span className="ml-1 font-bold text-amber-800">Stress critical</span>}
                    </span>
                    <button type="button" onClick={() => p.onMap3d({ kind: 'line', code: l.lineNo, lineNo: l.lineNo })} className="h-11 shrink-0 px-2 font-bold text-sky-900 underline">
                      3D
                    </button>
                  </li>
                ))}
              </ul>
            </Fold>
            <Fold title="Spool theo P01-A" count={a.spools.length}>
              <ul className="divide-y divide-slate-200 text-sm">
                {a.spools.map((s) => (
                  <li key={s.spoolNo} className="py-2 [contain-intrinsic-size:auto_56px] [content-visibility:auto]">
                    <span className="font-bold">{s.spoolNo}</span>
                    <span className="block text-slate-700">
                      {isoKey(s.isoDrawing)} Rev {s.isoRev}
                      {s.isFowOnly && <strong className="text-red-800"> · FOW only</strong>}
                    </span>
                  </li>
                ))}
              </ul>
            </Fold>
            <AiPanel pack={a} settings={p.settings} onPack={p.onPack} onOpenPage={p.onPage} />
          </div>
        </>
      )}
    </div>
  );
}

function FindingList({ title, list, onOpen }: { title: string; list: Finding[]; onOpen: (f: Finding) => void }) {
  return (
    <div className="mb-3">
      <h3 className="text-sm font-bold text-slate-700">{title}</h3>
      <ul className="divide-y divide-slate-200">
        {list.map((f) => (
          <li key={f.id}>
            <button type="button" onClick={() => onOpen(f)} className="flex w-full gap-2 py-2.5 text-left text-sm active:bg-slate-100">
              <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${f.level === 'ERROR' ? 'text-red-700' : 'text-amber-700'}`} />
              <span className="min-w-0">
                <span className="block font-bold break-words text-slate-950">{f.title}</span>
                <span className="block break-words text-slate-700">{f.detail}</span>
                <span className="block text-xs text-slate-600">{f.clause}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
