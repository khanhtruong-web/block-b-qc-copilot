/**
 * Ý nghĩa từng ô trong mã hàng support, đọc từ "EXAMPLE ITEM CODE" trên từng bản vẽ 00003-00 Rev N01.
 * Chỉ ghi các ô đứng sau mã loại; ô đầu luôn là cỡ ống (NPS) trừ khi có ghi chú.
 */
const GUIDE = ['Size thép (Member ref. R)', 'Chiều cao H (mm)', 'Khe guide G mỗi bên (mm)'];
const STOP = ['Size thép (Member ref. R)', 'Chiều cao H (mm)', 'Kiểu (A/B/C)', 'Khe chặn dọc G1/G2 (mm)'];
/** VIEW C-C tờ 2: Member B là thanh đứng hàn vào thép đỡ, Member A là thanh chặn trên hàn vào Member B */
const HOLD = ['Size thép (Member ref. R)', 'H, cao thanh đứng từ mặt thép đỡ (mm)', 'D, từ mặt thép đỡ tới đáy thanh chặn trên (mm)', 'B, bề rộng thanh chặn trên (mm)', 'Khe ngang GG (mm)', 'Khe đứng VG (mm)'];
const BOTH = ['Size thép (Member ref. R)', 'Chiều cao H (mm)', 'Khe guide G (mm)', 'Khe chặn dọc G (mm)'];
const SHOE = ['Cao H, từ đáy pipe tới đế (mm)', 'S: pipe có slope, N: không', 'Dài đế shoe L (mm)', 'Dài wear pad L1 (mm)', 'Vật liệu wear pad', 'Vật liệu thân shoe', 'Hướng'];
const TRUN = ['Kiểu (A–H, J, K)', 'Cao H hoặc dài L (mm)', 'Lệch tâm X (mm)', 'Vật liệu wear pad', 'Vật liệu trunnion', 'Hướng'];

export const CODE_FIELDS: Record<string, string[]> = {
  GU20: ['Cạnh tấm A (mm)', 'Bề dày t (mm)', 'Vật liệu'],
  GU28: ['Vật liệu wear pad', 'Hướng'],
  GU31: GUIDE,
  GU32: STOP,
  GU33: GUIDE,
  GU34: GUIDE,
  GU35: GUIDE,
  GU36: GUIDE,
  GU37: HOLD,
  GU38: HOLD,
  GU39: STOP,
  GU40: BOTH,
  GU41: BOTH,
  SH21: SHOE,
  SH22: SHOE,
  SH23: ['Cao H, từ đáy pipe tới đế (mm)', 'Ô S: pipe có slope', 'Dài shoe L (mm)', 'Vật liệu theo bảng trên bản vẽ', 'Hướng'],
  SH24: SHOE,
  SH31: SHOE,
  SH32: SHOE,
  SH34: SHOE,
  VA11: TRUN,
  VA14: ['Dài wear pad L (mm)', 'Vật liệu wear pad', 'Hướng'],
  VA15: ['Kiểu: A cắt từ pipe, B kèm bề dày tấm', 'Dài pad L (mm)', 'Vật liệu pad ôm'],
  VA16: ['Kiểu (A/B)', 'Chiều cao H (mm)', 'Lệch tâm X (mm)', 'Vật liệu wear pad', 'Vật liệu trunnion', 'Hướng (U/D)'],
  VA18: ['Kiểu lug', 'Dài wear pad (mm)', 'Cao độ TOS', 'Hướng'],
  VA23: TRUN,
  VA24: ['Kiểu (A/B)', 'Chiều cao H (mm)', 'Lệch tâm X (mm)', 'Vật liệu wear pad', 'Vật liệu trunnion', 'Hướng (U/D)'],
  VA25: TRUN,
  VA26: TRUN,
  // Ô đầu bản vẽ in chữ E, nhưng 200 là chiều dài thanh (cột L) của ống 10"
  PL15: ['Dài thanh I-Rod (mm)', 'Rộng G (mm)', 'Cao H (mm)', 'Số thanh I-Rod'],
  CL49: ['H (mm)'],
  CL50: ['H (mm)'],
  BR01: ['Dài tấm L1 (mm)', 'Dài tấm L2 (mm)'],
  BR02: ['Dài tấm L1 (mm)', 'Dài tấm L2 (mm)'],
  BR03: ['Dài tấm L1 (mm)', 'Dài tấm L2 (mm)'],
  BR04: ['Dài tấm L1 (mm)', 'Dài tấm L2 (mm)'],
  BR06: ['Dài tấm L1 (mm)', 'Dài tấm L2 (mm)', 'Dài tấm L3 (mm)'],
};

/** Bảng GD-01. Chữ P ở cuối: ống dày hơn 12 mm, wear pad là tấm dày 12 mm */
export const MATERIAL_CODE: Record<string, string> = {
  CS: 'thép carbon',
  LT: 'LTCS',
  SS: 'SS 316/316L',
  DU: 'Duplex',
  CN: 'Cu-Ni',
  GV: 'thép mạ kẽm',
  CSP: 'pad LTCS dày 12 mm',
  LTP: 'pad LTCS dày 12 mm',
  SSP: 'pad SS 316/316L dày 12 mm',
  DUP: 'pad Duplex dày 12 mm',
  CNP: 'pad Cu-Ni dày 12 mm',
};

/** Ô đầu của mã hàng không phải lúc nào cũng là cỡ ống */
export function sizeText(item: { family: string; nps: string; trunnion?: string }): string {
  if (item.family === 'GU20') return `Trunnion ${item.nps}"`;
  if (/^(BR|LG)/.test(item.family)) return `Header ${item.nps}"`;
  return `Pipe ${item.nps}"${item.trunnion ? `, trunnion ${item.trunnion}"` : ''}`;
}
