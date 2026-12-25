'use client';

import { useState } from 'react';
import { FIELD, Fold } from '@/components/ui';
import { BODY_BOLT, GEAR_FROM, REDUCED_PORT, VALVE_COMMON, VALVE_POINTS, ValveType } from '@/data/valve-standard';
import { VALVE_CODE_RE, VALVE_TYPE, explainValveCode } from '@/lib/piping-class';

const RATINGS = [150, 300, 600, 900, 1500, 2500];

/** Kiểm van theo Valve Material Specification 00001-00 */
export default function ValveGuide() {
  const [code, setCode] = useState('');
  const [type, setType] = useState<ValveType>('VB');
  const c = code.trim().toUpperCase();
  const m = c.match(VALVE_CODE_RE);
  const t = (m?.[1] as ValveType | undefined) ?? type;
  return (
    <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-5 lg:p-4" data-testid="valve-guide">
      <section className="bg-white px-3 py-3 lg:col-span-6 lg:rounded-2xl lg:border lg:border-slate-200/90 lg:p-5 lg:shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
        <h1 className="text-lg font-bold">Kiểm valve</h1>
        <label className="mt-1 block text-sm font-bold">
          Mã dập trên tag hoặc trên ISO
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="VB-105 hoặc VB-103N-M-ED" autoCapitalize="characters" autoCorrect="off" className={FIELD} />
        </label>
        {c && <p className="mt-2 text-base font-bold" data-testid="valve-code">{m ? explainValveCode(m[0]) : 'Chưa đúng dạng mã valve'}</p>}
        <label className="mt-3 block text-sm font-bold">
          Loại valve
          <select value={t} disabled={Boolean(m)} onChange={(e) => setType(e.target.value as ValveType)} className={`${FIELD} disabled:bg-slate-100`}>
            {Object.entries(VALVE_TYPE).map(([k, v]) => (
              <option key={k} value={k}>
                {k} {v.vi}
              </option>
            ))}
          </select>
        </label>
        <ul className="mt-3 divide-y divide-slate-200 border-t border-slate-200">
          {[...(VALVE_POINTS[t] ?? []), ...VALVE_COMMON].map((p) => (
            <li key={p.text} className="py-2.5 text-base leading-snug">
              {p.text} <span className="text-xs whitespace-nowrap text-slate-600">§{p.ref}</span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-slate-700">Valve Material Specification 00001-00 Rev N02</p>
      </section>
      <div className="mt-2.5 space-y-2.5 px-2.5 pb-3 lg:col-span-6 lg:mt-0 lg:space-y-3 lg:p-0">
        <Fold title="Valve nào phải có gearbox">
          <table className="w-full text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b-2 border-slate-400">
                <th className="py-2">Rating</th>
                {GEAR_FROM.map((g) => (
                  <th key={g.type}>{g.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {RATINGS.map((r) => (
                <tr key={r} className="border-b border-slate-200">
                  <td className="py-2 font-bold">{r}#</td>
                  {GEAR_FROM.map((g) => (
                    <td key={g.type}>từ {g.rows.find(([x]) => x.includes(r))?.[1]}&quot;</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-base">Gearbox phải có position indicator và chỗ khoá; input shaft và locking bolt bằng SS316.</p>
          <p className="text-sm text-slate-700">§7.6q và 7.6r. Đây là hướng dẫn chung, datasheet của valve có thể yêu cầu khác.</p>
        </Fold>
        <Fold title="Body bolting">
          <ul className="divide-y divide-slate-200 text-base">
            {BODY_BOLT.map((b) => (
              <li key={b.body} className="py-2">
                <b>{b.body}</b>: {b.bolt}
                {b.nace !== b.bolt && <span className="block text-sm text-slate-700">Valve NACE (mã có chữ N): {b.nace}</span>}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-sm text-slate-700">§8.6. Hướng dẫn chung, datasheet của valve quyết định.</p>
        </Fold>
        <Fold title="Bore của ball valve reduced bore">
          <p className="text-base">{REDUCED_PORT} (inch). Mã có FB là full bore. §7.11e</p>
        </Fold>
      </div>
    </div>
  );
}
