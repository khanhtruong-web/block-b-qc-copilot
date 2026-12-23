'use client';

import { Download, Share2, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import TeamCode from '@/components/TeamCode';
import { Bar } from '@/components/ui';
import { StdLibrary, listImagePages, stdPack } from '@/lib/db';
import type { StdDoc } from '@/lib/lookup';
import { HOSTED_MB, downloadAll, hostedOk } from '@/lib/std-pages';

interface Props {
  std: StdLibrary;
  pdfIds: string[];
  /** máy đã có mã đội */
  coded: boolean;
  onStd: (doc: StdDoc, page: number) => void;
  onDelete: (id: StdDoc) => void;
  onShareLink: () => void;
}

const DOCS: { id: StdDoc; title: string; no: string }[] = [
  { id: 'SUP', title: 'Pipe Support Standard', no: '00003-00' },
  { id: 'PMS', title: 'Piping Material Specification', no: '00002-00' },
];

/** Tài liệu chuẩn có sẵn trong app: mở, tải hết để dùng khi mất mạng, gửi link cho đội */
export default function StdDocs({ std, pdfIds, coded, onStd, onDelete, onShareLink }: Props) {
  const [saved, setSaved] = useState<Record<StdDoc, number>>({ SUP: 0, PMS: 0 });
  const [job, setJob] = useState<{ id: StdDoc; done: number } | null>(null);
  const [error, setError] = useState('');
  const stop = useRef<AbortController | null>(null);
  const [fresh, setFresh] = useState(0);

  useEffect(() => {
    let dead = false;
    Promise.all([listImagePages(stdPack('SUP')), listImagePages(stdPack('PMS'))])
      .then(([a, b]) => !dead && setSaved({ SUP: a.length, PMS: b.length }))
      .catch(() => undefined);
    return () => {
      dead = true;
    };
  }, [fresh, std]);
  useEffect(() => () => stop.current?.abort(), []);

  const total = (id: StdDoc) => (id === 'SUP' ? std.sup : std.pms)?.pages ?? 0;
  const todo = DOCS.filter((d) => hostedOk(std, d.id) && saved[d.id] < total(d.id));

  const fetchAll = async () => {
    const ac = new AbortController();
    stop.current = ac;
    setError('');
    try {
      for (const d of todo) await downloadAll(d.id, total(d.id), ac.signal, (done) => setJob({ id: d.id, done }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Tải bị gián đoạn');
    } finally {
      setJob(null);
      setFresh((n) => n + 1);
    }
  };

  return (
    <section className="mt-2 border-y border-slate-300 bg-white" data-testid="std-docs">
      <div className="px-3 pt-3">
        <h2 className="text-base font-bold">Tài liệu chuẩn</h2>
        <p className="text-sm text-slate-700">{coded ? 'Có sẵn trong app, không phải nạp: support 00003-00, piping class 00002-00, van 00001-00, lực siết 50010-00.' : 'Có sẵn trong app: loại support 00003-00, van 00001-00, lực siết 50010-00. Bản vẽ gốc và piping class 00002-00 mở bằng mã đội.'}</p>
      </div>
      <ul className="mt-1 divide-y divide-slate-200">
        {DOCS.map((d) => {
          const lib = d.id === 'SUP' ? std.sup : std.pms;
          const count = d.id === 'SUP' ? `${Object.keys(std.sup?.index ?? {}).length} loại support` : `${Object.keys(std.pms?.classes ?? {}).length} piping class`;
          const kept = saved[d.id] > 0 || pdfIds.includes(stdPack(d.id));
          return (
            <li key={d.id} className="flex items-center">
              <button type="button" disabled={!lib} onClick={() => onStd(d.id, d.id === 'SUP' ? 38 : 43)} className="min-h-15 min-w-0 flex-1 px-3 py-2 text-left text-sm">
                <span className="block text-base font-bold text-sky-900">
                  {d.title} {d.no}
                </span>
                <span className="block text-slate-700">
                  {lib ? `Rev ${lib.rev}, ${count}. ` : coded || d.id === 'SUP' ? 'Đang tải, cần mạng ở lần đầu. ' : 'Cần mã đội. '}
                  {lib && (pdfIds.includes(stdPack(d.id)) ? 'Có file PDF trên máy' : saved[d.id] ? `Đã lưu ${Math.min(saved[d.id], lib.pages)}/${lib.pages} trang trên máy` : '')}
                </span>
              </button>
              {kept && (
                <button type="button" onClick={() => onDelete(d.id)} aria-label={`Xoá bản vẽ đã lưu của ${d.title}`} className="flex h-15 w-14 shrink-0 items-center justify-center text-slate-600">
                  <Trash2 className="h-5 w-5" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="border-t border-slate-200 px-3 py-3">
        {coded ? (
          <>
            {job ? (
              <div role="status">
                <Bar done={job.done} ng={0} total={total(job.id)} label={`${job.done}/${total(job.id)}`} />
                <div className="mt-1 flex items-center justify-between gap-2 text-sm">
                  <span className="tabular-nums">
                    Đang tải {job.id === 'SUP' ? '00003-00' : '00002-00'}: {job.done}/{total(job.id)} trang
                  </span>
                  <button type="button" onClick={() => stop.current?.abort()} className="h-11 px-3 font-bold text-sky-900">
                    Dừng
                  </button>
                </div>
              </div>
            ) : todo.length > 0 ? (
              <button type="button" onClick={fetchAll} className="flex min-h-13 w-full items-center justify-center gap-2 rounded-xl border border-slate-400 px-2 text-base font-bold">
                <Download className="h-5 w-5" aria-hidden /> Tải hết để dùng khi mất mạng ({todo.reduce((n, d) => n + HOSTED_MB[d.id], 0)} MB)
              </button>
            ) : (
              <p className="text-sm font-bold">Mọi bản vẽ chuẩn đã nằm trên máy, mất mạng vẫn mở được.</p>
            )}
            {error && (
              <p className="mt-2 text-sm font-bold text-red-800" role="alert">
                {error}
              </p>
            )}
            <button type="button" onClick={onShareLink} className="mt-2 flex min-h-13 w-full items-center justify-center gap-2 rounded-xl border border-slate-400 px-2 text-base font-bold">
              <Share2 className="h-5 w-5" aria-hidden /> Gửi link đội
            </button>
            <p className="mt-1 text-sm text-slate-700">Ai mở app bằng link này là xem được bản vẽ gốc, không cần tài khoản. Chỉ gửi trong đội dự án.</p>
          </>
        ) : (
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center text-base font-bold text-sky-900">Gõ mã đội</summary>
            <p className="mb-2 text-sm text-slate-700">Bản vẽ gốc 00003-00 và cả tài liệu 00002-00 đóng dấu CONFIDENTIAL của PQPOC nên cần mã đội, gõ một lần cho mỗi máy. Mở app bằng link đội thì không phải gõ.</p>
            <TeamCode onDone={() => undefined} />
          </details>
        )}
      </div>
    </section>
  );
}
