// Unit tests for the pure parts of Citrus 3. Run: node test/unit.mjs
import assert from 'node:assert/strict';
globalThis.localStorage = { _m: {}, getItem(k) { return this._m[k] ?? null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } };
const J = (p) => import(new URL(`../docs/js/${p}.js`, import.meta.url));
const ST = await J('store'), PL = await J('planner'), SH = await J('shifts'), SS = await J('status'), IB = await J('inbox'), CAL = await J('calendar'), PJ = await J('planjson'), RG = await J('registry'), OR = await J('organise'), U = await J('util'), IN = await J('insights');
let n = 0; const t = async (name, fn) => { try { await fn(); n++; } catch (e) { console.error('FAIL', name, '\n', e); process.exitCode = 1; } };

// ---- store merge
await t('merge newest wins and is order independent', () => {
  let a = ST.blank(), b = ST.blank();
  a = ST.put(a, 'goals', { id: 'g1', name: 'A' }, 100); b = ST.put(b, 'goals', { id: 'g1', name: 'B' }, 200);
  b = ST.put(b, 'goals', { id: 'g2', name: 'C' }, 50); a = ST.remove(a, 'goals', 'g2', 60);
  a = ST.withSetting(a, 'wake', 400, 10); b = ST.withSetting(b, 'wake', 480, 20);
  const m1 = ST.merge(a, b), m2 = ST.merge(b, a);
  assert.deepEqual(m1, m2);
  assert.equal(m1.goals.g1.name, 'B'); assert.ok(!m1.goals.g2); assert.equal(ST.setting(m1, 'wake'), 480);
  assert.equal(ST.live(m1, 'goals').length, 1);
});
await t('re-adding after delete beats the tombstone', () => {
  let a = ST.remove(ST.put(ST.blank(), 'aims', { id: 'x', title: 't' }, 1), 'aims', 'x', 5); a = ST.put(a, 'aims', { id: 'x', title: 't2' }, 9);
  assert.equal(ST.live(ST.merge(a, ST.blank()), 'aims')[0].title, 't2');
});
await t('prune drops old tombs and blocks', () => {
  const now = Date.parse('2026-12-15T12:00:00Z'); let s = ST.put(ST.blank(), 'blocks', { id: 'old', date: '2026-01-01', start: 0, end: 30 }, now);
  s = ST.remove(s, 'goals', 'z', now - 90 * 864e5); s = ST.prune(s, now); assert.ok(!s.blocks.old); assert.ok(!s.tomb.z);
});
await t('import old plan', () => {
  const plan = { goals: { time: [{ id: 'g-usmle', name: 'USMLE Step 1', hoursPerWeek: 8, kind: 'study' }, { id: 'g-german', name: 'German (Mephisto)', hoursPerWeek: 5, kind: 'study' }, { id: 'g-gym', name: 'Gym', hoursPerWeek: 4, kind: 'fitness' }, { id: 'g-social', name: 'Friends/family', hoursPerWeek: 4, kind: 'social' }], aims: [], resolutions: [] },
    blocks: [{ date: '2026-12-01', start: '18:00', end: '19:00', status: 'accepted', goalId: 'g-usmle', title: 'USMLE' }, { date: '2026-12-01', start: '20:00', end: '21:00', status: 'suggested' }] };
  const r = ST.importOldPlan(plan, 1);
  assert.equal(r.goals.length, 4); assert.equal(r.goals.find((g) => g.id === 'g-german').app, 'yuzu'); assert.match(r.goals[1].name, /Yuzu/);
  assert.equal(r.goals[0].app, 'yuzu'); assert.equal(r.goals[2].app, 'orange'); assert.equal(r.goals[3].app, 'clementine');
  assert.equal(r.blocks.length, 1); assert.equal(r.blocks[0].start, 1080);
});

// ---- shifts
const shiftsRaw = { app: 'mandarin', me: { name: 'X' }, days: [
  { date: '2026-12-16', kind: 'work', code: 'D1', label: 'Day', start: '09:00', end: '21:00' },
  { date: '2026-12-17', kind: 'work', code: 'N1', label: 'Night', start: '21:00', end: '09:00', overnight: true },
  { date: '2026-12-18', kind: 'off' }, { date: '2026-12-15', kind: 'leave', label: 'Annual leave' }] };
const model = SH.parse(shiftsRaw);
await t('shift parse + kinds', () => {
  assert.equal(model.days['2026-12-17'].end, 1980); assert.ok(model.days['2026-12-17'].overnight);
  assert.equal(SH.kindOf(model, '2026-12-16'), 'day'); assert.equal(SH.kindOf(model, '2026-12-17'), 'night');
  assert.equal(SH.kindOf(model, '2026-12-18'), 'postnight'); assert.equal(SH.kindOf(model, '2026-12-15'), 'leave'); assert.equal(SH.kindOf(model, '2026-12-25'), 'unknown');
});
await t('busy after a night: nothing before 15:00', () => {
  const b = SH.busy(model, '2026-12-18', { wake: 420, sleep: 1380, postNightWake: 900, buffer: 45 });
  assert.equal(b[0].kind, 'sleep'); assert.ok(b[0].end >= 900);
});
await t('focus', () => {
  assert.equal(SH.focus(model, new Date(2026, 11, 16, 12, 0)).when, 'now');
  assert.equal(SH.focus(model, new Date(2026, 11, 16, 7, 0)).when, 'later');
  assert.equal(SH.focus(model, new Date(2026, 11, 18, 6, 0)).when, 'tail');
  assert.equal(SH.focus(model, new Date(2026, 11, 15, 10, 0)).when, 'leave');
});

// ---- planner
await t('planner respects caps, shifts and does not overlap', () => {
  let s = ST.blank(); for (const g of ST.DEFAULT_GOALS) s = ST.put(s, 'goals', g, 1);
  const now = new Date(2026, 11, 15, 8, 0);
  const asks = [{ app: 'yuzu', date: '2026-12-16', title: 'Yuzu reviews', minutes: 20, slot: 'free' }];
  const p = PL.plan({ s, model, events: { '2026-12-19': [{ start: 600, end: 720, title: 'Lunch' }] }, asks, from: now, days: 7, now });
  assert.ok(p.list.length > 0);
  for (const [k, d] of Object.entries(p.days)) {
    const tot = d.blocks.reduce((x, b) => x + b.minutes, 0);
    if (d.kind === 'day' || d.kind === 'night') assert.ok(tot <= 30, `${k} ${tot}`);
    if (d.kind === 'postnight') { assert.ok(tot <= 60); for (const b of d.blocks) assert.ok(b.start >= 900, 'postnight early'); }
    const bs = [...d.blocks].sort((a, b) => a.start - b.start); for (let i = 1; i < bs.length; i++) assert.ok(bs[i].start >= bs[i - 1].end, `overlap ${k}`);
    for (const b of d.blocks) { assert.ok(b.end - b.start === b.minutes); assert.ok(b.start >= 420 && b.end <= 1380, `${k} ${b.start}-${b.end}`); }
    if (k === '2026-12-16') for (const b of d.blocks) assert.ok(b.end <= 9 * 60 - 45 || b.start >= 21 * 60 + 45, 'inside shift');
    if (k === '2026-12-19') for (const b of d.blocks) assert.ok(b.end <= 600 || b.start >= 720, 'over event');
  }
  assert.ok(p.days['2026-12-16'].blocks.some((b) => b.app === 'yuzu'));
  const ids = p.list.map((b) => b.id); assert.equal(new Set(ids).size, ids.length);
  // deterministic
  assert.deepEqual(PL.plan({ s, model, asks, from: now, days: 7, now }).list.map((b) => b.id), PL.plan({ s, model, asks, from: now, days: 7, now }).list.map((b) => b.id));
});
await t('accepted blocks reduce what is suggested', () => {
  let s = ST.put(ST.blank(), 'goals', { id: 'g', name: 'G', hoursPerWeek: 1, area: 'study' }, 1);
  const now = new Date(2026, 11, 13, 8, 0);   // Sunday
  const before = PL.plan({ s, model: SH.parse({}), from: now, days: 7, now }).list.reduce((t, b) => t + b.minutes, 0);
  assert.equal(before, 60);
  s = ST.put(s, 'blocks', { id: 'b1', date: '2026-12-14', start: 1100, end: 1160, goalId: 'g', status: 'accepted' }, 2);
  assert.equal(PL.plan({ s, model: SH.parse({}), from: now, days: 7, now }).list.length, 0);
});
await t('firstFree', () => {
  const at = PL.firstFree({ s: ST.blank(), model, date: '2026-12-18', minutes: 30, now: new Date(2026, 11, 15) });
  assert.ok(at >= 900);
  assert.equal(PL.weekStart(new Date(2026, 11, 17)).getDay(), 0);
});

// ---- status, inbox
await t('status clean rejects bad links and lines rank', () => {
  const d0 = new Date(), today = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}-${String(d0.getDate()).padStart(2, '0')}`;
  const st = SS.clean({ app: 'yuzu', updatedAt: new Date().toISOString(), due: 634, actions: [{ id: 'r', label: 'Review', url: 'javascript:alert(1)' }, { id: 'o', label: 'Open', url: 'https://yuzu.citrusgrove.dev/?do=review' }], asks: [{ date: today, title: 'x', minutes: 9999 }] });
  assert.equal(st.actions[0].url, ''); assert.equal(st.asks[0].minutes, 240);
  const l = SS.lines(st); assert.ok(l.lines.length >= 1); assert.ok(l.score > 0);
  assert.equal(SS.clean({ app: '../x' }), null);
  assert.equal(SS.meta('mandarin').name, 'Opus');
});
await t('inbox routing and seen', () => {
  const claude = SS.clean({ app: 'claude', inbox: [{ id: '1', type: 'posting', title: 'Postings' }, { id: '2', type: 'task', title: 'Do', date: '2099-01-01' }, { id: '3', type: 'note', title: 'old', expires: '2020-01-01' }] });
  let s = ST.blank(); const p = IB.pending(s, { claude });
  assert.equal(p.length, 2); assert.equal(p.find((x) => x.item.id === '1').owner, 'mandarin'); assert.ok(p.find((x) => x.item.id === '2').can.includes('plan'));
  s = IB.markSeen(s, 'claude:1'); assert.equal(IB.pending(s, { claude }).length, 1);
  assert.equal(IB.pending(ST.blank(), { mephisto: SS.clean({ app: 'mephisto', inbox: [{ id: 'a', title: 'x' }] }) }).length, 0);
});

// ---- calendar diff
await t('calendar diff', () => {
  let s = ST.put(ST.blank(), 'blocks', { id: 'b1', date: '2026-12-16', start: 600, end: 660, title: 'A', status: 'accepted' }, 1);
  s = ST.put(s, 'blocks', { id: 'b2', date: '2026-12-16', start: 700, end: 760, title: 'B', status: 'accepted' }, 1);
  s = ST.put(s, 'blocks', { id: 'b3', date: '2026-12-29', start: 700, end: 760, title: 'far', status: 'accepted' }, 1);
  const iso = (h, m) => new Date(2026, 11, 16, h, m).toISOString();
  const ex = [{ id: 'e1', summary: 'A', start: { dateTime: iso(10, 0) }, end: { dateTime: iso(11, 0) }, extendedProperties: { private: { citrusId: 'b1' } } },
    { id: 'e9', summary: 'gone', start: { dateTime: iso(13, 0) }, end: { dateTime: iso(14, 0) }, extendedProperties: { private: { citrusId: 'zz' } } }];
  const d = CAL.diff(s, ex, new Date(2026, 11, 15), new Date(2026, 11, 29));
  assert.deepEqual(d.create.map((b) => b.id), ['b2']); assert.equal(d.update.length, 0); assert.deepEqual(d.remove, ['e9']);
  const busy = CAL.busyByDay([...ex, { summary: 'Meet', start: { dateTime: iso(15, 0) }, end: { dateTime: iso(16, 0) } }], new Date(2026, 11, 16), 2);
  assert.deepEqual(busy['2026-12-16'], [{ start: 900, end: 960, title: 'Meet' }]);
});

// ---- plan.json keeps the old contract
await t('plan.json', () => {
  let s = ST.put(ST.blank(), 'goals', { id: 'g', name: 'G', hoursPerWeek: 2, area: 'study', app: 'bassiet' }, 1);
  const pj = PJ.build({ s, model, suggestions: [], now: new Date(2026, 11, 15) });
  assert.equal(pj.app, 'citrus'); assert.ok(pj.goals.time.length === 1); assert.ok(pj.days['2026-12-16'].shift);
  JSON.stringify(pj);
});

// ---- registry
await t('registry links', () => {
  assert.equal(RG.appUrl('mandarin'), 'https://opus.citrusgrove.dev/');
  const dl = RG.deepLink('yuzu', 'https://amaerys.github.io/yuzu/?do=review', null);
  assert.ok(dl.startsWith('https://yuzu.citrusgrove.dev/'), dl); assert.match(dl, /from=citrus/); assert.match(dl, /do=review/);
  assert.equal(RG.deepLink('dragonfruit', '', null), 'https://dragonfruit.citrusgrove.dev/?from=citrus');
  assert.ok(!RG.familyApps().some((a) => a.id === 'mephisto' || a.id === 'citrus'));
});

// ---- organiser with a fake Drive
await t('organise moves only tagged apps that use tags, deletes nothing', async () => {
  const files = { root: { id: 'root', name: 'My Drive', parents: [] } }; let nid = 0; const calls = [];
  const mk = (name, parent, props = {}) => { const id = `f${++nid}`; files[id] = { id, name, parents: [parent], props: { ...props } }; return id; };
  const yuzu = mk('Yuzu', 'root', { citrusApp: 'yuzu' }), opus = mk('Mandarin', 'root', { citrusApp: 'mandarin' });
  const G = {
    async tagged(v, key = 'citrusApp') { return Object.values(files).find((f) => f.props?.[key] === v)?.id || null; },
    async list() { return []; },
    async mkdir(name, parent, props) { calls.push(['mkdir', name]); return { id: mk(name, parent, props) }; },
    async child(parent, name) { const f = Object.values(files).find((x) => x.parents.includes(parent) && x.name === name); return f ? { id: f.id } : null; },
    async patchMeta(id, body, params = '') { calls.push(['patch', id, body, params]); if (body.name) files[id].name = body.name; if (body.appProperties) Object.assign(files[id].props, body.appProperties); const m = /addParents=([^&]+)/.exec(params); if (m) files[id].parents = [m[1]]; },
    async meta(id) { return files[id]; }, async putJson(p, name) { calls.push(['put', name]); return {}; },
  };
  const rep = await OR.organise(G, { yuzu: { byTag: true }, mandarin: { byTag: false } });
  assert.ok(rep.moved.includes('yuzu')); assert.ok(rep.skipped.includes('mandarin')); assert.equal(files[opus].parents[0], 'root');
  assert.equal(files[yuzu].name, RG.byId('yuzu').folder);
  assert.ok(calls.some((c) => c[0] === 'put' && c[1] === 'Map.json')); assert.ok(!calls.some((c) => /delete|trash/i.test(c[0])));
  assert.equal(rep.errors.length, 0, rep.errors.join());
});

// ---- insights
await t('insights record', () => {
  const st = SS.clean({ app: 'orange', updatedAt: new Date().toISOString(), metrics: [{ key: 'sessions', label: 'Sessions', value: 2, goal: 3 }] });
  const s = IN.record(ST.blank(), { orange: st }); assert.ok(Object.keys(s.metricLog).length >= 1);
  IN.week(s);
});

// ---- Mind (Bergamot folded in, 3.1)
const MSY = await J('mind-sync'), MS = await import('../docs/js/mind/store.js'), MM = await import('../docs/js/mind/mind.js'), MIG = await import('../docs/js/mind/migrate.js');
await t('inbox: Claude tasks and notes stay in Citrus (Take)', () => {
  const claude = SS.clean({ app: 'claude', inbox: [{ id: 't', type: 'task', title: 'Read the pathway', date: '2099-01-01', minutes: 20 }, { id: 'n', type: 'note', title: 'A thought' }] });
  const p = IB.pending(ST.blank(), { claude });
  assert.ok(p.every((x) => x.owner === 'mind' && x.can[0] === 'take' && !x.can.includes('open')));
  assert.ok(RG.isRemoved('bergamot')); assert.ok(!RG.familyApps().some((a) => a.id === 'bergamot' || a.id === 'mind'));
});
await t('goalsOf gives Mind the aims with progress', () => {
  let s = ST.put(ST.blank(), 'aims', { id: 'a1', title: 'Pass Step 1', area: 'study', status: 'active', milestones: [{ id: 'm', title: 'x', done: true }, { id: 'n', title: 'y' }] }, 1);
  const g = MM.cleanGoals(PJ.goalsOf(s)); assert.equal(g.aims[0].id, 'a1'); assert.equal(MM.activeAims(g).length, 1); assert.equal(PJ.build({ s, model: SH.parse({}) }).goals.aims[0].progress, 50);
});
await t('old aims and resolutions come over once, by id', () => {
  let s = ST.put(ST.blank(), 'aims', { id: 'keep', title: 'Mine', status: 'active' }, 1);
  const g = MSY.oldGoals(s, { aims: { keep: { id: 'keep', title: 'Old copy' }, a2: { id: 'a2', title: 'Run a 10k', area: 'fitness', status: 'active' } }, resolutions: [{ id: 'r1', title: 'Read 12 books' }] });
  assert.deepEqual(g.aims.map((a) => a.id), ['a2']); assert.equal(g.resolutions[0].id, 'r1');
});
// a fake Drive folder for Mind's file
function fakeDrive() {
  const files = {}; let n = 0; const calls = []; const cal = { events: [] };
  return { files, calls, cal,
    async child(folder, name) { return Object.values(files).find((f) => f.parent === folder && f.name === name) || null; },
    async readJson(id) { return JSON.parse(files[id].body); },
    async putJson(folder, name, obj, { file } = {}) { calls.push(['put', name]); const f = file === undefined ? await this.child(folder, name) : file; const id = f?.id || `f${++n}`; files[id] = { id, parent: folder, name, body: JSON.stringify(obj), modifiedTime: `t${++n}` }; return files[id]; },
    async ensureCalendar() { return 'cal'; },
    async events() { return cal.events; },
    async insertEvent(c, ev) { const e = { ...ev, id: `e${++n}` }; cal.events.push(e); calls.push(['insert', ev.summary]); return e; },
    async deleteEvent(c, id) { cal.events = cal.events.filter((e) => e.id !== id); calls.push(['delete', id]); },
  };
}
await t('mind-state.json: written once, merged from another device, not rewritten when unchanged', async () => {
  const D = fakeDrive(), files = {};
  MS.update((s) => MM.addTask(s, { id: 'mt1', title: 'Renew licence', due: '2026-12-20' }));
  await MSY.syncMind(D, 'cit', files);
  assert.equal(D.calls.filter((c) => c[1] === 'mind-state.json').length, 1);
  await MSY.syncMind(D, 'cit', files); assert.equal(D.calls.filter((c) => c[1] === 'mind-state.json').length, 1, 'no rewrite');
  // another device adds a note and ticks a habit
  const f = await D.child('cit', 'mind-state.json'), other = JSON.parse(f.body);
  other.notes = { n9: { id: 'n9', title: 'From the tablet', body: '- [ ] milk', tags: [], folder: '', at: Date.now() + 5, createdAt: Date.now() } }; other.updatedAt = Date.now() + 5;
  D.files[f.id] = { ...f, body: JSON.stringify(other), modifiedTime: 'tablet' };
  MS.update((s) => MM.addTask(s, { id: 'mt2', title: 'Call the bank' }));
  await MSY.syncMind(D, 'cit', files);
  const s = MS.get(); assert.ok(s.notes.n9 && s.tasks.mt1 && s.tasks.mt2, 'both sides kept');
  const written = JSON.parse((await D.child('cit', 'mind-state.json')).body); assert.ok(written.notes.n9 && written.tasks.mt2); assert.ok(!('outbox' in written) && !('google' in written));
});
await t('import from the old Citrus: copy first, Mind brought over, Undo', async () => {
  const D = fakeDrive(); D.files.old = { id: 'old', parent: 'cit', name: 'state.json', body: JSON.stringify({ app: 'citrus', updatedAt: 5, tasks: { ot: { title: 'Old task', aimId: 'oa', at: 3 } }, reflections: { r1: { date: '2026-11-01', method: 'journal', answers: { text: 'A quiet day' }, mood: 4, at: 3 } }, memos: { m1: { title: 'Old memo', body: 'x', at: 3 } }, aims: { oa: { id: 'oa', title: 'Old aim', status: 'active' } } }), modifiedTime: 'o' };
  MS.replaceState({ ...MS.get(), migrated: null });
  let cs = ST.blank(); const before = JSON.stringify(MS.get().tasks);
  const r = await MSY.importOld(D, 'cit', { getS: () => cs, update: (fn) => { cs = fn(cs); } });
  assert.ok(D.calls.some((c) => /^mind-before-import-/.test(c[1])), 'a copy of Mind is kept first');
  assert.ok(MS.get().tasks.ot && MS.get().journal.r1 && MS.get().notes.m1); assert.equal(MS.get().journal.r1.text, 'A quiet day');
  assert.ok(cs.aims.oa, 'the old aim the task points at comes over'); assert.equal(r.counts.tasks, 1);
  assert.ok(MS.get().migrated); assert.equal(await MSY.importOld(D, 'cit', { getS: () => cs, update: () => {} }), null, 'only once');
  r.undo(); assert.ok(!MS.get().tasks.ot); assert.equal(JSON.stringify(Object.keys(MS.get().tasks).sort()), JSON.stringify(Object.keys(JSON.parse(before)).sort()));
  assert.equal(D.files.old.body.includes('Old task'), true, 'the old file is untouched');
});
await t('alarms on the Citrus calendar: made once, moved when changed, removed when done', async () => {
  const D = fakeDrive(), now = new Date(2026, 11, 15, 9, 0), at = new Date(2026, 11, 16, 8, 0).getTime();
  MS.update((s) => MM.addTask(s, { id: 'al1', title: 'Pay rent', remindAt: at }));
  await MSY.syncReminders(D, now); assert.equal(D.cal.events.filter((e) => e.extendedProperties.private.mindKey === 'task:al1').length, 1);
  await MSY.syncReminders(D, now); assert.equal(D.calls.filter((c) => c[0] === 'insert').length, 1, 'not made twice');
  MS.update((s) => MM.setTaskDone(s, 'al1', true)); await MSY.syncReminders(D, now);
  assert.equal(D.cal.events.length, 0); assert.ok(!MS.get().reminders['task:al1']);
});
await t('Mind asks reach the planner inside the day caps', () => {
  const asks = MM.asks({ tasks: { x: { id: 'x', title: 'Write the CV', due: '2026-12-18', est: 40, at: 1 } }, habits: {}, habitLog: {} }, new Date(2026, 11, 15), 7).map((a) => ({ ...a, app: 'mind' }));
  const p = PL.plan({ s: ST.blank(), model, asks, from: new Date(2026, 11, 15, 8), days: 7, now: new Date(2026, 11, 15, 8) });
  const b = p.days['2026-12-18'].blocks.find((x) => x.app === 'mind'); assert.ok(b && b.minutes === 40 && b.start >= 900, 'after the night, after 15:00');
});

await t('deleted apps: gone from the family, links go to Yuzu, old goals follow', () => {
  const gone = ['buffer', 'galen', 'embergine', 'atls', 'bassiet', 'kumquat', 'mephisto', 'bergamot'];
  for (const id of gone) { assert.ok(RG.isRemoved(id), id); assert.equal(RG.byId(id).url, '', `${id} has no address`); }
  assert.deepEqual(RG.familyApps().map((a) => a.id).sort(), ['autolime', 'calamansi', 'clementine', 'dragonfruit', 'lime', 'mandarin', 'orange', 'sinus', 'sudachi', 'yuzu', 'zest']);
  assert.equal(RG.liveId('bassiet'), 'yuzu'); assert.equal(RG.liveId('mandarin'), 'mandarin');
  const s = ST.normalize({ goals: { g: { id: 'g', name: 'USMLE', app: 'bassiet', u: 5 } }, blocks: { b: { id: 'b', app: 'kumquat', u: 5 } } });
  assert.equal(s.goals.g.app, 'yuzu'); assert.equal(s.blocks.b.app, 'yuzu'); assert.equal(s.goals.g.u, 5);
  assert.ok(RG.familyApps().filter((a) => a.url).every((a) => a.logo === `${a.url}icons/icon-192.png` || a.logo === `./icons/apps/${a.id}.png`), 'each kept app shows its own icon');
  assert.equal(IB.pending(ST.blank(), { kumquat: SS.clean({ app: 'kumquat', inbox: [{ id: 'x', title: 'old' }] }) }).length, 0, 'a deleted app cannot send items');
});

// ── 3.2 ──
const DT = await J('dates'), DE = await J('germany');
const NOW = new Date(2026, 11, 23, 21, 15), upd = (d) => ({ updatedAt: new Date(2026, 11, d, 12).toISOString() });
const withDates = SS.clean({ app: 'autolime', ...upd(23), dates: [{ id: 'ins', title: 'Car insurance ends', date: '2027-01-04', kind: 'paper', lead: 21, url: 'https://vehicular.citrusgrove.dev/?do=papers' }, { id: 'pass', title: 'Passport ends', date: '2027-12-01', lead: 240 }, { id: 'old', title: 'Past', date: '2026-12-01', lead: 1 }, { id: 'x', title: 'No date' }, null] });
await t('dates: read, sorted, past ones left out; an app without them says undefined', () => {
  assert.equal(withDates.dates.length, 3); assert.equal(SS.clean({ app: 'zest' }).dates, undefined);
  assert.deepEqual(DT.upcoming({ autolime: withDates }, NOW).map((d) => d.id), ['ins', 'pass']);
});
await t('dates: a day event that rings the morning before and earlier; a long lead gets its own start day', () => {
  const [ins, pass] = DT.upcoming({ autolime: withDates }, NOW), a = DT.eventsFor(ins, NOW, 'Asia/Riyadh'), b = DT.eventsFor(pass, NOW, 'Asia/Riyadh');
  assert.equal(a.length, 1); assert.deepEqual(a[0].body.start, { date: '2027-01-04' }); assert.deepEqual(a[0].body.end, { date: '2027-01-05' }); assert.deepEqual(a[0].body.reminders.overrides.map((r) => r.minutes), [21 * 1440 - 480, 960]);
  assert.equal(b.length, 2); assert.equal(b[1].body.start.dateTime, '2027-04-05T08:00:00'); assert.ok(b.flatMap((x) => x.body.reminders.overrides).every((r) => r.minutes >= 0 && r.minutes <= 40320), 'inside what Google allows');
});
await t('dates: made once, moved when they move, removed when they go; an app that went quiet loses nothing', () => {
  const st = { autolime: withDates }, first = DT.diff(st, [], NOW); assert.equal(first.create.length, 3);
  const there = first.create.map((e, i) => ({ id: `e${i}`, ...e })); assert.deepEqual(DT.diff(st, there, NOW), { create: [], update: [], remove: [] });
  const moved = { autolime: { ...withDates, dates: withDates.dates.map((d) => (d.id === 'ins' ? { ...d, date: '2027-01-10' } : d)).filter((d) => d.id !== 'pass') } }, d = DT.diff(moved, there, NOW);
  assert.deepEqual([d.create.length, d.update.length, d.remove.length], [0, 1, 2]);
  assert.deepEqual(DT.diff({ autolime: { ...withDates, dates: undefined } }, there, NOW).remove, [], 'an older version of the app'); assert.deepEqual(DT.diff({}, there, NOW).remove, [], 'no status at all');
  assert.equal(DT.diff(st, there, NOW, { on: false }).remove.length, 3, 'switched off: they go'); assert.deepEqual(DT.diff(st, [{ id: 'mine', summary: 'Dentist', start: { date: '2027-01-04' } }, ...there], NOW).remove, [], 'your own events are never touched');
  assert.equal(DT.diff(st, [...there, { ...there[0], id: 'twin' }], NOW).remove[0], 'twin');
});
await t('old news: an app quiet for three days only shows dates that are near', () => {
  const z = SS.clean({ app: 'zest', ...upd(18), summary: 'food on track', extra: { shopping: { open: 4 } } }); assert.deepEqual(SS.lines(z, NOW), { lines: [], score: 0, minutes: 0, stale: true });
  assert.deepEqual(SS.lines(SS.clean({ app: 'autolime', ...upd(1), summary: 'x', dates: [{ id: 'i', title: 'Car insurance ends', date: '2026-12-24' }] }), NOW).lines, ['Car insurance ends tomorrow']);
  assert.ok(SS.lines(SS.clean({ app: 'zest', ...upd(23), summary: 'food on track' }), NOW).lines.length);
  const c = SS.clean({ app: 'clementine', ...upd(23), extra: { overdue: [{ name: 'Test A' }], hello: { name: 'Test B', why: 'off tomorrow' } } }); assert.deepEqual(SS.lines(c, NOW).lines, ['Say hi to Test B: off tomorrow'], 'nobody is overdue');
});
await t('numbers belong to the day the app wrote them; the same item sent twice is shown once', () => {
  const o = IN.record(ST.blank(), { orange: SS.clean({ app: 'orange', ...upd(20), metrics: [{ key: 'sessions', label: 'S', value: 1, goal: 4 }] }) }, NOW); assert.deepEqual(Object.keys(o.metricLog['orange:sessions']), ['2026-12-20']);
  const it = (id) => ({ id, type: 'task', title: 'Tyres: Camry', date: '2026-12-28', minutes: 60 }); const l = IB.pending(ST.blank(), { calamansi: SS.clean({ app: 'calamansi', ...upd(23), inbox: [it('a')] }), autolime: SS.clean({ app: 'autolime', ...upd(23), inbox: [it('b')] }) }, NOW);
  assert.deepEqual(l.map((x) => x.app), ['autolime']);
  assert.equal(IB.pending(ST.blank(), { calamansi: SS.clean({ app: 'calamansi', ...upd(1), inbox: [{ ...it('a'), date: '2026-12-01' }] }) }, NOW).length, 0);
});
await t('days after the rota ends are "not loaded": nothing is planned there', () => {
  const m = SH.parse({ knownTo: '2026-12-24', days: [{ date: '2026-12-23', kind: 'off' }, { date: '2026-12-24', kind: 'off' }] }); assert.ok(SH.beyond(m, '2026-12-25')); assert.ok(!SH.beyond(m, '2026-12-24')); assert.ok(!SH.beyond(SH.parse({ days: [] }), '2026-12-25'), 'an older Opus says nothing: as before');
  let s = ST.blank(); for (const g of ST.DEFAULT_GOALS) s = ST.put(s, 'goals', g, 1); const p = PL.plan({ s, model: m, from: new Date(2026, 11, 23), days: 5, now: new Date(2026, 11, 23, 8) });
  assert.equal(p.days['2026-12-25'].label, 'rota not loaded'); assert.equal(p.days['2026-12-25'].blocks.length, 0); assert.ok(p.days['2026-12-24'].blocks.length);
  for (const day of Object.values(p.days)) { assert.ok(day.blocks.filter((b) => b.goalId === 'g-gym').length <= 1, 'one training session a day'); for (let i = 1; i < day.blocks.length; i++) assert.ok(day.blocks[i].start >= day.blocks[i - 1].end, 'no overlap'); }
});
await t('the goals change: offered once, one tap, Undo gives everything back', () => {
  let s = ST.blank(); const g = [{ id: 'g-usmle', name: 'USMLE Step 1', hoursPerWeek: 8, app: 'yuzu', area: 'study' }, { id: 'y', name: 'Yuzu reviews', hoursPerWeek: 3.5, app: 'yuzu', area: 'study' }, { id: 'de', name: 'German (Yuzu)', hoursPerWeek: 3, app: 'yuzu', area: 'study' }, { id: 'gym', name: 'Gym', hoursPerWeek: 3, app: 'orange', area: 'fitness' }]; for (const x of g) s = ST.put(s, 'goals', x, 1);
  assert.ok(DE.offer(s)); const a = DE.apply(s, 10), by = (o, id) => o.goals[id]; assert.ok(by(a, 'g-usmle').paused && by(a, 'y').paused && !by(a, 'gym').paused); assert.equal(by(a, 'de').hoursPerWeek, 8); assert.equal(ST.live(a, 'aims')[0].milestones.length, 6); assert.ok(!DE.offer(a));
  const u = DE.undo(s, a, 20); assert.deepEqual(ST.live(u, 'goals').map(({ u: _u, ...x }) => x), g); assert.equal(ST.live(u, 'aims').length, 0); assert.ok(!DE.offer(DE.notNow(s))); assert.deepEqual(ST.merge(a, s).goals.de.hoursPerWeek, 8, 'the other device follows');
});
await t('German hours are what was really done', () => {
  const s = { metricLog: { 'yuzu:minutes': { '2026-12-20': { v: 30 }, '2026-12-22': { v: 25 }, '2026-12-19': { v: 90 } }, 'sudachi:german-minutes': { '2026-12-21': { v: 40 } } } }; assert.deepEqual(IN.germanWeek(s, '2026-12-20'), { cards: 55, media: 40, total: 95 });
});
await t('people see the place, not the rota code', () => {
  const m = SH.parse({ days: [{ date: '2026-12-23', kind: 'work', code: 'QD', site: 'Site far away', place: 'The fort', start: '08:00', end: '20:00' }, { date: '2026-12-24', kind: 'work', code: 'D1', site: 'Upper Village', start: '09:00', end: '21:00' }, { date: '2026-12-25', kind: 'work', code: 'X9', start: '09:00', end: '21:00' }] });
  assert.deepEqual(['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'].map((k) => SH.placeOf(SH.dayOf(m, k))), ['The fort', 'UPV', 'X9', '']);
});
console.log(`${n} passed${process.exitCode ? ', some FAILED' : ''}`);
