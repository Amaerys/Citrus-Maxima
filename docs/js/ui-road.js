// The road to Germany (a part of Plan, and one line on Today on a day off), Patterns, and Money and dates. The working-out is in road.js,
// patterns.js and money.js; ticks and typed dates live in the second file (more.js).
import { h, keyOf, fromKey, addDays, dm, dmy, toast, isKey } from './util.js';
import { inDays } from './dates.js';
import { rt, update, updateMore, model } from './sync.js';
import * as ST from './store.js';
import * as SH from './shifts.js';
import * as MO from './more.js';
import * as R from './road.js';
import * as P from './patterns.js';
import * as MN from './money.js';
import * as SS from './status.js';
import * as J from './mind/journal.js';
import * as MS from './mind/store.js';
import { germanWeek } from './insights.js';
import { weekStart } from './planner.js';
import { appLogo } from './logo.js';
import { card, title, btn, sheet, field, input, openApp } from './ui.js';
import { ico, art } from './icons.js';
import { hint } from './hint.js';
import { openBox } from './ui-box.js';

const redraw = () => document.dispatchEvent(new Event('citrus:render')), hrs = (v) => (v < 1 ? `${Math.round(v * 60)} min` : `${v < 10 ? Math.round(v * 2) / 2 : Math.round(v)} h`);
const paperMap = () => rt.more.maps.papers || {}, live = (m) => ST.live(rt.s, m), ui = { steps: false, papers: false };
function tick(id, done, on = keyOf(new Date())) {
  const was = paperMap()[id] || null, before = rt.s; updateMore((m) => MO.put(m, 'papers', { id, done, on: done ? on : '' }), { quiet: true });
  if (R.AIM_STEP[id]) update((s) => { let o = s; for (const a of ST.live(s, 'aims')) if ((a.milestones || []).some((m) => R.AIM_STEP[id].test(m.title) && !!m.done !== done)) o = ST.put(o, 'aims', { ...a, milestones: a.milestones.map((m) => (R.AIM_STEP[id].test(m.title) ? { ...m, done } : m)) }); return o; });
  redraw(); if (done) toast('Ticked', '', { label: 'Undo', run: () => { updateMore((m) => (was ? MO.put(m, 'papers', was) : MO.remove(m, 'papers', id)), { quiet: true }); if (rt.s !== before && R.AIM_STEP[id]) update(() => before); redraw(); } });
}
const box = (x, onTick, sub, extra) => h('div', { class: `rd-row ${x.done ? 'done' : ''}` }, h('button', { type: 'button', class: 'rd-tick', role: 'checkbox', 'aria-checked': String(x.done), 'aria-label': x.t, onClick: onTick }, x.done ? ico('check', 18) : null), h('div', { class: 'grow' }, h('div', { class: 'dl-n' }, x.t), sub ? h('div', { class: 'dl-w' }, sub) : null), extra || null);
function numbers(now) {
  const base = MO.get(rt.more, 'road', 'base')?.h || 0, done = R.hours(rt.statuses, rt.s.metricLog, base), pace = R.pace(rt.s.metricLog, now), steps = R.steps(paperMap(), live('aims')), passed = steps.filter((s) => s.done && s.exam).map((s) => s.id);
  return { base, done, pace, steps, passed, week: germanWeek(rt.s, keyOf(weekStart(now))).total / 60, levels: R.levels(done, pace, now, passed), decks: R.decks(rt.statuses.yuzu), fresh: R.newLines(rt.more, rt.statuses, now) };
}
function deckBars(d) {
  return h('div', { class: 'rd-deck' }, h('div', { class: 'row' }, h('b', { class: 'grow' }, d.title), d.current ? h('span', { class: 'tiny dim' }, `you are in ${d.current}`) : null),
    h('div', { class: 'rd-lv', style: { gridTemplateColumns: `repeat(${d.levels.length}, 1fr)` } }, ...d.levels.map((l) => h('div', { class: l.level === d.current ? 'on' : '', title: `${l.level}: ${l.started.toLocaleString('en')} of ${l.lines.toLocaleString('en')} lines met` }, h('span', { class: 'rd-b' }, h('i', { style: { width: `${l.met * 100}%` } }), h('b', { style: { width: `${l.sits * 100}%` } })), h('span', { class: 'tiny' }, l.level)))));
}
function levelRow(l, pace) {
  const [a, b] = l.week.map((x) => Math.ceil(x)), ask = l.passed ? 'Passed' : l.late ? '' : l.left[1] <= 0 ? 'The hours are there. The exam is the next step.' : a === b ? `about ${a} hours a week` : `${a} to ${b} hours a week gets you there`;
  return h('div', { class: `rd-l ${l.passed ? 'ok' : ''}` }, h('div', { class: 'row' }, h('b', { class: 'rd-id' }, l.id), h('span', { class: 'grow' }, l.name), h('span', { class: 'tiny dim' }, l.passed ? '' : `${hrs(l.low)} to ${hrs(l.high)} in all`)),
    h('span', { class: 'bar' }, h('i', { class: 'd', style: { width: `${(l.passed ? 1 : l.part) * 100}%` } })), ask ? h('div', { class: 'small' }, ask) : null, l.when && !l.passed ? h('div', { class: 'small dim' }, l.when[0] === l.when[1] ? `At your ${hrs(pace)} a week: ${l.when[0]}` : `At your ${hrs(pace)} a week: ${l.when[0]} to ${l.when[1]}`) : null);
}
/** The cards of Plan › Germany, for folds(). */
export function germanyView(now = new Date()) {
  const x = numbers(now), papers = R.papers(paperMap(), now), next = R.nextSteps(x.steps, now), got = papers.filter((p) => p.done).length, apply = x.steps.find((s) => s.id === 'apply');
  const row = (s, why = true) => box(s, () => tick(s.id, !s.done), why ? [s.done ? (isKey(s.on) ? `done on ${dmy(s.on)}` : 'done') : R.monthOf(s.from), s.done ? '' : s.why].filter(Boolean).join(' · ') : '');
  const paper = (p) => box(p, () => tick(p.id, !p.done), p.old ? `older than three months since ${dm(p.until)}: get it again` : p.done && p.until ? `good until ${dmy(p.until)}` : p.done ? '' : p.why || '');
  return [
    { id: 'german', name: 'German', el: card({ class: 'rd', id: 'rd-german' }, title('German', hint('How this is counted', ['Hours are what Yuzu and MyLibrary counted, films and books in German included.', 'The Goethe-Institut says it takes 350 to 650 lessons of 45 minutes to reach B1 from zero, and 600 to 800 to reach B2. Lessons with a teacher count for more than cards alone, so read this as a rough guide.', 'In the bars, the light part is met and the full part sits.'])),
      !x.done ? h('p', { class: 'small' }, rt.statuses.yuzu ? 'The hours fill in by themselves as you study.' : 'The hours come from Yuzu and MyLibrary once you are signed in.') : h('div', { class: 'rd-now' }, h('div', {}, h('b', {}, hrs(x.done)), h('span', {}, 'so far')), h('div', {}, h('b', {}, hrs(x.week)), h('span', {}, 'this week')), x.pace != null ? h('div', {}, h('b', {}, hrs(x.pace)), h('span', {}, 'a week lately')) : null),
      ...x.decks.map(deckBars), x.fresh ? h('p', { class: 'small dim' }, `${x.fresh.toLocaleString('en')} new lines met since last week`) : null, ...x.levels.map((l) => levelRow(l, x.pace)),
      h('div', { class: 'row wrap acts' }, btn('Start', () => openApp('yuzu', (rt.statuses.yuzu?.actions || []).find((a) => a.id === 'review')?.url), 'sm primary'), btn('Something to watch or read', () => openApp('sudachi'), 'sm'), btn('Hours from before', () => baseSheet(x.base), 'sm ghost'))) },
    { id: 'next', name: 'Next', el: card({ class: 'rd', id: 'rd-next' }, title('Next', hint('Where the steps come from', ['The list of the licence office in Münster for a degree from outside the EU.', 'Rules change. Look at the office’s own page before you pay for or order anything.'])),
      ...next.map((s) => row(s)), ui.steps ? h('div', { class: 'rd-all' }, ...x.steps.filter((s) => !next.includes(s)).map((s) => row(s))) : null, h('div', { class: 'row acts' }, btn(ui.steps ? 'Shorter' : `All ${x.steps.length} steps`, () => { ui.steps = !ui.steps; redraw(); }, 'sm ghost'))) },
    { id: 'papers', name: 'Papers', el: card({ class: 'rd', id: 'rd-papers' }, title('Papers', h('span', { class: 'tiny dim' }, `${got} of ${papers.length}`)),
      ui.papers ? h('div', {}, h('p', { class: 'small dim' }, 'Any time'), ...papers.filter((p) => !p.fresh).map(paper), h('p', { class: 'small dim' }, 'Only about two months before you apply: they may be at most three months old'), ...papers.filter((p) => p.fresh).map(paper)) : h('p', { class: 'small' }, got || now >= fromKey('2027-09-01') ? 'What the office in Münster asks for.' : `Nothing to do before October 2027. ${apply?.done ? '' : 'Then the ones that never go old, first.'}`),
      h('div', { class: 'row acts' }, btn(ui.papers ? 'Shorter' : 'See the papers', () => { ui.papers = !ui.papers; redraw(); }, 'sm ghost'))) },
  ];
}
function baseSheet(v) { const i = input({ type: 'number', min: 0, max: 3000, step: 5, value: v || '', inputmode: 'numeric' }), close = sheet('Hours from before', [h('p', { class: 'small dim' }, 'German you did before Yuzu counted: a course, a teacher, an app. A rough number is fine.'), field('Hours', i), h('div', { class: 'row acts' }, btn('Save', () => { updateMore((m) => MO.put(m, 'road', { id: 'base', h: Math.max(0, Math.min(3000, +i.value || 0)) })); close(); }, 'primary'))]); }
/** What the small window of the road says. */
export const roadNow = (now) => { const x = numbers(now), l = x.levels.find((y) => !y.passed); return { ...x, level: l, next: R.nextSteps(x.steps, now, 1)[0] }; };
/** Today, on a day off: one line and one press. any: also on a shift day (its own window). */
export function roadCard(now, any = false) {
  if ((!any && SH.dayOf(model(), keyOf(now)).kind === 'work') || !live('goals').some((g) => !g.paused && /german|deutsch/i.test(g.name))) return null; const x = numbers(now), d = x.decks[0], l = x.levels.find((y) => !y.passed), nx = R.nextSteps(x.steps, now, 1)[0]; if (!l || (!x.done && !d)) return null;
  return card({ class: 'rd-today' }, h('button', { type: 'button', class: 'an-row', onClick: () => document.dispatchEvent(new CustomEvent('citrus:go', { detail: 'germany' })) }, art('de', 30), h('span', { class: 'grow' }, h('b', {}, `The road to ${l.id}, ${l.name}`), h('span', { class: 'an-t' }, [d?.current ? `${d.title} ${d.current}` : '', `${hrs(x.week)} this week`, nx ? nx.t.toLowerCase().replace(/^./, (c) => c.toUpperCase()) : ''].filter(Boolean).join(' · '))), ico('right', 18)));
}
// ── patterns
export function patternsCard(now = new Date()) {
  const s = MS.get(), entries = Object.values(s.journal || {}), german = {}; for (const a of ['yuzu:minutes', 'sudachi:german-minutes']) for (const [d, c] of Object.entries(rt.s.metricLog[a] || {})) german[d] = (german[d] || 0) + (+c?.v || 0);
  const met = new Set(Object.values(rt.index).flatMap((x) => x.rows || []).filter((r) => r.k === 'outing' && r.d).map((r) => r.d)), values = { mood: P.moods(s.dayLog, entries), energy: P.moods({}, entries, 'energy'), german }, l = P.find(values, P.facts({ model: model(), met, german }), now), n = Object.keys(values.mood).length;
  return card({ class: 'pt', id: 'patterns' }, title('Patterns', hint('What a pattern is', 'Two groups of days and their averages, from the last four months. It shows only with at least five days in each group and a clear gap. It does not know why, and it says nothing about your health.')),
    ...l.map((p) => { const w = P.say(p); return h('div', { class: 'pt-r' }, art(p.what === 'german' ? 'de' : p.what === 'energy' ? 'energy-4' : 'mood-4', 26), h('div', { class: 'grow' }, h('div', {}, w.text), h('div', { class: 'tiny dim' }, w.small))); }),
    l.length ? null : h('p', { class: 'small dim' }, n < 10 ? `They appear once about ten days have a flower${n ? `; ${n} ${n === 1 ? 'has' : 'have'} one` : ''}. Close the day gives one in a second.` : 'No clear pattern in the last four months.'));
}

// ── money and dates
const typed = () => MO.list(rt.more, 'money').filter((x) => !x.gone);
function mdRow(d, now, close) {
  const own = d.app === 'citrus', m = own ? null : SS.meta(d.app, rt.statuses[d.app]);
  return h('button', { type: 'button', class: 'dt', onClick: () => { if (own) typedSheet(d.id); else { close?.(); openApp(d.app, d.url); } } }, own ? h('span', { class: 'bx-ic' }, ico(d.sar ? 'money' : 'date', 16)) : appLogo(m, 20), h('span', { class: 'grow' }, d.title, d.sar ? h('span', { class: 'dim' }, ` · ${MN.sar(d.sar)}`) : null), h('span', { class: 'dt-w' }, inDays(d.date, now), h('span', { class: 'tiny dim' }, d.date.slice(0, 4) === String(now.getFullYear()) ? dm(d.date) : dmy(d.date))));
}
export const nearDates = (now, days = 14) => MN.ahead(rt.statuses, typed(), now, days).filter((d) => d.app === 'citrus' || d.sar);
/** What is coming and what went out, as rows. In a sheet on a phone, a column of Plan on a wide screen. */
function moneyRows(now, close, shut = null) {
    const l = MN.ahead(rt.statuses, typed(), now, 400), near = keyOf(addDays(now, 31)), soon = l.filter((d) => d.date <= near), later = l.filter((d) => d.date > near), sp = MN.spent(rt.statuses, typed(), now), sum = soon.reduce((t, d) => t + (d.sar || 0), 0);
    return [h('h3', {}, 'The next month'), ...soon.map((d) => mdRow(d, now, close)), soon.length ? null : h('p', { class: 'small dim' }, 'Nothing in the next month.'), sum ? h('p', { class: 'small dim' }, `${MN.sar(sum)} of bills in it.`) : null,
      later.length ? h('details', {}, h('summary', {}, `Later · ${later.length}`), ...later.slice(0, 40).map((d) => mdRow(d, now, close))) : null,
      h('h3', {}, 'What went out'), ...sp.map((x) => h('div', { class: 'md-s' }, h('span', { class: 'grow' }, x.label, h('span', { class: 'tiny dim' }, ` ${x.when}`)), h('b', {}, MN.sar(x.sar)))), sp.length ? null : h('p', { class: 'small dim' }, 'Nothing yet. Type “coffee 18” or “paid internet 287” in the box.'),
      ...(sp.find((x) => x.items)?.items || []).slice(0, 8).map((t) => h('button', { type: 'button', class: 'md-i', onClick: () => typedSheet(t.id) }, h('span', { class: 'grow' }, t.title), h('span', {}, MN.sar(t.sar)), h('span', { class: 'tiny dim' }, dm(t.date)))),
      h('div', { class: 'row wrap acts' }, btn('Add a date or money', () => { close(); openBox(); }, shut ? 'primary' : 'sm'), shut ? btn('Close', () => close(), 'ghost') : null)].filter(Boolean);
}
export const moneyCard = (now = new Date()) => card({ class: 'md' }, title('Money and dates'), ...moneyRows(now, () => {}));
export function moneySheet(now = new Date()) {
  const body = h('div', { class: 'md' }); let close = () => {}; const paint = () => body.replaceChildren(...moneyRows(now, () => close(), true));
  paint(); close = sheet('Money and dates', body); again = () => { if (body.isConnected) paint(); };
}
let again = () => {};
export function typedSheet(id) {
  const x = MO.get(rt.more, 'money', id); if (!x) return; const t = input({ value: x.title, maxlength: 80 }), d = input({ type: 'date', value: x.date || '' }), s = input({ type: 'number', min: 0, step: 1, inputmode: 'decimal', value: x.sar || '' });
  const close = sheet('Change it', [field('What', t), h('div', { class: 'grid2' }, field('Day', d), field('SAR', s)), h('div', { class: 'row wrap acts' }, btn('Save', () => { if (!t.value.trim() || !d.value) { toast('It needs a name and a day'); return; } updateMore((m) => MO.put(m, 'money', { ...x, title: t.value.trim().slice(0, 80), date: d.value, sar: Math.max(0, +s.value || 0) })); close(); again(); }, 'primary'),
    btn('Delete', () => { close(); updateMore((m) => MO.remove(m, 'money', id)); again(); toast('Deleted', '', { label: 'Undo', run: () => { updateMore((m) => MO.put(m, 'money', x)); again(); } }); }, 'ghost'))]);
}
