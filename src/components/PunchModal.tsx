'use client';

import { Camera, ImagePlus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import TimestampCameraModal from '@/components/TimestampCameraModal';
import { deviceId } from '@/lib/db';
import { Phase, isoKey } from '@/lib/iso-checks';
import { stampPhoto, toDataUrl } from '@/lib/photo';
import { PunchSeed, punchText } from '@/lib/punch-seed';
import { PunchItem, TestPackData } from '@/types/qc';

interface Props {
  pack: TestPackData;
  inspector: string;
  companyName: string;
  phase: Phase;
  seed: PunchSeed;
  /** wrong: mã các chỗ sai đã chọn, để đánh dấu lỗi vào vị trí trên ISO; photoBlob: ảnh mới chụp/tải để lưu luôn vào vị trí trên ISO */
  onSave: (p: PunchItem, wrong: string[], photo?: { blob: Blob; note: string }) => void;
  /** chỉ đánh dấu lỗi, lập punch sau */
  onMark?: (wrong: string[]) => void;
  onClose: () => void;
}

/** PL-80-04-1223-134512: đọc được, và hai máy không trùng số khi gộp */
function punchNo(packNo: string): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const d = new Date();
  const sub = packNo.match(/\d{2}-\d{2}/)?.[0] ?? packNo.slice(0, 8);
  return `PL-${sub}-${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}${deviceId().slice(0, 2).toUpperCase()}`;
}

const DISCIPLINES: [PunchItem['discipline'], string][] = [
  ['PIPING', 'Ống, spool, mối nối'],
  ['BOLT_FLANGE', 'Flange, gasket, bulong'],
  ['SUPPORT', 'Support'],
  ['GRE_COATING', 'Dán GRE, chống cháy'],
  ['VALVE_INST', 'Van, thiết bị'],
];

/** Phân loại theo PQ-CPP0-CMS-PCD-MPC-50002-00 (Punch List Management Procedure) */
const CAT_HELP: Record<'A' | 'B' | 'C', string> = {
  A: 'Chưa xong thì không vào pre-commissioning được. Phải đóng trước CSSC.',
  B: 'Hệ thống chưa vận hành được nếu còn lỗi này. Phải đóng trước NOMC.',
  C: 'Dặm sơn, thiếu tag, bảo ôn, hồ sơ. Phải đóng trước NOMA.',
};

const field = 'mt-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal';

export default function PunchModal({ pack, inspector, companyName, phase, seed, onSave, onMark, onClose }: Props) {
  const [cat, setCat] = useState<'A' | 'B' | 'C'>(seed.category ?? 'A');
  const [photo, setPhoto] = useState<string | undefined>(seed.photoDataUrl);
  const [freshPhoto, setFreshPhoto] = useState<{ blob: Blob; note: string } | undefined>(undefined);
  const [photoNote, setPhotoNote] = useState('');
  const [burnStamp, setBurnStamp] = useState(true);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<string[]>(seed.picked ?? []);
  const [isoValue, setIsoValue] = useState(seed.isoDrawing ?? '');
  const [tagValue, setTagValue] = useState(seed.tagNo ?? '');
  const auto = punchText(seed, picked);
  // Câu tự ghép đổi theo chỗ chọn, cho tới khi người kiểm tự sửa chữ
  const [title, setTitle] = useState<string | null>(null);
  const [need, setNeed] = useState<string | null>(null);
  const parts = seed.title === undefined ? (seed.parts ?? []) : [];
  /** đã bấm lỗi mà chưa chọn chỗ nào thì tính cho mục đầu, để vị trí không bị ghi là chưa kiểm */
  const wrong = () => (picked.length ? picked : (seed.parts ?? []).slice(0, 1).map((x) => x.id));

  const currentTitle = (title ?? auto.title).trim();
  const locationLine = [
    isoValue ? `ISO ${isoKey(isoValue)}` : pack.cover.testPackNo,
    tagValue.trim() || undefined,
    phase === 'P02' ? 'P02-A' : 'P05-A',
  ]
    .filter(Boolean)
    .join(' · ');

  const uploadFromDevice = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const stampNote = photoNote.trim() || currentTitle;
      const dt = f.lastModified ? new Date(f.lastModified) : new Date();
      const { blob } = await stampPhoto(
        f,
        {
          capturedAt: dt,
          projectLine: `Block B - EPC#1 · ${pack.cover.testPackNo}`,
          locationLine,
          punchCat: cat,
          teamLine: companyName || 'CPP PIPING TEAM',
          inspector: inspector || undefined,
          note: stampNote || undefined,
        },
        { maxSide: 1920, quality: 0.88, burnStamp }
      );
      setPhoto(await toDataUrl(blob));
      setFreshPhoto({ blob, note: stampNote });
      setError('');
    } catch {
      setError('Máy không đọc được ảnh này. Thử chụp bằng "Chụp live" hoặc chọn ảnh JPG/PNG khác.');
    }
  };

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const v = (k: string) => String(d.get(k) ?? '').trim();
    onSave(
      {
        id: punchNo(pack.cover.testPackNo),
        packId: pack.id,
        packNo: pack.cover.testPackNo,
        clauseId: seed.clauseId,
        isoDrawing: v('iso'),
        lineNo: seed.lineNo ?? '',
        tagNo: v('tag'),
        sourcePage: seed.sourcePage,
        category: cat,
        discipline: v('discipline') as PunchItem['discipline'],
        title: v('title'),
        description: v('description'),
        specRef: seed.specRef,
        photoDataUrl: photo,
        status: 'OPEN',
        createdBy: inspector,
        createdAt: new Date().toISOString(),
      },
      wrong(),
      freshPhoto
    );
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/75 sm:items-center" role="dialog" aria-modal="true" aria-label="Lập punch">
      <form onSubmit={submit} className="max-h-[94dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl" data-testid="punch-form">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-800 bg-[#0B1528] py-2 pr-2 pl-4 text-white">
          <div className="min-w-0">
            <h2 className="truncate text-[16px] font-bold">
              Lập punch{seed.clauseId ? ` mục ${seed.clauseId.replace('P02A-', 'P02-A ').replace('P05A-', 'P05-A ')}` : ''}
            </h2>
            <p className="truncate text-[11px] text-amber-300">{locationLine}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-200 hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 px-4 py-3 text-xs font-bold text-slate-800">
          {parts.length > 1 && (
            <fieldset>
              <legend className="text-slate-700">{seed.tagNo} sai ở đâu?</legend>
              <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="fault-chips">
                {parts.map((x) => {
                  const on = picked.includes(x.id);
                  return (
                    <button
                      key={x.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setPicked((all) => (on ? all.filter((i) => i !== x.id) : [...all, x.id]))}
                      className={`min-h-10 rounded-xl border-2 px-3 py-1 text-xs font-bold ${
                        on ? 'border-rose-700 bg-rose-700 text-white' : 'border-slate-300 bg-white text-slate-900'
                      }`}
                    >
                      {x.chip}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          <fieldset>
            <legend className="text-slate-700">Mức punch (sẽ đóng dấu trực tiếp lên ảnh)</legend>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {(
                [
                  ['A', 'Trước pre-com'],
                  ['B', 'Trước NOMC'],
                  ['C', 'Trước NOMA'],
                ] as const
              ).map(([c, l]) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={cat === c}
                  data-testid={`punch-cat-${c}`}
                  onClick={() => setCat(c)}
                  className={`h-13 rounded-xl border-2 leading-tight transition ${
                    cat === c
                      ? c === 'A'
                        ? 'border-rose-700 bg-rose-700 text-white'
                        : c === 'B'
                          ? 'border-amber-600 bg-amber-500 text-slate-950'
                          : 'border-sky-700 bg-sky-700 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  <span className="text-sm font-bold">Cat {c}</span>
                  <span className="block text-[10px] font-normal opacity-90">{l}</span>
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] font-normal text-slate-600">{CAT_HELP[cat]}</p>
          </fieldset>

          <label className="block">
            Nội dung punch
            <textarea
              name="title"
              required
              rows={2}
              value={title ?? auto.title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Chọn chỗ sai ở trên, hoặc tự gõ"
              className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm font-normal"
            />
          </label>

          {/* Khối ảnh hiện trường: Chụp Live Timestamp Cam + Tải từ máy tính / điện thoại + Note đóng dấu */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">Ảnh bằng chứng hiện trường</span>
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                <input type="checkbox" checked={burnStamp} onChange={(e) => setBurnStamp(e.target.checked)} className="h-3.5 w-3.5 accent-[#0F1E3A]" />
                Đóng dấu giờ · vị trí · Cat {cat}
              </label>
            </div>

            <input
              value={photoNote}
              onChange={(e) => setPhotoNote(e.target.value)}
              data-testid="punch-photo-note"
              placeholder="Ghi chú in lên ảnh (để trống sẽ tự lấy Nội dung punch)..."
              className="mt-2 h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-normal"
            />

            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                data-testid="punch-live-cam-btn"
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#0F1E3A] px-2.5 text-xs font-bold text-white shadow-xs active:scale-[0.99]"
              >
                <Camera className="h-4 w-4 text-amber-400" /> Chụp live (Timestamp)
              </button>
              <label className="relative flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 active:bg-slate-100">
                <ImagePlus className="h-4 w-4 text-sky-700" /> Tải từ máy / Thư viện
                <input type="file" accept="image/*" onChange={uploadFromDevice} className="absolute inset-0 opacity-0" data-testid="punch-photo" />
              </label>
            </div>

            {error && <p className="mt-1.5 text-xs text-rose-700">{error}</p>}
            {photo && (
              <div className="relative mt-2.5 overflow-hidden rounded-xl border border-slate-300 bg-slate-950">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo} alt="Ảnh hiện trường" className="mx-auto max-h-60 w-full object-contain" data-testid="punch-photo-preview" />
                <button
                  type="button"
                  onClick={() => {
                    setPhoto(undefined);
                    setFreshPhoto(undefined);
                  }}
                  aria-label="Xoá ảnh punch"
                  className="absolute top-2 right-2 flex h-8 items-center gap-1 rounded-lg bg-slate-950/80 px-2 text-[11px] font-bold text-white hover:bg-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Xoá ảnh
                </button>
              </div>
            )}
          </div>

          <label className="block">
            Yêu cầu nhà thầu khắc phục
            <textarea
              name="description"
              rows={2}
              value={need ?? auto.description}
              onChange={(e) => setNeed(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm font-normal"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              ISO
              <select name="iso" value={isoValue} onChange={(e) => setIsoValue(e.target.value)} className={field}>
                <option value="">Không gắn ISO</option>
                {pack.isos.map((i) => (
                  <option key={i.isoDrawing} value={i.isoDrawing}>
                    {isoKey(i.isoDrawing)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              Vị trí / Tag
              <input name="tag" value={tagValue} onChange={(e) => setTagValue(e.target.value)} className={field} />
            </label>
          </div>

          <label className="block">
            Bộ môn
            <select name="discipline" defaultValue={seed.discipline ?? 'PIPING'} className={field}>
              {DISCIPLINES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="sticky bottom-0 flex gap-2 border-t border-slate-200 bg-white px-4 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))]">
          {onMark && seed.spotId && (
            <button type="button" onClick={() => onMark(wrong())} className="h-12 shrink-0 rounded-xl border-2 border-rose-700 px-3 text-xs leading-tight font-bold text-rose-800">
              Chỉ đánh
              <br />
              dấu lỗi
            </button>
          )}
          <button type="submit" className="h-12 min-w-0 flex-1 rounded-xl bg-rose-700 text-sm font-bold text-white shadow-sm">
            Lưu punch (Cat {cat})
          </button>
        </div>
      </form>

      {cameraOpen && (
        <TimestampCameraModal
          single
          projectLine={`Block B - EPC#1 · ${pack.cover.testPackNo}`}
          locationLine={locationLine}
          teamLine={companyName || 'CPP PIPING TEAM'}
          inspector={inspector}
          defaultPunchCat={cat}
          defaultNote={photoNote.trim() || currentTitle}
          onSave={(shots) => {
            const first = shots[0];
            setCameraOpen(false);
            if (!first) return;
            if (first.punchCat) setCat(first.punchCat);
            if (first.note) setPhotoNote(first.note);
            setFreshPhoto({ blob: first.blob, note: first.note });
            toDataUrl(first.blob)
              .then((url) => {
                setPhoto(url);
                setError('');
              })
              .catch(() => setError('Không đọc được ảnh vừa chụp.'));
          }}
          onClose={() => setCameraOpen(false)}
        />
      )}
    </div>
  );
}
