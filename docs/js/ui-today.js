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
import { card, title, btn, chip, openApp } from './ui.js';
import * as MIND from './ui-mind.js';
import * as DT from './dates.js';
import * as DE from './germany.js';

export function colorOf(b) {
  const g = rt.s.goals[b.goalId]; if (g?.color) return g.color;
  const a = SS.meta(b.app, rt.statuses[b.app]); if (b.app) return a.color;
  return ST.AREA_COLOR[g?.area || b.area] || 'var(--seg6)';
}
export const setOf = (s) => ({ wake: ST.setting(s, 'wake'), sleep: ST.setting(s, 'sleep'), postNightWake: ST.setting(s, 'postNightWake'), buffer: ST.setting(s, 'buffer') });
export function acceptBlock(b) { update((s) => ST.put(s, 'blocks', { id: b.id.replace(/^s-/, 'b-') + '-' + Math.random().toString(36).slice(2, 6), date: b.date, start: b.start, end: b.end, title: b.title, goalId: b.goalId, app: b.app, status: 'accepted' })); }

function hero(now) {
  const m = model(), k = keyOf(now), f = SH.focus(m, now), nm = now.getHours() * 60 + now.getMinutes();
  const blocks = ST.live(rt.s, 'blocks').filter((b) => b.date === k && b.status !== 'skipped');
  const sug = suggestions(1, now).days[k]?.blocks || [];
  const d = SH.dayOf(m, k);
  const big = f.when === 'tail' ? SH.shiftTitle(f.day) : f.when === 'now' || f.when === 'later' ? SH.shiftTitle(d) : f.when === 'leave' ? (d.label || 'Leave') : SH.tailEnd(m, k) ? 'Off, after a night' : d.kind === 'work' ? 'Shift done' : SH.beyond(m, k) ? 'Rota not loaded' : d.kind === 'unknown' ? 'No shift info yet' : 'Day off';
  const sub = f.when === 'tail' ? `since yesterday · until ${hm(f.endsAt)}` : (f.when === 'now' || f.when === 'later') && d.start != null ? `${hm(d.start)}–${hm(d.end)} · ${fmtDur(d.end - d.start)}${d.with?.length ? ` · with ${d.with.slice(0, 3).join(', ')}` : ''}` : f.when === 'tomorrow' && f.day.kind === 'work' && f.day.start != null ? `Tomorrow ${SH.shiftTitle(f.day)} ${hm(f.day.start)}–${hm(f.day.end)}` : f.when === 'tomorrow' && f.day.kind === 'leave' ? 'Tomorrow: leave' : f.when === 'tomorrow' && f.day.kind === 'off' ? 'Tomorrow: off' : f.when === 'tomorrow' && SH.beyond(m, keyOf(addDays(now, 1))) ? 'Tomorrow: the next rota is not in Opus yet' : '';
  // next up: the next accepted block, else the next suggestion, else the shift
  const nextB = [...blocks, ...sug].filter((b) => b.end > nm).sort((a, b) => a.start - b.start)[0];
  const next = nextB ? h('div', { class: 'next' }, h('span', { class: 'next-k' }, nextB.start <= nm ? 'Now' : `Next ${hm(nextB.start)}`), h('b', {}, nextB.title), h('span', { class: 'dim' }, ` ${fmtDur(nextB.end - nextB.start)}`),
    nextB.status === 'suggested' ? btn('Accept', () => { acceptBlock(nextB); toast('Added to your plan'); }, 'sm') : nextB.app ? btn('Open', () => openApp(nextB.app), 'sm ghost') : null)
    : f.when === 'later' ? h('div', { class: 'next' }, h('span', { class: 'next-k' }, 'Next'), h('b', {}, `Shift at ${hm(d.start)}`)) : null;
  const progress = f.when === 'now' && d.start != null ? h('div', { class: 'prog' }, h('i', { style: { width: `${Math.min(100, ((nm - d.start) / (d.end - d.start)) * 100)}%` } })) : null;
  const shiftKnown = !!rt.shiftsRaw;
  return card({ class: 'hero' },
    h('div', { class: 'hero-grid' },
      h('div', {},
        h('div', { class: 'hero-date' }, `${DAY_NAMES[now.getDay()]} ${now.getDate()} ${MONTHS[now.getMonth()]}`),
        h('div', { class: 'hero-big' }, PL.placeIcon(f.when === 'tail' ? f.day : ['now', 'later'].includes(f.when) ? d : {}, 26), big), sub ? h('div', { class: 'hero-sub' }, sub) : null, progress,
        !shiftKnown ? h('p', { class: 'small dim' }, 'Your shifts come from Opus. Open Opus once and sign in; Citrus picks them up here.') : null),
      dial({ model: m, date: now, set: setOf(rt.s), events: rt.events[k] || [], blocks, suggestions: sug, now, colorOf })),
    next);
}
function appCard(id, info, now) {
  const st = rt.statuses[id], meta = SS.meta(id, st), acts = (st?.actions || []).slice(0, 3);
  return card({ class: 'app-card', style: { '--c': meta.color } },
    h('div', { class: 'card-h' }, h('div', { class: 'app-h' }, appLogo(meta, 26), h('h2', {}, meta.name)), info.minutes && id !== 'mandarin' ? chip(`${info.minutes} min`, 'soft') : null),
    h('ul', { class: 'lines' }, ...info.lines.map((l) => h('li', {}, l))),
    h('div', { class: 'row wrap acts' }, ...acts.map((a) => btn(a.label, () => openApp(id, a.url), 'sm')), btn('Open', () => openApp(id), 'sm ghost')));
}
export function inboxCard(limit = 4) {
  const items = INB.pending(rt.s, rt.statuses); if (!items.length) return null;
  return card({ class: 'inbox' }, title(`Sent to you · ${items.length}`),
    ...items.slice(0, limit).map((p) => {
      const meta = SS.meta(p.owner, rt.statuses[p.owner]), it = p.item, from = SS.meta(p.app, rt.statuses[p.app]);
      const dismiss = () => update((s) => INB.markSeen(s, p.key));
      return h('div', { class: 'ibx' }, appLogo(from, 22),
        h('div', { class: 'grow' }, h('div', {}, h('b', {}, it.title || (it.type === 'posting' ? 'Nurse postings' : it.type === 'swap' ? 'Shift swap' : 'Item'))), h('div', { class: 'tiny dim' }, [it.date ? relDay(it.date) : '', it.start ? `${it.start}${it.end ? `–${it.end}` : ''}` : '', it.minutes ? `${it.minutes} min` : '', p.app === 'claude' ? `for ${meta.name}` : `from ${from.name}`].filter(Boolean).join(' · '))),
        p.can.includes('take') ? btn(it.type === 'note' ? 'Take as note' : 'Take as task', () => { if (MIND.takeInbox(p)) update((s) => INB.markSeen(s, p.key)); else toast('That item could not be read'); }, 'sm primary') : null,
        !p.can.includes('take') && p.can.includes('plan') ? btn('Plan it', () => {
          const mins = it.minutes || 30, at = firstFree({ s: rt.s, model: model(), events: rt.events, date: it.date, minutes: mins });
          if (at == null) { toast(`No free time ${relDay(it.date)}: open Plan to fit it in`); return; }
          update((s) => INB.markSeen(ST.put(s, 'blocks', { id: `b-${p.key.replace(/[^a-z0-9-]/gi, '')}`.slice(0, 60), date: it.date, start: at, end: at + mins, title: it.title, app: p.owner, status: 'accepted' }), p.key));
          toast(`Planned ${relDay(it.date)} at ${hm(at)}`);
        }, 'sm') : null,
        p.can.includes('calendar') ? btn('Add', () => { const [sh, sm] = it.start.split(':').map(Number), [eh, em] = it.end.split(':').map(Number); update((s) => INB.markSeen(ST.put(s, 'blocks', { id: `b-${p.key.replace(/[^a-z0-9-]/gi, '')}`.slice(0, 60), date: it.date, start: sh * 60 + sm, end: eh * 60 + em, title: it.title, app: p.owner, status: 'accepted' }), p.key)); toast('Added to your plan and calendar'); }, 'sm') : null,
        p.can.includes('open') ? btn(`Open ${meta.name}`, () => { openApp(p.owner, it.url); }, 'sm ghost') : null, h('button', { class: 'btn ghost icon sm', type: 'button', 'aria-label': 'Dismiss', onClick: dismiss }, '✕'));
    }),
    items.length > limit ? h('div', { class: 'tiny dim' }, `+${items.length - limit} more in Apps`) : null);
}
/** The goals changed: Step 1 out, Germany in. One tap, with Undo. */
function germanyCard() {
  if (!DE.offer(rt.s)) return null; const c = DE.change(rt.s), h0 = c.german?.hoursPerWeek || 0;
  const row = (a, b, cls) => h('div', { class: `chg ${cls}` }, h('span', { class: 'chg-a' }, a), h('span', { class: 'chg-b' }, b));
  return card({ class: 'germany' }, title('Your goal is Germany now'), h('p', { class: 'small' }, 'Citrus still plans Step 1 every week. Change it to this?'),
    ...c.pause.map((g) => row(g.name, 'paused', 'out')), row('German', `${h0 ? `${h0} h → ` : ''}${Math.max(DE.HOURS, h0)} h a week${c.fold.length ? ', Yuzu reviews included' : ''}`, 'in'), row('New aim', 'Internal medicine in Germany, with six steps: B1 in June, B2 in December, the two exams, a training post', 'in'),
    h('div', { class: 'row wrap acts' }, btn('Change my goals', () => { const before = rt.s; update((s) => DE.apply(s)); toast('Goals changed', '', { label: 'Undo', run: () => update((s) => DE.undo(before, s)) }); }, 'primary'), btn('Keep them', () => update((s) => DE.notNow(s)), 'ghost')));
}
const inDays = (k, now) => { const n = Math.round((new Date(`${k}T12:00`) - new Date(`${keyOf(now)}T12:00`)) / 864e5); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 14 ? `in ${n} days` : n < 70 ? `in ${Math.round(n / 7)} weeks` : `in ${Math.round(n / 30.4)} months`; };
const dateRow = (d, now) => { const m = SS.meta(d.app, rt.statuses[d.app]); return h('button', { type: 'button', class: 'dt', onClick: () => openApp(d.app, d.url) }, appLogo(m, 20), h('span', { class: 'grow' }, d.title), h('span', { class: 'dt-w' }, inDays(d.date, now), h('span', { class: 'tiny dim' }, `${d.date.slice(8)}/${d.date.slice(5, 7)}${d.date.slice(0, 4) === String(now.getFullYear()) ? '' : `/${d.date.slice(0, 4)}`}`))); };
/** The dates your apps keep: asked once whether they may ring from your calendar, then only the near ones. */
function datesCard(now) {
  const on = ST.setting(rt.s, 'pushDates'), all = DT.upcoming(rt.statuses, now); if (!all.length) return null;
  const near = all.filter((d) => d.date <= keyOf(addDays(now, Math.max(14, Math.min(60, d.lead)))));
  if (on === null) return card({ class: 'dates' }, title(`${all.length} date${all.length === 1 ? '' : 's'} to remember`), h('p', { class: 'small' }, 'Put them in your phone’s calendar? They ring in time even if you never open an app.'), ...all.slice(0, 4).map((d) => dateRow(d, now)), all.length > 4 ? h('div', { class: 'tiny dim' }, `and ${all.length - 4} more`) : null,
    h('div', { class: 'row wrap acts' }, btn('Put them in my calendar', () => { update((s) => ST.withSetting(s, 'pushDates', true)); toast('They go on your Citrus calendar at the next sync'); document.dispatchEvent(new Event('citrus:sync')); }, 'primary'), btn('No', () => update((s) => ST.withSetting(s, 'pushDates', false)), 'ghost')));
  return near.length ? card({ class: 'dates' }, title('Coming up'), ...near.slice(0, 5).map((d) => dateRow(d, now))) : null;
}
/** Apps not opened for a while: said once, in one quiet line, instead of showing old numbers as if they were today's. */
function quietLine(now) {
  const q = familyApps().map((a) => rt.statuses[a.id]).filter((st) => st && SS.isStale(st, now)); if (!q.length) return null;
  return h('div', { class: 'tiny dim quiet-line' }, `Not opened lately: ${q.map((st) => `${SS.meta(st.app, st).name}${st.updatedAt ? ` (${st.updatedAt.slice(8, 10)}/${st.updatedAt.slice(5, 7)})` : ''}`).join(', ')}. Citrus leaves out what they said back then.`);
}
export function todayPlanCard(now) {
  const k = keyOf(now), day = suggestions(1, now).days[k]; const sug = day?.blocks || [];
  const acc = ST.live(rt.s, 'blocks').filter((b) => b.date === k && b.status !== 'skipped').sort((a, b) => a.start - b.start);
  if (!sug.length && !acc.length) return null;
  if (sug.length === 1 && !acc.length && sug[0].end > now.getHours() * 60 + now.getMinutes()) return null;   // the one thing left is already on the dial's card, with its Accept
  return card({ class: 'plan-today' }, title('Plan for today', sug.length > 1 ? btn(`Accept all ${sug.length}`, () => { for (const b of sug) acceptBlock(b); toast('Today is planned'); }, 'sm') : null),
    day?.note ? h('div', { class: 'tiny dim' }, day.note) : null,
    ...acc.map((b) => h('div', { class: 'blk', style: { '--c': colorOf(b) } }, h('span', { class: 't' }, `${hm(b.start)}–${hm(b.end)}`), h('span', { class: 'grow' }, b.title), b.status === 'done' ? chip('done ✓', 'ok') : btn('Done', () => update((s) => ST.put(s, 'blocks', { ...b, status: 'done' })), 'sm ghost'))),
    ...sug.map((b) => h('div', { class: 'blk sug', style: { '--c': colorOf(b) } }, h('span', { class: 't' }, `${hm(b.start)}–${hm(b.end)}`), h('span', { class: 'grow' }, b.title, b.reason ? h('span', { class: 'tiny dim' }, ` · ${b.reason}`) : null), btn('Accept', () => acceptBlock(b), 'sm'))));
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
/** The Today column: hero, then everything else ranked. `top` cards stay open. */
export function renderToday(now = new Date(), { top = 5 } = {}) {
  const ranked = [], add = (el, score) => { if (el) ranked.push({ el, score }); };
  add(germanyCard(), 99); add(inboxCard(), 96);
  add(datesCard(now), ST.setting(rt.s, 'pushDates') === null ? 90 : 58);
  add(todayPlanCard(now), 66);
  for (const a of familyApps()) { const st = rt.statuses[a.id]; if (!st) continue; const info = SS.lines(st, now); if (!info.lines.length) continue; add(appCard(a.id, info, now), info.score + Math.min(15, info.minutes / 6)); }
  add(acrossCard({ compact: true }), 20);
  for (const m of MIND.todayCards(now)) add(m.el, m.score);   // Mind: today's page, habits due, tasks, how the day felt, on this day, pinned notes
  add(reviewsCard({ compact: true }), RV.current(rt.reviews).some((r) => r.needsYou.length) ? 62 : 18);
  ranked.sort((a, b) => b.score - a.score);
  const open = ranked.slice(0, top).map((r) => r.el), rest = ranked.slice(top).map((r) => r.el);
  return [hero(now), ...open, rest.length ? h('details', { class: 'more' }, h('summary', {}, `More for today · ${rest.length}`), ...rest) : null,
    quietLine(now),
    !Object.keys(rt.statuses).length ? card({ class: 'empty' }, h('p', {}, 'Your apps appear here once Citrus has read their status from Drive. Sign in under Settings, then pull to refresh.')) : null];
}
export const tomorrowKey = (now) => keyOf(addDays(now, 1));
