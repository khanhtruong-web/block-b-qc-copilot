'use client';

import { useMemo, useState } from 'react';
import { FIELD, Fold } from '@/components/ui';
import RubberTable from '@/components/RubberTable';
import { BOLT_COLOURS } from '@/data/colour-codes';
import { PROJECT_SHORE, TORQUE_RATINGS, decimal, torqueRow } from '@/data/bolting';
import { GRE_TORQUE_TABLE } from '@/data/project-standards';
import { GasketKind, torqueFor } from '@/lib/torque';

const SIZES = ['1/2', '3/4', '1', '1 1/2', '2', '3', '4', '6', '8', '10', '12', '14', '16', '18', '20', '24', '26', '28', '30', '32', '34', '36', '40', '42', '48'];
const RF_SIZES = ['1/2', '3/4', '1', '1 1/4', '1 1/2', '2', '2 1/2', '3', '3 1/2', '4', '5', '6', '8', '10', '12', '14', '16', '18', '20', '24'];

type Pick = 'FF' | 'RF' | 'CUNI' | 'STEEL';
const PICKS: [Pick, string, string][] = [
  ['FF', 'GRE FF–FF', 'Gasket Full Face'],
  ['RF', 'GRE FF–RF', 'Gasket cao su, KUKIL'],
  ['CUNI', 'Cu-Ni', 'Gasket Full Face'],
  ['STEEL', 'Steel', 'SPW, RTJ, kit'],
];

/** Tra lực siết theo đúng điều kiện áp dụng của từng bảng: 50010-00, 50006-00 và bảng gasket cao su KUKIL INNTOT */
export default function TorqueGuide() {
  const [pick, setPick] = useState<Pick>('FF');
  const [size, setSize] = useState('2');
  const [rating, setRating] = useState('150#');
  const [gasket, setGasket] = useState<GasketKind>('METAL');
  const [hard, setHard] = useState(false);
  const [stainless, setStainless] = useState(false);
  const [k, setK] = useState('0.2');
  const [d, setD] = useState('');
  const [f, setF] = useState('');

  const steel = pick === 'STEEL';
  const rubber = pick === 'RF' || (steel && gasket === 'RUBBER');
  const sizes = rubber ? RF_SIZES : SIZES;
  const ratings = rubber ? ['150#', '300#'] : TORQUE_RATINGS;
  // Đổi loại flange mà cỡ hoặc rating đang chọn không có trong bảng mới thì về giá trị gần đúng của dự án
  const nps = sizes.includes(size) ? size : '2';
  const cls = (steel || rubber) && ratings.includes(rating) ? rating : '150#';
  const n = decimal(nps);
  const shore = hard ? 75 : PROJECT_SHORE;
  const a = useMemo(
    () =>
      torqueFor({
        kind: pick === 'STEEL' || pick === 'CUNI' ? pick : 'GRE',
        size: n,
        rating: cls,
        gasket: steel ? gasket : 'RUBBER',
        stainless,
        mate: rubber ? 'RF' : undefined,
        shore,
        open: true,
      }),
    [pick, steel, rubber, n, cls, gasket, stainless, shore]
  );
  const std = torqueRow(cls, n);
  const calc = Number(k) * Number(d) * Number(f);

  return (
    <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-5 lg:p-4" data-testid="torque-guide">
      <div className="lg:sticky lg:top-[126px] lg:col-span-5 lg:space-y-3">
        <section className="bg-white px-3 py-3 lg:rounded-2xl lg:border lg:border-slate-200/90 lg:p-5 lg:shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
        <h1 className="text-lg font-bold">Tra lực siết flange</h1>
        <p className="text-xs text-slate-600">50010-00 Rev N02, 50006-00 và bảng gasket cao su KUKIL INNTOT cho flange RF</p>
        <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Loại flange joint">
          {PICKS.map(([v, l, sub]) => (
            <button
              key={v}
              type="button"
              aria-pressed={pick === v}
              onClick={() => setPick(v)}
              className={`min-h-14 rounded-lg border-2 px-2 py-1 leading-tight ${pick === v ? 'border-sky-900 bg-sky-900 text-white' : 'border-slate-300 bg-white text-slate-900'}`}
            >
              <span className="block text-base font-bold">{l}</span>
              <span className={`block text-xs ${pick === v ? 'text-sky-100' : 'text-slate-600'}`}>{sub}</span>
            </button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="text-sm font-bold">
            Size
            <select value={nps} onChange={(e) => setSize(e.target.value)} className={FIELD}>
              {sizes.map((s) => (
                <option key={s} value={s}>
                  {s}&quot;
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-bold">
            Rating
            <select value={cls} disabled={!steel && !rubber} onChange={(e) => setRating(e.target.value)} className={`${FIELD} disabled:bg-slate-100`}>
              {ratings.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          {steel && (
            <>
              <label className="text-sm font-bold">
                Gasket
                <select value={gasket} onChange={(e) => setGasket(e.target.value as GasketKind)} className={FIELD}>
                  <option value="METAL">SPW hoặc RTJ</option>
                  <option value="KIT">Insulation kit</option>
                  <option value="RUBBER">Cao su, flange RF</option>
                </select>
              </label>
              {!rubber && (
                <label className="text-sm font-bold">
                  Stud bolt
                  <select value={stainless ? 'S' : 'B'} onChange={(e) => setStainless(e.target.value === 'S')} className={FIELD}>
                    <option value="B">B7, B7M, L7, L7M</option>
                    <option value="S">B8M, B8T CL.2</option>
                  </select>
                </label>
              )}
            </>
          )}
          {rubber && (
            <label className={`text-sm font-bold ${steel ? '' : 'col-span-2'}`}>
              Độ cứng gasket (Shore A)
              <select value={hard ? 'H' : 'S'} onChange={(e) => setHard(e.target.value === 'H')} className={FIELD}>
                <option value="S">Dưới 75 (gasket dự án 60±5)</option>
                <option value="H">Từ 75 trở lên</option>
              </select>
            </label>
          )}
        </div>

        <div className="mt-3 rounded-xl bg-slate-900 p-4 text-white" data-testid="torque-answer" aria-live="polite">
          <p className="text-3xl leading-tight font-bold tabular-nums">{a.nm !== undefined ? `${a.nm} Nm` : 'Không có số trong bảng'}</p>
          {a.max && <p className="text-base font-bold text-red-300">Không vượt quá {a.max} Nm</p>}
          {a.warn && <p className="mt-1 text-base font-bold text-red-300">{a.warn}</p>}
          {a.other && !a.warn && <p className="mt-1 text-sm font-bold text-amber-300">{a.other.text}</p>}
          <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
            {a.initial && (
              <div>
                <dt className="text-slate-300">Bắt đầu</dt>
                <dd className="text-base font-bold tabular-nums">
                  {a.initial} Nm{a.step ? `, thêm ${a.step} Nm` : ''}
                </dd>
              </div>
            )}
            {(a.dia ?? std?.dia) && (
              <div>
                <dt className="text-slate-300">Stud bolt</dt>
                <dd className="text-base font-bold tabular-nums">
                  {a.bolts ?? std?.bolts} × {a.dia ?? std?.dia}&quot;
                </dd>
              </div>
            )}
            {a.tension && (
              <div className="col-span-2">
                <dt className="text-slate-300">Hoặc tensioner {a.tension.tool}</dt>
                <dd className="text-base font-bold tabular-nums">
                  P1 {a.tension.p1} bar, P2 {a.tension.p2} bar
                </dd>
              </div>
            )}
          </dl>
          <p className="mt-2 text-sm">{a.note}</p>
          <p className="mt-1 text-xs text-slate-300">{a.ref}</p>
        </div>
      </section>

        <p className="mt-2 border-l-8 border-red-700 bg-white px-3 py-3 text-sm leading-relaxed lg:mt-0 lg:rounded-2xl lg:border lg:border-slate-200/90 lg:border-l-8 lg:border-l-red-700 lg:p-4 lg:text-[15px] lg:shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
          <b>Rò khi đang thử áp:</b> xả áp về 0 rồi mới siết lại. Ứng suất bolt không quá 75% giới hạn chảy (50010-00 §5.11).
        </p>
      </div>

      <div className="mt-2 space-y-2.5 px-2.5 pb-3 lg:col-span-7 lg:mt-0 lg:space-y-3 lg:p-0">
        {rubber && (
          <section className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.05)] lg:p-5">
            <h2 className="text-base font-bold text-slate-950 lg:text-lg">Bảng KUKIL INNTOT, flange RF (Nm)</h2>
            <p className="mt-1 mb-3 text-sm text-slate-700">Dùng khi một phía là FF, phía kia là RF, gasket Flat Ring (PMS Note 40). Dự án siết không bôi trơn (bolt phủ PTFE) và giữ nguyên số trong bảng. Ghi chú gốc của KUKIL tính theo bolt bôi trơn, ma sát 0.16.</p>
            <RubberTable size={n} rating={cls} shore={shore} />
          </section>
        )}

        <div className="space-y-2.5 lg:space-y-3">
        <Fold title="Chọn dụng cụ siết theo Rating và size (50010-00 §5.11)">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b-2 border-slate-400 text-slate-700">
                <th className="py-2 pr-2">Rating / Size</th>
                <th className="py-2 pr-2">Phân loại</th>
                <th className="py-2">Dụng cụ quy định</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="py-2 pr-2 font-bold">150# · Mọi size</td>
                <td className="py-2 pr-2">Non-Critical</td>
                <td className="py-2">Manual Torque Wrench / Pneumatic Torque Gun</td>
              </tr>
              <tr>
                <td className="py-2 pr-2 font-bold">≥ 300# · &lt; 80 mm (3&quot;)</td>
                <td className="py-2 pr-2">Critical</td>
                <td className="py-2">Manual Torque Wrench / Pneumatic Torque Gun</td>
              </tr>
              <tr>
                <td className="py-2 pr-2 font-bold">≥ 300# · ≥ 80 mm (3&quot;)</td>
                <td className="py-2 pr-2">Critical</td>
                <td className="py-2">Manual / Hydraulic Torque Wrench / Pneumatic Gun</td>
              </tr>
              <tr className="bg-amber-50 font-bold text-amber-950">
                <td className="py-2 pr-2">Bolt ≥ 1&quot;</td>
                <td className="py-2 pr-2">Critical</td>
                <td className="py-2">Hydraulic Tensioner (nếu hẹp không gian mới đổi sang Hydraulic Torque Wrench)</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-2 text-xs text-slate-700">Nguồn: PQ-CPC0-CNS-PCD-MPC-50010-00 Rev N02 §5.11 tr. 23. Không dùng cờ-lê thường (Ring/Box Spanner) trừ trường hợp hẹp được duyệt riêng (§5.11.1).</p>
        </Fold>
        <Fold title="Trước khi siết & Quy tắc siết hoàn thiện (50010-00 §5.5–5.11)">
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            <li><b>Căn chỉnh &amp; làm sạch (§5.10):</b> Flange sạch, song song, thẳng tâm (theo PFI ES-03 / App. 5). Không dùng bolt ép kéo hai flange lại với nhau.</li>
            <li><b>Gasket mới 100% (§5.10 &amp; 50009-00 §5.3):</b> Đúng loại, đúng tâm. Cấm dùng lại gasket cũ sau khi đã tháo flange.</li>
            <li><b>Thread projection (§5.9–5.10):</b> Thread nhô khỏi nut ít nhất <b>6 mm hoặc 2 thread</b> (lấy số lớn hơn). Dùng <b>Hydraulic Tensioner</b> thì thread nhô tối thiểu <b>1.0 × đường kính bolt</b>.</li>
            <li><b>Quy trình siết (§5.11.2):</b> Đánh số bolt, siết chéo (30% → 60% → 100%). Sau bước 100%, bắt buộc siết rà <b>2 vòng liên tiếp ở 100% lực</b> theo bolt kế tiếp (1–8, 1–12...) để bù gasket relaxation.</li>
            <li><b>Tái sử dụng bolt (§5.7 tr. 20):</b> Chỉ dùng lại khi thread không rỉ, nứt, biến dạng và nut vặn tay trơn tru; không đạt phải loại bỏ ngay.</li>
            <li><b>Vật tư thử áp tạm (§5.5 tr. 19):</b> Blind flange tạm sơn <b>ĐỎ</b> và gắn tag theo dõi. Khi lắp flange tạm thép carbon vào flange Inox/CRA bắt buộc có <b>tấm cách ly</b>.</li>
            <li><b>Reinstatement &amp; Leak Test (50009-00 §5.3–5.4):</b> Đầu hàn flange/cap tạm phải cắt vát lại theo ASME B31.3; tháo gag spring hanger (trừ mục giữ tháo offshore); đóng hết <b>Punch Cat A</b> trước khi chuyển sang <b>N2/He Leak Test</b> (line Hydrocarbon/Toxic theo 50007-00).</li>
          </ul>
        </Fold>
        {!rubber && (
          <Fold title="Bảng GRE FF–RF, gasket cao su (KUKIL INNTOT)">
            <RubberTable />
            <p className="mt-2 text-sm text-slate-700">Đơn vị Nm. Bảng cho flange RF. Siết không bôi trơn (bolt phủ PTFE), giữ nguyên số trong bảng. Gasket dự án 60±5 Shore A: dùng hai cột bên trái.</p>
          </Fold>
        )}
        <Fold title="Bảng GRE FF–FF (50006-00 tr. 26, 50010-00 tr. 45)" open={pick === 'FF'}>
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b-2 border-slate-400">
                <th className="py-2">Size</th>
                <th>Bắt đầu</th>
                <th>Mỗi bước</th>
                <th>Lực siết</th>
                <th className="text-red-800">Tối đa</th>
              </tr>
            </thead>
            <tbody>
              {GRE_TORQUE_TABLE.map((r) => (
                <tr key={r.sizeLabel} className="border-b border-slate-200">
                  <td className="py-2.5 font-bold">{r.sizeLabel}</td>
                  <td>{r.initialNm}</td>
                  <td>{r.incrementNm}</td>
                  <td className="font-bold">{r.recommendedNm}</td>
                  <td className="font-bold text-red-800">{r.maxNm}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-sm text-slate-700">Đơn vị Nm. Hai phía đều là flange FF, gasket Full Face.</p>
        </Fold>
        <Fold title="Tự tính theo ASME PCC-1">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['Hệ số K', k, setK],
                ['D (mm)', d, setD],
                ['F (kN)', f, setF],
              ] as const
            ).map(([l, v, set]) => (
              <label key={l} className="text-sm font-bold">
                {l}
                <input inputMode="decimal" value={v} onChange={(e) => set(e.target.value.replace(',', '.'))} className={FIELD} />
              </label>
            ))}
          </div>
          <p className="mt-3 text-xl font-bold tabular-nums">{calc > 0 ? `${calc.toFixed(1)} Nm` : 'Nhập đủ ba số'}</p>
          <p className="text-sm text-slate-700">T = K × D × F (50010-00 §5.11, ASME PCC-1 Appendix K). Chỉ để tham khảo, lực áp dụng phải theo bảng đã duyệt.</p>
        </Fold>
        <Fold title="Màu bolt">
          <ul className="space-y-2 text-base">
            {BOLT_COLOURS.map((b) => (
              <li key={b.ral} className="flex items-center gap-3">
                <span role="img" aria-label={`Màu ${b.vi}`} className="h-7 w-12 shrink-0 rounded border border-slate-500" style={{ backgroundColor: b.hex }} />
                <span>
                  <b>{b.vi}</b> {b.grade}
                </span>
              </li>
            ))}
          </ul>
        </Fold>
        </div>
      </div>
    </div>
  );
}
