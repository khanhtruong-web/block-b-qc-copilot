/** Danh sách đi dọc ống của một tờ ISO: thứ quan trọng đi từng cái, mối nối và phụ kiện gom theo nhóm */
import { KEY_KINDS, Phase } from '@/lib/iso-checks';
import { IsoSheet, IsoSpot, SpotKind } from '@/lib/iso-parser';
import { isKey } from '@/lib/progress';
import { routeOrder } from '@/lib/route';

/** Dấu xác nhận bản in, lưu chung kho với các vị trí của ISO */
export const PRINT = '@PRINT';
export const PRINT_OK = 'rev';

export interface WalkGroup {
  key: string;
  kind: SpotKind;
  title: string;
  text: string;
  spots: IsoSpot[];
}

/** Phải bấm riêng, không nằm trong “còn lại đạt hết” */
export const MUST_LOOK: SpotKind[] = ['REMOVE', 'NOTEST', 'LIMIT'];

const SPECIAL = /STRAINER|ORIFICE|NOZZLE|BLIND FLANGE|SPECTACLE/;

function isSingle(s: IsoSpot, sheet: IsoSheet): boolean {
  if (s.kind === 'JOINT') return false;
  if (s.kind !== 'ITEM') return KEY_KINDS.includes(s.kind);
  return Boolean(s.tag) || s.refs.some((n) => SPECIAL.test(sheet.bom.find((r) => r.pt === n)?.desc.toUpperCase() ?? ''));
}

const range = (list: IsoSpot[]): string => {
  const n = list.map((s) => Number(s.tag)).filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  return n.length > 1 ? `${n[0]} đến ${n[n.length - 1]}` : n.length ? String(n[0]) : '';
};

export function byRoute(sheet: IsoSheet): (a: IsoSpot, b: IsoSpot) => number {
  const o = routeOrder(sheet);
  return (a, b) => (o.get(a.id) ?? 1e6) - (o.get(b.id) ?? 1e6) || a.id.localeCompare(b.id, 'en', { numeric: true });
}

/** Một dòng trong danh sách. also: chi tiết trên hình của chính thứ phải tháo, tick một lần cho cả hai */
export interface WalkItem {
  spot: IsoSpot;
  also: IsoSpot[];
}

/** Vị trí ngoài cờ đỏ: gói test khác kiểm, ở đây chỉ để tra */
export const beyondOf = (sheet: IsoSheet): IsoSpot[] => sheet.spots.filter((s) => s.out && KEY_KINDS.includes(s.kind)).sort(byRoute(sheet));

export function walkOf(sheet: IsoSheet, phase: Phase): { singles: WalkItem[]; groups: WalkGroup[] } {
  const key = sheet.spots.filter(isKey).sort(byRoute(sheet));
  const rest = key.filter((s) => !isSingle(s, sheet));
  const p02 = phase === 'P02';
  const bond = rest.filter((s) => s.kind === 'JOINT' && /^(SJ|FJ|FFJ)$/.test(s.jointType ?? ''));
  const weld = rest.filter((s) => s.kind === 'JOINT' && !bond.includes(s));
  const fit = rest.filter((s) => s.kind === 'ITEM');
  const groups: WalkGroup[] = [
    { key: 'bond', kind: 'JOINT' as const, title: `${bond.length} bonded joint`, text: `Joint ${range(bond)}. ${p02 ? 'Kín keo, không nứt, thẳng tâm, có hồ sơ bonding' : 'Không rò rỉ, đã phủ keo chống cháy nếu là line A12'}`, spots: bond },
    { key: 'weld', kind: 'JOINT' as const, title: `${weld.length} weld`, text: `Joint ${range(weld)}. ${p02 ? 'Đạt visual, có hồ sơ NDE' : 'Không rò rỉ, không hư hại'}`, spots: weld },
    { key: 'fit', kind: 'ITEM' as const, title: `${fit.length} fitting`, text: p02 ? 'Tee, Elbow, Reducer đúng loại, đúng size, đúng hướng' : 'Tee, Elbow, Reducer còn nguyên, đã touch-up', spots: fit },
  ].filter((g) => g.spots.length);
  const alone = key.filter((s) => isSingle(s, sheet));
  const mateOf = new Map(alone.filter((s) => s.kind === 'REMOVE' && s.mate).map((s) => [s.mate!, s.id]));
  const singles = alone
    .filter((s) => !(s.kind === 'ITEM' && mateOf.has(s.id)))
    .map((spot) => ({ spot, also: spot.kind === 'REMOVE' ? alone.filter((x) => x.kind === 'ITEM' && x.id === spot.mate) : [] }));
  return { singles, groups };
}

const flat = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Gõ số in trên bản giấy: 93552, FLJ-04, VB-80044, F8 G13, mối 12 */
export function findSpots(sheet: IsoSheet, q: string): IsoSpot[] {
  const joint = q.trim().match(/^(?:m[oốôộ]i?\s*)?(\d{1,3}[A-Z]?)$/i)?.[1]?.toUpperCase();
  const n = flat(q);
  if (!n) return [];
  return sheet.spots
    .filter((s) => KEY_KINDS.includes(s.kind))
    .filter((s) => (joint && s.kind === 'JOINT' ? s.tag === joint : s.kind !== 'JOINT' && flat(`${s.tag ?? ''} ${s.lines.join(' ')} ${s.title}`).includes(n)))
    .sort(byRoute(sheet));
}
