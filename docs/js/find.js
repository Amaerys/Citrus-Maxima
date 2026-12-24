// One search over all your apps (3.5). Citrus keeps a small list of names on this device: what each app has on your Drive (a title, a day,
// a few words), your own pages, notes and tasks, your shifts and the people on the rota. No phone numbers, no pay, nothing about
// patients (Dragonfruit is never read), and the journal only while it is open. The list is made again only when an app's file changed. Pure.
import { plain, when } from './parse.js';
import { keyOf, fromKey, addDays, isKey, str } from './util.js';
import { appUrl } from './registry.js';

const vals = (m) => (m && typeof m === 'object' ? Object.values(m).filter((x) => x && typeof x === 'object') : []);
const s = (v, n = 90) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, n) : '');
const day = (v) => (isKey(v) ? v : '');
const r = (k, id, t, o = {}) => ({ k, id: s(id, 80), t: s(t), ...(o.s ? { s: s(o.s, 110) } : {}), ...(o.d ? { d: o.d } : {}), ...(o.x ? { x: s(o.x, 200) } : {}) });
/** App data → rows { k, id, t, s?, d?, x? }: kind, record id, title, line under it, day, more words to find it by. */
export const READ = {
  clementine(d) {   // Sudachi
    const f = d.friends || {}, name = (id) => (f[id]?.nick || f[id]?.name || (String(id).startsWith('p:') ? String(id).slice(2) : '')), who = (l) => (Array.isArray(l) ? l : []).map(name).filter(Boolean).join(', ');
    return [...vals(f).map((p) => r('person', p.id, p.name, { s: p.nick && p.nick !== p.name ? p.nick : '', x: `${p.nick || ''} ${p.circle || ''}` })), ...vals(d.contacts).map((c) => r('contact', c.key, c.name, { s: c.note })),
      ...vals(d.outings).map((o) => r('outing', o.id, [o.what || 'Outing', who(o.who)].filter(Boolean).join(' with '), { s: o.where, d: day(o.date), x: o.notes })), ...vals(d.wishlist).filter((w) => !w.done).map((w) => r('wish', w.id, w.name, { s: [w.kind, w.city].filter(Boolean).join(', '), x: `${w.note || ''} ${who(w.with)}` })),
      ...vals(d.recs).map((x) => r('rec', x.id, x.title, { s: `${name(x.who) ? `from ${name(x.who)}` : ''}`, x: x.kind })), ...vals(d.asks).filter((a) => !a.done).map((a) => r('ask', a.id, a.text, { s: name(a.who), d: day(a.due) })), ...vals(d.groups).map((g) => r('group', g.id, g.name, { s: who(g.members) }))];
  },
  calamansi(d) { return [...vals(d.chores).map((c) => r('chore', c.id, c.title, { s: c.lastDone ? `last done ${dm(c.lastDone)}` : '' })), ...vals(d.bills).map((b) => r('bill', b.id, b.title, { d: day(b.due), s: b.amount ? `${b.amount} SAR` : '', x: b.note })), ...vals(d.supplies).map((x) => r('supply', x.id, x.name, { s: x.level && x.level !== 'ok' ? (x.level === 'low' ? 'running low' : 'out') : '' })), ...vals(d.things || d.devices).map((x) => r('thing', x.id, x.name || x.title, { s: [x.room, x.brand, x.model].filter(Boolean).join(', '), x: `${x.where || ''} ${x.serial || ''} ${x.note || ''}` })), ...vals(d.repairs).map((x) => r('repair', x.id, x.title, { s: x.status === 'done' ? 'fixed' : 'open', d: day(x.date), x: x.note }))]; },
  zest(d) {
    const R = d.recipes || {}; return [...vals(R).map((x) => r('recipe', x.id, x.title, { s: [x.mins ? `${x.mins} min` : '', x.kcal ? `${x.kcal} kcal` : ''].filter(Boolean).join(', '), x: [...(Array.isArray(x.tags) ? x.tags : []), ...(Array.isArray(x.ingredients) ? x.ingredients.map((i) => i?.item) : [])].filter(Boolean).join(' ') })),
      ...vals(d.meals).slice(-250).map((m) => r('meal', m.id, m.text || R[m.recipeId]?.title || 'Meal', { s: m.slot, d: day(m.date) })), ...vals(d.pantry).map((p) => r('food', p.id, p.name, { s: `in the ${s(p.where, 12) || 'kitchen'}`, d: day(p.expires) })), ...vals(d.shopping).filter((x) => !x.done).map((x) => r('shop', x.id, x.name, { s: 'on the shopping list' }))];
  },
  sudachi(d) { return vals(d.media).map((m) => r('title', m.id, m.title, { s: [m.kind, m.creator, { doing: 'on it now', done: 'finished', planned: 'on the list', plan: 'on the list', want: 'on the list' }[m.status]].filter(Boolean).join(', '), d: day(m.finishedAt), x: `${s(m.orig)} ${s(m.en)} ${(Array.isArray(m.genres) ? m.genres : []).join(' ')} ${s(m.review, 80)}` })); },
  autolime(d) {
    const shops = d.workshops || {}, out = vals(shops).map((w) => r('workshop', w.id, w.name, { s: w.area }));
    for (const c of vals(d.cars)) { out.push(r('car', c.id, c.name)); for (const l of vals(c.log).slice(-200)) out.push(r('service', l.id || l.date, l.title || l.what || (Array.isArray(l.items) ? l.items.map((i) => i?.title || i?.item || i).filter((x) => typeof x === 'string').join(', ') : '') || 'Service', { d: day(l.date), s: shops[l.shop]?.name || l.shopName || l.place })); for (const f of vals(c.fuel).slice(-120)) out.push(r('fuel', f.id || f.date, 'Fuel', { d: day(f.date), s: f.sar || f.cost ? `${f.sar || f.cost} SAR` : '' })); }
    return out;
  },
};
const dm = (k) => (isKey(k) ? `${k.slice(8)}/${k.slice(5, 7)}/${k.slice(0, 4)}` : '');
export const INDEXED = Object.keys(READ);
export function rows(app, data) { try { return (READ[app]?.(data) || []).filter((x) => x.t && x.id).slice(0, 4000); } catch { return []; } }

// where a hit opens
const OPENS = { sudachi: ['title'], clementine: ['outing'], zest: ['meal'] };   // what opens by itself in versions that do not say so (`extra.opens`)
const TAB = { person: 'people', contact: 'people', group: 'people', outing: 'log', wish: 'find', rec: 'people', ask: 'people', chore: 'chores', bill: 'bills', supply: 'supplies', thing: 'flat', repair: 'flat', recipe: 'recipes', meal: 'plan', food: 'fridge', shop: 'shop', service: 'log', fuel: 'dash', workshop: 'service', car: 'dash' };
export function hitUrl(h, statuses) {
  const base = appUrl(h.a, statuses?.[h.a]); if (!base) return ''; const o = statuses?.[h.a]?.extra?.opens, can = Array.isArray(o) ? o : OPENS[h.a] || [];
  return can.includes(h.k) ? `${base}?do=open&id=${encodeURIComponent(h.id)}&from=citrus` : `${base}${TAB[h.k] ? `?do=${TAB[h.k]}&from=citrus` : '?from=citrus'}`;
}
export const KIND = { person: 'person', contact: 'colleague', outing: 'outing', wish: 'to try', rec: 'recommended', ask: 'to ask', group: 'group', chore: 'chore', bill: 'bill', supply: 'supply', thing: 'in the flat', repair: 'repair', recipe: 'recipe', meal: 'meal', food: 'food', shop: 'shopping', title: 'library', workshop: 'workshop', car: 'car', service: 'car log', fuel: 'fuel', date: 'date', note: 'note', page: 'journal', task: 'task', habit: 'habit', aim: 'aim', goal: 'goal', money: 'money', box: 'typed', deck: 'deck', app: 'app', do: 'shortcut', shift: 'shift', rota: 'on the rota', feed: 'note' };

// ── matching: every word you type has to be somewhere; the start of the title counts most, one slip of the finger is forgiven
function near(a, b) {   // one letter wrong, missing, extra or swapped
  if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, miss = 0;
  while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++miss > 1) return false; if (a[i + 1] === b[j] && a[i] === b[j + 1]) { i += 2; j += 2; } else if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } }
  return miss + (a.length - i) + (b.length - j) <= 1;
}
const WEIGHT = { person: 14, app: 12, task: 8, note: 8, title: 7, recipe: 7, contact: 6, bill: 6, chore: 6, aim: 6, habit: 6, do: 5, date: 5, rota: 3, page: 4, outing: 2, meal: -3, food: 1, fuel: -6, feed: 0 };
export function score(row, words, now = new Date()) {
  const t = row._t ??= plain(row.t), x = row._x ??= plain(`${row.s || ''} ${row.x || ''} ${KIND[row.k] || ''} ${row.d ? dm(row.d) : ''}`), tw = row._w ??= t.split(' '); let n = 0;
  for (const w of words) {
    if (t.startsWith(w)) n += 30; else if (tw.some((y) => y.startsWith(w))) n += 22; else if (w.length > 2 && t.includes(w)) n += 12; else if (x.split(' ').some((y) => y.startsWith(w))) n += 8; else if (w.length > 4 && tw.some((y) => near(w, y.slice(0, Math.max(w.length, y.length > w.length + 1 ? w.length : y.length))))) n += 9; else return 0;
  }
  if (t === words.join(' ')) n += 25; n += WEIGHT[row.k] || 0;
  if (row.d) { const days = Math.abs((fromKey(row.d) - now) / 864e5); n += days < 8 ? 6 : days < 40 ? 3 : 0; }
  return n;
}
/** The best hits for a query among rows. */
export function search(list, q, { limit = 40, now = new Date() } = {}) {
  const words = plain(q).split(' ').filter(Boolean).slice(0, 8); if (!words.length || (words.length === 1 && words[0].length < 2 && !/[\u0600-\u06ff]/.test(words[0]))) return [];
  const out = [], seen = new Set(); for (const row of list) { const v = score(row, words, now); if (v > 0) out.push([v, row]); }
  return out.sort((a, b) => b[0] - a[0] || String(b[1].d || '').localeCompare(String(a[1].d || '')) || a[1].t.localeCompare(b[1].t)).map((x) => x[1]).filter((x) => { const k = `${x.a}|${x.k}|${x.t}|${x.d || ''}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, limit);
}
/** A day in the words ("friday", "25/12", "tomorrow", "next friday")? Only when nothing else was typed but shift, work or plan. */
export function dayIn(q, now = new Date()) { const w = when(String(q), now); if (!w.date) return ''; return /^(|shift|shifts|work|working|plan|my shift|what|am i working|do i work|where am i|free|am i free|on|next)\??$/i.test(w.text.trim()) ? w.date : ''; }
export { addDays, keyOf, str };
