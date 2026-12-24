/**
 * Lực siết phải đạt cho một mối flange. Nguồn duy nhất cho mọi màn hình: bảng kiểm trên ISO, tra cứu, đối chiếu 50010-00, báo cáo Excel.
 * Chọn bảng theo đúng điều kiện áp dụng ghi trong PQ-CPC0-CNS-PCD-MPC-50010-00 Rev N02: loại flange, loại gasket, mác bulong.
 * Mối FF–RF gasket cao su theo bảng của hãng gasket KUKIL INNTOT (50010-00 tr. 45 NOTE: gasket cao su lấy số của hãng).
 */
import { cuniTorque, decimal, kitTorque, PROJECT_SHORE, rubberTorque, RUBBER_DOC, STAINLESS_ROWS, tensionRow, torqueRow } from '@/data/bolting';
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
  /** mặt flange phía kia; RF với gasket cao su thì dùng bảng của hãng gasket */
  mate?: 'FF' | 'RF';
  /** GRE ghép với Cu-Ni: lực theo GRE, nhắc không dùng số của Cu-Ni */
  against?: 'CUNI';
  /** ISO không cho biết flange phía kia: nằm ở ISO khác, ở thiết bị hoặc ở valve không có trong bảng vật tư */
  open?: boolean;
  /** độ cứng gasket cao su, Shore A */
  shore?: number;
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
  /** điều dễ nhầm, phải thấy ngay cạnh con số */
  warn?: string;
  /** số phải dùng thay nếu mặt flange phía kia khác với ISO */
  other?: { nm: number; max?: number; text: string };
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

  if (q.gasket === 'RUBBER' && q.mate === 'RF') {
    const shore = q.shore ?? PROJECT_SHORE;
    const nm = rubberTorque(rating, q.size, shore);
    const b = torqueRow(rating, q.size);
    const ff = q.kind === 'GRE' ? GRE_TORQUE_TABLE.find((x) => q.size >= Math.max(1, x.minIn) && q.size <= x.maxIn) : undefined;
    const proc: BoltProcedureRef = {
      docNo: RUBBER_DOC,
      rev: '',
      tableKind: 'RUBBER',
      tableTitle: `LỰC SIẾT ${q.kind === 'GRE' ? 'GRE FF – RF' : q.kind === 'CUNI' ? 'Cu-Ni FF – RF' : 'FLANGE RF'}, GASKET CAO SU`,
      appendix: 'KUKIL INNTOT',
      page: 45,
      rating,
      size: q.size,
      dia: q.boltDia || b?.dia,
    };
    const ref = 'KUKIL INNTOT Rubber Gasket Torque Table (RF), 50010-00 tr. 45 NOTE';
    return nm === undefined
      ? { note: 'Bảng KUKIL INNTOT không có size hoặc rating này (chỉ 150#, 300#, tới 24"). Lấy số của hãng gasket.', ref, proc }
      : {
          nm,
          bolts: b?.bolts,
          dia: b?.dia,
          note: `Gasket cao su ${shore < 75 ? 'dưới' : 'từ'} 75 Shore A, mặt RF. Bảng tính cho bolt có bôi trơn, hệ số ma sát 0.16. Siết chéo từng bước rồi rà lại một vòng.`,
          warn: ff && `Mối FF–RF: không dùng lực ${ff.recommendedNm} Nm của bảng GRE FF–FF`,
          other: ff && { nm: ff.recommendedNm, max: ff.maxNm, text: `Nếu cả hai phía đều là FF: ${ff.recommendedNm} Nm, tối đa ${ff.maxNm} Nm (bảng GRE)` },
          ref,
          proc,
        };
  }

  if (q.kind === 'GRE') {
    const r = GRE_TORQUE_TABLE.find((x) => q.size >= Math.max(1, x.minIn) && q.size <= x.maxIn);
    const b = torqueRow('150#', q.size);
    const rf = rubberTorque(rating, q.size, q.shore);
    const cu = q.against === 'CUNI' ? cuniTorque(q.size) : undefined;
    const proc: BoltProcedureRef = {
      docNo: BOLT_DOC_NO,
      rev: BOLT_DOC_REV,
      tableKind: 'GRE',
      tableTitle: 'RECOMMENDED BOLT TORQUE FOR GRE FLANGES (FF – FF)',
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
          note: 'Tăng từng bước theo thứ tự chéo, siết xong rà lại một vòng. Không vượt lực tối đa. Flat washer ở cả hai phía.',
          warn: cu && cu.nm > r.recommendedNm ? `Một phía là flange GRE: không dùng lực ${cu.nm} Nm của flange Cu-Ni` : undefined,
          other: !q.open || rf === undefined ? undefined : { nm: rf, text: `Nếu flange phía kia là RF: ${rf} Nm (bảng KUKIL INNTOT)` },
          ref: '50010-00 tr. 45, 50006-00 tr. 25–26',
          proc,
        }
      : {
          note: 'Bảng GRE không có size này. Theo khuyến cáo của nhà sản xuất (50010-00 tr. 45 NOTE).',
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
      ? { nm: k.nm, bolts: k.bolts, dia: k.dia, note: 'Bảng Lamons cho insulation kit.', ref: '50010-00 tr. 47', proc }
      : { note: 'Bảng insulation kit không có size này. Theo số của hãng gasket (50010-00 tr. 45 NOTE).', ref: '50010-00 tr. 45, 47', proc };
  }

  if (q.kind === 'CUNI' && q.gasket !== 'METAL') {
    const c = cuniTorque(q.size);
    const g = GRE_TORQUE_TABLE.find((x) => q.size >= Math.max(1, x.minIn) && q.size <= x.maxIn);
    const proc: BoltProcedureRef = {
      docNo: BOLT_DOC_NO,
      rev: BOLT_DOC_REV,
      tableKind: 'CUNI',
      tableTitle: 'LỰC SIẾT FLANGE Cu-Ni 90/10, GASKET NEOPRENE FF (EEMUA 234)',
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
          note: 'Gasket neoprene Full Face, bolt B8M/B8T CL.2 không bôi trơn.',
          other: q.open && g && g.recommendedNm < c.nm ? { nm: g.recommendedNm, max: g.maxNm, text: `Nếu flange phía kia là GRE: ${g.recommendedNm} Nm, tối đa ${g.maxNm} Nm` } : undefined,
          ref: '50010-00 tr. 45 & EEMUA 234',
          proc,
        }
      : { note: 'Bảng Cu-Ni không có size này. Đối chiếu khuyến cáo hãng theo 50010-00 tr. 45.', ref: '50010-00 tr. 45 & EEMUA 234', proc };
  }

  if (q.gasket === 'RUBBER') {
    return {
      note: 'App. 7 chỉ dùng cho gasket SPW và RTJ. Flange FF với gasket cao su Full Face: lấy số của hãng gasket.',
      ref: '50010-00 tr. 45 NOTE',
      proc: {
        docNo: BOLT_DOC_NO,
        rev: BOLT_DOC_REV,
        tableKind: 'RUBBER',
        tableTitle: 'GASKET CAO SU: BẢNG CỦA HÃNG CHO FLANGE RF, CHỈ ĐỂ THAM KHẢO',
        appendix: '50010-00 (tr. 45 NOTE)',
        page: 45,
        rating,
        size: q.size,
        dia: q.boltDia,
      },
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
          note: 'Bolt B8M / B8T CL.2 lớn hơn 1" dùng bảng riêng, thấp hơn bảng của B7.',
          ref: '50010-00 tr. 44, 57',
          proc,
        }
      : {
          bolts: row?.bolts,
          dia,
          note: `Bolt B8M / B8T CL.2 size ${dia}" không có trong bảng. Yêu cầu nhà thầu trình bolt load calculation.`,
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
      note: 'Bảng App. 7 không có size và rating này. Theo Flange Database đã duyệt.',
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
    note: 'Gasket SPW hoặc RTJ, bolt có phủ, không bôi trơn. Siết 30%, 60%, 100% rồi rà lại một vòng.',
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
