/** Vật tư tại từng vị trí ISO có đúng tài liệu chuẩn không: support ↔ 00003-00, van/gasket/bulong/bích ↔ 00002-00, P&ID */
import { PackContext, flangeFacts, flangeRefs, inch, isGreRow, lineRecord, supportItems } from '@/lib/iso-checks';
import type { BomRow, FieldKey, IsoSheet, IsoSpot, TitleField } from '@/lib/iso-parser';
import { SpecVerdict, checkBolt, checkFlange, checkGasket, checkValve, classOfLine, classOfRow } from '@/lib/piping-class';
import { verifySupport } from '@/lib/support-standard';

export interface SpecGroup {
  kind: 'SUPPORT' | 'VALVE' | 'GASKET' | 'BOLT' | 'FLANGE';
  /** dòng BOM */
  pt: number;
  name: string;
  /** tài liệu chứa trang dẫn trong list */
  doc: 'SUP' | 'PMS';
  list: SpecVerdict[];
}

const faceIn = (d: string) => (/\bRTJ\b/.test(d) ? 'RTJ' : /\bRF\b/.test(d) ? 'RF' : /\bFF\b/.test(d) ? 'FF' : '');

/** Mặt bích của các chi tiết ghép tại mối: bích trong callout và van, orifice sát bên cùng cỡ */
function facesAt(spot: IsoSpot, sheet: IsoSheet, size: number): { faces: string[]; other?: string } {
  const own = flangeRefs(spot, sheet).own.find((r) => r.cat === 'FLANGES');
  const faces = new Set<string>();
  // Callout chỉ có G/B: bích phía này nằm ở van hoặc ống kế bên. Tuyến GRE toàn bích FF.
  if (own) faces.add(faceIn(own.desc.toUpperCase()));
  else if (sheet.bom.some((r) => r.cat === 'FLANGES' && isGreRow(r))) faces.add('FF');
  let other: string | undefined;
  if (spot.at) {
    const [x, y] = spot.at;
    const near = sheet.spots
      .filter((s) => (s.kind === 'VALVE' || s.kind === 'ITEM' || s.kind === 'REMOVE') && s.at)
      .map((s) => ({ s, d: Math.hypot(s.at![0] - x, s.at![1] - y) }))
      .filter((o) => o.d < 34)
      .sort((a, b) => a.d - b.d);
    for (const { s } of near) {
      const row = s.refs.map((n) => sheet.bom.find((r) => r.pt === n)).find((r) => r && (r.cat === 'VALVES' || r.cat === 'INSTRUMENTS') && Math.abs(inch(r.ns) - size) < 0.05);
      const f = row && faceIn(row.desc.toUpperCase());
      if (f) {
        faces.add(f);
        other = s.tag ?? s.title;
        break;
      }
    }
  }
  faces.delete('');
  return { faces: [...faces], other };
}

const short = (r: BomRow) => `PT ${r.pt}: ${r.desc.slice(0, 80)}${r.desc.length > 80 ? '…' : ''} (${r.ns}")`;

export function specGroups(spot: IsoSpot, sheet: IsoSheet, ctx: PackContext): SpecGroup[] {
  const { sup, pms } = ctx.std;
  if (spot.kind === 'SUPPORT') {
    const line = lineRecord(sheet.lineNo, ctx);
    const pipe = [...new Set(sheet.bom.filter((r) => r.cat === 'PIPE').map((r) => r.ns))];
    const stress = sheet.fields?.find((f) => f.key === 'stress')?.value === 'YES' || line?.stressCritical;
    const ori = spot.lines.find((l) => /ORI/i.test(l))?.replace(/^ORI\s*=?-?\s*/i, '');
    return supportItems(spot, sheet).map(({ row, item }) => ({
      kind: 'SUPPORT' as const,
      pt: row.pt,
      name: short(row),
      doc: 'SUP' as const,
      list: item
        ? verifySupport(item, { std: sup, pipeClass: classOfLine(sheet.lineNo), pipeSizes: pipe, note: spot.lines.join(' '), stressCritical: stress, ori }).map((v) => ({ ...v, page: v.level === 'OK' || v.level === 'WARN' ? sup?.index[item.std]?.pages[0] : undefined }))
        : [{ level: 'INFO' as const, text: 'Không đọc được mã loại support trong mô tả ISO' }],
    }));
  }
  if (spot.kind === 'VALVE') {
    const pid = spot.tag ? ctx.valveTypes.get(spot.tag.replace(/^CPPT-/, '')) : undefined;
    return spot.refs
      .map((n) => sheet.bom.find((r) => r.pt === n))
      .filter((r): r is BomRow => r?.cat === 'VALVES')
      .map((row) => ({ kind: 'VALVE' as const, pt: row.pt, name: short(row), doc: 'PMS' as const, list: checkValve(row, pms, classOfRow(row, sheet.lineNo), pid?.code) }))
      .filter((g) => g.list.length);
  }
  const out: SpecGroup[] = [];
  const put = (kind: SpecGroup['kind'], row: BomRow, list: SpecVerdict[]) => list.length && out.push({ kind, pt: row.pt, name: short(row), doc: 'PMS', list });
  if (spot.kind === 'FLANGE') {
    const facts = flangeFacts(spot, sheet, ctx);
    const { own, borrowed } = flangeRefs(spot, sheet);
    const { faces, other } = facesAt(spot, sheet, facts.size);
    for (const r of [...own, ...borrowed]) {
      const cls = classOfRow(r, sheet.lineNo);
      if (r.cat === 'GASKETS') put('GASKET', r, checkGasket(r, pms, cls, faces).map((v) => (other && /ghép RF với FF/.test(v.text) ? { ...v, detail: `${other} là mặt RF, flange của pipe là FF. ${v.detail ?? ''}`.trim() } : v)));
      if (r.cat === 'BOLTS') put('BOLT', r, checkBolt(r, pms, cls, facts.size, facts.gre));
      if (r.cat === 'FLANGES') put('FLANGE', r, checkFlange(r, pms, cls));
    }
  }
  if (spot.kind === 'ITEM')
    for (const n of spot.refs) {
      const r = sheet.bom.find((b) => b.pt === n);
      if (r?.cat === 'FLANGES') put('FLANGE', r, checkFlange(r, pms, classOfRow(r, sheet.lineNo)));
    }
  return out;
}

export interface FieldVerdict extends SpecVerdict {
  key: FieldKey;
  field: TitleField;
}

/** Từng ô khung tên ISO so với line list và piping class */
export function fieldChecks(sheet: IsoSheet, ctx: PackContext): FieldVerdict[] {
  const line = lineRecord(sheet.lineNo, ctx);
  const cls = ctx.std.pms?.classes[classOfLine(sheet.lineNo)];
  const out: FieldVerdict[] = [];
  const num = (s: string) => (/^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null);
  for (const field of sheet.fields ?? []) {
    const add = (v: SpecVerdict) => out.push({ ...v, key: field.key, field });
    const compare = (want: number | string | null | undefined, unit = '') => {
      if (want === null || want === undefined || want === '') return;
      const same = typeof want === 'number' ? num(field.value) !== null && Math.abs(num(field.value)! - want) < 0.05 : want.toUpperCase() === field.value.toUpperCase();
      add({ level: same ? 'OK' : 'NG', text: same ? `Khớp line list: ${want}${unit}` : `${field.label}: ISO ghi ${field.value}, line list ghi ${want}${unit}`, page: line?.sourcePage });
    };
    const v = num(field.value);
    if (field.key === 'dp') {
      compare(line?.designPressureBarg, ' barg');
      if (cls && v !== null && cls.maxBarg) add(v <= cls.maxBarg + 0.05 ? { level: 'OK', text: `Class ${cls.code} chịu tới ${cls.maxBarg} barg` } : { level: 'NG', text: `Áp suất thiết kế ${v} barg vượt giới hạn ${cls.maxBarg} barg của class ${cls.code}` });
    }
    if (field.key === 'tp') {
      compare(line?.testPressureBarg, ' barg');
      const max = Number(cls?.hydrotest.match(/^[\d.]+/)?.[0] ?? 0);
      if (max && v !== null) add(v <= max + 0.05 ? { level: 'OK', text: `Class ${cls!.code} cho thử thuỷ lực tới ${max} barg` } : { level: 'NG', text: `Áp suất thử ${v} barg cao hơn ${max} barg của class ${cls!.code}` });
    }
    if (field.key === 'tmax') compare(line?.designTempMaxC, ' °C');
    if (field.key === 'tmin') compare(line?.designTempMinC, ' °C');
    if (field.key === 'op') compare(line?.operatingPressureBarg, ' barg');
    if (field.key === 'medium') compare(line?.testMedium);
    if (field.key === 'paint') compare(line?.paintingCode);
    if (field.key === 'pwht') compare(line?.pwht);
    if (field.key === 'ndt') compare(line?.ndt);
  }
  return out;
}
