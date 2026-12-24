// Plan: the week (your goals in one bar each, then one line per day that opens into the whole day, ui-day.js), Aims with milestones, and
// the Year. Everything is a suggestion until you keep it.
import { yearCard } from './ui-year.js';
import { h, keyOf, addDays, fromKey, hm, fmtDur, DAY_NAMES, DAY_SHORT, dm, uid, toast, toMin } from './util.js';
import { rt, update, model, suggestions } from './sync.js';
import * as ST from './store.js';
import * as SH from './shifts.js';
import { goalWeek, weekStart } from './planner.js';
import { germanWeek } from './insights.js';
import { aimProgress } from './planjson.js';
import { familyApps } from './registry.js';
import { card, title, btn, chip, bar, sheet, field, input, select, seg } from './ui.js';
import { colorOf, acrossCard, reviewsCard } from './ui-today.js';
import { dayList, line, lineSheet, modeSeg, keep, toCalendar } from './ui-day.js';
import { hint } from './hint.js';
import { folds } from './cards.js';
import { germanyView, patternsCard, moneySheet, moneyCard } from './ui-road.js';
import { ico } from './icons.js';
import * as PL from './places.js';
import { linksByAim } from './ui-mind.js';

const ui = { seg: 'week', days: 7, open: null };
/** Week, Germany, Aims or Year. */
export const planPart = (v) => { if (['week', 'germany', 'aims', 'year'].includes(v)) ui.seg = v; };
const redraw = () => document.dispatchEvent(new Event('citrus:render'));
const AREAS = [['study', 'Study'], ['fitness', 'Fitness'], ['social', 'Social'], ['rest', 'Rest'], ['habit', 'Habit'], ['other', 'Other']];

function weekCard(sugList, now) {
  const goals = ST.live(rt.s, 'goals').sort((a, b) => b.hoursPerWeek - a.hoursPerWeek), ws = weekStart(now), m = model(); let shifts = 0, work = 0;
  const rows = goals.filter((g) => !g.paused).map((g) => {
    const w = goalWeek(rt.s, g, sugList, now), c = g.color || ST.AREA_COLOR[g.area];
    // German is counted from what you really did (Yuzu's minutes, German films and books), not from what was planned
    const real = /german|deutsch/i.test(g.name) ? germanWeek(rt.s, keyOf(ws)) : null; if (real) w.done = Math.max(w.done, real.total);
    const planned = w.acc + w.sugg, words = [w.done ? `${fmtDur(w.done)} done` : '', planned ? `${fmtDur(planned)} ${w.done ? 'more ' : ''}in the plan` : '', w.past ? `${fmtDur(w.past)} planned earlier` : ''].filter(Boolean).join(', ');
    return h('div', { class: 'gl', style: { '--c': c } }, h('span', { class: 'n' }, g.name), h('span', { class: 'm' }, words || 'nothing yet'), bar([{ v: w.done, cls: 'd' }, { v: w.acc + w.past, cls: 'a' }, { v: w.sugg, cls: 's' }], w.target));
  });
  for (let i = 0; i < 7; i++) { const d = SH.dayOf(m, keyOf(addDays(ws, i))); if (d.kind === 'work') { shifts++; if (d.start != null) work += d.end - d.start; } }
  return card({ class: 'week' }, title('This week', shifts ? chip(`${shifts} shift${shifts === 1 ? '' : 's'}${work ? `, ${Math.round(work / 60)} h` : ''}`, 'soft') : null, hint('About this week', 'Full colour is done, lighter is planned. German counts what you really did in Yuzu and MyLibrary. The whole bar is the hours you wish for in a week, which you set under Goals. It is a wish, not a limit and not a duty.')),
    ...rows, h('div', { class: 'row wrap acts' }, btn('Goals', goalsSheet, 'sm'), sugList.length > 1 ? btn('Keep the whole plan', () => { const n = sugList.filter((b) => toCalendar(b)).length, go = () => { const before = rt.s; for (const b of sugList) keep(b); toast('Kept', '', { label: 'Undo', run: () => update(() => before) }); }; const close = sheet('Keep the whole plan?', [h('p', {}, `${sugList.length} things over the next days${n ? `. ${n} of them go on your Citrus calendar; learning stays in here` : ', all inside Citrus'}.`), h('div', { class: 'row acts' }, btn('Keep', () => { close(); go(); }, 'primary'), btn('Not now', () => close(), 'ghost'))]); }, 'sm') : null));
}
function ribbon(k, l) {
  const parts = l.rows.filter((r) => r.kind !== 'eat').map((r) => h('i', { class: `r-${r.kind === 'block' ? `bk ${r.of === 'sug' ? 'sg' : ''}` : r.kind === 'event' ? 'ev' : r.kind === 'leave' ? 'rest' : r.kind === 'shift' && SH.isNight(SH.dayOf(model(), k)) ? 'night' : r.kind}`, style: { left: `${r.start / 14.4}%`, width: `${Math.max(0.8, (Math.min(1440, r.end) - r.start) / 14.4)}%`, background: r.b ? colorOf(r.b) : null } }));
  parts.unshift(h('i', { class: 'r-sleep', style: { left: 0, width: `${l.fr.wake / 14.4}%` } }));
  if (k === keyOf(new Date())) { const n = new Date(); parts.push(h('b', { class: 'r-now', style: { left: `${(n.getHours() * 60 + n.getMinutes()) / 14.4}%` } })); }
  return h('span', { class: 'ribbon', 'aria-hidden': 'true' }, ...parts);
}
/** One line per day; press it for the whole day. */
function dayRow(k, day, now) {
  const l = dayList(k, now, { days: { [k]: day } }), d = SH.dayOf(model(), k), date = fromKey(k), today = k === keyOf(now), on = ui.open === k || (ui.open === null && today), things = l.rows.filter((r) => r.b || r.kind === 'event');
  const what = d.kind === 'work' ? `${SH.shiftTitle(d)}${d.start != null ? ` ${hm(d.start)} to ${hm(d.end)}` : ''}` : d.kind === 'leave' ? d.label || 'Leave' : d.kind === 'off' ? (SH.tailEnd(model(), k) ? 'Off, after a night' : 'Day off') : 'Not in your rota yet';
  return h('div', { class: `pd ${on ? 'on' : ''}`, id: `pd-${k}` },
    h('button', { type: 'button', class: 'pd-row', 'aria-expanded': String(on), onClick: () => { ui.open = on ? '' : k; redraw(); } }, h('span', { class: 'pd-d' }, h('b', {}, today ? 'Today' : DAY_SHORT[date.getDay()]), h('span', { class: 'tiny dim' }, dm(k))),
      h('span', { class: 'grow' }, h('span', { class: 'pd-w' }, d.kind === 'work' ? PL.placeIcon(d, 18) : null, what), h('span', { class: 'pd-t' }, on ? '' : things.slice(0, 3).map((r) => r.title).join(' · ')), ribbon(k, l)), ico(on ? 'up' : 'down', 18)),
    on ? h('div', { class: 'pd-more' }, ...l.rows.map((r) => line(r, k, now)), modeSeg(k, l.fr), h('div', { class: 'row acts' }, btn('Add something', () => addSheet(k), 'sm ghost'))) : null);
}
// ── a wide screen: the week as seven columns with their hours, the chosen day beside it, then money and dates
/** Side by side when they overlap: each block gets a lane, and the number of lanes its group needs. */
export function lanes(list) {
  const out = []; let group = [], end = -1; const close = () => { const n = Math.max(1, ...group.map((x) => x.lane + 1)); for (const x of group) out.push({ ...x, n }); group = []; };
  for (const r of [...list].sort((a, b) => a.start - b.start || b.end - a.end)) { const e = Math.max(r.end, r.start + 24); if (r.start >= end) { close(); end = -1; } const used = new Set(group.filter((x) => x.e > r.start).map((x) => x.lane)); let lane = 0; while (used.has(lane)) lane++; group.push({ r, e, lane }); end = Math.max(end, e); }
  close(); return out;
}
function weekGrid(keys, p, now, picked, onDay = null) {
  const all = keys.map((k) => ({ k, l: dayList(k, now, { days: { [k]: p.days[k] } }), d: SH.dayOf(model(), k) })), shown = (l) => l.rows.filter((r) => r.of !== 'free' && r.kind !== 'sleep' && r.start < 1440);
  const from = Math.max(0, Math.min(8 * 60, ...all.flatMap(({ l }) => shown(l).map((r) => r.start))) - 30), h0 = Math.floor(from / 60), span = 24 - h0, pos = (m) => `${((m / 60 - h0) / span) * 100}%`, today = keyOf(now), mins = now.getHours() * 60 + now.getMinutes();
  const col = ({ k, l, d }) => h('div', { class: `wg-col ${k === picked ? 'on' : ''} ${k === today ? 'today' : ''}` },
    l.fr.wake > h0 * 60 ? h('i', { class: 'wg-sleep', style: { top: 0, height: pos(l.fr.wake) } }) : null, l.fr.bed && l.fr.bed.start > l.fr.wake && l.fr.bed.start < 1440 ? h('i', { class: 'wg-sleep', style: { top: pos(l.fr.bed.start), bottom: 0 } }) : null,
    ...lanes(shown(l)).map(({ r, lane, n }) => { const end = Math.min(1440, r.end), len = end - r.start, c = r.b ? colorOf(r.b) : r.kind === 'shift' ? (SH.isNight(d) ? 'var(--night)' : 'var(--seg1)') : r.kind === 'event' ? 'var(--seg5)' : 'var(--dim)';
      return h('button', { type: 'button', class: `wg-b k-${r.kind} ${r.of} ${len < 40 ? 'short' : len <= 75 ? 'mid' : ''} ${r.b?.status === 'done' ? 'done' : ''}`, style: { '--c': c, top: pos(r.start), height: `${(Math.max(len, 22) / 60 / span) * 100}%`, left: `${(lane / n) * 100}%`, width: `${100 / n}%` }, title: `${hm(r.start)} to ${hm(end)}, ${r.title}`, onClick: () => { ui.open = k; lineSheet(r, k); } }, h('b', {}, r.title), len < 40 ? null : h('span', {}, `${hm(r.start)} to ${hm(end)}`)); }),
    k === today && mins > h0 * 60 ? h('b', { class: 'wg-now', style: { top: pos(mins) }, 'aria-hidden': 'true' }) : null);
  const top = ({ k, d }) => { const dt = fromKey(k); return h('button', { type: 'button', class: `wg-h ${k === picked ? 'on' : ''}`, 'aria-pressed': String(k === picked), onClick: () => { ui.open = k; if (onDay) onDay(k); else redraw(); } }, h('span', { class: 'wg-d' }, h('b', {}, k === today ? 'Today' : DAY_SHORT[dt.getDay()]), h('span', {}, dm(k))), h('span', { class: 'wg-s' }, d.kind === 'work' ? PL.placeIcon(d, 18) : null, d.kind === 'work' ? SH.shiftTitle(d) : d.kind === 'leave' ? d.label || 'Leave' : d.kind === 'off' ? 'Off' : 'Not known yet')); };
  return card({ class: 'wg', style: { '--n': keys.length, '--h': span } }, h('span', { class: 'wg-corner' }), ...all.map(top), h('div', { class: 'wg-hours', 'aria-hidden': 'true' }, ...Array.from({ length: span }, (_, i) => h('span', { style: { top: pos((h0 + i) * 60) } }, String(h0 + i).padStart(2, '0')))), ...all.map(col));
}
function wideWeek(p, now) {
  const keys = Object.keys(p.days).slice(0, 7), picked = keys.includes(ui.open) ? ui.open : keys[0], l = dayList(picked, now, { days: { [picked]: p.days[picked] } }), d = fromKey(picked);
  return h('div', { class: 'pw' }, weekGrid(keys, p, now, picked),
    h('div', { class: 'pw-s' }, card({ class: 'day' }, title(picked === keyOf(now) ? 'Today' : `${DAY_NAMES[d.getDay()]} ${dm(picked)}`), ...l.rows.map((r) => line(r, picked, now)), modeSeg(picked, l.fr), h('div', { class: 'row acts' }, btn('Add something', () => addSheet(picked), 'sm ghost'))), weekCard(p.list, now)),
    h('div', { class: 'pw-s' }, moneyCard(now), ...folds('plan', [{ id: 'across', name: 'This week in numbers', el: acrossCard() }, { id: 'reviews', name: 'Weekly reviews', el: reviewsCard() }])));
}
/** For the windows of Today: the hours you wish for, and the next seven days (a list, or side by side when the window has the whole width). */
export const goalsWindow = (now) => weekCard(suggestions(7, now).list, now);
export function daysWindow(now, size) {
  const p = suggestions(7, now), keys = Object.keys(p.days).slice(0, 7), go = () => { planPart('week'); document.dispatchEvent(new CustomEvent('citrus:go', { detail: 'plan' })); };
  return size === 'x' ? weekGrid(keys, p, now, keys.includes(ui.open) ? ui.open : keys[0], go) : card({ class: 'pdays' }, title('The next days'), ...keys.map((k) => dayRow(k, p.days[k], now)));
}
function addSheet(k) {
  const goals = ST.live(rt.s, 'goals');
  const t = input({ placeholder: 'What', maxlength: 60 }), s = input({ type: 'time', value: '18:00' }), e = input({ type: 'time', value: '19:00' });
  let goalId = ''; const g = select([['', 'No goal'], ...goals.map((x) => [x.id, x.name])], '', (v) => { goalId = v; if (!t.value) t.value = goals.find((x) => x.id === v)?.name || ''; });
  const close = sheet(`Add to ${DAY_NAMES[fromKey(k).getDay()]} ${dm(k)}`, [field('What', t), field('Goal', g), h('div', { class: 'grid2' }, field('From', s), field('To', e)),
    h('div', { class: 'row acts' }, btn('Add', () => { const st = toMin(s.value), en = toMin(e.value); if (!t.value.trim() || st == null || en == null || en <= st) { toast('Add what it is, and the times'); return; } const gg = goals.find((x) => x.id === goalId); keep({ id: `s-${uid()}`, date: k, start: st, end: en, title: t.value.trim().slice(0, 60), goalId, app: gg?.app || '' }); close(); }, 'primary'))]);
}
export function goalsSheet() {
  const body = h('div', { class: 'goals-ed' });
  const paint = () => {
    body.replaceChildren(h('p', { class: 'small dim' }, 'Hours per week drive the planner. Link a goal to an app so what that app asks for counts toward it.'),
      ...ST.live(rt.s, 'goals').sort((a, b) => a.name.localeCompare(b.name)).map((g) => {
        const set = (patch) => { update((s) => ST.put(s, 'goals', { ...g, ...patch }), { quiet: true }); };
        return h('div', { class: 'ged' },
          input({ value: g.name, 'aria-label': 'Goal name', maxlength: 60, onChange: (e) => set({ name: e.target.value.trim() || g.name }) }),
          h('div', { class: 'row wrap' },
            field('Hours / week', input({ type: 'number', min: 0, max: 40, step: 0.5, value: g.hoursPerWeek, onChange: (e) => set({ hoursPerWeek: Math.max(0, Math.min(40, +e.target.value || 0)) }) })),
            field('Kind', select(AREAS, g.area, (v) => set({ area: v }))),
            field('App', select([['', 'None'], ...familyApps().map((a) => [a.id, a.name])], g.app || '', (v) => set({ app: v }))),
            field('Block (min)', input({ type: 'number', min: 15, max: 240, step: 15, value: g.minBlock || 30, onChange: (e) => set({ minBlock: +e.target.value || 30 }) })),
            field('Up to (min)', input({ type: 'number', min: 15, max: 300, step: 15, value: g.maxBlock || 90, onChange: (e) => set({ maxBlock: +e.target.value || 90 }) }))),
          h('div', { class: 'row' }, btn(g.paused ? 'Resume' : 'Pause', () => { set({ paused: !g.paused }); paint(); }, 'sm ghost'), btn('Delete', () => { if (confirm(`Delete “${g.name}”?`)) { update((s) => ST.remove(s, 'goals', g.id)); paint(); } }, 'sm ghost bad')));
      }),
      btn('+ New goal', () => { update((s) => ST.put(s, 'goals', { id: `g-${uid()}`, name: 'New goal', area: 'study', hoursPerWeek: 2 }), { quiet: true }); paint(); }, 'sm'));
  };
  paint(); sheet('Weekly goals', body, { onClose: () => update((s) => ({ ...s })) });
}
const plur = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** What Mind has pointing at an aim: tasks open/done, habits, journal pages, notes. */
function linkLine(l) {
  if (!l) return null;
  const bits = [l.tasks ? `${l.done}/${l.tasks} tasks done${l.doneWeek ? ` (${l.doneWeek} this week)` : ''}` : '', l.habits ? plur(l.habits, 'habit') : '', l.entries ? plur(l.entries, 'journal page') : '', l.notes ? plur(l.notes, 'note') : ''].filter(Boolean);
  return bits.length ? h('div', { class: 'tiny dim aim-links' }, bits.join(' · ')) : null;
}
function aimsView() {
  const links = linksByAim();
  const aims = ST.live(rt.s, 'aims').sort((a, b) => (a.status === 'done') - (b.status === 'done') || (a.deadline || '9').localeCompare(b.deadline || '9'));
  return [card({}, title('Aims', btn('+ Aim', () => aimSheet(), 'sm')), aims.length ? null : h('p', { class: 'small dim' }, 'Bigger objectives with milestones, e.g. “German B2”. Tasks, habits, notes and journal pages in Mind can point at them.'),
    ...aims.map((a) => { const p = aimProgress(a), c = ST.AREA_COLOR[a.area] || 'var(--seg6)';
      return h('div', { class: `aim ${a.status}`, style: { '--c': c } },
        h('div', { class: 'row' }, h('b', { class: 'grow' }, a.title), a.deadline ? chip(`by ${a.deadline.slice(0, 4) === String(new Date().getFullYear()) ? dm(a.deadline) : `${a.deadline.slice(5, 7)}/${a.deadline.slice(0, 4)}`}`, 'soft') : null, chip(`${p}%`, p >= 100 ? 'ok' : ''), btn('Edit', () => aimSheet(a), 'sm ghost')),
        bar([{ v: p, cls: 'd', color: c }], 100),
        linkLine(links[a.id]),
        h('div', { class: 'ms' }, ...(a.milestones || []).map((m, i) => h('label', { class: 'msi' }, h('input', { type: 'checkbox', checked: m.done ? true : null, onChange: (e) => update((s) => { const ms = a.milestones.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)); return ST.put(s, 'aims', { ...a, milestones: ms, status: ms.length && ms.every((x) => x.done) ? 'done' : 'active' }); }) }), h('span', {}, m.title))))); }))];
}
function aimSheet(a = null) {
  const t = input({ value: a?.title || '', placeholder: 'e.g. German B2', maxlength: 80 }), d = input({ type: 'date', value: a?.deadline || '' });
  let area = a?.area || 'study'; const ar = select(AREAS, area, (v) => { area = v; });
  const ms = h('textarea', { class: 'inp', rows: 6, placeholder: 'One milestone per line' }); ms.value = (a?.milestones || []).map((m) => (m.done ? '✓ ' : '') + m.title).join('\n');
  const close = sheet(a ? 'Edit aim' : 'New aim', [field('Aim', t), field('Kind', ar), field('Deadline', d), field('Milestones', ms),
    h('div', { class: 'row acts' }, btn('Save', () => { if (!t.value.trim()) { toast('Name the aim'); return; }
      const lines = ms.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 20);
      const milestones = lines.map((l, i) => ({ id: a?.milestones?.[i]?.id || `m${uid()}`, title: l.replace(/^✓\s*/, '').slice(0, 80), done: /^✓/.test(l) }));
      update((s) => ST.put(s, 'aims', { id: a?.id || `a-${uid()}`, title: t.value.trim().slice(0, 80), area, deadline: d.value || '', milestones, status: milestones.length && milestones.every((m) => m.done) ? 'done' : 'active', progress: a?.progress || 0 })); close(); }, 'primary'),
      a ? btn('Delete', () => { if (confirm('Delete this aim?')) { update((s) => ST.remove(s, 'aims', a.id)); close(); } }, 'ghost bad') : null)]);
}
function yearView(now) {
  const y = now.getFullYear(), list = ST.live(rt.s, 'resolutions').filter((r) => r.year === y).sort((a, b) => a.done - b.done || a.title.localeCompare(b.title));
  const t = input({ placeholder: `A resolution for ${y}`, maxlength: 80 });
  const add = () => { if (!t.value.trim()) return; update((s) => ST.put(s, 'resolutions', { id: `r-${uid()}`, title: t.value.trim().slice(0, 80), year: y, done: false })); };
  t.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
  const done = list.filter((r) => r.done).length;
  return [card({}, title(`For ${y}`, done ? h('span', { class: 'tiny dim' }, `${done} done`) : null),
    ...list.map((r) => h('label', { class: `res ${r.done ? 'done' : ''}` }, h('input', { type: 'checkbox', checked: r.done ? true : null, onChange: (e) => update((s) => ST.put(s, 'resolutions', { ...r, done: e.target.checked })) }), h('span', { class: 'grow' }, r.title), h('button', { class: 'btn ghost icon sm', type: 'button', 'aria-label': `Delete ${r.title}`, onClick: () => update((s) => ST.remove(s, 'resolutions', r.id)) }, ico('close', 16)))),
    h('div', { class: 'row' }, t, btn('Add', add, 'sm')))];
}
export function renderPlan(now = new Date(), { compact = false, wide = false } = {}) {
  const segBar = seg([['week', 'Week'], ['germany', 'Germany'], ['aims', 'Aims'], ['year', 'Year']], ui.seg, (v) => { planPart(v); document.dispatchEvent(new Event('citrus:render')); }, 'Plan sections');
  if (ui.seg === 'germany') return [segBar, ...folds('plan', germanyView(now))];
  if (ui.seg === 'aims') return [segBar, ...aimsView()];
  if (ui.seg === 'year') return [segBar, ...folds('plan', [{ id: 'grid', name: 'Your year', el: yearCard(now) }, { id: 'patterns', name: 'Patterns', el: patternsCard(now) }]), ...yearView(now)];
  const days = Math.max(ui.days || 7, Math.min(10, ST.setting(rt.s, 'planDays') || 7)), p = suggestions(days, now), keys = Object.keys(p.days);
  if (wide && !compact) return [segBar, wideWeek(p, now)];
  return [segBar, weekCard(p.list, now), card({ class: 'pdays' }, ...keys.map((k) => dayRow(k, p.days[k], now)), days < 10 ? btn('Three more days', () => { ui.days = 10; redraw(); }, 'sm ghost') : null), h('button', { type: 'button', class: 'menu-row md-open', onClick: () => moneySheet(now) }, ico('money'), h('span', { class: 'grow' }, 'Money and dates'), ico('right', 18)), ...(compact ? [] : folds('plan', [{ id: 'across', name: 'This week in numbers', el: acrossCard(), shut: true }, { id: 'reviews', name: 'Weekly reviews', el: reviewsCard(), shut: true }]))];
}
