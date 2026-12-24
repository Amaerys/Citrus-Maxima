// Money and dates (3.7): one list of what is coming and what this month cost, from what your apps already share and what you typed in the box.
// Nothing is guessed: an app that shares no amount adds none. Pure.
import { keyOf, addDays, isKey } from './util.js';
import { upcoming } from './dates.js';
import { weekStart } from './planner.js';

const n = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0);
/** Dates and bills ahead: [{ date, title, app, url?, sar?, id? }], soonest first. A bill the app also lists as a date appears once. */
export function ahead(statuses, typed = [], now = new Date(), days = 400) {
  const from = keyOf(now), to = keyOf(addDays(now, days)), out = [], seen = new Map();
  const bills = (Array.isArray(statuses?.calamansi?.extra?.bills) ? statuses.calamansi.extra.bills : []).filter((b) => b && b.title && isKey(b.due));
  for (const d of upcoming(statuses, now, days)) { const x = { date: d.date, title: d.title, app: d.app, url: d.url }; seen.set(`${d.date}|${d.app}`, [...(seen.get(`${d.date}|${d.app}`) || []), x]); out.push(x); }
  for (const b of bills) { const same = (seen.get(`${b.due}|calamansi`) || []).find((x) => x.title.toLowerCase().includes(String(b.title).toLowerCase())); if (same) same.sar = n(b.amount); else if (b.due >= from && b.due <= to) out.push({ date: b.due, title: String(b.title).slice(0, 80), app: 'calamansi', sar: n(b.amount) }); }
  for (const t of typed) if (t.kind !== 'spent' && isKey(t.date) && t.date >= from && t.date <= to) out.push({ date: t.date, title: t.title, app: 'citrus', sar: n(t.sar), id: t.id });
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}
/** This month by where it went: [{ app, label, sar, when }]. Zest only knows its week, and the line says so. */
export function spent(statuses, typed = [], now = new Date()) {
  const ym = keyOf(now).slice(0, 7), out = [], st = (id) => { const s = statuses?.[id], on = String(s?.updatedAt || ''); return on.slice(0, 7) === ym ? s : null; }, metric = (id, key) => n(st(id)?.metrics?.find((m) => m.key === key)?.value);
  const car = n(st('autolime')?.extra?.money?.month) || metric('autolime', 'sar-month'); if (car) out.push({ app: 'autolime', label: 'The car', sar: car, when: 'this month' });
  const wk = keyOf(weekStart(now)), z = Date.parse(statuses?.zest?.updatedAt || ''), thisWeek = Number.isFinite(z) && keyOf(new Date(z)) >= wk;   // Zest's week, only while it is this one
  const food = !thisWeek ? 0 : n(st('zest')?.extra?.spend?.week) || metric('zest', 'spend-week'); if (food) out.push({ app: 'zest', label: 'Food', sar: food, when: 'this week' });
  const mine = typed.filter((t) => t.kind === 'spent' && String(t.date).startsWith(ym) && n(t.sar)), sum = mine.reduce((a, t) => a + n(t.sar), 0); if (sum) out.push({ app: 'citrus', label: 'Typed here', sar: sum, when: 'this month', items: mine.sort((a, b) => b.date.localeCompare(a.date)) });
  return out;
}
export const sar = (v) => `${Math.round(v).toLocaleString('en')} SAR`;
