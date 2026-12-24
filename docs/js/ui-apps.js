// Apps: every app as a planet round the pomelo (its own logo; brighter when it reports, a badge when it waits on you), then one row per
// app: what it says today and Open. A press on a planet or a row shows the rest. You choose which apps show and in what order.
import { h, svg, ago, keyOf } from './util.js';
import { rt, model } from './sync.js';
import * as SH from './shifts.js';
import * as SS from './status.js';
import { familyApps } from './registry.js';
import { pomelo, appLogo } from './logo.js';
import { card, btn, chip, openApp } from './ui.js';
import { withArt } from './icons.js';
import { folds, chosen, arrangeBtn } from './cards.js';
import { inboxCard } from './ui-today.js';

/** What an app says about itself in one line; Opus in the words of your shift, never its code. */
const sayOf = (id, st) => { if (id !== 'mandarin') return st?.summary || ''; const d = SH.dayOf(model(), keyOf(new Date())); return d.kind === 'work' ? `Today: ${SH.shiftTitle(d)}` : d.kind === 'off' ? 'Today: off' : d.kind === 'leave' ? 'Today: on leave' : ''; };
const ui = { sel: '' };
function layout(n) {
  const rings = n <= 8 ? [[128, 98]] : [[86, 64], [154, 116]];
  const W = 360, H = 300, CX = W / 2, CY = H / 2, pos = []; const counts = rings.length === 1 ? [n] : [Math.round(n * 0.38), n - Math.round(n * 0.38)];
  rings.forEach(([rx, ry], ri) => { const k = counts[ri], off = ri % 2 ? Math.PI / Math.max(1, k) : 0; for (let i = 0; i < k; i++) { const a = -Math.PI / 2 + off + (i * 2 * Math.PI) / k; pos.push([CX + rx * Math.cos(a), CY + ry * Math.sin(a)]); } });
  return { W, H, CX, CY, rings, pos, r: n <= 8 ? 22 : 17 };
}
function constellation(apps, pick) {
  const L = layout(apps.length), { W, H, CX, CY } = L;
  const nodes = apps.map((a, i) => {
    const st = rt.statuses[a.id], m = SS.meta(a.id, st), [x, y] = L.pos[i], on = ui.sel === a.id, r = on ? L.r + 4 : L.r;
    const age = SS.ageMin(st), live = age != null && age < 36 * 60, waiting = (st?.pending?.length || 0) + (st?.inbox?.length || 0);
    const g = svg('g', { class: `node ${on ? 'on' : ''} ${live ? '' : 'stale'}`, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`, style: `--c:${m.color}` },
      svg('title', {}, m.name), svg('circle', { r: r + 5, class: 'halo' }), svg('circle', { r, class: 'body' }),
      svg('text', { class: 'emo', 'text-anchor': 'middle', y: (r * 0.34).toFixed(1), 'font-size': Math.round(r * 0.95) }, m.icon));
    if (m.logo) { const cid = `cl-${a.id}`; const img = svg('image', { href: m.logo, x: -r + 1, y: -r + 1, width: 2 * r - 2, height: 2 * r - 2, 'clip-path': `url(#${cid})`, preserveAspectRatio: 'xMidYMid slice' }); img.addEventListener('load', () => g.classList.add('has-logo')); img.addEventListener('error', () => img.remove()); g.append(svg('clipPath', { id: cid }, svg('circle', { r: r - 1 })), img); }
    if (waiting) { const b = svg('g', { transform: `translate(${(r * 0.8).toFixed(1)} ${(-r * 0.8).toFixed(1)})` }, svg('circle', { r: 8, class: 'badge' })); const t = svg('text', { class: 'badge-t', 'text-anchor': 'middle', y: 3, 'font-size': 9 }, waiting > 9 ? '9+' : String(waiting)); b.append(t); g.append(b); }
    g.addEventListener('click', () => pick(a.id));
    return [svg('line', { x1: CX, y1: CY, x2: x.toFixed(1), y2: y.toFixed(1), class: `link ${live ? 'live' : ''}`, style: `--c:${m.color}` }), g];
  });
  const core = svg('g', { transform: `translate(${CX - 34} ${CY - 34})`, class: 'core' });
  core.innerHTML = pomelo({ cut: 'var(--card)', cls: 'core-mark' }).replace('<svg ', '<svg width="68" height="68" ');
  return svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'constellation', 'aria-hidden': 'true' }, ...L.rings.map(([rx, ry]) => svg('ellipse', { cx: CX, cy: CY, rx, ry, class: 'orbit' })), ...nodes.map((n) => n[0]), core, ...nodes.map((n) => n[1]));
}
function detail(id) {
  const st = rt.statuses[id], a = familyApps().find((x) => x.id === id), m = SS.meta(id, st), info = st ? SS.lines(st) : { lines: [] }, part = (name, ...kids) => [h('div', { class: 'sub-h' }, name), ...kids];
  if (!st) return h('div', { class: 'ap-in' }, h('p', { class: 'small dim' }, `${a?.blurb || ''}. Open ${m.name} once and sign in there: what it has to say then shows here.`));
  const nums = (st.metrics || []).filter((x) => +x.value > 0);
  return h('div', { class: 'ap-in' },
    info.lines.length ? h('ul', { class: 'lines' }, ...info.lines.map((l) => h('li', {}, l))) : st.summary && id !== 'mandarin' ? h('p', { class: 'small' }, st.summary) : null,
    st.pending?.length ? part('Waiting on you', h('div', { class: 'chips' }, ...st.pending.map((p) => chip(p, 'soft')))) : null,
    st.actions?.length ? part('Jump straight in', h('div', { class: 'row wrap' }, ...st.actions.map((x) => btn(withArt(x.icon, `${x.label}${x.minutes ? ` · ${x.minutes} min` : ''}`), () => openApp(id, x.url), 'sm')))) : null,
    st.asks?.length ? part('Asking for time', ...st.asks.slice(0, 5).map((x) => h('div', { class: 'small' }, `${x.date.slice(8)}/${x.date.slice(5, 7)} · ${x.title} · ${x.minutes} min`))) : null,
    nums.length ? part('Numbers', h('div', { class: 'chips' }, ...nums.map((x) => chip(`${x.label} ${Math.round(x.value * 10) / 10}${x.unit && x.unit.length < 5 ? ` ${x.unit}` : ''}`)))) : null,
    SS.also(st) ? h('div', {}, h('a', { class: 'small', href: SS.also(st).url, target: '_blank', rel: 'noopener' }, SS.also(st).label)) : null,
    h('p', { class: 'tiny dim' }, `Last told Citrus ${ago(Date.now() - Date.parse(st.updatedAt))}${st.version ? `, version ${st.version}` : ''}`));
}
/** One app, one row: what it says today and a button to open it. A press shows the rest under it. */
function appRow(a, pick) {
  const st = rt.statuses[a.id], m = SS.meta(a.id, st), on = ui.sel === a.id, wait = (st?.pending?.length || 0) + (st?.inbox?.length || 0), first = st && !SS.isStale(st) ? SS.lines(st).lines[0] : '', say = st ? first || (SS.isStale(st) && a.id !== 'mandarin' ? '' : sayOf(a.id, st)) || a.blurb : a.blurb;
  return h('div', { class: `apr ${on ? 'on' : ''} ${st ? '' : 'quiet'}`, id: `ap-${a.id}`, style: { '--c': m.color } },
    h('div', { class: 'ap-row' }, h('button', { type: 'button', class: 'an-row', 'aria-expanded': String(on), onClick: () => pick(on ? '' : a.id) }, appLogo(m, 34), h('span', { class: 'grow' }, h('b', {}, m.name, wait ? h('span', { class: 'ap-n', 'aria-label': `${wait} waiting` }, String(wait)) : null), on ? null : h('span', { class: 'an-t ap-say' }, say))), btn('Open', () => openApp(a.id), on ? 'primary' : 'ghost')),
    on ? detail(a.id) : null);
}
export function renderApps(rerender) {
  const apps = chosen('apps-list', familyApps()), news = (a) => { const g = SS.ageMin(rt.statuses[a.id]); return g != null && g < 36 * 60; }, quiet = apps.filter((a) => !news(a));
  const pick = (id) => { ui.sel = id; rerender(); if (id) requestAnimationFrame(() => document.getElementById(`ap-${id}`)?.scrollIntoView({ behavior: getComputedStyle(document.documentElement).scrollBehavior === 'auto' ? 'auto' : 'smooth', block: 'nearest' })); };
  return [
    ...folds('apps', [{ id: 'map', name: 'The map', el: card({ class: 'constel' }, constellation(apps, pick), h('p', { class: 'small dim center' }, !quiet.length ? 'Every app has told Citrus its news today.' : quiet.length > 4 ? `${apps.length - quiet.length} of ${apps.length} apps have told Citrus their news lately.` : `Nothing new lately from ${quiet.map((a) => a.name).join(', ')}.`)) }]),
    card({ class: 'apps-list' }, ...apps.map((a) => appRow(a, pick))), arrangeBtn('apps-list'),
    ...folds('apps', [{ id: 'sent', name: 'Sent to you', el: inboxCard(30) }]),
  ];
}
