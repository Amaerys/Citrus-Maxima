// The road to Germany, patterns, money and dates. Made-up numbers only.
import assert from 'node:assert/strict';
import * as R from '../docs/js/road.js';
import * as P from '../docs/js/patterns.js';
import * as MN from '../docs/js/money.js';
import * as SH from '../docs/js/shifts.js';
import { keyOf, addDays } from '../docs/js/util.js';
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error(`FAIL ${name}\n`, e.message); process.exitCode = 1; } };
const now = new Date(2026, 11, 28, 12), K = (i) => keyOf(addDays(now, i)), log = (f, from = -40) => { const y = {}; for (let i = from; i <= 0; i++) { const v = f(i); if (v) y[K(i)] = { v }; } return { 'yuzu:minutes': y }; };
t('hours: the larger of the app and the log per month, never both', () => {
  const l = log(() => 60, -9); assert.equal(R.hours({}, l), 10); assert.equal(R.hours({ yuzu: { extra: { months: { '2026-12': { minutes: 600 } } } } }, l), 10); assert.equal(R.hours({ yuzu: { extra: { months: { '2026-12': { minutes: 900 }, '2026-11': { minutes: 60 } } } }, sudachi: { extra: { months: { '2026-12': { german: 120 } } } } }, l, 5), 23); assert.equal(R.hours({}, {}), 0);
});
t('a pace needs ten days', () => { assert.equal(R.pace(log(() => 60, -5), now), null); assert.equal(R.pace({}, now), null); assert.ok(Math.abs(R.pace(log(() => 60), now) - 7) < 0.01); });
t('levels: hours a week to June, and when the pace gets there', () => {
  const [b1, b2] = R.levels(10, 8, now); assert.ok(b1.week[0] > 9 && b1.week[0] < 11 && b1.week[1] > 17 && b1.week[1] < 19, JSON.stringify(b1.week)); assert.equal(b1.name, 'June 2027'); assert.match(b1.when[0], /^(July|August) 2027$/); assert.ok(b2.left[0] > b1.left[0]);
  assert.equal(R.levels(10, null, now)[0].when, null); assert.equal(R.levels(10, 0.1, now)[0].when, null); assert.equal(R.levels(700, 8, now)[1].left[1], 0); assert.ok(R.levels(10, 8, now, ['B1'])[0].passed);
});
t('decks: only the German ones, no nonsense numbers', () => {
  const st = { extra: { levels: [{ title: 'Mephisto', deck: 'G::M', lang: 'de', current: 'A1', levels: [{ level: 'A1', lines: 100, started: 40, settled: 10 }, { level: 'A2', lines: 0, started: 5 }] }, { title: 'Pathology', lang: 'en', levels: [] }] } }, d = R.decks(st); assert.equal(d.length, 1); assert.equal(d[0].levels[0].met, 0.4); assert.equal(d[0].levels[1].met, 0); assert.deepEqual(R.decks(null), []);
});
t('steps: a tick here or in the aim; the next ones first', () => {
  const aims = [{ milestones: [{ title: 'German B1 · June 2027', done: true }] }], l = R.steps({ anabin: { id: 'anabin', done: true } }, aims); assert.ok(l.find((s) => s.id === 'B1').done && l.find((s) => s.id === 'anabin').done && !l.find((s) => s.id === 'B2').done);
  assert.equal(R.steps({ B1: { id: 'B1', done: false } }, aims).find((s) => s.id === 'B1').done, false); assert.deepEqual(R.nextSteps(R.steps({}), now).map((s) => s.id), ['anabin']); assert.deepEqual(R.nextSteps(l, now).map((s) => s.id), ['course']); assert.deepEqual(R.nextSteps(l, new Date(2027, 3, 5)).map((s) => s.id), ['course', 'speak']);
});
t('a paper that must be fresh goes old after three months', () => { const m = { police: { id: 'police', done: true, on: '2026-09-20' }, passport: { id: 'passport', done: true, on: '2020-01-01' } }, l = R.papers(m, now), g = (id) => l.find((x) => x.id === id); assert.ok(!g('police').done && g('police').old && g('police').until === '2026-12-20'); assert.ok(g('passport').done); });
t('patterns: only with five days on each side and a clear gap', () => {
  const days = []; for (let i = -40; i <= 0; i++) days.push(i % 2 ? { date: K(i), kind: 'work', code: 'X', start: '08:00', end: '16:00' } : { date: K(i), kind: 'off' }); const model = SH.parse({ days: [...days.slice(0, 120)] });
  const dayLog = {}; for (let i = -20; i <= 0; i++) dayLog[K(i)] = { score: i % 2 ? 2 : 4 }; const l = P.find({ mood: P.moods(dayLog) }, P.facts({ model }), now); assert.equal(l[0].id, 'mood-off'); const s = P.say(l[0]); assert.match(s.text, /tend to feel better on days off than on working days/); assert.match(s.small, /4\.0 of 5 over 11 days, 2\.0 of 5 over 10/);
  const few = {}; for (let i = -7; i <= 0; i++) few[K(i)] = { score: i % 2 ? 2 : 4 }; assert.equal(P.find({ mood: P.moods(few) }, P.facts({ model }), now).length, 0, 'four days are not a pattern'); const flat = {}; for (let i = -30; i <= 0; i++) flat[K(i)] = { score: 3 }; assert.equal(P.find({ mood: P.moods(flat) }, P.facts({ model }), now).length, 0);
  assert.deepEqual(P.moods({ a: { score: 5 } }, [{ date: 'a', mood: 1 }, { date: 'b', mood: 2 }, { date: 'b', mood: 4 }]), { a: 5, b: 3 });
});
t('money and dates: once each, what is shared and what is typed', () => {
  const st = { calamansi: { app: 'calamansi', updatedAt: now.toISOString(), dates: [{ id: 'b1', title: 'Internet bill', date: K(3) }], extra: { bills: [{ title: 'Internet', due: K(3), amount: 287 }, { title: 'Rent', due: K(9), amount: 6000 }, { title: 'Old', due: K(-3), amount: 5 }] } }, autolime: { app: 'autolime', updatedAt: now.toISOString(), dates: [], metrics: [{ key: 'sar-month', value: 340 }] }, zest: { app: 'zest', updatedAt: '2026-11-01T00:00:00Z', extra: { spend: { week: 90 } } } };
  const typed = [{ id: 'a', kind: 'date', title: 'Gym card', date: K(5) }, { id: 'b', kind: 'spent', title: 'Coffee', sar: 18, date: K(0) }, { id: 'c', kind: 'spent', title: 'Books', sar: 60, date: K(-40) }], l = MN.ahead(st, typed, now);
  assert.deepEqual(l.map((x) => [x.title, x.sar || 0]), [['Internet bill', 287], ['Gym card', 0], ['Rent', 6000]]); assert.deepEqual(MN.spent(st, typed, now).map((x) => [x.label, x.sar]), [['The car', 340], ['Typed here', 18]], 'last month’s food is left out'); assert.deepEqual(MN.ahead({}, [], now), []); assert.equal(MN.sar(6000), '6,000 SAR');
});
console.log(`road: ${n} passed`);
