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
    <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-5 lg:p-4" data-testid="gre-guide">
      <div className="space-y-2.5 lg:sticky lg:top-[126px] lg:col-span-5 lg:space-y-3.5">
        <section className="bg-white px-3 py-3 lg:rounded-2xl lg:border lg:border-slate-200/90 lg:p-5 lg:shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
          <h1 className="text-lg font-bold">Keo chống cháy mép bonded joint (A12)</h1>
          <p className="mt-1 text-base">Nhìn nhãn trên fitting để chọn keo. Cả hai loại đều không dùng để dán pipe.</p>
          <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Loại keo">
            {(['PSX-111', 'RP-10'] as const).map((c) => (
              <button key={c} type="button" aria-pressed={coat === c} onClick={() => setCoat(c)} className={seg(coat === c)}>
                {NEED[c].fit.replace('2000M-', '')} dùng {c}
              </button>
            ))}
          </div>
          <p className="mt-2 text-base">
            {coat} ({NEED[coat].look}), WFT ít nhất <b>{NEED[coat].mm} mm</b>.
          </p>
        </section>

        <section className="bg-white px-3 py-3 lg:rounded-2xl lg:border lg:border-slate-200/90 lg:p-5 lg:shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
          <h2 className="text-lg font-bold">Cần bao nhiêu kit</h2>
          <div className="mt-1 grid grid-cols-3 gap-2">
            <label className="text-sm font-bold">
              Pipe size
              <select value={size} onChange={(e) => setSize(e.target.value)} className={FIELD}>
                {Object.keys(A12_FIRE_KIT_TABLE).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-bold">
              Pipe series
              <select value={series} onChange={(e) => setSeries(e.target.value as '2000M' | '2420')} className={FIELD}>
                <option value="2000M">2000M</option>
                <option value="2420">2420</option>
              </select>
            </label>
            <label className="text-sm font-bold">
              Số joint
              <input inputMode="numeric" value={joints} onChange={(e) => setJoints(e.target.value.replace(/\D/g, ''))} className={FIELD} />
            </label>
          </div>
          <p className="mt-3 text-xl font-bold tabular-nums" aria-live="polite" data-testid="kit-answer">
            {kit.perJoint === null ? 'Bảng không có size này cho pipe series đã chọn' : `${kit.roundedUp} kit (${kit.perJoint} kit mỗi joint)`}
          </p>
          <p className="text-sm text-slate-700">50006-00 {coat === 'PSX-111' ? 'Appendix 7' : 'Appendix 8'}</p>
        </section>

        {pack && (
          <div className="px-2.5 lg:px-0">
            <CoatForm key={coat} pack={pack} coat={coat} records={records} onSave={onSave} />
          </div>
        )}
      </div>

      <div className="mt-2.5 space-y-2.5 px-2.5 pb-3 lg:col-span-7 lg:mt-0 lg:space-y-3 lg:p-0">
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
        <Fold title="Màu sơn pipe A10 và A12">
          <p className="text-base">Pipe GRE A12 có sẵn lớp chống cháy 7 mm, không sơn phủ màu. Branch Cu-Ni trong A12 và pipe A10 sơn đỏ RAL 3000 (BD-12).</p>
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
        <Fold title="Gia nhiệt bonded joint PSX-60">
          <p className="text-base font-bold text-red-800">Line chữa cháy phải gia nhiệt cưỡng bức, để khô tự nhiên là không đạt (50006-00 trang 33).</p>
          <table className="mt-2 w-full text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b-2 border-slate-400">
                <th className="py-2">Size</th>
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
          <p className="mt-2 text-base">Bảng trên cho Taper joint. Quick-Lock: ít nhất 30 phút khi quấn bên trong, 45 phút khi quấn bên ngoài. Mọi trường hợp không quá 4 giờ.</p>
          <p className="text-sm text-slate-700">50006-00 Table 2.1 và mục Quick-Lock</p>
        </Fold>
        <Fold title="So sánh nhanh Quick-Lock (1&quot;–6&quot;) vs Taper Joint (2&quot;–40&quot;)">
          <div className="space-y-2 text-sm">
            <ul className="list-disc space-y-1.5 pl-5">
              <li><b>Cắt &amp; độ vuông góc:</b> 1&quot;–4&quot; ≤ <b>1.5 mm</b> · 6&quot;–16&quot; ≤ <b>3.0 mm</b> · 18&quot;–40&quot; ≤ <b>5.0 mm</b>.</li>
              <li><b>Dụng cụ vát (Shaver):</b> Quick-Lock dùng <b>B-1F</b> (1&quot;–4&quot;), <b>M-74</b> / máy tiện (2&quot;–6&quot;). Taper dùng <b>M86</b> (2&quot;–6&quot;), <b>M-87</b> (6&quot;–16&quot;), <b>M-87XL</b> (16&quot;–24&quot;), <b>M-88</b> (26&quot;–40&quot;). Pipe FP phải bóc lớp chống cháy, dài bằng insertion length, trước khi vát.</li>
              <li><b>Đánh nhám &amp; sấy:</b> Đĩa nhám <b>40–60 grit</b> trong vòng <b>2 giờ</b> trước khi dán, sạch khô. Nếu ẩm/RH &gt; 85%, sấy bằng chăn nhiệt 2–3 phút rồi đánh nhám lại.</li>
              <li><b>Vạch dấu độ sâu cắm (Scribe line):</b> Quick-Lock cách mép bell <b>50 ± 3 mm</b>; Taper cách mép bell <b>50 +6/-12 mm</b> (flange đo trực tiếp từ đầu flange).</li>
              <li><b>Ép lắp (Assembly):</b> Size nhỏ dùng búa cao su + khối gỗ; từ <b>≥ 6&quot; (Quick-Lock)</b> và <b>≥ 8&quot; (Taper)</b> bắt buộc dùng <b>tời cóc trên giá gỗ</b>. <b>CẤM xoay spigot</b> khi đẩy vào, cấm dùng búa kim loại.</li>
              <li><b>Dung sai căn chỉnh (50006-00 Table 1.3, 2.5, 8.2):</b> Lệch góc joint <b>±0.5°</b>; khoảng hở tối thiểu giữa 2 fitting/tới flange <b>≥ 10 mm</b>; lệch flange: ≤ 16&quot; (<b>A ≤ 1.6 mm, B ≤ 3.2 mm</b>), 18&quot;–40&quot; (<b>A ≤ 2.4 mm, B ≤ 4.8 mm</b>); dung sai tổng thể <b>±6 mm</b>.</li>
              <li><b>Dry-fit (§6.1):</b> Spool phải dry-fit, bắt bolt &amp; đặt lên support tự nhiên trước khi bonding field joint, không kéo ép.</li>
            </ul>
            <p className="text-xs text-slate-600">Nguồn: PQ-CPC0-CNS-PCD-MPC-50006-00 Rev N01 (§5–§7) &amp; Bảng tra cứu GRE v3.</p>
          </div>
        </Fold>
        <Fold title="Tiêu chuẩn nghiệm thu lớp phủ A12 & Flange Cover (50006-00 App. 6–8)">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b-2 border-slate-400 text-slate-700">
                <th className="py-1.5 pr-2">Visual defect</th>
                <th className="py-1.5 pr-2">Tiêu chuẩn chấp nhận</th>
                <th className="py-1.5">Xử lý</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="py-1.5 pr-2 font-bold">Resin pocket</td>
                <td className="py-1.5 pr-2">Đường kính tối đa ≤ <b>3.0 mm</b></td>
                <td className="py-1.5">Lớn hơn phải mài sửa</td>
              </tr>
              <tr>
                <td className="py-1.5 pr-2 font-bold">Thiếu keo / lộ vết mài</td>
                <td className="py-1.5 pr-2 font-bold text-red-800">Không cho phép</td>
                <td className="py-1.5">Mài 40–60 grit phủ lại</td>
              </tr>
              <tr>
                <td className="py-1.5 pr-2 font-bold">Air pocket</td>
                <td className="py-1.5 pr-2 font-bold text-red-800">Không cho phép</td>
                <td className="py-1.5">Mài 40–60 grit phủ lại</td>
              </tr>
              <tr>
                <td className="py-1.5 pr-2 font-bold">Surface crazing</td>
                <td className="py-1.5 pr-2 font-bold text-red-800">Không cho phép</td>
                <td className="py-1.5">Mài 40–60 grit phủ lại</td>
              </tr>
            </tbody>
          </table>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm">
            <li><b>Flange Cover A12 (§6.4 &amp; App. 6 tr. 56–57):</b> Giữ hở flange khi thử áp. Sau khi thử áp đạt (P05-A), lắp 100% Flange Cover, buộc dây <b>SS316</b>, trét kín khe bằng <b>Pitt-Char XP</b> và để curing <b>5–6 giờ</b>.</li>
            <li><b>Điểm ITP chính (PQ-CPC0-QAC-ITP-MPC-50007-00 Rev N01):</b> QC-P5 (Fit-up), QC-P6/P7 (Curing &amp; Visual), QC-P11 (Spool Installation), QC-P12 (Flange Tightening), QC-P13 (Line Check P02-A), QC-P14 (Flushing P03-A), QC-P15 (Hydrotest P04-A), QC-P16 (Reinstatement P05-A).</li>
          </ul>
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
    if (!v('iso') || !v('joint') || !v('wft') || !v('temp') || !v('hum')) return setError('Còn thiếu ISO, số joint, WFT, nhiệt độ hoặc độ ẩm.');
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
    <Fold title="Ghi nhận WFT từng joint" count={records.length || undefined}>
        <form onSubmit={submit}>
          <div className="grid grid-cols-2 gap-2">
            {text('iso', 'ISO', { list: 'a12-iso' })}
            {text('joint', 'Joint No.')}
            {text('size', 'Pipe size')}
            {text('wft', `WFT (≥ ${need.mm} mm)`, { inputMode: 'decimal' })}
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
            Lưu joint này
          </button>
        </form>
        {records.length > 0 && (
          <ul className="mt-3 divide-y divide-slate-200 text-sm">
            {records.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 py-2.5">
                <span>
                  <b>
                    {r.isoDrawing} joint {r.jointNo}
                  </b>{' '}
                  {r.sizeInch}, {r.coatingMaterial} {r.measuredWftMm} mm (cần {r.requiredWftMm})
                </span>
                <span className={`shrink-0 font-bold ${r.status === 'PASS' ? 'text-emerald-800' : 'text-red-800'}`}>{r.status === 'PASS' ? 'Đạt' : 'Không đạt'}</span>
              </li>
            ))}
          </ul>
        )}
      </Fold>
  );
}
