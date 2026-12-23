'use client';

import { ChevronLeft, ChevronRight, Maximize2, MessageSquareText, Minus, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import TeamCode from '@/components/TeamCode';
import DrawingCanvas, { DrawingHandle } from '@/components/iso/DrawingCanvas';
import { ToolButton } from '@/components/ui';
import { PageImage, StdLibrary } from '@/lib/db';
import type { StdDoc } from '@/lib/lookup';
import { ensureStdPage } from '@/lib/prepare';
import { BadCode, hostedOk } from '@/lib/std-pages';

interface Props {
  std: StdLibrary;
  doc: StdDoc;
  page: number;
  onPage: (n: number) => void;
  onClose: () => void;
}

interface Chapter {
  label: string;
  pages: number[];
}

type Loaded = { key: string; image?: PageImage; error?: string; ask?: boolean };

/** Xem trang của Pipe Support Standard hoặc Piping Material Specification */
export default function StdViewer({ std, doc, page, onPage, onClose }: Props) {
  const draw = useRef<DrawingHandle>(null);
  const [state, setState] = useState<Loaded | null>(null);
  const [tries, setTries] = useState(0);
  const [talk, setTalk] = useState(false);
  const lib = doc === 'SUP' ? std.sup : std.pms;
  const total = lib?.pages ?? 1;
  const groups = useMemo<{ label: string; list: Chapter[] }[]>(() => {
    const own: Chapter[] =
      doc === 'SUP'
        ? Object.entries(std.sup?.index ?? {}).map(([c, e]) => ({ label: `${c} ${e.title}`, pages: e.pages }))
        : Object.values(std.pms?.classes ?? {}).map((c) => ({ label: `Class ${c.code} ${c.material}`, pages: c.pages }));
    const general = (lib?.sections ?? []).map((s) => ({ label: s.title, pages: s.pages }));
    return [
      { label: doc === 'SUP' ? 'Loại support' : 'Piping class', list: own },
      { label: 'Phần chung', list: general },
    ].filter((g) => g.list.length);
  }, [doc, std, lib]);
  const at = groups.flatMap((g) => g.list).find((c) => c.pages.includes(page));
  const sheet = at ? at.pages.indexOf(page) + 1 : 0;
  const comments = lib?.comments?.[page] ?? [];
  const key = `${doc}${page}`;
  const hosted = hostedOk(std, doc);

  useEffect(() => {
    let dead = false;
    ensureStdPage(doc, page, hosted)
      .then((image) => !dead && setState(image ? { key, image } : { key, ask: hosted, error: hosted ? '' : 'Rev này do người dùng nạp nhưng máy không còn file PDF. Vào mục Gói, nạp lại file PDF của tài liệu chuẩn.' }))
      .catch((e: unknown) => !dead && setState({ key, ask: e instanceof BadCode, error: e instanceof Error ? e.message : 'Không mở được trang' }));
    return () => {
      dead = true;
    };
  }, [doc, page, key, hosted, tries]);

  const now = state?.key === key ? state : null;
  const retry = () => {
    setState(null);
    setTries((n) => n + 1);
  };
  return (
    <div className="fixed inset-0 z-[65] flex flex-col overflow-hidden bg-slate-900" data-testid="std-viewer">
      <header className="flex items-center gap-1 px-1 pt-[calc(6px+env(safe-area-inset-top))] pb-1.5 text-white">
        <button type="button" onClick={onClose} aria-label="Đóng tài liệu chuẩn" className="flex h-12 w-12 shrink-0 items-center justify-center">
          <X className="h-6 w-6" />
        </button>
        <select value={at?.label ?? ''} onChange={(e) => onPage(groups.flatMap((g) => g.list).find((c) => c.label === e.target.value)?.pages[0] ?? page)} aria-label="Chọn bản vẽ chuẩn" className="h-12 min-w-0 flex-1 rounded-lg border border-slate-500 bg-slate-800 px-2 text-sm font-bold">
          {!at && <option value="">Trang {page}</option>}
          {groups.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.list.map((c) => (
                <option key={c.label} value={c.label}>
                  {c.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Trang trước" className="flex h-12 w-11 shrink-0 items-center justify-center disabled:opacity-30">
          <ChevronLeft className="h-6 w-6" />
        </button>
        <span className="shrink-0 text-center text-xs leading-tight tabular-nums" data-testid="std-page">
          {at && at.pages.length > 1 ? (
            <>
              Tờ {sheet}/{at.pages.length}
              <br />
            </>
          ) : null}
          tr. {page}
        </span>
        <button type="button" disabled={page >= total} onClick={() => onPage(page + 1)} aria-label="Trang sau" className="flex h-12 w-11 shrink-0 items-center justify-center disabled:opacity-30">
          <ChevronRight className="h-6 w-6" />
        </button>
      </header>
      <div className="relative min-h-0 flex-1 bg-slate-300">
        {now?.image ? (
          <DrawingCanvas ref={draw} image={now.image} markers={[]} onTap={() => undefined} label={at?.label ?? `Trang ${page}`} />
        ) : (
          <div className="absolute inset-x-4 top-[12%] mx-auto max-w-md rounded-lg bg-white p-4 text-center text-base" role="status">
            {!now && <p className="font-bold">Đang tải bản vẽ</p>}
            {now?.error && <p className="font-bold">{now.error}</p>}
            {now?.ask && (
              <>
                {!now.error && (
                  <p className="mb-3 text-left">
                    <b>Bản vẽ gốc cần mã đội.</b> Tài liệu đóng dấu CONFIDENTIAL của PQPOC nên link chung không mở sẵn. Mở app một lần bằng link đội, hoặc gõ mã dưới đây; máy này nhớ luôn.
                  </p>
                )}
                <TeamCode onDone={retry} />
              </>
            )}
            {now?.error && !now.ask && hosted && (
              <button type="button" onClick={retry} className="mt-3 h-12 rounded-lg bg-sky-900 px-6 font-bold text-white">
                Thử lại
              </button>
            )}
          </div>
        )}
        {comments.length > 0 && (
          <div className="absolute inset-x-2 top-2 rounded-lg bg-amber-100 text-sm text-amber-950 shadow">
            <button type="button" onClick={() => setTalk((v) => !v)} aria-expanded={talk} className="flex min-h-11 w-full items-center gap-2 px-3 text-left font-bold">
              <MessageSquareText className="h-5 w-5 shrink-0" aria-hidden /> COMPANY có {comments.length} ý kiến ở trang này (Code 2)
            </button>
            {talk && (
              <ul className="max-h-[40dvh] list-disc space-y-1 overflow-y-auto px-3 pb-3 pl-8">
                {comments.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {now?.image && (
          <div className="absolute right-2 bottom-[calc(12px+env(safe-area-inset-bottom))] flex flex-col gap-2">
            <ToolButton label="Phóng to" onClick={() => draw.current?.zoomBy(1.7)}>
              <Plus className="h-6 w-6" />
            </ToolButton>
            <ToolButton label="Thu nhỏ" onClick={() => draw.current?.zoomBy(1 / 1.7)}>
              <Minus className="h-6 w-6" />
            </ToolButton>
            <ToolButton label="Xem cả trang" onClick={() => draw.current?.fit()}>
              <Maximize2 className="h-6 w-6" />
            </ToolButton>
          </div>
        )}
      </div>
    </div>
  );
}
