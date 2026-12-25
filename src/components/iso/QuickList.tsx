'use client';

import { ChevronDown, ChevronLeft, ChevronRight, Flag, GitCompareArrows, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import PhotoStrip from '@/components/iso/PhotoStrip';
import VerdictButtons from '@/components/iso/Verdict';
import { Finding } from '@/lib/cross-check';
import { PhotoInfo } from '@/lib/db';
import { KIND_LABEL, PackContext, Phase, Verdict, isoKey } from '@/lib/iso-checks';
import { IsoSheet, IsoSpot, SpotKind } from '@/lib/iso-parser';
import { PidPair, summaryOf } from '@/lib/pid-compare';
import { SpotStatus } from '@/lib/progress';
import { briefOf } from '@/lib/quick';
import { WalkGroup, WalkItem, beyondOf, byRoute, findSpots, walkOf } from '@/lib/walk';

interface Props {
  sheet: IsoSheet;
  phase: Phase;
  ctx: PackContext;
  kind: SpotKind | null;
  /** đang tới vị trí nào trên ống */
  at: string | null;
  statusOf: (id: string) => SpotStatus;
  print?: Verdict;
  pairs: PidPair[];
  /** sai khác hồ sơ của cả tờ ISO, không thuộc vị trí nào */
  findings: Finding[];
  photos: PhotoInfo[];
  /** còn bao nhiêu vị trí gom xác nhận được, bao nhiêu chỗ phải bấm riêng */
  left: number;
  must: number;
  hasPrev: boolean;
  hasNext: boolean;
  onPrint: (v: Verdict) => void;
  onOk: (list: IsoSpot[], bulk: boolean) => void;
  onNg: (spot: IsoSpot) => void;
  onOpen: (id: string) => void;
  onKind: (k: SpotKind | null) => void;
  onCompare: (pair?: string) => void;
  onFinding: (f: Finding) => void;
  onRest: () => void;
  onOpenCamera: () => void;
  onUpdatePhoto: (id: string, patch: { text?: string; punchCat?: 'A' | 'B' | 'C' }) => void;
  onDeletePhoto: (id: string) => void;
  onIso: (d: 1 | -1) => void;
}

const VERDICT: Record<SpotStatus, Verdict | 'PART' | undefined> = { NONE: undefined, PART: 'PART', DONE: 'OK', NG: 'NG' };

/** Kiểm nhanh khi hai bên cầm bản in: đi dọc ống, mỗi vị trí một dòng, một dấu */
export default function QuickList(p: Props) {
  const { sheet, phase, ctx, statusOf } = p;
  const [q, setQ] = useState('');
  const walk = useMemo(() => walkOf(sheet, phase), [sheet, phase]);
  const items = useMemo<WalkItem[]>(() => {
    if (q.trim()) return findSpots(sheet, q).map((spot) => ({ spot, also: [] }));
    if (!p.kind) return walk.singles;
    return sheet.spots
      .filter((s) => s.kind === p.kind && !s.out)
      .sort(byRoute(sheet))
      .map((spot) => ({ spot, also: [] }));
  }, [q, p.kind, sheet, walk]);
  const plain = !q.trim() && !p.kind;
  const beyond = useMemo(() => beyondOf(sheet), [sheet]);
  const box = useRef<HTMLDivElement>(null);

  // Tick xong một dòng thì dòng kế tự lên giữa danh sách
  useEffect(() => {
    if (!p.at) return;
    box.current?.querySelector(`[data-spot="${CSS.escape(p.at)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [p.at]);

  const { bad, see, title: pidTitle, detail: pidDetail } = useMemo(() => summaryOf(p.pairs), [p.pairs]);

  return (
    <div className="flex h-full flex-col bg-white" data-testid="quick-list">
      <div className="flex items-center gap-2 border-b-2 border-slate-300 px-3 pb-2">
        <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border-2 border-slate-600 bg-white px-2.5">
          <Search className="h-5 w-5 shrink-0 text-slate-900" aria-hidden />
          <span className="sr-only">Tìm số in trên bản giấy</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm số trên bản in: FLJ, STD, valve, joint" autoComplete="off" autoCorrect="off" className="h-full min-w-0 flex-1 bg-transparent text-base font-medium text-black placeholder:text-slate-600 outline-none" />
          {q && (
            <button type="button" onClick={() => setQ('')} aria-label="Xoá ô tìm" className="-mr-1.5 flex h-11 w-9 items-center justify-center">
              <X className="h-5 w-5" />
            </button>
          )}
        </label>
      </div>

      <div ref={box} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {plain && (
          <>
            <div className={`flex items-center gap-3 border-b border-slate-300 px-3 py-2 ${p.print === 'NG' ? 'bg-red-50' : p.print ? 'bg-emerald-50' : 'bg-amber-50'}`} data-testid="print-row">
              <div className="min-w-0 flex-1">
                <p className="text-base leading-snug font-bold text-black">
                  Bản in đúng Rev <span className="rounded bg-slate-950 px-1.5 py-0.5 text-sm font-bold text-amber-300">{sheet.rev || '?'}</span>?
                </p>
                <p className="text-sm font-semibold text-slate-900">Xem title block trên bản in</p>
              </div>
              <VerdictButtons name="Bản in đúng Rev" value={p.print} onOk={() => p.onPrint('OK')} onNg={() => p.onPrint('NG')} />
            </div>
            {p.pairs.length > 0 && (
              <button
                type="button"
                onClick={() => p.onCompare(bad[0]?.id)}
                data-testid="pid-row"
                className={`flex min-h-13 w-full items-center gap-3 border-b border-slate-300 px-3 py-2 text-left ${
                  bad.length ? 'bg-red-50' : see.length ? 'bg-amber-50' : 'bg-emerald-50/75'
                }`}
              >
                <GitCompareArrows
                  className={`h-6 w-6 shrink-0 ${bad.length ? 'text-red-800' : see.length ? 'text-amber-800' : 'text-emerald-800'}`}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className={`text-base leading-snug font-bold ${bad.length ? 'text-red-950' : 'text-black'}`}>{pidTitle}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                        bad.length
                          ? 'bg-red-700 text-white'
                          : see.length
                            ? 'bg-amber-300 text-slate-950'
                            : 'bg-emerald-700 text-white'
                      }`}
                    >
                      {bad.length ? `${bad.length} lệch` : see.length ? `${see.length} cần xem` : 'Khớp'}
                    </span>
                  </span>
                  <span className="line-clamp-2 text-sm font-medium text-slate-900">{pidDetail}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-slate-900" aria-hidden />
              </button>
            )}
          </>
        )}

        <ul className="divide-y divide-slate-300">
          {items.map(({ spot, also }) => (
            <SpotRow key={spot.id} spot={spot} sheet={sheet} phase={phase} ctx={ctx} status={statusOf(spot.id)} here={p.at === spot.id} onOk={() => p.onOk([spot, ...also], false)} onNg={() => p.onNg(spot)} onOpen={() => p.onOpen(spot.id)} />
          ))}
          {plain && walk.groups.map((g) => <GroupRow key={g.key} group={g} statusOf={statusOf} onOk={() => p.onOk(g.spots, true)} onOpen={() => p.onKind(g.kind)} />)}
        </ul>
        {q.trim() && !items.length && <p className="px-3 py-6 text-center text-base text-slate-800">Tờ ISO này không có “{q.trim()}”.</p>}

        {plain && beyond.length > 0 && (
          <details className="border-t border-slate-300 bg-slate-100" data-testid="beyond">
            <summary className="flex min-h-13 cursor-pointer items-center gap-2 px-3 py-2 text-base font-bold text-slate-800">
              <Flag className="h-5 w-5 shrink-0 fill-red-600 text-red-600" aria-hidden />
              <span className="min-w-0 flex-1">
                {beyond.length} vị trí ngoài cờ đỏ
                <span className="block text-sm font-normal text-slate-700">Gói test khác kiểm, bấm để tra cứu</span>
              </span>
              <ChevronDown className="h-5 w-5 shrink-0" aria-hidden />
            </summary>
            <ul className="flex flex-wrap gap-2 px-3 pb-3">
              {beyond.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => p.onOpen(s.id)} className="min-h-11 rounded-lg border border-slate-400 bg-white px-3 text-sm font-bold text-slate-800">
                    {s.kind === 'JOINT' ? `Joint ${s.tag ?? ''}` : briefOf(s, sheet, phase, ctx).title}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}

        {plain && (
          <div className="border-t border-slate-300 px-3 pb-4">
            {p.findings.map((f) => (
              <button key={f.id} type="button" onClick={() => p.onFinding(f)} className="mt-2 block w-full rounded-lg bg-amber-50 p-2.5 text-left text-sm text-amber-950">
                <span className="block font-bold">{f.title.replace(`${isoKey(sheet.isoDrawing)}: `, '')}</span>
                {f.detail && <span className="block break-words">{f.detail}</span>}
              </button>
            ))}
            <PhotoStrip title="Ảnh bản in đã ký" photos={p.photos} onOpenCamera={p.onOpenCamera} onUpdate={p.onUpdatePhoto} onDelete={p.onDeletePhoto} />
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-slate-300 bg-slate-50 px-2 py-1.5 pb-[max(6px,env(safe-area-inset-bottom))]">
        <button type="button" disabled={!p.hasPrev} onClick={() => p.onIso(-1)} aria-label="ISO trước" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-400 bg-white disabled:text-slate-400">
          <ChevronLeft className="h-6 w-6" />
        </button>
        {p.kind ? (
          <button type="button" onClick={() => p.onKind(null)} className="h-12 min-w-0 flex-1 rounded-xl border-2 border-sky-900 px-2 text-base font-bold text-sky-900">
            Về danh sách line walk
          </button>
        ) : (
          <button type="button" onClick={p.onRest} data-testid="rest" className={`h-12 min-w-0 flex-1 rounded-xl px-2 text-base leading-tight font-bold ${p.left ? 'bg-emerald-700 text-white' : p.must ? 'bg-amber-400 text-slate-950' : 'bg-sky-900 text-white'}`}>
            {p.left ? `Còn lại đạt hết (${p.left})` : p.must ? `Còn ${p.must} chỗ phải bấm riêng` : 'Sang ISO chưa xong'}
          </button>
        )}
        <button type="button" disabled={!p.hasNext} onClick={() => p.onIso(1)} aria-label="ISO sau" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-400 bg-white disabled:text-slate-400">
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}

const ROW: Record<SpotStatus, string> = { NONE: '', PART: 'bg-amber-50', DONE: 'bg-emerald-50/80', NG: 'bg-red-50' };

function SpotRow({ spot, sheet, phase, ctx, status, here, onOk, onNg, onOpen }: { spot: IsoSpot; sheet: IsoSheet; phase: Phase; ctx: PackContext; status: SpotStatus; here: boolean; onOk: () => void; onNg: () => void; onOpen: () => void }) {
  const b = briefOf(spot, sheet, phase, ctx);
  const callout = b.callout && b.callout !== b.title ? b.callout : '';
  return (
    <li data-spot={spot.id} className={`flex items-center gap-2 border-l-4 py-1.5 pr-3 pl-2 ${here ? 'border-orange-600' : status === 'DONE' ? 'border-emerald-600' : status === 'NG' ? 'border-red-600' : 'border-transparent'} ${ROW[status]}`}>
      <button type="button" onClick={onOpen} aria-label={`Mở ${b.title}`} className="min-h-13 min-w-0 flex-1 py-0.5 text-left">
        <span className="flex flex-wrap items-center gap-1.5 text-base leading-snug font-bold text-black">
          <span className="rounded border border-slate-500 bg-slate-200 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950 uppercase">
            {KIND_LABEL[spot.kind]}
          </span>
          <span className="truncate">{b.title}</span>
          {callout && <span className="rounded bg-slate-950 px-1.5 py-0.5 text-xs font-bold text-amber-300 tabular-nums">{callout}</span>}
        </span>
        <span className="mt-0.5 line-clamp-2 text-sm leading-snug font-semibold text-slate-900">
          {b.hex && <span aria-hidden className="mr-1.5 inline-block h-3.5 w-4.5 rounded-xs border-2 border-slate-900 align-baseline" style={{ backgroundColor: b.hex }} />}
          {b.text}
        </span>
      </button>
      {spot.out ? <span className="w-24 shrink-0 text-right text-sm font-bold text-slate-900">Gói khác kiểm</span> : <VerdictButtons name={b.title} value={VERDICT[status]} onOk={onOk} onNg={onNg} />}
    </li>
  );
}

function GroupRow({ group: g, statusOf, onOk, onOpen }: { group: WalkGroup; statusOf: (id: string) => SpotStatus; onOk: () => void; onOpen: () => void }) {
  const st = g.spots.map((s) => statusOf(s.id));
  const done = st.filter((x) => x === 'DONE').length;
  const ng = st.filter((x) => x === 'NG').length;
  const value = ng ? 'NG' : done === st.length ? 'OK' : done ? 'PART' : undefined;
  return (
    <li data-group={g.key} className={`flex items-center gap-2 border-l-4 border-transparent py-1 pr-3 pl-2 ${ng ? 'bg-red-50' : done === st.length ? 'bg-emerald-50' : ''}`}>
      <button type="button" onClick={onOpen} aria-label={`Mở từng cái: ${g.title}`} className="min-h-13 min-w-0 flex-1 py-0.5 text-left">
        <span className="block text-base leading-snug font-bold text-black">
          {g.title}
          {(done > 0 || ng > 0) && <span className="ml-2 text-sm font-bold text-slate-900 tabular-nums">{ng ? `${ng} lỗi` : `${done}/${st.length}`}</span>}
        </span>
        <span className="line-clamp-2 text-sm leading-snug font-semibold text-slate-900">{g.text}</span>
      </button>
      {/* Bấm lỗi thì mở từng cái ra để chỉ đúng mối nào */}
      <VerdictButtons name={g.title} value={value} onOk={onOk} onNg={onOpen} />
    </li>
  );
}
