'use client';

import React from 'react';
import {
  CheckCircle2,
  Download,
  FileCode2,
  Share,
  Smartphone,
  X,
} from 'lucide-react';

interface PwaInstallModalProps {
  open: boolean;
  onClose: () => void;
  isStandalone: boolean;
  canNativeInstall: boolean;
  onTriggerNativeInstall: () => void;
  onDownloadStandaloneHtml: () => void;
}

export default function PwaInstallModal({
  open,
  onClose,
  isStandalone,
  canNativeInstall,
  onTriggerNativeInstall,
  onDownloadStandaloneHtml,
}: PwaInstallModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-3 backdrop-blur-xs sm:items-center">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border-2 border-slate-800 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between bg-slate-900 px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold">Cài App PWA vào Điện Thoại</h3>
              <p className="text-[11px] text-slate-300">
                Mở toàn màn hình ngoài giàn / bãi không cần sóng mạng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 text-white"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-3 p-4 text-xs text-slate-800">
          {isStandalone ? (
            <div className="rounded-xl border border-emerald-400 bg-emerald-50 p-3 font-bold text-emerald-900">
              <CheckCircle2 className="mr-1.5 inline h-4 w-4 text-emerald-600" />
              Ứng dụng đang chạy ở chế độ PWA độc lập (Standalone App) trên thiết bị của bạn.
            </div>
          ) : (
            canNativeInstall && (
              <button
                type="button"
                onClick={onTriggerNativeInstall}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-md active:scale-[0.99]"
              >
                <Download className="h-5 w-5" /> Cài Đặt Ngay Lên Màn Hình Chính (1 Chạm)
              </button>
            )
          )}

          {/* iPhone / iPad Safari guide */}
          <div className="rounded-xl border border-sky-300 bg-sky-50 p-3">
            <div className="flex items-center gap-1.5 font-bold text-sky-950">
              <Share className="h-4 w-4 text-sky-700" />
              Trên iPhone / iPad (Trình duyệt Safari):
            </div>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-slate-800">
              <li>
                Mở link app trên <b>Safari</b> (không dùng trình duyệt trong Zalo).
              </li>
              <li>
                Bấm nút <b>Chia sẻ (Share — ô vuông có mũi tên hướng lên)</b> ở thanh dưới màn
                hình.
              </li>
              <li>
                Kéo xuống chọn <b>&ldquo;Thêm vào MH chính&rdquo; (Add to Home Screen)</b>.
              </li>
              <li>
                Bấm <b>&ldquo;Thêm&rdquo; (Add)</b> ở góc phải trên để tạo icon <b>Block B QC</b>.
              </li>
            </ol>
          </div>

          {/* Android guide */}
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3">
            <div className="font-bold text-emerald-950">
              Trên Android (Chrome / Edge / Samsung Internet):
            </div>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-slate-800">
              <li>
                Nếu chưa thấy nút <b>Cài Đặt Ngay</b> ở trên, bấm dấu <b>3 chấm (⋮)</b> góc phải
                trên trình duyệt Chrome.
              </li>
              <li>
                Chọn <b>&ldquo;Cài đặt ứng dụng&rdquo; (Install app)</b> hoặc{' '}
                <b>&ldquo;Thêm vào màn hình chính&rdquo;</b>.
              </li>
              <li>
                Bấm <b>Cài đặt (Install)</b> — App sẽ hoạt động Offline hoàn toàn sau lần mở đầu.
              </li>
            </ol>
          </div>

          {/* Standalone HTML option */}
          <div className="border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => {
                onDownloadStandaloneHtml();
                onClose();
              }}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border-2 border-slate-800 bg-slate-100 px-3 text-xs font-bold text-slate-950 hover:bg-slate-200"
            >
              <FileCode2 className="h-4 w-4 text-sky-700" />
              Hoặc Tải File HTML Độc Lập (.html) về máy dùng Offline
            </button>
            <p className="mt-1.5 text-center text-[11px] text-slate-500">
              File .html chứa sẵn gói Test Pack, P02-A/P05-A, Torque, Supports &amp; A12 — gửi
              thẳng qua Zalo/Email, mở bằng trình duyệt không cần cài đặt.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
