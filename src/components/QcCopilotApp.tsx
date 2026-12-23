'use client';

import dynamic from 'next/dynamic';
import { BookOpen, ClipboardCheck, FolderOpen, Route, TriangleAlert, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PackTab, { PrepState } from '@/components/PackTab';
import type { ScanTarget } from '@/components/ScanPanel';
import type { PunchSeed } from '@/components/iso/IsoViewer';
import { PhaseSwitch } from '@/components/ui';
import { Finding, buildContext, crossCheck } from '@/lib/cross-check';
import {
  DEFAULT_SETTINGS,
  IsoMarks,
  NO_STD,
  SpotPhoto,
  StdLibrary,
  deletePdf,
  deletePhoto,
  deletePunchItem,
  deleteStd,
  deleteTestPack,
  getAllA12Records,
  getAllPunchItems,
  getAllTestPacks,
  getCheckStates,
  getMarks,
  getPdf,
  getPhotos,
  getSheets,
  getStd,
  listImagePages,
  listPdfIds,
  loadSettings,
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
} from '@/lib/db';
import { EMPTY_CONTEXT, Phase, isoKey } from '@/lib/iso-checks';
import type { IsoSheet } from '@/lib/iso-parser';
import type { StdDoc } from '@/lib/lookup';
import { PARSER_VERSION } from '@/lib/page-text';
import { closeSession } from '@/lib/pdf-session';
import { pagesToPrepare, preparePack, settled } from '@/lib/prepare';
import { A12CoatingRecord, AppSettings, CheckItemState, CheckStatus, Map3DTarget, PidExplorerTarget, PunchItem, TestPackData } from '@/types/qc';

const Wait = () => <p className="px-4 py-10 text-center text-sm text-slate-700">Đang mở…</p>;
const IsoTab = dynamic(() => import('@/components/iso/IsoTab'), { loading: Wait });
const CheckTab = dynamic(() => import('@/components/CheckTab'), { loading: Wait });
const LookupTab = dynamic(() => import('@/components/BoltsSupportsTab'), { loading: Wait });
const ReportTab = dynamic(() => import('@/components/ReportTab'), { loading: Wait });
const IsoViewer = dynamic(() => import('@/components/iso/IsoViewer'));
const PageViewer = dynamic(() => import('@/components/PageViewer'));
const StdViewer = dynamic(() => import('@/components/StdViewer'));
const ScanPanel = dynamic(() => import('@/components/ScanPanel'));
const PunchModal = dynamic(() => import('@/components/PunchModal'));
const PwaInstallModal = dynamic(() => import('@/components/PwaInstallModal'));
const Map3DDrawer = dynamic(() => import('@/components/Map3DDrawer'));
const PidExplorerDrawer = dynamic(() => import('@/components/PidExplorerDrawer'));
const OpsFindingsDrawer = dynamic(() => import('@/components/OpsFindingsDrawer'));

type Tab = 'PACK' | 'ISO' | 'CHECK' | 'LOOKUP' | 'REPORT';

/** Mỗi lớp phủ là một bước trong lịch sử, nên nút Back của Android đóng đúng lớp trên cùng */
type Layer =
  | { t: 'iso'; iso: string; spot?: string; n: number }
  | { t: 'page'; page: number; query?: string }
  | { t: 'std'; doc: StdDoc; page: number }
  | { t: 'scan'; target?: ScanTarget }
  | { t: 'punch'; seed: PunchSeed }
  | { t: 'map3d'; target: Map3DTarget }
  | { t: 'pid'; target: PidExplorerTarget }
  | { t: 'ops'; code: string }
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
  { id: 'REPORT', label: 'Punch', icon: TriangleAlert },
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
  const [photos, setPhotos] = useState<SpotPhoto[]>([]);
  const [expired, setExpired] = useState(false);

  const [busy, setBusy] = useState<{ pct: number; text: string } | null>(null);
  const [message, setMessage] = useState('');
  const [prep, setPrep] = useState<PrepState | null>(null);
  const [layers, setLayers] = useState<Layer[]>([]);
  const serial = useRef(0);
  const reparsed = useRef(new Set<string>());

  const ctx = useMemo(() => (active ? buildContext(active, std) : EMPTY_CONTEXT), [active, std]);
  const findings = useMemo(() => (active && sheets.length ? crossCheck(active, sheets, ctx) : []), [active, sheets, ctx]);
  const mine = useMemo(() => punches.filter((p) => p.packId === active?.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [punches, active]);
  const report = useMemo(
    () => (active ? { pack: active, sheets, ctx, marks, checks, punches: mine, findings, settings, photos } : null),
    [active, sheets, ctx, marks, checks, mine, findings, settings, photos]
  );

  /* ---------- Lớp phủ ---------- */
  const push = (l: Layer) => {
    history.pushState({ qc: layers.length + 1 }, '');
    setLayers((s) => [...s, l]);
  };
  const swap = (l: Layer) => setLayers((s) => [...s.slice(0, -1), l]);
  const back = useCallback(() => history.back(), []);
  const openIso = (iso: string, spot?: string) => push({ t: 'iso', iso, spot, n: ++serial.current });

  /* ---------- Gói ---------- */
  const activate = useCallback(async (pack: TestPackData) => {
    const [s, m, c, ph] = await Promise.all([getSheets(pack.id), getMarks(pack.id), getCheckStates(pack.id), getPhotos(pack.id)]);
    setPrep(null);
    setSheets(s);
    setMarks(m);
    setChecks(c);
    setPhotos(ph.sort((a, b) => a.at.localeCompare(b.at)));
    setActive(pack);
    writeUi({ packId: pack.id });
    return s.length;
  }, []);

  const importPdfs = useCallback(
    async (files: File[]) => {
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
            const next = old?.aiAnalysis ? { ...pack, aiAnalysis: old.aiAnalysis } : pack;
            closeSession();
            setBusy({ pct: Math.round(((i + 0.96) / files.length) * 100), text: 'Đang lưu vào máy' });
            await savePdf(pack.id, file);
            await saveTestPack(next);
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
      else setMessage(`Gói này do bản app cũ lưu, ${n ? 'chưa có đủ dữ liệu để đối chiếu line list và tra chữ' : 'chưa có dữ liệu để bấm trên ISO'}. Hãy nạp lại file PDF, các mục đã tick vẫn giữ.`);
    },
    [activate, importPdfs]
  );

  const importPackage = async (file: File) => {
    setBusy({ pct: 30, text: file.name });
    setMessage('');
    try {
      const io = await import('@/lib/pack-file');
      await settled();
      const pack = file.name.toLowerCase().endsWith('.json') ? await io.importLegacyBackup(await file.text()) : await io.importPackFile(file);
      if (!pack) throw new Error('File không có dữ liệu gói test pack');
      setPacks(await getAllTestPacks());
      setPunches(await getAllPunchItems());
      setStd(await getStd());
      await select(pack);
      setToast(`Đã nạp gói ${pack.cover.testPackNo}.`);
    } catch (e) {
      setMessage(`Không nạp được ${file.name}: ${errorText(e)}`);
    } finally {
      setBusy(null);
    }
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
      setToast(`Đã lưu ${name} (${(blob.size / 1e6).toFixed(1)} MB). Gửi file này cho đồng nghiệp để nạp vào app.`);
    } catch (e) {
      setToast(`Không đóng gói được: ${errorText(e)}`);
    }
  };

  const removePack = async (id: string) => {
    const p = packs.find((x) => x.id === id);
    if (!p || !window.confirm(`Xoá gói ${p.cover.testPackNo} khỏi máy này?\n\nBản vẽ, kết quả kiểm và punch của gói sẽ mất, không khôi phục được. Nên “Chia sẻ cho đội” để giữ một bản trước.`)) return;
    if (active?.id === id) {
      setActive(null);
      setSheets([]);
      closeSession();
      await settled();
    }
    await deleteTestPack(id);
    const left = await getAllTestPacks();
    setPacks(left);
    setPunches(await getAllPunchItems());
    setPdfIds(await listPdfIds());
    if (active?.id === id && left[0]) await activate(left[0]);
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
      if (ui.phase) setPhaseState(ui.phase);
      setOnline(navigator.onLine);
      setInstalled(window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as { standalone?: boolean }).standalone));
      if (location.search) history.replaceState({ qc: 0 }, '', '/');
      const [p, pl, r, ids, lib] = await Promise.all([getAllTestPacks(), getAllPunchItems(), getAllA12Records(), listPdfIds(), getStd()]);
      setStd(lib);
      setPacks(p);
      setPunches(pl);
      setA12(r);
      setPdfIds(ids);
      const start = p.find((x) => x.id === ui.packId) ?? p[0];
      if (start) await select(start);
    })()
      .catch((e: unknown) => setMessage(`Không đọc được dữ liệu trên máy: ${errorText(e)}`))
      .finally(() => setBooted(true));
  }, [select]);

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
  const hasPdf = Boolean(active && pdfIds.includes(active.id));
  const importing = busy !== null;
  useEffect(() => {
    if (!active || importing) return;
    const ac = new AbortController();
    const id = active.id;
    (async () => {
      if (hasPdf) {
        await preparePack(active, ac.signal, (done, total, sheet) => {
          if (ac.signal.aborted) return;
          setPrep({ packId: id, done, total });
          if (sheet) patchSheet(sheet);
        });
        return;
      }
      const all = pagesToPrepare(active);
      const have = new Set(await listImagePages(id));
      if (!ac.signal.aborted) setPrep({ packId: id, done: all.filter((x) => have.has(x.page)).length, total: all.length });
    })().catch((e: unknown) => {
      if (!ac.signal.aborted) setPrep((p) => ({ packId: id, done: p?.done ?? 0, total: p?.total ?? 0, error: `Dừng dựng bản vẽ: ${errorText(e)}. Mở lại app để chạy tiếp.` }));
    });
    return () => ac.abort();
  }, [active, hasPdf, importing, patchSheet]);

  // Gói dựng xong thì dựng tiếp các trang tài liệu chuẩn mà gói dùng tới, rồi tải sẵn bộ đọc chữ
  const packReady = Boolean(active && !importing && prep && prep.packId === active.id && prep.done >= prep.total);
  useEffect(() => {
    if (!packReady || !active) return;
    const ac = new AbortController();
    (async () => {
      const { prepareStd, stdPagesFor } = await import('@/lib/std-docs');
      const frames = active.supports.map((s) => s.supportCode.match(/SP-\d+/)?.[0] ?? '').filter(Boolean);
      await prepareStd(stdPagesFor(await getSheets(active.id), frames, std), ac.signal);
      if (ac.signal.aborted) return;
      const { preloadOcr } = await import('@/lib/ocr');
      await preloadOcr();
    })().catch(() => undefined);
    return () => ac.abort();
  }, [packReady, active, std]);

  // Hết phiên đăng nhập Vercel thì app vẫn chạy từ máy nhưng không nhận bản mới: báo cho người dùng biết
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !online) return;
    fetch('/sw.js', { method: 'HEAD', redirect: 'manual', cache: 'no-store' })
      .then((r) => setExpired(r.type === 'opaqueredirect' || r.status === 401 || r.status === 403))
      .catch(() => undefined);
  }, [online]);

  // Giữ màn hình sáng khi đang đọc PDF hoặc dựng bản vẽ
  const working = importing || Boolean(hasPdf && prep && !prep.error && prep.done < prep.total);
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
  const failSave = (e: unknown) => setToast(`CHƯA LƯU ĐƯỢC: ${errorText(e)}. Hãy giải phóng bộ nhớ máy rồi bấm lại.`);
  const onMarks = (m: IsoMarks) => {
    setMarks((all) => ({ ...all, [m.iso]: m }));
    saveMarks(m).catch(failSave);
  };
  const putChecks = (next: Record<string, CheckItemState>) => {
    if (!active) return;
    setChecks(next);
    saveCheckStates(active.id, next).catch(failSave);
  };
  const onCheck = (clauseId: string, status: CheckStatus, notes?: string) => {
    const old = checks[clauseId];
    putChecks({ ...checks, [clauseId]: { clauseId, status, notes: notes ?? old?.notes ?? '', punchId: status === 'PUNCH' ? old?.punchId : undefined, updatedAt: new Date().toISOString() } });
  };
  const savePunch = (p: PunchItem) => {
    setPunches((all) => [p, ...all]);
    savePunchItem(p).catch(failSave);
    if (p.clauseId) putChecks({ ...checks, [p.clauseId]: { clauseId: p.clauseId, status: 'PUNCH', notes: checks[p.clauseId]?.notes ?? '', punchId: p.id, updatedAt: p.createdAt } });
    setToast(`Đã lưu ${p.id}.`);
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
  const openFinding = (f: Finding) => (f.iso ? openIso(f.iso, f.spotId) : f.page && push({ t: 'page', page: f.page }));
  const openPunch = (p: PunchItem) => {
    const s = sheets.find((x) => x.isoDrawing === p.isoDrawing);
    if (s) openIso(s.isoDrawing, s.spots.find((x) => (x.tag ?? x.title) === p.tagNo)?.id);
    else if (p.sourcePage) push({ t: 'page', page: p.sourcePage });
  };
  const addPhoto = async (iso: string, spotId: string, blob: Blob, text = '') => {
    if (!active) return;
    const at = new Date().toISOString();
    const photo: SpotPhoto = { id: `${active.id}|${at}`, packId: active.id, iso, spotId, phase, blob, text, by: settings.inspectorName, at };
    await savePhoto(photo);
    setPhotos((all) => [...all, photo]);
  };
  const dropPhoto = (id: string) => {
    setPhotos((all) => all.filter((x) => x.id !== id));
    deletePhoto(id).catch(failSave);
  };
  const openStd = (doc: StdDoc, page: number) => push({ t: 'std', doc, page });
  const openMap3d = (target: Map3DTarget) => push({ t: 'map3d', target });

  const openCount = mine.filter((p) => p.status === 'OPEN').length;
  const go = (t: Tab) => {
    setTab(t);
    window.scrollTo(0, 0);
  };

  return (
    <div className="min-h-dvh bg-slate-100 pb-[calc(72px+env(safe-area-inset-bottom))] text-slate-950">
      <header className="sticky top-0 z-30 bg-slate-900 pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-base leading-tight font-bold">{active ? active.cover.testPackNo : 'Block B Piping QC'}</p>
            <p className="truncate text-xs text-slate-300">{online ? 'Line check và reinstatement' : 'Đang offline, vẫn kiểm được'}</p>
          </div>
          {active && <PhaseSwitch value={phase} onChange={setPhase} />}
        </div>
      </header>

      {update && (
        <button type="button" onClick={() => update.postMessage('SKIP_WAITING')} className="block h-12 w-full bg-amber-300 px-3 text-sm font-bold text-slate-950">
          Có bản app mới. Bấm để cập nhật
        </button>
      )}

      {expired && !update && (
        // Phải tải lại qua mạng để tới trang đăng nhập Vercel, không dùng điều hướng trong app
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        <button type="button" onClick={() => location.assign('/?login')} className="flex min-h-11 w-full items-center justify-center bg-amber-100 px-3 py-1.5 text-center text-sm font-bold text-amber-950">
          Phiên đăng nhập đã hết. App vẫn dùng được, bấm để đăng nhập lại và nhận bản mới.
        </button>
      )}

      <main className="mx-auto max-w-3xl">
        {!booted && <Wait />}
        {booted && tab === 'PACK' && (
          <PackTab
            packs={packs}
            active={active}
            sheetCount={sheets.length}
            pdfIds={pdfIds}
            prep={prep}
            busy={busy}
            message={message}
            findings={findings}
            std={std}
            onStd={openStd}
            onDeleteStd={async (id) => {
              if (!window.confirm('Xoá tài liệu chuẩn này khỏi máy? Muốn đối chiếu lại phải nạp lại file PDF.')) return;
              closeSession();
              await deleteStd(id);
              setStd(await getStd());
              setPdfIds(await listPdfIds());
            }}
            settings={settings}
            onSettings={onSettings}
            onPdf={importPdfs}
            onPackFile={importPackage}
            onSelect={(id) => {
              const p = packs.find((x) => x.id === id);
              if (p && p.id !== active?.id) select(p).catch((e: unknown) => setMessage(errorText(e)));
            }}
            onDelete={(id) => removePack(id).catch(failSave)}
            onFreePdf={async (id) => {
              if (!window.confirm('Xoá file PDF gốc để nhẹ máy? Ảnh bản vẽ và kết quả kiểm vẫn giữ. Các trang chưa dựng ảnh sẽ không mở được nữa.')) return;
              closeSession();
              await deletePdf(id);
              setPdfIds(await listPdfIds());
            }}
            onShare={share}
            onFinding={openFinding}
            onPage={(page, query) => push({ t: 'page', page, query })}
            onIsoTab={() => go('ISO')}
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
        {active && tab === 'ISO' && <IsoTab sheets={sheets} phase={phase} ctx={ctx} marks={marks} findings={findings} onOpen={(iso) => openIso(iso)} onScan={() => push({ t: 'scan' })} />}
        {active && tab === 'CHECK' && (
          <CheckTab
            phase={phase}
            sheets={sheets}
            ctx={ctx}
            marks={marks}
            checks={checks}
            onCheck={onCheck}
            onIso={openIso}
            onPunch={(c) => push({ t: 'punch', seed: { clauseId: c.id, title: `Mục ${c.clauseNo}: `, specRef: c.specReferences[0] } })}
          />
        )}
        {booted && tab === 'LOOKUP' && (
          <div className="p-3">
            <LookupTab
              pack={active}
              a12Records={a12.filter((r) => r.packId === active?.id)}
              onSaveA12Record={(r) => {
                setA12((all) => [r, ...all]);
                saveA12Record(r).catch(failSave);
              }}
              onOpenOpsFindings={(code) => push({ t: 'ops', code })}
              std={std}
              onStd={openStd}
            />
          </div>
        )}
        {booted && tab === 'REPORT' && (
          <ReportTab
            data={report}
            settings={settings}
            installed={installed}
            onSettings={onSettings}
            onAddPunch={() => push({ t: 'punch', seed: {} })}
            onTogglePunch={(p) => {
              const next: PunchItem = { ...p, status: p.status === 'OPEN' ? 'CLOSED' : 'OPEN', closedAt: p.status === 'OPEN' ? new Date().toISOString() : undefined };
              setPunches((all) => all.map((x) => (x.id === p.id ? next : x)));
              savePunchItem(next).catch(failSave);
              if (next.status === 'CLOSED') setToast('Đã đóng punch. Nhớ mở lại vị trí trên ISO và đổi dấu X thành ✓ sau khi kiểm lại.');
            }}
            onDeletePunch={(p) => {
              if (!window.confirm(`Xoá ${p.id}? Không khôi phục được.`)) return;
              setPunches((all) => all.filter((x) => x.id !== p.id));
              deletePunchItem(p.id).catch(failSave);
              if (p.clauseId && checks[p.clauseId]?.punchId === p.id) onCheck(p.clauseId, 'PENDING');
            }}
            onOpenPunch={openPunch}
            onShare={share}
            onInstall={askInstall}
            onOps={() => push({ t: 'ops', code: active?.cover.testPackNo ?? '' })}
            onPidFlow={() => push({ t: 'pid', target: { tp: active?.cover.testPackNo, mode: 'both' } })}
            onMap3d={() => openMap3d({ kind: 'pack', code: active?.cover.testPackNo ?? '' })}
          />
        )}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-300 bg-white pb-[env(safe-area-inset-bottom)]" aria-label="Chức năng">
        <div className="mx-auto grid max-w-3xl grid-cols-5">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => go(id)} aria-current={tab === id ? 'page' : undefined} className={`relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-bold ${tab === id ? 'text-sky-900' : 'text-slate-600'}`}>
              {tab === id && <span className="absolute inset-x-3 top-0 h-1 rounded-b bg-sky-900" />}
              <Icon className="h-6 w-6" aria-hidden />
              {label}
              {id === 'REPORT' && openCount > 0 && <span className="absolute top-1.5 left-1/2 ml-2 min-w-5 rounded-full bg-red-700 px-1 text-center text-xs leading-5 text-white tabular-nums">{openCount}</span>}
            </button>
          ))}
        </div>
      </nav>

      {layers.map((l, i) => {
        const key = `${i}-${l.t}`;
        if (l.t === 'install') return <PwaInstallModal key={key} canInstall={Boolean(installPrompt)} onInstall={runInstall} onClose={back} />;
        if (l.t === 'map3d') return <Map3DDrawer key={key} open onClose={back} baseUrl={settings.map3dBaseUrl} target={l.target} pack={active} />;
        if (l.t === 'pid') return <PidExplorerDrawer key={key} open onClose={back} baseUrl={settings.pidExplorerUrl} target={l.target} packNo={active?.cover.testPackNo ?? ''} />;
        if (l.t === 'ops') return <OpsFindingsDrawer key={key} open onClose={back} baseUrl={settings.opsFindingsUrl} targetCode={l.code} />;
        if (l.t === 'std') return <StdViewer key={key} std={std} doc={l.doc} page={l.page} onPage={(page) => swap({ ...l, page })} onClose={back} />;
        if (!active) return null;
        if (l.t === 'punch') return <PunchModal key={key} pack={active} inspector={settings.inspectorName} seed={l.seed} onSave={savePunch} onClose={back} />;
        if (l.t === 'scan')
          return (
            <ScanPanel
              key={key}
              pack={active}
              sheets={sheets}
              target={l.target}
              onOpen={(iso, spot) => swap({ t: 'iso', iso, spot, n: ++serial.current })}
              onKeep={(iso, spot, photo, text) => {
                addPhoto(iso, spot, photo, text).catch(failSave);
              }}
              onClose={back}
            />
          );
        if (l.t === 'page')
          return (
            <PageViewer
              key={key}
              pack={active}
              sheets={sheets}
              ctx={ctx}
              page={l.page}
              query={l.query}
              onPage={(page, query) => swap({ t: 'page', page, query })}
              onStd={openStd}
              onIso={(iso, spot) => swap({ t: 'iso', iso, spot, n: ++serial.current })}
              onPidFlow={(target) => push({ t: 'pid', target })}
              onClose={back}
            />
          );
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
            findings={findings}
            inspector={settings.inspectorName}
            hasPdf={hasPdf}
            onPhase={setPhase}
            onMarks={onMarks}
            onSheet={patchSheet}
            photos={photos}
            onPhoto={(iso, spot, f) => {
              import('@/lib/photo')
                .then(({ shrink }) => shrink(f))
                .then((b) => addPhoto(iso, spot, b))
                .catch(failSave);
            }}
            onDeletePhoto={dropPhoto}
            onScan={(target) => push({ t: 'scan', target })}
            onStd={openStd}
            onGo={(iso, spot) => swap({ t: 'iso', iso, spot, n: ++serial.current })}
            onPunch={(seed) => push({ t: 'punch', seed })}
            onOpenPage={(page, query) => push({ t: 'page', page, query })}
            onMap3d={openMap3d}
            onBack={back}
          />
        ) : null;
      })}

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
