// Weekly reviews from the Claude loop (claude/claude-loop.md, Orange first, 24/11/2026): a scheduled Claude task reads an app's weekly
// packet and writes <app>-review-<weekStart>.json into that app's claude/ folder. Citrus gathers the newest one per app so "Across your
// apps" shows every app's week in one place: score, headline, next week's focus and anything that needs you. Pure, no DOM.
// The review is outside input: every field is cut to the app's own limits, text stays text, nothing in it is ever acted on.
const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : '');
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const NAME = /^([a-z][a-z0-9-]{1,20})-review-(\d{4}-\d{2}-\d{2})(?:-(\d{1,2}))?\.json$/;
/** "orange-review-2026-11-20-2.json" → { app: 'orange', week: '2026-11-20', n: 2 } or null. */
export function parseName(name) { const m = NAME.exec(String(name || '')); return m ? { app: m[1], week: m[2], n: +(m[3] || 1) } : null; }
/** From a Drive listing, the one file to read per app: the latest week, and its latest correction (-2, -3…). */
export function pickNewest(files) {
  const best = {};
  for (const f of files || []) { const p = parseName(f.name); if (!p) continue; const b = best[p.app]; if (!b || p.week > b.week || (p.week === b.week && p.n > b.n)) best[p.app] = { ...p, id: f.id, modifiedTime: f.modifiedTime || '' }; }
  return best;
}
/** A review file → the small part Citrus keeps, or null when it isn't one. */
export function clean(raw, app) {
  if (!raw || typeof raw !== 'object' || raw.schema !== 1) return null;
  const week = raw.week && DATE.test(raw.week.start || '') ? { start: raw.week.start, end: DATE.test(raw.week.end || '') ? raw.week.end : '' } : null;
  const headline = str(raw.headline, 240); if (!week || !headline) return null;
  const sv = raw.score && Number.isFinite(+raw.score.value) ? Math.max(0, Math.min(100, Math.round(+raw.score.value))) : null;
  const list = (v, n, len) => (Array.isArray(v) ? v : []).map(x => str(x, len)).filter(Boolean).slice(0, n);
  return {
    app: str(raw.app, 21) === app ? app : app, kind: raw.kind === 'month' ? 'month' : 'week', week, headline,
    score: sv == null ? null : { value: sv, why: str(raw.score.why, 200) },
    focus: list(raw.focus, 3, 200), needsYou: list(raw.needsYou, 6, 240),
    shipped: (Array.isArray(raw.shipped) ? raw.shipped : []).filter(x => x && /^\d+\.\d+\.\d+$/.test(x.version || '')).slice(0, 6).map(x => ({ version: x.version, what: str(x.what, 160) })),
    writtenAt: str(raw.writtenAt, 30),
  };
}
const KEY = 'citrus.reviews.v1';
/** Kept on this device only (reviews already live on Drive; nothing to merge): { app: { ...clean, id, modifiedTime } }. */
export function load() { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
export function save(all) { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {} }
/** Reviews worth showing: written in the last 15 days, newest week first. */
export function current(all, now = new Date()) {
  const cut = new Date(now.getTime() - 15 * 864e5).toISOString().slice(0, 10);
  return Object.values(all || {}).filter(r => r && r.week && (r.week.end || r.week.start) >= cut).sort((a, b) => b.week.start.localeCompare(a.week.start) || a.app.localeCompare(b.app));
}
/** One sync: list, read only the files that changed since last time, keep the rest. G = { listReviews, readJsonById }. */
export async function refresh(G, prev = load()) {
  const want = pickNewest(await G.listReviews()), next = {};
  for (const [app, f] of Object.entries(want)) {
    const old = prev[app];
    if (old && old.id === f.id && old.modifiedTime === f.modifiedTime) { next[app] = old; continue; }
    try { const r = clean(await G.readJsonById(f.id), app); if (r) next[app] = { ...r, id: f.id, modifiedTime: f.modifiedTime }; else if (old) next[app] = old; } catch { if (old) next[app] = old; }
  }
  save(next); return next;
}
