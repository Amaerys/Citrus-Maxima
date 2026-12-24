// Small shared helpers: DOM builder, dates, numbers. Pure except h().
export const pad2 = (n) => String(n).padStart(2, '0');
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function keyOf(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
export function fromKey(k) { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d); }
export function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
export function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
export const isKey = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);
/** "HH:MM" → minutes after midnight (24:00 allowed), else null. */
export function toMin(s) { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim()); if (!m) return null; const v = +m[1] * 60 + +m[2]; return v >= 0 && v <= 1440 && +m[2] < 60 ? v : null; }
export function hm(min) { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`; }
export function minsOf(d) { return d.getHours() * 60 + d.getMinutes(); }
export function dmy(k) { return isKey(k) ? `${k.slice(8)}/${k.slice(5, 7)}/${k.slice(0, 4)}` : ''; }
export function dm(k) { return isKey(k) ? `${k.slice(8)}/${k.slice(5, 7)}` : ''; }
export function fmtDur(min) { min = Math.max(0, Math.round(min)); const h = Math.floor(min / 60), m = min % 60; return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`; }
export function daysBetween(a, b) { return Math.round((startOfDay(b) - startOfDay(a)) / 864e5); }
export function relDay(k, now = new Date()) { const n = daysBetween(now, fromKey(k)); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 1 && n < 7 ? DAY_NAMES[fromKey(k).getDay()] : dm(k); }
export function ago(ms) { const min = Math.round(ms / 60000); return min < 2 ? 'just now' : min < 60 ? `${min} min ago` : min < 1440 ? `${Math.round(min / 60)} h ago` : `${Math.round(min / 1440)} d ago`; }
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const str = (v, n = 200) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, n) : '');
export const num = (v) => (v === null || v === '' || v === undefined ? null : Number.isFinite(+v) ? +v : null);
/** Only http(s) links ever become clickable. */
export function safeUrl(u) { try { const x = new URL(String(u || ''), location.href); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } }

/** h('div', {class, onClick, style:{}, dataset:{}}, ...kids) — null/false/undefined kids are skipped, never printed. */
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) { if (x == null) continue; if (p.startsWith('--')) el.style.setProperty(p, String(x)); else el.style[p] = x; }   // el.style['--c'] = … does nothing: colours given that way never arrived before 3.9
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;   // only ever used with our own static SVG strings
    else if (k === 'value' && tag === 'textarea') el.value = v;   // an attribute does not fill a text box
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false && c !== true) el.append(c instanceof Node ? c : String(c));
  return el;
}
const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null && v !== false) el.setAttribute(k, v);
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
let toastTimer = 0;
/** A short message; with `action` ({ label, run }) it stays longer and carries one button, e.g. Undo. */
export function toast(msg, kind = '', action = null) {
  let t = document.getElementById('toast');
  if (!t) { t = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(t); }
  t.replaceChildren(h('span', {}, msg), ...(action ? [h('button', { type: 'button', class: 'toast-act', onClick: () => { t.className = ''; action.run(); } }, action.label)] : [])); t.className = `show ${kind}`;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; }, action ? 9000 : 3200);
}
