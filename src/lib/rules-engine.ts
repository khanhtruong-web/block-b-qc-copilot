import {
  A12_FIRE_KIT_TABLE,
  GRE_TORQUE_TABLE,
  METALLIC_TORQUE_TABLE,
  TENSIONING_ATLAS_COPCO_SAMPLE,
} from '@/data/project-standards';
import {
  ChecksheetClauseDefinition,
  JuniorTrapAlert,
  TestPackData,
} from '@/types/qc';

export function parseSizeToNumber(sizeStr: string): number {
  const s = (sizeStr || '').replace(/"/g, '').trim();
  if (!s) return 0;
  if (s.includes(' ')) {
    const [whole, frac] = s.split(/\s+/);
    const [n, d] = frac.split('/');
    return Number(whole) + (d ? Number(n) / Number(d) : 0);
  }
  if (s.includes('/')) {
    const [n, d] = s.split('/');
    return d ? Number(n) / Number(d) : 0;
  }
  return Number(s) || 0;
}

export interface TorqueRecommendation {
  method: 'HAND_TORQUE' | 'HYDRAULIC_TORQUE_OR_TENSION' | 'HYDRAULIC_TENSIONING_REQUIRED';
  methodLabelVi: string;
  isGre: boolean;
  initialTorqueNm: number | null;
  incrementNm: number | null;
  recommendedTorqueNm: number | null;
  maxTorqueNm: number | null;
  tensionerPass1Bar: number | null;
  tensionerPass2Bar: number | null;
  tensionerPiston: string | null;
  boltSize: string;
  numBolts: number | null;
  lubricantRuleVi: string;
  washerAndAlignmentVi: string;
  sourceRef: string;
}

export function getTorqueRecommendation(params: {
  sizeInch: string;
  rating: string;
  isGre: boolean;
  isHotOil?: boolean;
  tempC?: number;
}): TorqueRecommendation {
  const szNum = parseSizeToNumber(params.sizeInch);
  const ratingNorm = (params.rating || '150#').includes('#')
    ? (params.rating as '150#' | '300#' | '600#' | '900#' | '1500#' | '2500#')
    : (`${params.rating}#` as '150#' | '300#' | '600#' | '900#' | '1500#' | '2500#');

  const tempC = params.tempC ?? 74;
  const lubricantRuleVi =
    tempC <= 230
      ? 'Bulong phủ PTFE/Fluorocarbon (<= 230°C): SIẾT KHÔ (Without Lubricant).'
      : 'Nhiệt độ > 230°C: Dùng phủ Ceramic + mỡ chống kẹt (Anti-seize).';

  if (params.isGre) {
    const greRow =
      GRE_TORQUE_TABLE.find((r) => szNum >= r.minIn && szNum <= r.maxIn) ||
      GRE_TORQUE_TABLE[GRE_TORQUE_TABLE.length - 1];
    const metallicMatch = METALLIC_TORQUE_TABLE.find(
      (m) => m.rating === '150#' && Math.abs(parseSizeToNumber(m.flangeSize) - szNum) < 0.15
    );
    return {
      method: 'HAND_TORQUE',
      methodLabelVi: 'Cờ-lê lực tay (Hand Torque — Bích GRE cấm dùng súng/tensioner quá tải)',
      isGre: true,
      initialTorqueNm: greRow.initialNm,
      incrementNm: greRow.incrementNm,
      recommendedTorqueNm: greRow.recommendedNm,
      maxTorqueNm: greRow.maxNm,
      tensionerPass1Bar: null,
      tensionerPass2Bar: null,
      tensionerPiston: null,
      boltSize: metallicMatch?.boltSize || 'Theo BOM ISO',
      numBolts: metallicMatch?.numBolts || null,
      lubricantRuleVi,
      washerAndAlignmentVi:
        'BẮT BUỘC: Long-đền phẳng SS316 dưới cả đầu bulong & đai ốc; dùng ron Full Face 3.2mm (trừ vị trí spec Flat Ring); lỗ bulong nằm straddle (đối xứng trục). Tuyệt đối không siết quá Max Torque (' +
        greRow.maxNm +
        ' Nm)!',
      sourceRef: 'PQ-CPC0-CNS-PCD-MPC-50006-00 p.26 & 50010-00 p.45',
    };
  }

  const mRow =
    METALLIC_TORQUE_TABLE.find(
      (m) => m.rating === ratingNorm && Math.abs(parseSizeToNumber(m.flangeSize) - szNum) < 0.15
    ) ||
    METALLIC_TORQUE_TABLE.find((m) => Math.abs(parseSizeToNumber(m.flangeSize) - szNum) < 0.15);

  const boltDec = mRow?.boltSizeDecimal ?? (szNum >= 14 ? 1.0 : szNum >= 6 ? 0.75 : 0.625);
  const tensRow = TENSIONING_ATLAS_COPCO_SAMPLE.find(
    (t) => t.rating === ratingNorm && Math.abs(parseSizeToNumber(t.size) - szNum) < 0.2
  );

  let method: TorqueRecommendation['method'] = 'HAND_TORQUE';
  let methodLabelVi = 'Cờ-lê lực tay (Hand Torque — Bulong < 3/4")';

  if (params.isHotOil && boltDec >= 0.75) {
    method = 'HYDRAULIC_TENSIONING_REQUIRED';
    methodLabelVi = 'BẮT BUỘC Hydraulic Bolt Tensioning (Hệ Hot Oil với bulong >= 3/4")';
  } else if (boltDec >= 1.0) {
    method = 'HYDRAULIC_TENSIONING_REQUIRED';
    methodLabelVi = 'BẮT BUỘC Hydraulic Bolt Tensioning (Bulong >= 1" — Atlas Copco 50% ratio)';
  } else if (boltDec >= 0.75) {
    method = 'HYDRAULIC_TORQUE_OR_TENSION';
    methodLabelVi = 'Manual / Hydraulic Torque Wrench hoặc Pneumatic J-Gun (30% -> 60% -> 100%)';
  }

  return {
    method,
    methodLabelVi,
    isGre: false,
    initialTorqueNm: mRow ? Math.round(mRow.targetTorqueNm * 0.3) : null,
    incrementNm: mRow ? Math.round(mRow.targetTorqueNm * 0.3) : null,
    recommendedTorqueNm: mRow?.targetTorqueNm ?? null,
    maxTorqueNm: mRow ? Math.round(mRow.targetTorqueNm * 1.1) : null,
    tensionerPass1Bar: tensRow?.pass1Bar ?? null,
    tensionerPass2Bar: tensRow?.pass2Bar ?? null,
    tensionerPiston: tensRow?.piston ?? null,
    boltSize: mRow?.boltSize || 'Theo bảng 50010-00',
    numBolts: mRow?.numBolts ?? null,
    lubricantRuleVi,
    washerAndAlignmentVi:
      'Siết tuần tự 30% -> 60% -> 100% theo sơ đồ sao ASME PCC-1 (Appendix 1) + 2 vòng rà lại 100%. Nhô ren >= 6mm (hoặc >= 1xD cho Tensioner). Lỗ bulong straddle.',
    sourceRef: 'PQ-CPC0-CNS-PCD-MPC-50010-00 App. 7 & App. 12',
  };
}

export function computeAsmePcc1Torque(nutFactorK: number, boltDiaMm: number, targetLoadKn: number): number {
  // ASME PCC-1-2022 Appendix K: T (Nm) = K * D(mm) * F(N) / 1000 = K * D(mm) * F(kN)
  return Math.round(nutFactorK * boltDiaMm * targetLoadKn * 10) / 10;
}

export function calculateA12Kits(
  sizeInch: string,
  series: '2000M' | '2420',
  coatingType: 'PSX-111' | 'RP-10',
  jointCount: number
): { perJoint: number | null; rawTotal: number; roundedUp: number; unitLabel: string } {
  const row = A12_FIRE_KIT_TABLE[sizeInch] || A12_FIRE_KIT_TABLE['2"'];
  const perJoint =
    coatingType === 'PSX-111'
      ? series === '2000M'
        ? row.psx111_2000m_3oz
        : row.psx111_2420_3oz
      : series === '2000M'
        ? row.rp10_2000m_6oz
        : row.rp10_2420_6oz;
  if (perJoint === null) {
    return { perJoint: null, rawTotal: 0, roundedUp: 0, unitLabel: coatingType === 'PSX-111' ? 'Bộ 3 oz' : 'Bộ 6 oz' };
  }
  const rawTotal = Math.round(perJoint * jointCount * 100) / 100;
  return {
    perJoint,
    rawTotal,
    roundedUp: Math.ceil(rawTotal),
    unitLabel: coatingType === 'PSX-111' ? 'Bộ 3 oz (PSX-111)' : 'Bộ 6 oz (RP-10)',
  };
}

export function runTrapEngine(pack: TestPackData): JuniorTrapAlert[] {
  const traps: JuniorTrapAlert[] = [];
  const { isos, flanges, pids, spools, supports, cover } = pack;
  const specs = cover.pipeSpecs || [];

  const cuniIsos = isos.filter((i) => i.flags.hasCuNiHybrid);
  if (cuniIsos.length > 0 && specs.some((s) => s === 'A10' || s === 'A12')) {
    traps.push({
      id: 'trap-material-mix',
      severity: 'CRITICAL',
      phase: 'P02_A',
      category: 'Vật liệu lai (Material Mix)',
      title: `Phát hiện vật liệu lai GRE + Cu-Ni 90/10 trên ${cuniIsos.length} ISO`,
      description:
        'Tuyến chính dùng ống composite GRE nhưng các nhánh trích/xả/phun 3/4"–1" dùng ống hàn Cu-Ni 90/10 (UNS C7060X). Junior dễ chỉ kiểm tra hồ sơ dán GRE mà quên hồ sơ hàn/NDT/PMI của Cu-Ni.',
      actionRequired:
        'Kiểm tra đủ cả Material & Bonding Traceability Report (GRE Fully Cured) LẪN hồ sơ hàn/RT/PT/PMI nhánh Cu-Ni.',
      affectedItems: cuniIsos.slice(0, 12).map((i) => i.isoDrawing),
      sourcePages: cuniIsos.slice(0, 8).map((i) => i.sourcePage),
    });
  }

  const rfFlanges = flanges.filter((f) => f.facing === 'RF');
  const unkFlanges = flanges.filter((f) => f.facing === 'UNKNOWN');
  const flatRingIsos = isos.filter((i) => i.flags.hasFlatRingGasket);
  const rfSpwIsos = isos.filter((i) => i.flags.hasRfSpiralWound);
  if (rfFlanges.length > 0 || unkFlanges.length > 0 || flatRingIsos.length > 0 || rfSpwIsos.length > 0) {
    traps.push({
      id: 'trap-gasket-face',
      severity: 'CRITICAL',
      phase: 'BOTH',
      category: 'Lệch chuẩn Ron & Mặt bích (FF vs RF)',
      title: 'Bẫy mặt bích RF / Ron Flat Ring / Thiếu thông tin FF-RF trên P-05A',
      description: `Phát hiện ${rfFlanges.length} bích RF, ${unkFlanges.length} bích thiếu ký hiệu FF/RF trên P-05A, ${flatRingIsos.length} ISO dùng ron Flat Ring và ${rfSpwIsos.length} ISO dùng ron xoắn SPW RF.`,
      actionRequired:
        'TUYỆT ĐỐI không lắp ron xoắn RF vào bích GRE Flat Face (FF) và không siết quá lực GRE Max Torque — sẽ nứt vỡ bích ngay lập tức!',
      affectedItems: [
        ...rfFlanges.concat(unkFlanges).slice(0, 8).map((f) => `${f.uniqueTag} (${f.sizeClassType})`),
        ...flatRingIsos.slice(0, 4).map((i) => `${i.isoDrawing} (Flat Ring)`),
      ],
      sourcePages: Array.from(
        new Set([
          ...rfFlanges.concat(unkFlanges).map((f) => f.sourcePage),
          ...flatRingIsos.concat(rfSpwIsos).map((i) => i.sourcePage),
        ])
      ).slice(0, 8),
    });
  }

  const remIsos = isos.filter((i) => i.flags.hasRemoveDuringHydrotest);
  if (remIsos.length > 0) {
    traps.push({
      id: 'trap-remove-hydrotest',
      severity: 'CRITICAL',
      phase: 'BOTH',
      category: 'Tháo trước P02-A / Lắp lại P05-A',
      title: `${remIsos.length} ISO có thiết bị phải tháo trước thử áp (Y-Strainer, RO, Nozzle)`,
      description:
        'Các hạng mục Y-Strainer (SPYS), Restriction Orifice (RO), Deluge Spray Nozzle có khung đỏ "Remove during Hydrotest" hoặc cần nút kín trước khi bơm thử áp.',
      actionRequired:
        'P02-A (2.05/2.08): Tháo thiết bị & bịt bích mù/plug chịu áp. P05-A (2.09/2.10/2.01): Lắp lại đúng chiều + thay RON MỚI 100%.',
      affectedItems: remIsos
        .slice(0, 10)
        .map((i) => `${i.isoDrawing}: ${i.removeItems.map((r) => r.tagOrDesc).join(', ')}`),
      sourcePages: remIsos.slice(0, 10).map((i) => i.sourcePage),
    });
  }

  const nohIsos = isos.filter((i) => i.flags.hasNoHydrotest);
  const fowSpools = spools.filter((s) => s.isFowOnly);
  if (nohIsos.length > 0 || fowSpools.length > 0) {
    traps.push({
      id: 'trap-exclusion',
      severity: 'WARNING',
      phase: 'P02_A',
      category: 'Ngoại lệ phạm vi thử áp',
      title: `Cụm loại trừ thử áp (${nohIsos.length} ISO 'No Hydrotest', ${fowSpools.length} Spool 'FOW only')`,
      description: 'Một số nhánh cuối hoặc spool FOW only không nằm trong cụm thử áp chính.',
      actionRequired: 'Đối chiếu ranh giới đỏ trên P&ID và cột Comment trong P01-A để đặt Blind đúng ranh giới.',
      affectedItems: [...nohIsos.map((i) => i.isoDrawing), ...fowSpools.map((s) => s.spoolNo)],
      sourcePages: Array.from(new Set([...nohIsos.map((i) => i.sourcePage), ...fowSpools.map((s) => s.sourcePage)])),
    });
  }

  if (specs.includes('A12') || isos.some((i) => i.flags.hasFpPpG || i.flags.hasFpPpB)) {
    traps.push({
      id: 'trap-a12-fire-protection',
      severity: 'CRITICAL',
      phase: 'A12_FP',
      category: 'Cổng Chống Cháy GRE Hệ A12',
      title: 'Hệ A12: Kiểm soát PSX-111 / RP-10 mép dán & Flange Cover Pitt-Char XP',
      description:
        'Ống GRE 2000M-FP-PP-G/B có vỏ chống cháy 7mm (KHÔNG sơn ngoài thân ống GRE, chỉ sơn RAL 3000 cho nhánh Cu-Ni). Fitting FP-PP-G dùng PSX-111 (3oz, WFT >= 7mm); Fitting FP-PP-B dùng RP-10 (6oz, WFT >= 2mm).',
      actionRequired:
        'P02-A: KHÔNG bọc Flange Cover để còn soi rò rỉ mặt bích. P05-A: Bắt buộc xác nhận 100% bích A12 đã bọc Flange Cover (Pitt-Char XP, cure 5–6h).',
      affectedItems: isos.filter((i) => i.flags.hasFpPpG || i.flags.hasFpPpB).slice(0, 10).map((i) => i.isoDrawing),
      sourcePages: isos.filter((i) => i.flags.hasFpPpG || i.flags.hasFpPpB).slice(0, 8).map((i) => i.sourcePage),
    });
  }

  traps.push({
    id: 'trap-gre-support',
    severity: 'WARNING',
    phase: 'SUPPORT',
    category: 'Gối đỡ GRE & Weep Hole',
    title: 'Gối đỡ GRE: Cấm hàn Shoe vào kết cấu phụ & Bẫy đường kính -FP',
    description:
      'Gối đỡ ống GRE bắt buộc lót cao su (Rubber Lined), KHÔNG hàn chết clamp/shoe vào dầm phụ. Mọi Weep Hole trên gối đỡ SPS/STD phải bịt Mastic (CẤM hàn kín) và mài vát cạnh 2mm (ISO 8501-3 P3).',
    actionRequired:
      'Đối chiếu đúng mã kẹp 2000M vs 2000M-FP (chênh +7mm lớp chống cháy), hướng nhìn Orientation (N/S/E/W) và rà soát độ võng ống khi đầy nước.',
    affectedItems: supports.slice(0, 10).map((s) => `${s.tag} (${s.supportCode})`),
    sourcePages: Array.from(new Set(supports.map((s) => s.sourcePage))).slice(0, 8),
  });

  const rlmuIsos = isos.filter((i) => i.flags.hasRlmu);
  const redPids = pids.filter((p) => p.mocRefs.length > 0 || p.redMarkupHints.length > 0);
  if (rlmuIsos.length > 0 || redPids.length > 0) {
    traps.push({
      id: 'trap-rlmu-moc',
      severity: 'WARNING',
      phase: 'BOTH',
      category: 'Bản vẽ RLMU & MOC / Red-line P&ID',
      title: `Phát hiện ${rlmuIsos.length} ISO có RLMU và ${redPids.length} P&ID có MOC / Ghi chú đỏ`,
      description:
        'Các bản vẽ có dấu RLMU, đám mây PRO-MOC hoặc ghi chú viết tay ("swap", "delete", "connect to line") rất dễ gây sai khác thực tế so với bản vẽ cũ.',
      actionRequired: 'Bấm trực tiếp số trang để soi Zoom bản vẽ PDF gốc tại khu vực có đám mây trước khi ký duyệt.',
      affectedItems: [...redPids.map((p) => p.pidNo), ...rlmuIsos.slice(0, 6).map((i) => i.isoDrawing)],
      sourcePages: Array.from(new Set([...redPids.map((p) => p.sourcePage), ...rlmuIsos.slice(0, 6).map((i) => i.sourcePage)])),
    });
  }

  // Hot Oil system trap (CPPT-56 or fluid HO)
  const isHotOil =
    (cover.system || '').includes('56') ||
    (cover.testPackNo || '').includes('-56-') ||
    pack.lineList.some((l) => l.fluidCode === 'HO' || l.fluidCode === 'HM');
  if (isHotOil) {
    traps.push({
      id: 'trap-hot-oil',
      severity: 'CRITICAL',
      phase: 'BOTH',
      category: 'Hệ Dầu Nóng Hot Oil (CPPT-56)',
      title: 'Bắt buộc Hydraulic Bolt Tensioning (>= 3/4") & Hot Oil Flushing (P05-A 1.04)',
      description:
        'Theo Spec 50010-00, hệ Hot Oil bắt buộc dùng kích kéo thủy lực (Tensioner) từ size bulong >= 3/4". Tại Re-Instatement P05-A (1.04) không được chọn N/A cho mục Hot Oil Flushing.',
      actionRequired:
        'Kiểm tra bảng tensioning lực kéo thủy lực cho tất cả bích >= 3/4" và hồ sơ nghiệm thu Hot Oil Flushing trước khi đóng P05-A.',
      affectedItems: pack.lineList.slice(0, 8).map((l) => l.lineNo),
      sourcePages: pack.lineList.slice(0, 4).map((l) => l.sourcePage),
    });
  }

  // Pneumatic test trap (AIR / N2)
  const testMedUpper = (cover.testMedium || '').toUpperCase();
  if (/\b(AIR|N2|NITROGEN|PNEUMATIC)\b/.test(testMedUpper)) {
    traps.push({
      id: 'trap-pneumatic-test',
      severity: 'CRITICAL',
      phase: 'P02_A',
      category: 'Thử Áp Khí Nén (Pneumatic AIR/N2)',
      title: `CẢNH BÁO AN TOÀN THỬ KHÍ (${cover.testMedium}) — Năng lượng tích trữ cao`,
      description:
        'Môi chất thử là khí nén có rủi ro nổ vỡ cao hơn thử thủy lực. Phải cô lập bán kính an toàn, áp dụng cấp tăng áp từng bước và kiểm tra rò rỉ bằng dung dịch xà phòng 100% mối nối.',
      actionRequired:
        'Xác nhận P&ID cô lập bằng Double Isolation / Blind chịu áp và biên bản cho phép thử khí (Pneumatic Test Clearance) tại P02-A 2.09.',
      affectedItems: [cover.testPackNo],
      sourcePages: [1, 2],
    });
  }

  // High-pressure >= 600# or RTJ Flange trap
  const hpRtjFlanges = flanges.filter(
    (f) => f.facing === 'RTJ' || /^(600|900|1500|2500)#$/.test(f.rating)
  );
  if (hpRtjFlanges.length > 0) {
    traps.push({
      id: 'trap-hp-rtj',
      severity: 'CRITICAL',
      phase: 'BOTH',
      category: 'Mặt Bích Áp Cao (>= 600# / RTJ)',
      title: `${hpRtjFlanges.length} mối bích áp cao / rãnh RTJ cần kiểm soát vòng ron & Tensioner`,
      description:
        'Bích áp cao 600#–2500# / RTJ tuyệt đối không dùng lại vòng ron kim loại (Ring Joint) đã nén ở P02-A. Bắt buộc kiểm rãnh sạch, không xước dọc bán kính.',
      actionRequired:
        'Đối chiếu bảng Tensioning Atlas Copco (P1/P2 Bar) và chứng nhận thay vòng RTJ mới 100% ở P05-A 2.01.',
      affectedItems: hpRtjFlanges.slice(0, 8).map((f) => `${f.uniqueTag} (${f.sizeClassType})`),
      sourcePages: Array.from(new Set(hpRtjFlanges.map((f) => f.sourcePage))).slice(0, 6),
    });
  }

  return traps;
}

export interface LinkedEvidenceItem {
  label: string;
  detail: string;
  page?: number;
  highlightType?: 'CRITICAL' | 'WARNING' | 'NORMAL';
  lineNo?: string;
}

export function getClauseEvidence(pack: TestPackData, clause: ChecksheetClauseDefinition): LinkedEvidenceItem[] {
  const items: LinkedEvidenceItem[] = [];
  const specs = pack.cover.pipeSpecs.join(', ') || 'A10';

  switch (clause.evidenceType) {
    case 'SYSTEM_DOCS':
    case 'P01A_ATTACHED': {
      items.push({
        label: `Gói ${pack.cover.testPackNo} (${specs})`,
        detail: `${pack.spools.length} Spools, ${pack.lineList.length} Lines, ${pack.isos.length} ISOs, ${pack.pids.length} P&IDs`,
        page: 1,
        highlightType: 'NORMAL',
      });
      pack.pids.forEach((p) =>
        items.push({
          label: p.pidNo,
          detail: `${p.title}${p.mocRefs.length ? ` | MOC: ${p.mocRefs.join(', ')}` : ''}${p.redMarkupHints.length ? ` | Ghi chú đỏ: ${p.redMarkupHints[0]}` : ''}`,
          page: p.sourcePage,
          highlightType: p.mocRefs.length || p.redMarkupHints.length ? 'WARNING' : 'NORMAL',
        })
      );
      pack.spools
        .filter((s) => s.isFowOnly)
        .slice(0, 5)
        .forEach((s) =>
          items.push({
            label: `Ngoại lệ: ${s.spoolNo}`,
            detail: s.comment || 'FOW only — Không nằm trong cụm thử áp chính',
            page: s.sourcePage,
            highlightType: 'CRITICAL',
            lineNo: s.lineNo,
          })
        );
      break;
    }
    case 'NDE_GRE_BOND': {
      const cuni = pack.isos.filter((i) => i.flags.hasCuNiHybrid);
      items.push({
        label: `Hệ GRE Bondstrand (${specs})`,
        detail: `Tổng ${pack.isos.reduce((a, b) => a + b.jointStats.shopJoints + b.jointStats.fieldJoints + b.jointStats.fieldFitJoints, 0)} mối dán GRE (SJ/FJ/FFJ) — Kiểm tra PSX-60 fully cured`,
        page: pack.isos[0]?.sourcePage,
        highlightType: 'NORMAL',
      });
      if (cuni.length) {
        items.push({
          label: `Bẫy vật liệu lai Cu-Ni 90/10 (${cuni.length} ISO)`,
          detail: `Kiểm tra NDT/PMI cho ${pack.isos.reduce((a, b) => a + b.jointStats.shopWelds + b.jointStats.fieldWelds, 0)} mối hàn SW/FW nhánh Cu-Ni`,
          page: cuni[0].sourcePage,
          highlightType: 'CRITICAL',
          lineNo: cuni[0].lineNo,
        });
      }
      break;
    }
    case 'LINE_CHECK': {
      pack.lineList.slice(0, 10).forEach((l) =>
        items.push({
          label: l.lineNo,
          detail: `Spec ${l.pipeSpec} | Test ${l.testPressureBarg ?? pack.cover.testPressureBarg} Barg (${l.testMedium})${l.stressCritical ? ' | Stress Critical' : ''}`,
          page: l.sourcePage,
          highlightType: l.stressCritical ? 'WARNING' : 'NORMAL',
          lineNo: l.lineNo,
        })
      );
      break;
    }
    case 'INSTRUMENTS_REMOVE':
    case 'SPECIAL_ITEMS':
    case 'NOZZLES_PLUGGED': {
      pack.isos
        .filter((i) => i.flags.hasRemoveDuringHydrotest || i.removeItems.length > 0)
        .slice(0, 12)
        .forEach((i) =>
          items.push({
            label: i.isoDrawing,
            detail: i.removeItems.map((r) => r.tagOrDesc).join(' • ') || 'Remove during Hydrotest / Spray Nozzles',
            page: i.sourcePage,
            highlightType: 'CRITICAL',
            lineNo: i.lineNo,
          })
        );
      break;
    }
    case 'BOLTS_GASKETS':
    case 'FLANGE_DB': {
      const rfOrUnk = pack.flanges.filter((f) => f.facing === 'RF' || f.facing === 'UNKNOWN');
      items.push({
        label: `Tổng ${pack.flanges.length} mối bích (P-05A Attachment)`,
        detail: `FF: ${pack.flanges.filter((f) => f.facing === 'FF').length} | RF: ${pack.flanges.filter((f) => f.facing === 'RF').length} | Thiếu FF/RF: ${pack.flanges.filter((f) => f.facing === 'UNKNOWN').length}`,
        page: pack.flanges[0]?.sourcePage,
        highlightType: rfOrUnk.length ? 'CRITICAL' : 'NORMAL',
      });
      rfOrUnk.slice(0, 8).forEach((f) =>
        items.push({
          label: `${f.uniqueTag} (${f.sizeClassType})`,
          detail: f.facing === 'RF' ? 'Bích Raised Face (RF) — Chú ý đúng ron SPW RF & lực siết kim loại!' : 'Chưa ghi rõ FF/RF trên P-05A — Mở ISO kiểm tra BOM!',
          page: f.sourcePage,
          highlightType: 'CRITICAL',
        })
      );
      break;
    }
    case 'PIPE_SCHEDULE':
    case 'PRESERVATION_A12_COVER': {
      const isA12 = specs.includes('A12') || pack.isos.some((i) => i.flags.hasFpPpG || i.flags.hasFpPpB);
      items.push({
        label: isA12 ? 'Cảnh báo GRE Hệ A12 (Chống cháy 7mm)' : 'Hệ GRE Spec A10 (Bondstrand 2420)',
        detail: isA12
          ? 'P02-A: Không bọc Flange Cover & Không sơn màu thân ống GRE. P05-A: Phủ PSX-111/RP-10 mép dán & BẮT BUỘC bọc 100% Flange Cover Pitt-Char XP!'
          : 'Sơn hoàn thiện BD-12 (RAL 3000) cho ống A10 & nhánh Cu-Ni.',
        page: pack.isos[0]?.sourcePage,
        highlightType: isA12 ? 'CRITICAL' : 'NORMAL',
      });
      break;
    }
    case 'BALL_VALVES':
    case 'GLOBE_VALVES':
    case 'VALVE_LOCKS': {
      pack.pids.forEach((p) => {
        if (p.lockingValves.length > 0) {
          items.push({
            label: `P&ID ${p.pidNo} (${p.lockingValves.length} van khóa/trạng thái)`,
            detail: p.lockingValves
              .slice(0, 10)
              .map((v) => `${v.tag} [${v.state}]`)
              .join(', '),
            page: p.sourcePage,
            highlightType: 'WARNING',
          });
        }
      });
      break;
    }
    case 'SUPPORTS_GAGS':
    case 'WELD_ATTACH':
    case 'GAGS_REMOVED':
    case 'FULL_REINSTALL': {
      items.push({
        label: `Tổng ${pack.supports.length} gối đỡ (${pack.supports.filter((s) => s.category === 'STD').length} STD + ${pack.supports.filter((s) => s.category !== 'STD').length} SPS)`,
        detail: 'Kiểm tra Rubber Lined, cấm hàn clamp/shoe vào dầm phụ, bịt weep hole bằng Mastic.',
        page: pack.supports[0]?.sourcePage,
        highlightType: 'WARNING',
      });
      pack.supports.slice(0, 8).forEach((s) =>
        items.push({
          label: `${s.tag} (${s.supportCode})`,
          detail: `${s.lineNo}${s.datum ? ` | E${s.datum.east} N${s.datum.north} U${s.datum.vertical}` : ''}${s.orientation ? ` | Ori ${s.orientation}` : ''}`,
          page: s.sourcePage,
          highlightType: s.isFpSupport ? 'CRITICAL' : 'NORMAL',
          lineNo: s.lineNo,
        })
      );
      break;
    }
    case 'PENETRATION_COLLARS': {
      pack.isos
        .filter((i) => i.deckPenetrations.length > 0)
        .slice(0, 10)
        .forEach((i) =>
          items.push({
            label: `${i.isoDrawing} — Cổ xuyên sàn: ${i.deckPenetrations.join(', ')}`,
            detail: 'Kiểm tra collar/seal chống cháy & không cọ xát kim loại vào ống GRE',
            page: i.sourcePage,
            highlightType: 'WARNING',
            lineNo: i.lineNo,
          })
        );
      break;
    }
    default: {
      pack.isos.slice(0, 6).forEach((i) =>
        items.push({
          label: i.isoDrawing,
          detail: `${i.lineNo}${i.slopes.length ? ` | ${i.slopes.join(', ')}` : ''}`,
          page: i.sourcePage,
          highlightType: 'NORMAL',
          lineNo: i.lineNo,
        })
      );
      break;
    }
  }

  return items;
}
