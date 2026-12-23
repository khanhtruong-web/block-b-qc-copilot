'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Check, Copy, ExternalLink, Maximize2, X } from 'lucide-react';
import {
  buildBridgeMap3DUrl,
  buildExternalMap3DUrl,
  getSearchTokenForTarget,
  getSpoolsForIso,
  shortSpoolLabel,
  stripIsoShopSuffix,
} from '@/lib/map3d-utils';
import { Map3DTarget, Map3DTargetKind, TestPackData } from '@/types/qc';

interface Map3DDrawerProps {
  open: boolean;
  onClose: () => void;
  baseUrl: string;
  target: Map3DTarget | null;
  pack: TestPackData | null;
}

const KIND_LABELS: Record<Map3DTargetKind, string> = {
  pack: 'GÓI TEST PACK',
  spool: 'ĐOẠN SPOOL',
  iso: 'BẢN VẼ ISO',
  line: 'TUYẾN LINE',
  sup: 'PIPE SUPPORT',
  tag: 'VAN / THIẾT BỊ',
};

export default function Map3DDrawer({
  open,
  onClose,
  baseUrl,
  target,
  pack,
}: Map3DDrawerProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [overrideTarget, setOverrideTarget] = useState<Map3DTarget | null>(null);
  const [focusedStatus, setFocusedStatus] = useState<string>('');

  const packNo = pack?.cover.testPackNo || '';

  const effectiveTarget: Map3DTarget = useMemo(() => {
    if (overrideTarget) return overrideTarget;
    if (target) return target;
    return { kind: 'pack', code: packNo };
  }, [overrideTarget, target, packNo]);

  // Initial URL mounts bridge once per drawer open session; subsequent chip clicks use instant postMessage!
  const initialTarget = useMemo<Map3DTarget>(
    () => target || { kind: 'pack', code: packNo },
    [target, packNo]
  );

  const bridgeSrc = useMemo(
    () => buildBridgeMap3DUrl(initialTarget, packNo, baseUrl),
    [initialTarget, packNo, baseUrl]
  );

  const fullScreenBridgeUrl = useMemo(
    () => buildBridgeMap3DUrl(effectiveTarget, packNo, baseUrl),
    [effectiveTarget, packNo, baseUrl]
  );

  const externalOriginalUrl = useMemo(
    () => buildExternalMap3DUrl(baseUrl, effectiveTarget),
    [baseUrl, effectiveTarget]
  );

  const searchToken = getSearchTokenForTarget(effectiveTarget, packNo);

  // Find related ISO & Spools for quick switching inside the 3D drawer
  const relatedIsoAndSpools = useMemo(() => {
    if (!pack) return { iso: null, spools: [] };
    const wantIso =
      effectiveTarget.isoDrawing ||
      (effectiveTarget.kind === 'iso' ? effectiveTarget.code : '');
    const wantLine =
      effectiveTarget.lineNo ||
      (effectiveTarget.kind === 'line' ? effectiveTarget.code : '');

    let matchedIso =
      (wantIso
        ? pack.isos.find(
            (i) =>
              i.isoDrawing === wantIso ||
              stripIsoShopSuffix(i.isoDrawing) === stripIsoShopSuffix(wantIso)
          )
        : undefined) ||
      (wantLine ? pack.isos.find((i) => i.lineNo === wantLine) : undefined) ||
      null;

    if (!matchedIso && effectiveTarget.kind === 'spool') {
      const sp = pack.spools.find((s) => s.spoolNo === effectiveTarget.code);
      if (sp) {
        matchedIso =
          pack.isos.find(
            (i) =>
              (sp.isoDrawing && i.isoDrawing === sp.isoDrawing) ||
              (sp.lineNo && i.lineNo === sp.lineNo)
          ) || null;
      }
    }

    const spools = matchedIso
      ? getSpoolsForIso(pack, matchedIso)
      : wantLine
        ? pack.spools.filter((s) => s.lineNo === wantLine)
        : [];

    return { iso: matchedIso, spools };
  }, [pack, effectiveTarget]);

  // Listen to feedback from map3d-bridge.html
  useEffect(() => {
    if (!open) return;
    const onMsg = (ev: MessageEvent) => {
      if (ev.data && ev.data.type === 'BB1_FOCUSED') {
        if (ev.data.matched) {
          setFocusedStatus(`✓ Đã định vị trên 3D: ${ev.data.code}`);
        } else {
          setFocusedStatus(`Đang tìm kiếm "${ev.data.code}" trên model 3D...`);
        }
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [open]);

  // Auto-copy active code to clipboard
  useEffect(() => {
    if (!open || !searchToken) return;
    navigator.clipboard
      ?.writeText(searchToken)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
      })
      .catch(() => setCopied(false));
  }, [open, searchToken]);

  const switchFocusTarget = (next: Map3DTarget) => {
    setOverrideTarget(next);
    setFocusedStatus(`Đang chuyển camera tới ${next.code}...`);
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: 'BB1_FOCUS',
        kind: next.kind,
        code: next.code,
        pack: packNo,
        iso: next.isoDrawing ? stripIsoShopSuffix(next.isoDrawing) : '',
        line: next.lineNo || '',
      },
      '*'
    );
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-slate-950/85 backdrop-blur-xs">
      <div className="mt-4 flex flex-1 flex-col overflow-hidden rounded-t-2xl border-t-4 border-sky-500 bg-white shadow-2xl">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-3 py-2 text-white">
          <div className="flex min-w-0 items-center gap-2">
            <Box className="h-5 w-5 shrink-0 text-sky-400" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-sky-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                  {KIND_LABELS[effectiveTarget.kind]}
                </span>
                <span className="truncate text-xs font-bold text-amber-300">
                  {effectiveTarget.label || effectiveTarget.code || packNo}
                </span>
              </div>
              <div className="truncate text-[11px] text-emerald-300">
                {focusedStatus || 'Đang nạp model 3D Block B & định vị mục tiêu...'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(searchToken).catch(() => undefined);
                setCopied(true);
                setTimeout(() => setCopied(false), 2500);
              }}
              className="flex h-9 items-center gap-1 rounded-lg bg-slate-800 px-2.5 text-xs font-bold text-white"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Đã copy' : 'Copy mã'}
            </button>
            <a
              href={fullScreenBridgeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-9 items-center gap-1 rounded-lg bg-sky-600 px-2.5 text-xs font-bold text-white"
            >
              <Maximize2 className="h-3.5 w-3.5" /> Full 3D
            </a>
            <a
              href={externalOriginalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden h-9 items-center gap-1 rounded-lg bg-slate-700 px-2.5 text-xs font-bold text-white sm:inline-flex"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Web 3D Gốc
            </a>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 items-center gap-1 rounded-lg bg-red-600 px-2.5 text-xs font-bold text-white"
            >
              <X className="h-4 w-4" /> Đóng
            </button>
          </div>
        </div>

        {/* Instant 3D Target Switcher: Pack <-> ISO <-> Spools */}
        {pack && (
          <div className="flex items-center gap-1.5 overflow-x-auto border-b border-sky-200 bg-sky-50 px-3 py-1.5 text-xs">
            <span className="shrink-0 font-bold text-sky-950">Chuyển góc nhìn 3D:</span>
            <button
              type="button"
              onClick={() => switchFocusTarget({ kind: 'pack', code: packNo })}
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                effectiveTarget.kind === 'pack'
                  ? 'bg-slate-900 text-amber-300'
                  : 'border border-sky-300 bg-white text-sky-900'
              }`}
            >
              Cả gói ({packNo})
            </button>

            {relatedIsoAndSpools.iso && (
              <button
                type="button"
                onClick={() =>
                  switchFocusTarget({
                    kind: 'iso',
                    code: relatedIsoAndSpools.iso!.isoDrawing,
                    isoDrawing: relatedIsoAndSpools.iso!.isoDrawing,
                    lineNo: relatedIsoAndSpools.iso!.lineNo,
                  })
                }
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  effectiveTarget.kind === 'iso'
                    ? 'bg-sky-700 text-white'
                    : 'border border-sky-300 bg-white text-sky-900'
                }`}
              >
                ISO {stripIsoShopSuffix(relatedIsoAndSpools.iso.isoDrawing).split('-MPC-').pop()}
              </button>
            )}

            {relatedIsoAndSpools.spools.map((sp) => (
              <button
                key={sp.spoolNo}
                type="button"
                onClick={() =>
                  switchFocusTarget({
                    kind: 'spool',
                    code: sp.spoolNo,
                    isoDrawing: sp.isoDrawing || relatedIsoAndSpools.iso?.isoDrawing,
                    lineNo: sp.lineNo,
                  })
                }
                title={sp.spoolNo}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  effectiveTarget.kind === 'spool' && effectiveTarget.code === sp.spoolNo
                    ? 'bg-amber-500 text-slate-950'
                    : 'border border-slate-300 bg-white text-slate-800'
                }`}
              >
                {shortSpoolLabel(sp.spoolNo)}
              </button>
            ))}
          </div>
        )}

        {/* Live 3D Map Bridge Iframe */}
        <div className="relative flex-1 bg-slate-100">
          <iframe
            ref={iframeRef}
            src={bridgeSrc}
            title="Block B 3D Piping Map"
            className="h-full w-full border-0"
            allow="clipboard-read; clipboard-write; fullscreen"
          />
        </div>
      </div>
    </div>
  );
}
