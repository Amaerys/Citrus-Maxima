// The day around your shift (3.6): when to get up, eat, leave, rest and sleep, worked out from the shift, the overtime, the way there and
// tomorrow. The planner (planner.js) puts German, training and people into what is left. Everything here is a suggestion: nothing is saved
// and nothing goes on a calendar until you tap it. Pure. Times are minutes from that day's midnight; past 1440 is the next morning.
import { keyOf, addDays, fromKey, fmtDur, hm } from './util.js';
import { dayOf, kindOf, isNight, tailEnd, shiftTitle } from './shifts.js';

const next = (k, n = 1) => keyOf(addDays(fromKey(k), n)), H = 60, ENOUGH = 8 * H;
/** Start and end of everything you work that day, overtime beside a shift included; null when you are off or the times are not known. */
export function span(d) {
  if (d?.kind !== 'work' || d.start == null) return null; const o = d.overtime && typeof d.overtime === 'object' && d.overtime.start != null && d.overtime.end != null ? d.overtime : null;
  const parts = [{ start: d.start, end: d.end, title: shiftTitle(d), d }]; if (o && !(o.start >= d.start && o.end <= d.end)) parts.push({ start: o.start, end: o.end <= o.start ? o.end + 1440 : o.end, title: o.label || o.site || 'Overtime', overtime: true });
  parts.sort((a, b) => a.start - b.start); return { start: parts[0].start, end: Math.max(...parts.map((p) => p.end)), parts };
}
/** When you get up. After a night: when that sleep ends. Before an early shift: an hour before you leave. */
export function wakeOn(model, k, set) {
  const tail = tailEnd(model, k); if (tail) return Math.max(tail + set.buffer + 5 * H, Math.min(set.postNightWake, tail + set.buffer + 30 + 7 * H));
  const s = span(dayOf(model, k)); return s && !isNight(dayOf(model, k)) ? Math.min(set.wake, Math.max(0, s.start - set.buffer - H)) : set.wake;
}
/** When to sleep tonight and how long that gives you: { start, hours, wake } or null on a night shift. */
export function bedOn(model, k, set) {
  const d = dayOf(model, k), s = span(d); if (s && isNight(d)) return null;
  const wake = 1440 + wakeOn(model, next(k), set), home = s ? s.end + set.buffer : 0, bed = Math.max(Math.min(set.sleep, Math.max(wake - ENOUGH, 20 * H + 30)), home ? home + H : 0);
  return { start: bed, wake, minutes: wake - bed, tail: false };
}
/** Is this a day to go easy on? → the reason in words, or ''. */
export function heavy(model, k, feel = {}) {
  if (tailEnd(model, k)) return 'you come off a night'; let n = 0; for (let i = 1; i <= 7; i++) { if (dayOf(model, next(k, -i)).kind !== 'work') break; n++; }
  if (n >= 4) return `${n} days of work before this one`; const y = +feel[next(k, -1)] || 0;
  return y === 1 || y === 2 ? 'yesterday was a hard one' : '';
}
/** The fixed frame of a day → { rows: [{ start, end, kind, title, why }], taken: [{ start, end }], bed, wake, light }. kind: sleep eat leave shift rest. */
export function frame(model, k, set, { meals = [], mode = '', feel = {} } = {}) {
  const d = dayOf(model, k), kind = kindOf(model, k), tail = tailEnd(model, k), s = span(d), night = s && isNight(d), wake = wakeOn(model, k, set), bed = bedOn(model, k, set), buf = set.buffer, rows = [], quiet = [];
  const meal = (re) => { const m = meals.find((x) => re.test(x.label || '')); return m?.title ? String(m.title).slice(0, 50) : ''; };
  if (tail) { rows.push({ start: tail, end: tail + buf, kind: 'leave', title: 'Way home', why: '' }); rows.push({ start: tail + buf + 30, end: wake, kind: 'sleep', title: 'Sleep', why: 'after the night' }); quiet.push({ start: 0, end: wake }); }
  if (s && !night) {
    const lv = Math.max(0, s.start - buf), up = Math.min(wake, lv);
    if (!tail) rows.push({ start: up, end: lv, kind: 'eat', title: 'Up, and eat something', why: meal(/breakfast/i) || '' });
    rows.push({ start: lv, end: s.start, kind: 'leave', title: `Leave for ${s.parts[0].title || 'work'}`, why: '' });
  }
  if (night) {
    const lv = s.start - buf, nap = lv - 60 - 90;
    if (nap > wake + 60) rows.push({ start: nap, end: nap + 90, kind: 'sleep', title: 'Nap before the night', why: '90 minutes, dark and quiet' });
    rows.push({ start: lv - 45, end: lv, kind: 'eat', title: 'Eat before you leave', why: meal(/dinner|lunch/i) }); rows.push({ start: lv, end: s.start, kind: 'leave', title: `Leave for ${s.parts[0].title || 'work'}`, why: '' });
  }
  for (const p of s?.parts || []) rows.push({ start: p.start, end: p.end, kind: 'shift', title: p.title || 'Shift', why: '', overtime: !!p.overtime });
  if (s && !night) { const home = s.end + buf; quiet.push({ start: s.start, end: home }); rows.push({ start: home, end: home + 45, kind: 'eat', title: 'Home', why: meal(/dinner/i) || 'something light to eat, then nothing else' }); }
  if (!s) for (const [re, at, name] of [[/breakfast/i, wake, 'Breakfast'], [/lunch/i, 13 * H, 'Lunch'], [/dinner/i, 20 * H, 'Dinner']]) { if (at < wake) continue; const m = meal(re); (m ? rows : quiet).push({ start: at, end: at + 45, kind: 'eat', title: m ? `${name}: ${m}` : name, why: '' }); }
  if (bed) { const short = bed.minutes < 7 * H, w = dayOf(model, next(k)).kind === 'work'; rows.push({ start: bed.start, end: Math.max(1440, bed.start + 1), kind: 'sleep', title: 'Sleep', why: `${fmtDur(Math.round(bed.minutes / 15) * 15)} until you get up at ${hm(bed.wake)}${short && w ? ', short because of the shift' : ''}` }); }
  const taken = [...(tail ? [] : [{ start: 0, end: wake }]), ...quiet, ...rows].map((b) => ({ start: Math.max(0, b.start), end: Math.min(1440, b.end) })).filter((b) => b.end > b.start);
  const reason = heavy(model, k, feel);
  return { rows: rows.sort((a, b) => a.start - b.start || a.end - b.end), taken, bed, wake, kind, mode: mode || (reason ? 'light' : ''), reason: mode ? '' : reason };
}
/** How many minutes the planner may fill. Your own choice for the day (lighter, fuller) beats what Citrus thinks. */
export function room(kind, mode, shiftDayMax = 30) {
  const base = { day: shiftDayMax, night: shiftDayMax, postnight: 60 }[kind] ?? 240, m = { light: 0.4, full: 1.6 }[mode] ?? 1; return Math.max(base ? 15 : 0, Math.round((base * m) / 5) * 5);
}
/** Training and people wait for a day with room: never on a shift or after a night, unless you asked for a fuller day; never training on a lighter one. */
export const fits = (area, kind, mode) => !(['fitness', 'social'].includes(area) && ['day', 'night', 'postnight'].includes(kind) && mode !== 'full') && !(area === 'fitness' && mode === 'light');
/** One list for the screen: the frame, your calendar (not the shift a second time), what you kept, what Citrus suggests. */
export function rows(fr, { events = [], kept = [], sug = [] } = {}) {
  return [...fr.rows.map((r) => ({ ...r, of: 'frame' })), ...events.filter((e) => !fr.rows.some((r) => r.kind === 'shift' && Math.abs(r.start - e.start) <= 60 && Math.abs(Math.min(1440, r.end) - e.end) <= 60)).map((e) => ({ start: e.start, end: e.end, kind: 'event', title: e.title || 'Busy', why: '', of: 'event' })),
    ...kept.map((b) => ({ start: b.start, end: b.end, kind: 'block', title: b.title, why: '', of: 'kept', b })), ...sug.map((b) => ({ start: b.start, end: b.end, kind: 'block', title: b.title, why: '', of: 'sug', b }))].sort((a, b) => a.start - b.start || b.end - a.end);
}
