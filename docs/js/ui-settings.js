// Settings: Google, how this device looks, the planner's rules, calendars, notifications, the Drive organiser, and your data.
import { fixRow } from './feedback.js';
import { h, hm, toMin, ago, toast } from './util.js';
import * as G from './google.js';
import * as ST from './store.js';
import { rt, update, syncAll, organiseNow } from './sync.js';
import { card, title, btn, chip, field, input, select, seg } from './ui.js';
import { hint } from './hint.js';
import { folds } from './cards.js';
import { backupCard } from './ui-backup.js';
import { VERSION } from './version.js';

export const UI_KEY = 'citrus.ui';
export function getUi() { try { return { ui: 'rainbow', size: 'normal', motion: true, ...JSON.parse(localStorage.getItem(UI_KEY) || '{}') }; } catch { return { ui: 'rainbow', size: 'normal', motion: true }; } }
export function setUi(patch) { const u = { ...getUi(), ...patch }; try { localStorage.setItem(UI_KEY, JSON.stringify(u)); } catch {} applyUi(); return u; }
export function applyUi() {
  const u = getUi(), r = document.documentElement;
  r.dataset.ui = u.ui; r.dataset.size = u.size; r.dataset.motion = u.motion ? 'on' : 'off'; r.dataset.theme = u.ui === 'paper' ? 'light' : 'dark';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', u.ui === 'paper' ? '#f6f4ef' : u.ui === 'arcade' ? '#12141f' : '#121420');
}
let cals = null;
const enter = (o) => G.signIn(o).then((ok) => { if (ok) return syncAll({ manual: true }).then(() => G.learnHint()); }).catch((e) => toast(e.message));
export function renderSettings(rerender) {
  const s = rt.s, set = (k, v) => update((x) => ST.withSetting(x, k, v)), u = getUi();
  const signed = G.isSignedIn();
  const timeIn = (k, label) => field(label, input({ type: 'time', value: hm(ST.setting(s, k)), onChange: (e) => { const m = toMin(e.target.value); if (m != null) set(k, m); } }));
  const numIn = (k, label, min, max, step = 5) => field(label, input({ type: 'number', min, max, step, value: ST.setting(s, k), onChange: (e) => set(k, Math.max(min, Math.min(max, +e.target.value || 0))) }));
  const toggle = (k, label) => h('label', { class: 'tog' }, h('input', { type: 'checkbox', checked: ST.setting(s, k) ? true : null, onChange: (e) => set(k, e.target.checked) }), h('span', {}, label));
  if (signed && !cals) { cals = []; G.calendars().then((c) => { cals = c; rerender(); }).catch(() => { cals = null; }); }
  const chosen = ST.setting(s, 'calendars') || ['primary'];
  const org = rt.organiseReport;
  const g = card({}, title('Google'), h('p', { class: 'small' }, signed ? `Signed in · syncs every few minutes${rt.lastSync ? ` · last ${ago(Date.now() - rt.lastSync)}` : ''}` : G.wasSignedIn() ? 'Signed out. One tap and it syncs again.' : 'Sign in once: Citrus reads your apps from Drive and plans on your calendar.'),
      G.problem && !signed ? h('p', { class: 'small warn', role: 'alert' }, G.problem) : null,
      h('div', { class: 'row wrap acts' }, signed ? btn('Sync now', () => syncAll({ manual: true }).then((r) => toast(r?.problems?.length ? `Synced with ${r.problems.length} problem(s)` : 'Synced')), 'primary') : btn('Sign in with Google', () => enter(), 'primary'),
        signed ? btn('Sign out of all Citrus apps', () => { G.signOut(); toast('Signed out in all your Citrus apps'); rerender(); }, 'ghost') : null),
      signed ? h('p', { class: 'tiny dim' }, 'One sign-in counts for all your Citrus apps, and so does signing out, on every device.') : null,
      signed ? null : h('details', { class: 'other-way' }, h('summary', { class: 'small' }, 'It doesn’t work'),
        h('div', { class: 'row wrap acts' }, btn('Start again with any Google account', () => { G.signOut(); enter(); }, 'sm')),
        h('p', { class: 'tiny dim' }, 'Your data stays on this device either way.')),
      rt.problems?.length ? h('ul', { class: 'tiny warn' }, ...rt.problems.slice(0, 6).map((p) => h('li', {}, p))) : null);
  const look = card({}, title('Look on this device'),
      field('Interface', seg([['rainbow', 'Rainbow'], ['paper', 'Paper'], ['arcade', 'Arcade']], u.ui, (v) => { setUi({ ui: v }); rerender(); }, 'Interface')),
      field('Text size', seg([['small', 'S'], ['normal', 'M'], ['large', 'L']], u.size, (v) => { setUi({ size: v }); rerender(); }, 'Text size')),
      h('label', { class: 'tog' }, h('input', { type: 'checkbox', checked: u.motion ? true : null, onChange: (e) => setUi({ motion: e.target.checked }) }), h('span', {}, 'Things move a little')));
  const times = card({}, title('Your usual times', hint('How Citrus uses these', 'The same on all your devices. A suggestion never goes on your plan until you keep it.')),
      h('div', { class: 'grid2' }, timeIn('wake', 'Day starts'), timeIn('sleep', 'Bedtime'), timeIn('postNightWake', 'After a night, nothing before'), numIn('buffer', 'Free around a shift (min)', 0, 180, 15), numIn('shiftDayMax', 'Most planned on a shift day (min)', 0, 240, 15),
        field('Days ahead', select([[3, '3'], [7, '7'], [10, '10']], ST.setting(s, 'planDays'), (v) => set('planDays', +v)))));
  const cal = card({}, title('Calendar'), toggle('pushCalendar', 'Put what I keep on a calendar called “Citrus”'),
      h('label', { class: 'tog' }, h('input', { type: 'checkbox', checked: ST.setting(s, 'pushDates') ? true : null, onChange: (e) => { set('pushDates', e.target.checked); document.dispatchEvent(new Event('citrus:sync')); } }), h('span', {}, 'Put my apps’ dates there too, with reminders')),
      h('div', { class: 'sub-h' }, 'Read for busy time'),
      cals?.length ? h('div', { class: 'cal-list' }, ...cals.filter((c) => c.summary !== 'Citrus').map((c) => h('label', { class: 'tog' }, h('input', { type: 'checkbox', checked: chosen.includes(c.id) || (c.primary && chosen.includes('primary')) ? true : null, onChange: (e) => { const id = c.primary ? 'primary' : c.id; set('calendars', e.target.checked ? [...new Set([...chosen, id])] : chosen.filter((x) => x !== id)); } }), h('span', {}, c.summary || c.id))))
        : h('p', { class: 'small dim' }, signed ? 'Loading your calendars…' : 'Sign in to choose calendars.'));
  const bells = card({}, title('Notifications', hint('Reminders', 'What you keep on your plan also gets a reminder from Google Calendar, which works even when Citrus is closed.')), toggle('notify', 'The morning brief, and what is about to start'),
      numIn('briefAt', 'Morning brief, minutes before a shift', 15, 180, 15),
      typeof Notification !== 'undefined' && Notification.permission !== 'granted' ? btn('Allow notifications', () => Notification.requestPermission().then(rerender), 'sm') : chip(typeof Notification === 'undefined' ? 'Not supported here' : 'Allowed', 'soft'));
  const drive = card({}, title('Drive'), toggle('weeklyBackup', 'Make one backup of all your apps every week'), toggle('organise', 'Keep the Citrus folder tidy once a day (it never deletes)'),
      h('div', { class: 'row acts' }, btn('Organise now', () => organiseNow().then((r) => toast(`${r.moved.length} moved, ${r.renamed.length} renamed${r.errors.length ? `, ${r.errors.length} problem(s)` : ''}`)).catch((e) => toast(e.message)), 'sm')),
      org ? h('p', { class: 'tiny dim' }, `Last run ${ago(Date.now() - org.at)}: ${org.moved.length} moved, ${org.renamed.length} renamed, ${org.missing.length} not created yet${org.errors.length ? ` · ${org.errors.join(' · ')}` : ''}`) : null);
  const data = card({}, title('Your data'),
      h('p', { class: 'small' }, `${ST.live(s, 'goals').length} weekly goals · ${ST.live(s, 'aims').length} aims · ${ST.live(s, 'resolutions').length} resolutions · ${ST.live(s, 'blocks').length} planned blocks`),
      h('p', { class: 'tiny dim' }, s.imported ? 'Your goals and plan from the old Citrus were brought over. Its old files stay in Drive untouched.' : 'Your old goals come over at the first sync.'),
      btn('Download a backup', () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(rt.s, null, 1)], { type: 'application/json' })), download: `citrus-backup-${new Date().toISOString().slice(0, 10)}.json` }); document.body.append(a); a.click(); a.remove(); }, 'sm ghost'));
  return [g, ...folds('settings', [{ id: 'look', name: 'Look on this device', el: look }, { id: 'times', name: 'Your usual times', el: times }, { id: 'calendar', name: 'Calendar', el: cal, shut: true }, { id: 'bells', name: 'Notifications', el: bells, shut: true },
    { id: 'backup', name: 'One backup of all your apps', el: backupCard(rerender), shut: true }, { id: 'drive', name: 'Drive', el: drive, shut: true }, { id: 'data', name: 'Your data', el: data, shut: true }]),
    fixRow(),
    h('p', { class: 'tiny dim center' }, `Citrus ${VERSION} · citrus.citrusgrove.dev`),
  ];
}
