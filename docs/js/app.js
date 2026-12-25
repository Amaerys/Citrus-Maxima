// Citrus Maxima 3 — the hub of the family, rebuilt 15/12/2026 for citrus.citrusgrove.dev. Lean hub (owner's choice): Today, Plan,
// Mind (Bergamot folded in, 3.1), Apps, Settings. Shifts only from Opus; two-way calendar; nothing planned until accepted. This file: the shell, tabs, wide
// cockpit, deep links, keys and gamepad, the sync timer and notifications.
import { createFeedback, openFix } from './feedback.js';
import { h, toast, keyOf } from './util.js';
import * as G from './google.js';
import * as ST from './store.js';
import * as SS from './status.js';
import { rt, subscribe, syncAll, model, update, notify as rerenderAll } from './sync.js';
import { renderToday, pageOrder, quietLine } from './ui-today.js';
import { createBoard } from './windows.js';
import { todayWindows, always } from './today-windows.js';
import * as SH from './shifts.js';
import { renderPlan, planPart } from './ui-plan.js';
import { renderApps } from './ui-apps.js';
import { renderSettings, applyUi, getUi } from './ui-settings.js';
import { closeTopSheet, sheet } from './ui.js';
import * as MIND from './ui-mind.js';
import { openBox, boxFab, boxOpen } from './ui-box.js';
import { ctx as mindCtx } from './mind/bits.js';
import { pomelo, orbit } from './logo.js';
import { familyApps, byId } from './registry.js';
import * as NT from './notify.js';
import { momentSheet } from './ui-day.js';
import { startUpdates } from './updates.js';
import { startLogoPlay } from './logoplay.js';
import { keepTyping, holdTyping, giveBack } from './typing.js';
import { VERSION } from './version.js';
import { syncSign } from './syncsign.js';
import * as MSY from './mind-sync.js';

const TABS = [['today', 'Today'], ['plan', 'Plan'], ['mind', 'Mind'], ['apps', 'Apps'], ['settings', 'Settings']];
const ICONS = {
  today: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  plan: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h10M4 18h7"/><circle cx="18" cy="17" r="3"/><path d="M18 15.5v1.5l1 1"/></svg>',
  mind: '<svg viewBox="0 0 24 24"><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19l7-7"/><path d="M9 15h4"/></svg>',
  apps: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-20 12 12)"/><circle cx="20.5" cy="9" r="1.6"/><circle cx="3.5" cy="15" r="1.6"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>',
};
const view = { tab: 'today', ck: (() => { try { return localStorage.getItem('citrus.ck3') === 'mind' ? 'mind' : 'apps'; } catch { return 'apps'; } })() };
const wide = () => innerWidth >= 1400;

/** The logo plays its own little act, the name goes to Today (js/logoplay.js). */
const brand = (cut) => `<button type="button" data-lp="logo" aria-label="Play the Citrus Maxima logo">${pomelo({ cut })}</button><button type="button" data-lp="name" aria-label="Citrus Maxima, home"><span class="brand-t">Citrus Maxima</span></button>`;
/** The sync sign; an edit changes it at once, without drawing the page again. */
const signNow = () => syncSign({ online: navigator.onLine !== false, signed: G.isSignedIn(), before: G.wasSignedIn(), syncing: rt.syncing, dirty: rt.dirty || rt.moreDirty || MSY.isDirty(), problems: rt.problems || [] });
function signEl() { const g = signNow(); return h('span', { class: `sync ${g.cls}`, role: 'img', 'aria-label': g.title, title: g.title }); }
document.addEventListener('citrus-sign', () => document.querySelector('.topbar .sync')?.replaceWith(signEl()));
function topbar() {
  const syncing = rt.syncing, signed = G.isSignedIn(), top = G.topButton({ signedIn: signed, syncing });   // the same words in every app
  const bar = h('header', { class: 'topbar' },
    h('div', { class: 'brand', html: brand('var(--bg)') }),
    signEl(),
    h('span', { class: 'grow' }),
    signed || /^(Offline|Syncing…)$/.test(top.word) ? h('button', { class: 'btn ghost icon', type: 'button', 'aria-label': 'Sync now', title: 'Sync (r)', onClick: () => manualSync() }, h('span', { html: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/></svg>' }))
      : h('button', { class: `btn sm ${G.wasSignedIn() ? 'primary' : 'ghost'} top-in`, type: 'button', disabled: top.act ? null : true, onClick: reconnect }, top.word));
  return bar;
}
function tabs() {
  return h('nav', { class: 'tabs', 'aria-label': 'Main' }, h('div', { class: 'rail-brand', html: brand('var(--bg2)') }),
    ...TABS.map(([id, l]) => h('button', { type: 'button', class: view.tab === id ? 'active' : '', 'data-view': id, 'aria-current': view.tab === id ? 'page' : null, onClick: () => go(id) }, h('span', { class: 'ti', html: ICONS[id] }), h('span', {}, l))),
    h('div', { class: 'rail-foot tiny dim' }, '/ box · 1 to 5 tabs · w write · r sync'));
}
/** Signed in before and synced within a day: the small Sign in in the top bar is enough. The banner is for "not for a day" and "never". */
const smallReconnect = () => G.wasSignedIn() && !G.isSignedIn() && !G.quietBusy() && !rt.syncing && navigator.onLine !== false && Date.now() - rt.lastSync < 864e5;
const reconnect = () => { if (navigator.onLine === false) { toast('You are offline'); return; } G.signIn().then((ok) => { if (ok) manualSync().then(() => G.learnHint()); }).catch((e) => toast(e.message)); };
function banner() {
  if (G.isSignedIn() || G.quietBusy() || (smallReconnect() && !G.problem)) return null;
  return h('div', { class: 'banner', role: G.problem ? 'alert' : null }, h('span', { class: 'grow' }, G.problem ? G.problem : G.wasSignedIn() ? 'Signed out of Google. One tap and it syncs again.' : 'Sign in with Google to bring in your apps, shifts and plan.'),
    h('button', { class: 'btn sm primary', type: 'button', onClick: reconnect }, 'Sign in'));
}
// ── Today as windows you arrange (3.10): windows.js is the page, today-windows.js what each window says. A page is kept as a setting, so it
// follows you to your other devices; phone and wide screen, shift day and day off each have their own.
/** The windows' sheets in Citrus's own sheet: its title stands in the head, so the one inside is hidden (css .wn-box). */
function winSheet(kids) {
  let open = true; const box = h('div', { class: 'wn-box' }, ...kids), close = sheet('This page', box, { onClose: () => { open = false; } }), el = box.closest('.sheet');
  const name = () => { const t = box.querySelector('h2')?.textContent; if (t) { el.querySelector('.sheet-h h2').textContent = t; el.setAttribute('aria-label', t); } }; name(); queueMicrotask(name);
  return { close: () => { if (open) close(); }, box: el };
}
const fb = createFeedback({ key: 'citrus.feedback', app: 'citrus', name: 'Citrus', version: VERSION, screen: () => ({ today: 'Today', plan: 'Plan', mind: 'Mind', apps: 'Apps', settings: 'Settings' })[view.tab] || '', signedIn: () => G.isSignedIn(), api: (u, o) => G.gfetch(u, o) });   // "Needs a fix or an idea": to his own Drive, for Claude to read when he asks
const WB = createBoard({ fix: (d) => openFix({ kind: 'window', id: d.id, title: d.name }),
  defs: () => todayWindows(() => render()), kinds: [['work', 'Shift day'], ['off', 'Day off']], kindNow: () => (SH.dayOf(model(), keyOf(new Date())).kind === 'work' ? 'work' : 'off'),
  load: (k) => ST.setting(rt.s, k), save: (k, v) => update((s) => ST.withSetting(s, k, v), { quiet: true }), always,
  base: () => { const l = ['now', 'box', ...pageOrder()]; if (wide()) l.splice(3, 0, 'goals', 'days', view.ck === 'mind' ? 'mindtab' : 'appstab'); return l.map((id) => ({ id, size: 'm' })); },
  wideFrom: 1000, sheet: winSheet, toast: (msg, kind = '', o = {}) => toast(msg, kind, o.action || null), render: () => render(),
});
function body() {
  const now = new Date(), rr = () => render();
  if (view.tab === 'today') { const page = WB.page(now); if (page) return h('div', { class: `view view-today has-wins`, 'data-tab': 'today' }, wide() ? null : h('h1', {}, 'Today'), page, WB.editing() ? null : quietLine(now)); }
  if (view.tab === 'today' && wide()) return h('div', { class: 'cockpit' },
    WB.natural(h('div', { class: 'ck-col', 'data-tab': 'today' }, ...renderToday(now, { top: 6 }))),
    h('div', { class: 'ck-col', 'data-tab': 'plan' }, h('h2', { class: 'ck-h' }, 'Plan'), ...renderPlan(now, { compact: true })),
    h('div', { class: 'ck-col', 'data-tab': view.ck }, h('div', { class: 'row ck-switch' }, ...[['mind', 'Mind'], ['apps', 'Apps']].map(([id, l]) => h('button', { type: 'button', class: `ck-h ck-tab ${view.ck === id ? 'on' : ''}`, 'aria-pressed': String(view.ck === id), onClick: () => { view.ck = id; try { localStorage.setItem('citrus.ck3', id); } catch {} render(); } }, l))),
      ...(view.ck === 'mind' ? [MIND.renderMind({ compact: true })] : renderApps(rr))));
  const title = { today: 'Today', plan: 'Plan', mind: 'Mind', apps: 'Apps', settings: 'Settings' }[view.tab];
  const parts = view.tab === 'today' ? renderToday(now) : view.tab === 'plan' ? renderPlan(now, { wide: innerWidth >= 900 }) : view.tab === 'mind' ? [MIND.renderMind()] : view.tab === 'apps' ? renderApps(rr) : renderSettings(rr);
  const el = h('div', { class: `view view-${view.tab}`, 'data-tab': view.tab }, h('h1', {}, title), ...parts); return view.tab === 'today' ? WB.natural(el) : el;
}
let painting = false;
export function render() {
  if (painting || WB.busy()) return; painting = true;   // a window in your hand: the page waits until you let go
  try {
    const scroll = scrollY, act = document.activeElement, focusId = act?.id;
    const keep = mindCtx.refocus || (act?.matches?.('#app .cap-in, #app .nc-in, #app .nt-search, #app .tk-filter') ? ['.cap-in', '.nc-in', '.nt-search', '.tk-filter'].find((c) => act.matches(c)) : null), caret = act?.selectionStart ?? null;
    mindCtx.refocus = null;
    const app = document.getElementById('app'), typing = holdTyping(app);
    const nameOf = (d) => d.querySelector('summary')?.textContent || '', openOnes = new Set([...app.querySelectorAll('details[open]')].map(nameOf));   // a sync that ends must not fold what you just opened
    let main; try { main = body(); } catch (e) { console.error(e); main = h('div', { class: 'view' }, h('h1', {}, 'Something went wrong here'), h('p', {}, 'This page could not be shown. Everything you saved is safe, and the other tabs still work.'), h('button', { class: 'btn primary', type: 'button', onClick: () => location.reload() }, 'Open Citrus again')); }
    app.replaceChildren(...[topbar(), banner(), h('main', { id: 'main', class: wide() ? 'is-wide' : '' }, main), tabs(), boxFab()].filter(Boolean));
    if (openOnes.size) for (const d of app.querySelectorAll('details:not([open])')) if (openOnes.has(nameOf(d)) && nameOf(d)) d.open = true;
    document.documentElement.dataset.tab = view.tab; WB.after(app);
    scrollTo(0, scroll); if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
    if (keep) { const i = app.querySelector(keep); if (i) { i.focus({ preventScroll: true }); try { const p = caret ?? i.value.length; i.setSelectionRange(p, p); } catch {} } }
    typing(); giveBack(app); orbit(rt.syncing && getUi().motion);
  } finally { painting = false; }
}
export function go(tab) { if (['week', 'germany', 'aims', 'year'].includes(tab)) { planPart(tab); tab = 'plan'; } if (!TABS.some(([id]) => id === tab)) return; if (tab !== 'today' || view.tab !== 'today') { WB.stop(); WB.open(); } view.tab = tab; try { localStorage.setItem('citrus.tab', tab); } catch {} render(); scrollTo(0, 0); }
async function manualSync() { if (!G.isSignedIn()) { reconnect(); return; } const r = await syncAll({ manual: true }).catch((e) => ({ error: e })); if (r?.error) toast(r.error.message); else if (r?.skipped) toast('Already syncing'); else toast(r?.problems?.length ? `Synced · ${r.problems.length} problem(s), see Settings` : 'Up to date'); }

// deep links: ?do=plan|apps|today|settings, ?from=<app> ("Back from Opus"), #plan etc.
function incoming() {
  const q = new URLSearchParams(location.search); let changed = false;
  if (q.get('do') === 'box' || (!q.get('do') && (q.get('text') || q.get('title') || q.get('url')))) {   // typed elsewhere, or shared to Citrus from another app
    const t = [...new Set([q.get('title'), q.get('text'), q.get('url')].map((x) => String(x || '').trim()).filter(Boolean))].join(' ').slice(0, 2000); history.replaceState(null, '', location.pathname); setTimeout(() => openBox(t), 60); return;
  }
  if (MIND.writeLink(q, location.hash)) { view.tab = 'mind'; history.replaceState(null, '', location.pathname); return; }
  if (['morning', 'night'].includes(q.get('do'))) { const w = q.get('do'); view.tab = 'today'; history.replaceState(null, '', location.pathname); setTimeout(() => momentSheet(w), 60); return; }
  const d = (q.get('do') || location.hash.slice(1)).toLowerCase(); if (TABS.some(([id]) => id === d)) { view.tab = d; changed = true; } else if (['germany', 'aims', 'year'].includes(d)) { planPart(d); view.tab = 'plan'; changed = true; } else if (MIND.mindAction(d)) { view.tab = 'mind'; changed = true; }
  const from = (q.get('from') || '').toLowerCase(); if (from) { const a = byId(from) || familyApps().find((x) => x.name.toLowerCase() === from); if (a) toast(`Back from ${a.name}`); changed = true; setTimeout(() => syncAll({}).catch(() => {}), 400); }
  if (changed || location.hash) history.replaceState(null, '', location.pathname);
}
// keyboard: 1–5 tabs, r sync, Esc closes a sheet; Mind: w write, n note, t task, h habit, / search
const closeAny = () => MIND.closeMindSheet() || closeTopSheet();
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (closeAny()) e.preventDefault(); return; }
  if (e.target.closest?.('input,textarea,select,[contenteditable]') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.querySelector('.scrim, .sheet-bg, body > .search')) return;   // tab and capture keys never act behind a sheet
  if (/^[1-5]$/.test(e.key)) go(TABS[+e.key - 1][0]); else if (e.key === '/' || e.key === 'c') { e.preventDefault(); openBox(); } else if (e.key === 'r') manualSync(); else if (MIND.mindKey(e.key)) e.preventDefault();
});
// gamepad (Steam Deck): L1/R1 tabs, d-pad walks focus, A presses, B closes a sheet
let padRaf = 0, padPrev = [];
function padLoop() {
  const p = [...(navigator.getGamepads?.() || [])].find(Boolean); if (!p) { padRaf = 0; return; }
  const pressed = p.buttons.map((b) => b.pressed), edge = (i) => pressed[i] && !padPrev[i];
  const idx = TABS.findIndex(([id]) => id === view.tab);
  if (edge(4)) go(TABS[(idx + TABS.length - 1) % TABS.length][0]); if (edge(5)) go(TABS[(idx + 1) % TABS.length][0]);
  if (edge(1)) closeAny(); if (edge(0)) document.activeElement?.click?.();
  const dir = edge(12) || edge(14) ? -1 : edge(13) || edge(15) ? 1 : 0;
  const SH = '.sheet-bg button, .sheet-bg input, .sheet-bg select, .sheet-bg textarea, body > .search button, body > .search input, .scrim button, .scrim input, .scrim select, .scrim textarea';
  if (dir) { const f = document.querySelectorAll(SH).length ? [...document.querySelectorAll(SH)] : [...document.querySelectorAll('main button, main a[href], main input, main select, main textarea, main summary, nav.tabs button')]; const i = f.indexOf(document.activeElement); const n = f[(i + dir + f.length) % f.length]; n?.focus(); n?.scrollIntoView({ block: 'nearest' }); }
  padPrev = pressed; padRaf = requestAnimationFrame(padLoop);
}
addEventListener('gamepadconnected', () => { if (!padRaf) padRaf = requestAnimationFrame(padLoop); });

function briefLines(now) {
  return familyApps().map((a) => rt.statuses[a.id]).filter(Boolean).map((st) => ({ st, info: SS.lines(st, now) })).filter((x) => x.info.lines.length).sort((a, b) => b.info.score - a.info.score).slice(0, 4).map((x) => `${SS.meta(x.st.app).name}: ${x.info.lines[0]}`);
}
function tick() {
  const now = new Date();
  NT.show(NT.due({ s: rt.s, model: model(), blocks: ST.live(rt.s, 'blocks'), briefLines: briefLines(now), now })).catch(() => {});
}
export function boot() {
  applyUi();
  const wantSW = 'serviceWorker' in navigator && (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || new URLSearchParams(location.search).has('sw'));
  const opened = /[?&](do|text|title|url|from|code|state|error)=/.test(location.search) || location.hash.length > 1;
  const back = G.takeRedirect();   // Google's answer, if it just sent us back; the address is clean from here on
  try { const t = localStorage.getItem('citrus.tab'); if (TABS.some(([id]) => id === t)) view.tab = t; } catch {}
  MIND.initMind({ render, go });
  incoming();
  subscribe(render); let had = G.isSignedIn(); G.onAuth(() => { render(); const has = G.isSignedIn(); if (has && !had && !rt.syncing) setTimeout(() => syncAll({}).catch(() => {}), 50); had = has; });
  const step = () => [900, 1000, 1200, 1400, 1701, 2200].filter((w) => innerWidth >= w).length; let lastW = step(); addEventListener('resize', () => { if (step() !== lastW) { lastW = step(); render(); } });
  WB.open(); render();
  const first = () => syncAll({ manual: true }).then(() => G.learnHint()).catch((e) => toast(e.message));
  back.catch(() => false).then((ok) => { if (ok) toast('Signed in to Google'); if (G.isSignedIn()) first(); else if (!G.problem) G.renewQuietly().then((ok) => { if (ok) first(); }); });   // no tap while this browser is signed in to Google
  G.stayFresh(() => syncAll({}).catch(() => {}));
  setInterval(() => { if (G.isSignedIn() && document.visibilityState === 'visible') syncAll({}).catch(() => {}); }, 5 * 60000);
  setInterval(() => { tick(); const busy = document.querySelector('.scrim, .sheet-bg, body > .search') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || ''); if ((view.tab === 'today' || view.tab === 'mind') && document.visibilityState === 'visible' && !busy) render(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (!WB.editing()) WB.open(); render(); if (G.isSignedIn() && Date.now() - rt.lastSync > 60000) syncAll({}).catch(() => {}); } });
  document.addEventListener('citrus:render', () => render());
  document.addEventListener('citrus:sync', () => { if (G.isSignedIn()) syncAll({ manual: true }).catch(() => {}); });
  document.addEventListener('citrus:go', (e) => go(e.detail));
  keepTyping('citrus', toast);
  startLogoPlay({ home: () => go('today'), atHome: () => view.tab === 'today', still: () => !getUi().motion });
  addEventListener('online', () => G.isSignedIn() && syncAll({}).catch(() => {}));
  tick();
  if (wantSW) startUpdates({ opened });   // never restarts by itself when a link or a shared text opened Citrus: it would be lost
  window.__citrus = { rt, render, go, version: VERSION, keyOf, ST, rerenderAll, MIND, openBox, boxOpen, WB };
}
boot();
