// Only important notifications (owner, 15/12/2026): the morning brief before a shift (08:00 on a day off) and a block about to
// start. They fire while Citrus is open or in the background on this device; accepted blocks also carry a Google Calendar
// reminder, which works when Citrus is closed. Each fires once (remembered on the device).
import { keyOf, hm } from './util.js';
import * as ST from './store.js';
import * as SH from './shifts.js';
import { shiftTitle } from './places.js';
const FIRED = 'citrus.notified';
const fired = () => { try { return JSON.parse(localStorage.getItem(FIRED) || '{}'); } catch { return {}; } };
function mark(k) { const f = fired(), cut = Date.now() - 3 * 864e5; for (const [x, t] of Object.entries(f)) if (t < cut) delete f[x]; f[k] = Date.now(); try { localStorage.setItem(FIRED, JSON.stringify(f)); } catch {} }
/** What is due to be shown in the next minute: [{key, title, body, at}] (pure; `now` and the inputs decide). */
export function due({ s, model, blocks, briefLines, now = new Date() }) {
  if (!ST.setting(s, 'notify')) return [];
  const k = keyOf(now), m = now.getHours() * 60 + now.getMinutes(), out = [], d = SH.dayOf(model, k);
  const briefAt = d.kind === 'work' && d.start != null ? Math.max(0, d.start - ST.setting(s, 'briefAt')) : 480;
  if (m >= briefAt && m < briefAt + 90) out.push({ key: `brief-${k}`, title: d.kind === 'work' ? `${shiftTitle(d)} ${hm(d.start)}–${hm(d.end)}` : 'Good morning', body: briefLines.slice(0, 4).join('\n') || 'Your day in Citrus.' });
  for (const b of blocks.filter((x) => x.date === k && x.status === 'accepted')) if (m >= b.start - 5 && m < b.start + 2) out.push({ key: `blk-${b.id}`, title: `${b.title} at ${hm(b.start)}`, body: `${b.end - b.start} min planned` });
  const f = fired(); return out.filter((n) => !f[n.key]);
}
export async function show(list) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.getRegistration?.().catch(() => null);
  for (const n of list) { mark(n.key); try { if (reg?.showNotification) await reg.showNotification(n.title, { body: n.body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: n.key }); else new Notification(n.title, { body: n.body, icon: 'icons/icon-192.png' }); } catch {} }
}
