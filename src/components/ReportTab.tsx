'use client';

import { FileSpreadsheet, Plus, Printer, Share2 } from 'lucide-react';
import { useState } from 'react';
import { Fold } from '@/components/ui';
import { ReportData, exportExcel, openReport } from '@/lib/export-utils';
import { isoKey } from '@/lib/iso-checks';
import { AppSettings, PunchItem } from '@/types/qc';

interface Props {
  data: ReportData | null;
  settings: AppSettings;
  installed: boolean;
  onSettings: (s: AppSettings) => void;
  onAddPunch: () => void;
  onTogglePunch: (p: PunchItem) => void;
  onDeletePunch: (p: PunchItem) => void;
  onOpenPunch: (p: PunchItem) => void;
  onShare: () => void;
  onInstall: () => void;
  onOps: () => void;
  onPidFlow: () => void;
  onMap3d: () => void;
}

export default function ReportTab(p: Props) {
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [msg, setMsg] = useState('');
  const punches = p.data?.punches ?? [];
  const open = punches.filter((x) => x.status === 'OPEN');
  const shown = onlyOpen ? open : punches;
  const btn = 'flex h-13 min-h-13 items-center justify-center gap-2 rounded-lg px-3 text-sm font-bold disabled:opacity-40';

  return (
    <div>
      <section className="bg-white px-3 py-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-bold">Punch list</h1>
          <button type="button" disabled={!p.data} onClick={p.onAddPunch} className="flex h-11 items-center gap-1 rounded-lg bg-red-700 px-3 text-sm font-bold text-white disabled:opacity-40">
            <Plus className="h-4 w-4" /> Thêm punch
          </button>
        </div>
        <div className="mt-2 flex gap-1.5">
          {(
            [
              [true, `Đang mở ${open.length}`],
              [false, `Tất cả ${punches.length}`],
            ] as const
          ).map(([v, l]) => (
            <button key={l} type="button" aria-pressed={onlyOpen === v} onClick={() => setOnlyOpen(v)} className={`h-11 rounded-lg border px-3 text-sm font-bold ${onlyOpen === v ? 'border-sky-900 bg-sky-900 text-white' : 'border-slate-300'}`}>
              {l}
            </button>
          ))}
        </div>
        {!shown.length && <p className="py-6 text-center text-sm text-slate-700">{punches.length ? 'Không còn punch nào mở.' : 'Chưa có punch. Trên ISO, chỗ nào sai bấm ✕ là ra punch viết sẵn.'}</p>}
        <ul className="mt-2 divide-y divide-slate-200">
          {shown.map((x) => (
            <li key={x.id} className="py-3">
              <button type="button" onClick={() => p.onOpenPunch(x)} className="block w-full text-left">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={`text-sm font-bold ${x.category === 'A' ? 'text-red-800' : 'text-slate-800'}`}>
                    Cat {x.category} · {x.isoDrawing ? isoKey(x.isoDrawing) : 'Chung'} {x.tagNo}
                  </span>
                  <span className={`text-xs font-bold ${x.status === 'OPEN' ? 'text-red-800' : 'text-emerald-800'}`}>{x.status === 'OPEN' ? 'Đang mở' : 'Đã đóng'}</span>
                </span>
                <span className="mt-0.5 block text-base font-bold break-words">{x.title}</span>
                {x.description && <span className="block text-sm break-words text-slate-700">{x.description}</span>}
                <span className="block text-xs text-slate-600">
                  {x.id} · {x.createdBy} · {new Date(x.createdAt).toLocaleString('vi-VN')}
                </span>
              </button>
              {x.photoDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={x.photoDataUrl} alt={`Ảnh ${x.title}`} loading="lazy" className="mt-2 max-h-56 rounded-lg" />
              )}
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => p.onTogglePunch(x)} className="h-11 rounded-lg border border-slate-400 px-3 text-sm font-bold">
                  {x.status === 'OPEN' ? 'Đóng punch' : 'Mở lại'}
                </button>
                <button type="button" onClick={() => p.onDeletePunch(x)} className="h-11 px-3 text-sm font-bold text-red-800 underline">
                  Xoá
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-2 bg-white px-3 py-3">
        <h2 className="text-lg font-bold">Xuất hồ sơ</h2>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" disabled={!p.data} onClick={() => p.data && openReport(p.data, 'P02').catch((e: unknown) => setMsg(`Không tạo được báo cáo: ${e instanceof Error ? e.message : ''}`))} className={`${btn} bg-sky-900 text-white`}>
            <Printer className="h-4 w-4" /> Báo cáo P02-A
          </button>
          <button type="button" disabled={!p.data} onClick={() => p.data && openReport(p.data, 'P05').catch((e: unknown) => setMsg(`Không tạo được báo cáo: ${e instanceof Error ? e.message : ''}`))} className={`${btn} bg-sky-900 text-white`}>
            <Printer className="h-4 w-4" /> Báo cáo P05-A
          </button>
          <button
            type="button"
            disabled={!p.data}
            onClick={() => {
              setMsg('Đang tạo file Excel…');
              exportExcel(p.data!)
                .then(() => setMsg('Đã tạo file Excel.'))
                .catch((e: unknown) => setMsg(`Không tạo được Excel: ${e instanceof Error ? e.message : ''}`));
            }}
            className={`${btn} border border-slate-400`}
          >
            <FileSpreadsheet className="h-4 w-4" /> Excel
          </button>
          <button type="button" disabled={!p.data} onClick={p.onShare} className={`${btn} border border-slate-400`}>
            <Share2 className="h-4 w-4" /> Gói .qcpack
          </button>
        </div>
        {msg && (
          <p className="mt-2 text-sm text-slate-700" role="status">
            {msg}
          </p>
        )}
      </section>

      <section className="mt-2 bg-white px-3 py-3">
        <h2 className="text-lg font-bold">Người kiểm</h2>
        <label className="mt-2 block text-sm font-bold">
          Họ tên (ghi vào từng vị trí đã kiểm)
          <input defaultValue={p.settings.inspectorName} onBlur={(e) => p.onSettings({ ...p.settings, inspectorName: e.target.value.trim() })} className="mt-1 h-12 w-full rounded-lg border border-slate-400 px-3 text-base font-normal" />
        </label>
        <label className="mt-2 block text-sm font-bold">
          Đơn vị
          <input defaultValue={p.settings.companyName} onBlur={(e) => p.onSettings({ ...p.settings, companyName: e.target.value.trim() })} className="mt-1 h-12 w-full rounded-lg border border-slate-400 px-3 text-base font-normal" />
        </label>
      </section>

      <section className="mt-2 bg-white px-3 py-3">
        <h2 className="text-lg font-bold">Công cụ khác (cần mạng)</h2>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <button type="button" onClick={p.onMap3d} className={`${btn} border border-slate-400`}>
            Map 3D
          </button>
          <button type="button" onClick={p.onPidFlow} className={`${btn} border border-slate-400`}>
            P&amp;ID Flow
          </button>
          <button type="button" onClick={p.onOps} className={`${btn} border border-slate-400`}>
            OPS
          </button>
        </div>
      </section>

      <div className="mt-2 border-t border-slate-300">
        <Fold title="Cài đặt nâng cao">
          {(
            [
              ['geminiApiKey', 'Gemini API key (chỉ lưu trên máy này)', 'password'],
              ['geminiModel', 'Model Gemini', 'text'],
              ['map3dBaseUrl', 'Địa chỉ Map 3D', 'url'],
              ['pidExplorerUrl', 'Địa chỉ P&ID Explorer', 'url'],
              ['opsFindingsUrl', 'Địa chỉ OPS Findings', 'url'],
            ] as const
          ).map(([k, l, t]) => (
            <label key={k} className="mt-2 block text-sm font-bold">
              {l}
              <input type={t} autoComplete="off" defaultValue={p.settings[k]} onBlur={(e) => p.onSettings({ ...p.settings, [k]: e.target.value.trim() })} className="mt-1 h-12 w-full rounded-lg border border-slate-400 px-3 text-base font-normal" />
            </label>
          ))}
        </Fold>
      </div>
      {!p.installed && (
        <div className="bg-white px-3 py-3">
          <button type="button" onClick={p.onInstall} className={`${btn} w-full border-2 border-sky-900 text-sky-900`}>
            Cài app vào màn hình chính
          </button>
        </div>
      )}
    </div>
  );
}
