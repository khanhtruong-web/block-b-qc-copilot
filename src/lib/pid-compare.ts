/**
 * So từng tờ ISO với P&ID kèm trong gói, cả hai chiều: line, valve, instrument, open end, slope, reducer, tie-in.
 * Mỗi mục giữ đúng chỗ trên cả hai bản vẽ để bấm là thấy, và câu punch viết sẵn khi hai bên khác nhau.
 * Vị trí nằm ngoài cờ đỏ do gói khác kiểm nên không so.
 */
import { inch, isoKey, shortLine } from '@/lib/iso-checks';
import { BomRow, Box, IsoSheet, IsoSpot, lockStateOf } from '@/lib/iso-parser';
import { INLINE, lineKeyOf, PidItem, PidMap } from '@/lib/pid-map';
import { VALVE_CODE_RE, classOfLine } from '@/lib/piping-class';
import type { PidSummary } from '@/types/qc';

export type PairGroup = 'Line' | 'Valve' | 'Instrument' | 'Open end' | 'Slope' | 'Reducer' | 'Tie-in';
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
  /** hộp chữ và điểm thật trên ống ở mỗi bản vẽ */
  isoBox?: Box;
  isoAt?: [number, number];
  page?: number;
  pidBox?: Box;
  pidAt?: [number, number];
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
  if (p.group === 'Open end') return phase === 'P02' ? '1.05' : '2.02';
  if (phase === 'P02') return '1.01';
  if (p.group === 'Slope') return '1.03';
  return p.group === 'Valve' && /trạng thái/.test(p.why ?? '') ? '2.08' : '2.10';
}

export const isBad = (p: PidPair) => p.state === 'DIFF' || p.state === 'ISO' || p.state === 'PID';

/** Mục báo P&ID mới đọc được chữ, chưa có nét vẽ nên chưa so open end, slope, reducer, tie-in */
const TEXT_ONLY = 'T|text';

/** Kết quả so một tờ ISO với P&ID, tóm trong một câu */
export function summaryOf(pairs: PidPair[]) {
  const bad = pairs.filter(isBad);
  const see = pairs.filter((p) => p.state === 'NOTE');
  const ok = pairs.filter((p) => p.state === 'OK');
  const lost = see.find((p) => p.group === 'Line');
  const partial = see.some((p) => p.id.endsWith(`|${TEXT_ONLY}`));
  if (bad.length) return { bad, see, ok, title: `${bad.length} chỗ ISO và P&ID khác nhau`, detail: bad.map((p) => p.name).join('; ') };
  if (lost) return { bad, see, ok, title: 'Chưa so được với P&ID', detail: lost.why ?? '' };
  if (partial) return { bad, see, ok, title: 'ISO và P&ID chưa so đủ', detail: `${ok.length} mục khớp, chưa so open end, slope, reducer` };
  return { bad, see, ok, title: 'ISO khớp P&ID', detail: see.length ? `${ok.length} mục khớp, ${see.length} mục cần xem` : `${ok.length} mục: ${[...new Set(ok.map((p) => p.group.toLowerCase()))].join(', ')}` };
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

/** Chỗ của một vị trí trên ISO, một thiết bị trên P&ID: hộp chữ và điểm thật để riêng, bấm vào cái nào cũng ra đúng mục */
const onIso = (s?: IsoSpot): Pick<PidPair, 'spot' | 'isoBox' | 'isoAt'> => (s ? { spot: s.id, isoBox: s.box, isoAt: s.at } : {});
const onPid = (h?: { map: PidMap; it: PidItem }): Pick<PidPair, 'page' | 'pidBox' | 'pidAt'> => (h ? { page: h.map.page, pidBox: h.it.box, pidAt: h.it.at } : {});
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
  /** đầu ống kết thúc bằng gì */
  by: 'BLIND' | 'PLUG' | 'CAP' | 'NOZZLE';
  /** van có tag đứng ngay trước đầu bịt */
  after?: IsoSpot;
  /** mối flange của đầu bịt */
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

/** Mọi đầu ống kết thúc trên ISO: blind flange, plug, cap, spray nozzle, và van nhỏ không ghi tag ở đầu nhánh */
export function openEnds(sheet: IsoSheet): OpenEnd[] {
  const row = (n: number): BomRow | undefined => sheet.bom.find((r) => r.pt === n);
  const closed = (r?: BomRow) => (r && (r.cat === 'FLANGES' || r.cat === 'FITTINGS') ? r.desc.toUpperCase().match(/BLIND FLANGE|\bPLUG\b|\bCAP\b|SPRAY NOZZLE|SPRINKLER HEAD/)?.[0] : undefined);
  const near = (list: IsoSpot[], s: IsoSpot, max: number) => list.filter((o) => o !== s && gapOf(o, s) < max).sort((a, b) => gapOf(a, s) - gapOf(b, s))[0];
  const inside = sheet.spots.filter((s) => !s.out && s.at);
  const valves = inside.filter((s) => s.kind === 'VALVE');
  const flanges = inside.filter((s) => s.kind === 'FLANGE' && s.tag);
  const gauges = inside.filter((s) => s.kind === 'ITEM' && /^(CPPT-)?(PG|PI|PIT|TG|TI|TIT)-/.test(s.tag ?? ''));
  const out: OpenEnd[] = [];
  for (const spot of inside) {
    const bareValve = spot.kind === 'VALVE' && !spot.tag;
    const r = bareValve ? spot.refs.map(row).find((x) => x?.cat === 'VALVES') : spot.kind === 'ITEM' ? spot.refs.map(row).find(closed) : undefined;
    if (!r) continue;
    const word = closed(r);
    const by: OpenEnd['by'] = /NOZZLE|SPRINKLER/.test(word ?? '') ? 'NOZZLE' : word === 'PLUG' || word === 'CAP' ? word : 'BLIND';
    const coord = spot.lines.find((l) => /^E \d/.test(l));
    if (by === 'NOZZLE') {
      out.push({ spot, size: r.ns, where: 'END', by, coord });
      continue;
    }
    const valve = bareValve ? undefined : near(valves, spot, 25);
    // Đồng hồ vặn vào blind flange có lỗ ren: đầu này là của đồng hồ, đã so bằng tag
    if (valve && near(gauges, spot, 16)) continue;
    // Blind flange sau van nhỏ không ghi tag là của chính van đó
    if (valve && !valve.tag) continue;
    const branch = branchOf(sheet, spot, size1(r.ns));
    if (bareValve && (!branch || size1(r.ns) > 2)) continue;
    out.push({ spot, size: r.ns, where: branch ? 'BRANCH' : 'END', role: branch?.role, tee: branch?.tee, valve: bareValve, by, after: valve, flange: near(flanges, spot, 16), coord });
  }
  return out;
}

/** Valve interlock gắn trên van: P&ID vẽ ô SPKY có đường dẫn chỉ vào van */
const interlockOf = ({ map, it }: { map: PidMap; it: PidItem }) =>
  it.at && map.items.find((i) => i.at && /^SPKY-/.test(i.tag) && i.mounted && Math.hypot(i.at[0] - it.at![0], i.at[1] - it.at![1]) < 24)?.tag;

const ROLE_VI = { V: 'vent', D: 'drain' } as const;
const VALVE_TAG = /^(V[A-Z]{1,2}|SDV|ESDV|BDV|XV|FCV|PCV|LCV|TCV|MOV|HCV|DV|PSV|SPSV)-/;
/** đồng hồ, transmitter */
const GAUGE = /^(PG|PI|PIT|PT|PDG|PDIT|TG|TI|TIT|TE|TW|FT|FIT|LG|LIT|LT)-/;
const CLOSED_VI = { BLIND: 'blind flange', PLUG: 'plug', CAP: 'cap', NOZZLE: 'spray nozzle' } as const;
const CLOSED_EN = { BLIND: 'blind flanged end', PLUG: 'plugged end', CAP: 'capped end', NOZZLE: 'spray nozzle' } as const;

function valveRow(s: IsoSpot, sheet: IsoSheet, pidSize?: string): BomRow | undefined {
  const rows = s.refs.map((n) => sheet.bom.find((r) => r.pt === n)).filter((r): r is BomRow => Boolean(r && (r.cat === 'VALVES' || r.cat === 'INSTRUMENTS' || r.cat === 'FITTINGS')));
  return rows.find((r) => pidSize && size1(r.ns) === size1(pidSize)) ?? rows[0];
}

export function comparePids(sheets: IsoSheet[], maps: PidMap[], pids: PidSummary[]): PidCompare {
  const env = index(maps, pids);
  const traced = env.maps.some((m) => m.map.traced);
  const bySheet = new Map<string, PidPair[]>();
  const usedTags = new Set<string>();
  const keyOf = (sh: IsoSheet) => lineKeyOf(shortLine(sh.lineNo));
  const isoLines = new Set(sheets.map(keyOf));
  /** đầu bịt trên P&ID đã ghép với ISO */
  const usedCaps = new Set<PidItem>();
  const isoTags = new Set(sheets.flatMap((s) => s.spots.filter((x) => x.tag).map((x) => bare(x.tag!))));
  /** cùng số line nhưng nằm ngoài phần tô của gói: line đi tiếp sang gói khác */
  const outside = (h: { map: PidMap; it: PidItem }) => h.map.marked && !h.it.scope;
  /** thứ cùng loại trên P&ID nằm trên một line, phần của gói này đứng trước */
  const pidOn = (keys: string[], ok: (it: PidItem) => boolean) =>
    env.maps
      .flatMap(({ map, pid }) => map.items.filter((i) => ok(i) && keys.some((k) => onLine(i, k))).map((it) => ({ map, pid, it })))
      .sort((a, b) => Number(outside(a)) - Number(outside(b)));
  /** đầu bịt, đầu hở và van vent, drain mà ISO không nhắc tới tag */
  const capsOf = (key: string) => pidOn([key], (i) => i.kind === 'CAP' || i.kind === 'OPEN' || (i.kind === 'VALVE' && Boolean(i.role) && !isoTags.has(i.tag)));
  // Đầu ống chính khớp trước, nhánh nhỏ khớp sau, tính chung cho mọi tờ ISO cùng số line
  const every = sheets.flatMap((sh) => openEnds(sh).map((e) => ({ sh, e })));
  const ends = every.filter((x) => !x.e.after && x.e.by !== 'NOZZLE').sort((a, b) => (a.e.where === b.e.where ? 0 : a.e.where === 'END' ? -1 : 1));
  const capOf = new Map<OpenEnd, { map: PidMap; pid: PidSummary; it: PidItem }>();
  /** plug, cap: P&ID có đầu ống cụt trên line này mà không nhận ra ký hiệu thì để người kiểm xem, không kết luận là thiếu */
  const blankOf = new Map<OpenEnd, { page: number; at: [number, number] }>();
  const blanks = env.maps.flatMap(({ map }) => (map.ends ?? []).map((x) => ({ page: map.page, at: x.at, stub: x.stub, key: lineKeyOf(x.line) })));
  for (const { sh, e } of ends) {
    const fits = (it: PidItem) => (it.kind === 'CAP' ? true : e.where === 'BRANCH' && (!e.role || it.role === e.role));
    const cap = capsOf(keyOf(sh))
      .filter((c) => !usedCaps.has(c.it) && fits(c.it))
      // Trong phần tô của gói trước; có chữ V, D thì chắc hơn đầu bịt trơn
      .sort((a, b) => Number(outside(a)) - Number(outside(b)) || Number(b.it.kind !== 'CAP') - Number(a.it.kind !== 'CAP'))[0];
    if (!cap) {
      const i = e.by === 'BLIND' || e.valve ? -1 : blanks.findIndex((b) => b.key === keyOf(sh) && (e.where === 'END' || b.stub));
      if (i >= 0) blankOf.set(e, blanks.splice(i, 1)[0]);
      continue;
    }
    usedCaps.add(cap.it);
    if (cap.it.tag) usedTags.add(cap.it.tag);
    capOf.set(e, cap);
  }
  /** số spray nozzle của cả line, cộng mọi tờ ISO trong gói */
  const nozzles = new Map<string, number>();
  for (const { sh, e } of every) if (e.by === 'NOZZLE') nozzles.set(keyOf(sh), (nozzles.get(keyOf(sh)) ?? 0) + 1);
  /** line có ghi độ dốc trên ISO */
  const sloped = new Set<string>();

  for (const sh of sheets) {
    const out: PidPair[] = [];
    const key = isoKey(sh.isoDrawing);
    const line = shortLine(sh.lineNo);
    const lk = lineKeyOf(line);
    const home = env.lines.get(lk) ?? [];
    // Phần ngoài cờ đỏ không so, nhưng P&ID có vẽ thì cũng không coi là ISO thiếu
    for (const s of sh.spots) if (s.out && s.tag) for (const h of findTag(env, bare(s.tag)) ?? []) usedTags.add(h.it.tag);
    const spots = sh.spots.filter((s) => !s.out);
    /** tờ P&ID ghi ở khung tên ISO; line đi qua nhiều tờ thì lấy tờ vẽ nhiều valve, thiết bị của chính ISO này nhất */
    const titled = home.find((h) => h.pid.pidNo === sh.pidNo) ?? home[0];
    const votes = new Map<number, number>();
    for (const s of spots) for (const h of s.tag ? (findTag(env, bare(s.tag)) ?? []) : []) if (onLine(h.it, lk)) votes.set(h.map.page, (votes.get(h.map.page) ?? 0) + 1);
    const vote = (h?: { map: PidMap }) => (h ? (votes.get(h.map.page) ?? 0) : 0);
    const main = [...home].sort((a, b) => vote(b) - vote(a)).find((h) => vote(h) > vote(titled)) ?? titled;
    const pidNo = main?.pid.pidNo ?? sh.pidNo;
    const pidRev = main?.pid.rev ? ` Rev ${main.pid.rev}` : '';
    const isoRef = `ISO ${sh.isoDrawing} Rev ${sh.rev || '?'}`;
    /** có đúng tờ P&ID ghi ở khung tên ISO, có line này trên đó thì mới kết luận được là thiếu; tờ nào không đọc chắc số thì coi như có thể là nó */
    const given = !sh.pidNo || env.maps.some((m) => m.pid.pidNo === sh.pidNo || !m.pid.titled);
    const sure = Boolean(main) && given;
    const unsure = given ? 'Không thấy line này trên P&ID kèm gói nên chưa so được' : `ISO ghi P&ID ${pidShort(sh.pidNo)} mà gói không kèm tờ này`;
    const add = (p: Omit<PidPair, 'iso' | 'id'> & { id: string }) => out.push({ iso: sh.isoDrawing, ...p, id: `${key}|${p.id}` });
    /** chỉ tới nhãn line trên P&ID khi P&ID không có thứ đang so */
    const atLine = { page: main?.map.page, pidBox: main?.box };

    if (!env.maps.length) {
      bySheet.set(sh.isoDrawing, out);
      continue;
    }
    /* Line */
    if (main) {
      const p = main.no;
      const cls = classOfLine(p);
      const mine = classOfLine(line);
      const sameSize = lineSize(p) === lineSize(line);
      const diff = cls !== mine || !sameSize;
      const all = [...new Set(home.map((h) => pidShort(h.pid.pidNo)))];
      add({
        id: 'line',
        group: 'Line',
        name: line,
        state: diff ? 'DIFF' : 'OK',
        isoText: line,
        pidText: `${p} ở ${all.join(', ')}`,
        page: main.map.page,
        pidBox: main.box,
        why: diff ? (cls !== mine ? `P&ID ghi class ${cls}, ISO ghi ${mine}` : 'Pipe size trong số line khác nhau') : undefined,
        punch: diff ? { title: `Line number mismatch: ${line} on ISO, ${p} on ${pidNo}`, description: `${isoRef} ghi ${line}. P&ID ${pidNo}${pidRev} ghi ${p}. Thống nhất số line rồi sửa bản vẽ sai.` } : undefined,
      });
    } else
      add({
        id: 'line',
        group: 'Line',
        name: line || sh.lineNo,
        state: 'NOTE',
        isoText: line || sh.lineNo,
        pidText: '',
        why: `Không thấy số line này trên P&ID kèm gói${sh.pidNo ? `. ISO ghi P&ID ${pidShort(sh.pidNo)}` : ''}`,
      });

    /* Valve, instrument có tag */
    const seen = new Set<string>();
    for (const s of spots) {
      if ((s.kind !== 'VALVE' && s.kind !== 'ITEM') || !s.tag) continue;
      const tag = bare(s.tag);
      if (!/\d{3}/.test(tag) || seen.has(tag)) continue;
      seen.add(tag);
      const conn = s.lines.some((l) => /^CONN\. TO/.test(l));
      const hits = findTag(env, tag);
      const hit = hits?.find((h) => h.it.scope && onLine(h.it, lk)) ?? hits?.find((h) => onLine(h.it, lk)) ?? hits?.[0];
      const row = valveRow(s, sh, hit?.it.size);
      const code = row?.desc.toUpperCase().match(VALVE_CODE_RE)?.[0];
      const state = lockStateOf(s);
      const isoText = [row?.ns && show(row.ns), code ?? (conn ? 'equipment' : ''), state].filter(Boolean).join(' ') || 'có';
      const group: PairGroup = VALVE_TAG.test(tag) ? 'Valve' : 'Instrument';
      const base = { id: `T|${tag}`, group, name: tag, isoText, ...onIso(s) };
      if (!hit) {
        const role = group === 'Valve' && row && size1(row.ns) <= 2 ? branchOf(sh, s, size1(row.ns))?.role : undefined;
        const what = role === 'V' ? 'vent valve' : role === 'D' ? 'drain valve' : group === 'Valve' || /^PSV|^SPSV/.test(tag) ? 'valve' : 'item';
        add({
          ...base,
          state: sure ? 'ISO' : 'NOTE',
          pidText: '',
          ...atLine,
          why: sure ? `P&ID ${pidShort(pidNo)} không có tag này` : unsure,
          punch: !sure ? undefined : { title: `Add ${what} ${tag}${row?.ns && group === 'Valve' ? ` ${show(row.ns)}` : ''} line ${line} on ${pidNo}`, description: `${isoRef} vẽ ${tag} (${isoText}). P&ID ${pidNo}${pidRev} không có.` },
        });
        continue;
      }
      usedTags.add(hit.it.tag);
      const p = hit.it;
      const why: string[] = [];
      if (code && p.code && code !== p.code) why.push(`loại valve ISO ${code}, P&ID ${p.code}`);
      if (state && p.state && state !== p.state) why.push(`trạng thái ISO ${state}, P&ID ${p.state}`);
      if (row?.ns && p.size && p.at && size1(row.ns) !== size1(p.size) && s.refs.length < 2) why.push(`size ISO ${show(row.ns)}, P&ID ${show(p.size)}`);
      const other = p.line && !onLine(p, lk);
      add({
        ...base,
        ...onPid(hit),
        state: why.length ? 'DIFF' : 'OK',
        pidText: [[show(p.size), p.code, p.state, p.role ? ROLE_VI[p.role] : ''].filter(Boolean).join(' ') || 'có', interlockOf(hit) && `valve interlock ${interlockOf(hit)}`].filter(Boolean).join(', '),
        why: why.length ? why.join('; ') : other ? `P&ID vẽ trên line ${p.line}` : undefined,
        punch: why.length ? { title: `${tag}: ${why.join('; ').replace(/loại valve ISO/, 'valve type ISO').replace(/trạng thái ISO/, 'valve status ISO')}`, description: `${isoRef} và P&ID ${hit.pid.pidNo}${hit.pid.rev ? ` Rev ${hit.pid.rev}` : ''} khác nhau: ${why.join('; ')}. Chốt bản đúng rồi sửa bản vẽ sai.` } : undefined,
      });
    }

    /* Tie-in: thiết bị và line nối vào */
    for (const s of spots) {
      if (s.kind !== 'CONTINUATION') continue;
      const to = s.lines[1] ?? '';
      const eq = to.match(/CPPT-([A-Z]{1,4}-\d{4,5}[A-Z]?)/)?.[1];
      if (/^CONN/.test(s.lines[0]) && eq) {
        if (seen.has(eq)) continue;
        seen.add(eq);
        const hit = env.tags.get(eq)?.[0];
        if (hit) usedTags.add(eq);
        add({ id: `E|${eq}`, group: 'Tie-in', name: eq, state: hit ? 'OK' : 'NOTE', isoText: to.replace(/^CPPT-/, ''), pidText: hit ? eq : '', ...onIso(s), page: hit?.map.page, pidBox: hit?.it.box, why: hit ? undefined : 'Không đọc được tên thiết bị này trên P&ID kèm gói' });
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
        group: 'Tie-in',
        name: `Line ${shortLine(to)}`,
        state: joined ? 'OK' : 'NOTE',
        isoText: 'nối trực tiếp',
        pidText: drawn ? 'nối trực tiếp' : note ? `ghi chú tay: ${note.text}` : there ? 'có line, không thấy nối trực tiếp' : '',
        ...onIso(s),
        page: there?.map.page,
        pidBox: there?.box,
        why: note ? 'Nét in trên P&ID chưa sửa theo ghi chú tay' : joined ? undefined : there ? 'Xem lại chỗ nối trên P&ID' : 'Line này nằm ở P&ID không kèm trong gói',
      });
    }

    if (main?.map.traced) {
      /* Open end: blind flange, plug, cap. Các đầu giống nhau trên một line gom một dòng */
      const groups = new Map<string, OpenEnd[]>();
      for (const { e } of ends.filter((x) => x.sh === sh)) {
        const c = capOf.get(e);
        const k = `${e.where}${e.role ?? ''}${e.valve ? 'v' : e.by === 'BLIND' ? '' : e.by}|${size1(e.size)}|${c ? (outside(c) ? 3 : 1) : blankOf.has(e) ? 2 : 0}`;
        groups.set(k, [...(groups.get(k) ?? []), e]);
      }
      for (const [k, list] of groups) {
        const e = list[0];
        const cap = capOf.get(e);
        const blank = blankOf.get(e);
        const far = Boolean(cap && outside(cap));
        const n = list.length;
        const size = show(e.size);
        const what = e.where === 'END' ? 'open end' : e.role ? ROLE_VI[e.role] : 'branch';
        const shut = e.valve ? 'có valve, ISO không ghi tag' : CLOSED_VI[e.by];
        const en = e.where === 'END' ? CLOSED_EN[e.by] : e.role === 'V' ? 'vent' : e.role === 'D' ? 'drain' : 'vent/drain connection';
        const at = list.map((o) => [o.flange?.tag, o.coord].filter(Boolean).join(' ')).filter(Boolean).join(', ');
        add({
          id: `O|${k}`,
          group: 'Open end',
          name: `${n > 1 ? `${n} ` : ''}${n > 1 ? what : `${what.charAt(0).toUpperCase()}${what.slice(1)}`} ${size} ${shut}`,
          tag: list.map((o) => o.flange?.tag).filter(Boolean).join(', ') || line,
          state: far ? 'NOTE' : cap ? 'OK' : blank || !sure ? 'NOTE' : 'ISO',
          isoText: [`${size} ${shut}`, e.tee && `tee ${e.tee}`, at].filter(Boolean).join(', '),
          pidText: cap ? (cap.it.tag ? [cap.it.tag, show(cap.it.size), cap.it.role && ROLE_VI[cap.it.role]].filter(Boolean).join(' ') : cap.it.role ? ROLE_VI[cap.it.role] : 'blind flange') : blank ? 'có đầu line cụt, chưa rõ ký hiệu' : '',
          ...onIso(e.flange ?? e.spot),
          ...(cap ? onPid(cap) : blank ? { page: blank.page, pidBox: [blank.at[0] - 12, blank.at[1] - 12, blank.at[0] + 12, blank.at[1] + 12] as Box, pidAt: blank.at } : atLine),
          why: far ? 'P&ID chỉ vẽ ở phần ngoài nét tô của gói này. Xem có đúng là đầu này không' : cap ? undefined : !sure ? unsure : blank ? 'Xem đầu line này trên P&ID có ký hiệu blind, cap không' : `P&ID ${pidShort(pidNo)} không vẽ trên line ${line}`,
          punch: cap || !sure
            ? undefined
            : {
                title: `Add ${n > 1 ? `${n} ${en}s` : en} ${size} line ${line} on ${pidNo}`,
                description: `${isoRef} vẽ ${n > 1 ? `${n} ` : ''}${what} ${size} ${shut}${at ? ` tại ${at}` : ''}. P&ID ${pidNo}${pidRev} không có. Bổ sung vào P&ID, hoặc xác nhận chỉ dùng khi thử áp và phải tháo (50009-00 §5.3: vent, drain, blind lắp đúng như P&ID).`,
              },
        });
      }

      /* Open end sau valve có tag: P&ID phải vẽ flange bịt ở phía ngoài valve */
      const mine = every.filter((x) => x.sh === sh).map((x) => x.e);
      for (const e of mine.filter((x) => x.after)) {
        const tag = bare(e.after!.tag!);
        const hits = findTag(env, tag);
        const hit = hits?.find((h) => h.it.scope && onLine(h.it, lk)) ?? hits?.find((h) => onLine(h.it, lk)) ?? hits?.[0];
        // Valve không có trên P&ID thì mục valve đã báo rồi
        if (!hit) continue;
        const shut = hit.it.shut;
        add({
          id: `V|${tag}`,
          group: 'Open end',
          name: `Open end sau ${tag}`,
          tag: e.flange?.tag ?? tag,
          state: shut ? 'OK' : 'NOTE',
          isoText: [`${show(e.size)} ${CLOSED_VI[e.by]}`, e.flange?.tag].filter(Boolean).join(', '),
          pidText: [hit.it.role && ROLE_VI[hit.it.role], shut ? 'có flange bịt sau valve' : shut === false ? 'không vẽ flange bịt sau valve' : 'vẽ pipe chạy tiếp sau valve'].filter(Boolean).join(', '),
          ...onIso(e.flange ?? e.spot),
          ...onPid(hit),
          why: shut ? undefined : 'Xem lại đầu này trên P&ID: open end, blind flange hay line chạy tiếp',
        });
      }

      /* Spray nozzle: đếm cả line */
      const heads = mine.filter((e) => e.by === 'NOZZLE');
      if (heads.length) {
        const total = nozzles.get(lk) ?? heads.length;
        const all = pidOn([lk], (i) => i.kind === 'NOZZLE');
        const drawn = all.some((h) => h.map.marked) ? all.filter((h) => !h.map.marked || h.it.scope) : all;
        const n = drawn.length;
        const size = show(heads[0].size);
        const same = n === total;
        // Gói có thể chỉ kèm một phần ISO của line: P&ID nhiều hơn mà không tô phạm vi thì chưa kết luận
        const bad = sure && !same && (n < total || drawn.every((h) => h.map.marked));
        add({
          id: 'Z|nozzle',
          group: 'Open end',
          name: `${heads.length} spray nozzle ${size}`,
          tag: line,
          state: same ? 'OK' : !bad ? 'NOTE' : n ? 'DIFF' : 'ISO',
          isoText: `${heads.length} cái${total !== heads.length ? `, cả line ${total}` : ''}`,
          pidText: n ? `${n} cái trên line ${line}` : '',
          ...onIso(heads[0].spot),
          ...(drawn[0] ? onPid(drawn[0]) : atLine),
          why: same ? undefined : !sure ? unsure : `ISO của line có ${total} spray nozzle, P&ID vẽ ${n}`,
          punch: bad ? { title: `Spray nozzle quantity mismatch on line ${line}: ${total} on ISO, ${n} on ${pidNo}`, description: `Các ISO của line ${line} trong gói có ${total} spray nozzle. P&ID ${pidNo}${pidRev} vẽ ${n}. Chốt số lượng đúng rồi sửa bản vẽ sai.` } : undefined,
        });
      }

      /* Slope: FALL 1:100 trên ISO, chữ 1:100 kèm hình nêm trên P&ID */
      const falls = spots.filter((s) => s.kind === 'SLOPE');
      const ratio = (t: string) => t.replace(/\s/g, '').match(/1:\d+/)?.[0] ?? '';
      const next = spots.filter((s) => s.kind === 'CONTINUATION').map((s) => lineKeyOf(shortLine(s.lines[1] ?? ''))).filter(Boolean);
      for (const r of new Set(falls.map((s) => ratio(s.title)))) {
        sloped.add(lk);
        next.forEach((k) => sloped.add(k));
        const at = falls.filter((s) => ratio(s.title) === r);
        const drawn = pidOn([lk, ...next], (i) => i.kind === 'SLOPE');
        const hit = drawn.find((d) => d.it.tag === r) ?? drawn[0];
        const same = hit?.it.tag === r;
        // Nhánh có độ dốc thường mang số line của ống nối tiếp gần nó nhất; tờ P&ID để xem là tờ có nhánh đó
        const near = spots
          .filter((s) => s.kind === 'CONTINUATION')
          .map((s) => ({ s, d: Math.min(...at.map((x) => gapOf(s, x))) }))
          .sort((a, b) => a.d - b.d)[0];
        const where = near && near.d < 130 ? shortLine(near.s.lines[1] ?? '') || line : line;
        const there = env.lines.get(lineKeyOf(where))?.[0] ?? main;
        const place = where === line ? `line ${line}` : `line ${line}, branch to ${where}`;
        const no = there.pid.pidNo;
        const on = pidShort(no);
        const its = `${no}${there.pid.rev ? ` Rev ${there.pid.rev}` : ''}`;
        add({
          id: `S|${r}`,
          group: 'Slope',
          name: `FALL ${r}`,
          tag: where,
          state: same ? 'OK' : hit ? 'DIFF' : sure ? 'ISO' : 'NOTE',
          isoText: `FALL ${r}${at.length > 1 ? `, ${at.length} chỗ` : ''}${where === line ? '' : `, branch tới ${where}`}`,
          pidText: hit ? `slope ${hit.it.tag}` : '',
          ...onIso(at[0]),
          ...(hit ? onPid(hit) : { page: there.map.page, pidBox: there.box }),
          why: same ? undefined : hit ? `Slope ISO ${r}, P&ID ${hit.it.tag}` : sure ? `P&ID ${on} không ghi slope. Legend 00002-00: chỗ nào phải có slope thì P&ID ghi 1:100, 1:200` : unsure,
          punch: same || (!hit && !sure) ? undefined : { title: hit ? `Slope mismatch on ${place}: ${r} on ISO, ${hit.it.tag} on ${hit.pid.pidNo}` : `Add slope ${r} on ${place}, ${no}`, description: `${isoRef} ghi FALL ${r}${where === line ? '' : ` ở branch tới ${where}`}. P&ID ${its} ${hit ? `ghi ${hit.it.tag}` : 'không ghi slope ở đoạn này'}. Chốt slope theo Drain Philosophy rồi sửa bản vẽ sai.` },
        });
      }

      /* Reducer */
      const count = new Map<string, { n: number; spot?: IsoSpot }>();
      for (const r of sh.bom.filter((b) => b.cat === 'FITTINGS' && /REDUCER/.test(b.desc.toUpperCase()))) {
        const m = r.ns.match(/^([\d /]+?)\s*x\s*([\d /]+)$/);
        if (!m || size1(m[2]) < 2) continue;
        const k = `${num(size1(m[1]))}x${num(size1(m[2]))}`;
        const c = count.get(k) ?? { n: 0, spot: spots.find((s) => s.refs.includes(r.pt)) };
        c.n += Number(r.qty) || 1;
        count.set(k, c);
      }
      const drawn = pidOn([lk], (i) => i.kind === 'REDUCER').map((h) => ({ ...h, k: h.it.tag.split('x').map((v) => num(size1(v))).join('x') }));
      for (const [k, c] of count) {
        const hit = drawn.find((d) => d.k === k);
        const far = Boolean(hit && outside(hit));
        add({
          id: `R|${k}`,
          group: 'Reducer',
          name: `Reducer ${k.split('x').map((v) => `${v}"`).join(' x ')}`,
          state: hit && !far ? 'OK' : 'NOTE',
          isoText: `${c.n} cái`,
          pidText: hit ? 'có' : '',
          ...onIso(c.spot),
          ...(hit ? onPid(hit) : atLine),
          why: far ? 'P&ID chỉ vẽ reducer cỡ này ở phần ngoài nét tô của gói. Xem lại chỗ đổi pipe size' : hit ? undefined : 'Không thấy reducer này trên line ở P&ID. Xem lại chỗ đổi pipe size',
        });
      }
    } else if (main)
      add({ id: TEXT_ONLY, group: 'Open end', name: 'Open end, slope, reducer, tie-in: chưa so', state: 'NOTE', isoText: 'có trên bản vẽ', pidText: 'mới đọc được chữ', ...atLine, why: main.map.tried ? 'App không lần theo được nét vẽ của tờ P&ID này. So các chỗ này bằng mắt trên hai bản vẽ' : 'Gói nhận qua file không kèm nét vẽ P&ID. Nạp file PDF gốc của gói để so đủ' });
    bySheet.set(sh.isoDrawing, out);
  }

  /* Chiều ngược lại: có trên P&ID, trong phạm vi gói, mà không ISO nào vẽ */
  const extra: PidPair[] = [];
  const told = new Set<string>();
  const ownerOf = (no: string) => sheets.filter((s) => keyOf(s) === lineKeyOf(no));
  const pidRef = (pid: PidSummary) => `P&ID ${pid.pidNo}${pid.rev ? ` Rev ${pid.rev}` : ''}`;
  for (const { map, pid } of env.maps) {
    if (!map.traced) continue;
    for (const it of map.items) {
      if ((it.kind !== 'VALVE' && it.kind !== 'DEVICE') || usedTags.has(it.tag) || told.has(it.tag) || !it.line) continue;
      // Có tô phạm vi thì theo phạm vi; không tô thì theo các line có ISO trong gói
      const own = [it.line, it.to].filter((l): l is string => Boolean(l)).find((l) => isoLines.has(lineKeyOf(l)));
      if (map.marked ? !it.scope : !own) continue;
      const mine = own ?? it.line;
      // Thiết bị chỉ tính khi nằm trên ống hoặc có đường dẫn chỉ vào ống. Tag in gần ống có thể là của gói khác,
      // tín hiệu treo cạnh line thì ISO không vẽ
      if (it.kind === 'DEVICE' && !(it.mounted && (INLINE.test(it.tag) || GAUGE.test(it.tag)))) continue;
      told.add(it.tag);
      const doubt = !map.marked ? '. Chưa nhận ra phần tô của gói này trên P&ID: xem thiết bị này có thuộc gói không' : it.at ? '' : '. Chưa thấy ký hiệu valve này trên ống được tô: xem có thuộc gói không';
      extra.push({
        id: `P|${it.tag}`,
        group: it.kind === 'VALVE' ? 'Valve' : 'Instrument',
        name: it.tag,
        // Không biết chắc phạm vi gói thì line có thể còn đi tiếp sang gói khác
        state: doubt ? 'NOTE' : 'PID',
        iso: ownerOf(mine)[0]?.isoDrawing ?? '',
        isoText: '',
        pidText: [show(it.size), it.code, it.state, it.role ? ROLE_VI[it.role] : ''].filter(Boolean).join(' ') || 'có',
        ...onPid({ map, it }),
        why: `P&ID ${pidShort(pid.pidNo)} có trên line ${mine}, không thấy trên ISO nào của gói${doubt}`,
        punch: { title: `${it.tag} shown on ${pid.pidNo} line ${mine} but missing on ISO`, description: `${pidRef(pid)} có ${it.tag}. Không ISO nào của gói vẽ thiết bị này. Bổ sung ISO hoặc xác nhận nằm ngoài phạm vi gói.` },
      });
    }
    if (!map.marked) continue;

    /* Vent, drain, blind flange, spray nozzle, slope vẽ trên P&ID mà ISO của line đó không có */
    const lone = new Map<string, PidItem[]>();
    for (const it of map.items) {
      if (!it.scope || !it.line) continue;
      const k = lineKeyOf(it.line);
      const mine = ownerOf(it.line);
      if (!mine.length || !mine.every((s) => s.traced)) continue;
      if (it.kind === 'NOZZLE' && !nozzles.has(k)) lone.set(`NOZZLE|${k}`, [...(lone.get(`NOZZLE|${k}`) ?? []), it]);
      if (it.kind === 'SLOPE' && !sloped.has(k)) lone.set(`SLOPE|${k}|${it.tag}`, [it]);
      if ((it.kind === 'OPEN' || it.kind === 'CAP') && !usedCaps.has(it)) lone.set(`END|${it.at?.join()}`, [it]);
    }
    for (const [k, list] of lone) {
      const it = list[0];
      const mine = ownerOf(it.line!);
      const n = list.length;
      const what = it.kind === 'NOZZLE' ? `${n} spray nozzle` : it.kind === 'SLOPE' ? `Slope ${it.tag}` : it.role === 'V' ? 'Vent' : it.role === 'D' ? 'Drain' : 'Blind flange';
      extra.push({
        id: `Q|${map.page}|${k}`,
        group: it.kind === 'SLOPE' ? 'Slope' : 'Open end',
        name: `${what} trên line ${it.line}`,
        tag: it.line,
        state: 'PID',
        iso: mine[0].isoDrawing,
        isoText: '',
        pidText: what.toLowerCase(),
        ...onPid({ map, it }),
        why: `P&ID ${pidShort(pid.pidNo)} vẽ, không ISO nào của line này có`,
        punch: { title: `${what} shown on ${pid.pidNo} line ${it.line} but missing on ISO`, description: `${pidRef(pid)} vẽ ${what.toLowerCase()} trên line ${it.line}. ISO ${mine.map((s) => isoKey(s.isoDrawing)).join(', ')} không có. Bổ sung ISO hoặc sửa P&ID.` },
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
        group: 'Line',
        name: l.no,
        state: 'PID',
        iso: '',
        isoText: '',
        pidText: `tô trong phạm vi gói, ${pidShort(pid.pidNo)}`,
        page: map.page,
        pidBox: l.box,
        why: 'P&ID tô line này trong phạm vi gói nhưng gói không kèm tờ ISO nào của nó',
        punch: { title: `ISO of line ${l.no} is missing in the test pack`, description: `${pidRef(pid)} tô line ${l.no} trong phạm vi gói. Bổ sung ISO vào gói hoặc sửa phạm vi tô.` },
      });
    }
  for (const p of extra) if (p.iso) bySheet.get(p.iso)?.push(p);
  return { bySheet, extra: extra.filter((p) => !p.iso), traced };
}
