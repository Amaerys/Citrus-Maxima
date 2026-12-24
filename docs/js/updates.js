// From Sudachi 1.11.3, the same idea in every app.
// A new release takes over quietly: it is fetched and checked in the background (sw.js), and the screen changes to it only when you have
// not touched anything yet, when the app goes to the background, or when you press Refresh. Never while something is open or being typed.
import { toast } from './util.js';

let reg = null, touched = false, going = false, told = false;
const waiting = () => reg?.waiting || null;
/** Is something open that a restart would lose? */
const busy = () => !!document.querySelector('.scrim, .sheet-bg, .search') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
const go = () => { const w = waiting(); if (w) { going = true; w.postMessage('go'); } };
function ready() {
  if (!waiting() || !navigator.serviceWorker.controller) return;   // the very first install takes over by itself
  if (!touched && !busy()) return go();
  if (!told) { told = true; toast('A new version of Citrus is ready', '', { label: 'Refresh', run: go }); }
}
for (const ev of ['pointerdown', 'keydown']) globalThis.addEventListener?.(ev, () => { touched = true; }, { once: true, capture: true, passive: true });
/** opened: a link or a shared text opened the app, so nothing restarts by itself. */
export async function startUpdates({ opened = false } = {}) {
  if (opened) touched = true;
  const sw = navigator.serviceWorker; if (!sw?.addEventListener) return; const had = !!sw.controller; let last = Date.now();
  // the new release may also be let in by the page that was just left (it says so while it goes away): then this one is the old one, and follows
  sw.addEventListener('controllerchange', () => { if (!had) return; if (going || (!touched && !busy())) return location.reload(); told = true; toast('A new version of Citrus is ready', '', { label: 'Refresh', run: () => location.reload() }); });
  try { reg = await sw.register('sw.js'); } catch { return; } if (!reg) return;
  reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') ready(); }); }); ready();
  reg.update().catch(() => {});   // ask at every start: a browser puts its own look off for minutes when the app is opened often
  document.addEventListener('visibilitychange', () => {
    // also fires on the way to another page, which would lose its files half way: only go when the app is still in the background a moment later
    if (document.visibilityState === 'hidden') { setTimeout(() => { if (document.visibilityState === 'hidden' && waiting() && !busy()) go(); }, 1200); return; }
    if (Date.now() - last > 1800000) { last = Date.now(); reg.update().catch(() => {}); }   // left open for hours: look again
  });
}
/** Settings › Check for a new version. → 'new' | 'same' | 'offline' */
export async function checkNow() { if (!reg) return 'offline'; try { await reg.update(); } catch { return 'offline'; } return reg.installing || reg.waiting ? 'new' : 'same'; }
