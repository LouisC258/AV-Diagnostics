import { refreshIcons } from './icons.js';
import { acceptanceState, saveToLocalStorage, showToast, onTabSwitch } from './state.js';

let stream = null;
let reqAnim = null;
let camAudioCtx = null;
let camMediaSrc = null;
let camAnalyser = null;
let camMirrored = true;
let camGridOn = false;
let camFrozen = false;

export function toggleCamMirror() {
  camMirrored = !camMirrored;
  const vid = document.getElementById('video-preview');
  const btn = document.getElementById('btn-cam-mirror');
  if (!vid || !btn) return;
  if (camMirrored) {
    vid.classList.add('scale-x-[-1]');
    btn.innerHTML = `<i data-lucide="flip-horizontal" class="w-3.5 h-3.5 mr-1.5 text-teal-400"></i> 水平鏡像: 開啟 (自拍)`;
  } else {
    vid.classList.remove('scale-x-[-1]');
    btn.innerHTML = `<i data-lucide="flip-horizontal" class="w-3.5 h-3.5 mr-1.5 text-amber-400"></i> 水平鏡像: 關閉 (PTZ/實物投影)`;
  }
  refreshIcons({ root: btn });
}

export function toggleCamGrid() {
  camGridOn = !camGridOn;
  const grid = document.getElementById('cam-grid-overlay');
  const btn = document.getElementById('btn-cam-grid');
  if (grid) grid.classList.toggle('hidden', !camGridOn);
  if (btn) {
    btn.innerHTML = `<i data-lucide="grid" class="w-3.5 h-3.5 mr-1.5 text-amber-400"></i> PTZ 構圖網格: ${camGridOn ? '開啟' : '關閉'}`;
    refreshIcons({ root: btn });
  }
}

export function toggleCamFreeze() {
  const fCanvas = document.getElementById('cam-freeze-canvas');
  const vid = document.getElementById('video-preview');
  const btn = document.getElementById('btn-cam-freeze');
  if (!fCanvas || !vid || !btn) return;
  camFrozen = !camFrozen;
  if (camFrozen && vid.videoWidth) {
    fCanvas.width = vid.videoWidth;
    fCanvas.height = vid.videoHeight;
    const ctx = fCanvas.getContext('2d');
    ctx.save();
    if (camMirrored) {
      ctx.translate(fCanvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(vid, 0, 0, fCanvas.width, fCanvas.height);
    ctx.restore();
    fCanvas.classList.remove('hidden');
    btn.classList.add('bg-purple-600/30', 'border-purple-500');
    showToast('已擷取半透明殘影，可調校另一鏡頭對齊構圖與色溫', 'success');
  } else {
    camFrozen = false;
    fCanvas.classList.add('hidden');
    btn.classList.remove('bg-purple-600/30', 'border-purple-500');
  }
}

async function getDevices(activeVideoId, activeAudioId) {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const vSel = document.getElementById('video-source');
    const aSel = document.getElementById('audio-source');
    if (!vSel || !aSel) return;
    vSel.innerHTML = '';
    aSel.innerHTML = '';
    devices.forEach((d) => {
      const opt = document.createElement('option');
      opt.value = d.deviceId;
      if (d.kind === 'videoinput') {
        opt.text = d.label || `Camera ${vSel.length + 1}`;
        vSel.appendChild(opt);
      } else if (d.kind === 'audioinput') {
        opt.text = d.label || `Mic ${aSel.length + 1}`;
        aSel.appendChild(opt);
      }
    });
    if (activeVideoId) vSel.value = activeVideoId;
    if (activeAudioId) aSel.value = activeAudioId;
    acceptanceState.camera.autoData.camName = vSel.options[vSel.selectedIndex]?.text || '無';
    acceptanceState.camera.autoData.micName = aSel.options[aSel.selectedIndex]?.text || '無';
    saveToLocalStorage();
  } catch (e) {}
}

export async function switchCamDevice() {
  if (stream) stream.getTracks().forEach((t) => t.stop());
  await startCamTest(true);
}

export async function startCamTest(switching = false) {
  const errEl = document.getElementById('cam-error');
  if (errEl) errEl.classList.add('hidden');
  try {
    const vId = document.getElementById('video-source')?.value;
    const aId = document.getElementById('audio-source')?.value;
    const videoConstraint = switching && vId ? { deviceId: { exact: vId } } : true;
    const audioConstraint = switching && aId ? { deviceId: { exact: aId } } : true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraint,
        audio: audioConstraint,
      });
    } catch (firstErr) {
      stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraint,
        audio: false,
      });
      showToast('未偵測到麥克風，已自動切換為純視訊預覽模式', 'info');
    }

    const currentVidId = stream.getVideoTracks()[0]?.getSettings()?.deviceId;
    const currentAudId = stream.getAudioTracks()[0]?.getSettings()?.deviceId;
    await getDevices(currentVidId, currentAudId);

    document.getElementById('cam-idle')?.classList.replace('block', 'hidden');
    document.getElementById('cam-active')?.classList.replace('hidden', 'block');
    const video = document.getElementById('video-preview');
    if (video) {
      video.srcObject = stream;
      video.onloadedmetadata = () => {
        const res = `${video.videoWidth}x${video.videoHeight}`;
        const resEl = document.getElementById('video-res');
        if (resEl) resEl.innerText = `(${res})`;
        acceptanceState.camera.autoData.res = res;
        saveToLocalStorage();
      };
    }

    if (reqAnim) {
      cancelAnimationFrame(reqAnim);
      reqAnim = null;
    }
    if (camMediaSrc) {
      try { camMediaSrc.disconnect(); } catch (e) {}
      camMediaSrc = null;
    }
    if (camAnalyser) {
      try { camAnalyser.disconnect(); } catch (e) {}
      camAnalyser = null;
    }

    if (stream.getAudioTracks().length > 0) {
      if (!camAudioCtx) camAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
      else if (camAudioCtx.state === 'suspended') await camAudioCtx.resume();

      camMediaSrc = camAudioCtx.createMediaStreamSource(stream);
      camAnalyser = camAudioCtx.createAnalyser();
      camMediaSrc.connect(camAnalyser);
      const data = new Uint8Array(camAnalyser.frequencyBinCount);

      function updateVol() {
        if (!camAnalyser) return;
        camAnalyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const pct = Math.min(100, Math.round((sum / data.length / 128) * 100));
        const bar = document.getElementById('volume-bar');
        const pctEl = document.getElementById('cam-vol-pct');
        if (bar) bar.style.width = `${pct}%`;
        if (pctEl) pctEl.innerText = `${pct}%`;
        reqAnim = requestAnimationFrame(updateVol);
      }
      updateVol();
    } else {
      const bar = document.getElementById('volume-bar');
      const pctEl = document.getElementById('cam-vol-pct');
      if (bar) bar.style.width = '0%';
      if (pctEl) pctEl.innerText = '無音訊';
    }
  } catch (e) {
    if (errEl) {
      errEl.textContent = `存取失敗: ${e.message}`;
      errEl.classList.remove('hidden');
    }
    showToast('無法存取攝像頭，請確認權限', 'error');
  }
}

export function stopCamTest() {
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
  const video = document.getElementById('video-preview');
  if (video) video.srcObject = null;
  if (reqAnim) {
    cancelAnimationFrame(reqAnim);
    reqAnim = null;
  }
  if (camMediaSrc) {
    try { camMediaSrc.disconnect(); } catch (e) {}
    camMediaSrc = null;
  }
  if (camAnalyser) {
    try { camAnalyser.disconnect(); } catch (e) {}
    camAnalyser = null;
  }
  camFrozen = false;
  document.getElementById('cam-freeze-canvas')?.classList.add('hidden');
  document.getElementById('btn-cam-freeze')?.classList.remove('bg-purple-600/30', 'border-purple-500');
  const bar = document.getElementById('volume-bar');
  const pctEl = document.getElementById('cam-vol-pct');
  if (bar) bar.style.width = '0%';
  if (pctEl) pctEl.innerText = '0%';
  document.getElementById('cam-idle')?.classList.replace('hidden', 'block');
  document.getElementById('cam-active')?.classList.replace('block', 'hidden');
}

export function initCameraModule() {
  onTabSwitch((tabId) => {
    if (tabId !== 'camera') stopCamTest();
  });
}
