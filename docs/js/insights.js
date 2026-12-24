// Across your apps: every app's numbers kept day by day (metricLog), this week, what moved, and how a number
// moves with your shifts (after a night / night / day / off). Pure.
import { keyOf, addDays } from './util.js';
import { byId, isRemoved } from './registry.js';
import { weekStart } from './planner.js';

const LOWER_BETTER = /overdue|due|expiring|open|late|^week-hours$|^spend-week$/i;   // hours against a cap and money against a budget are limits, not targets: over them is never "done"
/** The day a status was written: a number without a date belongs to that day, not to the day Citrus read it. */
const wrote = (st, today) => { const t = Date.parse(st.updatedAt || ''); if (!Number.isFinite(t)) return today; const k = keyOf(new Date(t)); return k < today ? k : today; };
const QUIET = /^clementine:friends-overdue$/;   // Sudachi no longer counts anyone as overdue
/** Today's numbers from every status → metricLog (one cell per series per day; returns the same object when nothing changed). */
export function record(s, statuses, now = new Date()) {
  let log = s.metricLog, changed = false; const today = keyOf(now);
  for (const st of Object.values(statuses)) {
    if (!st || isRemoved(st.app)) continue;
    for (const m of st.metrics || []) {
      const series = `${st.app}:${m.key}`, d = m.date && m.date <= today ? m.date : wrote(st, today), cell = { v: m.value, goal: m.goal, label: m.label, unit: m.unit };
      const cur = log[series]?.[d];
      if (cur && cur.v === cell.v && cur.goal === cell.goal) continue;
      if (!changed) { log = { ...log }; changed = true; }
      log[series] = { ...(log[series] || {}), [d]: cell };
    }
  }
  return changed ? { ...s, metricLog: log } : s;
}
const nameOf = (app) => byId(app)?.name || app;
/** Latest value of every live series grouped by app, each against its goal. Series quiet for over 8 days are left out. */
export function week(s, now = new Date()) {
  const cut = keyOf(addDays(now, -8)), sunday = keyOf(weekStart(now)), byApp = {};
  for (const [series, cells] of Object.entries(s?.metricLog || {})) {
    const i = series.indexOf(':'); if (i < 1 || QUIET.test(series)) continue; const app = series.slice(0, i); if (isRemoved(app)) continue;
    const d = Object.keys(cells || {}).sort().pop(); if (!d || d < cut) continue;
    const c = cells[d]; if (!c || !Number.isFinite(+c.v)) continue;
    if (d < sunday && /week/i.test(`${series} ${c.label || ''}`)) continue;   // last week's total is not this week's
    const key = series.slice(i + 1), goal = Number.isFinite(+c.goal) ? +c.goal : null, v = +c.v, lower = LOWER_BETTER.test(key) || (goal === 0 && LOWER_BETTER.test(c.label || ''));
    const hasGoal = goal != null && (goal > 0 || lower);
    const ok = !hasGoal ? null : lower ? v <= goal : v >= goal;
    const pct = hasGoal && !lower && goal > 0 ? Math.max(0, Math.min(100, Math.round((v / goal) * 100))) : null;
    (byApp[app] ||= []).push({ key, label: String(c.label || key).slice(0, 40), v, goal, unit: String(c.unit || '').slice(0, 12), ok, pct, lower, date: d });
  }
  return Object.entries(byApp).map(([app, rows]) => ({ app, name: nameOf(app), rows: rows.sort((a, b) => (a.ok === false ? 0 : 1) - (b.ok === false ? 0 : 1) || a.label.localeCompare(b.label)).slice(0, 4) })).sort((a, b) => a.name.localeCompare(b.name));
}
/** What you did this week, as good news: a number that moved, never one that did not. */
export function moved(s, now = new Date()) { return week(s, now).flatMap((g) => g.rows.filter((r) => !r.lower && r.v > 0 && r.ok != null).map((r) => ({ ...r, app: g.app, name: g.name }))).sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0)).slice(0, 4); }
/** Minutes of German really spent in the week from `from`: Yuzu's study minutes and German films, shows and books in MyLibrary. */
export function germanWeek(s, from) {
  const to = keyOf(addDays(new Date(`${from}T12:00:00`), 7)), sum = (series) => Object.entries(s?.metricLog?.[series] || {}).reduce((t, [d, c]) => t + (d >= from && d < to && +c?.v > 0 ? +c.v : 0), 0);
  const cards = Math.round(sum('yuzu:minutes')), media = Math.round(sum('sudachi:german-minutes')); return { cards, media, total: cards + media };
}
export const KIND_LABEL = { postnight: 'after a night', night: 'on nights', day: 'on day shifts', off: 'on days off', leave: 'on leave' };
/** For each daily series with enough history: the average by kind of day, when the gap is worth saying. */
export function shiftEffects(s, kindOf, now = new Date(), days = 60) {
  const from = keyOf(addDays(now, -days)), out = [];
  for (const [series, cells] of Object.entries(s?.metricLog || {})) {
    const app = series.slice(0, series.indexOf(':')); if (isRemoved(app)) continue;
    const by = {};
    for (const [d, c] of Object.entries(cells || {})) { if (d < from || !Number.isFinite(+c?.v)) continue; const k = kindOf(d); if (!KIND_LABEL[k]) continue; (by[k] ||= []).push(+c.v); }
    const kinds = Object.entries(by).filter(([, v]) => v.length >= 3).map(([k, v]) => ({ k, n: v.length, avg: v.reduce((a, b) => a + b, 0) / v.length }));
    if (kinds.length < 2) continue;
    const all = kinds.reduce((a, x) => a + x.avg * x.n, 0) / kinds.reduce((a, x) => a + x.n, 0);
    kinds.sort((a, b) => b.avg - a.avg);
    const hi = kinds[0], lo = kinds[kinds.length - 1], gap = hi.avg - lo.avg, last = cells[Object.keys(cells).sort().pop()] || {};
    const small = /\/5|mood|energy|rating/i.test(`${last.unit} ${last.label} ${series}`);
    if (small ? gap < 0.5 : !all || gap / Math.abs(all) < 0.15) continue;
    out.push({ series, app, label: String(last.label || series.slice(app.length + 1)), unit: String(last.unit || ''), hi, lo, strength: small ? gap / 4 : gap / Math.abs(all) });
  }
  return out.sort((a, b) => b.strength - a.strength).slice(0, 4);
}
export function effectLine(e) {
  const f = (x) => (Math.abs(x) >= 10 ? Math.round(x) : Math.round(x * 10) / 10);
  return `${e.label}: ${f(e.lo.avg)}${e.unit && e.unit !== '/5' ? ' ' + e.unit : ''} ${KIND_LABEL[e.lo.k]} vs ${f(e.hi.avg)} ${KIND_LABEL[e.hi.k]}`;
}
export const valueText = (r) => `${Math.round(r.v * 10) / 10}${r.goal != null && !r.lower && r.goal > 0 ? `/${r.goal}` : ''}${r.unit && r.unit.length < 5 ? (r.unit === 'h' || r.unit === '%' ? r.unit : ' ' + r.unit) : ''}`;
