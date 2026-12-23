// Two-way calendar (owner, 15/12/2026): your calendars are read so the planner works around events, and every accepted block is
// put on a calendar called "Citrus" (created once), moved when the block moves, removed when it goes. Events Citrus made carry
// extendedProperties.private.citrusId. The diff is pure; sync() does the calls.
import { keyOf, addDays, fromKey, toMin } from './util.js';
import { live } from './store.js';

/** Calendar events → busy time per day: { date: [{start, end, title}] } (all-day events are shown, not counted as busy). */
export function busyByDay(evs, from, days) {
  const out = {}; const keys = Array.from({ length: days }, (_, i) => keyOf(addDays(from, i)));
  for (const k of keys) out[k] = [];
  for (const e of evs || []) {
    if (!e?.start?.dateTime || !e?.end?.dateTime || e.status === 'cancelled' || e.transparency === 'transparent') continue;
    if (e.extendedProperties?.private?.citrusId) continue;   // our own blocks are counted from the plan itself
    const s = new Date(e.start.dateTime), en = new Date(e.end.dateTime);
    for (const k of keys) {
      const d0 = fromKey(k), d1 = addDays(d0, 1); if (en <= d0 || s >= d1) continue;
      const a = Math.max(0, Math.round((Math.max(s, d0) - d0) / 60000)), b = Math.min(1440, Math.round((Math.min(en, d1) - d0) / 60000));
      if (b > a) out[k].push({ start: a, end: b, title: String(e.summary || 'Busy').slice(0, 60) });
    }
  }
  return out;
}
const iso = (k, min) => { const d = fromKey(k); d.setMinutes(min); return d.toISOString(); };
export function eventFor(b, tz) {
  return { summary: b.title, description: 'Planned in Citrus.', start: { dateTime: iso(b.date, b.start), timeZone: tz }, end: { dateTime: iso(b.date, b.end), timeZone: tz },
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 10 }] }, extendedProperties: { private: { citrusId: b.id } } };
}
/** What to change on the Citrus calendar so it matches the accepted blocks between from and to. `cal: false` stays inside Citrus (all learning does). */
export function diff(s, existing, from, to) {
  const want = live(s, 'blocks').filter((b) => (b.status === 'accepted' || b.status === 'done') && b.cal !== false && b.date >= keyOf(from) && b.date < keyOf(to));   // `to` is exclusive, like the events read
  const byId = new Map(); for (const e of existing || []) { const id = e.extendedProperties?.private?.citrusId; if (id) byId.set(id, e); }
  const create = [], update = [], remove = [];
  for (const b of want) {
    const e = byId.get(b.id); byId.delete(b.id);
    if (!e) { create.push(b); continue; }
    const st = new Date(e.start?.dateTime || 0), en = new Date(e.end?.dateTime || 0);
    if (st.toISOString() !== iso(b.date, b.start) || en.toISOString() !== iso(b.date, b.end) || e.summary !== b.title) update.push({ b, id: e.id });
  }
  for (const e of byId.values()) remove.push(e.id);
  return { create, update, remove };
}
export async function sync(G, s, { from, days = 14, tz = Intl.DateTimeFormat().resolvedOptions().timeZone } = {}) {
  const cal = await G.ensureCalendar('Citrus'), to = addDays(from, days);
  const existing = await G.events(cal, from, to);
  const d = diff(s, existing, from, to);
  for (const b of d.create) await G.insertEvent(cal, eventFor(b, tz));
  for (const { b, id } of d.update) await G.patchEvent(cal, id, eventFor(b, tz));
  for (const id of d.remove) await G.deleteEvent(cal, id);
  return { calendarId: cal, ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.length])) };
}
export const parseTimeField = toMin;
