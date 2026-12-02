import { escapeHtml as esc } from '../core/utils.js';
export const btn = (label, act, a = '', b = '', { disabled = false, cls = '', title = '' } = {}) =>
  `<button class="btn ${cls}" data-act="${act}" data-a="${esc(a)}" data-b="${esc(b)}" ${disabled ? 'disabled' : ''} ${title ? `title="${esc(title)}"` : ''}>${label}</button>`;
export const tabs = (ui, list, def) => {
  const cur = ui.panelTab[ui.panel] || def;
  return [`<div class="tabs">${list.map(([id, n]) => `<button class="tab ${cur === id ? 'on' : ''}" data-act="tab" data-a="${id}">${n}</button>`).join('')}</div>`, cur];
};
export const bar = (pct, cls = '') => `<div class="bar ${cls}"><div class="bar-fill" style="width:${Math.max(0, Math.min(100, pct))}%"></div></div>`;
export const row = (k, v) => `<div class="stat-row"><span>${k}</span><b>${v}</b></div>`;
