// A shift note from the box to the shift in Opus and back, with both apps' own code: what Citrus writes, Opus reads; what Opus answers,
// Citrus understands. Made up, and needs the Opus repo beside this one (../opus). Run: TZ=Asia/Riyadh node test/opus.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {}, key() { return null; }, length: 0 }; globalThis.location = { href: 'https://x/' };
const side = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'); if (!fs.existsSync(`${side}/opus/docs/js/outbox.js`)) { console.log('opus: not beside this repo, skipped'); process.exit(0); }
const A = await import(`${side}/opus/docs/js/outbox.js`), P = await import('../docs/js/parse.js'), O = await import('../docs/js/outbox.js'), MO = await import('../docs/js/more.js'), SS = await import('../docs/js/status.js');
const hrs = (s, e, o) => ({ start: s, end: e, overnight: !!o, durationMin: o ? e + 1440 - s : e - s }), leg = (code, s, e, o) => ({ code, desc: 'Upper Village', hoursText: '', hours: hrs(s, e, o), raw: 'Upper Village' });
// a day shift on 21, nights on 22 and 23, nothing on 26
const days = Object.fromEntries(Array.from({ length: 31 }, (_, i) => [i + 1, { 21: 'D1', 22: 'N1', 23: 'N1' }[i + 1] || ''])), gp = { id: 'gp-2026-12', unit: 'GP', unitKind: 'gp', year: 2026, month: 12, daysInMonth: 31, legend: { D1: leg('D1', 540, 1260), N1: leg('N1', 1260, 540, 1) }, legendList: [], people: [{ name: 'Dr. Test Me', id: '1', days }] };
const base = 'https://opus.citrusgrove.dev/'; let n = 0, bad = 0; const t = (l, f) => { try { f(); n++; } catch (e) { bad++; console.log('✗', l, '\n', e.message); } };
/** Typed at `now` in the box → through both apps. */
function trip(text, now, { mood, date, after = (s) => s } = {}) {
  let opus = { me: { id: '1', name: 'Dr. Test Me' }, rotas: { [gp.id]: gp }, settings: {}, swaps: {}, field: {}, shiftLog: {}, favs: {}, deleted: {}, fromCitrus: {} };
  const status = () => ({ mandarin: SS.clean({ app: 'mandarin', updatedAt: new Date(now).toISOString(), extra: { outbox: A.statusPart(opus, +now, base) } }) });
  const x = P.one(text, { now, people: [], media: [], bills: [], chores: [], habits: [], tasks: [] }), it = O.make({ ...x, ...(date ? { date } : {}), data: { ...x.data, mood } }, +now); let more = MO.put(MO.blank(), 'box', it);
  assert.equal(x.type, 'shift-note'); assert.equal(O.stand(it, status()), 'sent');
  const file = JSON.parse(JSON.stringify(O.file(more, status(), now))), got = A.readFile(file); assert.equal(got.length, 1); assert.deepEqual(A.fromHash(new URL(O.openUrl(it, status())).hash), got[0]);
  const r = A.take(opus, got[0], { now: +now }); opus = after(r.state, r.rec); more = O.confirm(more, status(), +now);
  return { opus, rec: r.rec, item: MO.get(more, 'box', it.id), again: A.take(opus, got[0], { now: +now }), left: O.sending(more, status(), +now).length, tray: O.tray(more, status()).length };
}
t('typed after midnight in a night: on the shift that is running, with the mood, once', () => { const r = trip('busy shift, good team', new Date(2026, 11, 23, 2, 5), { mood: 4 }); assert.equal(r.rec.s, 'done'); assert.equal(r.rec.key, '2026-12-22'); assert.equal(r.opus.shiftLog['2026-12-22'].note, 'Busy shift, good team'); assert.equal(r.opus.shiftLog['2026-12-22'].rating, 4); assert.equal(r.item.s, 'done'); assert.equal(r.item.url, `${base}?do=open&id=${r.rec.id}`); assert.equal(r.again, null); assert.equal(r.left + r.tray, 0); });
t('typed at noon between two nights: the one that ended; typed at 22:00: the new one', () => { assert.equal(trip('shift: calm', new Date(2026, 11, 23, 12, 0)).rec.key, '2026-12-22'); assert.equal(trip('shift: calm', new Date(2026, 11, 23, 22, 0)).rec.key, '2026-12-23'); });
t('for an earlier day', () => assert.equal(trip('shift: long one', new Date(2026, 11, 22, 12, 0), { date: '2026-12-21' }).rec.key, '2026-12-21'));
t('two shifts and no hour: Opus asks, and Today opens that question', () => { const r = trip('shift: long one', new Date(2026, 11, 24, 12, 0), { date: '2026-12-23' }); assert.equal(r.rec.s, 'ask'); assert.equal(r.item.s, 'ask'); assert.ok(r.item.why); assert.equal(r.tray, 1); assert.equal(O.openUrl(r.item, {}), `${base}?do=open&id=${r.rec.id}&from=citrus`); });
t('no shift that day: asked; set aside there: closed here', () => { const at = new Date(2026, 11, 26, 12, 0); assert.equal(trip('shift: quiet', at).item.why, 'No shift on that day in Opus'); const r = trip('shift: quiet', at, { after: (s, rec) => A.dismiss(s, rec.id) }); assert.equal(r.item.s, 'off'); assert.equal(r.tray, 0); });
t('taken back in Opus: closed here too, and it does not come again', () => { const r = trip('shift: quiet', new Date(2026, 11, 21, 22, 0), { after: (s, rec) => A.undo(s, rec.id) }); assert.equal(r.item.s, 'off'); assert.equal(r.again, null); assert.ok(!r.opus.shiftLog['2026-12-21']); });
console.log(bad ? `opus: ${bad} FAILED, ${n} passed` : `opus: ${n} passed`); if (bad) process.exitCode = 1;
