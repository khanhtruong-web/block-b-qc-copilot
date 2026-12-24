/** Tính tiến độ kiểm: vị trí nào xong, còn thiếu gì, cộng dồn theo từng mục của form ITR */
import { IsoMarks, SpotMark } from '@/lib/db';
import { KEY_KINDS, PackContext, Phase, checksFor, materialLines } from '@/lib/iso-checks';
import { BomCategory, IsoSheet, IsoSpot } from '@/lib/iso-parser';

export type SpotStatus = 'NONE' | 'PART' | 'DONE' | 'NG';

export interface PlanItem {
  id: string;
  clause: string;
}

function materialClause(cat: BomCategory, phase: Phase): string {
  if (phase === 'P02') return cat === 'SUPPORTS' ? '2.07' : cat === 'FLANGES' || cat === 'GASKETS' || cat === 'BOLTS' ? '1.06' : '1.08';
  return cat === 'FLANGES' || cat === 'GASKETS' || cat === 'BOLTS' ? '2.01' : '2.10';
}

/** Danh sách mục phải tick của từng vị trí; vị trí nào hỏi tới mới tính, tính xong thì nhớ */
export interface Plan {
  get: (id: string) => PlanItem[];
}
const cache = new WeakMap<PackContext, WeakMap<IsoSheet, Partial<Record<Phase, Plan>>>>();

export function planOf(sheet: IsoSheet, phase: Phase, ctx: PackContext): Plan {
  let byCtx = cache.get(ctx);
  if (!byCtx) cache.set(ctx, (byCtx = new WeakMap()));
  let bySheet = byCtx.get(sheet);
  if (!bySheet) byCtx.set(sheet, (bySheet = {}));
  const hit = bySheet[phase];
  if (hit) return hit;
  const done = new Map<string, PlanItem[]>();
  let spots: Map<string, IsoSpot> | undefined;
  const plan: Plan = {
    get: (id) => {
      let items = done.get(id);
      if (items) return items;
      spots ??= new Map(sheet.spots.map((s) => [s.id, s]));
      const s = spots.get(id);
      items = s
        ? [
            ...materialLines(s, sheet, ctx).map((m) => ({ id: m.id, clause: materialClause(m.row.cat, phase) })),
            ...checksFor(s, sheet, phase, ctx).map((c) => ({ id: c.id, clause: c.clause })),
          ]
        : [];
      done.set(id, items);
      return items;
    },
  };
  bySheet[phase] = plan;
  return plan;
}

/** Kết quả chỉ còn giá trị khi ISO chưa đổi Rev kể từ lúc kiểm */
export function liveMark(mark: SpotMark | undefined, sheet: IsoSheet): SpotMark | undefined {
  return mark && (mark.rev === undefined || mark.rev === sheet.rev) ? mark : undefined;
}

export function statusOf(items: PlanItem[] | undefined, mark: SpotMark | undefined): SpotStatus {
  if (!mark || !items?.length) return 'NONE';
  let n = 0;
  for (const it of items) {
    const v = mark.c[it.id];
    if (v === 'NG') return 'NG';
    if (v) n++;
  }
  return n === 0 ? 'NONE' : n === items.length ? 'DONE' : 'PART';
}

/** Vị trí phải kiểm của gói này; ngoài cờ đỏ thì gói test khác kiểm */
export function isKey(s: IsoSpot): boolean {
  return KEY_KINDS.includes(s.kind) && !s.out;
}

export interface SheetProgress {
  total: number;
  done: number;
  ng: number;
}

interface SheetSum extends SheetProgress {
  /** cộng theo từng mục của form */
  clause: Map<string, ClauseEvidence>;
}

const NO_MARKS: Record<string, SpotMark> = {};
const sums = new WeakMap<Plan, WeakMap<Record<string, SpotMark>, SheetSum>>();

/** Cộng kết quả của một tờ ISO. Tick một vị trí chỉ phải cộng lại đúng tờ đó, các tờ khác dùng lại số cũ */
function sumOf(sheet: IsoSheet, phase: Phase, ctx: PackContext, marks?: IsoMarks): SheetSum {
  const plan = planOf(sheet, phase, ctx);
  const m = marks?.[phase] ?? NO_MARKS;
  let byMarks = sums.get(plan);
  if (!byMarks) sums.set(plan, (byMarks = new WeakMap()));
  const hit = byMarks.get(m);
  if (hit) return hit;
  const out: SheetSum = { total: 0, done: 0, ng: 0, clause: new Map() };
  for (const s of sheet.spots) {
    const key = isKey(s);
    if (!key && (s.kind !== 'PIPE' || s.out)) continue;
    const items = plan.get(s.id);
    const mark = liveMark(m[s.id], sheet);
    if (key) {
      out.total++;
      const st = statusOf(items, mark);
      if (st === 'DONE') out.done++;
      if (st === 'NG') out.ng++;
    }
    for (const it of items) {
      let e = out.clause.get(it.clause);
      if (!e) out.clause.set(it.clause, (e = { total: 0, done: 0, ng: 0 }));
      e.total++;
      const v = mark?.c[it.id];
      if (v === 'NG') {
        e.ng++;
        e.firstNg ??= { iso: sheet.isoDrawing, spotId: s.id };
      } else if (v) e.done++;
      else e.next ??= { iso: sheet.isoDrawing, spotId: s.id };
    }
  }
  byMarks.set(m, out);
  return out;
}

export function sheetProgress(sheet: IsoSheet, phase: Phase, ctx: PackContext, marks?: IsoMarks): SheetProgress {
  return sumOf(sheet, phase, ctx, marks);
}

/** Cộng trước theo từng lát ngắn, để lần mở gói lớn đầu tiên không làm đứng màn hình */
export async function warmProgress(sheets: IsoSheet[], phase: Phase, ctx: PackContext, marks: Record<string, IsoMarks>, dead: () => boolean): Promise<boolean> {
  let t = performance.now();
  for (const s of sheets) {
    if (performance.now() - t > 12) {
      await new Promise((r) => setTimeout(r));
      if (dead()) return false;
      t = performance.now();
    }
    sumOf(s, phase, ctx, marks[s.isoDrawing]);
  }
  return !dead();
}

export function packProgress(sheets: IsoSheet[], phase: Phase, ctx: PackContext, marks: Record<string, IsoMarks>): SheetProgress & { left: number } {
  const p = { total: 0, done: 0, ng: 0, left: 0 };
  for (const s of sheets) {
    const x = sumOf(s, phase, ctx, marks[s.isoDrawing]);
    p.total += x.total;
    p.done += x.done;
    p.ng += x.ng;
    if (x.done + x.ng < x.total) p.left++;
  }
  return p;
}

export interface ClauseEvidence {
  total: number;
  done: number;
  ng: number;
  /** vị trí chưa kiểm hoặc lỗi đầu tiên, để nhảy tới */
  next?: { iso: string; spotId: string };
  firstNg?: { iso: string; spotId: string };
}

/** Cộng dồn kết quả bấm trên ISO về từng mục của checksheet */
export function clauseEvidence(sheets: IsoSheet[], phase: Phase, ctx: PackContext, marks: Record<string, IsoMarks>): Map<string, ClauseEvidence> {
  const out = new Map<string, ClauseEvidence>();
  for (const sh of sheets)
    for (const [clause, x] of sumOf(sh, phase, ctx, marks[sh.isoDrawing]).clause) {
      const e = out.get(clause);
      if (!e) {
        out.set(clause, { ...x });
        continue;
      }
      e.total += x.total;
      e.done += x.done;
      e.ng += x.ng;
      e.next ??= x.next;
      e.firstNg ??= x.firstNg;
    }
  return out;
}
