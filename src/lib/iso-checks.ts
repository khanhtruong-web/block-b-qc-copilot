/**
 * Sinh nội dung đối chiếu cho từng vị trí trên ISO:
 *  - bảng vật tư (tra PT NO trong BOM của chính tờ ISO đó)
 *  - các mục phải kiểm ở P02-A (trước thử áp) hoặc P05-A (re-instatement)
 * Số mục theo form ITR P02-A / P05-A Rev 00; viện dẫn theo quy trình 50006, 50009, 50010.
 */
import { FarSupport, findSupport } from '@/lib/sps';
import { VALVE_POINTS, ValveType, bodyBolt, needsGear } from '@/data/valve-standard';
import { Band, bandOf, boltColour, serviceOfLine } from '@/data/colour-codes';
import { METALLIC_TORQUE_TABLE, MetallicTorqueRow } from '@/data/project-standards';
import { BomRow, IsoSheet, IsoSpot, LOCK_TEXT, SpotKind, lockStateOf } from '@/lib/iso-parser';
import type { StdLibrary } from '@/lib/db';
import { VALVE_CODE_RE, explainValveCode, gasketType, valveTypeOfTag } from '@/lib/piping-class';
import { SupportItem, decodeSupport, familyOf } from '@/lib/support-standard';
import { TorqueAnswer, torqueFor, torqueLine } from '@/lib/torque';
import { FlangeJointRecord, LineListItem, PipeSupportRecord } from '@/types/qc';

export type Phase = 'P02' | 'P05';
export type Verdict = 'OK' | 'NG' | 'NA';

export interface SpotCheck {
  id: string;
  /** số mục trên form, ví dụ '1.06' */
  clause: string;
  text: string;
  /** giá trị phải đạt */
  expect?: string;
  ref?: string;
  critical?: boolean;
}

export interface MaterialLine {
  id: string;
  letter: string;
  row: BomRow;
  /** tên ngắn tiếng Việt */
  name: string;
  /** số lượng tại vị trí này */
  here: string;
  /** điểm nhận dạng cần nhìn ngoài thực tế */
  look: string[];
}

export interface PackContext {
  flanges: FlangeJointRecord[];
  supports: Map<string, PipeSupportRecord>;
  pidLocks: Map<string, { state: string; pidNo: string }>;
  /** tag van → mã loại ghi trên P&ID */
  valveTypes: Map<string, { code: string; pidNo: string; page: number }>;
  /** 10"-FW-80084-A10 → dòng trong line list */
  lines: Map<string, LineListItem>;
  std: StdLibrary;
  isA12: boolean;
  /** tờ SPS ở các gói khác trên máy */
  far?: Map<string, FarSupport>;
}

export const EMPTY_CONTEXT: PackContext = { flanges: [], supports: new Map(), pidLocks: new Map(), valveTypes: new Map(), lines: new Map(), std: { sup: null, pms: null }, isA12: false };

/** Số line ngắn dùng trong line list: PPMZD-FW-10"-FW-80084-A10.001-01 → 10"-FW-80084-A10 */
export function shortLine(line: string): string {
  return line.replace(/\s+/g, '').match(/(?:\d+\/\d+|\d+)"-[A-Z]{1,4}-\d+-[A-Z][A-Z0-9]*(?:-[A-Z]{1,3}(?=\.|$))?/)?.[0] ?? '';
}

export function lineRecord(line: string, ctx: PackContext): LineListItem | undefined {
  const k = shortLine(line);
  return ctx.lines.get(k) ?? ctx.lines.get(k.replace(/-[A-Z]{1,3}$/, ''));
}

/** Băng màu nhận dạng của tuyến */
export function bandOfLine(line: string): Band | undefined {
  const s = serviceOfLine(line);
  return s ? bandOf(s.code, s.size) : undefined;
}

export const KIND_LABEL: Record<SpotKind, string> = {
  FLANGE: 'Mặt bích',
  JOINT: 'Mối nối',
  SUPPORT: 'Support',
  VALVE: 'Van',
  ITEM: 'Phụ kiện',
  PIPE: 'Đoạn ống',
  REMOVE: 'Phải tháo',
  NOTEST: 'Không thử',
  LIMIT: 'Cờ đỏ',
  PENETRATION: 'Xuyên sàn',
  CONTINUATION: 'Nối tiếp',
  SLOPE: 'Độ dốc',
  REVISION: 'Sửa đổi Rev',
  SPOOL: 'Spool',
  NOTE: 'Ghi chú',
};

/** Loại vị trí bắt buộc phải kiểm hết mới tính xong một tờ ISO */
export const KEY_KINDS: SpotKind[] = ['REMOVE', 'NOTEST', 'LIMIT', 'FLANGE', 'VALVE', 'SUPPORT', 'ITEM', 'PENETRATION', 'JOINT'];

export function inch(ns: string): number {
  const s = (ns || '').replace(/"/g, '').trim();
  const head = s.split(/\s*x\s*/i)[0].trim();
  const m = head.match(/^(?:(\d+(?:\.\d+)?)\s+)?(\d+)\/(\d+)$/);
  if (m) return Number(m[1] ?? 0) + Number(m[2]) / Number(m[3]);
  return Number(head) || 0;
}

export function isGreRow(r?: BomRow): boolean {
  return /FIBREGLASS|FIBERGLASS|FILAMENT WOUND|BONDSTRAND|EPOXY/i.test(r?.desc ?? '') && r?.cat !== 'SUPPORTS';
}

const STD_FLANGE = new Map(METALLIC_TORQUE_TABLE.map((r) => [`${r.rating}${inch(r.flangeSize)}`, r]));

export function stdFlange(size: number, rating = '150#'): MetallicTorqueRow | undefined {
  return STD_FLANGE.get(`${rating}${size}`);
}

const rowOf = (sheet: IsoSheet, pt: number) => sheet.bom.find((r) => r.pt === pt);

/** Tất cả PT NO của một mối bích, kể cả bulong xuyên ghi ở callout phía kia của van */
export function flangeRefs(spot: IsoSpot, sheet: IsoSheet): { own: BomRow[]; borrowed: BomRow[] } {
  const own = spot.refs.map((n) => rowOf(sheet, n)).filter((r): r is BomRow => Boolean(r));
  const mate = spot.mate ? sheet.spots.find((s) => s.id === spot.mate) : undefined;
  const borrowed = own.some((r) => r.cat === 'BOLTS')
    ? []
    : (mate?.refs ?? []).map((n) => rowOf(sheet, n)).filter((r): r is BomRow => r?.cat === 'BOLTS');
  return { own, borrowed };
}

export interface FlangeFacts {
  size: number;
  sizeText: string;
  rating: string;
  facing: string;
  gre: boolean;
  boltsHere: number | null;
  std?: MetallicTorqueRow;
  torque: TorqueAnswer;
  record?: FlangeJointRecord;
  cuni: boolean;
  /** mô tả bulong dùng tại mối này */
  bolt?: BomRow;
  gasket?: BomRow;
}

const factCache = new WeakMap<PackContext, WeakMap<IsoSpot, FlangeFacts>>();

/** Một mối bích được hỏi nhiều lần (bảng kiểm, tiến độ, đối chiếu, báo cáo) nên nhớ kết quả lần đầu */
export function flangeFacts(spot: IsoSpot, sheet: IsoSheet, ctx: PackContext): FlangeFacts {
  let mine = factCache.get(ctx);
  if (!mine) factCache.set(ctx, (mine = new WeakMap()));
  let f = mine.get(spot);
  if (!f) mine.set(spot, (f = readFlange(spot, sheet, ctx)));
  return f;
}

function readFlange(spot: IsoSpot, sheet: IsoSheet, ctx: PackContext): FlangeFacts {
  const { own, borrowed } = flangeRefs(spot, sheet);
  const f = own.find((r) => r.cat === 'FLANGES');
  const g = own.find((r) => r.cat === 'GASKETS');
  const b = own.find((r) => r.cat === 'BOLTS') ?? borrowed[0];
  const src = f ?? g;
  const size = inch(src?.ns ?? '');
  const desc = `${f?.desc ?? ''} ${g?.desc ?? ''}`.toUpperCase();
  const rating = desc.match(/\b(150|300|600|900|1500|2500)#/)?.[0] ?? '';
  const facing = /\bRTJ\b/.test(desc) ? 'RTJ' : /\bRF\b/.test(desc) ? 'RF' : /\bFF\b|FULL FACE/.test(desc) ? 'FF' : '';
  // Callout chỉ có G/B: mặt bích ghép nằm ở van hoặc line kế; cùng cỡ mà BOM có bích GRE thì áp giới hạn lực GRE
  const sameSize = sheet.bom.filter((r) => r.cat === 'FLANGES' && Math.abs(inch(r.ns) - size) < 0.01);
  const gre = f ? isGreRow(f) : sameSize.length ? sameSize.some(isGreRow) : sheet.bom.some((r) => r.cat === 'PIPE' && isGreRow(r) && Math.abs(inch(r.ns) - size) < 0.01);
  const users = b ? sheet.spots.filter((s) => s.kind === 'FLANGE' && s.refs.includes(b.pt)).length : 0;
  const total = b ? Number(b.qty) : NaN;
  const boltsHere = users && Number.isFinite(total) ? total / users : null;
  // Callout chỉ có G/B: xét bích cùng cỡ trong BOM (ví dụ bích mù Cu-Ni ghép vào van)
  const cuni = !gre && (f ? /CUNI|C7060/i.test(f.desc) : sameSize.length > 0 && sameSize.every((r) => /CUNI|C7060/i.test(r.desc)));
  const kind = gasketType(g?.desc ?? '');
  const torque = torqueFor({
    kind: gre ? 'GRE' : cuni ? 'CUNI' : 'STEEL',
    size,
    rating: rating || '150#',
    gasket: kind === 'KIT' ? 'KIT' : kind === 'SPW' || kind === 'RTJ' ? 'METAL' : kind ? 'RUBBER' : '',
    stainless: /B8[MT]/i.test(b?.desc ?? ''),
    boltDia: b?.ns,
  });
  return {
    size,
    sizeText: src?.ns ? `${src.ns}"` : '',
    rating,
    facing,
    gre,
    boltsHere,
    std: stdFlange(size, rating || '150#'),
    torque,
    record: findFlangeRecord(spot, sheet, ctx),
    cuni,
    bolt: b,
    gasket: g,
  };
}

/** Lực siết phải đạt, viết gọn cho inspector */
export function torqueText(f: FlangeFacts): string {
  return `${torqueLine(f.torque)} – ${f.torque.ref}`;
}

/** Các mã hàng support tại một vị trí */
export function supportItems(spot: IsoSpot, sheet: IsoSheet): { row: BomRow; item: SupportItem | null }[] {
  return spot.refs
    .map((n) => rowOf(sheet, n))
    .filter((r): r is BomRow => r?.cat === 'SUPPORTS')
    .map((row) => ({ row, item: decodeSupport(row.desc) }));
}

export function isoKey(iso: string): string {
  return iso.replace(/^.*-MPC-/, '').replace(/-SD-\d+$/, '');
}

export function findFlangeRecord(spot: IsoSpot, sheet: IsoSheet, ctx: PackContext): FlangeJointRecord | undefined {
  if (!spot.tag) return undefined;
  let by = flangeIndex.get(ctx.flanges);
  if (!by) {
    flangeIndex.set(ctx.flanges, (by = new Map()));
    // Ghi ngược từ cuối lên để dòng đầu tiên trong bảng P-05A được ưu tiên
    for (let i = ctx.flanges.length - 1; i >= 0; i--) {
      const f = ctx.flanges[i];
      by.set(`${f.isoDrawing}|${f.jointTagNumber}`, f);
      by.set(f.uniqueTag, f);
    }
  }
  return by.get(`${isoKey(sheet.isoDrawing)}-${spot.tag}`) ?? by.get(`${sheet.isoDrawing}|${spot.tag}`);
}

const flangeIndex = new WeakMap<FlangeJointRecord[], Map<string, FlangeJointRecord>>();

/* ------------------------------------------------------------------ */
/* Vật tư                                                               */
/* ------------------------------------------------------------------ */

export function shortName(r: BomRow): string {
  const d = r.desc.toUpperCase();
  const mat = isGreRow(r) ? 'GRE' : /CUNI|C7060X/.test(d) ? 'Cu-Ni 90/10' : /316/.test(d) && r.cat !== 'BOLTS' ? 'SS316' : '';
  const base = (() => {
    if (r.cat === 'GASKETS') return /FLAT RING/.test(d) ? 'Ron Flat Ring' : /FULL FACE/.test(d) ? 'Ron Full Face' : /SPW|SPIRAL/.test(d) ? 'Ron xoắn SPW' : /RING JOINT|RTJ/.test(d) ? 'Ron RTJ' : 'Ron';
    if (r.cat === 'BOLTS') return 'Bulong + 2 đai ốc';
    if (/BLIND FLANGE/.test(d)) return 'Bích mù';
    if (/SPECTACLE/.test(d)) return 'Spectacle blind';
    if (r.cat === 'FLANGES') return 'Mặt bích';
    if (/REDUCING TEE/.test(d)) return 'Tê giảm';
    if (/EQUAL TEE|\bTEE\b/.test(d)) return 'Tê đều';
    if (/45 DEG|ELBOW 45/.test(d)) return 'Co 45°';
    if (/90 DEG|ELBOW 90/.test(d)) return 'Co 90°';
    if (/REDUCER/.test(d)) return 'Côn thu';
    if (/SADDLE/.test(d)) return 'Yên ngựa (saddle)';
    if (/SPRINKLER BUSH/.test(d)) return 'Bush đầu phun';
    if (/COUPLING/.test(d)) return 'Khớp nối';
    if (/NIPPLE/.test(d)) return 'Nipple';
    if (/STRAINER/.test(d)) return 'Lọc Y (strainer)';
    if (/ORIFICE/.test(d)) return 'Restriction orifice';
    if (/NOZZLE/.test(d)) return 'Đầu phun';
    if (/BUTTERFLY/.test(d)) return 'Van bướm';
    if (/BALL VALVE/.test(d)) return 'Van bi';
    if (/GLOBE/.test(d)) return 'Van cầu';
    if (/GATE/.test(d)) return 'Van cổng';
    if (/CHECK VALVE/.test(d)) return 'Van một chiều';
    if (/AIR RELEASE/.test(d)) return 'Van xả khí';
    if (r.cat === 'PIPE') return 'Ống';
    if (r.cat === 'SUPPORTS') return d.split(/ - |\(/)[0].trim();
    return d.split(/[;,]/)[0];
  })();
  return mat && r.cat !== 'GASKETS' && r.cat !== 'SUPPORTS' && r.cat !== 'BOLTS' ? `${base} ${mat}` : base;
}

/** Điểm nhận dạng rút từ mô tả BOM */
export function lookFor(r: BomRow): string[] {
  const d = r.desc.toUpperCase();
  const out: string[] = [];
  const add = (re: RegExp, f: (m: RegExpMatchArray) => string) => {
    const m = d.match(re);
    if (m) out.push(f(m));
  };
  add(/\b(150|300|600|900|1500|2500)#/, (m) => m[0]);
  if (r.cat === 'BOLTS') {
    add(/^(\d+)\s*STUD BOLT/, (m) => `Dài ${m[1]} mm`);
    add(/(A193|A320)-(\w+(?: CL\.?\s?\d)?)/, (m) => `${m[1]}-${m[2]}`);
    add(/A194-(\w+)/, (m) => `Đai ốc A194-${m[1]}`);
    if (/WASHER/.test(d)) out.push('2 long-đền phẳng SS316');
    else out.push('BOM không ghi long-đền');
    if (/PTFE/.test(d)) out.push('Phủ PTFE');
    return out;
  }
  if (/\bFF\b|FULL FACE/.test(d)) out.push('FF');
  if (/\bRF\b/.test(d)) out.push('RF');
  add(/([\d.]+)\s*MM THICK/, (m) => `Dày ${m[1]} mm`);
  add(/WT\s*([\d.]+)\s*MM/, (m) => `WT ${m[1]} mm`);
  if (/NEOPRENE/.test(d)) out.push('Neoprene Shore A 60±5');
  add(/BONDSTRAND\s*(2420|2000M(?:-FP-PP-?[GB])?)/, (m) => `Bondstrand ${m[1]}`);
  add(/;\s*(\d+)\s*BAR/, (m) => `${m[1]} bar`);
  add(/BODY:\s*([A-Z-]+)/, (m) => `Thân ${m[1]}`);
  if (/REDUCED BORE/.test(d)) out.push('Reduced bore');
  if (/HEAVY DUTY/.test(d) && r.cat === 'FLANGES') out.push('Heavy duty');
  if (/FP-PP/.test(d)) out.push('Có vỏ chống cháy');
  if (/RUBBER/.test(d)) out.push('Có lót cao su');
  add(/K FACTOR\s*([\d.]+)/, (m) => `K = ${m[1]}`);
  add(/(\d+)\s*DEGREE/, (m) => `${m[1]}°`);
  return out;
}

export function materialLines(spot: IsoSpot, sheet: IsoSheet, ctx: PackContext): MaterialLine[] {
  const facts = spot.kind === 'FLANGE' ? flangeFacts(spot, sheet, ctx) : null;
  const { own, borrowed } = spot.kind === 'FLANGE' ? flangeRefs(spot, sheet) : { own: spot.refs.map((n) => rowOf(sheet, n)).filter((r): r is BomRow => Boolean(r)), borrowed: [] };
  const cut = spot.piece ? sheet.cuts.find((c) => c.piece === spot.piece) : undefined;
  return [...own, ...borrowed].map((row) => {
    const letter = row.cat === 'FLANGES' ? 'F' : row.cat === 'GASKETS' ? 'G' : row.cat === 'BOLTS' ? 'B' : row.cat === 'SUPPORTS' ? 'S' : '';
    let here = '1 cái';
    if (row.cat === 'BOLTS') here = facts?.boltsHere ? `${+facts.boltsHere.toFixed(1)} bộ` : `${row.qty} bộ cả ISO`;
    if (row.cat === 'PIPE') here = cut?.length ? `${cut.length} mm` : row.qty;
    return { id: `m${row.pt}`, letter: `${letter}${row.pt}`, row, name: shortName(row), here, look: lookFor(row) };
  });
}

/* ------------------------------------------------------------------ */
/* Mục kiểm theo giai đoạn                                              */
/* ------------------------------------------------------------------ */

const P006 = '50006-00';
const P009 = '50009-00';
const P010 = '50010-00';

export function checksFor(spot: IsoSpot, sheet: IsoSheet, phase: Phase, ctx: PackContext): SpotCheck[] {
  const p02 = phase === 'P02';
  const main = rowOf(sheet, spot.refs[0]);
  const desc = main?.desc.toUpperCase() ?? '';
  const lineGre = sheet.bom.some((r) => r.cat === 'PIPE' && isGreRow(r));

  switch (spot.kind) {
    case 'FLANGE': {
      const f = flangeFacts(spot, sheet, ctx);
      const torque = torqueText(f);
      const tension = !f.gre && !f.cuni && (f.std?.boltSizeDecimal ?? 0) >= 1;
      const colour = f.bolt ? boltColour(f.bolt.desc) : undefined;
      const paint: SpotCheck[] = colour
        ? [
            {
              id: 'colour',
              clause: p02 ? '1.06' : '2.03',
              text: `Bulong và đai ốc màu ${colour.vi.toLowerCase()} (${colour.en}, RAL ${colour.ral}), cả mối cùng một màu`,
              expect: `${colour.grade}; đọc dấu đóng trên đai ốc và đầu bulong để chắc chắn`,
              ref: '50001-00 Table 11-3',
              critical: true,
            },
          ]
        : [];
      const mis = f.gre && f.size
        ? f.size <= 16
          ? 'Lệch tối đa: A 1.6 mm, B 3.2 mm'
          : 'Lệch tối đa: A 2.4 mm, B 4.8 mm'
        : 'Theo PFI ES-03 (50010-00 App. 5)';
      const washer = [...flangeRefs(spot, sheet).own, ...flangeRefs(spot, sheet).borrowed].some((r) => /WASHER/i.test(r.desc));
      if (p02) {
        const list: SpotCheck[] = [
          { id: 'face', clause: '1.06', text: 'Hai mặt bích song song, thẳng tâm, không nứt, không dị vật; ron nằm đúng tâm', expect: mis, ref: f.gre ? `${P006} Table 8.2` : `${P010} §5.10` },
        ];
        if (washer || f.gre)
          list.push({ id: 'washer', clause: '1.06', text: 'Đủ long-đền phẳng dưới cả đầu bulong và đai ốc', ref: `${P006} §6.3`, critical: f.gre });
        list.push(
          ...paint,
          { id: 'thread', clause: '1.06', text: 'Ren nhô khỏi đai ốc ở cả hai đầu, hai bên xấp xỉ nhau', expect: `Tối thiểu 6 mm hoặc 2 bước ren, lấy số lớn hơn${tension ? '; dùng tensioner thì ít nhất bằng 1 lần đường kính bulong' : ''}`, ref: `${P010} §5.10` },
          { id: 'torque', clause: '1.07', text: 'Đã siết đủ lực, theo thứ tự chéo và đã ghi vào Flange Database', expect: torque, ref: f.gre ? `${P006} §6.3` : `${P010} §5.11`, critical: true },
          { id: 'tag', clause: '1.07', text: `Thẻ mối bích treo tại chỗ, ghi đủ và đúng: ${spot.tag ?? 'joint tag'}`, expect: `Unique No. ${isoKey(sheet.isoDrawing)} · line ${shortLine(sheet.lineNo) || sheet.lineNo} · ${f.sizeText} ${f.rating} · lực siết, ngày, chữ ký`, ref: `${P010} §5.4` }
        );
        if (ctx.isA12 && f.gre)
          list.push({ id: 'nocover', clause: '2.09', text: 'CHƯA bọc flange cover – để hở để soi rò rỉ khi thử áp', ref: `${P006} §6.4`, critical: true });
        return list;
      }
      const list: SpotCheck[] = [
        { id: 'newgasket', clause: '2.01', text: 'Nếu mối này đã mở khi thử áp: đã thay ron MỚI, không dùng lại ron cũ', ref: `${P009} §5.3, ${P010} §5.10`, critical: true },
        { id: 'perm', clause: '2.03', text: 'Đủ bulong ở mọi lỗ, đúng line class; không còn bulong, bích tạm sơn đỏ', ref: `${P009} §5.4` },
        ...paint,
        { id: 'torque', clause: '2.01', text: 'Lực siết cuối đã ghi vào bảng P-05A, có xác nhận Tested/Witness Joint', expect: torque, ref: `${P009} §5.4`, critical: true },
        { id: 'tag', clause: '2.01', text: `Thẻ mối bích còn nguyên, đúng số ${spot.tag ?? 'joint tag'}`, ref: `${P010} §5.4` },
      ];
      if (ctx.isA12 && f.gre)
        list.push({ id: 'cover', clause: '1.05', text: 'Đã lắp flange cover chống cháy sau khi thử áp đạt', ref: `${P006} §6.4 & App. 6`, critical: true });
      return list;
    }

    case 'JOINT': {
      const t = spot.jointType ?? '';
      const bond = /^(SJ|FJ|FFJ)$/.test(t);
      const fire = serviceOfLine(sheet.lineNo)?.code === 'FW';
      if (t === 'SP')
        return p02
          ? [{ id: 'weld', clause: '1.04', text: 'Mối hàn support hoàn tất, đạt ngoại quan', ref: 'ISO – SUPPORT WELD' }]
          : [{ id: 'intact', clause: '2.10', text: 'Mối hàn support còn nguyên sau thử áp' }];
      if (p02) {
        return bond
          ? [
              { id: 'visual', clause: '1.02', text: 'Mối dán kín keo quanh chu vi, không nứt, không hở, thẳng tâm', ref: `${P006} §5` },
              { id: 'trace', clause: '1.02', text: `Hồ sơ mối dán số ${spot.tag}: bonder có chứng chỉ, keo còn hạn, đủ nhiệt độ và thời gian đóng rắn`, expect: fire ? 'Line chữa cháy: mối dán PSX-60 phải gia nhiệt cưỡng bức, để khô tự nhiên là không đạt' : undefined, ref: fire ? 'Bonding Traceability Report; 50006-00 tr. 33' : 'Material & Bonding Traceability Report', critical: fire },
            ]
          : [
              { id: 'visual', clause: '1.02', text: 'Mối hàn hoàn tất, đạt ngoại quan', ref: `ISO – ${spot.lines[0] ?? t}` },
              { id: 'nde', clause: '1.02', text: `Mối hàn số ${spot.tag}: NDE đã đạt, có weld map và welder ID`, critical: true },
            ];
      }
      const list: SpotCheck[] = [{ id: 'leak', clause: '1.02', text: 'Không rò rỉ khi thử áp, không hư hại sau khi thử' }];
      if (ctx.isA12 && bond)
        list.push({ id: 'fp', clause: '1.05', text: 'Đã phủ keo chống cháy mép mối dán, đủ bề dày ướt', expect: 'Fitting FP-PP-G: PSX-111 ≥ 7 mm; FP-PP-B: RP-10 ≥ 2 mm', ref: 'WI A12', critical: true });
      return list;
    }

    case 'SUPPORT': {
      const rec = findSupport(ctx.supports, spot.tag) ?? ctx.far?.get(spot.tag ?? '')?.rec;
      const ori = spot.lines.find((l) => /ORI/i.test(l))?.replace(/^ORI\s*=?-?\s*/i, '');
      const note = spot.lines.filter((l) => /NOT WELD|SECONDARY|GUIDE|WING PLATE|SITE CONDITION|INSTALL|DIRECTION/.test(l)).join(' ');
      const spring = /SPRING/.test(desc);
      const items = supportItems(spot, sheet);
      const clause = p02 ? '2.07' : '2.10';
      const where = [
        items.map((x) => x.item?.raw).filter(Boolean).join(' + '),
        rec?.supportCode && !/Special/.test(rec.supportCode) ? `khung ${rec.supportCode}` : '',
        ori ? `hướng ${ori}` : '',
        rec?.weldTarget && rec.category === 'STD' ? `khung hàn vào ${rec.weldTarget}` : '',
        rec?.sps ? [`thép ${rec.memberSizes.join(', ')}`, ...rec.sps.levels, rec.sps.existing.length ? `gắn vào ${rec.sps.existing.join(', ')}` : ''].filter(Boolean).join(' · ') : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const list: SpotCheck[] = [
        {
          id: p02 ? 'type' : 'complete',
          clause,
          text: p02 ? `Đúng loại, đúng vị trí${spot.tag ? ` – ${spot.tag}` : ''}` : 'Đúng loại, còn đủ và nguyên vẹn sau thử áp',
          expect: where || undefined,
          ref: p02 ? (rec?.sps ? `ISO, bản vẽ ${rec.tag} Rev ${rec.sps.rev || '?'}` : 'ISO, Support schedule') : `${P009} §5.3`,
        },
      ];
      items.forEach(({ item }, i) => {
        const fam = item && familyOf(item);
        if (!item || !fam) return;
        for (const c of fam.checks) {
          if (c.only && c.only !== phase) continue;
          const gap = c.id === 'gap' && item.gap ? `${item.gap} theo mã hàng` : undefined;
          list.push({ id: i ? `${c.id}${i + 1}` : c.id, clause, text: items.length > 1 ? `${item.std}: ${c.text}` : c.text, expect: gap ?? c.expect, ref: `00003-00 ${item.std}`, critical: c.critical });
        }
      });
      if (lineGre && !items.some((x) => x.item && familyOf(x.item)))
        list.push({ id: 'clamp', clause, text: 'Kẹp có lớp lót, không ép trực tiếp kim loại lên thân ống GRE', critical: true });
      if (note) list.push({ id: 'note', clause, text: 'Đã làm đúng ghi chú riêng trên ISO', expect: note, critical: /NOT WELD/.test(note) });
      if (p02) {
        list.push(
          { id: 'temp', clause, text: 'Support tạm đã được thay bằng support dự án trước khi thử áp', ref: `${P006} §6.2`, critical: lineGre },
          {
            id: 'weld',
            clause: '1.04',
            text: 'Mối hàn khung vào kết cấu hoàn tất, đạt ngoại quan',
            expect: rec?.sps ? ['Hàn góc ≥ 0,7 × bề dày mỏng nhất và ≥ 6 mm, trừ chỗ bản vẽ ghi khác (SPS Note 3)', ...rec.sps.notes].join('. ') : undefined,
          }
        );
      } else {
        list.push(
          { id: 'notemp', clause, text: 'Đã tháo hết support tạm, chèn gỗ, dây buộc', ref: `${P009} §5.4` },
          { id: 'paint', clause: '1.05', text: 'Đã sơn dặm chỗ hàn và chỗ trầy, không còn lộ lớp lót', expect: rec?.category === 'STD' || rec?.category === 'PIPING_SPS' ? 'Lỗ thoát hơi trám mastic, không hàn kín' : undefined }
        );
      }
      if (spring) list.push({ id: 'gag', clause: p02 ? '2.07' : '2.04', text: p02 ? 'Spring đã được gag khi thử áp' : 'Đã tháo gag, trừ mục giữ lại tới offshore', critical: true });
      return list;
    }

    case 'VALVE': {
      const code = desc.match(VALVE_CODE_RE)?.[0] ?? (spot.tag ? ctx.valveTypes.get(spot.tag.replace(/^CPPT-/, ''))?.code : undefined);
      const kind = (spot.tag && valveTypeOfTag(spot.tag)) || spot.tag?.match(/(DV|SPSV|PSV|ESDV|SDV|BDV|FCV|PCV|LCV|XV|MOV)/)?.[1] || (/BALL/.test(desc) ? 'VB' : /BUTTERFLY/.test(desc) ? 'VW' : '');
      const typeCheck: SpotCheck = {
        id: 'vtype',
        clause: p02 ? '1.01' : '2.10',
        text: 'Đúng loại van: đọc nameplate về cỡ, rating, vật liệu thân',
        expect: [code && `${code} – ${explainValveCode(code)}`, main?.ns && `${main.ns}"`, desc.match(/\b(150|300|600|900|1500|2500)#/)?.[0], desc.match(/BODY:\s*([A-Z0-9-]+)/)?.[1]].filter(Boolean).join(' · ') || undefined,
        ref: '00001-00 §5.0, 00002-00 App. 2',
        critical: true,
      };
      const size = inch(main?.ns ?? '');
      const rating = Number(desc.match(/\b(150|300|600|900|1500|2500)#/)?.[1] ?? 0);
      const points = VALVE_POINTS[kind as ValveType] ?? [];
      const bolts = main && bodyBolt(desc.match(/BODY:\s*([^;,]+)/)?.[1] ?? '', /-\d+N/.test(code ?? ''));
      const parts = [
        needsGear(kind, size, rating) ? 'có hộp số, chỉ báo vị trí và chỗ khoá' : '',
        ...points.filter((x) => !/dòng|nằm ngang/.test(x.text)).map((x) => x.text.charAt(0).toLowerCase() + x.text.slice(1)),
        bolts ? `bulong thân van ${bolts}` : '',
      ].filter(Boolean);
      const build: SpotCheck[] = parts.length
        ? [{ id: 'vbuild', clause: p02 ? '1.01' : '2.10', text: 'Cấu tạo van đúng Valve Specification', expect: parts.join('; '), ref: `00001-00 §${[...(needsGear(kind, size, rating) ? ['7.6q'] : []), ...points.map((x) => x.ref), ...(bolts ? ['8.6'] : [])].join(', ')}` }]
        : [];
      const oneWay = /^(VC|VGL|VN)$/.test(kind);
      const flow = oneWay ? `Mũi tên trên thân trùng chiều dòng trên ISO${kind === 'VC' ? '. Ống nằm ngang; ống đứng chỉ được khi dòng đi lên' : ''}` : undefined;
      const lock = lockStateOf(spot);
      const pid = spot.tag ? ctx.pidLocks.get(spot.tag.replace(/^CPPT-/, '')) : undefined;
      const state = pid?.state || lock;
      const spindle = spot.lines.filter((l) => /ORI/.test(l)).join(' · ');
      const vendor = !main;
      const list: SpotCheck[] = [];
      if (p02) {
        if (kind === 'VB' || kind === 'VBI')
          list.push({ id: 'pos', clause: '2.02', text: 'Van bi để HÉ MỞ 50% khi thử áp', expect: kind === 'VBI' ? 'Cả hai bi hé mở; van xả giữa để theo test pack đã duyệt' : 'Tay gạt khoảng 45°', critical: true });
        else if (kind === 'VGL') list.push({ id: 'pos', clause: '2.03', text: 'Van cầu mở hoàn toàn khi flushing và thử áp', critical: true });
        else if (kind === 'VC') list.push({ id: 'pos', clause: '2.01', text: 'Van một chiều đã tháo hoặc chèn mở (tied back)', critical: true });
        else if (/^(DV|PSV|SPSV|SDV|BDV|FCV|PCV|LCV)$/.test(kind))
          list.push({ id: 'pos', clause: '2.05', text: 'Đã tháo hoặc cô lập khỏi cụm thử áp', expect: 'Theo test pack đã duyệt', critical: true });
        else list.push({ id: 'pos', clause: '1.01', text: 'Van để đúng trạng thái trong test pack đã duyệt', expect: 'Form P02-A không quy định riêng cho loại van này' });
        list.push(
          typeCheck,
          ...build,
          { id: 'tag', clause: '1.01', text: `Đúng tag${spot.tag ? ` ${spot.tag}` : ''}, đúng vị trí, đúng chiều dòng chảy`, expect: vendor ? 'Không có trong BOM ISO – đối chiếu P&ID / datasheet' : flow, ref: oneWay ? '00001-00 §7.1g, 7.12, 7.13' : undefined, critical: oneWay },
          ...(vendor ? [] : [{ id: 'plate', clause: '1.01', text: `Thẻ SS316 buộc vào thân van, không buộc vào tay van${code ? `, dập mã ${code}` : ''}`, expect: 'Đủ mã van, số PO, item và ngày chế tạo; chữ cao từ 6 mm', ref: '00001-00 §11.0' }]),
          { id: 'spindle', clause: '1.11', text: 'Đúng hướng tay van, thao tác được, có chain wheel / extended spindle nếu yêu cầu', expect: spindle || undefined }
        );
        return list;
      }
      list.push(
        {
          id: 'lock',
          clause: '2.08',
          text: state ? `Trả van về trạng thái ${state}` : 'Trả van về trạng thái vận hành theo P&ID',
          expect: state ? `${LOCK_TEXT[state] ?? state}${pid ? ` – ${pid.pidNo}` : ' – theo ISO'}` : 'ISO và P&ID không ghi trạng thái khoá',
          ref: `${P009} §5.4`,
          critical: /^(CSO|CSC|LO|LC)$/.test(state),
        },
        typeCheck,
        ...build,
        { id: 'spindle', clause: '2.07', text: 'Tay van / chain wheel / extended spindle lắp đúng', expect: spindle || undefined, ref: `${P009} §5.4` },
        { id: 'flow', clause: '2.10', text: 'Lắp lại đúng chiều mũi tên dòng chảy, đúng tag', expect: flow, ref: `${P009} §5.4`, critical: oneWay }
      );
      return list;
    }

    case 'ITEM': {
      if (/STRAINER|ORIFICE|NOZZLE/.test(desc) || /SPYS|SPBS|\bRO-/.test(spot.id)) {
        const nozzle = /NOZZLE/.test(desc);
        return p02
          ? [
              { id: 'out', clause: nozzle ? '2.08' : '2.05', text: nozzle ? 'Đầu phun đã tháo, đầu ren nút kín chịu áp' : 'Đã tháo khỏi tuyến, hai đầu bịt blind hoặc lắp spool tạm', critical: true },
              { id: 'log', clause: '2.04', text: 'Đã ghi vào sổ vật tư tạm để kiểm lại ở P05-A' },
            ]
          : [
              { id: 'in', clause: '2.09', text: 'Đã lắp lại đúng tag, đúng chiều dòng chảy', expect: spot.lines.join(' · ') || undefined, ref: `${P009} §5.4`, critical: true },
              { id: 'gasket', clause: '2.01', text: 'Dùng ron mới và bulong line class', ref: `${P009} §5.3`, critical: true },
            ];
      }
      if (/BLIND FLANGE/.test(desc))
        return p02
          ? [{ id: 'blind', clause: '2.06', text: 'Bích mù đúng size, rating và đã siết đủ' }]
          : [{ id: 'blind', clause: '2.05', text: 'Bích mù cố định lắp đúng P&ID, có thẻ flange management', ref: `${P009} §5.4` }];
      const tee = /TEE|SADDLE|OLET/.test(desc);
      const forged = /COUPLING|SOCKOLET|FORGED|BUSH/.test(desc);
      if (!p02) return [{ id: 'intact', clause: '2.10', text: 'Còn nguyên vẹn sau thử áp, không va đập, sơn/bảo quản hoàn tất' }];
      return [
        {
          id: 'fit',
          clause: tee ? '1.10' : forged ? '1.09' : '1.08',
          text: tee ? 'Nhánh rẽ đúng loại, đúng size, đúng hướng nhánh' : forged ? 'Đúng rating và vật liệu in trên thân phụ kiện' : 'Đúng loại phụ kiện, đúng góc và hướng như ISO',
          expect: spot.lines.join(' · ') || undefined,
        },
      ];
    }

    case 'PIPE': {
      const c = sheet.cuts.find((x) => x.piece === spot.piece);
      const b = bandOfLine(sheet.lineNo);
      const band = b?.colours.length ? b : undefined;
      return p02
        ? [{ id: 'pipe', clause: '1.08', text: 'Đúng mã ống in trên thân, không trầy sâu, không va đập', expect: c ? `Dài ${c.length} mm · ${c.material}` : undefined }]
        : [
            { id: 'paint', clause: '1.05', text: ctx.isA12 && lineGre ? 'Vỏ chống cháy còn nguyên, đã sửa chỗ hư hại' : 'Sơn và bảo quản hoàn tất' },
            ...(band
              ? [
                  {
                    id: 'band',
                    clause: '1.05',
                    text: `Băng màu ${band.service}: ${band.colours.map((k) => `${k.vi} RAL ${k.ral}`).join(' + ')}`,
                    expect: `Rộng ${band.width} mm, chữ ${band.code} cao ${band.letters} mm, có mũi tên chiều chảy`,
                    ref: '50001-00 Table 11-2',
                  },
                ]
              : []),
          ];
    }

    case 'REMOVE': {
      const nozzle = /NOZZLE/.test(desc);
      return p02
        ? [
            { id: 'out', clause: nozzle ? '2.08' : '2.05', text: `${spot.title.replace(/^Tháo khi thử áp: /, '')} ĐÃ THÁO trước khi thử áp`, critical: true },
            { id: 'plug', clause: nozzle ? '2.08' : '2.06', text: nozzle ? 'Đầu nối đã nút kín đúng rating' : 'Hai đầu đã bịt blind đúng rating', critical: true },
            { id: 'log', clause: '2.04', text: 'Đã ghi sổ và treo thẻ để lắp lại ở P05-A' },
          ]
        : [
            { id: 'in', clause: nozzle ? '2.10' : '2.09', text: `${spot.title.replace(/^Tháo khi thử áp: /, '')} ĐÃ LẮP LẠI đúng chiều`, critical: true, ref: `${P009} §5.4` },
            { id: 'gasket', clause: '2.01', text: nozzle ? 'Ren sạch, không nứt bush' : 'Ron mới 100% tại các bích đã mở', critical: true, ref: `${P009} §5.3` },
          ];
    }

    case 'NOTEST':
      return p02
        ? [{ id: 'iso', clause: '1.01', text: 'Nhánh này nằm ngoài cụm thử: đã cô lập và có biện pháp kiểm tra thay thế được duyệt', critical: true }]
        : [{ id: 'alt', clause: '1.02', text: 'Có hồ sơ kiểm tra thay thế cho nhánh không thử áp', critical: true }];

    case 'LIMIT':
      return p02
        ? [
            { id: 'blind', clause: '2.06', text: 'Tại cờ đỏ đã lắp blind/spade đúng rating, đúng vị trí như P&ID đánh dấu', critical: true },
            { id: 'red', clause: '2.04', text: 'Vật tư tạm sơn đỏ, có thẻ, đã ghi sổ', expect: 'Bulong tạm A193-B7 / A194-2H', ref: `${P010} §5.5–5.6` },
          ]
        : [
            { id: 'gone', clause: '2.03', text: 'Đã tháo blind/spade tạm tại cờ đỏ', ref: `${P009} §5.4`, critical: true },
            { id: 'gasket', clause: '2.01', text: 'Ghép lại bằng ron mới, siết và treo thẻ lại', ref: `${P009} §5.3`, critical: true },
          ];

    case 'PENETRATION':
      return p02
        ? [{ id: 'pen', clause: '1.01', text: `Đúng vị trí xuyên sàn ${spot.tag ?? ''}, ống không chạm mép thép` }]
        : [{ id: 'collar', clause: '2.11', text: `Collar xuyên sàn ${spot.tag ?? ''} lắp đúng và kín`, ref: `${P009} §5.4`, critical: true }];

    case 'CONTINUATION':
      return [{ id: 'cont', clause: p02 ? '1.01' : '2.10', text: 'Nối đúng line / thiết bị, đúng toạ độ', expect: spot.lines.slice(1).join(' · ') }];
    case 'SLOPE':
      return p02
        ? [{ id: 'slope', clause: '1.01', text: 'Đo độ dốc thực tế', expect: spot.title }]
        : [{ id: 'drain', clause: '1.03', text: 'Điểm thấp đã xả hết nước thử', critical: true }];
    case 'REVISION':
      return [{ id: 'rev', clause: p02 ? '1.01' : '2.10', text: 'Hiện trường đã làm theo đúng phần sửa đổi khoanh trên bản vẽ', expect: `Bản vẽ Rev ${sheet.rev || '?'}` }];
    case 'SPOOL':
      return [{ id: 'spool', clause: p02 ? '1.01' : '2.10', text: 'Spool đúng số, đúng thứ tự lắp, đủ cấu kiện' }];
    default:
      return [{ id: 'note', clause: p02 ? '1.01' : '2.10', text: 'Đã thực hiện đúng ghi chú trên bản vẽ', expect: spot.lines.join(' ') }];
  }
}

/** Giải nghĩa chuỗi cấu tạo spool "F8 G13 B18;1*<6>;4;1*<7>;F9 G14" */
export function explainSequence(seq: string, sheet: IsoSheet): { label: string; text: string; pts: number[] }[] {
  return seq
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const pipe = s.match(/^(\d+)\*(?:\[.*?\]\s*)?<([\d.]+)>/);
      if (pipe) {
        const c = sheet.cuts.find((x) => x.piece === `<${pipe[2]}>`);
        return { label: `<${pipe[2]}>`, text: `Ống ${c?.ns ?? ''}" dài ${c?.length ?? '?'} mm`, pts: [Number(pipe[1])] };
      }
      const pts = [...s.matchAll(/[A-Z]?(\d+)/g)].map((m) => Number(m[1]));
      const names = pts.map((n) => sheet.bom.find((r) => r.pt === n)).map((r) => (r ? `${shortName(r)} ${r.ns}"` : '?'));
      return { label: s, text: names.join(' + '), pts };
    });
}
