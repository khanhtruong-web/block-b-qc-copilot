'use client';

import { X } from 'lucide-react';

interface Props {
  canInstall: boolean;
  onInstall: () => void;
  onClose: () => void;
}

export default function PwaInstallModal({ canInstall, onInstall, onClose }: Props) {
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/75 sm:items-center" role="dialog" aria-modal="true" aria-label="Cài app">
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-xl bg-white pb-[max(16px,env(safe-area-inset-bottom))] sm:rounded-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pl-4">
          <h2 className="text-lg font-bold">Cài app vào màn hình chính</h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-13 w-13 items-center justify-center">
            <X className="h-6 w-6" />
          </button>
        </div>
        <div className="space-y-4 px-4 pt-3 text-base">
          <p>Cài xong app mở toàn màn hình, chạy khi mất mạng, và điện thoại không tự xoá dữ liệu kiểm.</p>
          {canInstall && (
            <button type="button" onClick={onInstall} className="h-14 w-full rounded-lg bg-sky-900 font-bold text-white">
              Cài ngay
            </button>
          )}
          <div>
            <h3 className="font-bold">iPhone, iPad</h3>
            <ol className="mt-1 list-decimal space-y-1 pl-5">
              <li>Mở link bằng Safari, không mở trong Zalo.</li>
              <li>Bấm nút Chia sẻ (ô vuông có mũi tên lên).</li>
              <li>Chọn “Thêm vào MH chính”, bấm “Thêm”.</li>
            </ol>
          </div>
          <div>
            <h3 className="font-bold">Android</h3>
            <ol className="mt-1 list-decimal space-y-1 pl-5">
              <li>Mở link bằng Chrome, bấm dấu ba chấm.</li>
              <li>Chọn “Cài đặt ứng dụng” hoặc “Thêm vào màn hình chính”.</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
