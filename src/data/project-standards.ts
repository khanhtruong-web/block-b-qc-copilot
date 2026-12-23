import { TORQUE_RATINGS, decimal, torqueTable } from '@/data/bolting';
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
      'Đế support GRE hàn hay không tuỳ loại (00003-00): A01, A03, G02, FA phải HÀN đế 6 mm kín chu vi; R03, G07, FG, FGR, FR KHÔNG hàn đế; A02, G05 bắt bulong. Weep hole gối đỡ phải bịt bằng Mastic, KHÔNG hàn kín.',
    specReferences: ['PQ-CPC0-PIP-STD-MPC-00003-00', '50006-00 Sec 6.2'],
    evidenceType: 'WELD_ATTACH',
  },
  {
    id: 'P02A-1.05',
    sheet: 'P02-A',
    section: 'Preparatory Checks',
    clauseNo: '1.05',
    officialTextEn: 'Ensure that all vents and drains are installed. (Add temporary vents and drains for testing as required).',
    titleVi: 'Đủ Vent điểm cao & Drain điểm thấp (bổ sung điểm xả tạm nếu cần)',
    howToCheckVi:
      'Kiểm tra điểm cao nhất trên tuyến (ví dụ Air Release Valve SPSV-...) có van xả khí để đuổi sạch 100% bọt khí khi bơm nước, và mọi điểm thấp (low point / bleed line) có van xả đáy.',
    specReferences: ['Checksheet P02-A 1.05', 'P&ID High-Point Vent Notes'],
    evidenceType: 'VENTS_DRAINS_TEST',
  },
  {
    id: 'P02A-1.06',
    sheet: 'P02-A',
    section: 'Preparatory Checks',
    clauseNo: '1.06',
    officialTextEn: 'Confirm that correct specification of bolts and gaskets are installed at all mechanical joints.',
    titleVi: 'Đúng chủng loại Bulong, Long-đền SS316 & Gasket ở mọi flange',
    howToCheckVi:
      'Kiểm tra flange GRE Flat Face (FF) dùng gasket Full Face 3.2mm Neoprene (Shore A 60±5), bulong A193-B8M Cl.2 phủ PTFE màu Xám (RAL 7048) siết KHÔ và CÓ ĐỦ long-đền phẳng SS316 dưới cả đầu bulong và đai ốc. Kiểm tra riêng các vị trí flange RF hoặc gasket Flat Ring.',
    juniorTrapWarningVi:
      'BẪY LỚN NHẤT: Lắp nhầm gasket xoắn RF (Spiral Wound) vào flange GRE Flat Face (FF) hoặc thiếu long-đền phẳng sẽ làm nứt vỡ flange ngay khi siết!',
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
      'Mở bảng Bolt Tightening Completion Summary (đính kèm P-05A) và đối chiếu thực địa: mọi flange vĩnh viễn và blind flange tạm (Test Blind màu Đỏ, bulong B7/2H tạm) đều phải có Tag đánh số, được siết đúng lực GRE/kim loại (không vượt Max Torque) và ghi nhận trạng thái.',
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
      'Kiểm tra nhãn in trên thân ống: Spec A10 dùng Bondstrand 2420 (20 Bar) hoặc 2000M; Spec A12 dùng Bondstrand 2000M-FP-PPG / 2000M-FP-PPB (16 Bar, có sẵn vỏ chống cháy 7mm). Nhánh nhỏ Cu-Ni dùng đúng ASTM B466 UNS C7060X WT 2.0/2.5mm. Đủ độ sâu cắm (Scribe line) hoặc khoảng hở flange.',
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
      'Kiểm tra ký hiệu đúc/dập trên thân phụ kiện Cu-Ni, flange C7060X, khớp nối 150#/20 Bar hoặc 16 Bar. Nếu không có phụ kiện thép rèn áp cao, xác nhận khớp 100% rating 150# / PN20 trong bảng vật tư ISO.',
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
    officialTextEn:
      'Confirm that all instruments relief valves, bursting discs and specified control valves have been removed for pressure test.',
    titleVi: 'Tháo đồng hồ áp, PSV/SPSV, Bursting Disc, RO, Y-Strainer, Control Valve',
    howToCheckVi:
      'Đối chiếu khung đỏ "Remove during Hydrotest" trên ISO và các thẻ thiết bị trên P&ID: xác nhận đã tháo Restriction Orifice (RO), Y-Strainer (SPYS), Deluge Valve / Control Valve / PSV hoặc các đồng hồ PIT/PI/PG nhạy áp nằm trong vùng thử 24–28.5 Barg.',
    juniorTrapWarningVi:
      'Các item RO và SPYS thường nằm rải rác giữa hàng chục tờ ISO — kiểm tra theo danh sách "Tháo trước P02-A" được App bóc sẵn.',
    specReferences: ['Checksheet P02-A 2.05'],
    evidenceType: 'INSTRUMENTS_REMOVE',
  },
  {
    id: 'P02A-2.06',
    sheet: 'P02-A',
    section: 'Inspection Checks',
    clauseNo: '2.06',
    officialTextEn: 'Check that all flanges are blinded off.',
    titleVi: 'Xác nhận toàn bộ flange ranh giới đã được bịt Blind Flange đúng cấp áp',
    howToCheckVi:
      'Kiểm tra tất cả điểm đầu/cuối ranh giới thử áp (TP Tie-in, van biên, đầu chờ thiết bị, vị trí tháo Y-Strainer/RO/DV) đã bịt blind flange đúng chiều dày chịu áp 24–28.5 Barg. Nếu dùng blind thép carbon áp vào flange CRA/Inox phải có tấm lót cách ly.',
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
      'Rà 100% các nhánh phun Deluge hoặc nhánh Hydrant/Monitor: phải tháo rời Spray Nozzle trước thử áp và nút kín đầu ren 1/2" NPTF bằng nút bít áp lực đạt chuẩn.',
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
      'CHỐT CHẶN A12: Tuyệt đối không ký P05-A nếu bất kỳ flange GRE A12 nào chưa lắp hộp Flange Cover hoặc mối dán chưa phủ PSX-111/RP-10 đạt chuẩn WFT!',
    specReferences: ['50006-00 Sec 6.4-6.5 & App. 6,7,8', 'WI A12', '50009-00 Sec 5.4'],
    evidenceType: 'PRESERVATION_A12_COVER',
  },
  {
    id: 'P05A-2.01',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.01',
    officialTextEn: 'Confirm Flange management completion status (all tested and witness joints) are correct and attached.',
    titleVi: 'Hoàn tất Flange Management, thay GASKET MỚI 100% & đủ chữ ký Tested/Witness',
    howToCheckVi:
      'MỌI flange đã mở ra trong hoặc sau khi thử áp (để tháo blind/spade, lắp RO/Strainer/Valve) BẮT BUỘC thay GASKET MỚI 100% (tuyệt đối không dùng lại gasket cũ theo 50010-00 Sec 5.10 & 50009-00 Sec 5.3). Xác nhận bảng Bolt Tightening Summary (Sheet 2..N) điền đủ lực siết Torque/Tensioner, gắn thẻ Flange Tag nhựa và đủ chữ ký nghiệm thu.',
    juniorTrapWarningVi:
      'CẤM dùng lại Gasket đã tháo! Phải đối chiếu đủ từng Unique Tag trên bảng Bolt Tightening Completion Summary — không để trống cột lực siết và Tested/Witness Joint.',
    specReferences: ['50010-00 Sec 5.10 & Sec 6', '50009-00 Sec 5.3-5.4'],
    evidenceType: 'FLANGE_DB',
  },
  {
    id: 'P05A-2.02',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.02',
    officialTextEn: 'Ensure that all permanent vents and drains have been correctly installed.',
    titleVi: 'Kiểm tra hoàn thiện toàn bộ Vent & Drain cố định (kèm nút bít/nắp chụp)',
    howToCheckVi:
      'Kiểm tra tất cả van xả khí (vent), xả đáy (drain), bleed valve cố định theo P&ID & ISO đã lắp đúng vật liệu, đúng rating và lắp đủ blind flange / nút bít đầu ra (plug/cap) ở trạng thái đóng an toàn.',
    specReferences: ['50009-00 Sec 5.4'],
    evidenceType: 'PERM_VENTS_DRAINS',
  },
  {
    id: 'P05A-2.03',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.03',
    officialTextEn: 'Confirm that all temporary spades, bobbins, vents and drains have been removed, and openings have been closed in accordance with specifications.',
    titleVi: 'Tháo sạch 100% Spade, Bobbin, Bích mù tạm, Vent/Drain tạm (màu Đỏ)',
    howToCheckVi:
      'Đối chiếu danh sách phụ kiện tạm màu Đỏ đã ghi ở bước P02-A (2.04): xác nhận đã tháo toàn bộ temporary spades, test blinds, bobbin pieces, temporary vents/drains, bulong tạm B7/2H, và đóng kín các đầu nối bằng vật tư line-class chính thức.',
    specReferences: ['50009-00 Sec 5.3-5.4', '50010-00 Sec 5.5-5.6'],
    evidenceType: 'TEMP_REMOVED',
  },
  {
    id: 'P05A-2.04',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.04',
    officialTextEn: 'Ensure that Support Gags have been removed where applicable (it may be required to leave some in place to be removed offshore).',
    titleVi: 'Tháo chốt khóa gối đỡ lò xo (Support Gags) trừ mục giữ lại tháo Offshore',
    howToCheckVi:
      'Kiểm tra toàn bộ Spring Hanger đã được khóa gag khi thử áp ở P02-A (2.07): tháo chốt gag (trừ các spring hanger quy định giữ gag tới khi lắp đặt offshore theo 50009-00 Sec 5.4 thì đánh dấu ghi chú rõ ràng).',
    specReferences: ['50009-00 Sec 5.4'],
    evidenceType: 'GAGS_REMOVED',
  },
  {
    id: 'P05A-2.05',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.05',
    officialTextEn: 'Confirm that all process blinds and spades have been correctly installed as indicated on P&ID along with Flange management tags',
    titleVi: 'Lắp đặt đúng Process Blinds / Spades theo P&ID kèm Flange Tag',
    howToCheckVi:
      'Kiểm tra các vị trí blind/spade công nghệ cố định (ví dụ blind flange chờ tương lai FUTURE hoặc flange đầu nhánh xả) đúng vật liệu/rating trên P&ID & ISO và đã treo Flange Management Tag.',
    specReferences: ['50009-00 Sec 5.4', '50010-00 Sec 5.4'],
    evidenceType: 'PROCESS_BLINDS',
  },
  {
    id: 'P05A-2.06',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.06',
    officialTextEn: 'Ensure that Spectacle blinds are in the correct position as indicated on P&ID.',
    titleVi: 'Kiểm tra chiều xoay Spectacle Blind (Figure-8) đúng trạng thái vận hành P&ID',
    howToCheckVi:
      'Kiểm tra mọi Spectacle Blind (bích số 8) / Spacer & Spade xem phần "Open" (lỗ thông) hay phần "Closed" (đặc) đang hướng vào tâm ống khớp chính xác trạng thái vận hành bình thường trên P&ID (thường tai lồi chỉ báo ở ngoài giúp nhận diện nhanh).',
    specReferences: ['50009-00 Sec 5.3-5.4'],
    evidenceType: 'SPECTACLE_BLINDS',
  },
  {
    id: 'P05A-2.07',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.07',
    officialTextEn: 'Confirm that Extended spindles and chain wheels for specified valves have been correctly installed.',
    titleVi: 'Lắp đặt đúng tay van nối dài (Extended Spindles) & Chain Wheels',
    howToCheckVi:
      'Kiểm tra sau khi hoàn trả van và tháo giàn giáo thử áp: tay quay nối dài, xích kéo hoạt động trơn tru, không bị cấn va vào đường ống hay kết cấu bên cạnh.',
    specReferences: ['50009-00 Sec 5.4'],
    evidenceType: 'EXTENDED_SPINDLES',
  },
  {
    id: 'P05A-2.08',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.08',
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
    id: 'P05A-2.09',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.09',
    officialTextEn: 'Confirm all special items (spring hanger, corrosion probe, …) are installed in accordance the Isometrics, Pipe support drawing and P&ID.',
    titleVi: 'Hoàn trả đủ thiết bị đặc biệt (SP-items, Spring Hanger, RO, Strainer)',
    howToCheckVi:
      'Kiểm tra đã lắp lại toàn bộ Restriction Orifice (RO — đúng chiều mũi tên/lỗ trích), Y-Strainer (SPYS — đúng hướng dòng chảy), thiết bị đặc biệt (SP-items), Air Release Valve (SPSV) theo P&ID và ISO.',
    specReferences: ['50009-00 Sec 5.3-5.4'],
    evidenceType: 'SPECIAL_ITEMS',
  },
  {
    id: 'P05A-2.10',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.10',
    officialTextEn: 'Ensure that the Installation of Piping , Valve , Pipe support , Instruments and Mechanical equipment are installed in accordance to the Isometrics, Pipe support drawing and P&ID.',
    titleVi: 'Kiểm tra đồng bộ Đường ống, Van, Gối đỡ, Thiết bị đo & Đầu phun Sprinkler',
    howToCheckVi:
      'Kiểm tra lắp lại 100% đầu phun Deluge Spray Nozzle (đúng K-factor & góc phun trên bảng P&ID, siết giữ bushing bằng 2 cờ-lê theo 50006-00 Sec 6.6), toàn bộ Pressure Gauge/Transmitter, Van và Gối đỡ (đã siết đủ bu-lông kẹp, đủ khe hở guide, không cấn xước ống).',
    specReferences: ['50009-00 Sec 5.3-5.4', '50006-00 Sec 6.6'],
    evidenceType: 'FULL_REINSTALL',
  },
  {
    id: 'P05A-2.11',
    sheet: 'P05-A',
    section: 'Inspection Checks',
    clauseNo: '2.11',
    officialTextEn: 'Ensure that all pipe penetration collars have been correctly installed.',
    titleVi: 'Kiểm tra hoàn thiện cổ ống xuyên sàn (Deck Penetration Collars)',
    howToCheckVi:
      'Đi kiểm tra từng vị trí DECK PENETRATION ghi trên ISO: đảm bảo vòng cổ xuyên sàn / seal chống cháy / lót bảo vệ ống GRE tại lỗ xuyên sàn được lắp kín và không cọ sát kim loại trực tiếp vào ống GRE.',
    specReferences: ['50009-00 Sec 5.4', 'ISO Drawings'],
    evidenceType: 'PENETRATION_COLLARS',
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

/** PQ-CPC0-CNS-PCD-MPC-50010-00 App. 7 (tr. 40–43), đủ mọi cỡ */
export const METALLIC_TORQUE_TABLE: MetallicTorqueRow[] = TORQUE_RATINGS.flatMap((rating) =>
  torqueTable(rating).map((r) => ({
    rating: rating as MetallicTorqueRow['rating'],
    flangeSize: `${r.size}"`,
    numBolts: r.bolts,
    boltSize: `${r.dia}"`,
    boltSizeDecimal: decimal(r.dia),
    boltStressMpa: r.mpa,
    boltLoadKn: r.kn,
    targetTorqueNm: r.nm,
  }))
);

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
  { size: '24" – 40"', ci: 1.5, co: 4 },
];

/** 50006-00 ghi hai bảng khác nhau: Table 2.4 tr. 19 và tờ hướng dẫn của hãng tr. 33. App dùng số ngắn hơn */
export const PSX60_POT_LIFE = [
  { tempC: 5, minutes: 70 },
  { tempC: 16, minutes: 40 },
  { tempC: 21, minutes: 30 },
  { tempC: 27, minutes: 20 },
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
  '5"': { psx111_2000m_3oz: 2, psx111_2420_3oz: null, rp10_2000m_6oz: 0.5, rp10_2420_6oz: null },
  '6"': { psx111_2000m_3oz: 2, psx111_2420_3oz: 3, rp10_2000m_6oz: 0.5, rp10_2420_6oz: 0.5 },
  '8"': { psx111_2000m_3oz: 4, psx111_2420_3oz: 3, rp10_2000m_6oz: 0.75, rp10_2420_6oz: 0.5 },
  '10"': { psx111_2000m_3oz: 5, psx111_2420_3oz: 5, rp10_2000m_6oz: 0.75, rp10_2420_6oz: 0.75 },
  '12"': { psx111_2000m_3oz: 7, psx111_2420_3oz: 6, rp10_2000m_6oz: 1.0, rp10_2420_6oz: 1.0 },
  '14"': { psx111_2000m_3oz: 7, psx111_2420_3oz: 7, rp10_2000m_6oz: 1.0, rp10_2420_6oz: 1.0 },
  '16"': { psx111_2000m_3oz: 9, psx111_2420_3oz: 9, rp10_2000m_6oz: 1.25, rp10_2420_6oz: 1.25 },
  '18"': { psx111_2000m_3oz: 11, psx111_2420_3oz: 10, rp10_2000m_6oz: 1.5, rp10_2420_6oz: 1.5 },
  '20"': { psx111_2000m_3oz: 13, psx111_2420_3oz: 12, rp10_2000m_6oz: 1.75, rp10_2420_6oz: 1.5 },
  '22"': { psx111_2000m_3oz: 15, psx111_2420_3oz: 14, rp10_2000m_6oz: 2.0, rp10_2420_6oz: 1.75 },
  '24"': { psx111_2000m_3oz: 20, psx111_2420_3oz: 16, rp10_2000m_6oz: 2.25, rp10_2420_6oz: 2.0 },
  '26"': { psx111_2000m_3oz: null, psx111_2420_3oz: null, rp10_2000m_6oz: 2.5, rp10_2420_6oz: 2.25 },
  '28"': { psx111_2000m_3oz: null, psx111_2420_3oz: null, rp10_2000m_6oz: 2.75, rp10_2420_6oz: 2.5 },
  '30"': { psx111_2000m_3oz: null, psx111_2420_3oz: null, rp10_2000m_6oz: 3.0, rp10_2420_6oz: 2.75 },
  '32"': { psx111_2000m_3oz: null, psx111_2420_3oz: null, rp10_2000m_6oz: 3.25, rp10_2420_6oz: 3.0 },
  '36"': { psx111_2000m_3oz: null, psx111_2420_3oz: null, rp10_2000m_6oz: 4.0, rp10_2420_6oz: 3.5 },
  '40"': { psx111_2000m_3oz: null, psx111_2420_3oz: null, rp10_2000m_6oz: 4.75, rp10_2420_6oz: 4.25 },
};

export const A12_SEVEN_STEPS_VI = [
  'Bước 0 (Điều kiện tiên quyết): Mối dán keo PSX-60 đã đủ thời gian curing hoàn toàn (Table 2.1), đã nghiệm thu ngoại quan và ghi Joint ID.',
  'Bước 1 (Xác nhận loại Fitting): Kiểm tra nhãn Fitting — 2000M-FP-PP-G bắt buộc phủ PSX-111 (3oz, cam đỏ); 2000M-FP-PP-B bắt buộc phủ RP-10 (6oz, đen). KHÔNG dùng để dán ống!',
  'Bước 2 (Đánh dấu & Mài 30 mm): Đo cách mép Fitting đúng 30 mm, dán băng keo che chắn giới hạn mép gọn, mài nhám 40–60 grit sạch khô (không bụi/dầu).',
  'Bước 3 (Kiểm soát môi trường): T <= 40°C, độ ẩm RH <= 85%, không thi công dưới trời mưa/ẩm. Nếu < 20°C (PSX-111) phải sấy ấm bề mặt >= 20°C.',
  'Bước 4 (Kiểm tra Kit & Trộn 100%): Kiểm tra đủ số lượng Kit theo size ống, Batch No., Expiry Date (bảo quản 0–38°C). Đổ 100% Part B vào Part A, trộn đều tối thiểu 60 giây (CẤM chia lẻ kit!).',
  'Bước 5 (Thi công & Đo WFT khi ướt): Trét đều phủ kín tràn mép Fitting, không rỗ khí/pinhole/chảy sệ/nứt. Đo ngay bằng kim đo (pins): PSX-111 >= 7 mm (wet); RP-10 >= 2 mm (wet).',
  'Bước 6 (Đóng rắn & Nghiệm thu): Để tự đóng rắn (không va chạm khi đang khô). Lỗi rỗ/nứt/mỏng phải mài 40–60 grit làm sạch và phủ lại.',
  'Bước 7 (P05-A Flange Cover): Giữ hở flange khi thử áp (P02-A/P04-A). Sau thử áp ĐẠT, bọc 100% Flange Cover bằng keo Pitt-Char XP + lưới/băng thủy tinh + dây SS316, để đóng rắn 5–6 giờ.',
];

export const A12_FIVE_COMMON_MISTAKES_VI = [
  '1. Mài nhám chưa kỹ (chỉ đánh qua loa lớp bóng, keo dễ bong tách).',
  '2. Quét keo quá mỏng làm lộ vết mài bên dưới.',
  '3. Không phủ kín hết phần đã mài giới hạn 30 mm.',
  '4. Keo không phủ tràn qua mép Fitting hoặc chưa đạt WFT (>= 7 mm với PSX-111 / >= 2 mm với RP-10).',
  '5. Va đập trầy xước khi cẩu lắp/vận chuyển ngoài bãi mà không touch-up lại.',
];
