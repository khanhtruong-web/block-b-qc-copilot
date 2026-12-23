'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Waves, X } from 'lucide-react';
import { buildPidExplorerHashUrl } from '@/lib/map3d-utils';
import { PidExplorerTarget } from '@/types/qc';

interface PidExplorerDrawerProps {
  open: boolean;
  onClose: () => void;
  baseUrl: string;
  target: PidExplorerTarget | null;
  packNo: string;
}

export default function PidExplorerDrawer({
  open,
  onClose,
  baseUrl,
  target,
  packNo,
}: PidExplorerDrawerProps) {
  const [mode, setMode] = useState<'both' | 'hydro' | 'subsys'>(target?.mode || 'both');
  const [copied, setCopied] = useState(false);

  const searchToken = target?.eq || target?.dwg || target?.tp || packNo;
  const iframeUrl = buildPidExplorerHashUrl(
    baseUrl,
    {
      tp: target?.tp ?? (packNo || undefined),
      subsys: target?.subsys,
      dwg: target?.dwg,
      eq: target?.eq,
      mode,
    },
    1
  );

  useEffect(() => {
    if (!open || !searchToken) return;
    navigator.clipboard
      ?.writeText(searchToken)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
      })
      .catch(() => setCopied(false));
  }, [open, searchToken]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-slate-950/80 backdrop-blur-xs">
      <div className="mt-6 flex flex-1 flex-col overflow-hidden rounded-t-2xl border-t-4 border-emerald-500 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-3 py-2.5 text-white">
          <div className="flex items-center gap-2">
            <Waves className="h-5 w-5 text-emerald-400" />
            <div>
              <div className="text-sm font-bold leading-tight">
                CPPT P&amp;ID Markup &amp; Hydrotest Explorer
              </div>
              <div className="text-[11px] text-slate-300">
                Đang mở:{' '}
                <span className="font-bold text-amber-300">{searchToken || 'All P&IDs'}</span>
                {target?.dwg && target.dwg !== searchToken ? ` • ${target.dwg}` : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'both', label: 'Both' },
                { id: 'hydro', label: 'Hydrotest' },
                { id: 'subsys', label: 'Flow Subsys' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`h-9 rounded-lg px-2.5 text-xs font-bold ${
                  mode === m.id
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-200'
                }`}
              >
                {m.label}
              </button>
            ))}

            {searchToken && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(searchToken).catch(() => undefined);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2500);
                }}
                className="flex h-9 items-center gap-1 rounded-lg bg-slate-800 px-2.5 text-xs font-bold text-white"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                {copied ? 'Đã copy' : 'Copy'}
              </button>
            )}

            <a
              href={iframeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-bold text-white"
            >
              <ExternalLink className="h-4 w-4" /> Tab mới
            </a>

            <button
              type="button"
              onClick={onClose}
              className="flex h-9 items-center gap-1 rounded-lg bg-red-600 px-2.5 text-xs font-bold text-white"
            >
              <X className="h-4 w-4" /> Đóng
            </button>
          </div>
        </div>

        {/* Helper Banner */}
        <div className="border-b border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-950">
          Chế độ tương tác P&amp;ID: Bật <b>Both</b> để xem cả ranh giới Hydrotest &amp; hiệu ứng
          dòng chảy SCADA Flow; dùng nút <b>Cross-Check Original</b> để soi bản tô đỏ gốc.
        </div>

        {/* Live Iframe */}
        <div className="relative flex-1 bg-slate-900">
          <iframe
            key={iframeUrl}
            src={iframeUrl}
            title="CPPT P&ID Markup Explorer"
            className="h-full w-full border-0"
            allow="clipboard-read; clipboard-write; fullscreen"
          />
        </div>
      </div>
    </div>
  );
}
