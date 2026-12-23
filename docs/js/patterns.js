// Patterns (3.7): what tends to go together, only from days that both have a number, only with enough of them, always with the number of days.
// Nothing about health, no causes: two groups of days and their averages. Pure.
import { keyOf, addDays, fromKey } from './util.js';
import { dayOf, kindOf } from './shifts.js';

export const ENOUGH = 5;
const avg = (l) => l.reduce((a, b) => a + b, 0) / l.length, sd = (l) => { const m = avg(l); return Math.sqrt(avg(l.map((x) => (x - m) ** 2))); };
/** The day's mood 1–5: how you rated the day, else the average of that day's pages. */
export function moods(dayLog = {}, entries = [], field = 'mood') {
  const out = {}, by = {}; for (const e of entries) if (+e?.[field] > 0 && e.date) (by[e.date] ||= []).push(+e[field]);
  for (const [d, l] of Object.entries(by)) out[d] = avg(l); if (field === 'mood') for (const [d, r] of Object.entries(dayLog)) if (+r?.score > 0) out[d] = +r.score; return out;
}
/** Yes-or-no facts about a day, in words that fit "on …". */
export function facts({ model, met = new Set(), german = {} }) {
  const work = (k, i = 0) => dayOf(model, keyOf(addDays(fromKey(k), i))).kind === 'work', known = (k) => dayOf(model, k).kind !== 'unknown', mid = (() => { const l = Object.values(german).filter((v) => v > 0).sort((a, b) => a - b); return l.length >= ENOUGH * 2 ? l[Math.floor(l.length / 2)] : 0; })();
  return [
    { id: 'off', yes: 'days off', no: 'working days', of: (k) => (known(k) ? !work(k) : null) },
    { id: 'after-night', yes: 'days after a night', no: 'other days', of: (k) => (known(k) ? kindOf(model, k) === 'postnight' : null) },
    { id: 'overtime', yes: 'overtime days', no: 'usual shifts', of: (k) => (work(k) ? !!dayOf(model, k).overtime : null) },
    { id: 'third', yes: 'the third shift in a row and later', no: 'the first two', of: (k) => (work(k) ? work(k, -1) && work(k, -2) : null) },
    { id: 'people', yes: 'days you met somebody', no: 'days you did not', of: (k) => (met.size >= ENOUGH ? met.has(k) : null) },
    { id: 'german', yes: `days with ${Math.round(mid)} minutes of German or more`, no: 'days with less', of: (k) => (mid ? (german[k] || 0) >= mid : null) },
  ];
}
/** values: { mood: {date: n}, energy: {…}, german: {…} } → [{ what, hi, lo, id }], the clearest first. */
export function find(values, list, now = new Date(), span = 120) {
  const from = keyOf(addDays(now, -span)), out = [];
  for (const [what, map] of Object.entries(values)) for (const f of list) {
    if (what === f.id) continue; const y = [], no = []; for (const [k, v] of Object.entries(map)) { if (k < from || !Number.isFinite(+v)) continue; const t = f.of(k); if (t === null) continue; (t ? y : no).push(+v); }
    if (y.length < ENOUGH || no.length < ENOUGH) continue;
    const a = avg(y), b = avg(no), all = sd([...y, ...no]) || 1, gap = Math.abs(a - b) / all, small = what !== 'german'; if (gap < 0.6 || (small ? Math.abs(a - b) < 0.4 : Math.abs(a - b) < 8)) continue;
    const A = { name: f.yes, avg: a, n: y.length }, B = { name: f.no, avg: b, n: no.length }; out.push({ id: `${what}-${f.id}`, what, hi: a > b ? A : B, lo: a > b ? B : A, gap });
  }
  return out.sort((x, y) => y.gap - x.gap).slice(0, 5);
}
const NAME = { mood: 'Your days feel better', energy: 'You have more energy', german: 'You do more German' }, num = (w, v) => (w === 'german' ? `${Math.round(v)} min` : `${v.toFixed(1)} of 5`);
/** One sentence that says "tends to" by its shape, and the days behind it. */
export const say = (p) => ({ text: `${NAME[p.what]} on ${p.hi.name} than on ${p.lo.name}`.replace('You do more German on', 'You tend to do more German on').replace('Your days feel better on', 'Your days tend to feel better on').replace('You have more energy on', 'You tend to have more energy on'), small: `${num(p.what, p.hi.avg)} over ${p.hi.n} days, ${num(p.what, p.lo.avg)} over ${p.lo.n}` });
