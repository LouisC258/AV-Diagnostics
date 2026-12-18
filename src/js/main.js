import { refreshIcons } from './icons.js';
import {
  getCurrentTabId,
  switchTab,
  renderStatusPanel,
  setStatus,
  saveRemark,
  updateProgress,
  saveToLocalStorage,
  loadPersistedState,
  resetAllProjectData,
  openPhotoModal,
  closePhotoModal,
  takePhoto,
  triggerPhotoUpload,
  handlePhotoUpload,
  removePhoto,
  updatePhotoCaption,
  openPhotoLightbox,
  closePhotoLightbox,
  saveProjectJSON,
  triggerLoadProject,
  loadProjectJSON,
} from './state.js';
import * as audio from './audio.js';
import * as camera from './camera.js';
import * as display from './display.js';
import * as network from './network.js';
import * as io from './io.js';
import * as broadcast from './broadcast.js';
import * as edid from './edid.js';
import * as control from './control.js';
import * as report from './report.js';
import * as easterEgg from './easter-egg.js';

// Expose unified global namespace for inline HTML event handlers
window.avApp = {
  // Core & State
  switchTab,
  setStatus,
  saveRemark,
  saveToLocalStorage,
  resetAllProjectData,
  openPhotoModal,
  closePhotoModal,
  takePhoto,
  triggerPhotoUpload,
  handlePhotoUpload,
  removePhoto,
  updatePhotoCaption,
  openPhotoLightbox,
  closePhotoLightbox,
  saveProjectJSON,
  triggerLoadProject,
  loadProjectJSON,

  // Audio
  setMasterOutputDb: audio.setMasterOutputDb,
  stopAudioPlayback: audio.stopAudioPlayback,
  playTone: audio.playTone,
  playPhaseTest: audio.playPhaseTest,
  playPinkNoise: audio.playPinkNoise,
  playWhiteNoise: audio.playWhiteNoise,
  playSweep: audio.playSweep,
  toggleCustomTone: audio.toggleCustomTone,
  updateCustomFreqFromSlider: audio.updateCustomFreqFromSlider,
  updateCustomFreqFromInput: audio.updateCustomFreqFromInput,
  setQuickFreq: audio.setQuickFreq,
  startRTA: audio.startRTA,
  stopRTA: audio.stopRTA,
  resetRTAPeaks: audio.resetRTAPeaks,
  calculateAudioDelay: audio.calculateAudioDelay,

  // Camera
  startCamTest: camera.startCamTest,
  stopCamTest: camera.stopCamTest,
  switchCamDevice: camera.switchCamDevice,
  toggleCamMirror: camera.toggleCamMirror,
  toggleCamGrid: camera.toggleCamGrid,
  toggleCamFreeze: camera.toggleCamFreeze,

  // Display
  toggleFullscreen: display.toggleFullscreen,
  startDeadPixelTest: display.startDeadPixelTest,
  nextPixelColor: display.nextPixelColor,
  prevPixelColor: display.prevPixelColor,
  toggleDpAutoCycle: display.toggleDpAutoCycle,
  endDeadPixelTest: display.endDeadPixelTest,
  startGrayscaleTest: display.startGrayscaleTest,
  endGrayscaleTest: display.endGrayscaleTest,
  setGrayscaleStepCount: display.setGrayscaleStepCount,
  startGridTest: display.startGridTest,
  endGridTest: display.endGridTest,
  startPlugeTest: display.startPlugeTest,
  endPlugeTest: display.endPlugeTest,
  startChromaTest: display.startChromaTest,
  endChromaTest: display.endChromaTest,
  startLedSeamTest: display.startLedSeamTest,
  endLedSeamTest: display.endLedSeamTest,
  setLedCabPreset: display.setLedCabPreset,
  updateLedMappingPreviewMeta: display.updateLedMappingPreviewMeta,
  drawLedMappingCanvas: display.drawLedMappingCanvas,
  startLedMappingTest: display.startLedMappingTest,
  endLedMappingTest: display.endLedMappingTest,
  calcThrowDistance: display.calcThrowDistance,
  calcLedDistance: display.calcLedDistance,

  // Network
  startPingTest: network.startPingTest,
  calcAvoipPoE: network.calcAvoipPoE,
  sweepLanIPs: network.sweepLanIPs,

  // I/O & Touch
  startTouchMatrixTest: io.startTouchMatrixTest,
  stopTouchMatrixTest: io.stopTouchMatrixTest,
  resetTouchGrid: io.resetTouchGrid,

  // Broadcast
  playSyncPulse: broadcast.playSyncPulse,
  toggleAutoPulse: broadcast.toggleAutoPulse,
  startSmpteOutput: broadcast.startSmpteOutput,
  stopSmpteOutput: broadcast.stopSmpteOutput,
  toggleFullscreenClock: broadcast.toggleFullscreenClock,
  exitClockFullscreen: broadcast.exitClockFullscreen,

  // EDID
  readVirtualEDID: edid.readVirtualEDID,
  calculateBandwidth: edid.calculateBandwidth,

  // Control
  applySerialPreset: control.applySerialPreset,
  handleSerialParamChange: control.handleSerialParamChange,
  connectSerial: control.connectSerial,
  disconnectSerial: control.disconnectSerial,
  sendSerial: control.sendSerial,
  clearSerialLog: control.clearSerialLog,
  saveCurrentAsSerialMacro: control.saveCurrentAsSerialMacro,
  runSerialMacro: control.runSerialMacro,
  deleteSerialMacro: control.deleteSerialMacro,
  applyHttpPreset: control.applyHttpPreset,
  onHttpAuthTypeChange: control.onHttpAuthTypeChange,
  sendHttpRequest: control.sendHttpRequest,

  // Report
  openExportModal: report.openExportModal,
  closeExportModal: report.closeExportModal,
  clearSignature: report.clearSignature,
  executeExport: report.executeExport,

  // Easter Egg
  triggerCreditTap: easterEgg.triggerCreditTap,
  closeEasterEggModal: easterEgg.closeEasterEggModal,
};

// Unified Fullscreen & Escape Coordination
document.addEventListener('fullscreenchange', () => {
  const fsEl = document.fullscreenElement;
  display.handleDisplayFullscreenChange(fsEl);
  if (fsEl && fsEl.id === 'touch-fullscreen') {
    io.resizeTouchCanvas(true);
  } else if (!fsEl) {
    broadcast.stopSmpteOutput();
    document.getElementById('clock-fullscreen')?.classList.replace('flex', 'hidden');
    const touchEl = document.getElementById('touch-fullscreen');
    if (touchEl && !touchEl.classList.contains('hidden')) {
      touchEl.classList.add('hidden');
      io.flushTouchSave();
    }
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    display.endAllDisplayOverlays(true);
    broadcast.stopSmpteOutput();
    document.getElementById('clock-fullscreen')?.classList.replace('flex', 'hidden');
    const touchEl = document.getElementById('touch-fullscreen');
    if (touchEl && !touchEl.classList.contains('hidden')) {
      touchEl.classList.add('hidden');
      io.flushTouchSave();
    }
    closePhotoLightbox();
    easterEgg.closeEasterEggModal();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
});

// Register PWA Service Worker when served over HTTP/HTTPS (skip on file://)
function registerPWA() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

async function bootstrap() {
  refreshIcons();
  audio.initAudioModule();
  camera.initCameraModule();
  display.initDisplayModule();
  network.initNetworkModule();
  io.initIOModule();
  broadcast.initBroadcastModule();
  edid.initEdidModule();
  report.initReportModule();

  await loadPersistedState();
  control.initControlModule();
  renderStatusPanel(getCurrentTabId());
  updateProgress();
  registerPWA();
}

bootstrap();
