'use client';

import { CircleGauge, Compass, Flame, Layers, Palette, Wrench } from 'lucide-react';
import { useMemo, useState } from 'react';
import ClassGuide from '@/components/ClassGuide';
import ColourGuide from '@/components/ColourGuide';
import GreGuide from '@/components/GreGuide';
import SupportGuide from '@/components/SupportGuide';
import TorqueGuide from '@/components/TorqueGuide';
import ValveGuide from '@/components/ValveGuide';
import type { StdLibrary } from '@/lib/db';
import type { OpenPage } from '@/components/iso/SupportDocs';
import type { StdDoc } from '@/lib/lookup';
import { FarSupport, spsRecords } from '@/lib/sps';
import type { A12CoatingRecord, TestPackData } from '@/types/qc';

const TABS = [
  ['BOLT', 'Lực siết', Wrench],
  ['SUP', 'Support', Compass],
  ['VALVE', 'Valve', CircleGauge],
  ['CLASS', 'Class', Layers],
  ['COLOUR', 'Màu', Palette],
  ['GRE', 'GRE', Flame],
] as const;

interface Props {
  pack: TestPackData | null;
  a12Records: A12CoatingRecord[];
  onSaveA12Record: (r: A12CoatingRecord) => void;
  std: StdLibrary;
  onStd: (doc: StdDoc, page: number) => void;
  coded: boolean;
  far?: Map<string, FarSupport>;
  onPage: OpenPage;
}

export default function LookupTab(p: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('BOLT');
  const sps = useMemo(() => spsRecords(p.pack), [p.pack]);
  return (
    <div>
      <div className="sticky top-[calc(59px+env(safe-area-inset-top))] z-20 grid grid-cols-6 border-b border-slate-200 bg-white/95 shadow-xs backdrop-blur lg:top-[63px] lg:mx-4 lg:mt-3 lg:overflow-hidden lg:rounded-2xl lg:border lg:border-slate-200/90 lg:shadow-[0_1px_3px_rgba(15,23,42,0.05)]" role="group" aria-label="Chủ đề tra cứu">
        {TABS.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={`flex h-13 flex-col items-center justify-center gap-0.5 border-b-[3px] text-[11px] font-bold transition lg:h-12 lg:flex-row lg:gap-2 lg:text-[13px] ${
              tab === id ? 'border-[#0F1E3A] bg-slate-50/70 text-[#0F1E3A]' : 'border-transparent text-slate-500 hover:bg-slate-50/50 hover:text-slate-800'
            }`}
          >
            <Icon className="h-4.5 w-4.5" aria-hidden /> {label}
          </button>
        ))}
      </div>
      {tab === 'BOLT' && <TorqueGuide />}
      {tab === 'SUP' && (
        <div className="p-3 lg:p-4">
          <SupportGuide
            std={p.std.sup}
            onStd={p.onStd}
            packNo={p.pack?.cover.testPackNo ?? ''}
            sps={sps}
            far={p.far}
            onSps={(page, packId) => p.onPage(page, undefined, packId)}
          />
        </div>
      )}
      {tab === 'VALVE' && <ValveGuide />}
      {tab === 'CLASS' && <ClassGuide spec={p.std.pms} coded={p.coded} lines={p.pack?.lineList.map((l) => l.lineNo) ?? []} onStd={p.onStd} />}
      {tab === 'COLOUR' && (
        <div className="p-3 lg:p-4">
          <ColourGuide lines={p.pack?.lineList.map((l) => l.lineNo) ?? []} />
        </div>
      )}
      {tab === 'GRE' && <GreGuide pack={p.pack} records={p.a12Records} onSave={p.onSaveA12Record} />}
    </div>
  );
}
