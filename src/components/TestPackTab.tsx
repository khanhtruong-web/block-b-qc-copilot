'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Box,
  CheckCircle2,
  ClipboardList,
  Eye,
  FileCode2,
  FileText,
  FileUp,
  Layers,
  MessageSquare,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { AppSettings, TestPackData } from '@/types/qc';

interface TestPackTabProps {
  activePack: TestPackData | null;
  savedPacks: TestPackData[];
  pdfBuffer: ArrayBuffer | null;
  settings: AppSettings;
  uploadBusy: boolean;
  uploadProgress: number;
  uploadStatus: string;
  aiBusy: boolean;
  aiError: string | null;
  isStandalone: boolean;
  onUploadPdf: (file: File, runAi: boolean) => void;
  onLoadSample: (sampleId: 'TP-CPPT-80-04-FW-001-V' | 'TP-CPPT-82-01-FW-001-V') => void;
  onSelectPack: (packId: string) => void;
  onRunAiOnCurrent: () => void;
  onOpenPdfPage: (page: number, query?: string) => void;
  onOpenMap3D: (targetCode: string) => void;
  onOpenOpsFindings: (targetCode: string) => void;
  onDownloadHtml: () => void;
  onOpenInstallPwa: () => void;
  onGoToSettings: () => void;
}

export default function TestPackTab({
  activePack,
  savedPacks,
  pdfBuffer,
  settings,
  uploadBusy,
  uploadProgress,
  uploadStatus,
  aiBusy,
  aiError,
  isStandalone,
  onUploadPdf,
  onLoadSample,
  onSelectPack,
  onRunAiOnCurrent,
  onOpenPdfPage,
  onOpenMap3D,
  onOpenOpsFindings,
  onDownloadHtml,
  onOpenInstallPwa,
  onGoToSettings,
}: TestPackTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [runAiAfterUpload, setRunAiAfterUpload] = useState(true);
  const [subTab, setSubTab] = useState<'TRAPS' | 'ISOS' | 'PIDS' | 'LINES' | 'SPOOLS'>('TRAPS');
  const [search, setSearch] = useState('');

  // AI Senior QC Chat state
  const [chatQuestion, setChatQuestion] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatMessages, setChatMessages] = useState<
    { role: 'user' | 'ai'; text: string }[]
  >([]);

  const q = search.trim().toLowerCase();

  const filteredIsos = useMemo(() => {
    if (!activePack) return [];
    if (!q) return activePack.isos;
    return activePack.isos.filter(
      (i) =>
        i.isoDrawing.toLowerCase().includes(q) ||
        i.lineNo.toLowerCase().includes(q) ||
        i.removeItems.some((r) => r.tagOrDesc.toLowerCase().includes(q)) ||
        i.valveTags.some((v) => v.tag.toLowerCase().includes(q))
    );
  }, [activePack, q]);

  const filteredLines = useMemo(() => {
    if (!activePack) return [];
    if (!q) return activePack.lineList;
    return activePack.lineList.filter(
      (l) => l.lineNo.toLowerCase().includes(q) || l.pipeSpec.toLowerCase().includes(q)
    );
  }, [activePack, q]);

  const filteredSpools = useMemo(() => {
    if (!activePack) return [];
    const list = activePack.spools;
    if (!q) return list.slice(0, 80);
    return list
      .filter(
        (s) =>
          s.spoolNo.toLowerCase().includes(q) ||
          s.lineNo.toLowerCase().includes(q) ||
          (s.comment || '').toLowerCase().includes(q)
      )
      .slice(0, 80);
  }, [activePack, q]);

  const handleAskAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePack || !chatQuestion.trim() || chatBusy) return;
    const questionText = chatQuestion.trim();
    setChatQuestion('');
    setChatMessages((prev) => [...prev, { role: 'user', text: questionText }]);
    setChatBusy(true);
    try {
      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(settings.geminiApiKey ? { 'x-gemini-api-key': settings.geminiApiKey } : {}),
        },
        body: JSON.stringify({
          question: questionText,
          model: settings.geminiModel,
          packContext: {
            cover: activePack.cover,
            traps: activePack.traps,
            pids: activePack.pids,
            lineList: activePack.lineList.slice(0, 40),
            isos: activePack.isos.map((i) => ({
              isoDrawing: i.isoDrawing,
              lineNo: i.lineNo,
              page: i.sourcePage,
              flags: i.flags,
              removeItems: i.removeItems,
              valveTags: i.valveTags,
              deckPenetrations: i.deckPenetrations,
              slopes: i.slopes,
            })),
            flangesCount: activePack.flanges.length,
            flangesSample: activePack.flanges.slice(0, 25),
            supportsCount: activePack.supports.length,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setChatMessages((prev) => [
          ...prev,
          { role: 'ai', text: `⚠️ ${json.message || 'Không thể kết nối AI Online.'}` },
        ]);
      } else {
        setChatMessages((prev) => [...prev, { role: 'ai', text: json.answer }]);
      }
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'ai',
          text: `⚠️ Lỗi mạng khi gọi AI: ${err instanceof Error ? err.message : 'Offline'}`,
        },
      ]);
    } finally {
      setChatBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Upload & AI Online Panel */}
      <div className="rounded-2xl border-2 border-slate-300 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              1. Nạp Gói Test Pack PDF & AI Online
            </h2>
            <p className="text-xs text-slate-600">
              Tự động bóc P01-A, P02-A, P05-A, Line List, P&ID, ISO & Pipe Supports — lưu Offline
              trên điện thoại.
            </p>
          </div>
          {!settings.geminiApiKey && (
            <button
              type="button"
              onClick={onGoToSettings}
              className="rounded-lg border border-amber-400 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-900"
            >
              Nhập Gemini API Key
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUploadPdf(f, runAiAfterUpload);
          }}
        />

        <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <button
            type="button"
            disabled={uploadBusy}
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.99] disabled:opacity-60"
          >
            <FileUp className="h-5 w-5 text-sky-400" />
            {uploadBusy ? 'Đang xử lý PDF...' : 'Chọn file Test Pack PDF từ điện thoại'}
          </button>

          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800">
            <input
              type="checkbox"
              checked={runAiAfterUpload}
              onChange={(e) => setRunAiAfterUpload(e.target.checked)}
              className="h-4 w-4 accent-sky-700"
            />
            <Sparkles className="h-4 w-4 text-sky-700" />
            Tự chạy AI Online soi P&ID/ISO
          </label>
        </div>

        {uploadBusy && (
          <div className="mt-3 rounded-xl bg-sky-50 p-3">
            <div className="flex justify-between text-xs font-bold text-sky-950">
              <span>{uploadStatus}</span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-sky-200">
              <div
                className="h-full bg-sky-600 transition-all duration-300"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Quick Sample Test Packs */}
        <div className="mt-3 border-t border-slate-200 pt-3">
          <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
            Gói mẫu thực tế dự án Block B (Đã nạp sẵn dữ liệu):
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onLoadSample('TP-CPPT-80-04-FW-001-V')}
              className={`flex min-h-[46px] items-center justify-between rounded-xl border-2 px-3 py-2 text-left text-xs font-bold transition ${
                activePack?.cover.testPackNo === 'TP-CPPT-80-04-FW-001-V'
                  ? 'border-sky-700 bg-sky-50 text-sky-950'
                  : 'border-slate-300 bg-white text-slate-800'
              }`}
            >
              <div>
                <div>TP-CPPT-80-04-FW-001-V</div>
                <div className="text-[11px] font-normal text-slate-600">
                  Spec A10 • 148 trang • 62 ISO • 127 Bích • 28.5 Barg
                </div>
              </div>
              <span className="rounded bg-slate-900 px-2 py-0.5 text-[11px] text-white">A10</span>
            </button>

            <button
              type="button"
              onClick={() => onLoadSample('TP-CPPT-82-01-FW-001-V')}
              className={`flex min-h-[46px] items-center justify-between rounded-xl border-2 px-3 py-2 text-left text-xs font-bold transition ${
                activePack?.cover.testPackNo === 'TP-CPPT-82-01-FW-001-V'
                  ? 'border-red-700 bg-red-50 text-red-950'
                  : 'border-slate-300 bg-white text-slate-800'
              }`}
            >
              <div>
                <div>TP-CPPT-82-01-FW-001-V</div>
                <div className="text-[11px] font-normal text-slate-600">
                  Spec A12 (Chống cháy) • 43 trang • 15 ISO • 24 Barg
                </div>
              </div>
              <span className="rounded bg-red-700 px-2 py-0.5 text-[11px] text-white">A12 FP</span>
            </button>
          </div>

          {savedPacks.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500">Đã lưu Offline:</span>
              {savedPacks.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => onSelectPack(sp.id)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                    activePack?.id === sp.id
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                      : 'border-slate-300 bg-slate-100 text-slate-700'
                  }`}
                >
                  {sp.cover.testPackNo}
                </button>
              ))}
            </div>
          )}

          {/* Quick Field Toolkit: Download Standalone HTML, Install PWA, OPS Findings */}
          <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-200 pt-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={onDownloadHtml}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border-2 border-slate-800 bg-slate-100 px-3 text-xs font-bold text-slate-950"
            >
              <FileCode2 className="h-4 w-4 text-emerald-700" />
              Tải File HTML Offline (.html)
            </button>
            {!isStandalone && (
              <button
                type="button"
                onClick={onOpenInstallPwa}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white"
              >
                <Smartphone className="h-4 w-4" />
                Cài App PWA vào Điện Thoại
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenOpsFindings(activePack?.cover.testPackNo || '')}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 text-xs font-bold text-slate-950"
            >
              <ClipboardList className="h-4 w-4" />
              OPS Findings (Supports)
            </button>
          </div>
        </div>
      </div>

      {activePack && (
        <>
          {/* Pack Summary Card */}
          <div className="rounded-2xl border-2 border-slate-800 bg-slate-900 p-4 text-white shadow-md">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-amber-400 px-2 py-0.5 text-xs font-bold text-slate-950">
                    {activePack.cover.pipeSpecs.join(' / ') || 'GRE'}
                  </span>
                  <span className="text-xs font-semibold text-sky-300">
                    {activePack.cover.system} • {activePack.cover.subSystem}
                  </span>
                </div>
                <h1 className="mt-1 text-lg font-bold tracking-tight">
                  {activePack.cover.testPackNo}
                </h1>
                <p className="text-xs text-slate-300">{activePack.cover.subSystemDesc}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onOpenMap3D(activePack.cover.testPackNo)}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-500 px-3 text-xs font-bold text-slate-950"
                >
                  <Box className="h-4 w-4" /> Map 3D
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPdfPage(1, activePack.cover.testPackNo)}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-700 px-3 text-xs font-bold text-white"
                >
                  <Eye className="h-4 w-4" /> Soi PDF
                </button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
              <div className="rounded-xl bg-slate-800 p-2 text-center">
                <div className="text-[10px] text-slate-400">Áp suất thử</div>
                <div className="text-sm font-bold text-amber-300">
                  {activePack.cover.testPressureBarg ?? '-'} Barg
                </div>
              </div>
              <div className="rounded-xl bg-slate-800 p-2 text-center">
                <div className="text-[10px] text-slate-400">Spools (P01-A)</div>
                <div className="text-sm font-bold">{activePack.spools.length}</div>
              </div>
              <div className="rounded-xl bg-slate-800 p-2 text-center">
                <div className="text-[10px] text-slate-400">Lines / ISOs</div>
                <div className="text-sm font-bold">
                  {activePack.lineList.length} / {activePack.isos.length}
                </div>
              </div>
              <div className="rounded-xl bg-slate-800 p-2 text-center">
                <div className="text-[10px] text-slate-400">Mối bích</div>
                <div className="text-sm font-bold text-sky-300">{activePack.flanges.length}</div>
              </div>
              <div className="rounded-xl bg-slate-800 p-2 text-center">
                <div className="text-[10px] text-slate-400">Supports</div>
                <div className="text-sm font-bold">{activePack.supports.length}</div>
              </div>
              <div className="rounded-xl bg-slate-800 p-2 text-center">
                <div className="text-[10px] text-slate-400">Bẫy cảnh báo</div>
                <div className="text-sm font-bold text-red-400">{activePack.traps.length}</div>
              </div>
            </div>
          </div>

          {/* AI Online Analysis + Senior QC Chat */}
          <div className="rounded-2xl border-2 border-sky-400 bg-sky-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-sky-800" />
                <div>
                  <h3 className="text-sm font-bold text-sky-950">
                    Trợ lý AI Senior QC Online (Gemini Multimodal)
                  </h3>
                  <p className="text-[11px] text-sky-800">
                    {pdfBuffer
                      ? 'Sẵn sàng gửi ảnh chụp trang P&ID + ISO gắn cờ lên Gemini để đọc nét vẽ đỏ & MOC.'
                      : 'Phân tích dữ liệu bóc tách (nạp file PDF gốc nếu muốn AI đọc trực tiếp ảnh bản vẽ P&ID/ISO).'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={aiBusy}
                onClick={onRunAiOnCurrent}
                className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-sky-700 px-3.5 text-xs font-bold text-white disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                {aiBusy ? 'AI đang đọc bản vẽ...' : 'Chạy phân tích AI Online'}
              </button>
            </div>

            {aiError && (
              <div className="mt-2 rounded-xl border border-red-300 bg-red-50 p-2.5 text-xs font-semibold text-red-800">
                {aiError}
              </div>
            )}

            {activePack.aiAnalysis && (
              <div className="mt-3 space-y-2.5 rounded-xl border border-sky-300 bg-white p-3 text-xs text-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sky-900">
                    Báo cáo AI Senior QC ({activePack.aiAnalysis.model})
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {new Date(activePack.aiAnalysis.analyzedAt).toLocaleString('vi-VN')}
                  </span>
                </div>
                <p className="leading-relaxed">{activePack.aiAnalysis.executiveSummaryVi}</p>

                {activePack.aiAnalysis.topSiteTrapsVi?.length > 0 && (
                  <div>
                    <div className="font-bold text-red-700">Lưu ý thực địa trọng yếu từ AI:</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4">
                      {activePack.aiAnalysis.topSiteTrapsVi.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activePack.aiAnalysis.pidRedlineFindings?.length > 0 && (
                  <div>
                    <div className="font-bold text-amber-800">Soi nét đỏ / MOC trên P&ID:</div>
                    <div className="mt-1 space-y-1.5">
                      {activePack.aiAnalysis.pidRedlineFindings.map((p, i) => (
                        <div key={i} className="rounded-lg bg-amber-50 p-2">
                          <div className="flex items-center justify-between font-bold">
                            <span>{p.pidNo}</span>
                            <button
                              type="button"
                              onClick={() => onOpenPdfPage(p.page)}
                              className="rounded bg-amber-500 px-2 py-0.5 text-[10px] text-slate-950"
                            >
                              Trang {p.page}
                            </button>
                          </div>
                          <div className="text-[11px] text-slate-700">{p.boundaryNotes}</div>
                          <ul className="mt-1 list-disc pl-4 text-[11px]">
                            {p.findingsVi.map((f, j) => (
                              <li key={j}>{f}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Quick Ask AI Box */}
            <div className="mt-3 border-t border-sky-200 pt-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-sky-950">
                <MessageSquare className="h-4 w-4" /> Hỏi đáp nhanh với Senior QC AI về gói{' '}
                {activePack.cover.testPackNo}:
              </div>
              {chatMessages.length > 0 && (
                <div className="mb-2 max-h-56 space-y-2 overflow-y-auto rounded-xl border border-sky-200 bg-white p-2.5 text-xs">
                  {chatMessages.map((m, idx) => (
                    <div
                      key={idx}
                      className={`rounded-lg p-2 ${
                        m.role === 'user'
                          ? 'ml-6 bg-slate-900 text-white'
                          : 'mr-4 bg-sky-50 text-slate-900'
                      }`}
                    >
                      <div className="mb-0.5 text-[10px] font-bold opacity-75">
                        {m.role === 'user' ? 'Bạn (Inspector)' : 'Senior QC AI'}
                      </div>
                      <div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>
                    </div>
                  ))}
                </div>
              )}
              <form onSubmit={handleAskAi} className="flex gap-2">
                <input
                  type="text"
                  value={chatQuestion}
                  onChange={(e) => setChatQuestion(e.target.value)}
                  placeholder='VD: Lực siết bích 16" GRE bao nhiêu? Gói này có cần tháo RO không?'
                  className="h-11 flex-1 rounded-xl border border-sky-300 bg-white px-3 text-xs font-semibold text-slate-900 placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={chatBusy || !chatQuestion.trim()}
                  className="flex h-11 items-center gap-1 rounded-xl bg-slate-900 px-3.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  <Send className="h-4 w-4" /> {chatBusy ? '...' : 'Hỏi'}
                </button>
              </form>
            </div>
          </div>

          {/* Sub-navigation inside Test Pack */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {[
              { id: 'TRAPS', label: `Bẫy Junior (${activePack.traps.length})` },
              { id: 'ISOS', label: `ISOs (${activePack.isos.length})` },
              { id: 'PIDS', label: `P&IDs (${activePack.pids.length})` },
              { id: 'LINES', label: `Line List (${activePack.lineList.length})` },
              { id: 'SPOOLS', label: `P01-A (${activePack.spools.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as typeof subTab)}
                className={`min-h-[42px] shrink-0 rounded-xl px-3.5 text-xs font-bold ${
                  subTab === t.id
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-300 bg-white text-slate-700'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {subTab !== 'TRAPS' && (
            <div className="relative">
              <Search className="absolute top-3.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm nhanh Line No., ISO, Tag van, Thiết bị tháo..."
                className="h-11 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-sm"
              />
            </div>
          )}

          {/* TRAPS VIEW */}
          {subTab === 'TRAPS' && (
            <div className="space-y-3">
              {activePack.traps.map((trap) => (
                <div
                  key={trap.id}
                  className={`rounded-2xl border-2 p-4 shadow-sm ${
                    trap.severity === 'CRITICAL'
                      ? 'border-red-600 bg-red-50'
                      : 'border-amber-500 bg-amber-50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        trap.severity === 'CRITICAL'
                          ? 'bg-red-700 text-white'
                          : 'bg-amber-500 text-slate-950'
                      }`}
                    >
                      {trap.severity === 'CRITICAL' ? (
                        <ShieldAlert className="h-3.5 w-3.5" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      )}
                      {trap.category}
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700">
                      {trap.phase}
                    </span>
                  </div>
                  <h4 className="mt-2 text-sm font-bold text-slate-950">{trap.title}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-800">{trap.description}</p>
                  <div className="mt-2 rounded-xl bg-white/90 p-2.5 text-xs font-bold text-slate-900">
                    <CheckCircle2 className="mr-1 inline h-4 w-4 text-emerald-700" />
                    Hành động QC: {trap.actionRequired}
                  </div>
                  {trap.affectedItems.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {trap.affectedItems.slice(0, 6).map((item, idx) => (
                        <span
                          key={idx}
                          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  )}
                  {trap.sourcePages.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {trap.sourcePages.slice(0, 6).map((pg) => (
                        <button
                          key={pg}
                          type="button"
                          onClick={() => onOpenPdfPage(pg)}
                          className="flex min-h-[34px] items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-[11px] font-bold text-white"
                        >
                          <FileText className="h-3.5 w-3.5" /> Trang {pg}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* ISOS VIEW */}
          {subTab === 'ISOS' && (
            <div className="space-y-3">
              {filteredIsos.map((iso) => (
                <div
                  key={`${iso.isoDrawing}-${iso.sourcePage}`}
                  className="rounded-2xl border border-slate-300 bg-white p-3.5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-950">{iso.isoDrawing}</div>
                      <div className="text-xs font-semibold text-sky-800">
                        {iso.lineNo || 'Line chưa rõ'} • Rev {iso.rev} • Trang {iso.sourcePage}
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenPdfPage(iso.sourcePage, iso.lineNo)}
                        className="flex h-10 items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-xs font-bold text-white"
                      >
                        <Eye className="h-4 w-4" /> Soi ISO
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenMap3D(iso.lineNo || iso.isoDrawing)}
                        className="flex h-10 items-center gap-1 rounded-lg bg-sky-600 px-2.5 text-xs font-bold text-white"
                      >
                        <Box className="h-4 w-4" /> 3D
                      </button>
                    </div>
                  </div>

                  {/* Flags */}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {iso.flags.hasFpPpG && (
                      <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">
                        2000M-FP-PP-G (PSX-111 &gt;=7mm)
                      </span>
                    )}
                    {iso.flags.hasFpPpB && (
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-white">
                        2000M-FP-PP-B (RP-10 &gt;=2mm)
                      </span>
                    )}
                    {iso.flags.hasGre2420 && (
                      <span className="rounded bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-900">
                        GRE 2420
                      </span>
                    )}
                    {iso.flags.hasCuNiHybrid && (
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                        Vật liệu lai Cu-Ni 90/10
                      </span>
                    )}
                    {iso.flags.hasRemoveDuringHydrotest && (
                      <span className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">
                        Tháo khi thử áp!
                      </span>
                    )}
                    {iso.flags.hasNoHydrotest && (
                      <span className="rounded bg-purple-700 px-2 py-0.5 text-[11px] font-bold text-white">
                        No Hydrotest
                      </span>
                    )}
                    {iso.flags.hasRlmu && (
                      <span className="rounded bg-orange-500 px-2 py-0.5 text-[11px] font-bold text-white">
                        RLMU
                      </span>
                    )}
                    {iso.flags.hasFlatRingGasket && (
                      <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-900">
                        Ron Flat Ring
                      </span>
                    )}
                    {iso.flags.hasRfSpiralWound && (
                      <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-900">
                        Bích RF / SPW
                      </span>
                    )}
                  </div>

                  {/* Extra details */}
                  <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px] text-slate-700 sm:grid-cols-4">
                    <div>
                      Mối dán GRE:{' '}
                      <b>
                        {iso.jointStats.shopJoints +
                          iso.jointStats.fieldJoints +
                          iso.jointStats.fieldFitJoints}
                      </b>{' '}
                      (FJ/FFJ: {iso.jointStats.fieldJoints + iso.jointStats.fieldFitJoints})
                    </div>
                    <div>
                      Mối hàn CuNi: <b>{iso.jointStats.shopWelds + iso.jointStats.fieldWelds}</b>
                    </div>
                    <div>
                      Xuyên sàn: <b>{iso.deckPenetrations.join(', ') || 'Không'}</b>
                    </div>
                    <div>
                      Độ dốc: <b>{iso.slopes.join(', ') || 'Không'}</b>
                    </div>
                  </div>

                  {iso.removeItems.length > 0 && (
                    <div className="mt-2 rounded-xl bg-red-50 p-2 text-xs text-red-900">
                      <b>Mục phải tháo trước P02-A / lắp lại P05-A:</b>{' '}
                      {iso.removeItems.map((r) => r.tagOrDesc).join('; ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* PIDS VIEW */}
          {subTab === 'PIDS' && (
            <div className="space-y-3">
              {activePack.pids.map((pid) => (
                <div
                  key={`${pid.pidNo}-${pid.sourcePage}`}
                  className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-950">{pid.pidNo}</div>
                      <div className="text-xs text-slate-600">
                        Rev {pid.rev} • {pid.title}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenPdfPage(pid.sourcePage)}
                      className="flex h-10 items-center gap-1 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white"
                    >
                      <Eye className="h-4 w-4" /> Mở P&ID (Tr.{pid.sourcePage})
                    </button>
                  </div>

                  {(pid.mocRefs.length > 0 || pid.redMarkupHints.length > 0) && (
                    <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950">
                      <b>Cảnh báo MOC / Đánh dấu đỏ:</b>{' '}
                      {[...pid.mocRefs, ...pid.redMarkupHints].join(' | ')}
                    </div>
                  )}

                  {pid.delugeValves.length > 0 && (
                    <div className="mt-2 text-xs text-slate-700">
                      <b>Deluge / Safety Valves:</b>{' '}
                      {[...pid.delugeValves, ...pid.safetyReliefValves].join(', ')}
                    </div>
                  )}

                  {pid.lockingValves.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {pid.lockingValves.map((v) => (
                        <span
                          key={v.tag}
                          className="rounded-lg border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-800"
                        >
                          {v.tag}: <span className="text-red-700">{v.state}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* LINE LIST VIEW */}
          {subTab === 'LINES' && (
            <div className="space-y-2.5">
              {filteredLines.map((ln) => (
                <div
                  key={ln.lineNo}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-300 bg-white p-3.5 shadow-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-950">{ln.lineNo}</span>
                      <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                        {ln.pipeSpec}
                      </span>
                      {ln.stressCritical && (
                        <span className="rounded bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                          Stress Critical
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-600">
                      Test: {ln.testPressureBarg ?? activePack.cover.testPressureBarg} Barg (
                      {ln.testMedium}) • Sơn: {ln.paintingCode} • P&ID: {ln.pidNos.join(', ')}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenPdfPage(ln.sourcePage, ln.lineNo)}
                      className="flex h-10 items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-bold"
                    >
                      <Layers className="h-4 w-4" /> Tr.{ln.sourcePage}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenMap3D(ln.lineNo)}
                      className="flex h-10 items-center gap-1 rounded-lg bg-sky-600 px-2.5 text-xs font-bold text-white"
                    >
                      <Box className="h-4 w-4" /> 3D
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* SPOOLS P01-A VIEW */}
          {subTab === 'SPOOLS' && (
            <div className="space-y-2">
              {filteredSpools.map((sp) => (
                <div
                  key={`${sp.itemNo}-${sp.spoolNo}`}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs ${
                    sp.isFowOnly
                      ? 'border-red-500 bg-red-50'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      #{sp.itemNo} • {sp.spoolNo}{' '}
                      <span className="text-slate-500">(ISO Rev {sp.isoRev})</span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Line: {sp.lineNo} {sp.comment ? `• ⚠️ ${sp.comment}` : ''}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenPdfPage(sp.sourcePage, sp.spoolNo)}
                      className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white"
                    >
                      P01-A (Tr.{sp.sourcePage})
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenMap3D(sp.lineNo)}
                      className="rounded-lg bg-sky-600 px-2.5 py-1.5 text-[11px] font-bold text-white"
                    >
                      3D
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
