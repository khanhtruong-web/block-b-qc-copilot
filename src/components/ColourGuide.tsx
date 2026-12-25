'use client';

import { useState } from 'react';
import { Swatch } from '@/components/ui-verdict';
import { BAND_RULE, BAND_SERVICES, BOLT_COLOURS, bandOf, serviceOfLine } from '@/data/colour-codes';

/** Màu bulong (Table 11-3) và băng màu nhận dạng line (Table 11-2) */
export default function ColourGuide({ lines }: { lines: string[] }) {
  const [q, setQ] = useState('');
  const mine = new Map<string, string[]>();
  for (const l of lines) {
    const s = serviceOfLine(l);
    if (s) mine.set(s.code, [...(mine.get(s.code) ?? []), l]);
  }
  const t = q.trim().toUpperCase();
  const typed = serviceOfLine(t)?.code;
  const list = BAND_SERVICES.map((c) => bandOf(c, 8)!)
    .filter((b) => !t || b.code === (typed ?? t) || (!typed && b.service.toUpperCase().includes(t)))
    .sort((a, b) => Number(mine.has(b.code)) - Number(mine.has(a.code)));

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start lg:gap-5" data-testid="colour-guide">
      <section className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.05)] lg:p-5">
        <h3 className="text-base font-bold">Màu bolt cho biết mác vật liệu</h3>
        <p className="text-sm text-slate-700">50001-00, Table 11-3. Nhìn màu trước khi siết: sai mác thì lực siết trong bảng không còn đúng. Hãng có thể dùng dải màu riêng nếu COMPANY đã chấp thuận, nên màu lạ thì đọc mác đóng rồi mới kết luận.</p>
        <ul className="mt-2 divide-y divide-slate-200">
          {BOLT_COLOURS.map((b) => (
            <li key={b.ral} className="flex items-center gap-3 py-2 text-sm">
              <Swatch hex={b.hex} label={`Màu ${b.vi}`} />
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  {b.vi} – {b.en}
                </p>
                <p className="text-slate-700">{b.grade}</p>
              </div>
              <span className="shrink-0 text-slate-700">RAL {b.ral}</span>
            </li>
          ))}
        </ul>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          <li>Bolt đỏ còn là bolt tạm dùng khi thử áp. Gặp màu đỏ phải đọc mác đóng: B7M / 2HM mới là bolt chính thức.</li>
          <li>Xám 7048 và bạc 7001 rất gần nhau. Đọc mác đóng trên đầu bolt và nut.</li>
          <li>Màu trên màn hình chỉ gần đúng. Ngoài hiện trường so bằng RAL card.</li>
        </ul>
      </section>

      <section className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.05)] lg:p-5">
        <h3 className="text-base font-bold">Băng sơn theo hệ thống</h3>
        <p className="text-sm text-slate-700">50001-00, Table 11-2. Mã môi chất nằm sau pipe size trong số line: 10&quot;-<b>FW</b>-80084.</p>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder='FW, Glycol hoặc 8"-OW-36034' aria-label="Tìm môi chất" autoCapitalize="characters" autoCorrect="off" className="mt-2 h-12 w-full rounded-lg border border-slate-400 px-3 text-base" />
        <ul className="mt-2 divide-y divide-slate-200">
          {list.map((b) => (
            <li key={b.code} className="flex min-h-13 items-center gap-3 py-2 text-sm">
              <span className="w-9 shrink-0 text-base font-bold">{b.code}</span>
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  {b.service}
                  {mine.has(b.code) && <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-xs text-sky-950">Có trong gói</span>}
                </p>
                <p className="text-slate-700">{b.colours.length ? b.colours.map((c) => `${c.vi} RAL ${c.ral}`).join(' + ') : 'Không quy định màu'}</p>
              </div>
              <span className="flex shrink-0">
                {b.colours.map((c) => (
                  <Swatch key={c.ral} hex={c.hex} label={`Màu ${c.vi}`} />
                ))}
              </span>
            </li>
          ))}
          {!list.length && <li className="py-3 text-sm">Không có môi chất nào khớp.</li>}
        </ul>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-lg bg-slate-100 p-2">
            <dt>Pipe tới 6&quot;</dt>
            <dd className="font-bold">Băng 150 mm, chữ 75 mm</dd>
          </div>
          <div className="rounded-lg bg-slate-100 p-2">
            <dt>Pipe từ 8&quot;</dt>
            <dd className="font-bold">Băng 250 mm, chữ 125 mm</dd>
          </div>
        </dl>
        <p className="mt-2 text-sm">{BAND_RULE}</p>
      </section>
    </div>
  );
}
