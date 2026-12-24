// Today: the day dial with what is next, then one card per app ranked by what matters now (the top few open, the rest folded),
// things sent to you, today's suggestions to accept, Across your apps and the weekly reviews in short.
import { h, keyOf, addDays, hm, fmtDur, DAY_NAMES, MONTHS, toast, relDay } from './util.js';
import { rt, update, model, suggestions } from './sync.js';
import * as ST from './store.js';
import * as SS from './status.js';
import * as SH from './shifts.js';
import * as PL from './places.js';
import * as IN from './insights.js';
import * as RV from './reviews.js';
import * as INB from './inbox.js';
import { familyApps } from './registry.js';
import { dial } from './dial.js';
import { firstFree } from './planner.js';
import { appLogo } from './logo.js';
import { card, title, btn, chip, sheet, openApp } from './ui.js';
import { ico, withArt } from './icons.js';
import { onHold, onSwipe } from './hold.js';
import { arrange, keptOrder } from './cards.js';
import { boxBar, trayCard } from './ui-box.js';
import * as MIND from './ui-mind.js';
import * as DT from './dates.js';
import { inDays } from './dates.js';
import * as DE from './germany.js';
import { dayCard, momentBtn } from './ui-day.js';
import { roadCard, nearDates, moneySheet, typedSheet } from './ui-road.js';
import { sar } from './money.js';

export function colorOf(b) {
  const g = rt.s.goals[b.goalId]; if (g?.color) return g.color;
  const a = SS.meta(b.app, rt.statuses[b.app]); if (b.app) return a.color;
  return ST.AREA_COLOR[g?.area || b.area] || 'var(--seg6)';
}
export const setOf = (s) => ({ wake: ST.setting(s, 'wake'), sleep: ST.setting(s, 'sleep'), postNightWake: ST.setting(s, 'postNightWake'), buffer: ST.setting(s, 'buffer') });

export function hero(now) {
  const m = model(), k = keyOf(now), f = SH.focus(m, now), nm = now.getHours() * 60 + now.getMinutes();
  const blocks = ST.live(rt.s, 'blocks').filter((b) => b.date === k && b.status !== 'skipped');
  const sug = suggestions(7, now).days[k]?.blocks || [];
  const d = SH.dayOf(m, k);
  const pt = f.when === 'now' || f.when === 'later' ? SH.partAt(d, nm) : null;   // the shift or the overtime beside it: what runs now or comes next
  const big = f.when === 'tail' ? SH.shiftTitle(f.day) : f.when === 'now' || f.when === 'later' ? (pt?.title || SH.shiftTitle(d)) : f.when === 'leave' ? (d.label || 'Leave') : SH.tailEnd(m, k) ? 'Off, after a night' : d.kind === 'work' ? 'Shift done' : SH.beyond(m, k) ? 'Rota not loaded' : d.kind === 'unknown' ? 'No shift info yet' : 'Day off';
  const sub = f.when === 'tail' ? `since yesterday · until ${hm(f.endsAt)}` : pt ? `${hm(pt.start)}–${hm(pt.end)} · ${fmtDur(pt.end - pt.start)}${!pt.overtime && d.with?.length ? ` · with ${d.with.slice(0, 3).join(', ')}` : ''}` : f.when === 'tomorrow' && f.day.kind === 'work' && f.day.start != null ? `Tomorrow ${SH.shiftTitle(f.day)} ${hm(f.day.start)}–${hm(f.day.end)}` : f.when === 'tomorrow' && f.day.kind === 'leave' ? 'Tomorrow: leave' : f.when === 'tomorrow' && f.day.kind === 'off' ? 'Tomorrow: off' : f.when === 'tomorrow' && SH.beyond(m, keyOf(addDays(now, 1))) ? 'Tomorrow: the next rota is not in Opus yet' : '';
  const later = pt && nm < pt.start, nm2 = later ? pt.start - (ST.setting(rt.s, 'buffer') ?? 45) : null, ot = d.kind === 'work' && d.overtime && typeof d.overtime === 'object' && !pt?.overtime ? d.overtime : null;
  const say = [sub, nm2 != null ? (nm < nm2 ? `leave by ${hm(nm2)}` : 'time to leave') : pt ? `${fmtDur(pt.end - nm)} left` : '', ot ? `also ${ot.label || 'overtime'}${ot.start != null ? ` ${hm(ot.start)}` : ''}` : ''].filter(Boolean);
  const progress = pt && !later ? h('div', { class: 'prog' }, h('i', { style: { width: `${Math.min(100, ((nm - pt.start) / (pt.end - pt.start)) * 100)}%` } })) : null;
  return card({ class: 'hero' },
    h('div', { class: 'hero-grid' },
      h('div', { class: 'hero-w' },
        h('div', { class: 'hero-date' }, `${DAY_NAMES[now.getDay()]} ${now.getDate()} ${MONTHS[now.getMonth()]}`),
        h('div', { class: 'hero-big' }, PL.placeIcon(f.when === 'tail' ? f.day : ['now', 'later'].includes(f.when) ? d : {}, 26), big), ...say.map((t, i) => h('div', { class: i ? 'hero-sub small' : 'hero-sub' }, t)),
        !rt.shiftsRaw ? h('p', { class: 'small dim' }, 'Your shifts come from Opus. Open Opus once and sign in; Citrus picks them up here.') : null, momentBtn(now)),
      dial({ model: m, date: now, set: setOf(rt.s), events: rt.events[k] || [], blocks, suggestions: sug, now, colorOf })),
    progress);
}
/** One card, one line per app: press a line for the rest and its shortcuts. Opus is the card above, so it only comes in when it wants something. */
let openRow = '';
export function appsCard(now) {
  const list = familyApps().map((a) => ({ a, st: rt.statuses[a.id] })).filter((x) => x.st).map((x) => ({ ...x, info: SS.lines(x.st, now), date: datesNear(x.a.id, now) })).filter((x) => (x.a.id === 'mandarin' ? !SS.isStale(x.st, now) && x.st.pending?.length : x.info.lines.length || x.date)).sort((x, y) => y.info.score - x.info.score);
  if (!list.length) return null; const show = list.slice(0, 5);
  return card({ class: 'apps-now' }, title('From your apps', btn('All apps', () => document.dispatchEvent(new CustomEvent('citrus:go', { detail: 'apps' })), 'sm ghost')), ...show.map(({ a, st, info, date }) => {
    const m = SS.meta(a.id, st), lines = a.id === 'mandarin' ? st.pending : info.lines, first = date ? `${date.title} ${inDays(date.date, now)}` : lines[0], on = openRow === a.id, rest = date ? lines : lines.slice(1);
    return h('div', { class: `an ${on ? 'on' : ''}`, style: { '--c': m.color } }, h('button', { type: 'button', class: 'an-row', 'aria-expanded': String(on), onClick: () => { openRow = on ? '' : a.id; document.dispatchEvent(new Event('citrus:render')); } }, appLogo(m, 28), h('span', { class: 'grow' }, h('b', {}, m.name), h('span', { class: 'an-t' }, first)), ico(on ? 'up' : 'down', 18)),
      on ? h('div', { class: 'an-more' }, rest.length ? h('ul', { class: 'lines' }, ...rest.map((l) => h('li', {}, l))) : null, h('div', { class: 'row wrap' }, btn(`Open ${m.name}`, () => openApp(a.id), 'sm primary'), ...(st.actions || []).slice(0, 4).map((x) => btn(withArt(x.icon, x.label), () => openApp(a.id, x.url), 'sm')))) : null);
  }));
}
const datesNear = (id, now) => DT.upcoming(rt.statuses, now).find((d) => d.app === id && d.date <= keyOf(addDays(now, 3)));
export function inboxCard(limit = 4) {
  const items = INB.pending(rt.s, rt.statuses); if (!items.length) return null;
  return card({ class: 'inbox' }, title('Sent to you'),
    ...items.slice(0, limit).map((p) => {
      const meta = SS.meta(p.owner, rt.statuses[p.owner]), it = p.item, from = SS.meta(p.app, rt.statuses[p.app]), name = it.title || (it.type === 'posting' ? 'Nurse postings' : it.type === 'swap' ? 'Shift swap' : 'Item');
      const seen = (words) => { update((s) => INB.markSeen(s, p.key)); toast(words, '', { label: 'Undo', run: () => update((s) => INB.unsee(s, p.key)) }); };
      const block = (start, end) => (s) => ST.put(s, 'blocks', { id: `b-${p.key.replace(/[^a-z0-9-]/gi, '')}`.slice(0, 60), date: it.date, start, end, title: it.title, app: p.owner, status: 'accepted' });
      const acts = [p.can.includes('take') ? [it.type === 'note' ? 'Keep as a note' : 'Make it a task', () => { if (MIND.takeInbox(p)) update((s) => INB.markSeen(s, p.key)); else toast('That item could not be read'); }] : null,
        !p.can.includes('take') && p.can.includes('plan') ? ['Plan it', () => { const mins = it.minutes || 30, at = firstFree({ s: rt.s, model: model(), events: rt.events, date: it.date, minutes: mins }); if (at == null) { toast(`No free time ${relDay(it.date)}: open Plan to fit it in`); return; } update((s) => INB.markSeen(block(at, at + mins)(s), p.key)); toast(`Planned ${relDay(it.date)} at ${hm(at)}`); }] : null,
        p.can.includes('calendar') ? ['Add to my plan', () => { const [sh, sm] = it.start.split(':').map(Number), [eh, em] = it.end.split(':').map(Number); update((s) => INB.markSeen(block(sh * 60 + sm, eh * 60 + em)(s), p.key)); toast('Added to your plan and calendar'); }] : null,
        p.can.includes('open') ? [`Open ${meta.name}`, () => openApp(p.owner, it.url)] : null].filter(Boolean);
      const all = () => { const close = sheet(name, [it.text && it.text !== name ? h('p', { class: 'small' }, it.text) : null, h('div', { class: 'row wrap acts' }, ...acts.map(([l, fn], i) => btn(l, () => { close(); fn(); }, i ? '' : 'primary')), btn('Not needed', () => { close(); seen('Put away'); }, 'ghost'))].filter(Boolean)); };
      const row = h('div', { class: 'ibx' }, h('button', { type: 'button', class: 'an-row', onClick: all }, appLogo(from, 26), h('span', { class: 'grow' }, h('b', {}, name), h('span', { class: 'an-t' }, [it.date ? relDay(it.date) : '', it.start ? `${it.start}${it.end ? `–${it.end}` : ''}` : '', it.minutes ? `${it.minutes} min` : ''].filter(Boolean).join(' · ')))), acts[0] ? btn(acts[0][0], acts[0][1], 'sm') : null, h('button', { class: 'btn ghost icon sm', type: 'button', 'aria-label': `Put away ${name}`, onClick: () => seen('Put away') }, ico('close', 16)));
      onHold(row, all); onSwipe(row, { left: () => seen('Put away'), right: () => seen('Put away') }); return row;
    }),
    items.length > limit ? btn(`${items.length - limit} more`, () => document.dispatchEvent(new CustomEvent('citrus:go', { detail: 'apps' })), 'sm ghost') : null);
}
/** The goals changed: Step 1 out, Germany in. One tap, with Undo. */
export function germanyCard() {
  if (!DE.offer(rt.s)) return null; const c = DE.change(rt.s), h0 = c.german?.hoursPerWeek || 0;
  const row = (a, b, cls) => h('div', { class: `chg ${cls}` }, h('span', { class: 'chg-a' }, a), h('span', { class: 'chg-b' }, b));
  return card({ class: 'germany' }, title('Your goal is Germany now'), h('p', { class: 'small' }, 'Citrus still plans Step 1 every week. Change it to this?'),
    ...c.pause.map((g) => row(g.name, 'paused', 'out')), row('German', `${h0 ? `${h0} h → ` : ''}${Math.max(DE.HOURS, h0)} h a week${c.fold.length ? ', Yuzu reviews included' : ''}`, 'in'), row('New aim', 'Internal medicine in Germany, with six steps: B1 in June, B2 in December, the two exams, a training post', 'in'),
    h('div', { class: 'row wrap acts' }, btn('Change my goals', () => { const before = rt.s; update((s) => DE.apply(s)); toast('Goals changed', '', { label: 'Undo', run: () => update((s) => DE.undo(before, s)) }); }, 'primary'), btn('Keep them', () => update((s) => DE.notNow(s)), 'ghost')));
}
const dateRow = (d, now) => { const m = SS.meta(d.app, rt.statuses[d.app]); return h('button', { type: 'button', class: 'dt', onClick: () => (d.app === 'citrus' ? typedSheet(d.id) : openApp(d.app, d.url)) }, d.app === 'citrus' ? ico(d.sar ? 'money' : 'date', 20) : appLogo(m, 20), h('span', { class: 'grow' }, d.title, d.sar ? h('span', { class: 'dim' }, ` · ${sar(d.sar)}`) : null), h('span', { class: 'dt-w' }, inDays(d.date, now), h('span', { class: 'tiny dim' }, `${d.date.slice(8)}/${d.date.slice(5, 7)}${d.date.slice(0, 4) === String(now.getFullYear()) ? '' : `/${d.date.slice(0, 4)}`}`))); };
/** The dates your apps keep: asked once whether they may ring from your calendar, then only the near ones. */
export function datesCard(now) {
  const on = ST.setting(rt.s, 'pushDates'), all = DT.upcoming(rt.statuses, now); if (!all.length && !nearDates(now).length) return null;
  const near = all.filter((d) => d.date <= keyOf(addDays(now, Math.max(14, Math.min(60, d.lead)))));
  if (on === null && all.length) return card({ class: 'dates' }, title(`${all.length} date${all.length === 1 ? '' : 's'} to remember`), h('p', { class: 'small' }, 'Put them in your phone’s calendar? They ring in time even if you never open an app.'), ...all.slice(0, 4).map((d) => dateRow(d, now)), all.length > 4 ? h('div', { class: 'tiny dim' }, `and ${all.length - 4} more`) : null,
    h('div', { class: 'row wrap acts' }, btn('Put them in my calendar', () => { update((s) => ST.withSetting(s, 'pushDates', true)); toast('They go on your Citrus calendar at the next sync'); document.dispatchEvent(new Event('citrus:sync')); }, 'primary'), btn('No', () => update((s) => ST.withSetting(s, 'pushDates', false)), 'ghost')));
  const own = nearDates(now).filter((d) => !near.some((x) => x.app === d.app && x.date === d.date)), l = [...near, ...own].sort((a, b) => a.date.localeCompare(b.date));
  return l.length ? card({ class: 'dates' }, title('Coming up', btn('All', () => moneySheet(now), 'sm ghost')), ...l.slice(0, 5).map((d) => dateRow(d, now))) : null;
}
/** Apps not opened for a while: said once, in one quiet line, instead of showing old numbers as if they were today's. */
export function quietLine(now) {
  const q = familyApps().map((a) => rt.statuses[a.id]).filter((st) => st && SS.isStale(st, now)); if (!q.length) return null;
  return h('div', { class: 'tiny dim quiet-line' }, `Not opened lately: ${q.map((st) => `${SS.meta(st.app, st).name}${st.updatedAt ? ` (${st.updatedAt.slice(8, 10)}/${st.updatedAt.slice(5, 7)})` : ''}`).join(', ')}. Citrus leaves out what they said back then.`);
}
export function acrossCard({ compact = false } = {}) {
  const wk = IN.week(rt.s); if (!wk.length) return null;
  const m = model(), fx = IN.shiftEffects(rt.s, (k) => SH.kindOf(m, k)), num = (r) => `${Math.round(r.v * 10) / 10}${r.unit && r.unit.length < 9 ? ` ${r.unit}` : ''}`;
  if (compact) {   // good news only, and nothing at all on a working day
    const good = IN.moved(rt.s); if (SH.dayOf(m, keyOf(new Date())).kind === 'work' || (!good.length && !fx[0])) return null;
    return card({}, title('This week'), good.length ? h('ul', { class: 'lines' }, ...good.map((r) => h('li', {}, `${r.label.replace(/ this week$/i, '')}: ${num(r)}${r.ok ? ', done' : ''}`))) : null, fx[0] ? h('div', { class: 'tiny dim' }, IN.effectLine(fx[0])) : null);
  }
  return card({ class: 'across' }, title('Across your apps, this week'),
    ...wk.map((g) => h('div', { class: 'ac-app' }, h('div', { class: 'tiny dim' }, g.name), h('div', { class: 'chips' }, ...g.rows.map((r) => chip(`${r.label} ${num(r)}`, r.ok ? 'ok' : ''))))),
    fx.length ? h('div', { class: 'ac-fx' }, h('div', { class: 'tiny dim' }, 'With your shifts (last 60 days)'), ...fx.map((e) => h('div', { class: 'small' }, IN.effectLine(e)))) : h('div', { class: 'tiny dim' }, 'Shift patterns appear once your apps have a few weeks of history.'));
}
export function reviewsCard({ compact = false } = {}) {
  const list = RV.current(rt.reviews); if (!list.length) return null;
  const needs = list.flatMap((r) => r.needsYou);
  if (compact) return card({}, title('Weekly reviews'), ...list.slice(0, 3).map((r) => h('div', { class: 'small' }, `${SS.meta(r.app).name}${r.score ? ` ${r.score.value}/100` : ''}: ${r.headline}`)), needs.length ? h('div', { class: 'tiny warn' }, `Needs you: ${needs.length} decision${needs.length === 1 ? '' : 's'}`) : null);
  return card({ class: 'reviews' }, title('Weekly reviews'),
    ...list.map((r) => { const m = SS.meta(r.app, rt.statuses[r.app]); return h('div', { class: 'rv' },
      h('div', { class: 'row' }, appLogo(m, 22), h('b', { class: 'grow' }, `${m.name} · ${r.kind} of ${r.week.start.slice(8)}/${r.week.start.slice(5, 7)}`), r.score ? chip(`${r.score.value}/100`, '', { title: r.score.why }) : null, btn('Open', () => openApp(r.app), 'sm ghost')),
      h('div', { class: 'small' }, r.headline), r.focus.length ? h('div', { class: 'tiny dim' }, `Next week: ${r.focus.join(' · ')}`) : null,
      ...r.needsYou.map((t) => h('div', { class: 'tiny warn' }, `Needs you: ${t}`)), r.shipped.length ? h('div', { class: 'tiny dim' }, `Fixed: ${r.shipped.map((x) => `${x.version} ${x.what}`).join(' · ')}`) : null); }),
    h('div', { class: 'tiny dim' }, 'Written each week by Claude from what each app sends. Suggestions are taken inside the app.'));
}
/** One card that fails never takes the screen with it: it is left out, and the fault is written down for the next look. */
export const safe = (make, name) => { try { return make(); } catch (e) { console.error(name, e); return null; } };
/** Today: the day, the box, then your cards. Until you order them yourself, what matters now comes first and the rest is under More. */
export function renderToday(now = new Date(), { top = 6 } = {}) {
  const list = [], add = (id, name, make, score, pin = false) => { const el = safe(make, name); if (el) { el.dataset.win = id; list.push({ id, name, el, score, pin }); } };
  add('germany', 'Germany', () => germanyCard(), 99, true); add('tray', 'From your box', () => trayCard(), 97, true);
  add('inbox', 'Sent to you', () => inboxCard(), 60);
  add('dates', 'Coming up', () => datesCard(now), ST.setting(rt.s, 'pushDates') === null ? 90 : 57);
  add('plan', 'Your day', () => dayCard(now), 96); add('road', 'The road to Germany', () => roadCard(now), 63); add('apps', 'From your apps', () => appsCard(now), 62);
  add('week', 'This week', () => acrossCard({ compact: true }), 20);
  for (const m of safe(() => MIND.todayCards(now), 'Mind') || []) add(m.id, m.name, () => m.el, m.score);   // today's page, habits due, tasks, how the day felt, on this day, pinned notes
  add('reviews', 'Weekly reviews', () => reviewsCard({ compact: true }), RV.current(rt.reviews).some((r) => r.needsYou.length) ? 61 : 18);
  list.sort((a, b) => b.score - a.score); seenOrder = list.filter((x) => !x.pin).map((x) => x.id);
  const top1 = safe(() => hero(now), 'Today'), bar = boxBar(); if (top1) top1.dataset.win = 'now'; bar.dataset.win = 'box';
  return [top1, bar, ...arrange('today', list, { top, hold: false }), quietLine(now),
    !Object.keys(rt.statuses).length ? card({ class: 'empty' }, h('p', {}, 'Your apps appear here once you sign in to Google with the button at the top.')) : null];
}
/** The cards of this page as windows, in the order they stand now (hidden ones left out), for the first arranging. */
const CARDS = ['plan', 'road', 'apps', 'inbox', 'dates', 'habits', 'tasks', 'rate', 'page', 'onthisday', 'pinned', 'week', 'reviews'];
let seenOrder = [];
export const pageOrder = () => keptOrder('today', [...seenOrder, ...CARDS.filter((id) => !seenOrder.includes(id))]);
export const tomorrowKey = (now) => keyOf(addDays(now, 1));
