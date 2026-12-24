/**
 * Bóc dữ liệu 1 tờ ISO (E3D / ISODRAFT của Block B) từ lớp text + nét vẽ vector của PDF.
 * Không phụ thuộc DOM hay pdf.js nên chạy được trong trình duyệt, worker và test bằng Node.
 *
 * Toạ độ dùng trong toàn bộ module: point PDF, gốc ở góc TRÊN-TRÁI, trục y hướng xuống.
 */

import { Anchor, bindLeaders, leadersOf } from '@/lib/iso-leader';
import { isBeyond, isOutside, offTape, onPipe, packScope, pipeRuns } from '@/lib/iso-scope';

export interface Tok {
  s: string;
  /** góc trái */
  x: number;
  /** đường chân chữ (baseline) */
  y: number;
  w: number;
  h: number;
  /** góc xoay chữ, độ */
  a: number;
}

/** Đoạn thẳng vector: x0,y0,x1,y1 và màu nét */
export interface Seg {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  c: string;
  /** bề dày nét, point */
  lw: number;
}

export type Box = [number, number, number, number];

export type BomCategory =
  | 'PIPE'
  | 'FITTINGS'
  | 'FLANGES'
  | 'GASKETS'
  | 'BOLTS'
  | 'VALVES'
  | 'INSTRUMENTS'
  | 'SUPPORTS'
  | 'OTHER';

export interface BomRow {
  pt: number;
  section: 'FABRICATION' | 'ERECTION';
  cat: BomCategory;
  desc: string;
  ns: string;
  code: string;
  qty: string;
  wt: string;
  box: Box;
}

export interface JointRow {
  no: string;
  type: string;
  desc: string;
  spool: string;
}

export interface CutRow {
  piece: string;
  spool: string;
  length: string;
  ns: string;
  sch: string;
  material: string;
  code: string;
  remark: string;
}

export interface SpoolLabel {
  spool: string;
  /** Chuỗi cấu tạo spool ẩn trong PDF: "F8 G13 B18;1*<6>;4;1*<7>;F9 G14" */
  seq: string;
  box: Box;
}

export type SpotKind =
  | 'FLANGE'
  | 'JOINT'
  | 'SUPPORT'
  | 'VALVE'
  | 'ITEM'
  | 'PIPE'
  | 'REMOVE'
  | 'NOTEST'
  | 'LIMIT'
  | 'PENETRATION'
  | 'CONTINUATION'
  | 'SLOPE'
  | 'REVISION'
  | 'SPOOL'
  | 'NOTE';

export interface IsoSpot {
  /** Ổn định giữa các revision để không mất dữ liệu đã kiểm */
  id: string;
  kind: SpotKind;
  title: string;
  /** các dòng chữ gốc trên bản vẽ */
  lines: string[];
  /** PT NO trong BOM mà vị trí này gọi tới */
  refs: number[];
  /** hộp chữ trên bản vẽ */
  box: Box;
  /** điểm thật trên tuyến ống mà đường dẫn chỉ vào */
  at?: [number, number];
  tag?: string;
  jointType?: string;
  spool?: string;
  piece?: string;
  /** id vị trí liên quan (mặt bích có bulong ở phía kia của van, thiết bị phải tháo...) */
  mate?: string;
  /** nằm ngoài cờ đỏ: gói test khác kiểm, không tính vào gói này */
  out?: boolean;
  /** van, thiết bị không thử áp nhưng vẫn của gói này: 2 là nằm giữa hai cờ đỏ, 1 là gắn ngay sau một cờ */
  gate?: 1 | 2;
}

export interface IsoSheet {
  page: number;
  w: number;
  h: number;
  isoDrawing: string;
  lineNo: string;
  rev: string;
  sheet: string;
  pidNo: string;
  testPressure: string;
  bom: BomRow[];
  joints: JointRow[];
  cuts: CutRow[];
  spools: SpoolLabel[];
  spots: IsoSpot[];
  /** true khi đã phân tích nét vẽ để tìm điểm thật trên tuyến ống */
  traced: boolean;
  /** các ô thông số ở khung tên: nhiệt độ, áp suất, sơn, bảo ôn… */
  fields?: TitleField[];
  /** phiên bản của bước đọc nét vẽ; tờ do bản app trước đọc thì được đọc lại từ PDF */
  v?: number;
  /** phần ống ngoài cờ đỏ, mỗi đoạn là x0, y0, x1, y1 */
  outside?: Box[];
  /** ống không tô phạm vi thử mà cũng không có cờ đỏ chặn */
  unclear?: Box[];
}

/** Tăng khi cách đọc nét vẽ trên ISO thay đổi */
export const ISO_TRACE_V = 2;

export type FieldKey =
  | 'tmax' | 'tmin' | 'top' | 'dp' | 'op' | 'medium' | 'tp' | 'stress' | 'calc' | 'insCode' | 'insThk' | 'tracing' | 'paint' | 'chem' | 'pwht' | 'ndt';

export interface TitleField {
  key: FieldKey;
  label: string;
  value: string;
  box: Box;
}

/** Nhãn ở khung tên vẽ bằng nét chứ không phải chữ, nên dựa vào thứ tự cố định của các ô */
const FIELD_ROWS: [FieldKey, string][] = [
  ['tmax', 'Nhiệt độ thiết kế cao nhất (°C)'],
  ['tmin', 'Nhiệt độ thiết kế thấp nhất (°C)'],
  ['top', 'Nhiệt độ vận hành (°C)'],
  ['dp', 'Áp suất thiết kế (barg)'],
  ['op', 'Áp suất vận hành (barg)'],
  ['medium', 'Môi chất thử'],
  ['tp', 'Áp suất thử (barg)'],
  ['stress', 'Stress critical'],
  ['calc', 'Số bản tính stress'],
  ['insCode', 'Mã bảo ôn'],
  ['insThk', 'Bề dày bảo ôn (mm)'],
  ['tracing', 'Tracing'],
  ['paint', 'Mã sơn'],
  ['chem', 'Chemical cleaning'],
];

function titleFields(toks: Tok[], medium: Tok | undefined, h: number): TitleField[] {
  if (!medium) return [];
  const pitch = 6.76 * (h / 842);
  const out: TitleField[] = [];
  for (const t of toks) {
    if (Math.abs(t.x - medium.x) > 1.5 || t.y < medium.y - pitch * 5.6 || t.y > medium.y + pitch * 8.6) continue;
    const row = FIELD_ROWS[Math.round((t.y - medium.y) / pitch) + 5];
    if (row && !out.some((f) => f.key === row[0])) {
      const b = tokBox(t);
      // Nhãn nằm bên trái ô giá trị: gộp luôn để bấm vào nhãn cũng được
      out.push({ key: row[0], label: row[1], value: t.s, box: [b[0] - 50, b[1], Math.max(b[2], b[0] + 40), b[3]] });
    }
  }
  const pid = toks.find((t) => /^PQ-[A-Z0-9]{4}-[A-Z]{3}-PID-/.test(t.s) && t.y > h * 0.8 && t.x < medium.x);
  if (pid)
    for (const t of toks) {
      if (Math.abs(t.y - (pid.y - pitch)) > 2.2 || t.x < pid.x - 2 || t.x > medium.x - 8) continue;
      const pwht = Math.abs(t.x - pid.x) < 3;
      const b = tokBox(t);
      out.push({ key: pwht ? 'pwht' : 'ndt', label: pwht ? 'PWHT' : 'NDT group', value: t.s, box: [b[0] - 36, b[1], b[2] + 10, b[3]] });
    }
  return out;
}

// Phần bảo ôn "-PP" chỉ có ở tuyến thép: PPWDD-L-8"-L-34079-CS1-PP.001-02A
const LINE_RE = /^P[A-Z0-9]{2,6}-[A-Z]{1,3}-(?:\d+\s+)?(?:\d+\/\d+|\d+)"-[A-Z]{1,3}-\d+-[A-Z0-9]+(?:-[A-Z]{1,3})?(?:\.\d+)?(?:-\d{2}[A-Z]?)?$/;
const ISO_RE = /^PQ-[A-Z0-9]+-PIP-ISO-[A-Z0-9-]+-SD-\d{4}$/;
const VALVE_TAG_RE =
  /\b(?:CPPT-)?(VBI|VNI|VGL|VB|VW|VG|VC|VN|VP|VD|DV|SDV|ESDV|BDV|FCV|PCV|LCV|TCV|XV|MOV|HV|PSV|SPSV)-?\d{3,5}[A-Z]?(?:\/N\d+)?\b/;
const INST_TAG_RE =
  /\b(?:CPPT-)?(SPYS|SPBS|SPTS|SPHN|SPSV|SHR|SMO|RO|FO|FE|PG|PIT|PI|TG|TIT|TI|LIT|LG|SP)-?\d{3,5}[A-Z]?(?:\/N\d+)?\b/;
const SUPPORT_TAG_RE = /XP[A-Z0-9]{2,5}-(?:STD|SPS|ANC)-\d+(?:[.-]\d+)?/;
const LOCK_RE = /^\(?(CSO|CSC|LO|LC|NO|NC|FO|FC)\)?$/;

const JOINT_TYPES = new Set(['SJ', 'FJ', 'FFJ', 'SW', 'FW', 'FFW', 'SP', 'SFW', 'TH', 'BW']);

export const LOCK_TEXT: Record<string, string> = {
  CSO: 'Car Seal Open (niêm chì ở trạng thái MỞ)',
  CSC: 'Car Seal Closed (niêm chì ở trạng thái ĐÓNG)',
  LO: 'Locked Open (khoá MỞ)',
  LC: 'Locked Closed (khoá ĐÓNG)',
  NO: 'Normally Open (thường mở)',
  NC: 'Normally Closed (thường đóng)',
};

function catOf(header: string): BomCategory | null {
  const s = header.trim().toUpperCase();
  if (s === 'PIPE' || s === 'PIPES') return 'PIPE';
  if (s === 'FITTINGS') return 'FITTINGS';
  if (s === 'FLANGES') return 'FLANGES';
  if (s === 'GASKETS') return 'GASKETS';
  if (s === 'BOLTS') return 'BOLTS';
  if (s.startsWith('VALVES')) return 'VALVES';
  if (s.startsWith('INSTRUMENT')) return 'INSTRUMENTS';
  if (s === 'SUPPORTS') return 'SUPPORTS';
  if (/^(MISCELLANEOUS|SPECIAL ITEMS|OTHERS?)( ITEMS)?$/.test(s)) return 'OTHER';
  return null;
}

export function tokBox(t: Tok): Box {
  if (Math.abs(t.a) < 3) return [t.x, t.y - t.h * 0.82, t.x + t.w, t.y + t.h * 0.12];
  // Chữ xoay: u = hướng dòng chữ, v = hướng lên của chữ (trục y màn hình đi xuống)
  const r = (t.a * Math.PI) / 180;
  const ux = Math.cos(r);
  const uy = -Math.sin(r);
  const vx = uy;
  const vy = -ux;
  const cap = t.h * 0.82;
  const px = [t.x, t.x + ux * t.w, t.x + vx * cap, t.x + ux * t.w + vx * cap];
  const py = [t.y, t.y + uy * t.w, t.y + vy * cap, t.y + uy * t.w + vy * cap];
  return [Math.min(...px), Math.min(...py), Math.max(...px), Math.max(...py)];
}

function unionBox(boxes: Box[]): Box {
  return [
    Math.min(...boxes.map((b) => b[0])),
    Math.min(...boxes.map((b) => b[1])),
    Math.max(...boxes.map((b) => b[2])),
    Math.max(...boxes.map((b) => b[3])),
  ];
}

function joinWrapped(parts: string[]): string {
  let out = '';
  for (const p of parts) {
    const s = p.trim();
    if (!s) continue;
    if (!out) out = s;
    else if (/^[,.;-]/.test(s) || /[-/]$/.test(out)) out += s;
    else out += ' ' + s;
  }
  return out.replace(/\s+/g, ' ').trim();
}

/** Mã vật tư bị xuống dòng thì nối liền, không thêm khoảng trắng */
function joinCode(parts: string[]): string {
  return parts.map((p) => p.trim()).join('').replace(/\s+/g, ' ');
}

/* ------------------------------------------------------------------ */
/* BOM                                                                  */
/* ------------------------------------------------------------------ */

function parseBom(toks: Tok[]): { rows: BomRow[]; left: number } {
  const headers = toks.filter((t) => t.s === 'COMPONENT DESCRIPTION').sort((a, b) => a.y - b.y);
  const rows: BomRow[] = [];
  if (!headers.length) return { rows, left: Infinity };
  let left = Infinity;

  headers.forEach((hd, hi) => {
    const at = (re: RegExp) => toks.find((t) => Math.abs(t.y - hd.y) < 2 && re.test(t.s) && t.x > hd.x - 20);
    const xDesc = hd.x;
    const xPt = at(/^PT$/)?.x ?? xDesc - 11;
    const xNs = at(/^N\.?S\.?$/)?.x ?? xDesc + 167;
    const xCode = at(/^ITEM CODE$/)?.x ?? xDesc + 183.5;
    const xQty = at(/^QTY$/)?.x ?? xDesc + 222;
    const xWt = at(/^WT/)?.x ?? xDesc + 247;
    left = Math.min(left, xPt - 4);

    const title = toks
      .filter((t) => /^(FABRICATION|ERECTION) MATERIALS$/.test(t.s) && t.y < hd.y && hd.y - t.y < 14)
      .pop();
    const section: BomRow['section'] = title?.s.startsWith('ERECTION') ? 'ERECTION' : 'FABRICATION';

    const nextHd = headers[hi + 1];
    const stops = toks
      .filter((t) => t.y > hd.y + 4 && t.x > xPt - 6 && /^(TOTAL .*WEIGHT|WELD\/JOINT SUMMARY:?)$/.test(t.s))
      .map((t) => t.y - 2);
    const yEnd = Math.min(...stops, nextHd ? nextHd.y - 12 : Infinity, hd.y + 640);

    const area = toks.filter((t) => t.x >= xPt - 5 && t.x < xWt + 40 && t.y > hd.y + 7 && t.y < yEnd && Math.abs(t.a) < 3);
    const cats = area
      .filter((t) => Math.abs(t.x - xDesc) < 3 && catOf(t.s))
      .map((t) => ({ y: t.y, cat: catOf(t.s) as BomCategory }));
    const anchors = area
      .filter((t) => t.x < xDesc - 2 && /^\d{1,3}$/.test(t.s))
      .sort((a, b) => a.y - b.y);

    const bNs = (xDesc + xNs) / 2 + 60;
    const bCode = (xNs + xCode) / 2;
    const bQty = xQty - 3;
    const bWt = (xQty + xWt) / 2;

    anchors.forEach((an, i) => {
      const nextA = anchors[i + 1]?.y ?? Infinity;
      const nextC = cats.find((c) => c.y > an.y + 1)?.y ?? Infinity;
      const y1 = Math.min(nextA, nextC, yEnd) - 1.2;
      const mine = area
        .filter((t) => t !== an && t.y > an.y - 1.2 && t.y < y1 && !(Math.abs(t.x - xDesc) < 3 && catOf(t.s)))
        .sort((a, b) => (Math.abs(a.y - b.y) > 1.5 ? a.y - b.y : a.x - b.x));
      const pick = (lo: number, hi2: number) => mine.filter((t) => t.x >= lo && t.x < hi2).map((t) => t.s);
      // Ký hiệu revision (S03) in chèn trong bảng không phải nội dung vật tư
      const desc = joinWrapped(pick(xDesc - 2, Math.min(bNs, xNs - 2)).filter((s) => !/^S\d{2}$/.test(s)));
      const ns = joinWrapped(pick(xNs - 2, bCode)).replace(/\s*x\s*/i, ' x ');
      let code = joinCode(pick(bCode, bQty));
      let qty = joinWrapped(pick(bQty, bWt).filter((s) => !/^S\d{2}$/.test(s)));
      const wt = joinWrapped(pick(bWt, xWt + 40));
      if (!qty) {
        const m = code.match(/^(.*\S)\s+(\d+)$/);
        if (m) {
          code = m[1];
          qty = m[2];
        }
      }
      const cat = [...cats].reverse().find((c) => c.y < an.y)?.cat ?? 'OTHER';
      rows.push({
        pt: Number(an.s),
        section,
        cat,
        desc,
        ns,
        code,
        qty,
        wt,
        box: [xPt - 3, an.y - 4.6, xWt + 20, Math.max(an.y + 1.4, ...mine.map((t) => t.y + 1.4))],
      });
    });
  });
  return { rows: rows.sort((a, b) => a.pt - b.pt), left };
}

/* ------------------------------------------------------------------ */
/* Bảng mối nối & bảng cắt ống                                          */
/* ------------------------------------------------------------------ */

function parseJoints(toks: Tok[]): { rows: JointRow[]; zones: Box[] } {
  const rows: JointRow[] = [];
  const zones: Box[] = [];
  for (const hd of toks.filter((t) => t.s === 'CON.TYPE')) {
    const types = toks
      .filter((t) => t.y > hd.y + 3 && t.y < hd.y + 420 && t.x > hd.x - 4 && t.x < hd.x + 24 && JOINT_TYPES.has(t.s))
      .sort((a, b) => a.y - b.y);
    let prev = hd.y;
    for (const ty of types) {
      if (ty.y - prev > 14) break;
      prev = ty.y;
      const row = toks.filter((t) => Math.abs(t.y - ty.y) < 2);
      const no = row.find((t) => t.x < ty.x && t.x > hd.x - 34 && /^\d{1,3}[A-Z]?$/.test(t.s));
      const desc = row.find((t) => t.x > ty.x + 20 && t.x < ty.x + 90 && !LINE_RE.test(t.s));
      const sp = row.find((t) => t.x > ty.x + 40 && t.x < ty.x + 200 && LINE_RE.test(t.s));
      if (no) rows.push({ no: no.s, type: ty.s, desc: desc?.s ?? '', spool: sp?.s.replace(/\s+/g, '') ?? '' });
    }
    zones.push([hd.x - 40, hd.y - 14, hd.x + 290, prev + 4]);
  }
  const seen = new Set<string>();
  return { rows: rows.filter((r) => !seen.has(r.no) && seen.add(r.no)), zones };
}

function parseCuts(toks: Tok[]): { rows: CutRow[]; zones: Box[] } {
  const rows: CutRow[] = [];
  const zones: Box[] = [];
  for (const hd of toks.filter((t) => t.s === 'PIECE')) {
    const near = (re: RegExp) => toks.find((t) => Math.abs(t.y - hd.y) < 6 && Math.abs(t.x - hd.x) < 320 && re.test(t.s));
    const xSpool = near(/^SPOOL No\.?$/i)?.x ?? hd.x - 52;
    const xLen = near(/^LENGTH$/)?.x ?? hd.x + 15;
    const xNs = near(/^N\.SIZE$/)?.x ?? hd.x + 35;
    const xSch = near(/^SCH$/)?.x ?? hd.x + 56;
    const xEnd = near(/^END$/)?.x ?? hd.x + 179;
    const xCode = near(/^ITEM CODE$/)?.x ?? hd.x + 234;
    const xRem = near(/^REMARK$/)?.x ?? hd.x + 285;
    const pieces = toks
      .filter((t) => t.y > hd.y + 5 && t.y < hd.y + 260 && t.x > hd.x - 4 && t.x < xLen - 1 && /^<[\d.]+>$/.test(t.s))
      .sort((a, b) => a.y - b.y);
    let prev = hd.y;
    for (const p of pieces) {
      if (p.y - prev > 16) break;
      prev = p.y;
      const row = toks.filter((t) => Math.abs(t.y - p.y) < 1.8);
      const inX = (lo: number, hi: number) => row.find((t) => t.x >= lo && t.x < hi)?.s ?? '';
      rows.push({
        piece: p.s,
        spool: inX(xSpool - 40, hd.x - 4).replace(/\s+/g, ''),
        length: inX(xLen - 1, xNs - 1),
        ns: inX(xNs - 1, xSch - 2),
        sch: inX(xSch - 2, xSch + 22),
        material: inX(xSch + 22, xEnd - 6),
        code: inX(xCode - 4, xRem - 26),
        remark: inX(xRem - 2, xRem + 30),
      });
    }
    zones.push([xSpool - 34, hd.y - 12, xRem + 26, prev + 4]);
  }
  return { rows, zones };
}

/* ------------------------------------------------------------------ */
/* Callout trên hình                                                    */
/* ------------------------------------------------------------------ */

interface Block {
  toks: Tok[];
  lines: string[];
  box: Box;
}

/** Gom các dòng chữ cùng lề trái, cách nhau ~4.5pt thành một khối callout */
function blocksOf(toks: Tok[]): Block[] {
  const flat = toks.filter((t) => Math.abs(t.a) < 3).sort((a, b) => a.y - b.y || a.x - b.x);
  const used = new Set<Tok>();
  const out: Block[] = [];
  for (const t of flat) {
    if (used.has(t)) continue;
    const chain = [t];
    used.add(t);
    let cur = t;
    for (;;) {
      const nx = flat.find(
        // Callout nhà thầu gõ lại thì số S.. trong khung lệch trái 1 pt so với dòng dưới
        (u) => !used.has(u) && Math.abs(u.x - cur.x) < (/^S\d+$/.test(cur.s) ? 1.5 : 0.9) && u.y - cur.y > 2.8 && u.y - cur.y < 7.2 && Math.abs(u.h - cur.h) < 0.8
      );
      if (!nx) break;
      chain.push(nx);
      used.add(nx);
      cur = nx;
    }
    out.push({ toks: chain, lines: chain.map((c) => c.s), box: unionBox(chain.map(tokBox)) });
  }
  return out;
}

function inside(t: Tok, z: Box): boolean {
  return t.x >= z[0] && t.x <= z[2] && t.y >= z[1] && t.y <= z[3];
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function centre(b: Box): [number, number] {
  return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
}

function distToBox(x: number, y: number, b: Box): number {
  const dx = Math.max(b[0] - x, 0, x - b[2]);
  const dy = Math.max(b[1] - y, 0, y - b[3]);
  return Math.hypot(dx, dy);
}

const FGB_RE = /^(?:F\d+\s*)?(?:G\d+\s*)?(?:B\d+)?$/;

/**
 * Ghép nhãn FLJ-nn với ô F.. G.. B.. của nó. Nhãn nằm ngay trên ô (cách 4,9 pt), ngay dưới ô hoặc ở cạnh bên;
 * canh giữa, canh trái hoặc canh phải theo ô. Hai mối bích sát nhau thì chọn tổ hợp có tổng sai lệch nhỏ nhất.
 */
function pairLabels(labels: Tok[], frames: Tok[], k: number): [number, number][] {
  const cost = labels.map((f) =>
    frames.map((g) => {
      const dy = (f.y - g.y) / k;
      const dx = Math.max(0, f.x - g.x - g.w, g.x - f.x - f.w) / k;
      const off = Math.abs(f.x + f.w / 2 - g.x - g.w / 2) / k;
      const stacked = dx * 3 + Math.min(Math.abs(dy + 4.9), Math.abs(dy - 4.4) + 1) * 2;
      const beside = 3 + Math.abs(dy) * 2 + dx * 0.3;
      // Mỗi mối bích chỉ có một bộ bulong nên nhãn thường đứng ở ô có B
      const c = Math.min(stacked, beside) + off * 0.1 + (/B\d/.test(g.s) ? 0 : 4);
      return c < 45 ? c : Infinity;
    })
  );
  const MISS = 60;
  const at = labels.map(() => -1);
  const price = (l: number, g: number) => (g < 0 ? MISS : cost[l][g] === Infinity ? 1e6 : cost[l][g]);
  const all = labels.flatMap((_, l) => frames.map((_g, g) => ({ l, g, c: cost[l][g] }))).filter((o) => o.c < Infinity).sort((a, b) => a.c - b.c);
  for (const o of all) if (at[o.l] < 0 && !at.includes(o.g)) at[o.l] = o.g;
  // Đổi chỗ từng cặp cho tới khi không giảm thêm được
  for (let round = 0, moved = true; moved && round < 20; round++) {
    moved = false;
    for (let a = 0; a < labels.length; a++)
      for (let g = 0; g < frames.length; g++) {
        const b = at.indexOf(g);
        if (b === a) continue;
        const now = price(a, at[a]) + (b < 0 ? 0 : price(b, g));
        const then = price(a, g) + (b < 0 ? 0 : price(b, at[a]));
        if (then < now - 0.01) {
          if (b >= 0) at[b] = at[a];
          at[a] = g;
          moved = true;
        }
      }
  }
  return at.flatMap((g, l): [number, number][] => (g < 0 ? [] : [[l, g]]));
}

function hasFrame(t: Tok, segs: Seg[]): boolean {
  // Số PT được đóng khung chữ nhật; kích thước thì không
  const b = tokBox(t);
  let top = false;
  let bot = false;
  for (const s of segs) {
    if (Math.abs(s.y0 - s.y1) > 0.3) continue;
    const l = Math.min(s.x0, s.x1);
    const r = Math.max(s.x0, s.x1);
    if (r - l > b[2] - b[0] + 9 || l > b[0] + 0.6 || r < b[2] - 0.6) continue;
    if (s.y0 < b[1] + 1.4 && s.y0 > b[1] - 3) top = true;
    if (s.y0 > b[3] - 1.4 && s.y0 < b[3] + 3) bot = true;
  }
  return top && bot;
}

/**
 * Tìm đầu kia của đường dẫn (leader): đoạn thẳng đen có một đầu nằm sát hộp chữ, đầu còn lại ở ngoài.
 */
function leaderEnd(box: Box, segs: Seg[], reach: number): [number, number] | undefined {
  let best: [number, number] | undefined;
  let bestScore = Infinity;
  for (const s of segs) {
    const len = dist(s.x0, s.y0, s.x1, s.y1);
    if (len < 3.4 || len > 260) continue;
    const d0 = distToBox(s.x0, s.y0, box);
    const d1 = distToBox(s.x1, s.y1, box);
    const near = Math.min(d0, d1);
    const far = Math.max(d0, d1);
    if (near > reach || far < 1.9) continue;
    const pt: [number, number] = d0 < d1 ? [s.x1, s.y1] : [s.x0, s.y0];
    // Ưu tiên đầu nằm sát mép hộp nhất, rồi tới đường ngắn hơn
    const score = near * 6 + len * 0.02;
    if (score < bestScore) {
      bestScore = score;
      best = pt;
    }
  }
  return best;
}

function valveKind(tag: string): string {
  const m = tag.match(VALVE_TAG_RE);
  return m ? m[1] : '';
}

/** Dòng BOM ứng với một tag van/thiết bị khi callout không ghi PT NO */
function bomForTag(tag: string, bom: BomRow[]): BomRow[] {
  const bare = tag.replace(/^CPPT-/, '').replace(/\/N\d+$/, '');
  const exact = bom.filter((r) => r.desc.includes(bare) || r.code.includes(bare));
  if (exact.length) return exact;
  const k = valveKind(tag);
  const re =
    k === 'VB'
      ? /BALL VALVE/
      : k === 'VW'
        ? /BUTTERFLY/
        : k === 'VG'
          ? /GATE/
          : k === 'VGL'
          ? /GLOBE/
          : k === 'VBI'
          ? /DBB|DOUBLE BLOCK/
          : k === 'VN' || k === 'VNI'
          ? /NEEDLE/
          : k === 'VC'
            ? /CHECK/
            : k === 'DV'
              ? /DELUGE/
              : k === 'SPSV' || k === 'PSV'
                ? /RELEASE|SAFETY|RELIEF/
                : null;
  return re ? bom.filter((r) => r.cat === 'VALVES' && re.test(r.desc.toUpperCase())) : [];
}

export function buildIsoSheet(input: { page: number; w: number; h: number; toks: Tok[]; segs?: Seg[] }): IsoSheet {
  const { page, w, h, toks, segs = [] } = input;
  const { rows: bom, left: bomLeft } = parseBom(toks);
  const { rows: joints, zones: jz } = parseJoints(toks);
  const { rows: cuts, zones: cz } = parseCuts(toks);

  // Khung tên: lấy đúng ô, không lấy nhầm số line ở callout CONT. ON
  const bottom = toks.filter((t) => t.y > h * 0.88 && t.x > w * 0.7);
  const isoTok = bottom.find((t) => ISO_RE.test(t.s)) ?? toks.find((t) => ISO_RE.test(t.s));
  const lineTok = bottom.find((t) => LINE_RE.test(t.s));
  const sheetTok = bottom.find((t) => /^\d+ OF \d+$/.test(t.s));
  const revTok = bottom.filter((t) => /^S\d{2}[A-Z]?$/.test(t.s) && t.x > w * 0.93).pop();
  const pidTok = toks.find((t) => /^PQ-[A-Z0-9]{4}-[A-Z]{3}-PID-[A-Z]{3}-\d{5}-\d{2}$/.test(t.s) && t.y > h * 0.8);
  const label = toks.find((t) => /TEST PRESS/i.test(t.s));
  const medium = toks.find((t) => /^(WATER|AIR|N2|NITROGEN|DIESEL|SERVICE)$/.test(t.s) && t.y > h * 0.8);
  const testPressure =
    (label && toks.find((t) => Math.abs(t.y - label.y) < 2 && t.x > label.x + 20 && /^\d+(\.\d+)?$/.test(t.s))?.s) ||
    (medium && toks.find((t) => Math.abs(t.x - medium.x) < 1 && t.y - medium.y > 3 && t.y - medium.y < 9 && /^\d+(\.\d+)?$/.test(t.s))?.s) ||
    '';

  const right = Math.min(bomLeft, w * 0.745);
  const draw = toks.filter(
    (t) =>
      t.x < right - 2 &&
      t.y > 40 &&
      !(t.y < 56 && ISO_RE.test(t.s)) &&
      t.y < h - 166 &&
      !jz.some((z) => inside(t, z)) &&
      !cz.some((z) => inside(t, z)) &&
      !/^(RECEIVED|By DOC\.CONTROL|CUT PIPE LENGTH|IFC|GENERAL NOTES)/.test(t.s)
  );

  const black = segs.filter((s) => s.c === '#000000' && (s.x0 < right || s.x1 < right));
  const long = black.filter((s) => dist(s.x0, s.y0, s.x1, s.y1) > 3.3);
  /** tỉ lệ khổ giấy so với A3 */
  const k = h / 842;
  const pipes = pipeRuns(black, k);
  const spots: IsoSpot[] = [];
  const ids = new Map<string, number>();
  const push = (sp: IsoSpot): IsoSpot => {
    const n = (ids.get(sp.id) ?? 0) + 1;
    ids.set(sp.id, n);
    const made = n > 1 ? { ...sp, id: `${sp.id}#${n}` } : sp;
    spots.push(made);
    return made;
  };
  /** callout đang chờ ghép với đường dẫn của nó; fallback: cách dò cũ khi bản vẽ không theo quy luật vẽ của E3D */
  const anchors: (Anchor & { fallback: () => [number, number] | undefined })[] = [];
  const point = (spot: IsoSpot, from: Pick<Anchor, 'toks' | 'round' | 'label'> & { box?: Box }, search: Box, reach: number) =>
    anchors.push({
      ...from,
      box: from.box ?? spot.box,
      set: (tip) => (spot.at = tip),
      fallback: () => (spot.at = leaderEnd(search, long, reach)),
    });

  /* Spool label + chuỗi cấu tạo ẩn */
  const spools: SpoolLabel[] = [];
  const usedToks = new Set<Tok>();
  for (const t of draw) {
    if (!LINE_RE.test(t.s) || !/-\d{2}[A-Z]?$/.test(t.s) || t.h < 4.4 || Math.abs(t.a) > 3) continue;
    const seq = draw.find((u) => u.w < 0.5 && u.y - t.y > 0 && u.y - t.y < 4 && u.x > t.x && u.x < t.x + t.w && /[;<\dFGB]/.test(u.s));
    usedToks.add(t);
    if (seq) usedToks.add(seq);
    const spool = t.s.replace(/\s+/g, '');
    spools.push({ spool, seq: seq?.s ?? '', box: tokBox(t) });
  }
  for (const t of draw) if (t.w < 0.5) usedToks.add(t);

  const rest = draw.filter((t) => !usedToks.has(t));
  const isFlj = (t: Tok) => /^FL[JG]-\d+[A-Z]?(-\d+)?$/.test(t.s);
  const small = rest.filter((t) => t.h < 4.4 && !isFlj(t));
  const mid = rest.filter((t) => t.h >= 4.4 && t.h < 7);
  const big = rest.filter((t) => t.h >= 7);

  /* FLJ label: số mối bích */
  const flj = rest.filter(isFlj);
  const fljUsed = new Set<Tok>();

  const maxPt = Math.max(0, ...bom.map((r) => r.pt));

  /* 1) Mối bích: ô F.. G.. B.. — luôn là một dòng riêng, tách ra trước khi gom khối */
  const isFgb = (t: Tok) => /[FGB]\d/.test(t.s) && FGB_RE.test(t.s.replace(/\s+/g, ' '));
  const fgb: { b: Block; f?: Tok }[] = small
    .filter((t) => isFgb(t) && Math.abs(t.a) < 3)
    .map((t) => ({ b: { toks: [t], lines: [t.s], box: tokBox(t) } }));
  const blocks = blocksOf(small.filter((t) => !isFgb(t)));

  for (const [f, g] of pairLabels(flj, fgb.map((g) => g.b.toks[0]), k)) {
    fgb[g].f = flj[f];
    fljUsed.add(flj[f]);
  }
  for (const { b, f } of fgb) {
    const s = b.lines.join(' ').replace(/\s+/g, ' ').trim();
    const refs = [...s.matchAll(/[FGB](\d+)/g)].map((m) => Number(m[1]));
    const box = f ? unionBox([b.box, tokBox(f)]) : b.box;
    const spot = push({
      id: f ? f.s : `FG-${s.replace(/\s+/g, '')}`,
      kind: 'FLANGE',
      title: f ? `${f.s} · ${s}` : s,
      tag: f?.s,
      lines: [s],
      refs,
      box,
    });
    point(spot, { toks: b.toks, box: b.box }, [b.box[0] - 1.2, b.box[1] - 0.8, b.box[2] + 1.6, b.box[3] + 0.8], 1.2);
  }
  for (const f of flj) {
    if (!fljUsed.has(f))
      point(push({ id: f.s, kind: 'FLANGE', title: f.s, tag: f.s, lines: [], refs: [], box: tokBox(f) }), { toks: [f] }, tokBox(f), 1.2);
  }

  /* 2) Mối dán / mối hàn: số trong bong bóng tròn */
  const jointByNo = new Map(joints.map((j) => [j.no, j]));
  for (const t of mid) {
    const m = t.s.match(/^(\d{1,3}[A-Z]?)(?:\s+(FJ|FFJ|FW|FFW))?$/);
    if (!m || !jointByNo.has(m[1])) continue;
    const j = jointByNo.get(m[1])!;
    const [cx, cy] = centre(tokBox(t));
    const r = 7.2;
    const spot = push({
      id: `J${j.no}`,
      kind: 'JOINT',
      title: `Joint ${j.no} · ${j.type}`,
      tag: j.no,
      jointType: j.type,
      spool: j.spool,
      lines: [j.desc],
      refs: [],
      box: [cx - r, cy - r, cx + r, cy + r],
    });
    point(spot, { toks: [t], round: true }, [cx - 5, cy - 5, cx + 5, cy + 5], 3.4);
  }

  /* 3) Các khối callout còn lại */
  for (const b of blocks) {
    const L = b.lines;
    const all = L.join(' ');
    const first = L[0];
    const call = (sp: Omit<IsoSpot, 'box'>) => point(push({ ...sp, box: b.box }), { toks: b.toks }, [b.box[0] - 1.6, b.box[1] - 1, b.box[2] + 1.6, b.box[3] + 1], 1.6);

    if (/^CON[TN]\. (ON|TO)$/.test(first)) {
      const target = L.slice(1).filter((s) => !/^(E|N|EL)\s*\+?-?\d/.test(s));
      call({
        id: `CT-${target[0] ?? all}`.replace(/\s+/g, ''),
        kind: 'CONTINUATION',
        title: `Continuation ${target[0] ?? ''}`.trim(),
        lines: L,
        refs: [],
      });
      continue;
    }

    const supTag = all.match(SUPPORT_TAG_RE)?.[0];
    const sRefs = L.flatMap((s) => (/^S\d+(\s+S\d+)*$/.test(s) ? [...s.matchAll(/S(\d+)/g)].map((m) => Number(m[1])) : []));
    if (supTag || (sRefs.length && sRefs.every((n) => bom.some((r) => r.pt === n && r.cat === 'SUPPORTS')))) {
      call({
        id: supTag ?? `S${sRefs.join('-')}`,
        kind: 'SUPPORT',
        title: supTag ?? `Support S${sRefs.join(', S')}`,
        tag: supTag,
        lines: L,
        refs: sRefs,
      });
      continue;
    }

    if (/(DECK|PLATFORM) PENETRATION/.test(all) || /^P-[A-Z]{2}-[A-Z]-\d{3}$/.test(first)) {
      const code = all.match(/P-[A-Z]{2}-[A-Z]-\d{3}/)?.[0];
      call({
        id: `PN-${code ?? 'x'}`,
        kind: 'PENETRATION',
        title: `Penetration ${code ?? ''}`.trim(),
        tag: code,
        lines: L,
        refs: [],
      });
      continue;
    }

    const vt = all.match(VALVE_TAG_RE)?.[0];
    const it = all.match(INST_TAG_RE)?.[0];
    const numFirst = /^\d{1,2}$/.test(first) && Number(first) <= maxPt ? Number(first) : 0;
    const framed = numFirst ? (segs.length ? hasFrame(b.toks[0], black) : L.length > 1) : false;

    if (vt || it) {
      const tag = (vt ?? it) as string;
      const refs = framed || (numFirst && L.length > 1) ? [numFirst] : bomForTag(tag, bom).map((r) => r.pt);
      call({
        id: tag,
        kind: vt ? 'VALVE' : 'ITEM',
        title: tag,
        tag,
        lines: L.filter((_, i) => !(i === 0 && numFirst)),
        refs,
      });
      continue;
    }

    if (numFirst && framed) {
      const row = bom.find((r) => r.pt === numFirst);
      const isValve = row?.cat === 'VALVES' || L.some((s) => /SPINDLE ORI|H-WHEEL ORI/.test(s));
      call({
        id: `P${numFirst}`,
        kind: isValve ? 'VALVE' : row?.cat === 'SUPPORTS' ? 'SUPPORT' : 'ITEM',
        title: `Item ${numFirst}`,
        lines: L.slice(1),
        refs: [numFirst],
      });
      continue;
    }

    if (/^(SPINDLE|LEVER)/.test(first)) {
      call({ id: `V-${Math.round(b.box[0])}`, kind: 'VALVE', title: 'Hướng handwheel', lines: L, refs: [] });
      continue;
    }

    if (L.some((s) => /(CLAMP SHOE|GUIDE |SECONDARY SUPPORT|WING PLATE|INSTALLED IN|OPEN DRAIN|FLAT SIDE|OFFSET|SITE CONDITION)/.test(s))) {
      call({ id: `NT-${all.slice(0, 24).replace(/\s+/g, '_')}`, kind: 'NOTE', title: L[0], lines: L, refs: [] });
    }
  }

  /* 4) Đoạn ống <n> và độ dốc (chữ xoay theo ống) */
  const cutByPiece = new Map(cuts.map((c) => [c.piece, c]));
  for (const t of small) {
    const m = t.s.match(/(<[\d.]+>)\s*(\d+)?/);
    if (m && !/\*/.test(t.s)) {
      const c = cutByPiece.get(m[1]);
      let pt = m[2] ? Number(m[2]) : 0;
      if (!pt) {
        const n = small.find((u) => u !== t && /^\d{1,2}$/.test(u.s) && dist(u.x, u.y, t.x, t.y) < 14 && Math.abs(u.a - t.a) < 4);
        pt = n ? Number(n.s) : 0;
      }
      const row = bom.find((r) => r.pt === pt && r.cat === 'PIPE') ?? bom.find((r) => r.cat === 'PIPE' && c && r.code === c.code);
      const spot = push({
        id: `C${m[1].replace(/[<>]/g, '')}`,
        kind: 'PIPE',
        title: `Pipe ${m[1]}`,
        piece: m[1],
        spool: c?.spool,
        lines: [],
        refs: row ? [row.pt] : [],
        box: tokBox(t),
      });
      const mid = centre(spot.box);
      const set = (tip: [number, number]) => (spot.at = tip);
      // Nhãn viết ngang thì có đường dẫn tới ống; nhãn viết dọc theo ống thì hạ vuông góc xuống ống
      if (Math.abs(t.a) < 3) anchors.push({ box: spot.box, toks: [t], set, fallback: () => set(onPipe(mid, pipes, 40 * k) ?? mid) });
      else set(onPipe(mid, pipes, 30 * k, t.a) ?? mid);
    } else if (/FALL\s*\d+:\d+/i.test(t.s)) {
      const spot = push({ id: `FALL-${t.s.replace(/\D+/g, '-')}`, kind: 'SLOPE', title: t.s, lines: [t.s], refs: [], box: tokBox(t) });
      const mid = centre(spot.box);
      const set = (tip: [number, number]) => (spot.at = tip);
      if (Math.abs(t.a) < 3) anchors.push({ box: spot.box, toks: [t], set, fallback: () => set(onPipe(mid, pipes, 40 * k) ?? mid) });
      else set(onPipe(mid, pipes, 30 * k, t.a) ?? mid);
    }
  }

  /* 5) Khung đỏ: Remove during Hydrotest / No Hydrotest / RLMU / tam giác revision */
  const red = segs.filter((s) => isRed(s.c) && s.lw > 0.5 && (s.x0 < right || s.x1 < right));
  const arrows = redArrows(red);
  const notes = [...big, ...mid].filter((t) => /^(Remove during|No Hydrotest)/i.test(t.s));
  const ownerOf = (a: { from: [number, number] }) =>
    notes
      .map((t) => ({ t, d: distToBox(a.from[0], a.from[1], tokBox(t)) }))
      .sort((p, q) => p.d - q.d)[0];
  for (const t of [...big, ...mid]) {
    if (/^(Remove during|No Hydrotest)/i.test(t.s)) {
      const noTest = /^No/i.test(t.s);
      const n = [...big, ...mid].find((u) => u !== t && /^Hydrotest/i.test(u.s) && Math.abs(u.x - t.x) < 3 && u.y > t.y && u.y - t.y < 16);
      const box = n ? unionBox([tokBox(t), tokBox(n)]) : tokBox(t);
      const mine = arrows.filter((a) => ownerOf(a)?.t === t && ownerOf(a).d < 60);
      const base = {
        id: noTest ? 'NH' : 'RM',
        kind: (noTest ? 'NOTEST' : 'REMOVE') as SpotKind,
        title: noTest ? 'Không thử áp' : 'Tháo khi thử áp',
        lines: [noTest ? t.s : 'Remove during Hydrotest'],
        refs: [] as number[],
        box,
      };
      if (!mine.length) push(base);
      for (const a of mine) push({ ...base, at: a.tip });
    } else if (/^RLMU/i.test(t.s)) {
      push({ id: 'RL', kind: 'REVISION', title: 'RLMU (Red Line Mark-Up)', lines: [t.s], refs: [], box: tokBox(t) });
    }
  }
  for (const t of toks) {
    if (/^S\d{2}[A-Z]?$/.test(t.s) && t.h > 4.4 && t.h < 7 && t.y > 40 && t.y < h - 166 && Number(t.s.slice(1, 3)) >= 1) {
      push({ id: `RV-${t.s}`, kind: 'REVISION', title: `Vùng sửa đổi Rev ${t.s}`, lines: [t.s], refs: [], box: tokBox(t) });
    }
  }

  /* 6) Cờ đỏ cắm trên tuyến: đa giác kín 4 cạnh, cạnh đầu là cán cờ 8–26 pt, đỉnh đầu là chân cờ; khung chữ thì hai cạnh đối bằng nhau */
  const poles: { len: number; spot: IsoSpot }[] = [];
  for (let i = 0; i + 3 < red.length; i++) {
    const q = red.slice(i, i + 4);
    const joined = q.every((s, n) => dist(s.x1, s.y1, q[(n + 1) % 4].x0, q[(n + 1) % 4].y0) < 0.4 * k);
    if (!joined) continue;
    const L = q.map((s) => dist(s.x0, s.y0, s.x1, s.y1) / k);
    if (L[0] < 7 || L[0] > 26 || L[1] > 12 || L[2] > 12 || L[2] > L[0] * 0.8 || L[3] > L[0]) continue;
    const xs = q.map((s) => s.x0);
    const ys = q.map((s) => s.y0);
    poles.push({
      len: L[0],
      spot: { id: 'LM', kind: 'LIMIT', title: 'Cờ đỏ: gói test kết thúc', lines: [], refs: [], box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], at: [q[0].x0, q[0].y0] },
    });
    i += 3;
  }
  // Cờ cán ngắn (bản app trước chưa nhận ra) xếp sau, để mã LM, LM#2… của các cờ cũ không đổi
  for (const small of [false, true]) for (const f of poles) if (f.len < 11 === small) push(f.spot);

  const spoolSpots = spools.map((s): IsoSpot => ({ id: `SP-${s.spool}`, kind: 'SPOOL', title: s.spool, spool: s.spool, lines: s.seq ? [s.seq] : [], refs: [], box: s.box }));
  for (const s of spoolSpots) point(s, { toks: [], label: true }, [s.box[0] - 3, s.box[1] - 3, s.box[2] + 3, s.box[3] + 3], 3);
  for (const a of bindLeaders(leadersOf(black, k), anchors, k)) (a as (typeof anchors)[number]).fallback();

  /* Gộp callout "23 / SPINDLE ORI" với callout "CPPT-VB-80044 / CSC" cùng chỉ vào một van */
  mergeValves(spots);
  linkSpots(spots, bom);
  for (const s of spoolSpots) push(s);

  const scope = packScope(segs, pipes, spots.flatMap((s) => (s.kind === 'LIMIT' && s.at ? [s.at] : [])), k);
  const flags = spots.filter((s) => s.kind === 'LIMIT' && s.at);
  for (const s of spots) {
    if (!s.at || s.kind === 'LIMIT') continue;
    if (isOutside(s.at, scope, k)) s.out = true;
    if ((s.kind !== 'VALVE' && s.kind !== 'ITEM') || offTape(s.at, scope) <= 4 * k) continue;
    const near = flags.filter((f) => isBeyond(f.at!, s.at!, scope, k));
    for (const f of near) f.mate ??= s.id;
    if (near.length && !s.out) s.gate = near.length > 1 ? 2 : 1;
  }
  const flat = (list: typeof pipes): Box[] | undefined => (list.length ? list.map((r) => [r.a[0], r.a[1], r.b[0], r.b[1]]) : undefined);

  return {
    page,
    w,
    h,
    isoDrawing: isoTok?.s ?? `ISO-Page-${page}`,
    lineNo: lineTok?.s.replace(/\s+/g, '') ?? spools[0]?.spool.replace(/-\d{2}[A-Z]?$/, '') ?? '',
    rev: revTok?.s ?? '',
    sheet: sheetTok?.s ?? '1 OF 1',
    pidNo: pidTok?.s ?? '',
    testPressure,
    bom,
    joints,
    cuts,
    spools,
    spots,
    traced: segs.length > 0,
    fields: titleFields(toks, medium, h),
    ...(segs.length ? { v: ISO_TRACE_V, outside: flat(scope.out), unclear: flat(scope.bare) } : {}),
  };
}

function isRed(c: string): boolean {
  const r = parseInt(c.slice(1, 3), 16);
  const g = parseInt(c.slice(3, 5), 16);
  const b = parseInt(c.slice(5, 7), 16);
  return r > 180 && g < 90 && b < 90;
}

/** Mũi tên đỏ (Bluebeam): đầu mũi có 2 nét dài 9 lần bề dày nét chụm lại; lần ngược theo nét gấp khúc về khung chữ */
function redArrows(red: Seg[]): { tip: [number, number]; from: [number, number] }[] {
  const out: { tip: [number, number]; from: [number, number] }[] = [];
  const barb = red.filter((s) => Math.abs(dist(s.x0, s.y0, s.x1, s.y1) - 9 * s.lw) < 0.5);
  for (let i = 0; i + 1 < barb.length; i++) {
    const a = barb[i];
    const b = barb[i + 1];
    if (dist(a.x1, a.y1, b.x0, b.y0) > 0.4) continue;
    const tip: [number, number] = [a.x1, a.y1];
    let cur = tip;
    const used = new Set<Seg>([a, b]);
    for (let k = 0; k < 5; k++) {
      const nx = red.find((s) => !used.has(s) && (dist(s.x0, s.y0, cur[0], cur[1]) < 0.6 || dist(s.x1, s.y1, cur[0], cur[1]) < 0.6));
      if (!nx) break;
      used.add(nx);
      cur = dist(nx.x0, nx.y0, cur[0], cur[1]) < 0.6 ? [nx.x1, nx.y1] : [nx.x0, nx.y0];
    }
    out.push({ tip, from: cur });
  }
  return out;
}

/** Nối các vị trí liên quan: mặt bích đối diện của van kẹp, thiết bị nằm dưới khung "Remove" */
function linkSpots(spots: IsoSpot[], bom: BomRow[]): void {
  const row = (n: number) => bom.find((r) => r.pt === n);
  const near = (s: IsoSpot, list: IsoSpot[], max: number) => {
    const [x, y] = s.at ?? centre(s.box);
    return list
      .filter((o) => o !== s)
      .map((o) => ({ o, d: dist(x, y, ...(o.at ?? centre(o.box))) }))
      .filter((q) => q.d < max)
      .sort((a, b) => a.d - b.d)[0]?.o;
  };
  const fl = spots.filter((s) => s.kind === 'FLANGE');
  const hasBolt = (s: IsoSpot) => s.refs.some((n) => row(n)?.cat === 'BOLTS');
  for (const s of fl) {
    if (hasBolt(s) || !s.refs.length) continue;
    const ns = row(s.refs[0])?.ns;
    const mate = near(s, fl.filter((o) => hasBolt(o) && o.refs.some((n) => row(n)?.ns === ns && row(n)?.cat !== 'BOLTS')), 46);
    if (mate) s.mate = mate.id;
  }
  const items = spots.filter((s) => s.kind === 'ITEM' || s.kind === 'VALVE');
  const removable = (s: IsoSpot) =>
    /SPYS|SPBS|SPTS|\bRO-|\bFO-|SPRN/.test(s.id) || s.refs.some((n) => /STRAINER|ORIFICE|NOZZLE|SPRINKLER HEAD|RELIEF|SAFETY/.test(row(n)?.desc.toUpperCase() ?? ''));
  for (const s of spots) {
    if (s.kind !== 'REMOVE') continue;
    const target = near(s, items.filter(removable), 60) ?? near(s, items, 40);
    if (target) {
      s.mate = target.id;
      s.refs = target.refs;
      const name = target.tag ?? row(target.refs[0])?.desc.split(/[;,]/)[0] ?? target.title;
      s.title = `Tháo khi thử áp: ${name}`;
    }
  }
}

function mergeValves(spots: IsoSpot[]): void {
  const untagged = spots.filter((s) => s.kind === 'VALVE' && !s.tag);
  for (const u of untagged) {
    const [ux, uy] = u.at ?? centre(u.box);
    const cand = spots
      .filter((s) => s !== u && s.kind === 'VALVE' && s.tag && (!u.refs.length || s.refs.includes(u.refs[0]) || !s.refs.length))
      .map((s) => ({ s, d: dist(ux, uy, ...(s.at ?? centre(s.box))) }))
      .sort((a, b) => a.d - b.d)[0];
    if (!cand || cand.d > (u.at && cand.s.at ? 26 : 90)) continue;
    cand.s.lines = [...cand.s.lines, ...u.lines];
    if (u.refs.length) cand.s.refs = u.refs;
    cand.s.at = cand.s.at ?? u.at;
    spots.splice(spots.indexOf(u), 1);
  }
}

export function lockStateOf(s: IsoSpot): string {
  for (const l of s.lines) {
    const m = l.trim().match(LOCK_RE);
    if (m) return m[1];
  }
  return '';
}
