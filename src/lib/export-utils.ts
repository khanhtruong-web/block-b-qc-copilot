import * as XLSX from 'xlsx';
import { P02A_CHECKLIST_ITEMS, P05A_CHECKLIST_ITEMS } from '@/data/project-standards';
import { CheckItemState, PunchItem, TestPackData } from '@/types/qc';

export function exportPunchAndFlangeExcel(
  pack: TestPackData,
  punches: PunchItem[],
  checkStates: Record<string, CheckItemState>
): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Punch List
  const punchRows = punches.map((p, idx) => ({
    No: idx + 1,
    'Punch ID': p.id,
    'Test Pack': p.packNo,
    Category: `Cat ${p.category}`,
    Discipline: p.discipline,
    Clause: p.clauseId || '-',
    'ISO / Line / Tag': [p.isoDrawing, p.lineNo, p.tagNo].filter(Boolean).join(' | '),
    'PDF Page': p.sourcePage || '-',
    Title: p.title,
    Description: p.description,
    'Spec Reference': p.specRef || '-',
    Status: p.status,
    'Has Photo': p.photoDataUrl ? 'YES (Saved in App JSON)' : 'NO',
    'Raised By': p.createdBy,
    Date: p.createdAt,
  }));
  const wsPunch = XLSX.utils.json_to_sheet(
    punchRows.length
      ? punchRows
      : [{ Info: `Không có Punch List nào mở cho gói ${pack.cover.testPackNo}` }]
  );
  XLSX.utils.book_append_sheet(wb, wsPunch, 'Punch List');

  // Sheet 2: P02-A & P05-A Status
  const checkRows = [...P02A_CHECKLIST_ITEMS, ...P05A_CHECKLIST_ITEMS].map((c) => {
    const st = checkStates[c.id];
    return {
      Sheet: c.sheet,
      Section: c.section,
      Item: c.clauseNo,
      'Official Requirement (EN)': c.officialTextEn,
      'Hướng dẫn kiểm tra (VI)': c.titleVi,
      Status: st?.status || 'PENDING',
      Notes: st?.notes || '',
      'Punch ID': st?.punchId || '',
      'Updated At': st?.updatedAt || '',
    };
  });
  const wsChecks = XLSX.utils.json_to_sheet(checkRows);
  XLSX.utils.book_append_sheet(wb, wsChecks, 'P02A_P05A_Status');

  // Sheet 3: Flange Management Tracker
  const flangeRows = pack.flanges.map((f) => ({
    No: f.no,
    'Unique Tag': f.uniqueTag,
    'ISO Drawing': f.isoDrawing,
    'Joint Tag': f.jointTagNumber,
    'Size/Class/Type': f.sizeClassType,
    Facing: f.facing,
    'GRE Flange': f.isGreFlange ? 'YES' : 'NO',
    'Torque / Tension Spec': f.torqueLoadSpec || '-',
    'Tensioner Pass (Psi)': f.tensionerPassPsi || '-',
    'Tested / Witness': f.testedOrWitness,
    'New Gasket (P05-A)': f.gasketReplacedNew ? 'YES' : 'NO',
    'A12 Flange Cover': f.flangeCoverInstalled ? 'YES' : 'NO',
    Verified: f.verified ? 'OK' : 'PENDING',
    Remarks: f.remarks,
    'PDF Page': f.sourcePage,
  }));
  const wsFlanges = XLSX.utils.json_to_sheet(flangeRows);
  XLSX.utils.book_append_sheet(wb, wsFlanges, 'Flange_Summary');

  // Sheet 4: Traps & Supports
  const trapRows = pack.traps.map((t, i) => ({
    No: i + 1,
    Severity: t.severity,
    Phase: t.phase,
    Category: t.category,
    Title: t.title,
    Description: t.description,
    Action: t.actionRequired,
    Pages: t.sourcePages.join(', '),
  }));
  const wsTraps = XLSX.utils.json_to_sheet(trapRows);
  XLSX.utils.book_append_sheet(wb, wsTraps, 'Junior_Traps');

  XLSX.writeFile(wb, `${pack.cover.testPackNo}_QC_Report.xlsx`);
}

export function exportJsonBackup(
  pack: TestPackData,
  checkStates: Record<string, CheckItemState>,
  punches: PunchItem[]
): void {
  const payload = {
    exportedAt: new Date().toISOString(),
    app: 'Block B Piping QC Copilot',
    pack,
    checkStates,
    punches,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${pack.cover.testPackNo}_QC_Backup.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function openPrintableChecksheetReport(
  pack: TestPackData,
  sheet: 'P02-A' | 'P05-A',
  checkStates: Record<string, CheckItemState>,
  punches: PunchItem[],
  inspectorName: string,
  companyName: string
): void {
  const clauses = sheet === 'P02-A' ? P02A_CHECKLIST_ITEMS : P05A_CHECKLIST_ITEMS;
  const title = sheet === 'P02-A' ? 'PRE-TEST CHECK SHEET (P02-A)' : 'RE-INSTATEMENT CERTIFICATE (P05-A)';
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${pack.cover.testPackNo} - ${sheet}</title>
  <style>
    * { font-family: Arial, Helvetica, sans-serif !important; box-sizing: border-box; }
    body { margin: 18px; color: #111; font-size: 11px; }
    h1 { font-size: 16px; margin: 0 0 4px 0; text-transform: uppercase; }
    h2 { font-size: 12px; margin: 0 0 10px 0; font-weight: normal; color: #333; }
    .meta { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    .meta td, .meta th { border: 1px solid #222; padding: 5px 7px; text-align: left; }
    .meta th { background: #e2e8f0; width: 18%; }
    table.grid { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    table.grid th, table.grid td { border: 1px solid #222; padding: 5px 6px; vertical-align: top; }
    table.grid th { background: #0f172a; color: #fff; font-size: 10px; }
    .sec { background: #cbd5e1; font-weight: bold; }
    .ok { color: #047857; font-weight: bold; }
    .punch { color: #b91c1c; font-weight: bold; }
    .sign { width: 100%; border-collapse: collapse; margin-top: 16px; }
    .sign th, .sign td { border: 1px solid #222; padding: 8px; width: 33.3%; height: 48px; }
    .btn-bar { margin-bottom: 12px; }
    @media print { .btn-bar { display: none; } }
  </style>
</head>
<body>
  <div class="btn-bar">
    <button onclick="window.print()" style="padding:8px 14px;font-weight:bold;background:#0f172a;color:#fff;border:none;border-radius:4px;cursor:pointer;">In / Lưu thành PDF (Arial)</button>
  </div>
  <h1>VIETNAM BLOCK B GAS PROJECT — INSTALLATION INSPECTION & TEST RECORD</h1>
  <h2>${title} | Pipe Spec: ${pack.cover.pipeSpecs.join(', ') || '-'}</h2>
  <table class="meta">
    <tr><th>Test Package No.</th><td><b>${pack.cover.testPackNo}</b></td><th>Test Medium / Press.</th><td>${pack.cover.testMedium} / <b>${pack.cover.testPressureBarg ?? '-'} Barg</b></td></tr>
    <tr><th>System</th><td>${pack.cover.system} — ${pack.cover.systemDesc}</td><th>Sub-System</th><td>${pack.cover.subSystem} — ${pack.cover.subSystemDesc}</td></tr>
    <tr><th>Inspector</th><td>${inspectorName} (${companyName})</td><th>Generated</th><td>${new Date().toLocaleString('vi-VN')}</td></tr>
  </table>
  <table class="grid">
    <thead>
      <tr>
        <th style="width:7%">Item</th>
        <th style="width:52%">Inspection Description (PQPOC Official &amp; Field Check)</th>
        <th style="width:10%">Status</th>
        <th style="width:31%">Site Notes / Punch Ref.</th>
      </tr>
    </thead>
    <tbody>
      <tr class="sec"><td colspan="4">1. Preparatory Checks</td></tr>
      ${clauses
        .filter((c) => c.section === 'Preparatory Checks')
        .map((c) => {
          const st = checkStates[c.id];
          const s = st?.status || 'PENDING';
          const cls = s === 'PASS' ? 'ok' : s === 'PUNCH' ? 'punch' : '';
          return `<tr><td><b>${c.clauseNo}</b></td><td><div>${c.officialTextEn}</div><div style="color:#475569;margin-top:2px;"><i>${c.titleVi}</i></div></td><td class="${cls}">${s}</td><td>${st?.notes || ''}${st?.punchId ? ` [${st.punchId}]` : ''}</td></tr>`;
        })
        .join('')}
      <tr class="sec"><td colspan="4">2. Inspection Checks</td></tr>
      ${clauses
        .filter((c) => c.section === 'Inspection Checks')
        .map((c) => {
          const st = checkStates[c.id];
          const s = st?.status || 'PENDING';
          const cls = s === 'PASS' ? 'ok' : s === 'PUNCH' ? 'punch' : '';
          return `<tr><td><b>${c.clauseNo}</b></td><td><div>${c.officialTextEn}</div><div style="color:#475569;margin-top:2px;"><i>${c.titleVi}</i></div></td><td class="${cls}">${s}</td><td>${st?.notes || ''}${st?.punchId ? ` [${st.punchId}]` : ''}</td></tr>`;
        })
        .join('')}
    </tbody>
  </table>
  ${
    punches.length
      ? `<h3 style="margin:8px 0 4px 0;">Punch List Summary (${punches.length} items)</h3>
         <table class="grid"><thead><tr><th>ID</th><th>Cat</th><th>Tag/ISO</th><th>Description</th><th>Status</th></tr></thead>
         <tbody>${punches
           .map(
             (p) =>
               `<tr><td>${p.id}</td><td>Cat ${p.category}</td><td>${p.isoDrawing || p.lineNo || p.tagNo || '-'}</td><td>${p.title}: ${p.description}</td><td>${p.status}</td></tr>`
           )
           .join('')}</tbody></table>`
      : ''
  }
  <table class="sign">
    <tr><th>Completed by (Contractor)</th><th>Verified / Approved by (QC)</th><th>Witnessed / Reviewed by (Company / IVS)</th></tr>
    <tr><td>Name: ${inspectorName}<br/>Company: ${companyName}<br/>Date:</td><td>Name:<br/>Company:<br/>Date:</td><td>Name:<br/>Company: PQPOC / IVS<br/>Date:</td></tr>
  </table>
</body>
</html>`;

  const w = window.open('', '_blank');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  }
}
