// One backup of every app, and the year page. A pretend Drive in memory, made-up data only. Run: TZ=Asia/Riyadh node test/backup.mjs
import assert from 'node:assert/strict';
globalThis.localStorage = { _m: {}, getItem(k) { return this._m[k] ?? null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } };
const J = (p) => import(new URL(`../docs/js/${p}.js`, import.meta.url)), B = await J('backup'), ST = await J('store'), Y = await J('year');
let n = 0; const t = async (name, fn) => { try { await fn(); n++; } catch (e) { console.error('FAIL', name, '\n', e); process.exitCode = 1; } };
/** The few calls backup.js makes, over a plain object. */
export function drive() {
  const files = {}; let id = 0;
  const add = (name, parent, content = null, props = {}) => { const f = { id: `file${++id}`, name, parents: [parent], content: content == null ? null : typeof content === 'string' ? content : JSON.stringify(content), appProperties: props, modifiedTime: new Date(Date.UTC(2026, 11, 20, 0, id)).toISOString(), size: '10' }; files[f.id] = f; return f.id; };
  const kids = (p) => Object.values(files).filter((f) => f.parents.includes(p) && !f.trashed).sort((a, b) => a.modifiedTime.localeCompare(b.modifiedTime)), writes = [];
  return { files, add, writes, tagged: async (a) => Object.values(files).find((f) => f.appProperties.citrusApp === a)?.id || '', children: async (p) => kids(p), child: async (p, name) => kids(p).find((f) => f.name === name) || null,
    readJson: async (i) => { try { return JSON.parse(files[i].content); } catch { return null; } }, mkdir: async (name, p) => files[add(name, p)], putJson: async (p, name, obj, { props } = {}) => { writes.push(name); const old = kids(p).find((f) => f.name === name); if (old) { old.content = JSON.stringify(obj); return old; } return files[add(name, p, obj, props)]; },
    patchMeta: async (i, b) => { Object.assign(files[i], b); return files[i]; } };
}
const g = drive(), dir = (app) => g.add(app, 'root', null, { citrusApp: app }), cit = dir('citrus'), now = new Date('2026-12-23T14:30:00+03:00');
const zest = dir('zest'); g.add('state.json', zest, { app: 'zest', layout: 2, parts: 2, updatedAt: 5, settings: { a: 1 }, deleted: { 'meal:m9': 4 } }); g.add('part-00.json', zest, { part: 0, layout: 2, meals: { m1: { id: 'm1', date: '2026-12-01', at: 3 } }, recipes: {} }); g.add('part-01.json', zest, { part: 1, layout: 2, meals: { m2: { id: 'm2', at: 3 } }, recipes: { r1: { title: 'Soup', at: 1 } } });
const broom = dir('calamansi'); g.add('state.json', broom, { app: 'calamansi', chores: { c1: { title: 'Sweep' } }, supplies: { s1: { name: 'Soap' } } });
const car = dir('autolime'); g.add('state.json', car, { app: 'autolime', layout: 2, parts: 8 }); g.add('records-0.json', car, { part: 0, cars: { x: { name: 'Test car' } } });   // seven files are missing
const sin = dir('orange'), sb = g.add('backups', sin); g.add('orange-2026-12-01.json', sb, { app: 'orange-tracker', sessions: [1] }); g.add('orange-2026-12-20.json', sb, { app: 'orange-tracker', sessions: [1, 2] });
const lime = dir('lime'); g.add('state.json', lime, { app: 'lime', state: { done: { a: 1 }, days: {} } });
const df = dir('dragonfruit'); g.add('state.json', df, { app: 'dragonfruit', cases: { p1: { note: 'a made-up patient' } } }); const yz = dir('yuzu'); g.add('state.json', yz, { app: 'yuzu', cards: 1 });
const own = { citrus: ST.put(ST.blank(), 'goals', { id: 'g1', name: 'German' }, 10), mind: { journal: { j1: { id: 'j1', date: '2026-12-02', answers: { text: 'A made-up page' }, at: 1 } } } };
const b = await B.collect(g, own, { now, version: 'test' });
await t('every app that is there is in it, put together from its parts', () => {
  assert.deepEqual(Object.keys(b.apps).sort(), ['calamansi', 'citrus', 'lime', 'mind', 'orange', 'zest']);
  assert.deepEqual(Object.keys(b.apps.zest.data.meals).sort(), ['m1', 'm2']); assert.equal(b.apps.zest.data.recipes.r1.title, 'Soup'); assert.equal(b.apps.zest.data.deleted['meal:m9'], 4); assert.ok(!('parts' in b.apps.zest.data) && !('layout' in b.apps.zest.data));
  assert.equal(b.apps.zest.entries, 3); assert.equal(b.apps.calamansi.data.supplies.s1.name, 'Soap'); assert.equal(b.apps.orange.data.sessions.length, 2);
});
await t('an app with a missing file is left out and named, never saved half', () => { const m = b.missing.find((x) => x.id === 'autolime'); assert.match(m.why, /only 1 of its 8/); assert.ok(!b.apps.autolime); assert.ok(b.missing.some((x) => x.id === 'mandarin')); });
await t('patients and Yuzu never get in', () => { assert.ok(!/patient|dragonfruit/i.test(JSON.stringify(b))); assert.ok(!b.apps.yuzu); });
await t('nothing is written while reading', () => assert.equal(g.writes.length, 0));
await t('it is stored with its date, read back and listed', async () => { const r = await B.store(g, cit, b); assert.equal(r.name, 'all-my-apps-2026-12-23-1430.json'); const l = await B.listBackups(g, cit); assert.equal(l.length, 1); assert.equal(l[0].time, '14:30'); assert.equal(l[0].apps, 6); assert.ok(B.check(await g.readJson(l[0].id)).ok); });
await t('old ones make room: eight newest and one a month stay', () => {
  const l = []; for (let i = 0; i < 60; i++) { const d = new Date(Date.UTC(2027, 11, 28) - i * 7 * 864e5).toISOString().slice(0, 10); l.push({ id: `b${i}`, date: d }); }
  const k = B.keep(l); for (let i = 0; i < 8; i++) assert.ok(k.has(`b${i}`)); assert.ok(k.size >= 17 && k.size <= 20, String(k.size)); assert.ok(!k.has('b59'));
});
await t('a file that is something else is refused', () => { assert.match(B.check({ app: 'zest' }).error, /not a backup of all/); assert.match(B.check({ kind: 'family-backup', contract: 9, apps: {} }).error, /newer Citrus/); assert.match(B.check({ kind: 'family-backup', apps: {} }).error, /nothing readable/); });
await t('the second file (box, money, dates) is inside the Citrus part, and comes back', async () => {
  const MO = await import('../docs/js/more.js'), was = MO.put(MO.blank(), 'money', { id: 'm1', kind: 'date', title: 'Made up', date: '2027-01-01' }, 10); const whole = { ...ST.normalize(ST.blank()), more: was }, { more, ...own } = JSON.parse(JSON.stringify(whole));
  assert.ok(!('more' in own)); const now = MO.remove(was, 'money', 'm1', 20); assert.equal(MO.get(MO.putBack(now, more, 30), 'money', 'm1').title, 'Made up'); assert.equal(MO.get(MO.merge(now, more), 'money', 'm1'), null, 'merge keeps a later deletion');
});
await t('Replace puts Citrus back exactly and wins on the other devices; Undo is the same step backwards', () => {
  let then = ST.put(ST.put(ST.blank(), 'goals', { id: 'g1', name: 'German' }, 10), 'aims', { id: 'a1', title: 'Old aim' }, 10); then = ST.withSetting(then, 'wake', 400, 10);
  let cur = ST.remove(ST.put(ST.put(then, 'goals', { id: 'g1', name: 'Changed' }, 50), 'goals', { id: 'g2', name: 'New' }, 50), 'aims', 'a1', 50); cur = ST.withSetting(cur, 'wake', 500, 50);
  const r = B.putBack(cur, then, 100); assert.equal(r.goals.g1.name, 'German'); assert.ok(!ST.live(r, 'goals').some((x) => x.id === 'g2')); assert.equal(ST.live(r, 'aims').length, 1); assert.equal(ST.setting(r, 'wake'), 400);
  const other = ST.merge(cur, r); assert.equal(other.goals.g1.name, 'German'); assert.equal(ST.live(other, 'goals').length, 1); assert.equal(ST.live(other, 'aims').length, 1);
  const u = ST.merge(other, B.putBack(r, cur, 200)); assert.equal(u.goals.g1.name, 'Changed'); assert.equal(ST.live(u, 'goals').length, 2); assert.equal(ST.live(u, 'aims').length, 0); assert.equal(ST.setting(u, 'wake'), 500);
});
await t('Sinus gets its bare progress', () => assert.deepEqual(B.partOf('sinus', { app: 'sinus', kind: 'daily', s: { stats: {} } }), { stats: {} }));
// ── the year
await t('the year adds up what the apps share, month by month', () => {
  const statuses = { mandarin: { extra: { months: { '2027-01': { shifts: 15, hours: 180, nights: 4, overtime: 2 } } }, dates: [{ date: '2027-06-10', title: 'Licence ends' }] }, orange: { extra: { months: { '2027-01': { workouts: 6, minutes: 300 } } } }, zest: { extra: { months: { '2027-01': { meals: 30, out: 5 }, '2026-12': { meals: 9 } } } }, clementine: { extra: { months: { '2027-01': { outings: 2, calls: 3, people: 4 } } } }, sudachi: { extra: { months: { '2027-01': { finished: 1, german: 90 } } } } };
  const y = Y.build({ year: 2027, statuses, metricLog: { 'yuzu:minutes': { '2027-01-03': { v: 40 }, '2027-01-04': { v: 20 }, '2026-12-30': { v: 99 } } }, journal: [{ date: '2027-01-05', mood: 4 }, { date: '2027-01-05', mood: 2 }, { date: '2027-01-06' }], aims: [{ id: 'a', title: 'Germany', status: 'active', deadline: '2028-12-31', milestones: [{ title: 'German B1 · June 2027' }, { title: 'Papers started' }] }], now: new Date('2027-02-10T10:00:00+03:00') });
  assert.deepEqual(y.rows[0].v, { shifts: 15, german: 150, workouts: 6, meals: 30, people: 4, pages: 2 }); assert.equal(y.rows[0].more.mood, 3); assert.equal(y.totals.meals, 30); assert.deepEqual(y.rows.slice(0, 3).map((r) => r.state), ['past', 'now', 'ahead']);
  assert.equal(y.rows[5].marks[0].title, 'German B1'); assert.equal(y.rows[5].dates[0].title, 'Licence ends'); assert.equal(Y.short(Y.COLS[1], 150), '3h'); assert.equal(Y.short(Y.COLS[1], 25), '25m'); assert.equal(Y.short(Y.COLS[0], 0), '');
  const l = Y.lines(y.rows[0]).map((x) => x.text); assert.ok(l.includes('15 shifts, 180 hours, 4 nights, 2 overtime days')); assert.ok(l.includes('2 h 30 min of German: 1 h of cards, 1 h 30 min of films, shows or books')); assert.ok(l.includes('2 outings, 3 calls or messages, with 4 people')); assert.deepEqual(Y.lines(y.rows[7]), []);
});
await t('odd numbers from an app never break it', () => { const y = Y.build({ year: 2027, statuses: { zest: { extra: { months: { '2027-01': { meals: 'x' }, '2027-02': null } } }, orange: { extra: { months: [] } } }, now: new Date('2027-02-10') }); assert.equal(y.any, false); });
await t('two years of German minutes are kept', () => { const s = ST.prune({ ...ST.blank(), metricLog: { 'yuzu:minutes': { '2026-03-01': { v: 5 } }, 'zest:protein-today': { '2026-03-01': { v: 5 } } } }, Date.parse('2027-02-01')); assert.ok(s.metricLog['yuzu:minutes']['2026-03-01']); assert.ok(!s.metricLog['zest:protein-today']['2026-03-01']); });
if (!process.exitCode) console.log(`${n} passed`);
