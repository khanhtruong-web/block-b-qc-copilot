/** Bóc bảng CPPT Line List theo cột: áp suất, nhiệt độ thiết kế, áp suất thử, bảo ôn, NDT, mã sơn… */
import type { PageText } from '@/lib/pdf-session';
import { LineListItem } from '@/types/qc';

const LINE = /^\d+(?:\s*\d+\/\d+|\/\d+)?"-[A-Z]{1,4}-\d+-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)?$/;

export function parseLineList(pt: PageText): LineListItem[] {
  const toks = pt.toks.filter((t) => Math.abs(t.a) < 3);
  const mid = (t: (typeof toks)[number]) => t.x + t.w / 2;
  const head = toks.find((t) => t.s === 'LINE NO.');
  if (!head) return [];
  const header = toks.filter((t) => t.y > head.y - 24 && t.y < head.y + 22);
  const xs = (s: string) => header.filter((t) => t.s === s).map(mid).sort((a, b) => a - b);
  const barg = xs('(BARG)');
  const codes = xs('CODE').concat(xs('Code')).sort((a, b) => a - b);
  const cols: [string, number | undefined][] = [
    ['size', xs('SIZE')[0]],
    ['fluid', codes[0]],
    ['spec', xs('SPEC.')[0]],
    ['pid', xs('P&ID Nos')[0]],
    ['dp', barg[0]],
    ['tmax', xs('(Max.)')[0]],
    ['tmin', xs('(Min.)')[0]],
    ['op', barg[1]],
    ['mop', barg[2]],
    ['medium', xs('MEDIUM')[0]],
    ['tp', barg[3]],
    ['insThk', xs('THK.')[0]],
    ['insType', xs('TYPE')[0]],
    ['insCode', codes[1]],
    ['flush', xs('Medium')[0]],
    ['dur', xs('Duration')[0]],
    ['wall', xs('WALL')[0]],
    ['ndt', xs('NDT')[0]],
    ['pwht', xs('PWHT')[0]],
    ['pickling', xs('Pickling')[0]],
    ['chem', xs('Cleaning')[0]],
    ['paint', codes[2]],
  ];
  const from = xs('FROM')[0] ?? 0;
  const to = xs('TO')[0] ?? 0;
  const span = (to - from) / 2;
  const rows = toks.filter((t) => t.y > head.y + 14 && Math.abs(mid(t) - mid(head)) < 45 && LINE.test(t.s)).sort((a, b) => a.y - b.y);
  const pack = (y: number) => toks.find((t) => Math.abs(t.y - y) < 3 && /^TP-/.test(t.s))?.s ?? '';

  return rows.map((r, i) => {
    const up = i ? (rows[i - 1].y + r.y) / 2 : r.y - 12;
    const down = i < rows.length - 1 ? (r.y + rows[i + 1].y) / 2 : r.y + 12;
    const line = toks.filter((t) => t !== r && Math.abs(t.y - r.y) < 3);
    const v: Record<string, string> = {};
    for (const t of line) {
      const c = mid(t);
      let best: [string, number] | null = null;
      for (const [k, x] of cols) if (x !== undefined && (!best || Math.abs(x - c) < Math.abs(best[1] - c))) best = [k, x];
      if (best && Math.abs(best[1] - c) < (best[0] === 'pid' ? 50 : 14)) v[best[0]] = v[best[0]] ? `${v[best[0]]} ${t.s}` : t.s;
    }
    const cell = (x: number) =>
      toks
        .filter((t) => t.y > up && t.y <= down && Math.abs(mid(t) - x) < span)
        .sort((a, b) => a.y - b.y || a.x - b.x)
        .map((t) => t.s)
        .join(' ');
    const n = (k: string) => (v[k] && /^-?\d+(\.\d+)?$/.test(v[k]) ? Number(v[k]) : null);
    const bare = r.s.replace(/\s+/g, '');
    return {
      itemNo: Number(line.find((t) => t.x < pt.w * 0.03 && /^\d+$/.test(t.s))?.s ?? i + 1),
      pipeSpec: v.spec?.replace(/\s+/g, '') || bare.match(/-\d+-([A-Z][A-Z0-9]*)/)?.[1] || '',
      testPackage: pack(r.y),
      lineNo: bare,
      lineSize: v.size ?? '',
      fluidCode: v.fluid ?? bare.match(/"-([A-Z]+)-/)?.[1] ?? '',
      pidNos: [...new Set(toks.filter((t) => t.y > up && t.y <= down).flatMap((t) => t.s.match(/PQ-[A-Z0-9]+-[A-Z]{3}-PID-[A-Z]{3}-\d{5}-\d{2}/g) ?? []))],
      from: cell(from),
      to: cell(to),
      designPressureBarg: n('dp'),
      designTempMaxC: n('tmax'),
      designTempMinC: n('tmin'),
      operatingPressureBarg: n('op'),
      testMedium: v.medium ?? '',
      testPressureBarg: n('tp'),
      testDuration: v.dur ?? '',
      wallThickness: v.wall ?? '',
      insulation: [v.insThk, v.insType, v.insCode].filter((s) => s && !/^(N\/A|-)$/.test(s)).join(' / '),
      ndt: v.ndt,
      pwht: v.pwht,
      flushingMedium: v.flush,
      stressCritical: false,
      paintingCode: v.paint ?? '',
      sourcePage: pt.page,
    };
  });
}
