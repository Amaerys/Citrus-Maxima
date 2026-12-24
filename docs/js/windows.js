// A page made of windows: the owner moves, resizes, edits, deletes and adds them. Made to be shared: nothing here knows which app
// it runs in. The app hands over its windows (what each can show), where a page is kept, and its own sheet, toast and redraw.
//
//   const board = createBoard({ defs, kinds, kindNow, load, save, base, wideFrom, sheet, toast, render })
//   fix(def)            (from the app, optional) "Needs a fix or an idea" about this window, a row in its menu
//   board.natural(el)   the app's own page, before anything was arranged: its windows (elements with data-win) learn the hold
//   board.page(now)     the arranged page as an element, or null while the owner has not arranged this one
//   board.after(root)   after the app put the page in the document: heights, focus
//   board.open()        the page was opened (decides once which windows come up; nothing moves after that)
//   board.stop()        another screen opened: arranging ends
//   fresh()             (from the app) forget elements drawn before, so a small picture never takes one from the page
//
// A window (def): { id, name, about, group, tile(now, set), full(now, set), lines(now, set), sizes, set, urgent(now), smart(now) }
//   tile  → { big, sub, icon, cls, run | href, label, side }   the small size: one thing, said well. null = nothing to show now
//   full  → an element for medium and wide (null = nothing to show now); without it, medium is the tile with `lines`
//   set   → [{ id, label, many | one: [[value, label]], def }]  what "Edit" offers
//   urgent→ [{ text, run }]  what must still show as one line on top when the window (or one of `by`, which says the same) is not on the page
//   smart → a number: above 0 the window comes up when the page opens
// A page as it is kept: { v: 1, items: [{ id, size: 's'|'m'|'w'|'x', set? }] }, or { v: 1, base: true } for "the page as it came".
// Every page is a value of its own (phone or wide × kind of day), so two devices never overwrite each other's page.
import { h } from './util.js';
import { onHold } from './hold.js';

const SIZES = ['s', 'm', 'w', 'x'], NAME = { s: 'Small', m: 'Medium', w: 'Wide', x: 'Whole width' };   // x only for a window that names it in `sizes`, and only on a wide screen
const okId = (x) => typeof x === 'string' && /^[a-z0-9][a-z0-9:_-]{0,39}$/i.test(x);

// ───────── pure: a page and what can be done to it
/** A clean page, or null. Windows this version does not know are kept (a newer version on another device added them). */
export function cleanPage(p) {
  if (!p || typeof p !== 'object') return null; if (p.base === true) return { v: 1, base: true }; if (!Array.isArray(p.items)) return null;
  const seen = new Set(), items = [];
  for (const it of p.items.slice(0, 60)) { if (!it || !okId(it.id) || seen.has(it.id)) continue; seen.add(it.id); items.push({ id: it.id, size: SIZES.includes(it.size) ? it.size : 'm', ...(it.set && typeof it.set === 'object' && !Array.isArray(it.set) ? { set: it.set } : {}) }); }
  return { v: 1, items };
}
const withItems = (p, items) => ({ v: 1, items });
export const has = (p, id) => !!p?.items?.some(x => x.id === id);
export const moveTo = (p, id, at) => { const it = p.items.find(x => x.id === id); if (!it) return p; const l = p.items.filter(x => x.id !== id); l.splice(Math.max(0, Math.min(l.length, at)), 0, it); return withItems(p, l); };
export const inOrder = (p, ids) => { const l = ids.map(id => p.items.find(x => x.id === id)).filter(Boolean); return withItems(p, [...l, ...p.items.filter(x => !ids.includes(x.id))]); };
export const resize = (p, id, size) => withItems(p, p.items.map(x => x.id === id ? { ...x, size } : x));
export const remove = (p, id) => withItems(p, p.items.filter(x => x.id !== id));
export const add = (p, id, size = 's') => has(p, id) ? p : withItems(p, [...p.items, { id, size }]);
export const setOf = (p, id, patch) => withItems(p, p.items.map(x => x.id === id ? { ...x, set: { ...(x.set || {}), ...patch } } : x));
/** Which kept page a day uses: its own, else the other kind's (so an arrangement never seems lost on the first day off), else none. */
export function pick(pages, kind, kinds, one) {
  if (one) kind = kinds[0]; const own = cleanPage(pages[kind]); if (own) return own;
  for (const k of kinds) { const p = cleanPage(pages[k]); if (p) return p; } return null;
}
/** The ids in the order to show: the ones that matter now come right after the first window, the rest stay where they were put. */
export function lifted(ids, score) {
  const up = ids.slice(1).map(id => ({ id, n: score(id) || 0 })).filter(x => x.n > 0).sort((a, b) => b.n - a.n).map(x => x.id);
  return up.length ? [ids[0], ...up, ...ids.slice(1).filter(id => !up.includes(id))] : ids;
}
/** Columns of the page and how many of them a size takes. */
export const columns = (w) => (w >= 2200 ? 8 : w >= 1400 ? 6 : w >= 1000 ? 4 : 2);
export const spanOf = (size, cols) => (size === 's' ? 1 : size === 'x' ? cols : size === 'm' || cols === 2 ? 2 : cols === 6 ? 3 : 4);

// ───────── drawn marks
const PATHS = {
  say: 'M4 5.5h16V16h-8.5L7 20v-4H4zM8.5 9h7M8.5 12.3h4.5',
  arrange: 'M4 5h7v6H4zM13 5h7v10h-7zM4 13h7v6H4zM13 17h7v2h-7z', size: 'M4 10V4h6M20 14v6h-6M4 4l7 7M20 20l-7-7', edit: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', off: 'M6 6l12 12M18 6L6 18',
  add: 'M12 5v14M5 12h14', undo: 'M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3', top: 'M5 4h14M12 20V8M7 13l5-5 5 5', more: 'M5 12h.01M12 12h.01M19 12h.01', done: 'M5 12l5 5 9-11', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6',
};
export function mark(name, size = 20) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', class: 'wn-mark' })) s.setAttribute(k, v);
  for (const [k, v] of Object.entries({ d: PATHS[name], fill: 'none', stroke: 'currentColor', 'stroke-width': name === 'more' ? 3.4 : 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) p.setAttribute(k, v); s.append(p); return s;
}

// ───────── the board
export function createBoard({ defs, kinds, kindNow, load, save, base, wideFrom = 1000, sheet, toast, render, always = () => [], fresh = () => {}, fix = null }) {
  const ids = kinds.map(k => k[0]), nameOf = (k) => kinds.find(x => x[0] === k)?.[1] || k;
  let edit = null, sel = '', lift = [], undo = [], drag = null, waiting = false, live = null, ro = null, addOpen = null;
  const def = (id) => defs().find(d => d.id === id), wide = () => window.innerWidth >= wideFrom, slot = () => (wide() ? 'Wide' : 'Phone');
  const key = (kind) => `win${slot()}${kind[0].toUpperCase()}${kind.slice(1)}`, one = () => load('winOne') === true, smart = () => load('winSmart') !== false;
  const kept = (kind) => pick(Object.fromEntries(ids.map(k => [k, load(key(k))])), kind, ids, one());
  const kind = () => (one() ? ids[0] : edit || kindNow());
  /** The page being shown: the kept one, or the app's own page written down as windows (only while arranging). */
  const cur = () => { const p = kept(kind()); return p && !p.base ? p : withItems({}, cleanPage({ items: base(wide()) }).items); };
  const safe = (fn, dflt = null) => { try { return fn() ?? dflt; } catch (e) { console.warn('window', e); return dflt; } };
  const sizesOf = (d) => { const l = d.sizes || (d.tile ? (d.full ? ['s', 'm', 'w'] : ['s', 'm']) : ['m', 'w']); return wide() ? l : l.filter(s => s !== 'x' && (s !== 'w' || !l.includes('m'))); };
  const sizeName = (s) => (!wide() && s !== 's' ? 'Full width' : NAME[s]);
  function change(next, { say = '', quiet = false } = {}) {
    const k = key(kind()), before = load(k) ?? null; undo.push({ k, before }); if (undo.length > 40) undo.shift();
    save(k, next); if (say) live?.replaceChildren(say); if (!quiet) render();
  }
  function back() { const u = undo.pop(); if (!u) return; save(u.k, u.before); live?.replaceChildren('Undone'); render(); }
  const undoable = (msg) => { if (!edit) toast(msg, 'ok', { action: { label: 'Undo', run: back } }); };
  const label = (id) => def(id)?.name || id;
  const act = {
    size: (id) => { const l = sizesOf(def(id)), it = cur().items.find(x => x.id === id), now = l.includes(it.size) ? it.size : l[l.length - 1], next = l[(l.indexOf(now) + 1) % l.length]; change(resize(cur(), id, next), { say: `${label(id)}: ${sizeName(next)}` }); },
    to: (id, size) => { change(resize(cur(), id, size)); undoable(`${label(id)}: ${sizeName(size)}`); },
    top: (id) => { change(moveTo(cur(), id, 0), { say: `${label(id)} is first` }); undoable(`${label(id)} is on top`); },
    step: (id, n) => { const p = cur(), i = p.items.findIndex(x => x.id === id); change(moveTo(p, id, i + n), { say: `${label(id)}, place ${Math.max(1, Math.min(p.items.length, i + n + 1))} of ${p.items.length}` }); },
    off: (id) => { change(remove(cur(), id), { say: `${label(id)} is off the page` }); undoable(`${label(id)} is off the page. Nothing was deleted.`); },
  };
  function start(id = '') { edit = kindNow(); undo = []; sel = id; lift = []; render(); if (!id) scrollTo(0, 0); }   // the button is at the foot of the page, the tools at its top
  function stop() { const was = !!edit; edit = null; sel = ''; addOpen?.close(); addOpen = null; return was; }
  const done = () => { stop(); render(); };

  // ── one window
  function tileEl(d, t, size, lines = null) {
    const kids = [h('span', { class: 'wt-t' }, t.icon || null, h('span', {}, t.label || d.name)), h('span', { class: 'wt-m' }, h('span', { class: 'wt-w' }, h('b', { class: `wt-b ${String(t.big).length > 9 ? 'long' : ''}` }, t.big), t.sub ? h('span', { class: 'wt-s' }, t.sub) : null), t.side || null), ...(lines?.length ? [h('span', { class: 'wt-l' }, lines.map(l => h('span', {}, l)))] : [])];
    const cls = `card wt wt-${size} ${t.cls || ''}`;
    return t.href ? h('a', { class: cls, href: t.href, ...(/^tel:/.test(t.href) ? {} : { target: '_blank', rel: 'noopener' }) }, ...kids) : t.run ? h('button', { class: cls, type: 'button', onClick: t.run }, ...kids) : h('div', { class: cls }, ...kids);
  }
  function content(d, it, now) {
    const set = settings(d, it), l = sizesOf(d), size = l.includes(it.size) ? it.size : l[l.length - 1];
    if (size !== 's' && d.full) return safe(() => d.full(now, set, size));
    const t = safe(() => d.tile(now, set)); return t ? tileEl(d, t, size, size === 's' ? null : safe(() => d.lines?.(now, set), [])) : null;
  }
  const settings = (d, it) => Object.fromEntries((d.set || []).map(o => { const v = it.set?.[o.id], ok = (o.many || o.one).map(x => x[0]); return [o.id, o.many ? (Array.isArray(v) ? v.filter(x => ok.includes(x)) : o.def || ok) : ok.includes(v) ? v : o.def ?? ok[0]]; }));
  const skip = (el) => (t) => t.closest?.('a[href], input, textarea, select, .no-hold') || t.closest?.('.can-hold') !== el;
  function learnHold(el, id) { onHold(el, () => menu(id), 520, skip(el)); return el; }
  function menu(id) {
    const d = def(id); if (!d) return; const it = cur().items.find(x => x.id === id) || { size: 'm' }, l = sizesOf(d), row = (m, text, meta, run) => h('button', { class: 'menu-row', type: 'button', onClick: () => { ref.close(); run(); } }, h('span', { class: 'menu-ic' }, mark(m)), h('span', { class: 'grow' }, h('b', {}, text), meta ? h('small', {}, meta) : null));
    const ref = sheet([h('h2', {}, d.name), h('div', { class: 'small muted' }, 'This window on your page'), l.length > 1 ? sizeRow(id, it, () => ref.close()) : null, h('div', { class: 'menu-rows' },
      row('arrange', 'Move', 'opens the page for arranging', () => start(id)), row('top', 'Put on top', '', () => act.top(id)), d.set?.length ? row('edit', 'Edit', 'what it shows', () => editSheet(id)) : null,
      row('off', 'Take off the page', 'your data stays, Add window brings it back', () => act.off(id)), row('add', 'Add window', '', () => { start(); addSheet(); }), fix ? row('say', 'Needs a fix or an idea', '', () => setTimeout(() => fix(d), 60)) : null)]);
    ref.box?.classList.add('menu-sheet');
  }
  const sizeRow = (id, it, then) => { const l = sizesOf(def(id)), on = l.includes(it.size) ? it.size : l[l.length - 1]; return h('div', { class: 'wn-sizes', role: 'group', 'aria-label': 'Size' }, l.map(s => h('button', { type: 'button', class: `wn-size sz-${s} ${on === s ? 'on' : ''}`, 'aria-pressed': String(on === s), onClick: () => { then?.(); act.to(id, s); } }, h('i', { 'aria-hidden': 'true' }), sizeName(s)))); };
  function editSheet(id) {
    const d = def(id), box = h('div', {}); let ref = null;
    const paint = () => { const p = cur(), it = p.items.find(x => x.id === id); if (!it) return ref?.close(); const set = settings(d, it);
      const again = (fn) => { fn(); paint(); };
      box.replaceChildren(h('h2', {}, d.name), h('div', { class: 'small muted' }, d.about), sizesOf(d).length > 1 ? sizeRow(id, it, () => queueMicrotask(paint)) : '',
        ...(d.set || []).map(o => h('div', { class: 'wn-opt', role: 'group', 'aria-label': o.label }, h('div', { class: 'small muted' }, o.label), h('div', { class: 'row wrap' }, (o.many || o.one).map(([v, text]) => { const on = o.many ? set[o.id].includes(v) : set[o.id] === v;
          return h('button', { type: 'button', class: `btn sm wn-pick ${on ? 'on' : ''}`, 'aria-pressed': String(on), onClick: () => again(() => change(setOf(cur(), id, { [o.id]: o.many ? (o.many.map(x => x[0]).filter(x => (x === v ? !on : set[o.id].includes(x)))) : v }))) }, text); })))),
        h('div', { class: 'row wrap wn-steps' }, h('button', { type: 'button', class: 'btn sm', onClick: () => again(() => act.step(id, -1)) }, mark('up', 16), 'Earlier'), h('button', { type: 'button', class: 'btn sm', onClick: () => again(() => act.step(id, 1)) }, mark('down', 16), 'Later'), h('button', { type: 'button', class: 'btn sm ghost', onClick: () => { ref.close(); act.off(id); } }, mark('off', 16), 'Take off the page')),
        h('button', { type: 'button', class: 'btn primary', onClick: () => ref.close() }, 'Done')); };
    ref = sheet([box]); paint();
  }
  /** Every window that is not on the page, deleted ones included, each with a small live picture of itself. */
  function addSheet() {
    const box = h('div', {}), now = new Date(), added = new Set(), first = new Set(cur().items.map(x => x.id)), list = defs().filter(d => !first.has(d.id) && !d.hide?.(wide()));
    const paint = () => box.replaceChildren(h('h2', {}, 'Add window'), h('div', { class: 'small muted' }, list.length ? 'Press one to put it on your page. The pictures show what each says now.' : 'Every window is on your page already.'),
      ...[...new Set(list.map(d => d.group))].map(g => h('section', { class: 'wn-group' }, h('h3', {}, g), h('div', { class: 'wn-shop' }, list.filter(d => d.group === g).map(d => {
        const t = d.tile ? safe(() => d.tile(now, settings(d, {}))) : null, on = added.has(d.id), size = d.start || (d.tile ? 's' : 'm');
        return h('button', { type: 'button', class: `wn-offer ${on ? 'on' : ''}`, 'aria-label': `${on ? 'On your page' : 'Add'}: ${d.name}. ${d.about}`, onClick: () => { if (on) { added.delete(d.id); change(remove(cur(), d.id)); } else { added.add(d.id); sel = d.id; change(add(cur(), d.id, size)); } paint(); } },
          h('span', { class: 'wn-pic', inert: true }, t ? tileEl(d, { ...t, run: null, href: null }, 's') : pic(d, now)),
          h('span', { class: 'wn-say' }, h('b', {}, d.name), h('span', {}, d.about)), h('span', { class: 'wn-plus' }, mark(on ? 'done' : 'add', 18))); })))), h('button', { type: 'button', class: 'btn primary wn-close', onClick: () => addOpen?.close() }, 'Done'));
    paint(); addOpen = sheet([box]); addOpen.box?.classList.add('wn-add-sheet');
  }
  /** The picture of a window that has no small size: the real thing, scaled down. */
  function pic(d, now) { fresh(); const el = d.full ? safe(() => d.full(now, settings(d, {}), 'm')) : null; return el ? h('span', { class: 'card wt wn-mini' }, h('span', { class: 'win-in' }, el)) : h('span', { class: 'card wt wt-s wt-none' }, h('span', { class: 'wt-t' }, d.name), h('span', { class: 'wt-s' }, 'Nothing to show now')); }
  function moreSheet() {
    const box = h('div', {}); let ref = null;
    const sw = (k, on, name, text) => h('button', { type: 'button', class: `menu-row wn-sw ${on ? 'on' : ''}`, role: 'switch', 'aria-checked': String(on), onClick: () => { save(k, !on); render(); paint(); } }, h('span', { class: 'grow' }, h('b', {}, name), h('small', {}, text)), h('i', { 'aria-hidden': 'true' }));
    const paint = () => box.replaceChildren(h('h2', {}, 'This page'), h('div', { class: 'menu-rows' },
      sw('winOne', one(), 'One page for every day', `Off: ${kinds.map(k => k[1].toLowerCase()).join(' and ')} can each have their own`),
      sw('winSmart', smart(), 'Bring up what matters', 'When you open the page, a window can come up, like who is on call during a shift. It never moves while you look.'),
      h('button', { type: 'button', class: 'menu-row', onClick: () => { ref.close(); change({ v: 1, base: true }, { say: 'The page is as it came' }); toast('The page is as it came', 'ok', { action: { label: 'Undo', run: back } }); } }, h('span', { class: 'menu-ic' }, mark('undo')), h('span', { class: 'grow' }, h('b', {}, 'Reset this page'), h('small', {}, 'back to how it came; Undo brings yours back')))),
      h('div', { class: 'tiny dim' }, `Your ${wide() ? 'wide screen' : 'phone'} has its own page. Arranging never changes your data.`));
    paint(); ref = sheet([box]); ref.box?.classList.add('menu-sheet');
  }

  // ── arranging: a hold (or a mouse press) lifts a window, a quick slide still scrolls the page
  function grab(el, id, e) {
    if (e.button || e.target.closest('button')) return; const touch = e.pointerType !== 'mouse', x0 = e.clientX, y0 = e.clientY; let t = 0, on = false, ghost = null, order = [], lastAt = 0, lastX = 0, lastY = 0, raf = 0, px = x0, py = y0;
    const grid = el.parentElement, wins = () => [...grid.children].filter(n => n.dataset.win), z = el.getBoundingClientRect().width / (el.offsetWidth || 1);
    const place = () => { if (ghost) ghost.style.transform = `translate(${(px - x0) / 1}px, ${(py - y0) / 1}px) scale(1.03)`; };
    const lift = () => { on = true; clearTimeout(t); drag = id; sel = id; try { navigator.vibrate?.(12); } catch {} const r = el.getBoundingClientRect(); order = wins().map(n => n.dataset.win);
      ghost = el.cloneNode(true); ghost.classList.add('wn-ghost'); ghost.removeAttribute('data-win'); Object.assign(ghost.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${el.offsetWidth}px`, height: `${el.offsetHeight}px`, zoom: String(z), gridColumn: '', gridRow: '' }); if (z !== 1) { ghost.style.left = `${r.left / z}px`; ghost.style.top = `${r.top / z}px`; } document.body.append(ghost); el.classList.add('wn-hole'); place(); raf = requestAnimationFrame(edge); };
    const over = () => { if (performance.now() - lastAt < 130 || Math.hypot(px - lastX, py - lastY) < 5) return; const n = document.elementsFromPoint(px, py).map(q => q.closest?.('.win')).find(q => q && q !== el && q.parentElement === grid); if (!n) return;
      const a = order.indexOf(id), b = order.indexOf(n.dataset.win); if (a === b || b < 0) return; order.splice(a, 1); order.splice(b, 0, id); lastAt = performance.now(); lastX = px; lastY = py; for (const w of wins()) w.style.order = order.indexOf(w.dataset.win); };
    const edge = () => { if (!on) return; const m = 90, v = py < m + 60 ? -(m + 60 - py) / 7 : py > window.innerHeight - m ? (py - window.innerHeight + m) / 6 : 0; if (v) { scrollBy(0, v); over(); } raf = requestAnimationFrame(edge); };
    const move = (ev) => { if (ev.pointerId !== e.pointerId) return; px = ev.clientX; py = ev.clientY; if (!on) { if (Math.hypot(px - x0, py - y0) > (touch ? 9 : 4)) { if (touch) end(); else lift(); } return; } place(); over(); };
    const hush = (ev) => { if (on) ev.preventDefault(); };
    const end = (ev) => { if (ev && ev.pointerId !== undefined && ev.pointerId !== e.pointerId) return; clearTimeout(t); cancelAnimationFrame(raf); removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); el.removeEventListener('touchmove', hush);
      if (!on) return; on = false; drag = null; ghost?.remove(); const next = inOrder(cur(), order), same = JSON.stringify(next) === JSON.stringify(cur()); if (same || ev?.type === 'pointercancel') { waiting = false; render(); } else { waiting = false; change(next, { say: `${label(id)}, place ${order.indexOf(id) + 1} of ${order.length}` }); } };
    if (touch) t = setTimeout(lift, 190); el.addEventListener('touchmove', hush, { passive: false }); addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }
  function keys(e, id) {
    if (e.target !== e.currentTarget) return; const n = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (n) { e.preventDefault(); sel = id; act.step(id, n); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); act.off(id); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); editSheet(id); } else if (e.key === 'Escape') { e.preventDefault(); done(); }
  }
  function bar() {
    const b = (m, text, run, cls = '', off = false) => h('button', { type: 'button', class: `btn sm ${cls}`, onClick: run, disabled: off || null, 'aria-label': text }, mark(m, 17), h('span', {}, text));
    return h('div', { class: 'wn-bar', role: 'toolbar', 'aria-label': 'Arrange this page' },
      h('div', { class: 'wn-bar-a' }, one() ? h('b', { class: 'wn-one' }, 'Every day') : h('div', { class: 'wn-kinds', role: 'group', 'aria-label': 'Which page' }, kinds.map(([k, n]) => h('button', { type: 'button', class: k === edit ? 'on' : '', 'aria-pressed': String(k === edit), onClick: () => { edit = k; sel = ''; render(); } }, n))), b('done', 'Done', done, 'primary')),
      h('div', { class: 'wn-bar-b' }, b('add', 'Add window', addSheet), b('undo', 'Undo', back, 'ghost', !undo.length), b('more', 'More', moreSheet, 'ghost')));
  }

  function grid(p, now) {
    const cols = columns(window.innerWidth), out = [], order = !edit && lift.length ? [...new Set([...lift.filter(id => has(p, id)), ...p.items.map(x => x.id)])] : p.items.map(x => x.id);
    for (const id of order) {
      const it = p.items.find(x => x.id === id), d = def(id); if (!d || d.hide?.(wide())) continue; const el = content(d, it, now); if (!el && !edit) continue;
      const l = sizesOf(d), size = l.includes(it.size) ? it.size : l[l.length - 1], n = spanOf(size, cols), win = h('div', { class: `win win-${size}`, dataset: { win: id }, style: { gridColumn: `span ${n}` } });
      if (!edit) { win.append(h('div', { class: 'win-in' }, el)); learnHold(win, id); out.push(win); continue; }
      const b = (m, text, run) => h('button', { type: 'button', class: 'wn-b', 'aria-label': `${text}: ${d.name}`, title: text, onClick: run }, mark(m));
      win.append(h('div', { class: 'win-in' }, h('div', { class: 'win-look', inert: true }, el || h('div', { class: 'card wt wt-none' }, h('span', { class: 'wt-s' }, 'Nothing to show now'))),
        h('div', { class: 'win-cover' }, h('b', {}, d.name), h('div', { class: 'win-acts' }, l.length > 1 ? b('size', `Size, now ${sizeName(size)}`, () => { sel = id; act.size(id); }) : null, b('edit', 'Edit', () => editSheet(id)), b('off', 'Take off the page', () => act.off(id))))));
      win.tabIndex = 0; win.setAttribute('role', 'group'); win.setAttribute('aria-label', `${d.name}, ${sizeName(size)}. Arrows move it, Enter edits, Delete takes it off the page`); win.classList.toggle('sel', sel === id);
      win.addEventListener('pointerdown', (e) => grab(win, id, e)); win.addEventListener('keydown', (e) => keys(e, id)); win.addEventListener('contextmenu', (e) => e.preventDefault()); out.push(win);
    }
    return h('div', { class: `wins ${edit ? 'arranging' : ''}`, style: { '--cols': cols } }, ...out);
  }
  function urgent(p, now) {
    const lines = [...safe(() => always(now), []), ...defs().filter(d => d.urgent && ![d.id, ...(d.by || [])].some(id => has(p, id))).flatMap(d => safe(() => d.urgent(now), []))], top = lines.slice(0, 3);
    return lines.length ? h('div', { class: 'win-urgent', role: 'status' }, top.map(l => h('button', { type: 'button', onClick: l.run }, h('i', { 'aria-hidden': 'true' }), h('span', {}, l.text))), lines.length > 3 ? h('div', { class: 'tiny dim' }, `and ${lines.length - 3} more`) : null) : null;
  }
  const arrangeBtn = () => h('button', { type: 'button', class: 'btn sm ghost wn-start', onClick: () => start() }, mark('arrange', 18), 'Arrange this page');
  return {
    editing: () => !!edit, on: (id) => (edit || kept(kind()) ? has(cur(), id) : false), busy: () => (drag ? (waiting = true) : false), start, stop, addSheet: () => { if (!edit) start(); addSheet(); }, arranged: () => { const p = kept(kind()); return !!p && !p.base; },
    open(now = new Date()) { const p = kept(kind()); lift = p && !p.base && smart() ? lifted(p.items.map(x => x.id).filter(def), (id) => safe(() => def(id).smart?.(now), 0)) : []; },
    natural(el) { for (const n of el.querySelectorAll('[data-win]')) if (def(n.dataset.win)) learnHold(n, n.dataset.win); el.append(h('div', { class: 'wn-foot' }, arrangeBtn())); return el; },
    page(now = new Date()) {
      const p = kept(kind()); if (!edit && (!p || p.base)) return null; const q = cur(); live = h('div', { class: 'sr-only', 'aria-live': 'polite' });
      return h('div', { class: 'win-page' }, edit ? bar() : null, live, edit ? null : urgent(q, now), grid(q, now), edit ? h('div', { class: 'small muted wn-tip' }, wide() ? 'Drag a window to move it.' : 'Hold a window, then drag it. A quick slide scrolls.') : h('div', { class: 'wn-foot' }, arrangeBtn()));
    },
    after(root) {
      ro?.disconnect(); const g = root.querySelector('.wins'); if (!g) return;
      const fit = (n) => { const x = n.firstElementChild; if (x) { const s = `span ${Math.max(2, Math.ceil((x.offsetHeight + 16) / 4))}`; if (n.style.gridRow !== s) n.style.gridRow = s; } }, wins = [...g.children]; wins.forEach(fit);
      ro = new ResizeObserver(es => { for (const e of es) if (e.target.parentElement) fit(e.target.parentElement); }); for (const n of wins) if (n.firstElementChild) ro.observe(n.firstElementChild);
      if (edit && sel) { const n = wins.find(w => w.dataset.win === sel); if (n && !document.querySelector('[role="dialog"]')) { const r = n.getBoundingClientRect(); n.focus({ preventScroll: r.top > 60 && r.bottom < window.innerHeight }); } else if (n) n.scrollIntoView({ block: 'nearest' }); }
    },
  };
}
