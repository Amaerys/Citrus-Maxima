// The journal's people, small facts and the notes of the other apps (pure). Run: node test/journal.mjs. Made-up names only.
import assert from 'node:assert/strict';
process.env.TZ = 'Asia/Riyadh'; const mem = new Map(); globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
const P = await import('../docs/js/mind/people.js'), F = await import('../docs/js/mind/feed.js'), J = await import('../docs/js/mind/journal.js'), M = await import('../docs/js/mind/store.js');
let fails = 0; const t = (n, f) => { try { f(); console.log('  ✓', n); } catch (e) { fails++; console.log('  ✗', n, '\n    ', e.message); } };
const base = () => ({ journal: {}, facts: {}, deleted: {} });
t('names: rota spelling to plain, handle and back, no two people read the same', () => {
  assert.equal(P.plainName('Dr. LINA  ALPHA - TL'), 'Lina Alpha'); assert.equal(P.handle('Dr. Lina Al-Pha'), 'Lina_Al-Pha'); assert.equal(P.nameOf(P.handle('Lina Alpha')), 'Lina Alpha'); assert.equal(P.nk('LINA_ÁLPHA'), 'lina alpha');
  const l = [{ name: 'Omar Test One' }, { name: 'Omar Other One' }, { name: 'Lina Mid Alpha' }]; assert.equal(P.shortName('Lina Mid Alpha', l), 'Lina Alpha'); assert.equal(P.shortName('Omar Test One', l), 'Omar Test One');
});
t('typing "@li" offers the people on shift first; a tap writes the whole name', () => {
  assert.deepEqual(P.typing('with @li', 8), { q: 'li', from: 5 }); assert.equal(P.typing('a@li', 4), null); assert.deepEqual(P.suggest('al', [['Lina Alpha'], ['Alan Beta', 'Lina Alpha']]), ['Lina Alpha', 'Alan Beta']);
  assert.deepEqual(P.insert('with @li today', 8, 'Lina Alpha'), { text: 'with @Lina_Alpha today', caret: 16 }); assert.equal(P.insert('Hi', 2, 'Lina Alpha').text, 'Hi @Lina_Alpha ');
  assert.deepEqual(J.saveEntry({ journal: {} }, { date: '2026-12-20', text: 'Tea with @Lina_Alpha.' }).journal ? Object.values(J.saveEntry({ journal: {} }, { date: '2026-12-20', text: 'Tea with @Lina_Alpha.' }).journal)[0].people : [], ['Lina Alpha']);
});
t('"(…)" after a person is an offer, only for the person before it on that line', () => {
  assert.deepEqual(P.brackets('Shift with @Lina_Alpha (likes tea) and @Omar (new here)\n(not about anyone)'), [{ name: 'Lina Alpha', text: 'likes tea' }, { name: 'Omar', text: 'new here' }]);
});
t('facts: once each, edits keep the id, a delete is told to the other apps, the page is never in the file', () => {
  let s = P.saveFact(base(), { name: '@Lina_Alpha', text: 'likes tea', date: '2026-12-20' }); s = P.saveFact(s, { name: 'LINA ALPHA', text: 'Likes tea' }); assert.equal(P.factsList(s).length, 1);
  const id = P.factsList(s)[0].id; s = P.saveFact(s, { ...s.facts[id], text: 'likes green tea' }); assert.equal(P.factsFile(s).facts[0].id, id); assert.deepEqual(Object.keys(P.factsFile(s).facts[0]).sort(), ['at', 'date', 'id', 'name', 'text']);
  s = P.deleteFact(s, id); assert.deepEqual(P.factsFile(s).deleted, [id]); assert.equal(P.factsFile(s).facts.length, 0);
});
t('merging two spellings moves pages and facts', () => {
  let s = J.saveEntry(base(), { date: '2026-12-20', text: 'With @Lin. and @Lina_Alpha' }); s = P.saveFact(s, { name: 'Lin', text: 'reads' }); s = P.mergeName(s, 'Lin', 'Lina Alpha'); const e = Object.values(s.journal)[0]; assert.equal(e.text, 'With @Lina_Alpha. and @Lina_Alpha'); assert.deepEqual(e.people, ['Lina Alpha']); assert.equal(P.factsOf(s, 'Lina Alpha').length, 1);
});
t('two devices: a fact kept on each survives the merge', () => { const a = P.saveFact(M.normalize ? M.normalize({}) : base(), { name: 'A Test', text: 'one' }), b = P.saveFact(base(), { name: 'B Test', text: 'two' }); if (M.mergeStates) assert.equal(Object.keys(M.mergeStates({ ...a, updatedAt: 2 }, { ...b, updatedAt: 1 }).facts).length, 2); });
const file = { app: 'mandarin', kind: 'journal-feed', contract: 1, entries: [{ id: '2026-12-19', date: '2026-12-19', title: 'UPV night', text: 'Long one', mood: 4, with: ['Lina Alpha'], place: 'UPV', url: 'https://x.test/' }, { id: '2026-12-20', date: '2026-12-20', text: 'Quiet', place: 'LPV', url: 'javascript:1' }, { id: 'x', date: 'nonsense', text: 'no' }, { id: 'y', date: '2026-12-20' }] };
t('another app’s notes: cleaned, newest first, bad rows and links dropped, anything else refused', () => { const c = F.clean(file, 'mandarin'); assert.deepEqual(c.map(x => x.id), ['2026-12-20', '2026-12-19']); assert.equal(c[0].url, ''); assert.equal(c[1].mood, 4); assert.equal(F.clean({ entries: [] }, 'zest'), null); assert.equal(F.clean(null, 'zest'), null); });
t('one timeline with filters; a note carried into a page shows once; an app switched off is out', () => {
  const feeds = { mandarin: { entries: F.clean(file, 'mandarin') } }, pages = [{ id: 'p', date: '2026-12-19', text: 'Long one, and more', src: 'mandarin:2026-12-19', people: ['Omar'], places: [], tags: [], mood: 5, createdAt: 1 }];
  const n = F.items(feeds, [], { p: pages[0] }); assert.deepEqual(n.map(x => x.id), ['2026-12-20']); assert.equal(F.items(feeds, ['mandarin']).length, 0); assert.equal(F.items(feeds).length, 2);
  const tl = (f, notes = F.items(feeds)) => F.timeline(pages, notes, f, e => e.text).map(r => r.kind + r.date.slice(8)); assert.deepEqual(tl({}), ['note20', 'page19', 'note19']); assert.deepEqual(tl({ app: 'citrus' }), ['page19']); assert.deepEqual(tl({ person: 'Lina Alpha' }), ['note19']); assert.deepEqual(tl({ place: 'LPV' }), ['note20']); assert.deepEqual(tl({ mood: 5 }), ['page19']); assert.deepEqual(tl({ q: 'quiet' }), ['note20']); assert.deepEqual(tl({ month: '2026-11' }), []);
});
t('the export holds your pages and the notes, whole', () => { const long = 'word '.repeat(20000).trim(), s = J.saveEntry(base(), { date: '2026-12-18', text: long }); const md = J.toMarkdown(s, { notes: F.clean(file, 'mandarin') }); assert.ok(md.includes(long)); assert.ok(md.includes('Quiet') && md.includes('Opus')); });
console.log(fails ? `${fails} FAILED` : 'journal: all passed'); process.exit(fails ? 1 : 0);
