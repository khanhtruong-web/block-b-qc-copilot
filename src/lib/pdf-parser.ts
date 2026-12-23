import { runTrapEngine } from '@/lib/rules-engine';
import {
  FlangeJointRecord,
  IsoDrawingSummary,
  IsoMaterialItem,
  LineListItem,
  PageCategory,
  PageIndexEntry,
  PidSummary,
  PipeSupportRecord,
  SpoolIndexItem,
  TestPackData,
} from '@/types/qc';

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

async function getPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
      return lib;
    });
  }
  return pdfjsPromise;
}

interface PositionedItem {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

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

function parseP01aPages(pages: { pno: number; text: string }[]): SpoolIndexItem[] {
  const spools: SpoolIndexItem[] = [];
  const seen = new Set<string>();
  const allText = norm(pages.map((p) => p.text).join(' '));

  for (const { pno, text } of pages) {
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
    const t = norm(text);
    // Match unique tags like 01387-01-FLJ-01 and their ISO + size/class/type nearby
    const leftMatches = [...t.matchAll(/(\b\d{1,3})\s+(\d{5}-\d{2}-FLJ-\d+)\s+(1\s+OF\s+\d+)/g)];
    const isoMatches = [
      ...t.matchAll(
        /(PQ-[A-Z0-9]+-PIP-ISO-[A-Z0-9-]+-SD-\d{4})\s+(FLJ-\d+)\s+([0-9/]+"\/\d+#(?:\/(?:FF|RF|RTJ))?)/g
      ),
    ];

    for (const lm of leftMatches) {
      const no = Number(lm[1]);
      const utag = lm[2];
      const sheet = lm[3];
      if (seen.has(utag)) continue;
      seen.add(utag);

      const tagParts = utag.match(/^(\d{5}-\d{2})-(FLJ-\d+)$/);
      const isoMatch = tagParts
        ? isoMatches.find((im) => im[1].includes(tagParts[1]) && im[2] === tagParts[2])
        : undefined;

      const sizeClass = isoMatch ? isoMatch[3] : '';
      const szMatch = sizeClass.replace(/\s+/g, '').match(/^([0-9/]+)"?\/(\d+#)\/?(FF|RF|RTJ)?/);
      const sizeInch = szMatch?.[1] || '';
      const rating = szMatch?.[2] || '150#';
      const facing = (szMatch?.[3] as FlangeJointRecord['facing']) || 'UNKNOWN';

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
        isGreFlange: facing !== 'RF',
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

function parsePidPages(pages: { pno: number; text: string; lines: string[] }[]): PidSummary[] {
  return pages.map(({ pno, text, lines }) => {
    const t = norm(text);
    const mPid = t.match(/(PQ-[A-Z]{4}-[A-Z]{3}-PID-[A-Z]{3}-\d{5}-\d{2})/);
    const pidNo = mPid ? mPid[1] : `PID-Page-${pno}`;
    const mRev = t.match(/\b(N\d{2}|L\d{2}|K\d{2}|J\d{2})\s+\d{2}-[A-Z]{3}-\d{2}\s+ISSUED/);
    const mocRefs = Array.from(new Set(t.match(/PRO-MOC-\d{3}/g) || []));

    const deluge = Array.from(
      new Set([
        ...(t.match(/\bDV[- ]?\d{4}\b/g) || []).map((x) => x.replace(/\s+/g, '-')),
      ])
    );
    const spsv = Array.from(new Set((t.match(/\bSPSV\s*\d{4}\b/g) || []).map((x) => x.replace(/\s+/g, '-'))));

    const lockingValves: PidSummary['lockingValves'] = [];
    const seenV = new Set<string>();
    for (const m of t.matchAll(/\b(V[WB]-\d{4,5})\b.{0,35}?\b(CSO|CSC|LO|LC|NC|NO)\b/g)) {
      if (!seenV.has(m[1])) {
        seenV.add(m[1]);
        lockingValves.push({ tag: m[1], state: m[2] as PidSummary['lockingValves'][number]['state'] });
      }
    }
    for (const m of t.matchAll(/\b(CSO|CSC|LO|LC|NC|NO)\b.{0,35}?\b(V[WB]-\d{4,5})\b/g)) {
      if (!seenV.has(m[2])) {
        seenV.add(m[2]);
        lockingValves.push({ tag: m[2], state: m[1] as PidSummary['lockingValves'][number]['state'] });
      }
    }

    const redMarkupHints: string[] = [];
    for (const ln of lines) {
      if (/(connect to line|\bswap\b|\bdelete\b|PRO-MOC-\d+|By Subash|\d{2}\.\d{2}\.\d{4})/i.test(ln)) {
        const clean = norm(ln).slice(0, 120);
        if (clean && !redMarkupHints.includes(clean)) redMarkupHints.push(clean);
      }
    }

    const mTitle = t.match(/PIPING AND INSTRUMENTATION DIAGRAM\s+(.*?)\s+(?:PQ-|NTS)/);
    return {
      pidNo,
      rev: mRev ? mRev[1] : 'N03',
      title: mTitle ? mTitle[1].slice(0, 80) : 'P&ID Drawing',
      sourcePage: pno,
      mocRefs,
      lockingValves: lockingValves.slice(0, 40),
      delugeValves: deluge,
      safetyReliefValves: spsv,
      notesHighlights: [],
      redMarkupHints: redMarkupHints.slice(0, 10),
    };
  });
}

function parseIsoPages(pages: { pno: number; text: string; lines: string[] }[]): IsoDrawingSummary[] {
  return pages.map(({ pno, text, lines }) => {
    const t = norm(text);
    const u = t.toUpperCase();
    const mIso = t.match(/(PQ-[A-Z0-9]+-PIP-ISO-[A-Z0-9-]+-SD-\d{4})/);
    const mLine = t.match(/(PP[A-Z0-9]+-[A-Z]+-(?:\d+\s+)?(?:\d+\/\d+|\d+)"-[A-Z]+-\d+-[A-Z0-9.]+)/);
    const mPid = t.match(/(PQ-[A-Z]{4}-[A-Z]{3}-PID-[A-Z]{3}-\d{5}-\d{2})/);
    const mRev = t.match(/1 OF \d+\s+(S\d{2})/);

    const lineNo = mLine ? mLine[1].replace(/\s+/g, '') : '';
    const has2420 = u.includes('BONDSTRAND 2420') || u.includes('2420;');
    const has2000m = u.includes('2000M');
    const hasFpg = u.includes('2000M-FP-PPG') || u.includes('2000M-FP-PP-G');
    const hasFpb = u.includes('2000M-FP-PPB') || u.includes('2000M-FP-PP-B');
    const hasCuni = u.includes('CUNI') || u.includes('C7060X');
    const hasRemove = u.includes('REMOVE DURING');
    const hasNoHydro = u.includes('NO HYDROTEST');
    const hasRlmu = u.includes('RLMU');
    const hasFlatRing = u.includes('GASKET FLAT RING') || u.includes('GSKFR');
    const hasSpwRf = u.includes('GASKET;SPW;RF') || u.includes('SPW;RF');

    const removeItems: { tagOrDesc: string; reason: string }[] = [];
    if (hasRemove) {
      for (const spys of t.match(/CPPT-SPYS-\d+|SPYS-\d+/g) || []) {
        removeItems.push({ tagOrDesc: spys, reason: 'Y-Strainer — Tháo trước P02-A, lắp lại ở P05-A' });
      }
      for (const ro of t.match(/CPPT-RO-\d+|RO-\d+/g) || []) {
        removeItems.push({ tagOrDesc: ro, reason: 'Restriction Orifice — Tháo trước P02-A, lắp lại ở P05-A' });
      }
      if (removeItems.length === 0) {
        removeItems.push({ tagOrDesc: 'In-line item (Remove during Hydrotest)', reason: 'Khung đỏ trên ISO' });
      }
    }
    for (const ln of lines) {
      if (ln.toUpperCase().includes('SPRAY NOZZLE')) {
        removeItems.push({ tagOrDesc: norm(ln).slice(0, 80), reason: 'Đầu phun Spray Nozzle — Tháo & nút kín trước thử áp' });
      }
    }

    const materials: IsoMaterialItem[] = [];
    for (const ln of lines) {
      const lu = ln.toUpperCase();
      if (/(PIPE;|GASKET|STUD BOLT|VALVE;|FLANGE;|BLIND FLANGE|SPRAY NOZZLE|CLAMP|GUIDE|ANCHOR|U-BOLT|STRAINER|ORIFICE)/.test(lu)) {
        let cat: IsoMaterialItem['category'] = 'OTHER';
        if (lu.includes('GASKET')) cat = 'GASKETS';
        else if (lu.includes('BOLT')) cat = 'BOLTS';
        else if (lu.includes('VALVE')) cat = 'VALVES';
        else if (lu.includes('FLANGE') || lu.includes('BLIND')) cat = 'FLANGES';
        else if (lu.includes('PIPE;')) cat = 'PIPE';
        else if (/(CLAMP|GUIDE|ANCHOR|U-BOLT)/.test(lu)) cat = 'SUPPORTS';
        else if (/(ORIFICE|SPRAY NOZZLE|STRAINER)/.test(lu)) cat = 'INSTRUMENTS';
        materials.push({
          ptNo: '',
          category: cat,
          description: norm(ln).slice(0, 140),
          nsInch: '',
          itemCode: '',
          qty: '',
          isGre: lu.includes('FIBREGLASS') || lu.includes('BONDSTRAND') || lu.includes('2420') || lu.includes('2000M'),
          greSeries: lu.includes('FP-PPG') || lu.includes('FP-PP-G')
            ? '2000M-FP-PP-G'
            : lu.includes('FP-PPB') || lu.includes('FP-PP-B')
              ? '2000M-FP-PP-B'
              : lu.includes('2420')
                ? '2420'
                : lu.includes('2000M')
                  ? '2000M'
                  : null,
          isCuNi: lu.includes('CUNI') || lu.includes('C7060X'),
          isFlatRingGasket: lu.includes('FLAT RING'),
          isSpiralWoundRf: lu.includes('SPW;RF') || (lu.includes('SPW') && lu.includes('RF')),
          isBlindFlange: lu.includes('BLIND FLANGE'),
          isSpectacleOrSpade: lu.includes('SPECTACLE') || lu.includes('SPADE'),
          isRemoveDuringTest: lu.includes('SPRAY NOZZLE') || lu.includes('STRAINER') || lu.includes('ORIFICE'),
        });
      }
    }

    const valveTags: IsoDrawingSummary['valveTags'] = [];
    const seenVt = new Set<string>();
    for (const m of t.matchAll(/\b(CPPT-)?(VW|VB|VG|VC|DV)-\d{4,5}\b/g)) {
      if (!seenVt.has(m[0])) {
        seenVt.add(m[0]);
        const p = m[2];
        valveTags.push({
          tag: m[0],
          kind: p === 'VW' ? 'BUTTERFLY' : p === 'VB' ? 'BALL' : p === 'DV' ? 'DELUGE' : 'OTHER',
        });
      }
    }

    return {
      isoDrawing: mIso ? mIso[1] : `ISO-Page-${pno}`,
      sheet: '1 OF 1',
      rev: mRev ? mRev[1] : 'S01',
      lineNo,
      pidNo: mPid ? mPid[1] : '',
      testPressureBarg: lineNo.includes('A12') ? 24.0 : 28.5,
      paintingCode: 'BD-12',
      sourcePage: pno,
      materials: materials.slice(0, 25),
      supportTags: Array.from(new Set(t.match(/XP[A-Z0-9]{2,5}-(?:STD|SPS|ANC)-\d+(?:\.\d+)?/g) || [])),
      valveTags,
      deckPenetrations: Array.from(new Set(t.match(/P-[A-Z]{2}-[A-Z]-\d{3}/g) || [])),
      slopes: Array.from(new Set(t.match(/FALL\s+\d+:\d+/gi) || [])),
      jointStats: {
        shopJoints: (t.match(/\bSJ\s+SHOP JOINT\b/g) || []).length,
        fieldJoints: (t.match(/\bFJ\s+FIELD JOINT\b/g) || []).length,
        fieldFitJoints: (t.match(/\bFFJ\s+FIELD FIT JOINT\b/g) || []).length,
        shopWelds: (t.match(/\bSW\s+SHOP WELD\b/g) || []).length,
        fieldWelds: (t.match(/\bFW\s+FIELD WELD\b/g) || []).length,
        supportWelds: (t.match(/\bSP\s+SUPPORT WELD\b/g) || []).length,
      },
      flags: {
        hasGre2420: has2420,
        hasGre2000M: has2000m,
        hasFpPpG: hasFpg,
        hasFpPpB: hasFpb,
        hasCuNiHybrid: hasCuni,
        hasRemoveDuringHydrotest: hasRemove || removeItems.length > 0,
        hasNoHydrotest: hasNoHydro,
        hasRlmu,
        hasFlatRingGasket: hasFlatRing,
        hasRfSpiralWound: hasSpwRf,
        hasHold: false,
      },
      removeItems,
    };
  });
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

export async function parseTestPackPdf(
  buffer: ArrayBuffer,
  fileName: string,
  onProgress?: (pct: number, status: string) => void
): Promise<TestPackData> {
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({ data: buffer.slice(0) });
  const doc = await loadingTask.promise;
  const totalPages = doc.numPages;

  const pageIndex: PageIndexEntry[] = [];
  const p01Pages: { pno: number; text: string }[] = [];
  const boltPages: { pno: number; items: PositionedItem[]; text: string }[] = [];
  const llPages: { pno: number; text: string }[] = [];
  const pidPages: { pno: number; text: string; lines: string[] }[] = [];
  const isoPages: { pno: number; text: string; lines: string[] }[] = [];
  const spsPages: { pno: number; text: string }[] = [];
  const stdPages: { pno: number; text: string }[] = [];

  let p02Text = '';
  let coverText = '';

  for (let i = 1; i <= totalPages; i++) {
    if (onProgress && (i === 1 || i % 5 === 0 || i === totalPages)) {
      onProgress(Math.round((i / totalPages) * 85), `Đang đọc trang ${i}/${totalPages}...`);
    }
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const posItems: PositionedItem[] = [];
    for (const raw of tc.items) {
      if ('str' in raw) {
        const tx = raw.transform || [1, 0, 0, 1, 0, 0];
        posItems.push({
          str: raw.str,
          x: tx[4],
          y: tx[5],
          w: raw.width || 0,
          h: raw.height || 0,
        });
      }
    }
    const lines = itemsToLines(posItems);
    const rawText = lines.join('\n');
    const cat = classifyPageText(i - 1, rawText);

    if (i === 1) coverText = norm(rawText);
    if (cat === 'P02_A') p02Text = norm(rawText);
    if (cat === 'P01_A') p01Pages.push({ pno: i, text: rawText });
    if (cat === 'P05_A_BOLT') boltPages.push({ pno: i, items: posItems, text: rawText });
    if (cat === 'LINE_LIST') llPages.push({ pno: i, text: rawText });
    if (cat === 'PID') pidPages.push({ pno: i, text: rawText, lines });
    if (cat === 'ISO') isoPages.push({ pno: i, text: rawText, lines });
    if (cat === 'SUPPORT_SPS') spsPages.push({ pno: i, text: rawText });
    if (cat === 'SUPPORT_STD') stdPages.push({ pno: i, text: rawText });

    const mIso = rawText.match(/PQ-[A-Z0-9]+-PIP-ISO-[A-Z0-9-]+-SD-\d{4}/);
    const mPid = rawText.match(/PQ-[A-Z]{4}-[A-Z]{3}-PID-[A-Z]{3}-\d{5}-\d{2}/);
    const mSps = rawText.match(/XP[A-Z0-9]{2,5}-SPS-\d+(?:\.\d+)?/);
    const mLine = rawText.match(/PP[A-Z0-9]+-[A-Z]+-(?:\d+\s+)?(?:\d+\/\d+|\d+)"-[A-Z]+-\d+-[A-Z0-9.]+/);

    pageIndex.push({
      pageNumber: i,
      category: cat,
      title:
        cat === 'ISO' && mIso
          ? `ISO ${mIso[0].split('-MPC-').pop()}`
          : cat === 'PID' && mPid
            ? `P&ID ${mPid[0]}`
            : cat === 'SUPPORT_SPS' && mSps
              ? `Support ${mSps[0]}`
              : cat,
      drawingNo: mIso?.[0] || mPid?.[0] || mSps?.[0] || '',
      lineNo: mLine ? mLine[0].replace(/\s+/g, '') : '',
      tags: [],
      flags: [],
    });
  }

  onProgress?.(90, 'Đang đối chiếu chéo P&ID, ISO, Support & Bẫy Junior...');

  const spools = parseP01aPages(p01Pages);
  const flanges = parseBoltPages(boltPages);
  const lineList = parseLineListPages(llPages);
  const pids = parsePidPages(pidPages);
  const isos = parseIsoPages(isoPages);
  const supports = parseSupportPages(spsPages, stdPages);

  const tpMatch = (coverText + ' ' + p02Text + ' ' + fileName).match(/TP-[A-Z0-9-]+/);
  const testPackNo = tpMatch ? tpMatch[0] : fileName.replace(/\.pdf$/i, '');

  const specs = Array.from(new Set(lineList.map((l) => l.pipeSpec).filter(Boolean)));
  if (specs.length === 0) {
    if (isos.some((i) => i.flags.hasFpPpG || i.flags.hasFpPpB || i.lineNo.includes('A12'))) specs.push('A12');
    else if (isos.some((i) => i.lineNo.includes('A10'))) specs.push('A10');
  }

  const pressMatch = p02Text.match(/WATER\s+(\d+(?:\.\d+)?)/i) || coverText.match(/(\d+\.\d+)\s*Barg/i);
  const testPressureBarg = pressMatch ? Number(pressMatch[1]) : specs.includes('A12') ? 24.0 : 28.5;

  const isoByLine = new Map(isos.map((iso) => [iso.lineNo, iso]));
  for (const sp of spools) {
    const mIso = isoByLine.get(sp.lineNo);
    if (mIso) {
      sp.isoDrawing = mIso.isoDrawing;
      sp.pidNo = mIso.pidNo;
    }
  }
  for (const fl of flanges) {
    fl.pipeSpec = specs[0] || '';
    if (fl.facing === 'RF') fl.isGreFlange = false;
  }

  const sysMatch = p02Text.match(/System\s+(CPPT-\d+)/);
  const subMatch = p02Text.match(/Sub System\s+(CPPT-\d+-\d+)/);

  const pack: TestPackData = {
    id: `${testPackNo.toLowerCase()}-${Date.now()}`,
    fileName,
    totalPages,
    parsedAt: new Date().toISOString(),
    sourceType: 'USER_PDF_LOCAL',
    cover: {
      testPackNo,
      system: sysMatch?.[1] || (testPackNo.includes('82') ? 'CPPT-82' : 'CPPT-80'),
      systemDesc: testPackNo.includes('82') ? 'Deluge System' : 'Firewater System',
      subSystem: subMatch?.[1] || (testPackNo.includes('82-01') ? 'CPPT-82-01' : 'CPPT-80-04'),
      subSystemDesc: p02Text.slice(0, 120) || 'Block B CPP Topside Piping Sub-System',
      description: `Hydrotest ${testPackNo}`,
      testMedium: 'WATER',
      testPressureBarg,
      designPressureBarg: specs.includes('A12') ? 16.0 : 18.6,
      designTempC: 74,
      testDuration: '2 h',
      pipeSpecs: specs,
      paintingCode: 'BD-12',
    },
    pageIndex,
    spools,
    lineList,
    pids,
    isos,
    flanges,
    supports,
    traps: [],
  };

  pack.traps = runTrapEngine(pack);
  onProgress?.(100, 'Hoàn tất phân tích gói Test Pack!');
  return pack;
}

export async function renderPdfPageToCanvas(
  buffer: ArrayBuffer,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale = 1.6,
  highlightQuery?: string
): Promise<{ width: number; height: number; matchCount: number }> {
  const pdfjs = await getPdfJs();
  const doc = await pdfjs.getDocument({ data: buffer.slice(0) }).promise;
  const clamped = Math.max(1, Math.min(pageNumber, doc.numPages));
  const page = await doc.getPage(clamped);
  const viewport = page.getViewport({ scale });
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return { width: 0, height: 0, matchCount: 0 };

  await page.render({ canvasContext: ctx, viewport, canvas }).promise;

  let matchCount = 0;
  if (highlightQuery && highlightQuery.trim().length >= 2) {
    const q = highlightQuery.trim().toLowerCase();
    const tc = await page.getTextContent();
    ctx.save();
    for (const item of tc.items) {
      if ('str' in item && item.str.toLowerCase().includes(q)) {
        matchCount++;
        const tx = pdfjs.Util.transform(viewport.transform, item.transform);
        const x = tx[4];
        const y = tx[5];
        const h = Math.max(14, (item.height || 10) * scale);
        const w = Math.max(24, (item.width || 20) * scale);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
        ctx.strokeStyle = '#DC2626';
        ctx.lineWidth = 2.5;
        ctx.fillRect(x - 3, y - h + 2, w + 6, h + 4);
        ctx.strokeRect(x - 3, y - h + 2, w + 6, h + 4);
      }
    }
    ctx.restore();
  }

  return { width: canvas.width, height: canvas.height, matchCount };
}

export async function renderPdfPageThumbnailJpeg(
  buffer: ArrayBuffer,
  pageNumber: number,
  maxWidth = 1280
): Promise<string> {
  const pdfjs = await getPdfJs();
  const doc = await pdfjs.getDocument({ data: buffer.slice(0) }).promise;
  const page = await doc.getPage(pageNumber);
  const baseVp = page.getViewport({ scale: 1 });
  const scale = Math.min(2.0, maxWidth / Math.max(baseVp.width, 1));
  const vp = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
  return canvas.toDataURL('image/jpeg', 0.82);
}
