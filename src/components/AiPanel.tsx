'use client';

import { useState } from 'react';
import { Fold } from '@/components/ui';
import { saveTestPack } from '@/lib/db';
import { ensurePage } from '@/lib/prepare';
import { AiAnalysisResult, AppSettings, TestPackData } from '@/types/qc';

interface Props {
  pack: TestPackData;
  settings: AppSettings;
  onPack: (p: TestPackData) => void;
  onOpenPage: (page: number) => void;
}

/** Thu nhỏ ảnh trang trước khi gửi để tiết kiệm 4G */
async function toJpeg(blob: Blob): Promise<string> {
  const b = await createImageBitmap(blob);
  const k = Math.min(1, 1600 / Math.max(b.width, b.height));
  const c = document.createElement('canvas');
  c.width = Math.round(b.width * k);
  c.height = Math.round(b.height * k);
  c.getContext('2d')?.drawImage(b, 0, 0, c.width, c.height);
  b.close();
  return c.toDataURL('image/jpeg', 0.8);
}

export default function AiPanel({ pack, settings, onPack, onOpenPage }: Props) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [chat, setChat] = useState<{ me: boolean; text: string }[]>([]);
  const headers = { 'Content-Type': 'application/json', ...(settings.geminiApiKey ? { 'x-gemini-api-key': settings.geminiApiKey } : {}) };

  const analyze = async () => {
    setBusy('Đang gửi bản vẽ…');
    setError('');
    try {
      const flagged = pack.isos.filter((i) => i.flags.hasRemoveDuringHydrotest || i.flags.hasRlmu || i.flags.hasNoHydrotest).slice(0, 2);
      const targets = [
        ...pack.pids.slice(0, 4).map((x) => ({ page: x.sourcePage, kind: 'P&ID', title: x.pidNo, iso: false })),
        ...flagged.map((x) => ({ page: x.sourcePage, kind: 'ISO', title: x.isoDrawing, iso: true })),
      ];
      const pageImages = [];
      for (const { iso, ...t } of targets) {
        const r = await ensurePage(pack.id, t.page, iso ? 'ISO' : 'PID');
        if (r) pageImages.push({ ...t, dataUrl: await toJpeg(r.image.blob) });
      }
      const res = await fetch('/api/ai-analyze', {
        method: 'POST',
        headers,
        body: JSON.stringify({ model: settings.geminiModel, packSummary: { cover: pack.cover, pids: pack.pids, traps: pack.traps, lineListSample: pack.lineList.slice(0, 35) }, pageImages }),
      });
      const j = (await res.json()) as AiAnalysisResult & { message?: string };
      if (!res.ok) throw new Error(j.message ?? 'AI không trả lời');
      const next = { ...pack, aiAnalysis: j };
      await saveTestPack(next);
      onPack(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không gọi được AI');
    } finally {
      setBusy('');
    }
  };

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    const question = q.trim();
    if (!question || busy) return;
    setQ('');
    setChat((c) => [...c, { me: true, text: question }]);
    setBusy('Đang hỏi…');
    try {
      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({ question, model: settings.geminiModel, packContext: { cover: pack.cover, traps: pack.traps, pids: pack.pids, lineList: pack.lineList.slice(0, 40), flangesSample: pack.flanges.slice(0, 25) } }),
      });
      const j = (await res.json()) as { answer?: string; message?: string };
      setChat((c) => [...c, { me: false, text: j.answer ?? j.message ?? 'AI không trả lời' }]);
    } catch {
      setChat((c) => [...c, { me: false, text: 'Không có mạng nên chưa hỏi được AI.' }]);
    } finally {
      setBusy('');
    }
  };

  const a = pack.aiAnalysis;
  return (
    <Fold title="Hỏi AI (cần mạng và Gemini key)">
      <p className="text-sm text-slate-700">Bấm nút dưới sẽ gửi ảnh P&amp;ID và ISO lên Google Gemini. Tài liệu dự án có dấu CONFIDENTIAL, chỉ dùng khi được phép.</p>
      <button type="button" disabled={Boolean(busy)} onClick={analyze} className="mt-2 h-12 w-full rounded-lg border-2 border-sky-900 text-sm font-bold text-sky-900 disabled:opacity-50">
        {busy || 'Gửi bản vẽ cho AI đọc nét đỏ, MOC'}
      </button>
      {error && <p className="mt-2 text-sm font-bold text-red-800">{error}</p>}
      {a && (
        <div className="mt-3 space-y-2 text-sm">
          <p>{a.executiveSummaryVi}</p>
          <ul className="list-disc space-y-1 pl-5">
            {a.topSiteTrapsVi?.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          {a.pidRedlineFindings?.map((f) => (
            <div key={f.page}>
              <button type="button" onClick={() => onOpenPage(f.page)} className="min-h-11 text-left font-bold text-sky-900 underline">
                {f.pidNo}
              </button>
              <p>{f.findingsVi?.join('. ')}</p>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 space-y-2 text-sm">
        {chat.map((m, i) => (
          <p key={i} className={`rounded-lg p-2.5 whitespace-pre-wrap ${m.me ? 'ml-8 bg-slate-200' : 'mr-4 bg-sky-50'}`}>
            {m.text}
          </p>
        ))}
      </div>
      <form onSubmit={ask} className="mt-2 flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Câu hỏi cho AI" placeholder="Hỏi về gói này" className="h-12 min-w-0 flex-1 rounded-lg border border-slate-400 px-3 text-base" />
        <button type="submit" disabled={!q.trim() || Boolean(busy)} className="h-12 rounded-lg bg-sky-900 px-4 font-bold text-white disabled:opacity-50">
          Hỏi
        </button>
      </form>
    </Fold>
  );
}
