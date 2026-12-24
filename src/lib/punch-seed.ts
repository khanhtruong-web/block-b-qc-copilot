/** Nội dung điền sẵn cho form punch, lấy từ đúng vị trí vừa bấm lỗi */
import type { SpotMark } from '@/lib/db';
import { PackContext, Phase } from '@/lib/iso-checks';
import type { IsoSheet, IsoSpot, SpotKind } from '@/lib/iso-parser';
import { PidPair, pairClause } from '@/lib/pid-compare';
import { QuickRow, RowPart, briefOf, rowsFor } from '@/lib/quick';
import { PRINT, PRINT_OK } from '@/lib/walk';
import type { PunchItem } from '@/types/qc';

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
  /** vị trí trên ISO sẽ được đánh dấu lỗi khi lưu */
  spotId?: string;
  /** các chỗ có thể sai, bấm chọn là có câu punch */
  parts?: RowPart[];
  /** đã biết sai ở đâu */
  picked?: string[];
  /** ảnh và loại punch điền sẵn khi lập từ Timestamp Camera */
  category?: 'A' | 'B' | 'C';
  photoDataUrl?: string;
}

const DISCIPLINE: Partial<Record<SpotKind, PunchItem['discipline']>> = { FLANGE: 'BOLT_FLANGE', SUPPORT: 'SUPPORT', VALVE: 'VALVE_INST', REMOVE: 'VALVE_INST', JOINT: 'GRE_COATING' };

const clauseId = (phase: Phase, clause?: string) => (clause ? `${phase === 'P02' ? 'P02A' : 'P05A'}-${clause.split(',')[0].trim()}` : undefined);

export function seedFor(spot: IsoSpot, sheet: IsoSheet, phase: Phase, ctx: PackContext, mark?: SpotMark, row?: QuickRow): PunchSeed {
  const rows = rowsFor(spot, sheet, phase, ctx);
  const list = row ? [row] : rows;
  const parts = list.flatMap((r) => r.parts);
  const picked = parts.filter((x) => mark?.c[x.id] === 'NG').map((x) => x.id);
  const name = spot.kind === 'JOINT' ? `Joint ${spot.tag ?? ''}` : (spot.tag ?? briefOf(spot, sheet, phase, ctx).title);
  return {
    isoDrawing: sheet.isoDrawing,
    lineNo: sheet.lineNo,
    tagNo: name.trim(),
    sourcePage: sheet.page,
    discipline: spot.kind === 'JOINT' && !/^(SJ|FJ|FFJ)$/.test(spot.jointType ?? '') ? 'PIPING' : (DISCIPLINE[spot.kind] ?? 'PIPING'),
    clauseId: clauseId(phase, (row ?? rows.find((r) => r.parts.some((x) => picked.includes(x.id))) ?? rows[0])?.clause),
    spotId: spot.id,
    parts,
    picked: picked.length ? picked : parts.length === 1 ? [parts[0].id] : [],
  };
}

export function seedForPair(pair: PidPair, sheet: IsoSheet | undefined, phase: Phase): PunchSeed {
  return {
    isoDrawing: sheet?.isoDrawing,
    lineNo: sheet?.lineNo,
    tagNo: pair.tag ?? pair.name,
    sourcePage: pair.page ?? sheet?.page,
    discipline: pair.group === 'Valve' || pair.group === 'Instrument' ? 'VALVE_INST' : 'PIPING',
    clauseId: clauseId(phase, pairClause(pair, phase)),
    title: pair.punch?.title,
    description: pair.punch?.description,
    specRef: pair.page ? 'P&ID' : undefined,
  };
}

export function seedForPrint(sheet: IsoSheet): PunchSeed {
  return {
    isoDrawing: sheet.isoDrawing,
    lineNo: sheet.lineNo,
    tagNo: 'ISO print',
    sourcePage: sheet.page,
    discipline: 'PIPING',
    spotId: PRINT,
    title: `Superseded ISO print used at site, latest revision is ${sheet.rev || '?'}`,
    description: `Bản in của nhà thầu không phải Rev ${sheet.rev || '?'}. Đổi bản in đúng Rev rồi kiểm lại theo bản mới.`,
    parts: [{ id: PRINT_OK, chip: 'Bản in sai Rev', fail: '' }],
    picked: [PRINT_OK],
  };
}

/** Câu punch ghép từ các chỗ đã chọn */
export function punchText(seed: PunchSeed, picked: string[]): { title: string; description: string } {
  if (seed.title !== undefined) return { title: seed.title, description: seed.description ?? '' };
  const hit = (seed.parts ?? []).filter((x) => picked.includes(x.id));
  return {
    title: hit.length ? `${seed.tagNo}: ${hit.map((x) => x.fail).join('; ')}` : '',
    description: hit.map((x) => x.need).filter(Boolean).join('\n'),
  };
}
