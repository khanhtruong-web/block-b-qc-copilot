'use client';

import React, { useState } from 'react';
import { Camera, CheckCircle2, X } from 'lucide-react';
import { PunchItem } from '@/types/qc';

interface PunchModalProps {
  open: boolean;
  onClose: () => void;
  packId: string;
  packNo: string;
  inspectorName: string;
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
  onSavePunch: (punch: PunchItem) => void;
}

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 960;
        const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * ratio);
        canvas.height = Math.round(img.height * ratio);
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export default function PunchModal({
  open,
  onClose,
  packId,
  packNo,
  inspectorName,
  initialData,
  onSavePunch,
}: PunchModalProps) {
  const [category, setCategory] = useState<'A' | 'B' | 'C'>('A');
  const [discipline, setDiscipline] = useState<PunchItem['discipline']>(
    initialData?.discipline || 'PIPING'
  );
  const [isoDrawing, setIsoDrawing] = useState(initialData?.isoDrawing || '');
  const [lineNo, setLineNo] = useState(initialData?.lineNo || '');
  const [tagNo, setTagNo] = useState(initialData?.tagNo || '');
  const [title, setTitle] = useState(initialData?.title || '');
  const [description, setDescription] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const id = `PL-${packNo.slice(-8)}-${Date.now().toString().slice(-4)}`;
    onSavePunch({
      id,
      packId,
      packNo,
      clauseId: initialData?.clauseId,
      isoDrawing: isoDrawing.trim(),
      lineNo: lineNo.trim(),
      tagNo: tagNo.trim(),
      sourcePage: initialData?.sourcePage,
      category,
      discipline,
      title: title.trim() || 'Sai khác thực địa cần khắc phục',
      description: description.trim() || 'Ghi nhận trong quá trình Line Check / Re-Instatement',
      specRef: initialData?.specRef,
      photoDataUrl,
      status: 'OPEN',
      createdBy: inspectorName,
      createdAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 sm:items-center">
      <form
        onSubmit={handleSave}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-base font-bold text-red-700">Ghi nhận Punch List Mới</h3>
            <p className="text-xs text-slate-600">
              Gói {packNo} {initialData?.clauseId ? `• Mục ${initialData.clauseId}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 space-y-3">
          {/* Category */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Phân loại Punch (Category)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['A', 'B', 'C'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[44px] rounded-xl border-2 text-xs font-bold ${
                    category === cat
                      ? cat === 'A'
                        ? 'border-red-600 bg-red-600 text-white'
                        : 'border-amber-500 bg-amber-500 text-slate-950'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  Cat {cat} {cat === 'A' ? '(Chặn ký)' : cat === 'B' ? '(Trước RFSU)' : '(Nhỏ)'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Bộ môn</label>
              <select
                value={discipline}
                onChange={(e) => setDiscipline(e.target.value as PunchItem['discipline'])}
                className="h-11 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-semibold"
              >
                <option value="PIPING">Piping / ISO</option>
                <option value="BOLT_FLANGE">Flange / Bolt / Ron</option>
                <option value="SUPPORT">Pipe Support</option>
                <option value="GRE_COATING">GRE Bonding / A12 FP</option>
                <option value="VALVE_INST">Valve / Instrument</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Tag / Van / Joint</label>
              <input
                type="text"
                value={tagNo}
                onChange={(e) => setTagNo(e.target.value)}
                placeholder="VD: FLJ-01 / VW-80057"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Bản vẽ ISO</label>
              <input
                type="text"
                value={isoDrawing}
                onChange={(e) => setIsoDrawing(e.target.value)}
                placeholder="ISO Drawing No."
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Line No.</label>
              <input
                type="text"
                value={lineNo}
                onChange={(e) => setLineNo(e.target.value)}
                placeholder='VD: 10"-FW-80082-A10'
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Tiêu đề lỗi *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Thiếu long-đền phẳng SS316 trên bích GRE / Chưa bọc Flange Cover"
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Mô tả chi tiết & Yêu cầu khắc phục
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả rõ vị trí, hướng khắc phục theo Spec..."
              className="w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
          </div>

          {/* Mobile Camera Capture */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Ảnh chụp hiện trường (Camera điện thoại)
            </label>
            <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-400 bg-slate-50 px-4 py-2 text-sm font-bold text-slate-800">
              <Camera className="h-5 w-5 text-sky-700" />
              {photoDataUrl ? 'Chụp / Chọn lại ảnh khác' : 'Mở Camera chụp ảnh Punch List'}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const compressed = await compressImageFile(file);
                    setPhotoDataUrl(compressed);
                  }
                }}
              />
            </label>
            {photoDataUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={photoDataUrl}
                alt="Punch evidence"
                className="mt-2 max-h-40 w-full rounded-xl border border-slate-300 object-cover"
              />
            )}
          </div>
        </div>

        <div className="mt-4 flex gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700"
          >
            Hủy
          </button>
          <button
            type="submit"
            className="flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 text-sm font-bold text-white"
          >
            <CheckCircle2 className="h-5 w-5" /> Lưu Punch List
          </button>
        </div>
      </form>
    </div>
  );
}
