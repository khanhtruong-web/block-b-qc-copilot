/**
 * Đồng bộ Google Drive 3 tầng + Thư mục Test Package PDF có sẵn trực tiếp từ trình duyệt ↔ Google Drive API:
 *  - Quyền drive.file: đọc/ghi riêng thư mục Block_B_QC_Sync do app tạo
 *    + Tầng 1: Block_B_QC_Sync/manifest.json (~2 KB) — danh mục gói & thư mục đã link
 *    + Tầng 2: Block_B_QC_Sync/packs/<id>.qcpack — bản vẽ đã bóc & dựng sẵn ảnh WebP (đẩy 1 lần từ PC)
 *    + Tầng 3: Block_B_QC_Sync/states/<id>.state.json + photos/<photo>.webp — trạng thái kiểm siêu nhẹ đồng bộ 2 chiều
 *  - Quyền drive.readonly: CHỈ ĐỌC các thư mục PDF Test Package người dùng gắn link (hỗ trợ nhiều thư mục & quét đệ quy thư mục con).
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
const LINKED_PDFS_CACHE_KEY = 'block_b_qc_drive_linked_pdfs_cache_v1';
const LINKED_SOURCE_MAP_KEY = 'block_b_qc_drive_linked_sources_v1';

/** Thư mục Test Package mặc định của chủ app (chỉ kích hoạt sau khi đăng nhập đúng Gmail chủ app) */
export const DEFAULT_LINKED_FOLDERS: LinkedDriveFolder[] = [
  {
    id: '15W18Txhjxc6Y6l8HAP29uNZkSpndBNSX',
    name: 'X. Test package',
    addedAt: '2026-12-25T00:00:00.000Z',
  },
];

export interface LinkedDriveFolder {
  id: string;
  name: string;
  addedAt: string;
}

export interface DriveLinkedPdf {
  fileId: string;
  name: string;
  sizeBytes: number;
  modifiedTime?: string;
  rootFolderId: string;
  rootFolderName: string;
  /** Đường dẫn thư mục con tương đối ("" nếu nằm ngay ở thư mục gốc được link) */
  subPath: string;
  webViewLink?: string;
}

export interface LinkedPdfSourceRef {
  fileId: string;
  name: string;
  rootFolderId?: string;
}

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
  /** Nếu gói được nạp từ file PDF sẵn có trong thư mục Drive đã link — KHÔNG upload trùng & KHÔNG xoá file này */
  sourcePdfFileId?: string;
  sourcePdfName?: string;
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
  /** Danh sách thư mục Google Drive chứa các gói Test Package PDF sẵn có (hỗ trợ nhiều thư mục) */
  linkedFolders?: LinkedDriveFolder[];
  /** true khi người dùng đã từng tuỳ chỉnh danh sách linkedFolders (tránh tự chèn lại mặc định nếu đã gỡ hết) */
  linkedFoldersInitialized?: boolean;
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

export function saveCachedManifest(manifest: DriveManifest | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (manifest) window.localStorage.setItem(MANIFEST_CACHE_KEY, JSON.stringify(manifest));
    else window.localStorage.removeItem(MANIFEST_CACHE_KEY);
  } catch {}
}

export function getEffectiveLinkedFolders(manifest: DriveManifest | null): LinkedDriveFolder[] {
  if (!manifest) return DEFAULT_LINKED_FOLDERS;
  if (Array.isArray(manifest.linkedFolders)) return manifest.linkedFolders;
  if (manifest.linkedFoldersInitialized) return [];
  return DEFAULT_LINKED_FOLDERS;
}

export function loadCachedLinkedPdfs(): DriveLinkedPdf[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LINKED_PDFS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as DriveLinkedPdf[]) : [];
  } catch {
    return [];
  }
}

export function saveCachedLinkedPdfs(list: DriveLinkedPdf[] | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (list) window.localStorage.setItem(LINKED_PDFS_CACHE_KEY, JSON.stringify(list));
    else window.localStorage.removeItem(LINKED_PDFS_CACHE_KEY);
  } catch {}
}

function readLinkedSourceMap(): Record<string, LinkedPdfSourceRef> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LINKED_SOURCE_MAP_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LinkedPdfSourceRef>) : {};
  } catch {
    return {};
  }
}

export function rememberLinkedPdfSource(packId: string, ref: LinkedPdfSourceRef): void {
  if (typeof window === 'undefined' || !packId || !ref.fileId) return;
  try {
    const map = readLinkedSourceMap();
    map[packId] = ref;
    window.localStorage.setItem(LINKED_SOURCE_MAP_KEY, JSON.stringify(map));
  } catch {}
}

export function getLinkedPdfSource(packId: string): LinkedPdfSourceRef | undefined {
  return readLinkedSourceMap()[packId];
}

/** Tách Google Drive Folder ID từ nhiều dạng link (folders/..., open?id=..., hoặc ID trực tiếp) */
export function extractDriveFolderId(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const patterns = [
    /\/folders\/([a-zA-Z0-9_-]{10,})/,
    /[?&]id=([a-zA-Z0-9_-]{10,})/,
    /^([a-zA-Z0-9_-]{15,})$/,
  ];
  for (const re of patterns) {
    const m = raw.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

export async function logoutDrive(): Promise<void> {
  resetDriveClientCache();
  saveCachedManifest(null);
  saveCachedLinkedPdfs(null);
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
    if (/insufficientPermissions|insufficient authentication scopes|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(text)) {
      clearDriveAccessToken();
      throw new DriveAuthError(
        'Cần cấp thêm quyền chỉ-đọc Google Drive để xem thư mục Test Package đã link. Bấm "Kết nối lại Google Drive" rồi chọn Cho phép.'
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
  const res = await driveFetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`);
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
    linkedFolders: manifest.linkedFolders,
    linkedFoldersInitialized: manifest.linkedFoldersInitialized,
  };
  await uploadJsonFile('manifest.json', root, next, fileId);
  saveCachedManifest(next);
  return next;
}

/* ---------------- Thư mục Test Package sẵn có trên Google Drive (nhiều thư mục + quét đệ quy) ---------------- */

export async function addLinkedDriveFolder(inputUrlOrId: string): Promise<{ manifest: DriveManifest; folder: LinkedDriveFolder }> {
  const folderId = extractDriveFolderId(inputUrlOrId);
  if (!folderId) {
    throw new Error('Link thư mục Google Drive không hợp lệ. Dán nguyên link dạng https://drive.google.com/drive/folders/... hoặc ID thư mục.');
  }
  const metaRes = await driveFetch(
    `${DRIVE_API}/files/${encodeURIComponent(folderId)}?fields=id,name,mimeType,trashed&supportsAllDrives=true`
  );
  if (metaRes.status === 404) {
    throw new Error('Không tìm thấy thư mục này trên Google Drive (hoặc tài khoản Gmail hiện tại chưa có quyền truy cập).');
  }
  if (!metaRes.ok) {
    throw new Error(`Không đọc được thông tin thư mục trên Drive (${metaRes.status})`);
  }
  const meta = (await metaRes.json()) as { id: string; name?: string; mimeType?: string; trashed?: boolean };
  if (meta.trashed) {
    throw new Error('Thư mục này đang nằm trong Thùng rác Google Drive.');
  }
  if (meta.mimeType !== 'application/vnd.google-apps.folder') {
    throw new Error('Link này không phải là một thư mục Google Drive.');
  }

  const { root } = await ensureFolders();
  const { manifest, fileId } = await loadDriveManifest();
  const current = getEffectiveLinkedFolders(manifest);
  const now = new Date().toISOString();
  const folder: LinkedDriveFolder = {
    id: meta.id,
    name: (meta.name || 'Thư mục Test Package').trim(),
    addedAt: now,
  };
  const deduped = [folder, ...current.filter((f) => f.id !== folder.id)];
  const next: DriveManifest = {
    v: 1,
    updatedAt: now,
    packs: manifest.packs,
    linkedFolders: deduped,
    linkedFoldersInitialized: true,
  };
  await uploadJsonFile('manifest.json', root, next, fileId);
  saveCachedManifest(next);
  return { manifest: next, folder };
}

export async function removeLinkedDriveFolder(folderId: string): Promise<DriveManifest> {
  const { root } = await ensureFolders();
  const { manifest, fileId } = await loadDriveManifest();
  const current = getEffectiveLinkedFolders(manifest);
  const now = new Date().toISOString();
  const next: DriveManifest = {
    v: 1,
    updatedAt: now,
    packs: manifest.packs,
    linkedFolders: current.filter((f) => f.id !== folderId),
    linkedFoldersInitialized: true,
  };
  await uploadJsonFile('manifest.json', root, next, fileId);
  saveCachedManifest(next);
  return next;
}

interface RawDriveNode {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  parents?: string[];
  webViewLink?: string;
  shortcutDetails?: { targetId?: string; targetMimeType?: string };
}

/**
 * Quét đệ quy toàn bộ file PDF trong các thư mục Google Drive đã link (gộp nhiều thư mục con mỗi lần gọi API để chạy nhanh).
 * Chỉ sử dụng quyền đọc (drive.readonly), tuyệt đối không sửa/xoá dữ liệu gốc của người dùng.
 */
export async function scanLinkedDriveFolders(
  folders: LinkedDriveFolder[],
  onProgress?: (text: string) => void
): Promise<{ pdfs: DriveLinkedPdf[]; scannedFolders: number; failedFolders: string[] }> {
  const pdfMap = new Map<string, DriveLinkedPdf>();
  const failedFolders: string[] = [];
  let scannedFolders = 0;

  const FOLDER_MIME = 'application/vnd.google-apps.folder';
  const PDF_MIME = 'application/pdf';
  const SHORTCUT_MIME = 'application/vnd.google-apps.shortcut';
  const MAX_SUBFOLDERS = 200;
  const BATCH_SIZE = 10;

  for (const rootFolder of folders) {
    let rootName = rootFolder.name;
    // Kiểm tra quyền truy cập và cập nhật tên thật của thư mục gốc
    try {
      const mRes = await driveFetch(
        `${DRIVE_API}/files/${encodeURIComponent(rootFolder.id)}?fields=id,name,mimeType,trashed&supportsAllDrives=true`
      );
      if (!mRes.ok) {
        failedFolders.push(rootFolder.name || rootFolder.id);
        continue;
      }
      const mData = (await mRes.json()) as { name?: string; trashed?: boolean };
      if (mData.trashed) {
        failedFolders.push(rootFolder.name || rootFolder.id);
        continue;
      }
      if (mData.name) rootName = mData.name;
    } catch (e) {
      if (e instanceof DriveAuthError) throw e;
      failedFolders.push(rootFolder.name || rootFolder.id);
      continue;
    }

    const visited = new Set<string>([rootFolder.id]);
    const queue: { id: string; subPath: string }[] = [{ id: rootFolder.id, subPath: '' }];

    while (queue.length > 0 && scannedFolders < MAX_SUBFOLDERS) {
      const batch = queue.splice(0, BATCH_SIZE);
      scannedFolders += batch.length;
      const pathById = new Map(batch.map((b) => [b.id, b.subPath]));
      onProgress?.(`Đang quét "${rootName}" (${scannedFolders} thư mục, ${pdfMap.size} PDF)…`);

      const parentClause = batch.map((b) => `'${escQ(b.id)}' in parents`).join(' or ');
      const q = `(${parentClause}) and trashed = false and (mimeType = '${FOLDER_MIME}' or mimeType = '${PDF_MIME}' or mimeType = '${SHORTCUT_MIME}')`;
      let pageToken = '';
      do {
        const params = new URLSearchParams({
          q,
          fields: 'nextPageToken,files(id,name,mimeType,size,modifiedTime,parents,webViewLink,shortcutDetails(targetId,targetMimeType))',
          pageSize: '200',
          supportsAllDrives: 'true',
          includeItemsFromAllDrives: 'true',
          orderBy: 'folder,name',
        });
        if (pageToken) params.set('pageToken', pageToken);
        const res = await driveFetch(`${DRIVE_API}/files?${params.toString()}`);
        if (!res.ok) throw new Error(`Không quét được thư mục "${rootName}" (${res.status})`);
        const data = (await res.json()) as { nextPageToken?: string; files?: RawDriveNode[] };

        for (const f of data.files ?? []) {
          const parentId = f.parents?.find((pid) => pathById.has(pid));
          const parentSubPath = parentId ? (pathById.get(parentId) ?? '') : '';

          if (f.mimeType === FOLDER_MIME) {
            if (!visited.has(f.id) && visited.size < MAX_SUBFOLDERS) {
              visited.add(f.id);
              queue.push({ id: f.id, subPath: parentSubPath ? `${parentSubPath} / ${f.name}` : f.name });
            }
            continue;
          }

          if (f.mimeType === SHORTCUT_MIME && f.shortcutDetails?.targetId) {
            const targetId = f.shortcutDetails.targetId;
            const targetMime = f.shortcutDetails.targetMimeType;
            if (targetMime === FOLDER_MIME) {
              if (!visited.has(targetId) && visited.size < MAX_SUBFOLDERS) {
                visited.add(targetId);
                queue.push({ id: targetId, subPath: parentSubPath ? `${parentSubPath} / ${f.name}` : f.name });
              }
            } else if (targetMime === PDF_MIME && !pdfMap.has(targetId)) {
              pdfMap.set(targetId, {
                fileId: targetId,
                name: f.name.toLowerCase().endsWith('.pdf') ? f.name : `${f.name}.pdf`,
                sizeBytes: Number(f.size ?? 0),
                modifiedTime: f.modifiedTime,
                rootFolderId: rootFolder.id,
                rootFolderName: rootName,
                subPath: parentSubPath,
                webViewLink: f.webViewLink,
              });
            }
            continue;
          }

          if (f.mimeType === PDF_MIME && !pdfMap.has(f.id)) {
            pdfMap.set(f.id, {
              fileId: f.id,
              name: f.name,
              sizeBytes: Number(f.size ?? 0),
              modifiedTime: f.modifiedTime,
              rootFolderId: rootFolder.id,
              rootFolderName: rootName,
              subPath: parentSubPath,
              webViewLink: f.webViewLink,
            });
          }
        }
        pageToken = data.nextPageToken ?? '';
      } while (pageToken);
    }
  }

  const pdfs = [...pdfMap.values()].sort((a, b) => {
    const byRoot = a.rootFolderName.localeCompare(b.rootFolderName, undefined, { numeric: true });
    if (byRoot !== 0) return byRoot;
    const bySub = a.subPath.localeCompare(b.subPath, undefined, { numeric: true });
    if (bySub !== 0) return bySub;
    return a.name.localeCompare(b.name, undefined, { numeric: true });
  });

  saveCachedLinkedPdfs(pdfs);
  return { pdfs, scannedFolders, failedFolders };
}

export async function downloadLinkedPdfAsFile(
  pdf: DriveLinkedPdf,
  onProgress?: (pct: number) => void
): Promise<File> {
  const blob = await downloadBlob(pdf.fileId, onProgress);
  const safeFileName = pdf.name.toLowerCase().endsWith('.pdf') ? pdf.name : `${pdf.name}.pdf`;
  return new File([blob], safeFileName, { type: 'application/pdf' });
}

const normCode = (s: string) =>
  s
    .replace(/\.pdf$/i, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '');

export type LinkedPdfMatch =
  | { status: 'LOCAL'; localPackId: string; testPackNo: string }
  | { status: 'SYNCED'; driveEntry: DrivePackEntry }
  | { status: 'RAW_PDF' };

/** Đối chiếu một file PDF trong thư mục Drive đã link với các gói trên máy và các gói đã bóc sẵn trên Block_B_QC_Sync */
export function matchLinkedPdfStatus(
  pdf: DriveLinkedPdf,
  localPacks: Pick<TestPackData, 'id' | 'fileName' | 'cover'>[],
  drivePacks?: Record<string, DrivePackEntry>
): LinkedPdfMatch {
  const stem = normCode(pdf.name);
  const entries = Object.values(drivePacks ?? {}).filter((e) => !e.deleted && Boolean(e.packFileId));

  // 1. Ưu tiên khớp chính xác theo sourcePdfFileId (tuyệt đối chính xác 100%)
  const byFileId = entries.find((e) => e.sourcePdfFileId === pdf.fileId);
  if (byFileId) {
    const localHit = localPacks.find((p) => p.id === byFileId.id);
    if (localHit) return { status: 'LOCAL', localPackId: localHit.id, testPackNo: localHit.cover.testPackNo };
    return { status: 'SYNCED', driveEntry: byFileId };
  }

  // 2. Khớp theo tên file hoặc mã testPackNo trên máy
  for (const p of localPacks) {
    const pCode = normCode(p.cover.testPackNo);
    const pFile = normCode(p.fileName || '');
    if (
      (pFile && pFile === stem) ||
      (pCode.length >= 6 && (stem === pCode || stem.startsWith(pCode) || pCode.startsWith(stem)))
    ) {
      return { status: 'LOCAL', localPackId: p.id, testPackNo: p.cover.testPackNo };
    }
  }

  // 3. Khớp theo mã testPackNo trên Block_B_QC_Sync (đã bóc sẵn từ máy tính)
  for (const e of entries) {
    const eCode = normCode(e.testPackNo);
    const eSrc = normCode(e.sourcePdfName || '');
    if (
      (eSrc && eSrc === stem) ||
      (eCode.length >= 6 && (stem === eCode || stem.startsWith(eCode) || eCode.startsWith(stem)))
    ) {
      return { status: 'SYNCED', driveEntry: e };
    }
  }

  return { status: 'RAW_PDF' };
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
  const linkedSource = getLinkedPdfSource(pack.id);
  const sourcePdfFileId = linkedSource?.fileId ?? prev?.sourcePdfFileId;
  const sourcePdfName = linkedSource?.name ?? prev?.sourcePdfName;

  // Nếu gói xuất phát từ file PDF đã có sẵn trong thư mục Drive được link -> trỏ thẳng về file đó, KHÔNG upload trùng lặp!
  if (sourcePdfFileId) {
    pdfFileId = sourcePdfFileId;
  } else if (opts.includePdf) {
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
    sourcePdfFileId,
    sourcePdfName,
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
    // Chỉ xoá PDF nằm trong Block_B_QC_Sync/pdfs; TUYỆT ĐỐI KHÔNG xoá file PDF gốc nằm trong thư mục người dùng đã link!
    const safeOwnedPdfId =
      entry.pdfFileId && entry.pdfFileId !== entry.sourcePdfFileId ? entry.pdfFileId : undefined;
    await Promise.all([
      deleteDriveFile(entry.packFileId).catch(() => undefined),
      deleteDriveFile(entry.stateFileId).catch(() => undefined),
      deleteDriveFile(safeOwnedPdfId).catch(() => undefined),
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
