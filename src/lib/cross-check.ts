/**
 * Đối chiếu chéo hồ sơ trong một gói Test Pack: ISO ↔ P-05A ↔ BOM ↔ P&ID ↔ P01-A ↔ Support schedule.
 * Kết quả là nghi vấn hồ sơ để chủ đầu tư hỏi nhà thầu, không phải kết luận lỗi thi công.
 */
import { FarSupport, findSupport, lineKey, spsHasLine } from '@/lib/sps';
import { BomRow, IsoSheet, IsoSpot, lockStateOf } from '@/lib/iso-parser';
import { NO_STD, StdLibrary } from '@/lib/db';
import { PackContext, faceClash, flangeFacts, inch, isoKey } from '@/lib/iso-checks';
import { PidCompare, PidPair, isBad, pairClause } from '@/lib/pid-compare';
import { fieldChecks, specGroups } from '@/lib/spec-check';
import { TestPackData } from '@/types/qc';

export type FindingLevel = 'ERROR' | 'CONFIRM';

export interface Finding {
  id: string;
  level: FindingLevel;
  group: 'Flange' | 'Vật tư ISO' | 'Bolt' | 'Valve' | 'Support' | 'Spool / Rev' | 'Joint' | 'Áp suất' | 'P&ID' | 'Line list' | 'Test limit';
  title: string;
  detail: string;
  clause: string;
  page: number;
  iso?: string;
  spotId?: string;
  /** trang hồ sơ thứ hai để mở đối chiếu */
  otherPage?: number;
  /** cặp ISO và P&ID để mở màn hình so hai bản vẽ */
  pair?: string;
}

export function buildContext(pack: TestPackData, std: StdLibrary = NO_STD, far?: Map<string, FarSupport>): PackContext {
  const pidLocks: PackContext['pidLocks'] = new Map();
  for (const p of pack.pids) for (const v of p.lockingValves) if (!pidLocks.has(v.tag)) pidLocks.set(v.tag, { state: v.state, pidNo: p.pidNo });
  const valveTypes: PackContext['valveTypes'] = new Map();
  for (const p of pack.pids) for (const v of p.valveTypes ?? []) if (!valveTypes.has(v.tag)) valveTypes.set(v.tag, { code: v.code, pidNo: p.pidNo, page: p.sourcePage });
  return {
    valveTypes,
    lines: new Map(pack.lineList.map((l) => [l.lineNo, l])),
    std,
    flanges: pack.flanges,
    supports: new Map(pack.supports.map((s) => [s.tag, s])),
    far,
    pidLocks,
    isA12: pack.cover.pipeSpecs.includes('A12') || pack.isos.some((i) => /-A12/.test(i.lineNo)),
  };
}

interface SheetFindings {
  out: Finding[];
  flj: string[];
}
const cache = new WeakMap<PackContext, WeakMap<IsoSheet, SheetFindings>>();

/** Đối chiếu một tờ ISO. Tờ nào không đổi thì dùng lại kết quả cũ */
function checkSheet(pack: TestPackData, sh: IsoSheet, ctx: PackContext): SheetFindings {
  let mine = cache.get(ctx);
  if (!mine) cache.set(ctx, (mine = new WeakMap()));
  const hit = mine.get(sh);
  if (hit) return hit;
  const out: Finding[] = [];
  const seenFlj = new Set<string>();
  {
    const key = isoKey(sh.isoDrawing);
    const row = (n: number): BomRow | undefined => sh.bom.find((r) => r.pt === n);
    /** ngoài cờ đỏ do gói test khác kiểm nên không báo ở đây; đếm số lượng theo bảng vật tư thì vẫn tính cả tờ */
    const mine = sh.spots.filter((s) => !s.out);
    const add = (f: Omit<Finding, 'page' | 'iso'> & { page?: number }) => out.push({ page: sh.page, iso: sh.isoDrawing, ...f, id: `${key}|${f.id}` });

    /* --- Flange: ISO ↔ P-05A --- */
    for (const s of mine.filter((q) => q.kind === 'FLANGE' && q.tag)) {
      const facts = flangeFacts(s, sh, ctx);
      const tag = `${key}-${s.tag}`;
      seenFlj.add(tag);
      const rec = facts.record;
      if (!rec) {
        if (pack.flanges.length)
          add({ id: `fl-miss-${s.id}`, level: 'ERROR', group: 'Flange', title: `${tag} thiếu trong bảng P-05A`, detail: `ISO có ${s.tag} (${facts.sizeText || '?'}) nhưng Bolt tightening completion summary không liệt kê.`, clause: 'P02-A 1.07', spotId: s.id });
        continue;
      }
      if (facts.size && rec.sizeInch && Math.abs(inch(rec.sizeInch) - facts.size) > 0.01)
        add({
          id: `fl-size-${s.id}`,
          level: 'ERROR',
          group: 'Flange',
          title: `${tag}: P-05A ghi ${rec.sizeInch}", ISO là ${facts.sizeText}`,
          detail: `Callout ISO ${s.lines[0]} → gasket/flange ${facts.sizeText}. P-05A ghi ${rec.sizeClassType}. Sai size sẽ kéo theo sai lực siết.`,
          clause: 'P02-A 1.07 / P05-A 2.01',
          spotId: s.id,
          otherPage: rec.sourcePage,
        });
      if (rec.facing === 'UNKNOWN')
        add({ id: `fl-face-${s.id}`, level: 'CONFIRM', group: 'Flange', title: `${tag}: P-05A thiếu loại flange`, detail: `P-05A ghi "${rec.sizeClassType}", chưa có FF/RF/RTJ. ISO: ${facts.pairing || 'không rõ'}.`, clause: 'P02-A 1.07', spotId: s.id, otherPage: rec.sourcePage });
      else if (faceClash(facts))
        add({ id: `fl-facing-${s.id}`, level: 'ERROR', group: 'Flange', title: `${tag}: P-05A ghi ${rec.facing}, bảng ISO là ${facts.facing}`, detail: `Kiểm lại loại flange và gasket: ${s.lines[0]}.`, clause: 'P02-A 1.06', spotId: s.id, otherPage: rec.sourcePage });
    }

    /* --- Vật tư ISO: số lượng ↔ số lần vẽ --- */
    for (const r of !sh.traced ? [] : sh.bom.filter((q) => q.cat === 'FLANGES' || q.cat === 'GASKETS')) {
      const n = sh.spots.filter((s) => s.refs.includes(r.pt) && (s.kind === 'FLANGE' || s.kind === 'ITEM')).length;
      if (/^\d+$/.test(r.qty) && n !== Number(r.qty))
        add({ id: `qty-${r.pt}`, level: 'CONFIRM', group: 'Vật tư ISO', title: `${key}: PT ${r.pt} – ISO ghi ${r.qty}, trên hình ${n}`, detail: `${r.desc.slice(0, 90)} (${r.ns}")`, clause: 'P02-A 1.06' });
    }
    if (!ctx.std.pms && sh.bom.some((r) => /GASKET.*SPW|SPIRAL/.test(r.desc.toUpperCase())) && sh.bom.some((r) => r.cat === 'FLANGES' && /;FF;/.test(r.desc)))
      add({ id: 'spw', level: 'CONFIRM', group: 'Vật tư ISO', title: `${key}: ISO có cả gasket SPW RF và flange FF`, detail: 'Xác nhận gasket SPW chỉ lắp vào cặp flange RF, không lắp vào flange GRE FF.', clause: 'P02-A 1.06', spotId: sh.spots.find((s) => s.kind === 'FLANGE' && s.refs.some((n) => /SPW|SPIRAL/.test(row(n)?.desc.toUpperCase() ?? '')))?.id });
    for (const r of sh.bom.filter((q) => /ORIFICE/.test(q.desc) && /\bRF\b/.test(q.desc)))
      if (sh.bom.some((q) => q.cat === 'FLANGES' && inch(q.ns) === inch(r.ns) && /;FF;/.test(q.desc)))
        add({ id: `ro-${r.pt}`, level: 'CONFIRM', group: 'Vật tư ISO', title: `${key}: RO mặt RF nằm giữa hai flange FF`, detail: `${r.desc.replace(/[.\s]+$/, '')}, size ${r.ns}". PMS Note 40: mối RF/FF dùng gasket Flat Ring. Lực siết theo bảng KUKIL INNTOT. Xác nhận mặt flange và loại gasket với Engineering.`, clause: 'P05-A 2.09', spotId: sh.spots.find((s) => s.refs.includes(r.pt))?.id });

    /* --- Bulong: số cái mỗi mối ↔ tiêu chuẩn flange --- */
    for (const r of sh.bom.filter((q) => q.cat === 'BOLTS')) {
      const users = sh.spots.filter((s) => s.kind === 'FLANGE' && s.refs.includes(r.pt));
      if (!users.length) {
        add({ id: `bolt-unused-${r.pt}`, level: 'CONFIRM', group: 'Bolt', title: `${key}: B${r.pt} không gắn với flange joint nào trên hình`, detail: `${r.desc.slice(0, 80)} · QTY ${r.qty}`, clause: 'P02-A 1.06' });
        continue;
      }
      const per = Number(r.qty) / users.length;
      const facts = flangeFacts(users[0], sh, ctx);
      if (facts.std && Number.isFinite(per) && per !== facts.std.numBolts)
        add({ id: `bolt-n-${r.pt}`, level: 'CONFIRM', group: 'Bolt', title: `${key}: B${r.pt} chia ra ${+per.toFixed(1)} bolt mỗi joint, chuẩn ${facts.std.numBolts}`, detail: `ISO ghi ${r.qty} bộ cho ${users.length} joint ${facts.sizeText} ${facts.rating || '150#'} (${users.map((u) => u.tag ?? u.lines[0]).join(', ')}).`, clause: 'P02-A 1.06', spotId: users[0].id });
      if (facts.std && r.ns && Math.abs(inch(r.ns) - facts.std.boltSizeDecimal) > 0.01)
        add({ id: `bolt-d-${r.pt}`, level: 'CONFIRM', group: 'Bolt', title: `${key}: B${r.pt} đường kính ${r.ns}", chuẩn ${facts.std.boltSize}`, detail: `Flange joint ${facts.sizeText} ${facts.rating || '150#'}.`, clause: 'P02-A 1.06', spotId: users[0].id });
    }

    /* --- Van: trạng thái khoá ISO ↔ P&ID --- */
    for (const s of mine.filter((q) => q.kind === 'VALVE' && q.tag)) {
      const iso = lockStateOf(s);
      const pid = ctx.pidLocks.get(s.tag!.replace(/^CPPT-/, ''));
      if (iso && pid && iso !== pid.state)
        add({ id: `lock-${s.id}`, level: 'ERROR', group: 'Valve', title: `${s.tag}: ISO ghi ${iso}, P&ID ghi ${pid.state}`, detail: `P&ID ${pid.pidNo}. Phải chốt trạng thái đúng trước khi ký P05-A 2.08.`, clause: 'P05-A 2.08', spotId: s.id, otherPage: pack.pids.find((p) => p.pidNo === pid.pidNo)?.sourcePage });
      if (!s.refs.length)
        add({ id: `v-bom-${s.id}`, level: 'CONFIRM', group: 'Valve', title: `${s.tag} có trên hình nhưng không có trong bảng vật tư ISO`, detail: `Callout: ${s.lines.join(' / ')}. Xác nhận phạm vi cấp hàng.`, clause: 'P02-A 1.01', spotId: s.id });
    }

    /* --- Support --- */
    const known = pack.supportPages ?? {};
    const lostSup = mine
      .filter((q) => q.kind === 'SUPPORT' && /-(STD|SPS)-/.test(q.tag ?? ''))
      .filter((s) => !known[s.tag!] && !known[s.tag!.replace(/[.-]\d+$/, '')] && !ctx.supports.has(s.tag!));
    const strangers = new Set<string>();
    for (const s of mine) {
      const rec = s.kind === 'SUPPORT' && /-SPS-/.test(s.tag ?? '') ? findSupport(ctx.supports, s.tag) : undefined;
      if (!rec?.sps || strangers.has(rec.tag) || spsHasLine(rec.sps, sh.lineNo) !== false) continue;
      strangers.add(rec.tag);
      add({
        id: `sps-${rec.tag}`,
        level: 'CONFIRM',
        group: 'Support',
        title: `${key}: tờ ${rec.tag} không ghi line ${lineKey(sh.lineNo)}`,
        detail: `Bản vẽ SPS liệt kê: ${rec.sps.lines.map((l) => l.line).join(', ')}. Xác nhận support này có tính cho pipe của ISO không.`,
        clause: 'P02-A 2.07',
        spotId: s.id,
        otherPage: rec.sourcePage,
      });
    }
    if (Object.keys(known).length && lostSup.length)
      add({
        id: 'sup',
        level: 'CONFIRM',
        group: 'Support',
        title: `${key}: ${new Set(lostSup.map((s) => s.tag)).size} support không có bản vẽ trong gói`,
        detail: [...new Set(lostSup.map((s) => s.tag))].join(', '),
        clause: 'P02-A 2.07',
        spotId: lostSup[0].id,
      });

    /* --- Loại support ↔ tài liệu chuẩn 00003-00 --- */
    const told = new Set<string>();
    for (const s of mine)
      for (const g of s.kind === 'SUPPORT' ? specGroups(s, sh, ctx) : [])
        for (const v of g.list) {
          if (v.level !== 'NG' && v.level !== 'WARN') continue;
          const k = `${g.pt}|${v.text}`;
          if (told.has(k)) continue;
          told.add(k);
          add({
            id: `spec-${s.id}-${g.pt}-${told.size}`,
            level: v.level === 'NG' ? 'ERROR' : 'CONFIRM',
            group: 'Support',
            title: `${key}${s.tag ? ` ${s.tag}` : ''}: ${v.text}`,
            detail: [g.name, v.detail].filter(Boolean).join('. '),
            clause: 'P02-A 2.07 / P05-A 2.10',
            spotId: s.id,
          });
        }

    /* --- Khung tên ISO ↔ line list --- */
    for (const f of fieldChecks(sh, ctx))
      if (f.level === 'NG') add({ id: `field-${f.key}`, level: 'ERROR', group: 'Line list', title: `${key}: ${f.text}`, detail: f.detail ?? '', clause: 'P02-A 1.01', otherPage: f.page });

    /* --- Mối nối --- */
    const drawn = new Set(sh.spots.filter((s) => s.kind === 'JOINT').map((s) => s.tag));
    const lost = sh.joints.filter((j) => !drawn.has(j.no));
    if (lost.length)
      add({ id: 'joint', level: 'CONFIRM', group: 'Joint', title: `${key}: ${lost.length} joint có trong bảng nhưng không thấy trên hình`, detail: `Joint ${lost.map((j) => j.no).join(', ')}.`, clause: 'P02-A 1.02' });

    /* --- Phạm vi thử: vệt tô và cờ đỏ --- */
    if (sh.unclear?.length)
      add({ id: 'limit', level: 'CONFIRM', group: 'Test limit', title: `${key}: có pipe không tô phạm vi thử mà không có cờ đỏ`, detail: 'Hỏi lại ranh giới gói test ở đoạn này. App vẫn tính các vị trí ở đó vào gói để không sót.', clause: 'P02-A 1.01' });

    /* --- Áp suất --- */
    if (sh.testPressure && pack.cover.testPressureBarg && Math.abs(Number(sh.testPressure) - pack.cover.testPressureBarg) > 0.05)
      add({ id: 'press', level: 'ERROR', group: 'Áp suất', title: `${key}: áp suất thử trên ISO ${sh.testPressure} barg, gói ghi ${pack.cover.testPressureBarg} barg`, detail: 'Phải thống nhất trước khi tăng áp.', clause: 'P02-A 2.09' });
  }

  const got = { out, flj: [...seenFlj] };
  mine.set(sh, got);
  return got;
}

/** Đối chiếu trước theo từng lát ngắn cho gói lớn */
export async function warmChecks(pack: TestPackData, sheets: IsoSheet[], ctx: PackContext, dead: () => boolean): Promise<boolean> {
  let t = performance.now();
  for (const sh of sheets) {
    if (performance.now() - t > 12) {
      await new Promise((r) => setTimeout(r));
      if (dead()) return false;
      t = performance.now();
    }
    checkSheet(pack, sh, ctx);
  }
  return !dead();
}


/** Chỗ ISO và P&ID không giống nhau */
function pairFinding(p: PidPair, sheet?: IsoSheet): Finding {
  const key = sheet ? `${isoKey(sheet.isoDrawing)}: ` : '';
  const says = p.state === 'ISO' ? ' có trên ISO, thiếu trên P&ID' : p.state === 'PID' ? ' có trên P&ID, thiếu trên ISO' : `: ${p.why ?? 'ISO và P&ID khác nhau'}`;
  return {
    id: `pid|${p.id}`,
    level: 'ERROR',
    group: 'P&ID',
    title: `${key}${p.name}${says}`,
    detail: [p.isoText && `ISO: ${p.isoText}`, p.pidText && `P&ID: ${p.pidText}`, p.state !== 'DIFF' && p.why].filter(Boolean).join('. '),
    clause: `P02-A ${pairClause(p, 'P02')} / P05-A ${pairClause(p, 'P05')}`,
    page: sheet?.page ?? p.page ?? 0,
    iso: sheet?.isoDrawing,
    spotId: p.spot,
    otherPage: p.page,
    pair: p.id,
  };
}

export function crossCheck(pack: TestPackData, sheets: IsoSheet[], ctx: PackContext = buildContext(pack), cmp?: PidCompare): Finding[] {
  const out: Finding[] = [];
  const seenFlj = new Set<string>();
  for (const sh of sheets) {
    const got = checkSheet(pack, sh, ctx);
    out.push(...got.out);
    for (const f of got.flj) seenFlj.add(f);
  }

  /* --- P-05A có mối mà ISO không vẽ --- */
  if (sheets.length) {
    const pageOf = new Map(sheets.map((s) => [isoKey(s.isoDrawing), s.page]));
    for (const f of pack.flanges)
      if (f.uniqueTag && !seenFlj.has(f.uniqueTag))
        out.push({ id: `p05a|${f.uniqueTag}`, level: 'ERROR', group: 'Flange', title: `${f.uniqueTag} có ở P-05A nhưng không thấy trên ISO`, detail: `P-05A: ${f.sizeClassType || 'không ghi size'}.`, clause: 'P02-A 1.07', page: pageOf.get(f.uniqueTag.replace(/-FLJ.*$/, '')) ?? f.sourcePage, iso: f.isoDrawing, otherPage: f.sourcePage });
  }

  /* --- Spool & revision: ISO ↔ P01-A --- */
  const p01 = new Map(pack.spools.map((s) => [s.spoolNo, s]));
  const p01Rev = new Map<string, string>();
  for (const s of pack.spools) if (s.isoDrawing) p01Rev.set(isoKey(s.isoDrawing), s.isoRev);
  if (p01.size) {
    for (const sh of sheets) {
      const key = isoKey(sh.isoDrawing);
      const rev = p01Rev.get(key);
      if (rev && sh.rev && rev !== sh.rev)
        out.push({ id: `${key}|rev`, level: 'ERROR', group: 'Spool / Rev', title: `${key}: P01-A ghi Rev ${rev}, bản vẽ kèm là ${sh.rev}`, detail: 'Danh mục P01-A phải khớp revision bản vẽ mới nhất.', clause: 'P02-A 1.01 / P05-A 1.01', page: sh.page, iso: sh.isoDrawing });
      const missing = sh.spools.filter((s) => !p01.has(s.spool)).map((s) => s.spool);
      if (missing.length)
        out.push({ id: `${key}|spool`, level: 'CONFIRM', group: 'Spool / Rev', title: `${key}: ${missing.length} spool không có trong P01-A`, detail: missing.join(', '), clause: 'P02-A 1.01', page: sh.page, iso: sh.isoDrawing });
    }
  }
  /* --- ISO ↔ P&ID --- */
  let list = out;
  if (cmp?.bySheet.size) {
    // Trạng thái khoá của van đã nằm trong phần so P&ID, không báo hai lần
    list = out.filter((f) => !/\|lock-/.test(f.id));
    for (const sh of sheets) for (const p of cmp.bySheet.get(sh.isoDrawing) ?? []) if (isBad(p)) list.push(pairFinding(p, sh));
    for (const p of cmp.extra) if (isBad(p)) list.push(pairFinding(p));
  }
  const order: Record<FindingLevel, number> = { ERROR: 0, CONFIRM: 1 };
  return list.sort((a, b) => order[a.level] - order[b.level] || a.group.localeCompare(b.group) || a.page - b.page);
}

export function findingsForSpot(all: Finding[], sheet: IsoSheet, spot: IsoSpot): Finding[] {
  return all.filter((f) => f.iso === sheet.isoDrawing && f.spotId === spot.id);
}
