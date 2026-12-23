export type PageCategory =
  | 'COVER'
  | 'P01_A'
  | 'P02_A'
  | 'P03_A'
  | 'P04_A'
  | 'P05_A'
  | 'P05_A_BOLT'
  | 'LINE_LIST'
  | 'PID'
  | 'ISO'
  | 'SUPPORT_SPS'
  | 'SUPPORT_STD'
  | 'OTHER';

export interface PageIndexEntry {
  pageNumber: number;
  category: PageCategory;
  title: string;
  drawingNo?: string;
  lineNo?: string;
  tags: string[];
  flags: string[];
}

export interface SpoolIndexItem {
  itemNo: number;
  lineNo: string;
  isoDrawing: string;
  isoRev: string;
  spoolNo: string;
  pidNo: string;
  pidRev: string;
  comment?: string;
  isFowOnly?: boolean;
  sourcePage: number;
}

export interface LineListItem {
  itemNo: number;
  pipeSpec: string;
  testPackage: string;
  lineNo: string;
  lineSize: string;
  fluidCode: string;
  pidNos: string[];
  from: string;
  to: string;
  designPressureBarg: number | null;
  designTempMaxC: number | null;
  testMedium: string;
  testPressureBarg: number | null;
  testDuration: string;
  wallThickness: string;
  stressCritical: boolean;
  paintingCode: string;
  sourcePage: number;
  designTempMinC?: number | null;
  operatingPressureBarg?: number | null;
  insulation?: string;
  ndt?: string;
  pwht?: string;
  flushingMedium?: string;
}

export interface PidSummary {
  pidNo: string;
  rev: string;
  title: string;
  /** số, Rev, tên đã đọc từ khung tên */
  titled?: boolean;
  sourcePage: number;
  mocRefs: string[];
  /** x, y: tâm chữ tag trên trang P&ID (point, gốc trên-trái) */
  lockingValves: { tag: string; state: 'CSO' | 'CSC' | 'LO' | 'LC' | 'NC' | 'NO'; x?: number; y?: number }[];
  delugeValves: string[];
  safetyReliefValves: string[];
  notesHighlights: string[];
  redMarkupHints: string[];
  /** mã loại van (VB-105, VW-50…) ghi cạnh tag van */
  valveTypes?: { tag: string; code: string; x: number; y: number }[];
}

export interface IsoDrawingSummary {
  isoDrawing: string;
  sheet: string;
  rev: string;
  lineNo: string;
  pidNo: string;
  testPressureBarg: number | null;
  paintingCode: string;
  sourcePage: number;
  supportTags: string[];
  valveTags: {
    tag: string;
    kind: 'BALL' | 'BUTTERFLY' | 'GLOBE' | 'CHECK' | 'DELUGE' | 'OTHER';
    lockState?: string;
    spindleOri?: string;
    leverOri?: string;
  }[];
  deckPenetrations: string[];
  slopes: string[];
  jointStats: {
    shopJoints: number;
    fieldJoints: number;
    fieldFitJoints: number;
    shopWelds: number;
    fieldWelds: number;
    supportWelds: number;
  };
  flags: {
    hasGre2420: boolean;
    hasGre2000M: boolean;
    hasFpPpG: boolean;
    hasFpPpB: boolean;
    hasCuNiHybrid: boolean;
    hasRemoveDuringHydrotest: boolean;
    hasNoHydrotest: boolean;
    hasRlmu: boolean;
    hasFlatRingGasket: boolean;
    hasRfSpiralWound: boolean;
    hasHold: boolean;
  };
  removeItems: { tagOrDesc: string; reason: string }[];
}

export interface FlangeJointRecord {
  no: number;
  uniqueTag: string;
  isoDrawing: string;
  sheet: string;
  jointTagNumber: string;
  sizeClassType: string;
  sizeInch: string;
  rating: string;
  facing: 'FF' | 'RF' | 'RTJ' | 'UNKNOWN';
  pipeSpec: string;
  isGreFlange: boolean;
  torqueLoadSpec: string;
  tensionerPassPsi: string;
  testedOrWitness: 'Tested' | 'Witness' | 'Pending';
  verified: boolean;
  gasketReplacedNew?: boolean;
  flangeCoverInstalled?: boolean;
  remarks: string;
  sourcePage: number;
}

/** Kích thước khung support trong CPPT Pipe Support Schedule (mm) */
export interface SupportFrame {
  members: string[];
  cuts: number[];
  L?: number;
  L1?: number;
  H?: number;
  H1?: number;
  H2?: number;
  kg?: number;
  holes: { at?: number; ctrs?: number; dia?: number }[];
  plate?: string;
  stiffener?: string;
  doc?: string;
  lot?: string;
}

export interface PipeSupportRecord {
  tag: string;
  lineNo: string;
  category: 'STD' | 'PIPING_SPS' | 'STRUCTURAL_SPS';
  supportCode: string;
  ancillaryCode?: string;
  memberSizes: string[];
  datum?: { east: number; north: number; vertical: number } | null;
  orientation?: string;
  weldTarget?: string;
  isGrePipe: boolean;
  isFpSupport: boolean;
  hasRubberLiningReq: boolean;
  hasNoWeldClampRule: boolean;
  hasMasticWeepHoleRule: boolean;
  remarks: string;
  sourcePage: number;
  verified?: boolean;
  frame?: SupportFrame;
  /** số liệu trên tờ Special Pipe Support Detail */
  sps?: SpsDetail;
}

export interface SpsDetail {
  /** các tờ sau của cùng mã, nếu có */
  sheets?: number[];
  drawingNo: string;
  rev: string;
  /** các ống nằm trên support */
  lines: { no: string; line: string; calc: string }[];
  /** Material list: qty là số tấm, hoặc chiều dài cắt (mm) nếu là thép hình và ống */
  materials: { no: string; desc: string; mat: string; qty: string; kg: string }[];
  totalKg?: number;
  levels: string[];
  existing: string[];
  notes: string[];
}

export interface JuniorTrapAlert {
  id: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  phase: 'P02_A' | 'P05_A' | 'BOTH' | 'BOLTS' | 'A12_FP' | 'SUPPORT';
  category: string;
  title: string;
  description: string;
  actionRequired: string;
  affectedItems: string[];
  sourcePages: number[];
  acknowledged?: boolean;
}

export interface AiAnalysisResult {
  analyzedAt: string;
  model: string;
  executiveSummaryVi: string;
  topSiteTrapsVi: string[];
  pidRedlineFindings: {
    page: number;
    pidNo: string;
    findingsVi: string[];
    boundaryNotes: string;
  }[];
  isoSpecialFindings: {
    page: number;
    isoDrawing: string;
    findingsVi: string[];
  }[];
  juniorWalkthroughTipsVi: string[];
}

export interface TestPackData {
  /** phiên bản bộ bóc dữ liệu; thấp hơn bản hiện tại thì app tự đọc lại PDF */
  v?: number;
  id: string;
  fileName: string;
  totalPages: number;
  parsedAt: string;
  sourceType: 'SAMPLE_PRELOADED' | 'USER_PDF_LOCAL' | 'USER_PDF_AI';
  cover: {
    testPackNo: string;
    system: string;
    systemDesc: string;
    subSystem: string;
    subSystemDesc: string;
    description: string;
    testMedium: string;
    testPressureBarg: number | null;
    designPressureBarg: number | null;
    designTempC: number | null;
    testDuration: string;
    pipeSpecs: string[];
    paintingCode: string;
    hasSamplePdfNotice?: boolean;
  };
  pageIndex: PageIndexEntry[];
  spools: SpoolIndexItem[];
  lineList: LineListItem[];
  pids: PidSummary[];
  isos: IsoDrawingSummary[];
  flanges: FlangeJointRecord[];
  supports: PipeSupportRecord[];
  /** trang có bản vẽ / bảng kê của từng support tag */
  supportPages?: Record<string, number>;
  traps: JuniorTrapAlert[];
  aiAnalysis?: AiAnalysisResult;
}

export type CheckStatus = 'PENDING' | 'PASS' | 'NA' | 'PUNCH';

export interface ChecksheetClauseDefinition {
  id: string; // e.g., 'P02A-1.01'
  sheet: 'P02-A' | 'P05-A';
  section: 'Preparatory Checks' | 'Inspection Checks';
  clauseNo: string; // '1.01'
  officialTextEn: string;
  titleVi: string;
  howToCheckVi: string;
  juniorTrapWarningVi?: string;
  specReferences: string[];
  evidenceType:
    | 'SYSTEM_DOCS'
    | 'NDE_GRE_BOND'
    | 'LINE_CHECK'
    | 'WELD_ATTACH'
    | 'INSTRUMENTS_REMOVE'
    | 'BOLTS_GASKETS'
    | 'FLANGE_DB'
    | 'PIPE_SCHEDULE'
    | 'FORGED_RATING'
    | 'BRANCH_REINF'
    | 'EXTENDED_SPINDLES'
    | 'CHECK_VALVES'
    | 'BALL_VALVES'
    | 'GLOBE_VALVES'
    | 'TEMP_STOPS_SPADES'
    | 'VENTS_DRAINS_TEST'
    | 'BLIND_FLANGES'
    | 'SUPPORTS_GAGS'
    | 'NOZZLES_PLUGGED'
    | 'SAFE_TO_PRESSURIZE'
    | 'P01A_ATTACHED'
    | 'HYDRO_COMPLETE'
    | 'DRAIN_DRY'
    | 'CHEM_OIL_FLUSH'
    | 'PRESERVATION_A12_COVER'
    | 'VALVE_LOCKS'
    | 'SPECIAL_ITEMS'
    | 'FULL_REINSTALL'
    | 'PENETRATION_COLLARS'
    | 'PERM_VENTS_DRAINS'
    | 'TEMP_REMOVED'
    | 'GAGS_REMOVED'
    | 'PROCESS_BLINDS'
    | 'SPECTACLE_BLINDS';
}

export interface CheckItemState {
  clauseId: string;
  status: CheckStatus;
  notes: string;
  punchId?: string;
  updatedAt: string;
}

export interface PunchItem {
  id: string;
  packId: string;
  packNo: string;
  clauseId?: string;
  isoDrawing?: string;
  lineNo?: string;
  tagNo?: string;
  sourcePage?: number;
  category: 'A' | 'B' | 'C';
  discipline: 'PIPING' | 'SUPPORT' | 'BOLT_FLANGE' | 'GRE_COATING' | 'VALVE_INST';
  title: string;
  description: string;
  specRef?: string;
  photoDataUrl?: string;
  status: 'OPEN' | 'CLOSED';
  createdBy: string;
  createdAt: string;
  closedAt?: string;
  /** lần đổi trạng thái gần nhất */
  updatedAt?: string;
}

export interface A12CoatingRecord {
  id: string;
  packId: string;
  isoDrawing: string;
  jointNo: string;
  sizeInch: string;
  fittingSeries: '2000M-FP-PP-G' | '2000M-FP-PP-B';
  coatingMaterial: 'PSX-111' | 'RP-10';
  requiredWftMm: number;
  measuredWftMm: number | null;
  batchNo: string;
  expiryDate: string;
  ambientTempC: number | null;
  humidityPct: number | null;
  tape30mmVerified: boolean;
  sanding40_60GritVerified: boolean;
  mix60sVerified: boolean;
  noDefectsVerified: boolean;
  status: 'PASS' | 'FAIL' | 'PENDING';
  updatedAt: string;
}

export type Map3DTargetKind = 'pack' | 'spool' | 'iso' | 'line' | 'sup' | 'tag';

export interface Map3DTarget {
  kind: Map3DTargetKind;
  code: string;
  label?: string;
  isoDrawing?: string;
  lineNo?: string;
}

export interface PidExplorerTarget {
  tp?: string;
  subsys?: string;
  dwg?: string;
  eq?: string;
  mode?: 'both' | 'hydro' | 'subsys';
}

export interface AppSettings {
  inspectorName: string;
  companyName: string;
  geminiApiKey: string;
  geminiModel: string;
  map3dBaseUrl: string;
  opsFindingsUrl: string;
  pidExplorerUrl: string;
}
