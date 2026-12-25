// turn.js: turning the tablet, or dragging the edge of a split screen, may draw the page again. What was typed stays, and so does
// the card that was in view. The same file in every app that uses it.
const FIELDS = 'main input:not([type=file]):not([type=checkbox]):not([type=radio]), main textarea, main select';
const name = (e) => e.id || [e.tagName, e.type, e.name, e.getAttribute('aria-label'), e.placeholder].join('|');
const list = () => { const n = {}; return [...document.querySelectorAll(FIELDS)].map((e) => { const k = name(e); n[k] = (n[k] || 0) + 1; return [`${k}#${n[k]}`, e]; }); };

/** Draws the page and puts back what stood in its fields. The one you are typing in keeps its cursor through typing.js; this is for the others. */
export function keepTyped(draw) {
  const had = list().map(([k, e]) => [k, e.value]); draw(); const now = new Map(list());
  for (const [k, v] of had) { const e = now.get(k); if (e && e.value !== v) { e.value = v; if (e.value === v) e.dispatchEvent(new Event('input', { bubbles: true })); } }
}

const cards = () => [...document.querySelectorAll('main .card')].filter((c) => c.getClientRects().length), says = (c) => c.textContent.slice(0, 60);
/** steps: the widths at which the page is another one. */
export function onTurn(steps, draw) {
  const step = () => steps.filter((w) => innerWidth >= w).length; let last = step(), w = innerWidth, seen = null, t = 0;
  const look = () => { if (innerWidth !== w) return; const c = scrollY > 160 && cards().find((x) => x.getBoundingClientRect().bottom > 140); seen = c ? { say: says(c), y: c.getBoundingClientRect().top } : null; };
  addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(look, 150); }, { passive: true });
  addEventListener('resize', () => {
    if (innerWidth === w) return; const s = seen; clearTimeout(t); w = innerWidth;
    if (step() !== last) { last = step(); keepTyped(draw); }
    if (!s || document.querySelector('.scrim, .sheet-bg')) return;
    const c = cards().find((x) => says(x) === s.say); if (c) { scrollTo(0, scrollY + c.getBoundingClientRect().top - Math.max(70, Math.min(s.y, innerHeight / 2))); seen = s; }
  });
}
