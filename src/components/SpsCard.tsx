'use client';

import type { PipeSupportRecord } from '@/types/qc';

/** Cột QTY của bản vẽ: tấm thì ghi số tấm, thép hình và ống thì ghi chiều dài cắt */
function amount(m: { desc: string; qty: string }): string {
  if (!m.qty) return '';
  if (/PLATE|PAD/i.test(m.desc)) return `${m.qty} tấm`;
  return m.qty.replace(/^([\d.]+)/, '$1 mm');
}

/** Số liệu trên tờ Special Pipe Support Detail: đo ngoài thực tế theo bảng này */
export default function SpsCard({ rec }: { rec: PipeSupportRecord }) {
  const d = rec.sps;
  if (!d) return null;
  return (
    <div className="text-sm" data-testid="sps-card">
      <dl className="space-y-1.5">
        {d.levels.length > 0 && (
          <div>
            <dt className="text-xs text-slate-600">Cao độ phải đo</dt>
            <dd className="font-bold tabular-nums">{d.levels.join(' · ')}</dd>
          </div>
        )}
        {d.existing.length > 0 && (
          <div>
            <dt className="text-xs text-slate-600">Gắn vào kết cấu có sẵn</dt>
            <dd className="font-bold break-words">{d.existing.join(', ')}</dd>
          </div>
        )}
        {rec.datum && (
          <div>
            <dt className="text-xs text-slate-600">Điểm gốc (DATUM)</dt>
            <dd className="tabular-nums">
              E {rec.datum.east} · N {rec.datum.north} · U {rec.datum.vertical}
            </dd>
          </div>
        )}
        {d.lines.length > 0 && (
          <div>
            <dt className="text-xs text-slate-600">Pipe nằm trên support</dt>
            {d.lines.map((l) => (
              <dd key={`${l.no}${l.line}`} className="break-all">
                {l.no && `${l.no}. `}
                {l.line}
              </dd>
            ))}
          </div>
        )}
      </dl>
      {d.materials.length > 0 && (
        <table className="mt-2 w-full border-collapse text-left tabular-nums">
          <thead>
            <tr className="border-b-2 border-slate-400 text-xs">
              <th className="py-1 pr-2">Mã</th>
              <th className="pr-2">Steel</th>
              <th className="text-right">Dài hoặc số tấm</th>
            </tr>
          </thead>
          <tbody>
            {d.materials.map((m, i) => (
              <tr key={`${m.no}${i}`} className="border-b border-slate-200 align-top">
                <td className="py-1.5 pr-2 font-bold">{m.no}</td>
                <td className="py-1.5 pr-2">
                  {m.desc}
                  <span className="block text-xs text-slate-600">{m.mat}</span>
                </td>
                <td className="py-1.5 text-right font-bold whitespace-nowrap">
                  {amount(m)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {d.notes.map((n) => (
        <p key={n} className="mt-2 font-bold text-amber-900">
          {n}.
        </p>
      ))}
      <p className="mt-2 text-xs text-slate-600">
        {d.drawingNo} Rev {d.rev || '?'}. Shoe, guide và khe hở xem trên ISO (SPS Note 10).
      </p>
    </div>
  );
}
