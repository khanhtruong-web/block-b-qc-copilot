'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileUp,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { renderPdfPageToCanvas } from '@/lib/pdf-parser';

interface PdfPageViewerModalProps {
  open: boolean;
  onClose: () => void;
  pdfBuffer: ArrayBuffer | null;
  pageNumber: number;
  totalPages: number;
  initialQuery?: string;
  onPageChange: (page: number) => void;
  onAttachPdfFile: (file: File) => void;
}

export default function PdfPageViewerModal({
  open,
  onClose,
  pdfBuffer,
  pageNumber,
  totalPages,
  initialQuery = '',
  onPageChange,
  onAttachPdfFile,
}: PdfPageViewerModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [scale, setScale] = useState(1.4);
  const [query, setQuery] = useState(initialQuery);
  const [matchCount, setMatchCount] = useState(0);
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    if (!open || !pdfBuffer || !canvasRef.current) return;
    let cancelled = false;
    const canvasEl = canvasRef.current;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setRendering(true);
      renderPdfPageToCanvas(pdfBuffer, pageNumber, canvasEl, scale, query)
        .then((res) => {
          if (!cancelled) setMatchCount(res.matchCount);
        })
        .catch(() => {
          if (!cancelled) setMatchCount(0);
        })
        .finally(() => {
          if (!cancelled) setRendering(false);
        });
    });
    return () => {
      cancelled = true;
    };
  }, [open, pdfBuffer, pageNumber, scale, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 text-white">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 bg-slate-900 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="rounded bg-amber-500 px-2 py-1 text-xs font-bold text-slate-950">
            TRANG {pageNumber}/{totalPages}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onPageChange(Math.max(1, pageNumber - 1))}
              disabled={pageNumber <= 1}
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800 text-white disabled:opacity-40"
              aria-label="Trang trước"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => onPageChange(Math.min(totalPages, pageNumber + 1))}
              disabled={pageNumber >= totalPages}
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800 text-white disabled:opacity-40"
              aria-label="Trang sau"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.7, Number((s - 0.3).toFixed(1))))}
            className="flex h-10 items-center gap-1 rounded-lg bg-slate-800 px-2.5 text-xs font-bold"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[44px] text-center text-xs font-bold">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(3.0, Number((s + 0.3).toFixed(1))))}
            className="flex h-10 items-center gap-1 rounded-lg bg-slate-800 px-2.5 text-xs font-bold"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="ml-1 flex h-10 items-center gap-1 rounded-lg bg-red-600 px-3 text-xs font-bold text-white"
          >
            <X className="h-4 w-4" /> Đóng
          </button>
        </div>
      </div>

      {/* Highlight Search Bar */}
      <div className="flex items-center gap-2 border-b border-slate-800 bg-slate-900/90 px-3 py-2">
        <Search className="h-4 w-4 shrink-0 text-amber-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tô sáng Tag trên bản vẽ (VD: VB-80044, SPYS-8009, RLMU)..."
          className="h-9 flex-1 rounded-lg border border-slate-700 bg-slate-800 px-3 text-sm text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
        />
        {query.trim().length >= 2 && (
          <span className="rounded bg-amber-500/20 px-2 py-1 text-xs font-bold text-amber-300">
            {matchCount} khớp
          </span>
        )}
      </div>

      {/* Canvas Container */}
      <div className="flex-1 overflow-auto p-3">
        {!pdfBuffer ? (
          <div className="mx-auto mt-10 max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 text-center">
            <p className="text-base font-bold text-amber-400">
              Đang dùng dữ liệu mẫu bóc sẵn (chưa đính kèm file PDF gốc)
            </p>
            <p className="mt-2 text-sm text-slate-300">
              Để soi phóng to bản vẽ P&ID / ISO gốc tại trang {pageNumber} và tô sáng Tag trực tiếp,
              hãy chọn file PDF Test Pack trên máy của bạn:
            </p>
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onAttachPdfFile(f);
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950"
            >
              <FileUp className="h-5 w-5" /> Nạp file PDF để soi trang #{pageNumber}
            </button>
          </div>
        ) : (
          <div className="relative inline-block min-w-full text-center">
            {rendering && (
              <div className="mb-2 inline-block rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-slate-950">
                Đang dựng hình trang {pageNumber}...
              </div>
            )}
            <canvas
              ref={canvasRef}
              className="mx-auto rounded-lg bg-white shadow-2xl"
            />
          </div>
        )}
      </div>
    </div>
  );
}
