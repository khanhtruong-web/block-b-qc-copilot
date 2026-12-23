/**
 * So từng tờ ISO với P&ID kèm trong gói: số line, van, thiết bị, vent/drain, côn, line nối vào.
 * Mỗi dòng giữ chỗ trên cả hai bản vẽ để bấm là thấy, và câu punch viết sẵn khi hai bên khác nhau.
 */
import { inch, isoKey, shortLine } from '@/lib/iso-checks';
import { BomRow, Box, IsoSheet, IsoSpot, lockStateOf } from '@/lib/iso-parser';
import { PidItem, PidMap, lineKeyOf } from '@/lib/pid-map';
import { VALVE_CODE_RE, classOfLine } from '@/lib/piping-class';
import type { PidSummary } from '@/types/qc';

export type PairGroup = 'Số line' | 'Van' | 'Thiết bị' | 'Vent, drain, đầu bịt' | 'Côn' | 'Nối với';
/** OK khớp; DIFF có ở cả hai nhưng khác; ISO chỉ có trên ISO; PID chỉ có trên P&ID; NOTE không đủ cơ sở để kết luận */
export type PairState = 'OK' | 'DIFF' | 'ISO' | 'PID' | 'NOTE';

export interface PidPair {
  id: string;
  group: PairGroup;
  name: string;
  /** tag ghi vào punch khi tên mục là câu mô tả */
  tag?: string;
  state: PairState;
  iso: string;
  /** nội dung mỗi bên, để trống là không có */
  isoText: string;
  pidText: string;
  spot?: string;
  isoBox?: Box;
  page?: number;
  pidBox?: Box;
  why?: string;
  punch?: { title: string; description: string };
}

export interface PidCompare {
  /** theo số bản vẽ ISO */
  bySheet: Map<string, PidPair[]>;
  /** có trên P&ID, trong phạm vi gói, mà không ISO nào của gói vẽ */
  extra: PidPair[];
  /** đủ nét vẽ để biết vent, drain nằm trên line nào */
  traced: boolean;
}

/** Mục trên form ITR mà chỗ sai khác này thuộc về */
export function pairClause(p: Pick<PidPair, 'group' | 'why'>, phase: 'P02' | 'P05'): string {
  if (p.group === 'Vent, drain, đầu bịt') return phase === 'P02' ? '1.05' : '2.02';
  if (phase === 'P02') return '1.01';
  return p.group === 'Van' && /trạng thái/.test(p.why ?? '') ? '2.08' : '2.10';
}

export const isBad = (p: PidPair) => p.state === 'DIFF' || p.state === 'ISO' || p.state === 'PID';

/** Mục báo P&ID mới đọc được chữ, chưa có nét vẽ nên chưa so vent, drain, côn, chỗ nối */
const TEXT_ONLY = 'T|text';

/** Kết quả so một tờ ISO với P&ID, tóm trong một câu */
export function summaryOf(pairs: PidPair[]) {
  const bad = pairs.filter(isBad);
  const see = pairs.filter((p) => p.state === 'NOTE');
  const ok = pairs.filter((p) => p.state === 'OK');
  const lost = see.find((p) => p.group === 'Số line');
  const partial = see.some((p) => p.id.endsWith(`|${TEXT_ONLY}`));
  if (bad.length) return { bad, see, ok, title: `${bad.length} chỗ ISO và P&ID khác nhau`, detail: bad.map((p) => p.name).join('; ') };
  if (lost) return { bad, see, ok, title: 'Chưa so được với P&ID', detail: lost.why ?? '' };
  if (partial) return { bad, see, ok, title: 'ISO và P&ID chưa so đủ', detail: `${ok.length} mục khớp, chưa so vent, drain, côn` };
  return { bad, see, ok, title: 'ISO khớp P&ID', detail: see.length ? `${ok.length} mục khớp, ${see.length} mục cần xem` : `${ok.length} mục: line, van, thiết bị, vent, drain, côn` };
}

const bare = (tag: string) => tag.replace(/^\/?CPPT-/, '').replace(/\/N\d+$/, '').replace(/\.$/, '');
const size1 = (s?: string) => inch(s ?? '');
const show = (s?: string) => (s ? `${s.replace(/"$/, '')}"` : '');
const num = (n: number) => (n === 0.75 ? '3/4' : n === 0.5 ? '1/2' : n === 1.5 ? '1 1/2' : String(n));
const pidShort = (no: string) => no.replace(/^.*-MPC-/, '');
/** Cỡ ghi ở đầu số line; bỏ khoảng trắng rồi thì 1 1/2 thành 11/2 */
const lineSize = (no: string) => size1(no.split('"')[0].replace(/^(\d+)(1\/2|1\/4|3\/4)$/, '$1 $2'));

interface Env {
  maps: { map: PidMap; pid: PidSummary }[];
  /** tag → nơi có trên P&ID */
  tags: Map<string, { map: PidMap; pid: PidSummary; it: PidItem }[]>;
  /** FW-80082 → các tờ P&ID có nhãn này */
  lines: Map<string, { map: PidMap; pid: PidSummary; box: Box; no: string }[]>;
  links: Map<string, Set<string>>;
  notes: { text: string; pid: PidSummary }[];
}

/** thiết bị nằm trên line này, kể cả khi đứng đúng chỗ đổi số line */
const onLine = (it: PidItem, key: string) => (it.line && lineKeyOf(it.line) === key) || (it.to && lineKeyOf(it.to) === key);

function index(maps: PidMap[], pids: PidSummary[]): Env {
  const env: Env = { maps: [], tags: new Map(), lines: new Map(), links: new Map(), notes: [] };
  const put = <T>(m: Map<string, T[]>, k: string, v: T) => {
    const list = m.get(k);
    if (list) list.push(v);
    else m.set(k, [v]);
  };
  for (const map of maps) {
    const pid = pids.find((p) => p.sourcePage === map.page);
    if (!pid) continue;
    env.maps.push({ map, pid });
    for (const it of map.items) if (it.tag && it.kind !== 'REDUCER') put(env.tags, it.tag, { map, pid, it });
    for (const l of map.labels) if (!l.gone) put(env.lines, lineKeyOf(l.no), { map, pid, box: l.box, no: l.no });
    for (const n of map.notes) env.notes.push({ text: n.text, pid });
    for (const [a, b] of map.links) {
      const [x, y] = [lineKeyOf(a), lineKeyOf(b)];
      if (x === y) continue;
      env.links.set(x, (env.links.get(x) ?? new Set()).add(y));
      env.links.set(y, (env.links.get(y) ?? new Set()).add(x));
    }
  }
  return env;
}

/** Tag trên P&ID có khi tách chữ cuối ra vòng tròn sửa đổi: RO-8026 với RO-8026A */
function findTag(env: Env, tag: string) {
  return env.tags.get(tag) ?? env.tags.get(tag.replace(/[A-Z]$/, '')) ?? env.tags.get(`${tag}A`);
}

const place = (s: IsoSpot): Box => (s.at ? [Math.min(s.box[0], s.at[0]), Math.min(s.box[1], s.at[1]), Math.max(s.box[2], s.at[0]), Math.max(s.box[3], s.at[1])] : s.box);
const spotAt = (s: IsoSpot): [number, number] => s.at ?? [(s.box[0] + s.box[2]) / 2, (s.box[1] + s.box[3]) / 2];
const gapOf = (a: IsoSpot, b: IsoSpot) => Math.hypot(spotAt(a)[0] - spotAt(b)[0], spotAt(a)[1] - spotAt(b)[1]);

export interface OpenEnd {
  spot: IsoSpot;
  /** cỡ đầu bịt */
  size: string;
  /** BRANCH: nhánh nhỏ rẽ từ ống chính; END: đầu ống chính */
  where: 'BRANCH' | 'END';
  /** nhánh hướng lên là vent, hướng xuống là drain */
  role?: 'V' | 'D';
  /** cỡ tê sinh ra nhánh: 16x1 */
  tee?: string;
  /** có van nhưng ISO không ghi tag */
  valve?: boolean;
  /** đầu ống bịt bằng gì */
  by: 'BLIND' | 'PLUG' | 'CAP';
  /** mối bích của đầu bịt */
  flange?: IsoSpot;
  coord?: string;
}

/** Tê sinh ra nhánh nhỏ dẫn tới một điểm; nhánh đi lên là vent, đi xuống là drain */
function branchOf(sheet: IsoSheet, spot: IsoSpot, size: number): { tee: string; role?: 'V' | 'D' } | undefined {
  if (!spot.at || !size) return undefined;
  const row = (n: number) => sheet.bom.find((r) => r.pt === n);
  const hit = sheet.spots
    .filter((s) => s.kind === 'ITEM' && s.refs.some((n) => /TEE|OLET|SADDLE|COUPLING/.test(row(n)?.desc.toUpperCase() ?? '')))
    .map((t) => {
      const pair = t.lines.map((l) => l.replace(/\s/g, '').match(/^([\d/]+)"x([\d/]+)"/)).find(Boolean) ?? t.refs.map((n) => row(n)?.ns.replace(/\s/g, '').match(/^([\d/]+)x([\d/]+)/)).find(Boolean);
      return { t, big: size1(pair?.[1]), small: size1(pair?.[2]), d: gapOf(t, spot) };
    })
    // Nhánh 1" hay thu còn 3/4" ngay trước van
    .filter((o) => o.small >= size && o.small <= Math.max(2, size) && o.big > o.small && o.d < 200)
    .sort((a, b) => a.d - b.d)[0];
  if (!hit) return undefined;
  const dx = spotAt(spot)[0] - spotAt(hit.t)[0];
  const dy = spotAt(spot)[1] - spotAt(hit.t)[1];
  return { tee: `${num(hit.big)}"x${num(hit.small)}"`, role: Math.abs(dx) < Math.abs(dy) * 0.45 ? (dy < 0 ? 'V' : 'D') : undefined };
}

/** Đầu bịt bích mù, nút, cap, và van nhỏ không ghi tag ở đầu nhánh: thứ không so được bằng tag */
export function openEnds(sheet: IsoSheet): OpenEnd[] {
  const row = (n: number): BomRow | undefined => sheet.bom.find((r) => r.pt === n);
  const closed = (r?: BomRow) => (r && (r.cat === 'FLANGES' || r.cat === 'FITTINGS') ? r.desc.toUpperCase().match(/BLIND FLANGE|\bPLUG\b|\bCAP\b/)?.[0] : undefined);
  const valves = sheet.spots.filter((s) => s.kind === 'VALVE');
  const out: OpenEnd[] = [];
  for (const spot of sheet.spots) {
    if (!spot.at) continue;
    const bare = spot.kind === 'VALVE' && !spot.tag;
    const r = bare ? spot.refs.map(row).find((x) => x?.cat === 'VALVES') : spot.kind === 'ITEM' ? spot.refs.map(row).find(closed) : undefined;
    if (!r) continue;
    // Bích mù bịt sau van vent, drain là của van đó
    if (!bare && valves.some((v) => gapOf(v, spot) < 25)) continue;
    const branch = branchOf(sheet, spot, size1(r.ns));
    if (bare && (!branch || size1(r.ns) > 2)) continue;
    const flange = sheet.spots.filter((s) => s.kind === 'FLANGE' && s.tag && gapOf(s, spot) < 16).sort((a, b) => gapOf(a, spot) - gapOf(b, spot))[0];
    const by = closed(r);
    out.push({ spot, size: r.ns, where: branch ? 'BRANCH' : 'END', role: branch?.role, tee: branch?.tee, valve: bare, by: by === 'PLUG' || by === 'CAP' ? by : 'BLIND', flange, coord: spot.lines.find((l) => /^E \d/.test(l)) });
  }
  return out;
}

const ROLE_VI = { V: 'vent', D: 'drain' } as const;
const CLOSED_VI = { BLIND: 'bịt bích mù', PLUG: 'bịt nút ren', CAP: 'bịt nắp cap' } as const;
const CLOSED_EN = { BLIND: 'blind flanged end', PLUG: 'plugged end', CAP: 'capped end' } as const;

function valveRow(s: IsoSpot, sheet: IsoSheet, pidSize?: string): BomRow | undefined {
  const rows = s.refs.map((n) => sheet.bom.find((r) => r.pt === n)).filter((r): r is BomRow => Boolean(r && (r.cat === 'VALVES' || r.cat === 'INSTRUMENTS' || r.cat === 'FITTINGS')));
  return rows.find((r) => pidSize && size1(r.ns) === size1(pidSize)) ?? rows[0];
}

export function comparePids(sheets: IsoSheet[], maps: PidMap[], pids: PidSummary[]): PidCompare {
  const env = index(maps, pids);
  const traced = env.maps.some((m) => m.map.traced);
  const bySheet = new Map<string, PidPair[]>();
  const usedTags = new Set<string>();
  const isoLines = new Set(sheets.map((s) => lineKeyOf(shortLine(s.lineNo))));
  /** đầu bịt trên P&ID đã ghép với ISO */
  const usedCaps = new Set<PidItem>();
  const isoTags = new Set(sheets.flatMap((s) => s.spots.filter((x) => x.tag).map((x) => bare(x.tag!))));
  /** đầu bịt, đầu hở và van vent, drain mà ISO không nhắc tới tag */
  const capsOf = (key: string) => env.maps.flatMap(({ map, pid }) => map.items.filter((i) => (i.kind === 'CAP' || i.kind === 'OPEN' || (i.kind === 'VALVE' && i.role && !isoTags.has(i.tag))) && onLine(i, key)).map((it) => ({ map, pid, it })));
  // Đầu ống chính khớp trước, nhánh nhỏ khớp sau, tính chung cho mọi tờ ISO cùng số line
  const ends = sheets.flatMap((sh) => openEnds(sh).map((e) => ({ sh, e }))).sort((a, b) => (a.e.where === b.e.where ? 0 : a.e.where === 'END' ? -1 : 1));
  const capOf = new Map<OpenEnd, { map: PidMap; pid: PidSummary; it: PidItem }>();
  /** nút ren, cap: P&ID có đầu ống cụt trên line này mà không nhận ra ký hiệu thì để người kiểm xem, không kết luận là thiếu */
  const blankOf = new Map<OpenEnd, { page: number; at: [number, number] }>();
  const blanks = env.maps.flatMap(({ map }) => (map.ends ?? []).map((x) => ({ page: map.page, at: x.at, stub: x.stub, key: lineKeyOf(x.line) })));
  for (const { sh, e } of ends) {
    const fits = (it: PidItem) => (it.kind === 'CAP' ? true : e.where === 'BRANCH' && (!e.role || it.role === e.role));
    const cap = capsOf(lineKeyOf(shortLine(sh.lineNo)))
      .filter((c) => !usedCaps.has(c.it) && fits(c.it))
      // Có chữ V, D thì chắc hơn đầu bịt trơn
      .sort((a, b) => Number(b.it.kind !== 'CAP') - Number(a.it.kind !== 'CAP'))[0];
    if (!cap) {
      const i = e.by === 'BLIND' || e.valve ? -1 : blanks.findIndex((b) => b.key === lineKeyOf(shortLine(sh.lineNo)) && (e.where === 'END' || b.stub));
      if (i >= 0) blankOf.set(e, blanks.splice(i, 1)[0]);
      continue;
    }
    usedCaps.add(cap.it);
    if (cap.it.tag) usedTags.add(cap.it.tag);
    capOf.set(e, cap);
  }

  for (const sh of sheets) {
    const out: PidPair[] = [];
    const key = isoKey(sh.isoDrawing);
    const line = shortLine(sh.lineNo);
    const lk = lineKeyOf(line);
    const home = env.lines.get(lk) ?? [];
    /** tờ P&ID chính của line này: ưu tiên tờ ghi ở khung tên ISO */
    const main = home.find((h) => h.pid.pidNo === sh.pidNo) ?? home[0];
    const pidNo = main?.pid.pidNo ?? sh.pidNo;
    const pidRev = main?.pid.rev ? ` Rev ${main.pid.rev}` : '';
    const isoRef = `ISO ${sh.isoDrawing} Rev ${sh.rev || '?'}`;
    /** có đúng tờ P&ID ghi ở khung tên ISO, có line này trên đó thì mới kết luận được là thiếu; tờ nào không đọc chắc số thì coi như có thể là nó */
    const given = !sh.pidNo || env.maps.some((m) => m.pid.pidNo === sh.pidNo || !m.pid.titled);
    const sure = Boolean(main) && given;
    const unsure = given ? 'Không thấy line này trên P&ID kèm gói nên chưa so được' : `ISO ghi P&ID ${pidShort(sh.pidNo)} mà gói không kèm tờ này`;
    const add = (p: Omit<PidPair, 'iso' | 'id'> & { id: string }) => out.push({ iso: sh.isoDrawing, ...p, id: `${key}|${p.id}` });

    /* Số line */
    if (!env.maps.length) {
      bySheet.set(sh.isoDrawing, out);
      continue;
    }
    if (main) {
      const p = main.no;
      const cls = classOfLine(p);
      const mine = classOfLine(line);
      const sameSize = lineSize(p) === lineSize(line);
      const diff = cls !== mine || !sameSize;
      const all = [...new Set(home.map((h) => pidShort(h.pid.pidNo)))];
      add({
        id: 'line',
        group: 'Số line',
        name: line,
        state: diff ? 'DIFF' : 'OK',
        isoText: line,
        pidText: `${p} ở ${all.join(', ')}`,
        page: main.map.page,
        pidBox: main.box,
        why: diff ? (cls !== mine ? `P&ID ghi class ${cls}, ISO ghi ${mine}` : 'Cỡ ống trong số line khác nhau') : undefined,
        punch: diff ? { title: `Line number mismatch: ${line} on ISO, ${p} on ${pidNo}`, description: `${isoRef} ghi ${line}. P&ID ${pidNo}${pidRev} ghi ${p}. Thống nhất số line rồi sửa bản vẽ sai.` } : undefined,
      });
    } else
      add({
        id: 'line',
        group: 'Số line',
        name: line || sh.lineNo,
        state: 'NOTE',
        isoText: line || sh.lineNo,
        pidText: '',
        why: `Không thấy số line này trên P&ID kèm gói${sh.pidNo ? `. ISO ghi P&ID ${pidShort(sh.pidNo)}` : ''}`,
      });

    /* Van và thiết bị có tag */
    const seen = new Set<string>();
    for (const s of sh.spots) {
      if ((s.kind !== 'VALVE' && s.kind !== 'ITEM') || !s.tag) continue;
      const tag = bare(s.tag);
      if (!/\d{3}/.test(tag) || seen.has(tag)) continue;
      seen.add(tag);
      const conn = s.lines.some((l) => /^CONN\. TO/.test(l));
      const hits = findTag(env, tag);
      const hit = hits?.find((h) => onLine(h.it, lk)) ?? hits?.[0];
      const row = valveRow(s, sh, hit?.it.size);
      const code = row?.desc.toUpperCase().match(VALVE_CODE_RE)?.[0];
      const state = lockStateOf(s);
      const isoText = [row?.ns && show(row.ns), code ?? (conn ? 'thiết bị' : ''), state].filter(Boolean).join(' ') || 'có';
      const group: PairGroup = /^(V[A-Z]{1,2}|SDV|ESDV|BDV|XV|FCV|PCV|LCV|MOV)-/.test(tag) ? 'Van' : 'Thiết bị';
      const base = { id: `T|${tag}`, group, name: tag, isoText, spot: s.id, isoBox: place(s) };
      if (!hit) {
        const role = group === 'Van' && row && size1(row.ns) <= 2 ? branchOf(sh, s, size1(row.ns))?.role : undefined;
        const what = role === 'V' ? 'vent valve' : role === 'D' ? 'drain valve' : group === 'Van' || /^PSV|^SPSV/.test(tag) ? 'valve' : 'item';
        add({
          ...base,
          state: sure ? 'ISO' : 'NOTE',
          pidText: '',
          page: main?.map.page,
          pidBox: main?.box,
          why: sure ? `P&ID ${pidShort(pidNo)} không có tag này` : unsure,
          punch: !sure ? undefined : { title: `Add ${what} ${tag}${row?.ns && group === 'Van' ? ` ${show(row.ns)}` : ''} line ${line} on ${pidNo}`, description: `${isoRef} vẽ ${tag} (${isoText}). P&ID ${pidNo}${pidRev} không có.` },
        });
        continue;
      }
      usedTags.add(hit.it.tag);
      const p = hit.it;
      const why: string[] = [];
      if (code && p.code && code !== p.code) why.push(`loại van ISO ${code}, P&ID ${p.code}`);
      if (state && p.state && state !== p.state) why.push(`trạng thái ISO ${state}, P&ID ${p.state}`);
      if (row?.ns && p.size && p.at && size1(row.ns) !== size1(p.size) && s.refs.length < 2) why.push(`cỡ ISO ${show(row.ns)}, P&ID ${show(p.size)}`);
      const other = p.line && !onLine(p, lk);
      add({
        ...base,
        state: why.length ? 'DIFF' : 'OK',
        pidText: [show(p.size), p.code, p.state, p.role ? ROLE_VI[p.role] : ''].filter(Boolean).join(' ') || 'có',
        page: hit.map.page,
        pidBox: p.at ? [Math.min(p.box[0], p.at[0] - 8), Math.min(p.box[1], p.at[1] - 8), Math.max(p.box[2], p.at[0] + 8), Math.max(p.box[3], p.at[1] + 8)] : p.box,
        why: why.length ? why.join('; ') : other ? `P&ID vẽ trên line ${p.line}` : undefined,
        punch: why.length ? { title: `${tag}: ${why.join('; ').replace(/loại van ISO/, 'valve type ISO').replace(/trạng thái ISO/, 'valve status ISO').replace(/cỡ ISO/, 'size ISO')}`, description: `${isoRef} và P&ID ${hit.pid.pidNo}${hit.pid.rev ? ` Rev ${hit.pid.rev}` : ''} khác nhau: ${why.join('; ')}. Chốt bản đúng rồi sửa bản vẽ sai.` } : undefined,
      });
    }

    /* Thiết bị line nối vào */
    for (const s of sh.spots) {
      if (s.kind !== 'CONTINUATION') continue;
      const to = s.lines[1] ?? '';
      const eq = to.match(/CPPT-([A-Z]{1,4}-\d{4,5}[A-Z]?)/)?.[1];
      if (/^CONN/.test(s.lines[0]) && eq) {
        if (seen.has(eq)) continue;
        seen.add(eq);
        const hit = env.tags.get(eq)?.[0];
        if (hit) usedTags.add(eq);
        add({ id: `E|${eq}`, group: 'Nối với', name: eq, state: hit ? 'OK' : 'NOTE', isoText: to.replace(/^CPPT-/, ''), pidText: hit ? eq : '', spot: s.id, isoBox: s.box, page: hit?.map.page, pidBox: hit?.it.box, why: hit ? undefined : 'Không đọc được tên thiết bị này trên P&ID kèm gói' });
        continue;
      }
      const near = lineKeyOf(shortLine(to));
      if (!near || near === lk || seen.has(near)) continue;
      seen.add(near);
      const there = env.lines.get(near)?.[0];
      if (there && !there.map.traced) continue;
      const drawn = env.links.get(lk)?.has(near);
      // Người duyệt đã ghi tay trên P&ID: connect to line …
      const note = drawn ? undefined : env.notes.find((n) => n.text.includes(near) || n.text.includes(lk));
      const joined = drawn || Boolean(note);
      add({
        id: `L|${near}`,
        group: 'Nối với',
        name: `Line ${shortLine(to)}`,
        state: joined ? 'OK' : 'NOTE',
        isoText: 'nối trực tiếp',
        pidText: drawn ? 'nối trực tiếp' : note ? `ghi chú tay: ${note.text}` : there ? 'có line, không thấy nối trực tiếp' : '',
        spot: s.id,
        isoBox: s.box,
        page: there?.map.page,
        pidBox: there?.box,
        why: note ? 'Nét in trên P&ID chưa sửa theo ghi chú tay' : joined ? undefined : there ? 'Xem lại chỗ nối trên P&ID' : 'Line này nằm ở P&ID không kèm trong gói',
      });
    }

    /* Vent, drain, đầu bịt không có van: các đầu giống nhau trên một line gom một dòng */
    if (main?.map.traced) {
      const groups = new Map<string, OpenEnd[]>();
      for (const { e } of ends.filter((x) => x.sh === sh)) {
        const k = `${e.where}${e.role ?? ''}${e.valve ? 'v' : e.by === 'BLIND' ? '' : e.by}|${size1(e.size)}|${capOf.has(e) ? 1 : blankOf.has(e) ? 2 : 0}`;
        groups.set(k, [...(groups.get(k) ?? []), e]);
      }
      for (const [k, list] of groups) {
        const e = list[0];
        const cap = capOf.get(e);
        const blank = blankOf.get(e);
        const shut = e.valve ? 'có van' : CLOSED_VI[e.by];
        const n = list.length;
        const size = show(e.size);
        const vi = e.where === 'END' ? 'đầu ống' : e.role ? ROLE_VI[e.role] : 'nhánh';
        const en = e.where === 'END' ? CLOSED_EN[e.by] : e.role === 'V' ? 'vent' : e.role === 'D' ? 'drain' : 'vent/drain connection';
        const at = list.map((o) => [o.flange?.tag, o.coord].filter(Boolean).join(' ')).filter(Boolean).join(', ');
        add({
          id: `O|${k}`,
          group: 'Vent, drain, đầu bịt',
          name: `${n > 1 ? `${n} ${vi}` : `${vi.charAt(0).toUpperCase()}${vi.slice(1)}`} ${size} ${shut}`,
          tag: list.map((o) => o.flange?.tag).filter(Boolean).join(', ') || line,
          state: cap ? 'OK' : blank || !sure ? 'NOTE' : 'ISO',
          isoText: [e.tee && `tê ${e.tee}`, at].filter(Boolean).join(', ') || 'có',
          pidText: cap ? (cap.it.tag ? [cap.it.tag, show(cap.it.size), cap.it.role && ROLE_VI[cap.it.role]].filter(Boolean).join(' ') : cap.it.role ? ROLE_VI[cap.it.role] : 'đầu bịt') : blank ? 'có đầu ống cụt, chưa rõ ký hiệu' : '',
          spot: e.flange?.id ?? e.spot.id,
          isoBox: place(e.flange ?? e.spot),
          page: cap?.map.page ?? blank?.page ?? main.map.page,
          pidBox: cap?.it.box ?? (blank ? [blank.at[0] - 12, blank.at[1] - 12, blank.at[0] + 12, blank.at[1] + 12] : main.box),
          why: cap ? undefined : !sure ? unsure : blank ? 'Xem đầu ống này trên P&ID có ký hiệu bịt không' : `P&ID ${pidShort(pidNo)} không vẽ trên line ${line}`,
          punch: cap || !sure
            ? undefined
            : {
                title: `Add ${n > 1 ? `${n} ${en}s` : en} ${size} line ${line} on ${pidNo}`,
                description: `${isoRef} vẽ ${n > 1 ? `${n} ` : ''}${vi} ${size} ${shut}${at ? ` tại ${at}` : ''}. P&ID ${pidNo}${pidRev} không có. Bổ sung vào P&ID, hoặc xác nhận chỉ dùng khi thử áp và phải tháo (50009-00 §5.3: vent, drain, blind lắp đúng như P&ID).`,
              },
        });
      }
    }

    /* Côn */
    if (main?.map.traced) {
      const count = new Map<string, { n: number; spot?: IsoSpot }>();
      for (const r of sh.bom.filter((b) => b.cat === 'FITTINGS' && /REDUCER/.test(b.desc.toUpperCase()))) {
        const m = r.ns.match(/^([\d /]+?)\s*x\s*([\d /]+)$/);
        if (!m || size1(m[2]) < 2) continue;
        const k = `${num(size1(m[1]))}x${num(size1(m[2]))}`;
        const c = count.get(k) ?? { n: 0, spot: sh.spots.find((s) => s.refs.includes(r.pt)) };
        c.n += Number(r.qty) || 1;
        count.set(k, c);
      }
      const drawn = env.maps.flatMap(({ map, pid }) => map.items.filter((i) => i.kind === 'REDUCER' && onLine(i, lk)).map((it) => ({ map, pid, it, k: it.tag.split('x').map((v) => num(size1(v))).join('x') })));
      for (const [k, c] of count) {
        const hit = drawn.find((d) => d.k === k);
        add({
          id: `R|${k}`,
          group: 'Côn',
          name: `Côn ${k.split('x').map((v) => `${v}"`).join(' x ')}`,
          state: hit ? 'OK' : 'NOTE',
          isoText: `${c.n} cái`,
          pidText: hit ? 'có' : '',
          spot: c.spot?.id,
          isoBox: c.spot && place(c.spot),
          page: hit?.map.page ?? main.map.page,
          pidBox: hit?.it.box ?? main.box,
          why: hit ? undefined : 'Không thấy côn này trên line ở P&ID. Xem lại chỗ đổi cỡ ống',
        });
      }
    }
    if (main && !main.map.traced)
      add({ id: TEXT_ONLY, group: 'Vent, drain, đầu bịt', name: 'Vent, drain, côn, chỗ nối line: chưa so', state: 'NOTE', isoText: 'có trên bản vẽ', pidText: 'mới đọc được chữ', page: main.map.page, pidBox: main.box, why: main.map.tried ? 'App không lần theo được nét vẽ của tờ P&ID này. So các chỗ này bằng mắt trên hai bản vẽ' : 'Gói nhận qua file không kèm nét vẽ P&ID. Nạp file PDF gốc của gói để so đủ' });
    bySheet.set(sh.isoDrawing, out);
  }

  /* Có trên P&ID mà không ISO nào vẽ */
  const extra: PidPair[] = [];
  const told = new Set<string>();
  for (const { map, pid } of env.maps) {
    if (!map.traced) continue;
    for (const it of map.items) {
      if ((it.kind !== 'VALVE' && it.kind !== 'DEVICE') || usedTags.has(it.tag) || told.has(it.tag) || !it.line) continue;
      // Có tô phạm vi thì theo phạm vi; không tô thì theo các line có ISO trong gói
      const own = [it.line, it.to].filter((l): l is string => Boolean(l)).find((l) => isoLines.has(lineKeyOf(l)));
      if (map.marked ? !it.scope : !own) continue;
      const mine = own ?? it.line;
      // Đồng hồ, tín hiệu treo cạnh line không nằm trên ống
      if (it.kind === 'DEVICE' && !/^(SP[A-Z]{2}|RO|FO|FE|DV|PSV|SDV|BDV|XV)-/.test(it.tag)) continue;
      told.add(it.tag);
      const owner = sheets.find((s) => lineKeyOf(shortLine(s.lineNo)) === lineKeyOf(mine));
      extra.push({
        id: `P|${it.tag}`,
        group: it.kind === 'VALVE' ? 'Van' : 'Thiết bị',
        name: it.tag,
        // P&ID không tô phạm vi gói thì line có thể còn đi tiếp sang gói khác
        state: map.marked ? 'PID' : 'NOTE',
        iso: owner?.isoDrawing ?? '',
        isoText: '',
        pidText: [show(it.size), it.code, it.state, it.role ? ROLE_VI[it.role] : ''].filter(Boolean).join(' ') || 'có',
        page: map.page,
        pidBox: it.box,
        why: `P&ID ${pidShort(pid.pidNo)} có trên line ${mine}, không thấy trên ISO nào của gói${map.marked ? '' : '. P&ID không tô phạm vi gói: xem thiết bị này có thuộc gói không'}`,
        punch: { title: `${it.tag} shown on ${pid.pidNo} line ${mine} but missing on ISO`, description: `P&ID ${pid.pidNo}${pid.rev ? ` Rev ${pid.rev}` : ''} có ${it.tag}. Không ISO nào của gói vẽ thiết bị này. Bổ sung ISO hoặc xác nhận nằm ngoài phạm vi gói.` },
      });
    }
  }
  /* Vent, drain, đầu bịt vẽ trên P&ID trong phạm vi gói mà ISO của line đó không có */
  for (const { map, pid } of env.maps) {
    if (!map.traced || !map.marked) continue;
    for (const it of map.items) {
      if ((it.kind !== 'OPEN' && it.kind !== 'CAP') || !it.scope || !it.line || usedCaps.has(it)) continue;
      const mine = sheets.filter((s) => lineKeyOf(shortLine(s.lineNo)) === lineKeyOf(it.line!));
      if (!mine.length || !mine.every((s) => s.traced)) continue;
      const vi = it.role ? ROLE_VI[it.role] : 'đầu bịt';
      extra.push({
        id: `Q|${map.page}|${it.at?.join()}`,
        group: 'Vent, drain, đầu bịt',
        name: `${vi.charAt(0).toUpperCase()}${vi.slice(1)} trên line ${it.line}`,
        tag: it.line,
        state: 'PID',
        iso: mine[0].isoDrawing,
        isoText: '',
        pidText: vi,
        page: map.page,
        pidBox: it.box,
        why: `P&ID ${pidShort(pid.pidNo)} vẽ, không ISO nào của line này có`,
        punch: { title: `${it.role === 'V' ? 'Vent' : it.role === 'D' ? 'Drain' : 'Blind flanged end'} shown on ${pid.pidNo} line ${it.line} but missing on ISO`, description: `P&ID ${pid.pidNo}${pid.rev ? ` Rev ${pid.rev}` : ''} vẽ ${vi} trên line ${it.line}. ISO ${mine.map((s) => isoKey(s.isoDrawing)).join(', ')} không có. Bổ sung ISO hoặc sửa P&ID.` },
      });
    }
  }

  /* Line được tô trong phạm vi gói mà gói không kèm ISO */
  for (const { map, pid } of env.maps)
    for (const l of map.marked ? map.labels : []) {
      const k = lineKeyOf(l.no);
      if (!l.scope || l.gone || isoLines.has(k) || told.has(k)) continue;
      told.add(k);
      extra.push({
        id: `N|${k}`,
        group: 'Số line',
        name: l.no,
        state: 'PID',
        iso: '',
        isoText: '',
        pidText: `tô trong phạm vi gói, ${pidShort(pid.pidNo)}`,
        page: map.page,
        pidBox: l.box,
        why: 'P&ID tô line này trong phạm vi gói nhưng gói không kèm tờ ISO nào của nó',
        punch: { title: `ISO of line ${l.no} is missing in the test pack`, description: `P&ID ${pid.pidNo}${pid.rev ? ` Rev ${pid.rev}` : ''} tô line ${l.no} trong phạm vi gói. Bổ sung ISO vào gói hoặc sửa phạm vi tô.` },
      });
    }
  for (const p of extra) if (p.iso) bySheet.get(p.iso)?.push(p);
  return { bySheet, extra: extra.filter((p) => !p.iso), traced };
}
