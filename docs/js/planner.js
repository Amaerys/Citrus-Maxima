// The planner: suggests blocks for your goals and your apps' asks around shifts, sleep, calendar events and what is already
// accepted. Nothing is saved until you accept (owner, 15/12/2026). Deterministic and pure.
import { keyOf, addDays, fromKey, startOfDay } from './util.js';
import { busy, dayOf, kindOf, beyond } from './shifts.js';
import { setting, live } from './store.js';
import { shiftTitle } from './places.js';

export const weekStart = (d) => { const x = startOfDay(d); x.setDate(x.getDate() - x.getDay()); return x; };   // weeks run Sunday–Saturday
const PREF = {   // when each kind of goal is best placed (minutes after midnight), in order of preference
  study: [[1080, 1320], [420, 720], [720, 1080]],
  fitness: [[960, 1230], [420, 660], [660, 960]],
  social: [[1110, 1380], [720, 1110]],
  rest: [[780, 1020], [420, 1380]],
  habit: [[1140, 1320], [420, 720]],
  other: [[600, 1260]],
};
/** Free intervals on a day: waking hours minus busy time, events and blocks, each gap shrunk by 10 minutes on both sides. */
export function freeIntervals(taken) {
  const t = taken.filter((b) => b.end > b.start).sort((a, b) => a.start - b.start), out = []; let cur = 0;
  for (const b of t) { if (b.start > cur) out.push([cur, b.start]); cur = Math.max(cur, b.end); }
  if (cur < 1440) out.push([cur, 1440]);
  return out.map(([a, b]) => [a + 10, b - 10]).filter(([a, b]) => b - a >= 15);
}
function place(free, minutes, prefs, slot) {
  const order = slot === 'early' || slot === 'before' ? [[0, 780], ...prefs] : prefs;
  for (const [ps, pe] of [...order, [0, 1440]]) {
    for (const [a, b] of free) {
      const s = Math.max(a, ps), e = Math.min(b, pe);
      const start = Math.ceil(s / 15) * 15; if (start + minutes <= e) return [start, start + minutes];
    }
  }
  return null;
}
const cut = (free, s, e) => free.flatMap(([a, b]) => (e <= a || s >= b ? [[a, b]] : [[a, s - 10], [e + 10, b]])).filter(([a, b]) => b - a >= 15);

/**
 * input: { s (state), model (shifts), events: { date: [{start,end,title}] }, asks: [{app,date,title,minutes,slot}], from: Date, days, now }
 * → { days: { date: { kind, label, blocks: [suggestion], note } }, list: [suggestion] }
 */
export function plan({ s, model, events = {}, asks = [], from, days, now = new Date() }) {
  const set = { wake: setting(s, 'wake'), sleep: setting(s, 'sleep'), postNightWake: setting(s, 'postNightWake'), buffer: setting(s, 'buffer') };
  const shiftDayMax = setting(s, 'shiftDayMax'), horizon = days || setting(s, 'planDays');
  const goals = live(s, 'goals').filter((g) => !g.paused && +g.hoursPerWeek > 0).sort((a, b) => (b.hoursPerWeek - a.hoursPerWeek) || a.id.localeCompare(b.id));
  const blocks = live(s, 'blocks').filter((b) => b.status !== 'skipped');
  const start = startOfDay(from || now), out = { days: {}, list: [] };
  const dayKeys = Array.from({ length: horizon }, (_, i) => keyOf(addDays(start, i)));
  // per day: what's taken and how much is still allowed
  const state = {};
  for (const k of dayKeys) {
    const kind = kindOf(model, k), d = dayOf(model, k);
    const taken = [...busy(model, k, set), ...(events[k] || []).map((e) => ({ start: e.start, end: e.end })), ...blocks.filter((b) => b.date === k)];
    const pastCut = k === keyOf(now) ? [{ start: 0, end: now.getHours() * 60 + now.getMinutes() + 15 }] : [];
    const free = freeIntervals([...taken, ...pastCut]);
    const cap = kind === 'day' || kind === 'night' ? shiftDayMax : kind === 'postnight' ? 60 : kind === 'unknown' ? (beyond(model, k) ? 0 : 150) : 240;   // calm days: at most 4h planned on a day off
    const used = blocks.filter((b) => b.date === k).reduce((t, b) => t + (b.end - b.start), 0);
    state[k] = { kind, d, free, left: Math.max(0, cap - used) };
    out.days[k] = { kind, label: kind === 'day' || kind === 'night' ? shiftTitle(d) || 'shift' : kind === 'postnight' ? 'after a night: rest first' : kind === 'leave' ? d.label || 'leave' : kind === 'off' ? 'day off' : beyond(model, k) ? 'rota not loaded' : 'no shift info', blocks: [], note: kind === 'day' || kind === 'night' ? `Shift day: at most ${shiftDayMax} min planned` : kind === 'postnight' ? 'Nothing before the afternoon' : beyond(model, k) ? 'Send the new rota to Opus and this day fills in' : '' };
  }
  const add = (k, title, minutes, extra) => {
    const st = state[k]; if (!st || st.left < Math.min(minutes, 15)) return null;
    const m = Math.min(minutes, st.left), area = extra.area || 'other';
    const at = place(st.free, m, PREF[area] || PREF.other, extra.slot); if (!at) return null;
    const b = { id: `s-${k}-${extra.goalId || extra.app || 'x'}-${out.days[k].blocks.length}`, date: k, start: at[0], end: at[1], title, minutes: m, status: 'suggested', goalId: extra.goalId || '', app: extra.app || '', area, reason: extra.reason || '' };
    st.free = cut(st.free, at[0], at[1]); st.left -= m; out.days[k].blocks.push(b); out.list.push(b); return b;
  };
  // 1. what the apps ask for on a given day (a goal with the same app counts it)
  const askCredit = {};
  for (const a of asks.filter((x) => dayKeys.includes(x.date)).sort((x, y) => x.date.localeCompare(y.date) || x.app.localeCompare(y.app))) {
    const g = goals.find((x) => x.app && x.app === a.app);
    if (blocks.some((b) => b.date === a.date && (b.app === a.app || (g && b.goalId === g.id)))) continue;   // already accepted something for it
    const b = add(a.date, a.title, a.minutes, { app: a.app, goalId: g?.id, area: g?.area || 'other', slot: a.slot, reason: 'asked by the app' });
    if (b && g) askCredit[g.id] = (askCredit[g.id] || 0) + b.minutes;
  }
  // 2. weekly time goals: what's left this week, spread over the days left in the week (and next week's days in view)
  const weeks = [...new Set(dayKeys.map((k) => keyOf(weekStart(fromKey(k)))))];
  for (const w of weeks) {
    const wDays = dayKeys.filter((k) => keyOf(weekStart(fromKey(k))) === w), wEnd = keyOf(addDays(fromKey(w), 7));
    for (const g of goals) {
      const target = Math.round(+g.hoursPerWeek * 60);
      const have = blocks.filter((b) => b.goalId === g.id && b.date >= w && b.date < wEnd).reduce((t, b) => t + (b.end - b.start), 0) + (w === weeks[0] ? askCredit[g.id] || 0 : 0);
      const share = w === weeks[0] ? target : Math.round((target * wDays.length) / 7);   // a later week only partly in view gets its share
      let need = share - have; if (need < 15) continue;
      const minB = Math.max(15, +g.minBlock || 30), maxB = Math.max(minB, +g.maxBlock || 90);
      const ranked = [...wDays].sort((a, b) => (state[b].left - state[a].left) || a.localeCompare(b));
      for (let pass = 0; pass < 2 && need >= minB; pass++) {
        for (const k of ranked) {
          if (need < minB) break;
          if (out.days[k].blocks.some((b) => b.goalId === g.id) && (pass === 0 || g.area === 'fitness')) continue;   // one training session a day
          const daysLeft = Math.max(1, ranked.length), per = Math.min(maxB, Math.max(minB, Math.ceil(need / daysLeft / 15) * 15));
          const b = add(k, g.name, Math.min(per, need), { goalId: g.id, app: g.app, area: g.area, reason: `${Math.round(need / 6) / 10}h left this week` });
          if (b) need -= b.minutes;
        }
      }
    }
  }
  // two pieces of the same goal with only a breather between them are one block
  for (const k of dayKeys) {
    const l = out.days[k].blocks.sort((a, b) => a.start - b.start), max = (b) => Math.max(15, +goals.find((g) => g.id === b.goalId)?.maxBlock || 90);
    for (let i = 0; i < l.length - 1; i++) { const a = l[i], b = l[i + 1]; if (a.goalId && a.goalId === b.goalId && a.title === b.title && b.start - a.end <= 20 && a.minutes + b.minutes <= max(a) * 1.5) { a.end = a.start + a.minutes + b.minutes; a.minutes = a.end - a.start; l.splice(i + 1, 1); out.list.splice(out.list.indexOf(b), 1); i--; } }
  }
  out.list.sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  return out;
}
/** The first free slot of `minutes` on a day (evening first), for one-off items you plan from the inbox. null when the day is full. */
export function firstFree({ s, model, events = {}, date, minutes, now = new Date() }) {
  const set = { wake: setting(s, 'wake'), sleep: setting(s, 'sleep'), postNightWake: setting(s, 'postNightWake'), buffer: setting(s, 'buffer') };
  const taken = [...busy(model, date, set), ...(events[date] || []), ...live(s, 'blocks').filter((b) => b.date === date && b.status !== 'skipped')];
  if (date === keyOf(now)) taken.push({ start: 0, end: now.getHours() * 60 + now.getMinutes() + 15 });
  const at = place(freeIntervals(taken), minutes, [[1080, 1320], [600, 1080]], 'free');
  return at ? at[0] : null;
}
/** This week for one goal: done, accepted and suggested minutes, against the target. */
export function goalWeek(s, g, suggestions = [], now = new Date()) {
  const w = keyOf(weekStart(now)), e = keyOf(addDays(weekStart(now), 7)), today = keyOf(now);
  const mine = live(s, 'blocks').filter((b) => b.goalId === g.id && b.date >= w && b.date < e && b.status !== 'skipped');
  const done = mine.filter((b) => b.status === 'done' || b.date < today).reduce((t, b) => t + (b.end - b.start), 0);
  const acc = mine.filter((b) => b.status === 'accepted' && b.date >= today).reduce((t, b) => t + (b.end - b.start), 0);
  const sugg = suggestions.filter((b) => b.goalId === g.id && b.date >= w && b.date < e).reduce((t, b) => t + b.minutes, 0);
  return { target: Math.round(+g.hoursPerWeek * 60), done, acc, sugg };
}
