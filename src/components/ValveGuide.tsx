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
    <div data-testid="valve-guide">
      <section className="bg-white px-3 py-3">
        <h1 className="text-lg font-bold">Kiểm van</h1>
        <label className="mt-1 block text-sm font-bold">
          Mã dập trên thẻ hoặc trên ISO
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="VB-105 hoặc VB-103N-M-ED" autoCapitalize="characters" autoCorrect="off" className={FIELD} />
        </label>
        {c && <p className="mt-2 text-base font-bold" data-testid="valve-code">{m ? explainValveCode(m[0]) : 'Chưa đúng dạng mã van'}</p>}
        <label className="mt-3 block text-sm font-bold">
          Loại van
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
      <div className="mt-2 border-t border-slate-300">
        <Fold title="Van nào phải có hộp số">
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
          <p className="mt-2 text-base">Hộp số phải có chỉ báo vị trí và chỗ khoá; trục vào và bulong khoá bằng SS316.</p>
          <p className="text-sm text-slate-700">§7.6q và 7.6r. Đây là hướng dẫn chung, datasheet của van có thể yêu cầu khác.</p>
        </Fold>
        <Fold title="Bulong thân van">
          <ul className="divide-y divide-slate-200 text-base">
            {BODY_BOLT.map((b) => (
              <li key={b.body} className="py-2">
                <b>{b.body}</b>: {b.bolt}
                {b.nace !== b.bolt && <span className="block text-sm text-slate-700">Van NACE (mã có chữ N): {b.nace}</span>}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-sm text-slate-700">§8.6. Hướng dẫn chung, datasheet của van quyết định.</p>
        </Fold>
        <Fold title="Lỗ thông van bi reduced bore">
          <p className="text-base">{REDUCED_PORT} (inch). Mã có FB là full bore. §7.11e</p>
        </Fold>
      </div>
    </div>
  );
}
