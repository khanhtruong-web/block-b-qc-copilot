'use client';

import { useRef } from 'react';
import type { PointerEvent, ReactNode } from 'react';

export type Snap = 'PEEK' | 'HALF' | 'FULL';

export const PEEK_PX = 158;
export const HALF = 0.6;
const HEIGHT: Record<Snap, string> = { PEEK: `${PEEK_PX}px`, HALF: `${HALF * 100}%`, FULL: 'calc(100% - 20px)' };
const ORDER: Snap[] = ['PEEK', 'HALF', 'FULL'];

/** Bảng kéo từ đáy màn hình, ba nấc cao. Kéo ở tay nắm hoặc ở phần có data-drag */
export default function BottomSheet({ snap, onSnap, onClose, children }: { snap: Snap; onSnap: (s: Snap) => void; onClose: () => void; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; y0: number; h0: number; y: number; t: number; v: number; on: boolean } | null>(null);
  const swallow = useRef(false);

  const down = (e: PointerEvent) => {
    const t = e.target as HTMLElement;
    const grip = t.closest('[data-grip]');
    if (!grip && (!t.closest('[data-drag]') || t.closest('button, a, input'))) return;
    drag.current = { id: e.pointerId, y0: e.clientY, h0: el.current!.offsetHeight, y: e.clientY, t: performance.now(), v: 0, on: false };
    swallow.current = false;
  };

  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.on && Math.abs(e.clientY - d.y0) < 6) return;
    if (!d.on) {
      d.on = true;
      swallow.current = true;
      try {
        el.current!.setPointerCapture(e.pointerId);
      } catch {}
      el.current!.style.transition = 'none';
    }
    const now = performance.now();
    d.v = 0.6 * ((e.clientY - d.y) / Math.max(1, now - d.t)) + 0.4 * d.v;
    d.y = e.clientY;
    d.t = now;
    const max = el.current!.parentElement!.clientHeight - 20;
    el.current!.style.height = `${Math.max(70, Math.min(max, d.h0 + d.y0 - e.clientY))}px`;
  };

  const up = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.on) return;
    const node = el.current!;
    const room = node.parentElement!.clientHeight;
    const at = node.offsetHeight;
    node.style.transition = '';
    node.style.height = '';
    if (e.type === 'pointercancel') return;
    if (at < PEEK_PX - 36) return onClose();
    const px = { PEEK: PEEK_PX, HALF: room * HALF, FULL: room - 20 };
    // Hất nhanh thì sang nấc kế theo chiều hất, kéo chậm thì về nấc gần nhất
    if (Math.abs(d.v) > 0.45) {
      const next = d.v < 0 ? ORDER.find((s) => px[s] > at + 4) : [...ORDER].reverse().find((s) => px[s] < at - 4);
      return onSnap(next ?? (d.v < 0 ? 'FULL' : 'PEEK'));
    }
    onSnap(ORDER.reduce((a, b) => (Math.abs(px[b] - at) < Math.abs(px[a] - at) ? b : a)));
  };

  return (
    <div
      ref={el}
      data-testid="sheet"
      data-snap={snap}
      style={{ height: HEIGHT[snap] }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      className="absolute inset-x-0 bottom-0 z-10 flex flex-col overflow-hidden rounded-t-2xl bg-white shadow-[0_-6px_20px_rgba(15,23,42,.35)] transition-[height] duration-200 ease-out motion-reduce:transition-none"
    >
      <button
        type="button"
        data-grip
        aria-label={snap === 'FULL' ? 'Thu bảng kiểm lại' : 'Mở rộng bảng kiểm'}
        onClick={() => !swallow.current && onSnap(snap === 'FULL' ? 'HALF' : snap === 'HALF' ? 'FULL' : 'HALF')}
        className="flex h-5 w-full shrink-0 touch-none items-center justify-center"
      >
        <span className="h-1.5 w-12 rounded-full bg-slate-400" />
      </button>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}
