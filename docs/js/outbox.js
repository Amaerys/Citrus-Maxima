// From the one box to the other apps (contract 1, /handover: items travel in outbox.json in Citrus's own folder; the app picks them up,
// keeps them as `cx-<id>` and says so in its status). An item here: { id, to, type, date, time, data, raw, at, s, url?, why?, opened? }.
//   s: 'wait'  typed and saved, not confirmed yet      'done' the app has it        'ask' the app needs a choice from him
//      'no'    the app cannot take it                  'off'  he did it by hand, turned it into a note or took it back
// An item he opened by hand (`opened`) is no longer sent, so it can never be there twice. Pure.
import * as MO from './more.js';
import { appUrl } from './registry.js';
import { keyOf } from './util.js';

export const FILE = 'outbox.json', KEEP = 60 * 864e5;
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => (b % 36).toString(36)).join('') + Date.now().toString(36);
const box = (st) => (st?.extra?.outbox && typeof st.extra.outbox === 'object' ? st.extra.outbox : null);
/** Does this app's version on Drive say that it takes this kind of thing? */
export const accepts = (statuses, to, type) => { const l = box(statuses?.[to])?.accepts; return Array.isArray(l) && l.includes(type); };
/** A shift note typed today carries the time of typing: on a day that two shifts touch (a night that ended, one that starts) Opus then knows which. */
const timeOf = (p, now) => { const d = new Date(now); return p.time || (p.type === 'shift-note' && p.date === keyOf(d) ? d.toTimeString().slice(0, 5) : ''); };
export const make = (p, now = Date.now()) => ({ id: p.id || uid(), to: p.to, type: p.type, date: p.date || '', time: timeOf(p, now), data: p.data || {}, raw: String(p.raw || '').slice(0, 400), at: new Date(now).toISOString(), s: 'wait' });
export const items = (more) => MO.list(more, 'box').sort((a, b) => String(b.at).localeCompare(String(a.at)));
/** What belongs in the file now. */
export function sending(more, statuses, now = Date.now()) { return items(more).filter((x) => x.s === 'wait' && !x.opened && accepts(statuses, x.to, x.type) && now - Date.parse(x.at) < KEEP).reverse(); }
export const file = (more, statuses, now = new Date()) => ({ app: 'citrus', kind: 'outbox', contract: 1, updatedAt: now.toISOString(), items: sending(more, statuses, +now).map(({ id, to, type, at, date, time, data, raw }) => ({ id, to, type, at, date, ...(time ? { time } : {}), data, raw })) });
const link = (u, app) => { try { const x = new URL(String(u || '')), home = appUrl(app); return x.protocol === 'https:' && home && x.origin === new URL(home).origin ? x.href.slice(0, 300) : ''; } catch { return ''; } };
/** 'no' because he removed it over there himself: closed, nothing to bring back to Today. */
const BY_HIM = /^(taken back|set aside|removed|deleted|dropped|left out|undone|not kept)\b/i;
/** Read the apps' answers. The same object comes back when nothing changed. */
export function confirm(more, statuses, now = Date.now()) {
  let m = more;
  for (const x of items(more)) {
    if (x.s === 'done' || x.s === 'off') continue; const t = box(statuses?.[x.to])?.taken?.[x.id]; if (!t || !['done', 'ask', 'no'].includes(t.s)) continue;
    const url = link(t.url, x.to), why = String(t.why || '').slice(0, 120), s = t.s === 'no' && BY_HIM.test(why) ? 'off' : t.s; if (x.s === s && (x.url || '') === url && (x.why || '') === why) continue;
    m = MO.put(m, 'box', { ...x, s, url, why }, now);
  }
  return m;
}
/** Where each item stands: 'sent' (the app takes it by itself), 'hand' (its app cannot yet: he opens it, or it waits), 'opened', 'ask', 'no'. */
export const stand = (x, statuses) => (x.s !== 'wait' ? x.s : x.opened ? 'opened' : accepts(statuses, x.to, x.type) ? 'sent' : 'hand');
/** What needs him, oldest first. */
export const tray = (more, statuses) => items(more).filter((x) => ['hand', 'opened', 'ask', 'no'].includes(stand(x, statuses))).reverse();

const b64 = (o) => { let t = ''; for (const c of new TextEncoder().encode(JSON.stringify(o))) t += String.fromCharCode(c); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
/** The existing form of an app for a kind of thing, for as long as the app cannot take it by itself. */
const FORM = { fuel: 'fill', service: 'log', odo: 'log', 'bill-paid': 'bills', bill: 'bills', 'chore-done': 'chores', supply: 'supplies', meal: 'log', shop: 'shop', outing: 'log', touch: 'call', progress: 'log', finish: 'log', add: 'add', weight: 'checkin', workout: 'train', card: 'capture', 'shift-note': 'log' };
export function openUrl(x, statuses) {
  if (x.url) return x.url; const base = appUrl(x.to); if (!base) return ''; if (x.s === 'ask' && x.to === 'mandarin') return `${base}?do=open&id=cx-${x.id}&from=citrus`;   // Opus shows its question
  if (x.s === 'ask' || x.s === 'no') return `${base}?from=citrus`;
  if (accepts(statuses, x.to, x.type)) return `${base}?do=take&from=citrus#item=${b64({ id: x.id, to: x.to, type: x.type, at: x.at, date: x.date, ...(x.time ? { time: x.time } : {}), data: x.data, raw: x.raw })}`;
  if (x.type === 'add') return `${base}?do=add&title=${encodeURIComponent(x.data.title || '')}&from=citrus`;
  return `${base}?do=${FORM[x.type] || 'log'}${x.type === 'shift-note' && x.date ? `&date=${x.date}` : ''}&from=citrus`;
}
