'use client';

import type { Ref } from 'react';
import { formatInch, rubberTorqueTable } from '@/data/bolting';

const COLS = ['soft150', 'soft300', 'hard150', 'hard300'] as const;

/** Bảng của hãng gasket KUKIL INNTOT cho flange RF; dùng cho mối GRE FF–RF. Ô đang áp dụng được tô */
export default function RubberTable({ size, rating = '150#', shore, rowRef }: { size?: number; rating?: string; shore?: number; rowRef?: Ref<HTMLTableRowElement> }) {
  const at = size === undefined || shore === undefined ? '' : `${shore < 75 ? 'soft' : 'hard'}${rating.replace('#', '')}`;
  return (
    <table className="w-full border-separate border-spacing-0 text-center text-sm tabular-nums" data-testid="rubber-table">
      <thead className="sticky top-0 z-10 text-slate-800 [&_th]:bg-slate-100">
        <tr>
          <th rowSpan={2} className="border-b-2 border-slate-400 px-2 py-1.5 text-left">
            Size
          </th>
          <th colSpan={2} className="border-l border-slate-300 px-1 pt-1.5 pb-0.5">
            Dưới 75 Shore A
          </th>
          <th colSpan={2} className="border-l border-slate-300 px-1 pt-1.5 pb-0.5">
            Từ 75 Shore A
          </th>
        </tr>
        <tr>
          {['150#', '300#', '150#', '300#'].map((r, i) => (
            <th key={i} className={`border-b-2 border-slate-400 px-1 pt-0.5 pb-1.5 ${i % 2 ? '' : 'border-l border-l-slate-300'}`}>
              {r}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rubberTorqueTable().map((r) => {
          const hit = size !== undefined && Math.abs(r.size - size) < 0.01;
          return (
            <tr key={r.size} ref={hit ? rowRef : undefined} className={hit ? 'bg-amber-100' : ''}>
              <th scope="row" className="border-b border-slate-200 px-2 py-2 text-left font-bold">
                {formatInch(r.size)}
              </th>
              {COLS.map((c, i) => (
                <td key={c} className={`border-b border-slate-200 px-1 py-2 ${i % 2 ? '' : 'border-l border-l-slate-200'} ${hit && c === at ? 'bg-amber-400 text-base font-bold text-slate-950' : ''}`}>
                  {r[c]}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
