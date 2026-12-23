// The Mind tab (Bergamot folded into Citrus 3.1, 15/12/2026): Journal, Notes, Tasks, Habits — Bergamot's own screens (mind/*-ui.js)
// fed through their small `ctx`, plus search, the journal lock, and Mind's cards on Today. Bergamot's screens keep their own
// h() and toasts (with Undo) from mind/util.js; their sheets open here as `.sheet-bg` and close with Esc, ✕, B on a pad.
import { h, toast, keyOf, uid, fmtDate } from './mind/util.js';
import * as MS from './mind/store.js';
import * as M from './mind/mind.js';
import * as J from './mind/journal.js';
import * as N from './mind/notes.js';
import * as LK from './mind/lock.js';
import * as R from './mind/roster.js';
import * as D from './mind/day.js';
import * as F from './mind/feed.js';
import { takeLink } from './mind/write-ui.js';
import * as CZ from './mind/custom.js';
import { ctx } from './mind/bits.js';
import * as JU from './mind/journal-ui.js';
import * as NU from './mind/notes-ui.js';
import * as KU from './mind/tasks-ui.js';
import * as TU from './mind/today-ui.js';
import { rt, syncAll, model } from './sync.js';
import * as SH from './shifts.js';
import { placeKind } from './places.js';
import { goalsOf } from './planjson.js';
import * as G from './google.js';

export const PARTS = [['journal', 'Journal'], ['notes', 'Notes'], ['tasks', 'Tasks'], ['habits', 'Habits']];
const mv = { part: (() => { try { const p = localStorage.getItem('citrus.mindPart'); return PARTS.some(([id]) => id === p) ? p : 'journal'; } catch { return 'journal'; } })() };
export const S = () => MS.get();

// ── sheets (Bergamot's: ✕, Esc asks once before throwing away typing, focus stays inside)
const topSheet = () => [...document.querySelectorAll('.sheet-bg, body > .search')].pop() || null;
const openers = new WeakMap();
export function sheet(content) {
  const opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
  const bg = h('div', { class: 'sheet-bg', onClick: (e) => { if (e.target === bg) closeMindSheet(); } });
  const x = h('button', { class: 'sheet-x', type: 'button', 'aria-label': 'Close', title: 'Close (Esc)', onClick: () => { if (topSheet() === bg) closeMindSheet(); else close(); } }, '✕');
  const box = h('div', { class: 'msheet', role: 'dialog', 'aria-modal': 'true', tabindex: '-1' }, h('div', { class: 'handle' }), x, ...[content].flat());
  const t = box.querySelector('h2'); if (t) { t.id ||= 'sh-' + uid(); box.setAttribute('aria-labelledby', t.id); } else box.setAttribute('aria-label', 'Details');
  box.addEventListener('input', (e) => { if (e.target.matches?.('textarea:not([data-nodirty]), input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=search]):not([type=file]):not([data-nodirty])')) bg.dataset.dirty = '1'; });
  bg.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...box.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"])')].filter((n) => n.offsetParent !== null);
    if (!f.length) return; const i = f.indexOf(document.activeElement);
    if ((e.shiftKey && i <= 0) || (!e.shiftKey && i === f.length - 1)) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); }
  });
  bg.append(box); document.body.append(bg); openers.set(bg, opener);
  const close = () => { bg.remove(); const o = openers.get(bg); if (o?.isConnected && !topSheet()) o.focus({ preventScroll: true }); };
  queueMicrotask(() => { if (!bg.isConnected || box.contains(document.activeElement)) return; const f = box.querySelector('input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=date]):not([data-nofocus]), textarea:not([data-nofocus])'); (f && !matchMedia('(hover: none)').matches ? f : box).focus({ preventScroll: true }); });
  return { close, box };
}
/** Esc / B: close Mind's top sheet (or the search). With unsaved typing the first Esc only warns. → true when one was open. */
export function closeMindSheet() {
  const bg = topSheet(); if (!bg) return false;
  if (bg.dataset.dirty && !bg.dataset.warned) { bg.dataset.warned = '1'; toast('Unsaved writing: press Esc (or ✕) again to discard'); setTimeout(() => { delete bg.dataset.warned; }, 4000); return true; }
  const o = openers.get(bg); bg.remove(); if (o?.isConnected && !topSheet()) o.focus({ preventScroll: true }); return true;
}
export const mindSheetOpen = () => !!topSheet();

// ── the kind of day, from Opus's shifts (Bergamot's day.js reads them through roster.js)
let rawSeen = null;
const rota = () => { if (rt.shiftsRaw && rt.shiftsRaw !== rawSeen) { rawSeen = rt.shiftsRaw; R.set(rt.shiftsRaw, { keep: false }); } };
function kinds(date) {
  rota();
  try { const k = D.dayKind(date); const d = SH.dayOf(model(), keyOf(date)); return { kind: k.kind, place: placeKind(d), start: d.start ?? null, label: D.KIND_LABEL[k.kind] || 'Day', text: k.shift?.status === 'work' ? D.shiftText(k.shift) : '' }; }
  catch { return { kind: 'unknown', label: 'Rota not known', text: '' }; }
}
function cheer(from) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off') return;
  const r = from?.getBoundingClientRect?.() || { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 }, x = r.left + r.width / 2, y = r.top + r.height / 2;
  for (let i = 0; i < 14; i++) {
    const p = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 80;
    p.className = 'confetti'; p.style.cssText = `left:${x}px;top:${y}px;background:var(--seg${(i % 8) + 1});--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 40}px;--r:${Math.random() * 540 - 270}deg;border-radius:${i % 2 ? '50% 0' : '50%'};`;
    document.body.append(p); setTimeout(() => p.remove(), 1000);
  }
}
function undoTo(before) { MS.replaceState(before, { bump: true, exact: S() }); ctx.render(); toast('Undone'); }

/** Wire Bergamot's screens to Citrus. go(tab) switches Citrus tabs; render() repaints Citrus. */
export function initMind({ render, go }) {
  Object.assign(ctx, {
    S, update: (fn) => MS.update(fn), sheet, render, undoTo, cheer, kinds,
    go: (v, p) => { if (v === 'journal' && p) JU.journalPart(p); if (v === 'notes' && p) NU.notesPart(p); if (PARTS.some(([id]) => id === v)) setPart(v); go('mind'); },
    goals: () => M.cleanGoals(goalsOf(rt.s)), apps: () => rt.statuses || {}, hasShifts: () => !!rt.shiftsRaw?.days,
    shift: (k) => { rota(); try { return R.shiftCard(k); } catch { return null; } }, roster: () => { rota(); return R.people(); }, rosterNames: () => { rota(); return R.people().map((p) => p.name); }, feeds: () => rt.feeds || {},
    journalOpen: () => LK.isOpen(), inbox: () => [], migrateNow: () => importAgain(),
    readEntry: (id) => JU.readSheet(id), openTask: (id) => KU.taskSheet(id), openNoteByTitle: (t) => NU.openByTitle(t),
    focusCapture: () => { ctx.refocus = '.cap-in'; },
  });
  MS.subscribe(() => { applyMindLook(); render(); });
  applyMindLook();
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) document.addEventListener(ev, () => LK.touch(), { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    LK.hidden();
    if (!LK.isOpen()) for (const bg of document.querySelectorAll('.sheet-bg')) if (bg.querySelector('.writing, .read.serif')) bg.remove();   // a locked journal never stays on screen
  });
}
function applyMindLook() { const c = CZ.custom(S()); D.setTiming(c.day); document.documentElement.dataset.serif = c.journal.serif ? 'on' : 'off'; }
export function setPart(p) { if (!PARTS.some(([id]) => id === p)) return; mv.part = p; try { localStorage.setItem('citrus.mindPart', p); } catch {} }
export const part = () => mv.part;
/** Deep links: ?do=journal|write|notes|note|tasks|task|habits|habit|search → [part, then what to open]. */
let linkPage = null;
/** "Write in journal" from another app: ?do=write&date=…&from=…#page=…: the words are kept before the address is cleaned. */
export function writeLink(q, hash) { if (q.get('do') !== 'write' || !q.get('date')) return false; linkPage = takeLink(q, hash); if (!linkPage) return false; setPart('journal'); setTimeout(() => { const p = linkPage; linkPage = null; if (p) JU.fromLink(p); }, 0); return true; }
export function mindAction(action) {
  const DO = { mind: ['journal'], journal: ['journal'], write: ['journal', () => JU.writeSheet('journal', { fresh: true })], notes: ['notes'], note: ['notes', () => NU.noteSheet(null)], tasks: ['tasks'], task: ['tasks', () => KU.taskSheet(null)], habits: ['habits'], habit: ['habits', () => KU.habitSheet(null)], search: ['notes', () => openSearch()] };
  const d = DO[action]; if (!d) return false;
  setPart(d[0]); if (d[1]) setTimeout(d[1], 300); return true;
}
/** Keys on the Mind tab and everywhere: w write, n note, t task, h habit, / search. → true when used. */
export function mindKey(key) {
  const f = { w: () => JU.writeSheet('journal', { fresh: true }), n: () => NU.noteSheet(null), t: () => KU.taskSheet(null), h: () => KU.habitSheet(null), '/': () => openSearch() }[key];
  if (!f) return false; f(); return true;
}

// ── search: notes and the journal together (the journal only while it is open), tasks and habits by name
export function openSearch() {
  if (document.querySelector('body > .search')) return;
  let sel = 0, hits = [];
  const list = h('div', { class: 'res' });
  const paint = (q) => {
    const s = S(), qq = q.trim().toLowerCase(), open = LK.isOpen();
    if (!qq) hits = [...N.noteList(s).slice(0, 6).map((n) => ({ name: `📝 ${N.titleOf(n)}`, sub: n.folder || (n.tags || []).map((t) => '#' + t).join(' ') || 'note', open: () => NU.noteSheet(n.id) })),
      ...(open ? J.entriesList(s).slice(0, 4).map((e) => ({ name: `📔 ${fmtDate(new Date(e.date + 'T12:00'))} · ${J.methodOf(e.method).name}`, sub: J.preview(e, 80), open: () => JU.readSheet(e.id) })) : [])];
    else {
      hits = N.searchAll(s, q, { journal: open, limit: 24 }).map((x) => ({ name: `${x.kind === 'note' ? '📝' : '📔'} ${x.title}`, sub: x.snippet, open: () => (x.kind === 'note' ? NU.noteSheet(x.id) : JU.readSheet(x.id)) }));
      if (open) for (const r of F.timeline([], F.items(rt.feeds, CZ.custom(s).journal.feedsOff, s.journal), { q }).slice(0, 8)) hits.push({ name: `${F.appIcon(r.e.app)} ${r.e.title || F.appName(r.e.app)}`, sub: `${fmtDate(new Date(r.date + 'T12:00'))} · ${r.e.text.slice(0, 80)}`, open: () => { if (r.e.url) window.open(`${r.e.url}${r.e.url.includes('?') ? '&' : '?'}from=citrus`, '_blank', 'noopener'); } });
      for (const t of Object.values(s.tasks || {})) if (t.title.toLowerCase().includes(qq)) hits.push({ name: `${t.done ? '☑' : '☐'} ${t.title}`, sub: `task${t.due ? ` · due ${fmtDate(new Date(t.due + 'T12:00'))}` : ''}`, open: () => KU.taskSheet(t.id) });
      for (const x of M.activeHabits(s)) if (x.name.toLowerCase().includes(qq)) hits.push({ name: `🔁 ${x.name}`, sub: `habit · ${M.habitFreqLabel(x)}`, open: () => KU.habitSheet(x.id) });
      hits = hits.slice(0, 30);
    }
    sel = 0;
    list.replaceChildren(...(hits.length ? hits.map((x, i) => h('button', { type: 'button', class: `item ${i === sel ? 'hl' : ''}`, onClick: () => { box.remove(); x.open(); } }, h('div', { class: 'grow' }, h('div', { class: 'name' }, x.name), h('div', { class: 'meta' }, String(x.sub).slice(0, 110))))) : [h('div', { class: 'empty small' }, qq ? 'Nothing found' : 'Nothing yet')]),
      !open ? h('div', { class: 'tiny dim', style: { padding: '8px 12px' } }, '🔒 The journal is locked, so only notes, tasks and habits are searched.') : null);
  };
  const inp = h('input', { type: 'search', placeholder: 'Search notes, the journal, tasks · #tag @person', 'aria-label': 'Search Mind', onInput: (e) => paint(e.target.value), onKeydown: (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { sel = Math.max(0, Math.min(hits.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1))); [...list.querySelectorAll('.item')].forEach((c, i) => c.classList.toggle('hl', i === sel)); list.querySelectorAll('.item')[sel]?.scrollIntoView({ block: 'nearest' }); e.preventDefault(); }
    else if (e.key === 'Enter' && hits[sel]) { box.remove(); hits[sel].open(); }
    else if (e.key === 'Escape') { e.stopPropagation(); box.remove(); }
  } });
  const box = h('div', { class: 'search', onClick: (e) => { if (e.target === box) box.remove(); } }, h('div', { class: 'box', role: 'dialog', 'aria-label': 'Search' }, inp, list));
  document.body.append(box); paint(''); setTimeout(() => inp.focus(), 30);
}

// ── bringing Mind over from the old Citrus (runs once by itself during sync; this is the "again" button and the result card)
async function importAgain() {
  if (!G.isSignedIn()) { toast('Sign in with Google first'); return; }
  const { importOld } = await import('./mind-sync.js'); const { update } = await import('./sync.js');
  if (!rt.citrusFolder) await syncAll({}).catch(() => {});
  try { const r = await importOld(G, rt.citrusFolder, { getS: () => rt.s, update }, { force: true }); if (!r) { toast('No old Citrus data found on Drive'); return; } rt.mindImport = r; ctx.render(); toast(r.undo ? 'Brought over from the old Citrus' : 'Nothing new to bring over', 'ok'); }
  catch (e) { toast(e.message, 'err'); }
}
const COUNT = [['tasks', 'task'], ['habits', 'habit'], ['entries', 'journal entry', 'journal entries'], ['day notes', 'day note'], ['notes', 'note'], ['rated days', 'rated day']];
const describe = (c) => COUNT.filter(([k]) => c?.[k]).map(([k, one, many]) => `${c[k]} ${c[k] === 1 ? one : many || k + 's'}`).join(' · ');
function importCard() {
  const r = rt.mindImport; if (!r || r.seen || (!r.undo && !r.goals?.aims?.length)) return null;
  const g = r.goals || {}, extra = [g.aims?.length ? `${g.aims.length} aim${g.aims.length === 1 ? '' : 's'}` : '', g.resolutions?.length ? `${g.resolutions.length} resolution${g.resolutions.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');
  return h('div', { class: 'card hero mind-import' }, h('div', { class: 'title' }, 'Brought over from the old Citrus'),
    h('p', { class: 'small' }, describe(r.counts) || 'Nothing of Mind was waiting.', r.counts?.ticks ? `, with ${r.counts.ticks} habit ticks.` : '.'),
    extra ? h('p', { class: 'small muted' }, `Also ${extra} into Plan › Aims, so what your tasks point at still resolves.`) : null,
    h('p', { class: 'tiny dim' }, 'The old file is untouched. A copy of Mind from before is kept on Drive (mind-before-import).'),
    h('div', { class: 'row wrap' }, h('button', { class: 'btn sm primary', type: 'button', onClick: () => { r.seen = true; ctx.render(); } }, 'Looks right'),
      r.undo ? h('button', { class: 'btn sm ghost', type: 'button', onClick: () => { r.undo(); r.seen = true; ctx.render(); toast('Undone: Mind is back to before the import'); } }, 'Undo') : null));
}

// ── the journal lock (per device: a salted hash only, never the PIN, never synced)
function lockCard() {
  const on = LK.isOn(), st = LK.settings(), open = LK.isOpen();
  const pin = h('input', { type: 'password', placeholder: on ? 'New PIN or passphrase' : 'PIN or passphrase (4+ characters)', autocomplete: 'new-password', 'aria-label': 'New PIN', 'data-nodirty': '1' });
  const pin2 = h('input', { type: 'password', placeholder: 'Once more', autocomplete: 'new-password', 'aria-label': 'Repeat the PIN', 'data-nodirty': '1' });
  const setIt = async () => { if (pin.value !== pin2.value) return toast('The two do not match', 'err'); try { await LK.setPin(pin.value, st?.after ?? 5); toast(on ? 'PIN changed' : 'The journal is locked on this device', 'ok'); ctx.render(); } catch (e) { toast(e.message, 'err'); } };
  return h('div', { class: 'card' }, h('div', { class: 'title' }, '🔒 Journal lock'),
    h('div', { class: 'small muted' }, 'An optional PIN in front of the journal only, on this device. Notes, tasks, habits and the rest of Citrus stay open. A privacy screen, not encryption: forget the PIN and “Turn off” clears it (your entries are safe).'),
    on && !open ? h('div', { class: 'row wrap', style: { marginTop: '8px' } }, h('span', { class: 'small grow' }, 'Unlock the journal to change these.'),
      h('button', { class: 'btn sm ghost', type: 'button', onClick: () => { if (confirm('Turn the lock off on this device without the PIN? Your entries stay as they are.')) { LK.turnOff(); ctx.render(); } } }, 'Forgot the PIN: turn off'))
      : h('div', {}, h('div', { class: 'grid2', style: { marginTop: '8px' } }, pin, pin2), h('div', { class: 'row wrap', style: { marginTop: '8px' } }, h('button', { class: 'btn sm primary', type: 'button', onClick: setIt }, on ? 'Change PIN' : 'Lock the journal'),
        on ? h('select', { class: 'inp', 'aria-label': 'Lock again after', onChange: (e) => { LK.setAfter(+e.target.value); toast('Saved', 'ok'); } }, [[0, 'Lock when I leave the app'], [1, 'After 1 minute idle'], [5, 'After 5 minutes idle'], [15, 'After 15 minutes idle'], [60, 'After an hour idle']].map(([v, l]) => h('option', { value: v, selected: st.after === v }, l))) : null,
        on ? h('button', { class: 'btn sm ghost', type: 'button', onClick: () => { LK.turnOff(); toast('Lock turned off on this device'); ctx.render(); } }, 'Turn off') : null)));
}
function moreCard() {
  const c = CZ.custom(S()), s = S();
  const voice = h('select', { class: 'inp', 'aria-label': 'Dictation language', onChange: (e) => MS.update((x) => CZ.setCustom(x, 'journal', { voice: e.target.value })) }, CZ.VOICE_LANGS.map(([v, l]) => h('option', { value: v, selected: c.journal.voice === v }, l)));
  return h('div', { class: 'card' }, h('div', { class: 'title' }, 'Mind settings'),
    h('label', { class: 'tog' }, h('input', { type: 'checkbox', checked: c.journal.serif ? true : null, onChange: (e) => MS.update((x) => CZ.setCustom(x, 'journal', { serif: e.target.checked })) }), h('span', {}, 'Write and read the journal in a book face (Newsreader)')),
    h('div', { class: 'row wrap', style: { margin: '6px 0' } }, h('span', { class: 'small grow' }, 'Dictation language'), voice),
    h('div', { class: 'row wrap', style: { marginTop: '8px' } },
      h('button', { class: 'btn sm', type: 'button', onClick: () => importAgain() }, s.migrated && s.migrated.from === 'citrus' ? 'Bring over again from the old Citrus' : 'Bring over from the old Citrus'),
      h('button', { class: 'btn sm ghost', type: 'button', onClick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([MS.exportJSON()], { type: 'application/json' })), download: `citrus-mind-${keyOf(new Date())}.json` }); document.body.append(a); a.click(); setTimeout(() => a.remove(), 1000); } }, '⬇ Mind backup')),
    h('div', { class: 'tiny dim', style: { marginTop: '6px' } }, 'Mind is saved on this device at once and on Drive in your Citrus folder (mind-state.json). Journal words and note bodies never leave that file; the facts you keep about people also go to people-facts.json beside it, for Sudachi and Opus. The backup holds your own pages; notes from other apps are in those apps’ backups (Export can include them).'));
}

/** The Mind tab: a part picker, then Bergamot's own screen for that part. */
export function renderMind({ compact = false } = {}) {
  const s = S(), b = M.taskBuckets(s, new Date()), td = M.habitsToday(s, new Date(), ctx.apps());
  const badge = { journal: J.wroteOn(s, keyOf(new Date())) ? '✓' : '', notes: '', tasks: b.overdue.length ? String(b.overdue.length) : '', habits: td.pending.length ? String(td.pending.length) : '' };
  const picker = h('div', { class: 'row wrap mind-top' },
    h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Mind' }, PARTS.map(([id, l]) => h('button', { type: 'button', role: 'tab', class: mv.part === id ? 'on' : '', 'aria-selected': String(mv.part === id), onClick: () => { setPart(id); ctx.render(); } }, l, badge[id] ? h('span', { class: 'mbadge' }, badge[id]) : null))),
    h('span', { class: 'grow' }),
    h('button', { class: 'btn sm ghost', type: 'button', title: 'Search (/)', 'aria-label': 'Search Mind', onClick: () => openSearch() }, '🔍'),
    mv.part === 'journal' ? null : h('button', { class: 'btn sm primary', type: 'button', title: 'Write (w)', onClick: () => JU.writeSheet('journal', { fresh: true }) }, '✍️ Write'));
  let body;
  try { body = M.isEmpty(s) && mv.part === 'journal' && !compact ? [...TU.guide(), JU.renderJournal()] : { journal: JU.renderJournal, notes: NU.renderNotes, tasks: KU.renderTasks, habits: KU.renderHabits }[mv.part](); }
  catch (e) { console.error(e); body = [h('div', { class: 'card warn' }, h('div', { class: 'title' }, 'This part hit a problem'), h('div', { class: 'small' }, 'Your data is safe. Try another part or sync.'), h('div', { class: 'tiny dim' }, String(e?.message || e).slice(0, 160)))]; }
  const more = !compact && mv.part === 'journal' ? h('details', { class: 'mind-more', open: LK.isOn() && !LK.isOpen() ? true : null }, h('summary', {}, `🔒 Journal lock and Mind settings${LK.isOn() ? ' · lock on' : ''}`), lockCard(), moreCard()) : null;
  const nodes = [importCard(), picker, body, more].flat(Infinity).filter(Boolean);
  for (const n of nodes) for (const t of n.matches?.('.pg-head') ? [n] : n.querySelectorAll?.('.pg-head') || []) t.querySelector('h1')?.remove();   // the part picker already names the page
  return h('div', { class: 'mind' }, ...nodes);
}

/** Mind's cards on Today, scored like the app cards: [{el, score}]. */
export function todayCards(now = new Date()) {
  const out = [], s = S(), open = LK.isOpen(), safe = (fn) => { try { return fn(); } catch (e) { console.error(e); return null; } };
  const wrote = J.wroteOn(s, keyOf(now));
  const page = safe(() => (open ? JU.pageCard({ onToday: true }) : JU.lockGate({ compact: true })));
  if (page) out.push({ el: h('div', { class: 'mind' }, page), score: wrote ? 24 : now.getHours() >= 18 ? 64 : 40 });
  const habits = safe(TU.habitsCard), td = M.habitsToday(s, now, ctx.apps());
  if (habits) out.push({ el: h('div', { class: 'mind' }, habits), score: td.pending.length ? 58 : 16 });
  const b = M.taskBuckets(s, now);
  if (b.overdue.length || b.today.length) { const tk = safe(TU.tasksCard); if (tk) out.push({ el: h('div', { class: 'mind' }, tk), score: b.overdue.length ? 70 : 55 }); }
  const rate = safe(TU.rateCard); if (rate) out.push({ el: h('div', { class: 'mind' }, rate), score: s.dayLog?.[keyOf(now)] ? 12 : 50 });
  if (open) { const otd = safe(JU.onThisDayCard); if (otd) out.push({ el: h('div', { class: 'mind' }, otd), score: 26 }); }
  const pins = safe(TU.pinnedCard); if (pins) out.push({ el: h('div', { class: 'mind' }, pins), score: 22 });
  return out;
}
/** For Plan › Aims: what points at each aim (tasks open/done, habits, journal entries, notes). */
export const linksByAim = () => M.goalLinks(S());
/** Take a Claude inbox item (task or note) into Mind. → 'task' | 'note' | ''. */
export function takeInbox(p) {
  const it = p.item, mp = M.inboxPending(S(), { [p.app]: { inbox: [{ ...it, type: it.type === 'note' ? 'note' : 'task' }] } })[0];
  if (!mp) return '';
  const r = M.acceptInbox(S(), mp, N.addNote); MS.update(() => r.state);
  toast(mp.item.type === 'note' ? 'Taken in as a note' : 'Taken in as a task', 'ok', { action: { label: 'Open', run: () => (r.taskId ? KU.taskSheet(r.taskId) : NU.noteSheet(r.noteId)) } });
  return mp.item.type;
}
