/**
 * Tra chéo một chữ bất kỳ trên ISO, P&ID hay bảng biểu: đó là gì, tài liệu khác ghi thế nào, có khớp không.
 */
import { BAND_RULE, bandOf, serviceOfLine } from '@/data/colour-codes';
import { getTexts } from '@/lib/db';
import { PackContext, flangeFacts, isoKey, lineRecord, shortLine, torqueText } from '@/lib/iso-checks';
import { IsoSheet, IsoSpot, LOCK_TEXT, Tok, lockStateOf } from '@/lib/iso-parser';
import { PageTokens } from '@/lib/page-text';
import { SpecVerdict, VALVE_CODE_RE, classOfLine, explainValveCode } from '@/lib/piping-class';
import { fieldChecks } from '@/lib/spec-check';
import { findSupport, spsHasLine } from '@/lib/sps';
import { PipeSupportRecord, TestPackData } from '@/types/qc';

export type StdDoc = 'SUP' | 'PMS';

export interface LookupLink {
  label: string;
  page?: number;
  query?: string;
  iso?: string;
  spot?: string;
  std?: { doc: StdDoc; page: number };
  /** trang nằm trong gói khác trên máy */
  packId?: string;
}

export interface LookupResult {
  title: string;
  kind: string;
  facts: [string, string][];
  verdicts: SpecVerdict[];
  links: LookupLink[];
  /** nơi khác trong gói cũng ghi chữ này */
  seen: LookupLink[];
}

export interface LookupEnv {
  pack: TestPackData;
  sheets: IsoSheet[];
  ctx: PackContext;
  texts: PageTokens[];
}

let cache: { id: string; at: string; texts: Promise<PageTokens[]> } | null = null;

export function packTexts(pack: TestPackData): Promise<PageTokens[]> {
  if (cache?.id !== pack.id || cache.at !== pack.parsedAt) cache = { id: pack.id, at: pack.parsedAt, texts: getTexts(pack.id) };
  return cache.texts;
}

export const flat = (s: string) => s.toUpperCase().replace(/[\s"“”-]/g, '');

const PAGE_NAME: Record<string, string> = {
  COVER: 'Bìa',
  P01_A: 'P01-A',
  P02_A: 'P02-A',
  P03_A: 'P03-A',
  P04_A: 'P04-A',
  P05_A: 'P05-A',
  P05_A_BOLT: 'P-05A siết bolt',
  LINE_LIST: 'Line list',
  PID: 'P&ID',
  ISO: 'ISO',
  SUPPORT_SPS: 'Bản vẽ SPS',
  SUPPORT_STD: 'Support schedule',
  OTHER: 'Trang khác',
};

function pageLabel(pack: TestPackData, page: number): string {
  const e = pack.pageIndex.find((x) => x.pageNumber === page);
  if (!e) return `Trang ${page}`;
  const d = e.drawingNo ?? '';
  const no = e.category === 'ISO' ? isoKey(d) : e.category === 'PID' ? d.replace(/^.*-MPC-/, '') : e.category === 'SUPPORT_SPS' ? d : '';
  return `${PAGE_NAME[e.category] ?? 'Trang'} ${no || `tr. ${page}`}`.trim();
}

/** Các trang khác cùng ghi chữ này. Bỏ chữ quá ngắn vì trùng ngẫu nhiên. */
function occurrences(env: LookupEnv, text: string, skip: number): LookupLink[] {
  const q = flat(text).replace(/^CPPT/, '');
  if (q.length < 5) return [];
  const out: LookupLink[] = [];
  for (const p of env.texts) {
    if (p.page === skip) continue;
    const n = p.t.filter((t) => flat(t[0]).includes(q)).length;
    if (!n) continue;
    const iso = env.sheets.find((s) => s.page === p.page);
    const spot = iso?.spots.find((s) => s.tag && flat(s.tag).includes(q));
    out.push({ label: `${pageLabel(env.pack, p.page)}${n > 1 ? ` (${n} chỗ)` : ''}`, page: p.page, query: text, iso: iso?.isoDrawing, spot: spot?.id });
  }
  return out;
}

/** Special piping codes, legend P&ID PQ-CPPT-PRO-PID-MPC-00002-00 */
const SPECIAL: Record<string, string> = {
  SPBS: 'Basket strainer',
  SPCC: 'Corrosion coupon',
  SPCP: 'Corrosion probe',
  SPFN: 'Flame arrestor',
  SPKY: 'Valve interlock',
  SPHN: 'Hose connector',
  SPHO: 'Hose',
  SPIP: 'Injection quill point / chemical injection quill',
  SPNP: 'Temporary strainer',
  SPSC: 'Sample connection point',
  SPSG: 'Sight glass',
  SPSM: 'Static mixer',
  SPBN: 'Bird / bug screen',
  SPDR: 'Drip ring',
  SPTB: 'Barred tee',
  SPSV: 'Air release valve / combination valve',
  SPSX: 'Silencer',
  SPTR: 'Liquid drain trap',
  SPTS: 'T-type strainer',
  SPTV: 'Special type of valve',
  SPYS: 'Y-type strainer',
};

/** P&ID in chữ và số của tag thành hai dòng trong vòng tròn: SPHN trên, 8009 dưới */
export function wholeTag(toks: Tok[], t: Tok): string {
  const cx = (k: Tok) => k.x + (Math.abs(k.a) < 45 ? k.w / 2 : 0);
  const near = (re: RegExp, dir: 1 | -1) =>
    toks
      .filter((k) => k !== t && re.test(k.s) && Math.abs(k.a - t.a) < 4 && Math.abs(cx(k) - cx(t)) < 9 && (k.y - t.y) * dir > 2 && (k.y - t.y) * dir < 26)
      .sort((a, b) => Math.abs(a.y - t.y) - Math.abs(b.y - t.y))[0];
  if (/^\d{3,5}[A-Z]?$/.test(t.s)) {
    const up = near(/^[A-Z]{2,5}$/, -1);
    if (up) return `${up.s}-${t.s}`;
  }
  if (/^[A-Z]{2,5}$/.test(t.s) && !/^(CSO|CSC|NC|NO|LO|LC)$/.test(t.s)) {
    const down = near(/^\d{3,5}[A-Z]?$/, 1);
    if (down) return `${t.s}-${down.s}`;
  }
  return t.s;
}

/** Nội dung của "NOTE 8" đánh số trong cột ghi chú của chính trang đó */
function noteText(toks: Tok[], n: string): string {
  const head = toks.find((t) => /^(GENERAL )?NOTES?:?$/.test(t.s) && !/GENERAL/.test(t.s)) ?? toks.find((t) => /NOTES/.test(t.s));
  const nums = toks.filter((t) => /^\d{1,2}[.)]$/.test(t.s) && (!head || Math.abs(t.x - head.x) < 30));
  const own = nums.find((t) => parseInt(t.s, 10) === Number(n));
  if (!own) return '';
  const next = nums.filter((t) => t.y > own.y + 2).sort((a, b) => a.y - b.y)[0];
  return toks
    .filter((t) => t !== own && t.x > own.x && t.x < own.x + 520 && t.y > own.y - 3 && t.y < (next ? next.y - 3 : own.y + 40))
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((t) => t.s)
    .join(' ');
}

const empty = (title: string, kind: string): LookupResult => ({ title, kind, facts: [], verdicts: [], links: [], seen: [] });

function aboutLine(env: LookupEnv, raw: string): LookupResult {
  const { ctx, pack, sheets } = env;
  const short = shortLine(raw);
  // Khoá so sánh bỏ hết khoảng trắng; khi hiện trả lại 1 1/2"
  const r = empty((short || raw).replace(/^(\d)(\d\/\d)/, '$1 $2'), 'Số line');
  const rec = lineRecord(short, ctx);
  const cls = classOfLine(short || raw);
  const spec = ctx.std.pms?.classes[cls];
  const mine = sheets.filter((s) => shortLine(s.lineNo) === short);
  if (rec) {
    r.verdicts.push({ level: 'OK', text: 'Có trong line list của gói' });
    r.facts.push(
      ['Từ', rec.from],
      ['Đến', rec.to],
      ['Áp suất thiết kế / thử', `${rec.designPressureBarg ?? '?'} / ${rec.testPressureBarg ?? '?'} barg, ${rec.testMedium}, ${rec.testDuration}`],
      ['Nhiệt độ thiết kế', `${rec.designTempMinC ?? '?'} … ${rec.designTempMaxC ?? '?'} °C`],
      ['Wall thickness', rec.wallThickness],
      ['Bảo ôn', rec.insulation || 'Không'],
      ['Mã sơn', rec.paintingCode]
    );
    r.links.push({ label: 'Mở line list', page: rec.sourcePage, query: rec.lineNo });
    if (rec.pipeSpec && cls && rec.pipeSpec !== cls) r.verdicts.push({ level: 'NG', text: `Số line ghi class ${cls}, cột spec trong line list ghi ${rec.pipeSpec}` });
  } else r.verdicts.push({ level: 'WARN', text: 'Line này không có trong line list của gói', detail: 'Có thể là line kế bên, nằm ngoài phạm vi gói thử.' });
  if (mine.length) {
    const spools = pack.spools.filter((s) => s.spoolNo.includes(short)).length;
    r.facts.push(['ISO', mine.map((s) => isoKey(s.isoDrawing)).join(', ')], ['Spool ở P01-A', String(spools)]);
    for (const s of mine.slice(0, 8)) r.links.push({ label: `ISO ${isoKey(s.isoDrawing)}`, iso: s.isoDrawing });
  } else if (rec) r.verdicts.push({ level: 'NG', text: 'Line có trong line list nhưng gói không có ISO nào' });
  if (spec) {
    r.facts.push([`Class ${cls}`, `${spec.material}; ${spec.service}; tới ${spec.maxBarg} barg`]);
    r.links.push({ label: `Class ${cls} trong PMS`, std: { doc: 'PMS', page: spec.pages[0] } });
  }
  const svc = serviceOfLine(short);
  const band = svc && bandOf(svc.code, svc.size);
  if (band) r.facts.push(['Băng màu', band.colours.length ? `${band.service}: ${band.colours.map((c) => `${c.vi} RAL ${c.ral}`).join(' + ')}, rộng ${band.width} mm` : `${band.service}: không quy định`]);
  return r;
}

function aboutValve(env: LookupEnv, tag: string): LookupResult {
  const { ctx, sheets, pack } = env;
  const bare = tag.replace(/^CPPT-/, '');
  const r = empty(bare, 'Valve');
  const type = ctx.valveTypes.get(bare);
  const pid = ctx.pidLocks.get(bare);
  const on = sheets.flatMap((s) => s.spots.filter((q) => q.tag?.replace(/^CPPT-/, '') === bare).map((q) => ({ s, q })));
  if (type) r.facts.push(['Loại trên P&ID', `${type.code} – ${explainValveCode(type.code)}`]);
  if (pid) r.facts.push(['Trạng thái trên P&ID', `${pid.state} – ${LOCK_TEXT[pid.state] ?? ''}`]);
  for (const { s, q } of on) {
    const row = q.refs.map((n) => s.bom.find((b) => b.pt === n)).find((b) => b?.cat === 'VALVES');
    const code = row?.desc.toUpperCase().match(VALVE_CODE_RE)?.[0];
    const state = lockStateOf(q);
    if (row) r.facts.push([`Vật tư ISO ${isoKey(s.isoDrawing)}`, `${row.desc} (${row.ns}")`]);
    if (code && type) r.verdicts.push(code === type.code ? { level: 'OK', text: `Loại valve khớp: ${code}` } : { level: 'NG', text: `ISO ghi loại ${code}, P&ID ghi ${type.code}` });
    if (state && pid) r.verdicts.push(state === pid.state ? { level: 'OK', text: `Trạng thái khớp: ${state}` } : { level: 'NG', text: `ISO ghi ${state}, P&ID ghi ${pid.state}` });
    r.links.push({ label: `Tới valve trên ISO ${isoKey(s.isoDrawing)}`, iso: s.isoDrawing, spot: q.id });
  }
  if (!on.length) r.verdicts.push({ level: 'WARN', text: 'Không có trên ISO nào của gói', detail: 'Valve nằm ngoài phạm vi gói thử, hoặc ISO thiếu tag.' });
  const p = pack.pids.find((x) => x.lockingValves.some((v) => v.tag === bare) || x.valveTypes?.some((v) => v.tag === bare) || x.delugeValves.some((v) => v.replace(/\s/g, '-') === bare));
  if (p) r.links.push({ label: `P&ID ${p.pidNo.replace(/^.*-MPC-/, '')}`, page: p.sourcePage, query: bare });
  else if (on.length) r.verdicts.push({ level: 'WARN', text: 'Không thấy tag này trên P&ID kèm gói' });
  return r;
}

export function spsFacts(rec: PipeSupportRecord): [string, string][] {
  const d = rec.sps;
  if (!d) return [];
  return ([
    ['Bản vẽ', `${d.drawingNo} Rev ${d.rev || '?'}`],
    ['Pipe trên support', d.lines.map((l) => l.line).join('; ')],
    ['Cao độ', d.levels.join(', ')],
    ['Gắn vào', d.existing.join(', ')],
  ] as [string, string][]).filter(([, v]) => v);
}

function aboutSupport(env: LookupEnv, tag: string): LookupResult {
  const { ctx, sheets, pack } = env;
  const r = empty(tag, 'Support');
  const near = findSupport(ctx.supports, tag);
  const far = near ? undefined : ctx.far?.get(tag);
  const rec = near ?? far?.rec;
  const on = sheets.flatMap((s) => s.spots.filter((q) => q.kind === 'SUPPORT' && q.tag === tag).map((q) => ({ s, q })));
  if (rec) {
    const f = rec.frame;
    if (!rec.sps) r.facts.push(['Frame', rec.supportCode]);
    if (rec.memberSizes.length) r.facts.push(['Steel', rec.memberSizes.join(' · ')]);
    if (f) r.facts.push(['L / L1 / H / H1', [f.L, f.L1, f.H, f.H1].map((x) => x ?? '–').join(' / ')]);
    if (rec.datum) r.facts.push(['Toạ độ', `E ${rec.datum.east} · N ${rec.datum.north} · EL ${rec.datum.vertical}`]);
    if (rec.orientation) r.facts.push(['Nhìn về hướng', rec.orientation]);
    if (rec.weldTarget) r.facts.push(['Hàn vào', rec.weldTarget]);
    if (rec.remarks) r.facts.push(['Ghi chú', rec.remarks]);
    if (rec.sps) {
      r.facts.push(...spsFacts(rec));
      r.kind = 'Support đặc biệt (SPS)';
    }
    if (far) r.verdicts.push({ level: 'WARN', text: `Gói này không kèm tờ SPS, app lấy từ gói ${far.packNo}` });
    r.links.push({ label: rec.category === 'STD' ? 'Dòng trong Support schedule' : 'Mở bản vẽ SPS', page: rec.sourcePage, query: rec.category === 'STD' ? tag : undefined, packId: far?.packId });
    const std = rec.supportCode.match(/SP-\d+/)?.[0];
    const page = std && ctx.std.sup?.index[std]?.pages[0];
    if (page) r.links.push({ label: `Bản vẽ chuẩn ${std}`, std: { doc: 'SUP', page } });
  } else if (pack.supportPages?.[tag]) r.links.push({ label: 'Mở bản vẽ support', page: pack.supportPages[tag], query: tag });
  else r.verdicts.push({ level: /-ANC-/.test(tag) ? 'INFO' : 'WARN', text: /-ANC-/.test(tag) ? 'Loại ANC gắn thẳng vào kết cấu có sẵn, không có frame riêng' : 'Gói không kèm bản vẽ của support này' });
  for (const { s, q } of on) {
    r.links.push({ label: `Tới support trên ISO ${isoKey(s.isoDrawing)}`, iso: s.isoDrawing, spot: q.id });
    const listed = rec?.sps ? spsHasLine(rec.sps, s.lineNo) : undefined;
    if (rec?.sps)
      r.verdicts.push(
        listed === false
          ? { level: 'WARN', text: `Tờ SPS không ghi line ${shortLine(s.lineNo)} của ISO ${isoKey(s.isoDrawing)}`, detail: 'Hỏi nhà thầu support này có tính cho pipe của ISO không.' }
          : { level: 'OK', text: `Tờ SPS có ghi line của ISO ${isoKey(s.isoDrawing)}` }
      );
    else if (rec?.lineNo && !rec.lineNo.includes(shortLine(s.lineNo))) r.verdicts.push({ level: 'NG', text: `Support schedule ghi cho line ${shortLine(rec.lineNo)}, ISO là ${shortLine(s.lineNo)}` });
    else if (rec) r.verdicts.push({ level: 'OK', text: `Line khớp giữa ISO ${isoKey(s.isoDrawing)} và bản vẽ support` });
  }
  if (!on.length) r.verdicts.push({ level: 'NG', text: 'Có trong hồ sơ support nhưng không thấy trên ISO nào của gói' });
  return r;
}

function aboutFlange(env: LookupEnv, sheet: IsoSheet, spot: IsoSpot): LookupResult {
  const f = flangeFacts(spot, sheet, env.ctx);
  const r = empty(`${isoKey(sheet.isoDrawing)}-${spot.tag}`, 'Flange');
  r.facts.push(['Size, rating', [f.sizeText, f.rating, f.facing].filter(Boolean).join(' ')], ['Lực siết', torqueText(f)]);
  r.verdicts.push(f.record ? { level: 'OK', text: `Có trong bảng P-05A: ${f.record.sizeClassType}` } : { level: 'NG', text: 'Không có trong bảng P-05A' });
  r.links.push({ label: 'Tới flange trên ISO', iso: sheet.isoDrawing, spot: spot.id });
  if (f.record) r.links.push({ label: 'Bảng P-05A', page: f.record.sourcePage, query: f.record.uniqueTag });
  return r;
}

/** page: trang đang mở; toks: toàn bộ chữ trên trang đó */
export function lookup(env: LookupEnv, page: number, toks: Tok[], hit: Tok): LookupResult {
  const { pack, sheets, ctx } = env;
  const text = wholeTag(toks, hit).trim();
  const here = sheets.find((s) => s.page === page);
  const cat = pack.pageIndex.find((x) => x.pageNumber === page)?.category;
  const done = (r: LookupResult, q = text): LookupResult => ({ ...r, facts: r.facts.filter(([, v]) => v), seen: occurrences(env, q, page) });

  const field = here?.fields?.find((f) => hit.x >= f.box[0] - 1 && hit.x <= f.box[2] + 1 && Math.abs(hit.y - f.box[3]) < 3 && f.value === hit.s);
  if (field && here) {
    const r = empty(field.value, field.label);
    r.verdicts = fieldChecks(here, ctx).filter((v) => v.key === field.key);
    const line = lineRecord(here.lineNo, ctx);
    if (line) r.links.push({ label: 'Mở line list', page: line.sourcePage, query: line.lineNo });
    if (!r.verdicts.length) r.verdicts.push({ level: 'INFO', text: 'Line list của gói không có cột này để so' });
    return r;
  }

  const support = text.match(/XP[A-Z0-9]{2,5}-(?:STD|SPS|ANC)-\d+(?:[.-]\d+)?/)?.[0];
  if (support) return done(aboutSupport(env, support), support);

  if (/"-[A-Z]{1,4}-\d{3,}-[A-Z]/.test(text.replace(/\s/g, ''))) {
    const r = aboutLine(env, text.replace(/\s/g, ''));
    const spool = text.replace(/\s/g, '').match(/^P[A-Z0-9]{3,6}-.*-\d{2}[A-Z]?$/)?.[0];
    if (spool) {
      const p01 = pack.spools.find((s) => s.spoolNo === spool);
      const on = sheets.find((s) => s.spools.some((q) => q.spool === spool));
      r.title = spool;
      r.kind = 'Spool';
      r.verdicts.unshift(p01 ? { level: 'OK', text: `Có trong P01-A, ISO ${isoKey(p01.isoDrawing)} Rev ${p01.isoRev}` } : { level: 'NG', text: 'Spool không có trong P01-A' });
      if (on) r.links.unshift({ label: `Tới spool trên ISO ${isoKey(on.isoDrawing)}`, iso: on.isoDrawing, spot: `SP-${spool}` });
    }
    return done(r, spool ?? shortLine(text));
  }

  const valve = text.match(/\b(?:CPPT-)?(VBI|VNI|VGL|VB|VW|VG|VC|VN|VD|DV|SDV|ESDV|BDV|XV|FCV|PCV|LCV|MOV|PSV|SPSV)-\d{3,5}[A-Z]?\b/)?.[0];
  const typeOnly = text.match(VALVE_CODE_RE)?.[0];
  if (valve && !(typeOnly && typeOnly === text)) return done(aboutValve(env, valve), valve.replace(/^CPPT-/, ''));
  if (typeOnly) {
    // Bấm vào mã loại trên P&ID: tìm tag van sát bên
    const near = pack.pids.find((p) => p.sourcePage === page)?.valveTypes?.filter((v) => v.code === typeOnly).map((v) => ({ v, d: Math.hypot(v.x - hit.x, v.y - hit.y) })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 40) return done(aboutValve(env, near.v.tag), near.v.tag);
    const r = empty(typeOnly, 'Mã loại valve');
    r.facts.push(['Nghĩa', explainValveCode(typeOnly)]);
    const classes = Object.values(ctx.std.pms?.classes ?? {}).filter((c) => c.rows.some((q) => q.code === typeOnly));
    if (classes.length) {
      const q = classes[0].rows.find((x) => x.code === typeOnly)!;
      r.facts.push(['Mô tả', q.desc], ['Size', `${q.nps}"`], ['Dùng cho class', classes.map((c) => c.code).join(', ')]);
      r.links.push({ label: 'Trang trong PMS', std: { doc: 'PMS', page: q.page } });
    } else if (ctx.std.pms) r.verdicts.push({ level: 'NG', text: 'Mã này không có trong class nào của PMS' });
    return done(r);
  }

  const iso = text.match(/PQ-[A-Z0-9]+-PIP-ISO-[A-Z0-9-]+-SD-\d{4}/)?.[0] ?? (/^\d{5}-\d{2}$/.test(text) ? text : undefined);
  if (iso) {
    const s = sheets.find((x) => x.isoDrawing === iso || isoKey(x.isoDrawing) === iso);
    const r = empty(isoKey(iso), 'Số bản vẽ ISO');
    if (s) {
      const p01 = pack.spools.find((q) => isoKey(q.isoDrawing) === isoKey(iso));
      r.facts.push(['Line', s.lineNo], ['Rev', s.rev]);
      if (p01) r.verdicts.push(p01.isoRev === s.rev ? { level: 'OK', text: `Rev ${s.rev} khớp P01-A` } : { level: 'NG', text: `Bản vẽ Rev ${s.rev}, P01-A ghi ${p01.isoRev}` });
      if (s.page !== page) r.links.push({ label: 'Mở ISO này', iso: s.isoDrawing });
    } else r.verdicts.push({ level: 'WARN', text: 'ISO này không nằm trong gói' });
    return done(r, isoKey(iso));
  }

  const dwg = text.match(/PQ-[A-Z0-9]+-[A-Z]{3}-PID-[A-Z]{3}-\d{5}-\d{2}/)?.[0];
  if (dwg) {
    const p = pack.pids.find((x) => x.pidNo === dwg);
    const r = empty(dwg, 'Số P&ID');
    if (p) {
      r.facts.push(['Rev', p.rev], ['Tên', p.title]);
      if (p.sourcePage !== page) r.links.push({ label: 'Mở P&ID', page: p.sourcePage });
      const other = pack.spools.find((s) => s.pidNo.includes(dwg) && s.pidRev && p.rev && !s.pidRev.includes(p.rev));
      if (other) r.verdicts.push({ level: 'NG', text: `P01-A ghi P&ID Rev ${other.pidRev}, bản kèm gói là ${p.rev}` });
      else r.verdicts.push({ level: 'OK', text: 'P&ID có kèm trong gói' });
    } else r.verdicts.push({ level: 'WARN', text: 'P&ID này không kèm trong gói' });
    return done(r);
  }

  const flj = text.match(/^(?:(\d{4,6}-\d{2})-)?(FL[JG]-\d+[A-Z]?(?:-\d+)?)$/);
  if (flj) {
    const s = flj[1] ? sheets.find((x) => isoKey(x.isoDrawing) === flj[1]) : here;
    const spot = s?.spots.find((q) => q.tag === flj[2]);
    if (s && spot) return done(aboutFlange(env, s, spot), `${isoKey(s.isoDrawing)}-${flj[2]}`);
  }

  const note = text.match(/^\(?NOTES?\s*(\d{1,2}(?:\s*[,&]\s*\d{1,2})*)\)?$/i);
  if (note) {
    const r = empty(text, 'Ghi chú trên bản vẽ');
    for (const n of note[1].split(/[,&]/).map((s) => s.trim())) r.facts.push([`Note ${n}`, noteText(toks, n) || 'Không tìm thấy nội dung trên trang này']);
    return r;
  }

  const lock = text.match(/^\(?(CSO|CSC|LO|LC|NO|NC)\)?$/)?.[1];
  if (lock) {
    const r = empty(lock, 'Trạng thái valve');
    r.facts.push(['Nghĩa', LOCK_TEXT[lock]]);
    const v = pack.pids.find((p) => p.sourcePage === page)?.lockingValves.filter((q) => q.x !== undefined).map((q) => ({ q, d: Math.hypot(q.x! - hit.x, q.y! - hit.y) })).sort((a, b) => a.d - b.d)[0];
    if (v && v.d < 45) {
      const more = aboutValve(env, v.q.tag);
      return done({ ...more, facts: [['Nghĩa', `${lock}: ${LOCK_TEXT[lock]}`], ...more.facts] }, v.q.tag);
    }
    return r;
  }

  const tag = text.match(/^(?:CPPT-)?([A-Z]{2,5})-?(\d{3,5}[A-Z]?)$/);
  if (tag) {
    const bare = `${tag[1]}-${tag[2]}`;
    const r = empty(bare, 'Equipment, instrument');
    const on = sheets.flatMap((s) => s.spots.filter((q) => q.tag?.replace(/^CPPT-/, '').startsWith(bare)).map((q) => ({ s, q })));
    for (const { s, q } of on) r.links.push({ label: `Tới vị trí trên ISO ${isoKey(s.isoDrawing)}`, iso: s.isoDrawing, spot: q.id });
    const inBom = sheets.flatMap((s) => s.bom.filter((b) => flat(`${b.desc}${b.code}`).includes(flat(bare))).map((b) => `${isoKey(s.isoDrawing)} PT ${b.pt}: ${b.desc}`));
    if (inBom.length) r.facts.push(['Bảng vật tư ISO', inBom.slice(0, 3).join('; ')]);
    if (SPECIAL[tag[1]]) r.facts.unshift(['Loại', `${SPECIAL[tag[1]]} (legend P&ID 00002-00)`]);
    if (on.length || inBom.length) r.verdicts.push({ level: 'OK', text: 'Có trên ISO của gói' });
    else if (tag[1] === 'SPKY') r.verdicts.push({ level: 'INFO', text: 'Khoá gắn trên valve ILO, ILC, không phải item nằm trên pipe' });
    else r.verdicts.push({ level: 'WARN', text: 'Không thấy trên ISO nào của gói', detail: 'Có thể nằm ngoài phạm vi gói thử.' });
    return done(r, bare);
  }

  if (here) {
    const piece = text.match(/^<[\d.]+>$/)?.[0];
    const cut = here.cuts.find((c) => c.piece === piece) ?? here.cuts.find((c) => c.length === text);
    if (cut) {
      const r = empty(`Pipe ${cut.piece}`, piece ? 'Cut pipe length' : 'Chiều dài trùng một cut pipe');
      r.facts.push(['Dài', `${cut.length} mm`], ['Size', `${cut.ns}"`], ['Vật liệu', cut.material], ['Spool', cut.spool]);
      const spot = here.spots.find((s) => s.piece === cut.piece);
      if (spot) r.links.push({ label: 'Tới pipe trên hình', iso: here.isoDrawing, spot: spot.id });
      return r;
    }
    const joint = hit.x > here.w * 0.7 && /^\d{1,3}[A-Z]?$/.test(text) ? here.joints.find((j) => j.no === text) : undefined;
    if (joint) {
      const r = empty(`Joint ${joint.no}`, 'Joint table');
      r.facts.push(['Loại', `${joint.type} – ${joint.desc}`], ['Spool', joint.spool]);
      const spot = here.spots.find((s) => s.kind === 'JOINT' && s.tag === joint.no);
      r.verdicts.push(spot ? { level: 'OK', text: 'Có trên hình' } : { level: 'NG', text: 'Có trong bảng nhưng không thấy trên hình' });
      if (spot) r.links.push({ label: 'Tới joint trên hình', iso: here.isoDrawing, spot: spot.id });
      return r;
    }
    if (/^\d{2,5}$/.test(text)) {
      const r = empty(`${text} mm`, 'Kích thước trên bản vẽ');
      r.facts.push(['Cách kiểm', 'Đo tại chỗ từ tâm tới tâm hoặc từ flange, theo đường kích thước trên hình.']);
      return r;
    }
  }

  const coord = text.match(/^(E|N|EL)\s*\+?\s*(\d{4,6})$/);
  if (coord) {
    const r = empty(text, 'Toạ độ (mm)');
    const v = Number(coord[2]);
    const key = coord[1] === 'E' ? 'east' : coord[1] === 'N' ? 'north' : 'vertical';
    const near = pack.supports.filter((s) => s.datum && Math.abs(s.datum[key] - v) <= 10).slice(0, 4);
    if (near.length) r.facts.push(['Support cùng toạ độ', near.map((s) => s.tag).join(', ')]);
    r.facts.push(['Gốc toạ độ', 'Trục B và 1 của CPP là N 100000, E 100000; EL tính từ LAT']);
    return done(r, text);
  }

  const size = text.match(/^(\d+\/\d+|\d+(?:\s\d+\/\d+)?)"\s*(?:x|NS|$)/i);
  if (size) {
    const r = empty(text, 'Nominal pipe size');
    if (cat === 'PID') r.facts.push(['Cách kiểm', 'So với size ghi trong số line và bảng vật tư ISO tương ứng.']);
    return r;
  }

  const r = done(empty(text, 'Chữ trên bản vẽ'));
  if (!r.seen.length) r.verdicts.push({ level: 'INFO', text: 'Không thấy chữ này ở trang nào khác trong gói' });
  return r;
}

export { BAND_RULE };
