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
        <Fold title="Trước khi siết phải thấy gì">
          <ul className="list-disc space-y-1.5 pl-5 text-base">
            <li>Mặt bích sạch, song song, thẳng tâm. Không ép hai mặt bích vào nhau bằng bulong.</li>
            <li>Gasket mới, đúng loại, nằm đúng tâm. Không dùng lại gasket cũ.</li>
            <li>Ren nhô khỏi đai ốc ít nhất 6 mm hoặc 2 bước ren, lấy số lớn hơn.</li>
            <li>Dùng tensioner thì ren nhô ít nhất bằng 1 lần đường kính bulong.</li>
            <li>Bulong đánh số và siết chéo. Dụng cụ còn hạn hiệu chuẩn.</li>
          </ul>
          <p className="mt-2 text-sm text-slate-700">50010-00 §5.9 đến 5.11</p>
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
