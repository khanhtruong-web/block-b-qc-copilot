'use client';

import { AlertTriangle, CheckCircle2, Cloud, Download, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getPackLastModifiedAt } from '@/lib/db';
import type { DrivePackEntry } from '@/lib/drive-sync';
import type { TestPackData } from '@/types/qc';

export interface DeleteTarget {
  mode: 'PACK' | 'CLEAR_ALL';
  packs: TestPackData[];
  reason?: string;
}

interface PackBackupStatus {
  id: string;
  testPackNo: string;
  lastModifiedAt: string;
  lastBackupAt?: string;
  lastDriveAt?: string;
  onDrive: boolean;
  needsBackup: boolean;
}

interface Props {
  target: DeleteTarget;
  backups: Record<string, string>;
  driveSyncs: Record<string, string>;
  driveAuthenticated: boolean;
  drivePacks: Record<string, DrivePackEntry>;
  onCancel: () => void;
  onBackupAndDelete: (packs: TestPackData[], alsoDeleteDrive: boolean) => Promise<void>;
  onConfirmDelete: (packs: TestPackData[], alsoDeleteDrive: boolean) => Promise<void>;
}

const fmtTime = (iso?: string) => (iso ? new Date(iso).toLocaleString('vi-VN') : '');

/**
 * Hộp thoại xác nhận xóa dữ liệu an toàn:
 * - Tự kiểm tra gói đã tải file backup (.qcpack) sau lần chỉnh sửa gần nhất chưa
 * - Hỏi rõ người dùng đã tải backup chưa, cho phép "Tải Backup (.qcpack) rồi xóa" 1 chạm
 * - Khóa nút "Xóa ngay" cho tới khi người dùng tích xác nhận đã backup
 * - Khi đang đăng nhập Google Drive: cho chọn chỉ xóa trên máy (nhẹ bộ nhớ) hay xóa cả trên Drive
 */
export default function SafeDeleteModal({
  target,
  backups,
  driveSyncs,
  driveAuthenticated,
  drivePacks,
  onCancel,
  onBackupAndDelete,
  onConfirmDelete,
}: Props) {
  const [statuses, setStatuses] = useState<PackBackupStatus[] | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [alsoDeleteDrive, setAlsoDeleteDrive] = useState(false);
  const [working, setWorking] = useState<'BACKUP' | 'DELETE' | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let dead = false;
    Promise.all(
      target.packs.map(async (pack): Promise<PackBackupStatus> => {
        const modified = await getPackLastModifiedAt(pack.id);
        const lastModifiedAt = modified > (pack.parsedAt || '') ? modified : (pack.parsedAt || modified);
        const lastBackupAt = backups[pack.id];
        const driveEntry = drivePacks[pack.id];
        const onDrive = Boolean(driveAuthenticated && driveEntry && !driveEntry.deleted && driveEntry.packFileId);
        const lastDriveAt = driveSyncs[pack.id] || driveEntry?.stateUpdatedAt || driveEntry?.packUpdatedAt;
        // Chưa từng xuất .qcpack, hoặc gói vừa nạp mới / có thay đổi mới hơn lần xuất .qcpack gần nhất
        const needsBackup = Boolean(!lastBackupAt || (lastModifiedAt && lastModifiedAt > lastBackupAt));
        return {
          id: pack.id,
          testPackNo: pack.cover.testPackNo,
          lastModifiedAt,
          lastBackupAt,
          lastDriveAt,
          onDrive,
          needsBackup,
        };
      })
    )
      .then((list) => !dead && setStatuses(list))
      .catch(() => !dead && setStatuses([]));
    return () => {
      dead = true;
    };
  }, [target.packs, backups, driveSyncs, driveAuthenticated, drivePacks]);

  const anyNeedsBackup = (statuses ?? []).some((s) => s.needsBackup);
  const anyOnDrive = (statuses ?? []).some((s) => s.onDrive);
  const title =
    target.mode === 'CLEAR_ALL'
      ? `Xoá toàn bộ ${target.packs.length} gói trên máy?`
      : `Xoá gói ${target.packs[0]?.cover.testPackNo ?? ''}?`;

  const runBackupThenDelete = async () => {
    setErr('');
    setWorking('BACKUP');
    try {
      await onBackupAndDelete(target.packs, alsoDeleteDrive);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không tải được file backup. Chưa xoá dữ liệu.');
      setWorking(null);
    }
  };

  const runDeleteOnly = async () => {
    setErr('');
    setWorking('DELETE');
    try {
      await onConfirmDelete(target.packs, alsoDeleteDrive);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không xoá được dữ liệu.');
      setWorking(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end justify-center bg-slate-950/75 p-2 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="safe-delete-title"
      data-testid="safe-delete-modal"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-2 bg-rose-900 px-4 py-3 text-white">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" aria-hidden />
            <div>
              <h2 id="safe-delete-title" className="text-base leading-tight font-bold">
                {title}
              </h2>
              <p className="mt-0.5 text-xs text-rose-100">
                {target.reason || 'Kiểm tra trạng thái sao lưu (.qcpack) trước khi xoá dữ liệu khỏi máy.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={Boolean(working)}
            onClick={onCancel}
            aria-label="Đóng"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-800/80 text-white disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="max-h-[72dvh] space-y-3 overflow-y-auto p-4 text-sm">
          {/* Cảnh báo chính hỏi đã tải backup chưa */}
          <div
            className={`rounded-xl border p-3 text-xs ${
              anyNeedsBackup
                ? 'border-amber-400 bg-amber-50 text-amber-950'
                : 'border-emerald-300 bg-emerald-50 text-emerald-950'
            }`}
            data-testid="safe-delete-backup-status"
          >
            {statuses === null ? (
              <p>Đang kiểm tra trạng thái sao lưu của dữ liệu…</p>
            ) : anyNeedsBackup ? (
              <div className="space-y-1">
                <p className="font-bold text-amber-950">
                  Bạn đã tải file backup (.qcpack) chưa?
                </p>
                <p>
                  Phát hiện dữ liệu kiểm tra/bản vẽ <b>chưa tải file backup .qcpack mới nhất</b> về máy. Nếu xoá trực tiếp mà chưa lưu dự phòng, toàn bộ dấu tick P02-A/P05-A, Punch và ảnh trên máy này sẽ mất.
                </p>
              </div>
            ) : (
              <p className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden />
                <span>
                  <b>Đã có file backup (.qcpack) mới nhất</b> cho các gói sắp xoá. Bạn vẫn có thể tải lại một bản dự phòng ngay bên dưới trước khi xoá.
                </span>
              </p>
            )}
          </div>

          {/* Danh sách trạng thái từng gói */}
          {statuses && statuses.length > 0 && (
            <ul className="max-h-40 divide-y divide-slate-200 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 text-xs">
              {statuses.map((s) => (
                <li key={s.id} className="px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-bold text-slate-900">{s.testPackNo}</span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        s.needsBackup ? 'bg-amber-200 text-amber-950' : 'bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      {s.needsBackup ? 'Chưa tải backup mới' : 'Đã tải backup'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    {s.lastBackupAt ? `Backup .qcpack: ${fmtTime(s.lastBackupAt)}` : 'Chưa từng tải file .qcpack'}
                    {s.onDrive && (
                      <span className="ml-2 inline-flex items-center gap-0.5 font-semibold text-sky-800">
                        <Cloud className="h-3 w-3" aria-hidden /> Còn trên Google Drive
                      </span>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          )}

          {/* Khi đã đăng nhập Google Drive: cho chọn phạm vi xoá */}
          {driveAuthenticated && anyOnDrive && (
            <fieldset className="space-y-1.5 rounded-xl border border-sky-200 bg-sky-50/60 p-3 text-xs">
              <legend className="px-1 font-bold text-sky-950">Phạm vi xoá (đang bật Google Drive)</legend>
              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-sky-200 bg-white p-2">
                <input
                  type="radio"
                  name="delete-scope"
                  checked={!alsoDeleteDrive}
                  onChange={() => setAlsoDeleteDrive(false)}
                  className="mt-0.5 h-4 w-4 accent-sky-900"
                />
                <span>
                  <b className="block text-slate-950">Chỉ xoá trên máy này (giữ bản trên Google Drive)</b>
                  <span className="text-slate-600">Giải phóng bộ nhớ máy ngay; cần dùng lại chỉ bấm 1 chạm tải từ Drive.</span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-rose-200 bg-white p-2">
                <input
                  type="radio"
                  name="delete-scope"
                  checked={alsoDeleteDrive}
                  onChange={() => setAlsoDeleteDrive(true)}
                  className="mt-0.5 h-4 w-4 accent-rose-700"
                />
                <span>
                  <b className="block text-rose-900">Xoá cả trên máy này và trên Google Drive</b>
                  <span className="text-slate-600">Xoá vĩnh viễn khỏi Drive (nên tải file .qcpack trước).</span>
                </span>
              </label>
            </fieldset>
          )}

          {/* Checkbox bắt buộc xác nhận đã tải backup trước khi mở khóa nút Xóa ngay */}
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs font-semibold text-slate-900">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              data-testid="safe-delete-confirm-checkbox"
              className="mt-0.5 h-4 w-4 shrink-0 accent-rose-700"
            />
            <span>
              Tôi xác nhận <b>đã tải file backup (.qcpack)</b>{driveAuthenticated && anyOnDrive && !alsoDeleteDrive ? ' hoặc giữ bản trên Google Drive' : ''} và đồng ý xoá dữ liệu khỏi máy này.
            </span>
          </label>

          {err && (
            <p className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900" role="alert">
              {err}
            </p>
          )}
        </div>

        <footer className="space-y-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
          <button
            type="button"
            disabled={Boolean(working) || !target.packs.length}
            onClick={runBackupThenDelete}
            data-testid="safe-delete-backup-btn"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0F1E3A] px-3 text-sm font-bold text-white shadow-xs disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden />
            {working === 'BACKUP' ? 'Đang xuất file backup (.qcpack)…' : 'Tải Backup (.qcpack) rồi xoá'}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={Boolean(working)}
              onClick={onCancel}
              className="flex h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 disabled:opacity-40"
            >
              Huỷ
            </button>
            <button
              type="button"
              disabled={!confirmed || Boolean(working)}
              onClick={runDeleteOnly}
              data-testid="safe-delete-confirm-btn"
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-rose-700 px-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:bg-rose-300"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
              {working === 'DELETE' ? 'Đang xoá…' : 'Đã backup — Xoá'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
