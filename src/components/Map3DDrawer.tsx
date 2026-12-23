'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  ExternalLink,
  FileText,
  Layers,
  Maximize2,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { isoKey, shortName } from '@/lib/iso-checks';
import type { IsoSheet } from '@/lib/iso-parser';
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
  sheets?: IsoSheet[];
  onOpenIso?: (iso: string, spot?: string) => void;
  onOpenPage?: (page: number, query?: string) => void;
}

type BrowseTab = 'ISO' | 'SPOOL' | 'SUPPORT' | 'ITEM';

interface Support3DEntry {
  tag: string;
  supportCode: string;
  isoDrawing?: string;
  spotId?: string;
  lineNo: string;
  datumText: string;
  bomInfo: string;
  sourcePage?: number;
}

interface SmallItem3DEntry {
  tag: string;
  kindLabel: string;
  lockState?: string;
  bomInfo: string;
  isoDrawing?: string;
  spotId?: string;
  lineNo: string;
  sourcePage?: number;
}

const KIND_LABELS: Record<Map3DTargetKind, string> = {
  pack: 'GÓI TEST PACK',
  spool: 'ĐOẠN SPOOL',
  iso: 'BẢN VẼ ISO',
  line: 'TUYẾN LINE',
  sup: 'PIPE SUPPORT',
  tag: 'VAN / ITEM NHỎ',
};

const defaultBrowseTab = (kind?: Map3DTargetKind): BrowseTab => {
  if (kind === 'sup') return 'SUPPORT';
  if (kind === 'tag') return 'ITEM';
  if (kind === 'spool') return 'SPOOL';
  return 'SUPPORT';
};

export default function Map3DDrawer({
  open,
  onClose,
  baseUrl,
  target,
  pack,
  sheets = [],
  onOpenIso,
  onOpenPage,
}: Map3DDrawerProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [overrideTarget, setOverrideTarget] = useState<Map3DTarget | null>(null);
  const [focusedStatus, setFocusedStatus] = useState<string>('');
  const [browseTab, setBrowseTab] = useState<BrowseTab>(() => defaultBrowseTab(target?.kind));
  const [panelOpen, setPanelOpen] = useState(true);
  const [search, setSearch] = useState('');
  const [onlyActiveIso, setOnlyActiveIso] = useState(false);

  const packNo = pack?.cover.testPackNo || '';

  const effectiveTarget: Map3DTarget = useMemo(() => {
    if (overrideTarget) return overrideTarget;
    if (target) return target;
    return { kind: 'pack', code: packNo };
  }, [overrideTarget, target, packNo]);

  // Initial URL mounts bridge once per drawer open session; subsequent clicks use instant postMessage!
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

  // Match active ISO & Spools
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
        : pack.spools;

    return { iso: matchedIso, spools };
  }, [pack, effectiveTarget]);

  // Build complete Support index across sheets + pack.supports for 3D vs Drawing comparison
  const allSupports = useMemo<Support3DEntry[]>(() => {
    if (!pack) return [];
    const byTag = new Map<string, Support3DEntry>();

    for (const s of sheets) {
      for (const sp of s.spots) {
        if (sp.kind !== 'SUPPORT' || !sp.tag) continue;
        const bom = sp.refs
          .map((pt) => s.bom.find((b) => b.pt === pt))
          .filter((b): b is NonNullable<typeof b> => Boolean(b));
        const bomInfo = bom
          .map((b) => [shortName(b), b.ns && `${b.ns}"`, b.code && `Code: ${b.code}`].filter(Boolean).join(' · '))
          .join('; ');
        if (!byTag.has(sp.tag)) {
          byTag.set(sp.tag, {
            tag: sp.tag,
            supportCode: bom[0] ? shortName(bom[0]) : 'Support trên ISO',
            isoDrawing: s.isoDrawing,
            spotId: sp.id,
            lineNo: s.lineNo,
            datumText: '',
            bomInfo,
            sourcePage: s.page,
          });
        }
      }
    }

    for (const rec of pack.supports) {
      const prev = byTag.get(rec.tag);
      const datumText = rec.datum
        ? `E ${rec.datum.east} · N ${rec.datum.north} · EL ${rec.datum.vertical}`
        : '';
      const matchedIso =
        prev?.isoDrawing ||
        pack.isos.find((i) => i.supportTags.includes(rec.tag) || (rec.lineNo && i.lineNo === rec.lineNo))
          ?.isoDrawing;
      byTag.set(rec.tag, {
        tag: rec.tag,
        supportCode: rec.supportCode || prev?.supportCode || rec.category,
        isoDrawing: matchedIso,
        spotId: prev?.spotId,
        lineNo: prev?.lineNo || rec.lineNo || '',
        datumText,
        bomInfo: prev?.bomInfo || (rec.memberSizes.length ? rec.memberSizes.join(', ') : ''),
        sourcePage: rec.sourcePage || prev?.sourcePage,
      });
    }

    return [...byTag.values()].sort((a, b) => a.tag.localeCompare(b.tag));
  }, [pack, sheets]);

  // Build complete Valve & Small Items index across sheets + pack.pids for 3D vs Drawing comparison
  const allSmallItems = useMemo<SmallItem3DEntry[]>(() => {
    if (!pack) return [];
    const byKey = new Map<string, SmallItem3DEntry>();
    const normTag = (t: string) => t.trim().toUpperCase().replace(/^CPPT-/, '');

    const pidLockMap = new Map<string, { state: string; page: number }>();
    for (const pid of pack.pids) {
      for (const lv of pid.lockingValves) {
        pidLockMap.set(normTag(lv.tag), { state: lv.state, page: pid.sourcePage });
      }
    }

    for (const s of sheets) {
      for (const sp of s.spots) {
        if (!['VALVE', 'ITEM', 'REMOVE'].includes(sp.kind) || !sp.tag) continue;
        const key = normTag(sp.tag);
        if (byKey.has(key)) continue;
        const bom = sp.refs
          .map((pt) => s.bom.find((b) => b.pt === pt))
          .filter((b): b is NonNullable<typeof b> => Boolean(b));
        const b0 = bom[0];
        const bomInfo = b0
          ? [shortName(b0), b0.ns && `${b0.ns}"`, b0.code && `Code: ${b0.code}`].filter(Boolean).join(' · ')
          : sp.title;
        byKey.set(key, {
          tag: sp.tag,
          kindLabel: sp.kind === 'VALVE' ? 'Van' : sp.kind === 'REMOVE' ? 'Phải tháo' : 'Phụ kiện / Item',
          lockState: pidLockMap.get(key)?.state,
          bomInfo,
          isoDrawing: s.isoDrawing,
          spotId: sp.id,
          lineNo: s.lineNo,
          sourcePage: s.page,
        });
      }
    }

    // Fallback from pack.isos valves & P&ID locking/deluge valves if sheets weren't parsed yet
    for (const iso of pack.isos) {
      for (const v of iso.valveTags) {
        const key = normTag(v.tag);
        if (byKey.has(key)) continue;
        byKey.set(key, {
          tag: v.tag,
          kindLabel: `Van ${v.kind}`,
          lockState: v.lockState || pidLockMap.get(key)?.state,
          bomInfo: [v.spindleOri && `Ori: ${v.spindleOri}`, v.leverOri].filter(Boolean).join(' · ') || isoKey(iso.isoDrawing),
          isoDrawing: iso.isoDrawing,
          lineNo: iso.lineNo,
          sourcePage: iso.sourcePage,
        });
      }
    }

    for (const pid of pack.pids) {
      for (const lv of pid.lockingValves) {
        const key = normTag(lv.tag);
        if (byKey.has(key)) continue;
        byKey.set(key, {
          tag: lv.tag,
          kindLabel: 'Van P&ID',
          lockState: lv.state,
          bomInfo: `P&ID ${pid.pidNo.replace(/^.*-MPC-/, '')}`,
          lineNo: '',
          sourcePage: pid.sourcePage,
        });
      }
    }

    return [...byKey.values()].sort((a, b) => a.tag.localeCompare(b.tag));
  }, [pack, sheets]);

  // Drawing reference summary for the currently selected 3D target
  const activeReference = useMemo(() => {
    if (!pack) return null;
    if (effectiveTarget.kind === 'sup') {
      const s = allSupports.find((x) => x.tag === effectiveTarget.code);
      if (s) {
        return {
          title: `Support ${s.tag}`,
          detail: [s.supportCode, s.datumText, s.bomInfo].filter(Boolean).join(' · '),
          isoDrawing: s.isoDrawing,
          spotId: s.spotId,
          sourcePage: s.sourcePage,
        };
      }
    }
    if (effectiveTarget.kind === 'tag') {
      const k = effectiveTarget.code.toUpperCase().replace(/^CPPT-/, '');
      const it = allSmallItems.find((x) => x.tag.toUpperCase().replace(/^CPPT-/, '') === k);
      if (it) {
        return {
          title: `${it.kindLabel} ${it.tag}${it.lockState ? ` (${it.lockState})` : ''}`,
          detail: [it.isoDrawing && `ISO ${isoKey(it.isoDrawing)}`, it.bomInfo].filter(Boolean).join(' · '),
          isoDrawing: it.isoDrawing,
          spotId: it.spotId,
          sourcePage: it.sourcePage,
        };
      }
    }
    if (relatedIsoAndSpools.iso) {
      const iso = relatedIsoAndSpools.iso;
      return {
        title: `ISO ${isoKey(iso.isoDrawing)} (Rev ${iso.rev || '?'})`,
        detail: `${iso.lineNo} · ${relatedIsoAndSpools.spools.length} spool`,
        isoDrawing: iso.isoDrawing,
        sourcePage: iso.sourcePage,
      };
    }
    return null;
  }, [pack, effectiveTarget, allSupports, allSmallItems, relatedIsoAndSpools]);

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

  const q = search.trim().toLowerCase();
  const activeIsoKey = relatedIsoAndSpools.iso ? isoKey(relatedIsoAndSpools.iso.isoDrawing) : '';

  const shownIsos = useMemo(() => {
    if (!pack) return [];
    if (!q) return pack.isos;
    return pack.isos.filter(
      (i) => i.isoDrawing.toLowerCase().includes(q) || i.lineNo.toLowerCase().includes(q)
    );
  }, [pack, q]);

  const shownSpools = useMemo(() => {
    if (!pack) return [];
    const base = onlyActiveIso && relatedIsoAndSpools.iso ? relatedIsoAndSpools.spools : pack.spools;
    if (!q) return base;
    return base.filter(
      (sp) =>
        sp.spoolNo.toLowerCase().includes(q) ||
        sp.lineNo.toLowerCase().includes(q) ||
        sp.isoDrawing.toLowerCase().includes(q)
    );
  }, [pack, onlyActiveIso, relatedIsoAndSpools, q]);

  const shownSupports = useMemo(() => {
    const base =
      onlyActiveIso && activeIsoKey
        ? allSupports.filter((s) => s.isoDrawing && isoKey(s.isoDrawing) === activeIsoKey)
        : allSupports;
    if (!q) return base;
    return base.filter(
      (s) =>
        s.tag.toLowerCase().includes(q) ||
        s.supportCode.toLowerCase().includes(q) ||
        s.lineNo.toLowerCase().includes(q) ||
        s.bomInfo.toLowerCase().includes(q)
    );
  }, [allSupports, onlyActiveIso, activeIsoKey, q]);

  const shownItems = useMemo(() => {
    const base =
      onlyActiveIso && activeIsoKey
        ? allSmallItems.filter((it) => it.isoDrawing && isoKey(it.isoDrawing) === activeIsoKey)
        : allSmallItems;
    if (!q) return base;
    return base.filter(
      (it) =>
        it.tag.toLowerCase().includes(q) ||
        it.kindLabel.toLowerCase().includes(q) ||
        it.bomInfo.toLowerCase().includes(q) ||
        (it.lockState ?? '').toLowerCase().includes(q)
    );
  }, [allSmallItems, onlyActiveIso, activeIsoKey, q]);

  const openDrawing = (isoDrawing?: string, spotId?: string, sourcePage?: number, query?: string) => {
    if (isoDrawing && onOpenIso) {
      onOpenIso(isoDrawing, spotId);
      return;
    }
    if (sourcePage && onOpenPage) {
      onOpenPage(sourcePage, query);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-slate-950/90 backdrop-blur-xs" data-testid="map3d-drawer">
      <div className="mt-2 flex flex-1 flex-col overflow-hidden rounded-t-2xl border-t-4 border-sky-500 bg-white shadow-2xl">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-3 py-2 text-white">
          <div className="flex min-w-0 items-center gap-2">
            <Box className="h-5 w-5 shrink-0 text-sky-400" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-sky-500 px-1.5 py-0.5 text-xs font-bold text-slate-950">
                  {KIND_LABELS[effectiveTarget.kind]}
                </span>
                <span className="truncate text-xs font-bold text-amber-300" data-testid="map3d-active-code">
                  {effectiveTarget.label || effectiveTarget.code || packNo}
                </span>
              </div>
              <div className="truncate text-xs text-emerald-300">
                {focusedStatus || 'Đang nạp model 3D Block B & định vị mục tiêu...'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {activeReference && (activeReference.isoDrawing || activeReference.sourcePage) && (
              <button
                type="button"
                onClick={() =>
                  openDrawing(
                    activeReference.isoDrawing,
                    activeReference.spotId,
                    activeReference.sourcePage,
                    effectiveTarget.code
                  )
                }
                className="flex h-10 items-center gap-1 rounded-lg bg-amber-400 px-2.5 text-xs font-bold text-slate-950"
              >
                <FileText className="h-4 w-4" /> So bản vẽ
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(searchToken).catch(() => undefined);
                setCopied(true);
                setTimeout(() => setCopied(false), 2500);
              }}
              className="flex h-10 items-center gap-1 rounded-lg bg-slate-800 px-2.5 text-xs font-bold text-white"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Đã copy' : 'Copy mã'}
            </button>
            <a
              href={fullScreenBridgeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-10 items-center gap-1 rounded-lg bg-sky-600 px-2.5 text-xs font-bold text-white"
            >
              <Maximize2 className="h-3.5 w-3.5" /> Full 3D
            </a>
            <a
              href={externalOriginalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden h-10 items-center gap-1 rounded-lg bg-slate-700 px-2.5 text-xs font-bold text-white sm:inline-flex"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Web 3D
            </a>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 items-center gap-1 rounded-lg bg-red-600 px-2.5 text-xs font-bold text-white"
            >
              <X className="h-4 w-4" /> Đóng
            </button>
          </div>
        </div>

        {/* Drawing Reference Strip for instant 3D <-> ISO comparison */}
        {activeReference && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-slate-900">
            <div className="min-w-0 flex-1">
              <span className="font-bold text-amber-950">Đối chiếu bản vẽ: </span>
              <span className="font-bold">{activeReference.title}</span>
              {activeReference.detail && <span className="text-slate-700"> — {activeReference.detail}</span>}
            </div>
          </div>
        )}

        {/* Granular Pack 3D Switcher: Full Pack | ISO | Spool | Support | Van & Item nhỏ */}
        {pack && (
          <div className="border-b border-sky-200 bg-sky-50/90">
            <div className="flex items-center gap-1.5 overflow-x-auto px-3 py-1.5 text-xs">
              <button
                type="button"
                onClick={() => switchFocusTarget({ kind: 'pack', code: packNo })}
                className={`flex h-9 shrink-0 items-center gap-1 rounded-lg px-2.5 font-bold ${
                  effectiveTarget.kind === 'pack'
                    ? 'bg-slate-900 text-amber-300'
                    : 'border border-sky-300 bg-white text-sky-950'
                }`}
              >
                <Box className="h-3.5 w-3.5" /> Cả gói
              </button>

              {(
                [
                  ['SUPPORT', `Support (${allSupports.length})`, Compass],
                  ['ITEM', `Van & Item (${allSmallItems.length})`, Wrench],
                  ['ISO', `ISO (${pack.isos.length})`, FileText],
                  ['SPOOL', `Spool (${pack.spools.length})`, Layers],
                ] as const
              ).map(([id, label, Icon]) => {
                const active = panelOpen && browseTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`map3d-tab-${id.toLowerCase()}`}
                    onClick={() => {
                      if (browseTab === id) setPanelOpen((v) => !v);
                      else {
                        setBrowseTab(id);
                        setPanelOpen(true);
                      }
                    }}
                    className={`flex h-9 shrink-0 items-center gap-1 rounded-lg px-2.5 font-bold ${
                      active
                        ? 'bg-sky-800 text-white'
                        : 'border border-sky-300 bg-white text-sky-950'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setPanelOpen((v) => !v)}
                className="ml-auto flex h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 font-bold text-slate-800"
              >
                {panelOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                {panelOpen ? 'Thu gọn' : 'Mở danh sách'}
              </button>
            </div>

            {panelOpen && (
              <div className="border-t border-sky-200 bg-white px-3 py-2" data-testid="map3d-picker">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex h-9 min-w-[180px] flex-1 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs">
                    <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={
                        browseTab === 'SUPPORT'
                          ? 'Tìm tag Support (STD, SPS), mã SP-..., line...'
                          : browseTab === 'ITEM'
                            ? 'Tìm tag Van (VB, VW, DV), Strainer, RO...'
                            : browseTab === 'ISO'
                              ? 'Tìm số ISO hoặc Line No...'
                              : 'Tìm mã Spool hoặc Line No...'
                      }
                      className="h-full min-w-0 flex-1 bg-transparent font-semibold text-slate-900 outline-none"
                    />
                    {search && (
                      <button type="button" onClick={() => setSearch('')} aria-label="Xoá tìm kiếm" className="text-slate-500">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </label>
                  {browseTab !== 'ISO' && activeIsoKey && (
                    <button
                      type="button"
                      onClick={() => setOnlyActiveIso((v) => !v)}
                      className={`h-9 shrink-0 rounded-lg border px-2.5 text-xs font-bold ${
                        onlyActiveIso
                          ? 'border-sky-800 bg-sky-800 text-white'
                          : 'border-slate-300 bg-white text-slate-800'
                      }`}
                    >
                      Chỉ ISO {activeIsoKey}
                    </button>
                  )}
                </div>

                <div className="mt-2 max-h-40 overflow-y-auto pr-0.5">
                  {browseTab === 'SUPPORT' && (
                    shownSupports.length ? (
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                        {shownSupports.slice(0, 80).map((s) => {
                          const on = effectiveTarget.kind === 'sup' && effectiveTarget.code === s.tag;
                          return (
                            <div
                              key={s.tag}
                              className={`flex items-center gap-1.5 rounded-lg border p-1.5 text-xs ${
                                on
                                  ? 'border-amber-500 bg-amber-50'
                                  : 'border-slate-200 bg-slate-50/70'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  switchFocusTarget({
                                    kind: 'sup',
                                    code: s.tag,
                                    isoDrawing: s.isoDrawing,
                                    lineNo: s.lineNo,
                                  })
                                }
                                className="min-w-0 flex-1 text-left"
                              >
                                <span className="flex items-center gap-1.5">
                                  <span className="truncate font-bold text-slate-950">{s.tag}</span>
                                  {s.isoDrawing && (
                                    <span className="shrink-0 rounded bg-slate-200 px-1 py-0.5 text-[10px] font-bold text-slate-700">
                                      {isoKey(s.isoDrawing)}
                                    </span>
                                  )}
                                </span>
                                <span className="block truncate text-[11px] text-slate-700">
                                  {s.supportCode}{s.datumText ? ` · ${s.datumText}` : ''}
                                </span>
                              </button>
                              {(s.isoDrawing || s.sourcePage) && (
                                <button
                                  type="button"
                                  onClick={() => openDrawing(s.isoDrawing, s.spotId, s.sourcePage, s.tag)}
                                  className="h-8 shrink-0 rounded-md border border-sky-400 bg-white px-2 text-[11px] font-bold text-sky-900"
                                >
                                  Bản vẽ
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="py-3 text-center text-xs text-slate-600">Không có Support nào khớp trong gói.</p>
                    )
                  )}

                  {browseTab === 'ITEM' && (
                    shownItems.length ? (
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                        {shownItems.slice(0, 80).map((it) => {
                          const on = effectiveTarget.kind === 'tag' && effectiveTarget.code === it.tag;
                          return (
                            <div
                              key={it.tag}
                              className={`flex items-center gap-1.5 rounded-lg border p-1.5 text-xs ${
                                on
                                  ? 'border-amber-500 bg-amber-50'
                                  : 'border-slate-200 bg-slate-50/70'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  switchFocusTarget({
                                    kind: 'tag',
                                    code: it.tag,
                                    isoDrawing: it.isoDrawing,
                                    lineNo: it.lineNo,
                                  })
                                }
                                className="min-w-0 flex-1 text-left"
                              >
                                <span className="flex items-center gap-1">
                                  <span className="truncate font-bold text-slate-950">{it.tag}</span>
                                  {it.lockState && (
                                    <span className="shrink-0 rounded bg-red-100 px-1 py-0.5 text-[10px] font-bold text-red-900">
                                      {it.lockState}
                                    </span>
                                  )}
                                  {it.isoDrawing && (
                                    <span className="shrink-0 rounded bg-slate-200 px-1 py-0.5 text-[10px] font-bold text-slate-700">
                                      {isoKey(it.isoDrawing)}
                                    </span>
                                  )}
                                </span>
                                <span className="block truncate text-[11px] text-slate-700">
                                  {it.kindLabel} · {it.bomInfo}
                                </span>
                              </button>
                              {(it.isoDrawing || it.sourcePage) && (
                                <button
                                  type="button"
                                  onClick={() => openDrawing(it.isoDrawing, it.spotId, it.sourcePage, it.tag)}
                                  className="h-8 shrink-0 rounded-md border border-sky-400 bg-white px-2 text-[11px] font-bold text-sky-900"
                                >
                                  Bản vẽ
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="py-3 text-center text-xs text-slate-600">Không có Van / Item nhỏ nào khớp trong gói.</p>
                    )
                  )}

                  {browseTab === 'ISO' && (
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                      {shownIsos.map((iso) => {
                        const on =
                          effectiveTarget.kind === 'iso' &&
                          stripIsoShopSuffix(effectiveTarget.code) === stripIsoShopSuffix(iso.isoDrawing);
                        return (
                          <div
                            key={`${iso.isoDrawing}-${iso.sourcePage}`}
                            className={`flex items-center gap-1.5 rounded-lg border p-1.5 text-xs ${
                              on ? 'border-sky-600 bg-sky-50' : 'border-slate-200 bg-slate-50/70'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                switchFocusTarget({
                                  kind: 'iso',
                                  code: iso.isoDrawing,
                                  isoDrawing: iso.isoDrawing,
                                  lineNo: iso.lineNo,
                                })
                              }
                              className="min-w-0 flex-1 text-left"
                            >
                              <span className="block truncate font-bold text-slate-950">
                                ISO {isoKey(iso.isoDrawing)} <span className="font-normal text-slate-600">Rev {iso.rev || '?'}</span>
                              </span>
                              <span className="block truncate text-[11px] text-slate-700">{iso.lineNo}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openDrawing(iso.isoDrawing, undefined, iso.sourcePage)}
                              className="h-8 shrink-0 rounded-md border border-sky-400 bg-white px-2 text-[11px] font-bold text-sky-900"
                            >
                              Mở ISO
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {browseTab === 'SPOOL' && (
                    <div className="flex flex-wrap gap-1.5">
                      {shownSpools.slice(0, 100).map((sp) => {
                        const on = effectiveTarget.kind === 'spool' && effectiveTarget.code === sp.spoolNo;
                        return (
                          <button
                            key={sp.spoolNo}
                            type="button"
                            title={`${sp.spoolNo} (${sp.lineNo})`}
                            onClick={() =>
                              switchFocusTarget({
                                kind: 'spool',
                                code: sp.spoolNo,
                                isoDrawing: sp.isoDrawing || relatedIsoAndSpools.iso?.isoDrawing,
                                lineNo: sp.lineNo,
                              })
                            }
                            className={`h-9 rounded-lg px-2.5 text-xs font-bold ${
                              on
                                ? 'bg-amber-500 text-slate-950'
                                : 'border border-slate-300 bg-white text-slate-800'
                            }`}
                          >
                            {shortSpoolLabel(sp.spoolNo)}
                            {sp.isoDrawing && (
                              <span className="ml-1 text-[10px] font-normal opacity-75">
                                ({isoKey(sp.isoDrawing)})
                              </span>
                            )}
                          </button>
                        );
                      })}
                      {!shownSpools.length && (
                        <p className="w-full py-3 text-center text-xs text-slate-600">Không có Spool nào khớp.</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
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
