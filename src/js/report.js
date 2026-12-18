import { TABS, tabNames, acceptanceState, escapeHtml, showToast, onAppReset } from './state.js';

const sigPads = {};

function initSignaturePad(canvasId) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const dpr = Math.max(2, window.devicePixelRatio || 1);
  const cssW = canvas.clientWidth || 280;
  const cssH = canvas.clientHeight || 110;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  let drawing = false;
  sigPads[canvasId] = { hasSigned: false, canvas, dpr, cssW, cssH };

  const getPos = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * cssW,
      y: ((e.clientY - rect.top) / rect.height) * cssH,
    };
  };

  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    drawing = true;
    sigPads[canvasId].hasSigned = true;
    const p = getPos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };
  canvas.onpointermove = (e) => {
    if (!drawing) return;
    const p = getPos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };
  const stopDraw = () => {
    drawing = false;
  };
  canvas.onpointerup = stopDraw;
  canvas.onpointercancel = stopDraw;
}

export function clearSignature(canvasId) {
  const pad = sigPads[canvasId];
  if (!pad) return;
  const ctx = pad.canvas.getContext('2d');
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, pad.canvas.width, pad.canvas.height);
  ctx.restore();
  pad.hasSigned = false;
}

export function openExportModal() {
  document.getElementById('export-modal')?.classList.replace('hidden', 'flex');
  requestAnimationFrame(() => {
    if (!sigPads['sig-client']) initSignaturePad('sig-client');
    if (!sigPads['sig-tech']) initSignaturePad('sig-tech');
  });
}

export function closeExportModal() {
  document.getElementById('export-modal')?.classList.replace('flex', 'hidden');
}

export function executeExport() {
  const win = window.open('', '_blank');
  if (!win) {
    showToast('彈出視窗被瀏覽器封鎖，請允許彈出視窗後再匯出 PDF。', 'error');
    return;
  }
  closeExportModal();

  const pName = escapeHtml(document.getElementById('proj-name')?.value || '未填寫');
  const pRoom = escapeHtml(document.getElementById('proj-room')?.value || '未填寫');
  const pTech = escapeHtml(document.getElementById('proj-tech')?.value || '工程師');

  const clientSigImg = sigPads['sig-client']?.hasSigned
    ? `<img src="${sigPads['sig-client'].canvas.toDataURL('image/png')}" style="max-height:70px; display:block; margin-bottom:4px;">`
    : '<div style="height:55px;"></div>';
  const techSigImg = sigPads['sig-tech']?.hasSigned
    ? `<img src="${sigPads['sig-tech'].canvas.toDataURL('image/png')}" style="max-height:70px; display:block; margin-bottom:4px;">`
    : '<div style="height:55px;"></div>';

  let passCount = 0;
  let failCount = 0;
  let naCount = 0;
  let rows = '';

  TABS.forEach((t) => {
    const s = acceptanceState[t];
    let statusText = '未測試';
    let statusColor = '#94a3b8';
    if (s.status === 'pass') {
      statusText = 'PASS';
      statusColor = '#059669';
      passCount++;
    } else if (s.status === 'fail') {
      statusText = 'FAIL';
      statusColor = '#dc2626';
      failCount++;
    } else if (s.status === 'na') {
      statusText = 'N/A';
      statusColor = '#64748b';
      naCount++;
    }

    let dataStr = '';
    if (t === 'audio') dataStr = `Peak: ${escapeHtml(s.autoData.peakFreq || '-')}`;
    if (t === 'camera') {
      dataStr = `Cam: ${escapeHtml(s.autoData.camName || '-')}<br>Mic: ${escapeHtml(
        s.autoData.micName || '-'
      )}<br>Res: ${escapeHtml(s.autoData.res || '-')}`;
    }
    if (t === 'display' && s.autoData.ledMap) {
      dataStr = `LED Map: ${escapeHtml(s.autoData.ledMap)}`;
    }
    if (t === 'network') {
      dataStr = `WAN Ping: ${escapeHtml(s.autoData.ping || '-')}${
        s.autoData.avoip ? '<br>' + escapeHtml(s.autoData.avoip) : ''
      }`;
    }
    if (t === 'io') {
      dataStr = `Mouse: ${escapeHtml(s.autoData.mouse || '-')} | N-Key: ${escapeHtml(
        s.autoData.keys || '-'
      )}<br>Touch: ${escapeHtml(s.autoData.touch || '-')}`;
    }
    if (t === 'edid') dataStr = `Primary: ${escapeHtml(s.autoData.primary || '-')}`;
    if (t === 'control') {
      dataStr = `Serial: ${escapeHtml(s.autoData.serial || '-')}<br>HTTP: ${escapeHtml(
        s.autoData.http || '-'
      )}`;
    }

    const safeRemark = s.remark ? escapeHtml(s.remark).replace(/\r?\n/g, '<br>') : '-';
    const photos = s.photos || [];
    const photosHtml =
      photos.length > 0
        ? `<div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:8px;">${photos
            .map(
              (p, idx) => `
          <div style="border:1px solid #cbd5e1; border-radius:6px; padding:4px; background:#f8fafc; max-width:210px;">
            <img src="${p.dataUrl}" style="max-height:140px; max-width:200px; display:block; border-radius:4px;">
            ${
              p.caption
                ? `<div style="font-size:10px; color:#475569; margin-top:3px; word-break:break-word;">#${idx + 1} ${escapeHtml(p.caption)}</div>`
                : ''
            }
          </div>`
            )
            .join('')}</div>`
        : '';

    rows += `
      <tr>
        <td style="font-weight:bold; vertical-align: top;">${escapeHtml(tabNames[t])}</td>
        <td style="color:${statusColor}; font-weight:bold; vertical-align: top;">${statusText}</td>
        <td style="font-size:12px; color:#334155; vertical-align: top;">${dataStr || '-'}</td>
        <td style="font-size:12px; color:#475569; vertical-align: top;">
          ${safeRemark}
          ${photosHtml}
        </td>
      </tr>
    `;
  });

  const today = new Date().toLocaleDateString();
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>AV 系統竣工驗收報告 - ${pName}</title>
    <style>
      body{font-family:system-ui,-apple-system,Segoe UI,Arial,sans-serif; max-width:860px; margin:0 auto; padding:32px; color:#1e293b;}
      .hdr{background:#f8fafc; padding:18px 20px; border:1px solid #cbd5e1; border-radius:8px; margin-bottom:16px; display:flex; justify-content:space-between; align-items:center;}
      .summary{display:flex; gap:12px; margin-bottom:20px; font-size:12px;}
      .pill{padding:6px 12px; border-radius:6px; font-weight:bold; border:1px solid #e2e8f0; background:#f8fafc;}
      h1{margin:0 0 8px 0; font-size:21px; color:#0f172a;}
      table{width:100%; border-collapse:collapse; margin-bottom:32px;}
      th,td{padding:10px 12px; text-align:left; border-bottom:1px solid #e2e8f0; page-break-inside:avoid;}
      th{background:#f1f5f9; color:#334155; font-size:13px;}
      .sign{display:flex; justify-content:space-between; margin-top:36px; page-break-inside:avoid;}
      .sign-box{width:45%;}
      .line{border-bottom:1.5px solid #0f172a; padding-bottom:4px; margin-bottom:8px;}
    </style></head><body>
      <div class="hdr">
        <div>
          <h1>AV 系統工程竣工驗收報告 (T&amp;C Report)</h1>
          <p style="margin:0; font-size:13px; color:#475569;"><b>專案名稱:</b> ${pName} &nbsp;|&nbsp; <b>位置:</b> ${pRoom} &nbsp;|&nbsp; <b>日期:</b> ${today}</p>
        </div>
        <div style="text-align:right; font-size:11px; color:#64748b;">Pro T&amp;C Diagnostics Suite<br>By Louis CHU</div>
      </div>
      <div class="summary">
        <div class="pill" style="color:#059669; border-color:#a7f3d0; background:#ecfdf5;">PASS: ${passCount}</div>
        <div class="pill" style="color:#dc2626; border-color:#fecaca; background:#fef2f2;">FAIL: ${failCount}</div>
        <div class="pill" style="color:#475569;">N/A: ${naCount}</div>
        <div class="pill" style="color:#334155;">未測試: ${TABS.length - passCount - failCount - naCount}</div>
      </div>
      <table>
        <tr><th style="width:14%">測試項目</th><th style="width:10%">結果</th><th style="width:28%">擷取數據</th><th style="width:48%">工程備註與存證相片</th></tr>
        ${rows}
      </table>
      <div class="sign">
        <div class="sign-box">
          <p style="font-weight:bold; margin-bottom:6px;">客戶 / 場地代表簽收</p>
          <div class="line">${clientSigImg}</div>
          <p style="font-size:12px; color:#475569;">Date: ${today}</p>
        </div>
        <div class="sign-box">
          <p style="font-weight:bold; margin-bottom:6px;">驗收工程師: ${pTech}</p>
          <div class="line">${techSigImg}</div>
          <p style="font-size:12px; color:#475569;">Date: ${today}</p>
        </div>
      </div>
      <script>window.onload=()=>setTimeout(()=>window.print(), 250);<\/script>
    </body></html>`;
  win.document.write(html);
  win.document.close();
}

export function initReportModule() {
  onAppReset((fromLoad) => {
    if (!fromLoad) {
      clearSignature('sig-client');
      clearSignature('sig-tech');
    }
  });
}
