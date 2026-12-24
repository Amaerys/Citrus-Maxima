// The day around your shift on the screen (3.6): one card on Today, the same list inside each day of Plan, a sheet for one line of it, and
// the two short sheets you open yourself, the start and the end of the day. What it says is worked out in dayplan.js and planner.js.
import { h, keyOf, addDays, fromKey, hm, fmtDur, toMin, relDay, toast, DAY_NAMES } from './util.js';
import { rt, update, updateMore, model, suggestions, dayFrame } from './sync.js';
import * as ST from './store.js';
import * as SH from './shifts.js';
import * as MO from './more.js';
import * as D from './dayplan.js';
import * as PL from './places.js';
import * as SS from './status.js';
import * as MIND from './ui-mind.js';
import { appLogo } from './logo.js';
import { card, title, btn, chip, sheet, field, input, seg, openApp } from './ui.js';
import { ico } from './icons.js';
import { hint } from './hint.js';
import { onHold } from './hold.js';
import { colorOf } from './ui-today.js';

const redraw = () => document.dispatchEvent(new Event('citrus:render'));
const german = (b) => b.app === 'yuzu' || /german|deutsch/i.test(b.title || '');
const nowMin = (k, now) => (k === keyOf(now) ? now.getHours() * 60 + now.getMinutes() : k < keyOf(now) ? 9999 : -1);
/** Learning blocks never leave Citrus (owner, 23/12/2026); the rest goes on the Citrus calendar only when you keep it. */
export const toCalendar = (b) => !german(b) && ST.setting(rt.s, 'pushCalendar');
export function keep(b, patch = {}) { const cal = toCalendar(b) && patch.status !== 'done'; update((s) => ST.put(s, 'blocks', { id: `${b.id.replace(/^s-/, 'b-')}-${Math.random().toString(36).slice(2, 6)}`, date: b.date, start: b.start, end: b.end, title: b.title, goalId: b.goalId, app: b.app, status: 'accepted', ...(cal ? {} : { cal: false }), ...patch })); }
const setDay = (k, patch) => updateMore((m) => MO.put(m, 'days', { ...(MO.get(m, 'days', k) || { id: k }), ...patch }));
const notToday = (b) => { const key = b.goalId || b.app || b.title, was = MO.get(rt.more, 'days', b.date)?.skip || {}; setDay(b.date, { skip: { ...was, [key]: 1 } }); toast(`${b.title}: not ${relDay(b.date)}`, '', { label: 'Undo', run: () => setDay(b.date, { skip: Object.fromEntries(Object.entries(MO.get(rt.more, 'days', b.date)?.skip || {}).filter(([x]) => x !== key)) }) }); };

const AREA_ICON = { study: 'learn', fitness: 'train', social: 'people', rest: 'rest', habit: 'habit' };
function mark(r, k) {
  if (r.kind === 'shift') return r.overtime ? ico('plan', 22) : PL.placeIcon(SH.dayOf(model(), k), 24);
  if (r.b) { const st = r.b.app && rt.statuses[r.b.app]; return st ? appLogo(SS.meta(r.b.app, st), 24) : ico(AREA_ICON[rt.s.goals[r.b.goalId]?.area || r.b.area] || (r.b.app === 'mind' ? 'task' : 'plan'), 22); }
  return ico(r.kind === 'event' ? 'date' : r.kind, 22);
}
/** What one line can do: the same list behind a press and a hold. */
export function lineSheet(r, k) {
  const b = r.b, kept = r.of === 'kept', acts = []; let close = () => {}; const go = (label, icon, fn, cls = '') => h('button', { type: 'button', class: `menu-row ${cls}`, onClick: () => { close(); fn(); } }, ico(icon), h('span', {}, label));
  if (b?.app && b.app !== 'mind') acts.push(go(`Open ${SS.meta(b.app, rt.statuses[b.app]).name}`, 'right', () => start(b)));
  if (b && k <= keyOf(new Date()) && b.status !== 'done') acts.push(go('I did it', 'check', () => { if (kept) update((s) => ST.put(s, 'blocks', { ...b, status: 'done' })); else keep(b, { status: 'done' }); }));
  if (b && !kept && r.of === 'free') acts.push(go(`Not ${relDay(k)}`, 'hide', () => notToday(b))); else if (b && !kept) { acts.push(go(`Keep it at ${hm(b.start)}${toCalendar(b) ? ', on my calendar too' : ''}`, 'plan', () => { keep(b); toast(`Kept: ${b.title} at ${hm(b.start)}`); })); acts.push(go('Another time', 'date', () => moveSheet(b, true))); acts.push(go(`Not ${relDay(k)}`, 'hide', () => notToday(b))); }
  if (b && kept) { acts.push(go('Move it', 'date', () => moveSheet(b))); acts.push(go('Take it off the plan', 'close', () => { update((s) => ST.remove(s, 'blocks', b.id)); toast(`${b.title} is off the plan`, '', { label: 'Undo', run: () => update((s) => ST.put(s, 'blocks', b)) }); })); }
  if (r.kind === 'shift') acts.push(go('Open Opus', 'right', () => openApp('mandarin')));
  if (r.kind === 'eat') acts.push(go('What can I eat?', 'eat', () => openApp('zest', (rt.statuses.zest?.actions || []).find((a) => a.id === 'eat')?.url)));
  if (['sleep', 'leave', 'eat'].includes(r.kind)) acts.push(go('Change my usual times', 'date', () => document.dispatchEvent(new CustomEvent('citrus:go', { detail: 'settings' }))));
  const g = b && rt.s.goals[b.goalId]; close = sheet(r.title, [h('p', { class: 'small dim' }, [r.of === 'free' ? 'whenever there is time' : `${hm(r.start)}${r.kind === 'sleep' && r.end >= 1440 ? '' : ` to ${hm(r.end)}`}`, r.why, g?.hoursPerWeek ? `part of your ${g.hoursPerWeek} h a week` : ''].filter(Boolean).join(' · ')), ...acts]);
}
export function moveSheet(b, fresh = false) {
  const s = input({ type: 'time', value: hm(b.start) }), e = input({ type: 'time', value: hm(b.end) }), d = input({ type: 'date', value: b.date });
  const close = sheet(b.title, [field('Day', d), h('div', { class: 'grid2' }, field('From', s), field('To', e)),
    h('div', { class: 'row acts' }, btn('Save', () => { const st = toMin(s.value), en = toMin(e.value); if (st == null || en == null || en <= st || !d.value) { toast('Check the times'); return; } if (fresh) keep({ ...b, date: d.value, start: st, end: en }); else update((x) => ST.put(x, 'blocks', { ...b, date: d.value, start: st, end: en })); close(); }, 'primary'))]);
}
const start = (b) => { const st = rt.statuses[b.app], a = (st?.actions || []).find((x) => /^(review|train|learn|study|log|start)$/.test(x.id)) || st?.actions?.[0]; openApp(b.app, a?.url || ''); };
export function line(r, k, now) {
  const m = nowMin(k, now), any = r.of === 'free', on = !any && r.start <= m && r.end > m, past = r.end <= m || r.b?.status === 'done', flex = !!r.b;
  const row = h('div', { class: `dl ${r.of} k-${r.kind} ${on ? 'on' : ''} ${past ? 'past' : ''}`, style: { '--c': flex ? colorOf(r.b) : r.kind === 'shift' ? 'var(--seg1)' : r.kind === 'sleep' ? 'var(--night)' : r.kind === 'event' ? 'var(--seg5)' : 'var(--dim)' } },
    h('button', { type: 'button', class: 'dl-row', onClick: () => lineSheet(r, k) }, h('span', { class: 'dl-t' }, any ? '' : on ? 'now' : hm(r.start)), h('span', { class: 'dl-i' }, mark(r, k)), h('span', { class: 'grow' }, h('span', { class: 'dl-n' }, r.title), h('span', { class: 'dl-w' }, any ? 'no hour, only if there is time' : on ? `until ${hm(r.end)}` : [flex || r.kind === 'event' ? fmtDur(r.end - r.start) : r.kind === 'shift' ? `until ${hm(r.end)}` : '', r.why].filter(Boolean).join(' · ')))),
    r.b?.status === 'done' ? h('span', { class: 'dl-ok' }, ico('check', 20)) : flex && !past && k === keyOf(now) && r.b.app && r.b.app !== 'mind' ? btn('Start', () => start(r.b), 'sm') : r.of === 'kept' ? h('span', { class: 'dl-ok', title: 'You kept this' }, ico('check', 18)) : null);
  onHold(row, () => lineSheet(r, k)); return row;
}
/** Everything on one day → { fr, rows }. */
export function dayList(k, now, day = null) {
  const fr = dayFrame(k), kept = ST.live(rt.s, 'blocks').filter((b) => b.date === k && b.status !== 'skipped'), sug = (day || suggestions(7, now)).days[k]?.blocks || [];
  const sp = D.span(SH.dayOf(model(), k)), g = ST.live(rt.s, 'goals').find((x) => !x.paused && german({ app: x.app, title: x.name }));   // a clinic has quiet moments: ten minutes, never at an hour
  const free = sp && g && ![...kept, ...sug].some(german) && !MO.get(rt.more, 'days', k)?.skip?.[g.id] ? [{ start: sp.parts[0].start + 1, end: sp.end, kind: 'block', of: 'free', title: 'If it is quiet: ten minutes of German', why: '', b: { id: `s-${k}-quiet`, date: k, start: sp.parts[0].start + 60, end: sp.parts[0].start + 70, title: g.name, goalId: g.id, app: g.app || 'yuzu', area: g.area } }] : [];
  const at = (l) => [...l, ...free].sort((a, b) => a.start - b.start || b.end - a.end);
  return { fr, sug, rows: at(D.rows(fr, { events: (rt.events[k] || []).filter((e) => e.title && !/^busy$/i.test(e.title)), kept, sug })) };
}
/** Lighter, as it is, fuller: one press changes what is suggested that day; pressing it again gives the choice back to Citrus. */
export function modeSeg(k, fr) {
  const v = MO.get(rt.more, 'days', k)?.m || '';
  return h('div', { class: 'dl-mode' }, seg([['light', 'Lighter'], ['normal', 'Normal'], ['full', 'Fuller']], v || (fr.mode === 'light' ? 'light' : 'normal'), (x) => { setDay(k, { m: x === v ? '' : x }); }, 'How full should this day be'), fr.reason ? h('span', { class: 'tiny dim' }, `Lighter because ${fr.reason}.`) : null);
}
let whole = false;
export function dayCard(now) {
  const k = keyOf(now), { fr, rows, sug } = dayList(k, now), m = nowMin(k, now), left = rows.filter((r) => r.end > m && r.b?.status !== 'done'), show = whole ? rows : left.slice(0, 4);
  if (!left.length && !whole) return null;
  return card({ class: 'day' }, title('Your day', hint('About your day', 'Worked out from your shift, the way there, tomorrow and your goals. It only suggests: nothing goes on your calendar unless you keep it, and learning never does. Press a line to start it, move it, keep it or leave it out. Your usual times are in Settings.')),
    ...show.map((r) => line(r, k, now)),
    whole ? modeSeg(k, fr) : null,
    h('div', { class: 'row wrap acts' }, btn(whole ? 'Shorter' : left.length > 4 ? `Whole day · ${left.length - 4} more` : 'Whole day', () => { whole = !whole; redraw(); }, 'sm ghost'), sug.length > 1 && whole ? btn('Keep all', () => { for (const b of sug) keep(b); toast('Kept. Learning stays inside Citrus.'); }, 'sm') : null));
}
/** Tomorrow in one or two sentences: the shift, when to leave, when to sleep. */
export function tomorrowLines(now) {
  const k = keyOf(now), t = keyOf(addDays(now, 1)), m = model(), d = SH.dayOf(m, t), s = D.span(d), fr = dayFrame(k), buf = ST.setting(rt.s, 'buffer') ?? 45;
  return [d.kind === 'work' && s ? `${SH.shiftTitle(d)}, ${hm(s.start)} to ${hm(s.end)}. Leave at ${hm(s.start - buf)}, up at ${hm(dayFrame(t).wake)}.` : d.kind === 'off' ? 'Tomorrow is a day off.' : d.kind === 'leave' ? 'Tomorrow you are on leave.' : SH.beyond(m, t) ? 'Tomorrow is not in your rota yet.' : '',
    fr.bed ? `Sleep at ${hm(fr.bed.start)} gives you ${fmtDur(Math.round(fr.bed.minutes / 15) * 15)}.` : ''].filter(Boolean);
}
/** Which of the two short sheets fits this hour: 'morning', 'night' or ''. After a night shift the morning starts when you wake. */
export function moment(now) {
  const k = keyOf(now), m = nowMin(k, now), fr = dayFrame(k), s = D.span(SH.dayOf(model(), k)), end = s && s.end < 1440 ? s.end : 18 * 60 + 30; if (SH.tailEnd(model(), k) > m) return 'night';
  return m >= Math.max(0, fr.wake - 120) && m < Math.max(fr.wake + 240, 660) && !(s && m > s.start + 60) ? 'morning' : m >= end || m < 180 ? 'night' : '';
}
export function momentBtn(now) {
  const w = moment(now); if (!w) return null;
  return h('button', { type: 'button', class: `btn sm mo-btn ${w}`, onClick: () => momentSheet(w) }, ico(w === 'morning' ? 'sun' : 'moon', 18), w === 'morning' ? 'Start the day' : 'Close the day');
}
export function momentSheet(w = 'morning') {
  const now = new Date(); if (w === 'night' && now.getHours() < 5) now.setDate(now.getDate() - 1), now.setHours(23, 59);   // after midnight it is still last evening
  const k = keyOf(now), box = h('div', { class: 'mo' }); let close = () => {};
  const paint = () => box.replaceChildren(...(w === 'morning' ? morning(k, now, paint, () => close()) : night(k, now, paint, () => close())).filter(Boolean));
  paint(); close = sheet(w === 'morning' ? `Good morning, it's ${DAY_NAMES[now.getDay()]}` : 'Closing the day', box, { onClose: redraw });
}
function morning(k, now, paint, close) {
  const { fr, rows } = dayList(k, now), m = nowMin(k, now), l = rows.filter((r) => r.end > m && !['sleep'].includes(r.kind)).slice(0, 5), first = rows.find((r) => r.b && german(r.b) && r.end > m && r.b.status !== 'done'), tasks = MIND.dueToday(now);
  const d = SH.dayOf(model(), k), s = D.span(d);
  return [h('p', { class: 'mo-big' }, s ? `${SH.shiftTitle(d)} until ${hm(s.end)}.` : d.kind === 'off' || d.kind === 'leave' ? 'The day is yours.' : 'No shift known for today.'),
    ...l.map((r) => line(r, k, now)),
    tasks.length ? h('div', { class: 'mo-sec' }, h('h3', {}, 'Before it is over'), ...tasks.slice(0, 3).map((t) => h('div', { class: 'mo-task' }, ico('task', 20), h('span', { class: 'grow' }, t.title), btn('Done', () => { MIND.tickTask(t.id); paint(); }, 'sm')))) : null,
    h('div', { class: 'mo-sec' }, h('h3', {}, 'How full should it be?'), modeSegIn(k, fr, paint)),
    h('div', { class: 'row wrap acts' }, first ? btn('Start with German', () => { close(); start(first.b); }, 'primary') : null, btn('That’s it', close, first ? 'ghost' : 'primary'))];
}
function modeSegIn(k, fr, paint) { const el = modeSeg(k, fr); el.addEventListener('click', () => setTimeout(paint, 0)); return el; }
function night(k, now, paint, close) {
  const r = MIND.dayFelt(k), note = input({ value: r?.note || '', placeholder: 'One line about it, if you like', maxlength: 200, onChange: (e) => MIND.feel(k, MIND.dayFelt(k)?.score || 3, e.target.value) });
  const t = tomorrowLines(now), done = ST.live(rt.s, 'blocks').filter((b) => b.date === k && b.status === 'done').map((b) => b.title);
  return [h('div', { class: 'mo-sec' }, h('h3', {}, 'How did today feel?'), MIND.faces(r?.score || 0, (i) => { MIND.feel(k, r?.score === i ? 0 : i, note.value); paint(); })), r ? note : null,
    done.length ? h('p', { class: 'small dim' }, `Done today: ${[...new Set(done)].join(', ')}.`) : null,
    h('div', { class: 'mo-sec' }, h('h3', {}, 'Tomorrow'), ...(t.length ? t : ['Nothing known yet.']).map((x) => h('p', {}, x))),
    h('div', { class: 'row wrap acts' }, btn('Good night', close, 'primary'), btn('Write more', () => { close(); MIND.writeToday(); }, 'ghost'))];
}
