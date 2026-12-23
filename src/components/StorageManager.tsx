'use client';

import { Archive, CheckCircle2, HardDrive, ShieldAlert, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Fold } from '@/components/ui';
import { StorageSummary, getStorageSummary } from '@/lib/db';
import { TestPackData } from '@/types/qc';

interface Props {
  packs: TestPackData[];
  activeId?: string;
  installed: boolean;
  /** tăng khi có thay đổi PDF/ảnh để đo lại */
  version: number;
  onFreePdf: (id: string) => void;
  onArchivePack: (id: string) => void;
  onInstall: () => void;
}

const fmtMb = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(0.1, bytes / (1024 * 1024)).toFixed(1)} MB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`);

/**
 * Quản lý dung lượng trên máy khi nạp nhiều gói test pack:
 *  - Đo bộ nhớ trình duyệt đang dùng
 *  - Giải phóng PDF gốc (giữ ảnh offline)
 *  - Lưu gọn gói cũ (xoá ảnh + PDF, giữ 100% kết quả kiểm, Punch & Excel)
 */
export default function StorageManager({ packs, activeId, installed, version, onFreePdf, onArchivePack, onInstall }: Props) {
  const [stat, setStat] = useState<StorageSummary | null>(null);

  useEffect(() => {
    let dead = false;
    getStorageSummary()
      .then((s) => !dead && setStat(s))
      .catch(() => undefined);
    return () => {
      dead = true;
    };
  }, [packs.length, version]);

  if (!packs.length) return null;

  const pct = stat && stat.quotaBytes > 0 ? Math.min(100, Math.round((stat.usageBytes / stat.quotaBytes) * 100)) : 0;
  const totalPackBytes = packs.reduce((sum, k) => {
    const m = stat?.byPack[k.id];
    return sum + (m ? m.pdfBytes + m.imageBytes : 0);
  }, 0);

  return (
    <div className="mt-2 border-t border-slate-300" data-testid="storage-manager">
      <Fold
        title={`Quản lý bộ nhớ & Lưu gọn${stat ? ` (${fmtMb(totalPackBytes)})` : ''}`}
        count={packs.length}
      >
        <div className="space-y-3 text-sm">
          {/* Storage meter */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-bold text-slate-900">
                <HardDrive className="h-4 w-4 text-sky-800" aria-hidden /> Dung lượng trên máy
              </span>
              <span className="font-bold text-slate-900 tabular-nums">
                {stat ? `${fmtMb(stat.usageBytes)}${stat.quotaBytes ? ` / ${fmtMb(stat.quotaBytes)} (${pct}%)` : ''}` : 'Đang đo…'}
              </span>
            </div>
            {stat && stat.quotaBytes > 0 && (
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div className={`h-full ${pct > 75 ? 'bg-red-600' : pct > 45 ? 'bg-amber-500' : 'bg-sky-700'}`} style={{ width: `${Math.max(2, pct)}%` }} />
              </div>
            )}
            <p className="mt-1.5 text-xs text-slate-700">
              Dữ liệu nằm 100% offline trên máy này (IndexedDB). Khi nạp nhiều gói, bấm <b>Xoá PDF</b> (giữ ảnh xem offline) hoặc <b>Lưu gọn</b> cho gói đã ký xong (giảm ~99% dung lượng, giữ nguyên 100% kết quả kiểm, Punch và báo cáo Excel).
            </p>
          </div>

          {/* PWA persistence reminder */}
          <div
            className={`flex items-start gap-2 rounded-xl border p-2.5 text-xs ${
              installed ? 'border-emerald-300 bg-emerald-50 text-emerald-950' : 'border-amber-400 bg-amber-50 text-amber-950'
            }`}
          >
            {installed ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden />
            ) : (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              {installed ? (
                <p>
                  <b>App đã cài dạng PWA trên màn hình chính</b> — dữ liệu offline được bảo vệ bền vững. Vẫn nên xuất <b>.qcpack</b> cuối ca để lưu dự phòng.
                </p>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 flex-1">
                    <b>Lưu ý bảo toàn dữ liệu:</b> Trên iPhone/Safari nếu chưa cài ra Màn hình chính, trình duyệt có thể tự dọn dữ liệu sau 7 ngày không mở.
                  </p>
                  <button type="button" onClick={onInstall} className="h-9 shrink-0 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white">
                    Cài app PWA
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Per-pack breakdown */}
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {packs.map((k) => {
              const m = stat?.byPack[k.id];
              const hasPdf = Boolean(m && m.pdfBytes > 0);
              const hasImgs = Boolean(m && m.imageCount > 0);
              const archived = !hasPdf && !hasImgs;
              return (
                <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-slate-950">
                      <span className="truncate">{k.cover.testPackNo}</span>
                      {k.id === activeId && <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] text-sky-900">Đang mở</span>}
                      {archived && <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-700">Đã lưu gọn</span>}
                    </p>
                    <p className="text-xs text-slate-600 tabular-nums">
                      {archived
                        ? `${k.isos.length} ISO · Chỉ giữ kết quả kiểm, Punch & Excel (< 0.5 MB)`
                        : [
                            hasPdf && `PDF ${fmtMb(m!.pdfBytes)}`,
                            hasImgs && `${m!.imageCount} ảnh (${fmtMb(m!.imageBytes)})`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    {hasPdf && hasImgs && (
                      <button
                        type="button"
                        onClick={() => onFreePdf(k.id)}
                        className="flex h-9 items-center gap-1 rounded-lg border border-slate-400 bg-white px-2.5 text-xs font-bold text-slate-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Xoá PDF
                      </button>
                    )}
                    {!archived && (
                      <button
                        type="button"
                        onClick={() => onArchivePack(k.id)}
                        data-testid={`archive-pack-${k.id}`}
                        className="flex h-9 items-center gap-1 rounded-lg border border-sky-700 bg-sky-50 px-2.5 text-xs font-bold text-sky-950"
                      >
                        <Archive className="h-3.5 w-3.5" aria-hidden /> Lưu gọn
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </Fold>
    </div>
  );
}
