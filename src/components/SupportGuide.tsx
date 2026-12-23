'use client';

import { ClipboardList, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { WELD_LABEL } from '@/components/iso/SpecBlock';
import type { StdDoc } from '@/lib/lookup';
import { SUPPORT_FAMILIES, SupportStandard, WeldRule, decodeSupport, familyOf } from '@/lib/support-standard';

interface Props {
  std: SupportStandard | null;
  onStd: (doc: StdDoc, page: number) => void;
  onOps: (code: string) => void;
}

const GROUP: { title: string; note: string; codes: string[] }[] = [
  { title: 'Kẹp ống GRE', note: 'Có tấm lót cao su hoặc PVC 3 mm, thép không chạm ống', codes: ['A01', 'A02', 'A03', 'G02', 'G05', 'G07', 'R03'] },
  { title: 'Khung mặt bích GRE', note: 'Bắt vào bích CL150 bằng chính bulong của mối', codes: ['FA', 'FG', 'FGR', 'FR'] },
  { title: 'Guide và stop', note: 'Đo khe hai bên, so với số cuối của mã hàng', codes: ['GU31', 'GU32', 'GU33', 'GU34', 'GU37', 'GU39'] },
  { title: 'U-bolt và shoe kẹp ống kim loại', note: 'Có vỏ neoprene, thanh I-Rod dưới ống', codes: ['CL45', 'CL46', 'CL47', 'CL48', 'SH23'] },
];

const RULE_ORDER: WeldRule[] = ['WELD', 'FREE', 'BOLT'];
const RULE_TITLE: Partial<Record<WeldRule, string>> = {
  WELD: 'Phải hàn đế vào thép đỡ, 6 mm kín chu vi',
  FREE: 'Không hàn đế, chỉ hàn guide',
  BOLT: 'Bắt bulong vào thép đỡ',
};

/** Tra loại support: gõ mã hàng trên tem hoặc trong BOM, xem quy tắc hàn và mở bản vẽ chuẩn */
export default function SupportGuide({ std, onStd, onOps }: Props) {
  const [text, setText] = useState('');
  const item = useMemo(() => (text.trim() ? decodeSupport(text) : null), [text]);
  const fam = item && familyOf(item);
  const page = item && std?.index[item.std]?.pages[0];
  const q = text.trim().toUpperCase().replace(/[\s-]/g, '');
  const matches = useMemo(
    () => (std ? Object.entries(std.index).filter(([c, e]) => !q || `${c}${e.title}`.toUpperCase().replace(/[\s-]/g, '').includes(q)) : []),
    [std, q]
  );

  return (
    <div className="space-y-3" data-testid="support-guide">
      <section className="rounded-xl border border-slate-300 bg-white p-3">
        <label className="block text-sm font-bold" htmlFor="sup-code">
          Gõ mã trên tem hoặc trong BOM
        </label>
        <div className="relative mt-1">
          <Search className="absolute top-3.5 left-3 h-5 w-5 text-slate-500" aria-hidden />
          <input id="sup-code" value={text} onChange={(e) => setText(e.target.value)} placeholder="10-FGR-CL150-HD-280-CS" autoCapitalize="characters" autoCorrect="off" spellCheck={false} className="h-12 w-full rounded-lg border border-slate-400 pr-3 pl-10 text-base" />
        </div>
        {item && fam && (
          <div className="mt-2 rounded-lg bg-slate-100 p-3 text-sm" data-testid="support-decoded">
            <p className="text-base font-bold">{fam.name}</p>
            <p>
              Ống {item.nps}&quot;{item.h ? `, chiều cao H ${item.h} mm` : ''}
              {item.gap ? `, khe ${item.gap}` : ''}
              {item.series ? `, kẹp cho ống ${item.series}` : ''}
              {item.slope !== undefined ? `, ${item.slope ? 'ống có độ dốc' : 'ống không dốc'}` : ''}
              {item.ori ? `, hướng ${item.ori}` : ''}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-2">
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
            {page ? (
              <button type="button" onClick={() => onStd('SUP', page)} className="mt-2 h-11 rounded-lg bg-sky-900 px-4 font-bold text-white">
                Mở bản vẽ chuẩn {item.std}
              </button>
            ) : (
              std && <p className="mt-2 font-bold text-red-800">Mã {item.std} không có trong {std.docNo || 'Pipe Support Standard'}.</p>
            )}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-300 bg-white p-3">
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
          <li>Kẹp cho ống A12 (mã có -FP) rộng hơn kẹp ống trơn vì có lớp chống cháy. Lắp nhầm sẽ bóp nát lớp FP.</li>
          <li>Lỗ thoát trên pad để hở khi thử áp. Sau thử áp trám bằng mastic, không hàn kín.</li>
          <li>Chữ N, S, E, W trên ISO và Support schedule là hướng nhìn vào khung.</li>
        </ul>
      </section>

      {GROUP.map((g) => (
        <section key={g.title} className="rounded-xl border border-slate-300 bg-white">
          <div className="px-3 pt-3">
            <h3 className="text-base font-bold">{g.title}</h3>
            <p className="text-sm text-slate-700">{g.note}</p>
          </div>
          <ul className="mt-1 divide-y divide-slate-200">
            {g.codes.map((c) => {
              const f = SUPPORT_FAMILIES[c];
              return (
                <li key={c}>
                  <details>
                    <summary className="flex min-h-13 cursor-pointer items-center gap-2 px-3 py-2 text-sm">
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

      <section className="rounded-xl border border-slate-300 bg-white">
        <div className="px-3 pt-3">
          <h3 className="text-base font-bold">Mục lục bản vẽ chuẩn</h3>
          <p className="text-sm text-slate-700">
            {std ? `${std.docNo} Rev ${std.rev || '?'}, ${matches.length} loại${q ? ' khớp chữ đang gõ' : ''}` : 'Chưa nạp Pipe Support Standard 00003-00. Vào mục Gói, phần “Tài liệu chuẩn” để nạp.'}
          </p>
        </div>
        <ul className="mt-1 divide-y divide-slate-200">
          {matches.map(([c, e]) => (
            <li key={c} className="[contain-intrinsic-size:auto_48px] [content-visibility:auto]">
              <button type="button" onClick={() => onStd('SUP', e.pages[0])} className="flex min-h-12 w-full items-center gap-2 px-3 py-1.5 text-left text-sm">
                <span className="w-28 shrink-0 font-bold text-sky-900">{c}</span>
                <span className="min-w-0 flex-1">{e.title}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <button type="button" onClick={() => onOps('')} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-400 bg-white text-sm font-bold">
        <ClipboardList className="h-5 w-5" /> Mở bảng OPS Findings (cần mạng)
      </button>
    </div>
  );
}
