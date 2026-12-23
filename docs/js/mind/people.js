// People in the journal (pure): writing "@Name_Surname" in one tap, who a half-typed "@sa" may be, and the small facts you keep about
// someone ("likes tea"). A fact is only ever something you typed and tapped to keep. Citrus never guesses who a name is.
// Facts live in Mind (state.facts, merged like every other record) and are written to people-facts.json in the Citrus folder,
// which Sudachi and Opus read: the person and the fact, never the page it came from, its mood or its words.
import { uid, keyOf } from './util.js';

export const PERSON_SRC = String.raw`(^|[\s(])@([\p{L}][\p{L}\p{N}_.-]{0,80})`;
const PERSON = () => new RegExp(PERSON_SRC, 'gu');
const clean = (v, n = 80) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
/** "Dr. SARA  ALI - TL" → "Sara Ali": a rota name as you would write it. */
export function plainName(n) {
  const t = clean(n).replace(/^dr\.?\s+/i, '').replace(/\s+-\s+.*$/, '').trim();
  return t && t === t.toUpperCase() && /[A-Z]{2}/.test(t) ? t.toLowerCase().replace(/(^|[\s'’-])\p{L}/gu, (c) => c.toUpperCase()) : t;
}
/** The word that goes in the text for a name: "Sara Ali" → "Sara_Ali" (read back with the spaces). */
export const handle = (n) => plainName(n).replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '_').replace(/^[^\p{L}]+/u, '');
export const nameOf = (h) => String(h || '').replace(/^@/, '').replace(/_/g, ' ').replace(/[ ._-]+$/, '');
export const nk = (n) => plainName(nameOf(n)).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
/** First and last name, unless two people of the list would then read the same. list: [{name}] */
export function shortName(name, list = []) {
  const full = plainName(name), w = full.split(' '); if (w.length < 3) return full;
  const s = `${w[0]} ${w[w.length - 1]}`, twins = list.filter(p => { const x = plainName(p.name).split(' '); return x.length > 1 && nk(`${x[0]} ${x[x.length - 1]}`) === nk(s); });
  return new Set(twins.map(p => nk(p.name))).size > 1 ? full : s;
}
/** The "@…" being typed at the caret: { q, from } or null. */
export function typing(text, caret) { const m = /(^|[\s(])@([\p{L}\p{N}_-]{0,40})$/u.exec(String(text).slice(0, caret)); return m ? { q: m[2], from: caret - m[2].length - 1 } : null; }
/** Names for a half-typed "@sa": every typed word starts a word of the name. `groups`: lists of names, the likeliest first. */
export function suggest(q, groups, n = 6) {
  const want = nk(q).split(/[\s_]+/).filter(Boolean), seen = new Set(), out = [];
  for (const g of groups) for (const name of g) { const k = nk(name); if (!k || seen.has(k)) continue; seen.add(k); const w = k.split(/[\s-]+/); if (want.every(x => w.some(y => y.startsWith(x)))) out.push(name); if (out.length >= n) return out; }
  return out;
}
/** Put "@Name_Surname " into a text at the caret, replacing what was typed after an "@". → { text, caret } */
export function insert(text, caret, name) {
  const t = String(text), ty = typing(t, caret), a = ty ? ty.from : caret, before = t.slice(0, a), after = t.slice(caret), pad = before && !/[\s(]$/.test(before) ? ' ' : '';
  const put = `${pad}@${handle(name)}${/^[\s.,;:!?)]/.test(after) ? '' : ' '}`; return { text: before + put + after, caret: before.length + put.length };
}
/** "(…)" written after an @person on the same line: [{ name, text }]. Only offered; nothing is kept without a tap. */
export function brackets(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    const who = [...line.matchAll(PERSON())].map(m => ({ i: m.index + m[1].length, name: nameOf(m[2]) }));
    if (who.length) for (const m of line.matchAll(/\(([^()]{2,300})\)/g)) { const w = who.filter(x => x.i < m.index).pop(), t = clean(m[1], 300); if (w && t && !/^[@#+]\S+$/.test(t)) out.push({ name: w.name, text: t }); }
  }
  return out;
}

// ───────── facts
const rec = (o) => Object.values(o || {});
export const factsList = (s) => rec(s.facts).filter(f => f && f.name && f.text).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || 0) - (a.at || 0));
export const factsOf = (s, name) => { const k = nk(name); return factsList(s).filter(f => nk(f.name) === k); };
export const hasFact = (s, name, text) => factsOf(s, name).some(f => clean(f.text, 300).toLowerCase() === clean(text, 300).toLowerCase());
/** Keep a fact (new or edited). key: the person's rota key when the name is exactly one person of the rota. */
export function saveFact(s, f) {
  const name = clean(plainName(nameOf(f.name))), text = clean(f.text, 300); if (!name || !text || (!f.id && hasFact(s, name, text))) return s;
  const id = f.id || uid(), cur = s.facts?.[id] || {};
  return { ...s, facts: { ...s.facts, [id]: { ...cur, id, name, key: f.key ?? cur.key ?? '', text, date: f.date || cur.date || keyOf(new Date()), at: Date.now() } } };
}
export function deleteFact(s, id) { const facts = { ...s.facts }; delete facts[id]; return { ...s, facts, deleted: { ...(s.deleted || {}), [`fact:${id}`]: Date.now() } }; }
/** Two names, one person: every "@Old_Name" in the journal and every fact moves to the new name. */
export function mergeName(s, from, to) {
  const k = nk(from), h = handle(to), name = plainName(nameOf(to)); if (!k || !h || k === nk(to)) return s;
  const swap = (t) => String(t).replace(PERSON(), (m, pre, w) => { const tail = /[._-]*$/.exec(w)[0]; return nk(w.slice(0, w.length - tail.length)) === k ? `${pre}@${h}${tail}` : m; });
  const deep = (v) => (typeof v === 'string' ? swap(v) : Array.isArray(v) ? v.map(deep) : v), now = Date.now(), journal = { ...s.journal }, facts = { ...s.facts };
  for (const [id, e] of Object.entries(journal)) if ((e.people || []).some(p => nk(p) === k)) journal[id] = { ...e, text: swap(e.text || ''), answers: Object.fromEntries(Object.entries(e.answers || {}).map(([a, v]) => [a, deep(v)])), people: [...new Set(e.people.map(p => (nk(p) === k ? name : p)))], at: now };
  for (const [id, f] of Object.entries(facts)) if (nk(f.name) === k) facts[id] = { ...f, name, key: '', at: now };
  return { ...s, journal, facts };
}
export const FACTS_FILE = 'people-facts.json';
/** What the other apps read. `deleted` lists what you removed, so they drop it too (and drop nothing just because a file is short). */
export function factsFile(s, now = new Date()) {
  return { app: 'citrus', kind: 'people-facts', contract: 1, updatedAt: now.toISOString(), facts: factsList(s).map(({ id, name, key, text, date, at }) => ({ id, name, ...(key ? { key } : {}), text, date, at })),
    deleted: Object.keys(s.deleted || {}).filter(k => k.startsWith('fact:') && !s.facts?.[k.slice(5)]).map(k => k.slice(5)).slice(-500) };
}
