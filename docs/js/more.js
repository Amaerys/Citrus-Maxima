// Citrus's second file (3.5): what the newer screens keep. It is a file of its own, citrus-more.json beside citrus-state.json, because
// a Citrus older than 3.5 on another device drops lists it does not know when it merges the first one.
//   box:   what you typed in the one box and where it is on its way (outbox.js)
//   money: dates and amounts you typed yourself      papers: the steps on the road to Germany
//   days:  a day you wanted lighter or fuller         road:   how far your German was, day by day
// Same rules as store.js: every record has `id` and `u` (when it changed), the newest wins, a deletion leaves a tombstone, and a merge
// gives the same result in either order. A list this version does not know is kept as it is.
export const KEY = 'citrus.more.v1', FILE = 'citrus-more.json';
const MAPS = ['box', 'money', 'papers', 'days', 'road'];
const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
export const blank = () => ({ v: 1, app: 'citrus-more', maps: Object.fromEntries(MAPS.map((m) => [m, {}])), tomb: {} });
export function normalize(s) {
  const o = blank(); if (!obj(s)) return o;
  for (const [m, recs] of Object.entries(obj(s.maps) ? s.maps : {})) if (obj(recs)) o.maps[m] = Object.fromEntries(Object.entries(recs).filter(([id, r]) => obj(r) && r.id === id));
  if (obj(s.tomb)) o.tomb = Object.fromEntries(Object.entries(s.tomb).filter(([, u]) => Number.isFinite(+u)));
  return o;
}
export const list = (s, map) => Object.values(s?.maps?.[map] || {});
export const get = (s, map, id) => s?.maps?.[map]?.[id] || null;
export function put(s, map, rec, now = Date.now()) {
  const old = s.maps[map]?.[rec.id], u = Math.max(now, (old?.u || 0) + 1, (s.tomb[`${map}/${rec.id}`] || 0) + 1), tomb = { ...s.tomb }; delete tomb[`${map}/${rec.id}`];
  return { ...s, maps: { ...s.maps, [map]: { ...s.maps[map], [rec.id]: { ...rec, u } } }, tomb };
}
export function remove(s, map, id, now = Date.now()) { const recs = { ...s.maps[map] }, u = Math.max(now, (recs[id]?.u || 0) + 1); delete recs[id]; return { ...s, maps: { ...s.maps, [map]: recs }, tomb: { ...s.tomb, [`${map}/${id}`]: u } }; }
/** Newest record wins; the same moment is settled by the words themselves, so both devices choose alike. */
export function merge(a, b) {
  a = normalize(a); b = normalize(b); const out = blank();
  for (const t of [a.tomb, b.tomb]) for (const [k, u] of Object.entries(t)) out.tomb[k] = Math.max(out.tomb[k] || 0, u);
  for (const m of new Set([...Object.keys(a.maps), ...Object.keys(b.maps)])) {
    out.maps[m] = {};
    for (const id of [...new Set([...Object.keys(a.maps[m] || {}), ...Object.keys(b.maps[m] || {})])].sort()) {
      const x = a.maps[m]?.[id], y = b.maps[m]?.[id], win = !x ? y : !y ? x : (x.u || 0) !== (y.u || 0) ? ((x.u || 0) > (y.u || 0) ? x : y) : JSON.stringify(x) > JSON.stringify(y) ? x : y;
      if ((out.tomb[`${m}/${id}`] || 0) < (win.u || 0)) { out.maps[m][id] = win; delete out.tomb[`${m}/${id}`]; }
    }
  }
  out.tomb = Object.fromEntries(Object.entries(out.tomb).sort(([x], [y]) => (x < y ? -1 : 1)));
  return out;
}
/** Everything put back as it was in `back`, stamped now so that it also wins on your other devices. */
export function putBack(cur, back, now = Date.now()) {
  cur = normalize(cur); back = normalize(back); let o = { ...blank(), tomb: { ...cur.tomb } };
  for (const m of new Set([...Object.keys(cur.maps), ...Object.keys(back.maps)])) { o.maps[m] = { ...(cur.maps[m] || {}) }; for (const id of Object.keys(o.maps[m])) if (!back.maps[m]?.[id]) o = remove(o, m, id, now); for (const r of Object.values(back.maps[m] || {})) o = put(o, m, r, now); }
  return o;
}
export function prune(s, now = Date.now()) {
  const o = normalize(s), cut = now - 90 * 864e5, day = new Date(cut).toISOString().slice(0, 10);
  for (const [k, u] of Object.entries(o.tomb)) if (u < cut) delete o.tomb[k];
  for (const [id, r] of Object.entries(o.maps.box)) if (r.u < cut && r.s !== 'wait') delete o.maps.box[id];
  for (const id of Object.keys(o.maps.days)) if (id < day) delete o.maps.days[id];
  return o;
}
export const lastChange = (s) => Math.max(0, ...Object.values(s?.maps || {}).flatMap((m) => Object.values(m).map((r) => +r.u || 0)), ...Object.values(s?.tomb || {}).map(Number));
export function load() { try { return normalize(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return blank(); } }
export function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }
