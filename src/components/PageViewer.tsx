'use client';

import { ChevronLeft, ChevronRight, Maximize2, Minus, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import DrawingCanvas, { CanvasMarker, DrawingHandle } from '@/components/iso/DrawingCanvas';
import { ToolButton } from '@/components/ui';
import { PageImage, getPdf } from '@/lib/db';
import { LOCK_TEXT, IsoSheet, Box, lockStateOf } from '@/lib/iso-parser';
import { isoKey } from '@/lib/iso-checks';
import { readPageText, sessionFor } from '@/lib/pdf-session';
import { ensurePage } from '@/lib/prepare';
import { PidExplorerTarget, TestPackData } from '@/types/qc';

interface Props {
  pack: TestPackData;
  sheets: IsoSheet[];
  page: number;
  query?: string;
  onPage: (n: number) => void;
  onIso: (iso: string, spotId?: string) => void;
  onPidFlow: (t: PidExplorerTarget) => void;
  onClose: () => void;
}

const GROUPS: { label: string; cats: string[] }[] = [
  { label: 'P&ID', cats: ['PID'] },
  { label: 'Biểu mẫu', cats: ['COVER', 'P02_A', 'P03_A', 'P04_A', 'P05_A'] },
  { label: 'P-05A siết bulong', cats: ['P05_A_BOLT'] },
  { label: 'Support', cats: ['SUPPORT_SPS', 'SUPPORT_STD'] },
  { label: 'P01-A', cats: ['P01_A'] },
  { label: 'Line list', cats: ['LINE_LIST'] },
  { label: 'ISO', cats: ['ISO'] },
  { label: 'Khác', cats: ['OTHER'] },
];

/** Xem các trang không phải ISO: P&ID (bấm được vào van), bản vẽ support, biểu mẫu */
export default function PageViewer({ pack, sheets, page, query, onPage, onIso, onPidFlow, onClose }: Props) {
  const draw = useRef<DrawingHandle>(null);
  const [loaded, setLoaded] = useState<{ page: number; image: PageImage } | null>(null);
  const [error, setError] = useState<{ page: number; text: string } | null>(null);
  const [found, setFound] = useState<{ key: string; boxes: Box[] }>({ key: '', boxes: [] });
  const [valve, setValve] = useState<string | null>(query && /^V/.test(query) ? query : null);
  const entry = pack.pageIndex.find((x) => x.pageNumber === page);
  const pid = pack.pids.find((x) => x.sourcePage === page);
  const image = loaded?.page === page ? loaded.image : null;
  const isIso = entry?.category === 'ISO';

  useEffect(() => {
    let dead = false;
    ensurePage(pack.id, page, isIso)
      .then((r) => {
        if (dead) return;
        if (r) setLoaded({ page, image: r.image });
        else setError({ page, text: 'Trang này chưa có ảnh. Nạp file PDF gốc trong mục Gói để mở.' });
      })
      .catch((e: unknown) => !dead && setError({ page, text: e instanceof Error ? e.message : 'Không mở được trang' }));
    return () => {
      dead = true;
    };
  }, [pack.id, page, isIso]);

  const key = `${page}|${query ?? ''}`;
  useEffect(() => {
    if (!query || !image) return;
    let dead = false;
    (async () => {
      const doc = await sessionFor(pack.id, () => getPdf(pack.id));
      if (!doc) return;
      const t = await readPageText(await doc.getPage(page));
      const flat = (s: string) => s.toUpperCase().replace(/[\s"-]/g, '');
      const q = flat(query);
      const boxes = t.toks.filter((k) => flat(k.s).includes(q)).map((k): Box => (Math.abs(k.a) < 3 ? [k.x - 2, k.y - k.h, k.x + k.w + 2, k.y + k.h * 0.3] : [k.x - k.h, k.y - k.w, k.x + k.h, k.y + k.h]));
      if (dead || !boxes.length) return;
      setFound({ key, boxes });
      draw.current?.focus(boxes[0], 2.4);
    })().catch(() => undefined);
    return () => {
      dead = true;
    };
  }, [query, image, pack.id, page, key]);

  const markers = useMemo<CanvasMarker[]>(
    () => (pid?.lockingValves ?? []).filter((v) => v.x !== undefined).map((v) => ({ id: v.tag, box: [v.x! - 24, v.y! - 8, v.x! + 24, v.y! + 8], status: 'NONE' })),
    [pid]
  );

  const v = pid?.lockingValves.find((x) => x.tag === valve);
  const onIsoSpots = useMemo(
    () => (valve ? sheets.flatMap((s) => s.spots.filter((q) => q.kind === 'VALVE' && q.tag?.replace(/^CPPT-/, '') === valve).map((q) => ({ s, q }))) : []),
    [valve, sheets]
  );

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-slate-900" data-testid="page-viewer">
      <header className="flex items-center gap-1 px-1 py-1.5 text-white">
        <button type="button" onClick={onClose} aria-label="Đóng trang" className="flex h-11 w-11 shrink-0 items-center justify-center">
          <X className="h-6 w-6" />
        </button>
        <select value={page} onChange={(e) => onPage(Number(e.target.value))} aria-label="Chọn trang" className="h-11 min-w-0 flex-1 rounded-lg border border-slate-500 bg-slate-800 px-2 text-sm font-bold">
          {GROUPS.map((g) => {
            const list = pack.pageIndex.filter((x) => g.cats.includes(x.category));
            return list.length ? (
              <optgroup key={g.label} label={`${g.label} (${list.length})`}>
                {list.map((x) => (
                  <option key={x.pageNumber} value={x.pageNumber}>
                    Tr.{x.pageNumber} {x.drawingNo || g.label}
                  </option>
                ))}
              </optgroup>
            ) : null;
          })}
        </select>
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Trang trước" className="flex h-11 w-10 items-center justify-center disabled:opacity-30">
          <ChevronLeft className="h-6 w-6" />
        </button>
        <button type="button" disabled={page >= pack.totalPages} onClick={() => onPage(page + 1)} aria-label="Trang sau" className="flex h-11 w-10 items-center justify-center disabled:opacity-30">
          <ChevronRight className="h-6 w-6" />
        </button>
      </header>
      <div className="relative min-h-0 flex-1 bg-slate-300">
        {image ? (
          <DrawingCanvas
            ref={draw}
            image={image}
            markers={markers}
            selectedId={valve}
            highlight={found.key === key ? found.boxes : []}
            insetBottom={v ? 170 : 0}
            onTap={(x, y, r) => {
              const hit = (pid?.lockingValves ?? [])
                .filter((q) => q.x !== undefined)
                .map((q) => ({ q, d: Math.hypot(q.x! - x, q.y! - y) }))
                .sort((a, b) => a.d - b.d)[0];
              setValve(hit && hit.d < r * 1.7 + 20 ? hit.q.tag : null);
            }}
            label={`Trang ${page} ${entry?.drawingNo ?? ''}`}
          />
        ) : (
          <p className="absolute inset-x-6 top-1/3 rounded-lg bg-white p-4 text-center text-sm font-bold" role="status">
            {error?.page === page ? error.text : 'Đang mở trang…'}
          </p>
        )}
        <div className="absolute top-2 right-2 flex flex-col gap-1.5">
            <ToolButton pinch label="Phóng to" onClick={() => draw.current?.zoomBy(1.7)}>
              <Plus className="h-5 w-5" />
            </ToolButton>
            <ToolButton pinch label="Thu nhỏ" onClick={() => draw.current?.zoomBy(1 / 1.7)}>
              <Minus className="h-5 w-5" />
            </ToolButton>
            <ToolButton label="Xem cả trang" onClick={() => draw.current?.fit()}>
              <Maximize2 className="h-5 w-5" />
            </ToolButton>
        </div>
        {pid && !v && (
          <button type="button" onClick={() => onPidFlow({ tp: pack.cover.testPackNo, dwg: pid.pidNo, mode: 'both' })} className="absolute bottom-3 left-3 h-11 rounded-lg bg-sky-900 px-3 text-sm font-bold text-white shadow-lg">
            Mở P&amp;ID Explorer (cần mạng)
          </button>
        )}
        {v && (
          <div className="absolute inset-x-0 bottom-0 rounded-t-xl bg-white p-3 text-sm shadow-xl">
            <p className="text-lg font-bold">
              {v.tag} – {v.state}
            </p>
            <p>{LOCK_TEXT[v.state]}</p>
            {onIsoSpots.length === 0 && <p className="mt-1 text-slate-700">Van này không có trên các ISO của gói.</p>}
            {onIsoSpots.map(({ s, q }) => {
              const st = lockStateOf(q);
              return (
                <div key={s.page} className="mt-2 flex items-center justify-between gap-2">
                  <span className={st && st !== v.state ? 'font-bold text-red-800' : ''}>
                    ISO {isoKey(s.isoDrawing)} ghi {st || 'không có trạng thái'}
                    {st && st !== v.state ? ' – KHÁC P&ID' : ''}
                  </span>
                  <button type="button" onClick={() => onIso(s.isoDrawing, q.id)} className="h-11 shrink-0 rounded-lg bg-sky-900 px-3 font-bold text-white">
                    Mở ISO
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
