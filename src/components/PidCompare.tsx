'use client';

import { ArrowLeft, Maximize2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PairRow from '@/components/PairRow';
import DrawingCanvas, { CanvasMarker, DrawingHandle } from '@/components/iso/DrawingCanvas';
import { PageImage } from '@/lib/db';
import { isoKey } from '@/lib/iso-checks';
import { Box, IsoSheet } from '@/lib/iso-parser';
import { PairGroup, PidPair, isBad, isPartial } from '@/lib/pid-compare';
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
const ORDER: PairGroup[] = ['Số line', 'Van', 'Thiết bị', 'Vent, drain, đầu bịt', 'Côn', 'Nối với'];

const mid = (b: Box): [number, number] => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
const gap = (x: number, y: number, b: Box) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));

/** Mục gần điểm chạm nhất trên một bản vẽ */
export function pairAt(list: PidPair[], side: 'isoBox' | 'pidBox', x: number, y: number, r: number): PidPair | undefined {
  return list
    .filter((p) => p[side])
    .map((p) => ({ p, d: gap(x, y, p[side]!) + Math.hypot(x - mid(p[side]!)[0], y - mid(p[side]!)[1]) * 0.05 }))
    .filter((o) => o.d < r * 1.4)
    .sort((a, b) => a.d - b.d)[0]?.p;
}

function Pane({ pack, page, kind, title, note, box, zoom, markers, selected, onSheet, onTap, onOpen }: { pack: TestPackData; page?: number; kind: PageKind; title: string; note?: string; box?: Box; zoom: number; markers: CanvasMarker[]; selected?: string; onSheet?: (s: IsoSheet) => void; onTap: (x: number, y: number, r: number) => void; onOpen?: () => void }) {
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
        <DrawingCanvas ref={draw} image={image} markers={markers} selectedId={selected} onTap={onTap} label={title} />
      ) : (
        <p className="absolute inset-x-4 top-1/3 rounded-lg bg-white p-3 text-center text-sm font-bold" role="status">
          {!page ? note : failed === page ? 'Trang này chưa có ảnh. Nạp file PDF gốc trong mục Gói.' : 'Đang mở bản vẽ…'}
        </p>
      )}
      <div className="pointer-events-none absolute top-1.5 left-1.5 max-w-[calc(100%-4rem)] rounded bg-slate-950/85 px-2 py-1 text-sm leading-tight font-bold text-white">
        {title}
        {note && page && <span className="block text-xs font-bold text-amber-300">{note}</span>}
      </div>
      {onOpen && image && (
        <button type="button" onClick={onOpen} aria-label={`Mở to ${title}`} className="absolute top-1.5 right-1.5 flex h-11 w-11 items-center justify-center rounded-lg border border-slate-400 bg-white shadow">
          <Maximize2 className="h-5 w-5" aria-hidden />
        </button>
      )}
    </div>
  );
}

/** Hai bản vẽ cạnh nhau ở cùng một chỗ, bên dưới là danh sách khớp và thiếu */
export default function PidCompare({ pack, sheet, pairs, start, punches, onSheet, onPunch, onIso, onPage, onClose }: Props) {
  const first = pairs.find((x) => x.id === start) ?? pairs.find(isBad) ?? pairs[0];
  const [sel, setSel] = useState(first?.id);
  const cur = pairs.find((x) => x.id === sel) ?? first;
  const list = useRef<HTMLDivElement>(null);
  const line = pairs.find((x) => x.group === 'Số line');
  const page = cur?.page ?? line?.page;
  const pid = pack.pids.find((x) => x.sourcePage === page);
  const bad = pairs.filter(isBad);
  const see = pairs.filter((x) => x.state === 'NOTE');
  const ok = pairs.filter((x) => x.state === 'OK');

  useEffect(() => {
    if (sel) list.current?.querySelector(`[data-pair="${CSS.escape(sel)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const isoMarks = useMemo<CanvasMarker[]>(() => pairs.filter((x) => x.isoBox).map((x) => ({ id: x.id, box: x.isoBox!, status: STATUS(x), quiet: true })), [pairs]);
  const pidMarks = useMemo<CanvasMarker[]>(() => pairs.filter((x) => x.pidBox && x.page === page && x.state !== 'ISO').map((x) => ({ id: x.id, box: x.pidBox!, status: STATUS(x), quiet: true })), [pairs, page]);
  const tapIso = useCallback((x: number, y: number, r: number) => setSel((v) => pairAt(pairs, 'isoBox', x, y, r)?.id ?? v), [pairs]);
  const tapPid = useCallback((x: number, y: number, r: number) => setSel((v) => pairAt(pairs.filter((q) => q.page === page), 'pidBox', x, y, r)?.id ?? v), [pairs, page]);
  const punched = (x: PidPair) => punches.some((q) => q.status === 'OPEN' && x.punch && q.title === x.punch.title);

  const section = (title: string, rows: PidPair[]) =>
    rows.length > 0 && (
      <section>
        <h2 className="border-y border-slate-300 bg-slate-100 px-3 py-1.5 text-sm font-bold">
          {title} ({rows.length})
        </h2>
        <ul className="divide-y divide-slate-200">
          {[...rows]
            .sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group))
            .map((x) => (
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
            {[bad.length ? `${bad.length} chỗ khác nhau` : isPartial(pairs) ? 'Chưa so đủ' : 'Không có chỗ khác nhau', see.length > 0 && `${see.length} cần xem lại`, `${ok.length} khớp`].filter(Boolean).join(', ')}
          </p>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col landscape:flex-row">
        <div className="flex h-[54%] shrink-0 flex-col landscape:h-auto landscape:w-[62%] landscape:flex-row">
          <Pane
            pack={pack}
            page={sheet?.page}
            kind="ISO"
            title={sheet ? `ISO ${isoKey(sheet.isoDrawing)} Rev ${sheet.rev || '?'}` : 'ISO'}
            note={sheet ? (cur && !cur.isoBox && cur.state === 'PID' ? `Không có ${cur.name}` : undefined) : 'Gói không có tờ ISO nào vẽ mục này'}
            box={cur?.isoBox}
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
            title={pid ? `P&ID ${pid.pidNo.replace(/^.*-MPC-/, '')} Rev ${pid.rev || '?'}` : 'P&ID'}
            note={!page ? 'Gói không kèm P&ID có mục này' : cur?.state === 'ISO' ? 'Không vẽ trên line này' : undefined}
            box={cur?.pidBox ?? line?.pidBox}
            zoom={1.9}
            markers={pidMarks}
            selected={cur?.state === 'ISO' ? undefined : cur?.id}
            onTap={tapPid}
            onOpen={page ? () => onPage(page) : undefined}
          />
        </div>
        <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(12px,env(safe-area-inset-bottom))]">
          {section('Khác nhau', bad)}
          {section('Cần xem lại', see)}
          {section('Khớp', ok)}
          {!pairs.length && <p className="px-4 py-8 text-center text-base">Chưa so được: gói không kèm P&amp;ID có lớp chữ.</p>}
        </div>
      </div>
    </div>
  );
}
