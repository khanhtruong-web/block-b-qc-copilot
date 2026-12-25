'use client';

import {
  CloudDownload,
  ExternalLink,
  FileDown,
  FolderGit2,
  FolderOpen,
  FolderPlus,
  LogIn,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CARD } from '@/components/ui';
import {
  DriveLinkedPdf,
  DrivePackEntry,
  LinkedDriveFolder,
  extractDriveFolderId,
  matchLinkedPdfStatus,
} from '@/lib/drive-sync';
import type { TestPackData } from '@/types/qc';

interface Props {
  authenticated: boolean;
  driveReady: boolean;
  online: boolean;
  folders: LinkedDriveFolder[];
  pdfs: DriveLinkedPdf[];
  localPacks: TestPackData[];
  drivePacks?: Record<string, DrivePackEntry>;
  scanningText: string;
  scanError: string;
  busy: boolean;
  onReconnect: () => void;
  onScan: () => void;
  onAddFolder: (urlOrId: string) => Promise<void>;
  onRemoveFolder: (folderId: string) => Promise<void>;
  onOpenLocal: (packId: string) => void;
  onDownloadSynced: (entry: DrivePackEntry) => void;
  onImportRawPdf: (pdf: DriveLinkedPdf) => void;
}

type FilterMode = 'ALL' | 'RAW' | 'READY';

const fmtMb = (bytes: number) => (bytes > 0 ? `${(bytes / 1e6).toFixed(1)} MB` : '');

/**
 * Thư viện các gói Test Package PDF đã có sẵn trong thư mục Google Drive người dùng gắn link.
 * - Chỉ hiển thị khi chủ app đã đăng nhập Gmail (hoàn toàn ẩn với người dùng public).
 * - Hỗ trợ gắn nhiều thư mục & quét đệ quy thư mục con.
 * - Chỉ đọc thư mục gốc (drive.readonly), tuyệt đối không sửa/xoá file PDF sẵn có.
 */
export default function DriveLinkedLibrary({
  authenticated,
  driveReady,
  online,
  folders,
  pdfs,
  localPacks,
  drivePacks,
  scanningText,
  scanError,
  busy,
  onReconnect,
  onScan,
  onAddFolder,
  onRemoveFolder,
  onOpenLocal,
  onDownloadSynced,
  onImportRawPdf,
}: Props) {
  const [adding, setAdding] = useState(false);
  const [folderUrl, setFolderUrl] = useState('');
  const [formBusy, setFormBusy] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('ALL');

  const items = useMemo(
    () =>
      pdfs.map((pdf) => ({
        pdf,
        match: matchLinkedPdfStatus(pdf, localPacks, drivePacks),
      })),
    [pdfs, localPacks, drivePacks]
  );

  const counts = useMemo(() => {
    let raw = 0;
    let ready = 0;
    for (const it of items) {
      if (it.match.status === 'RAW_PDF') raw++;
      else ready++;
    }
    return { all: items.length, raw, ready };
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(({ pdf, match }) => {
      if (filter === 'RAW' && match.status !== 'RAW_PDF') return false;
      if (filter === 'READY' && match.status === 'RAW_PDF') return false;
      if (!q) return true;
      return (
        pdf.name.toLowerCase().includes(q) ||
        pdf.subPath.toLowerCase().includes(q) ||
        pdf.rootFolderName.toLowerCase().includes(q)
      );
    });
  }, [items, query, filter]);

  if (!authenticated) return null;

  const submitFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = folderUrl.trim();
    if (!extractDriveFolderId(trimmed)) {
      setFormErr('Link chưa đúng dạng thư mục Google Drive (https://drive.google.com/drive/folders/...).');
      return;
    }
    setFormErr('');
    setFormBusy(true);
    try {
      await onAddFolder(trimmed);
      setFolderUrl('');
      setAdding(false);
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Không gắn được thư mục Google Drive.');
    } finally {
      setFormBusy(false);
    }
  };

  const handleRemove = async (f: LinkedDriveFolder) => {
    if (
      !window.confirm(
        `Gỡ liên kết thư mục "${f.name}" khỏi app?\n\nThư mục và toàn bộ file PDF gốc trên Google Drive vẫn giữ nguyên 100%, không bị xoá.`
      )
    ) {
      return;
    }
    await onRemoveFolder(f.id);
  };

  return (
    <section className={`${CARD} overflow-hidden border-indigo-200/90`} data-testid="drive-linked-library">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 bg-indigo-50/70 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <FolderGit2 className="h-4 w-4 shrink-0 text-indigo-800" aria-hidden />
          <h2 className="truncate text-[13px] font-bold text-indigo-950">
            Kho PDF Drive đã link
            {pdfs.length > 0 && (
              <span className="ml-1.5 rounded-full bg-indigo-100 px-1.5 py-0.5 text-[11px] font-bold text-indigo-900 tabular-nums">
                {pdfs.length}
              </span>
            )}
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={!online || busy || formBusy}
            onClick={() => {
              setAdding((v) => !v);
              setFormErr('');
            }}
            data-testid="add-linked-folder-toggle"
            className="flex h-7 items-center gap-1 rounded-lg border border-indigo-300 bg-white px-2 text-[11px] font-bold text-indigo-950 hover:bg-indigo-50 disabled:opacity-40"
          >
            <FolderPlus className="h-3.5 w-3.5" aria-hidden /> Gắn thư mục
          </button>
          <button
            type="button"
            disabled={!online || busy || Boolean(scanningText) || !folders.length}
            onClick={onScan}
            data-testid="scan-linked-folders-btn"
            className="flex h-7 items-center gap-1 rounded-lg bg-[#0F1E3A] px-2 text-[11px] font-bold text-white disabled:opacity-40"
          >
            <RefreshCw className={`h-3 w-3 ${scanningText ? 'animate-spin' : ''}`} aria-hidden /> Quét
          </button>
        </div>
      </div>

      {/* Danh sách thư mục đã gắn link */}
      <div className="border-b border-slate-100 bg-slate-50/60 px-3.5 py-2">
        {folders.length > 0 ? (
          <div className="flex flex-wrap gap-1.5" data-testid="linked-folder-chips">
            {folders.map((f) => (
              <span
                key={f.id}
                className="inline-flex max-w-full items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-800 shadow-[0_1px_1px_rgba(15,23,42,0.03)]"
              >
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden />
                <a
                  href={`https://drive.google.com/drive/folders/${encodeURIComponent(f.id)}`}
                  target="_blank"
                  rel="noreferrer"
                  title={`Mở thư mục "${f.name}" trên Google Drive`}
                  className="inline-flex min-w-0 items-center gap-1 truncate text-slate-900 hover:text-indigo-800"
                >
                  <span className="truncate">{f.name}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" aria-hidden />
                </a>
                <button
                  type="button"
                  disabled={!online || busy || Boolean(scanningText)}
                  onClick={() => handleRemove(f)}
                  aria-label={`Gỡ liên kết thư mục ${f.name}`}
                  className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40"
                >
                  <X className="h-3 w-3" aria-hidden />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-600">
            Chưa gắn thư mục Google Drive nào. Bấm <b>Gắn thư mục</b> để dán link thư mục chứa các gói Test Package PDF.
          </p>
        )}

        {adding && (
          <form onSubmit={submitFolder} className="mt-2 space-y-1.5" data-testid="add-linked-folder-form">
            <div className="flex gap-1.5">
              <input
                value={folderUrl}
                onChange={(e) => setFolderUrl(e.target.value)}
                placeholder="Dán link https://drive.google.com/drive/folders/..."
                autoComplete="off"
                className="h-9 min-w-0 flex-1 rounded-xl border border-indigo-300 bg-white px-2.5 text-xs outline-none focus:border-indigo-600"
              />
              <button
                type="submit"
                disabled={formBusy || !folderUrl.trim()}
                className="h-9 shrink-0 rounded-xl bg-indigo-900 px-3 text-xs font-bold text-white disabled:opacity-40"
              >
                {formBusy ? 'Đang thêm…' : 'Thêm'}
              </button>
            </div>
            {formErr && (
              <p className="text-[11px] font-bold text-rose-700" role="alert">
                {formErr}
              </p>
            )}
          </form>
        )}
      </div>

      {/* Kết nối lại nếu token Drive đã hết hạn 60 phút */}
      {!driveReady && online && (
        <div className="border-b border-amber-200 bg-amber-50/90 px-3.5 py-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onReconnect}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400 bg-white px-3 text-xs font-bold text-amber-950 hover:bg-amber-100/50 disabled:opacity-40"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden />
            Kết nối lại Google Drive để quét &amp; nạp PDF
          </button>
        </div>
      )}

      {scanningText && (
        <p className="border-b border-sky-100 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-950" role="status">
          {scanningText}
        </p>
      )}
      {scanError && (
        <p className="border-b border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-950" role="alert">
          {scanError}
        </p>
      )}

      {/* Tìm kiếm & Lọc */}
      {pdfs.length > 0 && (
        <div className="space-y-2 border-b border-slate-100 px-3.5 py-2.5">
          <label className="flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã gói PDF hoặc thư mục con..."
              className="h-full min-w-0 flex-1 bg-transparent text-xs outline-none"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Xoá tìm kiếm" className="text-slate-400">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {(
              [
                ['ALL', `Tất cả (${counts.all})`],
                ['RAW', `Chưa bóc (${counts.raw})`],
                ['READY', `Đã có sẵn (${counts.ready})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`h-7 rounded-lg border px-2 font-bold tabular-nums ${
                  filter === id
                    ? 'border-[#0F1E3A] bg-[#0F1E3A] text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Danh sách file PDF */}
      {pdfs.length > 0 ? (
        <ul className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto overscroll-contain">
          {filtered.map(({ pdf, match }) => {
            const label = pdf.name.replace(/\.pdf$/i, '');
            const location = pdf.subPath
              ? folders.length > 1
                ? `${pdf.rootFolderName} / ${pdf.subPath}`
                : pdf.subPath
              : pdf.rootFolderName;
            const mb = fmtMb(pdf.sizeBytes);

            return (
              <li key={pdf.fileId} className="flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-slate-50/70">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-[13px] font-bold text-slate-950" title={pdf.name}>
                      {label}
                    </span>
                    {match.status === 'LOCAL' && (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
                        Trên máy
                      </span>
                    )}
                    {match.status === 'SYNCED' && (
                      <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-900">
                        Đã bóc sẵn
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500 tabular-nums" title={location}>
                    {location}
                    {mb ? ` · ${mb}` : ''}
                  </p>
                </div>

                {match.status === 'LOCAL' ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onOpenLocal(match.localPackId)}
                    className="h-9 shrink-0 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-xs font-bold text-emerald-950 hover:bg-emerald-100 disabled:opacity-40"
                  >
                    Mở gói
                  </button>
                ) : match.status === 'SYNCED' ? (
                  <button
                    type="button"
                    disabled={!online || busy}
                    onClick={() => onDownloadSynced(match.driveEntry)}
                    className="flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[#0F1E3A] px-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    <CloudDownload className="h-3.5 w-3.5" aria-hidden /> Tải sẵn
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!online || busy}
                    onClick={() => onImportRawPdf(pdf)}
                    className="flex h-9 shrink-0 items-center gap-1 rounded-xl border border-indigo-300 bg-indigo-50 px-2.5 text-xs font-bold text-indigo-950 hover:bg-indigo-100 disabled:opacity-40"
                  >
                    <FileDown className="h-3.5 w-3.5" aria-hidden /> Nạp PDF
                  </button>
                )}
              </li>
            );
          })}
          {!filtered.length && (
            <li className="px-3.5 py-5 text-center text-xs text-slate-500">Không có gói PDF nào khớp từ khoá / bộ lọc.</li>
          )}
        </ul>
      ) : (
        folders.length > 0 &&
        !scanningText && (
          <p className="px-3.5 py-4 text-center text-xs text-slate-500">
            {driveReady
              ? 'Bấm "Quét" để tải danh sách file PDF Test Package trong thư mục đã link (quét cả thư mục con).'
              : 'Kết nối lại Google Drive để tự động quét danh sách file PDF trong thư mục đã link.'}
          </p>
        )
      )}

      <p className="border-t border-slate-100 bg-slate-50/70 px-3.5 py-1.5 text-[11px] text-slate-500">
        Chỉ đọc thư mục đã link (không sửa/xoá PDF gốc). Khi nạp từ đây, app đồng bộ bản nhẹ vào <b>Block_B_QC_Sync</b> mà không lưu trùng PDF.
      </p>
    </section>
  );
}
