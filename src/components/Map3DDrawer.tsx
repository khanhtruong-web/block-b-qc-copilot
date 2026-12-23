'use client';

import React, { useEffect, useState } from 'react';
import { Box, Check, Copy, ExternalLink, X } from 'lucide-react';

interface Map3DDrawerProps {
  open: boolean;
  onClose: () => void;
  baseUrl: string;
  targetCode: string;
  packNo: string;
}

export default function Map3DDrawer({
  open,
  onClose,
  baseUrl,
  targetCode,
  packNo,
}: Map3DDrawerProps) {
  const [copied, setCopied] = useState(false);

  const searchToken = targetCode || packNo;
  const cleanBase = baseUrl.replace(/\?.*$/, '');
  const iframeUrl = `${cleanBase}?pack=${encodeURIComponent(packNo)}&line=${encodeURIComponent(
    searchToken
  )}`;

  useEffect(() => {
    if (!open || !searchToken) return;
    navigator.clipboard
      ?.writeText(searchToken)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 3500);
      })
      .catch(() => setCopied(false));
  }, [open, searchToken]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/80 backdrop-blur-xs">
      <div className="mt-6 flex flex-1 flex-col overflow-hidden rounded-t-2xl border-t-4 border-sky-500 bg-white shadow-2xl">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-3 py-2.5 text-white">
          <div className="flex items-center gap-2">
            <Box className="h-5 w-5 text-sky-400" />
            <div>
              <div className="text-sm font-bold leading-tight">Map 3D Piping Block B</div>
              <div className="text-[11px] text-slate-300">
                Mã cần tìm: <span className="font-bold text-amber-300">{searchToken}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(searchToken).catch(() => undefined);
                setCopied(true);
                setTimeout(() => setCopied(false), 2500);
              }}
              className="flex h-10 items-center gap-1 rounded-lg bg-slate-800 px-3 text-xs font-bold text-white"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Đã copy mã!' : 'Copy mã'}
            </button>
            <a
              href={iframeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-10 items-center gap-1 rounded-lg bg-sky-600 px-3 text-xs font-bold text-white"
            >
              <ExternalLink className="h-4 w-4" /> Tab mới
            </a>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 items-center gap-1 rounded-lg bg-red-600 px-3 text-xs font-bold text-white"
            >
              <X className="h-4 w-4" /> Đóng
            </button>
          </div>
        </div>

        {/* Clipboard Toast */}
        <div className="border-b border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900">
          Mẹo nhanh trên điện thoại: App đã tự copy mã <span className="font-bold underline">{searchToken}</span> vào bộ nhớ tạm — chạm ô tìm kiếm trên Map 3D và bấm Dán (Paste). Nếu WebGL nặng, bấm nút &ldquo;Tab mới&rdquo;.
        </div>

        {/* Live 3D Map Frame */}
        <div className="relative flex-1 bg-slate-100">
          <iframe
            src={iframeUrl}
            title="Block B 3D Piping Map"
            className="h-full w-full border-0"
            allow="clipboard-read; clipboard-write; fullscreen"
          />
        </div>
      </div>
    </div>
  );
}
