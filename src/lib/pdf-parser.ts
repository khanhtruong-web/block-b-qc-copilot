import { IsoSheet, buildIsoSheet } from '@/lib/iso-parser';
import { getCpptSystemDesc } from '@/lib/map3d-utils';
import { PageText, PositionedItem, openPdf, readPageText } from '@/lib/pdf-session';
import { runTrapEngine } from '@/lib/rules-engine';
import {
  FlangeJointRecord,
  IsoDrawingSummary,
  LineListItem,
  PageCategory,
  PageIndexEntry,
  PidSummary,
  PipeSupportRecord,
  SpoolIndexItem,
  TestPackData,
} from '@/types/qc';

function norm(s: string): string {
  return (s || '').replace(/\s+/g, ' ').trim();
}

function itemsToLines(items: PositionedItem[]): string[] {
  // pdfjs y=0 is bottom; sort top-down (descending y), then left-right (ascending x)
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(a.y - b.y) > 4) return b.y - a.y;
    return a.x - b.x;
  });
  const lines: string[] = [];
  let curY: number | null = null;
  let buf: string[] = [];
  for (const it of sorted) {
    const s = it.str;
    if (!s || !s.trim()) continue;
    if (curY === null || Math.abs(it.y - curY) > 4.5) {
      if (buf.length) lines.push(buf.join(' '));
      curY = it.y;
      buf = [s.trim()];
    } else {
      buf.push(s.trim());
    }
  }
  if (buf.length) lines.push(buf.join(' '));
  return lines;
}

export function classifyPageText(idx: number, rawText: string): PageCategory {
  const t = norm(rawText);
  if (idx === 0) return 'COVER';
  if (t.includes('Pre-Test Check Sheet') || (t.includes('P02-A') && t.includes('Preparatory Checks'))) {
    return 'P02_A';
  }
  if (t.includes('Flushing Certificate') || (t.includes('P03-A') && t.includes('Flushing Boundary'))) {
    return 'P03_A';
  }
  if (t.includes('Pressure Test Certificate') || (t.includes('P04-A') && t.includes('Pressure Test'))) {
    return 'P04_A';
  }
  if (t.includes('Re-Instatement Certificate') || (t.includes('P05-A') && t.includes('Draining & Drying'))) {
    return 'P05_A';
  }
  if (t.includes('Bolt tightening completion summary') || t.includes('P-05A')) {
    return 'P05_A_BOLT';
  }
  if (t.includes('Test Package Isometric Index') || t.includes('P01-A')) {
    return 'P01_A';
  }
  if (t.includes('CPPT Line List')) {
    return 'LINE_LIST';
  }
  if (t.includes('CPPT PIPE SUPPORT SCHEDULE')) {
    return 'SUPPORT_STD';
  }
  if (
    t.includes('SPECIAL SUPPORT PIPE DETAIL') ||
    t.includes('REFER TO PIPE SUPPORT STANDARD') ||
    (t.includes('DATUM') && (t.includes('SPS-') || t.includes('MATERIAL LIST')))
  ) {
    return 'SUPPORT_SPS';
  }
  if (t.includes('PIPING AND INSTRUMENTATION DIAGRAM')) {
    return 'PID';
  }
  if (
    t.includes('FABRICATION MATERIALS') ||
    t.includes('ERECTION MATERIALS') ||
    t.includes('WELD/JOINT SUMMARY') ||
    t.includes('CUT PIPE LENGTH')
  ) {
    return 'ISO';
  }
  return 'OTHER';
}

function parseP01aPages(pages: { pno: number; items: PositionedItem[]; text: string }[]): SpoolIndexItem[] {
  const spools: SpoolIndexItem[] = [];
  const seen = new Set<string>();
  const allText = norm(pages.map((p) => p.text).join(' '));

  const joinCellTokens = (toks: PositionedItem[], stripSpaces: boolean): string => {
    const sorted = [...toks].sort((a, b) => {
      if (Math.abs(a.y - b.y) > 3.5) return b.y - a.y;
      return a.x - b.x;
    });
    let out = '';
    for (const tk of sorted) {
      const s = tk.str.trim();
      if (!s) continue;
      if (!out) {
        out = s;
      } else if (out.endsWith('-')) {
        out += s;
      } else {
        out += ' ' + s;
      }
    }
    return stripSpaces ? out.replace(/\s+/g, '') : norm(out);
  };

  for (const { pno, items, text } of pages) {
    // 1) Coordinate-based P01-A table extraction (handles 2-line wrapped Line/ISO/Spool/P&ID cells cleanly)
    const headerItem = items.find((it) => it.str.trim() === 'Item');
    const headerY = headerItem ? headerItem.y : 580;

    // Detect dynamic column splits from header centers when available, otherwise use verified template bounds
    const findHx = (label: string, fallback: number) =>
      items.find((it) => Math.abs(it.y - headerY) < 8 && it.str.trim().startsWith(label))?.x ?? fallback;

    const hxItem = findHx('Item', 41);
    const hxLine = findHx('Line No', 97);
    const hxIso = findHx('ISO Drawing', 201);
    const hxIsoRev = findHx('ISO Rev', 294);
    const hxSpool = findHx('Spool No', 364);
    const hxPid = findHx('P&ID No', 455);
    const hxPidRev = findHx('P&ID Rev', 528);

    const bItemMax = Math.min(62, (hxItem + hxLine) / 2);
    const bLineMax = Math.max(158, hxIso - 37);
    const bIsoMax = Math.max(286, hxIsoRev - 5);
    const bIsoRevMax = Math.max(326, hxSpool - 32);
    const bSpoolMax = Math.max(430, hxPid - 22);
    const bPidMax = Math.max(520, hxPidRev - 6);

    const itemRows = items
      .filter((it) => it.x < bItemMax && /^\d{1,3}$/.test(it.str.trim()) && it.y < headerY - 8 && it.y > 36)
      .sort((a, b) => b.y - a.y);

    if (itemRows.length > 0) {
      for (let r = 0; r < itemRows.length; r++) {
        const cur = itemRows[r];
        const itemNo = Number(cur.str.trim());
        const yTop = r === 0 ? headerY - 5 : (itemRows[r - 1].y + cur.y) / 2;
        const yBot = r === itemRows.length - 1 ? Math.max(30, cur.y - 26) : (cur.y + itemRows[r + 1].y) / 2;

        const rowToks = items.filter((it) => it.y <= yTop && it.y > yBot && it.str.trim());
        const lineNo = joinCellTokens(
          rowToks.filter((it) => it.x >= bItemMax && it.x < bLineMax),
          true
        );
        const isoDrawing = joinCellTokens(
          rowToks.filter((it) => it.x >= bLineMax && it.x < bIsoMax),
          true
        );
        const isoRev = joinCellTokens(
          rowToks.filter((it) => it.x >= bIsoMax && it.x < bIsoRevMax),
          true
        );
        const spoolNo = joinCellTokens(
          rowToks.filter((it) => it.x >= bIsoRevMax && it.x < bSpoolMax),
          true
        );
        const pidNo = joinCellTokens(
          rowToks.filter((it) => it.x >= bSpoolMax && it.x < bPidMax),
          false
        );
        const pidRev = joinCellTokens(
          rowToks.filter((it) => it.x >= bPidMax),
          false
        );

        if (!spoolNo || seen.has(spoolNo)) continue;
        seen.add(spoolNo);
        const isFow =
          allText.includes(`${spoolNo}: FOW only`) || allText.includes(`${spoolNo} : FOW only`);

        spools.push({
          itemNo,
          lineNo: lineNo || spoolNo.replace(/-\d{2}[A-Z]?$/, ''),
          isoDrawing,
          isoRev,
          spoolNo,
          pidNo,
          pidRev,
          comment: isFow ? 'FOW only (Không nằm trong cụm thử áp chính)' : '',
          isFowOnly: isFow,
          sourcePage: pno,
        });
      }
      continue;
    }

    // 2) Text regex fallback for non-standard layouts
    const joined = norm(text.replace(/-\s+/g, '-'));
    const re =
      /(\b\d{1,3})\s+(S\d{2}|N\d{2}|L\d{2}|K\d{2})\s+(P[A-Z0-9]{2,6}-[A-Z]{1,3}-(?:\d+\s+)?(?:\d+\/\d+|\d+)"-[A-Z]{1,3}-\d+-[A-Z0-9.]+-\d{2}[A-Z]?)\s+([NJKL]\d{2}(?:,\s*[NJKL]\d{2})?)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(joined)) !== null) {
      const itemNo = Number(m[1]);
      const isoRev = m[2];
      const spoolNo = m[3].replace(/\s+/g, '');
      const pidRev = m[4];
      if (seen.has(spoolNo)) continue;
      seen.add(spoolNo);
      const lineNo = spoolNo.replace(/-\d{2}[A-Z]?$/, '');
      const isFow =
        allText.includes(`${spoolNo}: FOW only`) || allText.includes(`${spoolNo} : FOW only`);
      spools.push({
        itemNo,
        lineNo,
        isoDrawing: '',
        isoRev,
        spoolNo,
        pidNo: '',
        pidRev,
        comment: isFow ? 'FOW only (Không nằm trong cụm thử áp chính)' : '',
        isFowOnly: isFow,
        sourcePage: pno,
      });
    }
  }
  return spools.sort((a, b) => a.itemNo - b.itemNo);
}

function parseBoltPages(pages: { pno: number; items: PositionedItem[]; text: string }[]): FlangeJointRecord[] {
  const flanges: FlangeJointRecord[] = [];
  const seen = new Set<string>();

  for (const { pno, text } of pages) {
    const lines = text.split('\n').map(norm);
    const t = norm(text);

    // 1) Row-by-row horizontal parsing (pdfjs-dist itemsToLines puts all row columns on one line)
    for (const line of lines) {
      const rowMatch = line.match(
        /^(\d{1,3})\s+(\d{4,6}-\d{2}-FL[JG]-\d+(?:-\d+)?)\s+(PQ-[A-Z0-9]+-PIP-ISO-[A-Z0-9-]+(?:-SD-\d{4})?)\s+(\d+\s+OF\s+\d+)\s+(FL[JG]-\d+(?:-\d+)?)\s+([0-9/.\s]+"\/\d+#(?:\/(?:FF|RF|RTJ))?)(.*)$/i
      );
      if (!rowMatch) continue;
      const no = Number(rowMatch[1]);
      const utag = rowMatch[2];
      const isoDrawing = rowMatch[3];
      const sheet = rowMatch[4];
      const jointTagNumber = rowMatch[5];
      const sizeClass = rowMatch[6].trim();
      const tail = (rowMatch[7] || '').trim();
      if (seen.has(utag)) continue;
      seen.add(utag);

      const szMatch = sizeClass.replace(/\s+/g, '').match(/^([0-9/.]+)"?\/(\d+#)\/?(FF|RF|RTJ)?/i);
      const sizeInch = szMatch?.[1] || '';
      const rating = szMatch?.[2] || '150#';
      const facing = (szMatch?.[3]?.toUpperCase() as FlangeJointRecord['facing']) || 'UNKNOWN';
      const testedMatch = tail.match(/\b(Tested|Witness)\b/i);

      flanges.push({
        no,
        uniqueTag: utag,
        isoDrawing,
        sheet,
        jointTagNumber,
        sizeClassType: sizeClass,
        sizeInch,
        rating,
        facing,
        pipeSpec: '',
        isGreFlange: facing !== 'RF' && facing !== 'RTJ',
        torqueLoadSpec: tail.match(/\b(\d+(?:\.\d+)?\s*(?:Nm|Lbf\.?ft))\b/i)?.[1] || '',
        tensionerPassPsi: '',
        testedOrWitness: testedMatch
          ? (testedMatch[1][0].toUpperCase() + testedMatch[1].slice(1).toLowerCase() as 'Tested' | 'Witness')
          : 'Pending',
        verified: false,
        gasketReplacedNew: false,
        flangeCoverInstalled: false,
        remarks: facing === 'UNKNOWN' ? 'Thiếu mặt bích FF/RF trên P-05A' : '',
        sourcePage: pno,
      });
    }

    // 2) Fallback cross-matching when columns are separated across lines
    const leftMatches = [...t.matchAll(/(\b\d{1,3})\s+(\d{4,6}-\d{2}-FL[JG]-\d+)\s+(\d+\s+OF\s+\d+)?/g)];
    const isoMatches = [
      ...t.matchAll(
        /(PQ-[A-Z0-9]+-PIP-ISO-[A-Z0-9-]+(?:-SD-\d{4})?)\s+(FL[JG]-\d+)\s+([0-9/.\s]+"\/\d+#(?:\/(?:FF|RF|RTJ))?)/gi
      ),
    ];

    for (const lm of leftMatches) {
      const no = Number(lm[1]);
      const utag = lm[2];
      const sheet = lm[3] || '1 OF 1';
      if (seen.has(utag)) continue;
      seen.add(utag);

      const tagParts = utag.match(/^(\d{4,6}-\d{2})-(FL[JG]-\d+)$/);
      const isoMatch = tagParts
        ? isoMatches.find((im) => im[1].includes(tagParts[1]) && im[2] === tagParts[2])
        : undefined;

      const sizeClass = isoMatch ? isoMatch[3].trim() : '';
      const szMatch = sizeClass.replace(/\s+/g, '').match(/^([0-9/.]+)"?\/(\d+#)\/?(FF|RF|RTJ)?/i);
      const sizeInch = szMatch?.[1] || '';
      const rating = szMatch?.[2] || '150#';
      const facing = (szMatch?.[3]?.toUpperCase() as FlangeJointRecord['facing']) || 'UNKNOWN';

      flanges.push({
        no,
        uniqueTag: utag,
        isoDrawing: isoMatch?.[1] || '',
        sheet,
        jointTagNumber: tagParts?.[2] || utag,
        sizeClassType: sizeClass,
        sizeInch,
        rating,
        facing,
        pipeSpec: '',
        isGreFlange: facing !== 'RF' && facing !== 'RTJ',
        torqueLoadSpec: '',
        tensionerPassPsi: '',
        testedOrWitness: 'Pending',
        verified: false,
        gasketReplacedNew: false,
        flangeCoverInstalled: false,
        remarks: facing === 'UNKNOWN' ? 'Thiếu mặt bích FF/RF trên P-05A' : '',
        sourcePage: pno,
      });
    }
  }
  return flanges.sort((a, b) => a.no - b.no);
}

function parseLineListPages(pages: { pno: number; text: string }[]): LineListItem[] {
  const out: LineListItem[] = [];
  const seen = new Set<string>();
  for (const { pno, text } of pages) {
    const t = norm(text);
    const re =
      /(\b\d{1,3})\s+(TP-[A-Z0-9-]+)\s+(\d+(?:\s*\d+\/\d+)?"-[A-Z]{1,3}-\d+-[A-Z0-9]+)\s+(\d+(?:\s*\d+\/\d+)?")\s+([A-Z]{1,3})\s+(\d+)\s+(A\d+[A-Z0-9]*|B\d+[A-Z0-9]*|GS\d+|JS\d+)\s+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(t)) !== null) {
      const lineNo = m[3].replace(/\s+/g, '');
      if (seen.has(lineNo)) continue;
      seen.add(lineNo);
      const spec = m[7];
      const slice = t.slice(m.index, m.index + 280);
      const pids = Array.from(new Set(slice.match(/PQ-[A-Z0-9-]+-\d{2}/g) || []));
      out.push({
        itemNo: Number(m[1]),
        pipeSpec: spec,
        testPackage: m[2],
        lineNo,
        lineSize: m[4],
        fluidCode: m[5],
        pidNos: pids,
        from: '',
        to: '',
        designPressureBarg: spec === 'A12' ? 16.0 : 18.6,
        designTempMaxC: 74,
        testMedium: 'WATER',
        testPressureBarg: spec === 'A12' ? 24.0 : 28.5,
        testDuration: '2 h',
        wallThickness: '',
        stressCritical: slice.toUpperCase().includes('CRITICAL'),
        paintingCode: 'BD-12',
        sourcePage: pno,
      });
    }
  }
  return out.sort((a, b) => a.itemNo - b.itemNo);
}

const PID_VALVE_RE = /^(?:V[A-Z]{1,2}|SDV|BDV|XV|FCV|PCV|LCV|MOV)-\d{4,5}[A-Z]?$/;
const LOCK_STATE_RE = /^(CSO|CSC|LO|LC|NC|NO)$/;

/** Ghép tag van với chữ trạng thái nằm sát bên trên P&ID (mỗi chữ chỉ thuộc về một van) */
function pidValveStates(pt: PageText): PidSummary['lockingValves'] {
  const mid = (t: PageText['toks'][number]): [number, number] => {
    const r = (t.a * Math.PI) / 180;
    return [
      t.x + (Math.cos(r) * t.w) / 2 - Math.sin(r) * t.h * 0.4,
      t.y - (Math.sin(r) * t.w) / 2 - Math.cos(r) * t.h * 0.4,
    ];
  };
  const valves = pt.toks.filter((t) => PID_VALVE_RE.test(t.s)).map((t) => ({ tag: t.s, c: mid(t) }));
  const states = pt.toks.filter((t) => LOCK_STATE_RE.test(t.s)).map((t) => ({ s: t.s, c: mid(t) }));
  const pairs = valves
    .flatMap((v) => states.map((st) => ({ v, st, d: Math.hypot(v.c[0] - st.c[0], v.c[1] - st.c[1]) })))
    .filter((p) => p.d < 26)
    .sort((a, b) => a.d - b.d);
  const usedV = new Set<unknown>();
  const usedS = new Set<unknown>();
  const out: PidSummary['lockingValves'] = [];
  for (const p of pairs) {
    if (usedV.has(p.v) || usedS.has(p.st)) continue;
    usedV.add(p.v);
    usedS.add(p.st);
    out.push({ tag: p.v.tag, state: p.st.s as PidSummary['lockingValves'][number]['state'], x: Math.round(p.v.c[0]), y: Math.round(p.v.c[1]) });
  }
  return out.sort((a, b) => a.tag.localeCompare(b.tag));
}

function parsePidPages(pages: { pt: PageText; text: string; lines: string[] }[]): PidSummary[] {
  return pages.map(({ pt, text, lines }) => {
    const t = norm(text);
    const pidRe = /^PQ-[A-Z]{4}-[A-Z]{3}-PID-[A-Z]{3}-\d{5}-\d{2}$/;
    // Số bản vẽ của chính tờ này là số in to nhất, các số còn lại là bản vẽ nối tiếp
    const own = pt.toks.filter((k) => pidRe.test(k.s)).sort((a, b) => b.h - a.h)[0];
    const mPid = own ? [own.s] : t.match(/PQ-[A-Z]{4}-[A-Z]{3}-PID-[A-Z]{3}-\d{5}-\d{2}/);
    const mRev = t.match(/\b(N\d{2}|L\d{2}|K\d{2}|J\d{2})\s+\d{2}-[A-Z]{3}-\d{2}\s+ISSUED/);
    const redMarkupHints: string[] = [];
    for (const ln of lines) {
      if (/(connect to line|\bswap\b|\bdelete\b|PRO-MOC-\d+|By Subash|\d{2}\.\d{2}\.\d{4})/i.test(ln)) {
        const clean = norm(ln).slice(0, 120);
        if (clean && !redMarkupHints.includes(clean)) redMarkupHints.push(clean);
      }
    }
    const mTitle = t.match(/PIPING AND INSTRUMENTATION DIAGRAM\s+(.*?)\s+(?:PQ-|NTS)/);
    const uniq = (re: RegExp) => Array.from(new Set((t.match(re) || []).map((x) => x.replace(/\s+/g, '-'))));
    return {
      pidNo: mPid ? mPid[0] : `PID-Page-${pt.page}`,
      rev: mRev ? mRev[1] : '',
      title: mTitle ? mTitle[1].slice(0, 80) : 'P&ID',
      sourcePage: pt.page,
      mocRefs: uniq(/PRO-MOC-\d{3}/g),
      lockingValves: pidValveStates(pt),
      delugeValves: uniq(/\bDV[- ]?\d{4}\b/g),
      safetyReliefValves: uniq(/\bSPSV\s*\d{4}\b/g),
      notesHighlights: [],
      redMarkupHints: redMarkupHints.slice(0, 10),
    };
  });
}

/** Tóm tắt nhẹ của một tờ ISO để hiện danh sách; dữ liệu đầy đủ nằm trong IsoSheet */
export function summarizeIso(sheet: IsoSheet, rawText: string): IsoDrawingSummary {
  const u = rawText.toUpperCase();
  const bomText = sheet.bom.map((r) => r.desc.toUpperCase()).join('\n');
  const count = (type: string) => sheet.joints.filter((j) => j.type === type).length;
  const removeItems = sheet.bom
    .filter((r) => /STRAINER|ORIFICE|NOZZLE/.test(r.desc.toUpperCase()))
    .map((r) => {
      const tag = r.desc.match(/(?:CPPT-)?(?:SPYS|SPBS|RO)-\d+[A-Z]?/)?.[0];
      return { tagOrDesc: tag ?? `${r.desc.split(/[;,]/)[0]} x${r.qty}`, reason: 'Tháo trước thử áp, lắp lại ở P05-A' };
    });
  const has = (re: RegExp) => re.test(bomText);
  return {
    isoDrawing: sheet.isoDrawing,
    sheet: sheet.sheet,
    rev: sheet.rev,
    lineNo: sheet.lineNo,
    pidNo: sheet.pidNo,
    testPressureBarg: sheet.testPressure ? Number(sheet.testPressure) : null,
    paintingCode: u.match(/\bBD-\d{2}\b/)?.[0] ?? '',
    sourcePage: sheet.page,
    supportTags: Array.from(new Set(rawText.match(/XP[A-Z0-9]{2,5}-(?:STD|SPS|ANC)-\d+(?:\.\d+)?/g) || [])),
    valveTags: sheet.spots
      .filter((s) => s.kind === 'VALVE' && s.tag)
      .map((s) => {
        const k = s.tag!.match(/(VB|VW|VG|VC|DV)/)?.[1];
        return {
          tag: s.tag!,
          kind: k === 'VB' ? 'BALL' : k === 'VW' ? 'BUTTERFLY' : k === 'VG' ? 'GLOBE' : k === 'VC' ? 'CHECK' : k === 'DV' ? 'DELUGE' : 'OTHER',
        };
      }),
    deckPenetrations: Array.from(new Set(rawText.match(/P-[A-Z]{2}-[A-Z]-\d{3}/g) || [])),
    slopes: Array.from(new Set(rawText.match(/FALL\s+\d+:\d+/gi) || [])),
    jointStats: {
      shopJoints: count('SJ'),
      fieldJoints: count('FJ'),
      fieldFitJoints: count('FFJ'),
      shopWelds: count('SW'),
      fieldWelds: count('FW') + count('FFW'),
      supportWelds: count('SP'),
    },
    flags: {
      hasGre2420: has(/2420/),
      hasGre2000M: has(/2000M/),
      hasFpPpG: has(/2000M-FP-PP-?G/),
      hasFpPpB: has(/2000M-FP-PP-?B/),
      hasCuNiHybrid: has(/CUNI|C7060X/),
      hasRemoveDuringHydrotest: /REMOVE DURING/.test(u) || removeItems.length > 0,
      hasNoHydrotest: /NO HYDROTEST/.test(u),
      hasRlmu: /RLMU/.test(u),
      hasFlatRingGasket: has(/GASKET FLAT RING/),
      hasRfSpiralWound: has(/SPW.*RF|SPIRAL/),
      hasHold: false,
    },
    removeItems,
  };
}

function parseSupportPages(
  spsPages: { pno: number; text: string }[],
  stdPages: { pno: number; text: string }[]
): PipeSupportRecord[] {
  const out: PipeSupportRecord[] = [];
  const seen = new Set<string>();

  for (const { pno, text } of spsPages) {
    const t = norm(text);
    const mTag = t.match(/(XP[A-Z0-9]{2,5}-SPS-\d+(?:\.\d+)?)/);
    const tag = mTag ? mTag[1] : `SPS-Page-${pno}`;
    const mLine = t.match(/(PP[A-Z0-9]+-[A-Z]+-(?:\d+\s+)?(?:\d+\/\d+|\d+)"-[A-Z]+-\d+-[A-Z0-9.]+)/);
    const lineNo = mLine ? mLine[1].replace(/\s+/g, '') : '';
    const mDatum = t.match(/DATUM\s+E\s*(\d+)\s+N\s*(\d+)\s+U\s*(\d+)/);
    const isGre = lineNo.includes('A10') || lineNo.includes('A12');
    out.push({
      tag,
      lineNo,
      category: 'PIPING_SPS',
      supportCode: 'Special Support (SPS)',
      memberSizes: Array.from(
        new Set(t.toUpperCase().match(/(?:W\d+X\d+|L\d+X\d+X[\d/]+|Ø[\d.]+X[\d.]+(?:\(SCH\d+\))?)/g) || [])
      ).slice(0, 6),
      datum: mDatum
        ? { east: Number(mDatum[1]), north: Number(mDatum[2]), vertical: Number(mDatum[3]) }
        : null,
      weldTarget: 'Structure / Deck',
      isGrePipe: isGre,
      isFpSupport: lineNo.includes('A12'),
      hasRubberLiningReq: isGre,
      hasNoWeldClampRule: isGre,
      hasMasticWeepHoleRule: t.toUpperCase().includes('WEEP HOLES'),
      remarks: t.toUpperCase().includes('WEEP HOLES')
        ? 'Bịt weep hole bằng Mastic (không hàn kín); vát cạnh 2mm (ISO 8501-3 P3)'
        : '',
      sourcePage: pno,
    });
  }

  for (const { pno, text } of stdPages) {
    const t = norm(text);
    const re =
      /(XP[A-Z0-9]{2,5}-STD-\d+)\s+(PP[A-Z0-9]+-[A-Z]+-(?:\d+\s+)?(?:\d+\/\d+|\d+)"-[A-Z]+-\d+-[A-Z0-9.-]+)\s+(SP-\d+\s*\([^)]+\))/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(t)) !== null) {
      const tag = m[1];
      if (seen.has(tag)) continue;
      seen.add(tag);
      const lineNo = m[2].replace(/\s+/g, '');
      const tail = t.slice(m.index + m[0].length, m.index + m[0].length + 280);
      const mDat = tail.match(/(\d{5,6})\s+(\d{5,6})\s+(\d{4,5})\s+([NSEW])\s+(Beam|Deck plate|Tubular)/);
      const isGre = lineNo.includes('A10') || lineNo.includes('A12');
      out.push({
        tag,
        lineNo,
        category: 'STD',
        supportCode: m[3],
        memberSizes: [],
        datum: mDat ? { east: Number(mDat[1]), north: Number(mDat[2]), vertical: Number(mDat[3]) } : null,
        orientation: mDat ? mDat[4] : '',
        weldTarget: mDat ? mDat[5] : '',
        isGrePipe: isGre,
        isFpSupport: lineNo.includes('A12'),
        hasRubberLiningReq: isGre,
        hasNoWeldClampRule: isGre,
        hasMasticWeepHoleRule: true,
        remarks: '',
        sourcePage: pno,
      });
    }
  }
  return out;
}

export interface ParsedPack {
  pack: TestPackData;
  /** dữ liệu chi tiết từng tờ ISO (đọc từ lớp chữ, chưa truy đường dẫn) */
  sheets: IsoSheet[];
}

export async function parseTestPackPdf(
  file: Blob,
  fileName: string,
  onProgress?: (pct: number, status: string) => void
): Promise<ParsedPack> {
  const doc = await openPdf(file);
  try {
    const pages: PageText[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      pages.push(await readPageText(page));
      page.cleanup();
      if (i % 4 === 0 || i === doc.numPages) onProgress?.(Math.round((i / doc.numPages) * 88), `Đọc trang ${i}/${doc.numPages}`);
    }
    return parsePages(pages, fileName, onProgress);
  } finally {
    await doc.loadingTask.destroy();
  }
}

/** Phần thuần tính toán, không đụng tới DOM – test được bằng Node */
export function parsePages(
  pages: PageText[],
  fileName: string,
  onProgress?: (pct: number, status: string) => void
): ParsedPack {
  const totalPages = pages.length;
  const pageIndex: PageIndexEntry[] = [];
  const p01Pages: { pno: number; items: PositionedItem[]; text: string }[] = [];
  const boltPages: { pno: number; items: PositionedItem[]; text: string }[] = [];
  const llPages: { pno: number; text: string }[] = [];
  const pidPages: { pt: PageText; text: string; lines: string[] }[] = [];
  const spsPages: { pno: number; text: string }[] = [];
  const stdPages: { pno: number; text: string }[] = [];
  const supportPages: Record<string, number> = {};
  const sheets: IsoSheet[] = [];
  const isos: IsoDrawingSummary[] = [];

  let p02Text = '';
  let p02Lines: string[] = [];
  let coverText = '';

  for (const pt of pages) {
    const i = pt.page;
    const lines = itemsToLines(pt.items);
    const rawText = lines.join('\n');
    const cat = classifyPageText(i - 1, rawText);

    if (i === 1) coverText = norm(rawText);
    if (cat === 'P02_A' && !p02Text) {
      p02Text = norm(rawText);
      p02Lines = lines;
    }
    let sheet: IsoSheet | null = null;
    if (cat === 'P01_A') p01Pages.push({ pno: i, items: pt.items, text: rawText });
    if (cat === 'P05_A_BOLT') boltPages.push({ pno: i, items: pt.items, text: rawText });
    if (cat === 'LINE_LIST') llPages.push({ pno: i, text: rawText });
    if (cat === 'PID') pidPages.push({ pt, text: rawText, lines });
    if (cat === 'ISO') {
      sheet = buildIsoSheet({ page: i, w: pt.w, h: pt.h, toks: pt.toks });
      sheets.push(sheet);
      isos.push(summarizeIso(sheet, rawText));
    }
    if (cat === 'SUPPORT_SPS') spsPages.push({ pno: i, text: rawText });
    if (cat === 'SUPPORT_STD') stdPages.push({ pno: i, text: rawText });
    if (cat === 'SUPPORT_SPS' || cat === 'SUPPORT_STD')
      for (const tag of rawText.match(/XP[A-Z0-9]{2,5}-(?:STD|SPS|ANC)-\d+(?:[.-]\d+)?/g) || []) supportPages[tag] ??= i;

    const mPid = pt.toks
      .filter((k) => /^PQ-[A-Z]{4}-[A-Z]{3}-PID-[A-Z]{3}-\d{5}-\d{2}$/.test(k.s))
      .sort((a, b) => b.h - a.h)[0]?.s;
    const mSps = rawText.match(/XP[A-Z0-9]{2,5}-SPS-\d+(?:\.\d+)?/)?.[0];
    const mLine = rawText.match(/PP[A-Z0-9]+-[A-Z]+-(?:\d+\s+)?(?:\d+\/\d+|\d+)"-[A-Z]+-\d+-[A-Z0-9.]+/)?.[0];

    pageIndex.push({
      pageNumber: i,
      category: cat,
      title: sheet
        ? `ISO ${sheet.isoDrawing.split('-MPC-').pop()}`
        : cat === 'PID' && mPid
          ? `P&ID ${mPid}`
          : cat === 'SUPPORT_SPS' && mSps
            ? `Support ${mSps}`
            : cat,
      drawingNo: sheet?.isoDrawing || (cat === 'PID' ? mPid : '') || mSps || '',
      lineNo: sheet?.lineNo || (mLine ? mLine.replace(/\s+/g, '') : ''),
      tags: [],
      flags: [],
    });
  }

  onProgress?.(90, 'Đang đối chiếu chéo P&ID, ISO, Support & Bẫy Junior...');

  const spools = parseP01aPages(p01Pages);
  const flanges = parseBoltPages(boltPages);
  const lineList = parseLineListPages(llPages);
  const pids = parsePidPages(pidPages);
  const supports = parseSupportPages(spsPages, stdPages);

  const tpMatch = (coverText + ' ' + p02Text + ' ' + fileName).match(/TP-[A-Z0-9-]+/);
  const testPackNo = tpMatch ? tpMatch[0] : fileName.replace(/\.pdf$/i, '');
  const canonicalId = testPackNo.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');

  const specs = Array.from(new Set(lineList.map((l) => l.pipeSpec).filter(Boolean)));
  if (specs.length === 0) {
    if (isos.some((i) => i.flags.hasFpPpG || i.flags.hasFpPpB || i.lineNo.includes('-A12'))) specs.push('A12');
    else if (isos.some((i) => i.lineNo.includes('-A10'))) specs.push('A10');
    else {
      const mLineSpec = (coverText + ' ' + p02Text + ' ' + isos.map((i) => i.lineNo).join(' ')).match(
        /-(A\d+[A-Z0-9]*|B\d+[A-Z0-9]*|C\d+[A-Z0-9]*|D\d+[A-Z0-9]*|F\d+[A-Z0-9]*|GS\d+|JS\d+)\b/
      );
      if (mLineSpec) specs.push(mLineSpec[1]);
    }
  }

  const isGreSpec = specs.some((s) => /^(?:A10|A12|FRP|GRE)/i.test(s));
  const mediumMatch = (p02Text + ' ' + coverText).match(/\b(WATER|NITROGEN|N2|AIR|DIESEL|SERVICE)\b/i);
  const testMedium = mediumMatch ? mediumMatch[1].toUpperCase() : 'WATER';

  const pressMatch =
    p02Text.match(/Pressure\s*\(Barg\)\s*(\d+(?:\.\d+)?)/i) ||
    p02Text.match(/Test\s*Pressure\s*[:=]?\s*(\d+(?:\.\d+)?)/i) ||
    p02Text.match(/(?:WATER|AIR|N2|NITROGEN|DIESEL|SERVICE)\s+(\d+(?:\.\d+)?)/i) ||
    coverText.match(/(\d+(?:\.\d+)?)\s*Barg/i);
  const testPressureBarg = pressMatch
    ? Number(pressMatch[1])
    : specs.includes('A12')
      ? 24.0
      : specs.includes('A10')
        ? 28.5
        : lineList[0]?.testPressureBarg ?? null;

  const isoByLine = new Map(isos.map((iso) => [iso.lineNo, iso]));
  for (const sp of spools) {
    if (!sp.isoDrawing) {
      const mIso = isoByLine.get(sp.lineNo);
      if (mIso) {
        sp.isoDrawing = mIso.isoDrawing;
        sp.pidNo = sp.pidNo || mIso.pidNo;
      }
    }
  }
  for (const fl of flanges) {
    fl.pipeSpec = specs[0] || '';
    fl.isGreFlange =
      isGreSpec && fl.facing !== 'RF' && fl.facing !== 'RTJ';
  }

  const tpParts = testPackNo.match(/^TP-([A-Z0-9]+)-(\d{2})-(\d{2})-/i);
  const sysMatch = p02Text.match(/System\s+(CPP[A-Z0-9]-\d+)/i);
  const subMatch = p02Text.match(/Sub\s*System\s+(CPP[A-Z0-9]-\d+-\d+)/i);
  const systemCode =
    sysMatch?.[1]?.toUpperCase() ||
    (tpParts ? `${tpParts[1].toUpperCase()}-${tpParts[2]}` : 'CPPT-80');
  const subSystemCode =
    subMatch?.[1]?.toUpperCase() ||
    (tpParts ? `${tpParts[1].toUpperCase()}-${tpParts[2]}-${tpParts[3]}` : `${systemCode}-01`);

  const subDescLine = p02Lines.find((ln) => /^Sub\s+System\s+/i.test(ln));
  const subDescMatch = subDescLine?.match(/Description\s+(.+)$/i);
  const p01SubDescMatch = p01Pages[0]?.text.match(/Sub\s+System\s+CPP[A-Z0-9-]+\s+Description\s+([^\n]+)/i);
  const cleanSubDesc =
    subDescMatch?.[1]?.trim() ||
    p01SubDescMatch?.[1]?.trim() ||
    `${getCpptSystemDesc(systemCode)} (${subSystemCode})`;

  const pack: TestPackData = {
    id: canonicalId || `pack-${Date.now()}`,
    fileName,
    totalPages,
    parsedAt: new Date().toISOString(),
    sourceType: 'USER_PDF_LOCAL',
    cover: {
      testPackNo,
      system: systemCode,
      systemDesc: getCpptSystemDesc(systemCode),
      subSystem: subSystemCode,
      subSystemDesc: cleanSubDesc,
      description: `Hydrotest ${testPackNo}`,
      testMedium,
      testPressureBarg,
      designPressureBarg: specs.includes('A12') ? 16.0 : specs.includes('A10') ? 18.6 : null,
      designTempC: 74,
      testDuration: '2 h',
      pipeSpecs: specs,
      paintingCode: specs.some((s) => s === 'A10' || s === 'A12') ? 'BD-12' : '',
    },
    pageIndex,
    spools,
    lineList,
    pids,
    isos,
    flanges,
    supports,
    supportPages,
    traps: [],
  };

  pack.traps = runTrapEngine(pack);
  onProgress?.(100, 'Đã đọc xong gói');
  return { pack, sheets };
}
