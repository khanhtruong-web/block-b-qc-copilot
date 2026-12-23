'use client';

import { Camera, Check, ImagePlus, MapPin, RefreshCw, Smartphone, TriangleAlert, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PhotoStamp, formatStampClock, stampPhoto } from '@/lib/photo';

export interface CapturedPhoto {
  blob: Blob;
  note: string;
  punchCat?: 'A' | 'B' | 'C';
  width: number;
  height: number;
}

interface SessionShot extends CapturedPhoto {
  id: string;
  previewUrl: string;
}

interface Props {
  /** Ngữ cảnh hiển thị & đóng dấu lên ảnh */
  projectLine: string;
  locationLine: string;
  teamLine: string;
  inspector: string;
  /** Mặc định chọn loại Punch (khi mở từ form Lập Punch) */
  defaultPunchCat?: 'A' | 'B' | 'C';
  defaultNote?: string;
  /** Cho phép bấm "Lưu & Lập Punch" ngay sau khi chụp ảnh từ vị trí trên ISO */
  allowCreatePunch?: boolean;
  /** Chỉ cần 1 ảnh (VD: form Punch) hay nhiều ảnh liên tiếp */
  single?: boolean;
  onSave: (shots: CapturedPhoto[]) => void;
  onSaveAndPunch?: (shots: CapturedPhoto[], punchCat: 'A' | 'B' | 'C', note: string) => void;
  onClose: () => void;
}

const CAT_BADGE: Record<'A' | 'B' | 'C', string> = {
  A: 'bg-rose-600 text-white border-rose-500',
  B: 'bg-amber-500 text-slate-950 border-amber-400',
  C: 'bg-sky-600 text-white border-sky-500',
};

/**
 * Timestamp Camera (In-App):
 *  - Kết nối camera trực tiếp trên điện thoại / máy tính (Full Sensor, không cắt méo khung hình)
 *  - Hỗ trợ Native 12MP+ Cam (mở camera gốc HDR của điện thoại) và Tải ảnh từ máy tính / thư viện
 *  - Tự động đóng dấu giờ/ngày, GPS, Test Pack, ISO/Vị trí, loại Punch (Cat A/B/C), đội & ghi chú lên ảnh
 */
export default function TimestampCameraModal(p: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [res, setRes] = useState<{ w: number; h: number } | null>(null);
  const [camState, setCamState] = useState<'loading' | 'live' | 'unavailable'>('loading');
  const [camError, setCamError] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [gps, setGps] = useState('');
  const [note, setNote] = useState(p.defaultNote ?? '');
  const [punchCat, setPunchCat] = useState<'A' | 'B' | 'C' | undefined>(p.defaultPunchCat);
  const [burnStamp, setBurnStamp] = useState(true);
  const [shots, setShots] = useState<SessionShot[]>([]);
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(false);

  const shotsRef = useRef<SessionShot[]>([]);
  useEffect(() => {
    shotsRef.current = shots;
  }, [shots]);

  // Thu hồi object URL khi đóng modal
  useEffect(() => {
    return () => {
      for (const s of shotsRef.current) URL.revokeObjectURL(s.previewUrl);
    };
  }, []);

  // Cập nhật đồng hồ sống mỗi giây
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Lấy toạ độ GPS nhẹ (không chặn chụp nếu chưa cấp quyền)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    let dead = false;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (dead) return;
        const { latitude, longitude, accuracy } = pos.coords;
        setGps(`GPS ${latitude.toFixed(5)}, ${longitude.toFixed(5)} ±${Math.round(accuracy)}m`);
      },
      () => undefined,
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 60_000 }
    );
    return () => {
      dead = true;
    };
  }, []);

  // Kết nối live camera stream độ phân giải tối đa của cảm biến
  useEffect(() => {
    let dead = false;
    const stopStream = () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };

    const start = async () => {
      stopStream();
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        if (!dead) {
          setCamState('unavailable');
          setCamError('Trình duyệt không hỗ trợ camera trực tiếp. Dùng nút "Native 12MP+ Cam" hoặc "Tải ảnh từ máy".');
        }
        return;
      }
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facing },
              width: { ideal: 3840 },
              height: { ideal: 2160 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        if (dead) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          await v.play().catch(() => undefined);
          if (!dead && v.videoWidth && v.videoHeight) {
            setRes({ w: v.videoWidth, h: v.videoHeight });
          }
        }
        if (!dead) {
          setCamState('live');
          setCamError('');
        }
      } catch (e) {
        if (!dead) {
          setCamState('unavailable');
          setCamError(
            e instanceof Error && e.name === 'NotAllowedError'
              ? 'Chưa cấp quyền máy ảnh. Bạn vẫn có thể chụp bằng "Native 12MP+ Cam" hoặc tải ảnh từ máy.'
              : 'Không tìm thấy máy ảnh trực tiếp trên thiết bị này. Bạn có thể tải ảnh từ máy tính hoặc điện thoại.'
          );
        }
      }
    };

    start();
    return () => {
      dead = true;
      stopStream();
    };
  }, [facing]);

  const buildStamp = useCallback(
    (capturedAt = new Date()): PhotoStamp => ({
      capturedAt,
      gps: gps || undefined,
      projectLine: p.projectLine,
      locationLine: p.locationLine,
      punchCat,
      teamLine: p.teamLine,
      inspector: p.inspector || undefined,
      note: note.trim() || undefined,
    }),
    [gps, p.projectLine, p.locationLine, punchCat, p.teamLine, p.inspector, note]
  );

  const pushShot = useCallback(
    (shot: CapturedPhoto) => {
      const url = URL.createObjectURL(shot.blob);
      const item: SessionShot = { ...shot, id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, previewUrl: url };
      setShots((prev) => {
        if (p.single) {
          for (const old of prev) URL.revokeObjectURL(old.previewUrl);
          return [item];
        }
        return [...prev, item];
      });
      setPreviewIdx(null);
    },
    [p.single]
  );

  const snapLive = async () => {
    const v = videoRef.current;
    if (!v || camState !== 'live' || busy) return;
    setBusy(true);
    setFlash(true);
    window.setTimeout(() => setFlash(false), 180);
    try {
      const { blob, width, height } = await stampPhoto(v, buildStamp(new Date()), {
        maxSide: 2048,
        quality: 0.9,
        burnStamp,
      });
      pushShot({ blob, note: note.trim(), punchCat, width, height });
    } catch (e) {
      setCamError(e instanceof Error ? e.message : 'Không chụp được ảnh.');
    } finally {
      setBusy(false);
    }
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length || busy) return;
    setBusy(true);
    try {
      const list = p.single ? [files[0]] : Array.from(files);
      for (const f of list) {
        const dt = f.lastModified ? new Date(f.lastModified) : new Date();
        const { blob, width, height } = await stampPhoto(f, buildStamp(dt), {
          maxSide: 2048,
          quality: 0.9,
          burnStamp,
        });
        pushShot({ blob, note: note.trim(), punchCat, width, height });
      }
      setCamError('');
    } catch {
      setCamError('Không đọc được file ảnh vừa chọn. Hãy thử ảnh JPG/PNG khác.');
    } finally {
      setBusy(false);
    }
  };

  const removeShot = (idx: number) => {
    setShots((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
    setPreviewIdx(null);
  };

  const finish = () => {
    if (!shots.length) return;
    p.onSave(shots.map(({ blob, note: n, punchCat: c, width, height }) => ({ blob, note: n, punchCat: c, width, height })));
  };

  const finishAndPunch = () => {
    if (!shots.length || !p.onSaveAndPunch) return;
    const cat = punchCat ?? shots.find((s) => s.punchCat)?.punchCat ?? 'A';
    p.onSaveAndPunch(
      shots.map(({ blob, note: n, punchCat: c, width, height }) => ({ blob, note: n, punchCat: c ?? cat, width, height })),
      cat,
      note.trim() || shots[shots.length - 1]?.note || ''
    );
  };

  const { time, dateStr } = formatStampClock(now);
  const viewing = previewIdx !== null ? shots[previewIdx] : null;

  return (
    <div
      className="fixed inset-0 z-[85] flex flex-col bg-[#060B14] text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Timestamp Camera"
      data-testid="timestamp-camera-modal"
    >
      {/* Hidden inputs: Native camera (capture) & PC/Phone file picker (no capture) */}
      <input
        ref={nativeInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        data-testid="camera-native-input"
        onChange={(e) => {
          handleFiles(e.target.files).catch(() => undefined);
          e.target.value = '';
        }}
      />
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        multiple={!p.single}
        hidden
        data-testid="camera-upload-input"
        onChange={(e) => {
          handleFiles(e.target.files).catch(() => undefined);
          e.target.value = '';
        }}
      />

      {/* Thanh tiêu đề trên cùng giống Timestamp Camera (In-App) */}
      <header className="flex items-center justify-between gap-2 border-b border-slate-800/80 bg-[#070D19] px-2.5 pt-[max(8px,env(safe-area-inset-top))] pb-2">
        <button
          type="button"
          onClick={p.onClose}
          aria-label="Đóng camera"
          data-testid="camera-close-btn"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-200 hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-1.5">
          <span className="truncate text-xs font-bold text-white sm:text-sm">Timestamp Camera (In-App)</span>
          <span className="rounded-md bg-emerald-900/90 px-2 py-0.5 text-[11px] font-bold text-emerald-300 tabular-nums">
            {camState === 'live' && res
              ? `Full Sensor (${res.w}×${res.h})`
              : camState === 'loading'
                ? 'Đang mở camera...'
                : 'Tải ảnh / Camera máy'}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => nativeInputRef.current?.click()}
            data-testid="camera-native-btn"
            className="flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-bold text-slate-100 hover:bg-slate-800"
            title="Mở ứng dụng camera gốc của điện thoại (12MP+ HDR)"
          >
            <Smartphone className="h-3.5 w-3.5 text-amber-400" aria-hidden />
            <span className="hidden min-[400px]:inline">Native 12MP+ Cam</span>
          </button>
          <button
            type="button"
            onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
            aria-label="Đổi camera trước/sau"
            title="Đổi camera trước / sau"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Khung ngắm live (object-contain giữ đúng khung hình 100%, không cắt méo) */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#060B14]">
        {viewing ? (
          <div className="relative flex h-full w-full items-center justify-center bg-black p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={viewing.previewUrl} alt="Ảnh vừa chụp" className="max-h-full max-w-full object-contain" />
            <div className="absolute top-3 left-3 flex items-center gap-2 rounded-xl bg-slate-950/85 px-3 py-1.5 text-xs font-bold">
              <span>
                Xem lại ảnh #{(previewIdx ?? 0) + 1} · {viewing.width}×{viewing.height}px
              </span>
              <button
                type="button"
                onClick={() => setPreviewIdx(null)}
                className="rounded-md bg-amber-400 px-2 py-0.5 text-slate-950"
              >
                Quay lại camera
              </button>
            </div>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (v.videoWidth && v.videoHeight) setRes({ w: v.videoWidth, h: v.videoHeight });
              }}
              onResize={(e) => {
                const v = e.currentTarget;
                if (v.videoWidth && v.videoHeight) setRes({ w: v.videoWidth, h: v.videoHeight });
              }}
              className={`h-full w-full object-contain ${camState === 'live' ? 'block' : 'hidden'}`}
            />

            {camState !== 'live' && (
              <div className="mx-4 mb-24 max-w-md rounded-2xl border border-slate-800 bg-[#0B1528] p-5 text-center shadow-xl">
                <Camera className="mx-auto h-10 w-10 text-amber-400" aria-hidden />
                <p className="mt-2.5 text-sm font-bold text-white">
                  {camState === 'loading' ? 'Đang kết nối máy ảnh...' : 'Chụp bằng máy ảnh hoặc tải ảnh lên'}
                </p>
                {camError && <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{camError}</p>}
                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => nativeInputRef.current?.click()}
                    className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 text-xs font-bold text-slate-950"
                  >
                    <Camera className="h-4 w-4" /> Camera máy (12MP+)
                  </button>
                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-600/20 px-3 text-xs font-bold text-sky-200"
                  >
                    <ImagePlus className="h-4 w-4" /> Tải từ máy / Thư viện
                  </button>
                </div>
              </div>
            )}

            {/* Hiệu ứng chớp trắng khi bấm nút chụp */}
            {flash && <div className="pointer-events-none absolute inset-0 bg-white/75 transition-opacity" />}

            {/* Live Overlay Preview (đúng bố cục Timestamp Camera như hình mẫu) */}
            {burnStamp && (
              <>
                {/* Góc dưới trái: Loại Punch + Note sống */}
                {(punchCat || note.trim()) && (
                  <div className="pointer-events-none absolute bottom-3 left-3 max-w-[46%] space-y-1 drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
                    {punchCat && (
                      <span className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-bold ${CAT_BADGE[punchCat]}`}>
                        PUNCH CAT {punchCat}
                      </span>
                    )}
                    {note.trim() && (
                      <p className="line-clamp-2 text-xs leading-snug font-bold text-white sm:text-sm">{note.trim()}</p>
                    )}
                  </div>
                )}

                {/* Góc dưới phải: Đồng hồ + Ngày vàng + GPS + Gói/ISO + Đội + Inspector */}
                <div
                  className="pointer-events-none absolute right-3 bottom-3 max-w-[56%] text-right leading-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
                  data-testid="camera-live-stamp"
                >
                  <p className="text-2xl font-bold tracking-tight text-white tabular-nums sm:text-3xl">{time}</p>
                  <p className="text-xs font-bold text-amber-400 tabular-nums sm:text-sm">{dateStr}</p>
                  {gps && <p className="mt-0.5 text-[10px] font-semibold text-slate-100 tabular-nums sm:text-xs">{gps}</p>}
                  <p className="truncate text-[10px] font-semibold text-slate-100 sm:text-xs">{p.projectLine}</p>
                  <p className="truncate text-[10px] font-bold text-sky-200 sm:text-xs">{p.locationLine}</p>
                  {p.teamLine && <p className="truncate text-[10px] font-semibold text-slate-100 sm:text-xs">{p.teamLine}</p>}
                  {p.inspector && <p className="truncate text-[10px] font-semibold text-slate-100 sm:text-xs">Inspector: {p.inspector}</p>}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* Khay ảnh đã chụp / tải lên trong phiên hiện tại */}
      {shots.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto border-t border-slate-800 bg-[#0B1528] px-3 py-2" data-testid="camera-shots-tray">
          {shots.map((s, idx) => (
            <div key={s.id} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setPreviewIdx(idx === previewIdx ? null : idx)}
                className={`block h-14 w-18 overflow-hidden rounded-lg border-2 bg-black ${
                  previewIdx === idx ? 'border-amber-400' : 'border-slate-600'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.previewUrl} alt={`Ảnh ${idx + 1}`} className="h-full w-full object-cover" />
              </button>
              {s.punchCat && (
                <span className={`pointer-events-none absolute bottom-0.5 left-0.5 rounded px-1 text-[9px] font-bold ${CAT_BADGE[s.punchCat]}`}>
                  Cat {s.punchCat}
                </span>
              )}
              <button
                type="button"
                onClick={() => removeShot(idx)}
                aria-label={`Xoá ảnh ${idx + 1}`}
                className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-white shadow"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Bảng điều khiển dưới: Vị trí + Chọn loại Punch + Ô Note + Chụp / Upload / Done */}
      <footer className="space-y-2 border-t border-slate-800 bg-[#070D19] px-3 pt-2 pb-[max(12px,env(safe-area-inset-bottom))]">
        {/* Hàng 1: Vị trí gắn ảnh + Chọn loại Punch (Hiện trường / Cat A / B / C) */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="flex min-w-0 items-center gap-1 text-[11px] font-bold text-amber-300">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="truncate">{p.locationLine}</span>
          </span>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Loại ảnh hoặc mức Punch">
            <button
              type="button"
              onClick={() => setPunchCat(undefined)}
              data-testid="camera-cat-none"
              className={`h-7 rounded-lg border px-2 text-[11px] font-bold ${
                !punchCat ? 'border-emerald-400 bg-emerald-600 text-white' : 'border-slate-700 bg-slate-900 text-slate-300'
              }`}
            >
              Hiện trường
            </button>
            {(['A', 'B', 'C'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setPunchCat(punchCat === c ? undefined : c)}
                data-testid={`camera-cat-${c}`}
                className={`h-7 rounded-lg border px-2 text-[11px] font-bold ${
                  punchCat === c ? CAT_BADGE[c] : 'border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                Cat {c}
              </button>
            ))}
            <label className="ml-1 flex cursor-pointer items-center gap-1 text-[11px] text-slate-300">
              <input
                type="checkbox"
                checked={burnStamp}
                onChange={(e) => setBurnStamp(e.target.checked)}
                className="h-3.5 w-3.5 accent-amber-400"
              />
              Đóng dấu
            </label>
          </div>
        </div>

        {/* Hàng 2: Ô nhập Photo stamp note (y hệt hình mẫu) */}
        <div className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0E1726] px-3">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            data-testid="camera-note-input"
            placeholder={`Photo stamp note (VD: ${p.locationLine} · Thiếu lót cao su / Cat A)`}
            className="h-10 min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-slate-400 outline-none sm:text-sm"
          />
          {note && (
            <button type="button" onClick={() => setNote('')} aria-label="Xoá ghi chú" className="text-slate-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Hàng 3: Tải ảnh từ máy (trái) — Nút chụp tròn lớn (giữa) — Done / Lập Punch (phải) */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 pt-0.5">
          <div className="flex items-center justify-start gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => uploadInputRef.current?.click()}
              data-testid="camera-upload-btn"
              className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-bold text-slate-100 hover:bg-slate-800 disabled:opacity-40"
              title="Tải ảnh từ máy tính hoặc thư viện điện thoại"
            >
              <ImagePlus className="h-4.5 w-4.5 text-sky-400" aria-hidden />
              <span className="hidden min-[380px]:inline">Tải từ máy</span>
            </button>
          </div>

          <button
            type="button"
            disabled={busy || camState !== 'live'}
            onClick={snapLive}
            data-testid="camera-shutter-btn"
            aria-label="Chụp ảnh live"
            className="flex h-14 w-14 items-center justify-center rounded-full border-4 border-white bg-slate-900 text-white shadow-lg transition active:scale-90 disabled:border-slate-600 disabled:opacity-40"
          >
            <Camera className="h-6 w-6" />
          </button>

          <div className="flex items-center justify-end gap-1.5">
            {p.allowCreatePunch && p.onSaveAndPunch && shots.length > 0 && (punchCat || shots.some((s) => s.punchCat)) && (
              <button
                type="button"
                onClick={finishAndPunch}
                data-testid="camera-to-punch-btn"
                className="flex h-10 items-center gap-1 rounded-xl bg-rose-600 px-2.5 text-xs font-bold text-white shadow-sm hover:bg-rose-500"
              >
                <TriangleAlert className="h-3.5 w-3.5" aria-hidden /> Lập Punch
              </button>
            )}
            <button
              type="button"
              disabled={!shots.length || busy}
              onClick={finish}
              data-testid="camera-done-btn"
              className="flex h-10 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white shadow-sm hover:bg-emerald-500 disabled:bg-emerald-950 disabled:text-emerald-400/60"
            >
              <Check className="h-4 w-4" aria-hidden /> Done ({shots.length})
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
