'use client';

import { ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Swatch } from '@/components/ui-verdict';
import { BAND_RULE, Band } from '@/data/colour-codes';
import { PageImage, getImage, stdPack } from '@/lib/db';
import type { PackContext } from '@/lib/iso-checks';
import { supportItems } from '@/lib/iso-checks';
import type { IsoSheet, IsoSpot } from '@/lib/iso-parser';
import type { StdDoc } from '@/lib/lookup';
import { ensureStdPage } from '@/lib/prepare';
import { findSupport } from '@/lib/sps';
import { hostedOk } from '@/lib/std-pages';
import { DIM_LABEL, WeldRule, dimsFor } from '@/lib/support-standard';

export type OpenPage = (page: number, query?: string, packId?: string) => void;

export const WELD_LABEL: Record<WeldRule, { t: string; c: string }> = {
  WELD: { t: 'PHẢI HÀN', c: 'bg-slate-900 text-white' },
  FREE: { t: 'KHÔNG HÀN ĐẾ', c: 'bg-amber-300 text-slate-950' },
  BOLT: { t: 'BẮT BOLT', c: 'bg-sky-100 text-sky-950' },
  PIPE: { t: 'HÀN VÀO PIPE', c: 'bg-sky-100 text-sky-950' },
  NONE: { t: 'LINER PLATE', c: 'bg-slate-200 text-slate-900' },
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
    <button type="button" onClick={onOpen} className="mt-2 block w-full overflow-hidden rounded-lg border-2 border-slate-600 text-left" data-testid="std-thumb">
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`Bản vẽ chuẩn ${label}`} className="aspect-[2/1] w-full bg-white object-cover object-top" />
      )}
      <span className="flex min-h-11 items-center justify-between bg-sky-50 px-3 text-sm font-bold text-[#003366]">
        Bản vẽ chuẩn {label}
        <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />
      </span>
    </button>
  );
}

/** Một dòng hồ sơ: bấm là mở đúng trang */
export function DocLine({ label, value, state, onOpen }: { label: string; value?: string; state?: 'OK' | 'NG'; onOpen?: () => void }) {
  const inner = (
    <>
      <span className="min-w-0 flex-1 text-sm leading-snug">
        <span className="font-bold text-black">{label}</span>
        {value && <span className={`block break-words ${state === 'NG' ? 'font-bold text-red-900' : 'font-semibold text-slate-900'}`}>{value}</span>}
      </span>
      {onOpen && <ChevronRight className="h-5 w-5 shrink-0 text-[#003366]" aria-hidden />}
    </>
  );
  return (
    <li>
      {onOpen ? (
        <button type="button" onClick={onOpen} className="flex min-h-12 w-full items-center gap-2 py-1.5 text-left">
          {inner}
        </button>
      ) : (
        <div className="flex min-h-11 items-center gap-2 py-1.5">{inner}</div>
      )}
    </li>
  );
}

/** Bản vẽ của support: trang chuẩn 00003-00, khung thép, tờ SPS hoặc dòng support schedule trong gói */
export function SupportDocs({ spot, sheet, ctx, page, onStd, onPage }: { spot: IsoSpot; sheet: IsoSheet; ctx: PackContext; page?: number; onStd: (doc: StdDoc, page: number) => void; onPage: OpenPage }) {
  const items = supportItems(spot, sheet).flatMap(({ item }) => (item ? [item] : []));
  const rec = findSupport(ctx.supports, spot.tag);
  const far = rec || !spot.tag ? undefined : ctx.far?.get(spot.tag);
  const doc = rec ?? far?.rec;
  const lost = !doc && /-SPS-/.test(spot.tag ?? '');
  const frame = doc?.supportCode.match(/SP-\d+/)?.[0];
  const framePage = frame ? ctx.std.sup?.index[frame]?.pages[0] : undefined;
  const sheetPage = doc?.sourcePage ?? page;
  const f = doc?.frame;
  return (
    <div data-testid="support-docs">
      {items.map((item) => {
        const entry = ctx.std.sup?.index[item.std];
        const dims = dimsFor(ctx.std.sup, item);
        const size = dims ? (['BOLT', 'HOLES', 'VER.', 'LAT.', 'AXIAL'] as const).filter((k) => dims.get(k)).map((k) => `${DIM_LABEL[k]} ${dims.get(k)}`) : [];
        return (
          <div key={item.raw}>
            {entry && <Thumb page={entry.pages[0]} label={item.std} hosted={hostedOk(ctx.std, 'SUP')} onOpen={() => onStd('SUP', entry.pages[0])} />}
            {size.length > 0 && <p className="mt-1 text-sm font-semibold text-slate-950">{size.join(', ')}</p>}
          </div>
        );
      })}
      <ul className="mt-1 divide-y divide-slate-300">
        {framePage && doc && (
          <DocLine
            label={`Bản vẽ frame ${doc.supportCode}`}
            value={f ? [(['L', 'L1', 'H', 'H1', 'H2'] as const).filter((k) => f[k]).map((k) => `${k} ${f[k]}`).join(', '), f.plate && `base plate ${f.plate}`, f.stiffener && `stiffener ${f.stiffener}`].filter(Boolean).join('; ') : undefined}
            onOpen={() => onStd('SUP', framePage)}
          />
        )}
        {sheetPage && (
          <DocLine
            label={doc?.sps ? `Bản vẽ ${doc.tag} Rev ${doc.sps.rev || '?'}` : 'Dòng trong Support schedule'}
            value={far ? `Gói này không kèm, lấy từ gói ${far.packNo}` : doc?.remarks || undefined}
            onOpen={() => onPage(sheetPage, doc?.sps ? undefined : spot.tag, far?.packId)}
          />
        )}
        {lost && <DocLine label={`Gói không kèm bản vẽ ${spot.tag}`} value="Yêu cầu nhà thầu bổ sung tờ SPS này trước khi nghiệm thu" state="NG" />}
      </ul>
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
        <p className="font-bold text-black">
          Băng sơn {band.service} ({band.code}): {band.colours.length ? band.colours.map((c) => `${c.vi.toLowerCase()} RAL ${c.ral}`).join(' + ') : 'không quy định màu'}
        </p>
        <p className="font-semibold text-slate-900">
          Rộng {band.width} mm, chữ cao {band.letters} mm. {BAND_RULE}
        </p>
      </div>
    </div>
  );
}
