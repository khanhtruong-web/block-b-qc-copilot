'use client';

import { useEffect, useState } from 'react';
import SpsCard from '@/components/SpsCard';
import { Swatch, VerdictList } from '@/components/ui-verdict';
import { BAND_RULE, Band, BoltColour } from '@/data/colour-codes';
import { PageImage, getImage, stdPack } from '@/lib/db';
import type { PackContext } from '@/lib/iso-checks';
import { supportItems } from '@/lib/iso-checks';
import type { IsoSheet, IsoSpot } from '@/lib/iso-parser';
import type { StdDoc } from '@/lib/lookup';
import { SpecGroup } from '@/lib/spec-check';
import { ensureStdPage } from '@/lib/prepare';
import { findSupport } from '@/lib/sps';
import { hostedOk } from '@/lib/std-pages';
import { DIM_LABEL, SupportItem, WeldRule, codeFields, dimsFor, familyOf } from '@/lib/support-standard';

export const WELD_LABEL: Record<WeldRule, { t: string; c: string }> = {
  WELD: { t: 'PHẢI HÀN', c: 'bg-slate-900 text-white' },
  FREE: { t: 'KHÔNG HÀN ĐẾ', c: 'bg-amber-300 text-slate-950' },
  BOLT: { t: 'BẮT BULONG', c: 'bg-sky-100 text-sky-950' },
  PIPE: { t: 'HÀN VÀO ỐNG', c: 'bg-sky-100 text-sky-950' },
  NONE: { t: 'TẤM LÓT', c: 'bg-slate-200 text-slate-900' },
};

/** Đang xem support trên ISO: tải luôn bản vẽ chuẩn của nó để bấm là có, kể cả khi sau đó mất mạng */
function Thumb({ page, label, hosted, onOpen }: { page: number; label: string; hosted: boolean; onOpen: () => void }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let dead = false;
    let made = '';
    getImage(stdPack('SUP'), page)
      .then((i) => i ?? ensureStdPage('SUP', page, hosted))
      .then((i: PageImage | null) => {
        if (dead || !i) return;
        made = URL.createObjectURL(i.blob);
        setUrl(made);
      })
      .catch(() => undefined);
    return () => {
      dead = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [page, hosted]);
  return (
    <button type="button" onClick={onOpen} className="mt-2 block w-full overflow-hidden rounded-lg border border-slate-400 text-left" data-testid="std-thumb">
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`Bản vẽ chuẩn ${label}`} className="aspect-[2/1] w-full bg-white object-cover object-top" />
      )}
      <span className="flex min-h-11 items-center px-3 text-sm font-bold text-sky-900">Mở bản vẽ chuẩn {label}</span>
    </button>
  );
}

function Item({ item, ctx, onStd }: { item: SupportItem; ctx: PackContext; onStd: (doc: StdDoc, page: number) => void }) {
  const fam = familyOf(item);
  const entry = ctx.std.sup?.index[item.std];
  const dims = dimsFor(ctx.std.sup, item);
  const fields = codeFields(item);
  const main = dims ? (['BOLT', 'HOLES', 'OD ống', 'VER.', 'LAT.', 'AXIAL'] as const).filter((k) => dims.get(k)).map((k) => [DIM_LABEL[k], dims.get(k)] as const) : [];
  return (
    <div className="mt-2 border-t border-slate-200 pt-2 first:mt-0 first:border-0 first:pt-0">
      <p className="text-sm font-bold break-all text-slate-950">{item.raw}</p>
      {fam && (
        <>
          <p className="text-sm">{fam.name}</p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            <span className={`rounded px-2 py-0.5 text-xs font-bold ${WELD_LABEL[fam.weld].c}`}>{WELD_LABEL[fam.weld].t}</span>
            <span className="min-w-0">{fam.role}</span>
          </p>
          <p className="text-xs text-slate-600">{fam.weldText}</p>
        </>
      )}
      {(main.length > 0 || (item.h && !fields.length)) && (
        <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-sm">
          {item.h && !fields.length && (
            <div>
              <dt className="text-xs text-slate-600">Chiều cao H</dt>
              <dd className="font-bold">{item.h} mm</dd>
            </div>
          )}
          {item.gap && !fields.length && (
            <div>
              <dt className="text-xs text-slate-600">Khe theo mã hàng</dt>
              <dd className="font-bold">{item.gap}</dd>
            </div>
          )}
          {main.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-slate-600">{k}</dt>
              <dd className="font-bold">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {fields.length > 0 && (
        <dl className="mt-1.5 divide-y divide-slate-200 border-y border-slate-200 text-sm">
          {fields.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-3 py-1">
              <dt className="text-slate-700">{k}</dt>
              <dd className="shrink-0 font-bold">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {dims && (
        <details className="mt-1 text-xs text-slate-700">
          <summary className="cursor-pointer py-1.5 font-bold">Mọi kích thước cỡ {item.nps}&quot; (mm, ký hiệu theo bản vẽ)</summary>
          <p className="leading-6">
            {dims.table.cols.map((c, i) => (dims.row[i] && !DIM_LABEL[c] ? <span key={c} className="mr-3 inline-block whitespace-nowrap">{c} <b>{dims.row[i]}</b></span> : null))}
          </p>
        </details>
      )}
      {entry && (
        <>
          <Thumb page={entry.pages[0]} label={item.std} hosted={hostedOk(ctx.std, 'SUP')} onOpen={() => onStd('SUP', entry.pages[0])} />
          {entry.pages.length > 1 && (
            <p className="mt-2 flex flex-wrap gap-2">
              {entry.pages.slice(1).map((n, i) => (
                <button key={n} type="button" onClick={() => onStd('SUP', n)} className="h-11 rounded-lg border border-slate-400 px-4 text-sm font-bold text-sky-900">
                  Tờ {i + 2}
                </button>
              ))}
            </p>
          )}
        </>
      )}
    </div>
  );
}

export type OpenPage = (page: number, query?: string, packId?: string) => void;

/** Hồ sơ của support: trong gói, hoặc tờ SPS mượn từ gói khác trên máy */
function recordOf(ctx: PackContext, tag: string | undefined) {
  const rec = findSupport(ctx.supports, tag);
  const far = rec || !tag ? undefined : ctx.far?.get(tag);
  return { rec: rec ?? far?.rec, far };
}

/** Ba điều phải biết ngay về support: loại, hàn hay không hàn, chiều cao */
export function SupportFacts({ spot, sheet, ctx, onStd, onPage }: { spot: IsoSpot; sheet: IsoSheet; ctx: PackContext; onStd: (doc: StdDoc, page: number) => void; onPage: OpenPage }) {
  const items = supportItems(spot, sheet).flatMap(({ item }) => (item ? [item] : []));
  const { rec, far } = recordOf(ctx, spot.tag);
  const lost = !rec && /-SPS-/.test(spot.tag ?? '');
  if (!items.length && !rec && !lost) return null;
  return (
    <ul className="mt-2 space-y-2" data-testid="support-facts">
      {items.map((item) => {
        const fam = familyOf(item);
        const page = ctx.std.sup?.index[item.std]?.pages[0];
        return (
          <li key={item.raw} className="flex items-center gap-2 rounded-lg border-2 border-slate-800 p-2.5">
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-bold break-all">{item.raw}</p>
              {fam && <p>{fam.name}</p>}
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                {fam && <span className={`rounded px-2 py-0.5 text-sm font-bold ${WELD_LABEL[fam.weld].c}`}>{WELD_LABEL[fam.weld].t}</span>}
                {item.h && <span className="font-bold">H {item.h} mm</span>}
                {item.gap && <span className="font-bold">khe {item.gap}</span>}
              </p>
            </div>
            {page && (
              <button type="button" onClick={() => onStd('SUP', page)} className="h-14 w-20 shrink-0 rounded-lg border border-slate-400 text-xs leading-tight font-bold text-sky-900">
                Bản vẽ chuẩn {item.std}
              </button>
            )}
          </li>
        );
      })}
      {rec?.sps && (
        <li className="flex items-center gap-2 rounded-lg border-2 border-slate-800 p-2.5" data-testid="sps-fact">
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-bold break-all">{rec.tag}</p>
            <p>Khung làm riêng (SPS): {rec.memberSizes.join(', ')}</p>
            <p className="mt-0.5 font-bold tabular-nums">{rec.sps.levels.join(' · ')}</p>
            {far && <p className="text-amber-900">Gói này không kèm, lấy từ gói {far.packNo}</p>}
          </div>
          <button type="button" onClick={() => onPage(rec.sourcePage, undefined, far?.packId)} className="h-14 w-20 shrink-0 rounded-lg border border-slate-400 text-xs leading-tight font-bold text-sky-900">
            Bản vẽ SPS
          </button>
        </li>
      )}
      {lost && <li className="rounded-lg bg-amber-50 p-2.5 text-sm font-bold text-amber-950">Gói không kèm bản vẽ {spot.tag}. Yêu cầu nhà thầu bổ sung tờ SPS này trước khi nghiệm thu.</li>}
      {rec && !rec.sps && rec.memberSizes.length > 0 && (
        <li className="text-sm">
          Khung <b>{rec.supportCode}</b>: {rec.memberSizes.join(' · ')}
        </li>
      )}
    </ul>
  );
}

/** Loại support theo tài liệu chuẩn, kèm khung thép trong Support schedule */
export function SupportCard({ spot, sheet, ctx, onStd, onPage }: { spot: IsoSpot; sheet: IsoSheet; ctx: PackContext; onStd: (doc: StdDoc, page: number) => void; onPage: OpenPage }) {
  const items = supportItems(spot, sheet);
  const { rec, far } = recordOf(ctx, spot.tag);
  const f = rec?.frame;
  const frame = rec?.supportCode.match(/SP-\d+/)?.[0];
  const page = frame ? ctx.std.sup?.index[frame]?.pages[0] : undefined;
  if (!items.length && !f && !rec?.sps) return null;
  return (
    <section data-testid="support-card">
      <div>
        {rec?.sps && (
          <div className="mb-3">
            <SpsCard rec={rec} />
            <button type="button" onClick={() => onPage(rec.sourcePage, undefined, far?.packId)} className="mt-2 h-12 w-full rounded-lg border border-slate-400 text-sm font-bold text-sky-900">
              Mở bản vẽ {rec.tag}
            </button>
          </div>
        )}
        {items.map(({ row, item }) => (item ? <Item key={row.pt} item={item} ctx={ctx} onStd={onStd} /> : <p key={row.pt} className="text-sm">{row.desc}</p>))}
        {!ctx.std.sup && <p className="mt-2 text-sm text-amber-900">Chưa tải được bảng support 00003-00. Mở app một lần khi có mạng.</p>}
        {f && rec && (
          <div className={items.length ? 'mt-3 border-t border-slate-200 pt-2' : ''}>
            <p className="text-sm font-bold">Khung {rec.supportCode}</p>
            <p className="text-sm">{rec.memberSizes.join(' · ')}</p>
            <p className="text-sm tabular-nums">
              {(['L', 'L1', 'H', 'H1', 'H2'] as const).filter((k) => f[k]).map((k) => `${k} ${f[k]}`).join(' · ')} mm
              {f.kg ? ` · ${f.kg} kg` : ''}
            </p>
            {f.holes.some((h) => h.ctrs) && (
              <p className="text-sm">
                Lỗ khoan: {f.holes.filter((h) => h.ctrs).map((h) => `cách mép ${h.at} mm, tim lỗ ${h.ctrs} mm${h.dia ? `, ty Ø${h.dia}` : ''}`).join('; ')}
              </p>
            )}
            {f.plate && <p className="text-sm">Tấm đế / doubler: {f.plate}</p>}
            {f.stiffener && <p className="text-sm">Tăng cứng: {f.stiffener}</p>}
            {rec.datum && (
              <p className="text-sm tabular-nums">
                E {rec.datum.east} · N {rec.datum.north} · EL {rec.datum.vertical} · nhìn hướng {rec.orientation || '?'} · hàn vào {rec.weldTarget || '?'}
              </p>
            )}
            {rec.remarks && <p className="text-sm font-bold text-amber-900">{rec.remarks}</p>}
            {page && (
              <button type="button" onClick={() => onStd('SUP', page)} className="mt-1 h-11 text-sm font-bold text-sky-900 underline">
                Mở bản vẽ chuẩn {frame}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

const KIND_VI: Record<SpecGroup['kind'], string> = { SUPPORT: 'Support', VALVE: 'Van', GASKET: 'Gasket', BOLT: 'Bulong', FLANGE: 'Mặt bích' };

/** Vật tư trong BOM có đúng tài liệu chuẩn không */
export function SpecBlock({ groups, hasPms, needPms, onStd }: { groups: SpecGroup[]; hasPms: boolean; needPms: boolean; onStd: (doc: StdDoc, page: number) => void }) {
  const missing = needPms && !hasPms;
  if (!groups.length && !missing) return null;
  const all = groups.flatMap((g) => g.list);
  const ng = all.filter((v) => v.level === 'NG').length;
  const warn = all.filter((v) => v.level === 'WARN').length;
  const ok = all.filter((v) => v.level === 'OK').length;
  const says = ng ? `${ng} chỗ không khớp` : warn ? `${warn} chỗ cần xác nhận` : missing ? 'Chưa đủ tài liệu' : ok ? `Khớp ${ok} mục` : 'Xem ghi chú';
  return (
    <details open={ng + warn > 0} className="mt-3 rounded-lg border border-slate-300" data-testid="spec-block">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 text-sm font-bold text-slate-950">
        <span>Loại vật tư phù hợp?</span>
        <span className={`rounded px-1.5 py-0.5 text-xs ${ng ? 'bg-red-100 text-red-900' : warn || missing ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'}`}>{says}</span>
      </summary>
      <div className="px-3 pb-3">
        {missing && <p className="text-sm text-amber-900">Máy này chưa có Piping Material Specification 00002-00 nên chưa so được với piping class. Mở app một lần bằng link đội, hoặc vào Tra cứu, mục Class để gõ mã đội.</p>}
        {groups.map((g) => (
          <div key={`${g.kind}${g.pt}`} className="mt-1">
            {groups.length > 1 && (
              <p className="text-xs font-bold text-slate-600">
                {KIND_VI[g.kind]} (PT {g.pt})
              </p>
            )}
            <VerdictList list={g.list} onPage={(n) => onStd(g.doc, n)} />
          </div>
        ))}
      </div>
    </details>
  );
}

export function BoltColourRow({ colour }: { colour: BoltColour }) {
  return (
    <div className="mt-2 flex items-center gap-3 rounded-lg border border-slate-300 p-2.5" data-testid="bolt-colour">
      <Swatch hex={colour.hex} label={`Màu ${colour.vi}`} />
      <div className="min-w-0 text-sm">
        <p className="font-bold">
          Bulong phải màu {colour.vi.toLowerCase()} – {colour.en}, RAL {colour.ral}
        </p>
        <p className="text-slate-700">{colour.grade}. Màu khác: đọc dấu đóng và hỏi nhà thầu, vì hoặc sai mác, hoặc là màu riêng của hãng đã được COMPANY chấp thuận.</p>
      </div>
    </div>
  );
}

export function BandRow({ band }: { band: Band }) {
  return (
    <div className="mt-3 flex items-start gap-3 rounded-lg border border-slate-300 p-2.5" data-testid="band-colour">
      <span className="flex shrink-0">
        {band.colours.map((c) => (
          <Swatch key={c.ral} hex={c.hex} label={`Màu ${c.vi}`} />
        ))}
      </span>
      <div className="min-w-0 text-sm">
        <p className="font-bold">
          Băng sơn {band.service} ({band.code}): {band.colours.length ? band.colours.map((c) => `${c.vi.toLowerCase()} RAL ${c.ral}`).join(' + ') : 'không quy định màu'}
        </p>
        <p className="text-slate-700">
          Rộng {band.width} mm, chữ cao {band.letters} mm. {BAND_RULE}
        </p>
      </div>
    </div>
  );
}
