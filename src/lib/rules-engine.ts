import { A12_FIRE_KIT_TABLE } from '@/data/project-standards';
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

export function calculateA12Kits(
  sizeInch: string,
  series: '2000M' | '2420',
  coatingType: 'PSX-111' | 'RP-10',
  jointCount: number
): { perJoint: number | null; rawTotal: number; roundedUp: number; unitLabel: string } {
  const row = A12_FIRE_KIT_TABLE[sizeInch];
  const perJoint = !row ? null : coatingType === 'PSX-111' ? (series === '2000M' ? row.psx111_2000m_3oz : row.psx111_2420_3oz) : series === '2000M' ? row.rp10_2000m_6oz : row.rp10_2420_6oz;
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
        'Line chính dùng pipe composite GRE nhưng các branch trích/xả/phun 3/4"–1" dùng pipe hàn Cu-Ni 90/10 (UNS C7060X). Junior dễ chỉ kiểm tra hồ sơ bonding GRE mà quên hồ sơ weld/NDT/PMI của Cu-Ni.',
      actionRequired:
        'Kiểm tra đủ cả Material & Bonding Traceability Report (GRE Fully Cured) LẪN hồ sơ weld/RT/PT/PMI branch Cu-Ni.',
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
      category: 'Lệch chuẩn Gasket & Flange (FF vs RF)',
      title: 'Bẫy flange RF / Gasket Flat Ring / Thiếu thông tin FF-RF trên P-05A',
      description: `Phát hiện ${rfFlanges.length} flange RF, ${unkFlanges.length} flange thiếu ký hiệu FF/RF trên P-05A, ${flatRingIsos.length} ISO dùng gasket Flat Ring và ${rfSpwIsos.length} ISO dùng gasket SPW RF.`,
      actionRequired:
        'TUYỆT ĐỐI không lắp gasket SPW RF vào flange GRE FF và không siết quá Max Torque của GRE: flange sẽ nứt vỡ. Mối GRE FF–RF dùng gasket Flat Ring, lực siết theo bảng KUKIL INNTOT, thấp hơn bảng GRE FF–FF.',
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
        'Các hạng mục Y-Strainer (SPYS), Restriction Orifice (RO), Deluge Spray Nozzle có ô đỏ "Remove during Hydrotest" hoặc cần nút kín trước khi bơm thử áp.',
      actionRequired:
        'P02-A (2.05/2.08): Tháo thiết bị & bịt blind flange/plug chịu áp. P05-A (2.09/2.10/2.01): Lắp lại đúng chiều + thay GASKET MỚI 100%.',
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
      description: 'Một số branch cuối hoặc spool FOW only không nằm trong cụm thử áp chính.',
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
        'Pipe GRE 2000M-FP-PP-G/B có lớp chống cháy 7mm (KHÔNG sơn ngoài pipe GRE, chỉ sơn RAL 3000 cho branch Cu-Ni). Fitting FP-PP-G dùng PSX-111 (3oz, WFT >= 7mm); Fitting FP-PP-B dùng RP-10 (6oz, WFT >= 2mm).',
      actionRequired:
        'P02-A: KHÔNG bọc Flange Cover để còn soi rò rỉ flange. P05-A: Bắt buộc xác nhận 100% flange A12 đã bọc Flange Cover (Pitt-Char XP, cure 5–6h).',
      affectedItems: isos.filter((i) => i.flags.hasFpPpG || i.flags.hasFpPpB).slice(0, 10).map((i) => i.isoDrawing),
      sourcePages: isos.filter((i) => i.flags.hasFpPpG || i.flags.hasFpPpB).slice(0, 8).map((i) => i.sourcePage),
    });
  }

  traps.push({
    id: 'trap-gre-support',
    severity: 'WARNING',
    phase: 'SUPPORT',
    category: 'Support GRE & Weep Hole',
    title: 'Support GRE: hàn hay không hàn đế tuỳ loại, và bẫy đường kính -FP',
    description:
      'Support của pipe GRE bắt buộc có Rubber Lined, và phải đúng cách giữ theo Pipe Support Standard 00003-00: A01, A03, G02, FA phải HÀN đế 6 mm kín chu vi; R03, G07, FG, FGR, FR KHÔNG hàn đế; A02, G05 bắt bolt. Mọi Weep Hole trên support SPS/STD phải bịt Mastic (CẤM seal weld) và mài vát cạnh 2mm (ISO 8501-3 P3).',
    actionRequired:
      'Đối chiếu đúng mã clamp 2000M vs 2000M-FP (chênh +7mm lớp chống cháy), hướng nhìn Orientation (N/S/E/W) và rà soát độ võng pipe khi đầy nước.',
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
      title: 'Hệ Hot Oil: mục P05-A 1.04 phải có hồ sơ, không chọn N/A',
      description: 'P05-A 1.04 yêu cầu xác nhận Hot Oil Flushing và Chemical Cleaning đã xong. Gói này thuộc hệ Hot Oil nên mục đó áp dụng.',
      actionRequired: 'Xem hồ sơ nghiệm thu flushing và chemical cleaning trước khi đóng P05-A. Bolt từ 1" siết bằng tensioner theo 50010-00 Table 1.',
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
        'Môi chất thử là khí nén có rủi ro nổ vỡ cao hơn thử thủy lực. Phải cô lập bán kính an toàn, áp dụng cấp tăng áp từng bước và kiểm tra rò rỉ bằng dung dịch xà phòng 100% các joint.',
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
      category: 'Flange Áp Cao (>= 600# / RTJ)',
      title: `${hpRtjFlanges.length} flange joint áp cao, RTJ cần kiểm soát gasket & Tensioner`,
      description:
        'Flange áp cao 600#–2500# / RTJ tuyệt đối không dùng lại gasket kim loại (Ring Joint) đã nén ở P02-A. Bắt buộc kiểm rãnh sạch, không xước dọc bán kính.',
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
        detail: `Tổng ${pack.isos.reduce((a, b) => a + b.jointStats.shopJoints + b.jointStats.fieldJoints + b.jointStats.fieldFitJoints, 0)} bonded joint GRE (SJ/FJ/FFJ) — Kiểm tra PSX-60 fully cured`,
        page: pack.isos[0]?.sourcePage,
        highlightType: 'NORMAL',
      });
      if (cuni.length) {
        items.push({
          label: `Bẫy vật liệu lai Cu-Ni 90/10 (${cuni.length} ISO)`,
          detail: `Kiểm tra NDT/PMI cho ${pack.isos.reduce((a, b) => a + b.jointStats.shopWelds + b.jointStats.fieldWelds, 0)} weld SW/FW branch Cu-Ni`,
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
        label: `Tổng ${pack.flanges.length} flange joint (P-05A Attachment)`,
        detail: `FF: ${pack.flanges.filter((f) => f.facing === 'FF').length} | RF: ${pack.flanges.filter((f) => f.facing === 'RF').length} | Thiếu FF/RF: ${pack.flanges.filter((f) => f.facing === 'UNKNOWN').length}`,
        page: pack.flanges[0]?.sourcePage,
        highlightType: rfOrUnk.length ? 'CRITICAL' : 'NORMAL',
      });
      rfOrUnk.slice(0, 8).forEach((f) =>
        items.push({
          label: `${f.uniqueTag} (${f.sizeClassType})`,
          detail: f.facing === 'RF' ? 'Flange RF: mối GRE FF–RF dùng gasket Flat Ring và bảng KUKIL INNTOT; mối kim loại dùng gasket SPW và App. 7.' : 'Chưa ghi rõ FF/RF trên P-05A — Mở ISO kiểm tra bảng vật tư!',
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
          ? 'P02-A: Không bọc Flange Cover & Không sơn màu pipe GRE. P05-A: Phủ PSX-111/RP-10 mép dán & BẮT BUỘC bọc 100% Flange Cover Pitt-Char XP!'
          : 'Sơn hoàn thiện BD-12 (RAL 3000) cho pipe A10 & branch Cu-Ni.',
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
            label: `P&ID ${p.pidNo} (${p.lockingValves.length} valve khóa/trạng thái)`,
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
        label: `Tổng ${pack.supports.length} support (${pack.supports.filter((s) => s.category === 'STD').length} STD + ${pack.supports.filter((s) => s.category !== 'STD').length} SPS)`,
        detail: 'Kiểm tra Rubber Lined, hàn hay không hàn đế đúng loại support, bịt weep hole bằng Mastic.',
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
            label: `${i.isoDrawing} — Penetration collar: ${i.deckPenetrations.join(', ')}`,
            detail: 'Kiểm tra collar/seal chống cháy & không cọ xát kim loại vào pipe GRE',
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
