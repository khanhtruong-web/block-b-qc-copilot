/**
 * Gom các mục kiểm của một vị trí thành ba, bốn dòng để kiểm nhanh ngoài công trường.
 * Mỗi dòng một dấu đạt, một dấu lỗi; bên dưới vẫn ghi đủ từng mục như form P02-A, P05-A nên báo cáo không đổi.
 * Bấm lỗi thì chọn sai ở đâu và có sẵn câu punch tiếng Anh.
 */
import { boltColour } from '@/data/colour-codes';
import type { SpotMark } from '@/lib/db';
import { MaterialLine, PackContext, Phase, SpotCheck, Verdict, checksFor, flangeFacts, isoKey, materialLines, shortName, supportItems } from '@/lib/iso-checks';
import { IsoSheet, IsoSpot, lockStateOf } from '@/lib/iso-parser';
import { findSupport } from '@/lib/sps';
import { familyOf } from '@/lib/support-standard';

export interface BomDetail {
  pt: number;
  section: 'FABRICATION' | 'ERECTION';
  desc: string;
  code: string;
  ns: string;
  qty: string;
  here: string;
  wt: string;
  borrowedFrom?: string;
}

export interface Fact {
  /** ký hiệu in trên bản vẽ: F8, G13, B18, S6 */
  code?: string;
  text: string;
  /** màu bulong */
  hex?: string;
  strong?: boolean;
  /** phân loại màu rõ ràng ngoài công trường */
  tone?: 'BOM' | 'SPEC' | 'WARN' | 'DANGER' | 'INFO';
  /** thông tin BOM gốc trên ISO để đối chiếu trực tiếp */
  bom?: BomDetail;
}

export interface RowPart {
  id: string;
  /** chữ trên nút chọn chỗ sai */
  chip: string;
  /** phần sau tên vị trí trong tiêu đề punch */
  fail: string;
  /** đúng thì phải thế nào */
  need?: string;
}

export interface QuickRow {
  key: string;
  clause: string;
  text: string;
  facts: Fact[];
  parts: RowPart[];
  critical: boolean;
  ref?: string;
}

const FAIL: Record<string, [string, string]> = {
  colour: ['Màu bolt', 'stud bolt colour not as per spec'],
  washer: ['Thiếu washer', 'flat washers missing'],
  face: ['Lệch, hở flange', 'flange misaligned or gasket off-centre'],
  thread: ['Thread dư', 'stud bolt thread projection not enough'],
  torque: ['Lực siết', 'bolt tightening not completed or not recorded'],
  tag: ['Tag', 'tag missing or incorrect'],
  nocover: ['Đã bọc cover', 'flange cover installed before leak test, to be removed'],
  newgasket: ['Dùng lại gasket cũ', 'old gasket reused, new gasket required'],
  perm: ['Bolt tạm hoặc thiếu', 'temporary or missing bolts'],
  cover: ['Thiếu cover', 'fire protection flange cover not installed'],
  visual: ['Visual không đạt', 'joint visual defect'],
  trace: ['Thiếu hồ sơ bonding', 'bonding traceability record missing'],
  nde: ['Thiếu hồ sơ NDE', 'NDE and weld map record missing'],
  leak: ['Rò rỉ, hư hại', 'leak or damage found after hydrotest'],
  fp: ['Keo chống cháy', 'fire protection coating at joint missing or too thin'],
  intact: ['Hư hại', 'damaged after hydrotest'],
  type: ['Sai loại, vị trí, hướng', 'type, location or orientation not as per ISO'],
  complete: ['Sai loại, thiếu bộ phận', 'type not as per ISO or parts missing'],
  note: ['Chưa làm note ISO', 'ISO note not followed'],
  clamp: ['Thiếu liner', 'clamp liner missing'],
  temp: ['Còn support tạm', 'temporary support not replaced before hydrotest'],
  notemp: ['Còn support tạm', 'temporary support, wood block or rope not removed'],
  weld: ['Weld', 'weld incomplete or not accepted'],
  paint: ['Sơn', 'touch-up painting not completed'],
  gag: ['Gag', 'spring support gag not as required'],
  pad: ['Liner pad', 'liner pad missing or not covering the pipe in the clamp'],
  saddle: ['Blank saddle', 'blank saddle missing or gap to clamp out of 0-3 mm'],
  shoeweld: ['Shoe chưa hàn', 'shoe not welded to supporting steel'],
  shoefree: ['Shoe bị hàn, bị kẹt', 'shoe welded or not free to slide'],
  bolt: ['Bolt clamp', 'clamp bolts missing or loose'],
  framebolt: ['Bolt frame', 'frame bolts missing or over-tightened'],
  contact: ['Đế bị kênh', 'support base not in full contact'],
  gap: ['Khe hở', 'gap not as per standard'],
  topgap: ['Khe hở', 'gap above pipe not as per standard'],
  slide: ['Khe slide', 'sliding gap not as per standard'],
  guide: ['Guide', 'guide missing or not as per standard'],
  liner: ['Liner', 'liner missing'],
  strip: ['Liner strip', 'liner strip under pipe missing'],
  grip: ['U-bolt', 'U-bolt not gripping the pipe or I-Rod missing'],
  sheath: ['Neoprene sheath', 'U-bolt neoprene sheath missing'],
  nuts: ['Nut', 'double nuts missing or thread projection not enough'],
  irod: ['I-Rod', 'I-Rod missing'],
  edge: ['Cách mép', 'edge distance not as per standard'],
  set: ['Thiếu bộ', 'set incomplete'],
  vent: ['Vent hole', 'weep hole not sealed as required'],
  plate: ['Liner plate', 'liner plate wrong type or displaced'],
  brace: ['Bracing', 'bracing not as per standard'],
  pos: ['Trạng thái valve', 'valve position not as required for hydrotest'],
  lock: ['Trạng thái valve', 'valve status not as per P&ID'],
  vtype: ['Sai loại valve', 'wrong valve type, size or rating'],
  flow: ['Sai flow direction', 'installed against flow direction'],
  spindle: ['Handwheel, lever', 'handwheel or lever orientation not as per ISO'],
  out: ['Chưa tháo', 'not removed before hydrotest'],
  plug: ['Chưa bịt kín', 'open ends not blinded'],
  log: ['Chưa ghi sổ', 'not recorded in the temporary item log'],
  in: ['Chưa lắp lại', 'not reinstated or wrong flow direction'],
  gasket: ['Gasket cũ', 'new gasket not used at reinstatement'],
  blind: ['Blind flange', 'blind flange or spade missing or wrong rating'],
  red: ['Vật tư tạm chưa đánh dấu', 'temporary items not painted red or not tagged'],
  gone: ['Còn blind tạm', 'temporary blind or spade not removed'],
  fit: ['Sai loại, sai hướng', 'fitting type, angle or orientation not as per ISO'],
  pipe: ['Sai pipe, hư hại', 'wrong pipe or surface damage'],
  band: ['Băng màu', 'colour band missing or incorrect'],
  iso: ['Chưa cô lập', 'branch not isolated from the test'],
  alt: ['Thiếu hồ sơ', 'alternative test record missing'],
  pen: ['Chạm mép thép', 'penetration location not as per ISO or pipe touching steel'],
  collar: ['Collar', 'penetration collar missing or not sealed'],
  cont: ['Nối sai', 'tie-in line or coordinates not as per ISO'],
  slope: ['Sai slope', 'slope not as per ISO'],
  drain: ['Còn nước', 'test water not drained'],
  rev: ['Chưa sửa theo Rev', 'work not updated to latest ISO revision'],
  spool: ['Sai spool', 'spool number or assembly sequence not as per ISO'],
};

/** Câu gọn thay cho câu đầy đủ của các mục kẹp, đế hay gặp */
const SHORT: Record<string, string> = {
  pad: 'Liner pad 3 mm ôm hết pipe trong clamp, kim loại không chạm pipe',
  saddle: 'Blank saddle dán hai phía clamp, khe 0–3 mm',
  shoeweld: 'Shoe ĐÃ HÀN vào thép đỡ, 6 mm kín chu vi',
  shoefree: 'Shoe KHÔNG HÀN, trượt được trên thép đỡ',
  bolt: 'Đủ bolt clamp, đã siết',
  framebolt: 'Frame bắt bolt vào flange, không ép nứt flange',
  contact: 'Đế frame nằm phẳng, không chèn tạm',
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function matPart(m: MaterialLine): RowPart {
  const need = `${m.letter} as per ISO: ${m.row.desc}${m.row.ns ? ` (${m.row.ns}")` : ''}`;
  const c = m.row.cat;
  if (c === 'FLANGES') return { id: m.id, chip: `Sai flange ${m.letter}`, fail: `wrong flange ${m.letter}`, need };
  if (c === 'GASKETS') return { id: m.id, chip: `Sai gasket ${m.letter}`, fail: `wrong gasket ${m.letter}`, need };
  if (c === 'BOLTS') return { id: m.id, chip: `Sai bolt ${m.letter}`, fail: `wrong stud bolts ${m.letter}`, need };
  if (c === 'SUPPORTS') return { id: m.id, chip: `Sai mã ${m.letter}`, fail: `wrong support component ${m.letter}`, need };
  return { id: m.id, chip: 'Khác vật tư ISO', fail: 'item not as per ISO', need };
}

function checkPart(c: SpotCheck): RowPart {
  const f = FAIL[c.id] ?? FAIL[c.id.replace(/\d+$/, '')] ?? [`Mục ${c.clause}`, `does not comply with ${c.clause}`];
  return { id: c.id, chip: f[0], fail: f[1], need: [c.text, c.expect].filter(Boolean).join('. ') };
}

function matFact(m: MaterialLine, borrowedFrom?: string): Fact {
  const bolts = m.row.cat === 'BOLTS';
  const hue = bolts ? boltColour(m.row.desc) : undefined;
  const noWasher = bolts && m.look.includes('ISO không ghi washer');
  const look = m.look
    .filter((x) => x !== 'ISO không ghi washer' && !/^Nut /.test(x))
    .map((x) => x.replace(/^(Dài|Dày|Có|Phủ|Body)/, (w) => w.toLowerCase()))
    .slice(0, bolts ? 2 : 3);
  return {
    code: m.letter || `PT ${m.row.pt}`,
    text: [
      bolts ? `Stud bolt ${m.here.replace(' bộ', '')} × ${m.row.ns}"` : `${m.name}${m.row.ns ? ` ${m.row.ns}"` : ''}`,
      [
        ...look,
        hue ? `màu ${hue.vi.toLowerCase()} (RAL ${hue.ral})` : '',
        noWasher ? 'ISO không ghi washer' : '',
      ]
        .filter(Boolean)
        .join(' · '),
    ]
      .filter(Boolean)
      .join(' · '),
    hex: hue?.hex,
    tone: 'BOM',
    bom: {
      pt: m.row.pt,
      section: m.row.section,
      desc: m.row.desc,
      code: m.row.code,
      ns: m.row.ns,
      qty: m.row.qty,
      here: m.here,
      wt: m.row.wt,
      borrowedFrom,
    },
  };
}

interface Slot {
  key: string;
  text: string;
  /** id mục kiểm gom vào dòng này; MAT là mọi dòng vật tư chưa có chỗ */
  ids: string[];
  mats?: (m: MaterialLine) => boolean;
  facts?: Fact[];
}

/** Cờ đỏ là chỗ gói test kết thúc: nói rõ phía ngoài cờ là gì, ai kiểm */
function limitFacts(spot: IsoSpot, sheet: IsoSheet): Fact[] {
  const m = spot.mate ? sheet.spots.find((s) => s.id === spot.mate) : undefined;
  const name = m && (pureTag(m.tag) || m.title);
  return [
    { text: 'Gói test này kết thúc tại cờ đỏ', strong: true, tone: 'SPEC' },
    ...(m?.out ? [{ text: `Từ ${name} trở ra do gói test khác kiểm`, tone: 'INFO' as const }] : []),
    ...(m?.gate === 2 ? [{ text: `${name} nằm giữa 2 cờ: không thử cùng gói, vẫn kiểm khi reinstatement và so với P&ID`, tone: 'INFO' as const }] : []),
    ...(m?.gate === 1 ? [{ text: `${name} gắn ngay sau cờ: tháo hoặc cô lập khi thử, kiểm khi reinstatement và so với P&ID`, tone: 'INFO' as const }] : []),
  ];
}

const gateFact = (spot: IsoSpot): Fact[] =>
  spot.gate ? [{ text: spot.gate === 2 ? 'Nằm giữa 2 cờ đỏ: không thử áp cùng gói, kiểm khi reinstatement và so với P&ID' : 'Nằm ngay sau cờ đỏ: không thử áp cùng gói, kiểm khi reinstatement và so với P&ID', tone: 'INFO' }] : [];

const store = new WeakMap<PackContext, WeakMap<IsoSpot, Partial<Record<Phase, QuickRow[]>>>>();

export function rowsFor(spot: IsoSpot, sheet: IsoSheet, phase: Phase, ctx: PackContext): QuickRow[] {
  let byCtx = store.get(ctx);
  if (!byCtx) store.set(ctx, (byCtx = new WeakMap()));
  let mine = byCtx.get(spot);
  if (!mine) byCtx.set(spot, (mine = {}));
  return (mine[phase] ??= build(spot, sheet, phase, ctx));
}

function build(spot: IsoSpot, sheet: IsoSheet, phase: Phase, ctx: PackContext): QuickRow[] {
  const p02 = phase === 'P02';
  const mats = materialLines(spot, sheet, ctx);
  const checks = checksFor(spot, sheet, phase, ctx);
  const get = (id: string) => checks.find((c) => c.id === id);
  const has = (id: string) => Boolean(get(id));
  const isBolt = (m: MaterialLine) => m.row.cat === 'BOLTS';
  const slots: Slot[] = [];

  if (spot.kind === 'FLANGE') {
    const f = flangeFacts(spot, sheet, ctx);
    const t = f.torque;
    const borrowedIds = new Set(spot.mate ? mats.filter((m) => !spot.refs.includes(m.row.pt)).map((m) => m.id) : []);
    const mateSpot = spot.mate ? sheet.spots.find((s) => s.id === spot.mate) : undefined;
    const mateLabel = mateSpot ? (mateSpot.tag ?? mateSpot.title) : undefined;
    const toMatFact = (m: MaterialLine) => matFact(m, borrowedIds.has(m.id) ? mateLabel : undefined);
    const force: Fact[] = [
      {
        text: t.nm !== undefined ? `${t.nm} Nm${t.max ? `, tối đa ${t.max} Nm` : ''}` : 'Lực siết theo hãng',
        strong: true,
        tone: 'SPEC',
      },
      ...(f.faceNote && f.ring ? [{ text: f.faceNote, tone: 'WARN' as const, strong: true }] : t.warn ? [{ text: t.warn, tone: 'DANGER' as const }] : []),
      ...(t.other && !t.warn ? [{ text: t.other.text, tone: 'WARN' as const }] : []),
      ...(t.proc.tableKind === 'RUBBER' && t.nm !== undefined ? [{ text: `Bảng KUKIL INNTOT, gasket cao su ${f.shore ?? 60} Shore A, siết không bôi trơn`, tone: 'INFO' as const }] : []),
      ...(t.initial && t.step ? [{ text: `Bắt đầu ${t.initial} Nm, mỗi bước thêm ${t.step} Nm`, tone: 'INFO' as const, strong: true }] : []),
      ...(t.tension ? [{ text: `Tensioner ${t.tension.tool}: P1 ${t.tension.p1}, P2 ${t.tension.p2} bar`, tone: 'SPEC' as const, strong: true }] : []),
      ...(t.nm === undefined && t.note ? [{ text: t.note, tone: 'WARN' as const }] : []),
      ...(spot.tag ? [{ text: `Tag ghi ${isoKey(sheet.isoDrawing)}-${spot.tag}`, tone: 'INFO' as const, strong: true }] : []),
    ];
    const faceFact: Fact[] = f.faceNote && !f.ring ? [{ text: f.faceNote, tone: 'WARN' }] : [];
    if (p02)
      slots.push(
        {
          key: 'mat',
          text: `Đúng ${mats.map((m) => (m.row.cat === 'FLANGES' ? 'flange' : m.row.cat === 'GASKETS' ? 'gasket' : 'bolt')).join(', ')}`,
          ids: ['colour', 'washer'],
          mats: () => true,
          facts: [
            ...mats.map(toMatFact),
            ...faceFact,
            ...(has('washer') ? [{ text: 'Flat washer ở cả hai phía (tránh ép vỡ flange GRE)', tone: 'WARN' as const, strong: true }] : []),
          ],
        },
        {
          key: 'fit',
          text: 'Flange song song, gasket đúng tâm, thread dư đủ',
          ids: ['face', 'thread'],
          facts: [
            ...(get('face')?.expect ? [{ text: get('face')!.expect!, tone: 'SPEC' as const }] : []),
            { text: 'Thread dư từ 6 mm hoặc 2 thread, lấy số lớn hơn', tone: 'INFO' as const },
          ],
        },
        { key: 'torque', text: 'Đã siết đủ lực, có tag, có trong Flange Database', ids: ['torque', 'torque2', 'tag'], facts: force },
        {
          key: 'cover',
          text: 'CHƯA bọc flange cover, để hở soi rò rỉ',
          ids: ['nocover'],
          facts: [{ text: 'Bắt buộc để hở flange để quan sát rò rỉ khi thử áp A12', tone: 'DANGER', strong: true }],
        }
      );
    else
      slots.push(
        { key: 'gasket', text: 'Mối đã mở khi thử áp thì phải thay gasket MỚI', ids: ['newgasket'], mats: (m) => m.row.cat === 'GASKETS', facts: [...mats.filter((m) => m.row.cat === 'GASKETS').map(toMatFact), ...faceFact] },
        { key: 'bolts', text: 'Đủ bolt đúng loại, hết bolt tạm sơn đỏ', ids: ['perm', 'colour'], mats: () => true, facts: mats.filter((m) => m.row.cat !== 'GASKETS').map(toMatFact) },
        { key: 'torque', text: 'Siết cuối đủ lực, có trong bảng P-05A, còn tag', ids: ['torque', 'torque2', 'tag'], facts: force },
        {
          key: 'cover',
          text: 'Đã lắp flange cover chống cháy',
          ids: ['cover'],
          facts: [{ text: 'Chỉ bọc Flange Cover sau khi thử áp đạt (50006-00 §6.4)', tone: 'WARN', strong: true }],
        }
      );
    if (f.std && f.boltsHere !== null && mats.some(isBolt)) {
      const targetSlot = slots.find((s) => s.facts?.some((x) => x.hex || x.code?.startsWith('B')));
      if (f.std.numBolts !== f.boltsHere) {
        targetSlot?.facts?.push({ text: `Flange chuẩn ${f.std.numBolts} bolt ${f.std.boltSize}, bảng ISO chia ra ${+f.boltsHere.toFixed(1)}`, strong: true, tone: 'DANGER' });
      } else {
        targetSlot?.facts?.push({ text: `Flange chuẩn ${f.std.numBolts} bolt ${f.std.boltSize}, khớp ISO`, tone: 'INFO' });
      }
    }
  } else if (spot.kind === 'SUPPORT') {
    const rec = findSupport(ctx.supports, spot.tag) ?? ctx.far?.get(spot.tag ?? '')?.rec;
    const first = get(p02 ? 'type' : 'complete');
    const note = get('note');
    const fam = checks.filter((c) => !['type', 'complete', 'note', 'temp', 'notemp', 'weld', 'paint', 'gag'].includes(c.id));
    const weld = get('weld');
    const famWeld = supportItems(spot, sheet).flatMap(({ item }) => (item ? (familyOf(item)?.checks ?? []) : [])).find((c) => c.id === 'weld');
    const supRows = supportItems(spot, sheet);
    const supMatIds = new Set(supRows.map((x) => `m${x.row.pt}`));
    const extraMats = mats.filter((m) => !supMatIds.has(m.id));
    slots.push(
      {
        key: 'type',
        text: p02 ? 'Đúng loại, đúng chỗ, đúng hướng' : 'Đúng loại, còn đủ, không hư hại',
        ids: ['type', 'complete', 'note'],
        mats: () => true,
        facts: [
          ...supRows.map(({ row, item }): Fact => ({
            code: `S${row.pt}`,
            text: [
              item?.raw ?? shortName(row),
              [item && familyOf(item)?.name.split(' – ').pop(), item?.h && `cao H ${item.h} mm`].filter(Boolean).join(' · '),
            ]
              .filter(Boolean)
              .join(' · '),
            tone: 'BOM',
            bom: { pt: row.pt, section: row.section, desc: row.desc, code: row.code, ns: row.ns, qty: row.qty, here: '1 cái', wt: row.wt },
          })),
          ...extraMats.map((m) => matFact(m)),
          ...(rec?.supportCode && !/Special/.test(rec.supportCode) ? [{ text: `Frame ${rec.supportCode}${rec.memberSizes.length ? `, ${rec.memberSizes.join(', ')}` : ''}`, tone: 'SPEC' as const }] : []),
          ...(rec?.sps ? [{ text: ['Frame làm riêng', ...rec.memberSizes, ...rec.sps.levels].join(', '), tone: 'SPEC' as const }, ...(rec.sps.existing.length ? [{ text: `Gắn vào ${rec.sps.existing.join(', ')}`, tone: 'INFO' as const }] : [])] : []),
          ...(rec?.datum ? [{ text: `E ${rec.datum.east}, N ${rec.datum.north}, EL ${rec.datum.vertical}${rec.weldTarget ? `, hàn vào ${rec.weldTarget}` : ''}`, tone: 'SPEC' as const }] : []),
          ...(first?.expect?.match(/hướng [^·]+/) ? [{ text: cap(first.expect.match(/hướng [^·]+/)![0].trim()), tone: 'SPEC' as const }] : []),
          ...(note?.expect ? [{ text: note.expect, strong: true, tone: 'WARN' as const }] : []),
        ],
      },
      {
        key: 'fam',
        text: 'Clamp, shoe, khe hở đúng chuẩn',
        ids: fam.map((c) => c.id),
        facts: fam.map((c) => ({
          text: SHORT[c.id] ?? [c.text, c.expect].filter(Boolean).join(': '),
          strong: /KHÔNG hàn|ĐÃ HÀN/.test(c.text),
          tone: /KHÔNG hàn/.test(c.text) ? 'DANGER' : /ĐÃ HÀN/.test(c.text) ? 'WARN' : 'INFO',
        })),
      },
      {
        key: 'weld',
        text: p02 ? 'Hàn xong, đạt visual, hết support tạm' : 'Hết support tạm, chèn gỗ; đã touch-up',
        ids: ['weld', 'temp', 'notemp', 'paint'],
        facts: [
          ...(famWeld && weld ? [{ text: famWeld.text, tone: (/KHÔNG hàn/.test(famWeld.text) ? 'DANGER' : 'INFO') as Fact['tone'] }] : []),
          ...(weld?.expect && rec?.sps ? [{ text: weld.expect, tone: 'INFO' as const }] : []),
        ],
      },
      { key: 'gag', text: get('gag')?.text ?? '', ids: ['gag'] }
    );
  } else if (spot.kind === 'VALVE') {
    const v = get('vtype');
    // "VB-105 – Ball valve · 2" · 150# · NI-AL-BR" → Ball valve VB-105, 2", 150#, NI-AL-BR
    const spec = v?.expect?.replace(/^(\S+) – ([^·]+?)(?= ·|$)/, '$2 $1').replace(/ · /g, ', ');
    const lead = get('pos') ?? get('lock');
    const flow = (get('tag') ?? get('flow'))?.expect;
    const turn = get('spindle')?.expect;
    slots.push(
      { key: 'pos', text: lead?.text ?? '', ids: ['pos', 'lock'], facts: lead?.expect && !/^Form P02-A/.test(lead.expect) ? [{ text: lead.expect, tone: 'SPEC', strong: true }] : [] },
      {
        key: 'type',
        text: 'Đúng valve, đúng tag, đúng flow direction',
        ids: ['vtype', 'tag', 'flow'],
        mats: () => true,
        facts: [
          ...(spec ? [{ text: spec, tone: 'SPEC' as const, strong: true }] : []),
          ...mats.map((m) => matFact(m)),
          ...(flow ? [{ text: flow, tone: 'WARN' as const, strong: true }] : []),
          ...gateFact(spot),
        ],
      },
      { key: 'turn', text: 'Handwheel, lever đúng hướng, thao tác được', ids: ['spindle'], facts: turn ? [{ text: turn.replace(/ · /g, ', '), tone: 'SPEC' }] : [] }
    );
  } else {
    // Các loại còn lại chỉ một dòng, các ý phụ nằm ngay dưới
    const [head, ...rest] = checks;
    slots.push({
      key: 'one',
      text: spot.kind === 'JOINT' && checks.length > 1 ? jointText(spot, checks, p02) : (head?.text ?? ''),
      ids: checks.map((c) => c.id),
      mats: () => true,
      facts: [
        ...(spot.kind === 'LIMIT' ? limitFacts(spot, sheet) : gateFact(spot)),
        ...mats.map((m) => matFact(m)),
        ...(head?.expect && !(spot.kind === 'ITEM' && mats.length) ? [{ text: head.expect, tone: (head.critical ? 'DANGER' : 'SPEC') as Fact['tone'] }] : []),
        ...(spot.kind === 'JOINT'
          ? rest.filter((c) => c.expect).map((c) => ({ text: c.expect!, strong: c.critical, tone: (c.critical ? 'DANGER' : 'WARN') as Fact['tone'] }))
          : rest.map((c) => ({ text: [c.text, c.expect].filter(Boolean).join(': '), strong: c.critical, tone: (c.critical ? 'DANGER' : 'INFO') as Fact['tone'] }))),
      ],
    });
  }

  const free = new Set(mats);
  const left = new Set(checks);
  const out: QuickRow[] = [];
  for (const s of slots) {
    const m = s.mats ? [...free].filter(s.mats) : [];
    const c = checks.filter((x) => s.ids.includes(x.id) && left.has(x)).sort((a, b) => s.ids.indexOf(a.id) - s.ids.indexOf(b.id));
    if (!m.length && !c.length) continue;
    m.forEach((x) => free.delete(x));
    c.forEach((x) => left.delete(x));
    out.push({
      key: s.key,
      clause: [...new Set([...c.map((x) => x.clause), ...(c.length ? [] : [p02 ? '1.06' : '2.03'])])].join(', '),
      text: s.text,
      facts: s.facts ?? [],
      // Hai mục cùng mã (hàn guide và hàn khung) chung một dấu
      parts: [...new Map([...m.map(matPart), ...c.map(checkPart)].map((x) => [x.id, x])).values()],
      critical: c.some((x) => x.critical),
      ref: [...new Set(c.map((x) => x.ref).filter(Boolean))].join('; ') || undefined,
    });
  }
  // Mục nào chưa xếp được chỗ thì vẫn hiện, không bao giờ giấu
  for (const c of left) out.push({ key: c.id, clause: c.clause, text: c.text, facts: c.expect ? [{ text: c.expect }] : [], parts: [checkPart(c)], critical: Boolean(c.critical), ref: c.ref });
  return out;
}

function jointText(spot: IsoSpot, checks: SpotCheck[], p02: boolean): string {
  const bond = checks.some((c) => c.id === 'trace' || c.id === 'fp');
  if (!p02) return bond ? 'Không rò rỉ, đã phủ keo chống cháy mép joint' : 'Không rò rỉ, không hư hại';
  return bond ? `Bonded joint ${spot.tag ?? ''} kín keo, không nứt, thẳng tâm, có hồ sơ bonding` : `Weld ${spot.tag ?? ''} đạt visual, có hồ sơ NDE`;
}

/** Kết quả của cả dòng */
export function rowVerdict(row: QuickRow, mark?: SpotMark): Verdict | 'PART' | undefined {
  let n = 0;
  let na = 0;
  for (const p of row.parts) {
    const v = mark?.c[p.id];
    if (v === 'NG') return 'NG';
    if (v) n++;
    if (v === 'NA') na++;
  }
  return !n ? undefined : n < row.parts.length ? 'PART' : na === n ? 'NA' : 'OK';
}

export interface Brief {
  title: string;
  /** callout in trên bản vẽ, để dò trên bản giấy */
  callout?: string;
  /** điều phải nhìn, một dòng */
  text: string;
  hex?: string;
}

/** Bỏ tiền tố giống nhau, giữ phần số để dò trên bản in: XPMZD-STD-93552 → STD-93552 */
export const pureTag = (tag?: string) => (tag ?? '').replace(/^CPPT-/, '').replace(/^X?P[A-Z]{3}-/, '');

/** Cờ đỏ gọi theo mối flange nó cắm vào, để dò được trên bản in */
function flagName(spot: IsoSpot, sheet: IsoSheet): string {
  const d = (s: IsoSpot) => Math.hypot(s.at![0] - spot.at![0], s.at![1] - spot.at![1]);
  const f = spot.at && sheet.spots.filter((s) => s.kind === 'FLANGE' && s.tag && s.at && d(s) < 20).sort((a, b) => d(a) - d(b))[0];
  return f ? `Cờ đỏ ${f.tag}` : 'Cờ đỏ';
}

/** Một dòng trong danh sách đi dọc ống */
export function briefOf(spot: IsoSpot, sheet: IsoSheet, phase: Phase, ctx: PackContext): Brief {
  const title = spot.kind === 'REMOVE' ? spot.title.replace(/^Tháo khi thử áp: (CPPT-)?/, 'Tháo ') : spot.kind === 'LIMIT' ? flagName(spot, sheet) : pureTag(spot.tag) || spot.title;
  if (spot.kind === 'FLANGE') {
    const f = flangeFacts(spot, sheet, ctx);
    const hue = f.bolt && boltColour(f.bolt.desc);
    return {
      title,
      callout: spot.lines.join(' ').trim(),
      text: [f.sizeText, f.boltsHere && f.bolt ? `${+f.boltsHere.toFixed(1)} × ${f.bolt.ns}"${hue ? ` ${hue.vi.toLowerCase()}` : ''}` : '', f.torque.nm !== undefined ? `${f.torque.nm} Nm` : 'lực theo hãng'].filter(Boolean).join(', '),
      hex: hue?.hex,
    };
  }
  if (spot.kind === 'SUPPORT') {
    const items = supportItems(spot, sheet).flatMap(({ item }) => (item ? [item] : []));
    const rec = findSupport(ctx.supports, spot.tag);
    const fam = items[0] && familyOf(items[0]);
    const weld = fam && { WELD: 'phải hàn shoe', FREE: 'KHÔNG hàn shoe', BOLT: 'bắt bolt', PIPE: 'hàn vào pipe', NONE: 'liner plate' }[fam.weld];
    const frame = rec?.sps ? `frame riêng ${rec.memberSizes.join(', ')}` : rec?.supportCode;
    return { title, text: [items.map((i) => i.raw).join(' + ') || frame, weld].filter(Boolean).join(', ') || 'Đối chiếu bản vẽ support' };
  }
  if (spot.kind === 'VALVE') {
    const row = spot.refs.map((n) => sheet.bom.find((r) => r.pt === n)).find(Boolean);
    const state = (spot.tag && ctx.pidLocks.get(spot.tag.replace(/^CPPT-/, ''))?.state) || lockStateOf(spot);
    const lead = checksFor(spot, sheet, phase, ctx).find((c) => c.id === 'pos' || c.id === 'lock');
    return { title, text: [row?.ns && `${row.ns}"`, phase === 'P02' ? lead?.text : state ? `trả về ${state}` : lead?.text].filter(Boolean).join(', ') };
  }
  if (spot.kind === 'JOINT') {
    const bond = /^(SJ|FJ|FFJ)$/.test(spot.jointType ?? '');
    const p02 = phase === 'P02';
    return {
      title: `Joint ${spot.tag ?? ''}`.trim(),
      callout: spot.jointType,
      text: bond ? (p02 ? 'Kín keo, không nứt, thẳng tâm, có hồ sơ bonding' : 'Không rò rỉ, keo chống cháy đủ nếu là A12') : p02 ? 'Đạt visual, có hồ sơ NDE' : 'Không rò rỉ, không hư hại',
    };
  }
  const row = spot.refs.map((n) => sheet.bom.find((r) => r.pt === n)).find(Boolean);
  const [r] = rowsFor(spot, sheet, phase, ctx);
  const p02 = phase === 'P02';
  const says =
    spot.kind === 'REMOVE' ? (p02 ? 'Đã tháo trước khi thử, đầu hở bịt kín, ghi sổ' : 'Đã lắp lại đúng chiều, gasket mới')
    : spot.kind === 'LIMIT' ? (p02 ? 'Gói test kết thúc tại đây. Đã lắp blind đúng rating' : 'Gói test kết thúc tại đây. Đã tháo blind tạm, gasket mới')
    : r?.text;
  return { title: spot.kind === 'ITEM' && !spot.tag && row ? `${shortName(row)} ${row.ns}"` : title, text: says ?? '' };
}
