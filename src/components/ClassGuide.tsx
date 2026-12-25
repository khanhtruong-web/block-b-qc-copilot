'use client';

import { useMemo, useState } from 'react';
import { FIELD, Fold } from '@/components/ui';
import type { StdDoc } from '@/lib/lookup';
import { ClassRow, ClassSection, PipingSpec, classOfLine, explainValveCode, sizeNumber } from '@/lib/piping-class';
import { sectionTitle } from '@/lib/support-standard';

interface Props {
  spec: PipingSpec | null;
  /** máy đã nạp gói test, bảng class tự tải về */
  coded: boolean;
  /** line của gói đang mở: đưa class của gói lên đầu */
  lines: string[];
  onStd: (doc: StdDoc, page: number) => void;
}

const SECTION: { id: ClassSection; title: string }[] = [
  { id: 'VALVES', title: 'Valve' },
  { id: 'FLANGES', title: 'Flange' },
  { id: 'GASKETS', title: 'Gasket' },
  { id: 'BOLTING', title: 'Bolt' },
  { id: 'PIPE', title: 'Pipe' },
  { id: 'FITTINGS', title: 'Fitting' },
];

const SIZES = ['1/2', '3/4', '1', '1 1/2', '2', '3', '4', '6', '8', '10', '12', '14', '16', '18', '20', '24', '26', '28', '30', '32', '36'];

const noteNos = (s: string) => s.match(/\d+/g) ?? [];

function Row({ r, notes, onOpen }: { r: ClassRow; notes: Record<string, string>; onOpen: () => void }) {
  const code = r.sec === 'VALVES' ? r.code : '';
  return (
    <li className="py-2.5 text-sm">
      <p className="flex items-baseline justify-between gap-2">
        <b className="text-base">{code || r.item || (r.sec === 'PIPE' ? 'Pipe' : r.sec === 'GASKETS' ? 'Gasket' : '')}</b>
        <span className="shrink-0 font-bold tabular-nums">{r.nps}&quot;</span>
      </p>
      {code && <p>{explainValveCode(code)}</p>}
      <p className="break-words text-slate-800">{[r.rating && /^\d{3,4}$/.test(r.rating) ? `${r.rating}#` : r.rating, r.ends, r.desc].filter(Boolean).join(', ')}</p>
      {noteNos(r.notes).length > 0 && (
        <details className="text-slate-700">
          <summary className="flex min-h-11 cursor-pointer items-center font-bold">Note {r.notes}</summary>
          <ul className="space-y-1 pb-1">
            {noteNos(r.notes).map((n) => (
              <li key={n}>
                <b>{n}.</b> {notes[n] ?? 'Xem Appendix 5'}
              </li>
            ))}
          </ul>
        </details>
      )}
      <button type="button" onClick={onOpen} className="min-h-11 font-bold text-sky-900 underline">
        Mở trang {r.page}
      </button>
    </li>
  );
}

/** Tra Piping Material Specification 00002-00: class nào dùng van, bích, gasket, bulong gì */
export default function ClassGuide({ spec, coded, lines, onStd }: Props) {
  const mine = useMemo(() => [...new Set(lines.map((l) => classOfLine(l) || l.split('-').pop() || ''))].filter((c) => spec?.classes[c]).sort(), [lines, spec]);
  const [picked, setPicked] = useState('');
  const [size, setSize] = useState('');
  if (!spec)
    return coded ? (
      <p className="p-4 text-base">Đang tải Piping Material Specification 00002-00. Cần mạng ở lần đầu.</p>
    ) : (
      <section className="bg-white p-4" data-testid="class-locked">
        <h1 className="text-lg font-bold">Vật tư theo piping class</h1>
        <p className="mt-1 text-base">Nạp một gói test của dự án ở mục Gói, bảng 00002-00 tự mở trên máy này. Có file PDF của tài liệu 00002-00 thì nạp vào đó cũng được.</p>
      </section>
    );
  const code = spec.classes[picked] ? picked : (mine[0] ?? Object.keys(spec.classes)[0]);
  const c = spec.classes[code];
  const inch = sizeNumber(size);
  const rows = c.rows.filter((r) => !inch || (inch >= r.min - 0.01 && inch <= r.max + 0.01));
  const comments = c.pages.flatMap((p) => spec.comments?.[p] ?? []);
  const rest = Object.keys(spec.classes).filter((x) => !mine.includes(x));
  const facts: [string, string | undefined][] = [
    ['Vật liệu', c.material],
    ['Rating', c.rating],
    ['Nhiệt độ', c.tempLimit],
    ['Hydrotest', c.hydrotest],
    ['Corrosion allowance', c.corrosion],
    ['Valve trim', c.trim],
    ['Design code', c.design],
    ['Stress relief', c.stress],
  ];
  return (
    <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-5 lg:p-4" data-testid="class-guide">
      <section className="bg-white px-3 py-3 lg:sticky lg:top-[126px] lg:col-span-5 lg:rounded-2xl lg:border lg:border-slate-200/90 lg:p-5 lg:shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
        <h1 className="text-lg font-bold">Vật tư theo piping class</h1>
        <div className="mt-1 grid grid-cols-2 gap-3">
          <label className="block text-sm font-bold">
            Piping class
            <select value={code} onChange={(e) => setPicked(e.target.value)} className={FIELD}>
              {mine.length > 0 && (
                <optgroup label="Trong gói đang mở">
                  {mine.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </optgroup>
              )}
              <optgroup label={mine.length ? 'Class khác' : 'Mọi class'}>
                {rest.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </optgroup>
            </select>
          </label>
          <label className="block text-sm font-bold">
            Pipe size
            <select value={size} onChange={(e) => setSize(e.target.value)} className={FIELD}>
              <option value="">Mọi size</option>
              {SIZES.map((x) => (
                <option key={x} value={x}>
                  {x}&quot;
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="mt-3 text-base font-bold">{c.service}</p>
        {!spec.builtin && <p className="mt-1 rounded-lg bg-amber-100 p-2.5 text-sm font-bold text-amber-950">Số liệu Rev {spec.rev || '?'} do app tự đọc từ file PDF, so lại với bảng gốc trước khi dùng.</p>}
        {c.hold && <p className="mt-1 rounded-lg bg-amber-100 p-2.5 text-sm font-bold text-amber-950">Class này còn HOLD trong Rev {spec.rev}. Hỏi Engineering trước khi dùng số liệu.</p>}
        {comments.map((x) => (
          <p key={x} className="mt-2 rounded-lg bg-amber-100 p-2.5 text-sm text-amber-950">
            <b>Ý kiến COMPANY (Code 2):</b> {x}
          </p>
        ))}
        <dl className="mt-2 divide-y divide-slate-200 border-y border-slate-200 text-sm">
          {facts.map(([k, v]) =>
            v ? (
              <div key={k} className="flex items-baseline justify-between gap-3 py-1.5">
                <dt className="shrink-0 text-slate-700">{k}</dt>
                <dd className="text-right font-bold break-words">{v}</dd>
              </div>
            ) : null
          )}
        </dl>
        {c.pt && (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <tbody>
                <tr className="border-b border-slate-200">
                  <th className="py-1.5 pr-3 text-left font-normal whitespace-nowrap text-slate-700">Nhiệt độ °C</th>
                  {c.pt[0].map((x, i) => (
                    <td key={i} className="px-1.5 text-center whitespace-nowrap">
                      {x.replace(/\s*to\s*/, '…')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th className="py-1.5 pr-3 text-left font-normal whitespace-nowrap text-slate-700">Áp suất barg</th>
                  {c.pt[1].map((x, i) => (
                    <td key={i} className="px-1.5 text-center font-bold whitespace-nowrap">
                      {x}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 flex flex-wrap gap-2">
          {c.pages.map((n) => (
            <button key={n} type="button" onClick={() => onStd('PMS', n)} className="h-12 rounded-lg border border-slate-400 px-4 text-sm font-bold text-sky-900">
              Mở bảng gốc trang {n}
            </button>
          ))}
        </p>
        <p className="mt-3 text-xs text-slate-600">
          {spec.docNo} Rev {spec.rev}, {Object.keys(spec.classes).length} piping class.
        </p>
      </section>
      <div className="mt-2.5 space-y-2.5 px-2.5 pb-3 lg:col-span-7 lg:mt-0 lg:space-y-3 lg:p-0">
        {SECTION.map((s) => {
          const list = rows.filter((r) => r.sec === s.id);
          return (
            <Fold key={`${code}${s.id}`} title={s.title} count={list.length} open={s.id === 'VALVES' || s.id === 'GASKETS' || s.id === 'BOLTING'}>
              {list.length ? (
                <ul className="divide-y divide-slate-200">
                  {list.map((r, i) => (
                    <Row key={i} r={r} notes={spec.notes ?? {}} onOpen={() => onStd('PMS', r.page)} />
                  ))}
                </ul>
              ) : (
                <p className="text-sm">Class {code} không có mục này ở size {size}&quot;.</p>
              )}
            </Fold>
          );
        })}
        {spec.sections && (
          <Fold title="Phần chung của tài liệu" count={spec.sections.length}>
            <ul className="divide-y divide-slate-200">
              {spec.sections.map((x) => (
                <li key={x.title}>
                  <button type="button" onClick={() => onStd('PMS', x.pages[0])} className="flex min-h-12 w-full items-center py-1.5 text-left text-base font-bold text-sky-900">
                    {sectionTitle(x.title)}
                  </button>
                </li>
              ))}
            </ul>
          </Fold>
        )}
      </div>
    </div>
  );
}
