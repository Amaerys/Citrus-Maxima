// Dates that matter, in your phone's calendar. Every app may list deadlines in its status.json (`dates`: a paper that ends, a
// licence, the car's service, a birthday, a box's last day). An app you don't open can't remind you; a calendar can. Once you say
// yes (one tap, Settings turns it off), Citrus keeps them as all-day events on the "Citrus" calendar: they ring the morning
// before and once earlier (the app says how early); a paper that needs months gets its own "time to start" morning. They move when
// the date moves and go when it goes. The picking and the difference are pure; sync() makes the calls.
import { keyOf, addDays, fromKey, isKey, str, dmy } from './util.js';
import { setting } from './store.js';
import { isRemoved } from './registry.js';

const MAX_POPUP = 28;   // Google rings at most 4 weeks ahead: a longer lead gets its own event
const DAY = 1440, AT = 8 * 60;   // everything rings at 08:00
/** Outside input → clean dates (status.js calls this). undefined when the app doesn't list any (an old version): then its events stay as they are. */
export function cleanDates(raw) {
  if (!Array.isArray(raw)) return undefined;
  return raw.slice(0, 40).filter((d) => d && isKey(d.date) && d.title && d.id).map((d) => ({ id: str(String(d.id), 80), title: str(d.title, 80), date: d.date, kind: str(d.kind, 12), lead: Math.max(0, Math.min(365, Math.round(+d.lead || 0))), url: /^https:\/\/[^\s]+$/.test(d.url || '') ? d.url.slice(0, 300) : '' }));
}
/** Every app's dates from today on, soonest first. */
export function upcoming(statuses, now = new Date(), days = 400) {
  const from = keyOf(now), to = keyOf(addDays(now, days)), out = [];
  for (const st of Object.values(statuses || {})) if (st && !isRemoved(st.app)) for (const d of st.dates || []) if (d.date >= from && d.date <= to) out.push({ ...d, app: st.app, key: `${st.app}/${d.id}` });
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key)).slice(0, 120);
}
/** The events for one date: the day itself, and "time to start" when it needs more than four weeks. */
export function eventsFor(d, now = new Date(), tz = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const priv = (k) => ({ private: { citrusDate: k, citrusApp: d.app } }), out = [], note = d.url ? `${d.url}\n\nKept by Citrus.` : 'Kept by Citrus.';
  const mins = [...new Set([DAY - AT, d.lead > 1 ? Math.min(d.lead, MAX_POPUP) * DAY - AT : 0].filter(Boolean))].sort((a, b) => b - a);
  out.push({ key: d.key, body: { summary: d.title, description: note, start: { date: d.date }, end: { date: keyOf(addDays(fromKey(d.date), 1)) }, transparency: 'transparent', reminders: { useDefault: false, overrides: mins.map((minutes) => ({ method: 'popup', minutes })) }, extendedProperties: priv(d.key) } });
  const begin = keyOf(addDays(fromKey(d.date), -d.lead));
  if (d.lead > MAX_POPUP && begin > keyOf(now)) out.push({ key: `${d.key}#start`, body: { summary: `Time to start: ${d.title}`.slice(0, 120), description: `${dmy(d.date)} is the day itself.\n${note}`, start: { dateTime: `${begin}T08:00:00`, timeZone: tz }, end: { dateTime: `${begin}T08:15:00`, timeZone: tz }, transparency: 'transparent', reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] }, extendedProperties: priv(`${d.key}#start`) } });
  return out;
}
const dayOfEvent = (e) => e.start?.date || String(e.start?.dateTime || '').slice(0, 10);
const same = (e, b) => e.summary === b.summary && dayOfEvent(e) === dayOfEvent(b) && (e.description || '') === b.description && JSON.stringify((e.reminders?.overrides || []).map((r) => r.minutes).sort()) === JSON.stringify(b.reminders.overrides.map((r) => r.minutes).sort());
/** What to change so the calendar matches. An app that no longer reports, or lists no dates, loses nothing. */
export function diff(statuses, existing, now = new Date(), { on = true } = {}) {
  const want = on ? upcoming(statuses, now).flatMap((d) => eventsFor(d, now)) : [], today = keyOf(now), have = new Map(), create = [], update = [], remove = [];
  for (const e of existing || []) { const k = e.extendedProperties?.private?.citrusDate; if (!k) continue; if (have.has(k)) remove.push(e.id); else have.set(k, e); }
  for (const w of want) { const e = have.get(w.key); have.delete(w.key); if (!e) create.push(w.body); else if (!same(e, w.body)) update.push({ id: e.id, body: w.body }); }
  for (const [k, e] of have) { const app = k.slice(0, k.indexOf('/')); if (dayOfEvent(e) < today) continue; if (!on || Array.isArray(statuses?.[app]?.dates)) remove.push(e.id); }
  return { create, update, remove };
}
export const isOn = (s) => setting(s, 'pushDates') === true;
/** A fingerprint of what should be there, so the calendar is only read when something changed. */
export const stamp = (statuses, s, now = new Date()) => `${isOn(s) ? 1 : 0}|${keyOf(now)}|${upcoming(statuses, now).map((d) => `${d.key}@${d.date}@${d.title}@${d.lead}`).join(';')}`;
export async function sync(G, s, statuses, now = new Date()) {
  const cal = await G.ensureCalendar('Citrus'), ex = await G.events(cal, now, addDays(now, 420)), d = diff(statuses, ex, now, { on: isOn(s) });
  for (const b of d.create) await G.insertEvent(cal, b);
  for (const u of d.update) await G.patchEvent(cal, u.id, u.body);
  for (const id of d.remove) await G.deleteEvent(cal, id);
  return { created: d.create.length, updated: d.update.length, removed: d.remove.length };
}
/** "in 8 days", as a date list says it. */
export const inDays = (k, now) => { const n = Math.round((new Date(`${k}T12:00`) - new Date(`${keyOf(now)}T12:00`)) / 864e5); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 14 ? `in ${n} days` : n < 70 ? `in ${Math.round(n / 7)} weeks` : `in ${Math.round(n / 30.4)} months`; };
