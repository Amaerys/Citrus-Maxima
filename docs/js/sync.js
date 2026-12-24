// The runtime: Citrus's state in memory (saved on the device at once, to Drive a few seconds later), the per-device caches
// (every app's status, your shifts from Opus, calendar events, reviews), and one full sync pass. One sync at a time (Web Lock).
import { remember } from './road.js';
import * as G from './google.js';
import * as ST from './store.js';
import * as SH from './shifts.js';
import * as SS from './status.js';
import * as IN from './insights.js';
import * as RV from './reviews.js';
import * as CAL from './calendar.js';
import * as DT from './dates.js';
import * as PJ from './planjson.js';
import { organise } from './organise.js';
import { familyApps } from './registry.js';
import { plan } from './planner.js';
import { frame } from './dayplan.js';
import { addDays, startOfDay, fromKey, keyOf } from './util.js';
import * as MSY from './mind-sync.js';
import * as BK from './backup.js';
import { VERSION } from './version.js';
import * as MS from './mind/store.js';
import * as M from './mind/mind.js';
import * as FEED from './mind/feed.js';
import * as MO from './more.js';
import * as OUT from './outbox.js';
import * as FI from './find.js';
import { FACTS_FILE, factsFile, factsList } from './mind/people.js';

export const rt = {
  s: ST.load(),
  statuses: ST.cacheGet('statuses', {}),            // app id → cleaned status
  shiftsRaw: ST.cacheGet('shifts', null),
  events: ST.cacheGet('events', {}),                // date → [{start,end,title}]
  eventsAt: 0, reviews: ST.cacheGet('reviews', {}), reviewsAt: 0,
  feeds: ST.cacheGet('feeds', {}),                  // app id → { file, at, entries }: notes of your other apps, read only (mind/feed.js)
  files: ST.cacheGet('files', {}),                  // file id → modifiedTime last read
  syncing: false, lastSync: ST.cacheGet('lastSync', 0), problems: [], organisedAt: ST.cacheGet('organisedAt', 0), organiseReport: ST.cacheGet('organiseReport', null),
  more: MO.load(), moreDirty: false,                // the second file: the one box, money and dates… (more.js)
  index: ST.cacheGet('index', {}), indexAt: 0,      // app id → { file, rows }: names for the search (find.js)
  citrusFolder: '', dirty: false,
};
export const model = () => SH.parse(rt.shiftsRaw);
MSY.onChange(() => soon(3000));
// 3.2 reads more from each status (dates): files read by an older Citrus are read once more
if (ST.cacheGet('reader', 1) !== 2) { rt.files = {}; ST.cacheSet('files', {}); ST.cacheSet('reader', 2); }
const subs = new Set();
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const notify = () => { for (const f of subs) try { f(); } catch (e) { console.error(e); } };
let saveTimer = 0;
/** A light sync in a moment. While one is running it waits its turn: an edit made during a sync must not stay on this device. */
function soon(ms) { clearTimeout(saveTimer); saveTimer = setTimeout(() => { if (rt.syncing) return soon(1500); if (G.isSignedIn()) syncAll({ light: true }).catch(() => {}); }, ms); }
const FLAG = { dirty: 'citrus.dirty', moreDirty: 'citrus.more.dirty' };
/** "Not on Drive yet": kept on the device too, so that it survives closing the app. */
function mark(k, on) { rt[k] = on; globalThis.document?.dispatchEvent(new Event('citrus-sign')); try { on ? localStorage.setItem(FLAG[k], '1') : localStorage.removeItem(FLAG[k]); } catch {} }
// Another window of Citrus saved something: take it in at once. What was only in this window goes back to the shared copy.
globalThis.addEventListener?.('storage', (e) => {
  if (e.key === ST.KEY) { const s = ST.fresh(rt.s); if (s === rt.s) return; rt.s = s; if (canon(ST.merge(null, s)) !== canon(parse(e.newValue, ST.normalize))) ST.save(s); notify(); }
  else if (e.key === MO.KEY) { const m = MO.fresh(rt.more); if (m === rt.more) return; rt.more = m; if (canon(m) !== canon(parse(e.newValue, MO.normalize))) MO.save(m); notify(); }
});
const parse = (t, norm) => { try { return norm(JSON.parse(t)); } catch { return null; } };
/** The same content gives the same text, whatever order it was put together in. */
const canon = (x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((n) => [n, v[n]])) : v));
/** The two files of Citrus's own data. pull: read what another device wrote. push: only after looking once more for newer writes, so
 *  neither device writes over the other. A read that fails throws, and the file still counts as unread. */
const FILES = {
  dirty: { name: ST.REMOTE_NAME, get: () => rt.s, set: (s) => { rt.s = s; ST.save(s); }, fresh: (s) => ST.fresh(s), norm: ST.normalize, merge: ST.merge, prune: ST.prune },
  moreDirty: { name: MO.FILE, get: () => rt.more, set: (m) => { rt.more = m; MO.save(m); }, fresh: (m) => MO.fresh(m), norm: MO.normalize, merge: MO.merge, prune: MO.prune },
};
async function pull(k) {
  const F = FILES[k], f = await G.child(rt.citrusFolder, F.name); if (!f || rt.files[f.id] === f.modifiedTime) return f;
  const r = await G.readJson(f.id);
  if (r) {
    const mine = F.fresh(F.get()), both = F.merge(mine, r);
    if (canon(both) !== canon(F.norm(F.get()))) { F.set(both); notify(); }
    if (canon(F.prune(both)) !== canon(F.prune(r))) mark(k, true);   // Drive lacks something this device has
  } else mark(k, true);                                               // unreadable: this device's copy takes its place
  rt.files[f.id] = f.modifiedTime; return f;
}
async function push(k) {
  const file = await pull(k), F = FILES[k]; rt[k] = false;            // an edit made while the file is on its way sets it again
  try { const f = await G.putJson(rt.citrusFolder, F.name, F.prune(F.get()), { file }); rt.files[f.id] = f.modifiedTime; } catch (e) { rt[k] = true; throw e; }
  if (!rt[k]) mark(k, false); else soon(1500);
}
/** Change Citrus's own data: saved on this device now, on Drive a few seconds later. */
export function update(fn, { quiet = false } = {}) {
  rt.s = ST.fresh(rt.s); const next = fn(rt.s); if (!next || next === rt.s) return;
  rt.s = next; ST.save(rt.s); mark('dirty', true); soon(3000);
  if (!quiet) notify();
}
/** The same for the second file. */
export function updateMore(fn, { quiet = false } = {}) {
  rt.more = MO.fresh(rt.more); const next = fn(rt.more); if (!next || next === rt.more) return;
  rt.more = next; MO.save(next); mark('moreDirty', true); soon(1500);
  if (!quiet) notify();
}
try { if (localStorage.getItem('citrus.dirty')) rt.dirty = true; if (localStorage.getItem('citrus.more.dirty')) rt.moreDirty = true; } catch {}
export function setCache(k, v) { rt[k] = v; ST.cacheSet(k, v); }
/** One day's frame: shift, way, food, rest and sleep, with what you chose for that day and how the last one felt. */
export function dayFrame(k) {
  const set = { wake: ST.setting(rt.s, 'wake'), sleep: ST.setting(rt.s, 'sleep'), postNightWake: ST.setting(rt.s, 'postNightWake'), buffer: ST.setting(rt.s, 'buffer') ?? 45 }, z = rt.statuses.zest, on = z?.updatedAt ? keyOf(new Date(z.updatedAt)) : '';
  const m = z?.extra?.meals || {}, meals = on === k ? m.today : on && keyOf(addDays(fromKey(on), 1)) === k ? m.tomorrow : [], prev = keyOf(addDays(fromKey(k), -1));
  return frame(model(), k, set, { meals: Array.isArray(meals) ? meals : [], mode: MO.get(rt.more, 'days', k)?.m || '', feel: { [prev]: MS.get()?.dayLog?.[prev]?.score } });
}
/** The plan suggestions for the visible days, from the current state. */
export function suggestions(days, from = new Date()) {
  const asks = Object.values(rt.statuses).flatMap((st) => (SS.isStale(st) ? [] : st.asks || []).map((a) => ({ ...a, app: st.app })));
  try { asks.push(...M.asks(MS.get(), from, days).map((a) => ({ ...a, app: 'mind' }))); } catch (e) { console.warn('mind asks', e); }   // tasks with an estimate, habits with minutes
  return plan({ s: rt.s, model: model(), events: rt.events, asks, from, days, now: new Date(), frame: dayFrame, skip: (k, what) => !!MO.get(rt.more, 'days', k)?.skip?.[what] });
}

async function readStatus(app) {
  const folder = await G.tagged(app); if (!folder) return null;
  const f = await G.child(folder, 'status.json'); if (!f) return null;
  if (rt.statuses[app] && rt.files[f.id] === f.modifiedTime) return rt.statuses[app];
  const raw = await G.readJson(f.id); rt.files[f.id] = f.modifiedTime;
  return SS.clean(raw ? { ...raw, _modified: f.modifiedTime } : null, app);
}
async function pool(items, n, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]).catch((e) => ({ error: e })); } })); return out; }

export async function syncAll({ manual = false, light = false } = {}) {
  if (!G.isSignedIn()) return { skipped: true };
  if (rt.syncing) { if (rt.dirty || rt.moreDirty || MSY.isDirty()) soon(1500); return { skipped: true }; }
  const run = async () => {
    rt.syncing = true; rt.problems = []; notify();
    const step = async (label, fn) => { try { return await fn(); } catch (e) { if (e.auth) throw e; rt.problems.push(`${label}: ${e.message}`); return null; } };
    try {
      // 1. Citrus's own folder and state
      rt.citrusFolder = await G.tagged('citrus');
      if (!rt.citrusFolder) { await organise(G, rt.statuses); G.forgetTags(); rt.citrusFolder = await G.tagged('citrus'); }
      if (!rt.citrusFolder) {   // a brand-new Drive: make it in 00 Hub
        const hub = await G.tagged('hub', 'citrusArea'); rt.citrusFolder = (await G.mkdir('Citrus', hub || undefined, { citrusApp: 'citrus' })).id; G.forgetTags();
      }
      const read = await step('state', async () => { await pull('dirty'); return true; });
      await step('second file', () => pull('moreDirty'));
      if (read && !rt.s.imported) await step('import', importOld);
      // Mind (journal, notes, tasks, habits): its own file next to the state; the old Citrus's Mind comes over once
      await step('mind', () => MSY.syncMind(G, rt.citrusFolder, rt.files));
      if (!MS.get().migrated) await step('mind import', async () => { const r = await MSY.importOld(G, rt.citrusFolder, { getS: () => rt.s, update }); if (r) { rt.mindImport = r; notify(); } if (MSY.isDirty()) await MSY.syncMind(G, rt.citrusFolder, rt.files); });
      if (!light || manual) {
        // 2. every app's status, your shifts, the calendar, reviews
        const apps = [...familyApps().map((a) => a.id), 'claude'];
        const got = await pool(apps, 6, (id) => readStatus(id));
        const next = {}; apps.forEach((id, i) => { const v = got[i]; if (v && !v.error) next[id] = v; else if (v?.error) { if (v.error.auth) throw v.error; rt.problems.push(`${id}: ${v.error.message}`); if (rt.statuses[id]) next[id] = rt.statuses[id]; } });
        setCache('statuses', next);
        { const was = MS.get(), kept = M.keepLinked(was, next); if (kept !== was) MS.update((s) => M.keepLinked(s, next), { silent: true }); }
        await step('shifts', async () => {
          const opus = await G.tagged('mandarin'); if (!opus) return;
          const f = await G.child(opus, 'shifts.json'); if (!f) return;
          if (rt.shiftsRaw && rt.files[f.id] === f.modifiedTime) return;
          const raw = await G.readJson(f.id); if (raw?.days) { setCache('shiftsRaw', raw); ST.cacheSet('shifts', raw); } rt.files[f.id] = f.modifiedTime;
        });
        // notes your other apps share with the journal (journal.json in their own folder): read only when the file changed
        await pool(FEED.FEED_APPS.map((a) => a[0]), 5, async (app) => {
          const dir = await G.tagged(app); if (!dir) return; const f = await G.child(dir, FEED.FEED_FILE), cur = rt.feeds[app];
          if (!f) { if (cur) { const { [app]: _, ...rest } = rt.feeds; setCache('feeds', rest); } return; }
          if (cur?.file === `${f.id}@${f.modifiedTime}`) return;
          const entries = FEED.clean(await G.readJson(f.id), app); if (entries) setCache('feeds', { ...rt.feeds, [app]: { file: `${f.id}@${f.modifiedTime}`, entries } });
        });
        if (manual || Date.now() - rt.eventsAt > 15 * 60000) await step('calendar', async () => {
          const from = startOfDay(new Date()), days = 14, evs = [];
          for (const c of ST.setting(rt.s, 'calendars') || ['primary']) evs.push(...await G.events(c, from, addDays(from, days)).catch((e) => { if (e.auth) throw e; return []; }));
          setCache('events', CAL.busyByDay(evs, from, days)); rt.eventsAt = Date.now();
        });
        if (manual || Date.now() - rt.reviewsAt > 3 * 3600000) await step('reviews', async () => { setCache('reviews', await RV.refresh(G, rt.reviews)); rt.reviewsAt = Date.now(); });
        await step('search', readIndex);
        const rec = IN.record(rt.s, rt.statuses); if (rec !== rt.s) { rt.s = rec; ST.save(rt.s); mark('dirty', true); }
      }
      // 3. write back: state, plan.json, the Citrus calendar
      if (rt.dirty) await step('save', () => push('dirty'));
      // the one box: what the apps have answered, then what still has to reach them
      { const m = remember(OUT.confirm(rt.more, rt.statuses), rt.statuses); if (m !== rt.more) { rt.more = m; MO.save(m); mark('moreDirty', true); } }
      if (rt.moreDirty) await step('second file', () => push('moreDirty'));
      { const o = OUT.file(rt.more, rt.statuses), sig = JSON.stringify(o.items); if (sig !== ST.cacheGet('outboxSig', '[]')) await step('hand-over', async () => { await G.putJson(rt.citrusFolder, OUT.FILE, o); ST.cacheSet('outboxSig', sig); }); }
      { const m = MS.get(); if (factsList(m).length || Object.keys(m.deleted || {}).some((k) => k.startsWith('fact:'))) await step('people', () => G.putJson(rt.citrusFolder, FACTS_FILE, factsFile(m))); }
      if (rt.s.imported) await step('plan.json', () => G.putJson(rt.citrusFolder, 'plan.json', PJ.build({ s: rt.s, model: model(), suggestions: suggestions(10).list })));
      if (ST.setting(rt.s, 'pushCalendar')) await step('calendar', () => CAL.sync(G, rt.s, { from: addDays(startOfDay(new Date()), -1) }));
      if (!light && ST.setting(rt.s, 'pushDates') !== null) { const st = DT.stamp(rt.statuses, rt.s); if (manual || st !== ST.cacheGet('dates', '')) await step('dates', async () => { await DT.sync(G, rt.s, rt.statuses); ST.cacheSet('dates', st); }); }
      await step('alarms', () => MSY.syncReminders(G));
      if (MSY.isDirty()) await step('mind', () => MSY.syncMind(G, rt.citrusFolder, rt.files));
      if (ST.setting(rt.s, 'organise') && Date.now() - rt.organisedAt > 20 * 3600000 && !light) await step('organise', async () => { const r = await organise(G, rt.statuses); setCache('organiseReport', { ...r, map: undefined, at: Date.now() }); setCache('organisedAt', Date.now()); });
      // once a week, by itself: one dated file with every app in it. Looked at once a day; any device's backup counts
      if (!light && ST.setting(rt.s, 'weeklyBackup') !== false && Date.now() - ST.cacheGet('backupLook', 0) > 20 * 3600000) await step('weekly backup', async () => { ST.cacheSet('backupLook', Date.now()); const [last] = await backupList(); if (!last || Date.now() - +new Date(`${last.date}T${last.time}`) > 7 * 864e5) await backupNow(); });
      ST.cacheSet('files', rt.files); setCache('lastSync', Date.now());
      return { ok: true, problems: rt.problems };
    } finally { rt.syncing = false; notify(); }
  };
  return navigator.locks ? navigator.locks.request('citrus-drive', { ifAvailable: true }, (lock) => { if (lock) return run(); if (rt.dirty || rt.moreDirty || MSY.isDirty()) soon(4000); return { skipped: true }; }) : run();
}
/** Names for the one search: an app's data is read again only when its status says it changed, and at most every ten minutes. */
async function readIndex() {
  if (Date.now() - rt.indexAt < 10 * 60000) return; rt.indexAt = Date.now();
  await pool(FI.INDEXED, 2, async (id) => {
    const stamp = rt.statuses[id]?._modified || ''; if (!stamp || rt.index[id]?.file === stamp) return;
    const r = await BK.readApp(G, { id, how: 'state' }).catch((e) => { if (e.auth) throw e; return null; }); if (!r?.data) return;
    const next = { ...rt.index, [id]: { file: stamp, rows: FI.rows(id, r.data) } }; rt.index = next; ST.cacheSet('index', next); globalThis.document?.dispatchEvent(new Event('citrus:index'));
  });
}
/** Bring in the old Citrus's goals and accepted blocks once (its plan.json in the same folder), or start from the defaults. */
async function importOld() {
  const f = await G.child(rt.citrusFolder, 'plan.json');
  const old = f ? await G.readJson(f.id).catch(() => null) : null;
  const got = ST.importOldPlan(old);
  let s = rt.s;
  for (const m of ['goals', 'aims', 'resolutions', 'blocks']) for (const r of got[m]) if (!s[m][r.id] && !s.tomb[r.id]) s = ST.put(s, m, r);
  if (!ST.live(s, 'goals').length) for (const g of ST.DEFAULT_GOALS) s = ST.put(s, 'goals', g);
  rt.s = { ...s, imported: Date.now() }; ST.save(rt.s); mark('dirty', true); notify();
}
export const backupList = () => (rt.citrusFolder ? BK.listBackups(G, rt.citrusFolder) : Promise.resolve([]));
/** One dated file of every app on Drive (backup.js). say(name): what is being read. → { file, name, backup } */
export async function backupNow(say) {
  if (!G.isSignedIn()) throw new Error(G.wasSignedIn() ? 'Signed out of Google. Tap Sign in.' : 'Sign in with Google first.');
  if (!rt.citrusFolder) rt.citrusFolder = await G.tagged('citrus'); if (!rt.citrusFolder) throw new Error('Sync once first.');
  const backup = await BK.collect(G, { citrus: { ...ST.normalize(rt.s), more: MO.normalize(rt.more) }, mind: MSY.strip(MS.get()) }, { version: VERSION, say });
  return { ...(await BK.store(G, rt.citrusFolder, backup)), backup };
}
export async function organiseNow() { const r = await organise(G, rt.statuses); G.forgetTags(); setCache('organiseReport', { ...r, map: undefined, at: Date.now() }); setCache('organisedAt', Date.now()); notify(); return r; }
export { notify };
