'use client';

import { AlertTriangle, FileUp, Route, Share2, Trash2 } from 'lucide-react';
import { useRef } from 'react';
import AiPanel from '@/components/AiPanel';
import { Bar, Fold, LazyList } from '@/components/ui';
import { Finding } from '@/lib/cross-check';
import type { StdLibrary } from '@/lib/db';
import { Phase, isoKey } from '@/lib/iso-checks';
import type { StdDoc } from '@/lib/lookup';
import type { packProgress } from '@/lib/progress';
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
  onFiles: (files: File[]) => void;
  phase: Phase;
  /** null khi đang tính */
  progress: ReturnType<typeof packProgress> | null;
  onContinue: () => void;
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
  const file = useRef<HTMLInputElement>(null);
  const a = p.active;
  const prep = p.prep && a && p.prep.packId === a.id ? p.prep : null;
  const ready = Boolean(prep && prep.total > 0 && prep.done >= prep.total);
  const errors = p.findings.filter((f) => f.level === 'ERROR');
  const confirms = p.findings.filter((f) => f.level === 'CONFIRM');
  const others = p.packs.filter((k) => k.id !== a?.id);
  const g = p.progress ?? { total: 0, done: 0, ng: 0, left: 0 };
  const left = g.total - g.done - g.ng;
  const name = p.phase === 'P02' ? 'P02-A' : 'P05-A';
  const second = 'flex min-h-13 items-center justify-center gap-2 rounded-xl border border-slate-400 bg-white px-2 text-base font-bold disabled:opacity-40';

  const pick = (
    <button type="button" disabled={Boolean(p.busy)} onClick={() => file.current?.click()} className={p.packs.length ? `${second} w-full` : 'flex min-h-16 w-full items-center justify-center gap-2 rounded-xl bg-sky-900 px-3 text-lg font-bold text-white disabled:opacity-50'}>
      <FileUp className="h-5 w-5" /> {p.packs.length ? 'Nạp thêm gói' : 'Nạp gói test pack'}
    </button>
  );

  return (
    <div>
      <input
        ref={file}
        type="file"
        accept="application/pdf,.pdf,.qcpack,.json,application/json,application/octet-stream"
        multiple
        hidden
        data-testid="file-input"
        onChange={(e) => {
          p.onFiles(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />

      {!p.packs.length && (
        <section className="bg-white px-4 pt-7 pb-5">
          <h1 className="text-2xl leading-tight font-bold text-balance">Kiểm line check và reinstatement ngay trên bản vẽ ISO</h1>
          <ol className="mt-4 space-y-3 text-base">
            {[
              'Nạp file PDF gói test pack, hoặc file .qcpack đồng nghiệp gửi.',
              'Mở một ISO, chạm vào mối bích, van, support hay mối nối.',
              'So với thực tế, bấm Đạt hoặc Không đạt cho từng dòng.',
              'Xuất báo cáo P02-A, P05-A, punch list và file Excel.',
            ].map((t, i) => (
              <li key={t} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white">{i + 1}</span>
                <span className="pt-0.5">{t}</span>
              </li>
            ))}
          </ol>
          {!p.busy && <div className="mt-5">{pick}</div>}
          <p className="mt-3 text-sm text-slate-700">Không cần tài khoản. PDF, ảnh chụp và kết quả chỉ nằm trên máy này, app không gửi đi đâu. Nạp xong dùng được cả khi mất mạng.</p>
        </section>
      )}

      {p.busy && (
        <div className="bg-white px-3 py-3" role="status">
          <Bar done={p.busy.pct} ng={0} total={100} label={`${p.busy.pct}%`} />
          <p className="mt-1 truncate text-sm text-slate-700">{p.busy.text}</p>
        </div>
      )}
      {p.message && (
        <p className="bg-amber-50 px-3 py-2.5 text-sm font-bold whitespace-pre-line text-amber-950" role="alert">
          {p.message}
        </p>
      )}

      {a && (
        <section className="bg-white px-3 pt-3 pb-4" data-testid="active-pack">
          <h1 className="text-xl leading-tight font-bold break-all">{a.cover.testPackNo}</h1>
          <p className="text-base text-slate-800">{a.cover.subSystemDesc}</p>
          <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
            {(
              [
                ['Môi chất thử', a.cover.testMedium || '?'],
                ['Áp suất thử', a.cover.testPressureBarg ? `${a.cover.testPressureBarg} barg` : 'Chưa đọc được'],
                ['Piping class', a.cover.pipeSpecs.join(', ') || '?'],
              ] as const
            ).map(([k, v]) => (
              <div key={k}>
                <dt className="text-slate-700">{k}</dt>
                <dd className="text-base font-bold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-3 rounded-xl bg-slate-100 p-3" data-testid="pack-progress">
            <p className="flex items-baseline justify-between gap-2">
              <span className="text-base font-bold">{name}</span>
              <span className="text-sm tabular-nums" data-ready={Boolean(p.progress)}>
                <b>{g.done}</b>/{p.progress ? g.total : '…'} vị trí đạt{g.ng ? <b className="text-red-800">, {g.ng} lỗi</b> : ''}
              </span>
            </p>
            <div className="mt-1.5">
              <Bar done={g.done} ng={g.ng} total={g.total} label={`${g.done} trên ${g.total} vị trí đạt, ${g.ng} lỗi`} />
            </div>
            <button type="button" disabled={!p.sheetCount} onClick={!p.progress || left ? p.onContinue : p.onIsoTab} className="mt-3 h-15 w-full rounded-xl bg-sky-900 text-lg font-bold text-white disabled:opacity-40">
              {!left && g.total ? 'Xem lại danh sách ISO' : g.done + g.ng || !p.progress ? 'Kiểm tiếp' : 'Bắt đầu kiểm'}
            </button>
            <p className="mt-1.5 min-h-5 text-center text-sm text-slate-700 tabular-nums">{left > 0 ? `Còn ${left} vị trí trên ${g.left} ISO` : ''}</p>
          </div>

          {!p.settings.inspectorName && (
            <label className="mt-3 block text-sm font-bold">
              Họ tên người kiểm (ghi vào từng vị trí)
              <input onBlur={(e) => e.target.value.trim() && p.onSettings({ ...p.settings, inspectorName: e.target.value.trim() })} autoComplete="name" className="mt-1 h-12 w-full rounded-lg border border-slate-400 px-3 text-base font-normal" />
            </label>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" disabled={!p.sheetCount} onClick={p.onIsoTab} className={second}>
              <Route className="h-5 w-5" /> {p.sheetCount || a.isos.length} ISO
            </button>
            <button type="button" onClick={p.onShare} className={second}>
              <Share2 className="h-5 w-5" /> Gửi cho đội
            </button>
          </div>

          {prep && (
            <div className="mt-3" data-testid="prep" data-ready={ready}>
              {!ready && <Bar done={prep.done} ng={0} total={prep.total} label={`Đã dựng ${prep.done} trên ${prep.total} trang`} />}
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
        </section>
      )}

      {a && (
        <div className="mt-2 border-t border-slate-300">
          <Fold title="Sai khác hồ sơ, cần hỏi nhà thầu" count={p.findings.length}>
            {!p.findings.length && <p className="text-base">Không thấy sai khác giữa ISO, P-05A, BOM, P&amp;ID, P01-A và bản vẽ support.</p>}
            {errors.length > 0 && <FindingList title="Hai tài liệu ghi khác nhau" list={errors} onOpen={p.onFinding} />}
            {confirms.length > 0 && <FindingList title="Cần xác nhận" list={confirms} onOpen={p.onFinding} />}
          </Fold>
          <Fold title="Điểm dễ sót của gói này" count={a.traps.length}>
            <ul className="space-y-3 text-base">
              {a.traps.map((t) => (
                <li key={t.id}>
                  <p className={`font-bold ${t.severity === 'CRITICAL' ? 'text-red-800' : 'text-slate-950'}`}>{t.title}</p>
                  <p>{t.actionRequired}</p>
                  <p className="flex flex-wrap gap-x-4">
                    {t.sourcePages.slice(0, 6).map((n) => (
                      <button key={n} type="button" onClick={() => p.onPage(n)} className="min-h-11 font-bold text-sky-900 underline">
                        Tr.{n}
                      </button>
                    ))}
                  </p>
                </li>
              ))}
            </ul>
          </Fold>
          <Fold title="P&ID" count={a.pids.length}>
            <LazyList
              className="divide-y divide-slate-200 text-sm"
              items={a.pids}
              render={(d) => (
                <li key={d.sourcePage}>
                  <button type="button" onClick={() => p.onPage(d.sourcePage)} className="min-h-13 w-full py-2 text-left">
                    <span className="block text-base font-bold break-all text-sky-900">{d.pidNo}</span>
                    <span className="block text-slate-700">
                      {d.lockingValves.length} van có trạng thái{d.mocRefs.length ? ` · ${d.mocRefs.join(', ')}` : ''}
                    </span>
                  </button>
                </li>
              )}
            />
          </Fold>
          <Fold title="Line list" count={a.lineList.length}>
            <LazyList
              className="divide-y divide-slate-200 text-sm"
              items={a.lineList}
              render={(l) => (
                <li key={l.lineNo} className="flex min-h-13 items-center justify-between gap-2">
                  <span>
                    <span className="text-base font-bold">{l.lineNo}</span> {l.pipeSpec}
                    {l.stressCritical && <span className="ml-1 font-bold text-amber-800">Stress critical</span>}
                  </span>
                  <button type="button" onClick={() => p.onMap3d({ kind: 'line', code: l.lineNo, lineNo: l.lineNo })} className="h-11 shrink-0 px-3 font-bold text-sky-900 underline">
                    3D
                  </button>
                </li>
              )}
            />
          </Fold>
          <Fold title="Spool theo P01-A" count={a.spools.length}>
            <LazyList
              className="divide-y divide-slate-200 text-sm"
              items={a.spools}
              render={(s) => (
                <li key={s.spoolNo} className="py-2">
                  <span className="font-bold break-all">{s.spoolNo}</span>
                  <span className="block text-slate-700">
                    {isoKey(s.isoDrawing)} Rev {s.isoRev}
                    {s.isFowOnly && <strong className="text-red-800"> · FOW only</strong>}
                  </span>
                </li>
              )}
            />
          </Fold>
          <AiPanel pack={a} settings={p.settings} onPack={p.onPack} onOpenPage={p.onPage} />
        </div>
      )}

      {p.packs.length > 0 && (
        <section className="mt-2 border-y border-slate-300 bg-white" data-testid="pack-list">
          <h2 className="px-3 pt-3 text-base font-bold">{others.length ? 'Gói khác trên máy' : 'Gói trên máy'}</h2>
          <LazyList
            className="divide-y divide-slate-200"
            items={others}
            render={(k) => (
              <li key={k.id} className="flex items-center">
                <button type="button" onClick={() => p.onSelect(k.id)} className="min-h-15 min-w-0 flex-1 px-3 py-2 text-left">
                  <span className="block truncate text-base font-bold text-sky-900">{k.cover.testPackNo}</span>
                  <span className="block truncate text-sm text-slate-700">
                    {k.cover.pipeSpecs.join(', ') || '?'} · {k.isos.length} ISO · {k.cover.subSystemDesc}
                  </span>
                </button>
                <button type="button" onClick={() => p.onDelete(k.id)} aria-label={`Xoá gói ${k.cover.testPackNo}`} className="flex h-15 w-14 shrink-0 items-center justify-center text-slate-600">
                  <Trash2 className="h-5 w-5" />
                </button>
              </li>
            )}
          />
          <div className="px-3 pt-2 pb-3">
            {pick}
            {a && (
              <div className="mt-1 flex justify-between">
                {ready && p.pdfIds.includes(a.id) ? (
                  <button type="button" onClick={() => p.onFreePdf(a.id)} className="min-h-12 text-sm font-bold text-slate-800 underline">
                    Xoá PDF, giữ ảnh bản vẽ
                  </button>
                ) : (
                  <span />
                )}
                <button type="button" onClick={() => p.onDelete(a.id)} className="min-h-12 text-sm font-bold text-red-800 underline">
                  Xoá gói đang mở
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="mt-2 border-y border-slate-300 bg-white" data-testid="std-docs">
        <div className="px-3 pt-3">
          <h2 className="text-base font-bold">Tài liệu chuẩn</h2>
          <p className="text-sm text-slate-700">Bảng lực siết 50010-00, yêu cầu van 00001-00 và loại support 00003-00 có sẵn trong app. File PDF dưới đây nạp bằng nút nạp gói, một lần cho mỗi máy; ai nhận .qcpack thì có sẵn.</p>
        </div>
        <ul className="divide-y divide-slate-200">
          {(
            [
              ['SUP', 'Pipe Support Standard (STD 00003-00)', p.std.sup ? `Rev ${p.std.sup.rev || '?'} · ${Object.keys(p.std.sup.index).length} loại support${p.std.sup.builtin ? ', có sẵn trong app. Nạp thêm PDF nếu muốn xem bản vẽ' : ''}` : '', 'Để biết loại support, hàn hay không hàn, kích thước'],
              ['PMS', 'Piping Material Specification (SPC 00002-00)', p.std.pms ? `Rev ${p.std.pms.rev || '?'} · ${Object.keys(p.std.pms.classes).length} piping class` : '', 'Để kiểm loại van, gasket, bulong theo class'],
            ] as const
          ).map(([id, title, have, why]) => {
            const file = Boolean(have) && !(id === 'SUP' && p.std.sup?.builtin);
            return (
            <li key={id} className="flex items-center">
              <button type="button" disabled={!file} onClick={() => p.onStd(id, 1)} className="min-h-15 min-w-0 flex-1 px-3 py-2 text-left text-sm">
                <span className={`block text-base font-bold ${file ? 'text-sky-900' : ''}`}>{title}</span>
                <span className={`block ${have ? 'text-slate-700' : 'text-amber-900'}`}>{have || `Chưa nạp. ${why}`}</span>
              </button>
              {file && (
                <button type="button" onClick={() => p.onDeleteStd(id)} aria-label={`Xoá ${title}`} className="flex h-15 w-14 shrink-0 items-center justify-center text-slate-600">
                  <Trash2 className="h-5 w-5" />
                </button>
              )}
            </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function FindingList({ title, list, onOpen }: { title: string; list: Finding[]; onOpen: (f: Finding) => void }) {
  return (
    <div className="mb-3">
      <h3 className="text-sm font-bold text-slate-700">{title}</h3>
      <LazyList
        className="divide-y divide-slate-200"
        items={list}
        render={(f) => (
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
        )}
      />
    </div>
  );
}
