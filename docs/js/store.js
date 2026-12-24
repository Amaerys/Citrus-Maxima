// Citrus's own data: goals (time goals, aims, resolutions), accepted plan blocks, synced settings, what you did with inbox items,
// and the day-by-day history of every app's numbers. Kept in localStorage, synced to Drive as Citrus/00 Hub/Citrus/citrus-state.json.
// Every record carries `u` (last change, ms); a merge keeps the newest per record, and deletions are tombstones, so two devices
// never undo each other. Pure apart from the localStorage helpers.
import { liveId } from './registry.js';
export const KEY = 'citrus.v2';
export const REMOTE_NAME = 'citrus-state.json';
export const MAPS = ['goals', 'aims', 'resolutions', 'blocks'];
export const DEFAULT_SETTINGS = {
  wake: 420, sleep: 1380,          // 07:00 – 23:00 on a free day
  postNightWake: 900,              // after a night shift, nothing before 15:00
  buffer: 45,                      // minutes kept clear before and after a shift (travel, changing)
  shiftDayMax: 30,                 // most planned on a 12-hour shift day (minutes)
  planDays: 7,
  calendars: ['primary'],          // read for busy time
  pushDates: null,                 // the apps' deadlines on your calendar: null = not asked yet, true, false
  pushCalendar: true,              // accepted blocks go to a "Citrus" calendar
  notify: true,
  briefAt: 60,                     // morning brief this many minutes before a shift (or 08:00 off days)
  organise: true,
  weeklyBackup: true,              // one file of every app on Drive, once a week
};
export const DEFAULT_GOALS = [
  { id: 'g-german', name: 'German (Yuzu)', area: 'study', hoursPerWeek: 8, app: 'yuzu', color: '#c58cff', minBlock: 20, maxBlock: 90 },
  { id: 'g-gym', name: 'Gym (SinSet)', area: 'fitness', hoursPerWeek: 3, app: 'orange', color: '#ffcc00', minBlock: 35, maxBlock: 60 },
  { id: 'g-social', name: 'Friends and family', area: 'social', hoursPerWeek: 4, app: 'clementine', color: '#ff4d5e', minBlock: 60, maxBlock: 180 },
];
export const AREA_COLOR = { study: '#4fb3ff', fitness: '#ffcc00', social: '#ff5f8a', rest: '#9fd94a', habit: '#3fd0c9', other: '#d07bff' };

export function blank() { return { v: 2, goals: {}, aims: {}, resolutions: {}, blocks: {}, tomb: {}, settings: {}, seen: {}, metricLog: {}, imported: 0 }; }
export function normalize(s) {
  const o = { ...blank(), ...(s && typeof s === 'object' ? s : {}) };
  for (const k of [...MAPS, 'tomb', 'settings', 'seen', 'metricLog']) if (!o[k] || typeof o[k] !== 'object' || Array.isArray(o[k])) o[k] = {};
  // goals and blocks that point at a deleted app now point at its successor (no new stamp: every device does the same)
  for (const m of ['goals', 'blocks']) for (const [id, r] of Object.entries(o[m])) if (r?.app && liveId(r.app) !== r.app) o[m] = { ...o[m], [id]: { ...r, app: liveId(r.app) } };
  return o;
}
/** Settings read with defaults: settings are stored as { key: { v, u } }. */
export function setting(s, k) { const e = s?.settings?.[k]; return e && 'v' in e ? e.v : DEFAULT_SETTINGS[k]; }
export function withSetting(s, k, v, now = Date.now()) { return { ...s, settings: { ...s.settings, [k]: { v, u: now } } }; }
/** Put a record (stamped now) into one of the maps. */
export function put(s, map, rec, now = Date.now()) { const r = { ...rec, u: now }; const tomb = { ...s.tomb }; delete tomb[r.id]; return { ...s, [map]: { ...s[map], [r.id]: r }, tomb }; }
export function remove(s, map, id, now = Date.now()) { const m = { ...s[map] }; delete m[id]; return { ...s, [map]: m, tomb: { ...s.tomb, [id]: now } }; }
export const live = (s, map) => Object.values(s?.[map] || {}).filter((r) => r && !(s.tomb?.[r.id] >= (r.u || 0)));

/** Merge two states: newest record wins, tombstones beat older records, settings per key, logs unioned. Order-independent. */
export function merge(a, b) {
  a = normalize(a); b = normalize(b);
  const out = blank();
  out.tomb = { ...a.tomb }; for (const [k, u] of Object.entries(b.tomb)) out.tomb[k] = Math.max(out.tomb[k] || 0, u);
  for (const m of MAPS) {
    const ids = new Set([...Object.keys(a[m]), ...Object.keys(b[m])]);
    for (const id of ids) {
      const x = a[m][id], y = b[m][id];
      const win = !x ? y : !y ? x : (y.u || 0) > (x.u || 0) ? y : (y.u || 0) < (x.u || 0) ? x : JSON.stringify(y) > JSON.stringify(x) ? y : x;
      if (win && !((out.tomb[id] || 0) >= (win.u || 0))) out[m][id] = win;
    }
  }
  for (const k of new Set([...Object.keys(a.settings), ...Object.keys(b.settings)])) {
    const x = a.settings[k], y = b.settings[k]; out.settings[k] = !x ? y : !y ? x : (y.u || 0) !== (x.u || 0) ? ((y.u || 0) > (x.u || 0) ? y : x) : JSON.stringify(y) > JSON.stringify(x) ? y : x;
  }
  out.seen = { ...a.seen }; for (const [k, u] of Object.entries(b.seen)) out.seen[k] = Math.max(out.seen[k] || 0, u);
  out.metricLog = { ...a.metricLog };
  for (const [series, cells] of Object.entries(b.metricLog)) out.metricLog[series] = { ...(out.metricLog[series] || {}), ...cells };
  out.imported = Math.max(a.imported || 0, b.imported || 0);
  return out;
}
/** Tombstones older than 60 days and blocks older than 120 days are dropped, so the file stays small. */
export function prune(s, now = Date.now()) {
  const o = normalize(s), cutT = now - 60 * 864e5, cutB = new Date(now - 120 * 864e5).toISOString().slice(0, 10);
  for (const [k, u] of Object.entries(o.tomb)) if (u < cutT) delete o.tomb[k];
  for (const [k, b] of Object.entries(o.blocks)) if (b.date < cutB) delete o.blocks[k];
  const cut = (days) => new Date(now - days * 864e5).toISOString().slice(0, 10), cutL = cut(200), cutM = cut(800);   // minutes of German feed the year page: two years of them stay
  for (const [series, cells] of Object.entries(o.metricLog)) for (const d of Object.keys(cells)) if (d < (/minutes$/.test(series) ? cutM : cutL)) delete cells[d];
  return o;
}

/** The old Citrus's plan.json (goals + accepted blocks) → records in the new shape. Run once. */
export function importOldPlan(plan, now = Date.now()) {
  const out = { goals: [], aims: [], resolutions: [], blocks: [] };
  const g = plan?.goals || {};
  const kindArea = { study: 'study', habit: 'study', fitness: 'fitness', gym: 'fitness', social: 'social', rest: 'rest' };
  for (const t of Array.isArray(g.time) ? g.time : []) {
    if (!t?.id || !t.name) continue;
    const name = /mephisto/i.test(t.name) ? 'German (Yuzu)' : String(t.name).slice(0, 60);
    const app = /yuzu|german|mephisto/i.test(t.name) ? 'yuzu' : /usmle|step 1/i.test(t.name) ? 'yuzu' : /gym/i.test(t.name) ? 'orange' : /friend|family|social/i.test(t.name) ? 'clementine' : '';
    out.goals.push({ id: String(t.id), name, area: kindArea[t.kind] || 'other', hoursPerWeek: Math.max(0, Math.min(40, +t.hoursPerWeek || 0)), app, u: now });
  }
  for (const a of Array.isArray(g.aims) ? g.aims : []) if (a?.id && a.title) out.aims.push({ id: String(a.id), title: String(a.title).slice(0, 80), area: a.area || 'other', deadline: /^\d{4}-\d{2}-\d{2}$/.test(a.deadline || '') ? a.deadline : '', status: a.status === 'done' ? 'done' : 'active', progress: Math.max(0, Math.min(100, +a.progress || 0)), milestones: (Array.isArray(a.milestones) ? a.milestones : []).slice(0, 20).map((m, i) => ({ id: m.id || `m${i}`, title: String(m.title || m).slice(0, 80), done: !!m.done })), u: now });
  for (const r of Array.isArray(g.resolutions) ? g.resolutions : []) if (r?.id && (r.title || r.text)) out.resolutions.push({ id: String(r.id), title: String(r.title || r.text).slice(0, 80), year: +r.year || new Date(now).getFullYear(), done: !!r.done, u: now });
  const hmToMin = (x) => { const m = /^(\d{1,2}):(\d{2})$/.exec(x || ''); return m ? +m[1] * 60 + +m[2] : null; };
  for (const b of Array.isArray(plan?.blocks) ? plan.blocks : []) {
    if (!(b?.status === 'accepted' || b?.status === 'done') || !/^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) continue;
    const st = hmToMin(b.start), en = hmToMin(b.end); if (st == null || en == null) continue;
    out.blocks.push({ id: `old-${b.date}-${b.start}-${(b.goalId || b.title || '').slice(0, 20)}`, date: b.date, start: st, end: en > st ? en : st + (+b.minutes || 30), title: String(b.title || 'Plan').slice(0, 60), goalId: b.goalId || '', app: b.app || '', status: b.status, u: now });
  }
  return out;
}

// ── device storage ──
/** One saved copy on this device, shared by every open window (the installed app and a tab): what another window saved since we last
 *  looked is merged in before we save, never written over. */
export function shelf(key, { normalize, merge, blank }) {
  let last = null;
  const raw = () => { try { return localStorage.getItem(key); } catch { return null; } };
  const read = (t) => { try { return normalize(JSON.parse(t || 'null')); } catch { return blank(); } };
  return {
    load() { last = raw(); return read(last); },
    /** Has another window saved? → ours and theirs together, else the same object. */
    fresh(s) { const t = raw(); if (!t || t === last) return s; last = t; return merge(s, read(t)); },
    save(s) { try { const t = JSON.stringify(s); localStorage.setItem(key, t); last = t; return true; } catch { return false; } },
  };
}
const mine = shelf(KEY, { normalize, merge, blank });
export const load = mine.load, fresh = mine.fresh, save = mine.save;
/** Per-device cache (app statuses, shifts, events, reviews): never synced, safe to lose. */
export function cacheGet(k, d = null) { try { const v = JSON.parse(localStorage.getItem(`citrus.cache.${k}`) || 'null'); return v ?? d; } catch { return d; } }
export function cacheSet(k, v) { try { localStorage.setItem(`citrus.cache.${k}`, JSON.stringify(v)); } catch {} }
