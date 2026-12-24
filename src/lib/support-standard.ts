/**
 * Loại support theo tài liệu chuẩn PQ-CPC0-PIP-STD-MPC-00003-00 (Pipe Support Standard).
 *  - Giải mã mã hàng trong BOM ISO: "10-FGR-CL150-HD-280-CS", "8-R03-2000M-FP-100-N-CS-D", "16-GU33-2-75-3"…
 *  - Quy tắc lắp của từng họ support, diễn giải từ bản vẽ chuẩn.
 *  - Bóc mục lục và bảng kích thước từ file PDF. Bản N01 đã bóc sẵn ở public/std; bản vẽ gốc thì người dùng tự nạp.
 */
import { CODE_FIELDS, MATERIAL_CODE } from '@/data/support-codes';
import type { Tok } from '@/lib/iso-parser';

export type WeldRule = 'WELD' | 'FREE' | 'BOLT' | 'PIPE' | 'NONE';

export interface SupportCheck {
  id: string;
  text: string;
  expect?: string;
  critical?: boolean;
  /** chỉ hỏi ở một giai đoạn */
  only?: 'P02' | 'P05';
}

export interface SupportFamily {
  name: string;
  /** giữ ống theo cách nào */
  role: string;
  weld: WeldRule;
  weldText: string;
  checks: SupportCheck[];
}

export interface SupportItem {
  /** mã trong tài liệu chuẩn: A01-2420, FGR-CL150-HD, GU-33, CL-47, SH-31… */
  std: string;
  family: string;
  raw: string;
  nps: string;
  /** hệ ống GRE của kẹp */
  series?: '2000M' | '2000M-FP' | '2420';
  h?: number;
  slope?: boolean;
  ori?: string;
  gap?: string;
  /** cỡ ống làm trunnion (ô thứ hai của mã VA-11, 16, 23…) */
  trunnion?: string;
  member?: string;
  mat?: string;
}

const PAD: SupportCheck = { id: 'pad', text: 'Liner pad cao su hoặc PVC dày 3 mm ôm hết phần pipe nằm trong clamp, không chỗ nào kim loại chạm pipe', critical: true };
const SADDLE: SupportCheck = { id: 'saddle', text: 'Blank saddle đã dán lên pipe ở cả hai phía clamp, khe tới clamp 0–3 mm', expect: 'Bonded joint do bonder có chứng chỉ thực hiện', critical: true };
const SHOE_WELD: SupportCheck = { id: 'shoeweld', text: 'Shoe đã HÀN vào thép đỡ, fillet weld 6 mm kín chu vi', critical: true };
const SHOE_FREE: SupportCheck = { id: 'shoefree', text: 'Shoe KHÔNG hàn, nằm phẳng và trượt được trên thép đỡ', critical: true };
const CLAMP_BOLT: SupportCheck = { id: 'bolt', text: 'Đủ bolt clamp hai bên, đã siết, đúng size', expect: 'A193-B7 / A194-2H' };
const FRAME_BOLT: SupportCheck = { id: 'framebolt', text: 'Frame bắt vào flange bằng bolt dài hơn một lần đường kính; siết vừa đủ, không ép nứt flange', critical: true };
const FULL_CONTACT: SupportCheck = { id: 'contact', text: 'Đế frame nằm phẳng trên thép đỡ, không kênh, không chèn tạm' };

export const SUPPORT_FAMILIES: Record<string, SupportFamily> = {
  A01: { name: 'Clamp Anchor', role: 'Giữ chặt mọi phương', weld: 'WELD', weldText: 'Hàn shoe 6 mm kín chu vi', checks: [SHOE_WELD, SADDLE, PAD, CLAMP_BOLT] },
  A02: { name: 'U-Clamp Anchor', role: 'Giữ chặt mọi phương, pipe 1"–3"', weld: 'BOLT', weldText: 'Bắt bolt vào thép đỡ', checks: [SADDLE, PAD, { id: 'strip', text: 'Liner strip 6 mm (PTFE) nằm giữa pipe và thép đỡ' }, { id: 'topgap', text: 'Khe giữa U-clamp và đỉnh pipe', expect: '1–3 mm' }, CLAMP_BOLT] },
  A03: { name: 'Clamp Vertical Stopper', role: 'Đỡ tải đứng của pipe đứng', weld: 'WELD', weldText: 'Hàn vào thép đỡ 6 mm kín chu vi', checks: [{ ...SHOE_WELD, text: 'Đế clamp đã HÀN vào thép đỡ, fillet weld 6 mm kín chu vi' }, { ...SADDLE, text: 'Blank saddle đã dán lên pipe phía trên clamp và tì lên clamp', expect: 'Đúng chiều đứng như ISO' }, PAD, CLAMP_BOLT] },
  G02: { name: 'Clamp Guide (protection sleeve)', role: 'Pipe trượt dọc trong clamp', weld: 'WELD', weldText: 'Hàn shoe 6 mm kín chu vi', checks: [SHOE_WELD, { id: 'slide', text: 'Khe giữa pipe bọc sleeve và clamp để pipe trượt dọc', expect: '1–3 mm, có spacer tại bolt nên siết hết vẫn không bóp pipe', critical: true }, PAD, CLAMP_BOLT] },
  G05: { name: 'U-Clamp Guide', role: 'Pipe trượt dọc, pipe 1"–3"', weld: 'BOLT', weldText: 'Bắt bolt vào thép đỡ', checks: [{ id: 'topgap', text: 'Khe giữa U-clamp và đỉnh pipe, pipe trượt dọc được', expect: '1–3 mm', critical: true }, PAD, { id: 'strip', text: 'Liner strip 6 mm nằm giữa pipe và thép đỡ' }, CLAMP_BOLT] },
  G07: { name: 'Clamp Rest Guide', role: 'Shoe trượt dọc giữa hai guide', weld: 'FREE', weldText: 'KHÔNG hàn shoe; chỉ hàn guide GU-33 / GU-34', checks: [SHOE_FREE, { id: 'guide', text: 'Đủ hai guide hai bên shoe, guide đã hàn vào thép đỡ, còn khe để trượt', expect: 'Khe 3 mm mỗi bên, trừ khi ISO ghi khác', critical: true }, PAD, CLAMP_BOLT] },
  R03: { name: 'Clamp Rest', role: 'Chỉ đỡ, shoe trượt tự do', weld: 'FREE', weldText: 'KHÔNG hàn shoe vào thép đỡ', checks: [SHOE_FREE, PAD, CLAMP_BOLT] },
  FA: { name: 'Anchor Flange Frame', role: 'Giữ chặt tại flange', weld: 'WELD', weldText: 'Hàn đế 6 mm kín chu vi', checks: [{ ...SHOE_WELD, text: 'Đế frame đã HÀN vào thép đỡ, fillet weld 6 mm kín chu vi' }, FRAME_BOLT] },
  FG: { name: 'Guide Flange Frame', role: 'Trượt dọc, chặn ngang và chặn nhấc', weld: 'FREE', weldText: 'KHÔNG hàn đế frame; chỉ hàn guide 6 mm', checks: [{ ...SHOE_FREE, text: 'Đế frame KHÔNG hàn vào thép đỡ' }, { id: 'guide', text: 'Đủ hai guide đã hàn 6 mm vào thép đỡ', expect: 'Khe 3 mm ở cạnh bên và phía trên đế', critical: true }, FRAME_BOLT, FULL_CONTACT] },
  FGR: { name: 'Guide Rest Flange Frame', role: 'Đỡ tại flange, trượt dọc, chặn ngang', weld: 'FREE', weldText: 'KHÔNG hàn đế frame; chỉ hàn guide 6 mm', checks: [{ ...SHOE_FREE, text: 'Đế frame KHÔNG hàn vào thép đỡ' }, { id: 'guide', text: 'Đủ hai guide hai bên đế, đã hàn 6 mm vào thép đỡ', expect: 'Khe 0–3 mm mỗi bên', critical: true }, FRAME_BOLT, FULL_CONTACT] },
  FR: { name: 'Rest Flange Frame', role: 'Chỉ đỡ tại flange', weld: 'FREE', weldText: 'KHÔNG hàn đế frame', checks: [{ ...SHOE_FREE, text: 'Đế frame KHÔNG hàn vào thép đỡ' }, FRAME_BOLT, FULL_CONTACT] },
  GU31: { name: 'Guide for Bare Pipe', role: 'Chặn ngang, pipe trượt dọc', weld: 'WELD', weldText: 'Hàn guide vào thép đỡ, mặt trong không hàn', checks: [{ id: 'gap', text: 'Khe giữa pipe và guide hai bên', critical: true }, { id: 'irod', text: 'Đủ I-Rod phi kim trên guide và liner plate dưới pipe, thép không chạm pipe', critical: true }, { id: 'weld', text: 'Guide đã hàn vào thép đỡ; mặt trong không hàn, đã trám kín và sơn' }] },
  GU32: { name: 'Axial Stop for Bare Pipe', role: 'Chặn dọc trục', weld: 'PIPE', weldText: 'Hàn theo bản vẽ GU-32', checks: [{ id: 'gap', text: 'Khe giữa stopper và thép đỡ hai phía', critical: true }, { id: 'weld', text: 'Stopper đã hàn đủ, đúng số lượng' }] },
  GU33: { name: 'Guide for Shoes', role: 'Chặn ngang, shoe trượt dọc', weld: 'WELD', weldText: 'Hàn guide vào thép đỡ, mặt trong không hàn', checks: [{ id: 'gap', text: 'Khe giữa shoe và guide, đo hai bên', critical: true }, { id: 'weld', text: 'Guide đã hàn vào thép đỡ, đầu guide seal weld; mặt trong KHÔNG hàn, đã trám kín và sơn' }] },
  GU34: { name: 'Heavy Guide for Shoes', role: 'Chặn ngang, shoe trượt dọc', weld: 'WELD', weldText: 'Hàn guide vào thép đỡ', checks: [{ id: 'gap', text: 'Khe giữa shoe và guide, đo hai bên', critical: true }, { id: 'weld', text: 'Guide đã hàn đủ vào thép đỡ' }] },
  GU37: { name: 'Guide / Hold Down for Shoes', role: 'Chặn ngang và chặn nhấc shoe', weld: 'WELD', weldText: 'Hàn guide vào thép đỡ, không hàn vào shoe', checks: [{ id: 'gap', text: 'Khe ngang và khe đứng giữa shoe và hold-down', critical: true }, { id: 'set', text: 'Đủ bộ: size 1–3 một bộ, size 4–6 hai bộ' }, { id: 'weld', text: 'Hold-down hàn vào thép đỡ, KHÔNG dính vào shoe' }] },
  GU39: { name: 'Axial Stop for Shoe', role: 'Chặn dọc trục', weld: 'WELD', weldText: 'Hàn stopper vào đáy shoe', checks: [{ id: 'gap', text: 'Khe giữa stopper và thép đỡ, cả hai phía', critical: true }, { id: 'edge', text: 'Stopper cách mép shoe', expect: 'Tối thiểu 25 mm' }, { id: 'stiff', text: 'Dầm đỡ có stiffener tại chỗ chặn nếu bản vẽ yêu cầu' }] },
  CL45: { name: 'Covered U-Bolt (non-grip), CS/SS/DSS', role: 'Dẫn hướng, pipe trượt dọc', weld: 'BOLT', weldText: 'Bắt bolt, không hàn', checks: [{ id: 'gap', text: 'Khe giữa pipe và U-bolt ở hai bên và phía trên', expect: '3 mm', critical: true }, { id: 'sheath', text: 'U-bolt có neoprene sheath, có I-Rod dưới pipe', critical: true }, { id: 'nuts', text: 'Lock nut phía trên, flat washer; thread nhô khỏi nut dưới', expect: 'Tối thiểu 10 mm' }] },
  CL46: { name: 'Covered U-Bolt (grip), CS/SS/DSS', role: 'Giữ chặt pipe', weld: 'BOLT', weldText: 'Bắt bolt, không hàn', checks: [{ id: 'grip', text: 'U-bolt ôm sát pipe, neoprene sheath có rãnh, có I-Rod dưới pipe', critical: true }, { id: 'nuts', text: 'Hai nut phía dưới mỗi nhánh; thread nhô ra', expect: 'Tối thiểu 10 mm' }] },
  CL47: { name: 'Covered U-Bolt (non-grip), Cu-Ni', role: 'Dẫn hướng, pipe trượt dọc', weld: 'BOLT', weldText: 'Bắt bolt, không hàn', checks: [{ id: 'gap', text: 'Khe giữa pipe và U-bolt ở hai bên và phía trên', expect: '3 mm', critical: true }, { id: 'sheath', text: 'U-bolt có neoprene sheath, có I-Rod dưới pipe, có wear pad nếu yêu cầu', critical: true }, { id: 'nuts', text: 'Lock nut phía trên, flat washer; thread nhô khỏi nut dưới', expect: 'Tối thiểu 10 mm' }] },
  CL48: { name: 'Covered U-Bolt (grip), Cu-Ni', role: 'Giữ chặt pipe', weld: 'BOLT', weldText: 'Bắt bolt, không hàn', checks: [{ id: 'grip', text: 'U-bolt ôm sát pipe, neoprene sheath có rãnh, có I-Rod dưới pipe', critical: true }, { id: 'nuts', text: 'Hai nut phía dưới mỗi nhánh; thread nhô ra', expect: 'Tối thiểu 10 mm' }] },
  SH23: { name: 'Clamped Shoe', role: 'Đỡ pipe, shoe bắt bằng clamp', weld: 'FREE', weldText: 'Shoe trượt; hàn hay không theo loại guide/stop đi kèm trên ISO', checks: [{ id: 'liner', text: 'Đủ hai clamp có liner PL-16; shoe dài từ 500 mm có thêm clamp giữa', critical: true }, { id: 'centre', text: 'Tâm shoe nằm đúng tâm dầm đỡ, trừ khi ISO ghi khác' }, { id: 'bolt', text: 'Bolt clamp đủ, đã siết' }] },
};

/** Họ không có quy tắc riêng thì dùng quy tắc chung theo nhóm */
const GROUPS: [RegExp, SupportFamily][] = [
  [/^SH/, { name: 'Welded Pipe Shoe', role: 'Đỡ pipe, trượt trên thép đỡ', weld: 'FREE', weldText: 'Shoe hàn vào wear pad; đế không hàn vào thép đỡ trừ khi ISO ghi', checks: [{ id: 'weld', text: 'Weld shoe–pad–pipe hoàn tất, đạt NDE theo yêu cầu, xong trước khi thử áp', critical: true, only: 'P02' }, { id: 'free', text: 'Shoe không bị hàn dính vào thép đỡ, trừ khi ISO ghi neo', critical: true }, { id: 'centre', text: 'Tâm shoe nằm đúng tâm dầm đỡ, shoe không tụt khỏi dầm' }, { id: 'vent', text: 'Vent hole 6 mm trên pad để hở khi thử áp, trám mastic sau thử áp' }] }],
  [/^VA(11|16|23|24|25|26)/, { name: 'Trunnion', role: 'Đỡ pipe bằng chân hàn vào pipe hoặc elbow', weld: 'PIPE', weldText: 'Trunnion hàn vào wear pad; đế trượt tự do, không hàn trừ khi ISO ghi neo', checks: [{ id: 'weld', text: 'Weld trunnion–pad–pipe hoàn tất trước khi thử áp, không khoét lỗ vào pipe', critical: true, only: 'P02' }, { id: 'free', text: 'Đế trunnion trượt tự do trên bearing plate GU-20, KHÔNG hàn dính, trừ khi ISO ghi neo', critical: true }, { id: 'vent', text: 'Vent hole 6 mm để hở khi thử áp; sau thử áp trám bằng mastic, không seal weld', critical: true }] }],
  [/^VA/, { name: 'Welded Attachment', role: 'Pad, lug, frame đỡ gắn vào pipe', weld: 'PIPE', weldText: 'Hàn vào pipe theo bản vẽ', checks: [{ id: 'weld', text: 'Weld hoàn tất trước khi thử áp, đạt NDE', critical: true, only: 'P02' }, { id: 'vent', text: 'Vent hole trên pad đã trám mastic sau thử áp', only: 'P05' }] }],
  [/^GU/, { name: 'Guide / Stop', role: 'Dẫn hướng hoặc chặn dọc', weld: 'WELD', weldText: 'Hàn vào thép đỡ theo bản vẽ', checks: [{ id: 'gap', text: 'Khe guide/stop đúng mã hàng, đo cả hai phía', critical: true }, { id: 'weld', text: 'Đã hàn đủ vào thép đỡ, không hàn dính vào shoe hoặc trunnion' }] }],
  [/^CL/, { name: 'Pipe clamp, U-bolt, hanger', role: 'Giữ hoặc dẫn hướng pipe', weld: 'BOLT', weldText: 'Bắt bolt', checks: [{ id: 'liner', text: 'Đủ liner, kim loại không chạm pipe', critical: true }, { id: 'bolt', text: 'Đủ bolt, lock nut, đã siết' }] }],
  [/^PL/, { name: 'Liner plate, slide plate', role: 'Cách ly hoặc giảm ma sát', weld: 'NONE', weldText: 'Theo bản vẽ', checks: [{ id: 'plate', text: 'Liner plate đúng loại, đúng mặt, không rách, không lệch khỏi pipe', critical: true }] }],
  [/^BR/, { name: 'Small bore bracing', role: 'Chống rung branch ≤ 1 1/2"', weld: 'PIPE', weldText: 'Theo bản vẽ', checks: [{ id: 'brace', text: 'Bracing đủ hai phương, đúng kiểu', critical: true }] }],
  [/^LG/, { name: 'Hanging lug', role: 'Đỡ tại lug', weld: 'PIPE', weldText: 'Hàn vào pipe hoặc elbow', checks: [{ id: 'weld', text: 'Weld lug hoàn tất trước khi thử áp', critical: true, only: 'P02' }] }],
];

export function familyOf(item: SupportItem): SupportFamily | undefined {
  return SUPPORT_FAMILIES[item.family] ?? GROUPS.find(([re]) => re.test(item.family))?.[1];
}

const NPS = String.raw`(\d+(?:\.\d+)?(?:\s\d+\/\d+|\/\d+)?)`;
const CLAMP = new RegExp(`${NPS}-(A0[123]|G0[257]|R03)-(2000M-FP|2000M|2420)([-\\w/]*)`);
const FRAME = new RegExp(`${NPS}-(FA|FGR|FG|FR)-CL-?150-HD-?(\\d+)?([-\\w]*)`);
const TRUNNION = new RegExp(`${NPS}-${NPS}-(VA)-?(\\d{2})([-\\w/]*)`);
const OTHER = new RegExp(`${NPS}-([A-Z]{2})-?(\\d{2})([-\\w/.]*)`);

/** Đọc mã hàng support trong mô tả BOM */
export function decodeSupport(text: string): SupportItem | null {
  const s = text.toUpperCase().replace(/\s*-\s*/g, '-').replace(/["”]/g, '');
  let m = s.match(CLAMP);
  if (m) {
    const rest = m[4].split('-').filter(Boolean);
    const h = rest.find((x) => /^\d{2,3}$/.test(x));
    const after = rest.slice(h ? rest.indexOf(h) + 1 : 0);
    const mat = after.find((x) => /^(CS|SS|LT|GV|DU|CN)$/.test(x));
    const tail = mat ? after.slice(after.indexOf(mat) + 1) : after;
    return {
      std: `${m[2]}-${m[3]}`,
      family: m[2],
      raw: m[0],
      nps: m[1],
      series: m[3] as SupportItem['series'],
      h: h ? Number(h) : undefined,
      slope: after.includes('S') && after.indexOf('S') < (mat ? after.indexOf(mat) : 9) ? true : after.includes('N') ? false : undefined,
      mat,
      ori: tail.find((x) => /^[UDNSEW]/.test(x)),
    };
  }
  m = s.match(FRAME);
  if (m) return { std: `${m[2]}-CL150-HD`, family: m[2], raw: m[0], nps: m[1], h: m[3] ? Number(m[3]) : undefined, mat: /CS/.test(m[4]) ? 'CS' : undefined };
  m = s.match(TRUNNION);
  if (m) return { std: `VA-${m[4]}`, family: `VA${m[4]}`, raw: m[0], nps: m[1], trunnion: m[2], ori: m[5].split('-').pop() };
  m = s.match(OTHER);
  if (!m || !/^(GU|CL|SH|VA|PL|BR|LG|FL|SP)$/.test(m[2])) return null;
  const parts = m[4].split('-').filter(Boolean);
  const item: SupportItem = { std: `${m[2]}-${m[3]}`, family: `${m[2]}${m[3]}`, raw: m[0], nps: m[1] };
  if (m[2] === 'GU') {
    const plain = !/^(20|28)$/.test(m[3]);
    item.member = plain ? parts[0] : undefined;
    item.h = (plain && Number(parts[1])) || undefined;
    if (/^(37|38)$/.test(m[3])) item.gap = parts.length >= 6 ? `ngang ${parts[4]} mm, đứng ${parts[5]} mm` : undefined;
    else if (/^(40|41)$/.test(m[3])) item.gap = parts.length >= 4 ? `ngang ${parts[2]} mm, dọc ${parts[3]} mm` : undefined;
    else if (plain && parts.length >= 3) item.gap = `${parts[parts.length - 1]} mm`;
  } else if (m[2] === 'SH') {
    item.h = Number(parts[0]) || undefined;
    item.ori = parts[parts.length - 1];
  }
  return item;
}

/** Từng ô trong mã hàng, theo EXAMPLE ITEM CODE trên bản vẽ của loại đó */
export function codeFields(item: SupportItem): [string, string][] {
  const labels = CODE_FIELDS[item.family];
  const tail = item.raw.split(/(?:GU|CL|SH|VA|PL|BR|LG)-?\d{2}-?/)[1];
  if (!labels || !tail) return [];
  return tail
    .split('-')
    .filter(Boolean)
    .slice(0, labels.length)
    .map((v, i) => [labels[i], /^Vật liệu/.test(labels[i]) && MATERIAL_CODE[v] ? `${v} (${MATERIAL_CODE[v]})` : v]);
}

/* ------------------------------------------------------------------ */
/* Bóc mục lục và bảng kích thước từ file PDF chuẩn                     */
/* ------------------------------------------------------------------ */

export interface DimTable {
  page: number;
  cols: string[];
  /** cỡ ống → giá trị theo cols */
  rows: Record<string, string[]>;
}

export interface SupportStandard {
  id: 'SUP';
  docNo: string;
  rev: string;
  fileName: string;
  pages: number;
  loadedAt: string;
  /** mã → tiêu đề và các trang bản vẽ */
  index: Record<string, { title: string; pages: number[] }>;
  dims: Record<string, DimTable>;
  /** số liệu bóc sẵn trong app, không phải đọc từ PDF người dùng nạp */
  builtin?: boolean;
  v?: number;
  sections?: StdSection[];
  comments?: StdComments;
}

/** Các trang chung không thuộc riêng một mã */
export interface StdSection {
  title: string;
  pages: number[];
}

/** Tên phần trong số liệu bóc sẵn đã nằm trên máy người dùng: đổi từ kỹ thuật sang tiếng Anh lúc hiển thị */
const SECTION_WORDS: [RegExp, string][] = [
  [/Mặt bích và mối nối bích/, 'Flange và flange joint'],
  [/Bảng nhánh/, 'Branch table'],
  [/thép \(CS/, 'steel (CS'],
  [/Vật liệu và bulong/, 'Vật liệu và bolt'],
  [/Bảng chọn phụ kiện inline/, 'Bảng chọn inline fitting'],
  [/support ống FRP/, 'support pipe FRP'],
  [/bản vẽ thép/, 'bản vẽ steel'],
  [/Ghi chú chung/, 'General notes'],
];
export const sectionTitle = (t: string): string => SECTION_WORDS.reduce((s, [a, b]) => s.replace(a, b), t);

/** Trang → ý kiến COMPANY ghi trên bản Code 2 */
export type StdComments = Record<string, string[]>;

const CODE_RE = /\b((?:VA|GU|CL|SH|SP|PL|BR|LG)-\d{1,2}|(?:A0[123]|G0[257]|R03)-(?:2000M(?:-FP)?|2420)|(?:FA|FGR|FG|FR)-CL150-HD)(?![\w])/g;

export interface StdPage {
  page: number;
  w: number;
  h: number;
  toks: Tok[];
}

function titleOf(p: StdPage): string {
  if (p.w < 1000) return '';
  return p.toks
    .filter((t) => t.x > p.w * 0.73 && t.x < p.w * 0.947 && t.y > p.h * 0.911 && t.y < p.h * 0.94 && !/MANUAL CAD|LIVING QUARTER|PLATFORM/.test(t.s))
    .sort((a, b) => (Math.abs(a.y - b.y) > 3 ? a.y - b.y : a.x - b.x))
    .map((t) => t.s)
    .join(' ')
    .replace(/\s+/g, ' ')
    .replace(/\s?-\s/g, '-')
    .replace(/\s-/g, '-');
}

const mid = (t: Tok) => t.x + t.w / 2;

/** Bảng kích thước theo cỡ ống ở các bản vẽ kẹp GRE và khung mặt bích */
export function parseDims(p: StdPage): DimTable | null {
  const head = p.toks.find((t) => t.s === '(in)' && Math.abs(t.a) < 3);
  let cols: { name: string; x: number }[] = [];
  let x0 = 0;
  let y0 = 0;
  if (head) {
    x0 = mid(head);
    y0 = head.y;
    const band = p.toks.filter((t) => Math.abs(t.a) < 3 && t.y > head.y - 26 && t.y < head.y + 4 && t.x > head.x + 12 && t.x < p.w * 0.52);
    const name = (s: string) => (/^[∅Ø]D$/.test(s) ? 'ØD' : s === 'j' ? 'φ' : s === 'q' ? 'θ' : s);
    cols = band
      .filter((t) => /^(\(mm\)|[A-Z]\d?|[∅Ø]D|THK|VER\.|LAT\.|AXIAL|j|q|HOLES|BOLT)$/.test(t.s) && !(t.s === 'D' && t.x < head.x))
      .map((t) => ({ name: name(t.s), x: mid(t) }));
    if (p.toks.some((t) => t.s === 'OD' && Math.abs(t.y - head.y) < 20)) {
      const od = p.toks.find((t) => t.s === 'OD' && Math.abs(t.y - head.y) < 20)!;
      cols.push({ name: 'OD ống', x: mid(od) });
    }
  }
  if (cols.length < 5) return null;
  cols.sort((a, b) => a.x - b.x);
  const rows: Record<string, string[]> = {};
  const sizes = p.toks.filter((t) => Math.abs(mid(t) - x0) < 7 && t.y > y0 + 4 && t.y < y0 + 330 && /^\d+(\.\d+)?$/.test(t.s) && Number(t.s) <= 48);
  for (const s of sizes) {
    const cells = p.toks.filter((t) => t !== s && Math.abs(t.y - s.y) < 4.5 && t.x > s.x && t.x < p.w * 0.52);
    const line = cols.map(() => '');
    for (const c of cells) {
      let best = 0;
      cols.forEach((k, i) => {
        if (Math.abs(k.x - mid(c)) < Math.abs(cols[best].x - mid(c))) best = i;
      });
      if (Math.abs(cols[best].x - mid(c)) < 13) line[best] = line[best] || c.s;
    }
    if (line.filter(Boolean).length >= cols.length * 0.6) rows[s.s] = line;
  }
  return Object.keys(rows).length ? { page: p.page, cols: cols.map((c) => c.name), rows } : null;
}

/** Rev mới nhất trong bảng Rev ở trang bìa (J01 < K01 < L01 < N01 < N02) */
export function latestRev(first: StdPage[]): string {
  return first.flatMap((p) => p.toks).map((t) => t.s).filter((x) => /^[JKLMNSZ]\d\d$/.test(x)).sort().pop() ?? '';
}

export function isSupportStandard(first: StdPage[]): boolean {
  return first.some((p) => p.toks.some((t) => /PQ-CP[A-Z][0O]-PIP-STD-MPC-00003/.test(t.s)));
}

export function buildSupportStandard(pages: StdPage[], fileName: string): SupportStandard {
  const index: SupportStandard['index'] = {};
  const dims: SupportStandard['dims'] = {};
  for (const p of pages) {
    const title = titleOf(p);
    const code = [...title.matchAll(CODE_RE)].pop()?.[1];
    if (!code) continue;
    const e = (index[code] ??= { title: title.replace(/\s*\(SHT\.?\s*\d+ OF \d+\)/i, '').replace(new RegExp(`[- ]*${code.replace(/[-]/g, '\\-')}\\s*$`), '').trim(), pages: [] });
    e.pages.push(p.page);
    if (/^(A0|G0|R0|F)/.test(code) && !dims[code]) {
      const d = parseDims(p);
      if (d) dims[code] = d;
    }
  }
  // Tờ đầu của một mã đôi khi không ghi mã ở khung tên: lấp chỗ trống giữa hai mã liền nhau
  const taken = new Set(Object.values(index).flatMap((e) => e.pages));
  for (const e of Object.values(index)) {
    const sheet1 = pages.find((p) => p.page === e.pages[0]);
    const n = sheet1 ? titleOf(sheet1).match(/SHT\.?\s*0?(\d+) OF/i)?.[1] : undefined;
    for (let k = 1; k < Number(n ?? 1); k++) if (!taken.has(e.pages[0] - 1) && e.pages[0] > 1) e.pages.unshift(e.pages[0] - 1);
  }
  const rev = latestRev(pages.slice(0, 1));
  return { id: 'SUP', docNo: 'PQ-CPC0-PIP-STD-MPC-00003-00', rev, fileName, pages: pages.length, loadedAt: new Date().toISOString(), index, dims };
}

/** Tên cột dễ hiểu; các chữ còn lại xem trên bản vẽ */
export const DIM_LABEL: Record<string, string> = {
  BOLT: 'Bolt',
  HOLES: 'Số lỗ bắt vào flange',
  THK: 'Dày blank saddle',
  'VER.': 'Tải đứng cho phép (kN)',
  'LAT.': 'Tải ngang cho phép (kN)',
  AXIAL: 'Tải dọc cho phép (kN)',
  'OD ống': 'Pipe OD (mm)',
  '(mm)': 'DN',
};

export function dimsFor(std: SupportStandard | null | undefined, item: SupportItem): { table: DimTable; row: string[]; get: (c: string) => string } | null {
  const table = std?.dims[item.std];
  const row = table?.rows[item.nps];
  return table && row ? { table, row, get: (c) => row[table.cols.indexOf(c)] ?? '' } : null;
}

/* ------------------------------------------------------------------ */
/* So mã hàng trên ISO với tài liệu chuẩn                               */
/* ------------------------------------------------------------------ */

export interface Verified {
  level: 'OK' | 'WARN' | 'NG' | 'INFO';
  text: string;
  detail?: string;
}

const seriesOfClass: Record<string, SupportItem['series'][]> = { A10: ['2420'], A12: ['2000M-FP'], A9: ['2000M'] };

export function verifySupport(item: SupportItem, o: { std?: SupportStandard | null; pipeClass?: string; pipeSizes?: string[]; note?: string; stressCritical?: boolean; ori?: string }): Verified[] {
  const out: Verified[] = [];
  const known = familyOf(item);
  const entry = o.std?.index[item.std];
  if (o.std && !entry) out.push({ level: 'NG', text: `Mã ${item.std} không có trong Pipe Support Standard ${o.std.rev}`, detail: 'Hỏi nhà thầu bản vẽ chế tạo và phê duyệt cho loại này.' });
  else if (entry) out.push({ level: 'OK', text: `Có trong tài liệu chuẩn: ${entry.title}`, detail: `Trang ${entry.pages.join(', ')}` });
  else if (!known) out.push({ level: 'WARN', text: `App chưa có quy tắc cho mã ${item.std}`, detail: 'Nạp Pipe Support Standard 00003-00 để tra bản vẽ.' });

  const want = o.pipeClass ? seriesOfClass[o.pipeClass] : undefined;
  if (item.series && want && !want.includes(item.series))
    out.push({ level: 'NG', text: `Clamp cho pipe Bondstrand ${item.series}, nhưng line class ${o.pipeClass} dùng ${want.join('/')}`, detail: 'Đường kính trong của clamp khác nhau: clamp lỏng hoặc bóp pipe. Yêu cầu nhà thầu xác nhận.' });
  if (o.pipeSizes?.length && !o.pipeSizes.includes(item.nps))
    out.push({ level: 'WARN', text: `Support size ${item.nps}", pipe trên ISO chỉ có ${o.pipeSizes.join('", ')}"` });

  const d = dimsFor(o.std, item);
  if (item.h && /^F/.test(item.family) && d) {
    const max = Number(d.get('H'));
    if (max && item.h > max)
      out.push({ level: 'WARN', text: `H = ${item.h} mm, bảng chuẩn cho ${item.nps}" tối đa ${max} mm`, detail: 'Chiều cao vượt giới hạn theo tải cho phép. Cần tính toán hoặc phê duyệt của Engineering.' });
    else if (max) out.push({ level: 'OK', text: `H = ${item.h} mm, trong giới hạn ${max} mm` });
  }
  if (item.h && item.series && !/^(A02|G05)$/.test(item.family)) {
    if (item.h < 75 || item.h > 200) out.push({ level: 'WARN', text: `Chiều cao shoe ${item.h} mm nằm ngoài 75–200 mm cho platform`, detail: 'Trên bridge cho phép tới 250 mm.' });
    else out.push({ level: 'OK', text: `Chiều cao shoe ${item.h} mm, trong khoảng 75–200 mm` });
  }
  if (o.note && /NOT WELD/i.test(o.note) && known?.weld === 'WELD')
    out.push({ level: 'NG', text: 'ISO ghi không hàn, nhưng loại này theo chuẩn phải hàn', detail: 'Hỏi Engineering trước khi nghiệm thu.' });
  if (o.stressCritical && /^CL4[56]$/.test(item.family))
    out.push({ level: 'NG', text: `${item.std} chỉ dùng cho line không stress critical, mà line này stress critical`, detail: 'Note trên bản vẽ chuẩn.' });
  // ISO hay ghi góc lệch như S24E trong khi mã hàng chỉ ghi E: có chung một hướng là khớp
  const dirs = (s?: string): string[] => s?.toUpperCase().match(/^(UP|DOWN|[UDNSEW](?:[\d.]*[EWUD])?)/)?.[0].replace(/UP/, 'U').replace(/DOWN/, 'D').match(/[UDNSEW]/g) ?? [];
  const [a, b] = [dirs(item.ori), dirs(o.ori)];
  if (a.length && b.length && !a.some((x) => b.includes(x))) out.push({ level: 'WARN', text: `Hướng trong mã hàng là ${item.ori}, callout ISO ghi ${o.ori}` });
  return out;
}
