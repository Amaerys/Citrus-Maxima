// Weekly reviews from the Claude loop (claude/claude-loop.md): <app>-review-<weekStart>[-n].json in each app's claude/ folder.
// Citrus keeps the newest per app on this device and shows score, headline, focus and what needs you. Outside input: cut to limits,
// text stays text, actions are never kept (suggestions are taken inside the app). Pure apart from the cache.
import { str } from './util.js';
import { isRemoved } from './registry.js';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const NAME = /^([a-z][a-z0-9-]{1,20})-review-(\d{4}-\d{2}-\d{2})(?:-(\d{1,2}))?\.json$/;
export function parseName(name) { const m = NAME.exec(String(name || '')); return m ? { app: m[1], week: m[2], n: +(m[3] || 1) } : null; }
export function pickNewest(files) {
  const best = {};
  for (const f of files || []) { const p = parseName(f.name); if (!p || isRemoved(p.app)) continue; const b = best[p.app]; if (!b || p.week > b.week || (p.week === b.week && p.n > b.n)) best[p.app] = { ...p, id: f.id, modifiedTime: f.modifiedTime || '' }; }
  return best;
}
export function clean(raw, app) {
  if (!raw || typeof raw !== 'object' || raw.schema !== 1) return null;
  const week = raw.week && DATE.test(raw.week.start || '') ? { start: raw.week.start, end: DATE.test(raw.week.end || '') ? raw.week.end : '' } : null;
  const headline = str(raw.headline, 240); if (!week || !headline) return null;
  const sv = raw.score && Number.isFinite(+raw.score.value) ? Math.max(0, Math.min(100, Math.round(+raw.score.value))) : null;
  const list = (v, n, len) => (Array.isArray(v) ? v : []).map((x) => str(x, len)).filter(Boolean).slice(0, n);
  return {
    app, kind: raw.kind === 'month' ? 'month' : 'week', week, headline, score: sv == null ? null : { value: sv, why: str(raw.score.why, 200) },
    focus: list(raw.focus, 3, 200), needsYou: list(raw.needsYou, 6, 240),
    shipped: (Array.isArray(raw.shipped) ? raw.shipped : []).filter((x) => x && /^\d+\.\d+\.\d+$/.test(x.version || '')).slice(0, 6).map((x) => ({ version: x.version, what: str(x.what, 160) })),
  };
}
export function current(all, now = new Date()) {
  const cut = new Date(now.getTime() - 15 * 864e5).toISOString().slice(0, 10);
  return Object.values(all || {}).filter((r) => r && r.week && (r.week.end || r.week.start) >= cut && !isRemoved(r.app)).sort((a, b) => b.week.start.localeCompare(a.week.start) || a.app.localeCompare(b.app));
}
/** One pass: list, read only files that changed since last time. G = { listReviews, readJson }. */
export async function refresh(G, prev = {}) {
  const want = pickNewest(await G.listReviews()), next = {};
  for (const [app, f] of Object.entries(want)) {
    const old = prev[app];
    if (old && old.id === f.id && old.modifiedTime === f.modifiedTime) { next[app] = old; continue; }
    try { const r = clean(await G.readJson(f.id), app); if (r) next[app] = { ...r, id: f.id, modifiedTime: f.modifiedTime }; else if (old) next[app] = old; } catch { if (old) next[app] = old; }
  }
  return next;
}
