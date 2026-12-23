// Your year on one page (3.4): shifts, German, workouts, meals, people and journal pages, month by month. Every number comes from what
// your apps already share: each lists its own counts for this year and last in status.json › extra.months { 'YYYY-MM': {…} }, and
// Citrus counts its own journal. An app that shares nothing yet leaves its column empty. Pure.
import { MONTHS, pad2, keyOf, isKey } from './util.js';

const n = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0);
/** id, heading, the app whose colour and link it carries, how a number is written. */
export const COLS = [
  { id: 'shifts', label: 'Shifts', app: 'mandarin' }, { id: 'german', label: 'German', app: 'yuzu', minutes: true }, { id: 'workouts', label: 'Gym', app: 'orange' },
  { id: 'meals', label: 'Meals', app: 'zest' }, { id: 'people', label: 'People', app: 'clementine' }, { id: 'pages', label: 'Journal', app: 'mind' },
];
const months = (st) => (st?.extra?.months && typeof st.extra.months === 'object' && !Array.isArray(st.extra.months) ? st.extra.months : {});
/** Minutes in the daily log for one month (Yuzu's minutes from before it shared its months). */
const logged = (log, series, ym) => Math.round(Object.entries(log?.[series] || {}).reduce((t, [d, c]) => t + (d.startsWith(ym) ? n(c?.v) : 0), 0));
const NAMES = MONTHS.map((m) => m.toLowerCase());
/** Milestones and deadlines of your aims that name a month: "German B1 · June 2027", or an aim's own deadline. → [{ ym, title, done }] */
export function marks(aims) {
  const out = [];
  for (const a of aims || []) {
    if (a?.status === 'done') continue;
    for (const m of a?.milestones || []) { const x = /^(.*?)[\s·,–-]*\b([A-Za-z]+)\s+(20\d\d)\s*$/.exec(String(m?.title || '')), i = x ? NAMES.indexOf(x[2].toLowerCase()) : -1; if (i >= 0 && x[1].trim()) out.push({ ym: `${x[3]}-${pad2(i + 1)}`, title: x[1].trim(), done: !!m.done }); }
    if (isKey(a?.deadline)) out.push({ ym: a.deadline.slice(0, 7), title: a.title, done: false });
  }
  return out;
}
/** → { year, rows: [12 × { ym, name, state: past|now|ahead, v: {col: number}, more: {…}, marks, dates }], totals, max, any } */
export function build({ year, statuses = {}, metricLog = {}, journal = [], aims = [], now = new Date() }) {
  const here = keyOf(now).slice(0, 7), m = Object.fromEntries(['mandarin', 'yuzu', 'orange', 'zest', 'clementine', 'sudachi'].map((a) => [a, months(statuses[a])])), all = marks(aims);
  const dates = Object.values(statuses).flatMap((st) => (st?.dates || []).map((d) => ({ date: d.date, title: d.title })));
  const pages = {}, mood = {}; for (const e of journal) { if (!isKey(e?.date)) continue; const k = e.date.slice(0, 7); (pages[k] ||= new Set()).add(e.date); if (n(e.mood)) (mood[k] ||= []).push(+e.mood); }
  const rows = MONTHS.map((name, i) => {
    const ym = `${year}-${pad2(i + 1)}`, o = m.mandarin[ym] || {}, z = m.zest[ym] || {}, p = m.clementine[ym] || {}, g = m.orange[ym] || {}, l = m.sudachi[ym] || {};
    const cards = Math.max(n(m.yuzu[ym]?.minutes), logged(metricLog, 'yuzu:minutes', ym)), media = Math.max(n(l.german), logged(metricLog, 'sudachi:german-minutes', ym)), md = mood[ym] || [];
    return { ym, name, state: ym < here ? 'past' : ym === here ? 'now' : 'ahead', marks: all.filter((x) => x.ym === ym), dates: dates.filter((d) => d.date?.startsWith(ym)).sort((a, b) => a.date.localeCompare(b.date)),
      v: { shifts: n(o.shifts), german: cards + media, workouts: n(g.workouts), meals: n(z.meals), people: n(p.people), pages: pages[ym]?.size || 0 },
      more: { hours: n(o.hours), nights: n(o.nights), overtime: n(o.overtime), cards, media, gymMinutes: n(g.minutes), out: n(z.out), outings: n(p.outings), calls: n(p.calls), finished: n(l.finished), mood: md.length ? md.reduce((a, b) => a + b, 0) / md.length : 0 } };
  });
  const totals = {}, max = {}; for (const c of COLS) { totals[c.id] = rows.reduce((t, r) => t + r.v[c.id], 0); max[c.id] = Math.max(1, ...rows.map((r) => r.v[c.id])); }
  return { year, rows, totals, max, any: Object.values(totals).some(Boolean) };
}
/** 380 minutes → "6h"; under an hour → "25m". */
export const short = (col, v) => (!v ? '' : col.minutes ? (v < 60 ? `${Math.round(v)}m` : `${Math.round(v / 60)}h`) : v > 999 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v)));
const dur = (min) => { const h = Math.floor(min / 60), r = Math.round(min % 60); return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${r} min`; }, one = (k, w, ws = `${w}s`) => `${k} ${k === 1 ? w : ws}`;
/** One month in plain lines, only what happened: [{ app, text }]. */
export function lines(r) {
  const { v, more: x } = r, out = [];
  if (v.shifts) out.push({ app: 'mandarin', text: `${one(v.shifts, 'shift')}${x.hours ? `, ${Math.round(x.hours)} hours` : ''}${x.nights ? `, ${one(x.nights, 'night')}` : ''}${x.overtime ? `, ${one(x.overtime, 'overtime day')}` : ''}` });
  if (v.german) out.push({ app: 'yuzu', text: `${dur(v.german)} of German${x.media && x.cards ? `: ${dur(x.cards)} of cards, ${dur(x.media)} of films, shows or books` : x.media ? ' from films, shows or books' : ''}` });
  if (v.workouts) out.push({ app: 'orange', text: `${one(v.workouts, 'workout')}${x.gymMinutes ? `, ${dur(x.gymMinutes)}` : ''}` });
  if (v.meals) out.push({ app: 'zest', text: `${one(v.meals, 'meal')} logged${x.out ? `, ${x.out} eaten out` : ''}` });
  if (v.people || x.outings || x.calls) out.push({ app: 'clementine', text: [x.outings ? one(x.outings, 'outing') : '', x.calls ? one(x.calls, 'call or message', 'calls or messages') : '', v.people ? `with ${one(v.people, 'person', 'people')}` : ''].filter(Boolean).join(', ') });
  if (x.finished) out.push({ app: 'sudachi', text: `${one(x.finished, 'title')} finished` });
  if (v.pages) out.push({ app: 'mind', text: `${one(v.pages, 'day')} in your journal${x.mood ? `, mood ${x.mood.toFixed(1)} of 5` : ''}` });
  return out;
}
