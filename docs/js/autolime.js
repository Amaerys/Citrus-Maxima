// Autolime (the car) is live from 25/11/2026: service, papers, fuel and road trips. Citrus shows what it publishes in its status.json
// extra { car, plan, trip, papers } — never the plate, VIN or policy number (Autolime leaves them out). Pure, no DOM.
import { keyOf, fromKey, addDays } from './util.js';
export const SITE = 'https://autolime-car.github.io/Autolime/';
export const live = (s) => !!(s?.apps?.autolime);
const ex = (s) => { const x = s?.apps?.autolime?.extra; return x && typeof x === 'object' ? x : {}; };
const str = (v, n = 60) => (typeof v === 'string' ? v.slice(0, n) : '');
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const date = (v) => (typeof v === 'string' && DATE.test(v) ? v : '');
const num = (v) => (Number.isFinite(+v) ? +v : null);
export function car(s) { const c = ex(s).car; if (!c || typeof c !== 'object' || !c.name) return null; return { name: str(c.name, 40), odo: Math.max(0, Math.round(num(c.odo) || 0)), guessed: !!c.guessed, health: num(c.health) == null ? null : Math.max(0, Math.min(100, Math.round(+c.health))), kmPerDay: Math.max(0, Math.round(num(c.kmPerDay) || 0)) }; }
/** The planned service day: { date, items[] } or null. */
export function service(s) { const p = ex(s).plan; if (!p || !date(p.date)) return null; return { date: p.date, items: (Array.isArray(p.items) ? p.items : []).slice(0, 12).map(i => str(i, 40)).filter(Boolean) }; }
/** The road trip being planned or under way: { name, date, end, km } or null. */
export function trip(s) { const t = ex(s).trip; if (!t || !date(t.date)) return null; const end = date(t.end) && t.end >= t.date ? t.end : t.date; return { name: str(t.name, 60) || 'Road trip', date: t.date, end, km: Math.max(0, Math.round(num(t.km) || 0)) }; }
const PAPER = { fahas: 'Fahas', insurance: 'Insurance', istimara: 'Istimara', licence: 'Licence' };
/** Papers with days left, soonest first. days is worked out again from the date, so an old status never shows a stale count. */
export function papers(s, now = new Date()) {
  const t = Date.parse(keyOf(now) + 'T12:00');
  return (Array.isArray(ex(s).papers) ? ex(s).papers : []).slice(0, 8).filter(p => p && date(p.date))
    .map(p => ({ kind: str(p.kind, 20), label: PAPER[p.kind] || str(p.kind, 20).replace(/^./, c => c.toUpperCase()), date: p.date, days: Math.round((Date.parse(p.date + 'T12:00') - t) / 864e5) }))
    .sort((a, b) => a.days - b.days);
}
/** What a given day holds for the car: a service day and/or a trip day ("day 2 of 7"). Used by Plan and Today. */
export function dayNotes(s, k) {
  const out = [], sv = service(s), tr = trip(s);
  if (sv && sv.date === k) out.push({ kind: 'service', text: `Car service day${sv.items.length ? `: ${sv.items.slice(0, 4).join(', ')}${sv.items.length > 4 ? ` +${sv.items.length - 4}` : ''}` : ''}` });
  if (tr && k >= tr.date && k <= tr.end) { const n = Math.round((fromKey(k) - fromKey(tr.date)) / 864e5) + 1, all = Math.round((fromKey(tr.end) - fromKey(tr.date)) / 864e5) + 1; out.push({ kind: 'trip', text: all > 1 ? `${tr.name}: day ${n} of ${all}` : tr.name }); }
  return out;
}
/** Lines for Today (soonest first): a service day today or tomorrow, a trip within 3 days, a paper due within 14 days or expired. */
export function todayLines(s, now = new Date()) {
  const k = keyOf(now), k1 = keyOf(addDays(now, 1)), out = [], sv = service(s), tr = trip(s);
  if (sv && (sv.date === k || sv.date === k1)) out.push(`Service ${sv.date === k ? 'today' : 'tomorrow'}${sv.items.length ? `: ${sv.items.slice(0, 3).join(', ')}` : ''}`);
  if (tr) { if (k >= tr.date && k <= tr.end) out.push(dayNotes(s, k).find(n => n.kind === 'trip').text); else { const d = Math.round((fromKey(tr.date) - fromKey(k)) / 864e5); if (d > 0 && d <= 3) out.push(`${tr.name} in ${d} day${d === 1 ? '' : 's'}`); } }
  for (const p of papers(s, now)) if (p.days <= 14) out.push(p.days < 0 ? `${p.label} expired ${-p.days} d ago` : p.days === 0 ? `${p.label} expires today` : `${p.label} in ${p.days} d`);
  return out.slice(0, 3);
}
