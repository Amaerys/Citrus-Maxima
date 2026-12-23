// Apps: every app as a planet round the pomelo (its own logo; brighter when it reports, a badge when it waits on you), the chosen
// app's card (what it says today, its shortcuts, what it asks and waits on, its numbers), then the whole family by area.
import { h, svg, ago, keyOf } from './util.js';
import { rt, model } from './sync.js';
import * as SH from './shifts.js';
import * as SS from './status.js';
import { familyApps, directory } from './registry.js';
import { pomelo, appLogo } from './logo.js';
import { card, title, btn, chip, openApp } from './ui.js';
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
  const st = rt.statuses[id], a = familyApps().find((x) => x.id === id), m = SS.meta(id, st), age = SS.ageMin(st);
  const info = st ? SS.lines(st) : { lines: [] };
  return card({ class: 'app-detail', id: 'app-panel', role: 'tabpanel', style: { '--c': m.color } },
    h('div', { class: 'ad-head' }, appLogo(m, 44), h('div', { class: 'grow' }, h('h2', {}, m.name), h('div', { class: 'tiny dim' }, a?.blurb || ''), h('div', { class: `tiny ${age != null && age < 2160 ? 'ok-t' : 'dim'}` }, st ? `Last sync ${ago(Date.now() - Date.parse(st.updatedAt))}${st.version ? `, on ${st.version}` : ''}` : 'Not reporting yet')), btn('Open', () => openApp(id), 'primary')),
    SS.also(st) ? h('div', {}, h('a', { class: 'tiny', href: SS.also(st).url, target: '_blank', rel: 'noopener' }, SS.also(st).label)) : null,
    st?.summary && id !== 'mandarin' ? h('p', { class: 'small' }, st.summary) : null,
    info.lines.length ? h('ul', { class: 'lines' }, ...info.lines.map((l) => h('li', {}, l))) : null,
    st?.actions?.length ? [h('div', { class: 'sub-h' }, 'Jump straight in'), h('div', { class: 'row wrap' }, ...st.actions.map((x) => btn(`${x.label}${x.minutes ? ` · ${x.minutes}m` : ''}`, () => openApp(id, x.url), 'sm')))] : null,
    st?.asks?.length ? [h('div', { class: 'sub-h' }, 'Asking for time'), ...st.asks.slice(0, 5).map((x) => h('div', { class: 'small' }, `${x.date.slice(8)}/${x.date.slice(5, 7)} · ${x.title} · ${x.minutes} min`))] : null,
    st?.pending?.length ? [h('div', { class: 'sub-h' }, 'Waiting on you'), h('div', { class: 'chips' }, ...st.pending.map((p) => chip(p, 'soft')))] : null,
    st?.metrics?.length ? [h('div', { class: 'sub-h' }, 'Numbers'), h('div', { class: 'chips' }, ...st.metrics.map((x) => chip(`${x.label} ${Math.round(x.value * 10) / 10}${x.goal != null && x.goal > 0 ? `/${x.goal}` : ''}${x.unit && x.unit.length < 5 ? ` ${x.unit}` : ''}`)))] : null,
    !st ? h('p', { class: 'small dim' }, `Open ${m.name} once and sign in with Google. It writes its status to Drive and Citrus picks it up here.`) : null);
}
export function renderApps(rerender) {
  const apps = familyApps();
  if (!apps.some((a) => a.id === ui.sel)) { const ranked = apps.filter((a) => rt.statuses[a.id]).sort((x, y) => SS.lines(rt.statuses[y.id]).score - SS.lines(rt.statuses[x.id]).score); ui.sel = ranked[0]?.id || apps[0].id; }
  const pick = (id) => { ui.sel = id; rerender(); requestAnimationFrame(() => document.getElementById('app-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })); };
  const reporting = apps.filter((a) => { const g = SS.ageMin(rt.statuses[a.id]); return g != null && g < 36 * 60; }).length;
  const tabs = h('div', { class: 'chips app-chips', role: 'tablist', 'aria-label': 'Your apps' }, ...apps.map((a) => { const m = SS.meta(a.id, rt.statuses[a.id]); return h('button', { type: 'button', role: 'tab', class: `appchip ${ui.sel === a.id ? 'on' : ''} ${rt.statuses[a.id] ? '' : 'quiet'}`, 'aria-selected': String(ui.sel === a.id), style: { '--c': m.color }, onClick: () => pick(a.id) }, appLogo(m, 18), m.name); }));
  return [
    card({ class: 'constel' }, h('div', { class: 'stats' }, h('div', {}, h('b', {}, `${reporting}/${apps.length}`), h('span', {}, 'reporting')), h('div', {}, h('b', {}, String(Object.values(rt.statuses).reduce((t, s) => t + (s.pending?.length || 0), 0) || '–')), h('span', {}, 'waiting on you'))), constellation(apps, pick), tabs),
    detail(ui.sel),
    inboxCard(30),
    card({ class: 'dir' }, title('All your apps'), ...directory().map((ar) => h('div', { class: 'dir-area' }, h('div', { class: 'tiny dim' }, ar.title),
      h('div', { class: 'dir-grid' }, ...ar.apps.map((a) => { const st = rt.statuses[a.id], m = SS.meta(a.id, st);
        return h('button', { type: 'button', class: `dir-app ${st ? 'live' : 'quiet'}`, style: { '--c': m.color }, onClick: () => openApp(a.id) }, appLogo(m, 30), h('span', { class: 'grow' }, h('b', {}, m.name), h('span', { class: 'tiny dim' }, st ? (sayOf(a.id, st) || a.blurb).slice(0, 70) : `${a.blurb} · not reporting yet`))); }))))),
  ];
}
