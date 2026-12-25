'use client';

import { Images, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import SpsCard from '@/components/SpsCard';
import { WELD_LABEL } from '@/components/iso/SupportDocs';
import { Fold, LazyList } from '@/components/ui';
import { sizeText } from '@/data/support-codes';
import type { StdDoc } from '@/lib/lookup';
import type { FarSupport } from '@/lib/sps';
import { SUPPORT_FAMILIES, SupportStandard, WeldRule, codeFields, decodeSupport, familyOf, sectionTitle } from '@/lib/support-standard';
import type { PipeSupportRecord } from '@/types/qc';

interface Props {
  std: SupportStandard | null;
  onStd: (doc: StdDoc, page: number) => void;
  packNo: string;
  sps: PipeSupportRecord[];
  far?: Map<string, FarSupport>;
  onSps: (page: number, packId?: string) => void;
}

const FAMILY: { title: string; re: RegExp }[] = [
  { title: 'GRE pipe clamp (A, G, R)', re: /^(A0|G0|R0)/ },
  { title: 'GRE flange frame (F)', re: /^F/ },
  { title: 'Guide, stop, hold down (GU)', re: /^GU/ },
  { title: 'Shoe (SH)', re: /^SH/ },
  { title: 'Trunnion, wear pad, lug (VA, LG)', re: /^(VA|LG)/ },
  { title: 'Clamp, rod, U-bolt (CL)', re: /^CL/ },
  { title: 'Steel frame (SP)', re: /^SP/ },
  { title: 'I-Rod, PTFE, doubler plate (PL)', re: /^PL/ },
  { title: 'Small bore bracing (BR)', re: /^BR/ },
];

/** Trang đầu của 10 tờ Pictorial Selection Chart */
const PICTURES = 38;

const flat = (s: string) => s.toUpperCase().replace(/[\s"“”-]/g, '');

const GROUP: { title: string; note: string; codes: string[] }[] = [
  { title: 'GRE pipe clamp', note: 'Có liner cao su hoặc PVC 3 mm, thép không chạm pipe', codes: ['A01', 'A02', 'A03', 'G02', 'G05', 'G07', 'R03'] },
  { title: 'GRE flange frame', note: 'Bắt vào flange CL150 bằng chính bolt của flange joint', codes: ['FA', 'FG', 'FGR', 'FR'] },
  { title: 'Guide và stop', note: 'Đo khe hai bên, so với số cuối của mã hàng', codes: ['GU31', 'GU32', 'GU33', 'GU34', 'GU37', 'GU39'] },
  { title: 'U-bolt và clamped shoe cho pipe kim loại', note: 'Có neoprene sheath, I-Rod dưới pipe', codes: ['CL45', 'CL46', 'CL47', 'CL48', 'SH23'] },
];

const RULE_ORDER: WeldRule[] = ['WELD', 'FREE', 'BOLT'];
const RULE_TITLE: Partial<Record<WeldRule, string>> = {
  WELD: 'Phải hàn đế vào thép đỡ, 6 mm kín chu vi',
  FREE: 'Không hàn đế, chỉ hàn guide',
  BOLT: 'Bắt bolt vào thép đỡ',
};

function StdRow({ code, title, pages, onOpen }: { code?: string; title: string; pages: number[]; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="flex min-h-12 w-full items-center gap-2 py-1.5 text-left text-sm active:bg-slate-100">
      {code && <span className="min-w-16 shrink-0 text-base font-bold text-sky-900">{code}</span>}
      <span className={`min-w-0 flex-1 ${code ? '' : 'text-base font-bold text-sky-900'}`}>{title}</span>
      {pages.length > 1 && <span className="shrink-0 text-xs text-slate-600">{pages.length} tờ</span>}
    </button>
  );
}

function SpsRow({ rec, from, onOpen }: { rec: PipeSupportRecord; from?: string; onOpen: (page: number) => void }) {
  const [on, setOn] = useState(false);
  return (
    <details open={on} onToggle={(e) => setOn(e.currentTarget.open)}>
      <summary className="flex min-h-13 cursor-pointer items-center gap-2 py-2 text-sm">
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold text-slate-950">{rec.tag}</span>
          <span className="block truncate text-slate-700">{from ? `Ở gói ${from}` : rec.sps?.lines.map((l) => l.line).join(', ') || rec.lineNo}</span>
        </span>
      </summary>
      {on && (
        <div className="pb-3">
          {[rec.sourcePage, ...(rec.sps?.sheets ?? [])].map((n, i, all) => (
            <button key={n} type="button" onClick={() => onOpen(n)} className="mr-2 mb-3 h-12 rounded-lg bg-sky-900 px-4 text-base font-bold text-white">
              Mở bản vẽ SPS{all.length > 1 ? ` tờ ${i + 1}` : ''}
            </button>
          ))}
          <SpsCard rec={rec} />
        </div>
      )}
    </details>
  );
}

/** Tra loại support: gõ mã hàng trên tem, mã loại, hoặc số SPS; xem quy tắc hàn và mở bản vẽ */
export default function SupportGuide({ std, onStd, packNo, sps, far, onSps }: Props) {
  const [text, setText] = useState('');
  const item = useMemo(() => (text.trim() ? decodeSupport(text) : null), [text]);
  const fam = item && familyOf(item);
  const entry = item && std?.index[item.std];
  const fields = item ? codeFields(item) : [];
  const q = flat(text.trim());
  const all = useMemo(() => Object.entries(std?.index ?? {}), [std]);
  const hits = useMemo(() => {
    if (q.length < 2) return null;
    const near = sps.filter((r) => flat(r.tag).includes(q));
    const others = [...(far?.values() ?? [])].filter((f) => flat(f.rec.tag).includes(q) && !near.some((r) => r.tag === f.rec.tag));
    return { near, others, std: all.filter(([c, e]) => flat(`${c}${e.title}`).includes(q)) };
  }, [q, sps, far, all]);

  return (
    <div className="space-y-3 lg:grid lg:grid-cols-12 lg:items-start lg:gap-5 lg:space-y-0" data-testid="support-guide">
      <div className="space-y-3 lg:sticky lg:top-[126px] lg:col-span-5">
        <section className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.05)] lg:p-5">
        <label className="block text-sm font-bold" htmlFor="sup-code">
          Gõ mã trên tem, mã trên ISO hoặc số SPS
        </label>
        <div className="relative mt-1">
          <Search className="absolute top-3.5 left-3 h-5 w-5 text-slate-500" aria-hidden />
          <input id="sup-code" value={text} onChange={(e) => setText(e.target.value)} placeholder="28-GU37-6-50-15-25-3-3" autoCapitalize="characters" autoCorrect="off" spellCheck={false} className="h-12 w-full rounded-lg border border-slate-400 pr-3 pl-10 text-base" />
        </div>
        {!q && std && (
          <button type="button" onClick={() => onStd('SUP', PICTURES)} className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-slate-400 text-base font-bold text-sky-900">
            <Images className="h-5 w-5" aria-hidden /> Không biết mã? Xem bảng hình
          </button>
        )}
        {item && (
          <div className="mt-2 rounded-lg bg-slate-100 p-3 text-sm" data-testid="support-decoded">
            <p className="text-base font-bold">{fam ? fam.name : (entry?.title ?? item.std)}</p>
            <p>
              {sizeText(item)}
              {item.h && !fields.length ? `, chiều cao H ${item.h} mm` : ''}
              {item.series ? `, clamp cho pipe ${item.series}` : ''}
              {item.slope !== undefined && !fields.length ? `, ${item.slope ? 'pipe có slope' : 'pipe không có slope'}` : ''}
              {item.ori && !fields.length ? `, hướng ${item.ori}` : ''}
            </p>
            {fields.length > 0 && (
              <dl className="mt-2 divide-y divide-slate-300 border-y border-slate-300" data-testid="code-fields">
                {fields.map(([k, v]) => (
                  <div key={k} className="flex items-baseline justify-between gap-3 py-1.5">
                    <dt>{k}</dt>
                    <dd className="shrink-0 text-base font-bold">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            {fam && (
              <>
                <p className="mt-2 flex flex-wrap items-center gap-2">
                  <span className={`rounded px-2 py-0.5 text-xs font-bold ${WELD_LABEL[fam.weld].c}`}>{WELD_LABEL[fam.weld].t}</span>
                  {fam.role}. {fam.weldText}.
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {fam.checks.map((c) => (
                    <li key={c.id}>
                      {c.text}
                      {c.expect ? <b> ({c.expect})</b> : null}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {entry
              ? entry.pages.map((n, i) => (
                  <button key={n} type="button" onClick={() => onStd('SUP', n)} className={`mt-2 mr-2 h-12 rounded-lg px-4 text-base font-bold ${i ? 'border border-slate-400 bg-white text-sky-900' : 'bg-sky-900 text-white'}`}>
                    {i ? `Tờ ${i + 1}` : `Mở bản vẽ ${item.std}`}
                  </button>
                ))
              : std && <p className="mt-2 font-bold text-red-800">Mã {item.std} không có trong {std.docNo || 'Pipe Support Standard'}.</p>}
          </div>
        )}
        {hits && !item && (
          <div className="mt-2" data-testid="support-hits">
            <ul className="divide-y divide-slate-200">
              {hits.near.map((r) => (
                <li key={r.tag}>
                  <SpsRow rec={r} onOpen={(n) => onSps(n)} />
                </li>
              ))}
              {hits.others.map((f) => (
                <li key={f.rec.tag}>
                  <SpsRow rec={f.rec} from={f.packNo} onOpen={(n) => onSps(n, f.packId)} />
                </li>
              ))}
              {hits.std.map(([c, e]) => (
                <li key={c}>
                  <StdRow code={c} title={e.title} pages={e.pages} onOpen={() => onStd('SUP', e.pages[0])} />
                </li>
              ))}
            </ul>
            {!hits.near.length && !hits.others.length && !hits.std.length && (
              <p className="text-sm font-bold text-slate-800">{/SPS|^\d{5}/.test(q) ? 'Chưa có tờ SPS này. SPS nằm trong gói test pack: nạp gói có support đó là tra được.' : 'Không có mã nào khớp.'}</p>
            )}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.05)] lg:p-5">
        <h3 className="text-base font-bold">Hàn hay không hàn?</h3>
        <p className="text-sm text-slate-700">Lỗi hay gặp nhất khi reinstatement. Theo ghi chú trên từng bản vẽ 00003-00.</p>
        {RULE_ORDER.map((r) => (
          <div key={r} className="mt-2 text-sm">
            <p className={`inline-block rounded px-2 py-1 text-xs font-bold ${WELD_LABEL[r].c}`}>{RULE_TITLE[r]}</p>
            <p className="mt-1 font-bold">
              {GROUP.slice(0, 2)
                .flatMap((g) => g.codes)
                .filter((c) => SUPPORT_FAMILIES[c].weld === r)
                .join(', ')}
            </p>
          </div>
        ))}
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          <li>Clamp cho pipe A12 (mã có -FP) rộng hơn vì pipe có lớp chống cháy 7 mm. Lắp nhầm sẽ bóp nát lớp FP.</li>
          <li>Vent hole trên pad để hở khi thử áp. Sau thử áp trám bằng mastic, không seal weld.</li>
          <li>Chữ N, S, E, W trên ISO và Support schedule là hướng nhìn vào frame.</li>
        </ul>
      </section>
      </div>

      <div className="space-y-3 lg:col-span-7">
      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]" data-testid="sps-list">
        <div className="px-3 py-3">
          <h3 className="text-base font-bold">SPS, support làm riêng</h3>
          <p className="text-sm text-slate-700">
            {sps.length ? `${sps.length} tờ Special Pipe Support Detail đọc từ gói ${packNo}. Loại này không có trong 00003-00.` : 'Không có trong 00003-00. Nạp gói test pack thì app tự đọc các tờ Special Pipe Support Detail của gói đó.'}
          </p>
        </div>
        {sps.length > 0 && (
          <Fold title="Danh sách SPS của gói" count={sps.length}>
            <LazyList
              className="divide-y divide-slate-200"
              items={sps}
              render={(r) => (
                <li key={r.tag}>
                  <SpsRow rec={r} onOpen={(n) => onSps(n)} />
                </li>
              )}
            />
          </Fold>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]" data-testid="std-list">
        <div className="px-3 py-3">
          <h3 className="text-base font-bold">Bản vẽ chuẩn 00003-00</h3>
          <p className="text-sm text-slate-700">{std ? `Rev ${std.rev || '?'}, ${all.length} loại support, ${std.pages} trang. Bấm vào mã để mở bản vẽ.` : 'Đang tải bảng support. Cần mạng ở lần mở đầu tiên.'}</p>
        </div>
        {FAMILY.map((f) => {
          const list = all.filter(([c]) => f.re.test(c));
          return list.length ? (
            <Fold key={f.title} title={f.title} count={list.length}>
              <ul className="divide-y divide-slate-200">
                {list.map(([c, e]) => (
                  <li key={c}>
                    <StdRow code={c} title={e.title} pages={e.pages} onOpen={() => onStd('SUP', e.pages[0])} />
                  </li>
                ))}
              </ul>
            </Fold>
          ) : null;
        })}
        {std?.sections && (
          <Fold title="Phần chung và bảng tra" count={std.sections.length}>
            <ul className="divide-y divide-slate-200">
              {std.sections.map((x) => (
                <li key={x.title}>
                  <StdRow title={sectionTitle(x.title)} pages={x.pages} onOpen={() => onStd('SUP', x.pages[0])} />
                </li>
              ))}
            </ul>
          </Fold>
        )}
      </section>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2 xl:items-start">
      {GROUP.map((g) => (
        <section key={g.title} className="rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)]">
          <div className="px-3.5 pt-3.5">
            <h3 className="text-base font-bold">{g.title}</h3>
            <p className="text-sm text-slate-700">{g.note}</p>
          </div>
          <ul className="mt-1 divide-y divide-slate-200">
            {g.codes.map((c) => {
              const f = SUPPORT_FAMILIES[c];
              return (
                <li key={c}>
                  <details>
                    <summary className="flex min-h-13 cursor-pointer items-center gap-2 px-3.5 py-2 text-sm">
                      <span className="w-12 shrink-0 text-base font-bold">{c}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold">{f.name}</span>
                        <span className="block text-slate-700">{f.role}</span>
                      </span>
                      <span className={`shrink-0 rounded px-1.5 py-0.5 text-xs font-bold ${WELD_LABEL[f.weld].c}`}>{WELD_LABEL[f.weld].t}</span>
                    </summary>
                    <ul className="list-disc space-y-1 pr-3 pb-3 pl-8 text-sm">
                      {f.checks.map((k) => (
                        <li key={k.id}>
                          {k.text}
                          {k.expect ? <b> ({k.expect})</b> : null}
                        </li>
                      ))}
                    </ul>
                  </details>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      </div>
      </div>
    </div>
  );
}
