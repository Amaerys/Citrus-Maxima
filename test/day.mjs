// The day around the shift: getting up, food, the way, rest, sleep, and what the planner may add. Made-up days only.
import assert from 'node:assert/strict';
import * as D from '../docs/js/dayplan.js';
import * as SH from '../docs/js/shifts.js';
import * as ST from '../docs/js/store.js';
import * as PL from '../docs/js/planner.js';
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error(`FAIL ${name}\n`, e.message); process.exitCode = 1; } };
const set = { wake: 420, sleep: 1380, postNightWake: 900, buffer: 45 };
const W = (date, start, end, o = {}) => ({ date, kind: 'work', code: 'X', site: 'Harbor', place: 'HRB', start, end, overnight: end < start, type: end < start ? 'N' : 'D', ...o }), O = (date) => ({ date, kind: 'off' });
const M = (...days) => SH.parse({ days, knownTo: '2026-12-31' });
const at = (f, kind, re = /./) => f.rows.filter((r) => r.kind === kind && re.test(r.title));
t('a day shift: up an hour before leaving, home, sleep by tomorrow', () => {
  const m = M(W('2026-12-10', '08:00', '20:00'), W('2026-12-11', '08:00', '20:00'), O('2026-12-12')), f = D.frame(m, '2026-12-10', set);
  assert.equal(f.wake, 375); assert.deepEqual([at(f, 'leave')[0].start, at(f, 'leave')[0].end], [435, 480]); assert.equal(at(f, 'eat', /Home/)[0].start, 1245);
  assert.equal(f.bed.start, 1335); assert.equal(f.bed.minutes, 480); assert.match(at(f, 'sleep')[0].why, /8h.*06:15/);
  const g = D.frame(m, '2026-12-11', set); assert.equal(g.bed.start, 1380, 'the usual hour before a day off');
});
t('a late end before an early start says the night is short', () => {
  const m = M(W('2026-12-10', '12:00', '23:30'), W('2026-12-11', '07:00', '15:00')), f = D.frame(m, '2026-12-10', set);
  assert.equal(f.bed.start, 1515); assert.match(at(f, 'sleep')[0].why, /short because of the shift/); assert.ok(at(f, 'sleep')[0].end > at(f, 'sleep')[0].start);
});
t('a night: nap and food before, sleep after, nothing on top of it', () => {
  const m = M(O('2026-12-09'), W('2026-12-10', '20:00', '08:00'), O('2026-12-11')), f = D.frame(m, '2026-12-10', set), g = D.frame(m, '2026-12-11', set);
  assert.equal(at(f, 'sleep', /Nap/)[0].start, 1005); assert.equal(at(f, 'eat')[0].start, 1110); assert.equal(f.bed, null);
  assert.equal(at(g, 'sleep')[0].start, 555); assert.equal(at(g, 'sleep')[0].end, 900); assert.equal(g.mode, 'light'); assert.match(g.reason, /night/);
  const two = D.frame(M(W('2026-12-10', '20:00', '08:00'), W('2026-12-11', '20:00', '08:00')), '2026-12-11', set); assert.ok(at(two, 'sleep')[0].end <= 1005, 'two nights in a row: slept before the nap would start'); assert.ok(at(two, 'leave', /Leave/).length);
});
t('overtime beside a shift: one day, two pieces', () => {
  const m = M(W('2026-12-10', '08:00', '14:00', { overtime: { label: 'Old fort', start: '16:00', end: '22:00' } })), f = D.frame(m, '2026-12-10', set);
  assert.equal(at(f, 'shift').length, 2); assert.equal(at(f, 'eat', /Home/)[0].start, 1365); assert.equal(at(f, 'leave').length, 1);
});
t('lighter after four working days or a bad one, your own choice wins', () => {
  const m = M(...['06', '07', '08', '09'].map((d) => W(`2026-12-${d}`, '08:00', '16:00')), O('2026-12-10'), O('2026-12-11'));
  assert.equal(D.frame(m, '2026-12-10', set).mode, 'light'); assert.equal(D.frame(m, '2026-12-11', set).mode, ''); assert.equal(D.frame(m, '2026-12-11', set, { feel: { '2026-12-10': 2 } }).mode, 'light');
  assert.equal(D.frame(m, '2026-12-10', set, { mode: 'full' }).mode, 'full'); assert.equal(D.frame(m, '2026-12-10', set, { mode: 'normal' }).mode, 'normal');
  assert.equal(D.room('off', ''), 240); assert.equal(D.room('off', 'light'), 95); assert.equal(D.room('day', 'light', 30), 15); assert.equal(D.room('day', 'normal', 30), 30); assert.equal(D.room('day', '', 0), 0, 'none at all stays none');
});
t('a rota that is not known has no invented shift', () => { const f = D.frame(M(), '2027-01-05', set); assert.equal(f.rows.length, 1); assert.equal(f.rows[0].kind, 'sleep'); });
t('planned meals show, the usual hours only keep room', () => {
  const m = M(O('2026-12-10')), f = D.frame(m, '2026-12-10', set, { meals: [{ label: 'Dinner', title: 'Lentil soup' }] }); assert.deepEqual(at(f, 'eat').map((r) => r.title), ['Dinner: Lentil soup']); assert.ok(f.taken.some((x) => x.start === 780));
});
t('the planner goes around it: learning first, training only with room, today off the list when you say so', () => {
  const m = M(W('2026-12-10', '09:00', '21:00'), O('2026-12-11'), O('2026-12-12')), now = new Date(2026, 11, 10, 0, 5); let s = ST.blank(); for (const g of ST.DEFAULT_GOALS) s = ST.put(s, 'goals', g, 1);
  const fr = (mode) => (k) => D.frame(m, k, set, { mode }), run = (mode, skip) => PL.plan({ s, model: m, from: now, days: 3, now, frame: fr(mode), skip });
  const p = run(''), a = p.days['2026-12-10'].blocks, b = p.days['2026-12-11'].blocks;
  assert.ok(a.every((x) => x.goalId === 'g-german') && a.reduce((t2, x) => t2 + x.minutes, 0) <= 30, JSON.stringify(a)); assert.ok(b.some((x) => x.goalId === 'g-gym')); assert.ok(b.find((x) => x.goalId === 'g-german').start < 780, 'learning in the morning');
  for (const [k, d] of Object.entries(p.days)) for (const x of d.blocks) for (const y of D.frame(m, k, set).taken) assert.ok(x.end <= y.start || x.start >= y.end, `${k} ${x.title} on ${y.start}`);
  assert.ok(!run('light').list.some((x) => x.goalId === 'g-gym')); assert.ok(run('full').list.reduce((t2, x) => t2 + x.minutes, 0) >= p.list.reduce((t2, x) => t2 + x.minutes, 0));
  assert.ok(!run('', (k, w) => k === '2026-12-11' && w === 'g-gym').days['2026-12-11'].blocks.some((x) => x.goalId === 'g-gym'));
});
t('the list: your calendar without the shift twice, what you kept, what is suggested', () => {
  const m = M(W('2026-12-10', '08:00', '20:00')), f = D.frame(m, '2026-12-10', set), l = D.rows(f, { events: [{ start: 480, end: 1200, title: 'Work' }, { start: 1290, end: 1320, title: 'Call' }], kept: [{ start: 1300, end: 1320, title: 'German' }] });
  assert.deepEqual(l.filter((r) => r.of !== 'frame').map((r) => r.title), ['Call', 'German']); for (let i = 1; i < l.length; i++) assert.ok(l[i].start >= l[i - 1].start);
});
const { meta } = await import('../docs/js/status.js'); t('a goal of your own has no app: nothing breaks', () => { assert.ok(meta('', null).icon); assert.ok(meta(undefined, undefined).icon); });
console.log(`day: ${n} passed`);
