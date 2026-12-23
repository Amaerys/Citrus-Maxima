// The one box: type a line, and Citrus shows what it understood (saved only on your tap) and, under it, what it found in all your apps.
// Opened by the round button on every screen, the bar on Today, the keys / and c, a shared text or link, and ?do=box&text=…
// The rules live in parse.js (understanding), outbox.js (the way to the apps) and find.js (the search).
import { h, toast, keyOf, dmy, hm, DAY_NAMES, fromKey, isKey, relDay } from './util.js';
import { rt, update, updateMore, model, syncAll } from './sync.js';
import * as G from './google.js';
import * as ST from './store.js';
import * as MO from './more.js';
import * as P from './parse.js';
import * as O from './outbox.js';
import * as F from './find.js';
import * as SS from './status.js';
import * as SH from './shifts.js';
import * as MS from './mind/store.js';
import * as M from './mind/mind.js';
import * as N from './mind/notes.js';
import * as J from './mind/journal.js';
import * as FD from './mind/feed.js';
import * as LK from './mind/lock.js';
import * as R from './mind/roster.js';
import { ctx, micButton } from './mind/bits.js';
import * as CZ from './mind/custom.js';
import { shiftNote } from './mind/write-ui.js';
import { familyApps } from './registry.js';
import { card, title, btn, sheet, openApp } from './ui.js';
import { appLogo } from './logo.js';
import { ico, art } from './icons.js';
import { hint } from './hint.js';
import { typedSheet } from './ui-road.js';

const nameOf = (app) => SS.meta(app, rt.statuses[app]).name;
const ICON = { task: 'task', 'task-done': 'task', note: 'note', journal: 'journal', plan: 'plan', spent: 'money', date: 'date', habit: 'habit', page: 'journal', aim: 'plan', goal: 'plan', money: 'money', rota: 'people', do: 'right', shift: 'date' };
const mark = (app, kind, size = 26) => (app === 'citrus' || app === 'mind' ? h('span', { class: 'bx-ic' }, ico(ICON[kind] || 'note', 18)) : appLogo(SS.meta(app, rt.statuses[app]), size));

// ── what the rules know about you: names only, from the search list and your own Mind
function known() {
  const rows = (a, k) => (rt.index[a]?.rows || []).filter((r) => r.k === k), s = MS.get(), e = (a) => rt.statuses[a]?.extra || {}, l = (v) => (Array.isArray(v) ? v.filter((x) => x?.title) : []);
  return { now: new Date(), people: rows('clementine', 'person').map((r) => ({ id: r.id, name: r.t, nick: r.s || '' })), media: rows('sudachi', 'title').map((r) => ({ id: r.id, title: r.t, kind: (r.s || '').split(',')[0] })), bills: [...rows('calamansi', 'bill').map((r) => ({ title: r.t })), ...(rt.index.calamansi ? [] : l(e('calamansi').bills))], chores: [...rows('calamansi', 'chore').map((r) => ({ title: r.t })), ...(rt.index.calamansi ? [] : l(e('calamansi').chores))],
    habits: M.activeHabits(s).map((x) => ({ id: x.id, name: x.name })), tasks: Object.values(s.tasks || {}).filter((t) => !t.done).map((t) => ({ id: t.id, title: t.title })) };
}

// ── saving
/** Citrus's own kinds are kept here at once; the rest waits in the second file for its app. → { ids for Undo } */
function keep(list) {
  const mind0 = MS.get(), blocks = [], more = [];
  const mind = (fn) => MS.update(fn);
  for (const x of list) {
    const d = x.data; if (x.to !== 'citrus') { const it = O.make(x); more.push(['box', it.id]); updateMore((m) => MO.put(m, 'box', it), { quiet: true }); continue; }
    if (x.type === 'task') mind((s) => M.addTask(s, { title: d.title, due: x.date, pri: d.pri || 0, notes: d.title !== x.raw && x.raw.length > d.title.length + 14 ? x.raw : '' }));
    else if (x.type === 'note') mind((s) => N.addNote(s, { body: d.text }));
    else if (x.type === 'journal') mind((s) => J.saveEntry(s, { method: 'journal', date: x.date, text: d.text, shift: shiftNote(x.date) }));
    else if (x.type === 'habit') mind((s) => M.logHabit(s, d.id, x.date, 1));
    else if (x.type === 'task-done') mind((s) => M.setTaskDone(s, d.id, true));
    else if (x.type === 'plan') { const [a, b] = (x.time || '18:00').split(':').map(Number), id = `b-${O.uid()}`, start = a * 60 + b; blocks.push(id); update((s) => ST.put(s, 'blocks', { id, date: x.date, start, end: Math.min(1439, start + (d.minutes || 60)), title: d.title, status: 'accepted' }), { quiet: true }); }
    else { const id = O.uid(); more.push(['money', id]); updateMore((m) => MO.put(m, 'money', { id, kind: x.type, title: d.title, sar: d.sar || 0, date: x.date }), { quiet: true }); }
  }
  return () => { if (MS.get() !== mind0) MS.replaceState(mind0, { bump: true, exact: MS.get() }); if (blocks.length) update((s) => blocks.reduce((t, id) => ST.remove(t, 'blocks', id), s), { quiet: true }); if (more.length) updateMore((m) => more.reduce((t, [map, id]) => MO.remove(t, map, id), m), { quiet: true }); document.dispatchEvent(new Event('citrus:render')); toast('Taken back'); };
}

// ── the search list: what the apps have (kept by sync.js), and what is on this device
function rows() {
  const s = MS.get(), open = LK.isOpen(), out = [], add = (a, r) => out.push({ a, ...r }), now = new Date(), k = keyOf(now);
  for (const [a, x] of Object.entries(rt.index)) for (const r of x.rows || []) out.push({ a, ...r });
  for (const t of Object.values(s.tasks || {})) add('mind', { k: 'task', id: t.id, t: t.title, s: t.done ? 'done' : '', d: isKey(t.due) ? t.due : '', x: t.notes });
  for (const n of N.noteList(s)) add('mind', { k: 'note', id: n.id, t: N.titleOf(n), s: n.folder, x: `${(n.tags || []).join(' ')} ${n.body.slice(0, 1500)}` });
  if (open) for (const e of J.entriesList(s)) add('mind', { k: 'page', id: e.id, t: J.preview(e, 80) || J.methodOf(e.method).name, d: e.date, x: `${J.entryText(e).slice(0, 1500)} ${(e.people || []).join(' ')} ${(e.places || []).join(' ')} ${e.shift?.place || ''}` });
  for (const x of M.activeHabits(s)) add('mind', { k: 'habit', id: x.id, t: x.name });
  for (const f of open ? FD.items(rt.feeds, [], s.journal) : []) add(f.app, { k: 'feed', id: f.id, t: f.title || nameOf(f.app), s: f.text.slice(0, 90), x: `${f.text} ${f.people.join(' ')} ${f.place}`, d: f.date, url: f.url });
  for (const m of ['goals', 'aims']) for (const g of ST.live(rt.s, m)) { const t = g.name || g.title; if (t) add('citrus', { k: m === 'goals' ? 'goal' : 'aim', id: g.id, t, x: (g.milestones || []).map((y) => y.title).join(' ') }); }
  for (const x of MO.list(rt.more, 'money')) add('citrus', { k: 'money', id: x.id, t: x.title, s: x.sar ? `${x.sar} SAR` : '', d: x.date });
  for (const x of O.items(rt.more)) if (x.s === 'wait') add(x.to, { k: 'box', id: x.id, t: x.raw, d: x.date });
  for (const b of ST.live(rt.s, 'blocks')) if (b.date >= k && b.status !== 'skipped') add('citrus', { k: 'shift', id: b.id, t: b.title, s: `on your plan at ${hm(b.start)}`, d: b.date, go: 'plan' });
  for (const a of familyApps()) {
    const st = rt.statuses[a.id]; add(a.id, { k: 'app', id: a.id, t: a.name, x: a.blurb }); if (!st) continue;
    for (const x of st.actions || []) add(a.id, { k: 'do', id: x.id, t: x.label, s: a.name, url: x.url }); for (const x of st.dates || []) add(a.id, { k: 'date', id: x.title, t: x.title, d: x.date, url: x.url });
    if (a.id === 'yuzu') for (const l of Array.isArray(st.extra?.levels) ? st.extra.levels : []) if (l?.title) add('yuzu', { k: 'deck', id: String(l.deck || ''), t: String(l.title).slice(0, 80), s: l.current ? `level ${String(l.current).slice(0, 8)}` : '' });
  }
  for (const p of ctx.roster?.() || []) add('mandarin', { k: 'rota', id: p.key, t: p.name, get s() { const x = R.shiftOf(p.key, k); return x?.kind === 'work' ? `works today${x.place || x.site ? `, ${x.place || x.site}` : ''}` : x?.kind === 'off' ? 'off today' : x?.kind === 'leave' ? 'on leave' : ''; } });
  for (const [t, go] of [['Today', 'today'], ['Plan', 'plan'], ['Your year', 'plan'], ['Journal', 'journal'], ['Notes', 'notes'], ['Tasks', 'tasks'], ['Habits', 'habits'], ['Settings', 'settings'], ['Backup of all your apps', 'settings'], ['Shifts and sleep', 'settings']]) add('citrus', { k: 'do', id: t, t, s: 'in Citrus', go });
  return out;
}
function openHit(x) {
  if (x.go) { if (['journal', 'notes', 'tasks', 'habits'].includes(x.go)) ctx.go(x.go); else document.dispatchEvent(new CustomEvent('citrus:go', { detail: x.go })); return; }
  if (x.a === 'mind') { ({ task: () => ctx.openTask(x.id), note: () => ctx.openNote(x.id), page: () => ctx.readEntry(x.id), habit: () => ctx.openHabit(x.id) })[x.k]?.(); return; }
  if (x.k === 'money') { typedSheet(x.id); return; }
  if (x.k === 'box') { itemSheet(x.id); return; }
  if (x.a === 'citrus') { document.dispatchEvent(new CustomEvent('citrus:go', { detail: 'plan' })); return; }
  if (x.k === 'rota') { openApp('mandarin'); return; }
  const u = x.url || (x.k === 'app' ? '' : F.hitUrl(x, rt.statuses)); openApp(x.a, u);
}
const under = (x) => [F.KIND[x.k] === 'app' ? '' : F.KIND[x.k], x.s, x.d ? dmy(x.d) : ''].filter(Boolean).join(' · ');

/** "friday", "am I working tomorrow?" → that day. */
function dayRow(k) {
  const m = model(), d = SH.dayOf(m, k), ev = rt.events[k] || [], bl = ST.live(rt.s, 'blocks').filter((b) => b.date === k && b.status !== 'skipped').sort((a, b) => a.start - b.start), dt = familyApps().flatMap((a) => (rt.statuses[a.id]?.dates || []).filter((x) => x.date === k).map((x) => x.title));
  const what = d.kind === 'work' ? `${SH.shiftTitle(d)}${d.start != null ? `, ${hm(d.start)} to ${hm(d.end)}` : ''}` : d.kind === 'leave' ? d.label || 'Leave' : d.kind === 'off' ? 'Day off' : SH.beyond(m, k) ? 'The rota is not loaded that far' : 'Nothing known about this day';
  return h('div', { class: 'bx-day' }, h('div', { class: 'tiny dim' }, `${DAY_NAMES[fromKey(k).getDay()]} ${dmy(k)}`), h('b', {}, what), ...[...ev.map((x) => `${hm(x.start)} ${x.title}`), ...bl.map((b) => `${hm(b.start)} ${b.title}`), ...dt].slice(0, 6).map((t) => h('div', { class: 'small' }, t)));
}

// ── the sheet
let shut = null; const DRAFT = 'citrus.box.draft';
const EX = ['fuel 80, coffee with Sam 45', 'finished chapter 3', 'buy milk, eggs and rice', 'dentist tomorrow 5pm', 'der Befund = finding', 'shift: busy, good team', 'friday'];
export function openBox(text = '') {
  if (shut) return; const old = document.getElementById('toast'); if (old) old.className = ''; let parts = [], hits = [], list = null, k = null, edit = -1, all = false, timer = 0, changed = new Map();
  try { text ||= sessionStorage.getItem(DRAFT) || ''; } catch { /* private */ }
  const inp = h('textarea', { class: 'inp bx-in', rows: 1, value: text, placeholder: 'Type or search anything', 'aria-label': 'Type or search anything', enterkeyhint: 'done', autocapitalize: 'none' }), out = h('div', { class: 'bx-out', 'aria-live': 'polite' });
  const grow = () => { inp.style.height = 'auto'; inp.style.height = `${Math.min(200, inp.scrollHeight + 2)}px`; };
  const understand = () => { const q = inp.value.trim(); try { sessionStorage.setItem(DRAFT, inp.value); } catch { /* private */ } const kn = known(); parts = q ? P.parse(q, kn).map((x) => changed.get(x.raw) || x) : []; list ||= rows(); hits = q ? F.search(list, q.replace(/[?!]+$/, ''), { limit: all ? 60 : 24 }) : []; k = q ? F.dayIn(q) : ''; };
  const fresh = () => { if (!shut) return; list = null; if (edit < 0) { understand(); paint(); } };   // an app's names arrived while the box is open
  document.addEventListener('citrus:index', fresh);
  const save = (l = parts) => {
    if (!l.length) return; const undo = keep(l), wait = [...new Set(l.filter((x) => x.to !== 'citrus' && !O.accepts(rt.statuses, x.to, x.type)).map((x) => nameOf(x.to)))]; done();
    document.dispatchEvent(new Event('citrus:render')); if (G.isSignedIn()) syncAll({ light: true }).catch(() => {});
    toast(wait.length ? `Saved. ${wait.length > 1 ? `${wait.slice(0, -1).join(', ')} and ${wait[wait.length - 1]} are` : `${wait[0]} is`} not ready for it yet, so it waits on Today` : l.length === 1 ? `${P.say(l[0]).label}: saved` : `${l.length} things saved`, 'ok', { label: 'Undo', run: undo });
  };
  const change = (i, x) => { changed.set(parts[i].raw, { ...x, raw: parts[i].raw }); parts[i] = changed.get(parts[i].raw); paint(); };
  const row = (x, i) => {
    const w = P.say(x), can = x.to === 'citrus' || O.accepts(rt.statuses, x.to, x.type), when = x.date && (x.date !== keyOf(new Date()) || x.time) ? `${relDay(x.date)}${x.time ? ` ${x.time}` : ''}` : '';
    return h('div', { class: `bx-part ${edit === i ? 'on' : ''}` }, h('button', { type: 'button', class: 'bx-row', 'aria-expanded': String(edit === i), 'aria-label': `${w.label}: ${w.text}. Change`, onClick: () => { edit = edit === i ? -1 : i; paint(); } }, mark(x.to, x.type), h('span', { class: 'grow' }, h('span', { class: 'tiny dim' }, [x.to === 'citrus' ? '' : nameOf(x.to), w.label, when].filter(Boolean).join(' · ')), h('span', { class: 'bx-t' }, w.text)), can ? null : h('span', { class: 'tiny dim' }, 'waits'), ico(edit === i ? 'up' : 'down', 18)),
      edit === i ? h('div', { class: 'bx-edit' }, x.type === 'shift-note' ? h('div', { class: 'field bx-mood' }, h('span', {}, 'How was it?'), h('div', { class: 'row', role: 'group', 'aria-label': 'How was it?' }, ...J.MOODS.map((m, j) => h('button', { type: 'button', class: `bx-m ${x.data.mood === j + 1 ? 'on' : ''}`, 'aria-pressed': String(x.data.mood === j + 1), 'aria-label': J.MOOD_WORDS[j], title: J.MOOD_WORDS[j], onClick: () => change(i, { ...x, data: { ...x.data, mood: x.data.mood === j + 1 ? undefined : j + 1 } }) }, art(m, 30))))) : null, h('div', { class: 'tiny dim' }, 'Save it as'), h('div', { class: 'chips' }, ...P.others(x).map((o) => h('button', { type: 'button', class: 'chip bx-as', onClick: () => change(i, P.as(x, o.to, o.type, known())) }, o.label))),
        h('div', { class: 'row wrap bx-f' }, h('label', { class: 'field' }, h('span', {}, x.type === 'task' ? 'Due' : 'Day'), h('input', { class: 'inp', type: 'date', value: x.date || '', onChange: (e) => change(i, { ...x, date: e.target.value }) })),
          x.type === 'plan' ? h('label', { class: 'field' }, h('span', {}, 'Time'), h('input', { class: 'inp', type: 'time', value: x.time || '18:00', onChange: (e) => change(i, { ...x, time: e.target.value }) })) : null,
          'sar' in x.data || ['spent', 'fuel', 'bill-paid', 'service'].includes(x.type) ? h('label', { class: 'field' }, h('span', {}, 'SAR'), h('input', { class: 'inp', type: 'number', inputmode: 'decimal', min: 0, step: 'any', value: x.data.sar ?? '', onChange: (e) => change(i, { ...x, data: { ...x.data, sar: +e.target.value || undefined } }) })) : null,
          btn('Leave it out', () => { inp.value = parts.filter((_, j) => j !== i).map((y) => y.raw).join(', '); edit = -1; understand(); paint(); grow(); }, 'sm ghost'))) : null);
  };
  const hit = (x) => h('button', { type: 'button', class: 'bx-hit', onClick: () => { done(true); openHit(x); } }, mark(x.a, x.k, 24), h('span', { class: 'grow' }, h('span', { class: 'bx-t' }, x.t), h('span', { class: 'tiny dim' }, under(x))));
  function paint() {
    const q = inp.value.trim(), sure = parts.some((x) => x.sure >= 0.7), first = sure || !hits.length, n = parts.length;
    const sv = n && !k ? h('div', { class: 'bx-save' }, ...parts.map(row), h('button', { type: 'button', class: `btn ${first ? 'primary' : ''} bx-go`, onClick: () => save() }, n > 1 ? `Save ${n}` : P.say(parts[0]).label === 'Note' ? 'Keep as a note' : 'Save')) : null;
    const show = hits.slice(0, all ? 60 : first && sure ? 4 : 10), fd = show.length ? h('div', { class: 'bx-found' }, h('div', { class: 'sub-h' }, 'Found'), ...show.map(hit), hits.length > show.length ? btn('Show more', () => { all = true; understand(); paint(); }, 'sm ghost') : null) : null;
    const last = O.items(rt.more).slice(0, 4);
    out.replaceChildren(...(!q ? [h('div', { class: 'sub-h' }, 'For example'), h('div', { class: 'chips' }, ...EX.map((t) => h('button', { type: 'button', class: 'chip bx-as', onClick: () => { inp.value = t; grow(); understand(); paint(); inp.focus(); } }, t))), last.length ? h('div', { class: 'sub-h' }, 'Last typed') : null, ...last.map((x) => h('button', { type: 'button', class: 'bx-hit', onClick: () => { done(true); itemSheet(x.id); } }, mark(x.to, x.type, 24), h('span', { class: 'grow' }, h('span', { class: 'bx-t' }, P.say(x).text), h('span', { class: 'tiny dim' }, `${nameOf(x.to)} · ${WORD[O.stand(x, rt.statuses)]}`))))]
      : [k ? dayRow(k) : null, ...(first ? [sv, fd] : [fd, sv]), !fd && !sv && !k ? h('p', { class: 'small dim' }, 'Nothing found.') : null, !Object.keys(rt.index).length && !G.isSignedIn() ? h('p', { class: 'tiny dim' }, 'Sign in to Google once to search your other apps too.') : null, LK.isOpen() ? null : h('p', { class: 'tiny dim' }, 'The journal is locked, so it is not searched.')]).filter(Boolean));
  }
  const done = (keepText) => { clearTimeout(timer); if (!keepText) try { sessionStorage.removeItem(DRAFT); } catch { /* private */ } const c = shut; shut = null; c?.(); };
  inp.addEventListener('input', () => { grow(); clearTimeout(timer); timer = setTimeout(() => { edit = -1; all = false; understand(); paint(); }, 90); });
  inp.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return; e.preventDefault(); clearTimeout(timer); understand(); paint(); const sure = parts.some((x) => x.sure >= 0.7); if (k) return; if (e.ctrlKey || e.metaKey || sure || (!hits.length && parts.length)) save(); else out.querySelector('.bx-hit')?.focus(); });
  const mic = micButton(inp, CZ.custom(MS.get()).journal.voice);
  const close = sheet('One box', [h('div', { class: 'bx-top' }, inp, mic, hint('What the box does', () => ['Type what happened, what you need or what you are looking for, several things in one line if you like. You see what Citrus understood before anything is saved, and a tap on a line changes it.', 'Each thing goes to its own app. An app that cannot take it by itself yet leaves it on Today, with a button to its form.'])), out], { onClose: () => { shut = null; clearTimeout(timer); document.removeEventListener('citrus:index', fresh); } });
  shut = close; understand(); paint(); requestAnimationFrame(() => { grow(); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); });
}
export const boxOpen = () => !!shut;
const WORD = { hand: 'waits', opened: 'form opened', sent: 'on its way', done: 'arrived', ask: 'needs a choice', no: 'not taken', off: 'closed' };

/** One thing you typed: what it is, where it stands, and what you can do with it. */
function itemSheet(id) {
  const x = MO.get(rt.more, 'box', id); if (!x) return; let close = () => {};
  const w = P.say(x), st = O.stand(x, rt.statuses); close = sheet(`${w.label}`, [h('p', {}, w.text), h('p', { class: 'small dim' }, `${dmy(x.date) || ''} · ${nameOf(x.to)} · ${WORD[st]}${x.why ? `: ${x.why}` : ''}`), h('p', { class: 'tiny dim' }, `You typed “${x.raw}”`), h('div', { class: 'row wrap acts' }, ...acts(x, () => close()))]);
}
const settle = (x, patch, words) => { updateMore((m) => MO.put(m, 'box', { ...MO.get(m, 'box', x.id), ...patch })); toast(words, '', { label: 'Undo', run: () => updateMore((m) => MO.put(m, 'box', x)) }); };
function acts(x, then = () => {}) {
  const st = O.stand(x, rt.statuses), go = () => { then(); if (st === 'hand') updateMore((m) => MO.put(m, 'box', { ...x, opened: true })); openApp(x.to, O.openUrl(x, rt.statuses)); };
  const note = () => { then(); MS.update((s) => N.addNote(s, { body: x.raw })); settle(x, { s: 'off' }, 'Kept as a note'); };
  if (st === 'opened') return [btn('Saved there', () => { then(); settle(x, { s: 'off' }, 'Done'); }, 'sm primary'), btn('Not yet', () => { then(); updateMore((m) => MO.put(m, 'box', { ...x, opened: false })); }, 'sm ghost')];
  return [st === 'done' && !x.url ? null : btn(st === 'ask' ? 'Choose there' : `Open ${nameOf(x.to)}`, go, 'sm'), ['hand', 'no', 'ask'].includes(st) ? btn('Keep as a note', note, 'sm ghost') : null, st === 'done' || st === 'off' ? null : h('button', { type: 'button', class: 'btn sm ghost icon', 'aria-label': 'Drop it', title: 'Drop it', onClick: () => { then(); settle(x, { s: 'off' }, 'Dropped'); } }, ico('close', 16))].filter(Boolean);
}
/** On Today, only while something typed needs you. */
export function trayCard() {
  const l = O.tray(rt.more, rt.statuses); if (!l.length) return null;
  return card({ class: 'tray' }, title('From your box', hint('About this card', 'These are things you typed for an app that cannot take them by itself yet, or that asks you to choose. They leave by themselves once the app has them.')), ...l.slice(0, 5).map((x) => h('div', { class: 'bx-w' }, mark(x.to, x.type), h('div', { class: 'grow' }, h('div', { class: 'bx-t' }, P.say(x).text), h('div', { class: 'tiny dim' }, [P.say(x).label, x.why || (O.stand(x, rt.statuses) === 'opened' ? `Did you save it in ${nameOf(x.to)}?` : '')].filter(Boolean).join(' · '))), h('div', { class: 'row' }, ...acts(x)))), l.length > 5 ? h('div', { class: 'tiny dim' }, `and ${l.length - 5} more`) : null);
}
/** The bar on Today and the round button everywhere else. */
export const boxBar = () => h('button', { type: 'button', class: 'bx-bar', onClick: () => openBox() }, ico('search', 20), h('span', { class: 'grow' }, 'Type or search anything'), ico('plus', 20));
export const boxFab = () => h('button', { type: 'button', class: 'bx-fab', 'aria-label': 'Type or search anything', title: 'Type or search anything (/)', onClick: () => openBox() }, ico('plus', 26));
