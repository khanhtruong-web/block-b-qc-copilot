import { APP_VERSION, COPYRIGHT, OWNER } from '@/lib/about';
import { findSupport } from '@/lib/sps';
import { boltColour } from '@/data/colour-codes';
import { P02A_CHECKLIST_ITEMS, P05A_CHECKLIST_ITEMS } from '@/data/project-standards';
import { Finding } from '@/lib/cross-check';
import { IsoMarks, PhotoInfo, getPhotoBlob } from '@/lib/db';
import { KIND_LABEL, PackContext, Phase, Verdict, checksFor, flangeFacts, isoKey, materialLines, shortName, supportItems } from '@/lib/iso-checks';
import { toDataUrl } from '@/lib/photo';
import { specGroups } from '@/lib/spec-check';
import { familyOf } from '@/lib/support-standard';
import { PRINT, PRINT_OK, beyondOf } from '@/lib/walk';
import type { PidCompare, PairState } from '@/lib/pid-compare';
import { IsoSheet } from '@/lib/iso-parser';
import { ClauseEvidence, clauseEvidence, isKey, liveMark, planOf, sheetProgress, statusOf } from '@/lib/progress';
import { AppSettings, CheckItemState, PunchItem, TestPackData } from '@/types/qc';

export interface ReportData {
  pack: TestPackData;
  sheets: IsoSheet[];
  ctx: PackContext;
  marks: Record<string, IsoMarks>;
  checks: Record<string, CheckItemState>;
  punches: PunchItem[];
  findings: Finding[];
  settings: AppSettings;
  photos: PhotoInfo[];
  cmp?: PidCompare | null;
}

const PAIR: Record<PairState, string> = { OK: 'Khớp', DIFF: 'Khác nhau', ISO: 'Thiếu trên P&ID', PID: 'Thiếu trên ISO', NOTE: 'Cần xem' };
const VERDICT: Record<Verdict, string> = { OK: 'OK', NG: 'NOT OK', NA: 'N/A' };
const WORD = { DONE: 'OK', NG: 'NOT OK', PART: 'Kiểm dở', NONE: '' } as const;
/** ngoài cờ đỏ */
const AWAY = 'Gói test khác';
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('vi-VN') : '');
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function spotName(d: ReportData, iso: string, id: string): string {
  if (id === PRINT) return 'Bản in đã ký';
  const s = d.sheets.find((x) => x.isoDrawing === iso)?.spots.find((x) => x.id === id);
  return s ? (s.tag ?? s.title) : id;
}

export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  // Safari cần thời gian đọc blob trước khi thu hồi
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Thư viện ghi Excel đặt sẵn phông Calibri; đổi sang Arial như mọi hồ sơ khác của app */
function inArial(XLSX: typeof import('xlsx'), file: ArrayBuffer): BlobPart {
  const zip = XLSX.CFB.read(new Uint8Array(file), { type: 'array' });
  const styles = XLSX.CFB.find(zip, '/xl/styles.xml');
  if (!styles) return file;
  const xml = new TextDecoder().decode(new Uint8Array(styles.content as unknown as ArrayLike<number>));
  styles.content = new TextEncoder().encode(xml.replace(/Calibri/g, 'Arial')) as unknown as typeof styles.content;
  return XLSX.CFB.write(zip, { fileType: 'zip', type: 'array', compression: true } as Parameters<typeof XLSX.CFB.write>[1]) as BlobPart;
}

export async function exportExcel(d: ReportData): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const add = (name: string, rows: Record<string, unknown>[], widths: number[]) => {
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Không có dữ liệu' }]);
    ws['!cols'] = widths.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };

  add(
    'Punch List',
    d.punches.map((p, i) => ({
      No: i + 1,
      'PL no.': p.id,
      Cat: p.category,
      Clause: p.clauseId ?? '',
      ISO: p.isoDrawing ? isoKey(p.isoDrawing) : '',
      'Line No.': p.lineNo ?? '',
      Tag: p.tagNo ?? '',
      Title: p.title,
      Description: p.description,
      Status: p.status,
      Photo: p.photoDataUrl ? 'Có trong app' : '',
      'Raised by': p.createdBy,
      Date: when(p.createdAt),
      Closed: when(p.closedAt),
    })),
    [5, 22, 5, 12, 11, 30, 18, 44, 44, 9, 12, 18, 18, 18]
  );

  const evidence = { P02: clauseEvidence(d.sheets, 'P02', d.ctx, d.marks), P05: clauseEvidence(d.sheets, 'P05', d.ctx, d.marks) };
  add(
    'P02-A P05-A',
    [...P02A_CHECKLIST_ITEMS, ...P05A_CHECKLIST_ITEMS].map((c) => {
      const e = evidence[c.sheet === 'P02-A' ? 'P02' : 'P05'].get(c.clauseNo);
      const st = d.checks[c.id];
      return {
        Form: c.sheet,
        Item: c.clauseNo,
        Description: c.officialTextEn,
        Result: st?.status === 'PASS' ? 'OK' : st?.status === 'NA' ? 'N/A' : st?.status === 'PUNCH' ? 'PUNCH' : '',
        'PL no. / Note': [st?.punchId, st?.notes].filter(Boolean).join(' '),
        'ISO checks OK': e?.done ?? '',
        'ISO checks NOT OK': e?.ng ?? '',
        'ISO checks total': e?.total ?? '',
        Updated: when(st?.updatedAt),
      };
    }),
    [8, 6, 80, 9, 26, 14, 18, 16, 18]
  );

  for (const phase of ['P02', 'P05'] as Phase[]) {
    const rows: Record<string, unknown>[] = [];
    for (const sh of d.sheets) {
      const m = d.marks[sh.isoDrawing]?.[phase] ?? {};
      const seen = m[PRINT];
      if (seen?.c[PRINT_OK])
        rows.push({ ISO: isoKey(sh.isoDrawing), 'Rev ISO': sh.rev, 'Rev lúc kiểm': seen.rev ?? sh.rev, 'Còn hiệu lực': liveMark(seen, sh) ? 'Có' : 'Không, ISO đã đổi Rev', Type: 'Bản in', Tag: `Rev ${seen.rev ?? sh.rev}`, Clause: '1.01', Check: 'Bản in của nhà thầu đúng Rev', Requirement: '', Result: VERDICT[seen.c[PRINT_OK]], Method: 'Từng vị trí', Note: seen.note ?? '', By: seen.by, At: when(seen.at) });
      for (const s of sh.spots) {
        const mk = m[s.id];
        if (!mk) continue;
        const plan = planOf(sh, phase, d.ctx).get(s.id);
        const lines = [
          ...materialLines(s, sh, d.ctx).map((x) => ({ id: x.id, clause: plan?.find((q) => q.id === x.id)?.clause ?? '', text: `${x.letter} ${x.name} ${x.row.ns}" – ${x.row.desc}`, expect: x.here })),
          ...checksFor(s, sh, phase, d.ctx).map((x) => ({ id: x.id, clause: x.clause, text: x.text, expect: x.expect ?? '' })),
        ];
        for (const l of lines) {
          const v = mk.c[l.id];
          if (!v) continue;
          rows.push({ ISO: isoKey(sh.isoDrawing), 'Rev ISO': sh.rev, 'Rev lúc kiểm': mk.rev ?? sh.rev, 'Còn hiệu lực': liveMark(mk, sh) ? 'Có' : 'Không, ISO đã đổi Rev', Type: KIND_LABEL[s.kind], Tag: s.tag ?? s.title, Clause: l.clause, Check: l.text, Requirement: l.expect, Result: VERDICT[v], Method: mk.bulk ? 'Theo nhóm' : 'Từng vị trí', Note: mk.note ?? '', By: mk.by, At: when(mk.at) });
        }
      }
    }
    add(phase === 'P02' ? 'ISO P02-A' : 'ISO P05-A', rows, [11, 8, 12, 22, 12, 20, 8, 70, 40, 9, 12, 30, 18, 18]);
  }

  add(
    'Flange',
    d.sheets.flatMap((sh) =>
      sh.spots
        .filter((s) => s.kind === 'FLANGE' && s.tag)
        .map((s) => {
          const f = flangeFacts(s, sh, d.ctx);
          const hue = f.bolt && boltColour(f.bolt.desc);
          const st = (ph: Phase) => (s.out ? AWAY : WORD[statusOf(planOf(sh, ph, d.ctx).get(s.id), liveMark(d.marks[sh.isoDrawing]?.[ph]?.[s.id], sh))]);
          return {
            'Unique tag': `${isoKey(sh.isoDrawing)}-${s.tag}`,
            Callout: s.lines[0] ?? '',
            'Size ISO': f.sizeText,
            Rating: f.rating,
            Facing: f.pairing,
            Gasket: f.gasket ? shortName(f.gasket) : '',
            Material: f.material,
            'Bolts/joint': f.boltsHere ?? '',
            'Torque Nm': f.torque.nm ?? 'Theo hãng',
            'Max Nm': f.torque.max ?? '',
            'Torque ref': f.torque.ref,
            'Torque note': f.faceNote ?? f.torque.warn ?? f.torque.other?.text ?? '',
            'Bolt material': f.bolt?.desc ?? '',
            'Bolt colour': hue ? `${hue.en} RAL ${hue.ral}` : '',
            'P-05A': f.record?.sizeClassType ?? 'Không có',
            'P02-A': st('P02'),
            'P05-A': st('P05'),
          };
        })
    ),
    [18, 16, 9, 8, 9, 20, 12, 11, 10, 8, 34, 46, 44, 18, 14, 14, 14]
  );

  const weld = { WELD: 'Phải hàn đế', FREE: 'Không hàn đế', BOLT: 'Bắt bolt', PIPE: 'Hàn vào pipe', NONE: 'Liner plate' } as const;
  add(
    'Support',
    d.sheets.flatMap((sh) =>
      sh.spots
        .filter((s) => s.kind === 'SUPPORT')
        .map((s) => {
          const items = supportItems(s, sh).flatMap(({ item }) => (item ? [item] : []));
          const rec = findSupport(d.ctx.supports, s.tag);
          const st = (ph: Phase) => (s.out ? AWAY : WORD[statusOf(planOf(sh, ph, d.ctx).get(s.id), liveMark(d.marks[sh.isoDrawing]?.[ph]?.[s.id], sh))]);
          const bad = specGroups(s, sh, d.ctx).flatMap((g) => g.list.filter((v) => v.level === 'NG' || v.level === 'WARN').map((v) => v.text));
          return {
            ISO: isoKey(sh.isoDrawing),
            Support: s.tag ?? s.title,
            Type: items.map((i) => i.raw).join('; '),
            Function: items.map((i) => familyOf(i)?.name ?? '').join('; '),
            Weld: items.map((i) => { const f = familyOf(i); return f ? weld[f.weld] : ''; }).join('; '),
            'H mm': items.map((i) => i.h ?? '').join('; '),
            Frame: rec?.sps ? `SPS ${rec.sps.drawingNo} Rev ${rec.sps.rev}: ${rec.memberSizes.join(', ')}` : (rec?.supportCode ?? ''),
            'Cần làm rõ': bad.join('; '),
            'P02-A': st('P02'),
            'P05-A': st('P05'),
          };
        })
    ),
    [11, 22, 30, 44, 16, 8, 16, 60, 9, 9]
  );

  add(
    'Photos',
    d.photos.map((p) => ({
      ISO: isoKey(p.iso),
      'Vị trí': spotName(d, p.iso, p.spotId),
      Phase: p.phase === 'P02' ? 'P02-A' : 'P05-A',
      'Loại / Punch': p.punchCat ? `Punch Cat ${p.punchCat}${p.punchId ? ` (${p.punchId})` : ''}` : 'Hiện trường',
      'Ghi chú / Note': p.text,
      By: p.by,
      At: when(p.at),
    })),
    [11, 26, 9, 24, 44, 18, 18]
  );

  if (d.cmp?.bySheet.size)
    add(
      'ISO vs PID',
      [...[...d.cmp.bySheet].flatMap(([, list]) => list), ...d.cmp.extra.filter((x) => !x.iso)]
        .sort((a, b) => Number(a.state === 'OK') - Number(b.state === 'OK'))
        .map((x) => ({
          ISO: x.iso ? isoKey(x.iso) : '',
          'P&ID': d.pack.pids.find((q) => q.sourcePage === x.page)?.pidNo ?? '',
          Group: x.group,
          Item: x.name,
          Result: PAIR[x.state],
          'ISO ghi': x.isoText,
          'P&ID ghi': x.pidText,
          Note: x.why ?? '',
          'Punch đề xuất': x.punch?.title ?? '',
        })),
      [11, 32, 20, 30, 17, 34, 34, 50, 70]
    );

  add(
    'Doc findings',
    d.findings.map((f, i) => ({ No: i + 1, Level: f.level === 'ERROR' ? 'Khác nhau' : 'Cần xác nhận', Group: f.group, Title: f.title, Detail: f.detail, Clause: f.clause, 'PDF page': [f.page, f.otherPage].filter(Boolean).join(', ') })),
    [5, 14, 14, 60, 80, 22, 10]
  );

  const { sup, pms } = d.ctx.std;
  add(
    'About',
    [
      { Item: 'Bản quyền', Value: COPYRIGHT },
      { Item: 'App', Value: `Block B Piping QC ${APP_VERSION}` },
      { Item: 'Lập lúc', Value: when(new Date().toISOString()) },
      { Item: 'Pipe Support Standard', Value: sup ? `${sup.docNo} Rev ${sup.rev}` : '' },
      { Item: 'Piping Material Specification', Value: pms ? `${pms.docNo} Rev ${pms.rev}` : '' },
    ],
    [32, 60]
  );
  wb.Props = { Title: `${d.pack.cover.testPackNo} QC Report`, Author: OWNER, Company: OWNER };

  const out = inArial(XLSX, XLSX.write(wb, { bookType: 'xlsx', type: 'array', Props: wb.Props }) as ArrayBuffer);
  saveBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${d.pack.cover.testPackNo}_QC_Report.xlsx`);
}

function evidenceText(e?: ClauseEvidence): string {
  if (!e) return '';
  const left = e.total - e.done - e.ng;
  return `ISO: ${e.done}/${e.total} OK${e.ng ? `, ${e.ng} NOT OK` : ''}${left ? `, ${left} chưa kiểm` : ''}`;
}

/** Cửa sổ báo cáo là trang riêng nên phải khai lại phông cho máy không có Arial */
const ARIAL = ([400, 700] as const)
  .flatMap((w) => (['latin', 'vietnamese'] as const).map((s) => `@font-face{font-family:Arial;font-weight:${w};src:${w === 400 ? "local('Arial')" : "local('Arial Bold')"},url('${typeof location === 'undefined' ? '' : location.origin}/fonts/arimo-${s}-${w}-normal.woff2') format('woff2');${s === 'vietnamese' ? 'unicode-range:U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB' : ''}}`))
  .join('');

/** Bố cục theo form ITR gốc: Item – mô tả – OK – N/A – PL no. */
export function reportHtml(d: ReportData, phase: Phase, shots: { url: string; name: string; note: string }[] = []): string {
  const { pack } = d;
  const items = phase === 'P02' ? P02A_CHECKLIST_ITEMS : P05A_CHECKLIST_ITEMS;
  const ev = clauseEvidence(d.sheets, phase, d.ctx, d.marks);
  const row = (c: (typeof items)[number]) => {
    const st = d.checks[c.id];
    return `<tr><td class="n">${c.clauseNo}</td><td>${esc(c.officialTextEn)}<div class="ev">${esc(evidenceText(ev.get(c.clauseNo)))}</div></td><td class="c">${st?.status === 'PASS' ? 'OK' : ''}</td><td class="c">${st?.status === 'NA' ? 'N/A' : ''}</td><td>${esc([st?.punchId, st?.notes].filter(Boolean).join(' '))}</td></tr>`;
  };
  const isoRows = d.sheets
    .map((s) => {
      const p = sheetProgress(s, phase, d.ctx, d.marks[s.isoDrawing]);
      const bulk = s.spots.filter((x) => isKey(x) && liveMark(d.marks[s.isoDrawing]?.[phase]?.[x.id], s)?.bulk).length;
      const print = liveMark(d.marks[s.isoDrawing]?.[phase]?.[PRINT], s)?.c[PRINT_OK];
      return `<tr><td class="nw">${esc(isoKey(s.isoDrawing))}</td><td>${esc(s.rev)}</td><td>${print ? (print === 'NG' ? 'Sai Rev' : 'Đúng Rev') : ''}</td><td class="nw">${esc(s.lineNo)}</td><td class="c">${p.done}/${p.total}</td><td class="c">${p.ng || ''}</td><td class="c">${bulk || ''}</td></tr>`;
    })
    .join('');
  const away = d.sheets.flatMap((s) => {
    const n = beyondOf(s).length;
    return n ? [`${isoKey(s.isoDrawing)} (${n} vị trí)`] : [];
  });
  const punches = d.punches.filter((p) => !p.clauseId || p.clauseId.startsWith(phase === 'P02' ? 'P02A' : 'P05A'));
  const title = phase === 'P02' ? 'Pre-Test Check Sheet' : 'Re-Instatement Certificate';
  const c = pack.cover;
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.testPackNo)} ${phase === 'P02' ? 'P02-A' : 'P05-A'}</title><style>
${ARIAL}
*{font-family:Arial,Helvetica,sans-serif;box-sizing:border-box}body{margin:12mm;color:#111;font-size:11pt}h1{font-size:13pt;text-align:center;margin:0}h2{font-size:12pt;margin:16px 0 4px}
table{width:100%;border-collapse:collapse;margin-top:8px}td,th{border:1px solid #333;padding:4px 6px;vertical-align:top;text-align:left}th{background:#e5e7eb}.nw{white-space:nowrap}.n{width:44px;font-weight:bold}.c{text-align:center;white-space:nowrap}
.ev{color:#334155;font-size:10pt}.sec td{background:#e5e7eb;font-weight:bold}.sig td{height:58px}.shots{display:grid;grid-template-columns:1fr 1fr;gap:10px}figure{margin:0;break-inside:avoid}figure img{width:100%;max-height:240px;object-fit:contain;border:1px solid #333}figcaption{font-size:10pt}thead{display:table-header-group}tr{break-inside:avoid}button{font-size:14pt;padding:10px 18px;margin-bottom:12px}@media print{button{display:none}body{margin:0}@page{size:A4;margin:12mm}}
</style></head><body><button onclick="print()">In hoặc lưu PDF</button>
<h1>VIETNAM BLOCK B GAS PROJECT</h1><h1>INSTALLATION INSPECTION &amp; TEST RECORD</h1>
<table><tr><th>${title}</th><th class="c">${phase === 'P02' ? 'P02-A' : 'P05-A'}</th><th class="c">Rev 00</th></tr></table>
<table><tr><th>Tag number</th><td>${esc(c.testPackNo)}</td><th>System</th><td>${esc(c.system)} ${esc(c.systemDesc)}</td></tr><tr><th>Sub System</th><td>${esc(c.subSystem)} ${esc(c.subSystemDesc)}</td><th>Test Medium / Pressure</th><td>${esc(c.testMedium)} / ${esc(c.testPressureBarg ?? '')} barg</td></tr></table>
<table><thead><tr><th>Item</th><th>Description</th><th class="c">OK</th><th class="c">N/A</th><th>PL no.</th></tr></thead><tbody>
<tr class="sec"><td>1</td><td colspan="4">Preparatory Checks</td></tr>${items.filter((i) => i.section === 'Preparatory Checks').map(row).join('')}
<tr class="sec"><td>2</td><td colspan="4">Inspection Checks</td></tr>${items.filter((i) => i.section === 'Inspection Checks').map(row).join('')}</tbody></table>
<table class="sig"><tr><th></th><th>Completed by</th><th>Verified / Approved by</th><th>Witnessed / Reviewed by</th></tr>
<tr><th>Company</th><td>MPC</td><td></td><td>${esc(d.settings.companyName)}</td></tr><tr><th>Name</th><td></td><td></td><td>${esc(d.settings.inspectorName)}</td></tr><tr class="sig"><th>Signature</th><td></td><td></td><td></td></tr><tr><th>Date</th><td></td><td></td><td></td></tr></table>
${punches.length ? `<h2>Punch list (${punches.length})</h2><table><thead><tr><th>PL no.</th><th>Cat</th><th>ISO / Tag</th><th>Nội dung</th><th>Status</th></tr></thead><tbody>${punches.map((p) => `<tr><td>${esc(p.id)}</td><td class="c">${p.category}</td><td>${esc([p.isoDrawing && isoKey(p.isoDrawing), p.tagNo].filter(Boolean).join(' '))}</td><td>${esc(p.title)}. ${esc(p.description)}${p.photoDataUrl ? `<br><img src="${esc(p.photoDataUrl)}" alt="" style="max-width:260px;max-height:200px;margin-top:4px">` : ''}</td><td>${p.status}</td></tr>`).join('')}</tbody></table>` : ''}
<h2>Kết quả đối chiếu theo ISO</h2><table><thead><tr><th>ISO</th><th>Rev</th><th>Bản in</th><th>Line</th><th class="c">Đạt</th><th class="c">Lỗi</th><th class="c">Xác nhận theo nhóm</th></tr></thead><tbody>${isoRows}</tbody></table>${away.length ? `<p class="ev">Ngoài cờ đỏ, gói test khác kiểm, không tính ở bảng trên: ${esc(away.join(', '))}.</p>` : ''}
${shots.length ? `<h2>Ảnh hiện trường (${shots.length})</h2><div class="shots">${shots.map((p) => `<figure><img src="${esc(p.url)}" alt=""><figcaption><b>${esc(p.name)}</b><br>${esc(p.note)}</figcaption></figure>`).join('')}</div>` : ''}
<p class="ev">Lập lúc ${esc(when(new Date().toISOString()))}. Bản này hỗ trợ kiểm tra hiện trường, không thay chữ ký trên form ITR gốc.</p><p class="ev">${esc(COPYRIGHT)}. Block B Piping QC ${APP_VERSION}.</p></body></html>`;
}

export async function openReport(d: ReportData, phase: Phase): Promise<void> {
  // Mở cửa sổ ngay trong thao tác bấm, nếu chờ đọc ảnh xong thì trình duyệt sẽ chặn
  const w = window.open('', '_blank');
  const shots: { url: string; name: string; note: string }[] = [];
  for (const p of d.photos) {
    if (p.phase !== phase) continue;
    const blob = await getPhotoBlob(p.id);
    // Cửa sổ báo cáo đọc thẳng ảnh trong máy; chỉ khi phải lưu thành file mới nhúng ảnh vào
    if (blob) {
      const catTag = p.punchCat ? `[Punch Cat ${p.punchCat}] ` : '';
      const detail = [catTag + (p.text || ''), `${p.by || 'Chưa ghi tên'}, ${when(p.at)}`].filter(Boolean).join(' · ');
      shots.push({ url: w ? URL.createObjectURL(blob) : await toDataUrl(blob), name: `${isoKey(p.iso)} ${spotName(d, p.iso, p.spotId)}`, note: detail });
    }
  }
  const html = reportHtml(d, phase, shots);
  if (w) {
    w.document.write(html);
    w.document.close();
  } else saveBlob(new Blob([html], { type: 'text/html' }), `${d.pack.cover.testPackNo}_${phase === 'P02' ? 'P02-A' : 'P05-A'}.html`);
}
