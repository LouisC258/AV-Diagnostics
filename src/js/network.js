import { acceptanceState, saveToLocalStorage, showToast, escapeHtml, onAppReset } from './state.js';

export async function startPingTest() {
  const valEl = document.getElementById('ping-value');
  const statEl = document.getElementById('ping-status');
  const target = document.getElementById('ping-target')?.value || 'cloudflare';
  const url =
    target === 'cloudflare'
      ? 'https://www.cloudflare.com/cdn-cgi/trace'
      : 'https://www.google.com/generate_204';

  if (statEl) statEl.innerText = '測試中...';
  if (valEl) valEl.innerText = '--';
  let totalTime = 0;
  let pings = 0;
  try {
    await fetch(url + '?warmup=' + Date.now(), { mode: 'no-cors', cache: 'no-store' });
  } catch (e) {}

  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    try {
      await fetch(url + '?t=' + Date.now() + '_' + i, { mode: 'no-cors', cache: 'no-store' });
      totalTime += performance.now() - start;
      pings++;
      if (valEl) valEl.innerText = Math.round(totalTime / pings);
    } catch (e) {}
  }
  if (pings > 0) {
    const avg = Math.round(totalTime / pings);
    if (valEl) valEl.innerText = avg;
    acceptanceState.network.autoData.ping = `${avg}ms`;
    if (statEl) statEl.innerText = avg < 50 ? '極佳 (重測)' : '完成 (重測)';
    saveToLocalStorage();
  } else {
    if (statEl) statEl.innerText = '失敗';
    showToast('網絡 Ping 測試失敗（可能處於離線環境）', 'error');
  }
}

export function calcAvoipPoE(recordState = true) {
  const tx = parseInt(document.getElementById('avoip-tx')?.value, 10) || 0;
  const bitrate = parseFloat(document.getElementById('avoip-bitrate')?.value) || 0;
  const dante = parseInt(document.getElementById('avoip-dante')?.value, 10) || 0;
  const totalMbps = tx * bitrate + dante * 6;
  const totalGbps = (totalMbps / 1000).toFixed(2);
  const gbpsEl = document.getElementById('avoip-total-gbps');
  if (gbpsEl) gbpsEl.innerText = `${totalGbps} Gbps`;

  const upBadge = document.getElementById('avoip-uplink-badge');
  if (upBadge) {
    if (totalMbps <= 800) {
      upBadge.innerText = '1G Uplink 可應付';
      upBadge.className = 'px-2.5 py-1 rounded text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30';
    } else if (totalMbps <= 8500) {
      upBadge.innerText = '需 10G SFP+ Trunk';
      upBadge.className = 'px-2.5 py-1 rounded text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30';
    } else {
      upBadge.innerText = '需 25G/40G LAG 主幹';
      upBadge.className = 'px-2.5 py-1 rounded text-[11px] font-bold bg-red-500/20 text-red-300 border border-red-500/30';
    }
  }

  const af = parseInt(document.getElementById('poe-af')?.value, 10) || 0;
  const at = parseInt(document.getElementById('poe-at')?.value, 10) || 0;
  const bt = parseInt(document.getElementById('poe-bt')?.value, 10) || 0;
  const swMax = parseFloat(document.getElementById('poe-switch-max')?.value) || 370;

  const rawWatts = af * 15.4 + at * 30 + bt * 60;
  const safeWatts = rawWatts * 1.2;
  const wattsEl = document.getElementById('poe-total-watts');
  if (wattsEl) {
    wattsEl.innerHTML = `${rawWatts.toFixed(1)}W <span class="text-xs text-slate-400">(緩衝:${Math.round(safeWatts)}W)</span>`;
  }

  const poeBadge = document.getElementById('poe-status-badge');
  if (poeBadge) {
    if (safeWatts <= swMax) {
      poeBadge.innerText = '供電充裕 (Pass)';
      poeBadge.className = 'px-2.5 py-1 rounded text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30';
    } else if (rawWatts <= swMax) {
      poeBadge.innerText = '臨界 (<20%緩衝)';
      poeBadge.className = 'px-2.5 py-1 rounded text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30';
    } else {
      poeBadge.innerText = '超載! 需加 Switch';
      poeBadge.className = 'px-2.5 py-1 rounded text-[11px] font-bold bg-red-500/20 text-red-300 border border-red-500/30';
    }
  }

  if (recordState) {
    acceptanceState.network.autoData.avoip = `${totalGbps}Gbps / PoE:${Math.round(rawWatts)}W`;
    saveToLocalStorage();
  }
}

/**
 * Expand comma-separated IPs and ranges like "192.168.1.10-25, 192.168.1.50:8080"
 */
function expandLanTargets(raw, defaultPort) {
  const tokens = raw
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const targets = [];
  const maxHosts = 64;

  for (const token of tokens) {
    // Range format: a.b.c.start-end or a.b.c.start-end:port
    const rangeMatch = token.match(/^(\d{1,3}\.\d{1,3}\.\d{1,3}\.)(\d{1,3})-(\d{1,3})(?::(\d+))?$/);
    if (rangeMatch) {
      const prefix = rangeMatch[1];
      const start = Math.max(0, Math.min(255, parseInt(rangeMatch[2], 10)));
      const end = Math.max(0, Math.min(255, parseInt(rangeMatch[3], 10)));
      const port = rangeMatch[4] || defaultPort;
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      for (let i = lo; i <= hi && targets.length < maxHosts; i++) {
        targets.push({ host: `${prefix}${i}`, port });
      }
      continue;
    }

    const portMatch = token.match(/^([^:]+):(\d+)$/);
    if (portMatch) {
      targets.push({ host: portMatch[1], port: portMatch[2] });
    } else {
      targets.push({ host: token, port: defaultPort });
    }
    if (targets.length >= maxHosts) break;
  }
  return targets;
}

export async function sweepLanIPs() {
  const raw = document.getElementById('lan-ip-list')?.value || '';
  const defaultPort = document.getElementById('lan-sweep-port')?.value || '80';
  const targets = expandLanTargets(raw, defaultPort);
  const container = document.getElementById('lan-sweep-results');
  if (!container) return;
  container.innerHTML = '';

  if (targets.length === 0) {
    showToast('請輸入目標 IP 或網段（例: 192.168.1.10-20）', 'error');
    return;
  }
  if (targets.length >= 64) {
    showToast('單次掃描上限為 64 個目標，已自動截斷。', 'info');
  }

  targets.forEach(({ host, port }) => {
    const label = port === '80' ? host : `${host}:${port}`;
    const safeLabel = escapeHtml(label);
    const scheme = port === '443' ? 'https' : 'http';
    const url = `${scheme}://${host}:${port}/`;

    const card = document.createElement('div');
    card.className = 'bg-slate-900 p-2.5 rounded-lg border border-slate-800 flex items-center justify-between text-xs font-mono';
    card.innerHTML = `<span class="text-slate-300 truncate">${safeLabel}</span><span class="text-slate-500 text-[10px]">探測中...</span>`;
    container.appendChild(card);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1800);
    const start = performance.now();

    fetch(url, { mode: 'no-cors', cache: 'no-store', signal: controller.signal })
      .then(() => {
        clearTimeout(timeoutId);
        const ms = Math.round(performance.now() - start);
        card.className = 'bg-emerald-950/30 p-2.5 rounded-lg border border-emerald-700/50 flex items-center justify-between text-xs font-mono';
        card.innerHTML = `<span class="text-emerald-300 truncate">${safeLabel}</span><span class="text-emerald-400 font-bold text-[10px]">Alive (${ms}ms)</span>`;
      })
      .catch((err) => {
        clearTimeout(timeoutId);
        const elapsed = performance.now() - start;
        if (err.name !== 'AbortError' && elapsed < 1500) {
          card.className = 'bg-amber-950/30 p-2.5 rounded-lg border border-amber-700/50 flex items-center justify-between text-xs font-mono';
          card.innerHTML = `<span class="text-amber-200 truncate">${safeLabel}</span><span class="text-amber-400 text-[10px]" title="主機有回應但拒絕此 Port 或受瀏覽器 HTTPS 限制">Active/Refused</span>`;
        } else {
          card.className = 'bg-slate-900/50 p-2.5 rounded-lg border border-slate-800/80 flex items-center justify-between text-xs font-mono opacity-60';
          card.innerHTML = `<span class="text-slate-400 truncate">${safeLabel}</span><span class="text-red-400 text-[10px]">Timeout</span>`;
        }
      });
  });
}

export function initNetworkModule() {
  calcAvoipPoE(false);
  if (window.location.protocol === 'https:') {
    document.getElementById('lan-https-warning')?.classList.remove('hidden');
  }
  onAppReset((fromLoad) => {
    if (!fromLoad) {
      const pingEl = document.getElementById('ping-value');
      if (pingEl) pingEl.innerText = '--';
    }
  });
}
