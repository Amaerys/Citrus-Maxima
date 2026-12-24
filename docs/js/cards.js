// The cards of a screen, the way you leave them: fold one with its corner, hold or right-click its title for the menu, choose and order all of
// them under "Arrange". Remembered on this device. As long as you have not ordered a screen yourself, Citrus puts what matters now first.
import { h, toast } from './util.js';
import { sheet, btn } from './ui.js';
import { ico } from './icons.js';
import { onHold } from './hold.js';

const KEY = 'citrus.cards';
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const of = (view) => { const v = load()[view] || {}, l = (x) => (Array.isArray(x) ? x.filter((y) => typeof y === 'string') : []); return { order: l(v.order), hidden: l(v.hidden), folded: l(v.folded), opened: l(v.opened) }; };
const set = (view, patch) => { const all = load(); all[view] = { ...of(view), ...patch }; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* full or private */ } };
const redraw = () => document.dispatchEvent(new Event('citrus:render'));
const NAMES = {};   // view → { id: name }, everything seen since the app was opened, so a card that has nothing today can still be ordered
/** Pure: the order to show. list: [{ id }] in Citrus's own order. */
export function ordered(list, { order = [], hidden = [] } = {}) { const at = (x) => { const i = order.indexOf(x.id); return i < 0 ? 1e3 : i; }; return list.filter((x) => !hidden.includes(x.id)).map((x, i) => [x, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map((x) => x[0]); }
const toggle = (l, id) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]);
/** cards: [{ id, name, el, pin? }] → what to show. pin: always there and always first (a question that waits for you). */
/** Is a card folded? One that starts folded (`shut`) stays so until you open it. */
const isShut = (st, c) => st.folded.includes(c.id) || (!!c.shut && !st.opened.includes(c.id));
/** Screens whose cards keep their place (Plan, Apps, Settings, Mind): each folds and stays that way. shut: folded until you open it once. */
export function folds(view, cards) { const st = of(view); return cards.filter((c) => c.el).map((c) => { if (!c.pin) dress(view, c, isShut(st, c), true); return c.el; }); }
/** hold: false where a hold belongs to the windows (Today, windows.js). */
export function arrange(view, cards, { top = 0, hold = true } = {}) {
  const list = cards.filter((c) => c.el), st = of(view), names = (NAMES[view] ||= {}); for (const c of list) if (!c.pin) names[c.id] = c.name;
  const pins = list.filter((c) => c.pin), show = ordered(list.filter((c) => !c.pin), st); for (const c of show) dress(view, c, st.folded.includes(c.id), false, hold);
  const cut = top && !st.order.length && show.length > top + 1 ? top : show.length, rest = show.slice(cut);
  return [...pins.map((c) => c.el), ...show.slice(0, cut).map((c) => c.el), rest.length ? h('details', { class: 'more' }, h('summary', {}, `More · ${rest.map((c) => c.name.toLowerCase()).slice(0, 3).join(', ')}`), ...rest.map((c) => c.el)) : null];
}
function dress(view, c, shut, fixed = false, hold = true) {
  const el = c.el.matches('.card') ? c.el : c.el.querySelector('.card'); if (!el) return; el.classList.add('can-fold'); el.classList.toggle('folded', shut); el.dataset.card = c.id;
  const head = el.querySelector(':scope > .card-h, :scope > .title, :scope > .row, :scope > .eyebrow');
  const flip = () => { const now = !el.classList.contains('folded'); const was = of(view); set(view, { folded: now ? [...new Set([...was.folded, c.id])] : was.folded.filter((x) => x !== c.id), opened: now ? was.opened.filter((x) => x !== c.id) : c.shut ? [...new Set([...was.opened, c.id])] : was.opened }); el.classList.toggle('folded', now); b.setAttribute('aria-expanded', String(!now)); b.setAttribute('aria-label', `${now ? 'Open' : 'Fold'} ${c.name}`); };
  const b = h('button', { type: 'button', class: 'fold-btn', 'aria-expanded': String(!shut), 'aria-label': `${shut ? 'Open' : 'Fold'} ${c.name}`, title: 'Fold or open', onClick: (e) => { e.stopPropagation(); flip(); } });
  el.append(h('button', { type: 'button', class: 'fold-name', tabindex: '-1', 'aria-hidden': 'true', onClick: flip }, c.name), b);
  if (head) { head.classList.add('fold-head'); if (hold) onHold(head, fixed ? flip : () => menu(view, c, flip)); }
}
function menu(view, c, flip) {
  let close = () => {}; const go = (label, icon, fn) => h('button', { type: 'button', class: 'menu-row', onClick: () => { close(); fn(); } }, ico(icon), h('span', {}, label));
  close = sheet(c.name, [go(of(view).folded.includes(c.id) ? 'Open' : 'Fold', 'up', flip), go('Hide', 'hide', () => { set(view, { hidden: [...of(view).hidden, c.id] }); redraw(); toast(`${c.name} is hidden`, '', { label: 'Undo', run: () => { set(view, { hidden: of(view).hidden.filter((x) => x !== c.id) }); redraw(); } }); }), go('Arrange this screen', 'order', () => arrangeSheet(view))]);
}
/** Choose and order. all: { id: name } to know the cards that have nothing to say today. */
export function arrangeSheet(view, all = {}) {
  const names = { ...all, ...(NAMES[view] || {}) }, box = h('div', { class: 'arr' }); let ids = ordered(Object.keys(names).map((id) => ({ id })), { order: of(view).order }).map((x) => x.id);
  const paint = (focus = '') => {
    const st = of(view); box.replaceChildren(...ids.map((id, i) => { const off = st.hidden.includes(id), mv = (d) => { const to = i + d; [ids[i], ids[to]] = [ids[to], ids[i]]; set(view, { order: ids }); paint(`${id}${d}`); redraw(); };
      return h('div', { class: `arr-row ${off ? 'off' : ''}` }, h('span', { class: 'grow' }, names[id]), h('button', { type: 'button', class: 'btn ghost icon', 'data-f': `${id}-1`, 'aria-label': `${names[id]} up`, disabled: i === 0, onClick: () => mv(-1) }, ico('up')), h('button', { type: 'button', class: 'btn ghost icon', 'data-f': `${id}1`, 'aria-label': `${names[id]} down`, disabled: i === ids.length - 1, onClick: () => mv(1) }, ico('down')),
        h('button', { type: 'button', class: 'btn ghost icon', 'aria-pressed': String(!off), 'aria-label': `${off ? 'Show' : 'Hide'} ${names[id]}`, onClick: () => { set(view, { hidden: toggle(of(view).hidden, id) }); paint(); redraw(); } }, ico(off ? 'hide' : 'eye'))); }));
    if (focus) (box.querySelector(`[data-f="${focus}"]:not([disabled])`) || box.querySelector('button'))?.focus();
  };
  paint(); const close = sheet('Arrange this screen', [box, h('div', { class: 'row wrap acts' }, btn('Let Citrus order it', () => { set(view, { order: [], hidden: [] }); close(); redraw(); toast('Citrus orders it again'); }, 'ghost'), btn('Done', () => close(), 'primary'))]);
}
/** The order kept for a screen, for its windows: ids in Citrus's own order → as you left them, without the hidden ones. */
export const keptOrder = (view, ids) => ordered(ids.map((id) => ({ id })), of(view)).map((x) => x.id);
/** A list that is chosen and ordered with the same sheet (the apps). */
export const chosen = (view, list) => { const st = of(view), names = (NAMES[view] ||= {}); for (const x of list) names[x.id] = x.name; return ordered(list, st); };
export const arrangeBtn = (view, all) => h('button', { type: 'button', class: 'btn ghost sm arr-btn', onClick: () => arrangeSheet(view, all) }, ico('order', 18), 'Arrange this screen');
