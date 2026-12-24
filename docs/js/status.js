// Reading what each app publishes in its status.json (HUB contract v2). Everything is outside input: strings are cut and shown
// as text, only https links survive, numbers are checked. `lines()` turns one app's status into the few lines Today shows.
import { str, num, isKey, keyOf, addDays, fromKey, daysBetween, dm } from './util.js';
import { byId } from './registry.js';
import { shiftTitle } from './places.js';
import { cleanDates } from './dates.js';

const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
const https = (u) => { const s = String(u || ''); return /^https:\/\/[^\s]+$/.test(s) ? s.slice(0, 400) : ''; };
/** Words from another app without its emoji: Citrus draws its own marks. */
const bare = (s) => String(s ?? '').replace(/(?!\d|[#*©®™])\p{Extended_Pictographic}[\ufe0f\u200d\u{1f3fb}-\u{1f3ff}]*|[\u{1f1e6}-\u{1f1ff}\ufe0f\u200d]/gu, '').replace(/ {2,}/g, ' ').trim();
const clear = (o, d = 0) => (typeof o === 'string' ? (/^https?:/.test(o) ? o : bare(o)) : !o || typeof o !== 'object' || d > 6 ? o : Array.isArray(o) ? o.map((x) => clear(x, d + 1)) : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'id' || k === 'url' || k === 'taken' ? v : clear(v, d + 1)])));
const TIME = /^\d{2}:\d{2}$/;

/** A status file → a clean object. Unknown fields are dropped; `extra` is kept raw but only read through the helpers below. */
export function clean(raw, folderApp = '') {
  if (!raw || typeof raw !== 'object') return null; raw = clear(raw);
  const app = str(raw.app, 30).toLowerCase() || folderApp;
  if (!/^[a-z][a-z0-9-]{0,29}$/.test(app)) return null;
  const metrics = arr(raw.metrics, 12).filter((m) => m && m.key && num(m.value) != null).map((m) => ({ key: str(m.key, 40), label: str(m.label || m.key, 50), value: +m.value, goal: num(m.goal), unit: str(m.unit, 14), date: isKey(m.date) ? m.date : '' }));
  const asks = arr(raw.asks, 14).filter((a) => a && isKey(a.date) && a.title).map((a) => ({ date: a.date, title: str(a.title, 80), minutes: Math.max(5, Math.min(240, Math.round(+a.minutes || 30))), slot: ['free', 'before', 'early', 'postnight', 'tough'].includes(a.slot) ? a.slot : 'free' }));
  const actions = arr(raw.actions, 8).filter((a) => a && a.id && a.label).map((a) => ({ id: str(a.id, 30), label: str(a.label, 50), url: https(a.url), minutes: Math.max(0, Math.min(240, Math.round(+a.minutes || 0))), ...(typeof a.icon === 'string' && a.icon.trim() ? { icon: str(a.icon.trim(), 20) } : {}) }));
  const inbox = arr(raw.inbox, 25).filter((i) => i && i.id && (i.title || i.text || i.type === 'posting' || i.type === 'swap')).map((i) => ({ id: str(i.id, 80), type: str(i.type, 12) || 'task', title: str(i.title || i.text, 140), text: str(i.text, 400), date: isKey(i.date) ? i.date : '', start: TIME.test(i.start || '') ? i.start : '', end: TIME.test(i.end || '') ? i.end : '', minutes: Math.max(0, Math.min(480, Math.round(+i.minutes || 0))), url: https(i.url), expires: isKey(i.expires) ? i.expires : '', raw: i }));
  return {
    app, title: str(raw.title, 40), color: /^#[0-9a-f]{3,8}$/i.test(raw.color || '') ? raw.color : '', url: https(raw.url), version: str(raw.version, 20),
    updatedAt: str(raw.updatedAt, 30), summary: str(raw.summary, 160),
    today: raw.today && isKey(raw.today.date) ? { date: raw.today.date, done: !!raw.today.done } : null,
    next: raw.next && raw.next.title ? { title: str(raw.next.title, 80), minutes: Math.max(0, Math.round(+raw.next.minutes || 0)) } : null,
    due: num(raw.due) != null ? Math.max(0, Math.min(99999, Math.round(+raw.due))) : null,
    estimatedMinutes: num(raw.estimatedMinutes), pending: arr(raw.pending, 10).map((p) => str(p, 90)).filter(Boolean),
    metrics, asks, actions, inbox, dates: cleanDates(raw.dates), byTag: !!raw.drive?.byTag,
    extra: raw.extra && typeof raw.extra === 'object' && !Array.isArray(raw.extra) ? raw.extra : {},
    _modified: str(raw._modified, 30),
  };
}
/** How old a status is (minutes); null when its time is unreadable. */
export function ageMin(st, now = Date.now()) { const t = Date.parse(st?.updatedAt || ''); return Number.isFinite(t) ? Math.max(0, Math.round((now - t) / 60000)) : null; }
/** Day-bound parts (today's meals, free tonight, tasks today…) only count on the day the status was written. */
export const fresh = (st, now = new Date()) => !st?.today?.date || st.today.date === keyOf(now);
/** An app not opened for three days: what it wrote about "today" is history, so nothing of it is shown as news. */
export const STALE_MIN = 3 * 1440;
export const isStale = (st, now = Date.now()) => { const a = ageMin(st, +now); return a == null || a > STALE_MIN; };
export const asksToday = (st, now = new Date()) => (st?.asks || []).filter((a) => a.date === keyOf(now));

const X = (st) => st?.extra || {};
const names = (list, n = 3) => list.slice(0, n).join(', ') + (list.length > n ? ` +${list.length - n}` : '');
// What each app contributes to Today: a few plain lines and how urgent it is (0–100). Unknown apps use the generic reader.
const READERS = {
  mandarin(st, now) {   // Opus
    const e = X(st), out = [], t = e.today || {}, tm = e.tomorrow || {};
    const say = (d, w) => d.kind === 'work' ? `${w}: ${str(shiftTitle(d), 40)}${d.start ? ` ${d.start}–${d.end}` : ''}` : d.kind === 'leave' ? `${w}: ${str(d.label || 'leave', 30)}` : d.kind === 'off' ? `${w}: off` : '';
    if (fresh(st, now)) { const a = say(t, 'Today'), b = say(tm, 'Tomorrow'); if (a) out.push(a); if (b) out.push(b); }
    const wh = num(e.weekTotalHours) ?? num(e.weekHours); if (wh != null) out.push(`${wh} hours of shifts this week`);   // overtime included
    return { lines: out, score: t.kind === 'work' ? 70 : 35 };
  },
  clementine(st, now) {   // Sudachi (people)
    const e = X(st), out = []; let score = 25;
    // counted from the date itself: "in 1 day" was true on the day Sudachi wrote it, not today. Today's and tomorrow's each get a line
    const bd = arr(e.birthdays, 8).filter((b) => b && b.name).map((b) => ({ ...b, n: isKey(b.date) ? daysBetween(now, fromKey(b.date)) : +b.inDays }));
    for (const [n, w] of [[0, 'today'], [1, 'tomorrow']]) { const on = bd.filter((b) => b.n === n), other = (b) => b.label && !/birthday/i.test(b.label); if (!on.length) continue;
      const b1 = on.filter((b) => !other(b)); if (b1.length) out.push(`Birthday ${w}: ${names(b1.map((b) => str(b.name, 30)))}`); for (const b of on.filter(other)) out.push(`${str(b.label, 30)} ${w}: ${str(b.name, 30)}`); score = 80; }
    if (fresh(st, now)) { const ft = arr(e.freeTonight, 8).filter((f) => f && f.name); if (ft.length) { out.push(`Free tonight: ${names(ft.map((f) => str(f.name, 20)))}`); score = Math.max(score, 45); } }
    if (fresh(st, now) && e.hello?.name) { out.push(`Say hi to ${str(e.hello.name, 24)}${e.hello.why ? `: ${str(e.hello.why, 60)}` : ''}`); score = Math.max(score, 42); }
    return { lines: out, score };
  },
  calamansi(st) {   // Broom
    const e = X(st), out = []; const due = arr(e.chores, 8).filter((c) => c && c.title && (+c.late > 0 || /today|now|overdue/i.test(c.status || '')));
    if (due.length) out.push(`Chores: ${names(due.map((c) => str(c.title, 30)))}`);
    const bills = arr(e.bills, 5).filter((b) => b && b.title && isKey(b.due) && daysBetween(new Date(), fromKey(b.due)) <= 3);
    if (bills.length) out.push(`Bills due: ${names(bills.map((b) => `${str(b.title, 24)} ${dm(b.due)}`))}`);
    const need = arr(e.supplies?.need, 6).map((x) => str(x?.name || x, 20)).filter(Boolean); if (need.length) out.push(`Running low: ${names(need)}`);
    return { lines: out, score: due.some((c) => +c.late > 0) ? 72 : due.length || bills.length ? 50 : 15 };
  },
  zest(st, now) {
    const e = X(st), out = [];
    if (fresh(st, now)) {
      const ml = arr(e.meals?.today, 6).filter((m) => m && m.title && !m.done); if (ml.length) out.push(`Meals: ${ml.slice(0, 3).map((m) => `${str(m.label, 12)} ${str(m.title, 30)}`).join(' · ')}`);
      const n = e.nutrition?.today; if (n && +n.goal?.protein) +n.protein > 0 && out.push(`Protein ${Math.round(+n.protein)} g of ${Math.round(+n.goal.protein)}`);
    }
    const fr = arr(e.fridge, 5).filter((f) => f && f.name && num(f.days) != null && +f.days <= 1); if (fr.length) out.push(`Use first: ${names(fr.map((f) => str(f.name, 20)))}`);
    if (+e.shopping?.open) out.push(`Shopping: ${+e.shopping.open} on the list`);
    return { lines: out, score: fr.length ? 55 : out.length ? 40 : 10 };
  },
  autolime(st, now) {   // Vehicular
    const e = X(st), out = [], k = keyOf(now), k1 = keyOf(addDays(now, 1)); let score = 15;
    if (isKey(e.plan?.date) && (e.plan.date === k || e.plan.date === k1)) { out.push(`Car service ${e.plan.date === k ? 'today' : 'tomorrow'}`); score = 75; }
    const tr = e.trip; if (tr && isKey(tr.date)) { const end = isKey(tr.end) ? tr.end : tr.date; const d = daysBetween(now, fromKey(tr.date)); if (k >= tr.date && k <= end) { out.push(`${str(tr.name, 40) || 'Road trip'}: day ${daysBetween(fromKey(tr.date), now) + 1} of ${daysBetween(fromKey(tr.date), fromKey(end)) + 1}`); score = Math.max(score, 60); } else if (d > 0 && d <= 3) out.push(`${str(tr.name, 40) || 'Road trip'} in ${d} day${d === 1 ? '' : 's'}`); }
    for (const p of arr(e.papers, 8)) { if (!p || !isKey(p.date)) continue; const d = daysBetween(now, fromKey(p.date)); if (d <= 14) { out.push(`${str(p.kind, 16).replace(/^./, (c) => c.toUpperCase())} ${d < 0 ? `expired ${-d} d ago` : d === 0 ? 'expires today' : `in ${d} d`}`); score = Math.max(score, d <= 0 ? 85 : 50); } }
    return { lines: out.slice(0, 3), score };
  },
  bergamot(st, now) {
    const e = X(st), out = []; if (!fresh(st, now)) return { lines: [], score: 10 };
    const t = e.tasks || {}; const top = arr(t.top, 5).map((x) => str(x?.title || x, 40)).filter(Boolean);
    if (+t.today || +t.overdue) out.push(`Tasks: ${top.length ? names(top) : `${+t.today || 0} today`}${+t.overdue ? ` · ${t.overdue} overdue` : ''}`);
    const hb = e.habits || {}; if (+hb.due) out.push(`Habits ${+hb.done || 0}/${+hb.due}${arr(hb.pending, 5).length ? ` · left: ${names(arr(hb.pending, 5).map((x) => str(x, 20)))}` : ''}`);
    if (e.journaledToday === false) out.push('Not journaled yet today');
    return { lines: out, score: +t.overdue ? 60 : out.length ? 40 : 10 };
  },
  sudachi(st, now) {   // MyLibrary
    const e = X(st), out = []; const pick = e.pick; if (fresh(st, now) && pick?.title) out.push(`Pick for today: ${str(pick.title, 50)}${+pick.minutes ? ` (${Math.round(+pick.minutes)} min)` : ''}`);
    const nowOn = arr(e.now, 3).filter((x) => x && x.title); if (nowOn.length) out.push(`On: ${nowOn.map((x) => `${str(x.title, 30)}${+x.total ? ` ${+x.progress || 0}/${+x.total}` : ''}`).join(' · ')}`);
    return { lines: out, score: 15 };
  },
  yuzu(st) {   // where you are in a level, never what is due
    const out = arr(X(st).levels, 6).filter((l) => l && l.title && l.current).map((l) => { const c = arr(l.levels, 9).find((x) => x?.level === l.current), n = +c?.started || 0, all = +c?.lines || 0; return `${str(l.title, 40)}: ${str(l.current, 6)}${n > 0 && all ? `, ${n.toLocaleString('en')} of ${all.toLocaleString('en')} lines met` : ''}`; }).slice(0, 2);
    return { lines: out.length ? out : ['Your cards are ready when you are'], score: 28 };
  },
};
function generic(st, now) {
  const out = [];
  const a = asksToday(st, now); if (a.length) out.push(a.map((x) => `${x.title} (${x.minutes} min)`).slice(0, 2).join(' · '));
  else if (st.next?.title) out.push(`${st.next.title}${st.next.minutes ? ` (${st.next.minutes} min)` : ''}`);
  else if (st.summary && !/^(nothing|no |0 )/i.test(st.summary)) out.push(st.summary);
  if (st.pending.length) out.push(st.pending.slice(0, 2).join(' · '));
  return { lines: out, score: a.length ? 45 : st.pending.length ? 30 : 10 };
}
/** Today's lines for one app: [{lines, score, minutes}] — never more than 3 lines. */
export function lines(st, now = new Date()) {
  if (!st) return { lines: [], score: 0, minutes: 0 };
  if (isStale(st, now)) {   // only what is still true: its dates in the next two weeks
    const k = keyOf(now), to = keyOf(addDays(now, 14)), near = (st.dates || []).filter((d) => d.date >= k && d.date <= to).slice(0, 3);
    const l = near.map((d) => { const n = daysBetween(now, fromKey(d.date)); return `${d.title} ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`}`; });
    const first = near[0] ? daysBetween(now, fromKey(near[0].date)) : 99;
    return { lines: l, score: first <= 1 ? 80 : first <= 7 ? 55 : l.length ? 30 : 0, minutes: 0, stale: true };
  }
  const r = (READERS[st.app] || generic)(st, now);
  if (READERS[st.app] && !r.lines.length) Object.assign(r, generic(st, now), { score: Math.min(r.score, generic(st, now).score) });
  const minutes = asksToday(st, now).reduce((t, a) => t + a.minutes, 0) || (fresh(st, now) && !st.today?.done ? (st.next?.minutes || 0) : 0);
  return { lines: r.lines.slice(0, 3), score: r.score, minutes };
}
/** A second way in that an app names itself (extra.also): shown small beside Open until the app drops it. */
export function also(st) { const a = st?.extra?.also, url = https(a?.url); return url && /^https:\/\/claude\.ai\//.test(url) ? { label: str(a.label, 40) || 'The other version', url } : null; }
/** Name, colour and logo, from the registry first (so renamed apps show their new names), then the status. */
export function meta(app, st) {
  const a = byId(app);
  return { id: app, name: a?.name || st?.title || app, color: a?.color || st?.color || '#9aa0b1', icon: String(a?.name || st?.title || app || '·').charAt(0).toUpperCase(), logo: a?.logo || '' };
}
