import {
  IsoDrawingSummary,
  Map3DTarget,
  SpoolIndexItem,
  TestPackData,
} from '@/types/qc';

export const CPPT_SYSTEM_TITLES: Record<string, string> = {
  '04': 'Wellhead & Pipeline Hydraulic Power Unit (HPU / TUTU)',
  '10': 'Primary Inlet Separation (Train 1 — 50% Capacity)',
  '11': 'Production & Pipeline Gas Compression Package (Train 1)',
  '12': 'Triethylene Glycol (TEG) Gas Dehydration & Regeneration (Train 1)',
  '13': 'Cryogenic Turbo-Expander & Booster Compressor Package (Train 1)',
  '14': 'Fixed-Bed Mercury Removal Unit (MRU Train 1)',
  '15': 'Export Pipeline Compressor Suction & Discharge System (Train 1)',
  '20': 'Primary Inlet Separation (Train 2 — 50% Capacity)',
  '21': 'Production & Pipeline Gas Compression Package (Train 2)',
  '22': 'Triethylene Glycol (TEG) Gas Dehydration & Regeneration (Train 2)',
  '23': 'Cryogenic Turbo-Expander & Booster Compressor Package (Train 2)',
  '24': 'Fixed-Bed Mercury Removal Unit (MRU Train 2)',
  '25': 'Export Pipeline Compressor Suction & Discharge System (Train 2)',
  '30': 'Vapour Recovery Unit (VRU) Compressor Package',
  '31': 'Sales Gas Custody Transfer Metering & Online Analyzer Shelter',
  '32': 'Subsea Infield Pipeline Risers, Pig Receivers & Inlet Manifold',
  '33': 'Sales Gas & Stabilized Condensate Pig Launchers & Export Risers',
  '34': 'Three-Phase Condensate Separation & Condensate Stabilization Column',
  '35': 'Stabilized Condensate Transfer & Export Pumping System',
  '36': 'Produced Water Treatment, Desanding, Hydrocyclone & Water Injection',
  '37': 'High-Pressure Water Injection Supply across Bridge to AQWA',
  '38': 'Fuel Gas Conditioning Package & HP/LP Fuel Gas Distribution',
  '40': 'Utility Gas, Vessel Blanketing & Flare Pilot/Ignition Gas Distribution',
  '42': 'High-Pressure (HP) Flare Collection Header, KO Drum & Flare Tip',
  '43': 'Low-Pressure (LP) Flare Collection Header, KO Drum & Flare Tip',
  '45': 'Non-Hazardous Open Drain Collection Network',
  '47': 'Segregated LP / MP / HP Closed Drain Headers & Drum',
  '48': 'Hazardous Open Drain Collection Network & Caisson Pump',
  '49': 'CPP Office Building Potable Cold/Hot Water & Sanitary Utilities',
  '50': 'Instrument Air Desiccant Dryers, Receiver (V-5001) & Distribution',
  '51': 'Main Air Compressors & Utility Air Distribution',
  '52': 'Membrane Nitrogen Generator, HP N2 Booster & Distribution',
  '53': 'Chemical Storage, Metering Injection Skids & Electrochlorination',
  '54': 'Diesel Fuel Bunkering, Purification & Distribution',
  '55': 'Sanitary Black & Grey Water Collection & Sewage Treatment Unit',
  '56': 'Waste Heat Recovery Units (WHRU) & Hot Oil Heating Medium Loop',
  '57': 'Platform Service / Utility Water Distribution Network',
  '58': 'Potable Water, Washdown & Demineralized Turbine Wash Water System',
  '60': 'Main Gas Turbine Generator Packages A, B & C',
  '80': 'Diesel Firewater Pump Packages & Firewater Ring Main Network',
  '82': 'Automatic Firewater Deluge & Spray Systems (Fire Zones 1–8)',
  '91': 'West & East Offshore Pedestal Cranes',
};

export function getCpptSystemDesc(systemCode: string): string {
  const m = (systemCode || '').match(/-(\d{2})$/);
  if (m && CPPT_SYSTEM_TITLES[m[1]]) return CPPT_SYSTEM_TITLES[m[1]];
  return 'Block B CPP Topside Piping System';
}

export function stripIsoShopSuffix(iso: string): string {
  return (iso || '').trim().replace(/-SD-\d+$/i, '');
}

export function getSpoolsForIso(
  pack: TestPackData | null,
  iso: Pick<IsoDrawingSummary, 'isoDrawing' | 'lineNo'>
): SpoolIndexItem[] {
  if (!pack) return [];
  const isoClean = stripIsoShopSuffix(iso.isoDrawing);
  const lineNorm = (iso.lineNo || '').trim().toUpperCase();
  return pack.spools.filter((sp) => {
    if (sp.isoDrawing) {
      if (sp.isoDrawing === iso.isoDrawing) return true;
      if (isoClean && stripIsoShopSuffix(sp.isoDrawing) === isoClean) return true;
    }
    if (lineNorm) {
      if (sp.lineNo.trim().toUpperCase() === lineNorm) return true;
      if (sp.spoolNo.trim().toUpperCase().startsWith(lineNorm)) return true;
    }
    return false;
  });
}

export function shortSpoolLabel(spoolNo: string): string {
  const clean = (spoolNo || '').trim();
  const m = clean.match(/(\.\d{3}-\d{2}[A-Z]?)$/i) || clean.match(/(-\d{2}[A-Z]?)$/);
  if (m) return `SP ${m[1].replace(/^\./, '')}`;
  return clean.slice(-10);
}

export const MAP3D_URL = 'https://bb1-3d-piping.vercel.app/';

/**
 * Khung 3D chạy ở địa chỉ thứ hai của cùng bản deploy, khác địa chỉ của app. Code của trang 3D là của bên khác,
 * tách địa chỉ thì trình duyệt không cho nó đọc gói test, ảnh và Gemini key đang lưu trong app.
 */
const MAP3D_FRAME = 'https://block-b-qc-copilot-khanh-truong.vercel.app';
const frameOrigin = () => (/^(localhost|127\.0\.0\.1)$|-khanh-truong\.vercel\.app$/.test(window.location.hostname) ? '' : MAP3D_FRAME);

const cleanMapUrl = (url?: string) => (url || MAP3D_URL).replace(/\?.*$/, '').replace(/\/?$/, '/');

/** Người dùng đổi địa chỉ Map 3D ở Cài đặt nâng cao thì mở thẳng trang đó, không qua cầu nối */
export const isOwnMap3D = (baseUrl?: string) => cleanMapUrl(baseUrl) !== MAP3D_URL;

/** embed: khung nằm trong app, app gửi mục tiêu khi model sẵn sàng. Mở ở tab riêng thì trang tự đọc mục tiêu từ địa chỉ */
export function buildBridgeMap3DUrl(target: Map3DTarget, packNo: string, embed = false): string {
  const params = new URLSearchParams();
  if (embed) params.set('embed', '1');
  params.set('kind', target.kind);
  params.set('code', target.code);
  if (packNo) params.set('pack', packNo);
  if (target.isoDrawing) params.set('iso', stripIsoShopSuffix(target.isoDrawing));
  if (target.lineNo) params.set('line', target.lineNo);
  return `${frameOrigin()}/map3d-bridge.html?${params.toString()}`;
}

/** Trang 3D gốc chỉ nhận ?spool=. Mục tiêu khác thì mở tại một spool cùng ISO, đỡ phải tìm từ đầu */
export function buildExternalMap3DUrl(baseUrl: string, target: Map3DTarget, spools: SpoolIndexItem[] = []): string {
  const spool = target.kind === 'spool' ? target.code : target.kind === 'pack' ? '' : spools[0]?.spoolNo;
  return `${cleanMapUrl(baseUrl)}${spool ? `?spool=${encodeURIComponent(spool)}` : ''}`;
}

export function getSearchTokenForTarget(target: Map3DTarget, packNo: string): string {
  if (target.kind === 'iso') return stripIsoShopSuffix(target.code);
  return target.code || packNo;
}
