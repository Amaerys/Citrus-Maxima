// Notes from your other apps, beside your own pages (pure). Every app that has notes writes one small file in its own Drive folder,
// journal.json; Citrus only reads it. The note keeps living in its app: change or delete it there and it follows here.
// { app, kind: 'journal-feed', contract: 1, updatedAt, entries: [{ id, date, at, title, text, mood 1–5, stars 0.5–5, people[], with[], place, url }] }
// people: named in the note. with: who was on that shift with you (Opus). Nothing here is ever sent anywhere else.
import { shortName } from '../places.js';
export const FEED_FILE = 'journal.json';
export const FEED_APPS = [['mandarin', 'Opus', 'castle', 'shift notes'], ['sudachi', 'MyLibrary', 'books', 'what you thought of it'], ['orange', 'SinSet', 'dumbbell', 'workout notes'], ['zest', 'Zest', 'lemon', 'cooking notes'], ['clementine', 'Sudachi', 'hug', 'outings']];
export const appName = (id) => FEED_APPS.find(a => a[0] === id)?.[1] || id;
export const appIcon = (id) => FEED_APPS.find(a => a[0] === id)?.[2] || 'dot';
const str = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').slice(0, n), names = (v) => [...new Set((Array.isArray(v) ? v : []).slice(0, 30).map(x => str(x, 80).trim()).filter(Boolean))];
const DAY = /^\d{4}-\d\d-\d\d$/;
const link = (u) => { try { const x = new URL(String(u)); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
/** An app's file → its clean notes, newest first; null when it is not one. */
export function clean(raw, app) {
  if (!raw || typeof raw !== 'object' || raw.kind !== 'journal-feed' || !Array.isArray(raw.entries)) return null;
  const seen = new Set(), out = [];
  for (const e of raw.entries.slice(0, 5000)) {
    if (!e || typeof e !== 'object' || !DAY.test(e.date || '')) continue; const id = str(e.id, 120), text = str(e.text, 200000).trim(), title = str(e.title, 200).trim(); if (!id || seen.has(id) || (!text && !title)) continue; seen.add(id);
    const mood = Math.round(+e.mood), stars = Math.round(+e.stars * 2) / 2;
    out.push({ app, id, ref: `${app}:${id}`, date: e.date, at: +e.at || 0, title, text, mood: mood >= 1 && mood <= 5 ? mood : 0, stars: stars > 0 && stars <= 5 ? stars : 0, people: names(e.people), with: names(e.with), place: str(e.place, 60).trim(), url: link(e.url) });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
}
const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
/** Every note of the apps that are switched on. A shift note you carried into a page of your own is shown once, as your page. */
export function items(feeds, off = [], journal = {}) {
  const own = new Map(); for (const e of Object.values(journal || {})) if (e?.src) own.set(e.src, flat([e.text, ...Object.values(e.answers || {}).flat()].join(' ')));
  return Object.entries(feeds || {}).filter(([a]) => !off.includes(a)).flatMap(([, f]) => (Array.isArray(f?.entries) ? f.entries : [])).filter(x => !(own.has(x.ref) && own.get(x.ref).includes(flat(x.text))));
}
export const onDay = (list, key) => list.filter(x => x.date === key);

// ───────── one timeline: your pages and the notes, with the same filters
/** Where a page or note was: the place of a shift under the name Opus uses, whichever way an older page wrote it. */
const placesOf = (e) => [...(e.places || []), e.shift?.place && shortName(e.shift.place), e.place && (e.app === 'mandarin' ? shortName(e.place) : e.place)].filter(Boolean);
const low = (x) => String(x || '').toLowerCase();
/** row: { kind: 'page' | 'note', date, sort, e }. f: { app ('' all, 'citrus' your pages), person, place, mood, month, q, tag } */
export function timeline(pages, notes, f = {}, textOf = () => '') {
  const placeOf = placesOf, words = low(f.q).split(/\s+/).filter(Boolean);
  const ok = (e, txt) => (!f.person || [...(e.people || []), ...(e.with || []), ...(e.shift?.with || [])].some(p => low(p) === low(f.person))) && (!f.place || placeOf(e).some(p => low(p) === low(f.place))) && (!f.mood || e.mood === +f.mood)
    && (!f.month || e.date.startsWith(f.month)) && (!f.tag || (e.tags || []).includes(f.tag)) && words.every(w => /^#./.test(w) ? (e.tags || []).includes(w.slice(1)) : /^@./.test(w) ? (e.people || []).some(p => low(p).replace(/\s/g, '_').includes(w.slice(1))) : /^\+./.test(w) ? placeOf(e).some(p => low(p).replace(/\s/g, '_').startsWith(w.slice(1))) : txt.includes(w));
  const rows = [];
  if (!f.app || f.app === 'citrus') for (const e of pages) if (ok(e, low(`${textOf(e)} ${(e.people || []).join(' ')} ${e.shift?.place || ''}`))) rows.push({ kind: 'page', date: e.date, sort: e.createdAt || 0, e });
  if (f.app !== 'citrus') for (const e of notes) if ((!f.app || f.app === e.app) && ok(e, low(`${e.title} ${e.text} ${e.people.join(' ')} ${e.place} ${appName(e.app)}`))) rows.push({ kind: 'note', date: e.date, sort: e.at || 0, e });
  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.sort - a.sort);
}
/** What the filters can hold: [{name, n}] of people, places, moods and months, most used first (months newest first). */
export function choices(pages, notes) {
  const c = { people: new Map(), places: new Map(), moods: new Map(), months: new Map(), apps: new Map() }, add = (m, k) => { if (k) m.set(k, (m.get(k) || 0) + 1); };
  for (const e of [...pages, ...notes]) { for (const p of new Set([...(e.people || []), ...(e.with || []), ...(e.shift?.with || [])])) add(c.people, p); for (const p of new Set(placesOf(e))) add(c.places, p); if (e.mood) add(c.moods, e.mood); add(c.months, e.date.slice(0, 7)); add(c.apps, e.app || 'citrus'); }
  const top = (m) => [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || String(a.name).localeCompare(String(b.name)));
  return { people: top(c.people), places: top(c.places), moods: [...c.moods].sort((a, b) => b[0] - a[0]).map(([name, n]) => ({ name, n })), months: [...c.months].sort((a, b) => b[0].localeCompare(a[0])).map(([name, n]) => ({ name, n })), apps: top(c.apps) };
}
