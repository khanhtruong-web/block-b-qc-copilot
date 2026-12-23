import {
  A12CoatingRecord,
  AppSettings,
  CheckItemState,
  PunchItem,
  TestPackData,
} from '@/types/qc';

const DB_NAME = 'block_b_qc_copilot_db';
const DB_VERSION = 1;

const STORES = {
  PACKS: 'test_packs',
  PDF_BLOBS: 'pdf_blobs',
  CHECKS: 'check_states',
  PUNCHES: 'punch_items',
  A12: 'a12_coatings',
} as const;

const SETTINGS_KEY = 'block_b_qc_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  inspectorName: 'QC Piping Inspector',
  companyName: 'PTSC - McDermott (MPC)',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  map3dBaseUrl: 'https://bb1-3d-piping.vercel.app/',
  opsFindingsUrl: 'https://ops-findings-app.vercel.app/?tab=summary',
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

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.PACKS)) {
        db.createObjectStore(STORES.PACKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.PDF_BLOBS)) {
        db.createObjectStore(STORES.PDF_BLOBS, { keyPath: 'packId' });
      }
      if (!db.objectStoreNames.contains(STORES.CHECKS)) {
        db.createObjectStore(STORES.CHECKS, { keyPath: 'packId' });
      }
      if (!db.objectStoreNames.contains(STORES.PUNCHES)) {
        db.createObjectStore(STORES.PUNCHES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.A12)) {
        db.createObjectStore(STORES.A12, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = fn(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveTestPack(pack: TestPackData): Promise<void> {
  await withStore(STORES.PACKS, 'readwrite', (s) => s.put(pack));
}

export async function getAllTestPacks(): Promise<TestPackData[]> {
  try {
    return await withStore<TestPackData[]>(STORES.PACKS, 'readonly', (s) => s.getAll());
  } catch {
    return [];
  }
}

export async function deleteTestPack(packId: string): Promise<void> {
  await withStore(STORES.PACKS, 'readwrite', (s) => s.delete(packId));
  await withStore(STORES.PDF_BLOBS, 'readwrite', (s) => s.delete(packId));
}

export async function savePdfBuffer(packId: string, buffer: ArrayBuffer): Promise<void> {
  await withStore(STORES.PDF_BLOBS, 'readwrite', (s) => s.put({ packId, buffer }));
}

export async function getPdfBuffer(packId: string): Promise<ArrayBuffer | null> {
  try {
    const row = await withStore<{ packId: string; buffer: ArrayBuffer } | undefined>(
      STORES.PDF_BLOBS,
      'readonly',
      (s) => s.get(packId)
    );
    return row?.buffer ?? null;
  } catch {
    return null;
  }
}

export async function saveCheckStates(
  packId: string,
  states: Record<string, CheckItemState>
): Promise<void> {
  await withStore(STORES.CHECKS, 'readwrite', (s) => s.put({ packId, states }));
}

export async function getCheckStates(packId: string): Promise<Record<string, CheckItemState>> {
  try {
    const row = await withStore<{ packId: string; states: Record<string, CheckItemState> } | undefined>(
      STORES.CHECKS,
      'readonly',
      (s) => s.get(packId)
    );
    return row?.states ?? {};
  } catch {
    return {};
  }
}

export async function savePunchItem(item: PunchItem): Promise<void> {
  await withStore(STORES.PUNCHES, 'readwrite', (s) => s.put(item));
}

export async function getAllPunchItems(): Promise<PunchItem[]> {
  try {
    return await withStore<PunchItem[]>(STORES.PUNCHES, 'readonly', (s) => s.getAll());
  } catch {
    return [];
  }
}

export async function deletePunchItem(id: string): Promise<void> {
  await withStore(STORES.PUNCHES, 'readwrite', (s) => s.delete(id));
}

export async function saveA12Record(rec: A12CoatingRecord): Promise<void> {
  await withStore(STORES.A12, 'readwrite', (s) => s.put(rec));
}

export async function getAllA12Records(): Promise<A12CoatingRecord[]> {
  try {
    return await withStore<A12CoatingRecord[]>(STORES.A12, 'readonly', (s) => s.getAll());
  } catch {
    return [];
  }
}
