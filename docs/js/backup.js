// One backup of every app (3.4). Citrus reads each app's own data from its Drive folder (it never writes there) and keeps it together in
// one dated file, Citrus › Backups › all-my-apps-<date>-<time>.json: { app: 'citrus', kind: 'family-backup', contract: 1, at, apps: { <id>:
// { name, savedAt, entries, from, data } }, missing: [{ id, name, why }] }. `data` is exactly what that app's own Restore reads, so a part
// can be opened by the app with this file or on its own. Restoring is always done by the app itself, after its own preview; Citrus restores
// only Citrus and Mind. Left out on purpose: Dragonfruit (patients), Yuzu (cards, pictures and books are too big: it keeps its own backup),
// photos and PDFs (they stay as files in each app's folder). No DOM; `G` is google.js.
import * as ST from './store.js';
import { byId } from './registry.js';
import { keyOf, pad2 } from './util.js';

export const KIND = 'family-backup', FOLDER = 'Backups';
const NAME = /^all-my-apps-(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2})\.json$/, PART = /^(?:part|records|media)-\d+\.json$/;
/** how: 'state' = state.json and its parts put together · 'latest' = the app's own newest daily backup · 'file' = one file as it is.
 *  link: the app opens its part by itself (?do=restore&file=…); the others open the saved part from the place named in `where`. */
export const SOURCES = [
  { id: 'mandarin', how: 'state', link: true }, { id: 'clementine', how: 'state', link: true }, { id: 'zest', how: 'state', link: true },
  { id: 'sudachi', how: 'state', link: true }, { id: 'autolime', how: 'state', link: true }, { id: 'calamansi', how: 'state', link: true },
  { id: 'orange', how: 'latest', where: 'Settings › Sync, backup & data › Import .JSON', adds: true },
  { id: 'lime', how: 'file', where: 'Me › Backup file › Open a file', adds: true }, { id: 'sinus', how: 'latest', where: 'Settings › Restore from backup', paste: true },
];
const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const newest = (a, b) => (b.modifiedTime || '').localeCompare(a.modifiedTime || '');
/** state.json (its core) + the part files → one whole state. For the same record the newer edit wins. */
export function joinParts(core, parts) {
  const { layout, parts: n, ...out } = core || {};
  for (const p of parts) for (const [k, recs] of Object.entries((obj(p?.data) ? p.data : p) || {})) {   // Opus keeps the records of a part under `data`
    if (!obj(recs)) continue;
    const m = { ...(obj(out[k]) ? out[k] : {}) };
    for (const [id, r] of Object.entries(recs)) if (!m[id] || (+r?.at || 0) >= (+m[id]?.at || 0)) m[id] = r;
    out[k] = m;
  }
  return out;
}
/** How many things are in there (for "312 entries"): records in the app's own lists, not its settings or bookkeeping. */
export function countEntries(data) {
  if (!obj(data)) return 0;
  const skip = new Set(['settings', 'deleted', 'stamps', 'google', 'migrated', 'tomb', 'seen', 'metricLog', 'meta', 'rules', 'outbox', 'set']);
  const src = obj(data.state) ? data.state : obj(data.s) ? data.s : data; let n = 0;
  for (const [k, v] of Object.entries(src)) if (!skip.has(k)) n += Array.isArray(v) ? v.length : obj(v) ? Object.keys(v).length : 0;
  return n;
}
export async function readApp(G, src) {
  const dir = await G.tagged(src.id); if (!dir) return { why: 'not on your Drive yet' };
  const files = (await G.children(dir)).sort(newest), first = (test) => files.find((f) => test(f.name));
  if (src.how === 'latest') {
    const b = first((n) => n === 'backups'); if (!b) return { why: 'it has made no backup of its own yet' };
    const f = (await G.children(b.id)).filter((x) => /\.json$/.test(x.name) && !/before/.test(x.name)).sort(newest)[0]; if (!f) return { why: 'it has made no backup of its own yet' };
    const data = await G.readJson(f.id); if (!obj(data)) throw new Error('its newest backup cannot be read');
    return { data, savedAt: f.modifiedTime, from: f.name };
  }
  const f = first((n) => n === 'state.json'); if (!f) return { why: 'nothing saved on Drive yet' };
  const core = await G.readJson(f.id); if (!obj(core)) throw new Error('state.json cannot be read');
  if (src.how === 'file') return { data: core, savedAt: f.modifiedTime, from: f.name };
  const names = [...new Set(files.filter((x) => PART.test(x.name)).map((x) => x.name))], use = names.map((n) => files.find((x) => x.name === n));
  if (+core.parts > use.length) throw new Error(`only ${use.length} of its ${core.parts} files are on Drive`);
  const parts = []; for (const p of use) { const j = await G.readJson(p.id); if (!obj(j)) throw new Error(`${p.name} cannot be read`); parts.push(j); }
  return { data: joinParts(core, parts), savedAt: [f, ...use].sort(newest)[0].modifiedTime, from: 'state.json' };
}
/** Everything, now. own: { citrus: state, mind: state }. say(name): what it is reading. Never throws for one app: it lands in `missing`. */
export async function collect(G, own, { now = new Date(), version = '', say = () => {} } = {}) {
  const out = { app: 'citrus', kind: KIND, contract: 1, appVersion: version, at: now.toISOString(), apps: {}, missing: [] };
  for (const [id, data] of Object.entries(own)) out.apps[id] = { name: byId(id)?.name || id, savedAt: out.at, entries: countEntries(data), from: 'this device', data };
  let i = 0; await Promise.all(Array.from({ length: 3 }, async () => {
    while (i < SOURCES.length) {
      const src = SOURCES[i++], name = byId(src.id).name; say(name);
      try { const r = await readApp(G, src); if (r.data) out.apps[src.id] = { name, savedAt: r.savedAt, entries: countEntries(r.data), from: r.from, data: r.data }; else out.missing.push({ id: src.id, name, why: r.why }); }
      catch (e) { if (e.auth) throw e; out.missing.push({ id: src.id, name, why: e.message || 'could not be read' }); }
    }
  }));
  const order = SOURCES.map((s) => s.id); out.apps = Object.fromEntries(Object.entries(out.apps).sort(([a], [b]) => order.indexOf(a) - order.indexOf(b)));
  return out;
}
export const fileName = (d) => `all-my-apps-${keyOf(d)}-${pad2(d.getHours())}${pad2(d.getMinutes())}.json`;
async function folder(G, citrus, make = false) { const f = await G.child(citrus, FOLDER, { folder: true }); return f?.id || (make ? (await G.mkdir(FOLDER, citrus)).id : ''); }
/** The backups on Drive, newest first: [{ id, name, date, time, apps, missing, size }]. */
export async function listBackups(G, citrus) {
  const dir = await folder(G, citrus); if (!dir) return [];
  return (await G.children(dir)).map((f) => { const m = NAME.exec(f.name); return m ? { id: f.id, name: f.name, date: m[1], time: `${m[2]}:${m[3]}`, apps: +f.appProperties?.apps || 0, missing: f.appProperties?.missing || '', size: +f.size || 0 } : null; }).filter(Boolean).sort((a, b) => b.name.localeCompare(a.name));
}
/** Which ones stay: the newest 8, and the newest of each of the last 12 months. Pure. */
export function keep(list) {
  const out = new Set(list.slice(0, 8).map((x) => x.id)), months = [];
  for (const x of list) { const m = x.date.slice(0, 7); if (!months.includes(m)) { months.push(m); if (months.length <= 12) out.add(x.id); } }
  return out;
}
/** Write it to Drive and move the ones nobody needs any more to the Drive bin (30 days). → { file, name } */
export async function store(G, citrus, b) {
  const dir = await folder(G, citrus, true), name = fileName(new Date(b.at));
  const file = await G.putJson(dir, name, b, { props: { kind: KIND, apps: String(Object.keys(b.apps).length), missing: b.missing.map((x) => x.name).join(', ').slice(0, 100) } });
  const back = await G.readJson(file.id); if (back?.kind !== KIND || Object.keys(back.apps || {}).length !== Object.keys(b.apps).length) throw new Error('Drive did not keep the whole file. Try again.');
  const all = await listBackups(G, citrus), stay = keep(all); for (const x of all) if (!stay.has(x.id) && x.id !== file.id) await G.patchMeta(x.id, { trashed: true }).catch(() => {});
  return { file, name };
}
/** One app's part in the shape its own Restore reads. Sinus wants the bare progress, its daily file wraps it. */
export const partOf = (id, data) => (id === 'sinus' ? [data, data?.s, data?.state, data?.S].find((x) => obj(x) && 'stats' in x) || data : data);
/** A file from anywhere → { ok, error, backup }. */
export function check(j) {
  if (!obj(j) || j.kind !== KIND) return { ok: false, error: 'This is not a backup of all your apps.' };
  if (+j.contract > 1) return { ok: false, error: 'This backup was made by a newer Citrus. Update Citrus first.' };
  const apps = Object.fromEntries(Object.entries(obj(j.apps) ? j.apps : {}).filter(([, a]) => obj(a) && obj(a.data)));
  return Object.keys(apps).length ? { ok: true, backup: { ...j, apps, missing: Array.isArray(j.missing) ? j.missing : [] } } : { ok: false, error: 'There is nothing readable in this backup.' };
}
/** Citrus's own state put back exactly as it was in the backup, stamped now so that it also wins on your other devices. Pure. */
export function putBack(cur, back, now = Date.now()) {
  cur = ST.normalize(cur); back = ST.normalize(back); const out = { ...back, tomb: { ...cur.tomb, ...back.tomb }, settings: {}, seen: { ...cur.seen, ...back.seen }, metricLog: { ...back.metricLog, ...cur.metricLog }, imported: cur.imported || back.imported };
  for (const m of ST.MAPS) { out[m] = {}; for (const [id, r] of Object.entries(back[m])) { if ((back.tomb[id] || 0) >= (r.u || 0)) continue; out[m][id] = { ...r, u: now }; delete out.tomb[id]; } for (const id of Object.keys(cur[m])) if (!out[m][id]) out.tomb[id] = now; }
  for (const k of new Set([...Object.keys(cur.settings), ...Object.keys(back.settings)])) out.settings[k] = back.settings[k] ? { ...back.settings[k], u: now } : { v: ST.DEFAULT_SETTINGS[k], u: now };
  return out;
}
/** When Citrus last changed (the newest stamp in its state). */
export const lastChange = (s) => Math.max(0, ...ST.MAPS.flatMap((m) => Object.values(s?.[m] || {}).map((r) => +r?.u || 0)), ...Object.values(s?.tomb || {}).map(Number));
