// The small "?" that keeps a screen short (from Opus): the words that explain wait behind a round button. A press opens and closes it, a
// mouse can also rest on it, a keyboard focuses it, a screen reader hears the words. Deadlines, warnings and errors never go in here.
import { h, svg } from './util.js';
let open = null, seq = 0;
const canHover = () => { try { return matchMedia('(hover: hover) and (pointer: fine)').matches; } catch { return false; } };
export function closeHints() { if (!open) return; const o = open; open = null; clearTimeout(o.timer); o.pop.remove(); o.btn.setAttribute('aria-expanded', 'false'); }
function place(btn, pop) {
  const r = btn.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = innerHeight, gap = 8, w = Math.min(340, vw - 24);
  pop.style.width = `${w}px`; const below = vh - r.bottom - gap - 12, above = r.top - gap - 12, up = pop.offsetHeight > below && above > below;
  pop.style.maxHeight = `${Math.max(120, Math.min(up ? above : below, vh * 0.7))}px`;
  pop.style.left = `${Math.max(12, Math.min(vw - w - 12, r.left + r.width / 2 - w / 2))}px`; pop.style.top = `${up ? Math.max(12, r.top - gap - pop.offsetHeight) : r.bottom + gap}px`;
}
function show(btn, label, body, pinned) {
  if (open?.btn === btn) { if (pinned) open.pinned = true; return; }
  closeHints(); const kids = typeof body === 'function' ? body() : body;
  const pop = h('div', { class: 'hint-pop', id: btn.getAttribute('aria-controls'), role: 'note', 'aria-live': 'polite', 'aria-label': label }, ...[kids].flat(Infinity).filter(Boolean).map((k) => (typeof k === 'string' ? h('p', {}, k) : k)));
  (btn.closest('.sheet-bg, .scrim') || document.body).append(pop); btn.setAttribute('aria-expanded', 'true'); open = { btn, pop, pinned, timer: 0 }; place(btn, pop);
  pop.addEventListener('click', (e) => e.stopPropagation()); pop.addEventListener('mouseenter', () => clearTimeout(open?.timer)); pop.addEventListener('mouseleave', () => leave(btn));
}
function leave(btn) { if (open?.btn !== btn || open.pinned) return; clearTimeout(open.timer); open.timer = setTimeout(() => { if (open?.btn === btn && !open.pinned) closeHints(); }, 220); }
/** A "?" button. label names what it explains; body: a string, a node, a list of them, or a function that makes them. */
export function hint(label, body) {
  const btn = h('button', { type: 'button', class: 'hint', 'aria-label': label, 'aria-expanded': 'false', 'aria-controls': `hint-${++seq}` }, svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'aria-hidden': 'true' }, svg('path', { d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.5-1.2 1-1.2 1.8M12 17h.01' })));
  let touch = false; btn.addEventListener('pointerdown', (e) => { touch = e.pointerType !== 'mouse'; });
  btn.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); if (open?.btn === btn && open.pinned) closeHints(); else show(btn, label, body, true); });
  btn.addEventListener('mouseenter', () => { if (canHover()) show(btn, label, body, false); }); btn.addEventListener('mouseleave', () => leave(btn));
  btn.addEventListener('focus', () => { let kb = false; try { kb = btn.matches(':focus-visible'); } catch { /* old browser */ } if (kb && !touch) show(btn, label, body, false); });
  btn.addEventListener('blur', () => { if (open?.btn === btn && !open.pinned) closeHints(); });
  return btn;
}
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (e) => { if (open && !open.pop.contains(e.target) && !open.btn.contains(e.target)) closeHints(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { const b = open.btn; closeHints(); e.stopPropagation(); e.preventDefault(); try { b.focus({ preventScroll: true }); } catch { /* gone */ } } }, true);
  document.addEventListener('scroll', (e) => { if (open && !(e.target instanceof Node && open.pop.contains(e.target))) closeHints(); }, true);
  addEventListener('resize', closeHints);
}
