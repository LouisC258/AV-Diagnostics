import { acceptanceState, saveToLocalStorage, onTabSwitch } from './state.js';
import { getSharedAudioContext, stopAudioPlayback } from './audio.js';

let syncLoopAnim = null;
let syncLoopStart = 0;
let lastCycleIdx = -1;
let manualFlashUntil = 0;

function fireBeep() {
  const { audioCtx } = getSharedAudioContext();
  const pulseOsc = audioCtx.createOscillator();
  pulseOsc.type = 'square';
  pulseOsc.frequency.value = 1000;
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.45, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.005, audioCtx.currentTime + 0.05);
  pulseOsc.connect(gain).connect(audioCtx.destination);
  pulseOsc.start();
  pulseOsc.stop(audioCtx.currentTime + 0.05);
}

function drawLipSyncCanvas(offsetMs, isFlash, fps, frameCount) {
  const canvas = document.getElementById('lipsync-canvas');
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const W = Math.round((canvas.clientWidth || 500) * dpr);
  const H = Math.round((canvas.clientHeight || 110) * dpr);
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }

  const ctx = canvas.getContext('2d');
  ctx.fillStyle = isFlash ? '#ffffff' : '#020617';
  ctx.fillRect(0, 0, W, H);

  const midX = W / 2;
  const maxSpanMs = 250; // -250ms to +250ms scale around 0ms trigger

  // Scale ticks (-200ms to +200ms every 50ms)
  for (let ms = -200; ms <= 200; ms += 50) {
    const x = midX + (ms / maxSpanMs) * (W * 0.45);
    ctx.strokeStyle = ms === 0 ? '#ef4444' : isFlash ? 'rgba(15,23,42,0.4)' : 'rgba(148,163,184,0.3)';
    ctx.lineWidth = ms === 0 ? 2.5 * dpr : 1 * dpr;
    ctx.beginPath();
    ctx.moveTo(x, 12 * dpr);
    ctx.lineTo(x, H - 24 * dpr);
    ctx.stroke();

    ctx.fillStyle = ms === 0 ? '#ef4444' : isFlash ? '#0f172a' : '#94a3b8';
    ctx.font = `${Math.round(10 * dpr)}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(ms === 0 ? '0ms' : `${ms > 0 ? '+' : ''}${ms}`, x, H - 8 * dpr);
  }

  // Sweeping timing needle when within ±250ms window
  if (offsetMs !== null && Math.abs(offsetMs) <= maxSpanMs) {
    const bx = midX + (offsetMs / maxSpanMs) * (W * 0.45);
    ctx.fillStyle = isFlash ? '#dc2626' : '#f59e0b';
    ctx.fillRect(bx - 5 * dpr, 16 * dpr, 10 * dpr, H - 44 * dpr);
  }

  // Frame counter & FPS readout
  ctx.fillStyle = isFlash ? '#0f172a' : '#38bdf8';
  ctx.font = `bold ${Math.round(14 * dpr)}px monospace`;
  ctx.textAlign = 'left';
  ctx.fillText(`F:${String(frameCount).padStart(4, '0')} @ ${fps}fps`, 12 * dpr, 22 * dpr);

  ctx.fillStyle = isFlash ? '#dc2626' : '#cbd5e1';
  ctx.textAlign = 'right';
  const signTxt =
    offsetMs === null
      ? 'READY'
      : `${offsetMs >= 0 ? '+' : ''}${Math.round(offsetMs)} ms`;
  ctx.fillText(signTxt, W - 12 * dpr, 22 * dpr);
}

export function playSyncPulse() {
  stopAudioPlayback();
  fireBeep();
  const fps = parseInt(document.getElementById('lipsync-fps')?.value, 10) || 60;
  manualFlashUntil = performance.now() + 55;
  drawLipSyncCanvas(0, true, fps, 0);
  setTimeout(() => {
    if (!syncLoopAnim) drawLipSyncCanvas(null, false, fps, 0);
  }, 55);
  acceptanceState.broadcast.autoData.sync = true;
  saveToLocalStorage();
}

export function toggleAutoPulse() {
  const btn = document.getElementById('btn-auto-pulse');
  if (syncLoopAnim) {
    stopAutoPulse();
    return;
  }
  stopAudioPlayback();
  getSharedAudioContext();
  syncLoopStart = performance.now();
  lastCycleIdx = -1;
  if (btn) {
    btn.innerText = '停止連續同步刻度與脈衝';
    btn.classList.replace('bg-slate-700', 'bg-amber-500/20');
    btn.classList.add('text-amber-400');
  }
  acceptanceState.broadcast.autoData.sync = true;
  saveToLocalStorage();

  const periodMs = 2000;
  function tick(now) {
    const fps = parseInt(document.getElementById('lipsync-fps')?.value, 10) || 60;
    const elapsed = now - syncLoopStart;
    const cycleIdx = Math.floor(elapsed / periodMs);
    const inCycle = elapsed % periodMs;
    // Offset relative to 1000ms midpoint of the 2s cycle (-1000ms .. +1000ms)
    const offsetMs = inCycle - 1000;
    const frameCount = Math.floor((elapsed / 1000) * fps) % (fps * 10);

    if (offsetMs >= 0 && cycleIdx !== lastCycleIdx) {
      lastCycleIdx = cycleIdx;
      manualFlashUntil = now + 50;
      fireBeep();
    }

    const isFlash = now < manualFlashUntil;
    drawLipSyncCanvas(offsetMs, isFlash, fps, frameCount);
    syncLoopAnim = requestAnimationFrame(tick);
  }
  syncLoopAnim = requestAnimationFrame(tick);
}

export function stopAutoPulse() {
  if (syncLoopAnim) {
    cancelAnimationFrame(syncLoopAnim);
    syncLoopAnim = null;
  }
  const btn = document.getElementById('btn-auto-pulse');
  if (btn) {
    btn.innerText = '啟動 2 秒循環同步刻度 + 脈衝';
    btn.classList.replace('bg-amber-500/20', 'bg-slate-700');
    btn.classList.remove('text-amber-400');
  }
  const fps = parseInt(document.getElementById('lipsync-fps')?.value, 10) || 60;
  drawLipSyncCanvas(null, false, fps, 0);
}

/* ================= SMPTE Color Bars & -20dBFS 1kHz ================= */
let smpteCtx = null;
let smpteOsc = null;

export function startSmpteOutput() {
  stopSmpteOutput();
  const f = document.getElementById('smpte-fullscreen');
  if (!f) return;
  f.classList.replace('hidden', 'flex');
  if (f.requestFullscreen) f.requestFullscreen().catch(() => {});
  smpteCtx = new (window.AudioContext || window.webkitAudioContext)();
  smpteOsc = smpteCtx.createOscillator();
  smpteOsc.frequency.value = 1000;
  const g = smpteCtx.createGain();
  g.gain.value = 0.1; // -20 dBFS
  smpteOsc.connect(g).connect(smpteCtx.destination);
  smpteOsc.start();
  acceptanceState.broadcast.autoData.smpte = true;
  saveToLocalStorage();
}

export function stopSmpteOutput() {
  const f = document.getElementById('smpte-fullscreen');
  if (f) f.classList.replace('flex', 'hidden');
  if (smpteOsc) {
    try { smpteOsc.stop(); } catch (e) {}
    try { smpteOsc.disconnect(); } catch (e) {}
    smpteOsc = null;
  }
  if (smpteCtx) {
    try { smpteCtx.close(); } catch (e) {}
    smpteCtx = null;
  }
}

/* ================= Stage Timer Clock ================= */
export function toggleFullscreenClock() {
  const f = document.getElementById('clock-fullscreen');
  if (!f) return;
  f.classList.replace('hidden', 'flex');
  if (f.requestFullscreen) f.requestFullscreen().catch(() => {});
}

export function exitClockFullscreen() {
  document.getElementById('clock-fullscreen')?.classList.replace('flex', 'hidden');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

export function initBroadcastModule() {
  setInterval(() => {
    const l = document.getElementById('fs-clock-time');
    if (l) l.innerText = new Date().toLocaleTimeString('en-GB', { hour12: false });
  }, 1000);
  drawLipSyncCanvas(null, false, 60, 0);
  onTabSwitch((tabId) => {
    if (tabId !== 'broadcast') stopAutoPulse();
  });
}
