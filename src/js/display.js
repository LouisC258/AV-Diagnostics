import { acceptanceState, saveToLocalStorage } from './state.js';

let dispFsTriggeredByTest = false;

// Dead Pixel state
const DP_COLORS = [
  { hex: '#000000', name: '純黑 (Black)' },
  { hex: '#ffffff', name: '純白 (White)' },
  { hex: '#ff0000', name: '純紅 (Red)' },
  { hex: '#00ff00', name: '純綠 (Green)' },
  { hex: '#0000ff', name: '純藍 (Blue)' },
  { hex: '#ffff00', name: '黃色 (Yellow)' },
  { hex: '#00ffff', name: '青色 (Cyan)' },
  { hex: '#ff00ff', name: '洋紅 (Magenta)' },
];
let dpIdx = -1;
let dpAutoTimer = null;

// Grayscale steps state
let grayscaleSteps = 16;

function getDispBox() {
  return document.getElementById('display-container');
}

export function toggleFullscreen() {
  const dispBox = getDispBox();
  if (!dispBox) return;
  dispFsTriggeredByTest = false;
  if (!document.fullscreenElement) dispBox.requestFullscreen().catch(() => {});
  else document.exitFullscreen().catch(() => {});
}

function enterDispOverlayFullscreen() {
  const dispBox = getDispBox();
  if (dispBox && !document.fullscreenElement) {
    dispFsTriggeredByTest = true;
    dispBox.requestFullscreen().catch(() => {});
  }
}

function exitDispOverlayFullscreen() {
  const dispBox = getDispBox();
  if (dispFsTriggeredByTest && document.fullscreenElement === dispBox) {
    dispFsTriggeredByTest = false;
    document.exitFullscreen().catch(() => {});
  }
}

/* ================= Dead Pixel Test (Arrow Keys + Auto-Cycle) ================= */
function updateDp() {
  const ov = document.getElementById('dead-pixel-overlay');
  const cnt = document.getElementById('dp-counter');
  const total = document.getElementById('dp-total');
  const nameEl = document.getElementById('dp-color-name');
  if (!ov || dpIdx < 0) return;
  const c = DP_COLORS[dpIdx];
  ov.style.backgroundColor = c.hex;
  if (cnt) cnt.innerText = dpIdx + 1;
  if (total) total.innerText = DP_COLORS.length;
  if (nameEl) nameEl.innerText = c.name;
}

export function startDeadPixelTest() {
  dpIdx = 0;
  stopDpAutoCycle();
  updateDp();
  document.getElementById('dead-pixel-overlay')?.classList.replace('hidden', 'flex');
  enterDispOverlayFullscreen();
}

export function nextPixelColor(ev) {
  if (ev && ev.target && ev.target.closest('button')) return;
  if (dpIdx < 0) return;
  dpIdx = (dpIdx + 1) % DP_COLORS.length;
  updateDp();
}

export function prevPixelColor() {
  if (dpIdx < 0) return;
  dpIdx = (dpIdx - 1 + DP_COLORS.length) % DP_COLORS.length;
  updateDp();
}

export function toggleDpAutoCycle(ev) {
  if (ev) ev.stopPropagation();
  const btn = document.getElementById('btn-dp-auto');
  if (dpAutoTimer) {
    stopDpAutoCycle();
  } else {
    dpAutoTimer = setInterval(() => {
      if (dpIdx >= 0) {
        dpIdx = (dpIdx + 1) % DP_COLORS.length;
        updateDp();
      }
    }, 2000);
    if (btn) btn.innerText = '停止輪播';
  }
}

function stopDpAutoCycle() {
  if (dpAutoTimer) {
    clearInterval(dpAutoTimer);
    dpAutoTimer = null;
  }
  const btn = document.getElementById('btn-dp-auto');
  if (btn) btn.innerText = '自動輪播 (2s)';
}

export function endDeadPixelTest(fromFsExit = false) {
  dpIdx = -1;
  stopDpAutoCycle();
  document.getElementById('dead-pixel-overlay')?.classList.replace('flex', 'hidden');
  if (!fromFsExit) exitDispOverlayFullscreen();
}

/* ================= Stepped Grayscale (16 / 32) & Color Check ================= */
function renderGrayscaleBars() {
  const container = document.getElementById('grayscale-steps-bars');
  if (!container) return;
  let html = '';
  for (let i = 0; i < grayscaleSteps; i++) {
    const val = Math.round((i / (grayscaleSteps - 1)) * 255);
    const hex = val.toString(16).padStart(2, '0');
    const txtColor = val > 130 ? '#000000' : '#ffffff';
    html += `<div class="flex-1 h-full flex flex-col justify-between items-center py-2 text-[9px] font-mono select-none" style="background:#${hex}${hex}${hex}; color:${txtColor}">
      <span>${i + 1}</span>
      <span>${val}</span>
    </div>`;
  }
  container.innerHTML = html;
}

export function setGrayscaleStepCount(n) {
  grayscaleSteps = n;
  renderGrayscaleBars();
  const b16 = document.getElementById('btn-gs-16');
  const b32 = document.getElementById('btn-gs-32');
  if (b16 && b32) {
    b16.className = n === 16 ? 'px-3 py-1 rounded bg-blue-600 text-white text-xs font-bold' : 'px-3 py-1 rounded bg-slate-800 text-slate-300 text-xs';
    b32.className = n === 32 ? 'px-3 py-1 rounded bg-blue-600 text-white text-xs font-bold' : 'px-3 py-1 rounded bg-slate-800 text-slate-300 text-xs';
  }
}

export function startGrayscaleTest() {
  renderGrayscaleBars();
  document.getElementById('grayscale-overlay')?.classList.replace('hidden', 'flex');
  enterDispOverlayFullscreen();
}

export function endGrayscaleTest(fromFsExit = false) {
  document.getElementById('grayscale-overlay')?.classList.replace('flex', 'hidden');
  if (!fromFsExit) exitDispOverlayFullscreen();
}

/* ================= Existing Standard Calibration Overlays ================= */
export function startGridTest() {
  document.getElementById('grid-overlay')?.classList.replace('hidden', 'flex');
  enterDispOverlayFullscreen();
}
export function endGridTest(fromFsExit = false) {
  document.getElementById('grid-overlay')?.classList.replace('flex', 'hidden');
  if (!fromFsExit) exitDispOverlayFullscreen();
}

export function startPlugeTest() {
  document.getElementById('pluge-overlay')?.classList.replace('hidden', 'flex');
  enterDispOverlayFullscreen();
}
export function endPlugeTest(fromFsExit = false) {
  document.getElementById('pluge-overlay')?.classList.replace('flex', 'hidden');
  if (!fromFsExit) exitDispOverlayFullscreen();
}

export function startChromaTest() {
  document.getElementById('chroma-overlay')?.classList.replace('hidden', 'flex');
  enterDispOverlayFullscreen();
}
export function endChromaTest(fromFsExit = false) {
  document.getElementById('chroma-overlay')?.classList.replace('flex', 'hidden');
  if (!fromFsExit) exitDispOverlayFullscreen();
}

export function startLedSeamTest() {
  document.getElementById('led-seam-overlay')?.classList.replace('hidden', 'flex');
  enterDispOverlayFullscreen();
}
export function endLedSeamTest(fromFsExit = false) {
  document.getElementById('led-seam-overlay')?.classList.replace('flex', 'hidden');
  if (!fromFsExit) exitDispOverlayFullscreen();
}

/* ================= LED Wall Cabinet Mapping Grid Generator ================= */
export function setLedCabPreset(w, h) {
  const wEl = document.getElementById('led-cab-w');
  const hEl = document.getElementById('led-cab-h');
  if (wEl) wEl.value = w;
  if (hEl) hEl.value = h;
  updateLedMappingPreviewMeta();
}

export function updateLedMappingPreviewMeta() {
  const cw = Math.max(16, parseInt(document.getElementById('led-cab-w')?.value, 10) || 128);
  const ch = Math.max(16, parseInt(document.getElementById('led-cab-h')?.value, 10) || 128);
  const cols = Math.max(1, parseInt(document.getElementById('led-cab-cols')?.value, 10) || 8);
  const rows = Math.max(1, parseInt(document.getElementById('led-cab-rows')?.value, 10) || 4);
  const metaEl = document.getElementById('led-map-total-res');
  if (metaEl) metaEl.innerText = `${cw * cols} × ${ch * rows} px (${cols * rows} 箱體)`;
}

export function drawLedMappingCanvas() {
  const ov = document.getElementById('led-map-overlay');
  const canvas = document.getElementById('led-map-canvas');
  if (!ov || !canvas || ov.classList.contains('hidden')) return;

  const cw = Math.max(16, parseInt(document.getElementById('led-cab-w')?.value, 10) || 128);
  const ch = Math.max(16, parseInt(document.getElementById('led-cab-h')?.value, 10) || 128);
  const cols = Math.max(1, parseInt(document.getElementById('led-cab-cols')?.value, 10) || 8);
  const rows = Math.max(1, parseInt(document.getElementById('led-cab-rows')?.value, 10) || 4);
  const mode = document.getElementById('led-map-scale-mode')?.value || 'pixel';

  const totalW = cw * cols;
  const totalH = ch * rows;
  const viewW = ov.clientWidth || window.innerWidth;
  const viewH = ov.clientHeight || window.innerHeight;

  canvas.width = viewW;
  canvas.height = viewH;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, viewW, viewH);

  let scaleX = 1;
  let scaleY = 1;
  let offsetX = 0;
  let offsetY = 0;
  if (mode === 'fit') {
    const s = Math.min(viewW / totalW, viewH / totalH);
    scaleX = s;
    scaleY = s;
    offsetX = Math.floor((viewW - totalW * s) / 2);
    offsetY = Math.floor((viewH - totalH * s) / 2);
  } else if (mode === 'stretch') {
    scaleX = viewW / totalW;
    scaleY = viewH / totalH;
  }

  const palette = ['#0f2942', '#172554', '#1e1b4b', '#134e4a'];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = Math.round(offsetX + c * cw * scaleX);
      const y = Math.round(offsetY + r * ch * scaleY);
      const w = Math.round(cw * scaleX);
      const h = Math.round(ch * scaleY);

      ctx.fillStyle = palette[(r + c) % 2 === 0 ? 0 : 2];
      ctx.fillRect(x, y, w, h);

      // Cabinet 1px border (bright cyan/white)
      ctx.strokeStyle = (r + c) % 2 === 0 ? '#38bdf8' : '#facc15';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, w - 1), Math.max(1, h - 1));

      // Subtle inner diagonal cross
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.moveTo(x + w, y);
      ctx.lineTo(x, y + h);
      ctx.stroke();

      // Label C#-R#
      const fontSize = Math.max(10, Math.min(22, Math.floor(Math.min(w, h) * 0.22)));
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${fontSize}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`C${c + 1}-R${r + 1}`, x + w / 2, y + h / 2 - fontSize * 0.35);

      if (Math.min(w, h) >= 64) {
        ctx.fillStyle = 'rgba(226,232,240,0.7)';
        ctx.font = `${Math.max(9, Math.floor(fontSize * 0.55))}px monospace`;
        ctx.fillText(`${cw}×${ch}`, x + w / 2, y + h / 2 + fontSize * 0.65);
      }
    }
  }

  // Overall array outer border & center circle
  const arrW = Math.round(totalW * scaleX);
  const arrH = Math.round(totalH * scaleY);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 2;
  ctx.strokeRect(offsetX + 1, offsetY + 1, Math.max(1, arrW - 2), Math.max(1, arrH - 2));

  // Center crosshair & circle
  const cx = offsetX + arrW / 2;
  const cy = offsetY + arrH / 2;
  const rad = Math.min(arrW, arrH) * 0.25;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.stroke();

  // Top-left info badge
  ctx.fillStyle = 'rgba(0,0,0,0.78)';
  ctx.fillRect(offsetX + 12, offsetY + 12, 275, 44);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(offsetX + 12, offsetY + 12, 275, 44);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`LED MAP: ${totalW} × ${totalH} px`, offsetX + 22, offsetY + 19);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '11px monospace';
  ctx.fillText(`Cabinet ${cw}×${ch} | Grid ${cols}×${rows} (${mode})`, offsetX + 22, offsetY + 37);
}

export function startLedMappingTest() {
  document.getElementById('led-map-overlay')?.classList.replace('hidden', 'flex');
  enterDispOverlayFullscreen();
  requestAnimationFrame(drawLedMappingCanvas);
  acceptanceState.display.autoData.ledMap = document.getElementById('led-map-total-res')?.innerText || '';
  saveToLocalStorage();
}

export function endLedMappingTest(fromFsExit = false) {
  document.getElementById('led-map-overlay')?.classList.replace('flex', 'hidden');
  if (!fromFsExit) exitDispOverlayFullscreen();
}

/* ================= Calculators ================= */
export function calcThrowDistance() {
  const width = parseFloat(document.getElementById('throw-width')?.value);
  const ratio = parseFloat(document.getElementById('throw-ratio')?.value);
  const res = document.getElementById('throw-result');
  if (res) res.innerText = isNaN(width) || isNaN(ratio) ? '-- 米' : (width * ratio).toFixed(2) + ' 米';
}

export function calcLedDistance() {
  const pitch = parseFloat(document.getElementById('led-pitch')?.value);
  const minRes = document.getElementById('led-min-dist');
  const optRes = document.getElementById('led-opt-dist');
  if (!minRes || !optRes) return;
  if (isNaN(pitch) || pitch <= 0) {
    minRes.innerText = '-- 米';
    optRes.innerText = '-- 米';
  } else {
    minRes.innerText = (pitch * 1).toFixed(2) + ' 米';
    optRes.innerText = (pitch * 2.5).toFixed(2) + ' 米';
  }
}

export function endAllDisplayOverlays(fromFsExit = true) {
  endDeadPixelTest(fromFsExit);
  endGrayscaleTest(fromFsExit);
  endPlugeTest(fromFsExit);
  endGridTest(fromFsExit);
  endChromaTest(fromFsExit);
  endLedSeamTest(fromFsExit);
  endLedMappingTest(fromFsExit);
}

export function handleDisplayFullscreenChange(fsEl) {
  const dispBox = getDispBox();
  if (!dispBox) return;
  if (fsEl === dispBox) {
    dispBox.classList.add('h-screen', 'w-screen', 'fixed', 'top-0', 'left-0', 'z-50', 'rounded-none', 'border-none');
    document.getElementById('display-header')?.classList.add('hidden');
    document.getElementById('btn-exit-fs')?.classList.remove('hidden');
    acceptanceState.display.autoData.tested = true;
    saveToLocalStorage();
    requestAnimationFrame(drawLedMappingCanvas);
  } else if (!fsEl) {
    dispFsTriggeredByTest = false;
    dispBox.classList.remove('h-screen', 'w-screen', 'fixed', 'top-0', 'left-0', 'z-50', 'rounded-none', 'border-none');
    document.getElementById('display-header')?.classList.remove('hidden');
    document.getElementById('btn-exit-fs')?.classList.add('hidden');
    endAllDisplayOverlays(true);
  }
}

export function initDisplayModule() {
  calcThrowDistance();
  calcLedDistance();
  updateLedMappingPreviewMeta();
  window.addEventListener('resize', drawLedMappingCanvas);
  document.addEventListener('keydown', (e) => {
    if (dpIdx >= 0) {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        nextPixelColor();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prevPixelColor();
      }
    }
  });
}
