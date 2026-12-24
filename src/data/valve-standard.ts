/**
 * Điều phải thấy trên van ngoài hiện trường, diễn giải từ Valve Material Specification
 * PQ-CPC0-PIP-SPC-MPC-00001-00 Rev N02. Số trong ngoặc là mục của tài liệu.
 */
export type ValveType = 'VB' | 'VW' | 'VC' | 'VGL' | 'VG' | 'VN' | 'VBI' | 'VNI' | 'VD';

export interface ValvePoint {
  text: string;
  ref: string;
}

const LOCK: ValvePoint = { text: 'Có chỗ khoá Lock Open / Lock Close', ref: '7.11r' };
const PLUG: ValvePoint = { text: 'Lỗ thread trên body đã bịt solid plug, cùng vật liệu với body', ref: '7.9b' };
const ARROW: ValvePoint = { text: 'Flow arrow đúc hoặc khắc trên body, trùng flow direction trên ISO', ref: '7.1g' };

export const VALVE_POINTS: Record<ValveType, ValvePoint[]> = {
  VB: [LOCK, { text: 'Trunnion ball valve: lỗ vent, drain đã plug đúng', ref: '7.11m' }, PLUG],
  VW: [
    { text: 'Chỉ báo vị trí có vạch 0 tới 10 và khoá được ở từng vạch', ref: '7.15c' },
    { text: 'Có mechanical stop ở hai đầu đóng và mở', ref: '7.15e' },
    { text: 'Kiểu lug, lỗ bolt xuyên suốt, không phải lỗ thread', ref: '7.15a, 7.4d' },
  ],
  VC: [
    ARROW,
    { text: 'Lắp trên pipe nằm ngang; pipe đứng chỉ được khi dòng đi lên', ref: '7.13i' },
    { text: 'Đã tháo miếng chèn vận chuyển giữa đĩa và seat', ref: '13.0c' },
  ],
  VGL: [ARROW, { text: 'Flow đi từ dưới disc lên', ref: '7.12d' }, { text: 'Kiểu OS&Y, rising stem', ref: '7.12h' }],
  VG: [{ text: 'Gate valve chỉ được dùng khi COMPANY đã chấp thuận', ref: '7.14a' }],
  VN: [ARROW],
  VBI: [{ text: 'Đầu không dùng đã bịt hex solid plug SS316 hoặc cùng vật liệu với body', ref: '7.16c' }, LOCK],
  VNI: [{ text: 'Đầu không dùng đã bịt hex solid plug SS316 hoặc cùng vật liệu với body', ref: '7.16c' }],
  VD: [],
};

/** Áp dụng cho mọi van */
export const VALVE_COMMON: ValvePoint[] = [
  { text: 'Tag SS316 50 × 20 mm buộc bằng dây SS316 vào body, không buộc vào handwheel. Chữ dập cao ít nhất 6 mm: mã valve, số PO, item, ngày chế tạo', ref: '11.0b' },
  { text: 'Vặn ngược chiều kim đồng hồ là mở, thuận chiều là đóng', ref: '7.6g' },
  { text: 'Lever dài 95 tới 250 mm', ref: '7.6c' },
  { text: 'Chain wheel có dây phụ giữ khỏi rơi', ref: '7.6o' },
  { text: 'Không dùng valve size 1 1/4", 2 1/2", 3 1/2", 5" và 7"', ref: '7.1f' },
];

/** Bảng 7.6q: từ cỡ nào phải có hộp số. [rating, cỡ nhỏ nhất] */
export const GEAR_FROM: { type: ValveType; name: string; rows: [number[], number][] }[] = [
  { type: 'VB', name: 'Ball valve', rows: [[[150], 10], [[300], 8], [[600], 6], [[900], 4], [[1500, 2500], 3]] },
  { type: 'VW', name: 'Butterfly valve', rows: [[[150, 300, 600, 900, 1500, 2500], 6]] },
  { type: 'VG', name: 'Gate valve', rows: [[[150, 300], 12], [[600, 900, 1500, 2500], 6]] },
  { type: 'VGL', name: 'Globe valve', rows: [[[150, 300], 12], [[600, 900], 6], [[1500], 4], [[2500], 3]] },
];

export function needsGear(type: string, size: number, rating: number): boolean {
  const row = GEAR_FROM.find((g) => g.type === type)?.rows.find(([r]) => r.includes(rating));
  return Boolean(row && size >= row[1]);
}

/** Bulong thân van theo vật liệu thân, mục 8.6 */
export const BODY_BOLT: { body: string; match: RegExp; bolt: string; nace: string }[] = [
  { body: 'Carbon, alloy steel', match: /A105|WCB|WCC|CARBON/, bolt: 'A193-B7 / A194-2H', nace: 'A193-B7M / A194-2HM' },
  { body: 'LTCS', match: /LF2|LCB|LCC|LTCS/, bolt: 'A320-L7 / A194-7', nace: 'A320-L7M / A194-7M' },
  { body: 'Stainless steel', match: /316|CF8M|CF3M|SS/, bolt: 'A193-B8M CL.2 / A194-8M', nace: 'A193-B8M CL.2 / A194-8M' },
  { body: 'Duplex SS', match: /DUPLEX|DSS|F51|F53|F55|4A|5A|6A/, bolt: 'A320-L7 / A194-7', nace: 'A320-L7M / A194-7M' },
  { body: 'Ni-Al Bronze', match: /NI-AL|NAB|C958/, bolt: 'A193-B8M CL.2 / A194-8M', nace: 'A193-B8M CL.2 / A194-8M' },
];

export function bodyBolt(body: string, nace: boolean): string | undefined {
  const b = body.toUpperCase();
  const hit = /DUPLEX|DSS/.test(b) ? BODY_BOLT[3] : BODY_BOLT.find((x) => x.match.test(b));
  return hit && (nace ? hit.nace : hit.bolt);
}

/** Lỗ thông của van bi reduced bore, mục 7.11e */
export const REDUCED_PORT = '2 × 1.5; 3 × 2; 4 × 3; 6 × 4; 8 × 6; 10 × 8; 12 × 10; 14 × 10; 16 × 12; 18 × 14; 20 × 16; 24 × 20';
