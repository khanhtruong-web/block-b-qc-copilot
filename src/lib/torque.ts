/**
 * Lực siết phải đạt cho một mối bích. Nguồn duy nhất cho mọi màn hình: bảng kiểm trên ISO, tra cứu, đối chiếu 50010-00, báo cáo Excel.
 * Chọn bảng theo đúng điều kiện áp dụng ghi trong PQ-CPC0-CNS-PCD-MPC-50010-00 Rev N02: loại bích, loại gasket, mác bulong.
 */
import { cuniTorque, decimal, kitTorque, rubberTorque, STAINLESS_ROWS, tensionRow, torqueRow } from '@/data/bolting';
import { GRE_TORQUE_TABLE } from '@/data/project-standards';

export const BOLT_DOC_NO = 'PQ-CPC0-CNS-PCD-MPC-50010-00';
export const BOLT_DOC_REV = 'N02';
export const BOLT_DOC_TITLE = 'Flange Management Procedure & Bolt Tightening Procedure';

export type FlangeKind = 'GRE' | 'CUNI' | 'STEEL';
export type GasketKind = 'METAL' | 'KIT' | 'RUBBER' | '';
export type BoltTableKind = 'GRE' | 'KIT' | 'CUNI' | 'RUBBER' | 'STAINLESS_GT1' | 'APP7_A' | 'APP7_B';

export interface BoltProcedureRef {
  docNo: string;
  rev: string;
  tableKind: BoltTableKind;
  tableTitle: string;
  appendix: string;
  /** Số trang chính xác trong PDF PQ-CPC0-CNS-PCD-MPC-50010-00 Rev N02 */
  page: number;
  /** Số trang Appendix 12 Tensioner nếu áp dụng */
  tensionPage?: number;
  rating: string;
  size: number;
  dia?: string;
}

export interface TorqueInput {
  kind: FlangeKind;
  size: number;
  /** '150#' … '2500#' */
  rating: string;
  gasket: GasketKind;
  /** B8M hoặc B8T CL.2 */
  stainless: boolean;
  /** đường kính bulong theo BOM, nếu biết */
  boltDia?: string;
}

export interface TorqueAnswer {
  /** không có số nghĩa là tài liệu dự án không cho số ở trường hợp này */
  nm?: number;
  max?: number;
  initial?: number;
  step?: number;
  tension?: { tool: string; p1: number; p2: number };
  bolts?: number;
  dia?: string;
  note: string;
  ref: string;
  proc: BoltProcedureRef;
}

function app7Page(rating: string, seriesB: boolean): number {
  if (seriesB) return 43;
  const r = rating.replace('#', '');
  if (r === '150' || r === '300') return 40;
  if (r === '600' || r === '900') return 41;
  return 42;
}

function app12Page(rating: string, size: number, seriesB: boolean): number {
  if (seriesB) return 56;
  const r = rating.replace('#', '');
  if (r === '150') return 53;
  if (r === '300') return size >= 40 ? 54 : 53;
  if (r === '600') return 54;
  if (r === '900') return size >= 28 ? 55 : 54;
  return 55;
}

export function torqueFor(q: TorqueInput): TorqueAnswer {
  const rating = q.rating || '150#';

  if (q.kind === 'GRE') {
    const r = GRE_TORQUE_TABLE.find((x) => q.size >= Math.max(1, x.minIn) && q.size <= x.maxIn);
    const b = torqueRow('150#', q.size);
    const proc: BoltProcedureRef = {
      docNo: BOLT_DOC_NO,
      rev: BOLT_DOC_REV,
      tableKind: 'GRE',
      tableTitle: 'RECOMMENDED BOLT TORQUE FOR GRE FLANGES',
      appendix: 'App. 7 (tr. 45) & 50006-00 (tr. 26)',
      page: 45,
      rating: '150#',
      size: q.size,
      dia: q.boltDia || b?.dia,
    };
    return r
      ? {
          nm: r.recommendedNm,
          max: r.maxNm,
          initial: r.initialNm,
          step: r.incrementNm,
          bolts: b?.bolts,
          dia: b?.dia,
          note: 'Tăng từng bước theo thứ tự chéo, siết xong rà lại một vòng. Không vượt lực tối đa. Long-đền phẳng ở cả hai phía.',
          ref: '50010-00 tr. 45, 50006-00 tr. 25–26',
          proc,
        }
      : {
          note: 'Bảng GRE không có cỡ này. Theo khuyến cáo của nhà sản xuất (50010-00 tr. 45 NOTE).',
          ref: '50010-00 tr. 45, 50006-00 tr. 26',
          proc,
        };
  }

  if (q.gasket === 'KIT') {
    const k = kitTorque(rating, q.size);
    const proc: BoltProcedureRef = {
      docNo: BOLT_DOC_NO,
      rev: BOLT_DOC_REV,
      tableKind: 'KIT',
      tableTitle: `RECOMMENDED TORQUE VALUE FOR INSULATION KITS (Lamons) — ${rating}`,
      appendix: 'App. 7 (tr. 47)',
      page: 47,
      rating,
      size: q.size,
      dia: k?.dia || q.boltDia,
    };
    return k
      ? { nm: k.nm, bolts: k.bolts, dia: k.dia, note: 'Bảng Lamons cho gasket cách điện (Insulation Kits).', ref: '50010-00 tr. 47', proc }
      : { note: 'Bảng gasket cách điện không có cỡ này. Theo số của hãng gasket (50010-00 tr. 45 NOTE).', ref: '50010-00 tr. 45, 47', proc };
  }

  if (q.kind === 'CUNI' && q.gasket !== 'METAL') {
    const c = cuniTorque(q.size);
    const proc: BoltProcedureRef = {
      docNo: BOLT_DOC_NO,
      rev: BOLT_DOC_REV,
      tableKind: 'CUNI',
      tableTitle: 'BẢNG LỰC SIẾT BÍCH Cu-Ni 90/10 — GASKET NEOPRENE FF (EEMUA 234)',
      appendix: '50010-00 (tr. 45 NOTE) & EEMUA 234',
      page: 45,
      rating: '150#',
      size: q.size,
      dia: c?.dia || q.boltDia,
    };
    return c
      ? {
          nm: c.nm,
          bolts: torqueRow('150#', q.size)?.bolts,
          dia: c.dia,
          note: 'Gasket neoprene Full Face, bulong B8M/B8T CL.2 không bôi trơn. Nếu phía kia là bích GRE thì áp lực siết thấp hơn của GRE.',
          ref: '50010-00 tr. 45 & EEMUA 234',
          proc,
        }
      : { note: 'Bảng Cu-Ni không có cỡ này. Đối chiếu khuyến cáo hãng theo 50010-00 tr. 45.', ref: '50010-00 tr. 45 & EEMUA 234', proc };
  }

  if (q.gasket === 'RUBBER') {
    const n = rubberTorque(rating, q.size);
    const proc: BoltProcedureRef = {
      docNo: BOLT_DOC_NO,
      rev: BOLT_DOC_REV,
      tableKind: 'RUBBER',
      tableTitle: 'LỰC SIẾT THAM KHẢO GASKET CAO SU (SHORE A < 75, FLANGE RF)',
      appendix: '50010-00 (tr. 45 NOTE)',
      page: 45,
      rating,
      size: q.size,
      dia: q.boltDia,
    };
    return {
      note: `Bảng App. 7 chỉ dùng cho gasket SPW và RTJ, không áp dụng cho gasket cao su.${n ? ` Tham khảo Inntot cho bích RF, gasket dưới 75 Shore A, bulong có bôi trơn: ${n} Nm.` : ''} Lấy số của hãng gasket.`,
      ref: '50010-00 tr. 45',
      proc,
    };
  }

  const row = torqueRow(rating, q.size);
  const dia = q.boltDia || row?.dia;
  const seriesB = q.size >= 26 && ['150#', '300#', '600#'].includes(rating);

  if (q.stainless && dia && decimal(dia) > 1.001) {
    const s = STAINLESS_ROWS.find((x) => Math.abs(decimal(x.dia) - decimal(dia)) < 0.01);
    const proc: BoltProcedureRef = {
      docNo: BOLT_DOC_NO,
      rev: BOLT_DOC_REV,
      tableKind: 'STAINLESS_GT1',
      tableTitle: 'APPENDIX 7 & 12 — ASTM A193 GR.B8M / B8T CL.2 (Size > 1")',
      appendix: 'App. 7 (tr. 44) & App. 12 (tr. 57)',
      page: 44,
      tensionPage: 57,
      rating,
      size: q.size,
      dia,
    };
    return s
      ? {
          nm: s.nm,
          bolts: row?.bolts,
          dia: s.dia,
          tension: { tool: s.tool, p1: s.p1, p2: s.p2 },
          note: 'Bulong B8M / B8T CL.2 lớn hơn 1" dùng bảng riêng, thấp hơn bảng của B7.',
          ref: '50010-00 tr. 44, 57',
          proc,
        }
      : {
          bolts: row?.bolts,
          dia,
          note: `Bulong B8M / B8T CL.2 cỡ ${dia}" không có trong bảng. Yêu cầu nhà thầu trình bolt load calculation.`,
          ref: '50010-00 tr. 44',
          proc,
        };
  }

  const p7 = app7Page(rating, seriesB);
  const t = row && decimal(row.dia) >= 1 ? tensionRow(rating, q.size) : undefined;
  const p12 = t ? app12Page(rating, q.size, seriesB) : undefined;
  const proc: BoltProcedureRef = {
    docNo: BOLT_DOC_NO,
    rev: BOLT_DOC_REV,
    tableKind: seriesB ? 'APP7_B' : 'APP7_A',
    tableTitle: `APPENDIX 7: BOLT TORQUE VALUE — ${seriesB ? 'ASME B16.47B' : 'ANSI B16.5 / B16.47A'} · CLASS ${rating}`,
    appendix: p12 ? `App. 7 (tr. ${p7}) & App. 12 (tr. ${p12})` : `App. 7 (tr. ${p7})`,
    page: p7,
    tensionPage: p12,
    rating,
    size: q.size,
    dia,
  };

  if (!row) {
    return {
      note: 'Bảng App. 7 không có cỡ và rating này. Theo Flange Database đã duyệt.',
      ref: `50010-00 App. 7 (tr. ${p7})`,
      proc,
    };
  }

  return {
    nm: row.nm,
    initial: Math.round(row.nm * 0.3),
    bolts: row.bolts,
    dia: row.dia,
    tension: t && { tool: t.tool, p1: t.p1, p2: t.p2 },
    note: 'Gasket SPW hoặc RTJ, bulong có phủ, không bôi trơn. Siết 30%, 60%, 100% rồi rà lại một vòng.',
    ref: p12 ? `50010-00 App. 7 (tr. ${p7}), App. 12 (tr. ${p12})` : `50010-00 App. 7 (tr. ${p7})`,
    proc,
  };
}

/** Viết gọn trên một dòng */
export function torqueLine(a: TorqueAnswer): string {
  if (a.nm === undefined) return a.note;
  const parts = [`${a.nm} Nm${a.max ? ` (tối đa ${a.max} Nm)` : ''}`];
  if (a.max && a.initial && a.step) parts.push(`bắt đầu ${a.initial} Nm, mỗi bước +${a.step} Nm`);
  if (a.tension) parts.push(`hoặc tensioner ${a.tension.tool}: P1 ${a.tension.p1} bar, P2 ${a.tension.p2} bar`);
  return parts.join('; ');
}
