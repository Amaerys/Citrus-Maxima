// Today: the day dial with what is next, then one card per app ranked by what matters now (the top few open, the rest folded),
// things sent to you, today's suggestions to accept, Across your apps and the weekly reviews in short.
import { h, keyOf, addDays, hm, fmtDur, DAY_NAMES, MONTHS, toast, relDay } from './util.js';
import { rt, update, model, suggestions } from './sync.js';
import * as ST from './store.js';
import * as SS from './status.js';
import * as SH from './shifts.js';
import * as IN from './insights.js';
import * as RV from './reviews.js';
import * as INB from './inbox.js';
import { familyApps } from './registry.js';
import { dial } from './dial.js';
import { firstFree } from './planner.js';
import { appLogo } from './logo.js';
import { card, title, btn, chip, openApp } from './ui.js';
import * as MIND from './ui-mind.js';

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
  const big = f.when === 'tail' ? `${f.day.label || f.day.code}` : f.when === 'now' || f.when === 'later' ? `${d.label || d.code}` : f.when === 'leave' ? (d.label || 'Leave') : SH.tailEnd(m, k) ? 'Off, after a night' : d.kind === 'unknown' ? 'No shift info yet' : 'Day off';
  const sub = f.when === 'tail' ? `since yesterday · until ${hm(f.endsAt)}` : (f.when === 'now' || f.when === 'later') && d.start != null ? `${hm(d.start)}–${hm(d.end)} · ${fmtDur(d.end - d.start)}${d.with?.length ? ` · with ${d.with.slice(0, 3).join(', ')}` : ''}` : f.when === 'tomorrow' && f.day.kind === 'work' && f.day.start != null ? `Tomorrow ${f.day.label || f.day.code} ${hm(f.day.start)}–${hm(f.day.end)}` : f.when === 'tomorrow' && f.day.kind === 'leave' ? 'Tomorrow: leave' : f.when === 'tomorrow' && f.day.kind === 'off' ? 'Tomorrow: off' : '';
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
        h('div', { class: 'hero-big' }, big), sub ? h('div', { class: 'hero-sub' }, sub) : null, progress,
        !shiftKnown ? h('p', { class: 'small dim' }, 'Your shifts come from Opus. Open Opus once and sign in; Citrus picks them up here.') : null),
      dial({ model: m, date: now, set: setOf(rt.s), events: rt.events[k] || [], blocks, suggestions: sug, now, colorOf })),
    next);
}
function appCard(id, info, now) {
  const st = rt.statuses[id], meta = SS.meta(id, st), acts = (st?.actions || []).slice(0, 3);
  return card({ class: 'app-card', style: { '--c': meta.color } },
    h('div', { class: 'card-h' }, h('div', { class: 'app-h' }, appLogo(meta, 26), h('h2', {}, meta.name)), info.minutes ? chip(`${info.minutes} min`, 'soft') : null),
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
export function todayPlanCard(now) {
  const k = keyOf(now), day = suggestions(1, now).days[k]; const sug = day?.blocks || [];
  const acc = ST.live(rt.s, 'blocks').filter((b) => b.date === k && b.status !== 'skipped').sort((a, b) => a.start - b.start);
  if (!sug.length && !acc.length) return null;
  return card({ class: 'plan-today' }, title('Plan for today', sug.length > 1 ? btn(`Accept all ${sug.length}`, () => { for (const b of sug) acceptBlock(b); toast('Today is planned'); }, 'sm') : null),
    day?.note ? h('div', { class: 'tiny dim' }, day.note) : null,
    ...acc.map((b) => h('div', { class: 'blk', style: { '--c': colorOf(b) } }, h('span', { class: 't' }, `${hm(b.start)}–${hm(b.end)}`), h('span', { class: 'grow' }, b.title), b.status === 'done' ? chip('done ✓', 'ok') : btn('Done', () => update((s) => ST.put(s, 'blocks', { ...b, status: 'done' })), 'sm ghost'))),
    ...sug.map((b) => h('div', { class: 'blk sug', style: { '--c': colorOf(b) } }, h('span', { class: 't' }, `${hm(b.start)}–${hm(b.end)}`), h('span', { class: 'grow' }, b.title, b.reason ? h('span', { class: 'tiny dim' }, ` · ${b.reason}`) : null), btn('Accept', () => acceptBlock(b), 'sm'))));
}
export function acrossCard({ compact = false } = {}) {
  const wk = IN.week(rt.s); if (!wk.length) return null;
  const late = IN.behind(rt.s), m = model(), fx = IN.shiftEffects(rt.s, (k) => SH.kindOf(m, k));
  if (compact) return card({}, title('Across your apps'), late.length ? h('div', { class: 'small' }, `Behind: ${late.slice(0, 3).map((r) => `${r.name} · ${r.label} ${IN.valueText(r)}`).join(' · ')}`) : h('div', { class: 'small' }, 'Everything is on track this week ✓'), fx[0] ? h('div', { class: 'tiny dim' }, IN.effectLine(fx[0])) : null);
  return card({ class: 'across' }, title('Across your apps · this week'),
    ...wk.map((g) => h('div', { class: 'ac-app' }, h('div', { class: 'tiny dim' }, g.name), h('div', { class: 'chips' }, ...g.rows.map((r) => chip(`${r.label} ${IN.valueText(r)}${r.ok ? ' ✓' : ''}`, r.ok === false ? 'bad' : r.ok ? 'ok' : ''))))),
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
  add(inboxCard(), 96);
  add(todayPlanCard(now), 66);
  for (const a of familyApps()) { const st = rt.statuses[a.id]; if (!st) continue; const info = SS.lines(st, now); if (!info.lines.length) continue; add(appCard(a.id, info, now), info.score + Math.min(15, info.minutes / 6)); }
  add(acrossCard({ compact: true }), IN.behind(rt.s).length ? 52 : 20);
  for (const m of MIND.todayCards(now)) add(m.el, m.score);   // Mind: today's page, habits due, tasks, how the day felt, on this day, pinned notes
  add(reviewsCard({ compact: true }), RV.current(rt.reviews).some((r) => r.needsYou.length) ? 62 : 18);
  ranked.sort((a, b) => b.score - a.score);
  const open = ranked.slice(0, top).map((r) => r.el), rest = ranked.slice(top).map((r) => r.el);
  return [hero(now), ...open, rest.length ? h('details', { class: 'more' }, h('summary', {}, `More for today · ${rest.length}`), ...rest) : null,
    !Object.keys(rt.statuses).length ? card({ class: 'empty' }, h('p', {}, 'Your apps appear here once Citrus has read their status from Drive. Sign in under Settings, then pull to refresh.')) : null];
}
export const tomorrowKey = (now) => keyOf(addDays(now, 1));
