// The windows of Today (3.10): what each can say, small and large. The page itself (moving, sizing, adding) is windows.js, which knows nothing
// about Citrus. Everything here is read from what Citrus already holds: your own days and goals, Mind, and what each app published.
// An app not opened for three days says nothing here either, and Broom's chores stay in Broom (owner, 24/12/2026).
import { h, svg, keyOf, addDays, fromKey, daysBetween, dm, hm, fmtDur, relDay, str, isKey, DAY_NAMES, DAY_SHORT } from './util.js';
import { rt, model, dayFrame } from './sync.js';
import * as ST from './store.js';
import * as SS from './status.js';
import * as SH from './shifts.js';
import * as PL from './places.js';
import * as DT from './dates.js';
import * as DE from './germany.js';
import * as INB from './inbox.js';
import * as O from './outbox.js';
import * as MN from './money.js';
import * as MO from './more.js';
import * as MIND from './ui-mind.js';
import { germanWeek } from './insights.js';
import { weekStart } from './planner.js';
import { familyApps } from './registry.js';
import { appLogo } from './logo.js';
import { ico, art, withArt } from './icons.js';
import { card, title, btn, sheet, openApp } from './ui.js';
import { boxBar, trayCard } from './ui-box.js';
import { hero, appsCard, datesCard, inboxCard, acrossCard, reviewsCard, germanyCard } from './ui-today.js';
import { dayCard, dayList, tomorrowLines } from './ui-day.js';
import { roadCard, roadNow, germanyView, moneyCard, moneySheet, patternsCard, typedSheet } from './ui-road.js';
import { daysWindow, goalsWindow } from './ui-plan.js';
import { renderApps } from './ui-apps.js';

const go = (where) => () => document.dispatchEvent(new CustomEvent('citrus:go', { detail: where }));
const arr = (v, n = 8) => (Array.isArray(v) ? v.slice(0, n) : []), one = (n, w, many = `${w}s`) => `${n} ${n === 1 ? w : many}`;
/** What an app wrote, only while it is news; day: only when it was written today. */
const say = (id, now, day = false) => { const st = rt.statuses[id]; return st && !SS.isStale(st, now) && (!day || SS.fresh(st, now)) ? st : null; };
const X = (id, now, day) => say(id, now, day)?.extra || {};
const act = (id, re) => (rt.statuses[id]?.actions || []).find((a) => re.test(a.id))?.url || '';
const logo = (id) => appLogo(SS.meta(id, rt.statuses[id]), 18), metric = (id, key, now) => { const st = say(id, now); return (st?.metrics || []).find((m) => m.key === key && (!m.date || m.date >= keyOf(weekStart(now)))) || null; };
/** A ring that fills up; without a goal it is only the number beside it. */
export function ring(v, goal, color = 'var(--seg3)') {
  const r = 19, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, goal > 0 ? v / goal : 0));
  return h('span', { class: 'wt-ring' }, svg('svg', { viewBox: '0 0 46 46', 'aria-hidden': 'true' }, svg('circle', { cx: 23, cy: 23, r, fill: 'none', stroke: 'var(--line)', 'stroke-width': 6 }), p ? svg('circle', { cx: 23, cy: 23, r, fill: 'none', stroke: color, 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-dasharray': `${c * p} ${c}`, transform: 'rotate(-90 23 23)' }) : null));
}
// ───────── pure: small answers from the days Opus gave
/** The next day off from tomorrow on → { k, days, run, free: today is one }; { until } when the rota ends first; null without a rota. */
export function nextOff(m, now) {
  const kind = (i) => SH.dayOf(m, keyOf(addDays(now, i))).kind, free = (i) => ['off', 'leave'].includes(kind(i)), today = free(0);
  for (let i = 1; i <= 62; i++) { if (kind(i) === 'unknown') return i > 1 ? { until: keyOf(addDays(now, i - 1)), free: today } : null; if (free(i)) { let run = 1; while (run < 30 && free(i + run)) run++; return { k: keyOf(addDays(now, i)), days: i, run, free: today }; } }
  return null;
}
/** Shifts and hours from Sunday to Saturday, and how many of them are still ahead. */
export function weekWork(m, now) {
  const from = weekStart(now), t = keyOf(now); let n = 0, min = 0, left = 0;
  for (let i = 0; i < 7; i++) { const k = keyOf(addDays(from, i)), d = SH.dayOf(m, k); if (d.kind !== 'work') continue; n++; if (k > t) left++; const hrs = SH.hoursOf(d); if (hrs) min += hrs.end - hrs.start; }
  return { n, hours: Math.round(min / 60), left };
}
const typed = () => MO.list(rt.more, 'money').filter((x) => !x.gone);
const ahead = (now, days = 400) => DT.upcoming(rt.statuses, now, days);
const openDate = (d) => () => (d.app === 'citrus' ? typedSheet(d.id) : openApp(d.app, d.url));
const allDates = (now) => { const l = ahead(now), own = MN.ahead(rt.statuses, typed(), now, 400).filter((d) => d.app === 'citrus'); return [...l, ...own].sort((a, b) => a.date.localeCompare(b.date)); };
const birthdays = (now) => arr(X('clementine', now).birthdays).filter((b) => b && b.name && isKey(b.date)).map((b) => ({ ...b, name: str(b.name, 40), n: daysBetween(now, fromKey(b.date)) })).filter((b) => b.n >= 0).sort((a, b) => a.n - b.n);
const inN = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
const list = (name, icon, rows, ...foot) => card({}, title(name), h('ul', { class: 'lines' }, ...rows.map((r) => h('li', {}, r))), foot.length ? h('div', { class: 'row wrap acts' }, ...foot) : null);

/** One app: its first line small, all it says and its shortcuts large. Broom is named without its chores. */
function appWindow(a) {
  const lines = (now) => { const st = rt.statuses[a.id]; if (!st) return []; const l = [...(a.id === 'mandarin' && SS.isStale(st, now) ? [] : SS.lines(st, now).lines), ...(SS.isStale(st, now) ? [] : (st.pending || []).slice(0, 2))]; return [...new Set(a.id === 'calamansi' ? l.filter((x) => !/^chores/i.test(x) && !arr(st.extra?.chores).some((c) => c?.title && x.includes(str(c.title, 30)))) : l)]; };
  return { id: `app-${a.id}`, name: a.name, about: a.id === 'calamansi' ? 'Supplies, bills and repairs' : a.blurb, group: 'One app', sizes: ['s', 'm'],
    tile: (now) => { if (!rt.statuses[a.id]) return null; const l = lines(now)[0] || ''; return { big: l || a.name, sub: l ? '' : 'Open', icon: logo(a.id), run: () => openApp(a.id) }; },
    full: (now) => { const st = rt.statuses[a.id]; if (!st) return null; const l = lines(now); return card({ class: 'wn-app', style: { '--c': SS.meta(a.id, st).color } }, h('div', { class: 'card-h' }, h('h2', { class: 'row' }, appLogo(SS.meta(a.id, st), 26), a.name), btn('Open', () => openApp(a.id), 'sm')), l.length ? h('ul', { class: 'lines' }, ...l.map((x) => h('li', {}, x))) : h('p', { class: 'small dim' }, a.id === 'calamansi' ? 'Nothing to buy or pay now.' : a.blurb), st.actions?.length ? h('div', { class: 'row wrap acts' }, ...st.actions.slice(0, 4).map((x) => btn(withArt(x.icon, x.label), () => openApp(a.id, x.url), 'sm ghost'))) : null); } };
}

/** What still has to show when its window is not on the page. */
export function always() { return DE.offer(rt.s) ? [{ text: 'Your goal is Germany now: change your weekly goals?', run: () => { const c = germanyCard(); if (c) sheet('Your goals', [c]); } }] : []; }
export function todayWindows(rerender) {
  const day = 'Your day', learn = 'Learning', people = 'People', home = 'Food, home and body', mind = 'Mind', num = 'Numbers';
  return [
    { id: 'now', name: 'Now and next', about: 'Your shift or your day off, with the day as a circle', group: day,
      tile: (now) => { const m = model(), f = SH.focus(m, now), t = SH.dayOf(m, keyOf(now)), d = f.when === 'tail' || f.when === 'tomorrow' ? f.day : t; if (!d || d.kind === 'unknown') return null; const off = d.kind !== 'work', when = f.when === 'tomorrow' ? 'Tomorrow' : f.when === 'tail' ? 'Until ' + hm(f.endsAt) : 'Today'; return { label: when, big: off ? (d.kind === 'leave' ? 'Leave' : 'Day off') : SH.shiftTitle(d), sub: !off && d.start != null ? `${hm(d.start)} to ${hm(d.end)}` : '', side: off ? null : h('span', { class: 'wt-ic' }, PL.placeIcon(d, 34)), run: () => openApp('mandarin') }; },
      full: (now) => hero(now) },
    { id: 'box', name: 'Type or search', about: 'The box: one line for anything', group: day, sizes: ['m', 'w'], full: () => boxBar() },
    { id: 'plan', name: 'Your day', about: 'What comes next, worked out round your shift', group: day,
      tile: (now) => { const k = keyOf(now), mm = now.getHours() * 60 + now.getMinutes(), r = dayList(k, now).rows.find((x) => x.of !== 'free' && x.end > mm && x.b?.status !== 'done'); return r ? { label: r.start <= mm ? 'Now' : `At ${hm(r.start)}`, big: r.title, sub: r.start <= mm ? `until ${hm(r.end)}` : fmtDur(r.end - r.start), run: go('plan') } : null; }, full: (now) => dayCard(now) },
    { id: 'tomorrow', name: 'Tomorrow', about: 'The shift, when to leave and when to sleep', group: day, smart: (now) => (now.getHours() >= 20 ? 1 : 0),
      tile: (now) => { const m = model(), k = keyOf(addDays(now, 1)), d = SH.dayOf(m, k); if (d.kind === 'unknown') return null; const w = d.kind === 'work'; return { big: w ? SH.shiftTitle(d) : d.kind === 'leave' ? 'Leave' : 'Day off', sub: w && d.start != null ? `${hm(d.start)}, leave at ${hm(d.start - (ST.setting(rt.s, 'buffer') ?? 45))}` : '', side: w ? h('span', { class: 'wt-ic' }, PL.placeIcon(d, 34)) : null, run: go('plan') }; },
      full: (now) => { const l = tomorrowLines(now); return l.length ? card({}, title('Tomorrow'), ...l.map((t) => h('p', { class: 'small' }, t))) : null; } },
    { id: 'days', name: 'The next days', about: 'Seven days, side by side when it has the whole width', group: day, sizes: ['m', 'w', 'x'], full: (now, set, size) => daysWindow(now, size) },
    { id: 'off', name: 'Next day off', about: 'How many days until you are free, and for how long', group: day,
      tile: (now) => { const x = nextOff(model(), now); if (!x) return null; if (!x.k) return { big: 'Not yet known', sub: `The rota ends ${dm(x.until)}`, run: () => openApp('mandarin') }; return { label: x.free ? 'Next day off after today' : 'Next day off', big: x.days === 1 ? 'Tomorrow' : DAY_NAMES[fromKey(x.k).getDay()], sub: [x.days > 1 ? `in ${x.days} days` : '', x.run > 1 ? `${x.run} in a row` : ''].filter(Boolean).join(', '), run: go('plan') }; } },
    { id: 'sleep', name: 'Sleep', about: 'When to go to bed for tomorrow', group: day, tile: (now) => { const b = dayFrame(keyOf(now)).bed; return b ? { big: hm(b.start), sub: `gives you ${fmtDur(Math.round(b.minutes / 15) * 15)}`, icon: ico('sleep', 16), run: go('plan') } : null; } },
    { id: 'dates', name: 'Coming up', about: 'Birthdays, bills, papers and other dates from your apps', group: day, smart: (now) => (ahead(now, 1).length ? 2 : 0),
      urgent: (now) => allDates(now).filter((d) => d.date <= keyOf(addDays(now, 1))).slice(0, 4).map((d) => ({ text: `${d.title} ${DT.inDays(d.date, now)}`, run: openDate(d) })),
      tile: (now) => { const d = allDates(now)[0]; return d ? { big: d.title, sub: DT.inDays(d.date, now), icon: d.app === 'citrus' ? ico('date', 16) : logo(d.app), run: openDate(d) } : null; }, full: (now) => datesCard(now) },
    { id: 'count', name: 'Days until', about: 'Counts down to one date you choose', group: day, set: [{ id: 'what', label: 'Which date', one: (() => { const l = allDates(new Date()).filter((d) => d.date > keyOf(new Date())).slice(0, 14).map((d) => [`${d.app}:${d.id || d.key}`.slice(0, 80), `${d.title}, ${dm(d.date)}`]), a = ST.live(rt.s, 'aims').filter((x) => isKey(x.deadline) && x.deadline > keyOf(new Date())).map((x) => [`aim:${x.id}`, x.title]); return [...l, ...a].length ? [...l, ...a] : [['', 'Nothing with a date yet']]; })() }],
      tile: (now, set) => { const a = set.what?.startsWith('aim:') ? rt.s.aims[set.what.slice(4)] : null, d = a ? { title: a.title, date: a.deadline } : allDates(now).find((x) => `${x.app}:${x.id || x.key}`.slice(0, 80) === set.what); if (!d) return null; const n = daysBetween(now, fromKey(d.date)); return { label: d.title, big: one(n, 'day'), sub: dm(d.date), run: a ? go('aims') : openDate(d) }; } },
    { id: 'inbox', name: 'Sent to you', about: 'What your apps ask you to do or keep', group: day, tile: (now) => { const l = INB.pending(rt.s, rt.statuses, now); return l.length ? { big: String(l.length), sub: l[0].item.title || 'waiting', run: go('apps') } : null; }, full: () => inboxCard() },
    { id: 'tray', name: 'From your box', about: 'Things you typed that still need a choice', group: day, smart: () => (O.tray(rt.more, rt.statuses).length ? 3 : 0), urgent: () => { const n = O.tray(rt.more, rt.statuses).length; return n ? [{ text: `${one(n, 'thing')} from your box ${n === 1 ? 'needs' : 'need'} a choice`, run: () => { const c = trayCard(); if (c) sheet('From your box', [c]); } }] : []; }, sizes: ['m', 'w'], full: () => trayCard() },
    { id: 'apps', name: 'From your apps', about: 'One line from each app that has news', group: day, sizes: ['m', 'w'], full: (now) => appsCard(now) },

    { id: 'road', name: 'The road to Germany', about: 'Hours of German, your level and the next step', group: learn,
      tile: (now) => { const x = roadNow(now); return x.level ? { label: `The road to ${x.level.id}`, big: x.week < 1 ? `${Math.round(x.week * 60)} min` : `${Math.round(x.week * 2) / 2} h`, sub: 'of German this week', side: ring(x.level.part, 1, 'var(--seg7)'), run: go('germany') } : null; }, full: (now, set, size) => (size === 'w' ? germanyView(now)[0].el : roadCard(now, true)) },
    { id: 'step', name: 'The next step', about: 'What comes next on the way to a post in Germany', group: learn, tile: (now) => { const n = roadNow(now).next; return n ? { big: n.t, sub: n.why || '', run: go('germany') } : null; } },
    { id: 'level', name: 'Your German level', about: 'Where you are in the story deck in Yuzu', group: learn, tile: (now) => { const d = roadNow(now).decks[0], c = d?.levels.find((l) => l.level === d.current); return c ? { label: d.title, big: d.current, sub: `${c.started.toLocaleString('en')} of ${c.lines.toLocaleString('en')} lines met`, icon: logo('yuzu'), side: ring(c.met, 1, 'var(--seg2)'), run: () => openApp('yuzu', act('yuzu', /review/)) } : null; } },
    { id: 'goals', name: 'Your weekly goals', about: 'Done and planned hours for each goal', group: learn, tile: (now) => { const g = ST.live(rt.s, 'goals').find((x) => !x.paused && /german|deutsch/i.test(x.name)); if (!g) return null; const t = germanWeek(rt.s, keyOf(weekStart(now))).total; return { label: g.name, big: t ? fmtDur(t) : `${g.hoursPerWeek} h`, sub: t ? `this week, you wish for ${g.hoursPerWeek} h` : 'is what you wish for this week', side: t ? ring(t, g.hoursPerWeek * 60, 'var(--seg7)') : null, run: go('week') }; }, full: (now) => goalsWindow(now) },
    { id: 'aim', name: 'Your aim', about: 'The next milestone of your first aim', group: learn, tile: () => { const a = ST.live(rt.s, 'aims').filter((x) => x.status !== 'done').sort((x, y) => (x.deadline || '9').localeCompare(y.deadline || '9'))[0]; if (!a) return null; const ms = a.milestones || [], done = ms.filter((m) => m.done).length, nx = ms.find((m) => !m.done); return { label: a.title, big: nx?.title || a.title, sub: ms.length ? `${done} of ${ms.length} reached` : '', run: go('aims') }; } },
    { id: 'pick', name: 'Pick for today', about: 'What MyLibrary would watch or read now', group: learn, tile: (now) => { const p = X('sudachi', now, true).pick; return p?.title ? { big: str(p.title, 60), sub: [+p.minutes ? `${Math.round(+p.minutes)} min` : '', str(p.why, 50)].filter(Boolean).join(', '), icon: logo('sudachi'), run: () => openApp('sudachi') } : null; } },
    { id: 'shelf', name: 'What you are in the middle of', about: 'Books, shows and games you have started', group: learn, tile: (now) => { const l = arr(X('sudachi', now).now, 6).filter((x) => x?.title), x = l[0]; return x ? { label: 'In the middle of', big: str(x.title, 60), sub: +x.total ? `${+x.progress || 0} of ${+x.total}` : '', icon: logo('sudachi'), side: +x.total ? ring(+x.progress || 0, +x.total, 'var(--seg3)') : null, run: () => openApp('sudachi', act('sudachi', /log/)) } : null; }, lines: (now) => arr(X('sudachi', now).now, 6).filter((x) => x?.title).slice(1, 4).map((x) => `${str(x.title, 50)}${+x.total ? `, ${+x.progress || 0} of ${+x.total}` : ''}`) },

    { id: 'birthday', name: 'Next birthday', about: 'Who is next, from Sudachi', group: people, by: ['dates'], smart: (now) => (birthdays(now)[0]?.n === 0 ? 2 : 0), tile: (now) => { const b = birthdays(now)[0]; return b ? { big: b.name, sub: b.n < 2 ? inN(b.n) : `${inN(b.n)}, ${dm(b.date)}`, icon: logo('clementine'), run: () => openApp('clementine') } : null; }, lines: (now) => birthdays(now).slice(1, 4).map((b) => `${b.name}, ${dm(b.date)}`) },
    { id: 'free', name: 'Free tonight', about: 'Friends who are off this evening', group: people, tile: (now) => { const l = arr(X('clementine', now, true).freeTonight).filter((f) => f?.name); return l.length ? { big: l.slice(0, 2).map((f) => str(f.name, 24)).join(', '), sub: l.length > 2 ? `and ${l.length - 2} more` : l[0].from ? `from ${str(l[0].from, 5)}` : '', icon: logo('clementine'), run: () => openApp('clementine', act('clementine', /invite/)) } : null; }, lines: (now) => arr(X('clementine', now, true).freeTonight).filter((f) => f?.name).map((f) => `${str(f.name, 24)}${f.from ? `, ${str(f.from, 5)}${f.to ? ` to ${str(f.to, 5)}` : ''}` : ''}`) },
    { id: 'hello', name: 'Say hi', about: 'One person to write to, and why', group: people, tile: (now) => { const x = X('clementine', now, true).hello; return x?.name ? { label: 'Say hi to', big: str(x.name, 30), sub: str(x.why, 70), icon: logo('clementine'), run: () => openApp('clementine') } : null; } },
    { id: 'plans', name: 'Plans with people', about: 'Your next meet-ups', group: people, tile: (now) => { const l = arr(X('clementine', now).upcoming).filter((o) => o && isKey(o.date) && o.date >= keyOf(now)), x = l[0]; return x ? { big: str(x.what, 50) || 'Meet-up', sub: [`${relDay(x.date, now)}${x.start ? ` ${str(x.start, 5)}` : ''}`, arr(x.who, 3).map((w) => str(w, 20)).join(', ') || str(x.who, 50)].filter(Boolean).join(', '), icon: logo('clementine'), run: () => openApp('clementine') } : null; }, lines: (now) => arr(X('clementine', now).upcoming).filter((o) => o && isKey(o.date) && o.date >= keyOf(now)).slice(1, 4).map((o) => `${str(o.what, 40) || 'Meet-up'}, ${relDay(o.date, now)}`) },

    { id: 'meals', name: 'Meals today', about: 'What you planned to eat, from Zest', group: home, tile: (now) => { const l = arr(X('zest', now, true).meals?.today).filter((m) => m?.title && !m.done), x = l[0]; return x ? { label: str(x.label, 20) || 'Next meal', big: str(x.title, 50), sub: l.length > 1 ? `and ${one(l.length - 1, 'more meal')}` : '', icon: logo('zest'), run: () => openApp('zest', act('zest', /eat|meal/)) } : null; }, lines: (now) => arr(X('zest', now, true).meals?.today).filter((m) => m?.title && !m.done).slice(1).map((m) => `${str(m.label, 20)}: ${str(m.title, 50)}`) },
    { id: 'shop', name: 'Shopping list', about: 'What is on the list in Zest', group: home, tile: (now) => { const x = X('zest', now).shopping, n = +x?.open || 0; return n ? { big: one(n, 'thing'), sub: arr(x.items, 3).map((i) => str(i, 20)).join(', '), icon: logo('zest'), run: () => openApp('zest') } : null; }, lines: (now) => arr(X('zest', now).shopping?.items, 8).map((i) => str(i, 40)) },
    { id: 'fridge', name: 'Use first', about: 'What will not keep much longer', group: home, tile: (now) => { const l = arr(X('zest', now).fridge).filter((f) => f?.name && Number.isFinite(+f.days)), x = l[0]; return x ? { big: str(x.name, 40), sub: +x.days < 0 ? 'past its day' : `good ${+x.days === 0 ? 'until today' : `for ${one(+x.days, 'day')}`}`, icon: logo('zest'), run: () => openApp('zest', act('zest', /eat/)) } : null; }, lines: (now) => arr(X('zest', now).fridge).filter((f) => f?.name).slice(1, 5).map((f) => str(f.name, 40)) },
    { id: 'low', name: 'Running low', about: 'Things for the flat to buy, from Broom', group: home, tile: (now) => { const l = arr(X('calamansi', now).supplies?.need, 12).map((x) => str(x?.name || x, 30)).filter(Boolean); return l.length ? { big: l[0], sub: l.length > 1 ? `and ${l.length - 1} more` : '', icon: logo('calamansi'), run: () => openApp('calamansi') } : null; }, lines: (now) => arr(X('calamansi', now).supplies?.need, 12).map((x) => str(x?.name || x, 30)).filter(Boolean).slice(1, 6) },
    { id: 'train', name: 'Training', about: 'Your sessions this week and what is next', group: home, tile: (now) => { const m = metric('orange', 'sessions-week', now), st = say('orange', now); if (!st) return null; return m ? { label: st.next?.title ? `Next: ${st.next.title}` : 'Training', big: one(m.value, 'session'), sub: 'this week', icon: logo('orange'), side: m.value && m.goal ? ring(m.value, m.goal, 'var(--seg2)') : null, run: () => openApp('orange', act('orange', /train/)) } : st.next?.title ? { big: st.next.title, sub: st.next.minutes ? `${st.next.minutes} min` : '', icon: logo('orange'), run: () => openApp('orange', act('orange', /train/)) } : null; } },
    { id: 'car', name: 'The car', about: 'The next service, trip or paper', group: home, tile: (now) => { const d = ahead(now).find((x) => x.app === 'autolime'); return d ? { big: d.title, sub: DT.inDays(d.date, now), icon: logo('autolime'), run: openDate(d) } : null; }, lines: (now) => ahead(now).filter((x) => x.app === 'autolime').slice(1, 4).map((d) => `${d.title}, ${dm(d.date)}`) },

    { id: 'write', name: 'Write', about: 'One press and you write in the journal', group: mind, tile: () => ({ big: 'Write a line', sub: 'in your journal', icon: ico('journal', 16), run: () => MIND.write() }) },
    { id: 'page', name: 'Today’s page', about: 'The question of the day and your page', group: mind, sizes: ['m', 'w'], full: (now) => MIND.oneCard('page', now) },
    { id: 'tasks', name: 'Tasks', about: 'What is due, and a line to add one', group: mind, tile: (now) => { const b = MIND.taskState(now), l = [...b.late, ...b.today], x = l[0] || b.soon[0]; return x ? { label: l.length ? (l.length > 1 ? `Tasks, ${l.length} for today` : 'A task for today') : 'Next task', big: x.title, sub: l.length ? '' : relDay(x.due, now), icon: ico('task', 16), run: () => { MIND.setPart('tasks'); go('mind')(); } } : null; }, full: (now) => MIND.oneCard('tasks', now) },
    { id: 'habits', name: 'Habits', about: 'Today’s habits, one press each', group: mind, tile: (now) => { const t = MIND.habitState(now); return t.due.length ? { big: t.pending.length ? t.pending[0].name : 'All done', sub: `${t.done.length} of ${t.due.length} today`, side: ring(t.done.length, t.due.length, 'var(--seg4)'), run: () => { MIND.setPart('habits'); go('mind')(); } } : null; }, full: (now) => MIND.oneCard('habits', now) },
    { id: 'rate', name: 'How today felt', about: 'One flower for the day, from the afternoon on', group: mind, sizes: ['m', 'w'], smart: (now) => (now.getHours() >= 20 && !MIND.dayFelt(keyOf(now)) ? 1 : 0), full: (now) => MIND.oneCard('rate', now) },
    { id: 'felt', name: 'How the week felt', about: 'The flowers of the last seven days', group: mind, sizes: ['m', 'w'], full: (now) => { const l = Array.from({ length: 7 }, (_, i) => addDays(now, i - 6)).map((d) => [d, MIND.dayFelt(keyOf(d))]); return l.some((x) => x[1]) ? card({}, title('How the week felt'), h('div', { class: 'wn-felt' }, ...l.map(([d, r]) => h('span', {}, r ? art(`mood-${r.score}`, 32, `${r.score} of 5`) : h('i', {}), h('small', {}, DAY_SHORT[d.getDay()]))))) : null; } },
    { id: 'onthisday', name: 'On this day', about: 'What you wrote on this day before', group: mind, sizes: ['m', 'w'], full: (now) => MIND.oneCard('onthisday', now) },
    { id: 'pinned', name: 'Pinned notes', about: 'The notes you pinned', group: mind, sizes: ['m', 'w'], full: (now) => MIND.oneCard('pinned', now) },

    { id: 'work', name: 'Work this week', about: 'Shifts and hours from Sunday to Saturday', group: num, tile: (now) => { const w = weekWork(model(), now); return w.n ? { big: w.hours ? `${w.hours} h` : one(w.n, 'shift'), sub: `${one(w.n, 'shift')}, ${w.left ? `${w.left} still ahead` : 'none ahead'}`, icon: logo('mandarin'), run: () => openApp('mandarin') } : null; } },
    { id: 'money', name: 'Money and dates', about: 'Bills of the next month and what went out', group: num, tile: (now) => { const l = MN.ahead(rt.statuses, typed(), now, 31).filter((d) => d.sar), t = l.reduce((a, d) => a + d.sar, 0); return t ? { label: 'Bills, next month', big: MN.sar(t), sub: `${l[0].title} ${DT.inDays(l[0].date, now)}`, icon: ico('money', 16), run: () => moneySheet(now) } : null; }, full: (now) => moneyCard(now) },
    { id: 'week', name: 'This week', about: 'Good news from your apps, on a day off', group: num, sizes: ['m', 'w'], full: () => acrossCard({ compact: true }) },
    { id: 'numbers', name: 'This week in numbers', about: 'What every app counted this week', group: num, sizes: ['m', 'w'], full: () => acrossCard() },
    { id: 'patterns', name: 'Patterns', about: 'What goes with good days, once there is enough', group: num, sizes: ['m', 'w'], full: (now) => patternsCard(now) },
    { id: 'reviews', name: 'Weekly reviews', about: 'What Claude writes about your apps each week', group: num, sizes: ['m', 'w'], full: () => reviewsCard({ compact: true }) },

    ...familyApps().map(appWindow),
    { id: 'mindtab', name: 'The whole of Mind', about: 'Journal, notes, tasks and habits in one window', group: 'Whole pages', sizes: ['m', 'w'], hide: (wide) => !wide, full: () => MIND.renderMind({ compact: true }) },
    { id: 'appstab', name: 'All your apps', about: 'The map and every app', group: 'Whole pages', sizes: ['m', 'w'], hide: (wide) => !wide, full: () => h('div', {}, ...renderApps(rerender).filter(Boolean)) },
  ];
}
