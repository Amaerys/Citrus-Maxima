// Mind on Drive (Citrus 3.1, Bergamot folded in 15/12/2026). Mind keeps Bergamot's own tested store (mind/store.js: per-record
// merge by edit time, tombstones, habit ticks merged cell by cell, damaged-copy recovery) and lives in its own file next to
// citrus-state.json in the Citrus folder: mind-state.json. Also here: the one-time import from the old Citrus state.json (with
// a copy of Mind kept on Drive first, and Undo), the old aims and resolutions that Mind's tasks point at, and the task and
// habit alarms on the "Citrus" calendar. Journal text and note bodies only ever go to your own mind-state.json.
import * as MS from './mind/store.js';
import * as M from './mind/mind.js';
import * as MIG from './mind/migrate.js';
import * as ST from './store.js';
import { keyOf } from './util.js';

export const MIND_FILE = 'mind-state.json';
const DIRTY = 'citrus.mind.dirty';
let dirty = (() => { try { return !!localStorage.getItem(DIRTY); } catch { return false; } })();
const setDirty = (v) => { dirty = v; globalThis.document?.dispatchEvent(new Event('citrus-sign')); try { v ? localStorage.setItem(DIRTY, '1') : localStorage.removeItem(DIRTY); } catch {} };
let soon = null;
/** fn(): ask for a light sync a few seconds after a Mind change. */
export function onChange(fn) { soon = fn; }
MS.onRemoteSync(() => { setDirty(true); soon?.(); });
export const isDirty = () => dirty;

/** What goes to Drive: everything except this device's own bookkeeping. */
export function strip(s) { const { outbox, google, ...rest } = s || {}; return rest; }
const same = (a, b) => JSON.stringify({ ...strip(a), updatedAt: 0 }) === JSON.stringify({ ...strip(b), updatedAt: 0 });

/** Pull mind-state.json (when it changed), merge, and write back what Drive does not have yet. */
export async function syncMind(G, folder, files) {
  const f = await G.child(folder, MIND_FILE);
  if (f && (files[f.id] !== f.modifiedTime || MS.needsMerge())) {
    const remote = await G.readJson(f.id);
    if (remote && typeof remote === 'object' && !Array.isArray(remote)) {
      const merged = MS.mergeStates(MS.get(), remote);
      if (!same(merged, MS.get())) MS.replaceState(merged);
      if (!same(MS.get(), remote)) setDirty(true);
    }
    MS.merged(); files[f.id] = f.modifiedTime;
  } else if (!f && !M.isEmpty(MS.get())) setDirty(true);
  if (dirty) {
    dirty = false;   // an edit made while the file is on its way sets it again, and goes up with the next sync
    try { const r = await G.putJson(folder, MIND_FILE, strip(MS.get()), { file: f || null }); if (r?.id) files[r.id] = r.modifiedTime; } catch (e) { dirty = true; throw e; }
    if (!dirty) setDirty(false);
  }
}

// ── the one-time import from the old Citrus (state.json in the same folder, left untouched)
const vals = (x) => (Array.isArray(x) ? x : x && typeof x === 'object' ? Object.values(x) : []);
/** Old aims and resolutions that this Citrus does not have yet (same ids, so Mind's links keep working). Pure. */
export function oldGoals(s, old) {
  const got = ST.importOldPlan({ goals: { aims: vals(old?.aims), resolutions: vals(old?.resolutions) } });
  return { aims: got.aims.filter((a) => !s.aims?.[a.id] && !s.tomb?.[a.id]), resolutions: got.resolutions.filter((r) => !s.resolutions?.[r.id] && !s.tomb?.[r.id]) };
}
/** Read the old state.json once and bring Mind over. → {counts, goals, undo} | null. getS/update read and change Citrus's own state. */
export async function importOld(G, folder, { getS, update }, { force = false } = {}) {
  if (MS.get().migrated && !force) return null;
  const f = await G.child(folder, 'state.json');
  const old = f ? await G.readJson(f.id).catch(() => null) : null;
  if (!old || !MIG.looksLikeCitrus(old)) { MS.update((s) => ({ ...s, migrated: { from: 'none', at: Date.now(), counts: {} } }), { silent: true }); return null; }
  const before = MS.get();
  if (!M.isEmpty(before)) await G.putJson(folder, `mind-before-import-${keyOf(new Date())}.json`, strip(before));   // a copy of Mind as it was, kept on Drive first
  const g = oldGoals(getS(), old);
  if (g.aims.length || g.resolutions.length) update((s) => { let x = s; for (const a of g.aims) x = ST.put(x, 'aims', a); for (const r of g.resolutions) x = ST.put(x, 'resolutions', r); return x; });
  const r = MIG.applyMigration(before, old);
  if (!r.changed) { MS.update((s) => ({ ...s, migrated: { from: 'citrus', at: Date.now(), counts: {} } }), { silent: true }); return { counts: {}, goals: g, undo: null }; }
  MS.replaceState(r.state, { bump: true });
  return { counts: r.counts, goals: g, undo: () => MS.replaceState(before, { bump: true, exact: MS.get() }) };
}

// ── alarms: tasks with an alarm time and habits with a daily time ring from the Citrus calendar (your phone rings them)
const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
function eventOf(key, w) {
  const t = (d) => ({ dateTime: d.toISOString(), timeZone: tz() });
  return { summary: w.title, description: w.desc, start: t(w.start), end: t(w.end), ...(w.recurrence ? { recurrence: w.recurrence } : {}),
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] }, extendedProperties: { private: { mindKey: key } } };
}
let remBusy = false;
export async function syncReminders(G, now = new Date()) {
  const s = MS.get(); if (remBusy || !M.reminderDrift(s, now)) return 0; remBusy = true;
  try {
    const cal = await G.ensureCalendar('Citrus'), want = M.wantedReminders(s, now), cur = { ...(s.reminders || {}) }; let changed = 0;
    for (const [k, r] of Object.entries(cur)) if (!want[k] || want[k].sig !== r.sig) { if (r.eventId) await G.deleteEvent(r.calendarId || cal, r.eventId); delete cur[k]; changed++; }
    for (const [k, w] of Object.entries(want)) {
      if (cur[k]) continue;
      const found = (await G.events(cal, w.window[0], w.window[1]).catch(() => [])).find((e) => e.extendedProperties?.private?.mindKey === k && e.summary === w.title);   // another device may have made it
      const ev = found ? { id: found.recurringEventId || found.id } : await G.insertEvent(cal, eventOf(k, w));
      cur[k] = { eventId: ev.id, sig: w.sig, calendarId: cal, at: Date.now() }; changed++;
    }
    if (changed) MS.update((x) => { const deleted = { ...(x.deleted || {}) }; for (const k of Object.keys(x.reminders || {})) if (!cur[k]) deleted[`rem:${k}`] = Date.now(); return { ...x, reminders: cur, deleted }; }, { silent: true });
    return changed;
  } finally { remBusy = false; }
}
