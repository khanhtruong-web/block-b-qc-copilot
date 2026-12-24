'use client';

import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { Ref } from 'react';
import type { Box } from '@/lib/iso-parser';
import type { SpotStatus } from '@/lib/progress';

export interface CanvasMarker {
  id: string;
  box: Box;
  at?: [number, number];
  status: SpotStatus;
  round?: boolean;
  dim?: boolean;
  /** nhìn cả trang chỉ là một chấm, phóng to mới hiện khung; dùng cho P&ID dày chữ */
  quiet?: boolean;
  /** cờ đỏ: gói test kết thúc tại đây */
  flag?: boolean;
  /** ngoài cờ đỏ: gói test khác kiểm, chỉ vẽ chấm xám */
  off?: boolean;
}

export interface DrawingHandle {
  focus: (box: Box, zoom?: number) => void;
  fit: () => void;
  zoomBy: (f: number) => void;
}

export interface SharpTile {
  canvas: HTMLCanvasElement;
  box: Box;
  scale: number;
}

interface Props {
  ref?: Ref<DrawingHandle>;
  image: { blob: Blob; w: number; h: number };
  markers: CanvasMarker[];
  selectedId?: string | null;
  highlight?: Box[];
  /** phần ống ngoài cờ đỏ, mỗi đoạn là x0, y0, x1, y1 */
  away?: Box[];
  /** vùng cần thấy khi mở trang */
  fitBox?: Box;
  /** phần đáy bị bảng kiểm che: từ 0 tới 1 là tỉ lệ chiều cao, lớn hơn 1 là px */
  insetBottom?: number;
  insetRight?: number;
  hideMarkers?: boolean;
  /** Vẽ nét lại từ vector PDF khi phóng to vượt độ phân giải ảnh cache */
  onSharpRender?: (rect: Box, pixelW: number, pixelH: number, signal: AbortSignal) => Promise<SharpTile | null>;
  /** x, y theo point của trang; r là bán kính ngón tay quy ra point */
  onTap: (x: number, y: number, r: number) => void;
  label: string;
}

const COLOR: Record<SpotStatus, string> = { NONE: '#075985', PART: '#b45309', DONE: '#047857', NG: '#b91c1c' };
const FINGER = 26;
const FLAG_RED = '#dc2626';

/** Phủ xám phần ống của gói test khác, có chữ để không ai kiểm nhầm */
function drawAway(ctx: CanvasRenderingContext2D, away: Box[], px: number) {
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(100,116,139,.55)';
  ctx.lineWidth = Math.max(12 * px, 6);
  ctx.beginPath();
  for (const s of away) {
    ctx.moveTo(s[0], s[1]);
    ctx.lineTo(s[2], s[3]);
  }
  ctx.stroke();
  const len = (s: Box) => Math.hypot(s[2] - s[0], s[3] - s[1]);
  const long = away.reduce((a, b) => (len(b) > len(a) ? b : a));
  const x = (long[0] + long[2]) / 2;
  const y = (long[1] + long[3]) / 2;
  ctx.font = `bold ${12 * px}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const text = 'Gói test khác kiểm';
  const w = ctx.measureText(text).width + 14 * px;
  ctx.fillStyle = '#334155';
  ctx.fillRect(x - w / 2, y - 11 * px, w, 22 * px);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y + px * 0.5);
  ctx.restore();
}

/** Lá cờ đỏ cỡ cố định trên màn hình, chân cờ ở đúng chỗ gói test kết thúc; chấm ở chân cờ là tình trạng đã kiểm hay chưa */
function drawFlag(ctx: CanvasRenderingContext2D, x: number, y: number, px: number, dot: string) {
  ctx.save();
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 24 * px);
    ctx.lineTo(x + 16 * px, y - 18 * px);
    ctx.lineTo(x, y - 12 * px);
  };
  ctx.lineJoin = 'round';
  shape();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5.5 * px;
  ctx.stroke();
  shape();
  ctx.fillStyle = ctx.strokeStyle = FLAG_RED;
  ctx.lineWidth = 2.6 * px;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 4 * px, 0, 7);
  ctx.fillStyle = dot;
  ctx.fill();
  ctx.lineWidth = 1.4 * px;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.restore();
}
const MAX_ZOOM = 9;

/**
 * Bản vẽ vẽ trên một canvas đúng bằng màn hình. Kéo/chụm chỉ vẽ lại ảnh nên không phụ thuộc số vị trí,
 * và bộ nhớ không tăng khi phóng to.
 */
export default function DrawingCanvas({ ref, ...props }: Props) {
  const { image, fitBox, label } = props;
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef({ z: 1, x: 0, y: 0 });
  const bmp = useRef<{ full: CanvasImageSource; half: CanvasImageSource; iw: number; ih: number } | null>(null);
  const sharp = useRef<SharpTile | null>(null);
  const sharpTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sharpAbort = useRef<AbortController | null>(null);
  const raf = useRef(0);
  const anim = useRef(0);
  const live = useRef(props);
  const [failed, setFailed] = useState(false);

  const scheduleSharp = useCallback((redrawFn: () => void) => {
    if (sharpTimer.current) clearTimeout(sharpTimer.current);
    sharpAbort.current?.abort();
    sharpAbort.current = null;
    const fn = live.current.onSharpRender;
    const b = bmp.current;
    const el = wrap.current;
    if (!fn || !b || !el) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const { z } = view.current;
    const baseScale = b.iw / live.current.image.w;
    if (z * dpr <= baseScale * 1.15) return;
    sharpTimer.current = setTimeout(() => {
      const elNow = wrap.current;
      const bNow = bmp.current;
      const renderFn = live.current.onSharpRender;
      if (!elNow || !bNow || !renderFn) return;
      const d = Math.min(window.devicePixelRatio || 1, 3);
      const v = view.current;
      const W = elNow.clientWidth;
      const H = elNow.clientHeight;
      const padX = (W / v.z) * 0.08;
      const padY = (H / v.z) * 0.08;
      const rect: Box = [
        Math.max(0, -v.x / v.z - padX),
        Math.max(0, -v.y / v.z - padY),
        Math.min(live.current.image.w, (W - v.x) / v.z + padX),
        Math.min(live.current.image.h, (H - v.y) / v.z + padY),
      ];
      if (rect[2] - rect[0] < 4 || rect[3] - rect[1] < 4) return;
      const needW = Math.round((rect[2] - rect[0]) * v.z * d);
      const needH = Math.round((rect[3] - rect[1]) * v.z * d);
      const ac = new AbortController();
      sharpAbort.current = ac;
      renderFn(rect, needW, needH, ac.signal)
        .then((tile) => {
          if (!tile || ac.signal.aborted) return;
          if (sharp.current) sharp.current.canvas.width = sharp.current.canvas.height = 0;
          sharp.current = tile;
          redrawFn();
        })
        .catch(() => undefined);
    }, 200);
  }, []);

  const draw = useCallback(() => {
    raf.current = 0;
    const c = canvas.current;
    const b = bmp.current;
    const el = wrap.current;
    if (!c || !el) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const W = el.clientWidth;
    const H = el.clientHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    const ctx = c.getContext('2d', { alpha: false });
    if (!ctx) return;
    const { z, x, y } = view.current;
    const p = live.current;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, c.width, c.height);
    if (!b) return;

    // Chỉ lấy đúng phần ảnh đang thấy
    const vx0 = Math.max(0, -x / z);
    const vy0 = Math.max(0, -y / z);
    const vx1 = Math.min(p.image.w, (W - x) / z);
    const vy1 = Math.min(p.image.h, (H - y) / z);
    if (vx1 > vx0 && vy1 > vy0) {
      const useHalf = (b.iw / p.image.w) * 0.5 >= z * dpr * 0.9;
      const src = useHalf ? b.half : b.full;
      const k = (b.iw / p.image.w) * (useHalf ? 0.5 : 1);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, vx0 * k, vy0 * k, (vx1 - vx0) * k, (vy1 - vy0) * k, (x + vx0 * z) * dpr, (y + vy0 * z) * dpr, (vx1 - vx0) * z * dpr, (vy1 - vy0) * z * dpr);

      const tile = sharp.current;
      if (tile && tile.canvas.width > 0 && z * dpr > (b.iw / p.image.w) * 1.05) {
        const [tx0, ty0, tx1, ty1] = tile.box;
        if (tx1 > vx0 && tx0 < vx1 && ty1 > vy0 && ty0 < vy1) {
          ctx.drawImage(tile.canvas, (x + tx0 * z) * dpr, (y + ty0 * z) * dpr, (tx1 - tx0) * z * dpr, (ty1 - ty0) * z * dpr);
        }
      }
    }
    if (p.hideMarkers) return;

    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * x, dpr * y);
    const px = 1 / z;
    for (const h of p.highlight ?? []) {
      ctx.fillStyle = 'rgba(251,191,36,.38)';
      ctx.fillRect(h[0], h[1], h[2] - h[0], h[3] - h[1]);
    }
    if (p.away?.length) drawAway(ctx, p.away, px);
    const far = z < 1.5;
    let sel: CanvasMarker | undefined;
    for (const m of p.markers) {
      if (m.id === p.selectedId) {
        sel = m;
        continue;
      }
      const [a0, b0, a1, b1] = m.box;
      if (Math.max(a1, m.at?.[0] ?? 0) < vx0 - 20 || Math.min(a0, m.at?.[0] ?? a0) > vx1 + 20) continue;
      if (Math.max(b1, m.at?.[1] ?? 0) < vy0 - 20 || Math.min(b0, m.at?.[1] ?? b0) > vy1 + 20) continue;
      ctx.globalAlpha = m.dim ? 0.18 : 1;
      if (m.off) {
        ctx.beginPath();
        ctx.arc(m.at?.[0] ?? (a0 + a1) / 2, m.at?.[1] ?? (b0 + b1) / 2, 3 * px, 0, 7);
        ctx.fillStyle = '#cbd5e1';
        ctx.fill();
        ctx.lineWidth = 1.4 * px;
        ctx.strokeStyle = '#475569';
        ctx.stroke();
        continue;
      }
      if (m.flag && m.at && far) {
        drawFlag(ctx, m.at[0], m.at[1], px, COLOR[m.status]);
        continue;
      }
      ctx.strokeStyle = ctx.fillStyle = COLOR[m.status];
      if (m.at) {
        ctx.beginPath();
        // Trên P&ID chỗ đã khớp chỉ cần chấm nhỏ, chỗ khác nhau thì chấm to
        ctx.arc(m.at[0], m.at[1], (!far ? 4.4 : !m.quiet ? 3.4 : m.status === 'DONE' ? 2.6 : 6) * px, 0, 7);
        ctx.fill();
        ctx.lineWidth = 1.2 * px;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
      if (m.quiet && far && !m.at) {
        ctx.beginPath();
        ctx.arc((a0 + a1) / 2, (b0 + b1) / 2, (m.status === 'DONE' ? 2.6 : 6) * px, 0, 7);
        ctx.fill();
        continue;
      }
      if (far && m.at) continue;
      ctx.strokeStyle = m.flag && m.status === 'NONE' ? FLAG_RED : COLOR[m.status];
      ctx.lineWidth = (m.flag ? 2.4 : 1.6) * px;
      ctx.beginPath();
      if (m.round) ctx.arc((a0 + a1) / 2, (b0 + b1) / 2, (a1 - a0) / 2, 0, 7);
      else ctx.rect(a0 - 1.4, b0 - 1.2, a1 - a0 + 2.8, b1 - b0 + 2.4);
      if (m.status !== 'NONE') {
        ctx.globalAlpha = m.dim ? 0.06 : 0.16;
        ctx.fill();
        ctx.globalAlpha = m.dim ? 0.18 : 1;
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (sel) {
      const [a0, b0, a1, b1] = sel.box;
      ctx.fillStyle = 'rgba(251,191,36,.34)';
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 2.6 * px;
      ctx.beginPath();
      if (sel.round) ctx.arc((a0 + a1) / 2, (b0 + b1) / 2, (a1 - a0) / 2 + 1, 0, 7);
      else ctx.rect(a0 - 2.4, b0 - 2.2, a1 - a0 + 4.8, b1 - b0 + 4.4);
      ctx.fill();
      ctx.stroke();
      if (sel.at) {
        const [ax, ay] = sel.at;
        ctx.beginPath();
        ctx.arc(ax, ay, 13 * px, 0, 7);
        ctx.lineWidth = 5 * px;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.lineWidth = 3 * px;
        ctx.strokeStyle = '#ea580c';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ax, ay, 2.6 * px, 0, 7);
        ctx.fillStyle = '#ea580c';
        ctx.fill();
      }
    }
  }, []);

  const redraw = useCallback(() => {
    if (!raf.current) raf.current = requestAnimationFrame(draw);
  }, [draw]);

  useEffect(() => {
    live.current = props;
    redraw();
  });

  const free = useCallback(() => {
    const el = wrap.current;
    const p = live.current;
    const h = el?.clientHeight ?? 300;
    const cover = p.insetBottom ?? 0;
    return { W: Math.max(80, (el?.clientWidth ?? 300) - (p.insetRight ?? 0)), H: Math.max(80, h - (cover < 1 ? cover * h : cover)) };
  }, []);

  const minZoom = useCallback(() => {
    const { W, H } = free();
    const { w, h } = live.current.image;
    return Math.min(W / w, H / h) * 0.9;
  }, [free]);

  const clamp = useCallback(() => {
    const v = view.current;
    const { W, H } = free();
    const { w, h } = live.current.image;
    // Trang nhỏ hơn khung nhìn thì nằm trọn bên trong, lớn hơn thì cho hở tối đa 1/4 khung để xem mép
    const keep = (at: number, view: number, page: number) => {
      const slack = page < view ? 0 : view * 0.25;
      return Math.max(Math.min(0, view - page) - slack, Math.min(Math.max(0, view - page) + slack, at));
    };
    v.x = keep(v.x, W, w * v.z);
    v.y = keep(v.y, H, h * v.z);
  }, [free]);

  const go = useCallback(
    (target: { z: number; x: number; y: number }, smooth: boolean) => {
      cancelAnimationFrame(anim.current);
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!smooth || reduce) {
        view.current = target;
        clamp();
        redraw();
        scheduleSharp(redraw);
        return;
      }
      const from = { ...view.current };
      view.current = target;
      clamp();
      target = { ...view.current };
      view.current = { ...from };
      const t0 = performance.now();
      const step = (t: number) => {
        // Máy đang bận thì mốc giờ của khung hình có thể sớm hơn t0
        const k = Math.max(0, Math.min(1, (t - t0) / 240));
        const e = 1 - (1 - k) ** 3;
        view.current = { z: from.z + (target.z - from.z) * e, x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e };
        redraw();
        if (k < 1) anim.current = requestAnimationFrame(step);
        else scheduleSharp(redraw);
      };
      anim.current = requestAnimationFrame(step);
    },
    [clamp, redraw, scheduleSharp]
  );

  const showBox = useCallback(
    (box: Box, maxZ: number, smooth: boolean) => {
      const { W, H } = free();
      const z = Math.min(maxZ, (W - 24) / (box[2] - box[0]), (H - 24) / (box[3] - box[1]));
      go({ z, x: W / 2 - ((box[0] + box[2]) / 2) * z, y: H / 2 - ((box[1] + box[3]) / 2) * z }, smooth);
    },
    [free, go]
  );

  const zoomAt = useCallback(
    (f: number, cx?: number, cy?: number, smooth = false) => {
      const { W, H } = free();
      const v = view.current;
      const mx = cx ?? W / 2;
      const my = cy ?? H / 2;
      const z = Math.max(minZoom(), Math.min(MAX_ZOOM, v.z * f));
      const k = z / v.z;
      go({ z, x: mx - (mx - v.x) * k, y: my - (my - v.y) * k }, smooth);
    },
    [free, go, minZoom]
  );

  useImperativeHandle(
    ref,
    () => ({
      focus: (box, zoom = 3) => showBox([box[0] - 14, box[1] - 14, box[2] + 14, box[3] + 14], zoom, true),
      fit: () => showBox(live.current.fitBox ?? [0, 0, live.current.image.w, live.current.image.h], 3, true),
      zoomBy: (f) => zoomAt(f, undefined, undefined, true),
    }),
    [showBox, zoomAt]
  );

  // Giải mã ảnh; tạo thêm bản nửa cỡ để nét mảnh không bị đứt khi nhìn toàn cảnh
  useEffect(() => {
    let dead = false;
    let full: ImageBitmap | null = null;
    createImageBitmap(image.blob)
      .then((b) => {
        if (dead) {
          b.close();
          return;
        }
        full = b;
        const half = document.createElement('canvas');
        half.width = b.width >> 1;
        half.height = b.height >> 1;
        const hc = half.getContext('2d', { alpha: false });
        if (hc) {
          hc.imageSmoothingQuality = 'high';
          hc.drawImage(b, 0, 0, half.width, half.height);
        }
        bmp.current = { full: b, half, iw: b.width, ih: b.height };
        setFailed(false);
        redraw();
      })
      .catch(() => !dead && setFailed(true));
    return () => {
      dead = true;
      bmp.current = null;
      sharpAbort.current?.abort();
      if (sharpTimer.current) clearTimeout(sharpTimer.current);
      if (sharp.current) {
        sharp.current.canvas.width = sharp.current.canvas.height = 0;
        sharp.current = null;
      }
      full?.close();
    };
  }, [image.blob, redraw]);

  const fitKey = fitBox ? fitBox.join() : '';
  useEffect(() => {
    showBox(live.current.fitBox ?? [0, 0, image.w, image.h], 3, false);
  }, [image.w, image.h, image.blob, fitKey, showBox]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => redraw());
    ro.observe(el);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener('wheel', wheel);
      cancelAnimationFrame(anim.current);
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [redraw, zoomAt]);

  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const g = useRef({ moved: 0, t: 0, sx: 0, sy: 0, vx: 0, vy: 0, lt: 0, pinch: false });
  const lastTap = useRef({ t: 0, x: 0, y: 0 });
  const oneHand = useRef({ active: false, dragged: false, ax: 0, ay: 0, ly: 0 });

  const local = (e: React.PointerEvent) => {
    const r = wrap.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const down = (e: React.PointerEvent) => {
    cancelAnimationFrame(anim.current);
    // Trình duyệt có thể đã huỷ con trỏ này trước khi tới đây; khi đó bỏ qua việc giữ con trỏ
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const p = local(e);
    ptrs.current.set(e.pointerId, p);
    const now = performance.now();
    if (ptrs.current.size === 1) {
      g.current = { moved: 0, t: now, sx: p.x, sy: p.y, vx: 0, vy: 0, lt: now, pinch: false };
      if (now - lastTap.current.t < 300 && Math.hypot(p.x - lastTap.current.x, p.y - lastTap.current.y) < 30) {
        oneHand.current = { active: true, dragged: false, ax: p.x, ay: p.y, ly: p.y };
        lastTap.current.t = 0;
      } else {
        oneHand.current.active = false;
      }
    } else {
      g.current.pinch = true;
      oneHand.current.active = false;
    }
  };

  const move = (e: React.PointerEvent) => {
    const old = ptrs.current.get(e.pointerId);
    if (!old) return;
    const p = local(e);
    const v = view.current;
    if (ptrs.current.size === 1) {
      if (oneHand.current.active) {
        const dy = p.y - oneHand.current.ly;
        oneHand.current.ly = p.y;
        if (Math.abs(p.y - oneHand.current.ay) > 7) oneHand.current.dragged = true;
        if (oneHand.current.dragged) {
          const z = Math.max(minZoom(), Math.min(MAX_ZOOM, v.z * Math.exp(dy * 0.01)));
          const k = z / v.z;
          v.x = oneHand.current.ax - (oneHand.current.ax - v.x) * k;
          v.y = oneHand.current.ay - (oneHand.current.ay - v.y) * k;
          v.z = z;
          clamp();
        }
      } else {
        const dx = p.x - old.x;
        const dy = p.y - old.y;
        g.current.moved = Math.max(g.current.moved, Math.hypot(p.x - g.current.sx, p.y - g.current.sy));
        if (g.current.moved > 7 || g.current.pinch) {
          v.x += dx;
          v.y += dy;
          const now = performance.now();
          const dt = Math.max(1, now - g.current.lt);
          g.current.vx = 0.7 * (dx / dt) + 0.3 * g.current.vx;
          g.current.vy = 0.7 * (dy / dt) + 0.3 * g.current.vy;
          g.current.lt = now;
          clamp();
        }
      }
    } else if (ptrs.current.size === 2) {
      const other = [...ptrs.current.entries()].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(old.x - other.x, old.y - other.y) || 1;
      const d1 = Math.hypot(p.x - other.x, p.y - other.y) || 1;
      const z = Math.max(minZoom(), Math.min(MAX_ZOOM, v.z * (d1 / d0)));
      const k = z / v.z;
      const m0 = { x: (old.x + other.x) / 2, y: (old.y + other.y) / 2 };
      const m1 = { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 };
      v.x = m1.x - (m0.x - v.x) * k;
      v.y = m1.y - (m0.y - v.y) * k;
      v.z = z;
      clamp();
    }
    ptrs.current.set(e.pointerId, p);
    redraw();
  };

  const up = (e: React.PointerEvent) => {
    if (!ptrs.current.delete(e.pointerId) || ptrs.current.size) return;
    const s = g.current;
    if (oneHand.current.active) {
      const oh = oneHand.current;
      oneHand.current = { active: false, dragged: false, ax: 0, ay: 0, ly: 0 };
      if (!oh.dragged && e.type === 'pointerup') {
        if (view.current.z >= 2.5) showBox(live.current.fitBox ?? [0, 0, live.current.image.w, live.current.image.h], 3, true);
        else zoomAt(Math.max(2.2, 3.2 / view.current.z), oh.ax, oh.ay, true);
      } else {
        scheduleSharp(redraw);
      }
      return;
    }
    if (e.type === 'pointerup' && !s.pinch && s.moved <= 7 && performance.now() - s.t < 600) {
      lastTap.current = { t: performance.now(), x: s.sx, y: s.sy };
      const { z, x, y } = view.current;
      live.current.onTap((s.sx - x) / z, (s.sy - y) / z, FINGER / z);
      return;
    }
    // Trượt theo đà
    let { vx, vy } = s;
    if (s.pinch || performance.now() - s.lt > 60 || Math.hypot(vx, vy) < 0.15) {
      scheduleSharp(redraw);
      return;
    }
    let last = performance.now();
    const glide = (t: number) => {
      const dt = Math.min(40, t - last);
      last = t;
      view.current.x += vx * dt;
      view.current.y += vy * dt;
      const f = 0.994 ** dt;
      vx *= f;
      vy *= f;
      clamp();
      redraw();
      if (Math.hypot(vx, vy) > 0.03) anim.current = requestAnimationFrame(glide);
      else scheduleSharp(redraw);
    };
    anim.current = requestAnimationFrame(glide);
  };

  return (
    <div
      ref={wrap}
      className="absolute inset-0 touch-none overflow-hidden bg-slate-300 select-none"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <canvas ref={canvas} role="img" aria-label={label} className="block h-full w-full" data-testid="drawing" />
      {failed && (
        <p className="absolute inset-x-6 top-1/3 rounded-lg bg-white p-4 text-center text-sm font-bold text-red-800">
          Ảnh bản vẽ bị hỏng. Vào mục Gói, nạp lại file PDF để dựng lại.
        </p>
      )}
    </div>
  );
}
