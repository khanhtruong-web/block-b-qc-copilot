/** Tính tiến độ kiểm: vị trí nào xong, còn thiếu gì, cộng dồn theo từng mục của form ITR */
import { IsoMarks, SpotMark } from '@/lib/db';
import { KEY_KINDS, PackContext, Phase, checksFor, materialLines } from '@/lib/iso-checks';
import { BomCategory, IsoSheet, IsoSpot } from '@/lib/iso-parser';

export type SpotStatus = 'NONE' | 'PART' | 'DONE' | 'NG';

interface PlanItem {
  id: string;
  clause: string;
}

function materialClause(cat: BomCategory, phase: Phase): string {
  if (phase === 'P02') return cat === 'SUPPORTS' ? '2.07' : cat === 'FLANGES' || cat === 'GASKETS' || cat === 'BOLTS' ? '1.06' : '1.08';
  return cat === 'FLANGES' || cat === 'GASKETS' || cat === 'BOLTS' ? '2.01' : '2.10';
}

type Plan = Map<string, PlanItem[]>;
const cache = new WeakMap<PackContext, WeakMap<IsoSheet, Partial<Record<Phase, Plan>>>>();

/** Danh sách mục phải tick của mọi vị trí trên một tờ ISO (có nhớ đệm) */
export function planOf(sheet: IsoSheet, phase: Phase, ctx: PackContext): Plan {
  let byCtx = cache.get(ctx);
  if (!byCtx) cache.set(ctx, (byCtx = new WeakMap()));
  let bySheet = byCtx.get(sheet);
  if (!bySheet) byCtx.set(sheet, (bySheet = {}));
  const hit = bySheet[phase];
  if (hit) return hit;
  const plan: Plan = new Map(
    sheet.spots.map((s) => [
      s.id,
      [
        ...materialLines(s, sheet, ctx).map((m) => ({ id: m.id, clause: materialClause(m.row.cat, phase) })),
        ...checksFor(s, sheet, phase, ctx).map((c) => ({ id: c.id, clause: c.clause })),
      ],
    ])
  );
  bySheet[phase] = plan;
  return plan;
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

export function isKey(s: IsoSpot): boolean {
  return KEY_KINDS.includes(s.kind);
}

export interface SheetProgress {
  total: number;
  done: number;
  ng: number;
}

export function sheetProgress(sheet: IsoSheet, phase: Phase, ctx: PackContext, marks?: IsoMarks): SheetProgress {
  const plan = planOf(sheet, phase, ctx);
  const m = marks?.[phase];
  const p: SheetProgress = { total: 0, done: 0, ng: 0 };
  for (const s of sheet.spots) {
    if (!isKey(s)) continue;
    p.total++;
    const st = statusOf(plan.get(s.id), m?.[s.id]);
    if (st === 'DONE') p.done++;
    if (st === 'NG') p.ng++;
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
  for (const sh of sheets) {
    const plan = planOf(sh, phase, ctx);
    const m = marks[sh.isoDrawing]?.[phase];
    for (const s of sh.spots) {
      if (!isKey(s) && s.kind !== 'PIPE') continue;
      for (const it of plan.get(s.id) ?? []) {
        let e = out.get(it.clause);
        if (!e) out.set(it.clause, (e = { total: 0, done: 0, ng: 0 }));
        e.total++;
        const v = m?.[s.id]?.c[it.id];
        if (v === 'NG') {
          e.ng++;
          e.firstNg ??= { iso: sh.isoDrawing, spotId: s.id };
        } else if (v) e.done++;
        else e.next ??= { iso: sh.isoDrawing, spotId: s.id };
      }
    }
  }
  return out;
}
