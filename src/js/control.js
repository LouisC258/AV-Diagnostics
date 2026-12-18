import {
  acceptanceState,
  appSettings,
  saveToLocalStorage,
  showToast,
  escapeHtml,
  onAppReset,
} from './state.js';

const SERIAL_PRESETS = {
  epson_on: { baud: '9600', format: 'ascii_cr', rxMode: 'ascii', cmd: 'PWR ON' },
  epson_off: { baud: '9600', format: 'ascii_cr', rxMode: 'ascii', cmd: 'PWR OFF' },
  epson_status: { baud: '9600', format: 'ascii_cr', rxMode: 'ascii', cmd: 'PWR?' },
  epson_hdmi1: { baud: '9600', format: 'ascii_cr', rxMode: 'ascii', cmd: 'SOURCE 30' },
  epson_hdbaset: { baud: '9600', format: 'ascii_cr', rxMode: 'ascii', cmd: 'SOURCE 80' },
  extron_in1_all: { baud: '9600', format: 'ascii', rxMode: 'ascii', cmd: '1*!' },
  extron_in1_out1: { baud: '9600', format: 'ascii', rxMode: 'ascii', cmd: '1*1!' },
  extron_info: { baud: '9600', format: 'ascii', rxMode: 'ascii', cmd: 'I' },
  wyrestorm_in1_out1: { baud: '115200', format: 'ascii_crlf', rxMode: 'ascii', cmd: 'SET SW in1 out1' },
  wyrestorm_status: { baud: '115200', format: 'ascii_crlf', rxMode: 'ascii', cmd: 'GET VER' },
  sony_on: { baud: '38400', format: 'hex', rxMode: 'hex', cmd: 'A9 17 2E 00 00 00 3F 9A' },
  sony_off: { baud: '38400', format: 'hex', rxMode: 'hex', cmd: 'A9 17 2F 00 00 00 3F 9A' },
  visca_home: { baud: '9600', format: 'hex', rxMode: 'hex', cmd: '81 01 06 04 FF' },
  visca_preset1: { baud: '9600', format: 'hex', rxMode: 'hex', cmd: '81 01 04 3F 02 01 FF' },
};

const HTTP_PRESETS = {
  qsys_status: {
    method: 'GET',
    url: 'http://192.168.1.20/api/v0/systems/1/state',
    body: '',
  },
  nvx_route: {
    method: 'POST',
    url: 'http://192.168.1.50/Device/StreamReceive',
    body: '{\n  "Device": {\n    "StreamReceive": {\n      "Streams": [{ "StreamLocation": "rtsp://192.168.1.40:554/live.sdp" }]\n    }\n  }\n}',
  },
  shure_mute: {
    method: 'POST',
    url: 'http://192.168.1.60/api/v1/audio/mute',
    body: '{\n  "muted": true\n}',
  },
  crestron_cws: {
    method: 'POST',
    url: 'http://192.168.1.10/cws/api/room/preset',
    body: '{\n  "roomId": "RoomA",\n  "preset": 1\n}',
  },
  pjlink_web: {
    method: 'GET',
    url: 'http://192.168.1.100/index.html',
    body: '',
  },
};

let serialPort = null;
let serialReader = null;
let keepSerialReading = false;
let serialReadPromise = null;
let connectedBaud = null;

function nowStamp() {
  return new Date().toLocaleTimeString('en-GB', { hour12: false });
}

function appendSerialLog(dir, text) {
  const rx = document.getElementById('serial-rx');
  if (!rx) return;
  const prefix = dir === 'TX' ? `[${nowStamp()}] TX> ` : `[${nowStamp()}] RX< `;
  const needsNewline = rx.value.length > 0 && !rx.value.endsWith('\n');
  rx.value += `${needsNewline ? '\n' : ''}${prefix}${text}\n`;
  rx.scrollTop = rx.scrollHeight;
}

export function clearSerialLog() {
  const rx = document.getElementById('serial-rx');
  if (rx) rx.value = '';
}

export function applySerialPreset(key) {
  if (!key || !SERIAL_PRESETS[key]) return;
  const p = SERIAL_PRESETS[key];
  const baudEl = document.getElementById('serial-baud');
  const fmtEl = document.getElementById('serial-format');
  const rxModeEl = document.getElementById('serial-rx-mode');
  const txEl = document.getElementById('serial-tx');
  if (baudEl) baudEl.value = p.baud;
  if (fmtEl) fmtEl.value = p.format;
  if (rxModeEl && p.rxMode) rxModeEl.value = p.rxMode;
  if (txEl) txEl.value = p.cmd;

  if (serialPort && connectedBaud && String(connectedBaud) !== String(p.baud)) {
    showToast(`已套用指令 (${p.baud} bps)，請先斷開再重新連接以套用新 Baud Rate！`, 'error');
  } else {
    showToast(`已套用指令: ${p.cmd}`, 'success');
  }
}

export function handleSerialParamChange() {
  if (serialPort) {
    showToast('串口參數已變更，請「斷開」並重新「連接 Port」使新參數生效。', 'info');
  }
}

export async function connectSerial() {
  if (!('serial' in navigator)) {
    showToast('您的瀏覽器不支援 Web Serial API（請使用桌面版 Chrome / Edge）', 'error');
    return;
  }
  try {
    if (serialPort) await disconnectSerial();
    serialPort = await navigator.serial.requestPort();
    const baudRate = parseInt(document.getElementById('serial-baud')?.value, 10) || 9600;
    const dataBits = parseInt(document.getElementById('serial-databits')?.value, 10) || 8;
    const parity = document.getElementById('serial-parity')?.value || 'none';
    const stopBits = parseInt(document.getElementById('serial-stopbits')?.value, 10) || 1;

    await serialPort.open({ baudRate, dataBits, parity, stopBits });
    connectedBaud = baudRate;

    const st = document.getElementById('serial-status');
    const parityCode = parity === 'even' ? 'E' : parity === 'odd' ? 'O' : 'N';
    if (st) {
      st.innerText = `已連接 (${baudRate} ${dataBits}${parityCode}${stopBits})`;
      st.className = 'text-emerald-400 font-bold';
    }
    keepSerialReading = true;
    serialReadPromise = readSerialLoop();
    acceptanceState.control.autoData.serial = `${baudRate} ${dataBits}${parityCode}${stopBits}`;
    saveToLocalStorage();
    showToast('串口連接成功', 'success');
  } catch (e) {
    serialPort = null;
    connectedBaud = null;
    showToast('連接失敗或使用者取消', 'error');
  }
}

export async function disconnectSerial() {
  keepSerialReading = false;
  if (serialReader) {
    try { await serialReader.cancel(); } catch (e) {}
  }
  if (serialReadPromise) {
    try { await serialReadPromise; } catch (e) {}
    serialReadPromise = null;
  }
  if (serialPort) {
    try { await serialPort.close(); } catch (e) {}
    serialPort = null;
  }
  connectedBaud = null;
  const st = document.getElementById('serial-status');
  if (st) {
    st.innerText = '未連接';
    st.className = 'text-slate-500 font-bold';
  }
}

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join(' ');
}

async function readSerialLoop() {
  const decoder = new TextDecoder();
  while (serialPort && serialPort.readable && keepSerialReading) {
    serialReader = serialPort.readable.getReader();
    try {
      while (true) {
        const { value, done } = await serialReader.read();
        if (done) break;
        if (!value || value.length === 0) continue;
        const rxMode = document.getElementById('serial-rx-mode')?.value || 'ascii';
        if (rxMode === 'hex') {
          appendSerialLog('RX', bytesToHex(value));
        } else {
          const decoded = decoder.decode(value, { stream: true });
          const clean = decoded.replace(/\r/g, '\\r').replace(/\n/g, '\\n');
          appendSerialLog('RX', clean);
        }
      }
    } catch (error) {
      console.error(error);
    } finally {
      try { serialReader.releaseLock(); } catch (e) {}
      serialReader = null;
    }
  }
}

export async function sendSerial(overrideCmd = null, overrideFormat = null) {
  if (!serialPort || !serialPort.writable) {
    showToast('請先連接 Serial Port', 'error');
    return;
  }
  const text = overrideCmd !== null ? overrideCmd : document.getElementById('serial-tx')?.value || '';
  if (!text) return;
  const format = overrideFormat || document.getElementById('serial-format')?.value || 'ascii_cr';
  const writer = serialPort.writable.getWriter();
  try {
    if (format === 'hex') {
      const cleanHex = text.replace(/[^0-9A-Fa-f]/g, '');
      if (cleanHex.length === 0 || cleanHex.length % 2 !== 0) {
        showToast('HEX 指令長度必須為偶數字符 (例如 A9 17)', 'error');
        return;
      }
      const bytes = new Uint8Array((cleanHex.match(/[\da-f]{2}/gi) || []).map((h) => parseInt(h, 16)));
      await writer.write(bytes);
      appendSerialLog('TX', `[HEX] ${bytesToHex(bytes)}`);
    } else {
      let data = text;
      let suffixLabel = '';
      if (format === 'ascii_cr') {
        data += '\r';
        suffixLabel = ' <CR>';
      } else if (format === 'ascii_crlf') {
        data += '\r\n';
        suffixLabel = ' <CRLF>';
      }
      await writer.write(new TextEncoder().encode(data));
      appendSerialLog('TX', `${text}${suffixLabel}`);
    }
    showToast('指令已發送', 'success');
  } catch (e) {
    showToast('指令發送失敗: ' + e.message, 'error');
  } finally {
    writer.releaseLock();
  }
}

/* ================= Custom Serial Quick Macros ================= */
export function renderSerialMacros() {
  const box = document.getElementById('serial-macro-list');
  if (!box) return;
  const list = appSettings.customSerialMacros || [];
  if (list.length === 0) {
    box.innerHTML = '<span class="text-[10px] text-slate-600">尚無自訂捷徑，輸入指令後可按「存為捷徑」。</span>';
    return;
  }
  box.innerHTML = list
    .map(
      (m, idx) => `
    <div class="inline-flex items-center bg-slate-800 border border-slate-700 rounded-md overflow-hidden text-[11px]">
      <button onclick="window.avApp.runSerialMacro(${idx})" class="px-2 py-1 text-slate-200 hover:bg-purple-600 hover:text-white font-mono transition-colors" title="${escapeHtml(m.cmd)} (${m.format})">${escapeHtml(m.label)}</button>
      <button onclick="window.avApp.deleteSerialMacro(${idx})" class="px-1.5 py-1 text-slate-500 hover:text-red-400 hover:bg-slate-900 transition-colors" title="刪除">×</button>
    </div>`
    )
    .join('');
}

export function saveCurrentAsSerialMacro() {
  const cmd = document.getElementById('serial-tx')?.value?.trim();
  const format = document.getElementById('serial-format')?.value || 'ascii_cr';
  if (!cmd) {
    showToast('請先於指令欄輸入指令', 'error');
    return;
  }
  const label = prompt('請輸入此捷徑按鈕的簡短名稱（例如：投影機開機）：', cmd.slice(0, 14));
  if (!label || !label.trim()) return;
  appSettings.customSerialMacros.push({ label: label.trim(), cmd, format });
  saveToLocalStorage();
  renderSerialMacros();
  showToast(`已新增自訂捷徑「${label.trim()}」`, 'success');
}

export function runSerialMacro(idx) {
  const m = appSettings.customSerialMacros[idx];
  if (!m) return;
  const txEl = document.getElementById('serial-tx');
  const fmtEl = document.getElementById('serial-format');
  if (txEl) txEl.value = m.cmd;
  if (fmtEl) fmtEl.value = m.format;
  sendSerial(m.cmd, m.format);
}

export function deleteSerialMacro(idx) {
  appSettings.customSerialMacros.splice(idx, 1);
  saveToLocalStorage();
  renderSerialMacros();
}

/* ================= HTTP REST API Tester (with Auth / Custom Headers) ================= */
export function applyHttpPreset(key) {
  if (!key || !HTTP_PRESETS[key]) return;
  const p = HTTP_PRESETS[key];
  const mEl = document.getElementById('http-method');
  const uEl = document.getElementById('http-url');
  const bEl = document.getElementById('http-body');
  if (mEl) mEl.value = p.method;
  if (uEl) uEl.value = p.url;
  if (bEl) bEl.value = p.body;
  showToast('已套用 REST API 範本', 'success');
}

export function onHttpAuthTypeChange() {
  const type = document.getElementById('http-auth-type')?.value || 'none';
  const valEl = document.getElementById('http-auth-value');
  if (!valEl) return;
  if (type === 'none') {
    valEl.classList.add('hidden');
  } else {
    valEl.classList.remove('hidden');
    if (type === 'bearer') valEl.placeholder = '輸入 Bearer Token...';
    else if (type === 'basic') valEl.placeholder = '輸入 username:password...';
    else valEl.placeholder = '{"X-API-Key": "your-key"}';
  }
}

export async function sendHttpRequest() {
  const url = document.getElementById('http-url')?.value?.trim();
  const method = document.getElementById('http-method')?.value || 'GET';
  const body = document.getElementById('http-body')?.value || '';
  const authType = document.getElementById('http-auth-type')?.value || 'none';
  const authVal = document.getElementById('http-auth-value')?.value?.trim() || '';
  const resBox = document.getElementById('http-res');
  if (!url) {
    showToast('請輸入目標 API URL', 'error');
    return;
  }
  if (resBox) resBox.value = 'Sending request... Please wait.';

  try {
    const headers = {};
    if (authType === 'bearer' && authVal) {
      headers['Authorization'] = `Bearer ${authVal}`;
    } else if (authType === 'basic' && authVal) {
      headers['Authorization'] = `Basic ${btoa(authVal)}`;
    } else if (authType === 'custom' && authVal) {
      try {
        const parsedH = JSON.parse(authVal);
        Object.assign(headers, parsedH);
      } catch (err) {
        showToast('自訂 Headers 不是有效的 JSON 格式', 'error');
        if (resBox) resBox.value = '發送失敗：自訂 Headers 必須為 JSON 物件（例如 {"X-API-Key":"123"}）。';
        return;
      }
    }

    const options = { method, headers };
    if (method !== 'GET' && method !== 'HEAD' && body) {
      try {
        JSON.parse(body);
      } catch (err) {
        showToast('Request Body JSON 格式錯誤', 'error');
        if (resBox) resBox.value = '發送失敗：Request Body 不是有效的 JSON 格式。';
        return;
      }
      options.body = body;
      if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
    }

    const start = performance.now();
    const res = await fetch(url, options);
    const end = performance.now();
    const text = await res.text();
    if (resBox) {
      resBox.value = `[Time: ${Math.round(end - start)}ms] | Status: ${res.status} ${res.statusText}\n\n${text}`;
    }
    acceptanceState.control.autoData.http = `${method} ${res.status}`;
    saveToLocalStorage();
  } catch (e) {
    if (resBox) {
      resBox.value = `Error: ${e.message}\n\n(提示: 若處於 HTTPS 網頁如 GitHub Pages，瀏覽器會攔截對內網 http:// 設備的請求，或目標設備未開啟 CORS Header；建議下載單檔離線版於本機執行。)`;
    }
  }
}

export function initControlModule() {
  renderSerialMacros();
  onHttpAuthTypeChange();
  if (window.location.protocol === 'https:') {
    document.getElementById('http-https-warning')?.classList.remove('hidden');
  }
  onAppReset(() => renderSerialMacros());
}
