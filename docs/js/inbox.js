// What the apps and Claude send you to act on (status.json › inbox). Citrus shows each item once, routes it to the app that owns
// it, and remembers what you did (state.seen, synced). Nothing is acted on without a tap. Pure.
import { keyOf } from './util.js';
import { isRemoved } from './registry.js';
import { isStale } from './status.js';
const OWNER = { posting: 'mandarin', swap: 'mandarin', nurse: 'mandarin', task: 'mind', note: 'mind' };   // tasks and notes stay in Citrus (the Mind tab)
/** [{ key, app, item, owner, can: ['plan'|'calendar'|'open'] }] newest first, skipping handled and expired items. */
export function pending(s, statuses, now = new Date()) {
  const today = keyOf(now), out = [];
  for (const st of Object.values(statuses || {})) {
    if (!st || isRemoved(st.app)) continue;
    for (const it of st.inbox || []) {
      const key = `${st.app}:${it.id}`;
      if (isSeen(s, key) || (it.expires && it.expires < today)) continue;
      if (it.date && it.date < today && isStale(st, now)) continue;   // an app not opened for days, about a day that has passed
      const owner = st.app === 'claude' ? OWNER[it.type] || 'mind' : st.app;
      const can = [];
      if (it.type === 'event' && it.date && it.start && it.end) can.push('calendar');
      else if (it.date && it.date >= today && (it.minutes || it.type === 'task')) can.push('plan');
      if (owner === 'mind') can.unshift('take'); else can.push('open');
      out.push({ key, app: st.app, owner, item: it, can });
    }
  }
  // the same thing sent twice (Broom and Vehicular both wrote about the tyres): one is enough, from the app the subject belongs to
  const best = new Map(); for (const p of out) { const k = `${p.item.type}|${String(p.item.title || p.key).toLowerCase().trim()}|${p.item.date || ''}`, c = best.get(k); if (!c || (c.app === 'calamansi' && p.app !== 'calamansi')) best.set(k, p); }
  return [...best.values()].sort((a, b) => (a.item.date || '9').localeCompare(b.item.date || '9') || a.key.localeCompare(b.key)).slice(0, 30);
}
/** The newest mark wins on every device (merge keeps the larger number), so taking it back is a newer mark with a half in it. */
export const isSeen = (s, key) => { const v = s?.seen?.[key]; return !!v && Number.isInteger(+v); };
export const unsee = (s, key, now = Date.now()) => ({ ...s, seen: { ...s.seen, [key]: Math.max(now, Math.ceil(s.seen?.[key] || 0)) + 0.5 } });
export const markSeen = (s, key, now = Date.now()) => ({ ...s, seen: { ...s.seen, [key]: now } });
