'use client';

import { useMemo, useState } from 'react';
import { FIELD, Fold } from '@/components/ui';
import { BOLT_COLOURS } from '@/data/colour-codes';
import { TORQUE_RATINGS, decimal, torqueRow } from '@/data/bolting';
import { GRE_TORQUE_TABLE } from '@/data/project-standards';
import { FlangeKind, GasketKind, torqueFor } from '@/lib/torque';

const SIZES = ['1/2', '3/4', '1', '1 1/2', '2', '3', '4', '6', '8', '10', '12', '14', '16', '18', '20', '24', '26', '28', '30', '32', '34', '36', '40', '42', '48'];

/** Tra lực siết theo đúng điều kiện áp dụng của từng bảng trong 50010-00 */
export default function TorqueGuide() {
  const [kind, setKind] = useState<FlangeKind>('GRE');
  const [size, setSize] = useState('2');
  const [rating, setRating] = useState('150#');
  const [gasket, setGasket] = useState<GasketKind>('METAL');
  const [stainless, setStainless] = useState(false);
  const [k, setK] = useState('0.2');
  const [d, setD] = useState('');
  const [f, setF] = useState('');

  const n = decimal(size);
  const steel = kind === 'STEEL';
  const a = useMemo(() => torqueFor({ kind, size: n, rating: kind === 'STEEL' ? rating : '150#', gasket: kind === 'STEEL' ? gasket : 'RUBBER', stainless }), [kind, n, rating, gasket, stainless]);
  const std = torqueRow(steel ? rating : '150#', n);
  const calc = Number(k) * Number(d) * Number(f);
  const seg = (on: boolean) => `min-h-12 rounded-lg border-2 px-2 text-sm font-bold ${on ? 'border-sky-900 bg-sky-900 text-white' : 'border-slate-300 bg-white text-slate-900'}`;

  return (
    <div data-testid="torque-guide">
      <section className="bg-white px-3 py-3">
        <h1 className="text-lg font-bold">Tra lực siết bulong (50010-00 Rev N02)</h1>
        <p className="text-xs text-slate-600">Theo PQ-CPC0-CNS-PCD-MPC-50010-00_N02 Flange Management &amp; Bolt Tightening Procedure</p>
        <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Loại mặt bích">
          {(
            [
              ['GRE', 'GRE'],
              ['CUNI', 'Cu-Ni'],
              ['STEEL', 'Thép'],
            ] as const
          ).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={kind === v} onClick={() => setKind(v)} className={seg(kind === v)}>
              {l}
            </button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="text-sm font-bold">
            Cỡ bích
            <select value={size} onChange={(e) => setSize(e.target.value)} className={FIELD}>
              {SIZES.map((s) => (
                <option key={s} value={s}>
                  {s}&quot;
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-bold">
            Rating
            <select value={steel ? rating : '150#'} disabled={!steel} onChange={(e) => setRating(e.target.value)} className={`${FIELD} disabled:bg-slate-100`}>
              {TORQUE_RATINGS.map((r) => (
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
                  <option value="KIT">Cách điện (kit)</option>
                  <option value="RUBBER">Cao su</option>
                </select>
              </label>
              <label className="text-sm font-bold">
                Bulong
                <select value={stainless ? 'S' : 'B'} onChange={(e) => setStainless(e.target.value === 'S')} className={FIELD}>
                  <option value="B">B7, B7M, L7, L7M</option>
                  <option value="S">B8M, B8T CL.2</option>
                </select>
              </label>
            </>
          )}
        </div>

        <div className="mt-3 rounded-xl bg-slate-900 p-4 text-white" data-testid="torque-answer" aria-live="polite">
          <p className="text-3xl leading-tight font-bold tabular-nums">{a.nm !== undefined ? `${a.nm} Nm` : 'Không có số trong bảng'}</p>
          {a.max && <p className="text-base font-bold text-red-300">Không vượt quá {a.max} Nm</p>}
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
                <dt className="text-slate-300">Bulong</dt>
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

      <p className="mt-2 border-l-8 border-red-700 bg-white px-3 py-3 text-base">
        <b>Rò khi đang thử áp:</b> xả áp về 0 rồi mới siết lại. Ứng suất bulong không quá 75% giới hạn chảy (50010-00 §5.11).
      </p>

      <div className="mt-2 border-t border-slate-300">
        <Fold title="Chọn dụng cụ siết theo Rating & cỡ ống (50010-00 §5.11)">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b-2 border-slate-400 text-slate-700">
                <th className="py-2 pr-2">Rating / Cỡ</th>
                <th className="py-2 pr-2">Phân loại</th>
                <th className="py-2">Dụng cụ quy định</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="py-2 pr-2 font-bold">150# · Mọi cỡ</td>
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
                <td className="py-2 pr-2">Bulong ≥ 1&quot;</td>
                <td className="py-2 pr-2">Critical</td>
                <td className="py-2">Hydraulic Tensioner (nếu hẹp không gian mới đổi sang Hydraulic Torque Wrench)</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-2 text-xs text-slate-700">Nguồn: PQ-CPC0-CNS-PCD-MPC-50010-00 Rev N02 §5.11 tr. 23. Không dùng cờ-lê thường (Ring/Box Spanner) trừ trường hợp hẹp được duyệt riêng (§5.11.1).</p>
        </Fold>
        <Fold title="Trước khi siết & Quy tắc siết hoàn thiện (50010-00 §5.5–5.11)">
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            <li><b>Căn chỉnh &amp; làm sạch (§5.10):</b> Mặt bích sạch, song song, thẳng tâm (theo PFI ES-03 / App. 5). Không dùng bulong ép kéo hai mặt bích lại với nhau.</li>
            <li><b>Gasket mới 100% (§5.10 &amp; 50009-00 §5.3):</b> Đúng loại, đúng tâm. Cấm dùng lại gasket cũ sau khi đã tháo bích.</li>
            <li><b>Độ nhô ren (§5.9–5.10):</b> Ren nhô khỏi đai ốc ít nhất <b>6 mm hoặc 2 bước ren</b> (lấy số lớn hơn). Dùng <b>Hydraulic Tensioner</b> thì ren nhô tối thiểu <b>1.0 × đường kính bulong</b>.</li>
            <li><b>Quy trình siết (§5.11.2):</b> Đánh số bulong, siết chéo (30% → 60% → 100%). Sau bước 100%, bắt buộc siết rà <b>2 vòng liên tiếp ở 100% lực</b> theo bulong kế tiếp (1–8, 1–12...) để chống trùng ứng suất đệm ron.</li>
            <li><b>Tái sử dụng bulong (§5.7 tr. 20):</b> Chỉ tái sử dụng khi không rỉ/nứt/biến dạng ren, đai ốc vặn tay trơn tru; không đạt phải loại bỏ ngay.</li>
            <li><b>Vật tư thử áp tạm (§5.5 tr. 19):</b> Bích mù tạm sơn <b>ĐỎ</b> và gắn thẻ theo dõi. Khi lắp bích tạm thép carbon vào bích Inox/CRA bắt buộc có <b>tấm lót cách ly</b>.</li>
            <li><b>Reinstatement &amp; Leak Test (50009-00 §5.3–5.4):</b> Đầu hàn bích/cap tạm phải cắt vát lại theo ASME B31.3; tháo gag spring hanger (trừ mục giữ tháo offshore); đóng hết <b>Punch Cat A</b> trước khi chuyển thử kín <b>N2/He Leak Test</b> (tuyến Hydrocarbon/Toxic theo 50007-00).</li>
          </ul>
        </Fold>
        <Fold title="Bảng lực siết bích GRE">
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b-2 border-slate-400">
                <th className="py-2">Cỡ</th>
                <th>Đầu</th>
                <th>Bước</th>
                <th>Đạt</th>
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
          <p className="mt-2 text-sm text-slate-700">Đơn vị Nm. 50006-00 trang 26.</p>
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
        <Fold title="Màu bulong">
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
  );
}
