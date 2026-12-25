'use client';

import dynamic from 'next/dynamic';
import { BookOpen, Box, ClipboardCheck, FileText, FolderOpen, Home, Route, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import PackTab, { PrepState } from '@/components/PackTab';
import SafeDeleteModal, { DeleteTarget } from '@/components/SafeDeleteModal';
import { PHASE_LINE, PhaseSwitch } from '@/components/ui';
import { Finding, buildContext, crossCheck, warmChecks } from '@/lib/cross-check';
import { APP_VERSION, COPYRIGHT } from '@/lib/about';
import { farSupports, upgradeSps } from '@/lib/sps';
import { upgradePids } from '@/lib/pid-title';
import { ensureBuiltinStd } from '@/lib/std-builtin';
import { applyCode, codeInUrl, hasCode, openWith, teamLink, watchCode } from '@/lib/std-pages';
import {
  DEFAULT_SETTINGS,
  IsoMarks,
  NO_STD,
  PhotoInfo,
  StdLibrary,
  archivePackMedia,
  deletePdf,
  deletePhoto,
  deletePunchItem,
  deleteTestPack,
  getAllA12Records,
  getAllPunchItems,
  getAllTestPacks,
  getBackupMap,
  getCheckStates,
  getDriveSyncMap,
  getMarks,
  getPdf,
  getPidMaps,
  getSheets,
  getStd,
  getText,
  listImagePages,
  listPdfIds,
  listPhotos,
  loadSettings,
  markPackBackedUp,
  replaceSheets,
  replaceTexts,
  saveA12Record,
  saveCheckStates,
  saveMarks,
  savePdf,
  savePhoto,
  savePunchItem,
  saveSettings,
  saveTestPack,
  stampRev,
  trackDeletedId,
  updatePhotoMeta,
} from '@/lib/db';
import {
  DEFAULT_DRIVE_PREFS,
  DriveAuthError,
  DriveLinkedPdf,
  DriveManifest,
  DrivePackEntry,
  DriveSessionInfo,
  DriveSyncPrefs,
  LinkedDriveFolder,
  LinkedPdfSourceRef,
  addLinkedDriveFolder,
  deletePackOnDrive,
  downloadLinkedPdfAsFile,
  downloadPackFromDrive,
  getEffectiveLinkedFolders,
  loadCachedLinkedPdfs,
  loadCachedManifest,
  loadDriveManifest,
  loadDrivePrefs,
  logoutDrive,
  rememberLinkedPdfSource,
  removeLinkedDriveFolder,
  restoreFirebaseDriveSession,
  saveCachedLinkedPdfs,
  saveDrivePrefs,
  scanLinkedDriveFolders,
  signInGoogleDrive,
  syncPackState,
  uploadPackToDrive,
} from '@/lib/drive-sync';
import { EMPTY_CONTEXT, Phase, isoKey } from '@/lib/iso-checks';
import type { IsoSheet } from '@/lib/iso-parser';
import type { StdDoc } from '@/lib/lookup';
import { withVerdict, writeMark } from '@/lib/marks';
import { PARSER_VERSION, unpack } from '@/lib/page-text';
import { closeSession } from '@/lib/pdf-session';
import { PidCompare, PidPair, comparePids, isBad } from '@/lib/pid-compare';
import type { PidMap } from '@/lib/pid-map';
import { ensureIsoSheets, ensurePidMaps, oldSheet, pagesToPrepare, preparePack, settled } from '@/lib/prepare';
import { packProgress, sheetProgress, warmProgress } from '@/lib/progress';
import { PunchSeed, seedForPair } from '@/lib/punch-seed';
import type { CapturedPhoto } from '@/components/TimestampCameraModal';
import { A12CoatingRecord, AppSettings, CheckItemState, CheckStatus, Map3DTarget, PunchItem, TestPackData } from '@/types/qc';

const Wait = () => <p className="px-4 py-10 text-center text-sm text-slate-700">Đang mở…</p>;
const IsoTab = dynamic(() => import('@/components/iso/IsoTab'), { loading: Wait });
const CheckTab = dynamic(() => import('@/components/CheckTab'), { loading: Wait });
const LookupTab = dynamic(() => import('@/components/LookupTab'), { loading: Wait });
const ReportTab = dynamic(() => import('@/components/ReportTab'), { loading: Wait });
const IsoViewer = dynamic(() => import('@/components/iso/IsoViewer'));
const PageViewer = dynamic(() => import('@/components/PageViewer'));
const StdViewer = dynamic(() => import('@/components/StdViewer'));
const PidCompareView = dynamic(() => import('@/components/PidCompare'));
const BoltProcedureModal = dynamic(() => import('@/components/BoltProcedureModal'));
const PunchModal = dynamic(() => import('@/components/PunchModal'));
const PwaInstallModal = dynamic(() => import('@/components/PwaInstallModal'));
const Map3DDrawer = dynamic(() => import('@/components/Map3DDrawer'));

type Tab = 'PACK' | 'ISO' | 'CHECK' | 'LOOKUP' | 'REPORT';

/** Mỗi lớp phủ là một bước trong lịch sử, nên nút Back của Android đóng đúng lớp trên cùng */
type Layer =
  | { t: 'iso'; iso: string; spot?: string; n: number }
  | { t: 'page'; page: number; query?: string; packId?: string }
  | { t: 'std'; doc: StdDoc; page: number }
  /** so ISO với P&ID; iso rỗng là mục chỉ có trên P&ID */
  | { t: 'cmp'; iso: string; pair?: string }
  | { t: 'bolt50010'; iso: string; spotId: string }
  | { t: 'punch'; seed: PunchSeed }
  | { t: 'map3d'; target: Map3DTarget }
  | { t: 'install' };

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const TABS: { id: Tab; label: string; icon: typeof Route }[] = [
  { id: 'PACK', label: 'Gói', icon: FolderOpen },
  { id: 'ISO', label: 'ISO', icon: Route },
  { id: 'CHECK', label: 'Checklist', icon: ClipboardCheck },
  { id: 'LOOKUP', label: 'Tra cứu', icon: BookOpen },
  { id: 'REPORT', label: 'Báo cáo', icon: FileText },
];

const UI_KEY = 'block_b_qc_ui_v2';
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'lỗi không rõ');

function readUi(): { packId?: string; phase?: Phase } {
  try {
    return JSON.parse(localStorage.getItem(UI_KEY) ?? '{}') as { packId?: string; phase?: Phase };
  } catch {
    return {};
  }
}

function writeUi(patch: { packId?: string; phase?: Phase }): void {
  try {
    localStorage.setItem(UI_KEY, JSON.stringify({ ...readUi(), ...patch }));
  } catch {
    // chỉ là tiện ích nhớ chỗ, không lưu được cũng không sao
  }
}

const NO_SHEETS: IsoSheet[] = [];
const NO_PAIRS: PidPair[] = [];

export default function QcCopilotApp() {
  const [booted, setBooted] = useState(false);
  const [tab, setTab] = useState<Tab>('PACK');
  const [phase, setPhaseState] = useState<Phase>('P02');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [online, setOnline] = useState(true);
  const [installed, setInstalled] = useState(true);
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [update, setUpdate] = useState<ServiceWorker | null>(null);
  const [toast, setToast] = useState('');

  const [packs, setPacks] = useState<TestPackData[]>([]);
  const [pdfIds, setPdfIds] = useState<string[]>([]);
  const [active, setActive] = useState<TestPackData | null>(null);
  const [sheets, setSheets] = useState<IsoSheet[]>([]);
  const [marks, setMarks] = useState<Record<string, IsoMarks>>({});
  const [checks, setChecks] = useState<Record<string, CheckItemState>>({});
  const [punches, setPunches] = useState<PunchItem[]>([]);
  const [a12, setA12] = useState<A12CoatingRecord[]>([]);
  const [std, setStd] = useState<StdLibrary>(NO_STD);
  /** máy đã nạp gói test hoặc mở bằng link của đội: bản vẽ chuẩn trên máy chủ mở được */
  const coded = useSyncExternalStore(watchCode, hasCode, () => false);
  const [photos, setPhotos] = useState<PhotoInfo[]>([]);

  const [busy, setBusy] = useState<{ pct: number; text: string } | null>(null);
  const [message, setMessage] = useState('');
  const [prep, setPrep] = useState<PrepState | null>(null);
  const [storageVersion, setStorageVersion] = useState(0);
  const [quotaWarning, setQuotaWarning] = useState(false);
  const [backups, setBackups] = useState<Record<string, string>>({});
  const [driveSyncs, setDriveSyncs] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const [driveSession, setDriveSession] = useState<DriveSessionInfo>({ configured: true, authenticated: false, driveReady: false });
  const [drivePrefs, setDrivePrefs] = useState<DriveSyncPrefs>(DEFAULT_DRIVE_PREFS);
  const [driveManifest, setDriveManifest] = useState<DriveManifest | null>(null);
  const [driveAuthBusy, setDriveAuthBusy] = useState(false);
  const [driveBusyText, setDriveBusyText] = useState('');
  const [driveError, setDriveError] = useState('');
  const [driveLastSyncedAt, setDriveLastSyncedAt] = useState('');
  const [linkedPdfs, setLinkedPdfs] = useState<DriveLinkedPdf[]>([]);
  const [linkedScanText, setLinkedScanText] = useState('');
  const [linkedScanError, setLinkedScanError] = useState('');

  const linkedFolders = useMemo(
    () => (driveSession.authenticated ? getEffectiveLinkedFolders(driveManifest) : []),
    [driveSession.authenticated, driveManifest]
  );

  const [layers, setLayers] = useState<Layer[]>([]);
  const serial = useRef(0);
  const reparsed = useRef(new Set<string>());
  const uploadedSigs = useRef(new Set<string>());
  const dirtyPackIds = useRef(new Set<string>());
  const stateSyncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const packsRef = useRef<TestPackData[]>([]);
  const activeRef = useRef<TestPackData | null>(null);
  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS);
  const driveSessionRef = useRef<DriveSessionInfo>(driveSession);
  const drivePrefsRef = useRef<DriveSyncPrefs>(drivePrefs);
  const driveManifestRef = useRef<DriveManifest | null>(driveManifest);
  const onlineRef = useRef(true);
  useEffect(() => {
    packsRef.current = packs;
    activeRef.current = active;
    settingsRef.current = settings;
    driveSessionRef.current = driveSession;
    drivePrefsRef.current = drivePrefs;
    driveManifestRef.current = driveManifest;
    onlineRef.current = online;
  });

  const activeId = active?.id;
  const far = useMemo(() => farSupports(packs.filter((p) => p.id !== activeId)), [packs, activeId]);
  const ctx = useMemo(() => (active ? buildContext(active, std, far) : EMPTY_CONTEXT), [active, std, far]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [pidMaps, setPidMaps] = useState<PidMap[]>([]);
  const [cmp, setCmp] = useState<PidCompare | null>(null);
  const mine = useMemo(() => punches.filter((p) => p.packId === active?.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [punches, active]);
  const report = useMemo(
    () => (active ? { pack: active, sheets, ctx, marks, checks, punches: mine, findings, settings, photos, cmp } : null),
    [active, sheets, ctx, marks, checks, mine, findings, settings, photos, cmp]
  );

  /* ---------- Lớp phủ ---------- */
  const push = useCallback((l: Layer) => {
    history.pushState({ qc: ((history.state as { qc?: number } | null)?.qc ?? 0) + 1 }, '');
    setLayers((s) => [...s, l]);
  }, []);
  const swap = useCallback((l: Layer) => setLayers((s) => [...s.slice(0, -1), l]), []);
  const back = useCallback(() => history.back(), []);
  const openIso = useCallback((iso: string, spot?: string) => push({ t: 'iso', iso, spot, n: ++serial.current }), [push]);
  const goHome = useCallback(() => {
    const n = layers.length;
    setLayers([]);
    if (n > 0) history.go(-n);
    setTab('PACK');
    window.scrollTo(0, 0);
  }, [layers.length]);

  // Bản vẽ che kín danh sách bên dưới: tick trên ISO không phải dựng lại danh sách, đóng bản vẽ mới cập nhật
  const covered = layers.length > 0;
  const [calm, setCalm] = useState(marks);
  if (!covered && calm !== marks) setCalm(marks);
  const [progress, setProgress] = useState<ReturnType<typeof packProgress> | null>(null);

  // Tính tiến độ và đối chiếu hồ sơ sau khi màn hình đã hiện, mỗi lát 12 ms: gói vài trăm ISO không làm app đứng
  useEffect(() => {
    let gone = false;
    const dead = () => gone;
    (async () => {
      await new Promise((r) => setTimeout(r));
      if (!active || !(await warmProgress(sheets, phase, ctx, calm, dead))) return;
      setProgress(packProgress(sheets, phase, ctx, calm));
      if (!(await warmChecks(active, sheets, ctx, dead))) return;
      let pids: PidCompare | null = null;
      try {
        if (pidMaps.length) pids = comparePids(sheets, pidMaps, active.pids);
      } catch (e) {
        // Chưa so được P&ID thì các mục đối chiếu khác vẫn phải hiện
        console.error('So ISO với P&ID', e);
      }
      setCmp(pids);
      setFindings(crossCheck(active, sheets, ctx, pids ?? undefined));
      await warmProgress(sheets, phase === 'P02' ? 'P05' : 'P02', ctx, calm, dead);
    })().catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [active, sheets, phase, ctx, calm, pidMaps]);

  /* ---------- Gói ---------- */
  const activate = useCallback(async (pack: TestPackData) => {
    const [s, m, c, ph, maps] = await Promise.all([getSheets(pack.id), getMarks(pack.id), getCheckStates(pack.id), listPhotos(pack.id), getPidMaps(pack.id)]);
    setPrep(null);
    setProgress(null);
    setFindings([]);
    setCmp(null);
    setPidMaps(maps);
    setSheets(s);
    setMarks(m);
    setChecks(c);
    setPhotos(ph);
    setActive(pack);
    writeUi({ packId: pack.id });
    return s.length;
  }, []);

  const importPdfs = useCallback(
    async (files: File[], linkedSource?: LinkedPdfSourceRef) => {
      if (!files.length) return;
      setBusy({ pct: 1, text: files[0].name });
      setMessage('');
      navigator.storage?.persist?.().catch(() => false);
      const notes: string[] = [];
      let last: TestPackData | null = null;
      try {
        const [{ parseTestPackPdf }, { STD_NAME, importStandard }] = await Promise.all([import('@/lib/pdf-parser'), import('@/lib/std-docs')]);
        await settled();
        for (const [i, file] of files.entries()) {
          try {
            const step = (pct: number, text: string) =>
              setBusy({ pct: Math.max(1, Math.round(((i + pct / 100) / files.length) * 100)), text: files.length > 1 ? `${i + 1}/${files.length} ${file.name}: ${text}` : text });
            const doc = await importStandard(file, step);
            if (doc) {
              const next = await getStd();
              setStd(next);
              notes.push(`Đã nạp ${STD_NAME[doc]}: ${doc === 'SUP' ? `${Object.keys(next.sup?.index ?? {}).length} loại support` : `${Object.keys(next.pms?.classes ?? {}).length} piping class`}.`);
              continue;
            }
            const { pack, sheets: found, texts } = await parseTestPackPdf(file, file.name, step);
            if (!found.length) {
              notes.push(`${file.name}: không tìm thấy tờ ISO nào có lớp chữ. Có thể đây là bản scan hoặc không phải gói test pack.`);
              continue;
            }
            const old = (await getAllTestPacks()).find((p) => p.id === pack.id);
            const before = old ? new Map((await getSheets(pack.id)).map((s) => [s.isoDrawing, s.rev])) : null;
            const revOf = new Map(found.map((s) => [s.isoDrawing, s.rev]));
            // Kết quả đã tick thuộc về Rev cũ: ghi Rev đó vào trước khi thay bản vẽ
            if (before) for (const m of Object.values(await getMarks(pack.id))) if (before.has(m.iso) && before.get(m.iso) !== revOf.get(m.iso)) await saveMarks(stampRev(m, before.get(m.iso)!));
            const next = old?.aiAnalysis ? { ...pack, aiAnalysis: old.aiAnalysis } : pack;
            closeSession();
            setBusy({ pct: Math.round(((i + 0.96) / files.length) * 100), text: 'Đang lưu vào máy' });
            await savePdf(pack.id, file);
            await saveTestPack(next);
            if (linkedSource) rememberLinkedPdfSource(next.id, linkedSource);
            await replaceSheets(pack.id, found);
            await replaceTexts(pack.id, texts);
            const moved = before ? found.filter((s) => before.has(s.isoDrawing) && before.get(s.isoDrawing) !== s.rev) : [];
            if (moved.length) notes.push(`ISO đã đổi Rev, cần kiểm lại: ${moved.map((s) => `${isoKey(s.isoDrawing)} (${before!.get(s.isoDrawing)} → ${s.rev})`).join(', ')}.`);
            last = next;
          } catch (e) {
            notes.push(`${file.name}: ${errorText(e)}`);
          }
        }
        setPacks(await getAllTestPacks());
        setPdfIds(await listPdfIds());
        setStorageVersion((v) => v + 1);
        if (last) await activate(last);
      } catch (e) {
        notes.push(`Không nạp được: ${errorText(e)}`);
      } finally {
        setMessage(notes.join('\n'));
        setBusy(null);
      }
    },
    [activate]
  );

  const select = useCallback(
    async (pack: TestPackData) => {
      const n = await activate(pack);
      if ((n && pack.v === PARSER_VERSION) || reparsed.current.has(pack.id)) return;
      // Gói do bản app trước lưu, còn PDF thì tự đọc lại để có đủ dữ liệu đối chiếu; kết quả đã tick giữ nguyên
      reparsed.current.add(pack.id);
      const blob = await getPdf(pack.id);
      if (blob) await importPdfs([new File([blob], pack.fileName || `${pack.cover.testPackNo}.pdf`)]);
      else if (!n || (pack.v ?? 0) < 2) setMessage(`Gói này do bản app cũ lưu, ${n ? 'chưa có đủ dữ liệu để đối chiếu line list và tra chữ' : 'chưa có dữ liệu để bấm trên ISO'}. Hãy nạp lại file PDF, các mục đã tick vẫn giữ.`);
    },
    [activate, importPdfs]
  );

  const importPackage = async (file: File) => {
    setBusy({ pct: 5, text: file.name });
    setMessage('');
    try {
      const io = await import('@/lib/pack-file');
      await settled();
      const step = (pct: number) => setBusy({ pct, text: `Đang chép bản vẽ vào máy: ${file.name}` });
      const got = file.name.toLowerCase().endsWith('.json') ? { pack: await io.importLegacyBackup(await file.text()), note: '' } : await io.importPackFile(file, step);
      if (!got.pack) throw new Error('File không có dữ liệu gói test pack');
      setPacks(await getAllTestPacks());
      setPunches(await getAllPunchItems());
      setStd(await getStd());
      await select(got.pack);
      await fillSps([got.pack]);
      if (got.note) setMessage(got.note);
      setToast(`Đã nạp gói ${got.pack.cover.testPackNo}.`);
    } catch (e) {
      setMessage(`Không nạp được ${file.name}: ${errorText(e)}`);
    } finally {
      setBusy(null);
    }
  };

  const importFiles = async (files: File[]) => {
    const isPack = (f: File) => /\.(qcpack|json)$/i.test(f.name);
    const other = files.filter((f) => !isPack(f) && !/\.pdf$/i.test(f.name) && f.type !== 'application/pdf');
    for (const f of files.filter(isPack)) await importPackage(f);
    const pdfs = files.filter((f) => !isPack(f) && !other.includes(f));
    if (pdfs.length) await importPdfs(pdfs);
    if (other.length) setMessage(`Không đọc được ${other.map((f) => f.name).join(', ')}. App nhận file PDF, .qcpack và .json.`);
  };

  const share = async () => {
    if (!active) return;
    setToast('Đang đóng gói…');
    try {
      const [{ buildPackFile }, { saveBlob }] = await Promise.all([import('@/lib/pack-file'), import('@/lib/export-utils')]);
      const blob = await buildPackFile(active, settings.inspectorName);
      const name = `${active.cover.testPackNo}.qcpack`;
      const file = new File([blob], name, { type: blob.type });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: name });
          const at = markPackBackedUp(active.id);
          setBackups((b) => ({ ...b, [active.id]: at }));
          setToast('');
          return;
        } catch (e) {
          if (e instanceof DOMException && e.name === 'AbortError') {
            setToast('');
            return;
          }
        }
      }
      saveBlob(blob, name);
      const at = markPackBackedUp(active.id);
      setBackups((b) => ({ ...b, [active.id]: at }));
      setToast(`Đã lưu ${name} (${(blob.size / 1e6).toFixed(1)} MB). Gửi file này cho đồng nghiệp để nạp vào app.`);
    } catch (e) {
      setToast(`Không đóng gói được: ${errorText(e)}`);
    }
  };

  const requestDeletePack = (id: string) => {
    const p = packs.find((x) => x.id === id);
    if (!p) return;
    setDeleteTarget({ mode: 'PACK', packs: [p] });
  };

  const requestClearAllStorage = (reason?: string) => {
    if (!packs.length) return;
    setDeleteTarget({
      mode: 'CLEAR_ALL',
      packs,
      reason: reason || 'Xoá toàn bộ các gói trên máy để giải phóng bộ nhớ. Hãy đảm bảo đã tải file backup (.qcpack).',
    });
  };

  const executeDeletePacks = async (targetPacks: TestPackData[], alsoDeleteDrive: boolean) => {
    const ids = new Set(targetPacks.map((x) => x.id));
    const removingActive = Boolean(active && ids.has(active.id));
    if (removingActive) {
      setActive(null);
      setSheets([]);
      closeSession();
      await settled();
    }
    for (const p of targetPacks) {
      await deleteTestPack(p.id);
      if (alsoDeleteDrive && driveSessionRef.current.authenticated && onlineRef.current) {
        try {
          if (!driveSessionRef.current.driveReady) {
            const ok = await ensureDriveConnected(false);
            if (!ok) throw new Error('Cần kết nối lại Google Drive để xoá bản trên Drive.');
          }
          const nextM = await deletePackOnDrive(p.id);
          setDriveManifest(nextM);
        } catch (e) {
          setDriveError(`Đã xoá trên máy nhưng chưa xoá được trên Drive: ${errorText(e)}`);
        }
      }
    }
    const left = await getAllTestPacks();
    setPacks(left);
    setPunches(await getAllPunchItems());
    setA12(await getAllA12Records());
    setPdfIds(await listPdfIds());
    setStorageVersion((v) => v + 1);
    setQuotaWarning(false);
    setDeleteTarget(null);
    if (removingActive && left[0]) await activate(left[0]);
    setToast(
      targetPacks.length === 1
        ? `Đã xoá gói ${targetPacks[0].cover.testPackNo}${alsoDeleteDrive ? ' (trên máy và Google Drive)' : ' khỏi máy này'}.`
        : `Đã xoá ${targetPacks.length} gói khỏi máy này.`
    );
  };

  const backupThenDeletePacks = async (targetPacks: TestPackData[], alsoDeleteDrive: boolean) => {
    const [{ buildPackFile }, { saveBlob }] = await Promise.all([import('@/lib/pack-file'), import('@/lib/export-utils')]);
    for (const pack of targetPacks) {
      const blob = await buildPackFile(pack, settingsRef.current.inspectorName);
      saveBlob(blob, `${pack.cover.testPackNo}.qcpack`);
      const at = markPackBackedUp(pack.id);
      setBackups((b) => ({ ...b, [pack.id]: at }));
      if (targetPacks.length > 1) await new Promise((r) => setTimeout(r, 250));
    }
    await executeDeletePacks(targetPacks, alsoDeleteDrive);
  };

  /* ---------- Đồng bộ Google Drive (chỉ chạy khi đã đăng nhập Gmail) ---------- */
  const handleDriveError = useCallback((e: unknown, prefix = '') => {
    const msg = errorText(e);
    if (e instanceof DriveAuthError) {
      setDriveSession((s) => ({ ...s, driveReady: false }));
      setDriveError(msg);
      return;
    }
    setDriveError(prefix ? `${prefix}: ${msg}` : msg);
  }, []);

  const ensureDriveConnected = useCallback(async (selectAccount = false): Promise<boolean> => {
    if (!selectAccount && driveSessionRef.current.authenticated && driveSessionRef.current.driveReady) return true;
    setDriveAuthBusy(true);
    setDriveError('');
    try {
      const next = await signInGoogleDrive({
        selectAccount,
        loginHint: selectAccount ? undefined : driveSessionRef.current.user?.email,
      });
      if (!next) {
        setToast('Đang chuyển sang đăng nhập Google…');
        return false;
      }
      driveSessionRef.current = next;
      setDriveSession(next);
      return true;
    } catch (e) {
      setDriveError(errorText(e));
      return false;
    } finally {
      setDriveAuthBusy(false);
    }
  }, []);

  const reloadActiveStateFromDb = useCallback(async (packId: string) => {
    if (activeRef.current?.id !== packId) return;
    const [m, c, ph, pl, a12All] = await Promise.all([
      getMarks(packId),
      getCheckStates(packId),
      listPhotos(packId),
      getAllPunchItems(),
      getAllA12Records(),
    ]);
    if (activeRef.current?.id !== packId) return;
    setMarks(m);
    setChecks(c);
    setPhotos(ph);
    setPunches(pl);
    setA12(a12All);
  }, []);

  const scanLinkedFoldersNow = useCallback(
    async (foldersOverride?: LinkedDriveFolder[], interactive = false) => {
      if (!onlineRef.current) return;
      if (interactive) {
        const ok = await ensureDriveConnected(false);
        if (!ok) return;
      } else if (!driveSessionRef.current.authenticated || !driveSessionRef.current.driveReady) {
        return;
      }
      const folders = foldersOverride ?? getEffectiveLinkedFolders(driveManifestRef.current);
      if (!folders.length) {
        setLinkedPdfs([]);
        saveCachedLinkedPdfs([]);
        setLinkedScanError('');
        return;
      }
      setLinkedScanError('');
      setLinkedScanText('Đang quét thư mục PDF trên Google Drive…');
      try {
        const res = await scanLinkedDriveFolders(folders, (t) => setLinkedScanText(t));
        setLinkedPdfs(res.pdfs);
        if (res.failedFolders.length) {
          setLinkedScanError(`Không mở được thư mục: ${res.failedFolders.join(', ')} (kiểm tra quyền chia sẻ với Gmail đang đăng nhập).`);
        }
      } catch (e) {
        if (e instanceof DriveAuthError) {
          setDriveSession((s) => ({ ...s, driveReady: false }));
          setLinkedScanError(errorText(e));
        } else {
          setLinkedScanError(`Chưa quét được thư mục Drive: ${errorText(e)}`);
        }
      } finally {
        setLinkedScanText('');
      }
    },
    [ensureDriveConnected]
  );

  const refreshDrive = useCallback(
    async (syncStates = true, interactive = false) => {
      if (!onlineRef.current) return;
      if (interactive) {
        const ok = await ensureDriveConnected(false);
        if (!ok) return;
      } else if (!driveSessionRef.current.authenticated || !driveSessionRef.current.driveReady) {
        return;
      }
      setDriveError('');
      setDriveBusyText('Đang kiểm tra dữ liệu trên Google Drive…');
      try {
        const { manifest } = await loadDriveManifest();
        setDriveManifest(manifest);
        if (syncStates) {
          const localPacks = packsRef.current;
          for (const p of localPacks) {
            const entry = manifest.packs[p.id];
            if (!entry || entry.deleted) continue;
            setDriveBusyText(`Đang đồng bộ trạng thái ${p.cover.testPackNo}…`);
            const r = await syncPackState(p.id, settingsRef.current.inspectorName, entry.stateFileId);
            setDriveSyncs((m) => ({ ...m, [p.id]: r.syncedAt }));
            await reloadActiveStateFromDb(p.id);
          }
        }
        const now = new Date().toISOString();
        setDriveLastSyncedAt(now);
        // Quét luôn các thư mục PDF Test Package đã gắn link (chỉ đọc, không chặn đồng bộ chính nếu lỗi)
        await scanLinkedFoldersNow(getEffectiveLinkedFolders(manifest), false);
      } catch (e) {
        handleDriveError(e, 'Đồng bộ Google Drive lỗi');
      } finally {
        setDriveBusyText('');
      }
    },
    [ensureDriveConnected, handleDriveError, reloadActiveStateFromDb, scanLinkedFoldersNow]
  );

  const onDriveLogin = async (selectAccount = false) => {
    const ok = await ensureDriveConnected(selectAccount);
    if (!ok) return;
    setToast(`Đã kết nối Google Drive (${driveSessionRef.current.user?.email ?? ''}).`);
    await refreshDrive(drivePrefsRef.current.autoSyncState, false);
  };

  const scheduleStateSync = useCallback(
    (packId: string) => {
      if (!packId) return;
      if (!driveSessionRef.current.authenticated || !drivePrefsRef.current.autoSyncState) return;
      dirtyPackIds.current.add(packId);
      if (stateSyncTimer.current) clearTimeout(stateSyncTimer.current);
      stateSyncTimer.current = setTimeout(async () => {
        if (!driveSessionRef.current.authenticated || !driveSessionRef.current.driveReady || !onlineRef.current) return;
        const todo = [...dirtyPackIds.current];
        dirtyPackIds.current.clear();
        for (const id of todo) {
          const entry = driveManifestRef.current?.packs[id];
          // Chỉ đồng bộ state cho gói đã tồn tại trên Drive; gói mới chưa đẩy thì auto-upload hoặc user bấm Đẩy lên Drive
          if (!entry || entry.deleted) continue;
          try {
            const r = await syncPackState(id, settingsRef.current.inspectorName, entry.stateFileId);
            setDriveSyncs((m) => ({ ...m, [id]: r.syncedAt }));
            setDriveLastSyncedAt(r.syncedAt);
            await reloadActiveStateFromDb(id);
          } catch (e) {
            dirtyPackIds.current.add(id);
            handleDriveError(e, 'Chưa đồng bộ được trạng thái lên Drive');
          }
        }
      }, 3500);
    },
    [handleDriveError, reloadActiveStateFromDb]
  );

  const uploadPackNow = useCallback(
    async (pack: TestPackData, silent = false, interactive = false) => {
      if (!onlineRef.current) return;
      if (interactive) {
        const ok = await ensureDriveConnected(false);
        if (!ok) return;
      } else if (!driveSessionRef.current.authenticated || !driveSessionRef.current.driveReady) {
        return;
      }
      setDriveError('');
      setDriveBusyText(`Đang đẩy ${pack.cover.testPackNo} lên Google Drive…`);
      try {
        const nextM = await uploadPackToDrive(pack, {
          by: settingsRef.current.inspectorName,
          includePdf: drivePrefsRef.current.includePdf,
          onStep: (_pct, text) => setDriveBusyText(text),
        });
        setDriveManifest(nextM);
        const now = new Date().toISOString();
        setDriveLastSyncedAt(now);
        setBackups((b) => ({ ...b, [pack.id]: now }));
        setDriveSyncs((m) => ({ ...m, [pack.id]: now }));
        if (!silent) setToast(`Đã đồng bộ ${pack.cover.testPackNo} lên Google Drive.`);
      } catch (e) {
        handleDriveError(e, `Chưa đẩy được ${pack.cover.testPackNo} lên Drive`);
      } finally {
        setDriveBusyText('');
      }
    },
    [ensureDriveConnected, handleDriveError]
  );

  const downloadFromDrive = async (entry: DrivePackEntry) => {
    if (!onlineRef.current) return;
    const ok = await ensureDriveConnected(false);
    if (!ok) return;
    setBusy({ pct: 3, text: `Đang tải ${entry.testPackNo} từ Google Drive…` });
    setMessage('');
    setDriveError('');
    try {
      await settled();
      const got = await downloadPackFromDrive(entry, {
        by: settingsRef.current.inspectorName,
        includePdf: drivePrefsRef.current.includePdf,
        onStep: (pct, text) => setBusy({ pct, text }),
      });
      setPacks(await getAllTestPacks());
      setPunches(await getAllPunchItems());
      setA12(await getAllA12Records());
      setPdfIds(await listPdfIds());
      setStd(await getStd());
      setStorageVersion((v) => v + 1);
      const now = new Date().toISOString();
      setBackups((b) => ({ ...b, [got.pack.id]: now }));
      setDriveSyncs((m) => ({ ...m, [got.pack.id]: now }));
      setDriveLastSyncedAt(now);
      await select(got.pack);
      await fillSps([got.pack]);
      if (got.note) setMessage(got.note);
      setToast(`Đã tải sẵn ${got.pack.cover.testPackNo} từ Google Drive — mở kiểm ngay.`);
    } catch (e) {
      handleDriveError(e, `Không tải được ${entry.testPackNo} từ Drive`);
      setMessage(`Không tải được ${entry.testPackNo} từ Google Drive: ${errorText(e)}`);
    } finally {
      setBusy(null);
    }
  };

  const uploadAllUnsyncedLocal = async () => {
    if (!onlineRef.current) return;
    const ok = await ensureDriveConnected(false);
    if (!ok) return;
    const remotePacks = driveManifestRef.current?.packs ?? {};
    const todo = packsRef.current.filter((p) => {
      const e = remotePacks[p.id];
      return !e || e.deleted || !e.packFileId;
    });
    if (!todo.length) {
      setToast('Tất cả gói trên máy đều đã có trên Google Drive.');
      return;
    }
    for (const p of todo) {
      await uploadPackNow(p, true, false);
    }
    setToast(`Đã đẩy xong ${todo.length} gói lên Google Drive.`);
  };

  const onAddLinkedFolder = async (urlOrId: string) => {
    if (!onlineRef.current) throw new Error('Máy đang offline — cần kết nối mạng để gắn thư mục Google Drive.');
    const ok = await ensureDriveConnected(false);
    if (!ok) throw new Error('Chưa kết nối được Google Drive.');
    const { manifest: next, folder } = await addLinkedDriveFolder(urlOrId);
    setDriveManifest(next);
    setToast(`Đã gắn thư mục "${folder.name}" từ Google Drive.`);
    await scanLinkedFoldersNow(getEffectiveLinkedFolders(next), false);
  };

  const onRemoveLinkedFolder = async (folderId: string) => {
    if (!onlineRef.current) return;
    const ok = await ensureDriveConnected(false);
    if (!ok) return;
    try {
      const next = await removeLinkedDriveFolder(folderId);
      setDriveManifest(next);
      setLinkedPdfs((prev) => {
        const kept = prev.filter((x) => x.rootFolderId !== folderId);
        saveCachedLinkedPdfs(kept);
        return kept;
      });
      setToast('Đã gỡ liên kết thư mục khỏi app (file gốc trên Google Drive giữ nguyên).');
    } catch (e) {
      setLinkedScanError(`Chưa gỡ được thư mục: ${errorText(e)}`);
    }
  };

  const onImportLinkedPdf = async (pdf: DriveLinkedPdf) => {
    if (!onlineRef.current) return;
    const ok = await ensureDriveConnected(false);
    if (!ok) return;
    setBusy({ pct: 2, text: `Đang tải ${pdf.name} từ Google Drive…` });
    setMessage('');
    setLinkedScanError('');
    try {
      await settled();
      const file = await downloadLinkedPdfAsFile(pdf, (pct) =>
        setBusy({ pct: Math.max(2, Math.round(pct * 0.35)), text: `Đang tải ${pdf.name} từ Drive (${pct}%)…` })
      );
      await importPdfs([file], { fileId: pdf.fileId, name: pdf.name, rootFolderId: pdf.rootFolderId });
      setToast(`Đã nạp ${pdf.name} từ thư mục Drive — đang dựng bản vẽ & tự đồng bộ sang Block_B_QC_Sync.`);
    } catch (e) {
      if (e instanceof DriveAuthError) {
        setDriveSession((s) => ({ ...s, driveReady: false }));
      }
      const msg = errorText(e);
      setLinkedScanError(`Không nạp được ${pdf.name}: ${msg}`);
      setMessage(`Không tải được ${pdf.name} từ Google Drive: ${msg}`);
      setBusy(null);
    }
  };

  const onDriveLogout = async () => {
    await logoutDrive().catch(() => undefined);
    setDriveSession({ configured: true, authenticated: false, driveReady: false });
    setDriveManifest(null);
    setLinkedPdfs([]);
    setLinkedScanText('');
    setLinkedScanError('');
    setDriveError('');
    setDriveBusyText('');
    setToast('Đã đăng xuất Google Drive. Dữ liệu trên máy vẫn giữ nguyên để dùng offline.');
  };

  /** Gói lưu từ bản app trước: đọc thêm số liệu các tờ SPS và khung tên P&ID từ lớp chữ đã có trên máy */
  const fillSps = useCallback(async (list: TestPackData[]) => {
    for (const old of list) {
      const read = async (page: number) => {
        const t = await getText(old.id, page);
        return t && { w: t.w, h: t.h, toks: unpack(t) };
      };
      const withSps = await upgradeSps(old, read);
      const next = (await upgradePids(withSps ?? old, async (page) => (await read(page))?.toks ?? null)) ?? withSps;
      if (!next) continue;
      await saveTestPack(next);
      setPacks((all) => all.map((x) => (x === old ? next : x)));
      setActive((a) => (a === old ? next : a));
    }
  }, []);

  /** Mở bằng link đồng nghiệp gửi (…/#k=…): nhớ khoá bản vẽ chuẩn vào máy rồi bỏ khỏi thanh địa chỉ */
  const readTeamLink = useCallback(async () => {
    const code = codeInUrl();
    if (code) {
      history.replaceState(history.state, '', '/');
      try {
        await applyCode(code);
      } catch (e) {
        // Mất mạng hoặc link cũ: máy có gói test vẫn tự mở được, không cần báo dài dòng
        if (!(await getAllTestPacks()).length) setMessage(`Bản vẽ chuẩn chưa mở được: ${errorText(e)}`);
      }
    }
  }, []);

  useEffect(() => {
    const on = () => {
      readTeamLink().catch(() => undefined);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, [readTeamLink]);

  const shareLink = async () => {
    const url = teamLink();
    try {
      if (navigator.share) await navigator.share({ title: 'Block B Piping QC', text: 'App line check và reinstatement Block B', url });
      else {
        await navigator.clipboard.writeText(url);
        setToast('Đã chép link app.');
      }
    } catch (e) {
      if ((e as { name?: string }).name !== 'AbortError') setToast(`Không chia sẻ được. Link: ${url}`);
    }
  };

  /* ---------- Khởi động ---------- */
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    history.replaceState({ qc: 0 }, '');
    (async () => {
      const ui = readUi();
      setSettings(loadSettings());
      setBackups(getBackupMap());
      setDriveSyncs(getDriveSyncMap());
      setDrivePrefs(loadDrivePrefs());
      if (ui.phase) setPhaseState(ui.phase);
      setOnline(navigator.onLine);
      setInstalled(window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as { standalone?: boolean }).standalone));
      readTeamLink().catch(() => undefined);
      if (location.search) history.replaceState({ qc: 0 }, '', '/');
      const [p, pl, r, ids, lib] = await Promise.all([getAllTestPacks(), getAllPunchItems(), getAllA12Records(), listPdfIds(), getStd()]);
      setStd(lib);
      setPacks(p);
      setPunches(pl);
      setA12(r);
      setPdfIds(ids);
      const start = p.find((x) => x.id === ui.packId) ?? p[0];
      if (start) await select(start);
      await fillSps(p);
      // Khôi phục phiên Firebase Gmail (0 ms cho người dùng chung chưa từng đăng nhập)
      restoreFirebaseDriveSession()
        .then(({ session, error }) => {
          setDriveSession(session);
          if (session.authenticated) {
            const cachedM = loadCachedManifest();
            if (cachedM) setDriveManifest(cachedM);
            setLinkedPdfs(loadCachedLinkedPdfs());
          }
          if (error) {
            setDriveError(error);
            setTab('REPORT');
          }
        })
        .catch(() => undefined);
    })()
      .catch((e: unknown) => setMessage(`Không đọc được dữ liệu trên máy: ${errorText(e)}`))
      .finally(() => setBooted(true));
  }, [select, fillSps, readTeamLink]);

  // Máy đã có gói test của dự án thì tự mở khoá bản vẽ chuẩn, không ai phải gõ mã
  const firstPages = sheets.slice(0, 3).map((s) => s.page).join();
  useEffect(() => {
    if (!booted || coded || !online || !activeId || !firstPages) return;
    Promise.all(firstPages.split(',').map((n) => getText(activeId, Number(n))))
      .then((list) => openWith(list.flatMap((t) => (t ? unpack(t).map((k) => k.s) : []))))
      .catch(() => undefined);
  }, [booted, coded, online, activeId, firstPages]);

  // Số liệu 00003-00, 00002-00 bóc sẵn: tải lần đầu, và tải thêm phần còn khoá ngay khi máy mở được
  useEffect(() => {
    if (booted) ensureBuiltinStd(std).then(setStd).catch(() => undefined);
  }, [booted, coded, online, std]);

  useEffect(() => {
    const net = () => setOnline(navigator.onLine);
    const pop = (e: PopStateEvent) => setLayers((s) => s.slice(0, (e.state as { qc?: number } | null)?.qc ?? 0));
    const ask = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as InstallPrompt);
    };
    const done = () => setInstalled(true);
    window.addEventListener('online', net);
    window.addEventListener('offline', net);
    window.addEventListener('popstate', pop);
    window.addEventListener('beforeinstallprompt', ask);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('online', net);
      window.removeEventListener('offline', net);
      window.removeEventListener('popstate', pop);
      window.removeEventListener('beforeinstallprompt', ask);
      window.removeEventListener('appinstalled', done);
    };
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const had = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        const offer = (w: ServiceWorker | null) => {
          if (!w || !had) return;
          if (w.state === 'installed') setUpdate(w);
          else w.addEventListener('statechange', () => w.state === 'installed' && setUpdate(w));
        };
        offer(reg.waiting ?? reg.installing);
        reg.addEventListener('updatefound', () => offer(reg.installing));
      })
      .catch(() => undefined);
    const reload = () => had && window.location.reload();
    navigator.serviceWorker.addEventListener('controllerchange', reload);
    return () => navigator.serviceWorker.removeEventListener('controllerchange', reload);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), toast.length > 60 ? 8000 : 2800);
    return () => clearTimeout(t);
  }, [toast]);

  /* ---------- Dựng sẵn bản vẽ chạy nền ---------- */
  const patchSheet = useCallback((s: IsoSheet) => setSheets((all) => all.map((x) => (x.page === s.page ? s : x))), []);
  const patchMap = useCallback((m: PidMap) => setPidMaps((all) => [...all.filter((x) => x.page !== m.page), m].sort((a, b) => a.page - b.page)), []);
  const hasPdf = Boolean(active && pdfIds.includes(active.id));
  const importing = busy !== null;
  useEffect(() => {
    if (!active || importing) return;
    const ac = new AbortController();
    const id = active.id;
    (async () => {
      // Gói lưu từ bản app trước chưa có bản đồ P&ID: lập ngay, trước khi dựng tiếp ảnh
      const have0 = new Set(await listImagePages(id));
      const all = pagesToPrepare(active);
      const now = { packId: id, done: all.filter((x) => have0.has(x.page)).length, total: all.length };
      let left = hasPdf ? (await getSheets(id)).filter((s) => have0.has(s.page) && oldSheet(s)).length : 0;
      if (ac.signal.aborted) return;
      setPrep({ ...now, left });
      if (!hasPdf || active.pids.every((x) => have0.has(x.sourcePage))) await ensurePidMaps(active, hasPdf, ac.signal, patchMap);
      if (ac.signal.aborted) return;
      if (hasPdf) {
        await ensureIsoSheets(active, ac.signal, (s) => {
          patchSheet(s);
          setPrep({ ...now, left: --left });
        });
        if (ac.signal.aborted) return;
        // Tờ nào không đọc lại được thì trang Gói nhắc nạp lại PDF, không để chữ "đang đọc" treo mãi
        setPrep({ ...now, left: 0 });
        await preparePack(active, ac.signal, (done, total, made) => {
          if (ac.signal.aborted) return;
          setPrep({ packId: id, done, total });
          if (made?.sheet) patchSheet(made.sheet);
          if (made?.map) patchMap(made.map);
        });
        await ensurePidMaps(active, hasPdf, ac.signal, patchMap);
      }
    })().catch((e: unknown) => {
      if (!ac.signal.aborted) setPrep((p) => ({ packId: id, done: p?.done ?? 0, total: p?.total ?? 0, error: `Dừng dựng bản vẽ: ${errorText(e)}. Mở lại app để chạy tiếp.` }));
    });
    return () => ac.abort();
  }, [active, hasPdf, importing, patchSheet, patchMap]);

  // Gói dựng xong thì dựng tiếp các trang tài liệu chuẩn mà gói dùng tới
  const packReady = Boolean(active && !importing && prep && prep.packId === active.id && !prep.left && prep.done >= prep.total);
  useEffect(() => {
    if (!packReady || !active) return;
    const ac = new AbortController();
    (async () => {
      const { prepareStd, stdPagesFor } = await import('@/lib/std-docs');
      const frames = active.supports.map((s) => s.supportCode.match(/SP-\d+/)?.[0] ?? '').filter(Boolean);
      await prepareStd(stdPagesFor(await getSheets(active.id), frames, std), std, ac.signal);
    })().catch(() => undefined);
    return () => ac.abort();
  }, [packReady, active, std, coded]);

  // Khi đã đăng nhập Gmail & có Drive token còn hạn: tải danh mục Drive + đồng bộ trạng thái nhẹ các gói đang có trên máy
  useEffect(() => {
    if (!booted || !online || !driveSession.authenticated || !driveSession.driveReady) return;
    const t = setTimeout(() => {
      refreshDrive(drivePrefs.autoSyncState, false).catch(() => undefined);
    }, 0);
    return () => clearTimeout(t);
  }, [booted, online, driveSession.authenticated, driveSession.driveReady, drivePrefs.autoSyncState, refreshDrive]);

  // Máy tính vừa đọc & dựng xong gói PDF mới -> tự đẩy lên Google Drive để điện thoại mở lên có sẵn
  useEffect(() => {
    if (!packReady || !active || !hasPdf || !online || !driveSession.authenticated || !driveSession.driveReady || !drivePrefs.autoUploadPacks || !driveManifest) return;
    const sig = `${active.id}|${active.parsedAt}|${sheets.length}`;
    if (uploadedSigs.current.has(sig)) return;
    const remote = driveManifest.packs[active.id];
    const remoteFresh = Boolean(remote && !remote.deleted && remote.packFileId && remote.packUpdatedAt && remote.packUpdatedAt >= active.parsedAt);
    if (remoteFresh) {
      uploadedSigs.current.add(sig);
      return;
    }
    uploadedSigs.current.add(sig);
    const t = setTimeout(() => {
      uploadPackNow(active, false, false).catch(() => {
        uploadedSigs.current.delete(sig);
      });
    }, 0);
    return () => clearTimeout(t);
  }, [packReady, active, hasPdf, online, driveSession.authenticated, driveSession.driveReady, drivePrefs.autoUploadPacks, driveManifest, sheets.length, uploadPackNow]);

  // Giữ màn hình sáng khi đang đọc PDF hoặc dựng bản vẽ
  const working = importing || Boolean(hasPdf && prep && !prep.error && (prep.left || prep.done < prep.total));
  useEffect(() => {
    if (!working || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let dead = false;
    const get = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock
        .request('screen')
        .then((l) => {
          if (dead) l.release().catch(() => undefined);
          else lock = l;
        })
        .catch(() => undefined);
    };
    get();
    document.addEventListener('visibilitychange', get);
    return () => {
      dead = true;
      document.removeEventListener('visibilitychange', get);
      lock?.release().catch(() => undefined);
    };
  }, [working]);

  /* ---------- Ghi kết quả ---------- */
  const setPhase = (p: Phase) => {
    setPhaseState(p);
    writeUi({ phase: p });
  };
  const failSave = (e: unknown) => {
    const text = errorText(e);
    const isFull =
      (e instanceof DOMException && e.name === 'QuotaExceededError') ||
      /quota|đầy/i.test(text);
    if (isFull) {
      setQuotaWarning(true);
      if (packsRef.current.length) {
        setDeleteTarget({
          mode: 'CLEAR_ALL',
          packs: packsRef.current,
          reason: 'Bộ nhớ thiết bị đã đầy nên chưa lưu được! Hãy tải file backup (.qcpack) rồi xoá bớt dữ liệu trên máy.',
        });
      }
    }
    setToast(`CHƯA LƯU ĐƯỢC: ${text}. Hãy giải phóng bộ nhớ máy rồi bấm lại.`);
  };
  const onMarks = (m: IsoMarks) => {
    setMarks((all) => ({ ...all, [m.iso]: m }));
    saveMarks(m)
      .then(() => scheduleStateSync(m.packId))
      .catch(failSave);
  };
  const putChecks = (next: Record<string, CheckItemState>) => {
    if (!active) return;
    const packId = active.id;
    setChecks(next);
    saveCheckStates(packId, next)
      .then(() => scheduleStateSync(packId))
      .catch(failSave);
  };
  const onCheck = (clauseId: string, status: CheckStatus, notes?: string) => {
    const old = checks[clauseId];
    putChecks({ ...checks, [clauseId]: { clauseId, status, notes: notes ?? old?.notes ?? '', punchId: status === 'PUNCH' ? old?.punchId : undefined, updatedAt: new Date().toISOString() } });
  };
  /** Bấm ✕ rồi chọn chỗ sai: ghi dấu lỗi vào đúng vị trí trên ISO */
  const markWrong = (seed: PunchSeed, wrong: string[]) => {
    const sheet = sheets.find((s) => s.isoDrawing === seed.isoDrawing);
    if (!active || !sheet || !seed.spotId || !wrong.length) return;
    onMarks(writeMark(marks[sheet.isoDrawing], { packId: active.id, sheet, phase, by: settings.inspectorName }, seed.spotId, withVerdict(wrong, 'NG')));
  };
  const savePunch = (p: PunchItem, seed: PunchSeed, wrong: string[], freshPhoto?: { blob: Blob; note: string }) => {
    markWrong(seed, wrong);
    setPunches((all) => [p, ...all]);
    savePunchItem(p)
      .then(() => scheduleStateSync(p.packId))
      .catch(failSave);
    // Nếu chụp/tải ảnh mới trong form Punch thì lưu luôn vào đúng vị trí trên ISO kèm loại Punch
    if (freshPhoto && active && p.isoDrawing) {
      const targetSpotId =
        seed.spotId ||
        sheets.find((s) => s.isoDrawing === p.isoDrawing)?.spots.find((x) => (x.tag ?? x.title) === p.tagNo)?.id ||
        p.tagNo ||
        'PUNCH';
      addPhoto(p.isoDrawing, targetSpotId, freshPhoto.blob, freshPhoto.note || p.title, p.category, p.id).catch(failSave);
    }
    if (p.clauseId) putChecks({ ...checks, [p.clauseId]: { clauseId: p.clauseId, status: 'PUNCH', notes: checks[p.clauseId]?.notes ?? '', punchId: p.id, updatedAt: p.createdAt } });
    setToast(`Đã lưu ${p.id} (Cat ${p.category}).`);
    back();
  };
  const onSettings = (s: AppSettings) => {
    setSettings(s);
    saveSettings(s);
  };
  const askInstall = () => (installPrompt ? runInstall() : push({ t: 'install' }));
  const runInstall = async () => {
    await installPrompt?.prompt();
    setInstallPrompt(null);
  };
  const openFinding = (f: Finding) => (f.pair ? push({ t: 'cmp', iso: f.iso ?? '', pair: f.pair }) : f.iso ? openIso(f.iso, f.spotId) : f.page && push({ t: 'page', page: f.page }));
  const openPunch = (p: PunchItem) => {
    const s = sheets.find((x) => x.isoDrawing === p.isoDrawing);
    if (s) openIso(s.isoDrawing, s.spots.find((x) => (x.tag ?? x.title) === p.tagNo)?.id);
    else if (p.sourcePage) push({ t: 'page', page: p.sourcePage });
  };
  const addPhoto = async (iso: string, spotId: string, blob: Blob, text = '', punchCat?: 'A' | 'B' | 'C', punchId?: string) => {
    if (!active) return;
    const at = new Date().toISOString();
    const uid = `${active.id}|${at}|${++serial.current}`;
    const info: PhotoInfo = { id: uid, packId: active.id, iso, spotId, phase, text, punchCat, punchId, by: settings.inspectorName, at };
    await savePhoto({ ...info, blob });
    setPhotos((all) => [...all, info]);
    scheduleStateSync(active.id);
  };
  const addPhotos = (iso: string, spotId: string, shots: CapturedPhoto[]) => {
    (async () => {
      for (const s of shots) {
        await addPhoto(iso, spotId, s.blob, s.note, s.punchCat);
      }
      if (shots.length) setToast(`Đã lưu ${shots.length} ảnh vào đúng vị trí trên ISO.`);
    })().catch(failSave);
  };
  const updatePhoto = (id: string, patch: { text?: string; punchCat?: 'A' | 'B' | 'C' }) => {
    setPhotos((all) => all.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    updatePhotoMeta(id, patch)
      .then(() => active && scheduleStateSync(active.id))
      .catch(failSave);
  };
  const dropPhoto = (id: string) => {
    setPhotos((all) => all.filter((x) => x.id !== id));
    if (active) trackDeletedId('photos', active.id, id);
    deletePhoto(id)
      .then(() => active && scheduleStateSync(active.id))
      .catch(failSave);
  };
  /** ISO còn vị trí chưa kiểm, tính từ tờ đang mở trở đi rồi vòng lại đầu */
  const nextIso = (from?: string) => {
    const at = sheets.findIndex((s) => s.isoDrawing === from);
    const order = [...sheets.slice(at + 1), ...sheets.slice(0, at + 1)];
    return order.find((s) => {
      const x = sheetProgress(s, phase, ctx, marks[s.isoDrawing]);
      return x.done + x.ng < x.total;
    })?.isoDrawing;
  };
  const openStd = (doc: StdDoc, page: number) => push({ t: 'std', doc, page });
  const openPage = (page: number, query?: string, packId?: string) => push({ t: 'page', page, query, packId: packId === activeId ? undefined : packId });
  const openMap3d = (target: Map3DTarget) => push({ t: 'map3d', target });

  const openCount = mine.filter((p) => p.status === 'OPEN').length;
  const pidBad = useMemo(() => {
    const n = new Map<number, number>();
    if (cmp) for (const m of pidMaps) if (m.traced) n.set(m.page, 0);
    if (cmp) for (const x of [...[...cmp.bySheet.values()].flat(), ...cmp.extra.filter((q) => !q.iso)]) if (isBad(x) && x.page) n.set(x.page, (n.get(x.page) ?? 0) + 1);
    return n;
  }, [cmp, pidMaps]);
  const go = (t: Tab) => {
    setTab(t);
    window.scrollTo(0, 0);
  };

  return (
    <div className="min-h-dvh bg-[#F4F6FA] pb-[calc(68px+env(safe-area-inset-bottom))] text-slate-950 lg:pb-8">
      <header className={`sticky top-0 z-30 border-b-[3px] bg-[#0B1528] pt-[env(safe-area-inset-top)] text-white shadow-sm ${active ? PHASE_LINE[phase] : 'border-[#0B1528]'}`}>
        <div className="mx-auto flex h-14 w-full max-w-[1800px] items-center gap-2 px-2.5 sm:px-4 lg:h-15 lg:gap-3 lg:px-6 xl:px-8">
          <button
            type="button"
            onClick={goHome}
            data-testid="home-btn"
            aria-label="Về trang chủ"
            className="flex h-9 shrink-0 items-center gap-1 rounded-xl bg-amber-400 px-2.5 text-xs font-bold text-slate-950 shadow-xs transition hover:bg-amber-300 active:scale-95"
          >
            <Home className="h-4 w-4" aria-hidden />
            <span className="hidden min-[360px]:inline">Home</span>
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="hidden h-8 w-8 shrink-0 rounded-lg shadow-xs sm:block" />
          <div className="min-w-0 flex-1 lg:max-w-md xl:max-w-lg">
            <p className="truncate text-[14px] leading-tight font-bold sm:text-[15px] lg:text-[16px]">{active ? active.cover.testPackNo : 'Block B Piping QC'}</p>
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-slate-300 lg:text-xs">
              <span className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${online ? 'bg-emerald-400' : 'bg-amber-400'}`} aria-hidden />
              <span className="truncate">
                {!online ? 'Đang offline · vẫn kiểm được' : !active ? 'CPP Topside · Line Check & Reinstatement' : phase === 'P02' ? 'P02-A · Line Check' : 'P05-A · Reinstatement'}
              </span>
            </p>
          </div>

          {/* Thanh điều hướng ngang gọn đẹp trên Laptop / Desktop (>= 1024px) */}
          <nav className="hidden lg:flex lg:flex-1 lg:items-center lg:justify-center lg:gap-1.5" aria-label="Điều hướng máy tính" data-testid="desktop-nav">
            {TABS.map(({ id, label, icon: Icon }) => {
              const on = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => go(id)}
                  aria-current={on ? 'page' : undefined}
                  className={`relative flex h-9.5 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-bold transition ${
                    on
                      ? 'bg-white text-[#0B1528] shadow-xs'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  <span>{label}</span>
                  {id === 'REPORT' && openCount > 0 && (
                    <span className="ml-0.5 min-w-4.5 rounded-full bg-rose-600 px-1.5 text-center text-[10px] leading-4.5 font-bold text-white tabular-nums">
                      {openCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            {active && (
              <button
                type="button"
                onClick={() => openMap3d({ kind: 'pack', code: active.cover.testPackNo })}
                data-testid="header-map3d-btn"
                aria-label="Mở Map 3D gói test pack"
                className="flex h-9 shrink-0 items-center gap-1 rounded-xl border border-sky-400/30 bg-sky-600 px-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-sky-500 active:scale-95 lg:px-3"
              >
                <Box className="h-3.5 w-3.5" aria-hidden /> 3D
              </button>
            )}
            {active && <PhaseSwitch value={phase} onChange={setPhase} />}
          </div>
        </div>
      </header>

      {update && (
        <button type="button" onClick={() => update.postMessage('SKIP_WAITING')} className="block h-12 w-full bg-amber-300 px-3 text-sm font-bold text-slate-950">
          Có bản app mới. Bấm để cập nhật
        </button>
      )}

      <main className="mx-auto w-full max-w-[1800px] lg:px-3 xl:px-5">
        {!booted && <Wait />}
        {booted && tab === 'PACK' && (
          <PackTab
            packs={packs}
            active={active}
            sheets={sheets}
            ctx={ctx}
            marks={calm}
            checks={checks}
            punches={mine}
            sheetCount={sheets.length}
            pdfIds={pdfIds}
            prep={prep}
            busy={busy}
            message={message}
            findings={findings}
            pidBad={pidBad}
            settings={settings}
            onSettings={onSettings}
            onFiles={(f) => {
              importFiles(f).catch((e: unknown) => setMessage(errorText(e)));
            }}
            phase={phase}
            progress={progress}
            onContinue={() => {
              const iso = nextIso();
              if (iso) openIso(iso);
            }}
            onSelect={(id) => {
              const p = packs.find((x) => x.id === id);
              if (p && p.id !== active?.id) select(p).catch((e: unknown) => setMessage(errorText(e)));
            }}
            onDelete={(id) => requestDeletePack(id)}
            onClearAllStorage={(reason) => requestClearAllStorage(reason)}
            onFreePdf={async (id) => {
              if (!window.confirm('Xoá file PDF gốc để nhẹ máy? Ảnh bản vẽ và kết quả kiểm vẫn giữ. Các trang chưa dựng ảnh sẽ không mở được nữa.')) return;
              closeSession();
              await deletePdf(id);
              setPdfIds(await listPdfIds());
              setStorageVersion((v) => v + 1);
              setToast('Đã giải phóng file PDF gốc, giữ nguyên ảnh bản vẽ và kết quả kiểm.');
            }}
            onArchivePack={async (id) => {
              const p = packs.find((x) => x.id === id);
              if (!window.confirm(`Lưu gọn gói ${p?.cover.testPackNo ?? ''}?\n\nXoá PDF gốc và ảnh bản vẽ để giải phóng ~99% dung lượng. Toàn bộ kết quả kiểm P02-A/P05-A, Punch List, Dashboard và báo cáo Excel vẫn giữ nguyên.`)) return;
              closeSession();
              await archivePackMedia(id);
              setPdfIds(await listPdfIds());
              setStorageVersion((v) => v + 1);
              if (active?.id === id) setPrep({ packId: id, done: 0, total: pagesToPrepare(active).length });
              setToast(`Đã lưu gọn ${p?.cover.testPackNo ?? ''}. Kết quả kiểm & Punch vẫn nguyên vẹn.`);
            }}
            onShare={share}
            onInstall={askInstall}
            installed={installed}
            storageVersion={storageVersion}
            quotaWarning={quotaWarning}
            lastBackupAt={active ? backups[active.id] : undefined}
            lastDriveSyncAt={active ? driveSyncs[active.id] : undefined}
            driveAuthenticated={driveSession.authenticated}
            driveReady={driveSession.driveReady}
            drivePacks={driveManifest?.packs}
            driveBusyText={driveBusyText}
            linkedFolders={linkedFolders}
            linkedPdfs={linkedPdfs}
            linkedScanText={linkedScanText}
            linkedScanError={linkedScanError}
            online={online}
            onDriveReconnect={() => {
              onDriveLogin(false).catch(() => undefined);
            }}
            onDownloadDrivePack={(entry) => {
              downloadFromDrive(entry).catch(failSave);
            }}
            onUploadActiveToDrive={() => {
              if (active) uploadPackNow(active, false, true).catch(() => undefined);
            }}
            onRefreshDrive={() => {
              refreshDrive(true, true).catch(() => undefined);
            }}
            onScanLinkedFolders={() => {
              scanLinkedFoldersNow(undefined, true).catch(() => undefined);
            }}
            onAddLinkedFolder={onAddLinkedFolder}
            onRemoveLinkedFolder={onRemoveLinkedFolder}
            onImportLinkedPdf={(pdf) => {
              onImportLinkedPdf(pdf).catch(() => undefined);
            }}
            onFinding={openFinding}
            onPage={openPage}
            onPhase={setPhase}
            onIsoTab={() => go('ISO')}
            onCheckTab={() => go('CHECK')}
            onReportTab={() => go('REPORT')}
            onMap3d={openMap3d}
            onPack={(p) => {
              setActive(p);
              setPacks((all) => all.map((x) => (x.id === p.id ? p : x)));
            }}
          />
        )}
        {booted && !active && (tab === 'ISO' || tab === 'CHECK') && (
          <div className="px-4 py-12 text-center">
            <p className="text-base text-slate-800">Chưa có gói test pack nào trên máy này.</p>
            <button type="button" onClick={() => go('PACK')} className="mt-4 h-12 rounded-lg bg-sky-900 px-5 font-bold text-white">
              Nạp gói
            </button>
          </div>
        )}
        {active && tab === 'ISO' && <IsoTab sheets={sheets} phase={phase} ctx={ctx} marks={calm} findings={findings} onOpen={openIso} onMap3d={openMap3d} packNo={active.cover.testPackNo} />}
        {active && tab === 'CHECK' && (
          <CheckTab
            phase={phase}
            sheets={sheets}
            ctx={ctx}
            marks={calm}
            checks={checks}
            onCheck={onCheck}
            onIso={openIso}
            onPunch={(c) => push({ t: 'punch', seed: { clauseId: c.id, title: `Mục ${c.clauseNo}: `, specRef: c.specReferences[0] } })}
          />
        )}
        {booted && tab === 'LOOKUP' && (
          <LookupTab
            pack={active}
            a12Records={a12.filter((r) => r.packId === active?.id)}
            onSaveA12Record={(r) => {
              setA12((all) => [r, ...all]);
              saveA12Record(r)
                .then(() => scheduleStateSync(r.packId))
                .catch(failSave);
            }}
            std={std}
            onStd={openStd}
            coded={coded}
            far={far}
            onPage={openPage}
          />
        )}
        {booted && tab === 'REPORT' && (
          <ReportTab
            data={report}
            settings={settings}
            installed={installed}
            onSettings={onSettings}
            onAddPunch={() => push({ t: 'punch', seed: {} })}
            onTogglePunch={(p) => {
              const at = new Date().toISOString();
              const next: PunchItem = { ...p, status: p.status === 'OPEN' ? 'CLOSED' : 'OPEN', closedAt: p.status === 'OPEN' ? at : undefined, updatedAt: at };
              setPunches((all) => all.map((x) => (x.id === p.id ? next : x)));
              savePunchItem(next)
                .then(() => scheduleStateSync(next.packId))
                .catch(failSave);
              if (next.status === 'CLOSED') setToast('Đã đóng punch. Nhớ mở lại vị trí trên ISO và đổi dấu X thành ✓ sau khi kiểm lại.');
            }}
            onDeletePunch={(p) => {
              if (!window.confirm(`Xoá ${p.id}? Không khôi phục được.`)) return;
              setPunches((all) => all.filter((x) => x.id !== p.id));
              trackDeletedId('punches', p.packId, p.id);
              deletePunchItem(p.id)
                .then(() => scheduleStateSync(p.packId))
                .catch(failSave);
              if (p.clauseId && checks[p.clauseId]?.punchId === p.id) onCheck(p.clauseId, 'PENDING');
            }}
            onOpenPunch={openPunch}
            onShare={share}
            onShareLink={shareLink}
            onInstall={askInstall}
            onMap3d={() => openMap3d({ kind: 'pack', code: active?.cover.testPackNo ?? '' })}
            online={online}
            driveSession={driveSession}
            drivePrefs={drivePrefs}
            driveManifest={driveManifest}
            driveBusyText={driveBusyText}
            driveError={driveError}
            driveLastSyncedAt={driveLastSyncedAt}
            driveAuthBusy={driveAuthBusy}
            unsyncedLocalCount={
              driveSession.authenticated && driveManifest
                ? packs.filter((k) => {
                    const e = driveManifest.packs[k.id];
                    return !e || e.deleted || !e.packFileId;
                  }).length
                : 0
            }
            onDriveLogin={(selectAccount) => {
              onDriveLogin(selectAccount).catch(() => undefined);
            }}
            onDrivePrefs={(next) => {
              setDrivePrefs(next);
              saveDrivePrefs(next);
            }}
            onDriveSyncNow={() => {
              refreshDrive(true, true).catch(() => undefined);
            }}
            onDriveUploadActive={() => {
              if (active) uploadPackNow(active, false, true).catch(() => undefined);
            }}
            onDriveUploadAllLocal={() => {
              uploadAllUnsyncedLocal().catch(() => undefined);
            }}
            onDriveLogout={() => {
              onDriveLogout().catch(() => undefined);
            }}
          />
        )}
        {booted && (
          <footer className="px-3 py-5 text-center text-xs text-slate-500" data-testid="copyright">
            {COPYRIGHT} · Block B Piping QC {APP_VERSION}
          </footer>
        )}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_10px_rgba(15,23,42,0.05)] backdrop-blur lg:hidden" aria-label="Chức năng">
        <div className="mx-auto grid max-w-3xl grid-cols-5">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => go(id)}
              aria-current={tab === id ? 'page' : undefined}
              className={`relative flex h-15 flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition ${
                tab === id ? 'text-[#0F1E3A]' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {tab === id && <span className="absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-[#0F1E3A]" />}
              <Icon className="h-5 w-5" aria-hidden />
              {label}
              {id === 'REPORT' && openCount > 0 && (
                <span className="absolute top-1.5 left-1/2 ml-2 min-w-4.5 rounded-full bg-rose-600 px-1 text-center text-[10px] leading-4.5 font-bold text-white tabular-nums">
                  {openCount}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      {layers.map((l, i) => {
        const key = `${i}-${l.t}`;
        if (l.t === 'install') return <PwaInstallModal key={key} canInstall={Boolean(installPrompt)} onInstall={runInstall} onClose={back} />;
        if (l.t === 'map3d')
          return (
            <Map3DDrawer
              key={key}
              open
              onClose={back}
              baseUrl={settings.map3dBaseUrl}
              target={l.target}
              pack={active}
              sheets={sheets}
              onOpenIso={(iso, spot) => swap({ t: 'iso', iso, spot, n: ++serial.current })}
              onOpenPage={(page, query) => push({ t: 'page', page, query })}
            />
          );
        if (l.t === 'std') return <StdViewer key={key} std={std} doc={l.doc} page={l.page} loaded={packs.length > 0} onPage={(page) => swap({ ...l, page })} onClose={back} />;
        if (l.t === 'page') {
          const other = l.packId ? packs.find((x) => x.id === l.packId) : undefined;
          const pack = other ?? active;
          return pack ? (
            <PageViewer
              key={key}
              pack={pack}
              sheets={other ? NO_SHEETS : sheets}
              ctx={other ? buildContext(other, std) : ctx}
              page={l.page}
              query={l.query}
              onPage={(page, query) => swap({ t: 'page', page, query, packId: l.packId })}
              onStd={openStd}
              onIso={(iso, spot) => swap({ t: 'iso', iso, spot, n: ++serial.current })}
              onFar={(page, packId) => push({ t: 'page', page, packId })}
              guest={Boolean(other)}
              cmp={other ? null : cmp}
              punches={mine}
              onCompare={(iso, pair) => push({ t: 'cmp', iso, pair })}
              onPunch={(x) => push({ t: 'punch', seed: seedForPair(x, sheets.find((s) => s.isoDrawing === x.iso), phase) })}
              onClose={back}
            />
          ) : null;
        }
        if (!active) return null;
        if (l.t === 'punch')
          return (
            <PunchModal
              key={key}
              pack={active}
              inspector={settings.inspectorName}
              companyName={settings.companyName}
              phase={phase}
              seed={l.seed}
              onSave={(p, wrong, freshPhoto) => savePunch(p, l.seed, wrong, freshPhoto)}
              onMark={(wrong) => {
                markWrong(l.seed, wrong);
                back();
              }}
              onClose={back}
            />
          );
        if (l.t === 'cmp')
          return (
            <PidCompareView
              key={key}
              pack={active}
              sheet={sheets.find((s) => s.isoDrawing === l.iso)}
              pairs={l.iso ? (cmp?.bySheet.get(l.iso) ?? []) : (cmp?.extra ?? [])}
              start={l.pair}
              punches={mine}
              onSheet={patchSheet}
              onPunch={(x, s) => push({ t: 'punch', seed: seedForPair(x, s, phase) })}
              onIso={openIso}
              onPage={(page) => push({ t: 'page', page })}
              onClose={back}
            />
          );
        if (l.t === 'bolt50010') {
          const sh = sheets.find((s) => s.isoDrawing === l.iso);
          const sp = sh?.spots.find((x) => x.id === l.spotId);
          return sh && sp ? (
            <BoltProcedureModal
              key={key}
              sheet={sh}
              spot={sp}
              ctx={ctx}
              onOpenP05Page={(page, query) => push({ t: 'page', page, query })}
              onClose={back}
            />
          ) : null;
        }
        const sheet = sheets.find((s) => s.isoDrawing === l.iso);
        return sheet ? (
          <IsoViewer
            key={`${key}-${l.n}`}
            pack={active}
            sheets={sheets}
            sheet={sheet}
            startSpot={l.spot}
            phase={phase}
            ctx={ctx}
            marks={marks[sheet.isoDrawing]}
            allMarks={marks}
            findings={findings}
            pairs={cmp?.bySheet.get(sheet.isoDrawing) ?? NO_PAIRS}
            inspector={settings.inspectorName}
            companyName={settings.companyName}
            hasPdf={hasPdf}
            onPhase={setPhase}
            onMarks={onMarks}
            onSheet={patchSheet}
            photos={photos}
            punches={mine}
            onNextIso={() => {
              const iso = nextIso(sheet.isoDrawing);
              if (iso) swap({ t: 'iso', iso, n: ++serial.current });
              else setToast(`Đã kiểm hết mọi ISO của gói ở ${phase === 'P02' ? 'P02-A' : 'P05-A'}.`);
            }}
            onAddPhotos={addPhotos}
            onUpdatePhoto={updatePhoto}
            onDeletePhoto={dropPhoto}
            onBoltProcedure={(iso, spotId) => push({ t: 'bolt50010', iso, spotId })}
            onStd={openStd}
            onGo={(iso, spot) => swap({ t: 'iso', iso, spot, n: ++serial.current })}
            onPunch={(seed) => push({ t: 'punch', seed })}
            onCompare={(pair) => push({ t: 'cmp', iso: sheet.isoDrawing, pair })}
            onOpenPage={openPage}
            onMap3d={openMap3d}
            onHome={goHome}
            onBack={back}
          />
        ) : null;
      })}

      {deleteTarget && (
        <SafeDeleteModal
          target={deleteTarget}
          backups={backups}
          driveSyncs={driveSyncs}
          driveAuthenticated={driveSession.authenticated}
          drivePacks={driveManifest?.packs ?? {}}
          onCancel={() => setDeleteTarget(null)}
          onBackupAndDelete={backupThenDeletePacks}
          onConfirmDelete={executeDeletePacks}
        />
      )}

      {toast && (
        <div className="fixed inset-x-2 top-[calc(8px+env(safe-area-inset-top))] z-[90] mx-auto flex max-w-lg items-center rounded-lg bg-slate-950 text-sm font-bold text-white shadow-xl" role="status">
          <p className="min-w-0 flex-1 py-3 pl-4 break-words">{toast}</p>
          <button type="button" onClick={() => setToast('')} aria-label="Đóng thông báo" className="flex h-12 w-12 shrink-0 items-center justify-center">
            <X className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}
