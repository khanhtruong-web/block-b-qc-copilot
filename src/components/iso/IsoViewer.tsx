'use client';

import { ArrowLeft, ChevronLeft, ChevronRight, Ellipsis, Eye, EyeOff, Maximize2, Minus, Plus, ScanLine, TableProperties } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BottomSheet, { HALF, PEEK_PX, Snap } from '@/components/BottomSheet';
import type { OpenPage } from '@/components/iso/SpecBlock';
import DrawingCanvas, { CanvasMarker, DrawingHandle } from '@/components/iso/DrawingCanvas';
import SpotPanel, { BomPanel } from '@/components/iso/SpotPanel';
import LookupPanel from '@/components/LookupPanel';
import type { ScanTarget } from '@/components/ScanPanel';
import { PHASE_LINE, PhaseSwitch, ToolButton } from '@/components/ui';
import { boltColour } from '@/data/colour-codes';
import { Finding, findingsForSpot } from '@/lib/cross-check';
import { IsoMarks, PageImage, PhotoInfo, SpotMark, deviceId, emptyMarks } from '@/lib/db';
import { KEY_KINDS, KIND_LABEL, PackContext, Phase, Verdict, checksFor, flangeFacts, isoKey, materialLines } from '@/lib/iso-checks';
import { Box, IsoSheet, IsoSpot, SpotKind } from '@/lib/iso-parser';
import { findSupport } from '@/lib/sps';
import { LookupLink, LookupResult, StdDoc, lookup, packTexts } from '@/lib/lookup';
import { tokenAt, unpack } from '@/lib/page-text';
import { ensurePage } from '@/lib/prepare';
import { SpotStatus, isKey, liveMark, planOf, sheetProgress, statusOf } from '@/lib/progress';
import { Map3DTarget, PunchItem, TestPackData } from '@/types/qc';

export interface PunchSeed {
  clauseId?: string;
  isoDrawing?: string;
  lineNo?: string;
  tagNo?: string;
  sourcePage?: number;
  discipline?: PunchItem['discipline'];
  title?: string;
  description?: string;
  specRef?: string;
}

interface Props {
  pack: TestPackData;
  sheets: IsoSheet[];
  sheet: IsoSheet;
  startSpot?: string;
  phase: Phase;
  ctx: PackContext;
  marks?: IsoMarks;
  findings: Finding[];
  inspector: string;
  hasPdf: boolean;
  onPhase: (p: Phase) => void;
  onMarks: (m: IsoMarks) => void;
  onSheet: (s: IsoSheet) => void;
  onGo: (iso: string, spot?: string) => void;
  photos: PhotoInfo[];
  punches: PunchItem[];
  /** mở ISO kế tiếp còn vị trí chưa kiểm */
  onNextIso: () => void;
  onPhoto: (iso: string, spot: string, f: File) => void;
  onDeletePhoto: (id: string) => void;
  onScan: (t?: ScanTarget) => void;
  onStd: (doc: StdDoc, page: number) => void;
  onPunch: (seed: PunchSeed) => void;
  onOpenPage: OpenPage;
  onMap3d: (t: Map3DTarget) => void;
  onBack: () => void;
}

const ORDER = new Map(KEY_KINDS.map((k, i) => [k, i]));
const MORE: SpotKind[] = ['PIPE', 'SPOOL', 'CONTINUATION', 'REVISION', 'SLOPE', 'NOTE'];

function dist2Box(x: number, y: number, b: Box): number {
  return Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));
}

function dist2Seg(x: number, y: number, a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
}

/** Vị trí gần điểm chạm nhất: tính cả hộp chữ, điểm thật trên ống và đường dẫn nối giữa hai chỗ đó */
export function hitTest(spots: IsoSpot[], x: number, y: number, r: number): { s: IsoSpot; d: number }[] {
  return spots
    .map((s) => {
      const c: [number, number] = [(s.box[0] + s.box[2]) / 2, (s.box[1] + s.box[3]) / 2];
      let d = dist2Box(x, y, s.box);
      if (s.at) d = Math.min(d, Math.hypot(x - s.at[0], y - s.at[1]), dist2Seg(x, y, c, s.at) + r * 0.35);
      // Cờ đỏ và đoạn ống thường đè lên mối bích: ưu tiên mối bích, van, support
      const bias = MORE.includes(s.kind) ? r * 0.3 : s.kind === 'LIMIT' ? r * 0.12 : 0;
      return { s, d: d + bias };
    })
    .filter((o) => o.d < r * 1.7)
    .sort((a, b) => a.d - b.d)
    .slice(0, 5);
}

const DISCIPLINE: Partial<Record<SpotKind, PunchItem['discipline']>> = { FLANGE: 'BOLT_FLANGE', SUPPORT: 'SUPPORT', VALVE: 'VALVE_INST', REMOVE: 'VALVE_INST', JOINT: 'GRE_COATING' };

export default function IsoViewer(p: Props) {
  const { pack, sheet, phase, ctx, marks } = p;
  const draw = useRef<DrawingHandle>(null);
  const [image, setImage] = useState<PageImage | null>(null);
  const [error, setError] = useState('');
  const [sel, setSel] = useState<string | null>(p.startSpot ?? null);
  const [bomPt, setBomPt] = useState<number | null>(null);
  const [nearby, setNearby] = useState<string[]>([]);
  const [kind, setKind] = useState<SpotKind | null>(null);
  const [clean, setClean] = useState(false);
  const [snap, setSnap] = useState<Snap>('HALF');
  const [tools, setTools] = useState(false);
  const [info, setInfo] = useState<{ result: LookupResult; box: Box } | null>(null);
  /** bề ngang bảng kiểm khi đặt bên phải (xoay ngang máy, máy tính bảng); 0 là đặt ở đáy */
  const [wide, setWide] = useState(0);
  /** màn hình đủ cao để giữ hàng lọc khi bảng kiểm nằm bên phải */
  const [tall, setTall] = useState(false);
  const { onSheet } = p;

  useEffect(() => {
    const f = () => {
      setWide(innerWidth >= 640 && innerWidth > innerHeight ? Math.min(420, Math.round(innerWidth * 0.46)) : 0);
      setTall(innerHeight >= 560);
    };
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);

  useEffect(() => {
    let dead = false;
    ensurePage(pack.id, sheet.page, true)
      .then((r) => {
        if (dead) return;
        if (!r) {
          setError('Gói này chưa có ảnh bản vẽ. Vào mục Gói và nạp file PDF gốc.');
          return;
        }
        setImage(r.image);
        if (r.sheet) onSheet(r.sheet);
      })
      .catch((e: unknown) => !dead && setError(`Không dựng được bản vẽ: ${e instanceof Error ? e.message : 'lỗi không rõ'}`));
    return () => {
      dead = true;
    };
  }, [pack.id, sheet.page, onSheet]);

  const plan = useMemo(() => planOf(sheet, phase, ctx), [sheet, phase, ctx]);
  const mine = marks?.[phase];
  const markOf = useCallback((id: string) => liveMark(mine?.[id], sheet), [mine, sheet]);
  const status = useCallback((id: string): SpotStatus => statusOf(plan.get(id), markOf(id)), [plan, markOf]);
  const byId = useMemo(() => new Map(sheet.spots.map((s) => [s.id, s])), [sheet]);

  /** Thứ tự đi kiểm: thứ phải tháo và cờ đỏ trước, rồi tới bích, van, support, mối nối */
  const walk = useMemo(
    () =>
      sheet.spots
        .filter((s) => (kind ? s.kind === kind : isKey(s)))
        .sort((a, b) => (ORDER.get(a.kind) ?? 99) - (ORDER.get(b.kind) ?? 99) || a.id.localeCompare(b.id, 'en', { numeric: true })),
    [sheet, kind]
  );

  const counts = useMemo(() => {
    const m = new Map<SpotKind, { n: number; done: number; ng: number }>();
    for (const s of sheet.spots) {
      const c = m.get(s.kind) ?? { n: 0, done: 0, ng: 0 };
      c.n++;
      const st = status(s.id);
      if (st === 'DONE') c.done++;
      if (st === 'NG') c.ng++;
      m.set(s.kind, c);
    }
    return m;
  }, [sheet, status]);

  const spot = sel ? byId.get(sel) : undefined;
  const row = bomPt ? sheet.bom.find((r) => r.pt === bomPt) : undefined;
  const open = Boolean(spot || row || info);

  const pick = useCallback(
    (id: string, near: string[] = []) => {
      setSel(id);
      setBomPt(null);
      setInfo(null);
      setNearby(near);
      setSnap((v) => (v === 'PEEK' ? 'HALF' : v));
    },
    []
  );

  // Đưa vị trí đang chọn vào giữa phần màn hình còn trống
  useEffect(() => {
    if (!spot || !image) return;
    const b = spot.box;
    const box: Box = spot.at
      ? [Math.min(b[0], spot.at[0]), Math.min(b[1], spot.at[1]), Math.max(b[2], spot.at[0]), Math.max(b[3], spot.at[1])]
      : b;
    const t = setTimeout(() => draw.current?.focus(box), 60);
    return () => clearTimeout(t);
    // Chỉ chạy khi đổi vị trí, không chạy lại khi tick từng mục
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, image, wide]);

  // Dòng BOM đang mở phải nằm ở phần màn hình không bị bảng che
  useEffect(() => {
    const box = row?.box;
    if (!box) return;
    const t = setTimeout(() => draw.current?.focus(box, 2), 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bomPt, wide]);

  /** Tra chéo chữ tại một điểm; found = false khi chỗ đó không có chữ */
  const ask = useCallback(
    async (x: number, y: number, r: number): Promise<boolean> => {
      const texts = await packTexts(pack);
      const page = texts.find((t) => t.page === sheet.page);
      if (!page) return false;
      const toks = unpack(page);
      const hit = tokenAt(toks, x, y, r);
      if (!hit) return false;
      setInfo({ result: lookup({ pack, sheets: p.sheets, ctx, texts }, sheet.page, toks, hit.tok), box: hit.box });
      setSel(null);
      setBomPt(null);
      setSnap('HALF');
      return true;
    },
    [pack, p.sheets, sheet, ctx]
  );

  // Chữ đang tra phải nằm ở phần màn hình không bị bảng che
  useEffect(() => {
    if (!info) return;
    const t = setTimeout(() => draw.current?.focus(info.box, 1.6), 60);
    return () => clearTimeout(t);
  }, [info, wide]);

  const tap = useCallback(
    (x: number, y: number, r: number) => {
      const line = sheet.bom.find((b) => x >= b.box[0] && x <= b.box[2] && y >= b.box[1] && y <= b.box[3]);
      if (line) {
        setSel(null);
        setInfo(null);
        setBomPt(line.pt);
        setSnap('HALF');
        return;
      }
      const hits = hitTest(kind ? sheet.spots.filter((s) => s.kind === kind) : sheet.spots, x, y, r);
      const first = () => pick(hits[0].s.id, hits.map((h) => h.s.id));
      // Ngón tay rơi đúng vào hộp chữ hay điểm nối của vị trí thì mở bảng kiểm; rơi vào chữ khác thì tra chữ đó
      if (hits.length && (kind || hits[0].d < r * 0.35)) return first();
      ask(x, y, hits.length ? r * 0.25 : r)
        .catch(() => false)
        .then((found) => {
          if (found) return;
          if (hits.length) return first();
          setSel(null);
          setBomPt(null);
          setInfo(null);
        });
    },
    [sheet, kind, pick, ask]
  );

  const write = (id: string, change: (m: SpotMark) => SpotMark | null) => {
    const base = marks ?? emptyMarks(pack.id, sheet.isoDrawing);
    const d = deviceId();
    const cur = liveMark(base[phase][id], sheet) ?? { c: {}, by: p.inspector, at: '' };
    // Ghi đè kết quả của máy khác thì nhớ lại, để khi gộp hai gói biết đây là lần sửa có chủ ý
    const seen = cur.at && cur.d !== d ? [...(cur.seen ?? []), `${cur.d ?? ''}|${cur.at}`].slice(-20) : cur.seen;
    const next = change({ ...cur, by: p.inspector, at: new Date().toISOString(), rev: sheet.rev, d, seen });
    const all = { ...base[phase] };
    if (next && (Object.keys(next.c).length || next.note)) all[id] = next;
    else delete all[id];
    p.onMarks({ ...base, [phase]: all });
  };

  const setVerdict = (id: string, v: Verdict | null) => {
    if (!spot) return;
    write(spot.id, (m) => {
      const c = { ...m.c };
      if (v) c[id] = v;
      else delete c[id];
      return { ...m, c, bulk: false };
    });
  };

  const step = (d: 1 | -1, pendingOnly = false) => {
    if (!walk.length) return;
    const at = walk.findIndex((s) => s.id === sel);
    for (let k = 1; k <= walk.length; k++) {
      const s = walk[(at + d * k + walk.length * 2) % walk.length];
      const st = status(s.id);
      if (!pendingOnly || (s.id !== sel && st !== 'DONE' && st !== 'NG')) {
        pick(s.id);
        return;
      }
    }
    setSel(null);
  };

  const passRest = () => {
    if (!spot) return;
    const items = plan.get(spot.id) ?? [];
    if (items.some((i) => !markOf(spot.id)?.c[i.id]))
      write(spot.id, (m) => ({ ...m, bulk: false, c: { ...Object.fromEntries(items.map((i) => [i.id, 'OK' as Verdict])), ...m.c } }));
    step(1, true);
  };

  const passGroup = () => {
    if (!kind) return;
    const left = walk.filter((s) => status(s.id) === 'NONE');
    if (!left.length) return;
    if (!window.confirm(`Xác nhận ĐẠT cho ${left.length} ${KIND_LABEL[kind].toLowerCase()} chưa kiểm trên ISO này?\n\nBáo cáo sẽ ghi rõ là "xác nhận theo nhóm".`)) return;
    const base = marks ?? emptyMarks(pack.id, sheet.isoDrawing);
    const at = new Date().toISOString();
    const add = Object.fromEntries(
      left.map((s) => [s.id, { by: p.inspector, at, bulk: true, rev: sheet.rev, d: deviceId(), c: Object.fromEntries((plan.get(s.id) ?? []).map((i) => [i.id, 'OK' as Verdict])) }])
    );
    p.onMarks({ ...base, [phase]: { ...base[phase], ...add } });
  };

  const punch = () => {
    if (!spot) return;
    const items = plan.get(spot.id) ?? [];
    const bad = items.filter((i) => markOf(spot.id)?.c[i.id] === 'NG');
    const mats = materialLines(spot, sheet, ctx);
    const rules = checksFor(spot, sheet, phase, ctx);
    const wrong = bad.map((b) => {
      const m = mats.find((x) => x.id === b.id);
      if (m) return { what: `${m.letter} ${m.name} không đúng BOM`, need: `${m.letter}: ${m.row.desc} (${m.row.ns}")` };
      const r = rules.find((x) => x.id === b.id);
      return { what: `không đạt “${r?.text ?? b.clause}”`, need: [r?.expect, r?.ref].filter(Boolean).join(' – ') };
    });
    const clause = (bad[0] ?? items[0])?.clause;
    p.onPunch({
      isoDrawing: sheet.isoDrawing,
      lineNo: sheet.lineNo,
      tagNo: spot.tag ?? spot.title,
      sourcePage: sheet.page,
      discipline: spot.kind === 'JOINT' && !/^(SJ|FJ|FFJ)$/.test(spot.jointType ?? '') ? 'PIPING' : (DISCIPLINE[spot.kind] ?? 'PIPING'),
      clauseId: clause ? `${phase === 'P02' ? 'P02A' : 'P05A'}-${clause}` : undefined,
      title: `${spot.tag ?? spot.title}: ${wrong.map((w) => w.what).join('; ') || 'cần khắc phục'}`,
      description: wrong.map((w) => w.need).filter(Boolean).map((t) => `Yêu cầu ${t}`).join('\n'),
    });
  };

  const markers = useMemo<CanvasMarker[]>(
    () =>
      sheet.spots
        .filter((s) => (kind ? s.kind === kind : isKey(s) || s.id === sel))
        .map((s) => ({ id: s.id, box: s.box, at: s.at, status: status(s.id), round: s.kind === 'JOINT' })),
    [sheet, kind, sel, status]
  );

  const follow = (l: LookupLink) => {
    if (l.std) p.onStd(l.std.doc, l.std.page);
    else if (l.iso === sheet.isoDrawing && l.spot) pick(l.spot);
    else if (l.iso && l.iso !== sheet.isoDrawing) p.onGo(l.iso, l.spot);
    else if (l.page) p.onOpenPage(l.page, l.query, l.packId);
  };

  const highlight = useMemo<Box[]>(() => {
    if (info) return [info.box];
    if (row) return [row.box, ...sheet.spots.filter((s) => s.refs.includes(row.pt)).map((s) => s.box)];
    if (!spot) return [];
    const mate = spot.mate ? byId.get(spot.mate) : undefined;
    return [...spot.refs, ...(spot.kind === 'FLANGE' ? (mate?.refs ?? []).filter((n) => sheet.bom.find((r) => r.pt === n)?.cat === 'BOLTS') : [])]
      .map((n) => sheet.bom.find((r) => r.pt === n)?.box)
      .filter((b): b is Box => Boolean(b));
  }, [info, row, spot, sheet, byId]);

  const fitBox = useMemo<Box | undefined>(() => {
    const bs = sheet.spots.filter((s) => s.kind !== 'REVISION').map((s) => s.box);
    if (!bs.length) return undefined;
    return [Math.min(...bs.map((b) => b[0])) - 12, Math.min(...bs.map((b) => b[1])) - 12, Math.max(...bs.map((b) => b[2])) + 12, Math.max(...bs.map((b) => b[3])) + 12];
  }, [sheet]);

  const bomBox = useMemo<Box | undefined>(() => {
    const bs = sheet.bom.map((r) => r.box);
    if (!bs.length) return undefined;
    return [Math.min(...bs.map((b) => b[0])), Math.min(...bs.map((b) => b[1])), Math.max(...bs.map((b) => b[2])), Math.max(...bs.map((b) => b[3]))];
  }, [sheet]);

  const at = p.sheets.findIndex((s) => s.isoDrawing === sheet.isoDrawing);
  const prog = sheetProgress(sheet, phase, ctx, marks);
  const finished = prog.done + prog.ng === prog.total;
  const kinds = [...KEY_KINDS, ...MORE].filter((k) => counts.has(k));
  // Lúc chưa mở bảng: chừa hàng nút dưới đáy để không che bảng vật tư
  const cover = open ? (wide ? 0 : snap === 'PEEK' ? PEEK_PX : HALF) : wide ? 72 : 132;
  const closePanel = () => {
    setSel(null);
    setBomPt(null);
    setInfo(null);
  };

  const panel = spot ? (
    <SpotPanel
      sheet={sheet}
      spot={spot}
      phase={phase}
      ctx={ctx}
      mark={markOf(spot.id)}
      stale={mine?.[spot.id] && !markOf(spot.id) ? mine[spot.id] : undefined}
      status={status(spot.id)}
      hasPunch={p.punches.some((x) => x.status === 'OPEN' && x.isoDrawing === sheet.isoDrawing && x.tagNo === (spot.tag ?? spot.title))}
      findings={findingsForSpot(p.findings, sheet, spot).filter((f) => f.group !== 'Loại vật tư')}
      nearby={nearby.map((id) => byId.get(id)).filter((s): s is IsoSpot => Boolean(s))}
      index={Math.max(0, walk.findIndex((s) => s.id === spot.id))}
      count={walk.length}
      supportPage={spot.tag ? (findSupport(ctx.supports, spot.tag)?.sourcePage ?? pack.supportPages?.[spot.tag]) : undefined}
      canMap3d={navigator.onLine}
      onVerdict={setVerdict}
      onNote={(note) => write(spot.id, (m) => ({ ...m, note }))}
      onPassRest={passRest}
      onStep={(d) => step(d)}
      onPick={(id) => pick(id, nearby)}
      onPunch={punch}
      onOpenPage={p.onOpenPage}
      onMap3d={() =>
        p.onMap3d(
          spot.kind === 'SUPPORT' && spot.tag
            ? { kind: 'sup', code: spot.tag, isoDrawing: sheet.isoDrawing, lineNo: sheet.lineNo }
            : spot.spool
              ? { kind: 'spool', code: spot.spool, isoDrawing: sheet.isoDrawing, lineNo: sheet.lineNo }
              : { kind: 'iso', code: sheet.isoDrawing, isoDrawing: sheet.isoDrawing, lineNo: sheet.lineNo }
        )
      }
      photos={p.photos.filter((x) => x.iso === sheet.isoDrawing && x.spotId === spot.id)}
      onPhoto={(f) => p.onPhoto(sheet.isoDrawing, spot.id, f)}
      onDeletePhoto={p.onDeletePhoto}
      onScan={() => {
        const f = spot.kind === 'FLANGE' ? flangeFacts(spot, sheet, ctx) : null;
        p.onScan({ iso: sheet.isoDrawing, spot: spot.id, label: spot.kind === 'FLANGE' ? `${isoKey(sheet.isoDrawing)} ${spot.tag ?? ''}` : (spot.tag ?? spot.title), bolt: f?.bolt && boltColour(f.bolt.desc) });
      }}
      onLookup={() => {
        ask((spot.box[0] + spot.box[2]) / 2, (spot.box[1] + spot.box[3]) / 2, 30).catch(() => false);
      }}
      onStd={p.onStd}
      onClose={closePanel}
    />
  ) : info ? (
    <LookupPanel result={info.result} onLink={follow} onClose={closePanel} />
  ) : row ? (
    <BomPanel row={row} users={sheet.spots.filter((s) => s.refs.includes(row.pt))} onPick={pick} onClose={closePanel} />
  ) : null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900" data-testid="iso-viewer">
      <header className={`border-b-4 bg-slate-900 pt-[env(safe-area-inset-top)] text-white ${PHASE_LINE[phase]}`}>
        <div className="flex items-center gap-1 py-1 pr-2">
          <button type="button" onClick={p.onBack} aria-label="Về danh sách ISO" className="flex h-12 w-12 shrink-0 items-center justify-center">
            <ArrowLeft className="h-6 w-6" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg leading-tight font-bold tabular-nums" data-testid="iso-title">
              {isoKey(sheet.isoDrawing)} <span className="text-sm font-normal text-slate-300">Rev {sheet.rev || '?'}</span>
            </p>
            <p className="truncate text-xs text-slate-300">
              {prog.done}/{prog.total} xong{prog.ng ? `, ${prog.ng} lỗi` : ''} · {sheet.lineNo}
            </p>
          </div>
          <PhaseSwitch short value={phase} onChange={p.onPhase} />
        </div>
      </header>

      {/* Đang mở bảng kiểm thì nhường chỗ cho bản vẽ */}
      {(!open || (wide > 0 && tall)) && (
        <div className="flex gap-1.5 overflow-x-auto bg-white px-2 py-1.5" role="group" aria-label="Lọc loại vị trí">
          {kinds.map((k) => {
            const c = counts.get(k)!;
            const on = kind === k;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setKind(on ? null : k);
                  closePanel();
                }}
                className={`h-11 shrink-0 rounded-lg border px-3 text-sm font-bold tabular-nums ${on ? 'border-sky-900 bg-sky-900 text-white' : c.ng ? 'border-red-700 text-red-800' : c.done === c.n ? 'border-emerald-700 text-emerald-800' : 'border-slate-300 text-slate-800'}`}
              >
                {KIND_LABEL[k]} {c.done}/{c.n}
              </button>
            );
          })}
        </div>
      )}

      <div className="relative min-h-0 flex-1 bg-slate-300">
        {image ? (
          <DrawingCanvas
            ref={draw}
            image={image}
            markers={markers}
            selectedId={sel}
            highlight={highlight}
            fitBox={fitBox}
            insetBottom={cover}
            insetRight={open ? wide : 0}
            hideMarkers={clean}
            onTap={tap}
            label={`Bản vẽ ISO ${sheet.isoDrawing}. Chạm vào mối bích, mối nối, van, support hoặc dòng BOM để mở bảng kiểm.`}
          />
        ) : (
          <p className="absolute inset-x-6 top-1/4 rounded-lg bg-white p-4 text-center text-sm font-bold text-slate-800" role="status">
            {error || (p.hasPdf ? 'Đang dựng bản vẽ lần đầu…' : 'Đang mở bản vẽ…')}
          </p>
        )}

        {image && !(open && !wide && snap === 'FULL') && (
          <div
            className="absolute flex gap-2"
            style={{ right: (open ? wide : 0) + 8, bottom: open && !wide ? `calc(${snap === 'PEEK' ? `${PEEK_PX}px` : `${HALF * 100}%`} + 8px)` : 'calc(76px + env(safe-area-inset-bottom))' }}
          >
            {tools && (
              <>
                <ToolButton label="Phóng to" onClick={() => draw.current?.zoomBy(1.7)}>
                  <Plus className="h-6 w-6" />
                </ToolButton>
                <ToolButton label="Thu nhỏ" onClick={() => draw.current?.zoomBy(1 / 1.7)}>
                  <Minus className="h-6 w-6" />
                </ToolButton>
                <ToolButton label={clean ? 'Hiện dấu kiểm' : 'Ẩn dấu kiểm'} onClick={() => setClean((v) => !v)}>
                  {clean ? <Eye className="h-6 w-6" /> : <EyeOff className="h-6 w-6" />}
                </ToolButton>
              </>
            )}
            {!tools && !open && (
              <>
                <ToolButton label="Tới bảng vật tư" onClick={() => bomBox && draw.current?.focus(bomBox)}>
                  <TableProperties className="h-6 w-6" />
                </ToolButton>
                <ToolButton label="Chụp tag" onClick={() => p.onScan()}>
                  <ScanLine className="h-6 w-6" />
                </ToolButton>
              </>
            )}
            {!tools && (
              <ToolButton label="Xem toàn tuyến" onClick={() => draw.current?.fit()}>
                <Maximize2 className="h-6 w-6" />
              </ToolButton>
            )}
            <ToolButton label="Công cụ khác" on={tools} onClick={() => setTools((v) => !v)}>
              <Ellipsis className="h-6 w-6" />
            </ToolButton>
          </div>
        )}

        {!open && (
          <div className="absolute inset-x-0 bottom-0 space-y-2 px-2 pb-[max(8px,env(safe-area-inset-bottom))]" style={{ right: 0 }}>
            {kind && isKey({ kind } as IsoSpot) && walk.some((s) => status(s.id) === 'NONE') && (
              <button type="button" onClick={passGroup} className="h-12 rounded-xl border-2 border-emerald-700 bg-white px-4 text-sm font-bold text-emerald-800 shadow-lg">
                Đạt cả nhóm {KIND_LABEL[kind].toLowerCase()}
              </button>
            )}
            <div className="flex gap-2">
              <button type="button" disabled={at <= 0} onClick={() => p.onGo(p.sheets[at - 1].isoDrawing)} aria-label="ISO trước" className="flex h-14 w-13 shrink-0 items-center justify-center rounded-xl border border-slate-400 bg-white shadow-lg disabled:text-slate-400">
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button type="button" onClick={() => (finished && !kind ? p.onNextIso() : step(1, true))} className="h-14 min-w-0 flex-1 rounded-xl bg-sky-900 px-3 text-base leading-tight font-bold text-white shadow-lg">
                {kind ? `Kiểm ${KIND_LABEL[kind].toLowerCase()} chưa xong` : finished ? 'Sang ISO chưa xong' : `Kiểm tiếp (còn ${prog.total - prog.done - prog.ng})`}
              </button>
              <button type="button" disabled={at >= p.sheets.length - 1} onClick={() => p.onGo(p.sheets[at + 1].isoDrawing)} aria-label="ISO sau" className="flex h-14 w-13 shrink-0 items-center justify-center rounded-xl border border-slate-400 bg-white shadow-lg disabled:text-slate-400">
                <ChevronRight className="h-6 w-6" />
              </button>
            </div>
          </div>
        )}

        {open &&
          (wide ? (
            <div style={{ width: wide }} className="absolute inset-y-0 right-0 z-10 bg-white pt-2 shadow-xl">
              {panel}
            </div>
          ) : (
            <BottomSheet snap={snap} onSnap={setSnap} onClose={closePanel}>
              {panel}
            </BottomSheet>
          ))}
      </div>
    </div>
  );
}
