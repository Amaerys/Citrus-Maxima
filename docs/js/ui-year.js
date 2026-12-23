// The Year part of Plan: twelve rows, one per month, each cell filled by how much of the year's best month it was. Tap a month for its story.
import { h, dm } from './util.js';
import * as ST from './store.js';
import * as MS from './mind/store.js';
import * as Y from './year.js';
import { byId } from './registry.js';
import { rt } from './sync.js';
import { card, title, btn, sheet, openApp } from './ui.js';

export const look = { year: 0 };
export function yearCard(now = new Date()) {
  const year = look.year || now.getFullYear(), again = () => document.dispatchEvent(new Event('citrus:render')), go = (y) => () => { look.year = y; again(); };
  const y = Y.build({ year, statuses: rt.statuses, metricLog: rt.s.metricLog, journal: Object.values(MS.get().journal || {}), aims: ST.live(rt.s, 'aims'), now });
  const color = (c) => byId(c.app)?.color || 'var(--accent)';
  const nav = [h('button', { type: 'button', class: 'btn ghost icon', 'aria-label': `See ${year - 1}`, disabled: year <= now.getFullYear() - 1 ? true : null, onClick: go(year - 1) }, '‹'), h('button', { type: 'button', class: 'btn ghost icon', 'aria-label': `See ${year + 1}`, disabled: year >= now.getFullYear() + 1 ? true : null, onClick: go(year + 1) }, '›')];
  const row = (r) => h('button', { type: 'button', class: `yr-row ${r.state}`, 'aria-label': `${r.name}: ${Y.lines(r).map((l) => l.text).join('; ') || (r.state === 'ahead' ? 'still ahead' : 'nothing logged')}${r.marks.length ? `. ${r.marks.map((m) => m.title).join(', ')}` : ''}`, onClick: () => monthSheet(r, y.year) },
    h('span', { class: 'yr-m' }, r.name.slice(0, 3)), ...Y.COLS.map((c) => h('span', { class: 'yr-c', 'aria-hidden': 'true' }, h('i', { style: { background: color(c), opacity: r.v[c.id] ? String(0.14 + 0.62 * (r.v[c.id] / y.max[c.id])) : '0' } }), h('b', {}, Y.short(c, r.v[c.id])))),
    r.marks.length ? h('span', { class: 'yr-mark' }, `${r.marks.every((m) => m.done) ? '✓' : '◆'} ${r.marks.map((m) => m.title).join(' · ')}`) : null);
  const skip = Math.max(0, y.rows.findIndex((r) => r.state !== 'past' || Y.lines(r).length || r.marks.length)), rows = skip > 2 ? y.rows.slice(skip) : y.rows;   // the months before your apps existed take one line
  return card({ class: 'yr' }, title(`Your ${year}`, ...nav),
    h('div', { class: 'yr-head', 'aria-hidden': 'true' }, h('span', {}), ...Y.COLS.map((c) => h('span', {}, c.label))), rows.length < 12 ? h('p', { class: 'tiny dim yr-before' }, `January to ${y.rows[skip - 1].name}: nothing logged`) : null, ...rows.map(row),
    h('div', { class: 'yr-head yr-sum' }, h('span', {}, 'All'), ...Y.COLS.map((c) => h('b', {}, Y.short(c, y.totals[c.id]) || '–'))),
    h('p', { class: 'tiny dim' }, y.any ? 'Tap a month for the details. People: how many different people you met or called.' : 'It fills up as you use your apps. Each app adds its months when you next open it.'));
}
function monthSheet(r, year) {
  const l = Y.lines(r); let close = () => {};
  close = sheet(`${r.name} ${year}`, [
    ...l.map((x) => h('button', { type: 'button', class: 'yr-line', onClick: () => { close(); openApp(x.app); } }, h('i', { style: { background: byId(x.app)?.color || '' } }), h('span', { class: 'grow' }, x.text), h('span', { class: 'tiny dim' }, byId(x.app)?.name || ''))),
    l.length ? null : h('p', { class: 'small dim' }, r.state === 'ahead' ? 'Still ahead.' : 'Nothing logged this month.'),
    r.marks.length ? h('div', { class: 'sub-h' }, 'Your aims') : null, ...r.marks.map((m) => h('p', { class: 'small' }, `${m.done ? '✓' : '◆'} ${m.title}`)),
    r.dates.length ? h('div', { class: 'sub-h' }, 'Dates') : null, ...r.dates.slice(0, 12).map((d) => h('p', { class: 'small' }, h('b', {}, dm(d.date)), ` ${d.title}`)),
    h('div', { class: 'row acts' }, btn('Close', () => close(), 'ghost'))]);
}
