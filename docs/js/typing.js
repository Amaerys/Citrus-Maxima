// What you are typing is never lost (24/12/2026; the same file in every app of the family).
// 1. A redraw while you type (a sync landed, another window saved, a card changed): the box keeps its words, its cursor and the keyboard.
// 2. A call or the lock screen, and Android closes the app: what stood half typed is there again when you open that sheet or screen, for a
//    day, on this device only. Passwords and PINs are never kept, nor anything inside [data-nodraft].
const BOX = 'textarea, input:not([type]), input[type=text], input[type=search], input[type=number], input[type=url], input[type=tel], input[type=email]';
const box = (e) => (e?.matches?.(BOX) && !e.closest('[data-nodraft]') ? e : null);
const typed = new WeakMap();   // box → what it held before you typed in it
let aim = null, aimAt = 0;       // the box you just pressed
let live = null;               // the box you are in the middle of (typed in, not yet saved, left or sent)
let key = '', kept = null, say = () => {};

// an id can be a new one after every redraw, so it only counts when nothing else tells the boxes apart
const nameOf = (e) => [e.tagName, e.getAttribute('aria-label') || e.name || (e.labels?.[0] || e.closest('label, .field'))?.textContent.trim().slice(0, 40) || e.placeholder || e.id || String(e.className).slice(0, 40)].join('|');
const find = (root, name, i) => [...root.querySelectorAll(BOX)].filter((x) => nameOf(x) === name)[i];
const place = (root, e) => [...root.querySelectorAll(BOX)].filter((x) => nameOf(x) === nameOf(e)).indexOf(e);

/** Call before a redraw of `root`; call the answer after it. */
export function holdTyping(root) {
  const e = document.activeElement; if (!root) return () => {};
  if (aim && aim !== e && Date.now() - aimAt < 900 && root.contains(aim)) {   // you left one box for another, and saving the first one draws the page again
    const name = nameOf(aim), i = place(root, aim); aim = null; return () => setTimeout(() => { const a = document.activeElement, n = find(root, name, i); if (n && (!a || a === document.body)) n.focus({ preventScroll: true }); }, 0);
  }
  if (e !== live || !box(e) || !root.contains(e)) return () => {};
  const name = nameOf(e), i = place(root, e), v = e.value; let a = null, z = null; try { a = e.selectionStart; z = e.selectionEnd; } catch { /* a number box has no cursor to read */ }
  return () => { if (e.isConnected && document.activeElement === e) return; const n = find(root, name, i); if (n) put(n, v, a, z, true, typed.get(e)); };
}
function put(n, v, a, z, focus, first) {
  if (focus) for (let d = n.closest('details:not([open])'); d; d = d.parentElement?.closest('details:not([open])')) d.open = true;   // a redraw may have folded it
  if (focus) n.focus({ preventScroll: true });
  const was = n.value; n.value = ''; n.value = v;   // also puts the cursor of a number box behind the last digit
  try { if (a != null) n.setSelectionRange(a, z ?? a); } catch { /* a number box */ }
  typed.set(n, first ?? was); if (focus) live = n;
  // the browser forgets that a box changed when a script filled it: tell the app when you leave it, as if you had typed it all here
  if (v !== was) { let told = false; n.addEventListener('change', () => (told = true), { once: true }); n.addEventListener('blur', () => { if (!told && n.isConnected && n.value !== was) n.dispatchEvent(new Event('change', { bubbles: true })); }, { once: true }); }
}
const whereOf = (e) => { const s = e.closest('.sheet, .scrim > *, [role=dialog]'); return s ? `s|${s.querySelector('h1, h2, h3')?.textContent.trim().slice(0, 60) || ''}` : `v|${e.closest('[id^=view-]')?.id || document.documentElement.dataset.tab || ''}`; };

/** After a sheet or a screen was drawn: what stood half typed there when the app was closed comes back. */
export function giveBack(root, again = true) {
  if (!kept || !root) return; if (Date.now() - kept.at > 864e5) return drop();
  const any = [...root.querySelectorAll(BOX)][0]; if (!any || whereOf(any) !== kept.where) { if (again) setTimeout(() => root.isConnected && giveBack(root, false), 80); return; }   // some sheets fill themselves a moment later
  let n = 0; for (const f of kept.f) { const e = find(root, f.n, f.i); if (e && e.value !== f.v) { put(e, f.v, null, null, false); e.dispatchEvent(new Event('input', { bubbles: true })); n++; } }
  drop(); if (n) say('What you were typing is back');
}
function drop() { kept = null; try { localStorage.removeItem(key); } catch { /* private */ } }
function keep() {
  const all = [...document.querySelectorAll(BOX)].filter((e) => box(e) && typed.has(e) && e.value.trim() && e.value !== typed.get(e)); if (!all.length) return;
  const where = whereOf(live && all.includes(live) ? live : all.at(-1)), f = all.filter((e) => whereOf(e) === where).map((e) => { const root = e.closest('.sheet, .scrim > *, [role=dialog]') || e.closest('[id^=view-], #app') || document; return { n: nameOf(e), i: place(root, e), v: e.value.slice(0, 20000) }; });
  try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), where, f })); } catch { /* full */ }
}
/** app: the storage name of the app; toast: how it tells you something. */
export function keepTyping(app, toast) {
  key = `${app}.halftyped`; say = toast || say;
  try { kept = JSON.parse(localStorage.getItem(key) || 'null'); if (!kept?.f?.length) drop(); } catch { drop(); }
  addEventListener('input', (e) => { const b = box(e.target); if (!b || !e.isTrusted) return; if (!typed.has(b)) typed.set(b, b.defaultValue); live = b; }, true);
  addEventListener('pointerdown', (e) => { aim = box(e.target); aimAt = Date.now(); }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' || (e.key === 'Enter' && e.target?.tagName !== 'TEXTAREA')) live = null; }, true);
  for (const ev of ['click', 'submit', 'change']) addEventListener(ev, (e) => { if (e.isTrusted && !(e.target === live && (ev === 'click' || document.activeElement === live))) live = null; }, true);   // a change while you are still in the box: you left the app, not the box
  document.addEventListener('visibilitychange', () => { if (document.hidden) return keep(); if (!kept) return drop(); try { localStorage.setItem(key, JSON.stringify(kept)); } catch { /* full */ } });
  addEventListener('pagehide', keep);
}
