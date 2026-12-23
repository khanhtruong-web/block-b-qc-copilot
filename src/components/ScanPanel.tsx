'use client';

import { ArrowRight, Camera, Image as ImageIcon, RotateCw, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Swatch } from '@/components/ui-verdict';
import { BoltColour, guessBolt } from '@/data/colour-codes';
import { QrDrawing, TagHit, findTags, foreignIso, parseQr, tagEntries } from '@/lib/find-tag';
import { isoKey } from '@/lib/iso-checks';
import type { IsoSheet } from '@/lib/iso-parser';
import { shrink } from '@/lib/photo';
import type { TestPackData } from '@/types/qc';

export interface ScanTarget {
  iso: string;
  spot: string;
  label: string;
  /** màu bulong phải có tại vị trí đang mở */
  bolt?: BoltColour;
}

interface Props {
  pack: TestPackData;
  sheets: IsoSheet[];
  target?: ScanTarget;
  onOpen: (iso: string, spot?: string) => void;
  onKeep: (iso: string, spot: string, photo: Blob, text: string) => void;
  /** quét được QR trên bản in: same là đúng Rev của gói */
  onPrint: (sheet: IsoSheet, same: boolean) => void;
  onClose: () => void;
}

type Rect = [number, number, number, number];

/** Quét mã QR trên bản in ISO, hoặc chụp tag và nhãn trên ống để mở đúng vị trí trên ISO */
export default function ScanPanel({ pack, sheets, target, onOpen, onKeep, onPrint, onClose }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const bmp = useRef<ImageBitmap | null>(null);
  const file = useRef<Blob | null>(null);
  const job = useRef(0);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [qr, setQr] = useState<QrDrawing | null>(null);
  const [bolt, setBolt] = useState<{ colour: BoltColour | null; note: string; hex: string } | null>(null);
  const [kept, setKept] = useState('');

  const entries = useMemo(() => tagEntries(pack, sheets), [pack, sheets]);
  const hits = useMemo(() => findTags(entries, text), [entries, text]);
  const foreign = useMemo(() => foreignIso(text, sheets), [text, sheets]);
  const match = target ? hits.find((h) => h.iso === target.iso && h.spot === target.spot) : undefined;
  const same = Boolean(match && match.score >= hits[0].score - 0.02);
  const qrSheet = qr ? sheets.find((s) => s.isoDrawing === qr.drawing) : undefined;

  useEffect(
    () => () => {
      job.current++;
      bmp.current?.close();
    },
    []
  );

  /** Ảnh thu về bề ngang màn hình để hiện; chữ vẫn đọc từ ảnh gốc */
  const paint = () => {
    const b = bmp.current;
    const c = canvas.current;
    if (!b || !c) return;
    const k = Math.min(1, 1400 / Math.max(b.width, b.height));
    c.width = Math.round(b.width * k);
    c.height = Math.round(b.height * k);
    c.getContext('2d')?.drawImage(b, 0, 0, c.width, c.height);
    setSize({ w: b.width, h: b.height });
  };

  const load = async (f: Blob) => {
    const mine = ++job.current;
    setError('');
    setQr(null);
    setBolt(null);
    setRect(null);
    setText('');
    setKept('');
    setStatus('Đang mở ảnh…');
    try {
      const b = await createImageBitmap(f, { imageOrientation: 'from-image' });
      if (mine !== job.current) return b.close();
      bmp.current?.close();
      bmp.current = b;
      file.current = f;
      paint();
      setStatus('Đang tìm mã QR…');
      const { readQr } = await import('@/lib/ocr');
      // Không có mã QR hoặc bộ đọc chưa tải về thì vẫn dùng ảnh để đọc chữ như thường
      const codes = await readQr(b).catch(() => []);
      if (mine !== job.current) return;
      const found = codes.map(parseQr).find(Boolean) ?? null;
      setQr(found);
      if (!found && codes[0]) setText(codes[0]);
      setStatus('');
    } catch (e) {
      if (mine !== job.current) return;
      setStatus('');
      setError(`Không mở được ảnh: ${e instanceof Error ? e.message : 'lỗi không rõ'}`);
    }
  };

  const take = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) load(f);
  };

  const turn = async () => {
    const b = bmp.current;
    if (!b) return;
    job.current++;
    const c = document.createElement('canvas');
    c.width = b.height;
    c.height = b.width;
    const g = c.getContext('2d')!;
    g.translate(c.width, 0);
    g.rotate(Math.PI / 2);
    g.drawImage(b, 0, 0);
    bmp.current = await createImageBitmap(c);
    b.close();
    setRect(null);
    setBolt(null);
    setStatus('');
    paint();
  };

  const read = async (r: Rect) => {
    const b = bmp.current;
    if (!b) return;
    const mine = ++job.current;
    setError('');
    setBolt(null);
    setStatus('Đang mở bộ đọc chữ…');
    try {
      const { readLabel } = await import('@/lib/ocr');
      const seen = await readLabel(
        b,
        r,
        (t) => {
          // Đọc ra đúng một số ISO, kể cả của gói khác, cũng là đã chắc
          if (/\b\d{5}-\d{2}\b/.test(t)) return 1;
          const top = findTags(entries, t, 1)[0];
          return !top ? 0 : top.off === 0 && top.key.length >= 7 ? 1 : top.score * 0.9;
        },
        (n, of) => mine === job.current && setStatus(`Đang đọc chữ, lần ${n}/${of}…`),
        () => mine !== job.current
      );
      if (mine !== job.current) return;
      setText(seen);
      setStatus('');
      if (!seen) setError('Không đọc được chữ trong vùng này. Chụp gần và thẳng hơn, hoặc gõ số trên tag vào ô bên dưới.');
    } catch {
      if (mine !== job.current) return;
      setStatus('');
      setError(navigator.onLine ? 'Bộ đọc chữ không chạy được trên máy này. Hãy gõ số trên tag.' : 'Bộ đọc chữ chưa tải về máy. Mở lại mục này một lần khi có mạng; bây giờ hãy gõ số trên tag.');
    }
  };

  const point = (e: React.PointerEvent): { x: number; y: number } => {
    const b = canvas.current!.getBoundingClientRect();
    const k = bmp.current!.width / b.width;
    return { x: Math.max(0, Math.min(bmp.current!.width, (e.clientX - b.left) * k)), y: Math.max(0, Math.min(bmp.current!.height, (e.clientY - b.top) * k)) };
  };

  const sample = (x: number, y: number) => {
    const c = document.createElement('canvas');
    c.width = c.height = 9;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    const half = Math.max(5, bmp.current!.width / 220);
    g.drawImage(bmp.current!, x - half, y - half, half * 2, half * 2, 0, 0, 9, 9);
    const d = g.getImageData(0, 0, 9, 9).data;
    const px = Array.from({ length: 81 }, (_, i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
    const mid = (n: 0 | 1 | 2) => px.map((v) => v[n]).sort((p, q) => p - q)[40];
    const [r, gr, b] = [mid(0), mid(1), mid(2)];
    setBolt({ ...guessBolt(r, gr, b), hex: `rgb(${r},${gr},${b})` });
  };

  const keep = async (iso: string, spot: string, label: string) => {
    if (!file.current) return;
    try {
      onKeep(iso, spot, await shrink(file.current), text);
      setKept(`${iso}|${spot}`);
      setStatus(`Đã lưu ảnh vào ${label}.`);
    } catch {
      setError('Không lưu được ảnh. Kiểm tra bộ nhớ máy.');
    }
  };

  const pct = (r: Rect) => size && { left: `${(r[0] / size.w) * 100}%`, top: `${(r[1] / size.h) * 100}%`, width: `${((r[2] - r[0]) / size.w) * 100}%`, height: `${((r[3] - r[1]) / size.h) * 100}%` };
  const btn = 'relative flex h-13 cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-bold';

  return (
    <div className="fixed inset-0 z-[68] flex flex-col bg-slate-100" role="dialog" aria-modal="true" aria-label="Quét bản in hoặc tag" data-testid="scan-panel">
      <header className="flex items-center bg-slate-900 pl-3 text-white">
        <div className="min-w-0 flex-1 py-2">
          <h2 className="text-base leading-tight font-bold">Quét bản in hoặc tag</h2>
          <p className="truncate text-xs text-slate-300">{target ? `Đang so với ${target.label}` : pack.cover.testPackNo}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-13 w-13 shrink-0 items-center justify-center">
          <X className="h-6 w-6" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto overscroll-contain px-3 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-2 gap-2">
          <label className={`${btn} bg-sky-900 text-white`}>
            <Camera className="h-5 w-5" /> {size ? 'Chụp lại' : 'Chụp ảnh'}
            <input type="file" accept="image/*" capture="environment" onChange={take} className="absolute inset-0 opacity-0" />
          </label>
          <label className={`${btn} border border-slate-400 bg-white`}>
            <ImageIcon className="h-5 w-5" /> Ảnh có sẵn
            <input type="file" accept="image/*" onChange={take} className="absolute inset-0 opacity-0" data-testid="scan-file" />
          </label>
        </div>

        <div className={size ? 'mt-3' : 'hidden'}>
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 text-sm">
              <b>Kéo khung</b> quanh chữ để đọc. <b>Chạm</b> vào bulong để xem màu.
            </p>
            <button type="button" onClick={turn} aria-label="Xoay ảnh" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-400 bg-white">
              <RotateCw className="h-5 w-5" />
            </button>
          </div>
          <div
            className="relative mx-auto mt-2 w-fit touch-none select-none"
            data-testid="scan-photo"
            onPointerDown={(e) => {
              if (!bmp.current) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { ...point(e), moved: false };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d || !bmp.current) return;
              const p = point(e);
              if (!d.moved && Math.hypot(p.x - d.x, p.y - d.y) < bmp.current.width * 0.03) return;
              d.moved = true;
              setRect([Math.min(d.x, p.x), Math.min(d.y, p.y), Math.max(d.x, p.x), Math.max(d.y, p.y)]);
            }}
            onPointerUp={(e) => {
              const d = drag.current;
              drag.current = null;
              if (!d || !bmp.current) return;
              const p = point(e);
              if (d.moved) read([Math.min(d.x, p.x), Math.min(d.y, p.y), Math.max(d.x, p.x), Math.max(d.y, p.y)]);
              else sample(p.x, p.y);
            }}
            onPointerCancel={() => {
              drag.current = null;
            }}
          >
            <canvas ref={canvas} className="block max-h-[46dvh] max-w-full rounded-lg bg-slate-300" />
            {rect && <span className="pointer-events-none absolute border-2 border-orange-500 bg-orange-400/15" style={pct(rect) ?? undefined} />}
          </div>
          {target && file && (
            <button type="button" disabled={kept === `${target.iso}|${target.spot}`} onClick={() => keep(target.iso, target.spot, target.label)} className="mt-2 h-12 w-full rounded-lg border-2 border-sky-900 bg-white text-sm font-bold text-sky-900 disabled:opacity-40">
              Lưu ảnh này vào {target.label}
            </button>
          )}
        </div>

        {bolt && (
          <div className={`mt-2 flex items-center gap-3 rounded-lg border p-2.5 text-sm ${target?.bolt && bolt.colour && bolt.colour.ral !== target.bolt.ral ? 'border-red-700 bg-red-50' : 'border-slate-300 bg-white'}`} data-testid="bolt-guess">
            <Swatch hex={bolt.hex} label="Màu tại điểm vừa chạm" />
            <div className="min-w-0">
              <p className="font-bold">{bolt.colour ? `Gần với màu ${bolt.colour.vi.toLowerCase()} RAL ${bolt.colour.ral}: ${bolt.colour.grade}` : 'Không giống màu bulong nào trong bảng'}</p>
              {target?.bolt && bolt.colour && (bolt.colour.ral === target.bolt.ral ? <p>Đúng màu phải có tại vị trí này.</p> : <p className="font-bold text-red-900">Vị trí này phải là màu {target.bolt.vi.toLowerCase()} RAL {target.bolt.ral} ({target.bolt.grade}).</p>)}
              {bolt.note && <p>{bolt.note}</p>}
              <p className="text-xs text-slate-600">Ánh sáng làm lệch màu. Kết luận theo thẻ RAL và dấu đóng trên bulong.</p>
            </div>
          </div>
        )}

        <label className="mt-3 block text-sm font-bold" htmlFor="scan-text">
          Chữ đọc được, hoặc gõ số trên tag
        </label>
        <input
          id="scan-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="05362-01 FLJ-01, 93422, VB-80044…"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          className="mt-1 h-12 w-full rounded-lg border border-slate-400 bg-white px-3 text-base"
        />

        {status && (
          <p className="mt-2 text-sm font-bold text-sky-900" role="status">
            {status}
          </p>
        )}
        {error && (
          <p className="mt-2 rounded-lg bg-amber-50 p-2.5 text-sm font-bold text-amber-950" role="alert">
            {error}
          </p>
        )}

        {qr && (
          <div className={`mt-2 rounded-lg p-3 text-sm ${qrSheet && qrSheet.rev === qr.rev ? 'bg-emerald-50 text-emerald-950' : 'bg-red-50 text-red-950'}`} data-testid="qr-result">
            <p className="font-bold">
              {!qrSheet
                ? `Bản vẽ ${isoKey(qr.drawing)} Rev ${qr.rev} không nằm trong gói này`
                : qrSheet.rev === qr.rev
                  ? `Bản in ${isoKey(qr.drawing)} Rev ${qr.rev} đúng bản trong gói`
                  : `Bản in là Rev ${qr.rev}, gói test đang dùng Rev ${qrSheet.rev}`}
            </p>
            {qrSheet && qrSheet.rev === qr.rev && (
              <button type="button" onClick={() => onPrint(qrSheet, true)} className="mt-2 min-h-12 w-full rounded-lg bg-emerald-700 px-3 text-base font-bold text-white">
                Ghi bản in đúng Rev, mở ISO
              </button>
            )}
            {qrSheet && qrSheet.rev !== qr.rev && (
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => onPrint(qrSheet, false)} className="min-h-12 flex-1 rounded-lg bg-red-700 px-3 text-base font-bold text-white">
                  Lập punch bản in sai Rev
                </button>
                <button type="button" onClick={() => onOpen(qrSheet.isoDrawing)} className="min-h-12 shrink-0 rounded-lg border-2 border-red-800 px-3 text-base font-bold text-red-900">
                  Mở ISO
                </button>
              </div>
            )}
          </div>
        )}

        {target && text.trim().length > 3 && hits.length > 0 && !status.startsWith('Đang') && (
          <p className={`mt-2 rounded-lg p-3 text-sm font-bold ${!same ? 'bg-red-50 text-red-950' : match!.off === 0 ? 'bg-emerald-50 text-emerald-950' : 'bg-amber-50 text-amber-950'}`} data-testid="target-result">
            {!same
              ? `Tag này giống ${hits[0].label} hơn, không phải ${target.label}. Kiểm lại xem tag có treo nhầm chỗ không.`
              : match!.off === 0
                ? `Tag khớp vị trí đang mở: ${target.label}`
                : `Gần giống ${target.label} nhưng ${match!.off > 0 ? `lệch ${match!.off} ký tự` : 'còn thiếu chữ'}. Đọc lại tag bằng mắt trước khi tick đạt.`}
          </p>
        )}

        {foreign && (
          <p className="mt-2 rounded-lg bg-red-50 p-3 text-sm font-bold text-red-950" data-testid="foreign-iso">
            ISO {foreign} không nằm trong gói này. Kết quả bên dưới, nếu có, chỉ là số gần giống.
          </p>
        )}

        {hits.length > 0 && (
          <ul className="mt-2 divide-y divide-slate-200 rounded-lg border border-slate-300 bg-white" data-testid="scan-hits">
            {hits.map((h: TagHit) => (
              <li key={`${h.iso}${h.spot}${h.key}`} className="flex items-center">
                <button type="button" onClick={() => onOpen(h.iso, h.spot)} className="flex min-h-13 min-w-0 flex-1 items-center gap-2 px-3 py-1.5 text-left text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold break-all text-sky-900">{h.label}</span>
                    <span className="block truncate text-slate-700">
                      {h.kind} · {h.note}
                    </span>
                  </span>
                  <span className={`shrink-0 text-xs font-bold ${h.off === 0 ? 'text-emerald-800' : h.off > 0 ? 'text-amber-800' : 'text-slate-600'}`}>{h.off === 0 ? 'Khớp' : h.off > 0 ? `Lệch ${h.off} ký tự` : 'Khớp một phần'}</span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-sky-900" />
                </button>
                {size && h.spot && (
                  <button type="button" disabled={kept === `${h.iso}|${h.spot}`} onClick={() => keep(h.iso, h.spot!, h.label)} className="h-13 shrink-0 border-l border-slate-200 px-3 text-xs font-bold disabled:opacity-40">
                    Lưu ảnh
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {text.trim().length > 3 && !hits.length && !status && <p className="mt-2 text-sm">Không có vị trí nào trong gói giống chữ này. Kiểm lại số ISO trên tag, hoặc tag thuộc gói khác.</p>}

        {!size && (
          <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm text-slate-800">
            <li>Bản in ISO: chụp góc có mã QR. App mở đúng tờ và cho biết bản in đúng Rev hay đã cũ.</li>
            <li>Nhãn in trên ống, tag support, tag van: chụp gần, thẳng, đủ sáng rồi kéo khung quanh chữ.</li>
            <li>Tag bích viết tay: máy đọc không chắc, gõ Unique No. (ví dụ 05362-01) sẽ nhanh hơn.</li>
            <li>Ảnh chỉ nằm trên máy này, không gửi đi đâu.</li>
          </ul>
        )}
      </div>
    </div>
  );
}
