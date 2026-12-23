'use client';

import React, { useEffect, useState } from 'react';
import { Check, ClipboardList, Copy, ExternalLink, X } from 'lucide-react';

interface OpsFindingsDrawerProps {
  open: boolean;
  onClose: () => void;
  baseUrl: string;
  targetCode?: string;
}

export default function OpsFindingsDrawer({
  open,
  onClose,
  baseUrl,
  targetCode = '',
}: OpsFindingsDrawerProps) {
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<'summary' | 'home'>('summary');

  const cleanOrigin = (baseUrl || 'https://ops-findings-app.vercel.app/').replace(/\?.*$/, '').replace(/\/+$/, '');
  const iframeUrl = viewMode === 'summary' ? `${cleanOrigin}/?tab=summary` : `${cleanOrigin}/`;

  useEffect(() => {
    if (!open || !targetCode) return;
    navigator.clipboard
      ?.writeText(targetCode)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 3500);
      })
      .catch(() => setCopied(false));
  }, [open, targetCode]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-slate-950/80 backdrop-blur-xs">
      <div className="mt-6 flex flex-1 flex-col overflow-hidden rounded-t-2xl border-t-4 border-amber-400 bg-white shadow-2xl">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-3 py-2.5 text-white">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-amber-400" />
            <div>
              <div className="text-sm font-bold leading-tight">
                OPS Findings &amp; Action Tracking
              </div>
              <div className="text-xs text-slate-300">
                {targetCode ? (
                  <>
                    Mã tra cứu:{' '}
                    <span className="font-bold text-amber-300">{targetCode}</span>
                  </>
                ) : (
                  'Theo dõi Finding & Action hỗ trợ Pipe Supports Block B'
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode('summary')}
              className={`h-11 rounded-lg px-2.5 text-xs font-bold ${
                viewMode === 'summary'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800 text-slate-200'
              }`}
            >
              Summary
            </button>
            <button
              type="button"
              onClick={() => setViewMode('home')}
              className={`h-11 rounded-lg px-2.5 text-xs font-bold ${
                viewMode === 'home'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800 text-slate-200'
              }`}
            >
              Trang chính
            </button>
            {targetCode && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(targetCode).catch(() => undefined);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2500);
                }}
                className="flex h-11 items-center gap-1 rounded-lg bg-slate-800 px-2.5 text-xs font-bold text-white"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                {copied ? 'Đã copy!' : 'Copy mã'}
              </button>
            )}
            <a
              href={iframeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 items-center gap-1 rounded-lg bg-amber-500 px-2.5 text-xs font-bold text-slate-950"
            >
              <ExternalLink className="h-4 w-4" /> Tab mới
            </a>
            <button
              type="button"
              onClick={onClose}
              className="flex h-11 items-center gap-1 rounded-lg bg-red-600 px-2.5 text-xs font-bold text-white"
            >
              <X className="h-4 w-4" /> Đóng
            </button>
          </div>
        </div>

        {/* Tip banner */}
        <div className="border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950">
          {targetCode ? (
            <>
              Đã copy sẵn mã <span className="font-bold underline">{targetCode}</span> — chạm vào ô
              tìm kiếm trên OPS Findings rồi chọn Dán (Paste) để kiểm tra lỗi / action lịch sử. Nếu
              cần đăng nhập Google, hãy bấm &ldquo;Tab mới&rdquo;.
            </>
          ) : (
            'Tra cứu trực tiếp danh sách OPS Findings & Action Tracking cho hạng mục Pipe Support / Piping ngoài bãi.'
          )}
        </div>

        {/* Live iframe */}
        <div className="relative flex-1 bg-slate-100">
          <iframe
            key={iframeUrl}
            src={iframeUrl}
            title="OPS Findings and Action Tracking"
            className="h-full w-full border-0"
            allow="clipboard-read; clipboard-write; fullscreen"
          />
        </div>
      </div>
    </div>
  );
}
