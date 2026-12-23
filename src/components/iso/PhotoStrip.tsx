'use client';

import { ImagePlus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PhotoInfo, getPhotoBlob } from '@/lib/db';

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
    <button type="button" onClick={() => onOpen(url)} aria-label={`Xem ảnh chụp lúc ${new Date(photo.at).toLocaleString('vi-VN')}`} className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-400 bg-slate-200">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt="" className="h-full w-full object-cover" />}
    </button>
  );
}

/** Ảnh hiện trường gắn vào vị trí đang mở */
export default function PhotoStrip({ title = 'Ảnh hiện trường', photos, onPhoto, onDelete }: { title?: string; photos: PhotoInfo[]; onPhoto: (f: File) => void; onDelete: (id: string) => void }) {
  const [open, setOpen] = useState<{ photo: PhotoInfo; url: string } | null>(null);
  return (
    <section className="mt-3">
      <h3 className="text-sm font-bold text-slate-950">
        {title}
        {photos.length ? ` (${photos.length})` : ''}
      </h3>
      <div className="mt-1 flex gap-2 overflow-x-auto pb-1">
        <label className="relative flex h-16 w-24 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-500 text-xs font-bold text-slate-800">
          <ImagePlus className="h-5 w-5" /> Chụp ảnh
          <input
            type="file"
            accept="image/*"
            capture="environment"
            data-testid="spot-photo"
            className="absolute inset-0 opacity-0"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) onPhoto(f);
            }}
          />
        </label>
        {photos.map((p) => (
          <Shot key={p.id} photo={p} onOpen={(url) => setOpen({ photo: p, url })} />
        ))}
      </div>
      {open && (
        <div className="fixed inset-0 z-[80] flex flex-col bg-slate-950 text-white" role="dialog" aria-modal="true" aria-label={title}>
          <div className="flex items-center pl-3">
            <p className="min-w-0 flex-1 truncate text-sm">
              {open.photo.by || 'Chưa ghi tên'} · {new Date(open.photo.at).toLocaleString('vi-VN')}
            </p>
            <button
              type="button"
              aria-label="Xoá ảnh"
              onClick={() => {
                if (!window.confirm('Xoá ảnh này? Không khôi phục được.')) return;
                onDelete(open.photo.id);
                setOpen(null);
              }}
              className="flex h-13 w-13 items-center justify-center"
            >
              <Trash2 className="h-5 w-5" />
            </button>
            <button type="button" aria-label="Đóng ảnh" onClick={() => setOpen(null)} className="flex h-13 w-13 items-center justify-center">
              <X className="h-6 w-6" />
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={open.url} alt={title} className="min-h-0 flex-1 object-contain" />
          {open.photo.text && <p className="p-3 text-sm break-words">{open.photo.text}</p>}
        </div>
      )}
    </section>
  );
}
