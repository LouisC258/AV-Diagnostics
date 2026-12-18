import { ICONS } from './icons-data.js';

/**
 * Replace <i data-lucide="icon-name" class="..."> placeholders with inline SVGs.
 * Zero CDN dependency — works 100% offline.
 */
export function refreshIcons(opts = {}) {
  const root = opts.root || document;
  const nodes = root.querySelectorAll('i[data-lucide]');
  nodes.forEach((el) => {
    const name = el.getAttribute('data-lucide');
    const svgRaw = ICONS[name];
    if (!svgRaw) return;
    const tpl = document.createElement('template');
    tpl.innerHTML = svgRaw.trim();
    const svg = tpl.content.firstElementChild;
    if (!svg) return;
    // Preserve classes and non-lucide attributes
    const cls = el.getAttribute('class');
    if (cls) svg.setAttribute('class', cls);
    else svg.setAttribute('class', 'w-4 h-4');
    svg.setAttribute('aria-hidden', 'true');
    if (el.getAttribute('style')) svg.setAttribute('style', el.getAttribute('style'));
    el.replaceWith(svg);
  });
}
