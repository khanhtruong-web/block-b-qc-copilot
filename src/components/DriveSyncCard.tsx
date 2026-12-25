'use client';

import { Cloud, CloudUpload, ExternalLink, LogIn, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { CARD, Fold } from '@/components/ui';
import { DRIVE_API_ENABLE_URL, DriveManifest, DriveSessionInfo, DriveSyncPrefs, getEffectiveLinkedFolders } from '@/lib/drive-sync';

interface Props {
  session: DriveSessionInfo;
  prefs: DriveSyncPrefs;
  manifest: DriveManifest | null;
  online: boolean;
  hasActivePack: boolean;
  activePackNo?: string;
  unsyncedLocalCount?: number;
  syncingText: string;
  syncError: string;
  lastSyncedAt: string;
  authBusy?: boolean;
  onLogin: (selectAccount?: boolean) => void;
  onPrefs: (next: DriveSyncPrefs) => void;
  onSyncNow: () => void;
  onUploadActive: () => void;
  onUploadAllLocal?: () => void;
  onLogout: () => void;
}

/**
 * Mục Đăng nhập Gmail & Đồng bộ Google Drive đặt kín đáo trong Tab Báo cáo.
 * - Người dùng chung không cần đăng nhập, app chạy 100% offline trên máy.
 * - Đăng nhập qua Firebase Auth (project ops-findings-tracker) + quyền Google Drive tối thiểu (drive.file).
 * - Chỉ Gmail chủ app được phép kích hoạt đồng bộ về thư mục Block_B_QC_Sync trên Google Drive cá nhân.
 */
export default function DriveSyncCard({
  session,
  prefs,
  manifest,
  online,
  hasActivePack,
  activePackNo,
  unsyncedLocalCount = 0,
  syncingText,
  syncError,
  lastSyncedAt,
  authBusy = false,
  onLogin,
  onPrefs,
  onSyncNow,
  onUploadActive,
  onUploadAllLocal,
  onLogout,
}: Props) {
  const drivePackCount = manifest
    ? Object.values(manifest.packs).filter((x) => !x.deleted && Boolean(x.packFileId)).length
    : 0;
  const linkedFolderCount = session.authenticated ? getEffectiveLinkedFolders(manifest).length : 0;
  const needsApiEnable = /Google Drive API chưa được bật/i.test(syncError);

  if (session.authenticated && session.user) {
    return (
      <section className={`${CARD} p-3.5`} data-testid="drive-sync-card">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Cloud className={`h-4.5 w-4.5 shrink-0 ${session.driveReady ? 'text-emerald-700' : 'text-amber-600'}`} aria-hidden />
              <h2 className="text-[15px] font-bold text-slate-950">Đồng bộ Google Drive</h2>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                  session.driveReady ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
                }`}
              >
                {session.driveReady ? 'Đã kết nối' : 'Chờ kết nối lại Drive'}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs font-semibold text-slate-700">
              {session.user.name} ({session.user.email})
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Thư mục đồng bộ: <b>Block_B_QC_Sync</b> · {drivePackCount} gói trên Drive · {linkedFolderCount} kho PDF đã link
              {lastSyncedAt ? ` · Đồng bộ lúc ${new Date(lastSyncedAt).toLocaleTimeString('vi-VN')}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            data-testid="drive-logout-btn"
            className="flex h-9 shrink-0 items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden /> Đăng xuất
          </button>
        </div>

        {!session.driveReady && online && (
          <button
            type="button"
            disabled={authBusy}
            onClick={() => onLogin(false)}
            data-testid="drive-reconnect-btn"
            className="mt-2.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-3 text-xs font-bold text-amber-950 disabled:opacity-50"
          >
            <LogIn className="h-4 w-4" aria-hidden />
            {authBusy ? 'Đang kết nối lại Google Drive…' : 'Kết nối lại Google Drive (1 chạm)'}
          </button>
        )}

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!online || authBusy || Boolean(syncingText)}
            onClick={onSyncNow}
            data-testid="drive-sync-now-btn"
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#0F1E3A] px-3 text-xs font-bold text-white disabled:opacity-40"
          >
            <RefreshCw className={`h-4 w-4 ${syncingText ? 'animate-spin' : ''}`} aria-hidden />
            Đồng bộ ngay
          </button>
          <button
            type="button"
            disabled={!online || authBusy || !hasActivePack || Boolean(syncingText)}
            onClick={onUploadActive}
            data-testid="drive-upload-active-btn"
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 text-xs font-bold text-sky-950 disabled:opacity-40"
          >
            <CloudUpload className="h-4 w-4" aria-hidden />
            Đẩy gói đang mở
          </button>
        </div>

        {hasActivePack && activePackNo && (
          <p className="mt-1.5 truncate text-[11px] text-slate-500">
            Gói đang mở: <b>{activePackNo}</b>
          </p>
        )}

        {unsyncedLocalCount > 0 && onUploadAllLocal && (
          <button
            type="button"
            disabled={!online || authBusy || Boolean(syncingText)}
            onClick={onUploadAllLocal}
            data-testid="drive-upload-all-btn"
            className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-xs font-bold text-emerald-950 disabled:opacity-40"
          >
            <CloudUpload className="h-4 w-4" aria-hidden />
            Đẩy {unsyncedLocalCount} gói trên máy chưa có trên Drive
          </button>
        )}

        {syncingText && (
          <p className="mt-2 rounded-lg bg-sky-50 px-2.5 py-2 text-xs font-semibold text-sky-950" role="status">
            {syncingText}
          </p>
        )}
        {syncError && (
          <div className="mt-2 space-y-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-950" role="alert" data-testid="drive-sync-error">
            <p className="break-words">{syncError}</p>
            {needsApiEnable && (
              <a
                href={DRIVE_API_ENABLE_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sky-900 underline"
              >
                Mở trang bật Google Drive API <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
            )}
          </div>
        )}

        <div className="mt-3 space-y-2 border-t border-slate-100 pt-2.5 text-xs text-slate-800">
          <label className="flex cursor-pointer items-start gap-2">
            <input
              type="checkbox"
              checked={prefs.autoUploadPacks}
              onChange={(e) => onPrefs({ ...prefs, autoUploadPacks: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[#0F1E3A]"
            />
            <span>
              <b>Tự đẩy gói mới lên Drive</b> sau khi máy tính đọc &amp; dựng xong bản vẽ (điện thoại mở ra thấy sẵn, không cần parse lại PDF).
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-2">
            <input
              type="checkbox"
              checked={prefs.autoSyncState}
              onChange={(e) => onPrefs({ ...prefs, autoSyncState: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[#0F1E3A]"
            />
            <span>
              <b>Tự đồng bộ 2 chiều kết quả kiểm</b> (dấu ✓/✕, P02-A/P05-A, Punch, A12 &amp; ảnh chụp) khi có mạng.
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-2">
            <input
              type="checkbox"
              checked={prefs.includePdf}
              onChange={(e) => onPrefs({ ...prefs, includePdf: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[#0F1E3A]"
            />
            <span>
              <b>Đẩy kèm file PDF gốc</b> lên Drive (nặng hơn; mặc định chỉ đẩy gói ảnh WebP dựng sẵn để điện thoại tải nhanh).
            </span>
          </label>
        </div>
      </section>
    );
  }

  return (
    <div data-testid="drive-sync-card">
      <Fold
        title="Đồng bộ Google Drive (cá nhân)"
        open={Boolean(syncError)}
      >
        <div className="space-y-2.5 text-xs text-slate-700">
          <p className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-800" aria-hidden />
            <span>
              App dùng chung <b>không cần đăng nhập</b> — dữ liệu mặc định lưu 100% offline trên máy này. Chức năng này dành riêng cho tài khoản Gmail được cấp quyền để đồng bộ gói test pack vào <b>Block_B_QC_Sync</b> (<code>drive.file</code>) và đọc kho PDF Test Package sẵn có trên Drive (<code>drive.readonly</code>, chỉ đọc — không sửa/xoá file gốc).
            </span>
          </p>

          {syncError && (
            <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 font-bold text-amber-950" role="alert" data-testid="drive-sync-error">
              {syncError}
            </p>
          )}

          <button
            type="button"
            disabled={!online || authBusy}
            onClick={() => onLogin(false)}
            data-testid="drive-login-btn"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0F1E3A] px-3 text-sm font-bold text-white shadow-xs disabled:opacity-40"
          >
            <LogIn className="h-4 w-4" aria-hidden />
            {authBusy
              ? 'Đang mở đăng nhập Gmail…'
              : online
                ? 'Đăng nhập bằng Gmail (Google Drive)'
                : 'Cần kết nối mạng để đăng nhập Gmail'}
          </button>

          {online && (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => onLogin(true)}
              className="w-full text-center text-[11px] font-semibold text-sky-800 underline disabled:opacity-40"
            >
              Chọn tài khoản Gmail khác
            </button>
          )}
        </div>
      </Fold>
    </div>
  );
}
