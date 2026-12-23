// The parts of the writing sheet that know your shifts and your people: the shift line on top, the bar of names under the page
// (who was on with you, or who a half-typed "@sa" may be), the offer to keep "(…)" as a small fact, and the pages that arrive from
// another app (a shift note from Opus) until they are saved. DOM; the rules live in people.js.
import { ico, art } from '../icons.js';
import { h, toast } from './util.js';
import * as P from './people.js';
import { S } from './bits.js';
import { ctx } from './bits.js';
import { placeIcon, shortName } from '../places.js';

/** "UPV · Night · 21–09" */
export const shiftWords = (c) => (c ? [shortName(c.place), c.part, c.hours].filter(Boolean).join(' · ') : '');
const names = (l) => l.map(n => P.shortName(n, l.map(name => ({ name }))));
/** What a page keeps of its shift, so an old page still says it when the rota is long gone. */
export function shiftNote(date) { const c = ctx.shift(date); return c ? { place: c.place, part: c.part, hours: c.hours, with: names(c.with) } : null; }
const pic = (c) => placeIcon(c.pic || { place: c.place, overtime: true }, 18);
export const shiftLine = (c) => (c ? h('div', { class: 'shift-line' }, h('b', {}, pic(c), shortName(c.place)), h('span', {}, [c.part, c.hours].filter(Boolean).join(' · ')), c.with?.length ? h('span', { class: 'dim' }, `with ${c.with.length > 3 ? `${c.with.slice(0, 3).join(', ')} +${c.with.length - 3}` : c.with.join(', ')}`) : null) : null);

/** Everyone a page may name, the likeliest first: on with you that day, already in your pages and facts, then the rota. */
function groups(card) {
  const s = S(), used = new Map(); for (const e of Object.values(s.journal || {})) for (const p of e.people || []) used.set(p, (used.get(p) || 0) + 1);
  const known = [...new Set([...[...used].sort((a, b) => b[1] - a[1]).map(x => x[0]), ...P.factsList(s).map(f => f.name)])], rota = ctx.rosterNames();
  return [card?.with || [], known, rota.map(n => P.shortName(n, rota.map(name => ({ name }))))];
}
/** The bar under a page. ta: the textarea. card: shiftNote(date). facts: [{name, text}] collected here, kept when the page is saved. */
export function whoBar(ta, card, facts) {
  const all = groups(card), box = h('div', { class: 'who-bar', 'aria-live': 'off' }), keep = h('div', { class: 'fact-offers' });
  const put = (name) => { const r = P.insert(ta.value, ta.selectionStart ?? ta.value.length, name); ta.value = r.text; ta.focus(); ta.setSelectionRange(r.caret, r.caret); ta.dispatchEvent(new Event('input', { bubbles: true })); };
  const chip = (name) => h('button', { type: 'button', class: 'chip who-chip', onPointerdown: (e) => e.preventDefault(), onClick: () => put(name) }, `@${name}`);   // the phone's keyboard stays up
  try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch {}   // a name tapped before the page is touched goes to its end, not its start
  let last = '';
  const paint = () => {
    const ty = P.typing(ta.value, ta.selectionStart ?? ta.value.length), list = ty ? P.suggest(ty.q, all) : (card?.with || []).slice(0, 12), sig = `${ty ? 'q' : 'w'}|${list.join('|')}`;
    if (sig !== last) { last = sig; box.replaceChildren(...(list.length ? [h('span', { class: 'tiny dim' }, ty ? 'Who?' : 'On with you'), ...list.map(chip)] : ty?.q ? [h('span', { class: 'tiny dim' }, `New name: ${P.nameOf(ty.q)}`)] : [])); }
    const s = S(), offers = P.brackets(ta.value).filter(o => !P.hasFact(s, o.name, o.text)).slice(-4), on = (o) => facts.some(f => P.nk(f.name) === P.nk(o.name) && f.text === o.text);
    for (const f of [...facts]) if (!offers.some(o => o.text === f.text && P.nk(o.name) === P.nk(f.name))) facts.splice(facts.indexOf(f), 1);   // the words changed: so did the offer
    keep.replaceChildren(...offers.map(o => h('button', { type: 'button', class: `fact-offer ${on(o) ? 'on' : ''}`, 'aria-pressed': String(on(o)), onPointerdown: (e) => e.preventDefault(), onClick: () => { if (on(o)) facts.splice(facts.findIndex(f => f.text === o.text), 1); else facts.push(o); paint(); } }, h('i', { 'aria-hidden': 'true' }, ico(on(o) ? 'check' : 'plus', 16)), h('span', {}, on(o) ? 'Kept about ' : 'Keep about ', h('b', {}, o.name), `: ${o.text}`))));
  };
  for (const ev of ['input', 'keyup', 'click', 'focus']) ta.addEventListener(ev, paint);
  paint(); return h('div', {}, box, keep);
}
/** The person's rota key, only when the name is exactly one person of the rota. */
export function keyFor(name) { const hit = ctx.roster().filter(p => { const k = P.nk(name); return P.nk(p.name) === k || P.nk(P.shortName(p.name, ctx.roster())) === k; }); return hit.length === 1 ? hit[0].key : ''; }

// ───────── pages that arrive from another app. They wait here (this device) until saved or dropped, so nothing typed is lost to a lock, a
// closed tab or a missing sign-in. The words travel behind the # of the link, which browsers never send to a server.
const KEY = 'citrus.mind.arrived';
const read = () => { try { const j = JSON.parse(localStorage.getItem(KEY) || '{}'); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; } catch { return {}; } };
const write = (o) => { try { Object.keys(o).length ? localStorage.setItem(KEY, JSON.stringify(o)) : localStorage.removeItem(KEY); return true; } catch { toast('This device is full: copy your page before you leave it', 'err'); return false; } };
export const arrived = () => Object.entries(read()).filter(([, v]) => v && /^\d{4}-\d\d-\d\d$/.test(v.date || '')).map(([src, v]) => ({ src, ...v })).sort((a, b) => (b.at || 0) - (a.at || 0));
export const setArrived = (src, v) => { const o = read(); if (v) o[src] = { ...o[src], ...v, at: Date.now() }; else delete o[src]; return write(o); };
const unb64 = (t) => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
/** Read ?date=…&from=… and #page=<base64url JSON {text, mood}> of a "Write in journal" link → { src, date, text, mood } or null. */
export function takeLink(q, hash) {
  const date = q.get('date') || '', from = (q.get('from') || '').toLowerCase().replace(/[^a-z]/g, ''); if (!/^\d{4}-\d\d-\d\d$/.test(date) || isNaN(new Date(`${date}T12:00:00`))) return null;
  let p = {}; const m = /[#&]page=([\w-]+)/.exec(hash || ''); if (m) try { p = JSON.parse(unb64(m[1])) || {}; } catch { p = {}; }
  const mood = Math.round(+p.mood); return { src: from ? `${from}:${date}` : '', date, text: typeof p.text === 'string' ? p.text : '', mood: mood >= 1 && mood <= 5 ? mood : 0 };
}
