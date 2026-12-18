import { refreshIcons } from './icons.js';

let clickCount = 0;
let clickResetTimer = null;

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6
    const now = ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.085);
      // Very gentle (-24 dBFS) so it never startles a connected PA system
      gain.gain.setValueAtTime(0.0001, now + i * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.06, now + i * 0.085 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.085 + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.085);
      osc.stop(now + i * 0.085 + 0.38);
    });
    setTimeout(() => {
      try { ctx.close(); } catch (e) {}
    }, 900);
  } catch (e) {}
}

export function triggerCreditTap() {
  clickCount++;
  if (clickResetTimer) clearTimeout(clickResetTimer);
  clickResetTimer = setTimeout(() => {
    clickCount = 0;
  }, 2500);

  if (clickCount >= 5) {
    clickCount = 0;
    if (clickResetTimer) {
      clearTimeout(clickResetTimer);
      clickResetTimer = null;
    }
    openEasterEggModal();
  }
}

export function openEasterEggModal() {
  const modal = document.getElementById('easter-egg-modal');
  if (!modal) return;
  modal.classList.replace('hidden', 'flex');
  refreshIcons({ root: modal });
  playGentleChime();
}

export function closeEasterEggModal() {
  document.getElementById('easter-egg-modal')?.classList.replace('flex', 'hidden');
}
