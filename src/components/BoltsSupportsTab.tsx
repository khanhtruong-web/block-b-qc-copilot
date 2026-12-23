'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Box,
  Calculator,
  CheckCircle2,
  ClipboardList,
  Compass,
  Eye,
  Flame,
  Search,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {
  A12_FIVE_COMMON_MISTAKES_VI,
  A12_SEVEN_STEPS_VI,
  BOLT_COLOR_CODE_RAL,
  GRE_CURING_TABLE_HOURS,
  GRE_QUICKLOCK_SPECS,
  GRE_TORQUE_TABLE,
  PSX60_POT_LIFE,
  SUPPORT_CODE_LIBRARY,
} from '@/data/project-standards';
import {
  calculateA12Kits,
  computeAsmePcc1Torque,
  getTorqueRecommendation,
} from '@/lib/rules-engine';
import {
  A12CoatingRecord,
  FlangeJointRecord,
  PipeSupportRecord,
  PunchItem,
  TestPackData,
} from '@/types/qc';

interface BoltsSupportsTabProps {
  pack: TestPackData | null;
  a12Records: A12CoatingRecord[];
  onToggleFlangeField: (
    uniqueTag: string,
    field: 'verified' | 'gasketReplacedNew' | 'flangeCoverInstalled'
  ) => void;
  onToggleSupportVerified: (tag: string) => void;
  onSaveA12Record: (rec: A12CoatingRecord) => void;
  onRaisePunch: (data: {
    isoDrawing?: string;
    lineNo?: string;
    tagNo?: string;
    sourcePage?: number;
    discipline?: PunchItem['discipline'];
    title?: string;
  }) => void;
  onOpenPdfPage: (page: number, query?: string) => void;
  onOpenMap3D: (code: string) => void;
  onOpenOpsFindings: (code: string) => void;
}

export default function BoltsSupportsTab({
  pack,
  a12Records,
  onToggleFlangeField,
  onToggleSupportVerified,
  onSaveA12Record,
  onRaisePunch,
  onOpenPdfPage,
  onOpenMap3D,
  onOpenOpsFindings,
}: BoltsSupportsTabProps) {
  const [subTab, setSubTab] = useState<'BOLTS' | 'SUPPORTS' | 'A12_GRE'>('BOLTS');

  // Torque Validator state
  const [calcIsGre, setCalcIsGre] = useState(true);
  const [calcSize, setCalcSize] = useState('10"');
  const [calcRating, setCalcRating] = useState('150#');
  const [calcHotOil, setCalcHotOil] = useState(false);
  const [calcTempC, setCalcTempC] = useState(74);
  const [flangeSearch, setFlangeSearch] = useState('');
  const [flangeFilter, setFlangeFilter] = useState<'ALL' | 'ALERT' | 'PENDING'>('ALL');

  // ASME PCC-1 custom calc
  const [pccK, setPccK] = useState(0.2);
  const [pccDiaMm, setPccDiaMm] = useState(22.2);
  const [pccLoadKn, setPccLoadKn] = useState(85.7);

  // Support state
  const [suppSearch, setSuppSearch] = useState('');
  const [suppCatFilter, setSuppCatFilter] = useState<'ALL' | 'STD' | 'SPS'>('ALL');

  // A12 Kit & Joint logger state
  const [kitSize, setKitSize] = useState('2"');
  const [kitSeries, setKitSeries] = useState<'2000M' | '2420'>('2000M');
  const [kitCoating, setKitCoating] = useState<'PSX-111' | 'RP-10'>('PSX-111');
  const [kitJoints, setKitJoints] = useState(10);

  const [logIso, setLogIso] = useState('');
  const [logJointNo, setLogJointNo] = useState('FJ-01');
  const [logFitting, setLogFitting] = useState<'2000M-FP-PP-G' | '2000M-FP-PP-B'>('2000M-FP-PP-G');
  const [logSize, setLogSize] = useState('2"');
  const [logWft, setLogWft] = useState('7.5');
  const [logBatch, setLogBatch] = useState('');
  const [logExp, setLogExp] = useState('');
  const [logTemp, setLogTemp] = useState('30');
  const [logHum, setLogHum] = useState('75');
  const [logTape, setLogTape] = useState(true);
  const [logSand, setLogSand] = useState(true);
  const [logMix, setLogMix] = useState(true);
  const [logVisual, setLogVisual] = useState(true);

  const torqueRec = useMemo(
    () =>
      getTorqueRecommendation({
        sizeInch: calcSize,
        rating: calcRating,
        isGre: calcIsGre,
        isHotOil: calcHotOil,
        tempC: calcTempC,
      }),
    [calcSize, calcRating, calcIsGre, calcHotOil, calcTempC]
  );

  const pccTorque = useMemo(
    () => computeAsmePcc1Torque(pccK, pccDiaMm, pccLoadKn),
    [pccK, pccDiaMm, pccLoadKn]
  );

  const kitCalc = useMemo(
    () => calculateA12Kits(kitSize, kitSeries, kitCoating, kitJoints),
    [kitSize, kitSeries, kitCoating, kitJoints]
  );

  const filteredFlanges = useMemo(() => {
    if (!pack) return [];
    const q = flangeSearch.trim().toLowerCase();
    return pack.flanges.filter((f) => {
      if (flangeFilter === 'ALERT' && f.facing !== 'RF' && f.facing !== 'UNKNOWN') return false;
      if (flangeFilter === 'PENDING' && f.verified) return false;
      if (!q) return true;
      return (
        f.uniqueTag.toLowerCase().includes(q) ||
        f.isoDrawing.toLowerCase().includes(q) ||
        f.sizeClassType.toLowerCase().includes(q)
      );
    });
  }, [pack, flangeSearch, flangeFilter]);

  const filteredSupports = useMemo(() => {
    if (!pack) return [];
    const q = suppSearch.trim().toLowerCase();
    return pack.supports.filter((s) => {
      if (suppCatFilter === 'STD' && s.category !== 'STD') return false;
      if (suppCatFilter === 'SPS' && s.category === 'STD') return false;
      if (!q) return true;
      return (
        s.tag.toLowerCase().includes(q) ||
        s.lineNo.toLowerCase().includes(q) ||
        s.supportCode.toLowerCase().includes(q)
      );
    });
  }, [pack, suppSearch, suppCatFilter]);

  const isA12Pack = Boolean(
    pack &&
      (pack.cover.pipeSpecs.includes('A12') ||
        pack.isos.some((i) => i.flags.hasFpPpG || i.flags.hasFpPpB))
  );

  const handleSaveA12Log = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pack) return;
    const reqWft = logFitting === '2000M-FP-PP-G' ? 7 : 2;
    const mat: 'PSX-111' | 'RP-10' = logFitting === '2000M-FP-PP-G' ? 'PSX-111' : 'RP-10';
    const wftNum = Number(logWft) || 0;
    const tempNum = Number(logTemp) || 30;
    const humNum = Number(logHum) || 75;
    const pass =
      wftNum >= reqWft &&
      tempNum <= 40 &&
      humNum <= 85 &&
      logTape &&
      logSand &&
      logMix &&
      logVisual;

    onSaveA12Record({
      id: `A12-${Date.now()}`,
      packId: pack.id,
      isoDrawing: logIso || pack.isos[0]?.isoDrawing || '-',
      jointNo: logJointNo,
      sizeInch: logSize,
      fittingSeries: logFitting,
      coatingMaterial: mat,
      requiredWftMm: reqWft,
      measuredWftMm: wftNum,
      batchNo: logBatch || 'N/A',
      expiryDate: logExp || 'N/A',
      ambientTempC: tempNum,
      humidityPct: humNum,
      tape30mmVerified: logTape,
      sanding40_60GritVerified: logSand,
      mix60sVerified: logMix,
      noDefectsVerified: logVisual,
      status: pass ? 'PASS' : 'FAIL',
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-4">
      {/* Sub-tab Switcher */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-300 bg-white p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setSubTab('BOLTS')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold ${
            subTab === 'BOLTS' ? 'bg-slate-900 text-white' : 'text-slate-700'
          }`}
        >
          <Wrench className="h-4 w-4" /> Lực Siết Bích
        </button>
        <button
          type="button"
          onClick={() => setSubTab('SUPPORTS')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold ${
            subTab === 'SUPPORTS' ? 'bg-slate-900 text-white' : 'text-slate-700'
          }`}
        >
          <Compass className="h-4 w-4" /> Pipe Supports
        </button>
        <button
          type="button"
          onClick={() => setSubTab('A12_GRE')}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold ${
            subTab === 'A12_GRE' ? 'bg-red-700 text-white' : 'text-red-800'
          }`}
        >
          <Flame className="h-4 w-4" /> GRE &amp; A12 FP
        </button>
      </div>

      {/* ================== SUBTAB 1: BOLTS & TORQUE ================== */}
      {subTab === 'BOLTS' && (
        <div className="space-y-4">
          {/* Safety Lock Warning */}
          <div className="rounded-2xl border-2 border-red-600 bg-red-50 p-3.5 text-xs font-bold text-red-950">
            <AlertOctagon className="mr-1.5 inline h-4 w-4 text-red-600" />
            QUY TẮC AN TOÀN XÌ BÍCH (50010-00 Sec 5.11): Nếu phát hiện rò rỉ khi thử áp, BẮT BUỘC
            xả áp về 0 Barg trước khi siết lại! Lực xử lý không vượt quá 75% giới hạn chảy tối thiểu.
          </div>

          {/* Torque & Tensioning Validator */}
          <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <Calculator className="h-5 w-5 text-sky-700" />
              <h3 className="text-sm font-bold text-slate-950">
                Bộ kiểm soát Lực Siết &amp; Phương pháp Siết (50006-00 &amp; 50010-00)
              </h3>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  Loại Mặt Bích
                </label>
                <select
                  value={calcIsGre ? 'GRE' : 'METAL'}
                  onChange={(e) => setCalcIsGre(e.target.value === 'GRE')}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold"
                >
                  <option value="GRE">GRE / FRP (FF)</option>
                  <option value="METAL">Thép / Cu-Ni (RF/FF)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">Cỡ ống</label>
                <select
                  value={calcSize}
                  onChange={(e) => setCalcSize(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold"
                >
                  {[
                    '3/4"',
                    '1"',
                    '1.5"',
                    '2"',
                    '3"',
                    '4"',
                    '6"',
                    '8"',
                    '10"',
                    '12"',
                    '14"',
                    '16"',
                    '18"',
                    '20"',
                    '24"',
                  ].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">Rating</label>
                <select
                  value={calcRating}
                  onChange={(e) => setCalcRating(e.target.value)}
                  disabled={calcIsGre}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold disabled:bg-slate-100"
                >
                  {['150#', '300#', '600#', '900#', '1500#', '2500#'].map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  Nhiệt độ (°C)
                </label>
                <input
                  type="number"
                  value={calcTempC}
                  onChange={(e) => setCalcTempC(Number(e.target.value))}
                  className="h-11 w-full rounded-xl border border-slate-300 px-2.5 text-xs font-bold"
                />
              </div>

              <label className="flex h-11 cursor-pointer items-center gap-2 self-end rounded-xl border border-slate-300 bg-slate-50 px-2.5 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={calcHotOil}
                  onChange={(e) => setCalcHotOil(e.target.checked)}
                  className="h-4 w-4 accent-red-600"
                />
                Hệ Hot Oil
              </label>
            </div>

            {/* Result Output */}
            <div className="mt-3 rounded-xl border-2 border-slate-800 bg-slate-900 p-3.5 text-white">
              <div className="text-xs font-bold text-sky-300">{torqueRec.methodLabelVi}</div>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-lg bg-slate-800 p-2">
                  <div className="text-[10px] text-slate-400">Initial / Bước tăng</div>
                  <div className="text-sm font-bold">
                    {torqueRec.initialTorqueNm ?? '-'} / +{torqueRec.incrementNm ?? '-'} Nm
                  </div>
                </div>
                <div className="rounded-lg bg-slate-800 p-2">
                  <div className="text-[10px] text-slate-400">Target / Rec Torque</div>
                  <div className="text-sm font-bold text-emerald-400">
                    {torqueRec.recommendedTorqueNm ?? '-'} Nm
                  </div>
                </div>
                <div className="rounded-lg bg-slate-800 p-2">
                  <div className="text-[10px] text-slate-400">Max Torque (Cấm vượt)</div>
                  <div className="text-sm font-bold text-red-400">
                    {torqueRec.maxTorqueNm ?? '-'} Nm
                  </div>
                </div>
                <div className="rounded-lg bg-slate-800 p-2">
                  <div className="text-[10px] text-slate-400">Bulong / Tensioner</div>
                  <div className="text-xs font-bold text-amber-300">
                    {torqueRec.boltSize} ({torqueRec.numBolts ?? '?'} con)
                    {torqueRec.tensionerPass1Bar
                      ? ` • P1:${torqueRec.tensionerPass1Bar} / P2:${torqueRec.tensionerPass2Bar} Bar`
                      : ''}
                  </div>
                </div>
              </div>
              <div className="mt-2.5 space-y-1 text-[11px] text-slate-200">
                <div>• {torqueRec.lubricantRuleVi}</div>
                <div>• {torqueRec.washerAndAlignmentVi}</div>
                <div className="text-slate-400">Nguồn: {torqueRec.sourceRef}</div>
              </div>
            </div>

            {/* GRE Quick Torque Table */}
            <details className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <summary className="cursor-pointer text-xs font-bold text-slate-900">
                Xem đầy đủ Bảng Lực Siết Bích GRE (PQ-CPC0-CNS-PCD-MPC-50006-00 p.26)
              </summary>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600">
                      <th className="py-1.5">Size</th>
                      <th>Initial</th>
                      <th>Inc</th>
                      <th>Rec (Nm)</th>
                      <th className="text-red-700">Max (Nm)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {GRE_TORQUE_TABLE.map((r) => (
                      <tr key={r.sizeLabel} className="border-b border-slate-200">
                        <td className="py-1.5 font-bold">{r.sizeLabel}</td>
                        <td>{r.initialNm}</td>
                        <td>{r.incrementNm}</td>
                        <td className="font-bold text-emerald-700">{r.recommendedNm}</td>
                        <td className="font-bold text-red-700">{r.maxNm}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>

            {/* ASME PCC-1 & Bolt Color Code */}
            <details className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <summary className="cursor-pointer text-xs font-bold text-slate-900">
                Máy tính ASME PCC-1 (T = K·D·F/1000) &amp; Bảng màu Bulong RAL (50010-00)
              </summary>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] font-bold">Nut Factor K</label>
                  <input
                    type="number"
                    step="0.01"
                    value={pccK}
                    onChange={(e) => setPccK(Number(e.target.value))}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold">Bolt D (mm)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={pccDiaMm}
                    onChange={(e) => setPccDiaMm(Number(e.target.value))}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold">Bolt Load F (kN)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={pccLoadKn}
                    onChange={(e) => setPccLoadKn(Number(e.target.value))}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold"
                  />
                </div>
              </div>
              <div className="mt-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-amber-300">
                Target Torque ASME PCC-1 = {pccTorque} Nm
              </div>
              <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                {BOLT_COLOR_CODE_RAL.map((b) => (
                  <div key={b.ral} className="flex items-center gap-2 text-[11px]">
                    <span
                      className="inline-block h-3.5 w-3.5 rounded-full border border-slate-400"
                      style={{ backgroundColor: b.hex }}
                    />
                    <b>{b.color} ({b.ral}):</b>
                    <span className="text-slate-700">{b.material}</span>
                  </div>
                ))}
              </div>
            </details>
          </div>

          {/* Active Pack Flange Tracker */}
          {pack && (
            <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-950">
                  Flange Tracker P-05A ({pack.flanges.length} mối nối)
                </h3>
                <div className="flex gap-1">
                  {[
                    { id: 'ALL', label: 'Tất cả' },
                    { id: 'ALERT', label: 'Bẫy RF/Thiếu' },
                    { id: 'PENDING', label: 'Chưa XN' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFlangeFilter(f.id as typeof flangeFilter)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                        flangeFilter === f.id
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative mt-2.5">
                <Search className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={flangeSearch}
                  onChange={(e) => setFlangeSearch(e.target.value)}
                  placeholder="Tìm Unique Tag (VD: 02539-01-FLJ-10), ISO hoặc Size..."
                  className="h-10 w-full rounded-xl border border-slate-300 pl-9 pr-3 text-xs"
                />
              </div>

              <div className="mt-3 space-y-2.5">
                {filteredFlanges.slice(0, 60).map((fl: FlangeJointRecord) => {
                  const rec = getTorqueRecommendation({
                    sizeInch: fl.sizeInch || '2"',
                    rating: fl.rating || '150#',
                    isGre: fl.isGreFlange,
                  });
                  const isAlert = fl.facing === 'RF' || fl.facing === 'UNKNOWN';
                  return (
                    <div
                      key={fl.uniqueTag}
                      className={`rounded-xl border-2 p-3 text-xs ${
                        fl.verified
                          ? 'border-emerald-500 bg-emerald-50/40'
                          : isAlert
                            ? 'border-red-500 bg-red-50/60'
                            : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-slate-950">
                            #{fl.no} • {fl.uniqueTag}
                          </span>
                          <span className="ml-2 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {fl.sizeClassType || fl.sizeInch}
                          </span>
                          {isAlert && (
                            <span className="ml-1 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              {fl.facing === 'RF' ? 'BÍCH RF!' : 'THIẾU FF/RF'}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenPdfPage(fl.sourcePage, fl.uniqueTag)}
                          className="rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-bold text-white"
                        >
                          <Eye className="mr-1 inline h-3 w-3" /> Tr.{fl.sourcePage}
                        </button>
                      </div>

                      <div className="mt-1 text-[11px] text-slate-600">
                        {fl.isoDrawing} • Lực khuyến nghị:{' '}
                        <b className="text-emerald-800">
                          {rec.recommendedTorqueNm ?? '-'} Nm (Max {rec.maxTorqueNm ?? '-'} Nm)
                        </b>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleFlangeField(fl.uniqueTag, 'verified')}
                          className={`min-h-[38px] rounded-lg px-2.5 text-[11px] font-bold ${
                            fl.verified
                              ? 'bg-emerald-600 text-white'
                              : 'border border-slate-300 bg-white text-slate-800'
                          }`}
                        >
                          {fl.verified ? '✓ Đã kiểm lực' : 'Xác nhận lực siết'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleFlangeField(fl.uniqueTag, 'gasketReplacedNew')}
                          className={`min-h-[38px] rounded-lg px-2.5 text-[11px] font-bold ${
                            fl.gasketReplacedNew
                              ? 'bg-sky-700 text-white'
                              : 'border border-slate-300 bg-white text-slate-800'
                          }`}
                        >
                          {fl.gasketReplacedNew ? '✓ Đã thay Ron Mới' : 'Ron Mới (P05-A)'}
                        </button>
                        {isA12Pack && (
                          <button
                            type="button"
                            onClick={() => onToggleFlangeField(fl.uniqueTag, 'flangeCoverInstalled')}
                            className={`min-h-[38px] rounded-lg px-2.5 text-[11px] font-bold ${
                              fl.flangeCoverInstalled
                                ? 'bg-red-700 text-white'
                                : 'border border-red-400 bg-white text-red-800'
                            }`}
                          >
                            {fl.flangeCoverInstalled ? '✓ Đã bọc Cover A12' : 'Flange Cover A12'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================== SUBTAB 2: PIPE SUPPORTS ================== */}
      {subTab === 'SUPPORTS' && (
        <div className="space-y-4">
          {/* OPS Findings Quick Access Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-slate-800 bg-slate-900 p-3.5 text-white shadow-sm">
            <div>
              <div className="text-sm font-bold text-amber-300">
                OPS Findings &amp; Action Tracking (Pipe Supports Block B)
              </div>
              <div className="text-[11px] text-slate-300">
                Mở trực tiếp bảng tổng hợp lỗi thực địa &amp; tiến độ khắc phục OPS Findings.
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenOpsFindings(pack?.cover.testPackNo || '')}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 text-xs font-bold text-slate-950"
            >
              <ClipboardList className="h-4 w-4" /> Mở OPS Findings
            </button>
          </div>

          {/* Mandatory GRE Support Rules */}
          <div className="rounded-2xl border-2 border-amber-500 bg-amber-50 p-4 text-xs text-slate-900">
            <h3 className="font-bold text-amber-950">
              <AlertTriangle className="mr-1.5 inline h-4 w-4 text-amber-700" />
              4 CHỐT CHẶN GỐI ĐỠ NGOÀI BÃI (PQ-CPC0-PIP-STD-MPC-00003-00 &amp; OPS Findings)
            </h3>
            <ul className="mt-1.5 space-y-1">
              <li>
                • <b>Bẫy đường kính -FP (A12):</b> Kẹp <code>A01-2000M-FP</code> lớn hơn{' '}
                <code>A01-2000M</code> +7mm vỏ chống cháy mỗi bên. Kẹp sai sẽ bóp nát lớp FP!
              </li>
              <li>
                • <b>CẤM hàn Shoe ống GRE:</b> Phải có <b>Rubber Lined</b> và giữ nguyên{' '}
                <i>CLAMP SHOE NOT WELD TO SECONDARY SUPPORT</i>.
              </li>
              <li>
                • <b>Weep Hole &amp; Vát cạnh:</b> Bịt weep hole bằng <b>Mastic</b> (CẤM hàn kín);
                mài vát cạnh sắc tối thiểu <b>2 mm</b> (ISO 8501-3 P3) trước khi sơn.
              </li>
              <li>
                • <b>Hướng nhìn Orientation:</b> Chữ <code>N</code> = View looking North; chỉnh
                guide gap đúng theo ghi chú <i>GUIDE WILL ADJUST AS PER SITE CONDITION</i>.
              </li>
            </ul>
          </div>

          {/* Active Pack Supports */}
          {pack && (
            <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-950">
                  Danh sách Pipe Support trong gói ({pack.supports.length})
                </h3>
                <div className="flex gap-1">
                  {(['ALL', 'STD', 'SPS'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSuppCatFilter(c)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                        suppCatFilter === c
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative mt-2.5">
                <Search className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={suppSearch}
                  onChange={(e) => setSuppSearch(e.target.value)}
                  placeholder="Tìm Tag Support (XPMZD-STD-..., SPS-...), Line No., Mã SP-24..."
                  className="h-10 w-full rounded-xl border border-slate-300 pl-9 pr-3 text-xs"
                />
              </div>

              <div className="mt-3 space-y-2.5">
                {filteredSupports.slice(0, 60).map((sp: PipeSupportRecord) => (
                  <div
                    key={`${sp.tag}-${sp.sourcePage}`}
                    className={`rounded-xl border-2 p-3 text-xs ${
                      sp.verified
                        ? 'border-emerald-500 bg-emerald-50/40'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-950">{sp.tag}</span>
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {sp.supportCode}
                          </span>
                          {sp.orientation && (
                            <span className="rounded bg-amber-300 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                              Ori: {sp.orientation}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] font-semibold text-sky-800">
                          {sp.lineNo || 'Multiple lines'}
                        </div>
                        {sp.datum && (
                          <div className="text-[11px] text-slate-600">
                            Datum: E {sp.datum.east} • N {sp.datum.north} • U {sp.datum.vertical}
                          </div>
                        )}
                      </div>

                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenPdfPage(sp.sourcePage, sp.tag)}
                          className="rounded-lg bg-slate-900 px-2 py-1.5 text-[11px] font-bold text-white"
                        >
                          Tr.{sp.sourcePage}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenOpsFindings(sp.tag)}
                          title="Tra cứu mã Support trên OPS Findings"
                          className="rounded-lg bg-amber-400 px-2 py-1.5 text-[11px] font-bold text-slate-950"
                        >
                          OPS
                        </button>
                        {sp.lineNo && (
                          <button
                            type="button"
                            onClick={() => onOpenMap3D(sp.lineNo)}
                            className="rounded-lg bg-sky-600 px-2 py-1.5 text-[11px] font-bold text-white"
                          >
                            <Box className="inline h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleSupportVerified(sp.tag)}
                        className={`min-h-[38px] rounded-lg px-2.5 text-[11px] font-bold ${
                          sp.verified
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-300 bg-white text-slate-800'
                        }`}
                      >
                        {sp.verified ? '✓ Đạt kiểm tra Support' : 'Xác nhận Đạt'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRaisePunch({
                            tagNo: sp.tag,
                            lineNo: sp.lineNo,
                            sourcePage: sp.sourcePage,
                            discipline: 'SUPPORT',
                            title: `Lỗi gối đỡ ${sp.tag} (${sp.supportCode})`,
                          })
                        }
                        className="min-h-[38px] rounded-lg border border-red-500 bg-white px-2.5 text-[11px] font-bold text-red-700"
                      >
                        + Punch Support
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Support Code Reference Library */}
          <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-bold text-slate-950">
              Thư viện nhận diện nhanh Support Code (00003-00 &amp; OPS Findings)
            </h3>
            <div className="mt-2.5 space-y-2.5">
              {SUPPORT_CODE_LIBRARY.map((item) => (
                <div key={item.code} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-slate-950">{item.code}</div>
                    <button
                      type="button"
                      onClick={() => onOpenOpsFindings(item.code.split(' ')[0])}
                      className="rounded-lg bg-amber-400 px-2 py-1 text-[10px] font-bold text-slate-950"
                    >
                      Tra OPS
                    </button>
                  </div>
                  <div className="font-semibold text-sky-900">{item.titleVi}</div>
                  {item.odTrapNote && (
                    <div className="mt-1 rounded-lg bg-red-100 p-2 font-bold text-red-900">
                      {item.odTrapNote}
                    </div>
                  )}
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-slate-700">
                    {item.keyChecksVi.map((k, idx) => (
                      <li key={idx}>{k}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================== SUBTAB 3: GRE BONDING & A12 FIRE PROTECTION ================== */}
      {subTab === 'A12_GRE' && (
        <div className="space-y-4">
          {/* Color Coding Distinction */}
          <div className="rounded-2xl border-2 border-red-700 bg-red-50 p-4 text-xs text-red-950">
            <h3 className="text-sm font-bold">
              <ShieldCheck className="mr-1.5 inline h-5 w-5 text-red-700" />
              CỔNG CHỐNG CHÁY GRE HỆ A12 (WI A12 &amp; 50006-00 App. 6, 7, 8)
            </h3>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-red-300 bg-white p-2.5">
                <div className="font-bold text-red-800">1. Phân biệt màu sơn A12 vs A10</div>
                <p className="mt-1 text-slate-700">
                  • <b>Ống GRE A12:</b> Đã có lớp vỏ chống cháy 7mm sẵn — <b>KHÔNG</b> sơn phủ màu
                  ngoài.
                  <br />• <b>Nhánh Cu-Ni trong A12 &amp; Ống A10:</b> Vẫn sơn màu đỏ{' '}
                  <b>RAL 3000 (BD-12)</b>.
                </p>
              </div>
              <div className="rounded-xl border border-red-300 bg-white p-2.5">
                <div className="font-bold text-red-800">2. Chọn đúng Keo theo nhãn Fitting</div>
                <p className="mt-1 text-slate-700">
                  • <b>Fitting FP-PP-G:</b> Phủ <b>PSX-111</b> (Kit 3oz, Cam đỏ, JF30/HF30-60) →{' '}
                  <b>WFT &gt;= 7 mm</b>.
                  <br />• <b>Fitting FP-PP-B:</b> Phủ <b>RP-10</b> (Kit 6oz, Đen, L3 WD) →{' '}
                  <b>WFT &gt;= 2 mm</b>.
                  <br />• <i>Cả 2 đều NOT FOR BONDING (không dùng để dán ống!).</i>
                </p>
              </div>
            </div>
          </div>

          {/* Kit Quantity Calculator */}
          <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-bold text-slate-950">
              Tính nhanh định mức Kit Chống Cháy (PSX-111 / RP-10)
            </h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div>
                <label className="text-[11px] font-bold text-slate-600">Loại keo</label>
                <select
                  value={kitCoating}
                  onChange={(e) => setKitCoating(e.target.value as 'PSX-111' | 'RP-10')}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-2 text-xs font-bold"
                >
                  <option value="PSX-111">PSX-111 (FP-PP-G, &gt;=7mm)</option>
                  <option value="RP-10">RP-10 (FP-PP-B, &gt;=2mm)</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Dòng ống</label>
                <select
                  value={kitSeries}
                  onChange={(e) => setKitSeries(e.target.value as '2000M' | '2420')}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-2 text-xs font-bold"
                >
                  <option value="2000M">2000M-FP</option>
                  <option value="2420">2420</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Cỡ ống</label>
                <select
                  value={kitSize}
                  onChange={(e) => setKitSize(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-2 text-xs font-bold"
                >
                  {[
                    '1"',
                    '1.5"',
                    '2"',
                    '3"',
                    '4"',
                    '6"',
                    '8"',
                    '10"',
                    '12"',
                    '14"',
                    '16"',
                    '18"',
                    '20"',
                    '24"',
                  ].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Số mối nối</label>
                <input
                  type="number"
                  min={1}
                  value={kitJoints}
                  onChange={(e) => setKitJoints(Math.max(1, Number(e.target.value)))}
                  className="h-10 w-full rounded-xl border border-slate-300 px-2.5 text-xs font-bold"
                />
              </div>
            </div>
            <div className="mt-2.5 rounded-xl bg-slate-900 p-3 text-xs text-white">
              {kitCalc.perJoint === null ? (
                <span className="text-amber-300">Không áp dụng cho cấu hình size/dòng này.</span>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Định mức: <b>{kitCalc.perJoint}</b> {kitCalc.unitLabel}/mối
                  </span>
                  <span className="text-sm font-bold text-emerald-400">
                    Cần chuẩn bị: {kitCalc.roundedUp} {kitCalc.unitLabel} (tính toán: {kitCalc.rawTotal})
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* 7-Step Checklist & 5 Common Mistakes */}
          <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-bold text-slate-950">
              Quy trình 7 bước Phủ Chống Cháy &amp; 5 Lỗi Cấm Ngoài Bãi
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-800">
              {A12_SEVEN_STEPS_VI.map((step, idx) => (
                <li key={idx} className="rounded-lg bg-slate-50 p-2">
                  {step}
                </li>
              ))}
            </ul>
            <div className="mt-3 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-950">
              <div className="font-bold">5 Lỗi thường gặp phải loại bỏ / mài phủ lại (40–60 grit):</div>
              <ul className="mt-1 space-y-0.5">
                {A12_FIVE_COMMON_MISTAKES_VI.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Digital A12 WFT Inspection Logger */}
          {pack && (
            <form
              onSubmit={handleSaveA12Log}
              className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm"
            >
              <h3 className="text-sm font-bold text-slate-950">
                Kiểm tra &amp; Lưu Nhật ký Phủ Chống Cháy Mối Dán A12 (WFT Gate)
              </h3>
              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div>
                  <label className="text-[11px] font-bold">ISO Drawing</label>
                  <input
                    type="text"
                    value={logIso}
                    onChange={(e) => setLogIso(e.target.value)}
                    placeholder={pack.isos[0]?.isoDrawing || 'ISO-01288'}
                    className="h-10 w-full rounded-xl border border-slate-300 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold">Joint No.</label>
                  <input
                    type="text"
                    value={logJointNo}
                    onChange={(e) => setLogJointNo(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 px-2.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold">Fitting Series</label>
                  <select
                    value={logFitting}
                    onChange={(e) => {
                      const val = e.target.value as '2000M-FP-PP-G' | '2000M-FP-PP-B';
                      setLogFitting(val);
                      setLogWft(val === '2000M-FP-PP-G' ? '7.5' : '2.5');
                    }}
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-2 text-xs font-bold"
                  >
                    <option value="2000M-FP-PP-G">FP-PP-G (PSX-111 &gt;=7mm)</option>
                    <option value="2000M-FP-PP-B">FP-PP-B (RP-10 &gt;=2mm)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold">WFT đo thực tế (mm)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={logWft}
                    onChange={(e) => setLogWft(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 px-2.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold">Cỡ ống</label>
                  <input
                    type="text"
                    value={logSize}
                    onChange={(e) => setLogSize(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold">Batch No.</label>
                  <input
                    type="text"
                    value={logBatch}
                    onChange={(e) => setLogBatch(e.target.value)}
                    placeholder="Lot/Batch"
                    className="h-10 w-full rounded-xl border border-slate-300 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold">Hạn dùng (Expiry Date)</label>
                  <input
                    type="text"
                    value={logExp}
                    onChange={(e) => setLogExp(e.target.value)}
                    placeholder="YYYY-MM-DD"
                    className="h-10 w-full rounded-xl border border-slate-300 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold">Nhiệt độ (°C &lt;=40)</label>
                  <input
                    type="number"
                    value={logTemp}
                    onChange={(e) => setLogTemp(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold">Độ ẩm (% &lt;=85)</label>
                  <input
                    type="number"
                    value={logHum}
                    onChange={(e) => setLogHum(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-300 px-2.5 text-xs"
                  />
                </div>
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
                <label className="flex items-center gap-1.5 font-semibold">
                  <input type="checkbox" checked={logTape} onChange={(e) => setLogTape(e.target.checked)} />
                  Dán băng keo giới hạn 30 mm
                </label>
                <label className="flex items-center gap-1.5 font-semibold">
                  <input type="checkbox" checked={logSand} onChange={(e) => setLogSand(e.target.checked)} />
                  Mài 40–60 grit, sạch khô
                </label>
                <label className="flex items-center gap-1.5 font-semibold">
                  <input type="checkbox" checked={logMix} onChange={(e) => setLogMix(e.target.checked)} />
                  Trộn 100% kit &gt;= 60 giây
                </label>
                <label className="flex items-center gap-1.5 font-semibold">
                  <input type="checkbox" checked={logVisual} onChange={(e) => setLogVisual(e.target.checked)} />
                  Kín mép, không rỗ/nứt/chảy
                </label>
              </div>

              <button
                type="submit"
                className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 text-xs font-bold text-white"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Ghi nhận kiểm tra A12 Joint
              </button>

              {a12Records.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  {a12Records.map((r) => (
                    <div
                      key={r.id}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                        r.status === 'PASS'
                          ? 'border-emerald-400 bg-emerald-50'
                          : 'border-red-500 bg-red-50'
                      }`}
                    >
                      <div>
                        <b>
                          {r.jointNo} ({r.sizeInch})
                        </b>{' '}
                        • {r.coatingMaterial} • WFT: <b>{r.measuredWftMm} mm</b> (Req &gt;=
                        {r.requiredWftMm} mm)
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold text-white ${
                          r.status === 'PASS' ? 'bg-emerald-600' : 'bg-red-600'
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </form>
          )}

          {/* Quick-Lock, Pot Life & Curing Reference */}
          <details className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm">
            <summary className="cursor-pointer text-xs font-bold text-slate-950">
              Tra cứu thông số dán keo PSX-60 (Quick-Lock, Pot Life &amp; Curing Table 2.1)
            </summary>
            <div className="mt-3 space-y-3 text-xs">
              <div>
                <div className="font-bold text-sky-900">1. Quick-Lock (1&quot;–6&quot;):</div>
                <div className="mt-1 overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-300">
                        <th>Size</th>
                        <th>Độ sâu cắm</th>
                        <th>QLM OD (mm)</th>
                        <th>Shaving (mm)</th>
                        <th>Shaver</th>
                      </tr>
                    </thead>
                    <tbody>
                      {GRE_QUICKLOCK_SPECS.map((q) => (
                        <tr key={q.size} className="border-b border-slate-200">
                          <td className="py-1 font-bold">{q.size}</td>
                          <td>{q.insertDepthMm} ±3</td>
                          <td>
                            {q.minOdMm}–{q.maxOdMm}
                          </td>
                          <td>
                            {q.minShaveMm}–{q.maxShaveMm}
                          </td>
                          <td>{q.shaver}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <div className="font-bold">2. Pot Life keo PSX-60 (Hết giờ phải bỏ):</div>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {PSX60_POT_LIFE.map((p) => (
                      <span key={p.tempC} className="rounded bg-white px-2 py-1 text-[11px] font-bold">
                        {p.tempC}°C: {p.minutes} phút
                      </span>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <div className="font-bold">3. Gia nhiệt 100–150°C (Max &lt;= 4h):</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {GRE_CURING_TABLE_HOURS.map((c) => (
                      <span key={c.size} className="rounded bg-white px-1.5 py-0.5 text-[10px]">
                        <b>{c.size}</b>: CI {c.ci}h / CO {c.co}h
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
