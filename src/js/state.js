import { refreshIcons } from './icons.js';
import {
  saveTabPhotos,
  loadAllPhotos,
  clearAllPhotos,
  compressImageToDataUrl,
  readImageFileAsCompressedDataUrl,
} from './storage.js';

export const STORAGE_KEY = 'AV_PRO_DIAGNOSTICS_STATE_V3';
const LEGACY_STORAGE_KEY = 'AV_PRO_DIAGNOSTICS_STATE_V2';

export const TABS = ['audio', 'camera', 'display', 'network', 'io', 'broadcast', 'edid', 'control'];
export const tabNames = {
  audio: '音頻',
  camera: '視訊',
  display: '顯示器',
  network: '網絡',
  io: '觸控/鍵鼠',
  broadcast: '導播',
  edid: 'EDID',
  control: '中控',
};

export const acceptanceState = {};
TABS.forEach((t) => {
  acceptanceState[t] = { status: null, remark: '', autoData: {}, photos: [] };
});

export const appSettings = {
  customSerialMacros: [],
};

let currentTabId = 'audio';
let storageQuotaWarned = false;
const tabSwitchHooks = [];
const resetHooks = [];

export function getCurrentTabId() {
  return currentTabId;
}

export function onTabSwitch(fn) {
  tabSwitchHooks.push(fn);
}

export function onAppReset(fn) {
  resetHooks.push(fn);
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ================= Toast Notification System ================= */
export function showToast(msg, type = 'error') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const box = document.createElement('div');
  const bg =
    type === 'success'
      ? 'bg-emerald-600'
      : type === 'error'
        ? 'bg-red-600'
        : 'bg-slate-700';
  const icon =
    type === 'success'
      ? 'check-circle'
      : type === 'error'
        ? 'alert-triangle'
        : 'info';
  box.className = `px-4 py-3 rounded-lg text-white text-sm font-medium shadow-lg transition-all duration-300 transform translate-y-4 opacity-0 flex items-center ${bg}`;
  box.innerHTML = `<i data-lucide="${icon}" class="w-4 h-4 mr-2 shrink-0"></i><span>${escapeHtml(msg)}</span>`;
  container.appendChild(box);
  refreshIcons({ root: box });
  requestAnimationFrame(() => box.classList.remove('translate-y-4', 'opacity-0'));
  setTimeout(() => {
    box.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => box.remove(), 300);
  }, 3500);
}

/* ================= LocalStorage + IndexedDB Persistence ================= */
export function saveToLocalStorage() {
  try {
    const slimState = {};
    TABS.forEach((t) => {
      slimState[t] = {
        status: acceptanceState[t].status,
        remark: acceptanceState[t].remark,
        autoData: acceptanceState[t].autoData,
      };
    });
    const payload = {
      version: 3,
      meta: {
        projName: document.getElementById('proj-name')?.value || '',
        projRoom: document.getElementById('proj-room')?.value || '',
        projTech: document.getElementById('proj-tech')?.value || '',
      },
      settings: appSettings,
      state: slimState,
      savedAt: new Date().toLocaleTimeString('en-GB', { hour12: false }),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    storageQuotaWarned = false;
    const timeEl = document.getElementById('autosave-time');
    if (timeEl) timeEl.innerText = `(最後儲存: ${payload.savedAt})`;
  } catch (e) {
    console.warn('LocalStorage quota exceeded or disabled', e);
    const timeEl = document.getElementById('autosave-time');
    if (timeEl) timeEl.innerText = '(儲存空間已滿，建議備份 JSON)';
    if (!storageQuotaWarned) {
      storageQuotaWarned = true;
      showToast('瀏覽器儲存空間已滿，建議立即備份 JSON。', 'error');
    }
  }
}

export async function loadPersistedState() {
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    let migratedFromV2 = false;
    if (!raw) {
      raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (raw) migratedFromV2 = true;
    }

    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.meta) {
        const nameEl = document.getElementById('proj-name');
        const roomEl = document.getElementById('proj-room');
        const techEl = document.getElementById('proj-tech');
        if (nameEl) nameEl.value = parsed.meta.projName || '';
        if (roomEl) roomEl.value = parsed.meta.projRoom || '';
        if (techEl) techEl.value = parsed.meta.projTech || '';
      }
      if (parsed.settings && Array.isArray(parsed.settings.customSerialMacros)) {
        appSettings.customSerialMacros = parsed.settings.customSerialMacros;
      }
      if (parsed.state) {
        for (const t of TABS) {
          if (parsed.state[t]) {
            acceptanceState[t].status = parsed.state[t].status || null;
            acceptanceState[t].remark = parsed.state[t].remark || '';
            acceptanceState[t].autoData = parsed.state[t].autoData || {};
            // Migrate legacy V2 single photo into IndexedDB
            if (migratedFromV2 && parsed.state[t].photo) {
              acceptanceState[t].photos = [
                {
                  id: `legacy_${Date.now()}_${t}`,
                  dataUrl: parsed.state[t].photo,
                  caption: '',
                  createdAt: new Date().toISOString(),
                },
              ];
              await saveTabPhotos(t, acceptanceState[t].photos);
            }
          }
        }
      }
      if (parsed.savedAt) {
        const timeEl = document.getElementById('autosave-time');
        if (timeEl) timeEl.innerText = `(已還原: ${parsed.savedAt})`;
      }
      if (migratedFromV2) {
        saveToLocalStorage();
      }
    }

    // Load photos from IndexedDB
    const photoMap = await loadAllPhotos();
    TABS.forEach((t) => {
      if (Array.isArray(photoMap[t]) && photoMap[t].length > 0) {
        acceptanceState[t].photos = photoMap[t];
      }
    });
  } catch (e) {
    console.warn('loadPersistedState error:', e);
  }
}

export async function resetAllProjectData() {
  if (!confirm('確定要清空所有驗收紀錄、備註及相片嗎？此操作不可還原。')) return;
  TABS.forEach((t) => {
    acceptanceState[t] = { status: null, remark: '', autoData: {}, photos: [] };
  });
  const nameEl = document.getElementById('proj-name');
  const roomEl = document.getElementById('proj-room');
  if (nameEl) nameEl.value = '';
  if (roomEl) roomEl.value = '';
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(LEGACY_STORAGE_KEY);
  await clearAllPhotos();
  storageQuotaWarned = false;
  const timeEl = document.getElementById('autosave-time');
  if (timeEl) timeEl.innerText = '';
  resetHooks.forEach((fn) => {
    try {
      fn();
    } catch (e) {}
  });
  renderStatusPanel(currentTabId);
  updateProgress();
  showToast('已重置所有驗收資料與相片', 'success');
}

/* ================= Tabs & Acceptance Panel ================= */
export function switchTab(tabId) {
  if (!TABS.includes(tabId)) return;
  tabSwitchHooks.forEach((fn) => {
    try {
      fn(tabId);
    } catch (e) {}
  });

  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }

  document.querySelectorAll('.tab-content').forEach((el) => el.classList.remove('active'));
  document.getElementById('tab-' + tabId)?.classList.add('active');

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.remove('bg-slate-700/80', 'text-white', 'shadow-md', 'ring-1', 'ring-white/10');
    btn.classList.add('text-slate-400', 'hover:text-white', 'hover:bg-slate-800/60');
  });
  const activeBtn = document.getElementById('tab-btn-' + tabId);
  if (activeBtn) {
    activeBtn.classList.remove('text-slate-400', 'hover:text-white', 'hover:bg-slate-800/60');
    activeBtn.classList.add('bg-slate-700/80', 'text-white', 'shadow-md', 'ring-1', 'ring-white/10');
  }

  currentTabId = tabId;
  renderStatusPanel(tabId);
}

export function renderStatusPanel(tabId) {
  const panel = document.getElementById('status-panel-content');
  if (!panel) return;
  const state = acceptanceState[tabId];
  const photos = state.photos || [];

  const photosGridHtml =
    photos.length > 0
      ? `<div class="mt-3 space-y-2.5 max-h-64 overflow-y-auto pr-1 custom-scrollbar">
          ${photos
            .map(
              (p, idx) => `
            <div class="bg-slate-950/70 p-2 rounded-lg border border-slate-800">
              <div class="relative group">
                <img src="${p.dataUrl}" class="w-full h-28 object-cover rounded border border-slate-700 cursor-pointer" onclick="window.avApp.openPhotoLightbox('${tabId}', ${idx})" title="點擊放大檢視">
                <button onclick="window.avApp.removePhoto('${tabId}', '${p.id}')" class="absolute top-1.5 right-1.5 bg-red-600/90 hover:bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded shadow opacity-90 group-hover:opacity-100 transition-opacity">移除</button>
                <span class="absolute bottom-1.5 left-1.5 bg-black/70 text-slate-200 text-[10px] px-1.5 py-0.5 rounded font-mono">#${idx + 1}</span>
              </div>
              <input type="text" value="${escapeHtml(p.caption || '')}" oninput="window.avApp.updatePhotoCaption('${tabId}', '${p.id}', this.value)" placeholder="相片說明 (如: 機櫃接線 / 銘牌)..." class="w-full mt-1.5 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-[11px] text-slate-200 placeholder-slate-600 outline-none focus:border-blue-500">
            </div>`
            )
            .join('')}
        </div>`
      : '';

  panel.innerHTML = `
    <div class="flex items-center justify-between mb-3">
      <span class="text-sm font-semibold text-white">${escapeHtml(tabNames[tabId])} 項目評估</span>
      <span class="text-[10px] text-slate-500 font-mono">相片: ${photos.length}</span>
    </div>
    <div class="grid grid-cols-3 gap-2 mb-4">
      <button onclick="window.avApp.setStatus('${tabId}', 'pass')" class="status-btn py-2 rounded-lg border border-slate-600 bg-slate-800 text-slate-300 text-xs font-bold transition-all ${state.status === 'pass' ? 'selected-pass' : ''}">Pass</button>
      <button onclick="window.avApp.setStatus('${tabId}', 'fail')" class="status-btn py-2 rounded-lg border border-slate-600 bg-slate-800 text-slate-300 text-xs font-bold transition-all ${state.status === 'fail' ? 'selected-fail' : ''}">Fail</button>
      <button onclick="window.avApp.setStatus('${tabId}', 'na')" class="status-btn py-2 rounded-lg border border-slate-600 bg-slate-800 text-slate-300 text-xs font-bold transition-all ${state.status === 'na' ? 'selected-na' : ''}">N/A</button>
    </div>
    <div>
      <textarea id="remark-${tabId}" oninput="window.avApp.saveRemark('${tabId}', this.value)" rows="3" class="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white placeholder-slate-600 outline-none focus:border-blue-500 resize-none" placeholder="填寫工程備註 (自動儲存)...">${escapeHtml(state.remark)}</textarea>
    </div>
    <div class="mt-3 pt-4 border-t border-slate-800/80">
      <div class="grid grid-cols-2 gap-2">
        <button onclick="window.avApp.openPhotoModal('${tabId}')" class="py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 transition-colors flex justify-center items-center shadow-sm">
          <i data-lucide="camera" class="w-3.5 h-3.5 mr-1.5 text-blue-400"></i> 現場拍照
        </button>
        <button onclick="window.avApp.triggerPhotoUpload('${tabId}')" class="py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 transition-colors flex justify-center items-center shadow-sm">
          <i data-lucide="image-plus" class="w-3.5 h-3.5 mr-1.5 text-emerald-400"></i> 上載相片
        </button>
      </div>
      <input type="file" id="photo-file-upload-${tabId}" accept="image/*" multiple class="hidden" onchange="window.avApp.handlePhotoUpload(event, '${tabId}')">
      ${photosGridHtml}
    </div>
  `;
  refreshIcons({ root: panel });
}

export function setStatus(tabId, status) {
  acceptanceState[tabId].status = status;
  renderStatusPanel(tabId);
  updateProgress();
  saveToLocalStorage();
}

export function saveRemark(tabId, val) {
  acceptanceState[tabId].remark = val;
  saveToLocalStorage();
}

export function updateProgress() {
  let completed = 0;
  TABS.forEach((t) => {
    const badge = document.getElementById(`badge-${t}`);
    if (!badge) return;
    const st = acceptanceState[t].status;
    if (st) {
      completed++;
      const col =
        st === 'pass'
          ? 'bg-emerald-500'
          : st === 'fail'
            ? 'bg-red-500'
            : 'bg-slate-400';
      badge.className = `absolute top-2 right-2 w-2 h-2 rounded-full ${col} shadow-[0_0_8px_currentColor]`;
    } else {
      badge.className = 'absolute top-2 right-2 w-2 h-2 rounded-full bg-slate-600';
    }
  });
  const progEl = document.getElementById('overall-progress');
  if (progEl) progEl.innerText = `${completed} / ${TABS.length}`;
}

/* ================= Photo Evidence (Multi-Photo + IndexedDB + Upload) ================= */
let photoStream = null;
let photoTabTarget = null;
let captionSaveTimer = null;

export async function openPhotoModal(tabId) {
  photoTabTarget = tabId;
  try {
    photoStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment' },
    });
    const vid = document.getElementById('photo-video-stream');
    if (vid) vid.srcObject = photoStream;
    document.getElementById('photo-modal')?.classList.replace('hidden', 'flex');
  } catch (e) {
    showToast('無法啟動相機，可改用「上載相片」從相簿或電腦選擇。', 'error');
  }
}

export function closePhotoModal() {
  document.getElementById('photo-modal')?.classList.replace('flex', 'hidden');
  if (photoStream) photoStream.getTracks().forEach((t) => t.stop());
  photoStream = null;
  const vid = document.getElementById('photo-video-stream');
  if (vid) vid.srcObject = null;
}

export async function takePhoto() {
  const video = document.getElementById('photo-video-stream');
  if (!video || !video.videoWidth || !photoTabTarget) return;
  const dataUrl = compressImageToDataUrl(video, 1400, 0.72);
  if (!dataUrl) return;
  const item = {
    id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    dataUrl,
    caption: '',
    createdAt: new Date().toISOString(),
  };
  acceptanceState[photoTabTarget].photos.push(item);
  await saveTabPhotos(photoTabTarget, acceptanceState[photoTabTarget].photos);
  closePhotoModal();
  renderStatusPanel(photoTabTarget);
  saveToLocalStorage();
  showToast('照片已儲存至 IndexedDB（不佔 LocalStorage 空間）', 'success');
}

export function triggerPhotoUpload(tabId) {
  document.getElementById(`photo-file-upload-${tabId}`)?.click();
}

export async function handlePhotoUpload(event, tabId) {
  const files = Array.from(event.target.files || []);
  if (!files.length) return;
  let added = 0;
  for (const file of files) {
    try {
      const dataUrl = await readImageFileAsCompressedDataUrl(file, 1400, 0.75);
      acceptanceState[tabId].photos.push({
        id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        dataUrl,
        caption: file.name.replace(/\.[^.]+$/, ''),
        createdAt: new Date().toISOString(),
      });
      added++;
    } catch (e) {
      console.warn('Photo upload skipped:', file.name, e);
    }
  }
  event.target.value = '';
  if (added > 0) {
    await saveTabPhotos(tabId, acceptanceState[tabId].photos);
    renderStatusPanel(tabId);
    saveToLocalStorage();
    showToast(`已新增 ${added} 張存證相片`, 'success');
  } else {
    showToast('未能讀取圖片檔案', 'error');
  }
}

export async function removePhoto(tabId, photoId) {
  acceptanceState[tabId].photos = (acceptanceState[tabId].photos || []).filter(
    (p) => p.id !== photoId
  );
  await saveTabPhotos(tabId, acceptanceState[tabId].photos);
  renderStatusPanel(tabId);
  saveToLocalStorage();
}

export function updatePhotoCaption(tabId, photoId, val) {
  const target = (acceptanceState[tabId].photos || []).find((p) => p.id === photoId);
  if (!target) return;
  target.caption = val;
  if (captionSaveTimer) clearTimeout(captionSaveTimer);
  captionSaveTimer = setTimeout(() => {
    saveTabPhotos(tabId, acceptanceState[tabId].photos);
  }, 300);
}

export function openPhotoLightbox(tabId, idx) {
  const photo = acceptanceState[tabId]?.photos?.[idx];
  if (!photo) return;
  const modal = document.getElementById('photo-lightbox');
  const img = document.getElementById('photo-lightbox-img');
  const cap = document.getElementById('photo-lightbox-caption');
  if (!modal || !img) return;
  img.src = photo.dataUrl;
  if (cap) cap.textContent = photo.caption || `${tabNames[tabId]} 存證相片 #${idx + 1}`;
  modal.classList.replace('hidden', 'flex');
}

export function closePhotoLightbox() {
  document.getElementById('photo-lightbox')?.classList.replace('flex', 'hidden');
}

/* ================= JSON Backup & Restore (V2 & V3 Compatible) ================= */
export function saveProjectJSON() {
  const payload = {
    version: 3,
    meta: {
      projName: document.getElementById('proj-name')?.value || '',
      projRoom: document.getElementById('proj-room')?.value || '',
      projTech: document.getElementById('proj-tech')?.value || '',
    },
    settings: appSettings,
    state: acceptanceState,
  };
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const el = document.createElement('a');
  el.href = url;
  el.download = `AV_Diagnostics_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(el);
  el.click();
  el.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('專案進度與所有相片已匯出備份 (JSON)', 'success');
}

export function triggerLoadProject() {
  document.getElementById('file-upload-json')?.click();
}

export function loadProjectJSON(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      const loadedState = parsed.state ? parsed.state : parsed;
      if (parsed.meta) {
        const nameEl = document.getElementById('proj-name');
        const roomEl = document.getElementById('proj-room');
        const techEl = document.getElementById('proj-tech');
        if (nameEl) nameEl.value = parsed.meta.projName || '';
        if (roomEl) roomEl.value = parsed.meta.projRoom || '';
        if (techEl) techEl.value = parsed.meta.projTech || '';
      }
      if (parsed.settings && Array.isArray(parsed.settings.customSerialMacros)) {
        appSettings.customSerialMacros = parsed.settings.customSerialMacros;
      }
      for (const t of TABS) {
        if (loadedState[t]) {
          let photos = [];
          if (Array.isArray(loadedState[t].photos)) {
            photos = loadedState[t].photos;
          } else if (loadedState[t].photo) {
            photos = [
              {
                id: `imp_${Date.now()}_${t}`,
                dataUrl: loadedState[t].photo,
                caption: '',
                createdAt: new Date().toISOString(),
              },
            ];
          }
          acceptanceState[t] = {
            status: loadedState[t].status || null,
            remark: loadedState[t].remark || '',
            autoData: loadedState[t].autoData || {},
            photos,
          };
          await saveTabPhotos(t, photos);
        }
      }
      renderStatusPanel(currentTabId);
      updateProgress();
      saveToLocalStorage();
      resetHooks.forEach((fn) => {
        try {
          fn(true);
        } catch (err) {}
      });
      showToast('專案進度載入成功！', 'success');
    } catch (err) {
      showToast('檔案格式錯誤，無法解析 JSON', 'error');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}
