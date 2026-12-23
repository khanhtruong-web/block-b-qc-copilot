'use client';

import { ChevronLeft, ChevronRight, Maximize2, Minus, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import DrawingCanvas, { DrawingHandle } from '@/components/iso/DrawingCanvas';
import { ToolButton } from '@/components/ui';
import { PageImage, StdLibrary, stdPack } from '@/lib/db';
import { ensurePage } from '@/lib/prepare';
import type { StdDoc } from '@/lib/lookup';

interface Props {
  std: StdLibrary;
  doc: StdDoc;
  page: number;
  onPage: (n: number) => void;
  onClose: () => void;
}

/** Xem trang của Pipe Support Standard hoặc Piping Material Specification đã nạp vào máy */
export default function StdViewer({ std, doc, page, onPage, onClose }: Props) {
  const draw = useRef<DrawingHandle>(null);
  const [state, setState] = useState<{ page: number; image?: PageImage; error?: string } | null>(null);
  const total = (doc === 'SUP' ? std.sup : std.pms)?.pages ?? 1;
  const chapters: { label: string; page: number; pages: number[] }[] =
    doc === 'SUP'
      ? Object.entries(std.sup?.index ?? {}).map(([c, e]) => ({ label: `${c} – ${e.title}`, page: e.pages[0], pages: e.pages }))
      : Object.values(std.pms?.classes ?? {}).map((c) => ({ label: `Class ${c.code} – ${c.material}`, page: c.pages[0], pages: c.pages }));
  const at = chapters.find((c) => c.pages.includes(page));

  useEffect(() => {
    let dead = false;
    ensurePage(stdPack(doc), page, false)
      .then((r) => !dead && setState(r ? { page, image: r.image } : { page, error: 'Bản vẽ gốc chưa có trên máy này. Vào mục Gói, nạp file PDF của tài liệu chuẩn, hoặc nhận file .qcpack từ người đã nạp.' }))
      .catch((e: unknown) => !dead && setState({ page, error: e instanceof Error ? e.message : 'Không mở được trang' }));
    return () => {
      dead = true;
    };
  }, [doc, page]);

  const image = state?.page === page ? state.image : undefined;
  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-slate-900" data-testid="std-viewer">
      <header className="flex items-center gap-1 px-1 pt-[calc(6px+env(safe-area-inset-top))] pb-1.5 text-white">
        <button type="button" onClick={onClose} aria-label="Đóng tài liệu chuẩn" className="flex h-12 w-12 shrink-0 items-center justify-center">
          <X className="h-6 w-6" />
        </button>
        <select value={at?.page ?? ''} onChange={(e) => onPage(Number(e.target.value))} aria-label="Chọn bản vẽ chuẩn" className="h-12 min-w-0 flex-1 rounded-lg border border-slate-500 bg-slate-800 px-2 text-sm font-bold">
          {!at && <option value="">Trang {page}</option>}
          {chapters.map((c) => (
            <option key={c.label} value={c.page}>
              {c.label}
            </option>
          ))}
        </select>
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Trang trước" className="flex h-12 w-11 items-center justify-center disabled:opacity-30">
          <ChevronLeft className="h-6 w-6" />
        </button>
        <span className="text-xs tabular-nums">{page}</span>
        <button type="button" disabled={page >= total} onClick={() => onPage(page + 1)} aria-label="Trang sau" className="flex h-12 w-11 items-center justify-center disabled:opacity-30">
          <ChevronRight className="h-6 w-6" />
        </button>
      </header>
      <div className="relative min-h-0 flex-1 bg-slate-300">
        {image ? (
          <DrawingCanvas ref={draw} image={image} markers={[]} onTap={() => undefined} label={at?.label ?? `Trang ${page}`} />
        ) : (
          <p className="absolute inset-x-6 top-1/3 rounded-lg bg-white p-4 text-center text-sm font-bold" role="status">
            {state?.page === page && state.error ? state.error : 'Đang dựng bản vẽ chuẩn…'}
          </p>
        )}
        <div className="absolute right-2 bottom-[calc(12px+env(safe-area-inset-bottom))] flex flex-col gap-2">
          <ToolButton label="Phóng to" onClick={() => draw.current?.zoomBy(1.7)}>
            <Plus className="h-6 w-6" />
          </ToolButton>
          <ToolButton label="Thu nhỏ" onClick={() => draw.current?.zoomBy(1 / 1.7)}>
            <Minus className="h-6 w-6" />
          </ToolButton>
          <ToolButton label="Xem cả trang" onClick={() => draw.current?.fit()}>
            <Maximize2 className="h-6 w-6" />
          </ToolButton>
        </div>
      </div>
    </div>
  );
}
