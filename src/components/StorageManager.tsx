'use client';

import { AlertTriangle, Archive, CheckCircle2, Cloud, HardDrive, ShieldAlert, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Fold } from '@/components/ui';
import { StorageSummary, getStorageSummary } from '@/lib/db';
import type { DrivePackEntry } from '@/lib/drive-sync';
import { TestPackData } from '@/types/qc';

interface Props {
  packs: TestPackData[];
  activeId?: string;
  installed: boolean;
  /** tăng khi có thay đổi PDF/ảnh để đo lại */
  version: number;
  quotaWarning?: boolean;
  driveAuthenticated?: boolean;
  drivePacks?: Record<string, DrivePackEntry>;
  onFreePdf: (id: string) => void;
  onArchivePack: (id: string) => void;
  onDeletePack: (id: string) => void;
  onClearAll: (reason?: string) => void;
  onInstall: () => void;
}

const fmtMb = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(0.1, bytes / (1024 * 1024)).toFixed(1)} MB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`);

/**
 * Quản lý dung lượng trên máy khi nạp nhiều gói test pack:
 *  - Đo bộ nhớ trình duyệt đang dùng, cảnh báo khi gần đầy (>= 75% hoặc lỗi QuotaExceeded)
 *  - Giải phóng PDF gốc (giữ ảnh offline) hoặc Lưu gọn gói cũ
 *  - Xoá từng gói hoặc Xoá toàn bộ dữ liệu trên máy (luôn đi qua hộp thoại hỏi đã tải backup)
 */
export default function StorageManager({
  packs,
  activeId,
  installed,
  version,
  quotaWarning,
  driveAuthenticated,
  drivePacks,
  onFreePdf,
  onArchivePack,
  onDeletePack,
  onClearAll,
  onInstall,
}: Props) {
  const [stat, setStat] = useState<StorageSummary | null>(null);

  useEffect(() => {
    let dead = false;
    getStorageSummary()
      .then((s) => !dead && setStat(s))
      .catch(() => undefined);
    return () => {
      dead = true;
    };
  }, [packs.length, version]);

  if (!packs.length) return null;

  const pct = stat && stat.quotaBytes > 0 ? Math.min(100, Math.round((stat.usageBytes / stat.quotaBytes) * 100)) : 0;
  const nearFull = Boolean(quotaWarning || pct >= 75);
  const totalPackBytes = packs.reduce((sum, k) => {
    const m = stat?.byPack[k.id];
    return sum + (m ? m.pdfBytes + m.imageBytes : 0);
  }, 0);

  return (
    <div data-testid="storage-manager">
      {nearFull && (
        <div
          className="mb-2 flex items-start justify-between gap-2 rounded-xl border-2 border-rose-500 bg-rose-50 p-3 text-xs text-rose-950"
          role="alert"
          data-testid="storage-full-alert"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden />
            <div>
              <p className="font-bold">Bộ nhớ trên máy sắp đầy ({pct ? `${pct}%` : 'vượt giới hạn'}).</p>
              <p className="mt-0.5">Hãy tải file backup (.qcpack) rồi xoá bớt gói cũ để tránh lỗi khi lưu kết quả kiểm.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClearAll('Bộ nhớ thiết bị gần đầy — hãy tải file backup (.qcpack) trước khi xoá dữ liệu trên máy.')}
            className="h-9 shrink-0 rounded-lg bg-rose-700 px-2.5 text-xs font-bold text-white"
          >
            Dọn bộ nhớ
          </button>
        </div>
      )}

      <Fold
        title={`Quản lý bộ nhớ & Lưu gọn${stat ? ` (${fmtMb(totalPackBytes)})` : ''}`}
        count={packs.length}
        open={nearFull}
      >
        <div className="space-y-3 text-sm">
          {/* Storage meter */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-bold text-slate-900">
                <HardDrive className="h-4 w-4 text-sky-800" aria-hidden /> Dung lượng trên máy
              </span>
              <span className="font-bold text-slate-900 tabular-nums">
                {stat ? `${fmtMb(stat.usageBytes)}${stat.quotaBytes ? ` / ${fmtMb(stat.quotaBytes)} (${pct}%)` : ''}` : 'Đang đo…'}
              </span>
            </div>
            {stat && stat.quotaBytes > 0 && (
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div className={`h-full ${pct > 75 ? 'bg-red-600' : pct > 45 ? 'bg-amber-500' : 'bg-sky-700'}`} style={{ width: `${Math.max(2, pct)}%` }} />
              </div>
            )}
            <p className="mt-1.5 text-xs text-slate-700">
              Dữ liệu nằm 100% offline trên máy này (IndexedDB). Khi nạp nhiều gói, bấm <b>Xoá PDF</b> (giữ ảnh xem offline), <b>Lưu gọn</b> cho gói đã ký xong (giảm ~99% dung lượng), hoặc <b>Xoá dữ liệu</b> (luôn hỏi tải backup trước).
            </p>
          </div>

          {/* PWA persistence reminder */}
          <div
            className={`flex items-start gap-2 rounded-xl border p-2.5 text-xs ${
              installed ? 'border-emerald-300 bg-emerald-50 text-emerald-950' : 'border-amber-400 bg-amber-50 text-amber-950'
            }`}
          >
            {installed ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden />
            ) : (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              {installed ? (
                <p>
                  <b>App đã cài dạng PWA trên màn hình chính</b> — dữ liệu offline được bảo vệ bền vững. Vẫn nên xuất <b>.qcpack</b> cuối ca để lưu dự phòng.
                </p>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 flex-1">
                    <b>Lưu ý bảo toàn dữ liệu:</b> Trên iPhone/Safari nếu chưa cài ra Màn hình chính, trình duyệt có thể tự dọn dữ liệu sau 7 ngày không mở.
                  </p>
                  <button type="button" onClick={onInstall} className="h-9 shrink-0 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white">
                    Cài app PWA
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Per-pack breakdown */}
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {packs.map((k) => {
              const m = stat?.byPack[k.id];
              const hasPdf = Boolean(m && m.pdfBytes > 0);
              const hasImgs = Boolean(m && m.imageCount > 0);
              const archived = !hasPdf && !hasImgs;
              const onDrive = Boolean(driveAuthenticated && drivePacks?.[k.id] && !drivePacks[k.id].deleted && drivePacks[k.id].packFileId);
              return (
                <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-slate-950">
                      <span className="truncate">{k.cover.testPackNo}</span>
                      {k.id === activeId && <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] text-sky-900">Đang mở</span>}
                      {onDrive && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-900">
                          <Cloud className="h-3 w-3" aria-hidden /> Drive
                        </span>
                      )}
                      {archived && <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-700">Đã lưu gọn</span>}
                    </p>
                    <p className="text-xs text-slate-600 tabular-nums">
                      {archived
                        ? `${k.isos.length} ISO · Chỉ giữ kết quả kiểm, Punch & Excel (< 0.5 MB)`
                        : [
                            hasPdf && `PDF ${fmtMb(m!.pdfBytes)}`,
                            hasImgs && `${m!.imageCount} ảnh (${fmtMb(m!.imageBytes)})`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    {hasPdf && hasImgs && (
                      <button
                        type="button"
                        onClick={() => onFreePdf(k.id)}
                        className="flex h-9 items-center gap-1 rounded-lg border border-slate-400 bg-white px-2.5 text-xs font-bold text-slate-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Xoá PDF
                      </button>
                    )}
                    {!archived && (
                      <button
                        type="button"
                        onClick={() => onArchivePack(k.id)}
                        data-testid={`archive-pack-${k.id}`}
                        className="flex h-9 items-center gap-1 rounded-lg border border-sky-700 bg-sky-50 px-2.5 text-xs font-bold text-sky-950"
                      >
                        <Archive className="h-3.5 w-3.5" aria-hidden /> Lưu gọn
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeletePack(k.id)}
                      data-testid={`storage-delete-pack-${k.id}`}
                      className="flex h-9 items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 text-xs font-bold text-rose-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden /> Xoá
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <button
            type="button"
            onClick={() => onClearAll()}
            data-testid="clear-all-storage-btn"
            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3 text-xs font-bold text-rose-800"
          >
            <Trash2 className="h-4 w-4" aria-hidden /> Xoá toàn bộ dữ liệu trên máy (hỏi tải backup trước)
          </button>
        </div>
      </Fold>
    </div>
  );
}
