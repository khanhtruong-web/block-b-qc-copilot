import {
  A12_FIVE_COMMON_MISTAKES_VI,
  A12_SEVEN_STEPS_VI,
  BOLT_COLOR_CODE_RAL,
  GRE_TORQUE_TABLE,
  METALLIC_TORQUE_TABLE,
  P02A_CHECKLIST_ITEMS,
  P05A_CHECKLIST_ITEMS,
  SUPPORT_CODE_LIBRARY,
} from '@/data/project-standards';
import {
  A12CoatingRecord,
  AppSettings,
  CheckItemState,
  PunchItem,
  TestPackData,
} from '@/types/qc';

export interface StandaloneHtmlPayload {
  activePackId: string;
  packs: TestPackData[];
  checkStatesByPack: Record<string, Record<string, CheckItemState>>;
  punches: PunchItem[];
  a12Records: A12CoatingRecord[];
  settings: AppSettings;
  standards: {
    p02a: typeof P02A_CHECKLIST_ITEMS;
    p05a: typeof P05A_CHECKLIST_ITEMS;
    greTorque: typeof GRE_TORQUE_TABLE;
    metallicTorque: typeof METALLIC_TORQUE_TABLE;
    boltColors: typeof BOLT_COLOR_CODE_RAL;
    supports: typeof SUPPORT_CODE_LIBRARY;
    a12Steps: typeof A12_SEVEN_STEPS_VI;
    a12Mistakes: typeof A12_FIVE_COMMON_MISTAKES_VI;
  };
  exportedAt: string;
  storageKey: string;
}

function escapeJsonForScriptTag(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

export function buildStandaloneHtmlString(input: {
  activePackId: string;
  packs: TestPackData[];
  checkStatesByPack: Record<string, Record<string, CheckItemState>>;
  punches: PunchItem[];
  a12Records: A12CoatingRecord[];
  settings: AppSettings;
}): string {
  // Never leak personal Gemini API key into exported HTML files
  const safeSettings: AppSettings = {
    ...input.settings,
    geminiApiKey: '',
    map3dBaseUrl: input.settings.map3dBaseUrl || 'https://bb1-3d-piping.vercel.app/',
    opsFindingsUrl:
      input.settings.opsFindingsUrl || 'https://ops-findings-app.vercel.app/?tab=summary',
  };

  const payload: StandaloneHtmlPayload = {
    activePackId: input.activePackId || input.packs[0]?.id || '',
    packs: input.packs,
    checkStatesByPack: input.checkStatesByPack,
    punches: input.punches,
    a12Records: input.a12Records,
    settings: safeSettings,
    standards: {
      p02a: P02A_CHECKLIST_ITEMS,
      p05a: P05A_CHECKLIST_ITEMS,
      greTorque: GRE_TORQUE_TABLE,
      metallicTorque: METALLIC_TORQUE_TABLE,
      boltColors: BOLT_COLOR_CODE_RAL,
      supports: SUPPORT_CODE_LIBRARY,
      a12Steps: A12_SEVEN_STEPS_VI,
      a12Mistakes: A12_FIVE_COMMON_MISTAKES_VI,
    },
    exportedAt: new Date().toISOString(),
    storageKey: `block_b_qc_html_${(input.packs[0]?.cover.testPackNo || 'portable').replace(/[^A-Za-z0-9_-]/g, '_')}`,
  };

  const jsonText = escapeJsonForScriptTag(payload);

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5, viewport-fit=cover" />
  <meta name="theme-color" content="#0F172A" />
  <title>Block B Piping QC Copilot — Standalone Offline HTML</title>
  <style>
    * { font-family: Arial, Helvetica, sans-serif !important; box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #F1F5F9; color: #0F172A; font-size: 14px; }
    body { padding-bottom: 78px; }
    a { color: inherit; text-decoration: none; }
    button, input, select, textarea { font-family: Arial, Helvetica, sans-serif !important; }
    .header { position: sticky; top: 0; z-index: 30; background: #0F172A; color: #fff; padding: 10px 12px; border-bottom: 2px solid #1E293B; }
    .header-inner { max-width: 920px; margin: 0 auto; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
    .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: bold; }
    .badge-amber { background: #FBBF24; color: #0F172A; }
    .badge-green { background: #059669; color: #fff; }
    .badge-red { background: #DC2626; color: #fff; }
    .badge-sky { background: #0284C7; color: #fff; }
    .badge-dark { background: #0F172A; color: #fff; }
    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 10px; padding: 8px 12px; font-size: 12px; font-weight: bold; cursor: pointer; min-height: 38px; }
    .btn:active { opacity: 0.85; }
    .btn-dark { background: #0F172A; color: #fff; }
    .btn-sky { background: #38BDF8; color: #0F172A; }
    .btn-amber { background: #FBBF24; color: #0F172A; }
    .btn-green { background: #059669; color: #fff; }
    .btn-red { background: #DC2626; color: #fff; }
    .btn-outline { background: #fff; color: #0F172A; border: 1.5px solid #CBD5E1; }
    .container { max-width: 920px; margin: 0 auto; padding: 12px; }
    .card { background: #fff; border: 1.5px solid #CBD5E1; border-radius: 14px; padding: 14px; margin-bottom: 12px; box-shadow: 0 1px 2px rgba(15,23,42,0.06); }
    .card-dark { background: #0F172A; color: #fff; border-color: #1E293B; }
    .card-red { background: #FEF2F2; border-color: #DC2626; color: #450A0A; }
    .card-amber { background: #FFFBEB; border-color: #F59E0B; color: #451A03; }
    .card-sky { background: #F0F9FF; border-color: #38BDF8; color: #082F49; }
    .stats-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 10px; }
    @media (min-width: 640px) { .stats-grid { grid-template-columns: repeat(6, 1fr); } }
    .stat-box { background: #1E293B; border-radius: 10px; padding: 8px; text-align: center; }
    .stat-label { font-size: 10px; color: #94A3B8; }
    .stat-val { font-size: 14px; font-weight: bold; margin-top: 2px; }
    .input, .select, .textarea { width: 100%; border: 1.5px solid #CBD5E1; border-radius: 10px; padding: 9px 10px; font-size: 13px; background: #fff; color: #0F172A; }
    .subtabs { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; margin-bottom: 10px; }
    .subtab { border: 1.5px solid #CBD5E1; background: #fff; color: #334155; border-radius: 10px; padding: 8px 12px; font-size: 12px; font-weight: bold; cursor: pointer; white-space: nowrap; }
    .subtab.active { background: #0F172A; color: #fff; border-color: #0F172A; }
    .nav { position: fixed; bottom: 0; left: 0; right: 0; z-index: 40; background: #fff; border-top: 2px solid #0F172A; display: grid; grid-template-columns: repeat(5, 1fr); }
    .nav-btn { border: none; background: #fff; color: #334155; padding: 10px 4px; font-size: 11px; font-weight: bold; cursor: pointer; min-height: 58px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
    .nav-btn.active { background: #0F172A; color: #FCD34D; }
    .row-grid-2 { display: grid; grid-template-columns: 1fr; gap: 8px; }
    @media (min-width: 640px) { .row-grid-2 { grid-template-columns: 1fr 1fr; } }
    .clause-actions { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 8px; }
    .status-btn { border: 1.5px solid #CBD5E1; border-radius: 8px; padding: 8px 4px; font-size: 11px; font-weight: bold; background: #fff; color: #334155; cursor: pointer; }
    .status-btn.pass { background: #059669; color: #fff; border-color: #059669; }
    .status-btn.na { background: #64748B; color: #fff; border-color: #64748B; }
    .status-btn.punch { background: #DC2626; color: #fff; border-color: #DC2626; }
    .status-btn.pending { background: #E2E8F0; color: #0F172A; border-color: #94A3B8; }
    table.tbl { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
    table.tbl th, table.tbl td { border: 1px solid #CBD5E1; padding: 6px 8px; text-align: left; }
    table.tbl th { background: #0F172A; color: #fff; font-size: 11px; }
    .muted { color: #64748B; font-size: 12px; }
    .progress-bar { width: 100%; height: 10px; background: #E2E8F0; border-radius: 99px; overflow: hidden; margin-top: 6px; }
    .progress-fill { height: 100%; background: #059669; }
    @media print { .header, .nav, .no-print { display: none !important; } body { padding-bottom: 0; background: #fff; } }
  </style>
</head>
<body>
  <div id="app"></div>
  <script id="qc-payload" type="application/json">${jsonText}</script>
  <script>
    (function () {
      var rawEl = document.getElementById('qc-payload');
      var baseData = JSON.parse(rawEl.textContent);
      var STORAGE_KEY = baseData.storageKey || 'block_b_qc_html_state';

      function loadState() {
        try {
          var saved = localStorage.getItem(STORAGE_KEY);
          if (saved) {
            var parsed = JSON.parse(saved);
            return {
              activePackId: parsed.activePackId || baseData.activePackId,
              packs: Array.isArray(parsed.packs) && parsed.packs.length ? parsed.packs : baseData.packs,
              checkStatesByPack: parsed.checkStatesByPack || baseData.checkStatesByPack || {},
              punches: Array.isArray(parsed.punches) ? parsed.punches : (baseData.punches || []),
              a12Records: Array.isArray(parsed.a12Records) ? parsed.a12Records : (baseData.a12Records || []),
              settings: Object.assign({}, baseData.settings, parsed.settings || {}),
            };
          }
        } catch (e) {}
        return {
          activePackId: baseData.activePackId,
          packs: baseData.packs,
          checkStatesByPack: baseData.checkStatesByPack || {},
          punches: baseData.punches || [],
          a12Records: baseData.a12Records || [],
          settings: Object.assign({}, baseData.settings),
        };
      }

      var state = loadState();
      var ui = {
        tab: 'PACK',
        packSub: 'TRAPS',
        boltsSub: 'TORQUE',
        search: '',
        checkFilter: 'ALL',
        torqueGre: true,
        torqueSize: '10"',
        torqueRating: '150#',
        chatHistory: [],
        chatBusy: false,
      };

      function saveState() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
      }

      function esc(str) {
        return String(str == null ? '' : str)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function activePack() {
        return state.packs.find(function (p) { return p.id === state.activePackId; }) || state.packs[0] || null;
      }

      function packChecks(packId) {
        return state.checkStatesByPack[packId] || {};
      }

      function openExternal(url, copyText) {
        if (copyText && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(copyText).catch(function () {});
        }
        window.open(url, '_blank', 'noopener,noreferrer');
      }

      function parseSizeNum(s) {
        s = String(s || '').replace(/"/g, '').trim();
        if (!s) return 0;
        if (s.indexOf(' ') >= 0) {
          var p = s.split(/\\s+/);
          var f1 = (p[1] || '').split('/');
          return Number(p[0]) + (f1[1] ? Number(f1[0]) / Number(f1[1]) : 0);
        }
        if (s.indexOf('/') >= 0) {
          var f2 = s.split('/');
          return f2[1] ? Number(f2[0]) / Number(f2[1]) : 0;
        }
        return parseFloat(s) || 0;
      }

      function calcTorque(isGre, sizeStr, rating) {
        var norm = parseSizeNum(sizeStr) || 2;
        if (isGre) {
          var row = baseData.standards.greTorque.find(function (r) { return norm >= r.minIn && norm <= r.maxIn; }) || baseData.standards.greTorque[0];
          return {
            method: 'Hand Torque (Cấm vượt Max Torque bích GRE)',
            init: row.initialNm + ' Nm',
            inc: '+' + row.incrementNm + ' Nm',
            rec: row.recommendedNm + ' Nm',
            max: row.maxNm + ' Nm',
            note: 'Siết KHÔ (PTFE), BẮT BUỘC long-đền phẳng SS316 2 mặt & ron Full Face.'
          };
        }
        var mRow = baseData.standards.metallicTorque.find(function (m) {
          return m.rating === rating && m.flangeSize === sizeStr;
        });
        return {
          method: norm >= 14 ? 'Hydraulic Tensioning / Torque (>=1" Bolt)' : 'Torque Wrench (30% -> 60% -> 100%)',
          init: mRow ? Math.round(mRow.targetTorqueNm * 0.3) + ' Nm' : '30%',
          inc: mRow ? Math.round(mRow.targetTorqueNm * 0.3) + ' Nm' : '+30%',
          rec: mRow ? mRow.targetTorqueNm + ' Nm' : 'Xem bảng 50010-00',
          max: mRow ? Math.round(mRow.targetTorqueNm * 1.1) + ' Nm' : '-',
          note: mRow ? ('Bulong: ' + mRow.boltSize + ' (' + mRow.numBolts + ' con) | Load: ' + mRow.boltLoadKn + ' kN') : 'Tra bảng ASME B16.5 / 50010-00 App. 7'
        };
      }

      function renderPrintable(sheet) {
        var pack = activePack();
        if (!pack) return;
        var list = sheet === 'P02-A' ? baseData.standards.p02a : baseData.standards.p05a;
        var checks = packChecks(pack.id);
        var packPunches = state.punches.filter(function (p) { return p.packId === pack.id; });
        var rowsHtml = list.map(function (c) {
          var st = checks[c.id] || { status: 'PENDING', notes: '' };
          return '<tr><td><b>' + esc(c.clauseNo) + '</b></td><td><div>' + esc(c.officialTextEn) + '</div><div style="color:#475569;margin-top:2px;"><i>' + esc(c.titleVi) + '</i></div></td><td><b>' + esc(st.status) + '</b></td><td>' + esc(st.notes || '') + '</td></tr>';
        }).join('');
        var w = window.open('', '_blank');
        if (!w) return;
        w.document.open();
        w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(pack.cover.testPackNo) + ' - ' + sheet + '</title><style>*{font-family:Arial,Helvetica,sans-serif!important;box-sizing:border-box}body{margin:18px;font-size:11px}table{width:100%;border-collapse:collapse;margin-bottom:12px}th,td{border:1px solid #222;padding:5px;vertical-align:top;text-align:left}th{background:#0F172A;color:#fff}@media print{.noprint{display:none}}</style></head><body><button class="noprint" onclick="window.print()" style="padding:8px 14px;background:#0F172A;color:#fff;font-weight:bold;border:none;border-radius:4px;margin-bottom:10px;cursor:pointer">In / Lưu PDF (Arial)</button><h3>VIETNAM BLOCK B GAS PROJECT — ' + (sheet === 'P02-A' ? 'PRE-TEST CHECK SHEET (P02-A)' : 'RE-INSTATEMENT CERTIFICATE (P05-A)') + '</h3><p><b>Test Pack:</b> ' + esc(pack.cover.testPackNo) + ' | <b>Spec:</b> ' + esc((pack.cover.pipeSpecs || []).join(', ')) + ' | <b>Test Pressure:</b> ' + esc(pack.cover.testPressureBarg) + ' Barg | <b>Inspector:</b> ' + esc(state.settings.inspectorName) + '</p><table><thead><tr><th style="width:7%">Item</th><th style="width:53%">Inspection Description</th><th style="width:10%">Status</th><th style="width:30%">Notes</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' + (packPunches.length ? '<h4>Punch List (' + packPunches.length + ')</h4><table><thead><tr><th>ID</th><th>Cat</th><th>Tag/ISO</th><th>Description</th><th>Status</th></tr></thead><tbody>' + packPunches.map(function(p){return '<tr><td>'+esc(p.id)+'</td><td>'+esc(p.category)+'</td><td>'+esc(p.isoDrawing||p.lineNo||p.tagNo||'-')+'</td><td>'+esc(p.title+': '+p.description)+'</td><td>'+esc(p.status)+'</td></tr>';}).join('') + '</tbody></table>' : '') + '</body></html>');
        w.document.close();
      }

      function exportUpdatedHtml() {
        var pack = activePack();
        var nextPayload = Object.assign({}, baseData, {
          activePackId: state.activePackId,
          packs: state.packs,
          checkStatesByPack: state.checkStatesByPack,
          punches: state.punches,
          a12Records: state.a12Records,
          settings: Object.assign({}, state.settings, { geminiApiKey: '' }),
          exportedAt: new Date().toISOString()
        });
        var safeJson = JSON.stringify(nextPayload).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e').replace(/&/g, '\\\\u0026');
        var docClone = document.documentElement.cloneNode(true);
        var payloadNode = docClone.querySelector('#qc-payload');
        var appNode = docClone.querySelector('#app');
        if (payloadNode) payloadNode.textContent = safeJson;
        if (appNode) appNode.innerHTML = '';
        var htmlOut = '<!DOCTYPE html>\\n' + docClone.outerHTML;
        var blob = new Blob([htmlOut], { type: 'text/html;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'BlockB_QC_' + (pack ? pack.cover.testPackNo : 'Copilot') + '_Standalone.html';
        a.click();
        URL.revokeObjectURL(url);
      }

      function exportJson() {
        var pack = activePack();
        if (!pack) return;
        var obj = {
          exportedAt: new Date().toISOString(),
          app: 'Block B Piping QC Copilot (HTML)',
          pack: pack,
          checkStates: packChecks(pack.id),
          punches: state.punches.filter(function (p) { return p.packId === pack.id; })
        };
        var blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = pack.cover.testPackNo + '_QC_Backup.json';
        a.click();
        URL.revokeObjectURL(url);
      }

      async function askGeminiOnline(questionText) {
        var pack = activePack();
        var key = (state.settings.geminiApiKey || '').trim();
        if (!key) {
          ui.chatHistory.push({ role: 'ai', text: 'Vui lòng nhập Gemini API Key ở Tab [5. Punch/Xuất] -> Cài đặt (lưu an toàn trên máy bạn) để hỏi đáp AI Online.' });
          render();
          return;
        }
        if (!pack) return;
        ui.chatHistory.push({ role: 'user', text: questionText });
        ui.chatBusy = true;
        render();
        try {
          var model = state.settings.geminiModel || 'gemini-2.5-flash';
          var sysPrompt = 'Bạn là Senior QC Piping Inspector (15 năm kinh nghiệm CPP Topside Gas Platform - Vietnam Block B PQPOC/MPC). Trả lời tiếng Việt ngắn gọn, chính xác theo spec PQPOC dựa trên dữ liệu gói Test Pack đang mở.';
          var ctx = JSON.stringify({
            cover: pack.cover,
            traps: pack.traps,
            pids: pack.pids,
            lineList: (pack.lineList || []).slice(0, 35),
            isosCount: (pack.isos || []).length,
            flangesCount: (pack.flanges || []).length,
            supportsCount: (pack.supports || []).length
          });
          var resp = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: sysPrompt }] },
              contents: [{ role: 'user', parts: [{ text: 'DỮ LIỆU GÓI:\\n' + ctx + '\\n\\nCÂU HỎI:\\n' + questionText }] }],
              generationConfig: { temperature: 0.2 }
            })
          });
          var json = await resp.json();
          var text = json && json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts
            ? json.candidates[0].content.parts.map(function (pt) { return pt.text || ''; }).join('\\n')
            : (json && json.error ? ('Lỗi Gemini API: ' + json.error.message) : 'Không có phản hồi.');
          ui.chatHistory.push({ role: 'ai', text: text });
        } catch (err) {
          ui.chatHistory.push({ role: 'ai', text: 'Lỗi mạng khi gọi Gemini API: ' + (err && err.message ? err.message : 'Offline') });
        } finally {
          ui.chatBusy = false;
          render();
        }
      }

      function renderChecksheet(sheet) {
        var pack = activePack();
        if (!pack) return '<div class="card">Chưa có dữ liệu Test Pack.</div>';
        var list = sheet === 'P02-A' ? baseData.standards.p02a : baseData.standards.p05a;
        var checks = packChecks(pack.id);
        var pass = 0, na = 0, punch = 0;
        list.forEach(function (c) {
          var s = (checks[c.id] && checks[c.id].status) || 'PENDING';
          if (s === 'PASS') pass++; else if (s === 'NA') na++; else if (s === 'PUNCH') punch++;
        });
        var pct = Math.round(((pass + na) / list.length) * 100);
        var filtered = list.filter(function (c) {
          var s = (checks[c.id] && checks[c.id].status) || 'PENDING';
          if (ui.checkFilter === 'PENDING') return s === 'PENDING';
          if (ui.checkFilter === 'TRAP') return Boolean(c.juniorTrapWarningVi) || s === 'PUNCH';
          return true;
        });

        return (
          '<div class="card">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
              '<div><div style="font-size:16px;font-weight:bold">Checksheet ' + sheet + ' — ' + esc(pack.cover.testPackNo) + '</div>' +
              '<div class="muted">' + (sheet === 'P02-A' ? 'Pre-Test Line Check (20 mục)' : 'Re-Instatement Certificate (16 mục)') + '</div></div>' +
              '<div style="font-size:18px;font-weight:bold;color:#047857">' + pct + '%</div>' +
            '</div>' +
            '<div class="progress-bar"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
            '<div style="margin-top:8px;font-size:12px;">PASS: <b style="color:#047857">' + pass + '</b> • N/A: <b>' + na + '</b> • PUNCH: <b style="color:#DC2626">' + punch + '</b> • Còn: <b>' + (list.length - pass - na - punch) + '</b></div>' +
            '<div class="subtabs" style="margin-top:10px;margin-bottom:0">' +
              '<button class="subtab ' + (ui.checkFilter === 'ALL' ? 'active' : '') + '" data-action="cfilter" data-val="ALL">Tất cả (' + list.length + ')</button>' +
              '<button class="subtab ' + (ui.checkFilter === 'PENDING' ? 'active' : '') + '" data-action="cfilter" data-val="PENDING">Chưa kiểm</button>' +
              '<button class="subtab ' + (ui.checkFilter === 'TRAP' ? 'active' : '') + '" data-action="cfilter" data-val="TRAP">Có bẫy / Punch</button>' +
            '</div>' +
          '</div>' +
          filtered.map(function (c) {
            var st = checks[c.id] || { status: 'PENDING', notes: '' };
            return (
              '<div class="card" style="border-color:' + (st.status === 'PASS' ? '#10B981' : st.status === 'PUNCH' ? '#DC2626' : '#CBD5E1') + '">' +
                '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">' +
                  '<span class="badge badge-dark">' + esc(c.sheet) + ' • ' + esc(c.clauseNo) + '</span>' +
                  '<span class="muted">' + esc(c.section) + '</span>' +
                '</div>' +
                '<div style="font-weight:bold;margin-top:6px;font-size:14px">' + esc(c.titleVi) + '</div>' +
                '<div class="muted" style="margin-top:2px">' + esc(c.officialTextEn) + '</div>' +
                '<div style="background:#F8FAFC;border-radius:8px;padding:8px;margin-top:8px;font-size:12px;line-height:1.45">' + esc(c.howToCheckVi) + '</div>' +
                (c.juniorTrapWarningVi ? '<div class="card-amber" style="border-radius:8px;padding:8px;margin-top:6px;font-size:12px;font-weight:bold">⚠️ BẪY JUNIOR: ' + esc(c.juniorTrapWarningVi) + '</div>' : '') +
                '<div class="clause-actions">' +
                  '<button class="status-btn ' + (st.status === 'PASS' ? 'pass' : '') + '" data-action="setcheck" data-id="' + esc(c.id) + '" data-status="PASS">✓ PASS</button>' +
                  '<button class="status-btn ' + (st.status === 'NA' ? 'na' : '') + '" data-action="setcheck" data-id="' + esc(c.id) + '" data-status="NA">— N/A</button>' +
                  '<button class="status-btn ' + (st.status === 'PUNCH' ? 'punch' : '') + '" data-action="setcheck" data-id="' + esc(c.id) + '" data-status="PUNCH">! PUNCH</button>' +
                  '<button class="status-btn ' + (st.status === 'PENDING' ? 'pending' : '') + '" data-action="setcheck" data-id="' + esc(c.id) + '" data-status="PENDING">Chờ</button>' +
                '</div>' +
                '<div style="display:flex;gap:6px;margin-top:8px">' +
                  '<input class="input" data-action="checknote" data-id="' + esc(c.id) + '" value="' + esc(st.notes || '') + '" placeholder="Ghi chú thực địa..." style="padding:7px 9px;font-size:12px">' +
                  '<button class="btn btn-red" data-action="quickpunch" data-id="' + esc(c.id) + '" style="white-space:nowrap">+ Punch</button>' +
                '</div>' +
              '</div>'
            );
          }).join('')
        );
      }

      function render() {
        var pack = activePack();
        var mapBase = (state.settings.map3dBaseUrl || 'https://bb1-3d-piping.vercel.app/').replace(/\\?.*$/, '');
        var opsBase = state.settings.opsFindingsUrl || 'https://ops-findings-app.vercel.app/?tab=summary';
        var headerHtml =
          '<header class="header">' +
            '<div class="header-inner">' +
              '<div style="min-width:0">' +
                '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
                  '<span class="badge badge-amber">BLOCK B QC • FILE HTML ĐỘC LẬP</span>' +
                  '<span class="badge badge-green">Offline Ready</span>' +
                '</div>' +
                '<div style="margin-top:4px;display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
                  (state.packs.length > 1
                    ? '<select class="select" id="packSwitcher" style="width:auto;padding:4px 8px;font-size:12px;font-weight:bold;background:#1E293B;color:#fff;border-color:#475569">' +
                        state.packs.map(function (p) {
                          return '<option value="' + esc(p.id) + '" ' + (pack && p.id === pack.id ? 'selected' : '') + '>' + esc(p.cover.testPackNo) + ' (' + esc((p.cover.pipeSpecs || []).join('/')) + ')</option>';
                        }).join('') +
                      '</select>'
                    : '<b style="font-size:14px">' + esc(pack ? pack.cover.testPackNo : 'No Pack') + '</b>') +
                '</div>' +
              '</div>' +
              '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
                '<button class="btn btn-amber" data-action="openops" data-code="' + esc(pack ? pack.cover.testPackNo : '') + '">OPS Findings</button>' +
                '<button class="btn btn-sky" data-action="openmap" data-code="' + esc(pack ? pack.cover.testPackNo : '') + '">Map 3D</button>' +
                '<button class="btn btn-green" data-action="exporthtml">Lưu HTML</button>' +
              '</div>' +
            '</div>' +
          '</header>';

        var bodyHtml = '';

        if (ui.tab === 'PACK' && pack) {
          var q = ui.search.trim().toLowerCase();
          var subHtml = '';
          if (ui.packSub === 'TRAPS') {
            subHtml = (pack.traps || []).map(function (t) {
              return '<div class="card ' + (t.severity === 'CRITICAL' ? 'card-red' : 'card-amber') + '">' +
                '<div style="display:flex;justify-content:space-between;gap:6px"><span class="badge ' + (t.severity === 'CRITICAL' ? 'badge-red' : 'badge-amber') + '">' + esc(t.category) + '</span><span class="badge badge-dark">' + esc(t.phase) + '</span></div>' +
                '<div style="font-weight:bold;margin-top:6px">' + esc(t.title) + '</div>' +
                '<div style="font-size:12px;margin-top:4px;line-height:1.45">' + esc(t.description) + '</div>' +
                '<div style="background:#fff;border-radius:8px;padding:8px;margin-top:8px;font-size:12px;font-weight:bold;color:#0F172A">✓ Hành động QC: ' + esc(t.actionRequired) + '</div>' +
              '</div>';
            }).join('');
          } else if (ui.packSub === 'ISOS') {
            var isos = (pack.isos || []).filter(function (i) { return !q || (i.isoDrawing + ' ' + i.lineNo).toLowerCase().indexOf(q) >= 0; });
            subHtml = isos.map(function (i) {
              return '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap"><div><b>' + esc(i.isoDrawing) + '</b><div class="muted">' + esc(i.lineNo) + ' • Rev ' + esc(i.rev) + ' • Tr.' + i.sourcePage + '</div></div><button class="btn btn-sky" data-action="openmap" data-code="' + esc(i.lineNo || i.isoDrawing) + '">Map 3D</button></div>' +
              (i.removeItems && i.removeItems.length ? '<div style="margin-top:6px;color:#B91C1C;font-size:12px;font-weight:bold">Tháo trước P02-A: ' + esc(i.removeItems.map(function(r){return r.tagOrDesc;}).join(', ')) + '</div>' : '') + '</div>';
            }).join('');
          } else if (ui.packSub === 'PIDS') {
            subHtml = (pack.pids || []).map(function (p) {
              return '<div class="card"><b>' + esc(p.pidNo) + '</b> (Rev ' + esc(p.rev) + ', Tr.' + p.sourcePage + ')<div class="muted">' + esc(p.title) + '</div>' +
              ((p.mocRefs && p.mocRefs.length) || (p.redMarkupHints && p.redMarkupHints.length) ? '<div style="margin-top:6px;background:#FEF3C7;padding:6px 8px;border-radius:6px;font-size:12px"><b>MOC / Đỏ:</b> ' + esc([].concat(p.mocRefs || [], p.redMarkupHints || []).join(' | ')) + '</div>' : '') + '</div>';
            }).join('');
          } else if (ui.packSub === 'LINES') {
            var lines = (pack.lineList || []).filter(function (l) { return !q || (l.lineNo + ' ' + l.pipeSpec).toLowerCase().indexOf(q) >= 0; });
            subHtml = lines.map(function (l) {
              return '<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div><b>' + esc(l.lineNo) + '</b> <span class="badge badge-dark">' + esc(l.pipeSpec) + '</span><div class="muted">Test: ' + esc(l.testPressureBarg) + ' Barg • Sơn: ' + esc(l.paintingCode) + '</div></div><button class="btn btn-sky" data-action="openmap" data-code="' + esc(l.lineNo) + '">3D</button></div>';
            }).join('');
          } else if (ui.packSub === 'SPOOLS') {
            var spools = (pack.spools || []).filter(function (s) { return !q || (s.spoolNo + ' ' + s.lineNo).toLowerCase().indexOf(q) >= 0; }).slice(0, 80);
            subHtml = spools.map(function (s) {
              return '<div class="card" style="padding:10px;display:flex;justify-content:space-between;align-items:center;gap:6px"><div><b>#' + s.itemNo + ' • ' + esc(s.spoolNo) + '</b><div class="muted">' + esc(s.lineNo) + (s.comment ? ' • ' + esc(s.comment) : '') + '</div></div><button class="btn btn-sky" data-action="openmap" data-code="' + esc(s.lineNo) + '">3D</button></div>';
            }).join('');
          }

          bodyHtml =
            '<div class="card card-dark">' +
              '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">' +
                '<div><span class="badge badge-amber">' + esc((pack.cover.pipeSpecs || []).join(' / ')) + '</span> <span style="font-size:12px;color:#7DD3FC">' + esc(pack.cover.system) + ' • ' + esc(pack.cover.subSystem) + '</span><h2 style="margin:6px 0 2px 0;font-size:18px">' + esc(pack.cover.testPackNo) + '</h2><div style="font-size:12px;color:#CBD5E1">' + esc(pack.cover.subSystemDesc) + '</div></div>' +
                '<div style="display:flex;gap:6px"><button class="btn btn-sky" data-action="openmap" data-code="' + esc(pack.cover.testPackNo) + '">Map 3D</button><button class="btn btn-amber" data-action="openops" data-code="' + esc(pack.cover.testPackNo) + '">OPS Findings</button></div>' +
              '</div>' +
              '<div class="stats-grid">' +
                '<div class="stat-box"><div class="stat-label">Áp thử</div><div class="stat-val" style="color:#FCD34D">' + esc(pack.cover.testPressureBarg) + ' Barg</div></div>' +
                '<div class="stat-box"><div class="stat-label">Spools</div><div class="stat-val">' + (pack.spools || []).length + '</div></div>' +
                '<div class="stat-box"><div class="stat-label">Lines/ISOs</div><div class="stat-val">' + (pack.lineList || []).length + '/' + (pack.isos || []).length + '</div></div>' +
                '<div class="stat-box"><div class="stat-label">Mối bích</div><div class="stat-val" style="color:#7DD3FC">' + (pack.flanges || []).length + '</div></div>' +
                '<div class="stat-box"><div class="stat-label">Supports</div><div class="stat-val">' + (pack.supports || []).length + '</div></div>' +
                '<div class="stat-box"><div class="stat-label">Bẫy</div><div class="stat-val" style="color:#F87171">' + (pack.traps || []).length + '</div></div>' +
              '</div>' +
            '</div>' +
            '<div class="card card-sky">' +
              '<div style="font-weight:bold;font-size:14px">Hỏi đáp AI Senior QC Online (Gemini) & Nạp thêm JSON Backup</div>' +
              '<div style="font-size:12px;margin-top:3px">File HTML chạy 100% offline. Khi có mạng và nhập Gemini API Key ở tab 5, bạn có thể hỏi đáp trực tiếp về gói này.</div>' +
              (ui.chatHistory.length ? '<div style="margin-top:8px;max-height:200px;overflow-y:auto;background:#fff;border:1px solid #BAE6FD;border-radius:10px;padding:8px">' + ui.chatHistory.map(function (m) {
                return '<div style="margin-bottom:6px;padding:6px 8px;border-radius:8px;font-size:12px;background:' + (m.role === 'user' ? '#0F172A;color:#fff' : '#F0F9FF;color:#0F172A') + '"><b>' + (m.role === 'user' ? 'Bạn:' : 'Senior QC AI:') + '</b><div style="white-space:pre-wrap;margin-top:2px">' + esc(m.text) + '</div></div>';
              }).join('') + '</div>' : '') +
              '<form id="aiForm" style="display:flex;gap:6px;margin-top:8px">' +
                '<input class="input" id="aiInput" placeholder="VD: Lực siết bích 10&quot; GRE? Hoặc gói này cần tháo mục nào?" />' +
                '<button class="btn btn-dark" type="submit" ' + (ui.chatBusy ? 'disabled' : '') + '>' + (ui.chatBusy ? '...' : 'Hỏi AI') + '</button>' +
              '</form>' +
              '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
                '<label class="btn btn-outline" style="margin:0"><input type="file" id="jsonImportInput" accept="application/json" style="display:none">Nạp thêm gói từ JSON Backup</label>' +
              '</div>' +
            '</div>' +
            '<div class="subtabs">' +
              '<button class="subtab ' + (ui.packSub === 'TRAPS' ? 'active' : '') + '" data-action="psub" data-val="TRAPS">Bẫy Junior (' + (pack.traps || []).length + ')</button>' +
              '<button class="subtab ' + (ui.packSub === 'ISOS' ? 'active' : '') + '" data-action="psub" data-val="ISOS">ISOs (' + (pack.isos || []).length + ')</button>' +
              '<button class="subtab ' + (ui.packSub === 'PIDS' ? 'active' : '') + '" data-action="psub" data-val="PIDS">P&amp;IDs (' + (pack.pids || []).length + ')</button>' +
              '<button class="subtab ' + (ui.packSub === 'LINES' ? 'active' : '') + '" data-action="psub" data-val="LINES">Lines (' + (pack.lineList || []).length + ')</button>' +
              '<button class="subtab ' + (ui.packSub === 'SPOOLS' ? 'active' : '') + '" data-action="psub" data-val="SPOOLS">P01-A (' + (pack.spools || []).length + ')</button>' +
            '</div>' +
            (ui.packSub !== 'TRAPS' ? '<input class="input" id="packSearch" value="' + esc(ui.search) + '" placeholder="Tìm kiếm ISO, Line, Spool..." style="margin-bottom:10px">' : '') +
            subHtml;
        } else if (ui.tab === 'P02A') {
          bodyHtml = renderChecksheet('P02-A');
        } else if (ui.tab === 'P05A') {
          bodyHtml = renderChecksheet('P05-A');
        } else if (ui.tab === 'BOLTS' && pack) {
          var tRec = calcTorque(ui.torqueGre, ui.torqueSize, ui.torqueRating);
          var bHtml = '';
          if (ui.boltsSub === 'TORQUE') {
            bHtml =
              '<div class="card card-red" style="font-size:12px;font-weight:bold">⚠️ AN TOÀN XÌ BÍCH (50010-00 Sec 5.11): Bắt buộc xả áp về 0 Barg trước khi siết lại!</div>' +
              '<div class="card">' +
                '<div style="font-weight:bold;margin-bottom:8px">Tra cứu nhanh Lực Siết Bích (50006-00 &amp; 50010-00)</div>' +
                '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">' +
                  '<select class="select" id="tKind"><option value="GRE" ' + (ui.torqueGre ? 'selected' : '') + '>GRE/FRP (FF)</option><option value="METAL" ' + (!ui.torqueGre ? 'selected' : '') + '>Thép/Cu-Ni</option></select>' +
                  '<select class="select" id="tSize">' + ['3/4"','1"','1.5"','2"','3"','4"','6"','8"','10"','12"','14"','16"','18"','20"','24"'].map(function(s){return '<option '+(ui.torqueSize===s?'selected':'')+'>'+s+'</option>';}).join('') + '</select>' +
                  '<select class="select" id="tRat" ' + (ui.torqueGre ? 'disabled' : '') + '>' + ['150#','300#','600#','900#','1500#'].map(function(r){return '<option '+(ui.torqueRating===r?'selected':'')+'>'+r+'</option>';}).join('') + '</select>' +
                '</div>' +
                '<div class="card card-dark" style="margin-top:10px;margin-bottom:0">' +
                  '<div style="color:#7DD3FC;font-weight:bold;font-size:12px">' + esc(tRec.method) + '</div>' +
                  '<div style="margin-top:6px;font-size:13px">Initial: <b>' + esc(tRec.init) + '</b> | Target: <b style="color:#34D399">' + esc(tRec.rec) + '</b> | Max (Cấm vượt): <b style="color:#F87171">' + esc(tRec.max) + '</b></div>' +
                  '<div style="font-size:11px;color:#CBD5E1;margin-top:4px">' + esc(tRec.note) + '</div>' +
                '</div>' +
              '</div>' +
              '<div class="card"><b>Flange Tracker (' + (pack.flanges || []).length + ' mối bích)</b>' +
                (pack.flanges || []).slice(0, 60).map(function (fl) {
                  return '<div style="border-top:1px solid #E2E8F0;padding:8px 0;font-size:12px">' +
                    '<div><b>#' + fl.no + ' • ' + esc(fl.uniqueTag) + '</b> <span class="badge badge-dark">' + esc(fl.sizeClassType || fl.sizeInch) + '</span> ' + (fl.facing === 'RF' || fl.facing === 'UNKNOWN' ? '<span class="badge badge-red">' + esc(fl.facing) + '</span>' : '') + '</div>' +
                    '<div class="muted">' + esc(fl.isoDrawing) + '</div>' +
                    '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">' +
                      '<button class="btn ' + (fl.verified ? 'btn-green' : 'btn-outline') + '" style="min-height:32px;padding:4px 8px;font-size:11px" data-action="togglefl" data-tag="' + esc(fl.uniqueTag) + '" data-field="verified">' + (fl.verified ? '✓ Đã kiểm lực' : 'Xác nhận lực') + '</button>' +
                      '<button class="btn ' + (fl.gasketReplacedNew ? 'btn-sky' : 'btn-outline') + '" style="min-height:32px;padding:4px 8px;font-size:11px" data-action="togglefl" data-tag="' + esc(fl.uniqueTag) + '" data-field="gasketReplacedNew">' + (fl.gasketReplacedNew ? '✓ Đã thay Ron Mới' : 'Ron Mới') + '</button>' +
                      '<button class="btn ' + (fl.flangeCoverInstalled ? 'btn-red' : 'btn-outline') + '" style="min-height:32px;padding:4px 8px;font-size:11px" data-action="togglefl" data-tag="' + esc(fl.uniqueTag) + '" data-field="flangeCoverInstalled">' + (fl.flangeCoverInstalled ? '✓ Flange Cover A12' : 'Cover A12') + '</button>' +
                    '</div>' +
                  '</div>';
                }).join('') +
              '</div>';
          } else if (ui.boltsSub === 'SUPPORTS') {
            bHtml =
              '<div class="card card-amber"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div><b>OPS Findings &amp; Action Tracking</b><div style="font-size:12px">Tra cứu lỗi &amp; hành động khắc phục Pipe Support trực tiếp trên app OPS Findings.</div></div><button class="btn btn-dark" data-action="openops" data-code="' + esc(pack.cover.testPackNo) + '">Mở OPS Findings</button></div></div>' +
              '<div class="card"><b>Pipe Supports trong gói (' + (pack.supports || []).length + ')</b>' +
                (pack.supports || []).slice(0, 60).map(function (sp) {
                  return '<div style="border-top:1px solid #E2E8F0;padding:8px 0;font-size:12px;display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">' +
                    '<div><b>' + esc(sp.tag) + '</b> <span class="badge badge-dark">' + esc(sp.supportCode) + '</span><div class="muted">' + esc(sp.lineNo) + ' • Tr.' + sp.sourcePage + '</div></div>' +
                    '<div style="display:flex;gap:6px">' +
                      '<button class="btn btn-amber" style="min-height:32px;padding:4px 8px;font-size:11px" data-action="openops" data-code="' + esc(sp.tag) + '">OPS</button>' +
                      '<button class="btn ' + (sp.verified ? 'btn-green' : 'btn-outline') + '" style="min-height:32px;padding:4px 8px;font-size:11px" data-action="togglesp" data-tag="' + esc(sp.tag) + '">' + (sp.verified ? '✓ Đạt' : 'Xác nhận') + '</button>' +
                    '</div>' +
                  '</div>';
                }).join('') +
              '</div>' +
              '<div class="card"><b>Thư viện Support Code Block B</b>' +
                baseData.standards.supports.map(function (lib) {
                  return '<div style="border-top:1px solid #E2E8F0;padding:8px 0;font-size:12px"><b>' + esc(lib.code) + '</b> — ' + esc(lib.titleVi) + (lib.odTrapNote ? '<div style="color:#B91C1C;font-weight:bold;margin-top:2px">' + esc(lib.odTrapNote) + '</div>' : '') + '</div>';
                }).join('') +
              '</div>';
          } else {
            bHtml =
              '<div class="card card-red"><b>Cổng Chống Cháy GRE Hệ A12 (PSX-111 &gt;= 7mm / RP-10 &gt;= 2mm)</b><ul style="padding-left:18px;margin:6px 0;font-size:12px">' +
                baseData.standards.a12Steps.map(function (st) { return '<li style="margin-bottom:4px">' + esc(st) + '</li>'; }).join('') +
              '</ul></div>' +
              '<div class="card"><b>5 Lỗi Cấm Ngoài Bãi</b><ul style="padding-left:18px;margin:6px 0;font-size:12px">' +
                baseData.standards.a12Mistakes.map(function (m) { return '<li style="margin-bottom:4px">' + esc(m) + '</li>'; }).join('') +
              '</ul></div>';
          }
          bodyHtml =
            '<div class="subtabs">' +
              '<button class="subtab ' + (ui.boltsSub === 'TORQUE' ? 'active' : '') + '" data-action="bsub" data-val="TORQUE">Lực Siết Bích</button>' +
              '<button class="subtab ' + (ui.boltsSub === 'SUPPORTS' ? 'active' : '') + '" data-action="bsub" data-val="SUPPORTS">Pipe Supports &amp; OPS</button>' +
              '<button class="subtab ' + (ui.boltsSub === 'A12' ? 'active' : '') + '" data-action="bsub" data-val="A12">GRE &amp; A12 FP</button>' +
            '</div>' + bHtml;
        } else if (ui.tab === 'EXPORT' && pack) {
          var pList = state.punches.filter(function (p) { return p.packId === pack.id; });
          bodyHtml =
            '<div class="card">' +
              '<div style="font-size:16px;font-weight:bold">Xuất Hồ Sơ &amp; Lưu File HTML Độc Lập</div>' +
              '<div class="muted" style="margin-top:2px">In PDF P02-A/P05-A chuẩn Font Arial, xuất JSON Backup hoặc lưu lại 1 file .html mới chứa toàn bộ dữ liệu bạn vừa kiểm tra.</div>' +
              '<div class="row-grid-2" style="margin-top:10px">' +
                '<button class="btn btn-dark" data-action="printsheet" data-sheet="P02-A">In Checksheet P02-A (PDF Arial)</button>' +
                '<button class="btn btn-dark" data-action="printsheet" data-sheet="P05-A">In Checksheet P05-A (PDF Arial)</button>' +
                '<button class="btn btn-green" data-action="exporthtml">Lưu thành File HTML Mới (.html)</button>' +
                '<button class="btn btn-outline" data-action="exportjson">Xuất JSON Backup (.json)</button>' +
              '</div>' +
            '</div>' +
            '<div class="card">' +
              '<div style="display:flex;justify-content:space-between;align-items:center"><b>Danh sách Punch List (' + pList.length + ')</b><button class="btn btn-red" data-action="addpunch">+ Tạo Punch Mới</button></div>' +
              (pList.length === 0 ? '<div class="muted" style="margin-top:8px">Chưa có Punch List nào.</div>' : pList.map(function (p) {
                return '<div class="card ' + (p.status === 'OPEN' ? 'card-red' : '') + '" style="margin-top:8px;margin-bottom:0">' +
                  '<div style="display:flex;justify-content:space-between"><b><span class="badge badge-red">CAT ' + esc(p.category) + '</span> ' + esc(p.title) + '</b><span class="badge ' + (p.status === 'OPEN' ? 'badge-red' : 'badge-green') + '">' + esc(p.status) + '</span></div>' +
                  '<div style="font-size:12px;margin-top:4px">' + esc(p.description) + '</div>' +
                  '<div style="display:flex;gap:6px;margin-top:8px"><button class="btn btn-green" style="min-height:32px;font-size:11px" data-action="togglepunch" data-id="' + esc(p.id) + '">' + (p.status === 'OPEN' ? 'Đóng Punch' : 'Mở lại') + '</button><button class="btn btn-outline" style="min-height:32px;font-size:11px;color:#DC2626" data-action="delpunch" data-id="' + esc(p.id) + '">Xóa</button></div>' +
                '</div>';
              }).join('')) +
            '</div>' +
            '<div class="card">' +
              '<b>Cài đặt Inspector, Gemini AI Online, Map 3D &amp; OPS Findings</b>' +
              '<div class="row-grid-2" style="margin-top:8px">' +
                '<div><label class="muted">Tên Inspector</label><input class="input" id="setName" value="' + esc(state.settings.inspectorName) + '"></div>' +
                '<div><label class="muted">Công ty</label><input class="input" id="setComp" value="' + esc(state.settings.companyName) + '"></div>' +
                '<div><label class="muted">Gemini API Key (Chỉ lưu máy bạn)</label><input class="input" type="password" id="setKey" value="' + esc(state.settings.geminiApiKey || '') + '" placeholder="AIza..."></div>' +
                '<div><label class="muted">URL Map 3D</label><input class="input" id="setMap" value="' + esc(mapBase) + '"></div>' +
                '<div><label class="muted">URL OPS Findings</label><input class="input" id="setOps" value="' + esc(opsBase) + '"></div>' +
              '</div>' +
            '</div>';
        }

        var navHtml =
          '<nav class="nav">' +
            [{id:'PACK',l:'1. Test Pack'},{id:'P02A',l:'2. P02-A'},{id:'P05A',l:'3. P05-A'},{id:'BOLTS',l:'4. Bolts/Supp'},{id:'EXPORT',l:'5. Punch/Xuất'}].map(function (n) {
              return '<button class="nav-btn ' + (ui.tab === n.id ? 'active' : '') + '" data-action="nav" data-val="' + n.id + '">' + n.l + '</button>';
            }).join('') +
          '</nav>';

        document.getElementById('app').innerHTML = headerHtml + '<div class="container">' + bodyHtml + '</div>' + navHtml;
      }

      document.addEventListener('click', function (e) {
        var el = e.target.closest('[data-action]');
        if (!el) return;
        var act = el.getAttribute('data-action');
        var pack = activePack();
        if (act === 'nav') { ui.tab = el.getAttribute('data-val'); render(); }
        else if (act === 'psub') { ui.packSub = el.getAttribute('data-val'); ui.search = ''; render(); }
        else if (act === 'bsub') { ui.boltsSub = el.getAttribute('data-val'); render(); }
        else if (act === 'cfilter') { ui.checkFilter = el.getAttribute('data-val'); render(); }
        else if (act === 'exporthtml') { exportUpdatedHtml(); }
        else if (act === 'exportjson') { exportJson(); }
        else if (act === 'printsheet') { renderPrintable(el.getAttribute('data-sheet')); }
        else if (act === 'openmap') {
          var code = el.getAttribute('data-code') || '';
          var mUrl = (state.settings.map3dBaseUrl || 'https://bb1-3d-piping.vercel.app/').replace(/\\?.*$/, '') + '?pack=' + encodeURIComponent(pack ? pack.cover.testPackNo : '') + '&line=' + encodeURIComponent(code);
          openExternal(mUrl, code);
        } else if (act === 'openops') {
          var oCode = el.getAttribute('data-code') || '';
          openExternal(state.settings.opsFindingsUrl || 'https://ops-findings-app.vercel.app/?tab=summary', oCode);
        } else if (act === 'setcheck' && pack) {
          var cid = el.getAttribute('data-id');
          var cst = el.getAttribute('data-status');
          if (!state.checkStatesByPack[pack.id]) state.checkStatesByPack[pack.id] = {};
          var prev = state.checkStatesByPack[pack.id][cid] || {};
          state.checkStatesByPack[pack.id][cid] = { clauseId: cid, status: cst, notes: prev.notes || '', updatedAt: new Date().toISOString() };
          saveState();
          render();
        } else if ((act === 'quickpunch' || act === 'addpunch') && pack) {
          var cId = el.getAttribute('data-id') || '';
          var title = prompt('Tiêu đề Punch List' + (cId ? ' (' + cId + ')' : '') + ':');
          if (!title) return;
          var desc = prompt('Mô tả chi tiết lỗi & hướng xử lý:') || title;
          var cat = prompt('Phân loại Cat (A, B, hay C):', 'A') || 'A';
          var catNorm = (cat.toUpperCase() === 'B' || cat.toUpperCase() === 'C') ? cat.toUpperCase() : 'A';
          state.punches.unshift({
            id: 'PL-' + Date.now().toString().slice(-6),
            packId: pack.id,
            packNo: pack.cover.testPackNo,
            clauseId: cId || undefined,
            category: catNorm,
            discipline: 'PIPING',
            title: title,
            description: desc,
            status: 'OPEN',
            createdBy: state.settings.inspectorName || 'QC Inspector',
            createdAt: new Date().toISOString()
          });
          if (cId) {
            if (!state.checkStatesByPack[pack.id]) state.checkStatesByPack[pack.id] = {};
            state.checkStatesByPack[pack.id][cId] = { clauseId: cId, status: 'PUNCH', notes: title, updatedAt: new Date().toISOString() };
          }
          saveState();
          render();
        } else if (act === 'togglepunch') {
          var pid = el.getAttribute('data-id');
          state.punches = state.punches.map(function (p) { return p.id === pid ? Object.assign({}, p, { status: p.status === 'OPEN' ? 'CLOSED' : 'OPEN' }) : p; });
          saveState();
          render();
        } else if (act === 'delpunch') {
          var did = el.getAttribute('data-id');
          state.punches = state.punches.filter(function (p) { return p.id !== did; });
          saveState();
          render();
        } else if (act === 'togglefl' && pack) {
          var fTag = el.getAttribute('data-tag');
          var fField = el.getAttribute('data-field');
          pack.flanges = (pack.flanges || []).map(function (f) {
            if (f.uniqueTag !== fTag) return f;
            var copy = Object.assign({}, f);
            copy[fField] = !copy[fField];
            return copy;
          });
          saveState();
          render();
        } else if (act === 'togglesp' && pack) {
          var sTag = el.getAttribute('data-tag');
          pack.supports = (pack.supports || []).map(function (s) {
            return s.tag === sTag ? Object.assign({}, s, { verified: !s.verified }) : s;
          });
          saveState();
          render();
        }
      });

      document.addEventListener('input', function (e) {
        var t = e.target;
        var pack = activePack();
        if (t.id === 'packSearch') { ui.search = t.value; render(); var inp = document.getElementById('packSearch'); if (inp) { inp.focus(); inp.setSelectionRange(ui.search.length, ui.search.length); } }
        else if (t.getAttribute('data-action') === 'checknote' && pack) {
          var cid = t.getAttribute('data-id');
          if (!state.checkStatesByPack[pack.id]) state.checkStatesByPack[pack.id] = {};
          var prev = state.checkStatesByPack[pack.id][cid] || { clauseId: cid, status: 'PENDING' };
          state.checkStatesByPack[pack.id][cid] = Object.assign({}, prev, { notes: t.value, updatedAt: new Date().toISOString() });
          saveState();
        }
        else if (t.id === 'setName') { state.settings.inspectorName = t.value; saveState(); }
        else if (t.id === 'setComp') { state.settings.companyName = t.value; saveState(); }
        else if (t.id === 'setKey') { state.settings.geminiApiKey = t.value; saveState(); }
        else if (t.id === 'setMap') { state.settings.map3dBaseUrl = t.value; saveState(); }
        else if (t.id === 'setOps') { state.settings.opsFindingsUrl = t.value; saveState(); }
      });

      document.addEventListener('change', function (e) {
        var t = e.target;
        if (t.id === 'packSwitcher') { state.activePackId = t.value; saveState(); render(); }
        else if (t.id === 'tKind') { ui.torqueGre = t.value === 'GRE'; render(); }
        else if (t.id === 'tSize') { ui.torqueSize = t.value; render(); }
        else if (t.id === 'tRat') { ui.torqueRating = t.value; render(); }
        else if (t.id === 'jsonImportInput' && t.files && t.files[0]) {
          t.files[0].text().then(function (txt) {
            var obj = JSON.parse(txt);
            if (obj && obj.pack && obj.pack.id) {
              state.packs = [obj.pack].concat(state.packs.filter(function (p) { return p.id !== obj.pack.id; }));
              state.activePackId = obj.pack.id;
              if (obj.checkStates) state.checkStatesByPack[obj.pack.id] = obj.checkStates;
              if (Array.isArray(obj.punches)) state.punches = obj.punches.concat(state.punches);
              saveState();
              render();
            }
          }).catch(function () { alert('File JSON không hợp lệ.'); });
        }
      });

      document.addEventListener('submit', function (e) {
        if (e.target && e.target.id === 'aiForm') {
          e.preventDefault();
          var inp = document.getElementById('aiInput');
          if (inp && inp.value.trim()) {
            var q = inp.value.trim();
            inp.value = '';
            askGeminiOnline(q);
          }
        }
      });

      render();
    })();
  </script>
</body>
</html>`;
}

export function downloadStandaloneHtmlApp(input: {
  activePack: TestPackData;
  allPacks: TestPackData[];
  checkStates: Record<string, CheckItemState>;
  punches: PunchItem[];
  a12Records: A12CoatingRecord[];
  settings: AppSettings;
}): void {
  const packsMap = new Map<string, TestPackData>();
  packsMap.set(input.activePack.id, input.activePack);
  for (const p of input.allPacks) {
    if (!packsMap.has(p.id)) packsMap.set(p.id, p);
  }

  const html = buildStandaloneHtmlString({
    activePackId: input.activePack.id,
    packs: Array.from(packsMap.values()),
    checkStatesByPack: {
      [input.activePack.id]: input.checkStates,
    },
    punches: input.punches,
    a12Records: input.a12Records,
    settings: input.settings,
  });

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BlockB_QC_${input.activePack.cover.testPackNo}_Standalone.html`;
  a.click();
  URL.revokeObjectURL(url);
}
