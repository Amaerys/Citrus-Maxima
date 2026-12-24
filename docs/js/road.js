// The road to Germany (3.7): where the German stands and what it takes to the next exam, then the steps and the papers for a doctor's licence
// in North Rhine-Westphalia. Hours are what Yuzu and MyLibrary really counted. It says a pace, never a fault. Pure.
//   Hours for a level: the Goethe-Institut's own pages (read 23/12/2026) give 350 to 650 lessons of 45 minutes to reach B1 and 600 to 800 to
//   reach B2, counted from zero. Steps and papers: the list of the licence office in Münster for degrees from outside the EU (December 2026).
//   Rules change: the screen says to check with the office before each step.
import { keyOf, addDays, fromKey, isKey, MONTHS } from './util.js';
import { weekStart } from './planner.js';
import * as MO from './more.js';

export const LEVELS = [
  { id: 'B1', by: '2027-06-30', low: 350 * 0.75, high: 650 * 0.75 },
  { id: 'B2', by: '2027-12-31', low: 600 * 0.75, high: 800 * 0.75 },
];
const n = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0), days = (log, series) => Object.entries(log?.[series] || {}).filter(([d, c]) => isKey(d) && n(c?.v));
/** All German so far in hours: each month the larger of what the app says and what the daily log holds; plus the hours typed for before. */
export function hours(statuses, log, base = 0) {
  let min = 0;
  for (const [app, series, field] of [['yuzu', 'yuzu:minutes', 'minutes'], ['sudachi', 'sudachi:german-minutes', 'german']]) {
    const by = {}; for (const [d, c] of days(log, series)) by[d.slice(0, 7)] = (by[d.slice(0, 7)] || 0) + n(c.v);
    for (const [ym, m] of Object.entries(statuses?.[app]?.extra?.months || {})) if (/^\d{4}-\d\d$/.test(ym)) by[ym] = Math.max(by[ym] || 0, n(m?.[field]));
    min += Object.values(by).reduce((a, b) => a + b, 0);
  }
  return min / 60 + n(base);
}
/** Hours a week over the last four weeks, or null while the log is younger than ten days (one good weekend is not a pace). */
export function pace(log, now = new Date()) {
  const to = keyOf(now), from = keyOf(addDays(now, -27)), all = ['yuzu:minutes', 'sudachi:german-minutes'].flatMap((s) => days(log, s)), first = all.map(([d]) => d).sort()[0]; if (!first) return null;
  const start = first > from ? first : from, span = Math.round((fromKey(to) - fromKey(start)) / 864e5) + 1; if (span < 10) return null;
  return all.filter(([d]) => d >= start && d <= to).reduce((t, [, c]) => t + n(c.v), 0) / 60 / (span / 7);
}
const month = (d) => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
/** For each level still ahead: the hours left and a week's share to be ready in time, and when the present pace would get there. */
export function levels(done, perWeek, now = new Date(), passed = []) {
  return LEVELS.map((l) => {
    const by = fromKey(l.by), weeks = Math.max(1, (by - now) / 6048e5), left = [Math.max(0, l.low - done), Math.max(0, l.high - done)], ok = passed.includes(l.id);
    const at = (h) => month(addDays(now, Math.ceil((h / perWeek) * 7)));
    return { ...l, name: month(by), passed: ok, part: Math.min(1, done / l.low), left, week: left.map((h) => h / weeks), late: by < now, when: perWeek >= 0.5 && !ok && left[1] > 0 ? (left[1] / perWeek > 104 ? null : [at(left[0]), at(left[1])]) : null };
  });
}
/** Decks that teach German, as Yuzu reports them: how far each level of the deck is met and how much of it sits. */
export function decks(st) {
  return (Array.isArray(st?.extra?.levels) ? st.extra.levels : []).filter((l) => l?.title && Array.isArray(l.levels) && (/^de\b|german|deutsch/i.test(l.lang || '') || /mephisto|german|deutsch/i.test(l.title))).slice(0, 3).map((l) => ({ title: String(l.title).slice(0, 40), deck: String(l.deck || ''), current: String(l.current || '').slice(0, 4),
    levels: l.levels.slice(0, 7).map((x) => ({ level: String(x?.level || '').slice(0, 4), met: n(x?.lines) ? Math.min(1, n(x.started) / n(x.lines)) : 0, sits: n(x?.lines) ? Math.min(1, n(x.settled) / n(x.lines)) : 0, lines: n(x?.lines), started: n(x?.started) })).filter((x) => x.level) }));
}
/** The steps in order. `from`: the month it makes sense to begin. `fresh`: may be at most three months old when handed in. */
export const STEPS = [
  { id: 'anabin', t: 'Look up your university in anabin', from: '2026-12', why: 'The free German list of foreign universities. Save the result: visas ask for it.' },
  { id: 'course', t: 'Find a grammar course or a teacher', from: '2027-01', why: 'Cards bring words. A teacher hears your mistakes.' },
  { id: 'speak', t: 'Speak with somebody every week', from: '2027-04', why: 'Speaking is the part that cards cannot test.' },
  { id: 'b1book', t: 'Book the B1 exam', from: '2027-05', why: 'Goethe and telc both count. Seats go early.' },
  { id: 'B1', t: 'Pass B1', from: '2027-06', exam: true, why: 'The recognition visa usually asks for it.' },
  { id: 'agency', t: 'Profile at the Federal Employment Agency, then the location note', from: '2027-10', why: 'The advice centre ZSBA writes the note for North Rhine-Westphalia. It is free and proves that you mean to work there.' },
  { id: 'b2book', t: 'Book the B2 exam', from: '2027-10', why: 'The certificate may be at most three years old when you hand it in.' },
  { id: 'B2', t: 'Pass B2', from: '2027-12', exam: true, why: 'Without it the office does not register you for the medical exam.' },
  { id: 'apply', t: 'Hand in the application in Münster', from: '2028-01', why: 'Online or by post. They confirm within a month and say what is missing.' },
  { id: 'fsp', t: 'Medical German exam (Fachsprachprüfung)', from: '2028-06', exam: true, why: 'Talking with a patient, a written report, a handover: twenty minutes each. You need an exam visa to travel for it.' },
  { id: 'post', t: 'First post with a temporary licence', from: '2028-09', why: 'Paid work, usually up to two years, while you prepare the last exam.' },
  { id: 'kp', t: 'Knowledge exam (Kenntnisprüfung), then the full licence', from: '2029-01', exam: true, why: 'After it, training in internal medicine goes on with the full licence.' },
];
export const PAPERS = [
  { id: 'form', t: 'Application form, in German', why: 'The office’s own form, Anlage 1.' }, { id: 'declare', t: 'Declarations', why: 'Anlage 2: no criminal record, no other application in Germany.' },
  { id: 'passport', t: 'Copy of your passport' }, { id: 'cv', t: 'CV as a table, in German, with no gaps', why: 'Every month up to the application.' },
  { id: 'degree', t: 'Degree, list of subjects with hours and grades, internship', why: 'No translation if they are in English.' }, { id: 'right', t: 'Certificate of your right to practise', why: 'From the health authority of the country where you studied.' },
  { id: 'police', t: 'Police records', fresh: true, why: 'From every country you lived in during the last five years. Arabic ones need a sworn translation.' }, { id: 'standing', t: 'Good standing certificate', fresh: true, why: 'From every country where you worked as a doctor.' },
  { id: 'police-de', t: 'German police certificate, type O', fresh: true, why: 'From the Federal Office of Justice.' }, { id: 'fit', t: 'Medical fitness certificate', fresh: true, why: 'A doctor fills in Anlage 3.' },
];
/** Which milestone of the aim ticks which step. One table for the page and for the tick. "Papers started" is not "handed in". */
export const AIM_STEP = { B1: /\bB1\b/i, B2: /\bB2\b/i, apply: /(paper|application|approbation|document).*(hand|sent|send|submit|filed)|(hand|send|submit).*(paper|application|approbation|document)/i, fsp: /fachsprach/i, kp: /kenntnis/i, post: /training post|first post/i };
/** Steps with what you ticked here (papers in the second file) or in the aim. A tick here is the newest word on it. */
export function steps(papers, aims = []) {
  const ms = aims.flatMap((a) => a.milestones || []);
  return STEPS.map((s) => { const p = papers[s.id], m = AIM_STEP[s.id] && ms.find((x) => AIM_STEP[s.id].test(x.title || '')); return { ...s, done: p ? !!p.done : !!m?.done, on: p?.on || '' }; });
}
/** Papers with their state; one that must be fresh goes stale three months after the day you got it. */
export function papers(map, now = new Date()) {
  return PAPERS.map((p) => { const r = map[p.id], on = r?.on || '', until = p.fresh && isKey(on) ? keyOf(new Date(fromKey(on).getFullYear(), fromKey(on).getMonth() + 3, fromKey(on).getDate())) : ''; return { ...p, done: !!r?.done && !(until && until < keyOf(now)), on, until, old: !!r?.done && !!until && until < keyOf(now) }; });
}
/** What is worth doing now: the first open steps whose month has come, else the very next one. */
export function nextSteps(list, now = new Date(), max = 2) { const ym = keyOf(now).slice(0, 7), open = list.filter((s) => !s.done), due = open.filter((s) => s.from <= ym && !s.exam); return (due.length ? due : open.slice(0, 1)).slice(0, max); }
export const monthOf = (ym) => `${MONTHS[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`;
const met = (statuses) => decks(statuses?.yuzu).reduce((t, x) => t + x.levels.reduce((a, l) => a + l.started, 0), 0);
/** Keep how many lines were met in each week. Returns the same object when nothing moved. */
export function remember(more, statuses, now = new Date()) { const m = met(statuses), id = keyOf(weekStart(now)); return !m || MO.get(more, 'road', id)?.met === m ? more : MO.put(more, 'road', { id, met: m }); }
/** Lines met for the first time since the end of last week, or 0 when last week was not kept. */
export function newLines(more, statuses, now = new Date()) { const last = MO.get(more, 'road', keyOf(addDays(weekStart(now), -7)))?.met; return last ? Math.max(0, met(statuses) - last) : 0; }
