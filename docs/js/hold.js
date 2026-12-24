// Holds, right clicks and swipes, the same everywhere (2.23).
//   · onHold: press and hold (finger, pen or mouse) or right click. A slide or a scroll cancels it, the tap that ends a hold is
//     swallowed, and the browser's own menu and text selection stay away. An iPhone sends no "contextmenu" for a finger and
//     cannot vibrate, so the hold is timed from the touch itself and needs neither.
//   · onSwipe: a quick sideways flick with a finger. It never starts at the screen's edge (the phone's own Back gesture lives
//     there) and never inside something that scrolls sideways itself (the roster grid, a wide table).
// Everything a hold opens must also be reachable by an ordinary press: a hold is the short way, never the only way.

/** The finger that held is still down when the menu opens. Some phones send a tap when it lifts, and that tap would press whatever stands
 *  under it in the menu: swallow it, unless a new press started first. */
export function eatLift() {
  const off = () => { document.removeEventListener('click', eat, true); document.removeEventListener('pointerdown', off, true); }, eat = (e) => { off(); if (e.detail) { e.preventDefault(); e.stopImmediatePropagation(); } };
  document.addEventListener('click', eat, true); document.addEventListener('pointerdown', off, true);
}
/** Press and hold, or right click. `run(event)` gets the event that fired it. `skip(target)` true: that part keeps its own hold (2.34). */
export function onHold(el, run, ms = 450, skip = null) {
  let t = 0, x = 0, y = 0, held = false, at = 0; const stop = () => { clearTimeout(t); t = 0; el.classList.remove('holding'); };
  const fire = (e) => { stop(); held = true; at = Date.now(); try { navigator.vibrate?.(12); } catch {} run(e); };
  el.classList.add('can-hold');
  el.addEventListener('pointerdown', (e) => { if (e.button || skip?.(e.target)) return; held = false; x = e.clientX; y = e.clientY; el.classList.add('holding'); clearTimeout(t); t = setTimeout(() => { fire(e); eatLift(); }, ms); });
  el.addEventListener('pointermove', (e) => { if (t && Math.hypot(e.clientX - x, e.clientY - y) > 9) stop(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, stop);
  // a right click opens it at once; an Android long press also sends "contextmenu", after the timer has already fired
  el.addEventListener('contextmenu', (e) => { if (skip?.(e.target)) return; e.preventDefault(); if (Date.now() - at < 800) return; if (t) stop(); fire(e); held = false; });
  el.addEventListener('click', (e) => { if (held) { held = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  // the keyboard's own way to the same menu: the Menu key, or Shift+F10
  el.addEventListener('keydown', (e) => { if (skip?.(e.target)) return; if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); run(e); } });
}

const scrollsSideways = (n, stopAt) => { for (; n && n !== stopAt.parentElement; n = n.parentElement) { if (!(n instanceof Element)) continue; if (n.scrollWidth > n.clientWidth + 6) { const o = getComputedStyle(n).overflowX; if (o === 'auto' || o === 'scroll') return true; } } return false; };
/** A sideways flick with a finger: `left()` for a swipe towards the left (the next one), `right()` for the previous one. */
export function onSwipe(el, { left, right }) {
  let s = null; el.classList.add('can-swipe');
  el.addEventListener('touchstart', (e) => {
    s = null; if (e.touches.length !== 1) return; const t = e.touches[0], w = window.innerWidth;
    if (t.clientX < 28 || t.clientX > w - 28) return;   // the phone's Back and Forward gestures start at the edge
    if (e.target.closest?.('input, textarea, select, [contenteditable], .no-swipe') || scrollsSideways(e.target, el)) return;
    s = { x: t.clientX, y: t.clientY, at: Date.now() };
  }, { passive: true });
  el.addEventListener('touchmove', (e) => { if (s && e.touches.length !== 1) s = null; }, { passive: true });
  el.addEventListener('touchcancel', () => { s = null; }, { passive: true });
  el.addEventListener('touchend', (e) => {
    if (!s) return; const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y, ms = Date.now() - s.at; s = null;
    if (ms > 700 || Math.abs(dx) < 64 || Math.abs(dx) < 2.2 * Math.abs(dy)) return;
    if (dx < 0) left?.(); else right?.();
  }, { passive: true });
}
