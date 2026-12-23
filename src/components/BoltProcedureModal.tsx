'use client';

import { AlertTriangle, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, FileText, FileUp, ShieldAlert, Wrench, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { boltColour } from '@/data/colour-codes';
import {
  STAINLESS_ROWS,
  cuniTorqueTable,
  decimal,
  formatInch,
  kitTorqueTable,
  rubberTorqueTable,
  tensionTableExact,
  torqueTableExact,
} from '@/data/bolting';
import { GRE_TORQUE_TABLE } from '@/data/project-standards';
import { getPdf, savePdf } from '@/lib/db';
import { PackContext, flangeFacts, flangeRefs, inch, isoKey } from '@/lib/iso-checks';
import type { IsoSheet, IsoSpot } from '@/lib/iso-parser';
import { openPdf } from '@/lib/pdf-session';
import { BOLT_DOC_NO, BOLT_DOC_REV, BOLT_DOC_TITLE } from '@/lib/torque';

const BOLT_PDF_KEY = 'STD:BOLT_50010';

interface Props {
  sheet: IsoSheet;
  spot: IsoSpot;
  ctx: PackContext;
  onOpenP05Page?: (page: number, query?: string) => void;
  onClose: () => void;
}

/**
 * Cửa sổ đối chiếu trực tiếp mối bích trên ISO theo quy trình
 * PQ-CPC0-CNS-PCD-MPC-50010-00 Rev N02 (Flange Management & Bolt Tightening Procedure)
 * đúng bảng lực siết theo Item Code trong ISO + so sánh chéo với P-05A.
 */
export default function BoltProcedureModal({ sheet, spot, ctx, onOpenP05Page, onClose }: Props) {
  const facts = useMemo(() => flangeFacts(spot, sheet, ctx), [spot, sheet, ctx]);
  const { own, borrowed } = useMemo(() => flangeRefs(spot, sheet), [spot, sheet]);
  const bomRows = useMemo(() => [...own, ...borrowed], [own, borrowed]);
  const { torque } = facts;
  const { proc } = torque;
  const boltHue = facts.bolt ? boltColour(facts.bolt.desc) : undefined;
  const rec = facts.record;

  const [hasLocalPdf, setHasLocalPdf] = useState(false);
  const [pdfPage, setPdfPage] = useState<number | null>(null);
  const [pdfTotal, setPdfTotal] = useState(57);
  const [pdfRender, setPdfRender] = useState<{ page: number; url?: string; err?: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const tableWrapRef = useRef<HTMLDivElement>(null);
  const activeRowRef = useRef<HTMLTableRowElement>(null);

  // Auto-scroll ONLY the inner table container so Section 1 stays cleanly visible at top
  useEffect(() => {
    const t = setTimeout(() => {
      const wrap = tableWrapRef.current;
      const row = activeRowRef.current;
      if (!wrap || !row) return;
      const targetTop = row.offsetTop - wrap.clientHeight / 2 + row.clientHeight / 2;
      wrap.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }, 120);
    return () => clearTimeout(t);
  }, [spot.id]);

  // Check if user attached local 50010-00 PDF on device
  useEffect(() => {
    let dead = false;
    getPdf(BOLT_PDF_KEY)
      .then((b) => !dead && setHasLocalPdf(Boolean(b)))
      .catch(() => undefined);
    return () => {
      dead = true;
    };
  }, []);

  // Render exact PDF page from local IndexedDB if user opened PDF preview
  useEffect(() => {
    if (pdfPage === null) return;
    let dead = false;
    let made = '';
    const targetPage = pdfPage;
    (async () => {
      const blob = await getPdf(BOLT_PDF_KEY);
      if (!blob) throw new Error('Chưa có file PDF 50010-00 trên máy.');
      const doc = await openPdf(blob);
      try {
        if (!dead) setPdfTotal(doc.numPages);
        const clamped = Math.max(1, Math.min(targetPage, doc.numPages));
        const pg = await doc.getPage(clamped);
        const vp = pg.getViewport({ scale: 1.65 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(vp.width);
        canvas.height = Math.round(vp.height);
        const c2d = canvas.getContext('2d');
        if (!c2d) throw new Error('Không vẽ được trang PDF');
        await pg.render({ canvas, canvasContext: c2d, viewport: vp }).promise;
        pg.cleanup();
        const outBlob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', 0.9));
        if (!outBlob || dead) return;
        made = URL.createObjectURL(outBlob);
        setPdfRender({ page: targetPage, url: made });
      } finally {
        await doc.loadingTask.destroy();
      }
    })().catch((e: unknown) => !dead && setPdfRender({ page: targetPage, err: e instanceof Error ? e.message : 'Không mở được trang PDF' }));
    return () => {
      dead = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [pdfPage]);

  const pdfBusy = pdfPage !== null && pdfRender?.page !== pdfPage;
  const pdfUrl = pdfPage !== null && pdfRender?.page === pdfPage ? (pdfRender.url ?? '') : '';
  const pdfErr = pdfPage !== null && pdfRender?.page === pdfPage ? (pdfRender.err ?? '') : '';

  const attachLocalPdf = async (file: File) => {
    try {
      await savePdf(BOLT_PDF_KEY, file);
      setHasLocalPdf(true);
      setPdfRender(null);
      setPdfPage(proc.page);
    } catch (e) {
      setPdfRender({ page: proc.page, err: e instanceof Error ? e.message : 'Không lưu được file PDF' });
      setPdfPage(proc.page);
    }
  };

  // Cross-check P-05A record against ISO & 50010-00
  const p05Check = useMemo(() => {
    if (!rec) return { status: 'MISSING' as const, msg: 'Chưa thấy dòng này trong bảng P-05A của gói.' };
    const issues: string[] = [];
    if (facts.size && rec.sizeInch && Math.abs(inch(rec.sizeInch) - facts.size) > 0.01) {
      issues.push(`Cỡ ống lệch: ISO ${facts.sizeText} vs P-05A ${rec.sizeInch}`);
    }
    if (facts.facing && rec.facing !== 'UNKNOWN' && rec.facing !== facts.facing) {
      issues.push(`Mặt bích lệch: ISO ${facts.facing} vs P-05A ${rec.facing}`);
    }
    const p05Nm = rec.torqueLoadSpec.match(/(\d+(?:\.\d+)?)\s*N\.?m/i)?.[1];
    if (p05Nm && torque.nm !== undefined && Math.abs(Number(p05Nm) - torque.nm) > 2) {
      issues.push(`Lực siết lệch: 50010-00 yêu cầu ${torque.nm} Nm vs P-05A ghi ${p05Nm} Nm`);
    }
    if (issues.length) return { status: 'WARN' as const, msg: issues.join(' · ') };
    return { status: 'OK' as const, msg: 'Thông số P-05A phù hợp với ISO & 50010-00.' };
  }, [rec, facts, torque]);

  // Primary flange Item Code summary
  const flangeBom = own.find((r) => r.cat === 'FLANGES');
  const gasketBom = own.find((r) => r.cat === 'GASKETS');
  const boltBom = own.find((r) => r.cat === 'BOLTS') ?? borrowed[0];
  const itemCodes = bomRows.map((r) => r.code).filter(Boolean);

  const isNearSize = (s: number) => Math.abs(s - proc.size) < 0.05;
  const isNearDia = (d: string) => Boolean(proc.dia && Math.abs(decimal(d) - decimal(proc.dia)) < 0.01);

  const app7Rows = useMemo(
    () => (proc.tableKind === 'APP7_A' || proc.tableKind === 'APP7_B' ? torqueTableExact(proc.rating, proc.tableKind === 'APP7_B') : []),
    [proc]
  );
  const app12Rows = useMemo(
    () => (proc.tensionPage && (proc.tableKind === 'APP7_A' || proc.tableKind === 'APP7_B') ? tensionTableExact(proc.rating, proc.tableKind === 'APP7_B') : []),
    [proc]
  );
  const kitRows = useMemo(() => (proc.tableKind === 'KIT' ? kitTorqueTable(proc.rating) : []), [proc]);
  const cuniRows = useMemo(() => (proc.tableKind === 'CUNI' ? cuniTorqueTable() : []), [proc]);
  const rubberRows = useMemo(() => (proc.tableKind === 'RUBBER' ? rubberTorqueTable() : []), [proc]);

  return (
    <div className="fixed inset-0 z-[75] flex flex-col bg-slate-950/85 backdrop-blur-xs" data-testid="bolt-50010-modal">
      <input
        ref={fileRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) attachLocalPdf(f);
        }}
      />

      <div className="mx-auto mt-2 flex w-full max-w-3xl flex-1 flex-col overflow-hidden rounded-t-2xl border-t-4 border-amber-500 bg-white shadow-2xl">
        {/* Header */}
        <header className="flex items-start justify-between gap-2 bg-slate-900 px-3 py-2.5 text-white">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded bg-amber-400 px-1.5 py-0.5 text-xs font-bold text-slate-950">
                <Wrench className="h-3.5 w-3.5" /> {BOLT_DOC_NO} ({BOLT_DOC_REV})
              </span>
              <span className="rounded bg-sky-700 px-1.5 py-0.5 text-xs font-bold text-white">
                {proc.appendix}
              </span>
            </div>
            <h2 className="mt-1 text-base leading-tight font-bold text-white">
              Đối chiếu lực siết mối {isoKey(sheet.isoDrawing)}-{spot.tag ?? spot.title}
            </h2>
            <p className="text-xs text-slate-300">{BOLT_DOC_TITLE} (Code 1)</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng lực siết 50010-00"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain bg-slate-100 p-3 pb-[max(16px,env(safe-area-inset-bottom))]">
          {/* 1. ISO Item Code & BOM Classification */}
          <section className="rounded-xl border border-slate-300 bg-white p-3">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <h3 className="text-xs font-bold tracking-wide text-slate-700 uppercase">
                1. Vật tư &amp; Item Code từ ISO {isoKey(sheet.isoDrawing)}
              </h3>
              <span className="rounded bg-sky-100 px-2 py-0.5 text-xs font-bold text-sky-950">
                {[facts.sizeText, facts.rating || '150#', facts.facing, facts.gre ? 'GRE' : facts.cuni ? 'Cu-Ni 90/10' : 'Kim loại']
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>

            <div className="mt-2 space-y-1.5">
              {bomRows.map((b) => {
                const prefix = b.cat === 'FLANGES' ? 'F' : b.cat === 'GASKETS' ? 'G' : b.cat === 'BOLTS' ? 'B' : 'PT';
                const isBolt = b.cat === 'BOLTS';
                return (
                  <div key={b.pt} className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 font-bold text-white tabular-nums">
                        {prefix}{b.pt}
                      </span>
                      <span className="rounded border border-sky-400 bg-white px-1.5 py-0.5 font-bold text-sky-950 tabular-nums">
                        Code: {b.code || 'Không ghi'}
                      </span>
                      <span className="font-bold text-slate-700 tabular-nums">
                        N.S {b.ns || '?'}&quot; · QTY ISO: {b.qty || '?'}
                      </span>
                      {isBolt && boltHue && (
                        <span className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-bold text-slate-900">
                          <span className="h-3 w-4 rounded-xs border border-slate-600" style={{ backgroundColor: boltHue.hex }} />
                          RAL {boltHue.ral} ({boltHue.vi})
                        </span>
                      )}
                    </div>
                    <p className="mt-1 leading-snug break-words text-slate-800">{b.desc}</p>
                  </div>
                );
              })}
            </div>

            <p className="mt-2 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs text-sky-950">
              <b>Cơ sở chọn bảng 50010-00:</b>{' '}
              {itemCodes.length ? `Item Code (${itemCodes.join(', ')})` : `BOM ${flangeBom ? `F${flangeBom.pt}` : ''} ${gasketBom ? `G${gasketBom.pt}` : ''} ${boltBom ? `B${boltBom.pt}` : ''}`}{' '}
              → <b>{proc.tableTitle}</b> ({proc.appendix}).
            </p>
          </section>

          {/* 2. Target Torque 50010-00 vs P-05A Cross-Check */}
          <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="rounded-xl border-2 border-slate-900 bg-slate-900 p-3 text-white" data-testid="bolt-50010-target">
              <div className="text-xs font-bold text-amber-300 uppercase">Chuẩn {BOLT_DOC_NO} ({proc.appendix})</div>
              <p className="mt-1 text-2xl leading-tight font-bold tabular-nums">
                {torque.nm !== undefined ? `${torque.nm} Nm` : 'Theo khuyến cáo hãng'}
              </p>
              {torque.max && (
                <p className="text-sm font-bold text-red-300 tabular-nums">
                  Cấm vượt tối đa: {torque.max} Nm
                </p>
              )}
              <dl className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
                {torque.initial && (
                  <div className="rounded bg-slate-800 px-2 py-1">
                    <dt className="text-slate-400">Bước khởi đầu</dt>
                    <dd className="font-bold tabular-nums">
                      {torque.initial} Nm{torque.step ? ` (+${torque.step} Nm)` : ''}
                    </dd>
                  </div>
                )}
                {(torque.bolts || torque.dia) && (
                  <div className="rounded bg-slate-800 px-2 py-1">
                    <dt className="text-slate-400">Bulong chuẩn</dt>
                    <dd className="font-bold tabular-nums">
                      {torque.bolts ?? '?'} × {torque.dia ?? '?'}&quot;
                    </dd>
                  </div>
                )}
                {torque.tension && (
                  <div className="col-span-2 rounded bg-slate-800 px-2 py-1">
                    <dt className="text-slate-400">Tensioner ({torque.tension.tool})</dt>
                    <dd className="font-bold text-sky-300 tabular-nums">
                      Pass 1: {torque.tension.p1} bar · Pass 2: {torque.tension.p2} bar
                    </dd>
                  </div>
                )}
              </dl>
              <p className="mt-2 text-xs leading-snug text-slate-200">{torque.note}</p>
            </div>

            {/* P-05A Cross-Check Card */}
            <div
              className={`flex flex-col justify-between rounded-xl border-2 p-3 ${
                p05Check.status === 'OK'
                  ? 'border-emerald-400 bg-emerald-50/70'
                  : p05Check.status === 'WARN'
                    ? 'border-red-500 bg-red-50'
                    : 'border-amber-400 bg-amber-50'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 uppercase">Đối chiếu P-05A trong gói</span>
                  <span
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-bold ${
                      p05Check.status === 'OK'
                        ? 'bg-emerald-700 text-white'
                        : p05Check.status === 'WARN'
                          ? 'bg-red-700 text-white'
                          : 'bg-amber-300 text-amber-950'
                    }`}
                  >
                    {p05Check.status === 'OK' ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    )}
                    {p05Check.status === 'OK' ? 'Khớp' : p05Check.status === 'WARN' ? 'Cần xem lệch' : 'Chưa có'}
                  </span>
                </div>

                {rec ? (
                  <dl className="mt-2 space-y-1 text-xs text-slate-900">
                    <div>
                      <dt className="inline text-slate-600">Unique Tag: </dt>
                      <dd className="inline font-bold">{rec.uniqueTag}</dd>
                    </div>
                    <div>
                      <dt className="inline text-slate-600">Size / Class: </dt>
                      <dd className="inline font-bold">{rec.sizeClassType || rec.sizeInch || '?'}</dd>
                    </div>
                    <div>
                      <dt className="inline text-slate-600">Torque / Load P-05A: </dt>
                      <dd className="inline font-bold">{rec.torqueLoadSpec || 'Chưa ghi'}</dd>
                    </div>
                    <div>
                      <dt className="inline text-slate-600">Trạng thái: </dt>
                      <dd className="inline font-bold">{rec.testedOrWitness}</dd>
                    </div>
                  </dl>
                ) : null}

                <p className={`mt-2 text-xs font-bold ${p05Check.status === 'WARN' ? 'text-red-900' : 'text-slate-800'}`}>
                  {p05Check.msg}
                </p>
              </div>

              {rec && onOpenP05Page && (
                <button
                  type="button"
                  onClick={() => onOpenP05Page(rec.sourcePage, rec.uniqueTag)}
                  className="mt-2.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-white px-3 text-xs font-bold text-slate-900"
                >
                  <FileText className="h-4 w-4" /> Mở tờ P-05A trong gói (Tr. {rec.sourcePage})
                </button>
              )}
            </div>
          </section>

          {/* 3. Full Verified Table from PQ-CPC0-CNS-PCD-MPC-50010-00 Rev N02 */}
          <section className="overflow-hidden rounded-xl border border-slate-300 bg-white" data-testid="bolt-50010-table">
            <div className="border-b border-slate-200 bg-slate-50 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-950">{proc.tableTitle}</h3>
                  <p className="text-xs text-slate-600">
                    Nguồn: {BOLT_DOC_NO} Rev {BOLT_DOC_REV} — {proc.appendix}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {hasLocalPdf ? (
                    <button
                      type="button"
                      onClick={() => setPdfPage(pdfPage === null ? proc.page : null)}
                      className="flex h-9 items-center gap-1 rounded-lg bg-sky-900 px-2.5 text-xs font-bold text-white"
                    >
                      <BookOpen className="h-3.5 w-3.5" /> {pdfPage === null ? `Xem PDF gốc (Tr. ${proc.page})` : 'Ẩn trang PDF'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="flex h-9 items-center gap-1 rounded-lg border border-sky-700 bg-white px-2.5 text-xs font-bold text-sky-900"
                    >
                      <FileUp className="h-3.5 w-3.5" /> Nạp PDF 50010-00 (tùy chọn)
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Optional Local PDF Exact Page Preview */}
            {pdfPage !== null && (
              <div className="border-b border-slate-300 bg-slate-900 p-2.5 text-white">
                <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-amber-300">
                    PDF gốc {BOLT_DOC_NO} — Trang {pdfPage}/{pdfTotal}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={pdfPage <= 1}
                      onClick={() => setPdfPage((n) => Math.max(1, (n ?? 1) - 1))}
                      className="flex h-8 w-8 items-center justify-center rounded bg-slate-800 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={pdfPage >= pdfTotal}
                      onClick={() => setPdfPage((n) => Math.min(pdfTotal, (n ?? 1) + 1))}
                      className="flex h-8 w-8 items-center justify-center rounded bg-slate-800 disabled:opacity-40"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPdfPage(null)}
                      className="ml-1 rounded bg-slate-700 px-2 py-1 font-bold"
                    >
                      Đóng PDF
                    </button>
                  </div>
                </div>
                {pdfBusy && <p className="py-8 text-center text-xs text-slate-300">Đang dựng trang {pdfPage}…</p>}
                {pdfErr && <p className="py-4 text-center text-xs font-bold text-red-300">{pdfErr}</p>}
                {!pdfBusy && pdfUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={pdfUrl} alt={`Trang ${pdfPage} tài liệu 50010-00`} className="mx-auto max-h-[65dvh] w-auto rounded bg-white" />
                )}
              </div>
            )}

            {/* Table Content by Matched Kind */}
            <div ref={tableWrapRef} className="max-h-72 overflow-auto">
              {proc.tableKind === 'GRE' && (
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="sticky top-0 bg-slate-100 text-slate-700">
                    <tr className="border-b border-slate-300">
                      <th className="px-3 py-2">Cỡ bích GRE</th>
                      <th className="px-2 py-2">Initial (Nm)</th>
                      <th className="px-2 py-2">Bước tăng (Nm)</th>
                      <th className="px-2 py-2 text-emerald-800">Recommended (Nm)</th>
                      <th className="px-2 py-2 text-red-800">Max (Nm)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {GRE_TORQUE_TABLE.map((r) => {
                      const hit = proc.size >= Math.max(1, r.minIn) && proc.size <= r.maxIn;
                      return (
                        <tr
                          key={r.sizeLabel}
                          ref={hit ? activeRowRef : undefined}
                          className={hit ? 'bg-amber-100 font-bold text-slate-950' : ''}
                        >
                          <td className="px-3 py-2 font-bold">
                            {r.sizeLabel}
                            {hit && <span className="ml-1.5 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] text-slate-950">Mối này</span>}
                          </td>
                          <td className="px-2 py-2">{r.initialNm}</td>
                          <td className="px-2 py-2">+{r.incrementNm}</td>
                          <td className="px-2 py-2 font-bold text-emerald-800">{r.recommendedNm}</td>
                          <td className="px-2 py-2 font-bold text-red-800">{r.maxNm}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {(proc.tableKind === 'APP7_A' || proc.tableKind === 'APP7_B') && (
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="sticky top-0 bg-slate-100 text-slate-700">
                    <tr className="border-b border-slate-300">
                      <th className="px-3 py-2">Flange Size</th>
                      <th className="px-2 py-2">No. Bolts</th>
                      <th className="px-2 py-2">Bolt Size</th>
                      <th className="px-2 py-2">Stress (MPa)</th>
                      <th className="px-2 py-2">Load (kN)</th>
                      <th className="px-2 py-2 text-emerald-800">Target Torque (Nm)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {app7Rows.map((r) => {
                      const hit = isNearSize(r.size);
                      return (
                        <tr
                          key={r.size}
                          ref={hit ? activeRowRef : undefined}
                          className={hit ? 'bg-amber-100 font-bold text-slate-950' : ''}
                        >
                          <td className="px-3 py-2 font-bold">
                            {formatInch(r.size)}
                            {hit && <span className="ml-1.5 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] text-slate-950">Mối này</span>}
                          </td>
                          <td className="px-2 py-2">{r.bolts}</td>
                          <td className="px-2 py-2">{r.dia}&quot;</td>
                          <td className="px-2 py-2">{r.mpa}</td>
                          <td className="px-2 py-2">{r.kn}</td>
                          <td className="px-2 py-2 font-bold text-emerald-800">{r.nm}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {proc.tableKind === 'STAINLESS_GT1' && (
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="sticky top-0 bg-slate-100 text-slate-700">
                    <tr className="border-b border-slate-300">
                      <th className="px-3 py-2">Bolt Size</th>
                      <th className="px-2 py-2">Load (kN)</th>
                      <th className="px-2 py-2 text-emerald-800">Torque (Nm)</th>
                      <th className="px-2 py-2">Tensioner</th>
                      <th className="px-2 py-2">P1 / P2 (Bar)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {STAINLESS_ROWS.map((r) => {
                      const hit = isNearDia(r.dia);
                      return (
                        <tr
                          key={r.dia}
                          ref={hit ? activeRowRef : undefined}
                          className={hit ? 'bg-amber-100 font-bold text-slate-950' : ''}
                        >
                          <td className="px-3 py-2 font-bold">
                            {r.dia}&quot;
                            {hit && <span className="ml-1.5 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] text-slate-950">Mối này</span>}
                          </td>
                          <td className="px-2 py-2">{r.kn}</td>
                          <td className="px-2 py-2 font-bold text-emerald-800">{r.nm}</td>
                          <td className="px-2 py-2">{r.tool}</td>
                          <td className="px-2 py-2">{r.p1} / {r.p2}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {proc.tableKind === 'KIT' && (
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="sticky top-0 bg-slate-100 text-slate-700">
                    <tr className="border-b border-slate-300">
                      <th className="px-3 py-2">Flange Size</th>
                      <th className="px-2 py-2">No. Bolts</th>
                      <th className="px-2 py-2">Bolt Size</th>
                      <th className="px-2 py-2 text-emerald-800">Target Torque (Nm)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {kitRows.map((r) => {
                      const hit = isNearSize(r.size);
                      return (
                        <tr
                          key={r.size}
                          ref={hit ? activeRowRef : undefined}
                          className={hit ? 'bg-amber-100 font-bold text-slate-950' : ''}
                        >
                          <td className="px-3 py-2 font-bold">
                            {formatInch(r.size)}
                            {hit && <span className="ml-1.5 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] text-slate-950">Mối này</span>}
                          </td>
                          <td className="px-2 py-2">{r.bolts}</td>
                          <td className="px-2 py-2">{r.dia}&quot;</td>
                          <td className="px-2 py-2 font-bold text-emerald-800">{r.nm}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {proc.tableKind === 'CUNI' && (
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="sticky top-0 bg-slate-100 text-slate-700">
                    <tr className="border-b border-slate-300">
                      <th className="px-3 py-2">Flange Size</th>
                      <th className="px-2 py-2">Bolt Size</th>
                      <th className="px-2 py-2 text-emerald-800">Target Torque (Nm)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {cuniRows.map((r) => {
                      const hit = isNearSize(r.size);
                      return (
                        <tr
                          key={r.size}
                          ref={hit ? activeRowRef : undefined}
                          className={hit ? 'bg-amber-100 font-bold text-slate-950' : ''}
                        >
                          <td className="px-3 py-2 font-bold">
                            {formatInch(r.size)}
                            {hit && <span className="ml-1.5 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] text-slate-950">Mối này</span>}
                          </td>
                          <td className="px-2 py-2">{r.dia}&quot;</td>
                          <td className="px-2 py-2 font-bold text-emerald-800">{r.nm}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {proc.tableKind === 'RUBBER' && (
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="sticky top-0 bg-slate-100 text-slate-700">
                    <tr className="border-b border-slate-300">
                      <th className="px-3 py-2">Flange Size</th>
                      <th className="px-2 py-2">150# (Nm)</th>
                      <th className="px-2 py-2">300# (Nm)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {rubberRows.map((r) => {
                      const hit = isNearSize(r.size);
                      return (
                        <tr
                          key={r.size}
                          ref={hit ? activeRowRef : undefined}
                          className={hit ? 'bg-amber-100 font-bold text-slate-950' : ''}
                        >
                          <td className="px-3 py-2 font-bold">
                            {formatInch(r.size)}
                            {hit && <span className="ml-1.5 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] text-slate-950">Mối này</span>}
                          </td>
                          <td className="px-2 py-2">{r.nm150}</td>
                          <td className="px-2 py-2">{r.nm300}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          {/* Optional Appendix 12 Tensioning Table when applicable */}
          {app12Rows.length > 0 && (
            <section className="overflow-hidden rounded-xl border border-slate-300 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-950">
                    APPENDIX 12: BOLT TENSIONING VALUES (Atlas Copco 50%) — {proc.rating}
                  </h3>
                  <p className="text-xs text-slate-600">
                    {BOLT_DOC_NO} Rev {BOLT_DOC_REV} — Trang {proc.tensionPage}
                  </p>
                </div>
                {hasLocalPdf && proc.tensionPage && (
                  <button
                    type="button"
                    onClick={() => setPdfPage(proc.tensionPage!)}
                    className="flex h-8 items-center gap-1 rounded-lg bg-sky-900 px-2.5 text-xs font-bold text-white"
                  >
                    <BookOpen className="h-3.5 w-3.5" /> PDF Tr. {proc.tensionPage}
                  </button>
                )}
              </div>
              <div className="max-h-56 overflow-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="sticky top-0 bg-slate-100 text-slate-700">
                    <tr className="border-b border-slate-300">
                      <th className="px-3 py-2">Size</th>
                      <th className="px-2 py-2">Bolts</th>
                      <th className="px-2 py-2">Piston</th>
                      <th className="px-2 py-2 text-sky-900">P1 (Bar)</th>
                      <th className="px-2 py-2 text-emerald-800">P2 (Bar)</th>
                      <th className="px-2 py-2">Load (kN)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {app12Rows.map((r) => {
                      const hit = isNearSize(r.size);
                      return (
                        <tr key={r.size} className={hit ? 'bg-amber-100 font-bold text-slate-950' : ''}>
                          <td className="px-3 py-2 font-bold">
                            {formatInch(r.size)}
                            {hit && <span className="ml-1 rounded bg-amber-500 px-1 py-0.5 text-[10px]">Mối này</span>}
                          </td>
                          <td className="px-2 py-2">{r.bolts} × {r.dia}&quot;</td>
                          <td className="px-2 py-2">{r.tool}</td>
                          <td className="px-2 py-2 font-bold text-sky-900">{r.p1}</td>
                          <td className="px-2 py-2 font-bold text-emerald-800">{r.p2}</td>
                          <td className="px-2 py-2">{r.kn}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Mandatory Safety Reminder from 50010-00 §5.10–5.11 */}
          <div className="flex items-start gap-2 rounded-xl border-l-4 border-red-700 bg-red-50 p-3 text-xs text-red-950">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <div>
              <b>Quy tắc bắt buộc ({BOLT_DOC_NO} §5.9–5.11):</b> Xả áp về 0 barg trước khi siết lại nếu rò rỉ. Ren nhô khỏi đai ốc tối thiểu 6 mm hoặc 2 bước ren (tensioner: tối thiểu 1×D). Siết chéo theo trình tự, không vượt 75% giới hạn chảy.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
