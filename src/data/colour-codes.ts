/**
 * Mã màu theo PQ-CPC0-CRR-SPC-MPC-50001-00 (Specification for Painting and Coating), mục 11.
 * Mã hex chỉ là màu gần đúng của RAL để hiện trên màn hình; ngoài hiện trường so bằng thẻ RAL.
 */
export interface BoltColour {
  vi: string;
  en: string;
  ral: string;
  hex: string;
  grade: string;
  match: RegExp;
}

/** Table 11-3: màu lớp phủ fluorocarbon của bulong và đai ốc */
export const BOLT_COLOURS: BoltColour[] = [
  { vi: 'Xanh dương', en: 'Blue', ral: '5003', hex: '#24406e', grade: 'A193-B7 / A194-2H', match: /A193[- ]*(?:GR\.? ?)?B7(?!M)/ },
  { vi: 'Đỏ', en: 'Red', ral: '3000', hex: '#a72920', grade: 'A193-B7M / A194-2HM', match: /B7M/ },
  { vi: 'Xanh lá', en: 'Green', ral: '6024', hex: '#2f8351', grade: 'A320-L7 / A194-7', match: /L7(?!M)/ },
  { vi: 'Đen', en: 'Black', ral: '9005', hex: '#111113', grade: 'A320-L7M / A194-7M', match: /L7M/ },
  { vi: 'Xám', en: 'Grey', ral: '7048', hex: '#8a8579', grade: 'A193-B8M CL.2 / A194-8M', match: /A193[- ]*(?:GR\.? ?)?B8M/ },
  { vi: 'Bạc', en: 'Silver', ral: '7001', hex: '#8f999f', grade: 'A320-B8M CL.2 / A194-8M', match: /A320[- ]*(?:GR\.? ?)?B8M/ },
  { vi: 'Vàng', en: 'Yellow', ral: '1003', hex: '#f5b000', grade: 'UNS N09925 / Alloy 925', match: /N09925|ALLOY 925/ },
];

export function boltColour(desc: string): BoltColour | undefined {
  const d = desc.toUpperCase();
  return BOLT_COLOURS.find((c) => c.match.test(d));
}

const RAL: Record<string, { vi: string; hex: string }> = {
  '1024': { vi: 'Vàng đất', hex: '#b89c50' },
  '3000': { vi: 'Đỏ', hex: '#a72920' },
  '3015': { vi: 'Hồng', hex: '#d8a0a6' },
  '4001': { vi: 'Tím', hex: '#816183' },
  '4010': { vi: 'Hồng cánh sen', hex: '#c63678' },
  '5003': { vi: 'Xanh dương đậm', hex: '#24406e' },
  '5012': { vi: 'Xanh dương nhạt', hex: '#0089b6' },
  '5015': { vi: 'Xanh da trời', hex: '#007cb0' },
  '6024': { vi: 'Xanh lá', hex: '#2f8351' },
  '8001': { vi: 'Nâu', hex: '#9d622b' },
  '9005': { vi: 'Đen', hex: '#111113' },
};

/** Table 11-2: màu băng nhận dạng theo mã môi chất trong số line */
const SERVICE: Record<string, [string, string[]]> = {
  AB: ['Air, Breathing', ['5012']],
  AI: ['Air, Instrument', ['5012']],
  AU: ['Air, Utility', ['5012']],
  AV: ['Atmospheric vent', ['1024']],
  BG: ['Blanket Gas', ['1024']],
  C: ['Chemical', ['4010']],
  CH: ['Chilled Water', ['6024']],
  CO: ['Carbon Dioxide', ['5012']],
  CW: ['Cooling Water', ['6024']],
  DF: ['Diesel Fuel', ['8001', '3000']],
  DG: ['Drain, Gravity', ['9005']],
  DP: ['Drain, Pressurised', ['9005']],
  DW: ['Potable Water / Fresh water', ['6024']],
  FC: ['Foam Concentrate', ['3000']],
  FG: ['Fuel Gas', ['1024']],
  F: ['Flare, Vent and Relief', ['1024']],
  FW: ['Fire Water', ['3000']],
  G: ['Gas', ['1024']],
  GI: ['Gas, Instrument', ['1024']],
  GL: ['Glycol', ['8001', '5015']],
  GP: ['Gas Propane', ['1024']],
  GU: ['Gas, Utility', ['1024']],
  HY: ['Hydraulic', ['8001']],
  HW: ['Hot Water', ['3015']],
  IW: ['Injection Water', ['6024']],
  JF: ['Jet Fuel', ['4001']],
  L: ['Liquid', ['8001']],
  LO: ['Lube Oil', ['8001', '6024']],
  N: ['Nitrogen', ['5012', '6024']],
  OW: ['Oily Water', ['9005']],
  PL: ['Pipeline', ['8001']],
  PW: ['Produced Water', ['8001', '9005']],
  SC: ['Steam Condensate', ['5003']],
  SD: ['Sanitary Drain – Black Water', ['6024']],
  SE: ['Sewer', ['9005']],
  SG: ['Seal Gas', ['1024']],
  SO: ['Seal Oil', ['8001']],
  SW: ['Service Water / Sea Water', ['6024']],
  T: ['Heating medium', ['8001']],
  TR: ['Vessel Trim', ['1024']],
  WW: ['Wash Water', ['9005', '6024']],
  X: ['Exhaust', []],
};

export interface Band {
  code: string;
  service: string;
  colours: { ral: string; vi: string; hex: string }[];
  /** bề rộng băng, mm */
  width: number;
  letters: number;
}

export function bandOf(code: string, size: number): Band | undefined {
  const s = SERVICE[code];
  if (!s) return undefined;
  const big = size > 6;
  return { code, service: s[0], colours: s[1].map((r) => ({ ral: r, ...RAL[r] })), width: big ? 250 : 150, letters: big ? 125 : 75 };
}

/** Số line "PPMZD-FW-10"-FW-80084-A10.001" → { code: 'FW', size: 10 } */
export function serviceOfLine(line: string): { code: string; size: number } | null {
  const m = line.match(/(\d+(?:\s\d+\/\d+|\/\d+)?)"-([A-Z]{1,3})-\d+/);
  if (!m) return null;
  const [a, b] = m[1].split(' ');
  const f = (x?: string) => (x?.includes('/') ? Number(x.split('/')[0]) / Number(x.split('/')[1]) : Number(x ?? 0));
  return { code: m[2], size: f(a) + f(b) };
}

export const BAND_SERVICES = Object.keys(SERVICE);

export const BAND_RULE = 'Băng sơn quanh ống cách nhau 3–5 m, và ở hai bên mỗi van, fitting, chỗ xuyên vách, xuyên sàn. Mũi tên chiều dòng chảy và mã môi chất sơn đen hoặc trắng.';

/** Đoán màu bulong từ một mẩu ảnh (RGB trung bình). Ánh sáng ngoài trời làm lệch màu nên chỉ để gợi ý. */
export function guessBolt(r: number, g: number, b: number): { colour: BoltColour | null; note: string } {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const v = max / 255;
  const s = max ? (max - min) / max : 0;
  let h = 0;
  if (max !== min) {
    if (max === r) h = 60 * (((g - b) / (max - min) + 6) % 6);
    else if (max === g) h = 60 * ((b - r) / (max - min) + 2);
    else h = 60 * ((r - g) / (max - min) + 4);
  }
  const of = (en: string) => BOLT_COLOURS.find((c) => c.en === en) ?? null;
  if (v < 0.13) return { colour: of('Black'), note: 'Vùng quá tối: có thể chỉ là bóng râm, hãy rọi đèn rồi chụp lại.' };
  if (s < 0.22) return v > 0.82 ? { colour: null, note: 'Vùng màu trắng hoặc bị loá, không phải lớp phủ bulong.' } : { colour: of('Grey'), note: 'Xám 7048, bạc 7001 và đai ốc bị sơn trùm lên trông gần như nhau: đọc dấu đóng trên đai ốc.' };
  if (h >= 190 && h <= 262) return { colour: of('Blue'), note: '' };
  if (h >= 85 && h < 190) return { colour: of('Green'), note: '' };
  if (h >= 34 && h < 70 && s > 0.45) return { colour: of('Yellow'), note: 'Coi chừng nhầm với sơn vàng của support.' };
  if (h < 18 || h > 340) return { colour: of('Red'), note: 'Đỏ còn là màu của bulong tạm dùng khi thử áp: đọc dấu đóng B7M / 2HM.' };
  return { colour: null, note: 'Màu này không có trong bảng, có thể là rỉ sét hoặc bụi. Lau sạch rồi chụp lại.' };
}
