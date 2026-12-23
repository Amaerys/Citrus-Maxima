// plan.json: Citrus's answer to the other apps (HUB contract), written to Citrus/00 Hub/Citrus by tag `citrus`. Apps read your
// shifts per day (from Opus, so swaps are in), their own blocks (accepted or suggested) and your goals (Mind's tasks, habits and pages link to aims). Pure.
import { keyOf, addDays, hm } from './util.js';
import { dayOf } from './shifts.js';
import { live } from './store.js';

export function build({ s, model, suggestions = [], now = new Date(), days = 10 }) {
  const from = keyOf(now), keys = Array.from({ length: days }, (_, i) => keyOf(addDays(now, i)));
  const accepted = live(s, 'blocks').filter((b) => b.date >= from && b.status !== 'skipped');
  const toOut = (b) => ({ app: b.app || '', title: b.title, date: b.date, start: hm(b.start), end: hm(b.end), minutes: b.end - b.start, status: b.status, goalId: b.goalId || undefined });
  const flat = [...accepted.map(toOut), ...suggestions.filter((b) => b.date >= from).map((b) => toOut({ ...b, status: undefined }))];
  const out = { app: 'citrus', contract: 2, updatedAt: now.toISOString(), from, days: {}, blocks: flat };
  for (const k of keys) {
    const d = dayOf(model, k);
    out.days[k] = { shift: d.kind === 'work' && d.start != null ? { code: d.code, label: d.label, site: d.site, start: hm(d.start), end: hm(d.end), overnight: !!d.overnight, mci: false } : d.kind === 'leave' ? { code: d.code || 'AL', label: d.label || 'Leave', leave: true } : null, blocks: flat.filter((b) => b.date === k) };
  }
  out.goals = goalsOf(s);
  return out;
}
/** Your goals as other apps (and the Mind tab) read them: time goals, aims with progress and milestones, resolutions. */
export function goalsOf(s) {
  return {
    time: live(s, 'goals').map((g) => ({ id: g.id, name: g.name, kind: g.area, hoursPerWeek: g.hoursPerWeek, app: g.app || undefined, paused: g.paused || undefined })),
    aims: live(s, 'aims').map((a) => ({ id: a.id, title: a.title, area: a.area, deadline: a.deadline || undefined, status: a.status, progress: aimProgress(a), milestones: (a.milestones || []).map((m) => ({ id: m.id, title: m.title, done: !!m.done })) })),
    resolutions: live(s, 'resolutions').map((r) => ({ id: r.id, title: r.title, year: r.year, done: !!r.done })),
  };
}
/** An aim's progress: the share of milestones done, or its own number when it has none. */
export function aimProgress(a) { const m = a.milestones || []; return m.length ? Math.round((m.filter((x) => x.done).length / m.length) * 100) : Math.max(0, Math.min(100, +a.progress || 0)); }
