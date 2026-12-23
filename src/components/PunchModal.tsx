'use client';

import { Camera, Image as ImageIcon, X } from 'lucide-react';
import { useState } from 'react';
import { isoKey } from '@/lib/iso-checks';
import { deviceId } from '@/lib/db';
import { shrink, toDataUrl } from '@/lib/photo';
import { PunchSeed, punchText } from '@/lib/punch-seed';
import { PunchItem, TestPackData } from '@/types/qc';

interface Props {
  pack: TestPackData;
  inspector: string;
  seed: PunchSeed;
  /** wrong: mã các chỗ sai đã chọn, để đánh dấu lỗi vào vị trí trên ISO */
  onSave: (p: PunchItem, wrong: string[]) => void;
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
  ['BOLT_FLANGE', 'Bích, ron, bulong'],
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

const field = 'mt-1 h-12 w-full rounded-lg border border-slate-400 bg-white px-3 text-base font-normal';

export default function PunchModal({ pack, inspector, seed, onSave, onMark, onClose }: Props) {
  const [cat, setCat] = useState<'A' | 'B' | 'C'>('A');
  const [photo, setPhoto] = useState<string>();
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<string[]>(seed.picked ?? []);
  const auto = punchText(seed, picked);
  // Câu tự ghép đổi theo chỗ chọn, cho tới khi người kiểm tự sửa chữ
  const [title, setTitle] = useState<string | null>(null);
  const [need, setNeed] = useState<string | null>(null);
  const parts = seed.title === undefined ? (seed.parts ?? []) : [];
  /** đã bấm lỗi mà chưa chọn chỗ nào thì tính cho mục đầu, để vị trí không bị ghi là chưa kiểm */
  const wrong = () => (picked.length ? picked : (seed.parts ?? []).slice(0, 1).map((x) => x.id));

  const take = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      setPhoto(await toDataUrl(await shrink(f, 1280, 0.75)));
      setError('');
    } catch {
      setError('Máy không đọc được ảnh này. Chụp lại bằng nút “Chụp ảnh”.');
    }
  };

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const v = (k: string) => String(d.get(k) ?? '').trim();
    onSave({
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
    }, wrong());
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/75 sm:items-center" role="dialog" aria-modal="true" aria-label="Lập punch">
      <form onSubmit={submit} className="max-h-[94dvh] w-full max-w-lg overflow-y-auto rounded-t-xl bg-white sm:rounded-xl" data-testid="punch-form">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 pl-4">
          <h2 className="text-lg font-bold">
            Lập punch{seed.clauseId ? ` mục ${seed.clauseId.replace('P02A-', 'P02-A ').replace('P05A-', 'P05-A ')}` : ''}
          </h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-13 w-13 items-center justify-center">
            <X className="h-6 w-6" />
          </button>
        </div>
        <div className="space-y-3 px-4 py-3 text-sm font-bold">
          {parts.length > 1 && (
            <fieldset>
              <legend>{seed.tagNo} sai ở đâu?</legend>
              <div className="mt-1 flex flex-wrap gap-2" data-testid="fault-chips">
                {parts.map((x) => {
                  const on = picked.includes(x.id);
                  return (
                    <button key={x.id} type="button" aria-pressed={on} onClick={() => setPicked((all) => (on ? all.filter((i) => i !== x.id) : [...all, x.id]))} className={`min-h-12 rounded-lg border-2 px-3 py-1 text-base font-bold ${on ? 'border-red-700 bg-red-700 text-white' : 'border-slate-400 bg-white text-slate-900'}`}>
                      {x.chip}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}
          <label className="block">
            Nội dung punch
            <textarea name="title" required rows={2} value={title ?? auto.title} onChange={(e) => setTitle(e.target.value)} placeholder="Chọn chỗ sai ở trên, hoặc tự gõ" className="mt-1 w-full rounded-lg border border-slate-400 p-3 text-base font-normal" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="relative flex h-13 cursor-pointer items-center justify-center gap-2 rounded-lg bg-sky-900 text-white">
              <Camera className="h-5 w-5" /> Chụp ảnh
              <input type="file" accept="image/*" capture="environment" onChange={take} className="absolute inset-0 opacity-0" />
            </label>
            <label className="relative flex h-13 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-400">
              <ImageIcon className="h-5 w-5" /> Chọn ảnh có sẵn
              <input type="file" accept="image/*" onChange={take} className="absolute inset-0 opacity-0" data-testid="punch-photo" />
            </label>
          </div>
          {error && <p className="text-red-800">{error}</p>}
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="Ảnh hiện trường" className="max-h-52 rounded-lg" />
          )}
          <fieldset>
            <legend>Mức punch</legend>
            <div className="mt-1 grid grid-cols-3 gap-2">
              {(
                [
                  ['A', 'Trước pre-com'],
                  ['B', 'Trước NOMC'],
                  ['C', 'Trước NOMA'],
                ] as const
              ).map(([c, l]) => (
                <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)} className={`h-14 rounded-lg border-2 leading-tight ${cat === c ? (c === 'A' ? 'border-red-700 bg-red-700 text-white' : 'border-slate-800 bg-slate-800 text-white') : 'border-slate-300'}`}>
                  {c}
                  <span className="block text-xs font-normal">{l}</span>
                </button>
              ))}
            </div>
            <p className="mt-1.5 font-normal text-slate-700">{CAT_HELP[cat]}</p>
          </fieldset>
          <label className="block">
            Yêu cầu nhà thầu làm gì
            <textarea name="description" rows={3} value={need ?? auto.description} onChange={(e) => setNeed(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-400 p-3 text-base font-normal" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              ISO
              <select name="iso" defaultValue={seed.isoDrawing ?? ''} className={field}>
                <option value="">Không gắn ISO</option>
                {pack.isos.map((i) => (
                  <option key={i.isoDrawing} value={i.isoDrawing}>
                    {isoKey(i.isoDrawing)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              Tag
              <input name="tag" defaultValue={seed.tagNo} className={field} />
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
        <div className="sticky bottom-0 flex gap-2 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          {onMark && seed.spotId && (
            <button type="button" onClick={() => onMark(wrong())} className="h-14 shrink-0 rounded-lg border-2 border-red-700 px-3 text-sm leading-tight font-bold text-red-800">
              Chỉ đánh
              <br />
              dấu lỗi
            </button>
          )}
          <button type="submit" className="h-14 min-w-0 flex-1 rounded-lg bg-red-700 text-base font-bold text-white">
            Lưu punch
          </button>
        </div>
      </form>
    </div>
  );
}
