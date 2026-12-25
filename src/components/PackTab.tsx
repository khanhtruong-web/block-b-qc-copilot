'use client';

import { AlertTriangle, Box, Cloud, CloudDownload, CloudUpload, FileUp, Play, RefreshCw, Route, Search, Share2, Trash2, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import AiPanel from '@/components/AiPanel';
import DriveLinkedLibrary from '@/components/DriveLinkedLibrary';
import PackDashboard from '@/components/PackDashboard';
import StorageManager from '@/components/StorageManager';
import { Bar, CARD, Fold, LazyList } from '@/components/ui';
import { Finding } from '@/lib/cross-check';
import type { IsoMarks } from '@/lib/db';
import type { DriveLinkedPdf, DrivePackEntry, LinkedDriveFolder } from '@/lib/drive-sync';
import { PackContext, Phase } from '@/lib/iso-checks';
import { runTrapEngine } from '@/lib/rules-engine';
import type { IsoSheet } from '@/lib/iso-parser';
import { oldSheet } from '@/lib/prepare';
import type { packProgress } from '@/lib/progress';
import { AppSettings, CheckItemState, Map3DTarget, PunchItem, TestPackData } from '@/types/qc';

export interface PrepState {
  packId: string;
  done: number;
  total: number;
  error?: string;
  /** số ISO đang chờ đọc lại theo cách đọc của bản app mới */
  left?: number;
}

interface Props {
  packs: TestPackData[];
  active: TestPackData | null;
  sheets: IsoSheet[];
  ctx: PackContext;
  marks: Record<string, IsoMarks>;
  checks: Record<string, CheckItemState>;
  punches: PunchItem[];
  sheetCount: number;
  pdfIds: string[];
  prep: PrepState | null;
  busy: { pct: number; text: string } | null;
  message: string;
  findings: Finding[];
  /** trang P&ID → số chỗ khác ISO; chưa so xong thì không có */
  pidBad: Map<number, number>;
  settings: AppSettings;
  onSettings: (s: AppSettings) => void;
  onFiles: (files: File[]) => void;
  phase: Phase;
  /** null khi đang tính */
  progress: ReturnType<typeof packProgress> | null;
  onContinue: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onClearAllStorage: (reason?: string) => void;
  onFreePdf: (id: string) => void;
  onArchivePack: (id: string) => void;
  onShare: () => void;
  onInstall: () => void;
  installed: boolean;
  storageVersion: number;
  quotaWarning?: boolean;
  lastBackupAt?: string;
  lastDriveSyncAt?: string;
  driveAuthenticated?: boolean;
  driveReady?: boolean;
  drivePacks?: Record<string, DrivePackEntry>;
  driveBusyText?: string;
  linkedFolders?: LinkedDriveFolder[];
  linkedPdfs?: DriveLinkedPdf[];
  linkedScanText?: string;
  linkedScanError?: string;
  online?: boolean;
  onDriveReconnect?: () => void;
  onDownloadDrivePack?: (entry: DrivePackEntry) => void;
  onUploadActiveToDrive?: () => void;
  onRefreshDrive?: () => void;
  onScanLinkedFolders?: () => void;
  onAddLinkedFolder?: (urlOrId: string) => Promise<void>;
  onRemoveLinkedFolder?: (folderId: string) => Promise<void>;
  onImportLinkedPdf?: (pdf: DriveLinkedPdf) => void;
  onFinding: (f: Finding) => void;
  onPage: (page: number, query?: string) => void;
  onPhase: (phase: Phase) => void;
  onIsoTab: () => void;
  onCheckTab: () => void;
  onReportTab: () => void;
  onMap3d: (t: Map3DTarget) => void;
  onPack: (p: TestPackData) => void;
}

export default function PackTab(p: Props) {
  const file = useRef<HTMLInputElement>(null);
  const [packQuery, setPackQuery] = useState('');
  const a = p.active;
  const prep = p.prep && a && p.prep.packId === a.id ? p.prep : null;
  const ready = Boolean(prep && prep.total > 0 && prep.done >= prep.total);
  // Bản này đọc lại ISO để đặt đúng điểm bấm và cờ đỏ. Máy đã xoá PDF thì không đọc lại được, phải nói cho người dùng biết
  const unread = ready && !prep?.left ? p.sheets.filter(oldSheet).length : 0;
  const pid = p.findings.filter((f) => f.group === 'P&ID');
  const errors = p.findings.filter((f) => f.level === 'ERROR' && f.group !== 'P&ID');
  const confirms = p.findings.filter((f) => f.level === 'CONFIRM');
  const others = p.packs.filter((k) => k.id !== a?.id);
  const localIds = useMemo(() => new Set(p.packs.map((k) => k.id)), [p.packs]);
  const cloudOnlyPacks = useMemo(() => {
    if (!p.driveAuthenticated || !p.drivePacks) return [];
    return Object.values(p.drivePacks)
      .filter((e) => !e.deleted && Boolean(e.packFileId) && !localIds.has(e.id))
      .sort((x, y) => (y.packUpdatedAt ?? '').localeCompare(x.packUpdatedAt ?? ''));
  }, [p.driveAuthenticated, p.drivePacks, localIds]);
  const activeOnDrive = Boolean(a && p.driveAuthenticated && p.drivePacks?.[a.id] && !p.drivePacks[a.id].deleted && p.drivePacks[a.id].packFileId);
  // Tính lại mỗi lần mở, gói nạp từ bản trước vẫn dùng quy tắc và chữ của bản đang chạy
  const traps = useMemo(() => (a ? runTrapEngine(a) : []), [a]);
  const filteredOthers = useMemo(() => {
    const q = packQuery.trim().toLowerCase();
    if (!q) return others;
    return others.filter(
      (k) =>
        k.cover.testPackNo.toLowerCase().includes(q) ||
        k.cover.subSystemDesc.toLowerCase().includes(q) ||
        k.cover.pipeSpecs.some((s) => s.toLowerCase().includes(q))
    );
  }, [others, packQuery]);

  // Kiểm tra có kết quả kiểm / punch mới hơn lần sao lưu .qcpack hoặc đồng bộ Drive gần nhất không
  const needsBackup = useMemo(() => {
    if (!a) return false;
    let latest = '';
    for (const m of Object.values(p.marks)) {
      for (const sm of [...Object.values(m.P02), ...Object.values(m.P05)]) {
        if (sm.at > latest) latest = sm.at;
      }
    }
    for (const pu of p.punches) {
      const t = pu.updatedAt ?? pu.createdAt;
      if (t > latest) latest = t;
    }
    if (!latest) return false;
    const safeAt = [p.lastBackupAt, p.driveAuthenticated ? p.lastDriveSyncAt : undefined].filter(Boolean).sort().pop();
    return !safeAt || latest > safeAt;
  }, [a, p.marks, p.punches, p.lastBackupAt, p.lastDriveSyncAt, p.driveAuthenticated]);

  const g = p.progress ?? { total: 0, done: 0, ng: 0, left: 0 };
  const left = g.total - g.done - g.ng;
  const name = p.phase === 'P02' ? 'P02-A Line Check' : 'P05-A Reinstatement';
  const second = 'flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-[13px] font-bold text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] active:bg-slate-50 disabled:opacity-40';

  const pick = (
    <button
      type="button"
      disabled={Boolean(p.busy)}
      onClick={() => file.current?.click()}
      className={
        p.packs.length
          ? `${second} w-full border-dashed border-sky-400 bg-sky-50/40 text-sky-900`
          : 'flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-[#0F1E3A] px-4 text-[15px] font-bold text-white shadow-sm disabled:opacity-50'
      }
    >
      <FileUp className="h-4.5 w-4.5" /> {p.packs.length ? 'Nạp thêm gói test pack' : 'Nạp gói test pack (PDF / .qcpack)'}
    </button>
  );

  return (
    <div className="space-y-3 px-3 py-3 lg:space-y-4 lg:px-3 lg:py-5">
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
        <section className={`${CARD} mx-auto max-w-4xl p-5 lg:p-8`}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6">
              <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold tracking-wider text-amber-900 uppercase">
                Block B · CPP Topside QC
              </span>
              <h1 className="mt-3 text-xl leading-snug font-bold text-slate-950 text-balance lg:text-2xl">
                Kiểm line check &amp; reinstatement trực tiếp trên bản vẽ ISO
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 lg:text-sm">
                Không cần tài khoản. Dữ liệu lưu 100% offline ngay trên máy, dùng được cả khi mất mạng ngoài giàn/bãi.
              </p>
              {!p.busy && <div className="mt-5">{pick}</div>}
            </div>
            <ol className="space-y-2.5 text-sm text-slate-700 lg:col-span-6">
              {[
                'Nạp file PDF gói test pack, hoặc file .qcpack đồng nghiệp gửi.',
                'Mở bản vẽ ISO, đối chiếu Rev và từng vị trí theo đúng vật tư ISO & quy trình.',
                'Đi dọc line: đúng bấm ✓, sai bấm ✕ là tự lập Punch kèm mã thiết bị.',
                'Xuất báo cáo P02-A, P05-A, Punch List và file Excel chuẩn dự án.',
              ].map((t, i) => (
                <li key={t} className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0F1E3A] text-xs font-bold text-white">
                    {i + 1}
                  </span>
                  <span className="pt-0.5 leading-snug">{t}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {p.busy && (
        <div className={`${CARD} p-3.5 lg:p-4`} role="status">
          <Bar done={p.busy.pct} ng={0} total={100} label={`${p.busy.pct}%`} />
          <p className="mt-1.5 truncate text-xs font-semibold text-slate-700 lg:text-sm">{p.busy.text}</p>
        </div>
      )}
      {p.message && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold whitespace-pre-line text-amber-950 lg:text-sm" role="alert">
          {p.message}
        </p>
      )}

      {/* Bố cục không có gói trên máy nhưng có gói trên Google Drive */}
      {!p.packs.length && p.driveAuthenticated && cloudOnlyPacks.length > 0 && (
        <section className={`${CARD} mx-auto max-w-4xl overflow-hidden border-sky-200`} data-testid="drive-cloud-packs">
          <div className="flex items-center justify-between gap-2 border-b border-sky-100 bg-sky-50/70 px-4 py-3">
            <div className="flex items-center gap-1.5">
              <Cloud className="h-4 w-4 text-sky-800" aria-hidden />
              <h2 className="text-[14px] font-bold text-sky-950">
                Có sẵn trên Google Drive ({cloudOnlyPacks.length})
              </h2>
            </div>
            {p.onRefreshDrive && (
              <button
                type="button"
                disabled={!p.online || Boolean(p.busy) || Boolean(p.driveBusyText)}
                onClick={p.onRefreshDrive}
                className="flex h-8 items-center gap-1 rounded-lg border border-sky-300 bg-white px-2.5 text-xs font-bold text-sky-900 disabled:opacity-40"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${p.driveBusyText ? 'animate-spin' : ''}`} aria-hidden /> Làm mới
              </button>
            )}
          </div>
          <ul className="divide-y divide-slate-100">
            {cloudOnlyPacks.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-slate-950">{entry.testPackNo}</span>
                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
                      Trên Drive
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500 tabular-nums">
                    {entry.isoCount} ISO
                    {entry.packSizeBytes ? ` · ${(entry.packSizeBytes / 1e6).toFixed(1)} MB` : ''}
                    {entry.subSystemDesc ? ` · ${entry.subSystemDesc}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!p.online || Boolean(p.busy) || Boolean(p.driveBusyText)}
                  onClick={() => p.onDownloadDrivePack?.(entry)}
                  data-testid={`download-drive-pack-${entry.id}`}
                  className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#0F1E3A] px-3.5 text-xs font-bold text-white shadow-xs disabled:opacity-40"
                >
                  <CloudDownload className="h-4 w-4" aria-hidden /> Tải về máy
                </button>
              </li>
            ))}
          </ul>
          <p className="border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-xs text-slate-500">
            Bản vẽ đã bóc sẵn từ máy tính — tải về mở kiểm ngay, không cần load lại PDF từ đầu.
          </p>
        </section>
      )}

      {/* Kho PDF Google Drive đã link khi chưa có gói nào trên máy */}
      {!p.packs.length && p.driveAuthenticated && (
        <div className="mx-auto max-w-4xl">
          <DriveLinkedLibrary
            authenticated={Boolean(p.driveAuthenticated)}
            driveReady={Boolean(p.driveReady)}
            online={Boolean(p.online)}
            folders={p.linkedFolders ?? []}
            pdfs={p.linkedPdfs ?? []}
            localPacks={p.packs}
            drivePacks={p.drivePacks}
            scanningText={p.linkedScanText ?? ''}
            scanError={p.linkedScanError ?? ''}
            busy={Boolean(p.busy) || Boolean(p.driveBusyText)}
            onReconnect={() => p.onDriveReconnect?.()}
            onScan={() => p.onScanLinkedFolders?.()}
            onAddFolder={(u) => (p.onAddLinkedFolder ? p.onAddLinkedFolder(u) : Promise.resolve())}
            onRemoveFolder={(id) => (p.onRemoveLinkedFolder ? p.onRemoveLinkedFolder(id) : Promise.resolve())}
            onOpenLocal={p.onSelect}
            onDownloadSynced={(e) => p.onDownloadDrivePack?.(e)}
            onImportRawPdf={(pdf) => p.onImportLinkedPdf?.(pdf)}
          />
        </div>
      )}

      {/* Bố cục chính 2 cột trên Laptop (Trái: Gói đang mở + Dashboard + Đối chiếu · Phải: Drive + Danh sách gói + Bộ nhớ) */}
      {p.packs.length > 0 && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-start lg:gap-5">
          <div className="space-y-3 lg:col-span-8 lg:space-y-4">
            {/* Tag Gói đang mở + Thanh thao tác nhanh */}
            {a && (
              <section className={`${CARD} p-3.5 lg:p-5`} data-testid="active-pack">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-[#0F1E3A] px-2 py-0.5 text-[11px] font-bold text-amber-300">
                        {a.cover.pipeSpecs.join(', ') || 'Piping'}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums">
                        {a.cover.testMedium || '?'} · {a.cover.testPressureBarg ? `${a.cover.testPressureBarg} barg` : '?'}
                      </span>
                      {p.driveAuthenticated && (
                        activeOnDrive ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900">
                            <Cloud className="h-3 w-3" aria-hidden /> Đã đồng bộ Drive
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!p.online || Boolean(p.busy) || Boolean(p.driveBusyText)}
                            onClick={p.onUploadActiveToDrive}
                            className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-900 disabled:opacity-40"
                          >
                            <CloudUpload className="h-3 w-3" aria-hidden /> Đẩy lên Drive
                          </button>
                        )
                      )}
                    </div>
                    <h1 className="mt-1.5 text-[17px] leading-tight font-bold break-all text-slate-950 lg:text-xl">
                      {a.cover.testPackNo}
                    </h1>
                    <p className="mt-0.5 text-xs text-slate-600 lg:text-sm">{a.cover.subSystemDesc}</p>
                  </div>
                </div>

                <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/90 p-3 lg:p-4" data-testid="pack-progress">
                  <div className="flex items-baseline justify-between gap-2 text-xs lg:text-sm">
                    <span className="font-bold tracking-wide text-slate-800 uppercase">{name}</span>
                    <span className="tabular-nums text-slate-700" data-ready={Boolean(p.progress)}>
                      <b className="text-slate-950">{g.done}</b>/{p.progress ? g.total : '…'} đạt
                      {g.ng ? <b className="text-rose-700"> · {g.ng} lỗi</b> : ''}
                    </span>
                  </div>
                  <div className="mt-2">
                    <Bar done={g.done} ng={g.ng} total={g.total} label={`${g.done} trên ${g.total} vị trí đạt, ${g.ng} lỗi`} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!p.sheetCount}
                      onClick={!p.progress || left ? p.onContinue : p.onIsoTab}
                      className="flex h-11 min-w-[180px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F1E3A] px-4 text-sm font-bold text-white shadow-xs transition hover:bg-slate-800 active:scale-[0.99] disabled:opacity-40"
                    >
                      <Play className="h-4 w-4 fill-current" aria-hidden />
                      {!left && g.total ? 'Xem danh sách ISO' : g.done + g.ng || !p.progress ? 'Kiểm tiếp' : 'Bắt đầu kiểm'}
                    </button>
                    {left > 0 && (
                      <span className="shrink-0 text-right text-[11px] leading-tight font-semibold text-slate-600 tabular-nums lg:text-xs">
                        Còn <b>{left}</b> điểm
                        <br />
                        trên <b>{g.left}</b> ISO
                      </span>
                    )}
                  </div>
                </div>

                {!p.settings.inspectorName && (
                  <label className="mt-3 block text-xs font-bold text-slate-700">
                    Họ tên người kiểm (ghi vào từng vị trí)
                    <input
                      onBlur={(e) => e.target.value.trim() && p.onSettings({ ...p.settings, inspectorName: e.target.value.trim() })}
                      autoComplete="name"
                      placeholder="Nhập họ tên..."
                      className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal"
                    />
                  </label>
                )}

                <div className="mt-3 grid grid-cols-3 gap-2">
                  <button type="button" disabled={!p.sheetCount} onClick={p.onIsoTab} className={second}>
                    <Route className="h-4 w-4 text-slate-700" /> {p.sheetCount || a.isos.length} ISO
                  </button>
                  <button
                    type="button"
                    onClick={() => p.onMap3d({ kind: 'pack', code: a.cover.testPackNo })}
                    data-testid="pack-map3d-btn"
                    className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-2.5 text-[13px] font-bold text-sky-900 hover:bg-sky-100 active:bg-sky-100"
                  >
                    <Box className="h-4 w-4 text-sky-700" /> Map 3D
                  </button>
                  <button type="button" onClick={p.onShare} className={second}>
                    <Share2 className="h-4 w-4 text-slate-700" /> Gửi đội
                  </button>
                </div>

                {needsBackup && (
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950" data-testid="backup-reminder">
                    <span>
                      <b>Có kết quả mới chưa sao lưu.</b> Nên xuất <b>.qcpack</b> cuối ca để tránh mất dữ liệu.
                    </span>
                    <button type="button" onClick={p.onShare} className="h-8 shrink-0 rounded-lg bg-[#0F1E3A] px-2.5 text-xs font-bold text-white">
                      Sao lưu
                    </button>
                  </div>
                )}

                {prep && (
                  <div className="mt-2.5" data-testid="prep" data-ready={ready}>
                    {!ready && <Bar done={prep.done} ng={0} total={prep.total} label={`Đã dựng ${prep.done} trên ${prep.total} trang`} />}
                    <p className="mt-1 text-xs text-slate-500">
                      {prep.error
                        ? prep.error
                        : ready
                          ? '✓ Bản vẽ đã dựng xong, sẵn sàng dùng offline.'
                          : p.pdfIds.includes(a.id)
                            ? `Đang dựng sẵn bản vẽ ${prep.done}/${prep.total}. Vẫn kiểm bình thường.`
                            : `Mới có ${prep.done}/${prep.total} trang bản vẽ. Nạp PDF gốc để dựng phần còn lại.`}
                    </p>
                    {prep.left ? (
                      <p className="mt-2 rounded-xl border border-sky-300 bg-sky-50 p-2.5 text-sm text-sky-950" data-testid="reread">
                        <b>Đang đọc lại bản vẽ theo bản app mới, còn {prep.left} ISO.</b> Xong thì điểm bấm và phạm vi cờ đỏ mới đúng. Kết quả đã kiểm giữ nguyên.
                      </p>
                    ) : (
                      unread > 0 && (
                        <p className="mt-2 rounded-xl border border-amber-400 bg-amber-50 p-2.5 text-sm text-amber-950" data-testid="reread">
                          <b>{unread} ISO còn đọc theo bản app cũ:</b> chưa biết phạm vi cờ đỏ, một số điểm bấm còn lệch. Nạp lại PDF gốc của gói, hoặc xin đồng nghiệp gửi lại file .qcpack từ bản app mới. Kết quả đã kiểm vẫn giữ nguyên.
                        </p>
                      )
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Command Dashboard: Tag KPI viền màu + Bảng tiến độ tiêu đề xanh navy */}
            {a && (
              <PackDashboard
                pack={a}
                sheets={p.sheets}
                ctx={p.ctx}
                marks={p.marks}
                checks={p.checks}
                punches={p.punches}
                findings={p.findings}
                phase={p.phase}
                onSelectPhase={p.onPhase}
                onIsoTab={p.onIsoTab}
                onCheckTab={p.onCheckTab}
                onReportTab={p.onReportTab}
              />
            )}

            {/* Nhóm tag đối chiếu hồ sơ, bẫy công trường, P&ID, Line list (2 cột trên màn rộng) */}
            {a && (
              <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-2 xl:items-start xl:gap-3">
                <Fold title="Sai khác hồ sơ, cần hỏi nhà thầu" count={p.findings.length}>
                  {!p.findings.length && <p className="text-sm text-slate-700">Không thấy sai khác giữa ISO, P-05A, vật tư ISO, P&amp;ID, P01-A và bản vẽ support.</p>}
                  {pid.length > 0 && <FindingList title="ISO và P&ID" list={pid} onOpen={p.onFinding} />}
                  {errors.length > 0 && <FindingList title="Hai tài liệu ghi khác nhau" list={errors} onOpen={p.onFinding} />}
                  {confirms.length > 0 && <FindingList title="Cần xác nhận" list={confirms} onOpen={p.onFinding} />}
                </Fold>
                <Fold title="Điểm dễ sót của gói này" count={traps.length}>
                  <ul className="space-y-2.5 text-sm">
                    {traps.map((t) => (
                      <li key={t.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5">
                        <p className={`font-bold ${t.severity === 'CRITICAL' ? 'text-rose-800' : 'text-slate-900'}`}>{t.title}</p>
                        <p className="mt-0.5 text-xs text-slate-700">{t.actionRequired}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {t.sourcePages.slice(0, 6).map((n) => (
                            <button key={n} type="button" onClick={() => p.onPage(n)} className="h-8 rounded-lg border border-sky-200 bg-white px-2 text-xs font-bold text-sky-900">
                              Tr.{n}
                            </button>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                </Fold>
                <Fold title="Bản vẽ P&ID trong gói" count={a.pids.length}>
                  <LazyList
                    className="divide-y divide-slate-100 text-sm"
                    items={a.pids}
                    render={(d) => {
                      const nBad = p.pidBad.get(d.sourcePage);
                      return (
                        <li key={d.sourcePage}>
                          <button type="button" onClick={() => p.onPage(d.sourcePage)} className="flex min-h-11 w-full items-center justify-between gap-2 py-2 text-left">
                            <span className="min-w-0 text-sm font-bold break-all text-sky-900">{d.pidNo}</span>
                            {p.pidBad.has(d.sourcePage) && (
                              <span
                                className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                                  nBad
                                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                }`}
                              >
                                {nBad ? `${nBad} chỗ khác ISO` : 'Khớp ISO'}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    }}
                  />
                </Fold>
                <Fold title="Line list" count={a.lineList.length}>
                  <LazyList
                    className="divide-y divide-slate-100 text-sm"
                    items={a.lineList}
                    render={(l) => (
                      <li key={l.lineNo} className="flex min-h-11 items-center justify-between gap-2 py-1.5">
                        <span className="min-w-0">
                          <span className="font-bold text-slate-900">{l.lineNo}</span>{' '}
                          <span className="text-xs text-slate-600">{l.pipeSpec}</span>
                          {l.stressCritical && <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">Stress critical</span>}
                        </span>
                        <button
                          type="button"
                          onClick={() => p.onMap3d({ kind: 'line', code: l.lineNo, lineNo: l.lineNo })}
                          className="h-8 shrink-0 rounded-lg border border-sky-200 bg-sky-50 px-2.5 text-xs font-bold text-sky-900"
                        >
                          3D
                        </button>
                      </li>
                    )}
                  />
                </Fold>
                {p.settings.geminiApiKey && (
                  <div className="xl:col-span-2">
                    <AiPanel pack={a} settings={p.settings} onPack={p.onPack} onOpenPage={p.onPage} />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Cột phải trên Laptop: Google Drive + Danh sách gói + Quản lý bộ nhớ */}
          <aside className="space-y-3 lg:sticky lg:top-[76px] lg:col-span-4 lg:space-y-4">
            {p.driveAuthenticated && cloudOnlyPacks.length > 0 && (
              <section className={`${CARD} overflow-hidden border-sky-200`} data-testid="drive-cloud-packs">
                <div className="flex items-center justify-between gap-2 border-b border-sky-100 bg-sky-50/70 px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <Cloud className="h-4 w-4 text-sky-800" aria-hidden />
                    <h2 className="text-[13px] font-bold text-sky-950">
                      Có sẵn trên Google Drive ({cloudOnlyPacks.length})
                    </h2>
                  </div>
                  {p.onRefreshDrive && (
                    <button
                      type="button"
                      disabled={!p.online || Boolean(p.busy) || Boolean(p.driveBusyText)}
                      onClick={p.onRefreshDrive}
                      className="flex h-7 items-center gap-1 rounded-lg border border-sky-300 bg-white px-2 text-[11px] font-bold text-sky-900 disabled:opacity-40"
                    >
                      <RefreshCw className={`h-3 w-3 ${p.driveBusyText ? 'animate-spin' : ''}`} aria-hidden /> Làm mới
                    </button>
                  )}
                </div>
                <ul className="divide-y divide-slate-100">
                  {cloudOnlyPacks.map((entry) => (
                    <li key={entry.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-slate-950">{entry.testPackNo}</span>
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
                            Trên Drive
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500 tabular-nums">
                          {entry.isoCount} ISO
                          {entry.packSizeBytes ? ` · ${(entry.packSizeBytes / 1e6).toFixed(1)} MB` : ''}
                          {entry.subSystemDesc ? ` · ${entry.subSystemDesc}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!p.online || Boolean(p.busy) || Boolean(p.driveBusyText)}
                        onClick={() => p.onDownloadDrivePack?.(entry)}
                        data-testid={`download-drive-pack-${entry.id}`}
                        className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#0F1E3A] px-3 text-xs font-bold text-white shadow-xs disabled:opacity-40"
                      >
                        <CloudDownload className="h-4 w-4" aria-hidden /> Tải về máy
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="border-t border-slate-100 bg-slate-50/70 px-3.5 py-1.5 text-[11px] text-slate-500">
                  Bản vẽ đã bóc sẵn từ máy tính — tải về mở kiểm ngay, không cần load lại PDF từ đầu.
                </p>
              </section>
            )}

            {/* Kho PDF Test Package đã gắn link trên Google Drive */}
            {p.driveAuthenticated && (
              <DriveLinkedLibrary
                authenticated={Boolean(p.driveAuthenticated)}
                driveReady={Boolean(p.driveReady)}
                online={Boolean(p.online)}
                folders={p.linkedFolders ?? []}
                pdfs={p.linkedPdfs ?? []}
                localPacks={p.packs}
                drivePacks={p.drivePacks}
                scanningText={p.linkedScanText ?? ''}
                scanError={p.linkedScanError ?? ''}
                busy={Boolean(p.busy) || Boolean(p.driveBusyText)}
                onReconnect={() => p.onDriveReconnect?.()}
                onScan={() => p.onScanLinkedFolders?.()}
                onAddFolder={(u) => (p.onAddLinkedFolder ? p.onAddLinkedFolder(u) : Promise.resolve())}
                onRemoveFolder={(id) => (p.onRemoveLinkedFolder ? p.onRemoveLinkedFolder(id) : Promise.resolve())}
                onOpenLocal={p.onSelect}
                onDownloadSynced={(e) => p.onDownloadDrivePack?.(e)}
                onImportRawPdf={(pdf) => p.onImportLinkedPdf?.(pdf)}
              />
            )}

            {/* Danh sách gói trên máy */}
            <section className={`${CARD} overflow-hidden`} data-testid="pack-list">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-2.5">
                <h2 className="text-[14px] font-bold text-slate-900">
                  {others.length ? `Gói khác trên máy (${others.length})` : 'Gói trên máy'}
                </h2>
              </div>
              {others.length >= 3 && (
                <div className="px-3.5 pt-2.5">
                  <label className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm">
                    <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                    <input
                      value={packQuery}
                      onChange={(e) => setPackQuery(e.target.value)}
                      placeholder="Tìm nhanh gói test pack, hệ thống, spec..."
                      className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none"
                    />
                    {packQuery && (
                      <button type="button" onClick={() => setPackQuery('')} aria-label="Xoá tìm kiếm" className="text-slate-400">
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </label>
                </div>
              )}
              <LazyList
                className="divide-y divide-slate-100"
                items={filteredOthers}
                render={(k) => (
                  <li key={k.id} className="flex items-center">
                    <button type="button" onClick={() => p.onSelect(k.id)} className="min-h-13 min-w-0 flex-1 px-3.5 py-2 text-left hover:bg-slate-50 active:bg-slate-50">
                      <span className="block truncate text-sm font-bold text-sky-900">{k.cover.testPackNo}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {k.isos.length} ISO · {k.cover.subSystemDesc}
                      </span>
                    </button>
                    <button type="button" onClick={() => p.onDelete(k.id)} aria-label={`Xoá gói ${k.cover.testPackNo}`} className="flex h-13 w-12 shrink-0 items-center justify-center text-slate-400 hover:text-rose-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                )}
              />
              <div className="p-3.5">
                {pick}
                {a && (
                  <div className="mt-2 flex items-center justify-between text-xs">
                    {ready && p.pdfIds.includes(a.id) ? (
                      <button type="button" onClick={() => p.onFreePdf(a.id)} className="min-h-9 font-bold text-slate-600 underline">
                        Xoá PDF, giữ ảnh bản vẽ
                      </button>
                    ) : (
                      <span />
                    )}
                    <button type="button" onClick={() => p.onDelete(a.id)} className="min-h-9 font-bold text-rose-700 underline">
                      Xoá gói đang mở
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Quản lý bộ nhớ & Lưu gọn gói cũ */}
            <StorageManager
              packs={p.packs}
              activeId={a?.id}
              installed={p.installed}
              version={p.storageVersion}
              quotaWarning={p.quotaWarning}
              driveAuthenticated={p.driveAuthenticated}
              drivePacks={p.drivePacks}
              onFreePdf={p.onFreePdf}
              onArchivePack={p.onArchivePack}
              onDeletePack={p.onDelete}
              onClearAll={p.onClearAllStorage}
              onInstall={p.onInstall}
            />
          </aside>
        </div>
      )}
    </div>
  );
}

function FindingList({ title, list, onOpen }: { title: string; list: Finding[]; onOpen: (f: Finding) => void }) {
  return (
    <div className="mb-3 last:mb-0">
      <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase">{title}</h3>
      <LazyList
        className="mt-1.5 space-y-1.5"
        items={list}
        render={(f) => {
          const isErr = f.level === 'ERROR';
          return (
            <li key={f.id}>
              <button
                type="button"
                onClick={() => onOpen(f)}
                className={`flex w-full gap-2 rounded-xl border-l-4 px-2.5 py-2 text-left text-xs active:opacity-80 ${
                  isErr ? 'border-rose-600 bg-rose-50/70' : 'border-amber-500 bg-amber-50/60'
                }`}
              >
                <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${isErr ? 'text-rose-700' : 'text-amber-700'}`} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${isErr ? 'bg-rose-700 text-white' : 'bg-amber-200 text-amber-950'}`}>
                      {isErr ? 'Khác hồ sơ' : 'Cần xác nhận'}
                    </span>
                    <span className="font-bold break-words text-slate-900">{f.title}</span>
                  </span>
                  <span className="mt-0.5 block break-words text-slate-700">{f.detail}</span>
                  <span className="mt-0.5 block text-[11px] font-semibold text-slate-500">{f.clause}</span>
                </span>
              </button>
            </li>
          );
        }}
      />
    </div>
  );
}
