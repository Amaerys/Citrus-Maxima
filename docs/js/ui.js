// Shared UI pieces: cards, buttons, sheets (modal, focus kept inside, Esc / Back / pad B close the top one), opening an app.
import { h, toast } from './util.js';
import { deepLink, liveId } from './registry.js';
import { rt } from './sync.js';
import { ico } from './icons.js';
import { giveBack } from './typing.js';

export const card = (attrs, ...kids) => h('section', { class: `card ${attrs?.class || ''}`, ...(attrs || {}), class: `card ${attrs?.class || ''}`.trim() }, ...kids);
export const title = (text, ...right) => h('div', { class: 'card-h' }, h('h2', {}, text), right.length ? h('div', { class: 'card-r' }, ...right) : null);
export const btn = (label, onClick, cls = '') => h('button', { class: `btn ${cls}`.trim(), type: 'button', onClick }, label);
export const chip = (label, cls = '', attrs = {}) => h('span', { class: `chip ${cls}`.trim(), ...attrs }, label);
export function bar(parts, total) {   // [{v, cls}] stacked against total
  return h('span', { class: 'bar', 'aria-hidden': 'true' }, ...parts.map((p) => h('i', { class: p.cls, style: { width: `${total ? Math.min(100, (p.v / total) * 100) : 0}%`, background: p.color || '' } })));
}
/** Open another app on the right screen (?do=…) with from=citrus so it shows "← Citrus". */
export function openApp(app, actionUrl = '') {
  app = liveId(app);
  if (app === 'mind') { document.dispatchEvent(new CustomEvent('citrus:go', { detail: 'mind' })); return; }   // Mind lives inside Citrus
  const u = deepLink(app, actionUrl, rt.statuses[app]);
  if (!u) { toast('That app has no address yet'); return; }
  window.open(u, '_blank', 'noopener');
}
const stack = [];
export function sheet(titleText, body, { onClose } = {}) {
  const prev = document.activeElement;
  const close = () => { wrap.remove(); stack.splice(stack.indexOf(close), 1); onClose?.(); prev?.focus?.(); };
  const box = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': titleText, tabindex: '-1' },
    h('div', { class: 'sheet-h' }, h('h2', {}, titleText), h('button', { class: 'btn ghost icon', type: 'button', 'aria-label': 'Close', onClick: () => close() }, ico('close', 20))), ...[body].flat());
  const wrap = h('div', { class: 'scrim', onClick: (e) => { if (e.target === wrap) close(); } }, box);
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key === 'Tab') { const f = [...box.querySelectorAll('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
  });
  document.body.append(wrap); stack.push(close); giveBack(box);
  requestAnimationFrame(() => (box.querySelector('input,select,textarea') || box).focus({ preventScroll: true }));
  return close;
}
export const closeTopSheet = () => { const c = stack[stack.length - 1]; if (c) { c(); return true; } return false; };
export function field(label, input) { input.id ||= `f${Math.random().toString(36).slice(2, 8)}`; return h('label', { class: 'field', for: input.id }, h('span', {}, label), input); }
export const input = (attrs) => h('input', { class: 'inp', ...attrs });
export function select(options, value, onChange, attrs = {}) {
  return h('select', { class: 'inp', onChange: (e) => onChange(e.target.value), ...attrs }, ...options.map(([v, l]) => h('option', { value: v, selected: String(v) === String(value) ? true : null }, l)));
}
export function seg(options, value, onPick, label = '') {
  return h('div', { class: 'seg', role: 'group', 'aria-label': label }, ...options.map(([v, l]) => h('button', { type: 'button', class: String(v) === String(value) ? 'on' : '', 'aria-pressed': String(String(v) === String(value)), onClick: () => onPick(v) }, l)));
}
