import { acceptanceState, saveToLocalStorage, escapeHtml, onTabSwitch, onAppReset } from './state.js';

let ioActive = false;
let maxHz = 0;
let mouseEvents = [];
let lastMoveTime = 0;
const keysPressed = new Set();

function onWindowBlur() {
  keysPressed.clear();
  updateKeys();
}

function onMove() {
  if (!ioActive) return;
  const now = performance.now();
  // Reset buffer if pointer was idle for >500ms to prevent artificially low initial Hz
  if (now - lastMoveTime > 500) mouseEvents = [];
  lastMoveTime = now;
  mouseEvents.push(now);
  if (mouseEvents.length > 50) mouseEvents.shift();
  if (mouseEvents.length > 2) {
    const hz = Math.round(((mouseEvents.length - 1) / (now - mouseEvents[0])) * 1000);
    const hzEl = document.getElementById('mouse-hz-display');
    if (hzEl) hzEl.innerText = hz + ' Hz';
    if (hz > maxHz && hz < 2000) {
      maxHz = hz;
      const maxEl = document.getElementById('mouse-hz-max');
      if (maxEl) maxEl.innerText = maxHz;
      acceptanceState.io.autoData.mouse = `${maxHz}Hz`;
      saveToLocalStorage();
    }
  }
}

function onKeyDown(e) {
  if (!ioActive) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if (e.key === 'Escape') return;
  e.preventDefault();
  keysPressed.add(e.key.toUpperCase());
  updateKeys();
}

function onKeyUp(e) {
  if (!ioActive) return;
  keysPressed.delete(e.key.toUpperCase());
  updateKeys();
}

function updateKeys() {
  const countEl = document.getElementById('keys-count');
  const dispEl = document.getElementById('keys-display');
  if (countEl) countEl.innerText = keysPressed.size;
  if (dispEl) {
    dispEl.innerHTML =
      keysPressed.size === 0
        ? '(未按鍵)'
        : Array.from(keysPressed)
            .map(
              (k) =>
                `<span class="px-1.5 py-0.5 bg-slate-800 text-white rounded text-[10px] shadow">${
                  k === ' ' ? 'SPC' : escapeHtml(k)
                }</span>`
            )
            .join('');
  }
  if (keysPressed.size > (acceptanceState.io.autoData.keys || 0)) {
    acceptanceState.io.autoData.keys = keysPressed.size;
    saveToLocalStorage();
  }
}

export function toggleIOListeners(en) {
  ioActive = en;
  const area = document.getElementById('mouse-area');
  if (en) {
    area?.addEventListener('mousemove', onMove);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
  } else {
    area?.removeEventListener('mousemove', onMove);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onWindowBlur);
    keysPressed.clear();
    updateKeys();
  }
}

/* ================= IFP Fullscreen Multi-Touch & X-Diagonal Grid ================= */
let touchCells = [];
const activePointers = new Map();
let maxSimultaneousTouches = 0;
let touchSaveTimer = null;
let touchDirty = false;
const TOUCH_COLS = 16;
const TOUCH_ROWS = 10;

function scheduleTouchSave() {
  touchDirty = true;
  if (touchSaveTimer) clearTimeout(touchSaveTimer);
  touchSaveTimer = setTimeout(() => {
    touchSaveTimer = null;
    if (touchDirty) {
      touchDirty = false;
      saveToLocalStorage();
    }
  }, 400);
}

export function flushTouchSave() {
  if (touchSaveTimer) {
    clearTimeout(touchSaveTimer);
    touchSaveTimer = null;
  }
  if (touchDirty) {
    touchDirty = false;
    saveToLocalStorage();
  }
}

function buildTouchGrid(width, height, preserveHits = false) {
  const hitSet = preserveHits
    ? new Set(touchCells.filter((c) => c.hit).map((c) => `${c.r},${c.c}`))
    : null;
  touchCells = [];
  const cw = width / TOUCH_COLS;
  const ch = height / TOUCH_ROWS;
  for (let r = 0; r < TOUCH_ROWS; r++) {
    for (let c = 0; c < TOUCH_COLS; c++) {
      const diag1 = r === Math.round((c * (TOUCH_ROWS - 1)) / (TOUCH_COLS - 1));
      const diag2 = r === TOUCH_ROWS - 1 - Math.round((c * (TOUCH_ROWS - 1)) / (TOUCH_COLS - 1));
      if (r === 0 || r === TOUCH_ROWS - 1 || c === 0 || c === TOUCH_COLS - 1 || diag1 || diag2) {
        touchCells.push({
          r,
          c,
          x: c * cw,
          y: r * ch,
          w: cw,
          h: ch,
          hit: hitSet ? hitSet.has(`${r},${c}`) : false,
        });
      }
    }
  }
}

export function resizeTouchCanvas(preserveHits = true) {
  const container = document.getElementById('touch-fullscreen');
  const canvas = document.getElementById('touch-canvas');
  if (!canvas || !container || container.classList.contains('hidden')) return;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width || window.innerWidth));
  const h = Math.max(1, Math.round(rect.height || window.innerHeight));
  if (canvas.width !== w || canvas.height !== h || touchCells.length === 0) {
    canvas.width = w;
    canvas.height = h;
    buildTouchGrid(w, h, preserveHits);
  }
  updateTouchStats(false);
  drawTouchCanvas();
}

export function startTouchMatrixTest() {
  const container = document.getElementById('touch-fullscreen');
  if (!container) return;
  container.classList.remove('hidden');
  initTouchCanvas();
  if (container.requestFullscreen) {
    container.requestFullscreen().then(() => resizeTouchCanvas(true)).catch(() => {});
  }
}

export function stopTouchMatrixTest() {
  document.getElementById('touch-fullscreen')?.classList.add('hidden');
  activePointers.clear();
  flushTouchSave();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

export function resetTouchGrid() {
  touchCells.forEach((c) => (c.hit = false));
  updateTouchStats(true);
  drawTouchCanvas();
}

function initTouchCanvas() {
  const canvas = document.getElementById('touch-canvas');
  if (!canvas) return;
  activePointers.clear();
  resizeTouchCanvas(false);

  const getCanvasPoint = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  canvas.onpointerdown = (e) => {
    const pt = getCanvasPoint(e);
    activePointers.set(e.pointerId, pt);
    let changed = false;
    if (activePointers.size > maxSimultaneousTouches) {
      maxSimultaneousTouches = activePointers.size;
      changed = true;
    }
    if (checkTouchCellHit(pt.x, pt.y)) changed = true;
    updateTouchStats(changed);
    drawTouchCanvas();
  };

  canvas.onpointermove = (e) => {
    if (!activePointers.has(e.pointerId)) return;
    const pt = getCanvasPoint(e);
    activePointers.set(e.pointerId, pt);
    if (checkTouchCellHit(pt.x, pt.y)) {
      updateTouchStats(true);
    }
    drawTouchCanvas();
  };

  const endPtr = (e) => {
    activePointers.delete(e.pointerId);
    updateTouchStats(false);
    flushTouchSave();
    drawTouchCanvas();
  };
  canvas.onpointerup = endPtr;
  canvas.onpointercancel = endPtr;
}

function checkTouchCellHit(x, y) {
  let newlyHit = false;
  touchCells.forEach((cell) => {
    if (!cell.hit && x >= cell.x && x <= cell.x + cell.w && y >= cell.y && y <= cell.y + cell.h) {
      cell.hit = true;
      newlyHit = true;
    }
  });
  return newlyHit;
}

function updateTouchStats(shouldSave = false) {
  const hitCount = touchCells.filter((c) => c.hit).length;
  const pct = touchCells.length ? Math.round((hitCount / touchCells.length) * 100) : 0;
  const fsPct = document.getElementById('fs-touch-pct');
  const fsPts = document.getElementById('fs-touch-pts');
  const cardPct = document.getElementById('touch-grid-stat');
  const cardPts = document.getElementById('touch-max-points-stat');
  if (fsPct) fsPct.innerText = `${pct}%`;
  if (fsPts) fsPts.innerText = `${activePointers.size} / ${maxSimultaneousTouches}`;
  if (cardPct) cardPct.innerText = `${pct}%`;
  if (cardPts) cardPts.innerText = `${maxSimultaneousTouches} Points`;
  if (shouldSave) {
    acceptanceState.io.autoData.touch = `Grid:${pct}% (${maxSimultaneousTouches}pt)`;
    scheduleTouchSave();
  }
}

function drawTouchCanvas() {
  const canvas = document.getElementById('touch-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  touchCells.forEach((cell) => {
    ctx.fillStyle = cell.hit ? 'rgba(16, 185, 129, 0.45)' : 'rgba(239, 68, 68, 0.28)';
    ctx.strokeStyle = cell.hit ? '#10b981' : '#ef4444';
    ctx.lineWidth = 1.5;
    ctx.fillRect(cell.x + 2, cell.y + 2, cell.w - 4, cell.h - 4);
    ctx.strokeRect(cell.x + 2, cell.y + 2, cell.w - 4, cell.h - 4);
  });

  let idx = 0;
  const palette = ['#38bdf8', '#f472b6', '#facc15', '#a78bfa', '#4ade80'];
  activePointers.forEach((pt) => {
    const col = palette[idx % palette.length];
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, pt.y);
    ctx.lineTo(canvas.width, pt.y);
    ctx.moveTo(pt.x, 0);
    ctx.lineTo(pt.x, canvas.height);
    ctx.stroke();

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`P${idx + 1}(${Math.round(pt.x)},${Math.round(pt.y)})`, pt.x + 34, pt.y - 10);
    idx++;
  });
}

export function initIOModule() {
  window.addEventListener('resize', () => resizeTouchCanvas(true));
  onTabSwitch((tabId) => {
    toggleIOListeners(tabId === 'io');
  });
  onAppReset((fromLoad) => {
    if (!fromLoad) {
      maxHz = 0;
      mouseEvents = [];
      maxSimultaneousTouches = 0;
      const mouseHzEl = document.getElementById('mouse-hz-display');
      const mouseMaxEl = document.getElementById('mouse-hz-max');
      const touchGridEl = document.getElementById('touch-grid-stat');
      const touchPtsEl = document.getElementById('touch-max-points-stat');
      if (mouseHzEl) mouseHzEl.innerText = '0 Hz';
      if (mouseMaxEl) mouseMaxEl.innerText = '0';
      if (touchGridEl) touchGridEl.innerText = '0%';
      if (touchPtsEl) touchPtsEl.innerText = '0 Points';
    }
  });
}
