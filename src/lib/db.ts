import type { Phase, Verdict } from '@/lib/iso-checks';
import type { IsoSheet } from '@/lib/iso-parser';
import type { PageTokens } from '@/lib/page-text';
import type { PidMap } from '@/lib/pid-map';
import type { PipingSpec } from '@/lib/piping-class';
import type { SupportStandard } from '@/lib/support-standard';
import {
  A12CoatingRecord,
  AppSettings,
  CheckItemState,
  PunchItem,
  TestPackData,
} from '@/types/qc';

const DB_NAME = 'block_b_qc_copilot_db';
const DB_VERSION = 4;

const STORES = {
  PACKS: 'test_packs',
  PDF_BLOBS: 'pdf_blobs',
  CHECKS: 'check_states',
  PUNCHES: 'punch_items',
  A12: 'a12_coatings',
  SHEETS: 'iso_sheets',
  IMAGES: 'page_images',
  MARKS: 'iso_marks',
  TEXTS: 'page_texts',
  STD: 'std_docs',
  PHOTOS: 'spot_photos',
  PIDS: 'pid_maps',
} as const;

const SETTINGS_KEY = 'block_b_qc_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  inspectorName: '',
  companyName: 'PQPOC (COMPANY)',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  map3dBaseUrl: 'https://bb1-3d-piping.vercel.app/',
};

export function loadSettings(): AppSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

let dbPromise: Promise<IDBDatabase> | null = null;

/** Mở một lần rồi dùng lại: mở IndexedDB nhiều lần là thao tác chậm nhất trên điện thoại */
function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('Trình duyệt không hỗ trợ lưu offline (IndexedDB)'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const make = (name: string, keyPath: string, byPack = false) => {
        if (db.objectStoreNames.contains(name)) return;
        const st = db.createObjectStore(name, { keyPath });
        if (byPack) st.createIndex('packId', 'packId');
      };
      make(STORES.PACKS, 'id');
      make(STORES.PDF_BLOBS, 'packId');
      make(STORES.CHECKS, 'packId');
      make(STORES.PUNCHES, 'id');
      make(STORES.A12, 'id');
      make(STORES.SHEETS, 'key', true);
      make(STORES.IMAGES, 'key', true);
      make(STORES.MARKS, 'key', true);
      make(STORES.TEXTS, 'key', true);
      make(STORES.STD, 'id');
      make(STORES.PHOTOS, 'id', true);
      make(STORES.PIDS, 'key', true);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Hãy đóng các tab khác đang mở app rồi thử lại'));
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const req = fn(tx.objectStore(storeName));
    // Ghi xong mới báo thành công, tránh mất dữ liệu khi máy tắt đột ngột
    if (mode === 'readwrite') tx.oncomplete = () => resolve(req.result);
    else req.onsuccess = () => resolve(req.result);
    tx.onerror = () => reject(tx.error ?? req.error);
    tx.onabort = () => reject(tx.error ?? new Error('Bộ nhớ điện thoại đã đầy'));
  });
}

async function putMany(storeName: string, rows: unknown[]): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const st = tx.objectStore(storeName);
    rows.forEach((r) => st.put(r));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Bộ nhớ điện thoại đã đầy'));
  });
}

async function deleteByPack(storeName: string, packId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const st = tx.objectStore(storeName);
    const req = st.index('packId').getAllKeys(packId);
    req.onsuccess = () => req.result.forEach((k) => st.delete(k));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveTestPack(pack: TestPackData): Promise<void> {
  await withStore(STORES.PACKS, 'readwrite', (s) => s.put(pack));
}

export async function getTestPack(packId: string): Promise<TestPackData | undefined> {
  return withStore<TestPackData | undefined>(STORES.PACKS, 'readonly', (s) => s.get(packId));
}

export async function getAllTestPacks(): Promise<TestPackData[]> {
  return withStore<TestPackData[]>(STORES.PACKS, 'readonly', (s) => s.getAll());
}

/** Xoá gói cùng bản vẽ. Kết quả kiểm (marks, checks, punch, a12) xoá theo để không lẫn với lần nạp sau */
export async function deleteTestPack(packId: string): Promise<void> {
  await withStore(STORES.PACKS, 'readwrite', (s) => s.delete(packId));
  await withStore(STORES.PDF_BLOBS, 'readwrite', (s) => s.delete(packId));
  await withStore(STORES.CHECKS, 'readwrite', (s) => s.delete(packId));
  for (const x of await getAllPunchItems()) if (x.packId === packId) await deletePunchItem(x.id);
  for (const x of await getAllA12Records()) if (x.packId === packId) await deleteA12Record(x.id);
  await Promise.all([STORES.SHEETS, STORES.IMAGES, STORES.MARKS, STORES.TEXTS, STORES.PHOTOS, STORES.PIDS].map((n) => deleteByPack(n, packId)));
  if (typeof window !== 'undefined') {
    try {
      const b = getBackupMap();
      if (packId in b) {
        delete b[packId];
        window.localStorage.setItem(BACKUP_KEY, JSON.stringify(b));
      }
      const d = getDriveSyncMap();
      if (packId in d) {
        delete d[packId];
        window.localStorage.setItem(DRIVE_SYNC_KEY, JSON.stringify(d));
      }
    } catch {}
  }
}

/** Xoá toàn bộ các gói test pack trên máy (giữ nguyên cài đặt và tài liệu chuẩn đã tải) */
export async function clearAllTestPacks(): Promise<void> {
  const all = await getAllTestPacks();
  for (const p of all) await deleteTestPack(p.id);
}

export async function savePdf(packId: string, blob: Blob): Promise<void> {
  await withStore(STORES.PDF_BLOBS, 'readwrite', (s) => s.put({ packId, blob }));
}

export async function getPdf(packId: string): Promise<Blob | null> {
  const row = await withStore<{ blob?: Blob; buffer?: ArrayBuffer } | undefined>(STORES.PDF_BLOBS, 'readonly', (s) => s.get(packId));
  if (row?.blob) return row.blob;
  return row?.buffer ? new Blob([row.buffer], { type: 'application/pdf' }) : null;
}

export async function deletePdf(packId: string): Promise<void> {
  await withStore(STORES.PDF_BLOBS, 'readwrite', (s) => s.delete(packId));
}

export async function listPdfIds(): Promise<string[]> {
  return (await withStore<IDBValidKey[]>(STORES.PDF_BLOBS, 'readonly', (s) => s.getAllKeys())).map(String);
}

/* ---------------- Tờ ISO đã bóc ---------------- */

const pageKey = (packId: string, page: number) => `${packId}|${String(page).padStart(4, '0')}`;

export async function saveSheets(packId: string, sheets: IsoSheet[]): Promise<void> {
  await putMany(STORES.SHEETS, sheets.map((sheet) => ({ key: pageKey(packId, sheet.page), packId, sheet })));
}

export async function replaceSheets(packId: string, sheets: IsoSheet[]): Promise<void> {
  await deleteByPack(STORES.SHEETS, packId);
  await deleteByPack(STORES.IMAGES, packId);
  await deleteByPack(STORES.PIDS, packId);
  await saveSheets(packId, sheets);
}

export async function getSheets(packId: string): Promise<IsoSheet[]> {
  const rows = await withStore<{ sheet: IsoSheet }[]>(STORES.SHEETS, 'readonly', (s) => s.index('packId').getAll(packId));
  return rows.map((r) => r.sheet).sort((a, b) => a.page - b.page);
}

/* ---------------- Bản đồ line, van, thiết bị trên từng tờ P&ID ---------------- */

export async function savePidMaps(packId: string, maps: PidMap[]): Promise<void> {
  await putMany(STORES.PIDS, maps.map((map) => ({ key: pageKey(packId, map.page), packId, map })));
}

export async function getPidMaps(packId: string): Promise<PidMap[]> {
  const rows = await withStore<{ map: PidMap }[]>(STORES.PIDS, 'readonly', (s) => s.index('packId').getAll(packId));
  return rows.map((r) => r.map).sort((a, b) => a.page - b.page);
}

/* ---------------- Lớp chữ từng trang ---------------- */

export async function replaceTexts(packId: string, texts: PageTokens[]): Promise<void> {
  await deleteByPack(STORES.TEXTS, packId);
  await putMany(STORES.TEXTS, texts.map((text) => ({ key: pageKey(packId, text.page), packId, text })));
}

export async function getText(packId: string, page: number): Promise<PageTokens | null> {
  return (await withStore<{ text: PageTokens } | undefined>(STORES.TEXTS, 'readonly', (s) => s.get(pageKey(packId, page))))?.text ?? null;
}

export async function getTexts(packId: string): Promise<PageTokens[]> {
  const rows = await withStore<{ text: PageTokens }[]>(STORES.TEXTS, 'readonly', (s) => s.index('packId').getAll(packId));
  return rows.map((r) => r.text).sort((a, b) => a.page - b.page);
}

/* ---------------- Tài liệu chuẩn dự án ---------------- */

export interface StdLibrary {
  sup: SupportStandard | null;
  pms: PipingSpec | null;
}

export const NO_STD: StdLibrary = { sup: null, pms: null };

/** Ảnh và PDF của tài liệu chuẩn dùng chung kho với gói, dưới mã riêng này */
export const stdPack = (id: 'SUP' | 'PMS') => `STD:${id}`;

export async function saveStd(doc: SupportStandard | PipingSpec): Promise<void> {
  await withStore(STORES.STD, 'readwrite', (s) => s.put(doc));
}

export async function getStd(): Promise<StdLibrary> {
  const rows = await withStore<(SupportStandard | PipingSpec)[]>(STORES.STD, 'readonly', (s) => s.getAll());
  return { sup: rows.find((r): r is SupportStandard => r.id === 'SUP') ?? null, pms: rows.find((r): r is PipingSpec => r.id === 'PMS') ?? null };
}

export async function deleteStd(id: 'SUP' | 'PMS'): Promise<void> {
  await withStore(STORES.STD, 'readwrite', (s) => s.delete(id));
  await withStore(STORES.PDF_BLOBS, 'readwrite', (s) => s.delete(stdPack(id)));
  await deleteByPack(STORES.IMAGES, stdPack(id));
}

/* ---------------- Ảnh hiện trường gắn vào vị trí ---------------- */

/** Phần mô tả của ảnh. Ảnh nằm trong máy, chỉ đọc khi cần xem: gói vài nghìn ảnh vẫn mở nhanh */
export interface PhotoInfo {
  id: string;
  packId: string;
  iso: string;
  spotId: string;
  phase: Phase;
  text: string;
  /** Nếu ảnh dùng cho Punch thì lưu luôn mức Punch (Cat A / B / C) và mã PL */
  punchCat?: 'A' | 'B' | 'C';
  punchId?: string;
  by: string;
  at: string;
}

export interface SpotPhoto extends PhotoInfo {
  blob: Blob;
}

export async function savePhoto(p: SpotPhoto): Promise<void> {
  await withStore(STORES.PHOTOS, 'readwrite', (s) => s.put(p));
}

export async function updatePhotoMeta(
  id: string,
  patch: { text?: string; punchCat?: 'A' | 'B' | 'C'; punchId?: string }
): Promise<void> {
  const row = await withStore<SpotPhoto | undefined>(STORES.PHOTOS, 'readonly', (s) => s.get(id));
  if (!row) return;
  await savePhoto({
    ...row,
    text: patch.text !== undefined ? patch.text : row.text,
    punchCat: 'punchCat' in patch ? patch.punchCat : row.punchCat,
    punchId: 'punchId' in patch ? patch.punchId : row.punchId,
  });
}

/** Đọc lần lượt từng ảnh, không giữ ảnh nào trong bộ nhớ */
export async function listPhotos(packId: string): Promise<PhotoInfo[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const out: PhotoInfo[] = [];
    const req = db.transaction(STORES.PHOTOS, 'readonly').objectStore(STORES.PHOTOS).index('packId').openCursor(packId);
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return resolve(out.sort((a, b) => a.at.localeCompare(b.at)));
      const { id, iso, spotId, phase, text, punchCat, punchId, by, at } = c.value as SpotPhoto;
      out.push({ id, packId, iso, spotId, phase, text, punchCat, punchId, by, at });
      c.continue();
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getPhotoBlob(id: string): Promise<Blob | null> {
  return (await withStore<SpotPhoto | undefined>(STORES.PHOTOS, 'readonly', (s) => s.get(id)))?.blob ?? null;
}

export async function deletePhoto(id: string): Promise<void> {
  await withStore(STORES.PHOTOS, 'readwrite', (s) => s.delete(id));
}

/* ---------------- Ảnh trang đã dựng ---------------- */

export interface PageImage {
  packId: string;
  page: number;
  w: number;
  h: number;
  blob: Blob;
}

export async function saveImage(img: PageImage): Promise<void> {
  await withStore(STORES.IMAGES, 'readwrite', (s) => s.put({ key: pageKey(img.packId, img.page), ...img }));
}

export async function getImage(packId: string, page: number): Promise<PageImage | null> {
  return (await withStore<PageImage | undefined>(STORES.IMAGES, 'readonly', (s) => s.get(pageKey(packId, page)))) ?? null;
}

export async function listImagePages(packId: string): Promise<number[]> {
  const keys = await withStore<IDBValidKey[]>(STORES.IMAGES, 'readonly', (s) => s.index('packId').getAllKeys(packId));
  return keys.map((k) => Number(String(k).split('|').pop()));
}

/** Lưu gọn gói cũ: xoá file PDF và ảnh bản vẽ nặng, giữ 100% kết quả kiểm, Punch, Checksheet và báo cáo Excel */
export async function archivePackMedia(packId: string): Promise<void> {
  await withStore(STORES.PDF_BLOBS, 'readwrite', (s) => s.delete(packId));
  await deleteByPack(STORES.IMAGES, packId);
}

export interface PackMediaStat {
  pdfBytes: number;
  imageCount: number;
  imageBytes: number;
}

export interface StorageSummary {
  usageBytes: number;
  quotaBytes: number;
  byPack: Record<string, PackMediaStat>;
}

/** Đo dung lượng từng gói trực tiếp từ IndexedDB mà không giữ blob trong RAM */
export async function getStorageSummary(): Promise<StorageSummary> {
  const est = (await navigator.storage?.estimate?.().catch(() => undefined)) ?? {};
  const byPack: Record<string, PackMediaStat> = {};
  const ensure = (id: string) => (byPack[id] ??= { pdfBytes: 0, imageCount: 0, imageBytes: 0 });
  const db = await openDb();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORES.PDF_BLOBS, STORES.IMAGES], 'readonly');
    const c1 = tx.objectStore(STORES.PDF_BLOBS).openCursor();
    c1.onsuccess = () => {
      const cur = c1.result;
      if (!cur) return;
      const v = cur.value as { packId: string; blob?: Blob; buffer?: ArrayBuffer };
      ensure(v.packId).pdfBytes += v.blob?.size ?? v.buffer?.byteLength ?? 0;
      cur.continue();
    };
    const c2 = tx.objectStore(STORES.IMAGES).openCursor();
    c2.onsuccess = () => {
      const cur = c2.result;
      if (!cur) return;
      const v = cur.value as PageImage;
      const st = ensure(v.packId);
      st.imageCount++;
      st.imageBytes += v.blob?.size ?? 0;
      cur.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return { usageBytes: est.usage ?? 0, quotaBytes: est.quota ?? 0, byPack };
}

const BACKUP_KEY = 'block_b_qc_backups_v1';

export function getBackupMap(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(window.localStorage.getItem(BACKUP_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

export function markPackBackedUp(packId: string): string {
  const at = new Date().toISOString();
  if (typeof window === 'undefined') return at;
  try {
    const map = getBackupMap();
    map[packId] = at;
    window.localStorage.setItem(BACKUP_KEY, JSON.stringify(map));
  } catch {}
  return at;
}

const DRIVE_SYNC_KEY = 'block_b_qc_drive_sync_v1';

export function getDriveSyncMap(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(window.localStorage.getItem(DRIVE_SYNC_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

export function markPackDriveSynced(packId: string, at = new Date().toISOString()): string {
  if (typeof window === 'undefined') return at;
  try {
    const map = getDriveSyncMap();
    map[packId] = at;
    window.localStorage.setItem(DRIVE_SYNC_KEY, JSON.stringify(map));
  } catch {}
  return at;
}

const TOMBSTONE_KEY = 'block_b_qc_tombstones_v1';

interface Tombstones {
  punches: Record<string, string[]>;
  photos: Record<string, string[]>;
}

function readTombstones(): Tombstones {
  if (typeof window === 'undefined') return { punches: {}, photos: {} };
  try {
    const raw = JSON.parse(window.localStorage.getItem(TOMBSTONE_KEY) ?? '{}') as Partial<Tombstones>;
    return { punches: raw.punches ?? {}, photos: raw.photos ?? {} };
  } catch {
    return { punches: {}, photos: {} };
  }
}

function writeTombstones(t: Tombstones): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOMBSTONE_KEY, JSON.stringify(t));
  } catch {}
}

export function getDeletedIds(kind: 'punches' | 'photos', packId: string): string[] {
  return readTombstones()[kind][packId] ?? [];
}

export function trackDeletedId(kind: 'punches' | 'photos', packId: string, id: string): void {
  const t = readTombstones();
  const list = new Set(t[kind][packId] ?? []);
  list.add(id);
  t[kind][packId] = [...list].slice(-500);
  writeTombstones(t);
}

export function mergeDeletedIds(kind: 'punches' | 'photos', packId: string, ids: string[]): string[] {
  const t = readTombstones();
  const list = new Set([...(t[kind][packId] ?? []), ...ids]);
  const out = [...list].slice(-500);
  t[kind][packId] = out;
  writeTombstones(t);
  return out;
}

/** Thời điểm chỉnh sửa mới nhất của một gói (marks, checks, punches, a12, photos) để kiểm tra đã sao lưu chưa */
export async function getPackLastModifiedAt(packId: string): Promise<string> {
  const [marks, checks, punches, a12, photos] = await Promise.all([
    getMarks(packId),
    getCheckStates(packId),
    getAllPunchItems(),
    getAllA12Records(),
    listPhotos(packId),
  ]);
  let latest = '';
  const bump = (t?: string) => {
    if (t && t > latest) latest = t;
  };
  for (const m of Object.values(marks)) {
    for (const sm of [...Object.values(m.P02), ...Object.values(m.P05)]) bump(sm.at);
  }
  for (const c of Object.values(checks)) bump(c.updatedAt);
  for (const p of punches) if (p.packId === packId) bump(p.updatedAt ?? p.closedAt ?? p.createdAt);
  for (const r of a12) if (r.packId === packId) bump(r.updatedAt);
  for (const ph of photos) bump(ph.at);
  return latest;
}

/* ---------------- Kết quả đối chiếu tại từng vị trí ISO ---------------- */

export interface SpotMark {
  /** id mục kiểm → kết quả */
  c: Record<string, Verdict>;
  note?: string;
  by: string;
  at: string;
  /** true khi xác nhận theo nhóm, không mở từng vị trí */
  bulk?: boolean;
  /** Rev của ISO lúc kiểm: ISO đổi Rev thì kết quả này không còn tính */
  rev?: string;
  /** máy đã ghi */
  d?: string;
  /** "máy|giờ" của các lần ghi từ máy khác mà lần này đã xem và thay thế */
  seen?: string[];
}

export interface IsoMarks {
  key: string;
  packId: string;
  iso: string;
  P02: Record<string, SpotMark>;
  P05: Record<string, SpotMark>;
}

/** Mã ngắn của máy, để phân biệt hai người cùng kiểm một vị trí */
export function deviceId(): string {
  try {
    const k = 'block_b_qc_device';
    const have = localStorage.getItem(k);
    if (have) return have;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(3)), (n) => n.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(k, id);
    return id;
  } catch {
    return '';
  }
}

/** Ghi Rev vào các kết quả chưa có Rev, trước khi thay bản vẽ mới */
export function stampRev(m: IsoMarks, rev: string): IsoMarks {
  const phase = (all: IsoMarks['P02']) => Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.rev === undefined ? { ...v, rev } : v]));
  return { ...m, P02: phase(m.P02), P05: phase(m.P05) };
}

export function emptyMarks(packId: string, iso: string): IsoMarks {
  return { key: `${packId}|${iso}`, packId, iso, P02: {}, P05: {} };
}

export async function saveMarks(m: IsoMarks): Promise<void> {
  await withStore(STORES.MARKS, 'readwrite', (s) => s.put(m));
}

export async function getMarks(packId: string): Promise<Record<string, IsoMarks>> {
  const rows = await withStore<IsoMarks[]>(STORES.MARKS, 'readonly', (s) => s.index('packId').getAll(packId));
  return Object.fromEntries(rows.map((r) => [r.iso, r]));
}

export type { Phase };

/* ---------------- Checksheet ---------------- */

/** Bản app đầu tiên đánh sai số mục so với form ITR. Chuyển kết quả đã tick sang đúng mục. */
const CLAUSE_FIX: Record<string, string> = {
  'P02A-1.05': 'P02A-2.05',
  'P02A-2.05': 'P02A-1.05',
  'P05A-2.01': 'P05A-2.07',
  'P05A-2.02': 'P05A-2.08',
  'P05A-2.03': 'P05A-2.09',
  'P05A-2.04': 'P05A-2.10',
  'P05A-2.05': 'P05A-2.11',
  'P05A-2.06': 'P05A-2.01',
  'P05A-2.07': 'P05A-2.02',
  'P05A-2.08': 'P05A-2.03',
  'P05A-2.09': 'P05A-2.04',
  'P05A-2.10': 'P05A-2.05',
  'P05A-2.11': 'P05A-2.06',
};

export function fixClauseIds(states: Record<string, CheckItemState>): Record<string, CheckItemState> {
  return Object.fromEntries(
    Object.values(states).map((st) => {
      const id = CLAUSE_FIX[st.clauseId] ?? st.clauseId;
      return [id, { ...st, clauseId: id }];
    })
  );
}

export async function saveCheckStates(packId: string, states: Record<string, CheckItemState>): Promise<void> {
  await withStore(STORES.CHECKS, 'readwrite', (s) => s.put({ packId, states, v: 2 }));
}

export async function getCheckStates(packId: string): Promise<Record<string, CheckItemState>> {
  const row = await withStore<{ states: Record<string, CheckItemState>; v?: number } | undefined>(STORES.CHECKS, 'readonly', (s) => s.get(packId));
  if (!row) return {};
  if (row.v === 2) return row.states;
  const fixed = fixClauseIds(row.states);
  await saveCheckStates(packId, fixed);
  return fixed;
}

export async function savePunchItem(item: PunchItem): Promise<void> {
  await withStore(STORES.PUNCHES, 'readwrite', (s) => s.put(item));
}

export async function getAllPunchItems(): Promise<PunchItem[]> {
  return withStore<PunchItem[]>(STORES.PUNCHES, 'readonly', (s) => s.getAll());
}

export async function deletePunchItem(id: string): Promise<void> {
  await withStore(STORES.PUNCHES, 'readwrite', (s) => s.delete(id));
}

export async function saveA12Record(rec: A12CoatingRecord): Promise<void> {
  await withStore(STORES.A12, 'readwrite', (s) => s.put(rec));
}

export async function deleteA12Record(id: string): Promise<void> {
  await withStore(STORES.A12, 'readwrite', (s) => s.delete(id));
}

export async function getAllA12Records(): Promise<A12CoatingRecord[]> {
  return withStore<A12CoatingRecord[]>(STORES.A12, 'readonly', (s) => s.getAll());
}
