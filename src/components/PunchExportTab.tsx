'use client';

import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Plus,
  Printer,
  Settings,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  exportJsonBackup,
  exportPunchAndFlangeExcel,
  openPrintableChecksheetReport,
} from '@/lib/export-utils';
import { AppSettings, CheckItemState, PunchItem, TestPackData } from '@/types/qc';

interface PunchExportTabProps {
  pack: TestPackData | null;
  checkStates: Record<string, CheckItemState>;
  punches: PunchItem[];
  settings: AppSettings;
  isStandalone: boolean;
  onUpdateSettings: (s: AppSettings) => void;
  onAddPunch: () => void;
  onTogglePunchStatus: (id: string) => void;
  onDeletePunch: (id: string) => void;
  onImportBackupJson: (file: File) => void;
  onOpenPdfPage: (page: number, query?: string) => void;
  onDownloadHtml: () => void;
  onOpenInstallPwa: () => void;
  onOpenOpsFindings: (code: string) => void;
}

export default function PunchExportTab({
  pack,
  checkStates,
  punches,
  settings,
  isStandalone,
  onUpdateSettings,
  onAddPunch,
  onTogglePunchStatus,
  onDeletePunch,
  onImportBackupJson,
  onOpenPdfPage,
  onDownloadHtml,
  onOpenInstallPwa,
  onOpenOpsFindings,
}: PunchExportTabProps) {
  const backupRef = useRef<HTMLInputElement | null>(null);
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'OPEN' | 'CLOSED'>('ALL');
  const [showKey, setShowKey] = useState(false);

  const visiblePunches = punches.filter((p) => {
    if (filterStatus === 'OPEN') return p.status === 'OPEN';
    if (filterStatus === 'CLOSED') return p.status === 'CLOSED';
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Export Deliverables Card */}
      <div className="rounded-2xl border-2 border-slate-800 bg-white p-4 shadow-sm">
        <h2 className="text-base font-bold text-slate-950">
          Xuất Hồ Sơ Nghiệm Thu (Font Arial Chuẩn Dự Án)
        </h2>
        <p className="mt-0.5 text-xs text-slate-600">
          Xuất báo cáo P02-A / P05-A PDF, bảng Excel Punch List &amp; Flange, hoặc file JSON chia sẻ
          nhanh qua Zalo/Teams giữa các Inspector ngoài bãi.
        </p>

        {!pack ? (
          <div className="mt-3 rounded-xl bg-amber-50 p-3 text-xs font-bold text-amber-900">
            Vui lòng chọn hoặc nạp một gói Test Pack ở tab [1. Test Pack] để kích hoạt chức năng
            xuất báo cáo.
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() =>
                openPrintableChecksheetReport(
                  pack,
                  'P02-A',
                  checkStates,
                  punches,
                  settings.inspectorName,
                  settings.companyName
                )
              }
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white"
            >
              <Printer className="h-4 w-4 text-sky-400" /> Xuất Checksheet P02-A (PDF Arial)
            </button>

            <button
              type="button"
              onClick={() =>
                openPrintableChecksheetReport(
                  pack,
                  'P05-A',
                  checkStates,
                  punches,
                  settings.inspectorName,
                  settings.companyName
                )
              }
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white"
            >
              <Printer className="h-4 w-4 text-emerald-400" /> Xuất Checksheet P05-A (PDF Arial)
            </button>

            <button
              type="button"
              onClick={() => exportPunchAndFlangeExcel(pack, punches, checkStates)}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-3 text-xs font-bold text-white"
            >
              <FileSpreadsheet className="h-4 w-4" /> Xuất Excel (.xlsx) Punch &amp; Flange
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => exportJsonBackup(pack, checkStates, punches)}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border-2 border-slate-300 bg-white px-2 text-xs font-bold text-slate-900"
              >
                <Download className="h-4 w-4" /> Xuất JSON
              </button>
              <button
                type="button"
                onClick={() => backupRef.current?.click()}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border-2 border-slate-300 bg-white px-2 text-xs font-bold text-slate-900"
              >
                <Upload className="h-4 w-4" /> Nhập JSON
              </button>
              <input
                ref={backupRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportBackupJson(f);
                }}
              />
            </div>

            <button
              type="button"
              onClick={onDownloadHtml}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-sky-700 px-3 text-xs font-bold text-white sm:col-span-2"
            >
              <FileCode2 className="h-4 w-4" /> Tải App HTML Độc Lập (.html) — Mở Offline trên
              Điện thoại / PC
            </button>

            <a
              href="/block-b-qc-standalone.html"
              download="BlockB_QC_Copilot_Standalone.html"
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-900"
            >
              <Download className="h-4 w-4 text-sky-700" /> Tải bản HTML Tổng hợp (2 Gói Mẫu)
            </a>

            <button
              type="button"
              onClick={() => onOpenOpsFindings(pack.cover.testPackNo)}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-3 text-xs font-bold text-slate-950"
            >
              <ClipboardList className="h-4 w-4" /> Mở OPS Findings &amp; Action Tracking
            </button>

            {!isStandalone && (
              <button
                type="button"
                onClick={onOpenInstallPwa}
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white sm:col-span-2"
              >
                <Smartphone className="h-4 w-4" /> Cài App PWA vào Màn Hình Chính (Android / iPhone)
              </button>
            )}
          </div>
        )}
      </div>

      {/* Punch List Section */}
      <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-950">
              Danh sách Punch List ({punches.length})
            </h3>
            <p className="text-[11px] text-slate-600">
              Open: {punches.filter((p) => p.status === 'OPEN').length} • Closed:{' '}
              {punches.filter((p) => p.status === 'CLOSED').length}
            </p>
          </div>
          <button
            type="button"
            disabled={!pack}
            onClick={onAddPunch}
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-red-600 px-3 text-xs font-bold text-white disabled:opacity-40"
          >
            <Plus className="h-4 w-4" /> Tạo Punch Mới
          </button>
        </div>

        <div className="mt-2.5 flex gap-1.5">
          {(['ALL', 'OPEN', 'CLOSED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                filterStatus === st
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-300 bg-white text-slate-700'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="mt-3 space-y-2.5">
          {visiblePunches.length === 0 ? (
            <div className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
              Chưa có mục Punch List nào trong bộ lọc này.
            </div>
          ) : (
            visiblePunches.map((p) => (
              <div
                key={p.id}
                className={`rounded-xl border-2 p-3 text-xs ${
                  p.status === 'OPEN'
                    ? 'border-red-500 bg-red-50/50'
                    : 'border-emerald-500 bg-emerald-50/40'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span
                      className={`mr-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold text-white ${
                        p.category === 'A' ? 'bg-red-700' : 'bg-amber-600'
                      }`}
                    >
                      CAT {p.category}
                    </span>
                    <span className="font-bold text-slate-950">{p.title}</span>
                    <div className="mt-0.5 text-[11px] text-slate-600">
                      {[p.id, p.isoDrawing, p.lineNo, p.tagNo].filter(Boolean).join(' • ')}
                    </div>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                      p.status === 'OPEN'
                        ? 'bg-red-100 text-red-900'
                        : 'bg-emerald-100 text-emerald-900'
                    }`}
                  >
                    {p.status}
                  </span>
                </div>

                <p className="mt-1.5 text-slate-800">{p.description}</p>

                {p.photoDataUrl && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={p.photoDataUrl}
                    alt={p.id}
                    className="mt-2 max-h-44 w-full rounded-lg border border-slate-300 object-cover"
                  />
                )}

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onTogglePunchStatus(p.id)}
                    className={`flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold ${
                      p.status === 'OPEN'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-500 text-slate-950'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {p.status === 'OPEN' ? 'Đóng Punch' : 'Mở lại'}
                  </button>
                  {p.sourcePage && (
                    <button
                      type="button"
                      onClick={() => onOpenPdfPage(p.sourcePage!, p.tagNo || p.lineNo)}
                      className="flex min-h-[38px] items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-[11px] font-bold text-white"
                    >
                      <FileText className="h-3.5 w-3.5" /> Tr.{p.sourcePage}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeletePunch(p.id)}
                    className="flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-bold text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Xóa
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Settings & Gemini API Key */}
      <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <Settings className="h-5 w-5 text-slate-800" />
          <h3 className="text-sm font-bold text-slate-950">
            Cài đặt Inspector, Gemini AI Online &amp; Map 3D
          </h3>
        </div>

        <div className="mt-3 space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-slate-700">Tên Inspector</label>
              <input
                type="text"
                value={settings.inspectorName}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, inspectorName: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-slate-300 px-3"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-700">Công ty / Nhà thầu</label>
              <input
                type="text"
                value={settings.companyName}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, companyName: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-slate-300 px-3"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 font-bold text-slate-700">
              <KeyRound className="h-4 w-4 text-sky-700" /> Gemini API Key (Lưu trên máy bạn để bật
              AI Online đọc P&amp;ID/ISO)
            </label>
            <div className="flex gap-2">
              <input
                type={showKey ? 'text' : 'password'}
                value={settings.geminiApiKey}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, geminiApiKey: e.target.value })
                }
                placeholder="AIza... (Hoặc cấu hình GEMINI_API_KEY trên Vercel Env)"
                className="h-10 flex-1 rounded-xl border border-slate-300 px-3"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="rounded-xl border border-slate-300 px-3 font-bold"
              >
                {showKey ? 'Ẩn' : 'Hiện'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-slate-700">Model Gemini AI</label>
              <select
                value={settings.geminiModel}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, geminiModel: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 font-bold"
              >
                <option value="gemini-2.5-flash">gemini-2.5-flash (Nhanh, Multimodal)</option>
                <option value="gemini-2.5-pro">gemini-2.5-pro (Đọc bản vẽ phức tạp)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-700">URL Map 3D Piping</label>
              <input
                type="url"
                value={settings.map3dBaseUrl}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, map3dBaseUrl: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-slate-300 px-3"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-bold text-slate-700">
                URL OPS Findings &amp; Action Tracking
              </label>
              <input
                type="url"
                value={settings.opsFindingsUrl}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, opsFindingsUrl: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-slate-300 px-3"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
