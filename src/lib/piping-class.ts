/**
 * Piping class theo PQ-CPC0-PIP-SPC-MPC-00002-00 (Piping Material Specification).
 * Bóc bảng van / mặt bích / gasket / bulong của từng class từ chính file PDF người dùng nạp,
 * rồi so vật tư trong BOM ISO: có đúng loại class cho phép hay không.
 */
import type { Tok } from '@/lib/iso-parser';
import { StdComments, StdPage, StdSection, Verified, latestRev } from '@/lib/support-standard';

export type ClassSection = 'PIPE' | 'FITTINGS' | 'VALVES' | 'FLANGES' | 'GASKETS' | 'BOLTING';

export interface ClassRow {
  sec: ClassSection;
  item: string;
  notes: string;
  nps: string;
  min: number;
  max: number;
  rating: string;
  ends: string;
  desc: string;
  code: string;
  page: number;
}

export interface PipingClass {
  code: string;
  service: string;
  material: string;
  rating: string;
  tempLimit: string;
  hydrotest: string;
  /** áp suất làm việc cao nhất (barg) */
  maxBarg: number;
  pages: number[];
  rows: ClassRow[];
  corrosion?: string;
  trim?: string;
  design?: string;
  stress?: string;
  /** [nhiệt độ °C, áp suất barg] theo từng cột của bảng P–T */
  pt?: [string[], string[]];
  /** dải cỡ ống của class, nguyên văn */
  range?: string;
  hold?: boolean;
}

export interface PipingSpec {
  id: 'PMS';
  docNo: string;
  rev: string;
  fileName: string;
  pages: number;
  loadedAt: string;
  classes: Record<string, PipingClass>;
  builtin?: boolean;
  v?: number;
  /** Appendix 5: số ghi chú → nội dung */
  notes?: Record<string, string>;
  sections?: StdSection[];
  comments?: StdComments;
}

/** File gốc dùng bảng mã Windows-1252: dấu ngoặc và gạch nối nằm ở vùng ký tự điều khiển */
const clean = (s: string) =>
  s
    .replace(/[\x93\x94“”″]/g, '"')
    .replace(/[\x91\x92‘’]/g, "'")
    .replace(/[^\x20-\x7e]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

export function sizeNumber(s: string): number {
  const t = s.replace(/["”]/g, '').trim();
  const m = t.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  if (m) return Number(m[1] ?? 0) + Number(m[2]) / Number(m[3]);
  return Number(t) || 0;
}

const ONE = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)`;

function sizeRange(cell: string): [number, number] | null {
  const s = clean(cell).replace(/"/g, '');
  const m = s.match(new RegExp(`^(${ONE})(?:\\s*-+\\s*(${ONE}))?`));
  if (!m) return null;
  const a = sizeNumber(m[1]);
  const b = m[2] ? sizeNumber(m[2]) : a;
  return a ? [a, Math.max(a, b)] : null;
}

const SECTIONS: Record<string, ClassSection> = { PIPE: 'PIPE', FITTINGS: 'FITTINGS', VALVES: 'VALVES', FLANGES: 'FLANGES', GASKETS: 'GASKETS', BOLTING: 'BOLTING' };

/** Khung tên bản N01 gõ nhầm CPCO (chữ O) thay cho CPC0 */
export function isPipingSpec(first: StdPage[]): boolean {
  return first.some((p) => p.toks.some((t) => /PQ-CP[A-Z][0O]-PIP-SPC-MPC-00002/.test(t.s)));
}

export function buildPipingSpec(pages: StdPage[], fileName: string): PipingSpec {
  const classes: PipingSpec['classes'] = {};
  let sec: ClassSection | null = null;
  let current = '';
  for (const p of pages) {
    const label = p.toks.find((t) => /^PIPING CLASS:?$/.test(t.s));
    const line = (l: Tok | undefined) => (l ? p.toks.filter((t) => Math.abs(t.y - l.y) < 2.5 && t.x > l.x + l.w).sort((a, b) => a.x - b.x) : []);
    const code = line(label)[0]?.s.split(/[\s(]/)[0] ?? '';
    if (!label || !/^[A-Z][A-Z0-9]{1,5}$/.test(code)) continue;
    if (code !== current) {
      sec = null;
      current = code;
    }
    const field = (re: RegExp) => p.toks.find((t) => re.test(t.s));
    const value = (re: RegExp, xMax = Infinity) => clean(line(field(re)).filter((t) => t.x < xMax && !/^N\d\d$/.test(t.s)).map((t) => t.s).join(' '));
    const c = (classes[code] ??= {
      code,
      service: value(/^SERVICE:$/, field(/^MATERIAL:$/)?.x),
      material: value(/^MATERIAL:$/),
      rating: value(/^RATING CLASS:$/, field(/^DESIGN CODE:$/)?.x),
      tempLimit: '',
      hydrotest: (() => {
        const t = p.toks.find((q) => /^HYDROTEST/.test(q.s));
        return t ? clean([t, ...line(t)].map((q) => q.s).join(' ')).replace(/^HYDROTEST\s*@\s*AMBIENT\s*=?\s*/, '') : '';
      })(),
      maxBarg: Math.max(0, ...line(field(/^BARG$/)).map((t) => Number(t.s) || 0)),
      pages: [],
      rows: [],
    });
    c.pages.push(p.page);
    const limits = line(field(/^TEMP C$/)).map((t) => clean(t.s)).filter((s) => /^-?\d/.test(s));
    if (limits.length && !c.tempLimit) c.tempLimit = `${limits[0].replace(/\s*to\s*/, '…')}${limits.length > 1 ? `…${limits[limits.length - 1]}` : ''} °C`;

    const h = (s: string) => p.toks.find((t) => t.s === s && t.y > label.y + 60 && t.y < label.y + 140);
    const [notes, nps, sch, ends, codeCol] = [h('NOTES'), h('NPS'), h('SCH/RAT'), h('ENDS'), h('ITEM CODE')];
    if (!notes || !nps || !sch || !ends || !codeCol) continue;
    const body = p.toks.filter((t) => t.y > nps.y + 4 && t.y < p.h * 0.94 && !/^(CONFIDENTIAL|PQPOC\. The|The Receiving|Page \d)/.test(t.s) && t.s.trim()).sort((a, b) => a.y - b.y || a.x - b.x);
    const col = (t: Tok): 'item' | 'notes' | 'nps' | 'sch' | 'ends' | 'desc' | 'code' | 'rev' =>
      t.x >= codeCol.x - 9
        ? /^N\d\d$/.test(t.s) || t.x > codeCol.x + 40
          ? 'rev'
          : 'code'
        : t.x >= ends.x + 24
          ? 'desc'
          : t.x >= ends.x - 10
            ? 'ends'
            : t.x >= sch.x - 6
              ? 'sch'
              : t.x >= nps.x - 13
                ? 'nps'
                : t.x >= notes.x - 6
                  ? 'notes'
                  : 'item';
    // Gom theo dòng
    const lines: { y: number; toks: Tok[] }[] = [];
    for (const t of body) {
      const l = lines.find((q) => Math.abs(q.y - t.y) < 2);
      if (l) l.toks.push(t);
      else lines.push({ y: t.y, toks: [t] });
    }
    let last: ClassRow | null = null;
    let lastY = 0;
    let item = '';
    for (const l of lines) {
      const s = l.toks.find((t) => t.x < notes.x - 40 && SECTIONS[t.s]);
      if (s) {
        sec = SECTIONS[s.s];
        last = null;
        item = '';
        if (l.toks.length === 1) continue;
      }
      if (!sec) continue;
      const get = (k: ReturnType<typeof col>) => clean(l.toks.filter((t) => t !== s && col(t) === k).sort((a, b) => a.x - b.x).map((t) => t.s).join(' '));
      const range = sizeRange(get('nps'));
      const desc = get('desc');
      const name = get('item').replace(/Sock et/, 'Socket').replace(/Gask et/, 'Gasket').replace(/(\D)\d{1,2}$/, '$1').trim();
      if (name) item = name;
      if (range && (desc || get('sch'))) {
        last = { sec, item, notes: get('notes'), nps: get('nps').replace(/"/g, ''), min: range[0], max: range[1], rating: get('sch').replace(/^Class\s*/i, ''), ends: get('ends'), desc, code: get('code'), page: p.page };
        c.rows.push(last);
        lastY = l.y;
      } else if (last && desc && l.y - lastY < 13) {
        last.desc = `${last.desc} ${desc}`.replace(/\s+/g, ' ');
        lastY = l.y;
      }
    }
  }
  // Vài class đặt mã van dính vào cột mô tả
  for (const c of Object.values(classes))
    for (const r of c.rows) {
      if (r.sec !== 'VALVES' || r.code) continue;
      const m = r.desc.match(/^(.*\S)\s+(V[A-Z]{1,2}-\d+[A-Z0-9-]*)(\s+[A-Z ]+)?$/);
      if (m) [r.desc, r.code] = [`${m[1]}${m[3] ?? ''}`, m[2]];
    }
  const rev = latestRev(pages.slice(0, 1));
  return { id: 'PMS', docNo: 'PQ-CPC0-PIP-SPC-MPC-00002-00', rev, fileName, pages: pages.length, loadedAt: new Date().toISOString(), classes };
}

/* ------------------------------------------------------------------ */
/* So vật tư trong BOM ISO với class                                    */
/* ------------------------------------------------------------------ */

export interface BomLike {
  cat: string;
  desc: string;
  ns: string;
  code: string;
}

export interface SpecVerdict extends Verified {
  /** trang trong Piping Material Specification */
  page?: number;
}

/** "PPMZD-FW-10"-FW-80084-A10.001" → A10; "PPWDD-L-8"-L-34079-CS1-PP.001-02A" → CS1 */
export function classOfLine(line: string): string {
  return line.match(/"-[A-Z]{1,4}-\d+-([A-Z][A-Z0-9]*)/)?.[1] ?? '';
}

/** Class của một dòng BOM: ưu tiên tiền tố trong item code (A10/GSKA,4) */
export function classOfRow(row: { code: string }, line: string): string {
  return row.code.match(/^([A-Z][A-Z0-9]{1,5})\//)?.[1] ?? classOfLine(line);
}

export const VALVE_CODE_RE = /\b(VBI|VNI|VGL|VB|VW|VG|VC|VN|VD)-(\d{1,3})((?:N|-(?:ED|FB|HP|HT|M|MO|LT|WO|N))*)(?![\d])/;

/** Loại van theo Valve Material Specification 00001-00 mục 5.0 */
export const VALVE_TYPE: Record<string, { vi: string; en: RegExp }> = {
  VG: { vi: 'Van cổng (gate)', en: /GATE/ },
  VB: { vi: 'Van bi (ball)', en: /BALL|ORBIT/ },
  VGL: { vi: 'Van cầu (globe)', en: /GLOBE/ },
  VC: { vi: 'Van một chiều (check)', en: /CHECK/ },
  VN: { vi: 'Van kim (needle)', en: /NEEDLE/ },
  VW: { vi: 'Van bướm (butterfly)', en: /BUTTERFLY/ },
  VNI: { vi: 'Van kim DBB (needle, double block and bleed)', en: /NEEDLE|DBB/ },
  VBI: { vi: 'Van bi DBB (double block and bleed)', en: /DBB/ },
  VD: { vi: 'Van màng (diaphragm)', en: /DIAPHRAGM/ },
};

const SUFFIX: Record<string, string> = {
  ED: 'gioăng chống nổ giải nén (ED)',
  FB: 'full bore',
  HP: 'thử khí áp cao',
  HT: 'gioăng nhiệt độ cao',
  N: 'vật liệu NACE',
  M: 'seat kim loại',
  MO: 'dẫn động motor',
  LT: 'gioăng nhiệt độ thấp',
  WO: 'weld overlay',
};

export function explainValveCode(code: string): string {
  const m = code.match(VALVE_CODE_RE);
  if (!m) return '';
  const tail = m[3].replace(/^N/, '-N').split('-').filter(Boolean).map((x) => SUFFIX[x] ?? x);
  return [VALVE_TYPE[m[1]]?.vi ?? m[1], ...tail].join(', ');
}

/** Tag van trên bản vẽ (CPPT-VB-80044, CPPT-VBI-34002) → loại van */
export function valveTypeOfTag(tag: string): string {
  return tag.match(/\b(VBI|VNI|VGL|VB|VW|VG|VC|VN|VD)-?\d/)?.[1] ?? '';
}

const fits = (r: ClassRow, size: number) => size >= r.min - 0.01 && size <= r.max + 0.01;
const range = (r: ClassRow) => (r.min === r.max ? `${r.nps}"` : `${r.nps}"`);
const sizeOf = (ns: string) => sizeNumber(ns.split(/\s*x\s*/i)[0]);
const ratingOf = (d: string) => d.match(/\b(150|300|600|900|1500|2500)\s*#/)?.[1] ?? '';

export function checkValve(row: BomLike, spec: PipingSpec | null, cls: string, pidCode?: string): SpecVerdict[] {
  const out: SpecVerdict[] = [];
  const d = `${row.desc} ${row.code}`.toUpperCase();
  const code = d.match(VALVE_CODE_RE)?.[0] ?? '';
  if (code && pidCode)
    out.push(code === pidCode ? { level: 'OK', text: `P&ID cũng ghi loại ${pidCode}` } : { level: 'NG', text: `ISO ghi loại ${code}, P&ID ghi ${pidCode}`, detail: 'Hai tài liệu khác nhau. Chốt loại đúng trước khi nghiệm thu.' });
  const c = spec?.classes[cls];
  if (!spec) return out;
  if (!c) return [...out, { level: 'WARN', text: `Không thấy class ${cls || '?'} trong Piping Material Specification` }];
  const valves = c.rows.filter((r) => r.sec === 'VALVES');
  if (!code) return [...out, { level: 'INFO', text: 'BOM không ghi mã loại van (VB-…, VW-…), chưa so được với class' }];
  const same = valves.filter((r) => r.code === code);
  const size = sizeOf(row.ns);
  if (!same.length) {
    // Ví dụ A10 thiếu VC-158 16": COMPANY đã ghi ý kiến trên bản Code 2, chưa phải lỗi của ISO
    const said = c.pages.flatMap((p) => (spec.comments?.[p] ?? []).map((t) => ({ p, t }))).find((x) => x.t.includes(code));
    if (said) return [...out, { level: 'WARN', text: `${code} chưa có trong class ${cls} của Rev ${spec.rev}, COMPANY đã ghi ý kiến`, detail: said.t, page: said.p }];
    const alike = valves.filter((r) => r.code.startsWith(`${code.split('-')[0]}-`) && fits(r, size)).map((r) => r.code);
    out.push({ level: 'NG', text: `${code} không có trong class ${cls}`, detail: alike.length ? `Class ${cls} cho phép: ${[...new Set(alike)].join(', ')}.` : `Class ${cls} không có loại này ở cỡ ${row.ns}".`, page: valves[0]?.page });
    return out;
  }
  const hit = same.find((r) => fits(r, size));
  if (size && !hit) out.push({ level: 'NG', text: `${code} trong class ${cls} chỉ dùng cho ${same.map(range).join(', ')}, van này ${row.ns}"`, page: same[0].page });
  else out.push({ level: 'OK', text: `${code} đúng class ${cls}, dùng cho ${range(hit ?? same[0])}`, detail: (hit ?? same[0]).desc, page: same[0].page });
  const ref = hit ?? same[0];
  const rating = ratingOf(d);
  if (rating && ref.rating && rating !== ref.rating) out.push({ level: 'NG', text: `BOM ghi ${rating}#, class yêu cầu ${ref.rating}#`, page: ref.page });
  const body = (s: string) => s.match(/BODY:\s*([A-Z0-9-]+)/)?.[1];
  if (body(d) && body(ref.desc.toUpperCase()) && body(d) !== body(ref.desc.toUpperCase())) out.push({ level: 'NG', text: `BOM ghi thân ${body(d)}, class yêu cầu ${body(ref.desc.toUpperCase())}`, page: ref.page });
  const face = d.match(/;\s*(FF|RF|RTJ)\b/)?.[1];
  if (face && ref.ends && !ref.ends.includes(face)) out.push({ level: 'NG', text: `BOM ghi mặt bích ${face}, class yêu cầu ${ref.ends}`, page: ref.page });
  return out;
}

export type GasketType = 'FULL FACE' | 'FLAT RING' | 'SPW' | 'RTJ' | 'KIT' | '';

export const GASKET_VI: Record<Exclude<GasketType, ''>, string> = {
  'FULL FACE': 'Full Face neoprene',
  'FLAT RING': 'Flat Ring neoprene',
  SPW: 'Spiral Wound (SPW)',
  RTJ: 'Ring Joint (RTJ)',
  KIT: 'Bộ cách điện (insulating kit)',
};

export function gasketType(desc: string): GasketType {
  const d = desc.toUpperCase();
  if (/INSULAT|PIK ?OTEK|ISOLAT/.test(d)) return 'KIT';
  if (/SPW|SPIRAL/.test(d)) return 'SPW';
  if (/RTJ|RING JOINT|OCTAGONAL|RING TYPE|SOFT IRON/.test(d)) return 'RTJ';
  if (/FLAT RING/.test(d)) return 'FLAT RING';
  if (/FULL ?FACE/.test(d)) return 'FULL FACE';
  return '';
}

/** otherFaces: mặt bích của các chi tiết ghép vào cùng mối (FF / RF / RTJ) nếu biết */
export function checkGasket(row: BomLike, spec: PipingSpec | null, cls: string, faces: string[]): SpecVerdict[] {
  const out: SpecVerdict[] = [];
  const type = gasketType(row.desc);
  const mixed = faces.includes('FF') && faces.includes('RF');
  const metal = faces.includes('RF') && !faces.includes('FF');
  const c = spec?.classes[cls];
  const rows = c?.rows.filter((r) => r.sec === 'GASKETS') ?? [];
  if (spec && !c) return [{ level: 'WARN', text: `Không thấy class ${cls || '?'} trong Piping Material Specification` }];
  const size = sizeOf(row.ns);
  if (c && type) {
    const same = rows.filter((r) => gasketType(r.desc) === type);
    const hit = same.find((r) => (!size || fits(r, size)) && (!ratingOf(row.desc) || r.rating === ratingOf(row.desc))) ?? same.find((r) => !size || fits(r, size));
    if (!same.length)
      out.push({
        level: 'NG',
        text: `${GASKET_VI[type]} không có trong class ${cls}`,
        detail: `Class ${cls} dùng: ${[...new Set(rows.map((r) => gasketType(r.desc)).filter(Boolean).map((t) => GASKET_VI[t as Exclude<GasketType, ''>]))].join(' hoặc ')}.`,
        page: rows[0]?.page,
      });
    else if (!hit) out.push({ level: 'NG', text: `Class ${cls} dùng ${GASKET_VI[type]} cho ${same.map(range).join(', ')}, gasket này ${row.ns}"`, page: same[0].page });
    else {
      out.push({ level: 'OK', text: `${GASKET_VI[type]} đúng class ${cls}, dùng cho ${range(hit)}`, detail: hit.desc, page: hit.page });
      const rating = ratingOf(row.desc);
      if (rating && hit.rating && rating !== hit.rating) out.push({ level: 'WARN', text: `BOM ghi ${rating}#, class là ${hit.rating}#`, detail: 'Chỉ chấp nhận rating cao hơn tại chỗ đổi spec (Note 60).', page: hit.page });
      const need = (re: RegExp, name: string) => {
        if (re.test(hit.desc.toUpperCase()) && !re.test(row.desc.toUpperCase())) out.push({ level: 'WARN', text: `Class yêu cầu ${name}, mô tả BOM không ghi`, page: hit.page });
      };
      need(/NEOPRENE/, 'neoprene gia cường nylon');
      need(/GRAPHITE|GPH/, 'chất độn graphite');
      need(/INCONEL/, 'vật liệu Inconel');
      need(/SOFT IRON/, 'vòng soft iron');
    }
  } else if (c) out.push({ level: 'INFO', text: 'Mô tả BOM không nêu rõ loại gasket, chưa so được với class' });

  if (mixed && type === 'FULL FACE') out.push({ level: 'NG', text: 'Mối này ghép RF với FF: phải dùng Flat Ring, không dùng Full Face', detail: 'PMS Note 40.' });
  else if (mixed && type === 'FLAT RING') out.push({ level: 'OK', text: 'Flat Ring đúng cho mối ghép RF với FF (Note 40)' });
  else if (type === 'FLAT RING') out.push({ level: 'INFO', text: 'Flat Ring chỉ dùng khi một bên RF, một bên FF (Note 40)', detail: 'Xem tận nơi mặt bích phía bên kia.' });
  if (type === 'SPW' && faces.includes('FF') && !out.some((v) => v.level === 'NG')) out.push({ level: 'NG', text: 'SPW không dùng cho mặt bích FF của GRE/Cu-Ni: lực siết SPW làm nứt bích' });
  if (metal && (type === 'FULL FACE' || type === 'FLAT RING')) out.push({ level: 'NG', text: 'Hai mặt bích RF kim loại phải dùng SPW', detail: 'PMS §6.5.29.' });
  if (faces.includes('RTJ') && type && type !== 'RTJ' && type !== 'KIT') out.push({ level: 'NG', text: 'Mặt bích RTJ phải dùng gasket RTJ' });
  return out;
}

export function checkBolt(row: BomLike, spec: PipingSpec | null, cls: string, flangeSize: number, gre = true): SpecVerdict[] {
  const c = spec?.classes[cls];
  if (!spec) return [];
  if (!c) return [{ level: 'WARN', text: `Không thấy class ${cls || '?'} trong Piping Material Specification` }];
  const rows = c.rows.filter((r) => r.sec === 'BOLTING');
  if (!rows.length) return [{ level: 'INFO', text: `App không đọc được dòng bolting của class ${cls}, mở trang ${c.pages.join(', ')} để xem`, page: c.pages[c.pages.length - 1] }];
  const ref = rows.find((r) => fits(r, flangeSize)) ?? rows[0];
  const d = row.desc.toUpperCase();
  const e = ref.desc.toUpperCase();
  const stud = (s: string) => s.match(/A(?:193|320)[- ]*(?:GR\.? ?)?(B8M|B7M|B7|B16|L7M|L7)/)?.[1];
  const nut = (s: string) => s.match(/A194[- ]*(?:GR\.? ?)?(8MA?|2HM|2H|7M|7|4)/)?.[1];
  const out: SpecVerdict[] = [];
  const a = stud(d);
  const b = stud(e);
  if (a && b && a !== b) out.push({ level: 'NG', text: `Bulong ${a}, class ${cls} yêu cầu ${b}`, page: ref.page });
  if (nut(d) && nut(e) && nut(d) !== nut(e)) out.push({ level: 'NG', text: `Đai ốc A194-${nut(d)}, class ${cls} yêu cầu A194-${nut(e)}`, page: ref.page });
  if (/WASHER/.test(e) && !/WASHER/.test(d)) out.push({ level: gre ? 'NG' : 'WARN', text: `Class ${cls} yêu cầu long-đền phẳng SS cho mặt bích ${ref.nps}", BOM không ghi`, detail: 'PMS Note 7: bích GRE dưới 12" dùng long-đền kim loại, từ 12" dùng backing ring.', page: ref.page });
  if (!out.length && a) out.push({ level: 'OK', text: `Bulong ${a}, đai ốc ${nut(d) ?? '?'} đúng class ${cls}`, detail: ref.desc, page: ref.page });
  return out;
}

export function checkFlange(row: BomLike, spec: PipingSpec | null, cls: string): SpecVerdict[] {
  const c = spec?.classes[cls];
  if (!spec || !c) return [];
  const d = row.desc.toUpperCase();
  const kind = (s: string) => (/FIBRE|FIBER|EPOXY RESIN|FILAMENT|BONDSTRAND/.test(s) ? 'GRE' : /CUNI|C7060/.test(s) ? 'Cu-Ni 90/10' : /DUPLEX|F51|S31803/.test(s) ? 'Duplex' : /F316|SS316|\bSS\b/.test(s) ? 'SS316/316L' : /LF2|LTCS/.test(s) ? 'LTCS' : /A105|\bCS\b/.test(s) ? 'CS' : '');
  const size = sizeOf(row.ns);
  const rows = c.rows.filter((r) => r.sec === 'FLANGES' && (!size || fits(r, size)));
  if (!rows.length) return [{ level: 'WARN', text: `Class ${cls} không có mặt bích cỡ ${row.ns}"`, page: c.pages[c.pages.length - 1] }];
  const same = rows.filter((r) => kind(r.desc.toUpperCase()) === kind(d));
  if (!kind(d)) return [];
  // Ví dụ A10 không có bích Cu-Ni 1" nhưng class anh em A10CN thì có
  const kin = same.length ? undefined : Object.values(spec.classes).find((k) => k.code !== cls && k.code.startsWith(cls) && k.rows.some((r) => r.sec === 'FLANGES' && fits(r, size) && kind(r.desc.toUpperCase()) === kind(d)));
  if (kin) return [{ level: 'WARN', text: `Bích ${kind(d)} ${row.ns}" nằm ở class ${kin.code}, không phải ${cls}`, detail: 'Hỏi nhà thầu vì sao item code vẫn ghi class của tuyến.', page: kin.pages[kin.pages.length - 1] }];
  if (!same.length) return [{ level: 'NG', text: `Mặt bích ${kind(d)} ${row.ns}" không có trong class ${cls}`, detail: `Class cho phép: ${[...new Set(rows.map((r) => kind(r.desc.toUpperCase())).filter(Boolean))].join(', ')}.`, page: rows[0].page }];
  const rating = ratingOf(d);
  const face = d.match(/;\s*(FF|RF|RTJ)\b/)?.[1];
  const out: SpecVerdict[] = [];
  if (rating && !same.some((r) => r.rating === rating)) out.push({ level: 'WARN', text: `Mặt bích ${rating}#, class ${cls} là ${same[0].rating}#`, detail: 'Rating cao hơn chỉ chấp nhận tại chỗ đổi spec hoặc control valve (Note 2, 60).', page: same[0].page });
  if (face && !same.some((r) => r.ends.includes(face))) out.push({ level: 'NG', text: `Mặt bích ${face}, class ${cls} yêu cầu ${same[0].ends}`, page: same[0].page });
  return out.length ? out : [{ level: 'OK', text: `Mặt bích ${kind(d)} ${same[0].rating}# ${same[0].ends} đúng class ${cls}`, page: same[0].page }];
}
