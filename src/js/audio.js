import { acceptanceState, saveToLocalStorage, showToast, onTabSwitch } from './state.js';

let audioCtx = null;
let masterGainNode = null;
let osc = null;
let noiseSrc = null;
let activeAudio = null;
let masterDb = -12; // Default -12 dBFS for PA safety

// 31 ISO 1/3-Octave band center frequencies (20Hz - 20kHz)
const RTA_BANDS = [
  20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500,
  630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000,
  10000, 12500, 16000, 20000,
];
const RTA_LABEL_FREQS = new Set([63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]);

function dbToGain(db) {
  if (db <= -60) return 0;
  return Math.pow(10, db / 20);
}

export function getSharedAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGainNode = audioCtx.createGain();
    masterGainNode.gain.value = dbToGain(masterDb);
    masterGainNode.connect(audioCtx.destination);
  } else if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return { audioCtx, masterGainNode };
}

export function initAudio() {
  getSharedAudioContext();
  stopAudioPlayback();
}

export function setMasterOutputDb(db) {
  const parsed = Math.max(-40, Math.min(0, parseFloat(db) || -12));
  masterDb = parsed;
  const slider = document.getElementById('audio-master-db');
  const label = document.getElementById('audio-master-db-label');
  if (slider && parseFloat(slider.value) !== parsed) slider.value = parsed;
  if (label) label.innerText = `${parsed} dBFS`;
  if (masterGainNode && audioCtx) {
    masterGainNode.gain.setTargetAtTime(dbToGain(parsed), audioCtx.currentTime, 0.02);
  }
}

export function stopAudioPlayback() {
  if (osc) {
    try { osc.stop(); } catch (e) {}
    try { osc.disconnect(); } catch (e) {}
    osc = null;
  }
  if (noiseSrc) {
    try { noiseSrc.stop(); } catch (e) {}
    try { noiseSrc.disconnect(); } catch (e) {}
    noiseSrc = null;
  }
  document.querySelectorAll('.audio-btn').forEach((btn) =>
    btn.classList.remove('ring-2', 'ring-blue-500', 'border-blue-500')
  );
  const stopBtn = document.getElementById('btn-audio-stop');
  if (stopBtn) stopBtn.disabled = true;
  const customBtn = document.getElementById('btn-audio-custom');
  if (customBtn) customBtn.innerText = '播放定頻';
  activeAudio = null;
}

function setAudioActive(btnId) {
  activeAudio = btnId;
  document.querySelectorAll('.audio-btn').forEach((btn) =>
    btn.classList.remove('ring-2', 'ring-blue-500', 'border-blue-500')
  );
  document.getElementById(btnId)?.classList.add('ring-2', 'ring-blue-500', 'border-blue-500');
  const stopBtn = document.getElementById('btn-audio-stop');
  if (stopBtn) stopBtn.disabled = false;
  acceptanceState.audio.autoData.tested = true;
  saveToLocalStorage();
}

function createPinkNoiseBuffer(ctx, seconds = 2) {
  const bufferSize = ctx.sampleRate * seconds;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
  return buffer;
}

export function playTone(panValue, id) {
  initAudio();
  osc = audioCtx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = 1000;
  const panner = audioCtx.createStereoPanner();
  panner.pan.value = panValue;
  osc.connect(panner).connect(masterGainNode);
  osc.start();
  setAudioActive(`btn-audio-${id}`);
}

export function playPhaseTest(inPhase) {
  initAudio();
  const mode = document.getElementById('phase-source-mode')?.value || 'pink';
  const merger = audioCtx.createChannelMerger(2);
  const gainL = audioCtx.createGain();
  const gainR = audioCtx.createGain();
  gainL.gain.value = 0.85;
  gainR.gain.value = inPhase ? 0.85 : -0.85;

  if (mode === 'pink') {
    noiseSrc = audioCtx.createBufferSource();
    noiseSrc.buffer = createPinkNoiseBuffer(audioCtx, 3);
    noiseSrc.loop = true;
    noiseSrc.connect(gainL);
    noiseSrc.connect(gainR);
    gainL.connect(merger, 0, 0);
    gainR.connect(merger, 0, 1);
    merger.connect(masterGainNode);
    noiseSrc.start();
  } else {
    osc = audioCtx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 400;
    osc.connect(gainL);
    osc.connect(gainR);
    gainL.connect(merger, 0, 0);
    gainR.connect(merger, 0, 1);
    merger.connect(masterGainNode);
    osc.start();
  }
  setAudioActive(`btn-audio-${inPhase ? 'inphase' : 'outphase'}`);
}

export function playPinkNoise() {
  initAudio();
  noiseSrc = audioCtx.createBufferSource();
  noiseSrc.buffer = createPinkNoiseBuffer(audioCtx, 3);
  noiseSrc.loop = true;
  noiseSrc.connect(masterGainNode);
  noiseSrc.start();
  setAudioActive('btn-audio-pink');
}

export function playWhiteNoise() {
  initAudio();
  const bufferSize = audioCtx.sampleRate * 2;
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * 0.45;
  noiseSrc = audioCtx.createBufferSource();
  noiseSrc.buffer = buffer;
  noiseSrc.loop = true;
  noiseSrc.connect(masterGainNode);
  noiseSrc.start();
  setAudioActive('btn-audio-white');
}

export function playSweep() {
  initAudio();
  osc = audioCtx.createOscillator();
  osc.type = 'sine';
  osc.connect(masterGainNode);
  const now = audioCtx.currentTime;
  osc.frequency.setValueAtTime(20, now);
  osc.frequency.exponentialRampToValueAtTime(20000, now + 10);
  osc.start(now);
  osc.stop(now + 10);
  osc.onended = () => {
    if (activeAudio === 'btn-audio-sweep') stopAudioPlayback();
  };
  setAudioActive('btn-audio-sweep');
}

/* ================= Logarithmic Custom Frequency Generator ================= */
let currentCustomHz = 1000;

function sliderPosToHz(pos) {
  // 0..1000 -> 20Hz..20000Hz logarithmically
  const minLog = Math.log10(20);
  const maxLog = Math.log10(20000);
  return Math.round(Math.pow(10, minLog + (pos / 1000) * (maxLog - minLog)));
}

function hzToSliderPos(hz) {
  const clamped = Math.max(20, Math.min(20000, hz));
  const minLog = Math.log10(20);
  const maxLog = Math.log10(20000);
  return Math.round(((Math.log10(clamped) - minLog) / (maxLog - minLog)) * 1000);
}

export function updateCustomFreqFromSlider(pos) {
  const hz = sliderPosToHz(parseFloat(pos) || 0);
  applyCustomHz(hz, false);
}

export function updateCustomFreqFromInput(val) {
  const hz = Math.max(20, Math.min(20000, Math.round(parseFloat(val) || 1000)));
  applyCustomHz(hz, true);
}

function applyCustomHz(hz, syncSlider) {
  currentCustomHz = hz;
  const label = document.getElementById('custom-freq-label');
  const input = document.getElementById('custom-freq-input');
  const slider = document.getElementById('custom-freq-slider');
  if (label) label.innerText = hz >= 1000 ? `${(hz / 1000).toFixed(hz % 1000 === 0 ? 0 : 2)} kHz` : `${hz} Hz`;
  if (input && document.activeElement !== input) input.value = hz;
  if (syncSlider && slider) slider.value = hzToSliderPos(hz);
  if (activeAudio === 'btn-audio-custom' && osc && audioCtx) {
    osc.frequency.setTargetAtTime(hz, audioCtx.currentTime, 0.015);
  }
}

export function toggleCustomTone() {
  if (activeAudio === 'btn-audio-custom') {
    stopAudioPlayback();
    return;
  }
  initAudio();
  osc = audioCtx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = currentCustomHz;
  osc.connect(masterGainNode);
  osc.start();
  setAudioActive('btn-audio-custom');
  const btn = document.getElementById('btn-audio-custom');
  if (btn) btn.innerText = '停止定頻';
}

export function setQuickFreq(hz) {
  applyCustomHz(hz, true);
  if (activeAudio !== 'btn-audio-custom') toggleCustomTone();
}

/* ================= Log-Scale 1/3-Octave RTA & Feedback Finder ================= */
let rtaCtx = null;
let rtaStream = null;
let rtaAnalyser = null;
let rtaAnim = null;
let rtaBandPeaks = new Array(RTA_BANDS.length).fill(0);
let rtaFreqBuf = null;
let rtaTimeBuf = null;

function resizeRTACanvas() {
  const canvas = document.getElementById('rta-canvas');
  if (!canvas || !canvas.clientWidth) return;
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

export async function startRTA() {
  try {
    stopRTA();
    rtaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    rtaCtx = new (window.AudioContext || window.webkitAudioContext)();
    const src = rtaCtx.createMediaStreamSource(rtaStream);
    rtaAnalyser = rtaCtx.createAnalyser();
    rtaAnalyser.fftSize = 4096;
    rtaAnalyser.smoothingTimeConstant = 0.78;
    src.connect(rtaAnalyser);

    rtaFreqBuf = new Uint8Array(rtaAnalyser.frequencyBinCount);
    rtaTimeBuf = new Float32Array(rtaAnalyser.fftSize);
    rtaBandPeaks = new Array(RTA_BANDS.length).fill(0);
    resizeRTACanvas();

    document.getElementById('rta-btn-start')?.classList.add('hidden');
    document.getElementById('rta-btn-stop')?.classList.remove('hidden');
    drawRTA();
  } catch (e) {
    showToast('無法存取麥克風，請檢查系統權限。', 'error');
  }
}

export function resetRTAPeaks() {
  rtaBandPeaks.fill(0);
}

export function stopRTA() {
  if (rtaAnim) {
    cancelAnimationFrame(rtaAnim);
    rtaAnim = null;
  }
  if (rtaStream) {
    rtaStream.getTracks().forEach((t) => t.stop());
    rtaStream = null;
  }
  if (rtaCtx) {
    try { rtaCtx.close(); } catch (e) {}
    rtaCtx = null;
  }
  rtaAnalyser = null;
  document.getElementById('rta-btn-start')?.classList.remove('hidden');
  document.getElementById('rta-btn-stop')?.classList.add('hidden');
  const canvas = document.getElementById('rta-canvas');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
}

function drawRTA() {
  const canvas = document.getElementById('rta-canvas');
  if (!canvas || !rtaAnalyser || !rtaCtx) return;
  resizeRTACanvas();

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.width;
  const H = canvas.height;
  const labelH = Math.round(16 * dpr);
  const plotH = Math.max(10, H - labelH);

  rtaAnalyser.getByteFrequencyData(rtaFreqBuf);
  rtaAnalyser.getFloatTimeDomainData(rtaTimeBuf);

  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, W, H);

  // Subtle horizontal reference grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = Math.max(1, dpr * 0.75);
  for (let g = 1; g <= 3; g++) {
    const y = Math.round((plotH * g) / 4);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  const binHz = rtaCtx.sampleRate / rtaAnalyser.fftSize;
  const bandW = W / RTA_BANDS.length;
  const octFactor = Math.pow(2, 1 / 6); // half 1/3-octave width

  for (let b = 0; b < RTA_BANDS.length; b++) {
    const fc = RTA_BANDS[b];
    const fLow = fc / octFactor;
    const fHigh = fc * octFactor;
    const iLow = Math.max(1, Math.floor(fLow / binHz));
    const iHigh = Math.min(rtaFreqBuf.length - 1, Math.max(iLow, Math.ceil(fHigh / binHz)));

    let bandMax = 0;
    for (let i = iLow; i <= iHigh; i++) {
      if (rtaFreqBuf[i] > bandMax) bandMax = rtaFreqBuf[i];
    }

    if (bandMax > rtaBandPeaks[b]) rtaBandPeaks[b] = bandMax;
    else rtaBandPeaks[b] = Math.max(0, rtaBandPeaks[b] - 0.55);

    const x = b * bandW;
    const barH = (bandMax / 255) * plotH;
    const pad = Math.max(1, dpr);

    // Bar gradient color by intensity
    if (bandMax > 215) ctx.fillStyle = '#f43f5e';
    else if (bandMax > 170) ctx.fillStyle = '#f59e0b';
    else ctx.fillStyle = `rgb(${Math.min(255, Math.round(bandMax * 0.5 + 50))}, 145, 250)`;

    ctx.fillRect(x + pad * 0.5, plotH - barH, Math.max(1, bandW - pad), barH);

    // Peak hold cap
    const peakY = plotH - (rtaBandPeaks[b] / 255) * plotH;
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(x + pad * 0.5, Math.max(0, peakY - 2 * dpr), Math.max(1, bandW - pad), 2 * dpr);

    // Axis label for standard ISO bands
    if (RTA_LABEL_FREQS.has(fc)) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
      ctx.font = `${Math.round(9 * dpr)}px monospace`;
      ctx.textAlign = 'center';
      const txt = fc >= 1000 ? `${fc / 1000}k` : String(fc);
      ctx.fillText(txt, x + bandW / 2, H - 3 * dpr);
    }
  }

  // Exact dominant feedback frequency across full FFT spectrum (above 40Hz)
  let maxVal = 0;
  let maxBin = 0;
  const minBin = Math.max(2, Math.floor(40 / binHz));
  for (let i = minBin; i < rtaFreqBuf.length; i++) {
    if (rtaFreqBuf[i] > maxVal) {
      maxVal = rtaFreqBuf[i];
      maxBin = i;
    }
  }
  if (maxVal > 35) {
    const dominantFreq = Math.round(maxBin * binHz);
    const freqEl = document.getElementById('rta-peak-freq');
    if (freqEl) freqEl.innerText = `${dominantFreq} Hz`;
    acceptanceState.audio.autoData.peakFreq = `${dominantFreq}Hz`;
  }

  // True Time-Domain RMS dBFS
  let sumSq = 0;
  for (let i = 0; i < rtaTimeBuf.length; i++) sumSq += rtaTimeBuf[i] * rtaTimeBuf[i];
  const rms = Math.sqrt(sumSq / rtaTimeBuf.length);
  const dbfs = rms > 0.000016 ? Math.max(-96, Math.round(20 * Math.log10(rms))) : -96;
  const dbfsEl = document.getElementById('rta-dbfs');
  if (dbfsEl) dbfsEl.innerText = `${dbfs} dBFS`;

  rtaAnim = requestAnimationFrame(drawRTA);
}

/* ================= Audio Delay Calculator ================= */
export function calculateAudioDelay() {
  const dist = parseFloat(document.getElementById('delay-dist')?.value) || 0;
  const temp = parseFloat(document.getElementById('delay-temp')?.value) || 20;
  const speed = 331.4 + 0.6 * temp;
  const ms = (dist / speed) * 1000;
  const speedEl = document.getElementById('sound-speed');
  const resEl = document.getElementById('delay-result');
  if (speedEl) speedEl.innerText = speed.toFixed(1) + ' m/s';
  if (resEl) resEl.innerText = ms.toFixed(2) + ' ms';
}

export function initAudioModule() {
  applyCustomHz(1000, true);
  setMasterOutputDb(-12);
  calculateAudioDelay();
  onTabSwitch((tabId) => {
    stopAudioPlayback();
    if (tabId !== 'audio') stopRTA();
  });
}
