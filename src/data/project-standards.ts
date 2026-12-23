import { ChecksheetClauseDefinition } from '@/types/qc';

export const P02A_CHECKLIST_ITEMS: ChecksheetClauseDefinition[] = [
  {
    id: 'P02A-1.01',
    sheet: 'P02-A',
    section: 'Preparatory Checks',
    clauseNo: '1.01',
    officialTextEn: "System complies with P&ID's and Isometrics and P-01A Test Pack Isometric Index.",
    titleVi: 'Đúng cấu hình tuyến theo P&ID, ISO và danh mục P01-A',
    howToCheckVi:
      'Đi bộ dọc theo từng ISO trong P01-A: kiểm tra đúng tuyến, đúng vị trí nhánh rẽ, độ dốc (FALL 1:100), hướng mũi tên dòng chảy và đối chiếu ranh giới tô đỏ trên P&ID. Chú ý loại trừ các Spool ghi "FOW only" hoặc "No Hydrotest".',
    juniorTrapWarningVi:
      'Cẩn thận các P&ID có đám mây thay đổi PRO-MOC hoặc dòng chữ gạch xóa/viết tay (swap, delete, connect to line) và các ISO có dấu RLMU!',
    specReferences: ['Checksheet P02-A 1.01', 'ITP QC-P13'],
    evidenceType: 'SYSTEM_DOCS',
  },
  {
    id: 'P02A-1.02',
    sheet: 'P02-A',
    section: 'Preparatory Checks',
    clauseNo: '1.02',
    officialTextEn:
      'All weld inspection and NDE is complete and traceability and history records complete and cleared by QA/QC Department.',
    titleVi: 'Hoàn tất NDT, lịch sử hàn & hồ sơ dán ống GRE (Fully Cured)',
    howToCheckVi:
      'Kiểm tra báo cáo Material & Bonding Traceability (App. 2) cho toàn bộ mối dán Shop/Field GRE: đúng thợ dán có chứng chỉ (Bonder ID), keo PSX-60 còn hạn & chưa hết pot life, thời gian gia nhiệt (100-150°C, max <= 4h) đạt đủ theo Table 2.1. Nếu có nhánh kim loại Cu-Ni 90/10 hoặc thép, kiểm tra đủ RT/PT/PMI.',
    juniorTrapWarningVi:
      'Bẫy vật liệu lai: Trong Spec A10/A12, tuyến chính là GRE nhưng nhánh đồng hồ/xả 3/4"-1" là hàn Cu-Ni 90/10 — không được bỏ sót NDT mối hàn Cu-Ni!',
    specReferences: ['PQ-CPC0-CNS-PCD-MPC-50006-00 Sec 5 & Table 2.1', 'PQ-CPC0-QAC-ITP-MPC-50007-00'],
    evidenceType: 'NDE_GRE_BOND',
  },
  {
    id: 'P02A-1.03',
    sheet: 'P02-A',
    section: 'Preparatory Checks',
    clauseNo: '1.03',
    officialTextEn: 'Confirm that Line Check has been carried out.',
    titleVi: 'Xác nhận đã đi tuyến (Line Walk) kiểm tra toàn bộ hệ thống',
    howToCheckVi:
      'Xác nhận đã kiểm tra thực địa 100% các tuyến trong Line List thuộc gói Test Pack, không thiếu spool chưa lắp, không biến dạng, không va chạm kết cấu, đủ tiếp địa (nếu yêu cầu).',
    specReferences: ['Checksheet P02-A 1.03'],
    evidenceType: 'LINE_CHECK',
  },
  {
    id: 'P02A-1.04',
    sheet: 'P02-A',
    section: 'Preparatory Checks',
    clauseNo: '1.04',
    officialTextEn: 'Check all welded attachments have been completed.',
    titleVi: 'Kiểm tra hoàn thiện toàn bộ chi tiết hàn phụ (Welded Attachments)',
    howToCheckVi:
      'Kiểm tra các gối đỡ hàn trực tiếp lên kết cấu thép (Beam/Deck plate), các mối hàn Support Weld (SP), tai nâng tạm đã cắt bỏ & mài phẳng. Với ống GRE: TUYỆT ĐỐI không hàn trực tiếp lên ống hay hàn chết clamp/shoe GRE vào kết cấu phụ.',
    juniorTrapWarningVi:
      'Gối đỡ ống GRE ghi rõ "CLAMP SHOE NOT WELD TO THE SECONDARY SUPPORT". Weep hole gối đỡ phải bịt bằng Mastic, KHÔNG hàn kín.',
    specReferences: ['PQ-CPC0-PIP-STD-MPC-00003-00', '50006-00 Sec 6.2'],
    evidenceType: 'WELD_ATTACH',
  },
  {
    id: 'P02A-1.05',
    sheet: 'P02-A',
    section: 'Preparatory Checks',
    clauseNo: '1.05',
    officialTextEn:
      'Confirm that all instruments relief valves, bursting discs and specified control valves have been removed for pressure test.',
    titleVi: 'Tháo đồng hồ áp, PSV/SPSV, Bursting Disc, RO, Y-Strainer, Control Valve',
    howToCheckVi:
      'Đối chiếu khung đỏ "Remove during Hydrotest" trên ISO và các thẻ thiết bị trên P&ID: xác nhận đã tháo Restriction Orifice (RO), Y-Strainer (SPYS), Deluge Valve / Control Valve / PSV hoặc các đồng hồ PIT/PI/PG nhạy áp nằm trong vùng thử 24–28.5 Barg.',
    juniorTrapWarningVi:
      'Các item RO và SPYS thường nằm rải rác giữa hàng chục tờ ISO — kiểm tra theo danh sách "Tháo trước P02-A" được App bóc sẵn.',
    specReferences: ['Checksheet P02-A 1.05'],
    evidenceType: 'INSTRUMENTS_REMOVE',
  },
  {
    id: 'P02A-1.06',
    sheet: 'P02-A',
    section: 'Preparatory Checks',
    clauseNo: '1.06',
    officialTextEn: 'Confirm that correct specification of bolts and gaskets are installed at all mechanical joints.',
    titleVi: 'Đúng chủng loại Bulong, Long-đền SS316 & Ron (Gasket) ở mọi mặt bích',
    howToCheckVi:
      'Kiểm tra bích GRE Flat Face (FF) dùng ron Full Face 3.2mm Neoprene (Shore A 60±5), bulong A193-B8M Cl.2 phủ PTFE màu Xám (RAL 7048) siết KHÔ và CÓ ĐỦ long-đền phẳng SS316 dưới cả đầu bulong và đai ốc. Kiểm tra riêng các vị trí bích RF hoặc ron Flat Ring.',
    juniorTrapWarningVi:
      'BẪY LỚN NHẤT: Lắp nhầm ron xoắn RF (Spiral Wound) vào bích GRE Flat Face (FF) hoặc thiếu long-đền phẳng sẽ làm nứt vỡ bích ngay khi siết!',
    specReferences: ['PQ-CPC0-CNS-PCD-MPC-50010-00 Sec 5.10', '50006-00 Sec 6.3'],
    evidenceType: 'BOLTS_GASKETS',
  },
  {
    id: 'P02A-1.07',
    sheet: 'P02-A',
    section: 'Preparatory Checks',
    clauseNo: '1.07',
    officialTextEn:
      'Confirm the Flange management Database complete for both temporary test joints and permanent joints required for test are available.',
    titleVi: 'Hoàn tất dữ liệu Flange Management cho cả mối nối cố định & mối nối tạm',
    howToCheckVi:
      'Mở bảng Bolt Tightening Completion Summary (đính kèm P-05A) và đối chiếu thực địa: mọi mối bích vĩnh viễn và mặt bích mù tạm (Test Blind màu Đỏ, bulong B7/2H tạm) đều phải có Tag đánh số, được siết đúng lực GRE/kim loại (không vượt Max Torque) và ghi nhận trạng thái.',
    specReferences: ['PQ-CPC0-CNS-PCD-MPC-50010-00 Sec 5.3-5.6'],
    evidenceType: 'FLANGE_DB',
  },
  {
    id: 'P02A-1.08',
    sheet: 'P02-A',
    section: 'Preparatory Checks',
    clauseNo: '1.08',
    officialTextEn: 'Ensure Piping is correct and as per schedule and type.',
    titleVi: 'Kiểm tra đúng vật tư ống, dòng Bondstrand & bề dày thành ống (Schedule)',
    howToCheckVi:
      'Kiểm tra nhãn in trên thân ống: Spec A10 dùng Bondstrand 2420 (20 Bar) hoặc 2000M; Spec A12 dùng Bondstrand 2000M-FP-PPG / 2000M-FP-PPB (16 Bar, có sẵn vỏ chống cháy 7mm). Nhánh nhỏ Cu-Ni dùng đúng ASTM B466 UNS C7060X WT 2.0/2.5mm. Đủ độ sâu cắm (Scribe line) hoặc khoảng hở mặt bích.',
    juniorTrapWarningVi:
      'Hệ A12 KHÔNG sơn phủ màu nhận diện bên ngoài ống GRE (chỉ sơn RAL 3000 cho nhánh Cu-Ni). Hệ A10 sơn đỏ RAL 3000 (BD-12).',
    specReferences: ['PQ-CPC0-PIP-SPC-MPC-00002-00', '50006-00 Sec 5-6'],
    evidenceType: 'PIPE_SCHEDULE',
  },
  {
    id: 'P02A-1.09',
    sheet: 'P02-A',
    section: 'Preparatory Checks',
    clauseNo: '1.09',
    officialTextEn: 'Confirm rating of all forged steel fittings is correct.',
    titleVi: 'Kiểm tra đúng cấp áp lực (Rating) của phụ kiện kim loại / rèn',
    howToCheckVi:
      'Kiểm tra ký hiệu đúc/dập trên thân phụ kiện Cu-Ni, mặt bích C7060X, khớp nối 150#/20 Bar hoặc 16 Bar. Nếu không có phụ kiện thép rèn áp cao, xác nhận khớp 100% rating 150# / PN20 trong BOM ISO.',
    specReferences: ['ASME B16.5 / B16.11', 'EEMUA 234'],
    evidenceType: 'FORGED_RATING',
  },
  {
    id: 'P02A-1.10',
    sheet: 'P02-A',
    section: 'Preparatory Checks',
    clauseNo: '1.10',
    officialTextEn: 'Ensure Branch reinforcement is correct.',
    titleVi: 'Kiểm tra gia cường nhánh rẽ (Branch Reinforcement / Tee / Saddle)',
    howToCheckVi:
      'Kiểm tra các nhánh rẽ dùng đúng Reducing Tee nguyên khối (hoặc Saddle được dán đúng chuẩn 50006-00 Sec 5.3, cure 8h môi trường trước khi gia nhiệt) — không tự ý khoét lỗ cắm trực tiếp ống vào ống không có reinforcement.',
    specReferences: ['PQ-CPC0-CNS-PCD-MPC-50006-00 Sec 5.3'],
    evidenceType: 'BRANCH_REINF',
  },
  {
    id: 'P02A-1.11',
    sheet: 'P02-A',
    section: 'Preparatory Checks',
    clauseNo: '1.11',
    officialTextEn: 'Ensure that all chain wheels and extended spindles required for specified valves have been installed.',
    titleVi: 'Kiểm tra tay van nối dài (Extended Spindle) và xích kéo (Chain Wheel)',
    howToCheckVi:
      'Kiểm tra các van lắp trên cao/vị trí khuất theo P&ID Note ("easily accessible from platform level") và hướng tay van SPINDLE ORI / LEVER/H-WHEEL ORI ghi trên ISO xem có lắp đúng hướng thao tác và không vướng kết cấu.',
    specReferences: ['Checksheet P02-A 1.11', 'P&ID Notes'],
    evidenceType: 'EXTENDED_SPINDLES',
  },
  {
    id: 'P02A-2.01',
    sheet: 'P02-A',
    section: 'Inspection Checks',
    clauseNo: '2.01',
    officialTextEn: 'Confirm that all Check Valves to be removed or tied back.',
    titleVi: 'Check Valve: Tháo rời hoặc chèn mở hoàn toàn (Tied Back) trước thử áp',
    howToCheckVi:
      'Rà toàn bộ P&ID xem có Check Valve nằm trong ranh giới thử áp không. Nếu có, bắt buộc tháo đĩa/tháo thân van hoặc cài chốt mở trước khi bơm nước để tránh dội áp hoặc nghẽn áp phía sau.',
    specReferences: ['Checksheet P02-A 2.01'],
    evidenceType: 'CHECK_VALVES',
  },
  {
    id: 'P02A-2.02',
    sheet: 'P02-A',
    section: 'Inspection Checks',
    clauseNo: '2.02',
    officialTextEn: 'Ensure that Ball Valves are in the half open possition for test.',
    titleVi: 'Ball Valve (VB-...) phải để ở vị trí MỞ 50% (Half-Open) khi thử áp',
    howToCheckVi:
      'Kiểm tra mọi van bi (VB-...) bên trong cụm thử: xoay tay gạt góc 45° (Half-Open) để nước điền đầy khoang thân van (body cavity) và tránh kẹt áp gây hỏng seat mềm (soft seat). Các van ranh giới cô lập đóng kín và lắp blind.',
    juniorTrapWarningVi:
      'Van bi mở 100% hoặc đóng 100% đều khiến khoang thân van không chịu áp cân bằng hoặc bẫy bọt khí — bắt buộc mở 50%!',
    specReferences: ['Checksheet P02-A 2.02'],
    evidenceType: 'BALL_VALVES',
  },
  {
    id: 'P02A-2.03',
    sheet: 'P02-A',
    section: 'Inspection Checks',
    clauseNo: '2.03',
    officialTextEn: 'Confirm Globe valves are fully open for test and flush.',
    titleVi: 'Globe Valve (và Butterfly Valve trong tuyến) mở hoàn toàn (Fully Open)',
    howToCheckVi:
      'Kiểm tra van cầu (Globe valve) và các van bướm (VW-...) trong cụm tuyến chính (không phải van ranh giới) phải để MỞ HOÀN TOÀN (100% Open) khi xả rửa (flushing) và thử áp.',
    specReferences: ['Checksheet P02-A 2.03'],
    evidenceType: 'GLOBE_VALVES',
  },
  {
    id: 'P02A-2.04',
    sheet: 'P02-A',
    section: 'Inspection Checks',
    clauseNo: '2.04',
    officialTextEn:
      'All temporary equipment stops, spades, bobbin pieces and supports for pressure test are installed and recorded for checking at post test reinstatement.',
    titleVi: 'Ghi nhận toàn bộ Spade, Bobbin, Bích tạm & Gối đỡ tạm (Sơn Đỏ)',
    howToCheckVi:
      'Mọi phụ kiện tạm phục vụ thử áp (spade, bobbin, test blind, temporary support, bulong tạm) phải sơn mã màu ĐỎ, gắn thẻ Temporary Attachment Tag và ghi vào sổ theo dõi để chắc chắn tháo sạch ở bước P05-A.',
    specReferences: ['50010-00 Sec 5.5-5.6 & App. 3', '50009-00 Sec 5.3'],
    evidenceType: 'TEMP_STOPS_SPADES',
  },
  {
    id: 'P02A-2.05',
    sheet: 'P02-A',
    section: 'Inspection Checks',
    clauseNo: '2.05',
    officialTextEn: 'Ensure that all vents and drains are installed. (Add temporary vents and drains for testing as required).',
    titleVi: 'Đủ Vent điểm cao & Drain điểm thấp (bổ sung điểm xả tạm nếu cần)',
    howToCheckVi:
      'Kiểm tra điểm cao nhất trên tuyến (ví dụ Air Release Valve SPSV-...) có van xả khí để đuổi sạch 100% bọt khí khi bơm nước, và mọi điểm thấp (low point / bleed line) có van xả đáy.',
    specReferences: ['Checksheet P02-A 2.05', 'P&ID High-Point Vent Notes'],
    evidenceType: 'VENTS_DRAINS_TEST',
  },
  {
    id: 'P02A-2.06',
    sheet: 'P02-A',
    section: 'Inspection Checks',
    clauseNo: '2.06',
    officialTextEn: 'Check that all flanges are blinded off.',
    titleVi: 'Xác nhận toàn bộ mặt bích ranh giới đã được bịt Blind Flange đúng cấp áp',
    howToCheckVi:
      'Kiểm tra tất cả điểm đầu/cuối ranh giới thử áp (TP Tie-in, van biên, đầu chờ thiết bị, vị trí tháo Y-Strainer/RO/DV) đã bịt mặt bích mù đúng chiều dày chịu áp 24–28.5 Barg. Nếu dùng blind thép carbon áp vào bích CRA/Inox phải có tấm lót cách ly.',
    specReferences: ['50010-00 Sec 5.5'],
    evidenceType: 'BLIND_FLANGES',
  },
  {
    id: 'P02A-2.07',
    sheet: 'P02-A',
    section: 'Inspection Checks',
    clauseNo: '2.07',
    officialTextEn: 'Confirm that Essential Supports are fitted and springs and bellows are gagged during test.',
    titleVi: 'Đủ Gối đỡ thiết yếu chịu tải nước & Khóa chốt (Gag) Spring/Bellows',
    howToCheckVi:
      'Kiểm tra toàn bộ gối đỡ STD & SPS đã lắp hoàn thiện trước thử áp (đặc biệt các tuyến Stress Critical hoặc ống GRE đường kính lớn 10"-16" rất nặng khi đầy nước). Nếu có Spring Hanger hoặc Expansion Bellows, xác nhận đã khóa chốt (Gag) chịu tải thủy tĩnh.',
    juniorTrapWarningVi:
      'Hệ A12: Kiểm tra đúng mã kẹp -FP (đường kính lớn hơn +7mm). Không bao giờ thử áp khi gối đỡ tạm còn chưa thay bằng gối đỡ dự án!',
    specReferences: ['50006-00 Sec 6.2', 'PQ-CPC0-PIP-STD-MPC-00003-00'],
    evidenceType: 'SUPPORTS_GAGS',
  },
  {
    id: 'P02A-2.08',
    sheet: 'P02-A',
    section: 'Inspection Checks',
    clauseNo: '2.08',
    officialTextEn: 'Check that all sprinkler heads, rosettes and nozzles have been removed and connections plugged appropriatly',
    titleVi: 'Tháo toàn bộ Đầu phun Sprinkler / Deluge Nozzle và nút kín ren',
    howToCheckVi:
      'Rà 100% các nhánh phun Deluge (đặc biệt gói 82-01 có tới hàng chục đầu phun K-factor 17.3 / 25.9 / 43.2) hoặc nhánh Hydrant/Monitor: phải tháo rời Spray Nozzle trước thử áp và nút kín đầu ren 1/2" NPTF bằng nút bít áp lực đạt chuẩn.',
    specReferences: ['Checksheet P02-A 2.08'],
    evidenceType: 'NOZZLES_PLUGGED',
  },
  {
    id: 'P02A-2.09',
    sheet: 'P02-A',
    section: 'Inspection Checks',
    clauseNo: '2.09',
    officialTextEn: 'Check that test package is in safe condition for pressurize.',
    titleVi: 'Đánh giá an toàn tổng thể trước khi tăng áp (Safe to Pressurize)',
    howToCheckVi:
      'Kiểm tra rào chắn khu vực thử áp, biển cảnh báo, PTW, đồng hồ đo áp còn hiệu chuẩn, van an toàn bơm thử, không bọc Flange Cover trên bích GRE A12 (để quan sát rò rỉ trực tiếp). Xác nhận đường ống sạch sẽ, sẵn sàng Flushing (P03-A) & Hydrotest (P04-A).',
    juniorTrapWarningVi:
      'LƯU Ý A12: KHÔNG được lắp hộp bảo vệ bích Flange Cover trước khi thử áp! Chỉ bọc Flange Cover sau khi thử áp ĐẠT tại bước P05-A.',
    specReferences: ['50006-00 Sec 6.4 & App. 6', '50010-00 Sec 5.12'],
    evidenceType: 'SAFE_TO_PRESSURIZE',
  },
];

export const P05A_CHECKLIST_ITEMS: ChecksheetClauseDefinition[] = [
  {
    id: 'P05A-1.01',
    sheet: 'P05-A',
    section: 'Preparatory Checks',
    clauseNo: '1.01',
    officialTextEn: 'Confirm Test Package Isometric Index P01-A is attached.',
    titleVi: 'Xác nhận đính kèm đầy đủ Danh mục ISO P01-A mới nhất',
    howToCheckVi: 'Kiểm tra danh mục P01-A đã ký đủ chữ ký, đúng số lượng Spool/ISO và khớp revision mới nhất.',
    specReferences: ['PQ-CPC0-CNS-PCD-MPC-50009-00 Sec 5.1'],
    evidenceType: 'P01A_ATTACHED',
  },
  {
    id: 'P05A-1.02',
    sheet: 'P05-A',
    section: 'Preparatory Checks',
    clauseNo: '1.02',
    officialTextEn: 'Confirm that Flushing and Hydrostatic testing have been satisfactorily completed and recorded.',
    titleVi: 'Hoàn tất & ký duyệt P03-A (Flushing) và P04-A (Hydrostatic Test)',
    howToCheckVi:
      'Xác nhận P03-A và P04-A đã được CONTRACTOR, COMPANY và IVS ký nghiệm thu đạt, biểu đồ áp suất (chart) đã ký xác nhận.',
    specReferences: ['50009-00 Sec 5.1'],
    evidenceType: 'HYDRO_COMPLETE',
  },
  {
    id: 'P05A-1.03',
    sheet: 'P05-A',
    section: 'Preparatory Checks',
    clauseNo: '1.03',
    officialTextEn: 'Confirm Draining & Drying has been completed (with no low points or dead ends holding surplus test medium).',
    titleVi: 'Xả sạch nước & Làm khô 100% — Không đọng nước ở điểm thấp / Dead-end',
    howToCheckVi:
      'Kiểm tra mở toàn bộ low-point drain, chân van, nhánh cụt (dead ends), cụm Deluge manifold để xả hết nước thử áp và thổi khô khí sạch (đặc biệt tránh đọng nước biển/nước thử gây ăn mòn nhánh Cu-Ni hoặc đóng cặn đầu phun).',
    specReferences: ['Checksheet P05-A 1.03'],
    evidenceType: 'DRAIN_DRY',
  },
  {
    id: 'P05A-1.04',
    sheet: 'P05-A',
    section: 'Preparatory Checks',
    clauseNo: '1.04',
    officialTextEn: 'Confirm Hot Oil Flushing & Chemical Cleaning has been completed. (if required)',
    titleVi: 'Hot Oil Flushing / Chemical Cleaning (Nếu Line List yêu cầu)',
    howToCheckVi:
      'Kiểm tra cột Chemical Cleaning / Passivation trên CPPT Line List. Với hệ Firewater (FW) Spec A10/A12 thường là "N" (Chọn N/A nếu không yêu cầu).',
    specReferences: ['Checksheet P05-A 1.04', 'Line List'],
    evidenceType: 'CHEM_OIL_FLUSH',
  },
  {
    id: 'P05A-1.05',
    sheet: 'P05-A',
    section: 'Preparatory Checks',
    clauseNo: '1.05',
    officialTextEn: 'Ensure that Protection / preservation has been completed.',
    titleVi: 'Hoàn tất Sơn bảo vệ, Chống cháy mối dán & Bọc Flange Cover (A12)',
    howToCheckVi:
      'Kiểm tra: (1) Sơn hoàn thiện mã BD-12 (RAL 3000 cho A10 & nhánh Cu-Ni; KHÔNG sơn lên thân ống GRE A12); (2) Hệ A12: ĐÃ PHỦ keo chống cháy mép mối dán (PSX-111 >= 7mm cho FP-PP-G, RP-10 >= 2mm cho FP-PP-B) VÀ BẮT BUỘC lắp đặt 100% Flange Cover (Pitt-Char XP, cure 5-6h); (3) Đầu hở/van được bảo quản đúng chuẩn.',
    juniorTrapWarningVi:
      'CHỐT CHẶN A12: Tuyệt đối không ký P05-A nếu bất kỳ mặt bích GRE A12 nào chưa lắp hộp Flange Cover hoặc mối dán chưa phủ PSX-111/RP-10 đạt chuẩn WFT!',
    specReferences: ['50006-00 Sec 6.4-6.5 & App. 6,7,8', 'WI A12', '50009-00 Sec 5.4'],
    evidenceType: 'PRESERVATION_A12_COVER',
  },
  {
    id: 'P05A-2.01',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.01',
    officialTextEn: 'Confirm that Extended spindles and chain wheels for specified valves have been correctly installed.',
    titleVi: 'Lắp đặt đúng tay van nối dài (Extended Spindles) & Chain Wheels',
    howToCheckVi:
      'Kiểm tra sau khi hoàn trả van và tháo giàn giáo thử áp: tay quay nối dài, xích kéo hoạt động trơn tru, không bị cấn va vào đường ống hay kết cấu bên cạnh.',
    specReferences: ['50009-00 Sec 5.4'],
    evidenceType: 'EXTENDED_SPINDLES',
  },
  {
    id: 'P05A-2.02',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.02',
    officialTextEn: 'Confirm that all locking devices and interlocks for specified valves have been correctly installed.',
    titleVi: 'Lắp đủ khóa van CSO / CSC / LO / LC và trả van về đúng trạng thái P&ID',
    howToCheckVi:
      'Đối chiếu từng van trên P&ID: trả toàn bộ Ball Valve từ vị trí mở 50% (lúc thử áp) về đúng trạng thái thiết kế (NC / NO / CSO / CSC / LO / LC) và gắn khóa cơ khí / Car Seal đúng vị trí!',
    juniorTrapWarningVi:
      'Lỗi kinh điển: Quên xoay Ball Valve từ Half-Open (45°) về đóng/mở vận hành hoặc quên bấm chì khóa Car Seal (CSO/CSC) sau khi thử áp!',
    specReferences: ['50009-00 Sec 5.4', 'P&ID Legend'],
    evidenceType: 'VALVE_LOCKS',
  },
  {
    id: 'P05A-2.03',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.03',
    officialTextEn: 'Confirm all special items (spring hanger, corrosion probe, …) are installed in accordance the Isometrics, Pipe support drawing and P&ID.',
    titleVi: 'Hoàn trả đủ thiết bị đặc biệt (SP-items, Spring Hanger, RO, Strainer)',
    howToCheckVi:
      'Kiểm tra đã lắp lại toàn bộ Restriction Orifice (RO — đúng chiều mũi tên/lỗ trích), Y-Strainer (SPYS — đúng hướng dòng chảy), thiết bị đặc biệt (SP-items), Air Release Valve (SPSV) theo P&ID và ISO.',
    specReferences: ['50009-00 Sec 5.3-5.4'],
    evidenceType: 'SPECIAL_ITEMS',
  },
  {
    id: 'P05A-2.04',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.04',
    officialTextEn: 'Ensure that the Installation of Piping , Valve , Pipe support , Instruments and Mechanical equipment are installed in accordance to the Isometrics, Pipe support drawing and P&ID.',
    titleVi: 'Kiểm tra đồng bộ Đường ống, Van, Gối đỡ, Thiết bị đo & Đầu phun Sprinkler',
    howToCheckVi:
      'Kiểm tra lắp lại 100% đầu phun Deluge Spray Nozzle (đúng K-factor & góc phun trên bảng P&ID, siết giữ bushing bằng 2 cờ-lê theo 50006-00 Sec 6.6), toàn bộ Pressure Gauge/Transmitter, Van và Gối đỡ (đã siết đủ bu-lông kẹp, đủ khe hở guide, không cấn xước ống).',
    specReferences: ['50009-00 Sec 5.3-5.4', '50006-00 Sec 6.6'],
    evidenceType: 'FULL_REINSTALL',
  },
  {
    id: 'P05A-2.05',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.05',
    officialTextEn: 'Ensure that all pipe penetration collars have been correctly installed.',
    titleVi: 'Kiểm tra hoàn thiện cổ ống xuyên sàn (Deck Penetration Collars)',
    howToCheckVi:
      'Đi kiểm tra từng vị trí DECK PENETRATION ghi trên ISO (ví dụ P-MZ-S-072, P-MD-S-061, P-MD-S-132...): đảm bảo vòng cổ xuyên sàn / seal chống cháy / lót bảo vệ ống GRE tại lỗ xuyên sàn được lắp kín và không cọ sát kim loại trực tiếp vào ống GRE.',
    specReferences: ['50009-00 Sec 5.4', 'ISO Drawings'],
    evidenceType: 'PENETRATION_COLLARS',
  },
  {
    id: 'P05A-2.06',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.06',
    officialTextEn: 'Confirm Flange management completion status (all tested and witness joints) are correct and attached.',
    titleVi: 'Hoàn tất Flange Management, thay RON MỚI 100% & đủ chữ ký Tested/Witness',
    howToCheckVi:
      'MỌI mặt bích đã mở ra trong hoặc sau khi thử áp (để tháo blind/spade, lắp RO/Strainer/Valve) BẮT BUỘC thay RON MỚI 100% (tuyệt đối không dùng lại ron cũ theo 50010-00 Sec 5.10 & 50009-00 Sec 5.3). Xác nhận bảng Bolt Tightening Summary (Sheet 2..N) điền đủ lực siết Torque/Tensioner, gắn thẻ Flange Tag nhựa và đủ chữ ký nghiệm thu.',
    juniorTrapWarningVi:
      'CẤM dùng lại Gasket đã tháo! Phải đối chiếu đủ từng Unique Tag trên bảng Bolt Tightening Completion Summary — không để trống cột lực siết và Tested/Witness Joint.',
    specReferences: ['50010-00 Sec 5.10 & Sec 6', '50009-00 Sec 5.3-5.4'],
    evidenceType: 'FLANGE_DB',
  },
  {
    id: 'P05A-2.07',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.07',
    officialTextEn: 'Ensure that all permanent vents and drains have been correctly installed.',
    titleVi: 'Kiểm tra hoàn thiện toàn bộ Vent & Drain cố định (kèm nút bít/nắp chụp)',
    howToCheckVi:
      'Kiểm tra tất cả van xả khí (vent), xả đáy (drain), bleed valve cố định theo P&ID & ISO đã lắp đúng vật liệu, đúng rating và lắp đủ blind flange / nút bít đầu ra (plug/cap) ở trạng thái đóng an toàn.',
    specReferences: ['50009-00 Sec 5.4'],
    evidenceType: 'PERM_VENTS_DRAINS',
  },
  {
    id: 'P05A-2.08',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.08',
    officialTextEn: 'Confirm that all temporary spades, bobbins, vents and drains have been removed, and openings have been closed in accordance with specifications.',
    titleVi: 'Tháo sạch 100% Spade, Bobbin, Bích mù tạm, Vent/Drain tạm (màu Đỏ)',
    howToCheckVi:
      'Đối chiếu danh sách phụ kiện tạm màu Đỏ đã ghi ở bước P02-A (2.04): xác nhận đã tháo toàn bộ temporary spades, test blinds, bobbin pieces, temporary vents/drains, bulong tạm B7/2H, và đóng kín các đầu nối bằng vật tư line-class chính thức.',
    specReferences: ['50009-00 Sec 5.3-5.4', '50010-00 Sec 5.5-5.6'],
    evidenceType: 'TEMP_REMOVED',
  },
  {
    id: 'P05A-2.09',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.09',
    officialTextEn: 'Ensure that Support Gags have been removed where applicable (it may be required to leave some in place to be removed offshore).',
    titleVi: 'Tháo chốt khóa gối đỡ lò xo (Support Gags) trừ mục giữ lại tháo Offshore',
    howToCheckVi:
      'Kiểm tra toàn bộ Spring Hanger đã được khóa gag khi thử áp ở P02-A (2.07): tháo chốt gag (trừ các spring hanger quy định giữ gag tới khi lắp đặt offshore theo 50009-00 Sec 5.4 thì đánh dấu ghi chú rõ ràng).',
    specReferences: ['50009-00 Sec 5.4'],
    evidenceType: 'GAGS_REMOVED',
  },
  {
    id: 'P05A-2.10',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.10',
    officialTextEn: 'Confirm that all process blinds and spades have been correctly installed as indicated on P&ID along with Flange management tags',
    titleVi: 'Lắp đặt đúng Process Blinds / Spades theo P&ID kèm Flange Tag',
    howToCheckVi:
      'Kiểm tra các vị trí blind/spade công nghệ cố định (ví dụ blind bích chờ tương lai FUTURE hoặc mặt bích đầu nhánh xả) đúng vật liệu/rating trên P&ID & ISO và đã treo Flange Management Tag.',
    specReferences: ['50009-00 Sec 5.4', '50010-00 Sec 5.4'],
    evidenceType: 'PROCESS_BLINDS',
  },
  {
    id: 'P05A-2.11',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.11',
    officialTextEn: 'Ensure that Spectacle blinds are in the correct position as indicated on P&ID.',
    titleVi: 'Kiểm tra chiều xoay Spectacle Blind (Figure-8) đúng trạng thái vận hành P&ID',
    howToCheckVi:
      'Kiểm tra mọi Spectacle Blind (bích số 8) / Spacer & Spade xem phần "Open" (lỗ thông) hay phần "Closed" (đặc) đang hướng vào tâm ống khớp chính xác trạng thái vận hành bình thường trên P&ID (thường tai lồi chỉ báo ở ngoài giúp nhận diện nhanh).',
    specReferences: ['50009-00 Sec 5.3-5.4'],
    evidenceType: 'SPECTACLE_BLINDS',
  },
];

// PQ-CPC0-CNS-PCD-MPC-50006-00 p.26 & PQ-CPC0-CNS-PCD-MPC-50010-00 p.45
export interface GreTorqueRow {
  sizeLabel: string;
  dnLabel: string;
  minIn: number;
  maxIn: number;
  initialNm: number;
  incrementNm: number;
  recommendedNm: number;
  maxNm: number;
}

export const GRE_TORQUE_TABLE: GreTorqueRow[] = [
  { sizeLabel: '1" – 1.5"', dnLabel: 'DN 25 – 40', minIn: 0.5, maxIn: 1.5, initialNm: 10, incrementNm: 10, recommendedNm: 30, maxNm: 40 },
  { sizeLabel: '2" – 4"', dnLabel: 'DN 50 – 100', minIn: 2, maxIn: 4, initialNm: 20, incrementNm: 20, recommendedNm: 60, maxNm: 75 },
  { sizeLabel: '6" – 8"', dnLabel: 'DN 150 – 200', minIn: 5, maxIn: 8, initialNm: 30, incrementNm: 25, recommendedNm: 80, maxNm: 100 },
  { sizeLabel: '10" – 14"', dnLabel: 'DN 250 – 350', minIn: 10, maxIn: 14, initialNm: 50, incrementNm: 50, recommendedNm: 150, maxNm: 180 },
  { sizeLabel: '16"', dnLabel: 'DN 400', minIn: 16, maxIn: 16, initialNm: 100, incrementNm: 50, recommendedNm: 250, maxNm: 300 },
  { sizeLabel: '18" – 20"', dnLabel: 'DN 450 – 500', minIn: 18, maxIn: 20, initialNm: 200, incrementNm: 50, recommendedNm: 400, maxNm: 480 },
  { sizeLabel: '22" – 40"', dnLabel: 'DN 550 – 1000', minIn: 22, maxIn: 40, initialNm: 250, incrementNm: 50, recommendedNm: 500, maxNm: 600 },
];

export interface MetallicTorqueRow {
  rating: '150#' | '300#' | '600#' | '900#' | '1500#' | '2500#';
  flangeSize: string;
  numBolts: number;
  boltSize: string;
  boltSizeDecimal: number;
  boltStressMpa: number;
  boltLoadKn: number;
  targetTorqueNm: number;
}

// Verified from PQ-CPC0-CNS-PCD-MPC-50010-00 Appendix 7 (p.40-42)
export const METALLIC_TORQUE_TABLE: MetallicTorqueRow[] = [
  { rating: '150#', flangeSize: '1/2"', numBolts: 4, boltSize: '1/2"', boltSizeDecimal: 0.5, boltStressMpa: 270.4, boltLoadKn: 24.8, targetTorqueNm: 56 },
  { rating: '150#', flangeSize: '3/4"', numBolts: 4, boltSize: '1/2"', boltSizeDecimal: 0.5, boltStressMpa: 270.4, boltLoadKn: 24.8, targetTorqueNm: 56 },
  { rating: '150#', flangeSize: '1"', numBolts: 4, boltSize: '1/2"', boltSizeDecimal: 0.5, boltStressMpa: 263.8, boltLoadKn: 24.8, targetTorqueNm: 56 },
  { rating: '150#', flangeSize: '1.5"', numBolts: 4, boltSize: '1/2"', boltSizeDecimal: 0.5, boltStressMpa: 316.8, boltLoadKn: 29.0, targetTorqueNm: 65 },
  { rating: '150#', flangeSize: '2"', numBolts: 4, boltSize: '5/8"', boltSizeDecimal: 0.625, boltStressMpa: 288.0, boltLoadKn: 42.0, targetTorqueNm: 115 },
  { rating: '150#', flangeSize: '3"', numBolts: 4, boltSize: '5/8"', boltSizeDecimal: 0.625, boltStressMpa: 342.2, boltLoadKn: 49.9, targetTorqueNm: 137 },
  { rating: '150#', flangeSize: '4"', numBolts: 8, boltSize: '5/8"', boltSizeDecimal: 0.625, boltStressMpa: 315.5, boltLoadKn: 46.0, targetTorqueNm: 126 },
  { rating: '150#', flangeSize: '6"', numBolts: 8, boltSize: '3/4"', boltSizeDecimal: 0.75, boltStressMpa: 330.8, boltLoadKn: 71.4, targetTorqueNm: 230 },
  { rating: '150#', flangeSize: '8"', numBolts: 8, boltSize: '3/4"', boltSizeDecimal: 0.75, boltStressMpa: 350.3, boltLoadKn: 75.6, targetTorqueNm: 244 },
  { rating: '150#', flangeSize: '10"', numBolts: 12, boltSize: '7/8"', boltSizeDecimal: 0.875, boltStressMpa: 287.6, boltLoadKn: 85.7, targetTorqueNm: 319 },
  { rating: '150#', flangeSize: '12"', numBolts: 12, boltSize: '7/8"', boltSizeDecimal: 0.875, boltStressMpa: 293.7, boltLoadKn: 87.5, targetTorqueNm: 325 },
  { rating: '150#', flangeSize: '14"', numBolts: 12, boltSize: '1"', boltSizeDecimal: 1.0, boltStressMpa: 292.0, boltLoadKn: 114.1, targetTorqueNm: 481 },
  { rating: '150#', flangeSize: '16"', numBolts: 16, boltSize: '1"', boltSizeDecimal: 1.0, boltStressMpa: 315.9, boltLoadKn: 123.4, targetTorqueNm: 521 },
  { rating: '150#', flangeSize: '20"', numBolts: 20, boltSize: '1 1/8"', boltSizeDecimal: 1.125, boltStressMpa: 261.6, boltLoadKn: 133.4, targetTorqueNm: 624 },
  { rating: '300#', flangeSize: '2"', numBolts: 8, boltSize: '5/8"', boltSizeDecimal: 0.625, boltStressMpa: 271.0, boltLoadKn: 39.5, targetTorqueNm: 108 },
  { rating: '300#', flangeSize: '4"', numBolts: 8, boltSize: '3/4"', boltSizeDecimal: 0.75, boltStressMpa: 291.9, boltLoadKn: 63.0, targetTorqueNm: 203 },
  { rating: '300#', flangeSize: '6"', numBolts: 12, boltSize: '3/4"', boltSizeDecimal: 0.75, boltStressMpa: 291.9, boltLoadKn: 63.0, targetTorqueNm: 203 },
  { rating: '300#', flangeSize: '8"', numBolts: 12, boltSize: '7/8"', boltSizeDecimal: 0.875, boltStressMpa: 293.7, boltLoadKn: 87.5, targetTorqueNm: 325 },
  { rating: '300#', flangeSize: '10"', numBolts: 16, boltSize: '1"', boltSizeDecimal: 1.0, boltStressMpa: 292.0, boltLoadKn: 114.1, targetTorqueNm: 481 },
  { rating: '300#', flangeSize: '16"', numBolts: 20, boltSize: '1 1/4"', boltSizeDecimal: 1.25, boltStressMpa: 293.2, boltLoadKn: 189.1, targetTorqueNm: 971 },
  { rating: '600#', flangeSize: '2"', numBolts: 8, boltSize: '5/8"', boltSizeDecimal: 0.625, boltStressMpa: 315.1, boltLoadKn: 45.9, targetTorqueNm: 126 },
  { rating: '600#', flangeSize: '4"', numBolts: 8, boltSize: '7/8"', boltSizeDecimal: 0.875, boltStressMpa: 325.5, boltLoadKn: 97.0, targetTorqueNm: 360 },
  { rating: '600#', flangeSize: '6"', numBolts: 12, boltSize: '1"', boltSizeDecimal: 1.0, boltStressMpa: 292.0, boltLoadKn: 114.1, targetTorqueNm: 481 },
  { rating: '600#', flangeSize: '8"', numBolts: 12, boltSize: '1 1/8"', boltSizeDecimal: 1.125, boltStressMpa: 326.9, boltLoadKn: 166.7, targetTorqueNm: 780 },
  { rating: '600#', flangeSize: '10"', numBolts: 16, boltSize: '1 1/4"', boltSizeDecimal: 1.25, boltStressMpa: 294.8, boltLoadKn: 190.2, targetTorqueNm: 976 },
  { rating: '900#', flangeSize: '4"', numBolts: 8, boltSize: '1 1/8"', boltSizeDecimal: 1.125, boltStressMpa: 292.8, boltLoadKn: 149.3, targetTorqueNm: 698 },
  { rating: '900#', flangeSize: '8"', numBolts: 12, boltSize: '1 3/8"', boltSizeDecimal: 1.375, boltStressMpa: 297.1, boltLoadKn: 236.4, targetTorqueNm: 1322 },
  { rating: '1500#', flangeSize: '2"', numBolts: 8, boltSize: '7/8"', boltSizeDecimal: 0.875, boltStressMpa: 320.6, boltLoadKn: 95.5, targetTorqueNm: 355 },
  { rating: '1500#', flangeSize: '6"', numBolts: 12, boltSize: '1 3/8"', boltSizeDecimal: 1.375, boltStressMpa: 290.0, boltLoadKn: 230.8, targetTorqueNm: 1291 },
];

export const TENSIONING_ATLAS_COPCO_SAMPLE = [
  { rating: '150#', size: '14"', bolts: 12, boltSize: '1"', piston: 'CTST-01', pass1Bar: 1158, pass2Bar: 965, loadKn: 114.1, torqueNm: 481 },
  { rating: '150#', size: '16"', bolts: 16, boltSize: '1"', piston: 'CTST-01', pass1Bar: 1243, pass2Bar: 1036, loadKn: 123.4, torqueNm: 521 },
  { rating: '150#', size: '18"', bolts: 16, boltSize: '1 1/8"', piston: 'CTST-01', pass1Bar: 1359, pass2Bar: 1133, loadKn: 133.4, torqueNm: 624 },
  { rating: '150#', size: '20"', bolts: 20, boltSize: '1 1/8"', piston: 'CTST-01', pass1Bar: 1342, pass2Bar: 1118, loadKn: 133.4, torqueNm: 624 },
  { rating: '150#', size: '24"', bolts: 20, boltSize: '1 1/4"', piston: 'CTST-02', pass1Bar: 877, pass2Bar: 731, loadKn: 168.8, torqueNm: 867 },
  { rating: '300#', size: '10"', bolts: 16, boltSize: '1"', piston: 'CTST-01', pass1Bar: 1100, pass2Bar: 916, loadKn: 114.1, torqueNm: 481 },
  { rating: '300#', size: '16"', bolts: 20, boltSize: '1 1/4"', piston: 'CTST-02', pass1Bar: 967, pass2Bar: 806, loadKn: 189.1, torqueNm: 971 },
  { rating: '600#', size: '6"', bolts: 12, boltSize: '1"', piston: 'CTST-01', pass1Bar: 1105, pass2Bar: 921, loadKn: 114.1, torqueNm: 481 },
  { rating: '600#', size: '8"', bolts: 12, boltSize: '1 1/8"', piston: 'CTST-02', pass1Bar: 828, pass2Bar: 690, loadKn: 166.7, torqueNm: 780 },
];

export const BOLT_COLOR_CODE_RAL = [
  { color: 'Blue', ral: 'RAL 5003', material: 'ASTM A193 Gr. B7 / A194 Gr. 2H', hex: '#1E40AF' },
  { color: 'Red', ral: 'RAL 3000', material: 'ASTM A193 Gr. B7M / A194 Gr. 2HM', hex: '#B91C1C' },
  { color: 'Green', ral: 'RAL 6024', material: 'ASTM A320 Gr. L7 / A194 Gr. 7', hex: '#15803D' },
  { color: 'Black', ral: 'RAL 9005', material: 'ASTM A320 Gr. L7M / A194 Gr. 7M', hex: '#18181B' },
  { color: 'Grey', ral: 'RAL 7048', material: 'ASTM A193 Gr. B8M Cl.2 / A194 Gr. 8M (GRE Spec)', hex: '#64748B' },
  { color: 'Silver', ral: 'RAL 7001', material: 'ASTM A320 Gr. B8M Cl.2 / A194 Gr. 8M', hex: '#94A3B8' },
  { color: 'Yellow', ral: 'RAL 1003', material: 'UNS N09925 / Alloy 925', hex: '#CA8A04' },
];

export const GRE_QUICKLOCK_SPECS = [
  { size: '1"', insertDepthMm: 27, minOdMm: 32.5, maxOdMm: 32.9, minShaveMm: 28.6, maxShaveMm: 31.0, shaver: 'B-1F shaver', psx60Kit3oz: 0.2 },
  { size: '1.5"', insertDepthMm: 32, minOdMm: 47.5, maxOdMm: 47.8, minShaveMm: 33.4, maxShaveMm: 36.0, shaver: 'B-1F shaver', psx60Kit3oz: 0.2 },
  { size: '2"', insertDepthMm: 46, minOdMm: 59.2, maxOdMm: 59.6, minShaveMm: 49.0, maxShaveMm: 52.0, shaver: 'B-1F / M-74 / Lathe', psx60Kit3oz: 0.25 },
  { size: '3"', insertDepthMm: 46, minOdMm: 87.6, maxOdMm: 88.0, minShaveMm: 49.0, maxShaveMm: 52.0, shaver: 'B-1F / M-74 / Lathe', psx60Kit3oz: 0.3333 },
  { size: '4"', insertDepthMm: 46, minOdMm: 112.5, maxOdMm: 112.9, minShaveMm: 49.0, maxShaveMm: 52.0, shaver: 'B-1F / M-74 / Lathe', psx60Kit3oz: 0.5 },
  { size: '6"', insertDepthMm: 57, minOdMm: 166.2, maxOdMm: 166.6, minShaveMm: 59.0, maxShaveMm: 62.0, shaver: 'M-74 / Lathe (Tời cóc >=6")', psx60Kit3oz: 1.0 },
];

export const GRE_CURING_TABLE_HOURS = [
  { size: '2"', ci: 1, co: 1 },
  { size: '3"', ci: 1, co: 1 },
  { size: '4"', ci: 1, co: 1 },
  { size: '6"', ci: 1, co: 1 },
  { size: '8"', ci: 1, co: 1 },
  { size: '10"', ci: 1, co: 1.5 },
  { size: '12"', ci: 1, co: 2 },
  { size: '14"', ci: 1, co: 2 },
  { size: '16"', ci: 1.5, co: 3 },
  { size: '18"', ci: 1.5, co: 3 },
  { size: '20"', ci: 1.5, co: 4 },
  { size: '24"', ci: 1.5, co: 4 },
];

export const PSX60_POT_LIFE = [
  { tempC: 5, minutes: 70 },
  { tempC: 21, minutes: 40 },
  { tempC: 27, minutes: 30 },
  { tempC: 32, minutes: 20 },
  { tempC: 38, minutes: 8 },
];

// Appendix 7 (PSX-111 3oz) & Appendix 8 (RP-10 6oz) for 2000M-FP / 2420
export const A12_FIRE_KIT_TABLE: Record<
  string,
  { psx111_2000m_3oz: number | null; psx111_2420_3oz: number | null; rp10_2000m_6oz: number | null; rp10_2420_6oz: number | null }
> = {
  '1"': { psx111_2000m_3oz: 1, psx111_2420_3oz: null, rp10_2000m_6oz: 0.5, rp10_2420_6oz: null },
  '1.5"': { psx111_2000m_3oz: 1, psx111_2420_3oz: null, rp10_2000m_6oz: 0.5, rp10_2420_6oz: null },
  '2"': { psx111_2000m_3oz: 1, psx111_2420_3oz: 1, rp10_2000m_6oz: 0.5, rp10_2420_6oz: 0.5 },
  '2.5"': { psx111_2000m_3oz: 1, psx111_2420_3oz: null, rp10_2000m_6oz: 0.5, rp10_2420_6oz: null },
  '3"': { psx111_2000m_3oz: 1, psx111_2420_3oz: 1, rp10_2000m_6oz: 0.5, rp10_2420_6oz: 0.5 },
  '4"': { psx111_2000m_3oz: 2, psx111_2420_3oz: 2, rp10_2000m_6oz: 0.5, rp10_2420_6oz: 0.5 },
  '6"': { psx111_2000m_3oz: 2, psx111_2420_3oz: 3, rp10_2000m_6oz: 0.5, rp10_2420_6oz: 0.5 },
  '8"': { psx111_2000m_3oz: 4, psx111_2420_3oz: 3, rp10_2000m_6oz: 0.75, rp10_2420_6oz: 0.5 },
  '10"': { psx111_2000m_3oz: 5, psx111_2420_3oz: 5, rp10_2000m_6oz: 0.75, rp10_2420_6oz: 0.75 },
  '12"': { psx111_2000m_3oz: 7, psx111_2420_3oz: 6, rp10_2000m_6oz: 1.0, rp10_2420_6oz: 1.0 },
  '14"': { psx111_2000m_3oz: 7, psx111_2420_3oz: 7, rp10_2000m_6oz: 1.0, rp10_2420_6oz: 1.0 },
  '16"': { psx111_2000m_3oz: 9, psx111_2420_3oz: 9, rp10_2000m_6oz: 1.25, rp10_2420_6oz: 1.25 },
  '18"': { psx111_2000m_3oz: 11, psx111_2420_3oz: 10, rp10_2000m_6oz: 1.5, rp10_2420_6oz: 1.5 },
  '20"': { psx111_2000m_3oz: 13, psx111_2420_3oz: 12, rp10_2000m_6oz: 1.75, rp10_2420_6oz: 1.5 },
  '24"': { psx111_2000m_3oz: 20, psx111_2420_3oz: 16, rp10_2000m_6oz: 2.25, rp10_2420_6oz: 2.0 },
};

export interface SupportCodeGuide {
  code: string;
  category: 'STD' | 'PIPING_SPS' | 'STRUCTURAL_SPS' | 'ANCILLARY_GRE';
  titleVi: string;
  keyChecksVi: string[];
  odTrapNote?: string;
}

export const SUPPORT_CODE_LIBRARY: SupportCodeGuide[] = [
  {
    code: 'A01-2000M / A01-2000M-FP',
    category: 'ANCILLARY_GRE',
    titleVi: 'Clamp Anchor (Neo cố định lót cao su cho Bondstrand 2000M / FP)',
    keyChecksVi: [
      'Bắt buộc có lớp lót cao su chống mòn (Rubber Lined) ôm trọn thân ống GRE.',
      'KHÔNG hàn chết clamp hoặc đế shoe vào kết cấu thép phụ.',
      'Kiểm tra đủ bu-lông xiết kẹp, không ép bẹp/rạn vỏ chống cháy 7mm.',
    ],
    odTrapNote: 'BẪY ĐƯỜNG KÍNH (-FP): Cùng cỡ ống danh định, mã A01-2000M-FP có OD lớn hơn A01-2000M tới ~14mm (vỏ chống cháy dày 7mm mỗi phía). Kẹp nhầm mã thường lên ống -FP sẽ bóp nát lớp chống cháy!',
  },
  {
    code: 'A02-2000M / A02-2420',
    category: 'ANCILLARY_GRE',
    titleVi: 'U-Clamp Anchor (Neo chữ U lót cao su)',
    keyChecksVi: [
      'U-bolt có ống bọc bảo vệ / lót cao su không tiếp xúc trực tiếp kim loại vào composite GRE.',
      'Đủ double nut (2 đai ốc khóa) trên nhánh U-bolt.',
    ],
  },
  {
    code: 'A03-2000M',
    category: 'ANCILLARY_GRE',
    titleVi: 'Clamp Vertical Stopper Rubber Lined (Chặn đứng lót cao su)',
    keyChecksVi: [
      'Kiểm tra hướng chặn tải trọng đứng (ống đi đứng) khớp với ISO.',
      'Phải có lót cao su đầy đủ, bề mặt đế tựa phẳng lên gối đỡ phụ.',
    ],
  },
  {
    code: 'A07-2000M / R03-2000M / R03-2420',
    category: 'ANCILLARY_GRE',
    titleVi: 'Clamp Rest / Support có lót cao su (Đỡ trượt cho GRE)',
    keyChecksVi: [
      'Cho phép ống dịch chuyển dọc trục khi giãn nở nhiệt/áp suất thử.',
      'KHÔNG hàn dính shoe vào dầm phụ ("CLAMP SHOE NOT WELD TO SECONDARY SUPPORT").',
    ],
  },
  {
    code: 'G05-2000M / G05-2000M-FP / G02',
    category: 'ANCILLARY_GRE',
    titleVi: 'U-Clamp Guide / Protection Sleeve (Dẫn hướng cho GRE)',
    keyChecksVi: [
      'Kiểm tra khe hở dẫn hướng (Guide gap) theo Standard 00003-00 (thường ~2-3mm không kẹp cứng).',
      'Với mã G05-2000M-FP: kiểm tra vòng đệm lót vừa khít lớp vỏ chống cháy 7mm.',
    ],
  },
  {
    code: 'FG-CL-150-HD / FGR-CL150-HD / FA-CL150-HD',
    category: 'ANCILLARY_GRE',
    titleVi: 'Anchor / Guide Rest — Flange Frame Cl.150 Heavy Duty',
    keyChecksVi: [
      'Khung kẹp cố định trực tiếp tại cổ mặt bích/van nặng (Butterfly Valve VW-50 / Deluge Valve).',
      'Đủ mặt bích ép & bulong neo chặt vào dầm đỡ dưới van tránh mô-men xoắn lên cổ bích GRE.',
    ],
  },
  {
    code: 'SP-22 / SP-23 / SP-24 / SP-26 / SP-27 / SP-31 / SP-34 / SP-39 / SP-43 (STD)',
    category: 'STD',
    titleVi: 'Gối đỡ tiêu chuẩn kết cấu thép (Standard Pipe Support Schedule)',
    keyChecksVi: [
      'Kiểm tra tiết diện thép hình (W6x20, W8x31, L4x4x1/2, Pipe Ø114.3/Ø168.3) & kích thước L/H khớp bảng CPPT Pipe Support Schedule.',
      'Kiểm tra đúng tọa độ Datum (E/N/U) và hướng nhìn Orientation (N/S/E/W).',
      'Weep hole (lỗ thoát hơi khi hàn hộp/base plate) PHẢI BỊT BẰNG MASTIC, CẤM HÀN KÍN.',
      'Mọi cạnh cắt sắc phải mài vát tối thiểu 2mm (chuẩn ISO 8501-3 P3) trước khi sơn.',
    ],
  },
  {
    code: 'Piping-SPS (< 25MT & H < 2.5m) / Structural-SPS (>= 25MT hoặc H >= 2.5m)',
    category: 'PIPING_SPS',
    titleVi: 'Gối đỡ đặc biệt (Special Pipe Support - SPS Detail Drawing)',
    keyChecksVi: [
      'Phân loại tải: Piping-SPS (tải đứng < 25MT, cao < 2.5m) vs Structural-SPS (> 25MT hoặc > 2.5m).',
      'Đọc đúng góc nhìn VIEW LOOKING NORTH / WEST trên bản vẽ SPS.',
      'Mối hàn fillet tối thiểu 0.7 x min thickness hoặc >= 6mm, full penetration U.N.O.',
      'Nếu bản vẽ ghi "WING PLATE AND STIFFENER PLATE BY STRUCTURE": phối hợp kết cấu xác nhận đã gắn đủ bản mã.',
    ],
  },
];

export const A12_SEVEN_STEPS_VI = [
  'Bước 0 (Điều kiện tiên quyết): Mối dán keo PSX-60 đã đủ thời gian curing hoàn toàn (Table 2.1), đã nghiệm thu ngoại quan và ghi Joint ID.',
  'Bước 1 (Xác nhận loại Fitting): Kiểm tra nhãn Fitting — 2000M-FP-PP-G bắt buộc phủ PSX-111 (3oz, cam đỏ); 2000M-FP-PP-B bắt buộc phủ RP-10 (6oz, đen). KHÔNG dùng để dán ống!',
  'Bước 2 (Đánh dấu & Mài 30 mm): Đo cách mép Fitting đúng 30 mm, dán băng keo che chắn giới hạn mép gọn, mài nhám 40–60 grit sạch khô (không bụi/dầu).',
  'Bước 3 (Kiểm soát môi trường): T <= 40°C, độ ẩm RH <= 85%, không thi công dưới trời mưa/ẩm. Nếu < 20°C (PSX-111) phải sấy ấm bề mặt >= 20°C.',
  'Bước 4 (Kiểm tra Kit & Trộn 100%): Kiểm tra đủ số lượng Kit theo size ống, Batch No., Expiry Date (bảo quản 0–38°C). Đổ 100% Part B vào Part A, trộn đều tối thiểu 60 giây (CẤM chia lẻ kit!).',
  'Bước 5 (Thi công & Đo WFT khi ướt): Trét đều phủ kín tràn mép Fitting, không rỗ khí/pinhole/chảy sệ/nứt. Đo ngay bằng kim đo (pins): PSX-111 >= 7 mm (wet); RP-10 >= 2 mm (wet).',
  'Bước 6 (Đóng rắn & Nghiệm thu): Để tự đóng rắn (không va chạm khi đang khô). Lỗi rỗ/nứt/mỏng phải mài 40–60 grit làm sạch và phủ lại.',
  'Bước 7 (P05-A Flange Cover): Giữ hở mặt bích khi thử áp (P02-A/P04-A). Sau thử áp ĐẠT, bọc 100% Flange Cover bằng keo Pitt-Char XP + lưới/băng thủy tinh + dây SS316, để đóng rắn 5–6 giờ.',
];

export const A12_FIVE_COMMON_MISTAKES_VI = [
  '1. Mài nhám chưa kỹ (chỉ đánh qua loa lớp bóng, keo dễ bong tách).',
  '2. Quét keo quá mỏng làm lộ vết mài bên dưới.',
  '3. Không phủ kín hết phần đã mài giới hạn 30 mm.',
  '4. Keo không phủ tràn qua mép Fitting hoặc chưa đạt WFT (>= 7 mm với PSX-111 / >= 2 mm với RP-10).',
  '5. Va đập trầy xước khi cẩu lắp/vận chuyển ngoài bãi mà không touch-up lại.',
];
