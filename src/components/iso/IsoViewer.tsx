'use client';

import { ArrowLeft, Box as Cube, ChevronDown, ChevronLeft, ChevronRight, Eye, EyeOff, Fullscreen, Home, Maximize2, Minimize2, Minus, Plus, Scan, Search, TableProperties, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import BottomSheet, { HALF, PEEK_PX, Snap } from '@/components/BottomSheet';
import type { OpenPage } from '@/components/iso/SupportDocs';
import DrawingCanvas, { CanvasMarker, DrawingHandle } from '@/components/iso/DrawingCanvas';
import QuickList from '@/components/iso/QuickList';
import SpotPanel, { BomPanel } from '@/components/iso/SpotPanel';
import LookupPanel from '@/components/LookupPanel';
import TimestampCameraModal, { CapturedPhoto } from '@/components/TimestampCameraModal';
import { PHASE_LINE, PhaseSwitch, ToolButton } from '@/components/ui';
import { Finding, findingsForSpot } from '@/lib/cross-check';
import { IsoMarks, PageImage, PhotoInfo, getPdf } from '@/lib/db';
import { KEY_KINDS, KIND_LABEL, PackContext, Phase, Verdict, isoKey } from '@/lib/iso-checks';
import { around, boxGap } from '@/lib/hit';
import { Box, IsoSheet, IsoSpot, SpotKind } from '@/lib/iso-parser';
import { findSupport } from '@/lib/sps';
import { LookupLink, LookupResult, StdDoc, lookup, packTexts } from '@/lib/lookup';
import { withVerdict, writeMark } from '@/lib/marks';
import { tokenAt, unpack } from '@/lib/page-text';
import { toDataUrl } from '@/lib/photo';
import { renderRegion } from '@/lib/pdf-session';
import type { PidPair } from '@/lib/pid-compare';
import { ensurePage } from '@/lib/prepare';
import { SpotStatus, isKey, liveMark, planOf, sheetProgress, statusOf } from '@/lib/progress';
import { PunchSeed, seedFor, seedForPrint } from '@/lib/punch-seed';
import { QuickRow } from '@/lib/quick';
import { MUST_LOOK, PRINT, PRINT_OK, byRoute, walkOf } from '@/lib/walk';
import { Map3DTarget, PunchItem, TestPackData } from '@/types/qc';

interface Props {
  pack: TestPackData;
  sheets: IsoSheet[];
  sheet: IsoSheet;
  startSpot?: string;
  phase: Phase;
  ctx: PackContext;
  marks?: IsoMarks;
  allMarks?: Record<string, IsoMarks>;
  findings: Finding[];
  /** kết quả so tờ ISO này với P&ID */
  pairs: PidPair[];
  inspector: string;
  companyName: string;
  hasPdf: boolean;
  onPhase: (p: Phase) => void;
  onMarks: (m: IsoMarks) => void;
  onSheet: (s: IsoSheet) => void;
  onGo: (iso: string, spot?: string) => void;
  photos: PhotoInfo[];
  punches: PunchItem[];
  /** mở ISO kế tiếp còn vị trí chưa kiểm */
  onNextIso: () => void;
  onAddPhotos: (iso: string, spot: string, shots: CapturedPhoto[]) => void;
  onUpdatePhoto: (id: string, patch: { text?: string; punchCat?: 'A' | 'B' | 'C' }) => void;
  onDeletePhoto: (id: string) => void;
  onBoltProcedure: (iso: string, spotId: string) => void;
  onStd: (doc: StdDoc, page: number) => void;
  onPunch: (seed: PunchSeed) => void;
  onCompare: (pair?: string) => void;
  onOpenPage: OpenPage;
  onMap3d: (t: Map3DTarget) => void;
  onHome?: () => void;
  onBack: () => void;
}

const MORE: SpotKind[] = ['PIPE', 'SPOOL', 'CONTINUATION', 'REVISION', 'SLOPE', 'NOTE'];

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
      // Hai hộp chữ chồng nhau: ngón tay gần tâm hộp nào hơn thì là hộp đó
      const gap = boxGap(x, y, s.box);
      let d = gap + Math.hypot(x - c[0], y - c[1]) * 0.03;
      if (s.at) d = Math.min(d, Math.hypot(x - s.at[0], y - s.at[1]), dist2Seg(x, y, c, s.at) + r * 0.35);
      // Cờ đỏ và đoạn ống thường đè lên mối bích: ưu tiên mối bích, van, support
      const bias = MORE.includes(s.kind) ? (gap ? r * 0.3 : 0) : s.kind === 'LIMIT' ? r * 0.12 : 0;
      return { s, d: d + bias };
    })
    .filter((o) => o.d < r * 1.7)
    .sort((a, b) => a.d - b.d)
    .slice(0, 5);
}

export default function IsoViewer(p: Props) {
  const { pack, sheet, phase, ctx, marks } = p;
  const draw = useRef<DrawingHandle>(null);
  const [image, setImage] = useState<PageImage | null>(null);
  const [error, setError] = useState('');
  const [sel, setSel] = useState<string | null>(p.startSpot ?? null);
  /** vị trí đang tới khi đi dọc ống bằng danh sách */
  const [at, setAt] = useState<string | null>(null);
  const [bomPt, setBomPt] = useState<number | null>(null);
  const [nearby, setNearby] = useState<string[]>([]);
  const [kind, setKind] = useState<SpotKind | null>(null);
  const [clean, setClean] = useState(false);
  const [fullView, setFullView] = useState(false);
  const [isBrowserFs, setIsBrowserFs] = useState(false);
  const canBrowserFs = useSyncExternalStore(
    () => () => undefined,
    () => Boolean(document.fullscreenEnabled),
    () => false
  );
  const [snap, setSnap] = useState<Snap>('HALF');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [isoQuery, setIsoQuery] = useState('');
  const [isoFilter, setIsoFilter] = useState<'ALL' | 'LEFT' | 'NG'>('ALL');
  const [cameraCtx, setCameraCtx] = useState<{ spotId: string; locationLine: string; spot?: IsoSpot } | null>(null);
  const [info, setInfo] = useState<{ result: LookupResult; box: Box } | null>(null);
  /** bề ngang bảng kiểm khi đặt bên phải (xoay ngang máy, máy tính bảng); 0 là đặt ở đáy */
  const [wide, setWide] = useState(0);
  /** màn hình đủ cao để giữ hàng lọc khi bảng kiểm nằm bên phải */
  const [tall, setTall] = useState(false);
  const { onSheet } = p;

  useEffect(() => {
    const f = () => {
      setWide(
        innerWidth >= 1280
          ? Math.min(500, Math.round(innerWidth * 0.3))
          : innerWidth >= 640 && innerWidth > innerHeight
            ? Math.min(420, Math.round(innerWidth * 0.46))
            : 0
      );
      setTall(innerHeight >= 560);
    };
    const onFs = () => setIsBrowserFs(Boolean(document.fullscreenElement));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullView(false);
    };
    f();
    window.addEventListener('resize', f);
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', f);
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const toggleFullView = useCallback(() => {
    setFullView((prev) => {
      const next = !prev;
      window.setTimeout(() => draw.current?.fit(), 90);
      return next;
    });
  }, []);

  const toggleBrowserFullscreen = useCallback(() => {
    if (typeof document === 'undefined' || !document.fullscreenEnabled) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else document.documentElement.requestFullscreen().catch(() => undefined);
  }, []);

  useEffect(() => {
    let dead = false;
    ensurePage(pack.id, sheet.page, 'ISO')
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

  const walk = useMemo(() => walkOf(sheet, phase), [sheet, phase]);
  /** Thứ tự bước tới, bước lui: dọc ống; đang xem mối nối, phụ kiện thì đi trong nhóm đó */
  const seqFor = useCallback(
    (id: string | null): IsoSpot[] => {
      const singles = walk.singles.map((x) => x.spot);
      const s = id ? byId.get(id) : undefined;
      const only = kind ?? (s && !singles.includes(s) ? s.kind : null);
      return only ? sheet.spots.filter((x) => x.kind === only && !x.out).sort(byRoute(sheet)) : singles;
    },
    [walk, byId, kind, sheet]
  );

  const counts = useMemo(() => {
    const m = new Map<SpotKind, { n: number; done: number; ng: number }>();
    for (const s of sheet.spots) {
      if (s.out) continue;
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
  const here = sel ?? (open ? null : at);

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

  // Đưa vị trí đang chọn, hoặc vị trí danh sách đang tới, vào giữa phần màn hình còn trống
  useEffect(() => {
    const s = here ? byId.get(here) : undefined;
    if (!s || !image) return;
    const t = setTimeout(() => draw.current?.focus(around(s.box, s.at), sel ? 3 : 2.2), 60);
    return () => clearTimeout(t);
    // Chỉ chạy khi đổi vị trí, không chạy lại khi tick từng mục
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here, image, wide]);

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

  const pen = { packId: pack.id, sheet, phase, by: p.inspector };
  const planIds = (id: string) => (plan.get(id) ?? []).map((i) => i.id);

  /** Thứ phải tháo và chi tiết của nó trên hình là một: cái này đạt thì cái kia đạt theo */
  const withMates = (next: IsoMarks, id: string): IsoMarks => {
    const also = walk.singles.find((x) => x.spot.id === id)?.also ?? [];
    const done = planIds(id).every((k) => ['OK', 'NA'].includes(next[phase][id]?.c[k] ?? ''));
    let out = next;
    for (const s of done ? also : []) if (status(s.id) === 'NONE') out = writeMark(out, pen, s.id, withVerdict(planIds(s.id), 'OK'));
    return out;
  };

  const onRow = (r: QuickRow, v: Verdict | null) => {
    if (spot) p.onMarks(withMates(writeMark(marks, pen, spot.id, withVerdict(r.parts.map((x) => x.id), v)), spot.id));
  };

  /** Vị trí kế tiếp chưa kiểm, tính từ id trở đi rồi vòng lại đầu */
  const nextLeft = (id: string | null, skip: string[] = []): string | null => {
    const seq = seqFor(id);
    const from = seq.findIndex((s) => s.id === id);
    for (let k = 1; k <= seq.length; k++) {
      const s = seq[(from + k + seq.length) % seq.length];
      const st = status(s.id);
      if (!skip.includes(s.id) && st !== 'DONE' && st !== 'NG') return s.id;
    }
    return null;
  };

  const step = (d: 1 | -1) => {
    const seq = seqFor(sel);
    if (!seq.length) return;
    const from = seq.findIndex((s) => s.id === sel);
    pick(seq[(from + d + seq.length) % seq.length].id);
  };

  const passRest = () => {
    if (!spot) return;
    const ids = planIds(spot.id).filter((id) => !markOf(spot.id)?.c[id]);
    if (ids.length) p.onMarks(withMates(writeMark(marks, pen, spot.id, withVerdict(ids, 'OK')), spot.id));
    const next = nextLeft(spot.id, [spot.id]);
    if (next) pick(next);
    else closePanel();
  };

  /** Dấu đạt ở danh sách: một vị trí thì bấm lại là bỏ dấu; cả nhóm thì không đụng tới cái đã báo lỗi */
  const tick = (list: IsoSpot[], bulk: boolean) => {
    const all = list.every((s) => status(s.id) === 'DONE');
    if (all && bulk && !window.confirm(`Bỏ dấu đạt của ${list.length} vị trí này?`)) return;
    let next = marks;
    for (const s of list) {
      const st = status(s.id);
      if (bulk && !all && (st === 'NG' || st === 'DONE')) continue;
      const ids = planIds(s.id);
      next = writeMark(next, pen, s.id, (m) => ({ ...withVerdict(ids, all ? null : 'OK')(m), bulk }));
    }
    if (next && next !== marks) p.onMarks(next);
    if (!all && !bulk) setAt(nextLeft(list[0].id, list.map((s) => s.id)));
  };

  /** Sai khác hồ sơ mức nặng thì phải bấm riêng, không gom vào “còn lại đạt hết” */
  const alarmed = new Set(p.findings.filter((f) => f.iso === sheet.isoDrawing && f.level === 'ERROR' && f.spotId).map((f) => f.spotId!));
  const mates = new Set(walk.singles.flatMap((x) => x.also.map((s) => s.id)));
  const todo = sheet.spots.filter((s) => isKey(s) && ['NONE', 'PART'].includes(status(s.id)));
  const isMust = (s: IsoSpot) => MUST_LOOK.includes(s.kind) || alarmed.has(s.id) || mates.has(s.id);
  const rest = todo.filter((s) => !isMust(s));
  const must = todo.filter((s) => isMust(s) && !mates.has(s.id));

  const passAll = () => {
    if (!rest.length) {
      if (!must.length) return p.onNextIso();
      setAt(must[0].id);
      return pick(must[0].id);
    }
    if (!window.confirm(`Ghi ĐẠT cho ${rest.length} vị trí còn lại của ${isoKey(sheet.isoDrawing)}?${must.length ? `\n\nCòn ${must.length} chỗ phải bấm riêng: cờ đỏ, thứ phải tháo, chỗ sai khác hồ sơ.` : ''}\n\nBáo cáo sẽ ghi là "xác nhận theo nhóm".`)) return;
    let next = marks;
    for (const s of rest) next = writeMark(next, pen, s.id, (m) => ({ ...m, bulk: true, c: { ...Object.fromEntries(planIds(s.id).map((id) => [id, 'OK' as Verdict])), ...m.c } }));
    if (next) p.onMarks(next);
    setAt(must[0]?.id ?? null);
  };

  const fail = (s: IsoSpot, r?: QuickRow) => p.onPunch(seedFor(s, sheet, phase, ctx, markOf(s.id), r));
  const onFinding = (f: Finding) => (f.pair ? p.onCompare(f.pair) : f.otherPage ? p.onOpenPage(f.otherPage, spot?.tag) : undefined);

  const markers = useMemo<CanvasMarker[]>(
    () =>
      sheet.spots
        .filter((s) => s.id === sel || (kind ? s.kind === kind : KEY_KINDS.includes(s.kind)))
        .map((s) => ({ id: s.id, box: s.box, at: s.at, status: s.out ? ('NONE' as const) : status(s.id), round: s.kind === 'JOINT', flag: s.kind === 'LIMIT', off: s.out })),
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

  const no = p.sheets.findIndex((s) => s.isoDrawing === sheet.isoDrawing);
  const prog = sheetProgress(sheet, phase, ctx, marks);
  const pickerRows = useMemo(() => {
    if (!pickerOpen) return [];
    const q = isoQuery.trim().toLowerCase();
    return p.sheets
      .map((s, idx) => ({
        s,
        idx,
        pr: sheetProgress(s, phase, ctx, p.allMarks?.[s.isoDrawing] ?? (s.isoDrawing === sheet.isoDrawing ? marks : undefined)),
      }))
      .filter(({ s, pr }) => {
        if (isoFilter === 'LEFT' && pr.done + pr.ng >= pr.total) return false;
        if (isoFilter === 'NG' && !pr.ng) return false;
        if (!q) return true;
        return (
          isoKey(s.isoDrawing).toLowerCase().includes(q) ||
          s.isoDrawing.toLowerCase().includes(q) ||
          s.lineNo.toLowerCase().includes(q)
        );
      });
  }, [pickerOpen, isoQuery, isoFilter, p.sheets, p.allMarks, sheet.isoDrawing, marks, phase, ctx]);
  const kinds = [...KEY_KINDS, ...MORE].filter((k) => counts.has(k));
  const cover = wide ? 0 : snap === 'PEEK' ? PEEK_PX : HALF;
  const closePanel = () => {
    if (sel) setAt(sel);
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
      findings={findingsForSpot(p.findings, sheet, spot)}
      nearby={nearby.map((id) => byId.get(id)).filter((s): s is IsoSpot => Boolean(s))}
      index={Math.max(0, seqFor(spot.id).findIndex((s) => s.id === spot.id))}
      count={seqFor(spot.id).length}
      pair={p.pairs.find((x) => x.spot === spot.id)}
      supportPage={spot.tag ? (findSupport(ctx.supports, spot.tag)?.sourcePage ?? pack.supportPages?.[spot.tag]) : undefined}
      canMap3d={navigator.onLine}
      onRow={onRow}
      onFail={(r) => fail(spot, r)}
      onNote={(note) => p.onMarks(writeMark(marks, pen, spot.id, (m) => ({ ...m, note })))}
      onPassRest={passRest}
      onStep={step}
      onPick={(id) => pick(id, nearby)}
      onCompare={() => p.onCompare(p.pairs.find((x) => x.spot === spot.id)?.id)}
      onFinding={onFinding}
      onOpenPage={p.onOpenPage}
      onMap3d={() =>
        p.onMap3d(
          spot.kind === 'SUPPORT' && spot.tag
            ? { kind: 'sup', code: spot.tag, isoDrawing: sheet.isoDrawing, lineNo: sheet.lineNo }
            : ['VALVE', 'ITEM', 'REMOVE'].includes(spot.kind) && spot.tag
              ? { kind: 'tag', code: spot.tag, isoDrawing: sheet.isoDrawing, lineNo: sheet.lineNo }
              : spot.spool
                ? { kind: 'spool', code: spot.spool, isoDrawing: sheet.isoDrawing, lineNo: sheet.lineNo }
                : { kind: 'iso', code: sheet.isoDrawing, isoDrawing: sheet.isoDrawing, lineNo: sheet.lineNo }
        )
      }
      photos={p.photos.filter((x) => x.iso === sheet.isoDrawing && x.spotId === spot.id)}
      onOpenCamera={() =>
        setCameraCtx({
          spotId: spot.id,
          spot,
          locationLine: `ISO ${isoKey(sheet.isoDrawing)} · ${spot.tag ?? spot.title} · ${phase === 'P02' ? 'P02-A' : 'P05-A'}`,
        })
      }
      onUpdatePhoto={p.onUpdatePhoto}
      onDeletePhoto={p.onDeletePhoto}
      onBoltProcedure={() => p.onBoltProcedure(sheet.isoDrawing, spot.id)}
      onStd={p.onStd}
      onClose={closePanel}
    />
  ) : info ? (
    <LookupPanel result={info.result} onLink={follow} onClose={closePanel} />
  ) : row ? (
    <BomPanel row={row} users={sheet.spots.filter((s) => s.refs.includes(row.pt))} onPick={pick} onClose={closePanel} />
  ) : (
    <QuickList
      sheet={sheet}
      phase={phase}
      ctx={ctx}
      kind={kind}
      at={at}
      statusOf={status}
      print={markOf(PRINT)?.c[PRINT_OK]}
      pairs={p.pairs}
      findings={p.findings.filter((f) => f.iso === sheet.isoDrawing && f.group !== 'P&ID' && !(f.spotId && byId.has(f.spotId)))}
      photos={p.photos.filter((x) => x.iso === sheet.isoDrawing && x.spotId === PRINT)}
      left={rest.length}
      must={must.length}
      hasPrev={no > 0}
      hasNext={no < p.sheets.length - 1}
      onPrint={(v) => {
        if (v === 'NG') return p.onPunch(seedForPrint(sheet));
        const undo = markOf(PRINT)?.c[PRINT_OK] === 'OK';
        p.onMarks(writeMark(marks, pen, PRINT, withVerdict([PRINT_OK], undo ? null : 'OK')));
        // Bản in đúng rồi thì đưa ngay tới vị trí đầu tiên trên ống
        if (!undo && !at) setAt(nextLeft(null));
      }}
      onOk={tick}
      onNg={(s) => fail(s)}
      onOpen={(id) => pick(id)}
      onKind={(k) => {
        setKind(k);
        setAt(null);
      }}
      onCompare={p.onCompare}
      onFinding={onFinding}
      onRest={passAll}
      onOpenCamera={() =>
        setCameraCtx({
          spotId: PRINT,
          locationLine: `ISO ${isoKey(sheet.isoDrawing)} · Bản in Rev ${sheet.rev || '?'} · ${phase === 'P02' ? 'P02-A' : 'P05-A'}`,
        })
      }
      onUpdatePhoto={p.onUpdatePhoto}
      onDeletePhoto={p.onDeletePhoto}
      onIso={(d) => p.onGo(p.sheets[no + d].isoDrawing)}
    />
  );

  const sharpRender = useCallback(
    (rect: Box, pixelW: number, pixelH: number, signal: AbortSignal) =>
      p.hasPdf ? renderRegion(pack.id, () => getPdf(pack.id), sheet.page, rect, pixelW, pixelH, signal) : Promise.resolve(null),
    [p.hasPdf, pack.id, sheet.page]
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0B1528]" data-testid="iso-viewer">
      {!fullView && (
        <header className={`border-b-[3px] bg-[#0B1528] pt-[env(safe-area-inset-top)] text-white ${PHASE_LINE[phase]}`}>
          <div className="flex items-center gap-1 py-1 pr-2 pl-1">
          <button type="button" onClick={p.onBack} aria-label="Về danh sách ISO" className="flex h-11 w-10 shrink-0 items-center justify-center rounded-lg text-slate-200 hover:bg-slate-800">
            <ArrowLeft className="h-5 w-5" />
          </button>

          {p.onHome && (
            <button
              type="button"
              onClick={p.onHome}
              data-testid="iso-home-btn"
              aria-label="Về trang chủ"
              title="Về trang chủ"
              className="relative flex h-9 shrink-0 items-center gap-1 rounded-xl bg-amber-400 px-2 text-xs font-bold text-slate-950 shadow-xs transition before:absolute before:-inset-x-0.5 before:-inset-y-1 hover:bg-amber-300 active:scale-95"
            >
              <Home className="h-4 w-4" aria-hidden />
              <span className="hidden sm:inline">Home</span>
            </button>
          )}

          {p.sheets.length > 1 && (
            <button
              type="button"
              disabled={no <= 0}
              onClick={() => no > 0 && p.onGo(p.sheets[no - 1].isoDrawing)}
              aria-label="ISO trước"
              title="ISO trước"
              className="relative flex h-9 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800/90 text-slate-200 before:absolute before:-inset-x-0.5 before:-inset-y-1 disabled:opacity-30"
            >
              <ChevronLeft className="h-4.5 w-4.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            data-testid="iso-switcher-btn"
            aria-expanded={pickerOpen}
            aria-label="Chọn đổi bản vẽ ISO khác"
            className="min-w-0 flex-1 rounded-xl px-1 py-1 text-left transition hover:bg-slate-800/80 active:bg-slate-800 min-[400px]:px-2"
          >
            <p className="flex items-center gap-1.5 truncate text-[15px] leading-tight font-bold tabular-nums sm:text-base" data-testid="iso-title">
              <span className="shrink-0">{isoKey(sheet.isoDrawing)}</span>
              {p.sheets.length > 1 && (
                <span className="hidden shrink-0 items-center gap-0.5 rounded-md bg-sky-600 px-1.5 py-0.5 text-[11px] font-bold text-white min-[400px]:inline-flex">
                  {no + 1}/{p.sheets.length}
                  <ChevronDown className="h-3 w-3" aria-hidden />
                </span>
              )}
            </p>
            <p className="truncate text-[11px] font-medium text-slate-100 tabular-nums">
              {p.sheets.length > 1 && <span className="min-[400px]:hidden">{no + 1}/{p.sheets.length} · </span>}
              <b className="text-amber-300">Rev {sheet.rev || '?'}</b> · {prog.done}/{prog.total} xong{prog.ng ? `, ${prog.ng} lỗi` : ''} · {sheet.lineNo}
            </p>
          </button>

          {p.sheets.length > 1 && (
            <button
              type="button"
              disabled={no < 0 || no >= p.sheets.length - 1}
              onClick={() => no >= 0 && no < p.sheets.length - 1 && p.onGo(p.sheets[no + 1].isoDrawing)}
              aria-label="ISO sau"
              title="ISO sau"
              className="relative flex h-9 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800/90 text-slate-200 before:absolute before:-inset-x-0.5 before:-inset-y-1 disabled:opacity-30"
            >
              <ChevronRight className="h-4.5 w-4.5" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullView}
            data-testid="iso-fullview-btn"
            aria-pressed={fullView}
            aria-label="Zoom full màn hình bản vẽ"
            title="Zoom full màn hình bản vẽ"
            // Điện thoại đã có nút này trong cột nút trên bản vẽ, nhường chỗ cho số ISO
            className="hidden h-9 shrink-0 items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-2 text-xs font-bold text-slate-100 hover:bg-slate-700 active:scale-95 sm:flex"
          >
            <Maximize2 className="h-3.5 w-3.5 text-amber-300" aria-hidden />
            <span>Full</span>
          </button>

          <PhaseSwitch short value={phase} onChange={p.onPhase} />
        </div>
      </header>
      )}

      {/* Cửa sổ chọn nhanh đổi ISO khác ngay trong lúc kiểm */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-[65] flex items-start justify-center bg-slate-950/65 px-2 pt-[calc(62px+env(safe-area-inset-top))] pb-4 backdrop-blur-xs"
          onClick={() => setPickerOpen(false)}
          data-testid="iso-switcher-modal"
        >
          <div
            className="flex max-h-[78dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border-2 border-sky-600 bg-white text-slate-950 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-[#0B1528] px-3.5 py-2.5 text-white">
              <div>
                <h2 className="text-sm font-bold">Chuyển nhanh bản vẽ ISO ({p.sheets.length} tờ)</h2>
                <p className="text-xs text-slate-300">Đang xem: {isoKey(sheet.isoDrawing)} ({no + 1}/{p.sheets.length})</p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Đóng danh sách ISO"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-slate-200 bg-slate-50 p-2.5">
              <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 text-sm">
                <Search className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
                <input
                  value={isoQuery}
                  onChange={(e) => setIsoQuery(e.target.value)}
                  placeholder="Tìm số ISO hoặc Line No..."
                  className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none"
                />
                {isoQuery && (
                  <button type="button" onClick={() => setIsoQuery('')} aria-label="Xoá từ tìm" className="text-slate-500">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </label>
              <div className="mt-2 flex gap-1.5 text-xs">
                {(
                  [
                    ['ALL', `Tất cả (${p.sheets.length})`],
                    ['LEFT', 'Chưa xong'],
                    ['NG', 'Có lỗi'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setIsoFilter(id)}
                    className={`h-8 rounded-lg border px-2.5 font-bold ${
                      isoFilter === id
                        ? 'border-sky-900 bg-sky-900 text-white'
                        : 'border-slate-300 bg-white text-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <ul className="flex-1 divide-y divide-slate-200 overflow-y-auto">
              {pickerRows.map(({ s, idx, pr }) => {
                const current = s.isoDrawing === sheet.isoDrawing;
                const pct = pr.total ? Math.round((pr.done / pr.total) * 100) : 0;
                return (
                  <li key={s.isoDrawing}>
                    <button
                      type="button"
                      onClick={() => {
                        setPickerOpen(false);
                        if (!current) p.onGo(s.isoDrawing);
                      }}
                      className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition active:bg-slate-100 ${
                        current ? 'bg-sky-50' : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                          current
                            ? 'bg-sky-800 text-white'
                            : pr.ng
                              ? 'bg-red-100 text-red-900'
                              : pr.total > 0 && pr.done >= pr.total
                                ? 'bg-emerald-100 text-emerald-900'
                                : 'bg-slate-200 text-slate-800'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-bold text-black tabular-nums">
                            {isoKey(s.isoDrawing)}{' '}
                            <span className="text-xs font-semibold text-slate-800">Rev {s.rev || '?'}</span>
                            {current && <span className="ml-1.5 rounded bg-sky-800 px-1.5 py-0.5 text-[10px] text-white">Đang mở</span>}
                          </span>
                          <span className="shrink-0 text-xs font-bold text-slate-900 tabular-nums">
                            {pr.done}/{pr.total}
                            {pr.ng ? <span className="ml-1 text-red-700">· {pr.ng} lỗi</span> : ''}
                          </span>
                        </span>
                        <span className="block truncate text-xs font-semibold text-slate-800">{s.lineNo}</span>
                        <span className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <span
                            className={`block h-full ${pr.ng ? 'bg-red-600' : 'bg-emerald-600'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
              {!pickerRows.length && (
                <li className="px-4 py-6 text-center text-sm text-slate-600">Không có bản vẽ ISO nào khớp bộ lọc.</li>
              )}
            </ul>
          </div>
        </div>
      )}

      {/* Đang mở một vị trí hoặc xem Full màn hình thì nhường chỗ hoàn toàn cho bản vẽ */}
      {!fullView && (wide ? tall : !open) && (
        <div className="flex gap-1.5 overflow-x-auto border-b border-slate-200 bg-white px-2.5 py-1.5" role="group" aria-label="Lọc loại vị trí">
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
                  setAt(null);
                  setSel(null);
                  setBomPt(null);
                  setInfo(null);
                  setSnap((v) => (v === 'PEEK' ? 'HALF' : v));
                }}
                className={`h-9 shrink-0 rounded-xl border-2 px-3 text-xs font-bold tabular-nums transition ${
                  on
                    ? 'border-[#0F1E3A] bg-[#0F1E3A] text-white'
                    : c.ng
                      ? 'border-red-700 bg-red-100 text-red-950'
                      : c.done === c.n
                        ? 'border-emerald-700 bg-emerald-100 text-emerald-950'
                        : 'border-slate-500 bg-white text-slate-950'
                }`}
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
            selectedId={here}
            highlight={highlight}
            away={sheet.outside}
            fitBox={fitBox}
            insetBottom={fullView ? 0 : cover}
            insetRight={fullView ? 0 : wide}
            hideMarkers={clean}
            onSharpRender={p.hasPdf ? sharpRender : undefined}
            onTap={(x, y, r) => {
              if (fullView) setFullView(false);
              tap(x, y, r);
            }}
            label={`Bản vẽ ISO ${sheet.isoDrawing}. Chạm vào flange, joint, valve, support hoặc dòng vật tư ISO để mở bảng kiểm. Chạm đúp để phóng to bằng 1 tay.`}
          />
        ) : (
          <p className="absolute inset-x-6 top-1/4 rounded-lg bg-white p-4 text-center text-sm font-bold text-slate-800" role="status">
            {error || (p.hasPdf ? 'Đang dựng bản vẽ lần đầu…' : 'Đang mở bản vẽ…')}
          </p>
        )}

        {/* Thanh nổi khi đang Zoom Full màn hình (cả điện thoại và máy tính) */}
        {fullView && (
          <div
            data-testid="iso-exit-fullview-bar"
            className="absolute top-[max(10px,env(safe-area-inset-top))] left-2.5 z-20 flex items-center gap-1.5 rounded-2xl border border-slate-700/80 bg-[#0B1528]/90 px-2 py-1.5 text-white shadow-lg backdrop-blur"
          >
            <button
              type="button"
              onClick={toggleFullView}
              data-testid="iso-exit-fullview-btn"
              className="flex h-8 items-center gap-1.5 rounded-xl bg-amber-400 px-2.5 text-xs font-bold text-slate-950 active:scale-95"
            >
              <Minimize2 className="h-3.5 w-3.5" aria-hidden />
              Hiện bảng kiểm
            </button>
            <span className="max-w-36 truncate px-1 text-xs font-bold text-slate-200 tabular-nums sm:max-w-60">
              {isoKey(sheet.isoDrawing)}
            </span>
            {canBrowserFs && (
              <button
                type="button"
                onClick={toggleBrowserFullscreen}
                data-testid="iso-browser-fs-btn"
                aria-label={isBrowserFs ? 'Thu nhỏ cửa sổ trình duyệt' : 'Toàn màn hình trình duyệt'}
                title={isBrowserFs ? 'Thoát toàn màn hình (Esc)' : 'Mở rộng toàn màn hình máy tính/điện thoại'}
                className={`flex h-8 w-8 items-center justify-center rounded-xl border ${
                  isBrowserFs ? 'border-amber-400 bg-amber-400/20 text-amber-300' : 'border-slate-600 bg-slate-800 text-slate-200'
                }`}
              >
                <Fullscreen className="h-4 w-4" aria-hidden />
              </button>
            )}
          </div>
        )}

        {/* Thanh công cụ dọc luôn sẵn 1 chạm (+, -, Căn vừa, Vật tư, 3D, Ẩn dấu, Full màn hình) */}
        {image && (fullView || wide > 0 || snap !== 'FULL') && (
          <div
            data-testid="iso-zoom-bar"
            // Máy thấp thì cột nút tự tách thành hai cột, không tràn lên header che nút P02/P05.
            // Khung không nhận chạm, chỉ các nút nhận, để phần trống vẫn bấm được vào bản vẽ
            className={`pointer-events-none absolute flex flex-col flex-wrap-reverse content-start items-start gap-1.5 *:pointer-events-auto ${wide > 0 && !fullView ? '' : 'justify-end'}`}
            style={
              fullView
                ? { right: 10, top: 10, bottom: 16 }
                : wide > 0
                  ? { right: wide + 8, top: 10, bottom: 8 }
                  : { right: 8, top: 8, bottom: `calc(${snap === 'PEEK' ? `${PEEK_PX}px` : `${HALF * 100}%`} + 8px)` }
            }
          >
            <ToolButton label="Phóng to" onClick={() => draw.current?.zoomBy(1.65)}>
              <Plus className="h-5 w-5" />
            </ToolButton>
            <ToolButton label="Thu nhỏ" onClick={() => draw.current?.zoomBy(1 / 1.65)}>
              <Minus className="h-5 w-5" />
            </ToolButton>
            <ToolButton label="Căn vừa bản vẽ" onClick={() => draw.current?.fit()}>
              <Scan className="h-5 w-5" />
            </ToolButton>
            <ToolButton label={fullView ? 'Thu gọn khỏi Full màn hình' : 'Zoom full màn hình'} on={fullView} onClick={toggleFullView}>
              {fullView ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
            </ToolButton>
            {bomBox && (
              <ToolButton label="Tới bảng vật tư ISO" onClick={() => draw.current?.focus(bomBox)}>
                <TableProperties className="h-5 w-5" />
              </ToolButton>
            )}
            <ToolButton label="Xem 3D ISO này" onClick={() => p.onMap3d({ kind: 'iso', code: sheet.isoDrawing, isoDrawing: sheet.isoDrawing, lineNo: sheet.lineNo })}>
              <Cube className="h-5 w-5" />
            </ToolButton>
            <ToolButton label={clean ? 'Hiện dấu kiểm' : 'Ẩn dấu kiểm'} on={clean} onClick={() => setClean((v) => !v)}>
              {clean ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
            </ToolButton>
          </div>
        )}

        {!fullView &&
          (wide ? (
            <div style={{ width: wide }} className="absolute inset-y-0 right-0 z-10 bg-white pt-2 shadow-xl">
              {panel}
            </div>
          ) : (
            <BottomSheet snap={snap} onSnap={setSnap} onClose={() => (open ? closePanel() : setSnap('PEEK'))}>
              {panel}
            </BottomSheet>
          ))}
      </div>

      {cameraCtx && (
        <TimestampCameraModal
          projectLine={`Block B - EPC#1 · ${pack.cover.testPackNo}`}
          locationLine={cameraCtx.locationLine}
          teamLine={p.companyName || 'CPP PIPING TEAM'}
          inspector={p.inspector}
          allowCreatePunch={Boolean(cameraCtx.spot)}
          onSave={(shots) => {
            p.onAddPhotos(sheet.isoDrawing, cameraCtx.spotId, shots);
            setCameraCtx(null);
          }}
          onSaveAndPunch={
            cameraCtx.spot
              ? (shots, cat, note) => {
                  const targetSpot = cameraCtx.spot!;
                  p.onAddPhotos(sheet.isoDrawing, cameraCtx.spotId, shots);
                  setCameraCtx(null);
                  const first = shots[0];
                  const baseSeed = seedFor(targetSpot, sheet, phase, ctx, markOf(targetSpot.id));
                  if (first) {
                    toDataUrl(first.blob)
                      .then((photoDataUrl) =>
                        p.onPunch({
                          ...baseSeed,
                          category: cat,
                          photoDataUrl,
                          title: note ? `${baseSeed.tagNo ?? targetSpot.title}: ${note}` : undefined,
                        })
                      )
                      .catch(() => p.onPunch({ ...baseSeed, category: cat }));
                  } else {
                    p.onPunch({ ...baseSeed, category: cat });
                  }
                }
              : undefined
          }
          onClose={() => setCameraCtx(null)}
        />
      )}
    </div>
  );
}
