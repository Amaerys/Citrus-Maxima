// Your shifts come only from Opus (owner, 15/12/2026): Opus publishes shifts.json (by tag `mandarin`) with every day it knows,
// your corrections and swaps included. This turns it into a day model the planner, the dial and Today use. Pure.
import { keyOf, addDays, fromKey, toMin, isKey, str } from './util.js';

/** shifts.json → { me, days: { 'YYYY-MM-DD': Day }, updatedAt }. Day: { kind: work|off|leave|unknown, code, label, site, start, end, overnight, with[] } */
export function parse(raw) {
  const days = {};
  for (const d of Array.isArray(raw?.days) ? raw.days.slice(0, 120) : []) {
    if (!d || !isKey(d.date)) continue;
    const kind = ['work', 'off', 'leave'].includes(d.kind) ? d.kind : 'unknown';
    const s = toMin(d.start), e = toMin(d.end);
    const day = { date: d.date, kind, code: str(d.code, 20), label: str(d.label || d.code, 50), site: str(d.site, 40), place: str(d.place, 24), type: str(d.type, 6), with: (Array.isArray(d.with) ? d.with : []).slice(0, 12).map((x) => str(x, 30)).filter(Boolean), corrected: !!d.corrected };
    if (kind === 'work' && s != null && e != null) { day.start = s; day.overnight = !!d.overnight || e <= s; day.end = day.overnight ? e + 1440 : e; }
    else if (kind === 'work') day.kind = 'work';
    days[d.date] = day;
  }
  const knownTo = isKey(raw?.knownTo) ? raw.knownTo : '';   // the last day the rota covers (Opus 2.8); older files don't say
  return { me: raw?.me?.name ? str(raw.me.name, 40) : '', days, knownTo, updatedAt: str(raw?.updatedAt, 30) };
}
/** What you call the place you work that day, as Opus shows it (since 2.15). An older file has only the rota code and the long name. */
export const placeOf = (d) => d?.place || (/^upper village/i.test(d?.site || '') ? 'UPV' : /^lower village/i.test(d?.site || '') ? 'LPV' : /^upper office/i.test(d?.site || '') ? 'UPO' : /^lower office/i.test(d?.site || '') ? 'LPO' : d?.site || d?.code || '');
export const dayOf = (model, k) => model?.days?.[k] || { date: k, kind: 'unknown', code: '', label: '' };
/** The rota isn't loaded that far: not a day off, simply not known yet. */
export const beyond = (model, k) => !!model?.knownTo && k > model.knownTo && !model.days?.[k];
export const isNight = (d) => d?.kind === 'work' && (d.overnight || d.type === 'N' || /^N/.test(d.code || ''));
/** The previous day's night still running into this date (minutes after midnight it ends), or 0. */
export function tailEnd(model, k) { const p = dayOf(model, keyOf(addDays(fromKey(k), -1))); return p.kind === 'work' && p.overnight && p.end > 1440 ? p.end - 1440 : 0; }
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
  if (d.kind === 'work' && d.start != null) {
    out.push({ kind: 'shift', start: d.start - buf, end: Math.min(1440, d.end + buf), label: d.label || d.code });
    if (isNight(d)) out.push({ kind: 'rest', start: Math.max(0, d.start - 240), end: d.start - buf, label: 'rest before the night' });
    else if (d.end + buf > sleep - 60) sleep = Math.min(1440, d.end + buf + 90);   // home late: wind down, then sleep
  }
  if (sleep < 1440) out.push({ kind: 'sleep', start: sleep, end: 1440 });
  return out.filter((b) => b.end > b.start).map((b) => ({ ...b, start: Math.max(0, b.start), end: Math.min(1440, b.end) }));
}
/** The shift that matters now: last night's still running, today's until it ends, else tomorrow's. */
export function focus(model, now = new Date()) {
  const k = keyOf(now), m = now.getHours() * 60 + now.getMinutes(), tail = tailEnd(model, k), today = dayOf(model, k), tm = dayOf(model, keyOf(addDays(now, 1)));
  if (tail && m < tail) return { when: 'tail', day: dayOf(model, keyOf(addDays(now, -1))), endsAt: tail };
  if (today.kind === 'work' && today.start != null && m < today.end) return { when: m < today.start ? 'later' : 'now', day: today };
  if (today.kind === 'leave') return { when: 'leave', day: today };
  return { when: 'tomorrow', day: tm, today };
}
