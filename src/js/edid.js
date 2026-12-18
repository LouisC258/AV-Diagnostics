import { acceptanceState, saveToLocalStorage, showToast, escapeHtml } from './state.js';

export async function readVirtualEDID() {
  const res = document.getElementById('edid-results');
  if (!res) return;
  if (!('getScreenDetails' in window)) {
    res.innerHTML = `<div class="p-3 bg-red-900/30 text-red-400 text-xs rounded">此瀏覽器不支援 Window Management API（請使用桌面版 Chrome / Edge）</div>`;
    return;
  }
  try {
    const details = await window.getScreenDetails();
    let h = '';
    details.screens.forEach((s, i) => {
      h += `<div class="bg-slate-800 p-3 rounded mb-2 text-xs text-slate-300 shadow"><b>${escapeHtml(
        s.label || `Display ${i + 1}`
      )}</b><br>Res: ${s.width}x${s.height} @ ${s.devicePixelRatio}x | ${s.colorDepth}-bit</div>`;
      if (i === 0) acceptanceState.edid.autoData.primary = `${s.width}x${s.height}`;
    });
    res.innerHTML = h;
    saveToLocalStorage();
    showToast('EDID 掃描成功', 'success');
  } catch (e) {
    res.innerHTML = `<div class="p-3 bg-red-900/30 text-red-400 text-xs rounded">讀取權限被拒或失敗</div>`;
  }
}

export function calculateBandwidth() {
  const resEl = document.getElementById('calc-res');
  if (!resEl) return;
  const res = resEl.value.split('x');
  const w = parseInt(res[0], 10);
  const h = parseInt(res[1], 10);
  const fps = parseInt(document.getElementById('calc-fps')?.value, 10) || 60;
  const bpp = parseInt(document.getElementById('calc-chroma')?.value, 10) || 24;

  // 有效視訊數據速率 (含約 15% Blanking 開銷)
  const dataGbps = (w * h * 1.15 * fps * bpp) / 1e9;
  const tmdsGbps = dataGbps * 1.25; // TMDS 8b/10b 編碼

  const gbpsEl = document.getElementById('calc-result-gbps');
  if (gbpsEl) {
    gbpsEl.innerText =
      dataGbps <= 14.4
        ? `${dataGbps.toFixed(2)} Gbps (TMDS ${tmdsGbps.toFixed(2)}G)`
        : `${dataGbps.toFixed(2)} Gbps`;
  }

  const req = document.getElementById('calc-result-req');
  if (req) {
    if (dataGbps <= 8.16) {
      req.innerText = 'HDMI 1.4 / HDBaseT 1.0 (10.2G TMDS)';
      req.className = 'text-[11px] font-semibold text-white inline-block px-3 py-1 rounded shadow bg-emerald-600';
    } else if (dataGbps <= 14.4) {
      req.innerText = 'HDMI 2.0 (18G TMDS) / HDBaseT 3.0';
      req.className = 'text-[11px] font-semibold text-white inline-block px-3 py-1 rounded shadow bg-emerald-600';
    } else if (dataGbps <= 42.0) {
      req.innerText = 'HDMI 2.1 (48G FRL) / DP 1.4+';
      req.className = 'text-[11px] font-semibold text-white inline-block px-3 py-1 rounded shadow bg-purple-600';
    } else {
      req.innerText = '超出單線無壓縮上限 (需 DSC 壓縮)';
      req.className = 'text-[11px] font-semibold text-white inline-block px-3 py-1 rounded shadow bg-red-600';
    }
  }
}

export function initEdidModule() {
  calculateBandwidth();
}
