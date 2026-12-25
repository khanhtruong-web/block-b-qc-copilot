'use client';

import { ArrowLeft, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PairRow from '@/components/PairRow';
import DrawingCanvas, { CanvasMarker, DrawingHandle } from '@/components/iso/DrawingCanvas';
import { PageImage } from '@/lib/db';
import { around, reach } from '@/lib/hit';
import { isoKey } from '@/lib/iso-checks';
import { Box, IsoSheet } from '@/lib/iso-parser';
import { PairGroup, PidPair, isBad, summaryOf } from '@/lib/pid-compare';
import { PageKind, ensurePage } from '@/lib/prepare';
import type { SpotStatus } from '@/lib/progress';
import { PunchItem, TestPackData } from '@/types/qc';

interface Props {
  pack: TestPackData;
  sheet?: IsoSheet;
  pairs: PidPair[];
  /** mục mở sẵn; không có thì tới chỗ khác nhau đầu tiên */
  start?: string;
  punches: PunchItem[];
  onSheet: (s: IsoSheet) => void;
  onPunch: (pair: PidPair, sheet?: IsoSheet) => void;
  onIso: (iso: string, spot?: string) => void;
  onPage: (page: number) => void;
  onClose: () => void;
}

const STATUS = (p: PidPair): SpotStatus => (isBad(p) ? 'NG' : p.state === 'NOTE' ? 'PART' : 'DONE');
const ORDER: PairGroup[] = ['Line', 'Valve', 'Instrument', 'Open end', 'Slope', 'Reducer', 'Tie-in'];

/** Mục gần điểm chạm nhất trên một bản vẽ: chạm vào chữ hay vào ký hiệu trên ống đều được */
export function pairAt(list: PidPair[], side: 'iso' | 'pid', x: number, y: number, r: number): PidPair | undefined {
  return list
    .map((p) => ({ p, d: side === 'iso' ? reach(x, y, p.isoBox, p.isoAt) : reach(x, y, p.pidBox, p.pidAt) }))
    .filter((o) => o.d < r * 1.4)
    .sort((a, b) => a.d - b.d)[0]?.p;
}

function Pane({ pack, page, kind, title, note, box, away, zoom, markers, selected, onSheet, onTap, onOpen }: { pack: TestPackData; page?: number; kind: PageKind; title: string; note?: string; box?: Box; away?: Box[]; zoom: number; markers: CanvasMarker[]; selected?: string; onSheet?: (s: IsoSheet) => void; onTap: (x: number, y: number, r: number) => void; onOpen?: () => void }) {
  const draw = useRef<DrawingHandle>(null);
  const [loaded, setLoaded] = useState<{ page: number; image: PageImage } | null>(null);
  const [failed, setFailed] = useState(0);
  const image = page && loaded?.page === page ? loaded.image : null;
  const live = useRef(onSheet);
  useEffect(() => {
    live.current = onSheet;
  });

  useEffect(() => {
    if (!page) return;
    let dead = false;
    ensurePage(pack.id, page, kind)
      .then((r) => {
        if (dead) return;
        if (!r) return setFailed(page);
        setLoaded({ page, image: r.image });
        if (r.sheet) live.current?.(r.sheet);
      })
      .catch(() => !dead && setFailed(page));
    return () => {
      dead = true;
    };
  }, [pack.id, page, kind]);

  const key = box?.join();
  useEffect(() => {
    if (!image || !box) return;
    const t = setTimeout(() => draw.current?.focus(box, zoom), 60);
    return () => clearTimeout(t);
    // Chỉ đưa vào giữa khi đổi mục hoặc đổi trang
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image, key, zoom]);

  return (
    <div className="relative min-h-0 min-w-0 flex-1 border-b-2 border-slate-900 bg-slate-300 last:border-b-0 landscape:border-r-2 landscape:border-b-0" data-testid={`pane-${kind}`}>
      {image ? (
        <DrawingCanvas ref={draw} image={image} markers={markers} away={away} selectedId={selected} onTap={onTap} label={title} />
      ) : (
        <p className="absolute inset-x-4 top-1/3 rounded-lg bg-white p-3 text-center text-sm font-bold" role="status">
          {!page ? note : failed === page ? 'Trang này chưa có ảnh. Nạp file PDF gốc trong mục Gói.' : 'Đang mở bản vẽ…'}
        </p>
      )}
      <div
        className={`pointer-events-none absolute top-1.5 left-1.5 max-w-[calc(100%-4rem)] rounded-lg px-2.5 py-1 text-sm leading-tight font-bold text-white shadow ${
          kind === 'ISO' ? 'bg-sky-900/95' : 'bg-emerald-900/95'
        }`}
      >
        {title}
        {note && page && <span className="mt-0.5 block rounded bg-red-600/90 px-1.5 py-0.5 text-xs font-bold text-white">{note}</span>}
      </div>
      {onOpen && image && (
        <button type="button" onClick={onOpen} aria-label={`Mở to ${title}`} className="absolute top-1.5 right-1.5 flex h-11 w-11 items-center justify-center rounded-lg border border-slate-400 bg-white shadow">
          <Maximize2 className="h-5 w-5" aria-hidden />
        </button>
      )}
    </div>
  );
}

type CmpFilter = 'ALL' | 'BAD' | 'NOTE' | 'OK';

/** Hai bản vẽ cạnh nhau ở cùng một chỗ, bên dưới là danh sách khớp và thiếu */
export default function PidCompare({ pack, sheet, pairs, start, punches, onSheet, onPunch, onIso, onPage, onClose }: Props) {
  const first = pairs.find((x) => x.id === start) ?? pairs.find(isBad) ?? pairs[0];
  const [sel, setSel] = useState(first?.id);
  const [filter, setFilter] = useState<CmpFilter>('ALL');
  const cur = pairs.find((x) => x.id === sel) ?? first;
  const list = useRef<HTMLDivElement>(null);
  const line = pairs.find((x) => x.group === 'Line');
  const page = cur?.page ?? line?.page;
  const pid = pack.pids.find((x) => x.sourcePage === page);
  const { bad, see, ok, title } = useMemo(() => summaryOf(pairs), [pairs]);

  const ordered = useMemo(() => {
    const byOrder = (a: PidPair, b: PidPair) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group);
    const b = [...bad].sort(byOrder);
    const s = [...see].sort(byOrder);
    const o = [...ok].sort(byOrder);
    const shown = filter === 'BAD' ? b : filter === 'NOTE' ? s : filter === 'OK' ? o : [...b, ...s, ...o];
    return { b, s, o, shown };
  }, [bad, see, ok, filter]);

  const curIdx = cur ? ordered.shown.findIndex((x) => x.id === cur.id) : -1;
  const stepShown = (d: 1 | -1) => {
    if (!ordered.shown.length) return;
    const base = curIdx >= 0 ? curIdx : 0;
    const next = ordered.shown[(base + d + ordered.shown.length) % ordered.shown.length];
    if (next) setSel(next.id);
  };

  useEffect(() => {
    if (sel) list.current?.querySelector(`[data-pair="${CSS.escape(sel)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const isoMarks = useMemo<CanvasMarker[]>(() => pairs.filter((x) => x.isoBox).map((x) => ({ id: x.id, box: x.isoBox!, at: x.isoAt, status: STATUS(x), quiet: true })), [pairs]);
  const pidMarks = useMemo<CanvasMarker[]>(() => pairs.filter((x) => x.pidBox && x.page === page && x.state !== 'ISO').map((x) => ({ id: x.id, box: x.pidBox!, at: x.pidAt, status: STATUS(x), quiet: true })), [pairs, page]);
  const tapIso = useCallback((x: number, y: number, r: number) => setSel((v) => pairAt(pairs, 'iso', x, y, r)?.id ?? v), [pairs]);
  const tapPid = useCallback((x: number, y: number, r: number) => setSel((v) => pairAt(pairs.filter((q) => q.page === page), 'pid', x, y, r)?.id ?? v), [pairs, page]);
  const punched = (x: PidPair) => punches.some((q) => q.status === 'OPEN' && x.punch && q.title === x.punch.title);

  const section = (secTitle: string, rows: PidPair[], tone: string) =>
    rows.length > 0 && (
      <section>
        <h2 className={`border-y px-3 py-1.5 text-sm font-bold ${tone}`}>
          {secTitle} ({rows.length})
        </h2>
        <ul className="divide-y divide-slate-200">
          {rows.map((x) => (
            <PairRow key={x.id} pair={x} on={x.id === cur?.id} punched={punched(x)} onPick={() => setSel(x.id)} onPunch={() => onPunch(x, sheet)} />
          ))}
        </ul>
      </section>
    );

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-white" data-testid="pid-compare">
      <header className="flex items-center gap-1 bg-slate-900 pt-[env(safe-area-inset-top)] pr-3 text-white">
        <button type="button" onClick={onClose} aria-label="Đóng so P&ID" className="flex h-14 w-12 shrink-0 items-center justify-center">
          <ArrowLeft className="h-6 w-6" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg leading-tight font-bold">So {sheet ? isoKey(sheet.isoDrawing) : 'ISO'} với P&amp;ID</p>
          <p className="truncate text-xs text-slate-300">
            {[title, see.length > 0 && `${see.length} mục cần xem`, `${ok.length} mục khớp`].filter(Boolean).join(', ')}
          </p>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col landscape:flex-row">
        <div className="flex h-[54%] shrink-0 flex-col landscape:h-auto landscape:w-[62%] landscape:flex-row xl:w-[68%]">
          <Pane
            pack={pack}
            page={sheet?.page}
            kind="ISO"
            title={sheet ? `Bản vẽ ISO ${isoKey(sheet.isoDrawing)} Rev ${sheet.rev || '?'}` : 'Bản vẽ ISO'}
            note={sheet ? (cur && !cur.isoBox && cur.state === 'PID' ? `Không có ${cur.name}` : undefined) : 'Gói không có tờ ISO nào vẽ mục này'}
            box={cur?.isoBox && around(cur.isoBox, cur.isoAt)}
            away={sheet?.outside}
            zoom={3}
            markers={isoMarks}
            selected={cur?.id}
            onSheet={onSheet}
            onTap={tapIso}
            onOpen={sheet && (() => onIso(sheet.isoDrawing, cur?.spot))}
          />
          <Pane
            pack={pack}
            page={page}
            kind="PID"
            title={pid ? `P&ID ${pid.pidNo.replace(/^.*-MPC-/, '')} Rev ${pid.rev || '?'}` : 'Bản vẽ P&ID'}
            note={!page ? 'Gói không kèm P&ID có mục này' : cur?.state === 'ISO' ? 'Không vẽ trên line này' : undefined}
            box={cur?.pidBox ? around(cur.pidBox, cur.pidAt) : line?.pidBox}
            zoom={1.9}
            markers={pidMarks}
            selected={cur?.state === 'ISO' ? undefined : cur?.id}
            onTap={tapPid}
            onOpen={page ? () => onPage(page) : undefined}
          />
        </div>
        <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(12px,env(safe-area-inset-bottom))]">
          {pairs.length > 0 && (
            <div className="sticky top-0 z-10 border-b border-slate-300 bg-white px-3 py-2 shadow-xs" data-testid="pid-compare-controls">
              <div className="flex gap-1.5 overflow-x-auto">
                {(
                  [
                    ['ALL', `Tất cả ${pairs.length}`, 'border-slate-900 bg-slate-900 text-white', 'border-slate-300 bg-white text-slate-800'],
                    ['BAD', `Khác nhau ${bad.length}`, 'border-red-700 bg-red-700 text-white', 'border-red-300 bg-red-50 text-red-900'],
                    ['NOTE', `Cần xem ${see.length}`, 'border-amber-600 bg-amber-600 text-white', 'border-amber-300 bg-amber-50 text-amber-950'],
                    ['OK', `Khớp ${ok.length}`, 'border-emerald-700 bg-emerald-700 text-white', 'border-emerald-300 bg-emerald-50 text-emerald-900'],
                  ] as const
                ).map(([f, lbl, onCls, offCls]) => (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={filter === f}
                    onClick={() => setFilter(f)}
                    className={`h-9 shrink-0 rounded-lg border px-2.5 text-xs font-bold tabular-nums ${filter === f ? onCls : offCls}`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              {ordered.shown.length > 0 && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-slate-100 px-2 py-1">
                  <button
                    type="button"
                    onClick={() => stepShown(-1)}
                    className="flex h-8 items-center gap-1 rounded-md border border-slate-400 bg-white px-2.5 text-xs font-bold text-slate-900"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden /> Trước
                  </button>
                  <span className="truncate text-xs font-bold text-slate-800 tabular-nums">
                    {curIdx >= 0 ? `${curIdx + 1}/${ordered.shown.length}: ${ordered.shown[curIdx].name}` : `${ordered.shown.length} mục`}
                  </span>
                  <button
                    type="button"
                    onClick={() => stepShown(1)}
                    className="flex h-8 items-center gap-1 rounded-md border border-slate-400 bg-white px-2.5 text-xs font-bold text-slate-900"
                  >
                    Tiếp <ChevronRight className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              )}
            </div>
          )}

          {(filter === 'ALL' || filter === 'BAD') && section('Khác nhau', ordered.b, 'border-red-300 bg-red-100 text-red-950')}
          {(filter === 'ALL' || filter === 'NOTE') && section('Cần xem lại', ordered.s, 'border-amber-300 bg-amber-100 text-amber-950')}
          {(filter === 'ALL' || filter === 'OK') && section('Khớp', ordered.o, 'border-emerald-300 bg-emerald-100 text-emerald-950')}

          {pairs.length > 0 && ordered.shown.length === 0 && (
            <p className="px-4 py-8 text-center text-sm font-semibold text-slate-700">
              Không có mục nào trong bộ lọc này. Chọn “Tất cả” để xem đủ.
            </p>
          )}
          {!pairs.length && <p className="px-4 py-8 text-center text-base">Chưa so được: gói không kèm P&amp;ID có lớp chữ.</p>}
        </div>
      </div>
    </div>
  );
}
