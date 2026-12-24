// The day dial (concept C, owner's pick): 24 hours round a ring with noon at the top. Your shift is the orange segment (nights in
// indigo), sleep is soft indigo, calendar events blue, plan blocks on an inner ring in their goal's colour (suggestions dashed),
// and the pip sits at the time now. The centre shows the time and what the shift is doing.
import { svg, hm, fmtDur, keyOf } from './util.js';
import { busy, dayOf, isNight, tailEnd, focus, partAt, placeOf } from './shifts.js';

export function dial({ model, date, set, events = [], blocks = [], suggestions = [], now = new Date(), colorOf = () => 'var(--seg3)' }) {
  const C = 110, rOut = 92, w = 14, rIn = rOut - w - 5;
  const ang = (m) => ((m + 720) / 1440) * 2 * Math.PI - Math.PI / 2;
  const pt = (r, m) => [C + r * Math.cos(ang(m)), C + r * Math.sin(ang(m))];
  const arc = (r, a, b, stroke, width = w, extra = {}) => {
    a = Math.max(0, Math.min(1440, a)); b = Math.max(0, Math.min(1440, b)); if (b - a < 2) return null;
    if (b - a >= 1439) return svg('circle', { cx: C, cy: C, r, fill: 'none', stroke, 'stroke-width': width, ...extra });
    const [x1, y1] = pt(r, a), [x2, y2] = pt(r, b);
    return svg('path', { d: `M${x1.toFixed(1)} ${y1.toFixed(1)}A${r} ${r} 0 ${b - a > 720 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`, fill: 'none', stroke, 'stroke-width': width, ...extra });
  };
  const k = keyOf(date), d = dayOf(model, k), parts = [svg('circle', { cx: C, cy: C, r: rOut, fill: 'none', stroke: 'var(--line)', 'stroke-width': w })];
  for (const b of busy(model, k, set)) {
    if (b.kind === 'sleep') parts.push(arc(rOut, b.start, b.end, 'var(--night-soft2)'));
    else if (b.kind === 'shift') { const night = isNight(d) && b.start > 0 || (tailEnd(model, k) && b.start === 0); parts.push(arc(rOut, b.start, b.end, night ? 'var(--night)' : 'var(--seg1)')); }
  }
  for (const e of events) parts.push(arc(rOut, e.start, e.end, 'var(--seg5)', w - 6));
  for (const b of blocks) parts.push(arc(rIn, b.start, b.end, colorOf(b), 6));
  for (const b of suggestions) parts.push(arc(rIn, b.start, b.end, colorOf(b), 6, { 'stroke-dasharray': '3 3', opacity: '.7' }));
  for (let hh = 0; hh < 24; hh += 3) { const [x1, y1] = pt(rOut + w / 2 + 3, hh * 60), [x2, y2] = pt(rOut + w / 2 + (hh % 6 ? 6 : 10), hh * 60); parts.push(svg('line', { x1, y1, x2, y2, stroke: 'var(--dim)', 'stroke-width': 1.5 })); }
  for (const hh of [0, 6, 12, 18]) { const [x, y] = pt(rIn - 16, hh * 60); const t = svg('text', { x, y: y + 3.5, 'text-anchor': 'middle', 'font-size': 9, fill: 'var(--dim)', class: 'dial-h' }); t.textContent = String(hh).padStart(2, '0'); parts.push(t); }
  const isToday = k === keyOf(now), nm = now.getHours() * 60 + now.getMinutes();
  if (isToday) { const [x, y] = pt(rOut, nm), deg = (ang(nm) * 180) / Math.PI; parts.push(svg('ellipse', { cx: x.toFixed(1), cy: y.toFixed(1), rx: 5, ry: 7.5, transform: `rotate(${deg.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})`, class: 'pip-now' })); }
  const f = focus(model, now);
  const line2 = !isToday ? (d.kind === 'work' && d.start != null ? `${placeOf(d)} ${hm(d.start)}–${hm(d.end)}` : d.kind === 'leave' ? 'leave' : 'free')
    : f.when === 'tail' ? `${placeOf(f.day)} until ${hm(f.endsAt)}` : f.when === 'now' || f.when === 'later' ? (() => { const p = partAt(f.day, nm), n = p.overtime ? 'Overtime' : placeOf(f.day); return nm < p.start ? `${n} starts in ${fmtDur(p.start - nm)}` : `${n} · ends in ${fmtDur(p.end - nm)}`; })() : f.when === 'leave' ? (f.day.label || 'leave') : tailEnd(model, k) ? 'after a night' : d.kind === 'work' ? 'shift done' : d.kind === 'unknown' ? '' : 'free day';
  const t1 = svg('text', { x: C, y: C + 3, 'text-anchor': 'middle', 'font-size': 26, 'font-weight': 800, fill: 'var(--text)', class: 'now-t' }); t1.textContent = isToday ? hm(nm) : (placeOf(d) || '—');
  const t2 = svg('text', { x: C, y: C + 21, 'text-anchor': 'middle', 'font-size': 10.5, fill: 'var(--muted)', class: 'dial-sub' }); t2.textContent = line2;
  const label = `Your day as a 24-hour ring: ${line2}${isToday ? `; now ${hm(nm)}` : ''}`;
  return svg('svg', { viewBox: `0 0 ${2 * C} ${2 * C}`, class: 'dial', role: 'img', 'aria-label': label }, ...parts.filter(Boolean), t1, t2);
}
