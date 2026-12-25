/**
 * Đồng bộ Google Drive 3 tầng trực tiếp từ trình duyệt ↔ Google Drive API (scope drive.file).
 *  - Tầng 1: Block_B_QC_Sync/manifest.json (~2 KB) — danh mục gói trên Drive
 *  - Tầng 2: Block_B_QC_Sync/packs/<id>.qcpack — bản vẽ đã bóc & dựng sẵn ảnh WebP (đẩy 1 lần từ PC)
 *  - Tầng 3: Block_B_QC_Sync/states/<id>.state.json + photos/<photo>.webp — trạng thái kiểm siêu nhẹ đồng bộ 2 chiều
 *
 * Người dùng không đăng nhập hoàn toàn không gọi module này.
 */
import {
  IsoMarks,
  PhotoInfo,
  deletePhoto,
  deletePunchItem,
  deviceId,
  getAllA12Records,
  getAllPunchItems,
  getCheckStates,
  getDeletedIds,
  getMarks,
  getPdf,
  getPhotoBlob,
  listPhotos,
  markPackBackedUp,
  markPackDriveSynced,
  mergeDeletedIds,
  saveA12Record,
  saveCheckStates,
  saveMarks,
  savePdf,
  savePhoto,
  savePunchItem,
} from '@/lib/db';
import {
  DRIVE_API_ENABLE_URL,
  DriveSessionInfo,
  DriveTokenExpiredError,
  clearDriveAccessToken,
  getCachedDriveAccessToken,
  restoreFirebaseDriveSession,
  signInGoogleDrive,
  signOutFirebaseDrive,
} from '@/lib/firebase-auth-drive';
import { ImportResult, buildPackFile, importPackFile, mergeMarks } from '@/lib/pack-file';
import type { A12CoatingRecord, CheckItemState, PunchItem, TestPackData } from '@/types/qc';

export type { DriveSessionInfo };
export {
  DRIVE_API_ENABLE_URL,
  DriveTokenExpiredError,
  restoreFirebaseDriveSession,
  signInGoogleDrive,
};

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const ROOT_FOLDER = 'Block_B_QC_Sync';
const PREFS_KEY = 'block_b_qc_drive_prefs_v1';
const MANIFEST_CACHE_KEY = 'block_b_qc_drive_manifest_cache_v1';

export interface DriveSyncPrefs {
  autoUploadPacks: boolean;
  autoSyncState: boolean;
  includePdf: boolean;
}

export const DEFAULT_DRIVE_PREFS: DriveSyncPrefs = {
  autoUploadPacks: true,
  autoSyncState: true,
  includePdf: false,
};

export function loadDrivePrefs(): DriveSyncPrefs {
  if (typeof window === 'undefined') return DEFAULT_DRIVE_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_DRIVE_PREFS;
    return { ...DEFAULT_DRIVE_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_DRIVE_PREFS;
  }
}

export function saveDrivePrefs(prefs: DriveSyncPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

export interface DrivePackEntry {
  id: string;
  testPackNo: string;
  subSystemDesc: string;
  pipeSpecs: string[];
  isoCount: number;
  totalPages: number;
  packFileId?: string;
  packSizeBytes?: number;
  packUpdatedAt?: string;
  pdfFileId?: string;
  pdfSizeBytes?: number;
  stateFileId?: string;
  stateUpdatedAt?: string;
  updatedBy?: string;
  deleted?: boolean;
  deletedAt?: string;
}

export interface DriveManifest {
  v: 1;
  updatedAt: string;
  packs: Record<string, DrivePackEntry>;
}

export interface DrivePhotoRef extends PhotoInfo {
  driveFileId: string;
  mimeType: string;
}

export interface DrivePackState {
  v: 1;
  packId: string;
  updatedAt: string;
  deviceId: string;
  by: string;
  marks: IsoMarks[];
  checks: Record<string, CheckItemState>;
  punches: PunchItem[];
  deletedPunchIds: string[];
  a12: A12CoatingRecord[];
  photos: DrivePhotoRef[];
  deletedPhotoIds: string[];
}

export class DriveAuthError extends DriveTokenExpiredError {
  constructor(message: string) {
    super(message);
    this.name = 'DriveAuthError';
  }
}

let cachedFolders: { root: string; packs: string; states: string; photos: string; pdfs: string } | null = null;

export function resetDriveClientCache(): void {
  cachedFolders = null;
  clearDriveAccessToken();
}

export function loadCachedManifest(): DriveManifest | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MANIFEST_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DriveManifest;
    return parsed?.packs ? parsed : null;
  } catch {
    return null;
  }
}

function saveCachedManifest(manifest: DriveManifest | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (manifest) window.localStorage.setItem(MANIFEST_CACHE_KEY, JSON.stringify(manifest));
    else window.localStorage.removeItem(MANIFEST_CACHE_KEY);
  } catch {}
}

export async function logoutDrive(): Promise<void> {
  resetDriveClientCache();
  saveCachedManifest(null);
  await signOutFirebaseDrive();
}

function requireAccessToken(): string {
  const token = getCachedDriveAccessToken();
  if (!token) {
    throw new DriveAuthError('Phiên kết nối Google Drive đã hết hạn (60 phút). Bấm "Kết nối lại Drive" để tiếp tục.');
  }
  return token;
}

async function driveFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = requireAccessToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearDriveAccessToken();
    throw new DriveAuthError('Phiên kết nối Google Drive đã hết hạn. Bấm "Kết nối lại Drive" để tiếp tục.');
  }
  if (res.status === 403) {
    const text = await res.clone().text().catch(() => '');
    if (/accessNotConfigured|has not been used in project|is disabled/i.test(text)) {
      throw new Error(
        `Google Drive API chưa được bật trong Google Cloud project ops-findings-tracker. Vào bật tại: ${DRIVE_API_ENABLE_URL}`
      );
    }
  }
  return res;
}

const escQ = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const safeName = (s: string) => s.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 120);

async function findFile(name: string, parentId?: string, mimeType?: string): Promise<{ id: string; modifiedTime?: string } | null> {
  const parts = [`name = '${escQ(name)}'`, 'trashed = false'];
  if (parentId) parts.push(`'${escQ(parentId)}' in parents`);
  if (mimeType) parts.push(`mimeType = '${escQ(mimeType)}'`);
  const u = `${DRIVE_API}/files?q=${encodeURIComponent(parts.join(' and '))}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc&pageSize=1&spaces=drive`;
  const res = await driveFetch(u);
  if (!res.ok) throw new Error(`Không tìm được file trên Drive (${res.status})`);
  const data = (await res.json()) as { files?: { id: string; modifiedTime?: string }[] };
  return data.files?.[0] ?? null;
}

async function ensureFolder(name: string, parentId?: string): Promise<string> {
  const hit = await findFile(name, parentId, 'application/vnd.google-apps.folder');
  if (hit) return hit.id;
  const res = await driveFetch(`${DRIVE_API}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      mimeType: 'application/vnd.google-apps.folder',
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Không tạo được thư mục ${name} trên Google Drive (${res.status})`);
  const data = (await res.json()) as { id: string };
  return data.id;
}

async function ensureFolders() {
  if (cachedFolders) return cachedFolders;
  const root = await ensureFolder(ROOT_FOLDER);
  const [packs, states, photos, pdfs] = await Promise.all([
    ensureFolder('packs', root),
    ensureFolder('states', root),
    ensureFolder('photos', root),
    ensureFolder('pdfs', root),
  ]);
  cachedFolders = { root, packs, states, photos, pdfs };
  return cachedFolders;
}

/** Upload file JSON nhỏ bằng multipart upload */
async function uploadJsonFile(
  name: string,
  parentId: string,
  obj: unknown,
  existingId?: string
): Promise<string> {
  const fileId = existingId || (await findFile(name, parentId))?.id;
  const meta = fileId ? { name } : { name, parents: [parentId] };
  const boundary = `bbqc_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(meta)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(obj)}\r\n` +
    `--${boundary}--`;
  const url = fileId
    ? `${DRIVE_UPLOAD_API}/files/${encodeURIComponent(fileId)}?uploadType=multipart&fields=id`
    : `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id`;
  const res = await driveFetch(url, {
    method: fileId ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  if (!res.ok) throw new Error(`Không lưu được ${name} lên Drive (${res.status})`);
  const data = (await res.json()) as { id: string };
  return data.id;
}

/** Upload file nhị phân (ảnh / .qcpack / PDF) trực tiếp lên Google Drive bằng Resumable Upload */
async function uploadBinaryFile(
  name: string,
  parentId: string,
  blob: Blob,
  mimeType: string,
  existingId?: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  const fileId = existingId || (await findFile(name, parentId))?.id;
  const meta = fileId ? { name } : { name, parents: [parentId] };
  const initUrl = fileId
    ? `${DRIVE_UPLOAD_API}/files/${encodeURIComponent(fileId)}?uploadType=resumable&fields=id`
    : `${DRIVE_UPLOAD_API}/files?uploadType=resumable&fields=id`;
  const initRes = await driveFetch(initUrl, {
    method: fileId ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': mimeType,
      'X-Upload-Content-Length': String(blob.size),
    },
    body: JSON.stringify(meta),
  });
  if (!initRes.ok) throw new Error(`Không khởi tạo được phiên tải lên ${name} (${initRes.status})`);
  const uploadUrl = initRes.headers.get('Location');
  if (!uploadUrl) throw new Error(`Google Drive không trả về đường dẫn tải lên cho ${name}`);

  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl);
    xhr.setRequestHeader('Content-Type', mimeType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as { id?: string };
          onProgress?.(100);
          resolve(parsed.id || fileId || '');
        } catch {
          reject(new Error(`Phản hồi Google Drive không hợp lệ khi tải lên ${name}`));
        }
      } else {
        reject(new Error(`Tải lên ${name} thất bại (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error(`Mất kết nối mạng khi tải lên ${name}`));
    xhr.send(blob);
  });
}

async function downloadJson<T>(fileId: string): Promise<T | null> {
  const res = await driveFetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Không đọc được dữ liệu từ Drive (${res.status})`);
  return (await res.json()) as T;
}

async function downloadBlob(fileId: string, onProgress?: (pct: number) => void): Promise<Blob> {
  const res = await driveFetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`);
  if (!res.ok) throw new Error(`Không tải được file từ Drive (${res.status})`);
  const total = Number(res.headers.get('Content-Length') ?? 0);
  if (!res.body || !total || !onProgress) {
    const b = await res.blob();
    onProgress?.(100);
    return b;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(new Uint8Array(value));
      loaded += value.byteLength;
      onProgress(Math.min(99, Math.round((loaded / total) * 100)));
    }
  }
  onProgress(100);
  return new Blob(chunks, { type: res.headers.get('Content-Type') || 'application/octet-stream' });
}

async function deleteDriveFile(fileId?: string): Promise<void> {
  if (!fileId) return;
  const res = await driveFetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Không xoá được file trên Google Drive (${res.status})`);
  }
}

/* ---------------- Manifest ---------------- */

export async function loadDriveManifest(): Promise<{ manifest: DriveManifest; fileId?: string }> {
  const { root } = await ensureFolders();
  const hit = await findFile('manifest.json', root);
  if (!hit) {
    const empty: DriveManifest = { v: 1, updatedAt: '', packs: {} };
    saveCachedManifest(empty);
    return { manifest: empty };
  }
  const data = await downloadJson<DriveManifest>(hit.id);
  const manifest: DriveManifest = data && data.packs ? data : { v: 1, updatedAt: '', packs: {} };
  saveCachedManifest(manifest);
  return { manifest, fileId: hit.id };
}

async function updateManifestEntry(
  packId: string,
  updater: (prev: DrivePackEntry | undefined) => DrivePackEntry
): Promise<DriveManifest> {
  const { root } = await ensureFolders();
  const { manifest, fileId } = await loadDriveManifest();
  const now = new Date().toISOString();
  const next: DriveManifest = {
    v: 1,
    updatedAt: now,
    packs: {
      ...manifest.packs,
      [packId]: updater(manifest.packs[packId]),
    },
  };
  await uploadJsonFile('manifest.json', root, next, fileId);
  saveCachedManifest(next);
  return next;
}

/* ---------------- Trộn trạng thái 2 chiều không mất dữ liệu ---------------- */

const punchTouched = (p: PunchItem) => p.updatedAt ?? p.closedAt ?? p.createdAt;

export interface LocalPackSnapshot {
  packId: string;
  marks: Record<string, IsoMarks>;
  checks: Record<string, CheckItemState>;
  punches: PunchItem[];
  deletedPunchIds: string[];
  a12: A12CoatingRecord[];
  photos: PhotoInfo[];
  deletedPhotoIds: string[];
}

export interface MergedStateResult {
  marks: IsoMarks[];
  checks: Record<string, CheckItemState>;
  punches: PunchItem[];
  deletedPunchIds: string[];
  deletedPhotoIds: string[];
  a12: A12CoatingRecord[];
  remotePhotosToDownload: DrivePhotoRef[];
  localPhotosToUpload: PhotoInfo[];
  localPhotosToDelete: string[];
  localPunchesToDelete: string[];
  keptRemotePhotos: DrivePhotoRef[];
}

export function mergeDriveState(local: LocalPackSnapshot, remote: DrivePackState | null): MergedStateResult {
  const deletedPunches = new Set([...local.deletedPunchIds, ...(remote?.deletedPunchIds ?? [])]);
  const deletedPhotos = new Set([...local.deletedPhotoIds, ...(remote?.deletedPhotoIds ?? [])]);

  // 1. Marks (trộn từng ISO không làm mất lỗi NG)
  const remoteMarks = new Map((remote?.marks ?? []).map((m) => [m.iso, m]));
  const allIsos = new Set([...Object.keys(local.marks), ...remoteMarks.keys()]);
  const marks: IsoMarks[] = [];
  for (const iso of allIsos) {
    const a = local.marks[iso];
    const b = remoteMarks.get(iso);
    marks.push(b ? mergeMarks(a, b) : a);
  }

  // 2. Checks (lấy updatedAt mới hơn)
  const checks: Record<string, CheckItemState> = { ...(remote?.checks ?? {}) };
  for (const [k, v] of Object.entries(local.checks)) {
    if (!checks[k] || checks[k].updatedAt <= v.updatedAt) checks[k] = v;
  }

  // 3. Punches (lấy bản mới hơn, tôn trọng tombstone đã xoá)
  const punchMap = new Map<string, PunchItem>();
  for (const p of remote?.punches ?? []) {
    if (!deletedPunches.has(p.id)) punchMap.set(p.id, p);
  }
  const localPunchesToDelete: string[] = [];
  for (const p of local.punches) {
    if (deletedPunches.has(p.id)) {
      localPunchesToDelete.push(p.id);
      continue;
    }
    const prev = punchMap.get(p.id);
    if (!prev || punchTouched(prev) <= punchTouched(p)) punchMap.set(p.id, p);
  }
  const punches = [...punchMap.values()];

  // 4. A12 coating records
  const a12Map = new Map<string, A12CoatingRecord>();
  for (const r of remote?.a12 ?? []) a12Map.set(r.id, r);
  for (const r of local.a12) {
    const prev = a12Map.get(r.id);
    if (!prev || prev.updatedAt <= r.updatedAt) a12Map.set(r.id, r);
  }
  const a12 = [...a12Map.values()];

  // 5. Photos (chỉ tải ảnh thiếu & chỉ đẩy ảnh mới)
  const localPhotoMap = new Map(local.photos.map((p) => [p.id, p]));
  const remotePhotoMap = new Map((remote?.photos ?? []).map((p) => [p.id, p]));
  const localPhotosToDelete = local.photos.filter((p) => deletedPhotos.has(p.id)).map((p) => p.id);
  const remotePhotosToDownload: DrivePhotoRef[] = [];
  const keptRemotePhotos: DrivePhotoRef[] = [];
  for (const rp of remote?.photos ?? []) {
    if (deletedPhotos.has(rp.id)) continue;
    keptRemotePhotos.push(rp);
    if (!localPhotoMap.has(rp.id)) remotePhotosToDownload.push(rp);
  }
  const localPhotosToUpload = local.photos.filter((lp) => !deletedPhotos.has(lp.id) && !remotePhotoMap.has(lp.id));

  return {
    marks,
    checks,
    punches,
    deletedPunchIds: [...deletedPunches],
    deletedPhotoIds: [...deletedPhotos],
    a12,
    remotePhotosToDownload,
    localPhotosToUpload,
    localPhotosToDelete,
    localPunchesToDelete,
    keptRemotePhotos,
  };
}

/* ---------------- Đồng bộ 2 chiều trạng thái nhẹ (Tầng 3) ---------------- */

export async function syncPackState(
  packId: string,
  by: string,
  knownStateFileId?: string
): Promise<{ stateFileId: string; syncedAt: string; downloadedPhotos: number; uploadedPhotos: number }> {
  const folders = await ensureFolders();
  const stateFileName = `${safeName(packId)}.state.json`;
  const existing = knownStateFileId ? { id: knownStateFileId } : await findFile(stateFileName, folders.states);
  const remote = existing ? await downloadJson<DrivePackState>(existing.id) : null;

  const [marks, checks, allPunches, allA12, photos] = await Promise.all([
    getMarks(packId),
    getCheckStates(packId),
    getAllPunchItems(),
    getAllA12Records(),
    listPhotos(packId),
  ]);

  const local: LocalPackSnapshot = {
    packId,
    marks,
    checks,
    punches: allPunches.filter((p) => p.packId === packId),
    deletedPunchIds: getDeletedIds('punches', packId),
    a12: allA12.filter((r) => r.packId === packId),
    photos,
    deletedPhotoIds: getDeletedIds('photos', packId),
  };

  const merged = mergeDriveState(local, remote);
  mergeDeletedIds('punches', packId, merged.deletedPunchIds);
  mergeDeletedIds('photos', packId, merged.deletedPhotoIds);

  // Áp kết quả trộn về IndexedDB local
  for (const m of merged.marks) await saveMarks(m);
  await saveCheckStates(packId, merged.checks);
  for (const id of merged.localPunchesToDelete) await deletePunchItem(id);
  for (const p of merged.punches) await savePunchItem(p);
  for (const r of merged.a12) await saveA12Record(r);
  for (const id of merged.localPhotosToDelete) await deletePhoto(id);

  // Tải ảnh mới từ Drive về máy
  let downloadedPhotos = 0;
  for (const rp of merged.remotePhotosToDownload) {
    try {
      const blob = await downloadBlob(rp.driveFileId);
      const { driveFileId: _dropId, mimeType: _dropMime, ...meta } = rp;
      void _dropId;
      void _dropMime;
      await savePhoto({ ...meta, blob });
      downloadedPhotos++;
    } catch {
      // Bỏ qua 1 ảnh lỗi để không chặn đồng bộ phần còn lại
    }
  }

  // Đẩy ảnh mới chụp trên máy này lên Drive
  const uploadedRefs: DrivePhotoRef[] = [...merged.keptRemotePhotos];
  // Cập nhật metadata ảnh (note / punchCat) nếu máy này đã sửa
  const localById = new Map(local.photos.map((p) => [p.id, p]));
  for (let i = 0; i < uploadedRefs.length; i++) {
    const lp = localById.get(uploadedRefs[i].id);
    if (lp && (lp.text !== uploadedRefs[i].text || lp.punchCat !== uploadedRefs[i].punchCat || lp.punchId !== uploadedRefs[i].punchId)) {
      uploadedRefs[i] = { ...uploadedRefs[i], text: lp.text, punchCat: lp.punchCat, punchId: lp.punchId };
    }
  }

  let uploadedPhotos = 0;
  for (const lp of merged.localPhotosToUpload) {
    const blob = await getPhotoBlob(lp.id);
    if (!blob) continue;
    const ext = blob.type.includes('png') ? 'png' : blob.type.includes('jpeg') ? 'jpg' : 'webp';
    const photoFileId = await uploadBinaryFile(
      `${safeName(lp.id)}.${ext}`,
      folders.photos,
      blob,
      blob.type || 'image/webp'
    );
    uploadedRefs.push({ ...lp, driveFileId: photoFileId, mimeType: blob.type || 'image/webp' });
    uploadedPhotos++;
  }

  const syncedAt = new Date().toISOString();
  const nextState: DrivePackState = {
    v: 1,
    packId,
    updatedAt: syncedAt,
    deviceId: deviceId(),
    by,
    marks: merged.marks,
    checks: merged.checks,
    punches: merged.punches,
    deletedPunchIds: merged.deletedPunchIds,
    a12: merged.a12,
    photos: uploadedRefs,
    deletedPhotoIds: merged.deletedPhotoIds,
  };

  const stateFileId = await uploadJsonFile(stateFileName, folders.states, nextState, existing?.id);
  markPackDriveSynced(packId, syncedAt);
  return { stateFileId, syncedAt, downloadedPhotos, uploadedPhotos };
}

/* ---------------- Đẩy gói hoàn chỉnh (Tầng 2 + 3) ---------------- */

export async function uploadPackToDrive(
  pack: TestPackData,
  opts: {
    by: string;
    includePdf?: boolean;
    onStep?: (pct: number, text: string) => void;
  }
): Promise<DriveManifest> {
  const step = opts.onStep ?? (() => undefined);
  const folders = await ensureFolders();
  step(5, `Đang đóng gói ${pack.cover.testPackNo}…`);
  // Ảnh chụp hiện trường đồng bộ riêng ở tầng 3 (incremental) để không phình file nền .qcpack
  const blob = await buildPackFile(pack, opts.by, { includePhotos: false });

  step(15, `Đang tải lên Google Drive (${(blob.size / 1e6).toFixed(1)} MB)…`);
  const { manifest } = await loadDriveManifest();
  const prev = manifest.packs[pack.id];

  const packFileId = await uploadBinaryFile(
    `${safeName(pack.id)}.qcpack`,
    folders.packs,
    blob,
    'application/octet-stream',
    prev?.packFileId,
    (pct) => step(15 + Math.round(pct * 0.55), `Đang đẩy bản vẽ lên Drive (${pct}%)…`)
  );

  let pdfFileId = prev?.pdfFileId;
  let pdfSizeBytes = prev?.pdfSizeBytes;
  if (opts.includePdf) {
    const pdf = await getPdf(pack.id);
    if (pdf) {
      step(72, `Đang đẩy kèm PDF gốc (${(pdf.size / 1e6).toFixed(1)} MB)…`);
      pdfFileId = await uploadBinaryFile(
        `${safeName(pack.id)}.pdf`,
        folders.pdfs,
        pdf,
        'application/pdf',
        prev?.pdfFileId,
        (pct) => step(72 + Math.round(pct * 0.14), `Đang đẩy PDF gốc (${pct}%)…`)
      );
      pdfSizeBytes = pdf.size;
    }
  }

  step(88, 'Đang đồng bộ kết quả kiểm, Punch & ảnh chụp…');
  const st = await syncPackState(pack.id, opts.by, prev?.stateFileId);

  step(96, 'Đang cập nhật mục lục Google Drive…');
  const now = new Date().toISOString();
  const nextManifest = await updateManifestEntry(pack.id, (old) => ({
    ...(old ?? {}),
    id: pack.id,
    testPackNo: pack.cover.testPackNo,
    subSystemDesc: pack.cover.subSystemDesc,
    pipeSpecs: pack.cover.pipeSpecs,
    isoCount: pack.isos.length,
    totalPages: pack.totalPages,
    packFileId,
    packSizeBytes: blob.size,
    packUpdatedAt: now,
    pdfFileId,
    pdfSizeBytes,
    stateFileId: st.stateFileId,
    stateUpdatedAt: st.syncedAt,
    updatedBy: opts.by,
    deleted: false,
    deletedAt: undefined,
  }));

  markPackBackedUp(pack.id);
  markPackDriveSynced(pack.id, st.syncedAt);
  step(100, `Đã đồng bộ ${pack.cover.testPackNo} lên Google Drive.`);
  return nextManifest;
}

/* ---------------- Tải gói từ Drive về điện thoại (1 chạm) ---------------- */

export async function downloadPackFromDrive(
  entry: DrivePackEntry,
  opts: {
    by: string;
    includePdf?: boolean;
    onStep?: (pct: number, text: string) => void;
  }
): Promise<ImportResult> {
  const step = opts.onStep ?? (() => undefined);
  if (!entry.packFileId) throw new Error('Gói trên Google Drive chưa có file bản vẽ .qcpack');

  step(5, `Đang tải ${entry.testPackNo} từ Google Drive…`);
  const packBlob = await downloadBlob(entry.packFileId, (pct) =>
    step(5 + Math.round(pct * 0.55), `Đang tải bản vẽ từ Drive (${pct}%)…`)
  );

  step(62, 'Đang chép bản vẽ vào máy…');
  const imported = await importPackFile(packBlob, (pct) =>
    step(62 + Math.round(pct * 0.2), `Đang lưu bản vẽ offline (${pct}%)…`)
  );

  if (opts.includePdf && entry.pdfFileId) {
    step(84, 'Đang tải kèm file PDF gốc…');
    try {
      const pdfBlob = await downloadBlob(entry.pdfFileId);
      await savePdf(entry.id, pdfBlob);
    } catch {
      // Không chặn mở gói nếu PDF gốc lỗi mạng
    }
  }

  step(90, 'Đang đồng bộ trạng thái kiểm & ảnh mới nhất…');
  if (entry.stateFileId) {
    await syncPackState(entry.id, opts.by, entry.stateFileId);
  }
  markPackBackedUp(entry.id);
  markPackDriveSynced(entry.id);
  step(100, `Đã tải xong ${entry.testPackNo}.`);
  return imported;
}

/* ---------------- Xoá gói trên Google Drive (khi người dùng chọn xoá cả 2 nơi) ---------------- */

export async function deletePackOnDrive(packId: string): Promise<DriveManifest> {
  const { manifest } = await loadDriveManifest();
  const entry = manifest.packs[packId];
  if (entry) {
    // Xoá các ảnh thuộc gói nếu có trong state
    if (entry.stateFileId) {
      const state = await downloadJson<DrivePackState>(entry.stateFileId).catch(() => null);
      for (const ph of state?.photos ?? []) {
        await deleteDriveFile(ph.driveFileId).catch(() => undefined);
      }
    }
    await Promise.all([
      deleteDriveFile(entry.packFileId).catch(() => undefined),
      deleteDriveFile(entry.stateFileId).catch(() => undefined),
      deleteDriveFile(entry.pdfFileId).catch(() => undefined),
    ]);
  }
  const now = new Date().toISOString();
  return updateManifestEntry(packId, (old) => ({
    ...(old ?? {
      id: packId,
      testPackNo: packId,
      subSystemDesc: '',
      pipeSpecs: [],
      isoCount: 0,
      totalPages: 0,
    }),
    packFileId: undefined,
    stateFileId: undefined,
    pdfFileId: undefined,
    deleted: true,
    deletedAt: now,
  }));
}
