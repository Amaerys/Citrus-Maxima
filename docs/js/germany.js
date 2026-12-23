// The goals Citrus was built with (15/12/2026) had USMLE Step 1 first. The plan is Germany now: German to B2, then the two exams,
// then internal medicine training. One card offers the change, one tap makes it, Undo puts everything back. Pure.
import { live, put, remove } from './store.js';
export const SEEN = 'citrus:goals-germany', AIM = 'a-germany';
const OLD = /\busmle\b|\bstep\s?1\b/i, GERMAN = /german|deutsch/i, REVIEWS = /yuzu/i;
const G = (s) => live(s, 'goals').filter((g) => !g.paused);
/** Offer it while Step 1 is still being planned and nobody has answered. */
export const offer = (s) => !s?.seen?.[SEEN] && G(s).some((g) => OLD.test(g.name));
export const HOURS = 8;
export function change(s) {
  const goals = G(s), out = { pause: goals.filter((g) => OLD.test(g.name)), german: goals.find((g) => GERMAN.test(g.name)) || null, fold: [] };
  out.fold = goals.filter((g) => g !== out.german && !OLD.test(g.name) && REVIEWS.test(g.name) && g.app === 'yuzu');
  return out;
}
export const MILESTONES = ['German B1 · June 2027', 'Papers for the state office started (Approbation)', 'German B2 · December 2027', 'Fachsprachprüfung (medical German exam)', 'Kenntnisprüfung (medical knowledge exam)', 'First training post, internal medicine · 2028'];
export function apply(s, now = Date.now()) {
  const c = change(s); let o = s;
  for (const g of [...c.pause, ...c.fold]) o = put(o, 'goals', { ...g, paused: true }, now);
  o = put(o, 'goals', { minBlock: 20, maxBlock: 90, color: '#c58cff', ...(c.german || { id: 'g-german', name: 'German (Yuzu)', area: 'study', app: 'yuzu' }), hoursPerWeek: Math.max(HOURS, +c.german?.hoursPerWeek || 0) }, now);
  if (!o.aims[AIM]) o = put(o, 'aims', { id: AIM, title: 'Internal medicine in Germany', area: 'study', deadline: '2028-12-31', status: 'active', progress: 0, milestones: MILESTONES.map((title, i) => ({ id: `de${i + 1}`, title, done: false })) }, now);
  return { ...o, seen: { ...o.seen, [SEEN]: now } };
}
export const notNow = (s, now = Date.now()) => ({ ...s, seen: { ...s.seen, [SEEN]: now } });
/** Everything back as it was before `apply` (stamped newer, so every device follows). */
export function undo(before, s, now = Date.now()) {
  let o = s; for (const g of live(before, 'goals')) o = put(o, 'goals', g, now);
  for (const g of live(o, 'goals')) if (!before.goals[g.id]) o = remove(o, 'goals', g.id, now);
  if (!before.aims[AIM]) o = remove(o, 'aims', AIM, now);
  return o;
}
