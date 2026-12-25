'use client';

import { Box, FileSpreadsheet, Link2, Plus, Printer, Share2 } from 'lucide-react';
import { useState } from 'react';
import DriveSyncCard from '@/components/DriveSyncCard';
import { CARD, Fold } from '@/components/ui';
import type { DriveManifest, DriveSessionInfo, DriveSyncPrefs } from '@/lib/drive-sync';
import { ReportData, exportExcel, openReport } from '@/lib/export-utils';
import { isoKey } from '@/lib/iso-checks';
import { AppSettings, PunchItem } from '@/types/qc';

interface Props {
  data: ReportData | null;
  settings: AppSettings;
  installed: boolean;
  onSettings: (s: AppSettings) => void;
  onAddPunch: () => void;
  onTogglePunch: (p: PunchItem) => void;
  onDeletePunch: (p: PunchItem) => void;
  onOpenPunch: (p: PunchItem) => void;
  onShare: () => void;
  onShareLink: () => void;
  onInstall: () => void;
  onMap3d: () => void;
  online: boolean;
  driveSession: DriveSessionInfo;
  drivePrefs: DriveSyncPrefs;
  driveManifest: DriveManifest | null;
  driveBusyText: string;
  driveError: string;
  driveLastSyncedAt: string;
  driveAuthBusy: boolean;
  unsyncedLocalCount: number;
  onDriveLogin: (selectAccount?: boolean) => void;
  onDrivePrefs: (next: DriveSyncPrefs) => void;
  onDriveSyncNow: () => void;
  onDriveUploadActive: () => void;
  onDriveUploadAllLocal: () => void;
  onDriveLogout: () => void;
}

export default function ReportTab(p: Props) {
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [msg, setMsg] = useState('');
  const punches = p.data?.punches ?? [];
  const open = punches.filter((x) => x.status === 'OPEN');
  const shown = onlyOpen ? open : punches;
  const btn = 'flex h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-[13px] font-bold transition active:scale-[0.99] disabled:opacity-40';

  return (
    <div className="grid grid-cols-1 gap-3 px-3 py-3 lg:grid-cols-12 lg:items-start lg:gap-5 lg:py-5">
      <section className={`${CARD} p-3.5 lg:col-span-7 lg:p-5`}>
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-[16px] font-bold text-slate-950 lg:text-lg">Punch list</h1>
          <button type="button" disabled={!p.data} onClick={p.onAddPunch} className="flex h-9 items-center gap-1 rounded-xl bg-rose-600 px-3 text-xs font-bold text-white shadow-xs hover:bg-rose-700 disabled:opacity-40">
            <Plus className="h-4 w-4" /> Thêm punch
          </button>
        </div>
        <div className="mt-2.5 flex gap-1.5">
          {(
            [
              [true, `Đang mở ${open.length}`],
              [false, `Tất cả ${punches.length}`],
            ] as const
          ).map(([v, l]) => (
            <button
              key={l}
              type="button"
              aria-pressed={onlyOpen === v}
              onClick={() => setOnlyOpen(v)}
              className={`h-9 rounded-xl border px-3 text-xs font-bold ${onlyOpen === v ? 'border-[#0F1E3A] bg-[#0F1E3A] text-white' : 'border-slate-200 bg-white text-slate-700'}`}
            >
              {l}
            </button>
          ))}
        </div>
        {!shown.length && <p className="py-8 text-center text-xs text-slate-500 lg:text-sm">{punches.length ? 'Không còn punch nào mở.' : 'Chưa có punch. Trên ISO, chỗ nào sai bấm ✕ là ra punch viết sẵn.'}</p>}
        <ul className="mt-2 divide-y divide-slate-100">
          {shown.map((x) => (
            <li key={x.id} className="py-3">
              <button type="button" onClick={() => p.onOpenPunch(x)} className="block w-full text-left">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={`text-xs font-bold ${x.category === 'A' ? 'text-rose-700' : 'text-slate-700'}`}>
                    Cat {x.category} · {x.isoDrawing ? isoKey(x.isoDrawing) : 'Chung'} {x.tagNo}
                  </span>
                  <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${x.status === 'OPEN' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                    {x.status === 'OPEN' ? 'Đang mở' : 'Đã đóng'}
                  </span>
                </span>
                <span className="mt-0.5 block text-[14px] font-bold break-words text-slate-950 lg:text-[15px]">{x.title}</span>
                {x.description && <span className="block text-xs break-words text-slate-600 lg:text-sm">{x.description}</span>}
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  {x.id} · {x.createdBy} · {new Date(x.createdAt).toLocaleString('vi-VN')}
                </span>
              </button>
              {x.photoDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={x.photoDataUrl} alt={`Ảnh ${x.title}`} loading="lazy" className="mt-2 max-h-56 rounded-xl lg:max-h-72" />
              )}
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => p.onTogglePunch(x)} className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50">
                  {x.status === 'OPEN' ? 'Đóng punch' : 'Mở lại'}
                </button>
                <button type="button" onClick={() => p.onDeletePunch(x)} className="h-9 px-3 text-xs font-bold text-rose-700 underline">
                  Xoá
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <div className="space-y-3 lg:sticky lg:top-[76px] lg:col-span-5 lg:space-y-4">
        <section className={`${CARD} p-3.5 lg:p-4`}>
          <h2 className="text-[15px] font-bold text-slate-950">Xuất hồ sơ &amp; Chia sẻ</h2>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button type="button" disabled={!p.data} onClick={() => p.data && openReport(p.data, 'P02').catch((e: unknown) => setMsg(`Không tạo được báo cáo: ${e instanceof Error ? e.message : ''}`))} className={`${btn} bg-[#0F1E3A] text-white hover:bg-slate-800`}>
              <Printer className="h-4 w-4" /> Báo cáo P02-A
            </button>
            <button type="button" disabled={!p.data} onClick={() => p.data && openReport(p.data, 'P05').catch((e: unknown) => setMsg(`Không tạo được báo cáo: ${e instanceof Error ? e.message : ''}`))} className={`${btn} bg-[#0F1E3A] text-white hover:bg-slate-800`}>
              <Printer className="h-4 w-4" /> Báo cáo P05-A
            </button>
            <button
              type="button"
              disabled={!p.data}
              onClick={() => {
                setMsg('Đang tạo file Excel…');
                exportExcel(p.data!)
                  .then(() => setMsg('Đã tạo file Excel.'))
                  .catch((e: unknown) => setMsg(`Không tạo được Excel: ${e instanceof Error ? e.message : ''}`));
              }}
              className={`${btn} border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100`}
            >
              <FileSpreadsheet className="h-4 w-4" /> Xuất Excel
            </button>
            <button type="button" disabled={!p.data} onClick={p.onShare} className={`${btn} border border-slate-200 bg-white text-slate-800 hover:bg-slate-50`}>
              <Share2 className="h-4 w-4" /> Gói .qcpack
            </button>
          </div>
          <button
            type="button"
            onClick={p.onShareLink}
            data-testid="share-link-btn"
            className={`${btn} mt-2 w-full border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100`}
          >
            <Link2 className="h-4 w-4" /> Gửi link app cho đội
          </button>
          {msg && (
            <p className="mt-2 text-xs font-semibold text-slate-700" role="status">
              {msg}
            </p>
          )}
        </section>

        <section className={`${CARD} p-3.5 lg:p-4`}>
          <h2 className="text-[15px] font-bold text-slate-950">Người kiểm</h2>
          <label className="mt-2 block text-xs font-bold text-slate-700">
            Họ tên (ghi vào từng vị trí đã kiểm)
            <input defaultValue={p.settings.inspectorName} onBlur={(e) => p.onSettings({ ...p.settings, inspectorName: e.target.value.trim() })} className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal" />
          </label>
          <label className="mt-2.5 block text-xs font-bold text-slate-700">
            Đơn vị
            <input defaultValue={p.settings.companyName} onBlur={(e) => p.onSettings({ ...p.settings, companyName: e.target.value.trim() })} className="mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal" />
          </label>
        </section>

        <section className={`${CARD} p-3.5 lg:p-4`}>
          <h2 className="text-[15px] font-bold text-slate-950">Đối chiếu mô hình 3D (cần mạng)</h2>
          <p className="mt-0.5 text-xs text-slate-600">Mở riêng bản đồ 3D theo gói test để kiểm tra từng ISO, spool, support, valve và fitting nhỏ.</p>
          <div className="mt-2.5">
            <button type="button" onClick={p.onMap3d} className={`${btn} w-full border border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100`}>
              <Box className="h-4.5 w-4.5" /> Mở Map 3D theo gói
            </button>
          </div>
        </section>

        <DriveSyncCard
          session={p.driveSession}
          prefs={p.drivePrefs}
          manifest={p.driveManifest}
          online={p.online}
          hasActivePack={Boolean(p.data?.pack)}
          activePackNo={p.data?.pack.cover.testPackNo}
          unsyncedLocalCount={p.unsyncedLocalCount}
          syncingText={p.driveBusyText}
          syncError={p.driveError}
          lastSyncedAt={p.driveLastSyncedAt}
          authBusy={p.driveAuthBusy}
          onLogin={p.onDriveLogin}
          onPrefs={p.onDrivePrefs}
          onSyncNow={p.onDriveSyncNow}
          onUploadActive={p.onDriveUploadActive}
          onUploadAllLocal={p.onDriveUploadAllLocal}
          onLogout={p.onDriveLogout}
        />

        <Fold title="Cài đặt nâng cao">
          {(
            [
              ['geminiApiKey', 'Gemini API key (chỉ lưu trên máy này)', 'password'],
              ['geminiModel', 'Model Gemini', 'text'],
              ['map3dBaseUrl', 'Địa chỉ Map 3D', 'url'],
            ] as const
          ).map(([k, l, t]) => (
            <label key={k} className="mt-2 block text-xs font-bold text-slate-700">
              {l}
              <input type={t} autoComplete="off" defaultValue={p.settings[k]} onBlur={(e) => p.onSettings({ ...p.settings, [k]: e.target.value.trim() })} className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal" />
            </label>
          ))}
        </Fold>

        {!p.installed && (
          <button type="button" onClick={p.onInstall} className={`${btn} w-full border-2 border-[#0F1E3A] bg-white text-[#0F1E3A] hover:bg-slate-50`}>
            Cài app vào màn hình chính
          </button>
        )}
      </div>
    </div>
  );
}
