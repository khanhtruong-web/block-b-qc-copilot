'use client';

import { Camera, Download, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PhotoInfo, getPhotoBlob } from '@/lib/db';

const CAT_PILL: Record<'A' | 'B' | 'C', string> = {
  A: 'bg-rose-600 text-white',
  B: 'bg-amber-500 text-slate-950',
  C: 'bg-sky-600 text-white',
};

function Shot({ photo, onOpen }: { photo: PhotoInfo; onOpen: (url: string) => void }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let dead = false;
    let made = '';
    getPhotoBlob(photo.id)
      .then((b) => {
        if (dead || !b) return;
        made = URL.createObjectURL(b);
        setUrl(made);
      })
      .catch(() => undefined);
    return () => {
      dead = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [photo.id]);

  return (
    <button
      type="button"
      onClick={() => onOpen(url)}
      data-testid="saved-photo-thumb"
      aria-label={`Xem ảnh chụp lúc ${new Date(photo.at).toLocaleString('vi-VN')}`}
      className="relative h-18 w-22 shrink-0 overflow-hidden rounded-xl border border-slate-300 bg-slate-900 shadow-xs"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt="" className="h-full w-full object-cover" />}
      {photo.punchCat && (
        <span className={`absolute top-1 left-1 rounded px-1 py-0.5 text-[9px] leading-none font-bold ${CAT_PILL[photo.punchCat]}`}>
          Cat {photo.punchCat}
        </span>
      )}
      {photo.text && (
        <span className="absolute inset-x-0 bottom-0 truncate bg-slate-950/75 px-1 py-0.5 text-left text-[9px] text-white">
          {photo.text}
        </span>
      )}
    </button>
  );
}

/** Ảnh hiện trường gắn vào đúng vị trí đang mở trên ISO */
export default function PhotoStrip({
  title = 'Ảnh hiện trường',
  photos,
  onOpenCamera,
  onUpdate,
  onDelete,
}: {
  title?: string;
  photos: PhotoInfo[];
  onOpenCamera: () => void;
  onUpdate?: (id: string, patch: { text?: string; punchCat?: 'A' | 'B' | 'C' }) => void;
  onDelete: (id: string) => void;
}) {
  const [open, setOpen] = useState<{ photo: PhotoInfo; url: string } | null>(null);
  const [editText, setEditText] = useState('');
  const [editCat, setEditCat] = useState<'A' | 'B' | 'C' | undefined>(undefined);

  const openPhoto = (photo: PhotoInfo, url: string) => {
    setOpen({ photo, url });
    setEditText(photo.text ?? '');
    setEditCat(photo.punchCat);
  };

  const saveMeta = () => {
    if (!open || !onUpdate) return;
    onUpdate(open.photo.id, { text: editText.trim(), punchCat: editCat });
    setOpen((cur) => (cur ? { ...cur, photo: { ...cur.photo, text: editText.trim(), punchCat: editCat } } : null));
  };

  return (
    <section className="mt-3" data-testid="photo-strip">
      <h3 className="text-xs font-bold tracking-wide text-slate-700 uppercase">
        {title}
        {photos.length ? ` (${photos.length})` : ''}
      </h3>
      <div className="mt-1.5 flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={onOpenCamera}
          data-testid="photo-strip-add"
          className="flex h-18 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-sky-400 bg-sky-50/50 text-[11px] font-bold text-[#0F1E3A] active:bg-sky-100"
        >
          <Camera className="h-5 w-5 text-sky-800" /> Chụp / Tải ảnh
        </button>
        {photos.map((p) => (
          <Shot key={p.id} photo={p} onOpen={(url) => openPhoto(p, url)} />
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-[80] flex flex-col bg-[#060B14] text-white" role="dialog" aria-modal="true" aria-label={title} data-testid="photo-lightbox">
          <div className="flex items-center gap-1 border-b border-slate-800 bg-[#070D19] px-3 pt-[max(6px,env(safe-area-inset-top))] pb-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-white">
                {open.photo.by || 'Chưa ghi tên'} · {new Date(open.photo.at).toLocaleString('vi-VN')}
              </p>
              {open.photo.punchCat && (
                <span className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${CAT_PILL[open.photo.punchCat]}`}>
                  PUNCH CAT {open.photo.punchCat}
                  {open.photo.punchId ? ` · ${open.photo.punchId}` : ''}
                </span>
              )}
            </div>
            <a
              href={open.url}
              download={`QC_${open.photo.iso}_${open.photo.spotId}.jpg`}
              aria-label="Tải ảnh về máy"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 hover:bg-slate-800"
            >
              <Download className="h-5 w-5" />
            </a>
            <button
              type="button"
              aria-label="Xoá ảnh"
              onClick={() => {
                if (!window.confirm('Xoá ảnh này? Không khôi phục được.')) return;
                onDelete(open.photo.id);
                setOpen(null);
              }}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-rose-400 hover:bg-slate-800"
            >
              <Trash2 className="h-5 w-5" />
            </button>
            <button type="button" aria-label="Đóng ảnh" onClick={() => setOpen(null)} className="flex h-10 w-10 items-center justify-center rounded-lg text-white hover:bg-slate-800">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex min-h-0 flex-1 items-center justify-center p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={open.url} alt={title} className="max-h-full max-w-full object-contain" />
          </div>

          <div className="space-y-2 border-t border-slate-800 bg-[#070D19] px-3 py-2.5 pb-[max(12px,env(safe-area-inset-bottom))]">
            {onUpdate ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-400">Loại ảnh:</span>
                  <button
                    type="button"
                    onClick={() => setEditCat(undefined)}
                    className={`h-7 rounded-lg border px-2 text-[11px] font-bold ${
                      !editCat ? 'border-emerald-500 bg-emerald-600 text-white' : 'border-slate-700 text-slate-300'
                    }`}
                  >
                    Hiện trường
                  </button>
                  {(['A', 'B', 'C'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setEditCat(editCat === c ? undefined : c)}
                      className={`h-7 rounded-lg border px-2 text-[11px] font-bold ${
                        editCat === c ? CAT_PILL[c] : 'border-slate-700 text-slate-300'
                      }`}
                    >
                      Punch Cat {c}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    placeholder="Ghi chú ảnh..."
                    className="h-9 min-w-0 flex-1 rounded-xl border border-slate-700 bg-[#0E1726] px-3 text-xs text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={saveMeta}
                    className="h-9 shrink-0 rounded-xl bg-amber-400 px-3 text-xs font-bold text-slate-950"
                  >
                    Lưu note
                  </button>
                </div>
              </>
            ) : (
              open.photo.text && <p className="text-xs break-words text-slate-200">{open.photo.text}</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
