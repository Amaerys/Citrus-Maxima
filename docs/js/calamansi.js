// Calamansi (Home, Kitchen & daily life) is live: it owns chores, recipes, meals, the fridge, shopping, bills and the car.
// Citrus shows what it publishes in hub/calamansi/status.json (raw, incl. extra) and stops writing chores. Pure, no DOM.
import { keyOf } from './util.js';
/** Day-bound parts of a status (today's free friends, today's meals, journaled today, today's pick) only count on the day it was written. */
const fresh = (raw, now = new Date()) => !raw?.today?.date || raw.today.date === keyOf(now);
export const SITE = 'https://calamansi-food.github.io/Calamansi/';
export const live = (s) => !!(s?.apps?.calamansi);
const ex = (s) => { const x = s?.apps?.calamansi?.extra; return x && typeof x === 'object' ? x : {}; };
// The kitchen moved to Zest (25/11/2026): meals, shopping and the fridge come from Zest once it reports, else from Calamansi (its copy until then)
export const ZEST_SITE = 'https://zest-food.github.io/Zest/';
export const kitchenApp = (s) => (s?.apps?.zest ? 'zest' : 'calamansi');
const kx = (s) => { const x = s?.apps?.[kitchenApp(s)]?.extra; return x && typeof x === 'object' ? x : {}; };
/** Home is live when any of its apps reports: Calamansi (chores, bills), Zest (food) or Autolime (the car). */
export const homeLive = (s) => !!(s?.apps?.calamansi || s?.apps?.zest || s?.apps?.autolime);
const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
const str = (v, n = 80) => (typeof v === 'string' ? v.slice(0, n) : '');
export const chores = (s) => arr(ex(s).chores, 6).filter(c => c && c.title).map(c => ({ title: str(c.title, 60), icon: str(c.icon, 4), late: +c.late || 0, status: str(c.status, 60) }));
const meal = (m) => ({ label: str(m.label, 30), title: str(m.title, 60), icon: str(m.icon, 4), done: !!m.done, packed: !!m.packed });
export const meals = (s) => { const m = fresh(s?.apps?.[kitchenApp(s)]) ? kx(s).meals || {} : {}; return { today: arr(m.today, 6).filter(x => x && x.title).map(meal), tomorrow: arr(m.tomorrow, 6).filter(x => x && x.title).map(meal), batch: m.batch && m.batch.title ? { date: str(m.batch.date, 10), title: str(m.batch.title, 60), portions: +m.batch.portions || 0 } : null }; };
export const shopping = (s) => { const x = kx(s).shopping || {}; return { open: +x.open || 0, items: arr(x.items, 8).map(i => str(i, 40)).filter(Boolean) }; };
export const fridge = (s) => arr(kx(s).fridge, 5).filter(f => f && f.name).map(f => ({ name: str(f.name, 40), days: Number.isFinite(+f.days) ? +f.days : null }));
/** Today's protein and fibre against Zest's targets (null without Zest or on a stale status). */
export const nutrition = (s) => { if (!s?.apps?.zest || !fresh(s.apps.zest)) return null; const t = kx(s).nutrition?.today; if (!t || typeof t !== 'object') return null; const n = (v) => (Number.isFinite(+v) ? Math.max(0, Math.round(+v)) : 0), g = t.goal || {}; return { protein: n(t.protein), fibre: n(t.fibre), kcal: n(t.kcal), goal: { protein: n(g.protein), fibre: n(g.fibre), kcal: n(g.kcal) } }; };
export const bills = (s) => arr(ex(s).bills, 5).filter(b => b && b.title).map(b => ({ title: str(b.title, 60), due: str(b.due, 10), amount: +b.amount || 0 }));
/** "Due at home: Laundry, Room cleaning" for the morning briefing (overdue or due today only). */
export function todayLine(s) {
  const due = chores(s).filter(c => c.late > 0 || /due (now|today)|overdue/.test(c.status)).map(c => c.title);
  return due.length ? `Due at home: ${due.slice(0, 3).join(', ')}` : '';
}
