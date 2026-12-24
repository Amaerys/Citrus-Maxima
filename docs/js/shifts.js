// Your shifts come only from Opus (owner, 15/12/2026): Opus publishes shifts.json (by tag `mandarin`) with every day it knows,
// your corrections and swaps included. This turns it into a day model the planner, the dial and Today use. Pure.
import { shiftTitle } from './places.js';
import { keyOf, addDays, fromKey, toMin, isKey, str } from './util.js';

/** shifts.json → { me, days: { 'YYYY-MM-DD': Day }, updatedAt }. Day: { kind: work|off|leave|unknown, code, label, site, start, end, overnight, with[] } */
export function parse(raw) {
  const days = {};
  for (const d of Array.isArray(raw?.days) ? raw.days.slice(0, 120) : []) {
    if (!d || !isKey(d.date)) continue;
    const kind = ['work', 'off', 'leave'].includes(d.kind) ? d.kind : 'unknown';
    const s = toMin(d.start), e = toMin(d.end);
    const day = { date: d.date, kind, code: str(d.code, 20), label: str(d.label || d.code, 50), site: str(d.site, 40), place: str(d.place, 24), type: str(d.type, 6), with: (Array.isArray(d.with) ? d.with : []).slice(0, 12).map((x) => str(x, 30)).filter(Boolean), corrected: !!d.corrected, overtime: d.overtime === true || (d.overtime && typeof d.overtime === 'object' ? { label: str(d.overtime.label, 50), site: str(d.overtime.site, 40), start: toMin(d.overtime.start), end: toMin(d.overtime.end) } : false) };
    if (kind === 'work' && s != null && e != null) { day.start = s; day.overnight = !!d.overnight || e <= s; day.end = day.overnight ? e + 1440 : e; }
    else if (kind === 'work') day.kind = 'work';
    days[d.date] = day;
  }
  const knownTo = isKey(raw?.knownTo) ? raw.knownTo : '';   // the last day the rota covers (Opus 2.8); older files don't say
  return { me: raw?.me?.name ? str(raw.me.name, 40) : '', days, knownTo, updatedAt: str(raw?.updatedAt, 30) };
}
export { placeOf, shiftTitle } from './places.js';   // the place as Opus names it
export const dayOf = (model, k) => model?.days?.[k] || { date: k, kind: 'unknown', code: '', label: '' };
/** The rota isn't loaded that far: not a day off, simply not known yet. */
export const beyond = (model, k) => !!model?.knownTo && k > model.knownTo && !model.days?.[k];
export const isNight = (d) => d?.kind === 'work' && (d.overnight || d.type === 'N' || /^N/.test(d.code || ''));
/** From the first start to the last end of a working day, overtime beside the shift included (minutes; the end may pass 1440). */
export function hoursOf(d) {
  if (d?.kind !== 'work' || d.start == null) return null; const o = d.overtime && typeof d.overtime === 'object' && d.overtime.start != null && d.overtime.end != null ? d.overtime : null;
  const oe = o ? (o.end <= o.start ? o.end + 1440 : o.end) : 0; return { start: o ? Math.min(d.start, o.start) : d.start, end: o ? Math.max(d.end, oe) : d.end };
}
/** Of a day with overtime beside the shift: the part that is running at minute m or comes next (the last one when both are over). */
export function partAt(d, m) {
  if (d?.kind !== 'work' || d.start == null) return null; const o = d.overtime && typeof d.overtime === 'object' && d.overtime.start != null && d.overtime.end != null ? d.overtime : null;
  const parts = [{ start: d.start, end: d.end, title: shiftTitle(d) }, ...(o ? [{ start: o.start, end: o.end <= o.start ? o.end + 1440 : o.end, title: `Overtime${o.site || o.label ? ` · ${(o.site || o.label).replace(/^Overtime · /, '')}` : ''}`, overtime: true }] : [])].sort((a, b) => a.start - b.start);
  return parts.find((p) => m < p.end) || parts[parts.length - 1];
}
/** The previous day's night still running into this date (minutes after midnight it ends), or 0. */
export function tailEnd(model, k) { const p = dayOf(model, keyOf(addDays(fromKey(k), -1))); const h = hoursOf(p); return h && h.end > 1440 ? h.end - 1440 : 0; }
/** postnight | night | day | off | leave | unknown — for insights ("mood after a night") and the planner. */
export function kindOf(model, k) {
  const d = dayOf(model, k);
  if (tailEnd(model, k)) return d.kind === 'work' && isNight(d) ? 'night' : 'postnight';
  if (d.kind === 'work') return isNight(d) ? 'night' : 'day';
  return d.kind === 'off' ? 'off' : d.kind === 'leave' ? 'leave' : 'unknown';
}
/** Time that is not free on date k (minutes from midnight; may start below 0 or end past 1440 and is clipped by callers):
 *  the shift with its buffer, last night's tail, sleep, and the rest you need around nights. */
export function busy(model, k, set) {
  const out = [], d = dayOf(model, k), tail = tailEnd(model, k), buf = set.buffer ?? 45;
  const wake = tail ? Math.max(set.postNightWake ?? 900, tail + 360) : set.wake ?? 420;
  out.push({ kind: 'sleep', start: 0, end: Math.min(1440, wake) });
  if (tail) out.push({ kind: 'shift', start: 0, end: Math.min(1440, tail + buf), label: 'end of last night' });
  let sleep = set.sleep ?? 1380;
  const w = hoursOf(d);
  if (w) {
    out.push({ kind: 'shift', start: w.start - buf, end: Math.min(1440, w.end + buf), label: shiftTitle(d) });
    if (isNight(d)) out.push({ kind: 'rest', start: Math.max(0, w.start - 240), end: w.start - buf, label: 'rest before the night' });
    else if (w.end + buf > sleep - 60) sleep = Math.min(1440, w.end + buf + 90);   // home late: wind down, then sleep
  }
  if (sleep < 1440) out.push({ kind: 'sleep', start: sleep, end: 1440 });
  return out.filter((b) => b.end > b.start).map((b) => ({ ...b, start: Math.max(0, b.start), end: Math.min(1440, b.end) }));
}
/** The shift that matters now: last night's still running, today's until it ends, else tomorrow's. */
export function focus(model, now = new Date()) {
  const k = keyOf(now), m = now.getHours() * 60 + now.getMinutes(), w = hoursOf(dayOf(model, k)), tail = tailEnd(model, k), today = dayOf(model, k), tm = dayOf(model, keyOf(addDays(now, 1)));
  if (tail && m < tail) return { when: 'tail', day: dayOf(model, keyOf(addDays(now, -1))), endsAt: tail };
  if (w && m < w.end) return { when: m < w.start ? 'later' : 'now', day: today, endsAt: w.end };
  if (today.kind === 'leave') return { when: 'leave', day: today };
  return { when: 'tomorrow', day: tm, today };
}
