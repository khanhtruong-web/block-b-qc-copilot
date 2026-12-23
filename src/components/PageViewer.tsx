'use client';

import { ChevronLeft, ChevronRight, Maximize2, Minus, Plus, X } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import BottomSheet, { HALF, PEEK_PX, Snap } from '@/components/BottomSheet';
import DrawingCanvas, { CanvasMarker, DrawingHandle } from '@/components/iso/DrawingCanvas';
import { ToolButton } from '@/components/ui';
import LookupPanel from '@/components/LookupPanel';
import PairRow from '@/components/PairRow';
import { PageImage } from '@/lib/db';
import { PackContext, isoKey } from '@/lib/iso-checks';
import { Box, IsoSheet, tokBox } from '@/lib/iso-parser';
import { LookupLink, LookupResult, StdDoc, flat, lookup, packTexts } from '@/lib/lookup';
import { tokenAt, unpack } from '@/lib/page-text';
import { PidCompare, PidPair, isBad } from '@/lib/pid-compare';
import { ensurePage, kindOf } from '@/lib/prepare';
import { PunchItem, TestPackData } from '@/types/qc';

interface Props {
  pack: TestPackData;
  sheets: IsoSheet[];
  ctx: PackContext;
  page: number;
  query?: string;
  onPage: (n: number, query?: string) => void;
  onStd: (doc: StdDoc, page: number) => void;
  onIso: (iso: string, spotId?: string) => void;
  /** link sang trang của gói khác trên máy */
  onFar: (page: number, packId: string) => void;
  /** đang xem trang của gói không phải gói đang kiểm */
  guest?: boolean;
  /** kết quả so ISO với P&ID của cả gói */
  cmp?: PidCompare | null;
  punches: PunchItem[];
  onCompare: (iso: string, pair?: string) => void;
  onPunch: (pair: PidPair) => void;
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

/** Xem các trang không phải ISO: P&ID, bản vẽ support, line list, biểu mẫu. Bấm vào chữ nào cũng tra chéo được. */
export default function PageViewer({ pack, sheets, ctx, page, query, onPage, onStd, onIso, onFar, guest, cmp, punches, onCompare, onPunch, onClose }: Props) {
  const draw = useRef<DrawingHandle>(null);
  const [loaded, setLoaded] = useState<{ page: number; image: PageImage } | null>(null);
  const [error, setError] = useState<{ page: number; text: string } | null>(null);
  const [found, setFound] = useState<{ key: string; boxes: Box[] }>({ key: '', boxes: [] });
  const [info, setInfo] = useState<{ page: number; result: LookupResult; box: Box } | null>(null);
  const [snap, setSnap] = useState<Snap>('HALF');
  /** các mục so đang mở: của thiết bị vừa chạm, hoặc mọi chỗ khác nhau trên tờ này */
  const [near, setNear] = useState<{ page: number; ids: string[]; on?: string } | null>(null);
  const entry = pack.pageIndex.find((x) => x.pageNumber === page);
  const pid = pack.pids.find((x) => x.sourcePage === page);
  const image = loaded?.page === page ? loaded.image : null;

  useEffect(() => {
    let dead = false;
    ensurePage(pack.id, page, kindOf(pack, page))
      .then((r) => {
        if (dead) return;
        if (r) setLoaded({ page, image: r.image });
        else setError({ page, text: 'Trang này chưa có ảnh. Nạp file PDF gốc trong mục Gói để mở.' });
      })
      .catch((e: unknown) => !dead && setError({ page, text: e instanceof Error ? e.message : 'Không mở được trang' }));
    return () => {
      dead = true;
    };
  }, [pack, page]);

  const key = `${page}|${query ?? ''}`;
  useEffect(() => {
    if (!query || !image) return;
    let dead = false;
    (async () => {
      const p = (await packTexts(pack)).find((t) => t.page === page);
      if (!p) return;
      const q = flat(query);
      const boxes = unpack(p)
        .filter((k) => flat(k.s).includes(q))
        .map((k): Box => {
          const x = tokBox(k);
          return [x[0] - 2, x[1] - 1, x[2] + 2, x[3] + 1];
        });
      if (dead || !boxes.length) return;
      setFound({ key, boxes });
      draw.current?.focus(boxes[0], 2.4);
    })().catch(() => undefined);
    return () => {
      dead = true;
    };
  }, [query, image, pack, page, key]);

  /** Mọi mục đã so có chỗ trên tờ này; một nhãn line có thể ứng với nhiều tờ ISO */
  const pairs = useMemo(() => (pid && cmp ? [...[...cmp.bySheet.values()].flat(), ...cmp.extra.filter((x) => !x.iso)].filter((x) => x.page === page && x.pidBox) : []), [pid, cmp, page]);
  const bad = useMemo(() => pairs.filter(isBad), [pairs]);
  const markers = useMemo<CanvasMarker[]>(() => {
    const at = new Map<string, CanvasMarker>();
    for (const x of pairs) {
      const k = x.pidBox!.join();
      const status = isBad(x) ? 'NG' : x.state === 'NOTE' ? 'PART' : 'DONE';
      const old = at.get(k);
      if (!old || status === 'NG' || (status === 'PART' && old.status === 'DONE')) at.set(k, { id: x.id, box: x.pidBox!, status, quiet: true });
    }
    return [...at.values()];
  }, [pairs]);

  const shown = info?.page === page ? info : null;
  const listed = near?.page === page ? pairs.filter((x) => near.ids.includes(x.id)) : [];
  const covered = Boolean(shown || listed.length);
  const show = (x: PidPair) => {
    setNear((v) => ({ page, ids: v?.ids ?? [x.id], on: x.id }));
    setTimeout(() => draw.current?.focus(x.pidBox!, 1.9), 60);
  };

  /** Chạm vào van, thiết bị, số line trên P&ID: mở ngay phần so với ISO */
  const tap = (x: number, y: number, r: number) => {
    const hit = markers
      .map((m) => ({ m, d: Math.hypot(Math.max(m.box[0] - x, 0, x - m.box[2]), Math.max(m.box[1] - y, 0, y - m.box[3])) }))
      .filter((o) => o.d < r * 0.8)
      .sort((a, b) => a.d - b.d)[0]?.m;
    if (!hit) {
      setNear(null);
      ask(x, y, r).catch(() => undefined);
      return;
    }
    const k = hit.box.join();
    setInfo(null);
    setNear({ page, ids: pairs.filter((q) => q.pidBox!.join() === k).map((q) => q.id), on: hit.id });
    setSnap((v) => (v === 'PEEK' ? 'HALF' : v));
    setTimeout(() => draw.current?.focus(hit.box, 1.9), 60);
  };

  const ask = async (x: number, y: number, r: number) => {
    const texts = await packTexts(pack);
    const p = texts.find((t) => t.page === page);
    if (!p) return;
    const toks = unpack(p);
    const hit = tokenAt(toks, x, y, r);
    setInfo(hit && { page, box: hit.box, result: lookup({ pack, sheets, ctx, texts }, page, toks, hit.tok) });
    setSnap((v) => (v === 'PEEK' ? 'HALF' : v));
    if (hit) setTimeout(() => draw.current?.focus(hit.box, 1.6), 60);
  };

  const follow = (l: LookupLink) => {
    if (l.std) onStd(l.std.doc, l.std.page);
    else if (l.iso) onIso(l.iso, l.spot);
    else if (l.page && l.packId) onFar(l.page, l.packId);
    else if (l.page) onPage(l.page, l.query);
  };

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-slate-900" data-testid="page-viewer">
      <header className="flex items-center gap-1 px-1 pt-[calc(6px+env(safe-area-inset-top))] pb-1.5 text-white">
        <button type="button" onClick={onClose} aria-label="Đóng trang" className="flex h-12 w-12 shrink-0 items-center justify-center">
          <X className="h-6 w-6" />
        </button>
        <select value={page} onChange={(e) => onPage(Number(e.target.value))} aria-label="Chọn trang" className="h-12 min-w-0 flex-1 rounded-lg border border-slate-500 bg-slate-800 px-2 text-sm font-bold">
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
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Trang trước" className="flex h-12 w-11 items-center justify-center disabled:opacity-30">
          <ChevronLeft className="h-6 w-6" />
        </button>
        <button type="button" disabled={page >= pack.totalPages} onClick={() => onPage(page + 1)} aria-label="Trang sau" className="flex h-12 w-11 items-center justify-center disabled:opacity-30">
          <ChevronRight className="h-6 w-6" />
        </button>
      </header>
      {guest && <p className="bg-amber-300 px-3 py-2 text-sm font-bold text-slate-950">Trang này của gói {pack.cover.testPackNo}, không phải gói đang kiểm.</p>}
      <div className="relative min-h-0 flex-1 bg-slate-300">
        {image ? (
          <DrawingCanvas
            ref={draw}
            image={image}
            markers={markers}
            selectedId={listed.length ? near?.on : undefined}
            highlight={shown ? [shown.box] : found.key === key ? found.boxes : []}
            insetBottom={covered ? (snap === 'PEEK' ? PEEK_PX : HALF) : 0}
            onTap={tap}
            label={`Trang ${page} ${entry?.drawingNo ?? ''}`}
          />
        ) : (
          <p className="absolute inset-x-6 top-1/3 rounded-lg bg-white p-4 text-center text-sm font-bold" role="status">
            {error?.page === page ? error.text : 'Đang mở trang…'}
          </p>
        )}
        <div className="absolute right-2 flex flex-col gap-2" style={{ bottom: covered ? `calc(${snap === 'PEEK' ? `${PEEK_PX}px` : `${HALF * 100}%`} + 8px)` : 'calc(12px + env(safe-area-inset-bottom))' }}>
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
        {pid && !covered && pairs.length > 0 && (
          <button
            type="button"
            data-testid="pid-bad"
            onClick={() => {
              if (!bad.length) return;
              setNear({ page, ids: bad.map((x) => x.id), on: bad[0].id });
              setSnap('HALF');
              setTimeout(() => draw.current?.focus(bad[0].pidBox!, 1.9), 60);
            }}
            className={`absolute bottom-[calc(12px+env(safe-area-inset-bottom))] left-3 min-h-12 max-w-[calc(100%-5.5rem)] rounded-xl px-3 py-1 text-left text-sm font-bold text-white shadow-lg ${bad.length ? 'bg-red-700' : 'bg-emerald-800'}`}
          >
            {bad.length ? `${bad.length} chỗ khác ISO` : `${pairs.length} mục khớp ISO`}. Chạm thiết bị để so
          </button>
        )}
        {shown && (
          <BottomSheet snap={snap} onSnap={setSnap} onClose={() => setInfo(null)}>
            <LookupPanel result={shown.result} onLink={follow} onClose={() => setInfo(null)} />
          </BottomSheet>
        )}
        {!shown && listed.length > 0 && (
          <BottomSheet snap={snap} onSnap={setSnap} onClose={() => setNear(null)}>
            <div className="flex h-full flex-col bg-white" data-testid="pid-pairs">
              <div data-drag className="flex touch-none items-center gap-2 border-b border-slate-200 pr-1 pl-3">
                <h2 className="min-w-0 flex-1 text-base font-bold">{listed.length > 1 ? `${listed.length} mục so với ISO` : 'So với ISO'}</h2>
                <button type="button" onClick={() => setNear(null)} aria-label="Đóng phần so" className="flex h-12 w-12 items-center justify-center">
                  <X className="h-6 w-6" />
                </button>
              </div>
              <ul className="min-h-0 flex-1 divide-y divide-slate-200 overflow-y-auto overscroll-contain pb-3">
                {listed.map((x) => (
                  <Fragment key={x.id}>
                    <PairRow pair={x} on={near?.on === x.id} punched={punches.some((q) => q.status === 'OPEN' && x.punch && q.title === x.punch.title)} onPick={() => show(x)} onPunch={() => onPunch(x)} />
                    {x.iso && (
                      <li className="px-3 pb-2 pl-10">
                        <button type="button" onClick={() => onCompare(x.iso, x.id)} className="h-11 rounded-lg border border-sky-900 px-3 text-sm font-bold text-sky-900">
                          Xem cạnh ISO {isoKey(x.iso)}
                        </button>
                      </li>
                    )}
                  </Fragment>
                ))}
              </ul>
            </div>
          </BottomSheet>
        )}
      </div>
    </div>
  );
}
