// Plan: the week (each goal's done / accepted / suggested against its target, then a card per day with your shift, events,
// accepted blocks and suggestions to accept), Aims with milestones, and the Year's resolutions. Nothing is planned until you accept.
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
import { colorOf, acceptBlock, acrossCard, reviewsCard } from './ui-today.js';
import { linksByAim } from './ui-mind.js';

const ui = { seg: 'week', days: (() => { try { return +localStorage.getItem('citrus.planDays') || 0; } catch { return 0; } })() };
const AREAS = [['study', 'Study'], ['fitness', 'Fitness'], ['social', 'Social'], ['rest', 'Rest'], ['habit', 'Habit'], ['other', 'Other']];

function weekCard(sugList, now) {
  const goals = ST.live(rt.s, 'goals').sort((a, b) => b.hoursPerWeek - a.hoursPerWeek);
  const ws = weekStart(now), we = addDays(ws, 6);
  const rows = goals.map((g) => {
    const w = goalWeek(rt.s, g, sugList, now), c = g.color || ST.AREA_COLOR[g.area];
    // German is counted from what you really did (Yuzu's minutes, German films and books), not from what was planned
    const real = /german|deutsch/i.test(g.name) ? germanWeek(rt.s, keyOf(ws)) : null; if (real) w.done = Math.max(w.done, real.total);
    return h('div', { class: `gl ${g.paused ? 'paused' : ''}`, style: { '--c': c } }, h('span', { class: 'dot' }), h('span', { class: 'n' }, g.name),
      bar([{ v: w.done, cls: 'd' }, { v: w.acc, cls: 'a' }, { v: w.sugg, cls: 's' }], w.target),
      h('span', { class: 'm' }, g.paused ? 'paused' : `${fmtDur(w.done + w.acc)}${w.sugg ? ` +${fmtDur(w.sugg)}` : ''} / ${fmtDur(w.target)}`),
      real?.total ? h('span', { class: 'gl-real tiny dim' }, [real.cards ? `cards ${fmtDur(real.cards)}` : '', real.media ? `German films, shows, books ${fmtDur(real.media)}` : ''].filter(Boolean).join(' · ')) : null);
  });
  const m = model(); let work = 0, off = 0;
  for (let i = 0; i < 7; i++) { const d = SH.dayOf(m, keyOf(addDays(ws, i))); if (d.kind === 'work' && d.start != null) work += d.end - d.start; else if (d.kind === 'off' || d.kind === 'leave') off++; }
  return card({ class: 'week' }, title(`This week · ${dm(keyOf(ws))}–${dm(keyOf(we))}`, work ? chip(`work ${fmtDur(work)}`, work > 48 * 60 ? 'bad' : 'soft') : null, off ? chip(`${off} off`, 'soft') : null),
    ...rows, h('div', { class: 'key tiny dim' }, h('i', { class: 'd' }), 'done', h('i', { class: 'a' }), 'accepted', h('i', { class: 's' }), 'suggested'),
    h('div', { class: 'row wrap acts' }, btn('Edit goals', goalsSheet, 'sm'), h('span', { class: 'grow' }),
      sugList.length ? btn(`Accept ${sugList.length} in ${ui.days || ST.setting(rt.s, 'planDays')} days`, () => { for (const b of sugList) acceptBlock(b); toast('Accepted: on your plan and calendar'); }, 'sm primary') : chip('All accepted', 'ok')));
}
function ribbon(k, day) {
  const m = model(), parts = [];
  for (const b of SH.busy(m, k, { wake: ST.setting(rt.s, 'wake'), sleep: ST.setting(rt.s, 'sleep'), postNightWake: ST.setting(rt.s, 'postNightWake'), buffer: 0 })) parts.push(h('i', { class: `r-${b.kind}`, style: { left: `${b.start / 14.4}%`, width: `${(b.end - b.start) / 14.4}%` } }));
  for (const e of rt.events[k] || []) parts.push(h('i', { class: 'r-ev', style: { left: `${e.start / 14.4}%`, width: `${(e.end - e.start) / 14.4}%` } }));
  for (const b of [...ST.live(rt.s, 'blocks').filter((x) => x.date === k && x.status !== 'skipped'), ...(day?.blocks || [])]) parts.push(h('i', { class: `r-bk ${b.status === 'suggested' ? 'sg' : ''}`, style: { left: `${b.start / 14.4}%`, width: `${Math.max(0.6, (b.end - b.start) / 14.4)}%`, background: colorOf(b) } }));
  if (k === keyOf(new Date())) { const n = new Date(); parts.push(h('b', { class: 'r-now', style: { left: `${(n.getHours() * 60 + n.getMinutes()) / 14.4}%` } })); }
  return h('div', { class: 'ribbon', 'aria-hidden': 'true' }, ...parts);
}
function dayCard(k, day, now) {
  const d = SH.dayOf(model(), k), date = fromKey(k), today = keyOf(now);
  const acc = ST.live(rt.s, 'blocks').filter((b) => b.date === k && b.status !== 'skipped');
  const rows = [
    ...(d.kind === 'work' && d.start != null ? [{ t: d.start, el: h('div', { class: 'blk shift' }, h('span', { class: 't' }, `${hm(d.start)}–${hm(d.end)}`), h('span', { class: 'grow' }, d.label || d.code, d.with?.length ? h('span', { class: 'tiny dim' }, ` · with ${d.with.join(', ')}`) : null)) }] : []),
    ...(rt.events[k] || []).map((e) => ({ t: e.start, el: h('div', { class: 'blk ev' }, h('span', { class: 't' }, `${hm(e.start)}–${hm(e.end)}`), h('span', { class: 'grow' }, e.title)) })),
    ...acc.map((b) => ({ t: b.start, el: h('div', { class: `blk ${b.status}`, style: { '--c': colorOf(b) } }, h('span', { class: 't' }, `${hm(b.start)}–${hm(b.end)}`), h('span', { class: 'grow' }, b.title),
      b.status === 'done' ? chip('done ✓', 'ok') : k <= today ? btn('Done', () => update((s) => ST.put(s, 'blocks', { ...b, status: 'done' })), 'sm ghost') : null,
      btn('Move', () => moveSheet(b), 'sm ghost'), h('button', { class: 'btn ghost icon sm', type: 'button', 'aria-label': `Remove ${b.title}`, onClick: () => update((s) => ST.remove(s, 'blocks', b.id)) }, '✕')) })),
    ...(day?.blocks || []).map((b) => ({ t: b.start, el: h('div', { class: 'blk sug', style: { '--c': colorOf(b) } }, h('span', { class: 't' }, `${hm(b.start)}–${hm(b.end)}`), h('span', { class: 'grow' }, b.title, b.reason ? h('span', { class: 'tiny dim' }, ` · ${b.reason}`) : null), btn('Accept', () => acceptBlock(b), 'sm')) })),
  ].sort((a, b) => a.t - b.t).map((r) => r.el);
  const kindChip = { day: chip(SH.placeOf(d) || 'shift', 'sh'), night: chip(`${SH.placeOf(d) || ''} night`.trim(), 'sh n'), postnight: chip('post-night', 'sh n'), off: chip('off', 'soft'), leave: chip(d.label || 'leave', 'ok'), unknown: chip('no shift info', 'soft') }[day?.kind || 'unknown'];
  return card({ class: `pday ${k < today ? 'past' : ''}`, id: `pd-${k}` },
    h('div', { class: 'card-h' }, h('h2', {}, k === today ? `Today · ${DAY_NAMES[date.getDay()]} ${dm(k)}` : k === keyOf(addDays(now, 1)) ? `Tomorrow · ${DAY_NAMES[date.getDay()]} ${dm(k)}` : `${DAY_NAMES[date.getDay()]} ${dm(k)}`), kindChip),
    day?.note ? h('div', { class: 'tiny dim' }, day.note) : null, ribbon(k, day),
    rows.length ? h('div', { class: 'blks' }, ...rows) : h('div', { class: 'small dim' }, day?.kind === 'day' || day?.kind === 'night' ? 'Rest around your shift.' : 'Nothing planned.'),
    h('div', { class: 'row acts' }, btn('+ Add', () => addSheet(k), 'sm ghost')));
}
function moveSheet(b) {
  const s = input({ type: 'time', value: hm(b.start) }), e = input({ type: 'time', value: hm(b.end) }), d = input({ type: 'date', value: b.date });
  const close = sheet('Move block', [h('p', { class: 'small' }, b.title), field('Day', d), field('Start', s), field('End', e),
    h('div', { class: 'row acts' }, btn('Save', () => { const st = toMin(s.value), en = toMin(e.value); if (st == null || en == null || en <= st || !d.value) { toast('Check the times'); return; } update((x) => ST.put(x, 'blocks', { ...b, date: d.value, start: st, end: en })); close(); }, 'primary'))]);
}
function addSheet(k) {
  const goals = ST.live(rt.s, 'goals');
  const t = input({ placeholder: 'What', maxlength: 60 }), s = input({ type: 'time', value: '18:00' }), e = input({ type: 'time', value: '19:00' });
  let goalId = ''; const g = select([['', 'No goal'], ...goals.map((x) => [x.id, x.name])], '', (v) => { goalId = v; if (!t.value) t.value = goals.find((x) => x.id === v)?.name || ''; });
  const close = sheet(`Add to ${dm(k)}`, [field('Title', t), field('Goal', g), field('Start', s), field('End', e),
    h('div', { class: 'row acts' }, btn('Add', () => { const st = toMin(s.value), en = toMin(e.value); if (!t.value.trim() || st == null || en == null || en <= st) { toast('Add a title and times'); return; } const gg = goals.find((x) => x.id === goalId); update((x) => ST.put(x, 'blocks', { id: `b-${uid()}`, date: k, start: st, end: en, title: t.value.trim().slice(0, 60), goalId, app: gg?.app || '', status: 'accepted' })); close(); }, 'primary'))]);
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
  return bits.length ? h('div', { class: 'tiny dim aim-links' }, '🫖 ', bits.join(' · ')) : null;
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
  return [card({}, title(`${y} · ${done}/${list.length} done`),
    ...list.map((r) => h('label', { class: `res ${r.done ? 'done' : ''}` }, h('input', { type: 'checkbox', checked: r.done ? true : null, onChange: (e) => update((s) => ST.put(s, 'resolutions', { ...r, done: e.target.checked })) }), h('span', { class: 'grow' }, r.title), h('button', { class: 'btn ghost icon sm', type: 'button', 'aria-label': `Delete ${r.title}`, onClick: () => update((s) => ST.remove(s, 'resolutions', r.id)) }, '✕'))),
    h('div', { class: 'row' }, t, btn('Add', add, 'sm')))];
}
export function renderPlan(now = new Date(), { compact = false } = {}) {
  const segBar = seg([['week', 'Week'], ['aims', 'Aims'], ['year', 'Year']], ui.seg, (v) => { ui.seg = v; document.dispatchEvent(new Event('citrus:render')); }, 'Plan sections');
  if (ui.seg === 'aims') return [segBar, ...aimsView()];
  if (ui.seg === 'year') return [segBar, yearCard(now), ...yearView(now)];
  const days = ui.days || ST.setting(rt.s, 'planDays'), p = suggestions(days, now), keys = Object.keys(p.days);
  const horizon = seg([[3, '3 days'], [7, 'Week'], [10, '10 days']], days, (v) => { ui.days = v; try { localStorage.setItem('citrus.planDays', String(v)); } catch {} document.dispatchEvent(new Event('citrus:render')); }, 'How far ahead');
  return [h('div', { class: 'row wrap plan-top' }, segBar, horizon), weekCard(p.list, now), ...keys.map((k) => dayCard(k, p.days[k], now)), compact ? null : acrossCard(), compact ? null : reviewsCard()];
}
