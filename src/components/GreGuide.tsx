'use client';

import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { FIELD, Fold } from '@/components/ui';
import { A12_FIRE_KIT_TABLE, A12_FIVE_COMMON_MISTAKES_VI, A12_SEVEN_STEPS_VI, GRE_CURING_TABLE_HOURS, GRE_QUICKLOCK_SPECS, PSX60_POT_LIFE } from '@/data/project-standards';
import { isoKey } from '@/lib/iso-checks';
import { calculateA12Kits } from '@/lib/rules-engine';
import type { A12CoatingRecord, TestPackData } from '@/types/qc';

type Coat = 'PSX-111' | 'RP-10';
const NEED: Record<Coat, { fit: '2000M-FP-PP-G' | '2000M-FP-PP-B'; mm: number; look: string }> = {
  'PSX-111': { fit: '2000M-FP-PP-G', mm: 7, look: 'cam đỏ, kit 3 oz' },
  'RP-10': { fit: '2000M-FP-PP-B', mm: 2, look: 'đen, kit 6 oz' },
};

const POINTS = [
  ['tape', 'Băng keo giới hạn 30 mm từ mép fitting'],
  ['sand', 'Đã mài nhám 40–60 grit, sạch và khô'],
  ['mix', 'Trộn cả kit, ít nhất 60 giây'],
  ['look', 'Kín mép, không rỗ, không nứt, không chảy sệ'],
] as const;
type Point = (typeof POINTS)[number][0];

export default function GreGuide({ pack, records, onSave }: { pack: TestPackData | null; records: A12CoatingRecord[]; onSave: (r: A12CoatingRecord) => void }) {
  const [coat, setCoat] = useState<Coat>('PSX-111');
  const [size, setSize] = useState('2"');
  const [series, setSeries] = useState<'2000M' | '2420'>('2000M');
  const [joints, setJoints] = useState('10');
  const kit = calculateA12Kits(size, series, coat, Math.max(0, Number(joints) || 0));
  const seg = (on: boolean) => `min-h-13 rounded-lg border-2 px-2 text-sm font-bold ${on ? 'border-sky-900 bg-sky-900 text-white' : 'border-slate-300 bg-white text-slate-900'}`;

  return (
    <div data-testid="gre-guide">
      <section className="bg-white px-3 py-3">
        <h1 className="text-lg font-bold">Keo chống cháy mép mối dán (A12)</h1>
        <p className="mt-1 text-base">Nhìn nhãn trên fitting để chọn keo. Cả hai loại đều không dùng để dán ống.</p>
        <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Loại keo">
          {(['PSX-111', 'RP-10'] as const).map((c) => (
            <button key={c} type="button" aria-pressed={coat === c} onClick={() => setCoat(c)} className={seg(coat === c)}>
              {NEED[c].fit.replace('2000M-', '')} dùng {c}
            </button>
          ))}
        </div>
        <p className="mt-2 text-base">
          {coat} ({NEED[coat].look}), bề dày ướt ít nhất <b>{NEED[coat].mm} mm</b>.
        </p>
      </section>

      <section className="mt-2 bg-white px-3 py-3">
        <h2 className="text-lg font-bold">Cần bao nhiêu kit</h2>
        <div className="mt-1 grid grid-cols-3 gap-2">
          <label className="text-sm font-bold">
            Cỡ ống
            <select value={size} onChange={(e) => setSize(e.target.value)} className={FIELD}>
              {Object.keys(A12_FIRE_KIT_TABLE).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-bold">
            Dòng ống
            <select value={series} onChange={(e) => setSeries(e.target.value as '2000M' | '2420')} className={FIELD}>
              <option value="2000M">2000M</option>
              <option value="2420">2420</option>
            </select>
          </label>
          <label className="text-sm font-bold">
            Số mối
            <input inputMode="numeric" value={joints} onChange={(e) => setJoints(e.target.value.replace(/\D/g, ''))} className={FIELD} />
          </label>
        </div>
        <p className="mt-3 text-xl font-bold tabular-nums" aria-live="polite" data-testid="kit-answer">
          {kit.perJoint === null ? 'Bảng không có cỡ này cho dòng ống đã chọn' : `${kit.roundedUp} kit (${kit.perJoint} kit mỗi mối)`}
        </p>
        <p className="text-sm text-slate-700">50006-00 {coat === 'PSX-111' ? 'Appendix 7' : 'Appendix 8'}</p>
      </section>

      {pack && <CoatForm key={coat} pack={pack} coat={coat} records={records} onSave={onSave} />}

      <div className="mt-2 border-t border-slate-300">
        <Fold title="Các bước phủ chống cháy">
          <ol className="space-y-2 text-base">
            {A12_SEVEN_STEPS_VI.map((s) => (
              <li key={s} className="border-b border-slate-200 pb-2">
                {s}
              </li>
            ))}
          </ol>
        </Fold>
        <Fold title="Lỗi phải mài và phủ lại">
          <ul className="space-y-2 text-base">
            {A12_FIVE_COMMON_MISTAKES_VI.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </Fold>
        <Fold title="Màu sơn ống A10 và A12">
          <p className="text-base">Ống GRE A12 có sẵn vỏ chống cháy 7 mm, không sơn phủ màu lên thân ống. Nhánh Cu-Ni trong A12 và ống A10 sơn đỏ RAL 3000 (BD-12).</p>
        </Fold>
        <Fold title="Keo dán PSX-60: thời gian dùng được sau khi trộn">
          <ul className="grid grid-cols-5 gap-1 text-center text-sm tabular-nums">
            {PSX60_POT_LIFE.map((p) => (
              <li key={p.tempC} className="rounded-lg bg-slate-100 py-2">
                {p.tempC}°C
                <span className="block text-base font-bold">{p.minutes} phút</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-slate-800">
            Quy trình 50006-00 ghi hai bảng khác nhau: Table 2.4 trang 19 cho 40 phút ở 21°C, 30 phút ở 27°C, 20 phút ở 32°C; tờ hướng dẫn của hãng ở trang 33 ngắn hơn. App dùng số ngắn hơn. Quá giờ phải bỏ keo.
          </p>
        </Fold>
        <Fold title="Gia nhiệt mối dán PSX-60">
          <p className="text-base font-bold text-red-800">Line chữa cháy phải gia nhiệt cưỡng bức, để khô tự nhiên là không đạt (50006-00 trang 33).</p>
          <table className="mt-2 w-full text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b-2 border-slate-400">
                <th className="py-2">Cỡ</th>
                <th>Quấn bên trong</th>
                <th>Quấn bên ngoài</th>
              </tr>
            </thead>
            <tbody>
              {GRE_CURING_TABLE_HOURS.map((c) => (
                <tr key={c.size} className="border-b border-slate-200">
                  <td className="py-2 font-bold">{c.size}</td>
                  <td>{c.ci} giờ</td>
                  <td>{c.co} giờ</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-base">Bảng trên cho mối taper. Mối Quick-Lock: ít nhất 30 phút khi quấn bên trong, 45 phút khi quấn bên ngoài. Mọi trường hợp không quá 4 giờ.</p>
          <p className="text-sm text-slate-700">50006-00 Table 2.1 và mục Quick-Lock</p>
        </Fold>
        <Fold title="Quick-Lock 1 tới 6 inch">
          <ul className="divide-y divide-slate-200 text-base">
            {GRE_QUICKLOCK_SPECS.map((q) => (
              <li key={q.size} className="py-2">
                <b>{q.size}</b> cắm sâu <b>{q.insertDepthMm} ± 3 mm</b>
                <span className="block text-sm text-slate-700">
                  OD sau khi gọt {q.minOdMm}–{q.maxOdMm} mm, dài gọt {q.minShaveMm}–{q.maxShaveMm} mm
                </span>
              </li>
            ))}
          </ul>
        </Fold>
      </div>
    </div>
  );
}

function CoatForm({ pack, coat, records, onSave }: { pack: TestPackData; coat: Coat; records: A12CoatingRecord[]; onSave: (r: A12CoatingRecord) => void }) {
  const need = NEED[coat];
  const [ok, setOk] = useState<Partial<Record<Point, boolean>>>({});
  const [error, setError] = useState('');

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? '').trim();
    const num = (k: string) => Number(v(k).replace(',', '.'));
    if (!v('iso') || !v('joint') || !v('wft') || !v('temp') || !v('hum')) return setError('Còn thiếu ISO, số mối, bề dày, nhiệt độ hoặc độ ẩm.');
    if (POINTS.some(([k]) => ok[k] === undefined)) return setError('Chọn Đạt hoặc Không đạt cho cả bốn điểm kiểm.');
    setError('');
    const pass = num('wft') >= need.mm && num('temp') <= 40 && num('hum') <= 85 && POINTS.every(([k]) => ok[k]);
    onSave({
      id: `A12-${Date.now()}`,
      packId: pack.id,
      isoDrawing: v('iso'),
      jointNo: v('joint'),
      sizeInch: v('size'),
      fittingSeries: need.fit,
      coatingMaterial: coat,
      requiredWftMm: need.mm,
      measuredWftMm: num('wft'),
      batchNo: v('batch'),
      expiryDate: v('exp'),
      ambientTempC: num('temp'),
      humidityPct: num('hum'),
      tape30mmVerified: Boolean(ok.tape),
      sanding40_60GritVerified: Boolean(ok.sand),
      mix60sVerified: Boolean(ok.mix),
      noDefectsVerified: Boolean(ok.look),
      status: pass ? 'PASS' : 'FAIL',
      updatedAt: new Date().toISOString(),
    });
    e.currentTarget.reset();
    setOk({});
  };

  const text = (k: string, l: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="text-sm font-bold">
      {l}
      <input name={k} autoComplete="off" className={FIELD} {...extra} />
    </label>
  );

  return (
    <div className="mt-2 border-t border-slate-300">
      <Fold title="Ghi nhận bề dày từng mối" count={records.length || undefined}>
        <form onSubmit={submit}>
          <div className="grid grid-cols-2 gap-2">
            {text('iso', 'ISO', { list: 'a12-iso' })}
            {text('joint', 'Mối số')}
            {text('size', 'Cỡ ống')}
            {text('wft', `Bề dày ướt (≥ ${need.mm} mm)`, { inputMode: 'decimal' })}
            {text('temp', 'Nhiệt độ (≤ 40°C)', { inputMode: 'decimal' })}
            {text('hum', 'Độ ẩm (≤ 85%)', { inputMode: 'decimal' })}
            {text('batch', 'Batch no.')}
            {text('exp', 'Hạn dùng', { type: 'date' })}
          </div>
          <datalist id="a12-iso">
            {pack.isos.map((i) => (
              <option key={i.isoDrawing} value={isoKey(i.isoDrawing)} />
            ))}
          </datalist>
          <ul className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
            {POINTS.map(([k, l]) => (
              <li key={k} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1 text-base">{l}</span>
                {([true, false] as const).map((v) => (
                  <button
                    key={String(v)}
                    type="button"
                    aria-pressed={ok[k] === v}
                    aria-label={`${v ? 'Đạt' : 'Không đạt'}: ${l}`}
                    onClick={() => setOk({ ...ok, [k]: v })}
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 ${ok[k] === v ? (v ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-red-700 bg-red-700 text-white') : 'border-slate-400 text-slate-700'}`}
                  >
                    {v ? <Check className="h-6 w-6" strokeWidth={3} /> : <X className="h-6 w-6" strokeWidth={3} />}
                  </button>
                ))}
              </li>
            ))}
          </ul>
          {error && (
            <p className="mt-2 text-sm font-bold text-red-800" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="mt-3 h-13 w-full rounded-xl bg-sky-900 text-base font-bold text-white">
            Lưu mối này
          </button>
        </form>
        {records.length > 0 && (
          <ul className="mt-3 divide-y divide-slate-200 text-sm">
            {records.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 py-2.5">
                <span>
                  <b>
                    {r.isoDrawing} mối {r.jointNo}
                  </b>{' '}
                  {r.sizeInch}, {r.coatingMaterial} {r.measuredWftMm} mm (cần {r.requiredWftMm})
                </span>
                <span className={`shrink-0 font-bold ${r.status === 'PASS' ? 'text-emerald-800' : 'text-red-800'}`}>{r.status === 'PASS' ? 'Đạt' : 'Không đạt'}</span>
              </li>
            ))}
          </ul>
        )}
      </Fold>
    </div>
  );
}
