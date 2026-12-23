'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  FileCode2,
  FileDown,
  FolderKanban,
  Smartphone,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import BoltsSupportsTab from '@/components/BoltsSupportsTab';
import ChecksheetTab from '@/components/ChecksheetTab';
import Map3DDrawer from '@/components/Map3DDrawer';
import OpsFindingsDrawer from '@/components/OpsFindingsDrawer';
import PdfPageViewerModal from '@/components/PdfPageViewerModal';
import PunchExportTab from '@/components/PunchExportTab';
import PunchModal from '@/components/PunchModal';
import PwaInstallModal from '@/components/PwaInstallModal';
import TestPackTab from '@/components/TestPackTab';
import {
  DEFAULT_SETTINGS,
  getAllA12Records,
  getAllPunchItems,
  getAllTestPacks,
  getCheckStates,
  getPdfBuffer,
  loadSettings,
  saveA12Record,
  saveCheckStates,
  savePdfBuffer,
  savePunchItem,
  saveSettings,
  saveTestPack,
  deletePunchItem,
} from '@/lib/db';
import { downloadStandaloneHtmlApp } from '@/lib/html-exporter';
import { parseTestPackPdf, renderPdfPageThumbnailJpeg } from '@/lib/pdf-parser';
import {
  A12CoatingRecord,
  AiAnalysisResult,
  AppSettings,
  CheckItemState,
  CheckStatus,
  PunchItem,
  TestPackData,
} from '@/types/qc';

type NavTab = 'PACK' | 'P02A' | 'P05A' | 'BOLTS_SUPP' | 'PUNCH_EXPORT';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export default function QcCopilotApp() {
  const [activeTab, setActiveTab] = useState<NavTab>('PACK');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isOnline, setIsOnline] = useState(true);

  const [savedPacks, setSavedPacks] = useState<TestPackData[]>([]);
  const [activePack, setActivePack] = useState<TestPackData | null>(null);
  const [pdfBuffer, setPdfBuffer] = useState<ArrayBuffer | null>(null);
  const [checkStates, setCheckStates] = useState<Record<string, CheckItemState>>({});
  const [allPunches, setAllPunches] = useState<PunchItem[]>([]);
  const [allA12, setAllA12] = useState<A12CoatingRecord[]>([]);

  // Upload & AI states
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // PWA install states
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [pwaModalOpen, setPwaModalOpen] = useState(false);

  // Modals & Drawers
  const [pdfViewer, setPdfViewer] = useState<{ open: boolean; page: number; query?: string }>({
    open: false,
    page: 1,
    query: '',
  });
  const [map3d, setMap3d] = useState<{ open: boolean; code: string }>({
    open: false,
    code: '',
  });
  const [opsDrawer, setOpsDrawer] = useState<{ open: boolean; code: string }>({
    open: false,
    code: '',
  });
  const [punchModal, setPunchModal] = useState<{
    open: boolean;
    initialData?: {
      clauseId?: string;
      isoDrawing?: string;
      lineNo?: string;
      tagNo?: string;
      sourcePage?: number;
      discipline?: PunchItem['discipline'];
      title?: string;
      specRef?: string;
    };
  }>({ open: false });

  // Register Service Worker, PWA install listener & online status
  useEffect(() => {
    Promise.resolve().then(() => {
      setSettings(loadSettings());
      setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
      const standaloneMatch =
        window.matchMedia?.('(display-mode: standalone)')?.matches ||
        Boolean((navigator as unknown as { standalone?: boolean }).standalone);
      setIsStandalone(standaloneMatch);
    });

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsStandalone(true);
      setDeferredInstallPrompt(null);
      setPwaModalOpen(false);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const activatePack = useCallback(async (pack: TestPackData) => {
    setActivePack(pack);
    const [buf, checks] = await Promise.all([
      getPdfBuffer(pack.id),
      getCheckStates(pack.id),
    ]);
    setPdfBuffer(buf);
    setCheckStates(checks);
    setAiError(null);
  }, []);

  const handleLoadSample = useCallback(
    async (sampleName: 'TP-CPPT-80-04-FW-001-V' | 'TP-CPPT-82-01-FW-001-V') => {
      const existing = savedPacks.find((p) => p.cover.testPackNo === sampleName);
      if (existing) {
        await activatePack(existing);
        return;
      }
      const res = await fetch(`/samples/${sampleName}.json`);
      if (!res.ok) return;
      const data = (await res.json()) as TestPackData;
      await saveTestPack(data);
      setSavedPacks((prev) => {
        const filtered = prev.filter((p) => p.id !== data.id);
        return [data, ...filtered];
      });
      await activatePack(data);
    },
    [savedPacks, activatePack]
  );

  // Initial hydrate from IndexedDB or load TP-80-04 sample
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [packs, punches, a12] = await Promise.all([
        getAllTestPacks(),
        getAllPunchItems(),
        getAllA12Records(),
      ]);
      if (!mounted) return;
      setSavedPacks(packs);
      setAllPunches(punches);
      setAllA12(a12);

      if (packs.length > 0) {
        await activatePack(packs[0]);
      } else {
        try {
          const res = await fetch('/samples/TP-CPPT-80-04-FW-001-V.json');
          if (res.ok && mounted) {
            const sample = (await res.json()) as TestPackData;
            await saveTestPack(sample);
            setSavedPacks([sample]);
            await activatePack(sample);
          }
        } catch {
          // offline without sample cached yet
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [activatePack]);

  const runAiOnlineAnalysis = useCallback(
    async (pack: TestPackData, buffer: ArrayBuffer | null) => {
      setAiBusy(true);
      setAiError(null);
      try {
        const pageImages: { page: number; kind: string; title: string; dataUrl: string }[] = [];
        if (buffer) {
          const targets: { page: number; kind: string; title: string }[] = [];
          pack.pids.slice(0, 4).forEach((p) =>
            targets.push({ page: p.sourcePage, kind: 'P&ID', title: p.pidNo })
          );
          pack.isos
            .filter(
              (i) =>
                i.flags.hasRemoveDuringHydrotest ||
                i.flags.hasRlmu ||
                i.flags.hasFpPpG ||
                i.flags.hasFpPpB ||
                i.flags.hasNoHydrotest
            )
            .slice(0, 4)
            .forEach((iso) =>
              targets.push({ page: iso.sourcePage, kind: 'ISO', title: iso.isoDrawing })
            );

          for (const t of targets.slice(0, 6)) {
            const dataUrl = await renderPdfPageThumbnailJpeg(buffer, t.page, 1280);
            if (dataUrl) pageImages.push({ ...t, dataUrl });
          }
        }

        const res = await fetch('/api/ai-analyze', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(settings.geminiApiKey ? { 'x-gemini-api-key': settings.geminiApiKey } : {}),
          },
          body: JSON.stringify({
            model: settings.geminiModel,
            packSummary: {
              cover: pack.cover,
              pids: pack.pids,
              traps: pack.traps,
              lineListSample: pack.lineList.slice(0, 35),
              flaggedIsos: pack.isos
                .filter(
                  (i) =>
                    i.flags.hasRemoveDuringHydrotest ||
                    i.flags.hasRlmu ||
                    i.flags.hasCuNiHybrid ||
                    i.flags.hasNoHydrotest ||
                    i.flags.hasFpPpG ||
                    i.flags.hasFpPpB
                )
                .slice(0, 20),
              flangesSummary: {
                total: pack.flanges.length,
                rfOrUnknown: pack.flanges.filter(
                  (f) => f.facing === 'RF' || f.facing === 'UNKNOWN'
                ),
              },
              supportsCount: pack.supports.length,
            },
            pageImages,
          }),
        });

        const json = await res.json();
        if (!res.ok) {
          setAiError(json.message || 'Không thể chạy AI Online.');
          return;
        }

        const aiResult: AiAnalysisResult = {
          analyzedAt: json.analyzedAt,
          model: json.model,
          executiveSummaryVi: json.executiveSummaryVi || '',
          topSiteTrapsVi: json.topSiteTrapsVi || [],
          pidRedlineFindings: json.pidRedlineFindings || [],
          isoSpecialFindings: json.isoSpecialFindings || [],
          juniorWalkthroughTipsVi: json.juniorWalkthroughTipsVi || [],
        };

        const updated: TestPackData = {
          ...pack,
          sourceType: 'USER_PDF_AI',
          aiAnalysis: aiResult,
        };
        await saveTestPack(updated);
        setActivePack(updated);
        setSavedPacks((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      } catch (err) {
        setAiError(
          err instanceof Error ? err.message : 'Lỗi mạng khi gọi Gemini AI Online.'
        );
      } finally {
        setAiBusy(false);
      }
    },
    [settings]
  );

  const handleUploadPdf = async (file: File, runAi: boolean) => {
    setUploadBusy(true);
    setUploadProgress(5);
    setUploadStatus('Đang đọc file PDF...');
    setAiError(null);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = await parseTestPackPdf(buffer, file.name, (pct, status) => {
        setUploadProgress(pct);
        setUploadStatus(status);
      });
      await saveTestPack(parsed);
      await savePdfBuffer(parsed.id, buffer);
      setSavedPacks((prev) => [parsed, ...prev.filter((p) => p.id !== parsed.id)]);
      setActivePack(parsed);
      setPdfBuffer(buffer);
      setCheckStates({});

      if (runAi && isOnline) {
        await runAiOnlineAnalysis(parsed, buffer);
      }
    } catch (err) {
      setAiError(
        `Lỗi đọc PDF: ${err instanceof Error ? err.message : 'File không hợp lệ'}`
      );
    } finally {
      setUploadBusy(false);
    }
  };

  const handleAttachPdfToCurrent = async (file: File) => {
    if (!activePack) return;
    const buffer = await file.arrayBuffer();
    await savePdfBuffer(activePack.id, buffer);
    setPdfBuffer(buffer);
  };

  const handleUpdateCheck = async (clauseId: string, status: CheckStatus, notes?: string) => {
    if (!activePack) return;
    const next: Record<string, CheckItemState> = {
      ...checkStates,
      [clauseId]: {
        clauseId,
        status,
        notes: notes ?? checkStates[clauseId]?.notes ?? '',
        punchId: checkStates[clauseId]?.punchId,
        updatedAt: new Date().toISOString(),
      },
    };
    setCheckStates(next);
    await saveCheckStates(activePack.id, next);
  };

  const handleSavePunch = async (punch: PunchItem) => {
    await savePunchItem(punch);
    setAllPunches((prev) => [punch, ...prev]);
    if (punch.clauseId && activePack) {
      const prevNote = checkStates[punch.clauseId]?.notes || '';
      const next: Record<string, CheckItemState> = {
        ...checkStates,
        [punch.clauseId]: {
          clauseId: punch.clauseId,
          status: 'PUNCH',
          notes: prevNote,
          punchId: punch.id,
          updatedAt: new Date().toISOString(),
        },
      };
      setCheckStates(next);
      await saveCheckStates(activePack.id, next);
    }
  };

  const handleToggleFlangeField = async (
    uniqueTag: string,
    field: 'verified' | 'gasketReplacedNew' | 'flangeCoverInstalled'
  ) => {
    if (!activePack) return;
    const updated: TestPackData = {
      ...activePack,
      flanges: activePack.flanges.map((f) =>
        f.uniqueTag === uniqueTag ? { ...f, [field]: !f[field] } : f
      ),
    };
    setActivePack(updated);
    setSavedPacks((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    await saveTestPack(updated);
  };

  const handleToggleSupportVerified = async (tag: string) => {
    if (!activePack) return;
    const updated: TestPackData = {
      ...activePack,
      supports: activePack.supports.map((s) =>
        s.tag === tag ? { ...s, verified: !s.verified } : s
      ),
    };
    setActivePack(updated);
    setSavedPacks((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    await saveTestPack(updated);
  };

  const handleSaveA12Record = async (rec: A12CoatingRecord) => {
    await saveA12Record(rec);
    setAllA12((prev) => [rec, ...prev]);
  };

  const handleImportBackupJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed?.pack?.id) {
        const importedPack = parsed.pack as TestPackData;
        await saveTestPack(importedPack);
        if (parsed.checkStates) await saveCheckStates(importedPack.id, parsed.checkStates);
        if (Array.isArray(parsed.punches)) {
          for (const p of parsed.punches) await savePunchItem(p);
          setAllPunches(await getAllPunchItems());
        }
        setSavedPacks(await getAllTestPacks());
        await activatePack(importedPack);
      }
    } catch {
      setAiError('File JSON Backup không hợp lệ.');
    }
  };

  const packPunches = activePack
    ? allPunches.filter((p) => p.packId === activePack.id)
    : allPunches;

  const packA12 = activePack ? allA12.filter((r) => r.packId === activePack.id) : allA12;

  const handleDownloadStandaloneHtml = useCallback(() => {
    if (activePack) {
      downloadStandaloneHtmlApp({
        activePack,
        allPacks: savedPacks,
        checkStates,
        punches: packPunches,
        a12Records: packA12,
        settings,
      });
      return;
    }
    const a = document.createElement('a');
    a.href = '/block-b-qc-standalone.html';
    a.download = 'BlockB_QC_Copilot_Standalone.html';
    a.click();
  }, [activePack, savedPacks, checkStates, packPunches, packA12, settings]);

  const handleTriggerNativeInstall = useCallback(async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setDeferredInstallPrompt(null);
      setPwaModalOpen(false);
    }
  }, [deferredInstallPrompt]);

  const handleInstallButtonClick = useCallback(() => {
    if (deferredInstallPrompt) {
      handleTriggerNativeInstall();
    } else {
      setPwaModalOpen(true);
    }
  }, [deferredInstallPrompt, handleTriggerNativeInstall]);

  return (
    <div className="flex min-h-screen flex-col bg-[#F1F5F9] pb-24">
      {/* Top Outdoor High-Contrast Header */}
      <header className="sticky top-0 z-30 border-b-2 border-slate-800 bg-slate-900 px-3 py-2 text-white shadow-md">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                BLOCK B QC
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  isOnline ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                }`}
              >
                {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                {isOnline ? 'Online' : 'Offline'}
              </span>
            </div>
            <div className="truncate text-sm font-bold">
              {activePack ? activePack.cover.testPackNo : 'Piping QC Copilot'}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {!isStandalone && (
              <button
                type="button"
                onClick={handleInstallButtonClick}
                title="Cài PWA vào màn hình chính điện thoại"
                className="flex min-h-[38px] items-center gap-1 rounded-xl bg-emerald-500 px-2.5 text-[11px] font-bold text-slate-950 shadow"
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Cài App</span>
                <span className="sm:hidden">PWA</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadStandaloneHtml}
              title="Tải file HTML độc lập chạy Offline"
              className="flex min-h-[38px] items-center gap-1 rounded-xl bg-slate-700 px-2.5 text-[11px] font-bold text-white shadow"
            >
              <FileCode2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>.HTML</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setOpsDrawer({
                  open: true,
                  code: activePack?.cover.testPackNo || '',
                })
              }
              title="Mở OPS Findings & Action Tracking"
              className="flex min-h-[38px] items-center gap-1 rounded-xl bg-amber-400 px-2.5 text-[11px] font-bold text-slate-950 shadow"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>OPS</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setMap3d({
                  open: true,
                  code: activePack?.cover.testPackNo || '',
                })
              }
              className="flex min-h-[38px] items-center gap-1 rounded-xl bg-sky-500 px-2.5 text-[11px] font-bold text-slate-950 shadow"
            >
              <Box className="h-3.5 w-3.5" />
              <span>Map 3D</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-3 py-3">
        {activeTab === 'PACK' && (
          <TestPackTab
            activePack={activePack}
            savedPacks={savedPacks}
            pdfBuffer={pdfBuffer}
            settings={settings}
            uploadBusy={uploadBusy}
            uploadProgress={uploadProgress}
            uploadStatus={uploadStatus}
            aiBusy={aiBusy}
            aiError={aiError}
            isStandalone={isStandalone}
            onUploadPdf={handleUploadPdf}
            onLoadSample={handleLoadSample}
            onSelectPack={async (id) => {
              const found = savedPacks.find((p) => p.id === id);
              if (found) await activatePack(found);
            }}
            onRunAiOnCurrent={() => activePack && runAiOnlineAnalysis(activePack, pdfBuffer)}
            onOpenPdfPage={(page, query) => setPdfViewer({ open: true, page, query })}
            onOpenMap3D={(code) => setMap3d({ open: true, code })}
            onOpenOpsFindings={(code) => setOpsDrawer({ open: true, code })}
            onDownloadHtml={handleDownloadStandaloneHtml}
            onOpenInstallPwa={handleInstallButtonClick}
            onGoToSettings={() => setActiveTab('PUNCH_EXPORT')}
          />
        )}

        {activeTab === 'P02A' && (
          <ChecksheetTab
            sheet="P02-A"
            pack={activePack}
            checkStates={checkStates}
            onUpdateCheck={handleUpdateCheck}
            onRaisePunch={(initialData) => setPunchModal({ open: true, initialData })}
            onOpenPdfPage={(page, query) => setPdfViewer({ open: true, page, query })}
            onOpenMap3D={(code) => setMap3d({ open: true, code })}
          />
        )}

        {activeTab === 'P05A' && (
          <ChecksheetTab
            sheet="P05-A"
            pack={activePack}
            checkStates={checkStates}
            onUpdateCheck={handleUpdateCheck}
            onRaisePunch={(initialData) => setPunchModal({ open: true, initialData })}
            onOpenPdfPage={(page, query) => setPdfViewer({ open: true, page, query })}
            onOpenMap3D={(code) => setMap3d({ open: true, code })}
          />
        )}

        {activeTab === 'BOLTS_SUPP' && (
          <BoltsSupportsTab
            pack={activePack}
            a12Records={packA12}
            onToggleFlangeField={handleToggleFlangeField}
            onToggleSupportVerified={handleToggleSupportVerified}
            onSaveA12Record={handleSaveA12Record}
            onRaisePunch={(initialData) => setPunchModal({ open: true, initialData })}
            onOpenPdfPage={(page, query) => setPdfViewer({ open: true, page, query })}
            onOpenMap3D={(code) => setMap3d({ open: true, code })}
            onOpenOpsFindings={(code) => setOpsDrawer({ open: true, code })}
          />
        )}

        {activeTab === 'PUNCH_EXPORT' && (
          <PunchExportTab
            pack={activePack}
            checkStates={checkStates}
            punches={packPunches}
            settings={settings}
            isStandalone={isStandalone}
            onUpdateSettings={(next) => {
              setSettings(next);
              saveSettings(next);
            }}
            onAddPunch={() => setPunchModal({ open: true })}
            onTogglePunchStatus={async (id) => {
              const target = allPunches.find((p) => p.id === id);
              if (!target) return;
              const nextItem: PunchItem = {
                ...target,
                status: target.status === 'OPEN' ? 'CLOSED' : 'OPEN',
              };
              await savePunchItem(nextItem);
              setAllPunches((prev) => prev.map((p) => (p.id === id ? nextItem : p)));
            }}
            onDeletePunch={async (id) => {
              await deletePunchItem(id);
              setAllPunches((prev) => prev.filter((p) => p.id !== id));
            }}
            onImportBackupJson={handleImportBackupJson}
            onOpenPdfPage={(page, query) => setPdfViewer({ open: true, page, query })}
            onDownloadHtml={handleDownloadStandaloneHtml}
            onOpenInstallPwa={handleInstallButtonClick}
            onOpenOpsFindings={(code) => setOpsDrawer({ open: true, code })}
          />
        )}
      </main>

      {/* Bottom 5-Tab Mobile Navigation */}
      <nav className="no-print fixed right-0 bottom-0 left-0 z-40 border-t-2 border-slate-800 bg-white shadow-2xl">
        <div className="mx-auto grid max-w-4xl grid-cols-5">
          {[
            { id: 'PACK', label: '1. Test Pack', icon: FolderKanban },
            { id: 'P02A', label: '2. P02-A', icon: CheckSquare },
            { id: 'P05A', label: '3. P05-A', icon: ClipboardCheck },
            { id: 'BOLTS_SUPP', label: '4. Bolts/Supp', icon: Wrench },
            { id: 'PUNCH_EXPORT', label: '5. Punch/Xuất', icon: FileDown },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id as NavTab)}
                className={`flex min-h-[60px] flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-bold transition ${
                  active ? 'bg-slate-900 text-amber-300' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* PDF Page Zoom & Highlight Viewer */}
      <PdfPageViewerModal
        key={`${pdfViewer.page}-${pdfViewer.query || ''}`}
        open={pdfViewer.open}
        onClose={() => setPdfViewer((p) => ({ ...p, open: false }))}
        pdfBuffer={pdfBuffer}
        pageNumber={pdfViewer.page}
        totalPages={activePack?.totalPages || 1}
        initialQuery={pdfViewer.query}
        onPageChange={(page) => setPdfViewer((p) => ({ ...p, page }))}
        onAttachPdfFile={handleAttachPdfToCurrent}
      />

      {/* 3D Map Drawer */}
      <Map3DDrawer
        open={map3d.open}
        onClose={() => setMap3d((m) => ({ ...m, open: false }))}
        baseUrl={settings.map3dBaseUrl}
        targetCode={map3d.code}
        packNo={activePack?.cover.testPackNo || ''}
      />

      {/* OPS Findings & Action Tracking Drawer */}
      <OpsFindingsDrawer
        open={opsDrawer.open}
        onClose={() => setOpsDrawer((o) => ({ ...o, open: false }))}
        baseUrl={settings.opsFindingsUrl}
        targetCode={opsDrawer.code}
      />

      {/* PWA Mobile Install Guide / 1-Tap Modal */}
      <PwaInstallModal
        open={pwaModalOpen}
        onClose={() => setPwaModalOpen(false)}
        isStandalone={isStandalone}
        canNativeInstall={Boolean(deferredInstallPrompt)}
        onTriggerNativeInstall={handleTriggerNativeInstall}
        onDownloadStandaloneHtml={handleDownloadStandaloneHtml}
      />

      {/* Punch Modal */}
      {activePack && (
        <PunchModal
          open={punchModal.open}
          onClose={() => setPunchModal({ open: false })}
          packId={activePack.id}
          packNo={activePack.cover.testPackNo}
          inspectorName={settings.inspectorName}
          initialData={punchModal.initialData}
          onSavePunch={handleSavePunch}
        />
      )}
    </div>
  );
}
