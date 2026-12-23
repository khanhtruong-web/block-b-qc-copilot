/**
 * Lực siết phải đạt cho một mối bích. Nguồn duy nhất cho mọi màn hình: bảng kiểm trên ISO, tra cứu, báo cáo Excel.
 * Chọn bảng theo đúng điều kiện áp dụng ghi trong 50010-00: loại bích, loại gasket, mác bulong.
 */
import { cuniTorque, decimal, kitTorque, rubberTorque, STAINLESS_ROWS, tensionRow, torqueRow } from '@/data/bolting';
import { GRE_TORQUE_TABLE } from '@/data/project-standards';

export type FlangeKind = 'GRE' | 'CUNI' | 'STEEL';
export type GasketKind = 'METAL' | 'KIT' | 'RUBBER' | '';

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
}

export function torqueFor(q: TorqueInput): TorqueAnswer {
  if (q.kind === 'GRE') {
    const r = GRE_TORQUE_TABLE.find((x) => q.size >= Math.max(1, x.minIn) && q.size <= x.maxIn);
    const b = torqueRow('150#', q.size);
    return r
      ? { nm: r.recommendedNm, max: r.maxNm, initial: r.initialNm, step: r.incrementNm, bolts: b?.bolts, dia: b?.dia, note: 'Tăng từng bước theo thứ tự chéo, siết xong rà lại một vòng. Không vượt lực tối đa. Long-đền phẳng ở cả hai phía.', ref: '50006-00 tr. 25–26, 50010-00 tr. 45' }
      : { note: 'Bảng GRE không có cỡ này. Theo khuyến cáo của nhà sản xuất.', ref: '50006-00 tr. 26' };
  }
  if (q.gasket === 'KIT') {
    const k = kitTorque(q.rating, q.size);
    return k ? { nm: k.nm, bolts: k.bolts, dia: k.dia, note: 'Bảng Lamons cho gasket cách điện.', ref: '50010-00 tr. 47' } : { note: 'Bảng gasket cách điện không có cỡ này. Theo số của hãng gasket.', ref: '50010-00 tr. 45' };
  }
  if (q.kind === 'CUNI' && q.gasket !== 'METAL') {
    const c = cuniTorque(q.size);
    return c
      ? { nm: c.nm, bolts: torqueRow('150#', q.size)?.bolts, dia: c.dia, note: 'Gasket neoprene Full Face. Phía kia là bích GRE thì theo lực của GRE.', ref: 'Bảng Cu-Ni EEMUA 234 (GRE NOTE)' }
      : { note: 'Bảng Cu-Ni không có cỡ này.', ref: 'EEMUA 234' };
  }
  if (q.gasket === 'RUBBER') {
    const n = rubberTorque(q.rating, q.size);
    return {
      note: `Bảng App. 7 chỉ dùng cho gasket SPW và RTJ, không áp dụng cho gasket cao su.${n ? ` Tham khảo Inntot cho bích RF, gasket dưới 75 Shore A, bulong có bôi trơn: ${n} Nm.` : ''} Lấy số của hãng gasket.`,
      ref: '50010-00 tr. 45',
    };
  }
  const row = torqueRow(q.rating, q.size);
  const dia = q.boltDia || row?.dia;
  if (q.stainless && dia && decimal(dia) > 1.001) {
    const s = STAINLESS_ROWS.find((x) => Math.abs(decimal(x.dia) - decimal(dia)) < 0.01);
    return s
      ? { nm: s.nm, bolts: row?.bolts, dia: s.dia, tension: { tool: s.tool, p1: s.p1, p2: s.p2 }, note: 'Bulong B8M / B8T CL.2 lớn hơn 1" dùng bảng riêng, thấp hơn bảng của B7.', ref: '50010-00 tr. 44, 57' }
      : { bolts: row?.bolts, dia, note: `Bulong B8M / B8T CL.2 cỡ ${dia}" không có trong bảng. Yêu cầu nhà thầu trình bolt load calculation.`, ref: '50010-00 tr. 44' };
  }
  if (!row) return { note: 'Bảng App. 7 không có cỡ và rating này. Theo Flange Database đã duyệt.', ref: '50010-00 App. 7' };
  const t = decimal(row.dia) >= 1 ? tensionRow(q.rating, q.size) : undefined;
  return {
    nm: row.nm,
    initial: Math.round(row.nm * 0.3),
    bolts: row.bolts,
    dia: row.dia,
    tension: t && { tool: t.tool, p1: t.p1, p2: t.p2 },
    note: 'Gasket SPW hoặc RTJ, bulong có phủ, không bôi trơn. Siết 30%, 60%, 100% rồi rà lại một vòng.',
    ref: t ? '50010-00 App. 7, App. 12' : '50010-00 App. 7',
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
