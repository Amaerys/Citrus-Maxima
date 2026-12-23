// Settings › One backup of all your apps (3.4): save, look inside, restore. Everything that can overwrite something asks first and has Undo.
import { h, toast, dmy, ago } from './util.js';
import * as G from './google.js';
import * as ST from './store.js';
import * as B from './backup.js';
import * as MS from './mind/store.js';
import * as MSY from './mind-sync.js';
import { byId, site } from './registry.js';
import { rt, update, updateMore, backupNow, backupList } from './sync.js';
import * as MO from './more.js';
import { card, title, btn, chip, sheet } from './ui.js';

let list = null, busy = '';
const mb = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`), when = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? 'unknown' : `${dmy(iso.length > 10 ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : iso)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export function saveFile(name, obj) { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' })), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }

export function backupCard(rerender) {
  const signed = G.isSignedIn();
  if (signed && !list && rt.citrusFolder) { list = []; backupList().then((l) => { list = l; rerender(); }).catch(() => { list = null; }); }
  const last = list?.[0];
  const make = async () => {
    if (busy) return; busy = 'Reading your apps…'; rerender();
    try { const r = await backupNow((name) => { busy = `Reading ${name}…`; const el = document.getElementById('bk-busy'); if (el) el.textContent = busy; }); list = null; const m = r.backup.missing.length; toast(`Saved ${Object.keys(r.backup.apps).length} apps${m ? `, ${m} left out` : ''}`, 'ok', { label: 'Look inside', run: () => inside(r.backup, r.file.id) }); }
    catch (e) { toast(e.message); } finally { busy = ''; rerender(); }
  };
  const pick = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onChange: async () => { const f = pick.files?.[0]; pick.value = ''; if (!f) return; let j = null; try { j = JSON.parse(await f.text()); } catch {} const c = B.check(j); if (!c.ok) return toast(c.error); inside(c.backup, ''); } });
  return card({ id: 'backup' }, title('One backup of all your apps'),
    h('p', { class: 'small' }, last ? `Last one ${dmy(last.date)} at ${last.time}: ${last.apps} apps, ${mb(last.size)}.` : signed ? 'None yet.' : 'Sign in with Google to make one.', ' Citrus makes one every week by itself.'),
    busy ? h('p', { class: 'small', id: 'bk-busy', role: 'status' }, busy) : h('div', { class: 'row wrap acts' }, btn('Back up now', make, signed ? 'primary' : 'ghost'), btn('Open a backup file', () => pick.click(), 'ghost'), pick),
    list?.length ? h('div', { class: 'bk-list' }, ...list.slice(0, 3).map((b) => row(b)), list.length > 3 ? h('details', {}, h('summary', { class: 'small' }, `${list.length - 3} older`), ...list.slice(3).map((b) => row(b))) : null) : null,
    h('p', { class: 'tiny dim' }, 'Kept in your Drive, in the Citrus folder › Backups. Not inside: Dragonfruit (your patients’ cases never go into this file), Yuzu (it has its own backup in its Settings), photos and PDFs (they stay as files on your Drive).'));
}
const row = (b) => h('button', { type: 'button', class: 'bk-row', onClick: async (e) => { const el = e.currentTarget; el.disabled = true; try { const c = B.check(await G.readJson(b.id)); if (!c.ok) toast(c.error); else inside(c.backup, b.id); } catch (x) { toast(x.message); } finally { el.disabled = false; } } },
  h('b', {}, `${dmy(b.date)} ${b.time}`), h('span', { class: 'tiny dim' }, `${b.apps} apps · ${mb(b.size)}`), h('span', { 'aria-hidden': 'true' }, '›'));

/** What is in one backup, app by app. id: its Drive id ('' for a file from this device). */
function inside(b, id) {
  let close = () => {};
  const line = (appId, a) => {
    const src = B.SOURCES.find((s) => s.id === appId), own = appId === 'citrus' || appId === 'mind', part = () => B.partOf(appId, a.data);
    const act = own ? btn('Restore', () => { close(); ownSheet(b); }, 'sm')
      : src?.link && id ? h('a', { class: 'btn sm', href: `${site(byId(appId).url.replace(/^https:\/\/([a-z]+)\..*$/, '$1'))}?from=citrus&do=restore&file=${encodeURIComponent(id)}`, target: '_blank', rel: 'noopener' }, `Open in ${a.name}`)
        : src?.paste ? btn('Copy its part', () => navigator.clipboard.writeText(JSON.stringify(part())).then(() => toast(`Copied. In ${a.name}: ${src.where}, paste it there`), () => toast('This browser did not allow copying')), 'sm')
          : btn('Save its part', () => { saveFile(`${a.name.toLowerCase()}-from-${B.fileName(new Date(b.at))}`, part()); toast(`Saved. In ${a.name}: ${src?.where || 'Settings › Backup'}`); }, 'sm');
    return h('div', { class: 'bk-app' }, h('div', { class: 'grow' }, h('b', {}, a.name), h('div', { class: 'tiny dim' }, `${a.entries.toLocaleString('en')} entries · saved ${when(a.savedAt)}`),
      src?.paste ? h('div', { class: 'tiny warn' }, `Pasting it in ${a.name} replaces what ${a.name} has now.`) : src?.adds ? h('div', { class: 'tiny dim' }, `${a.name} adds it to what is there and removes nothing.`) : null), act);
  };
  close = sheet(`Backup of ${when(b.at)}`, [
    h('p', { class: 'small' }, id ? 'Each app opens its own part, shows you what is in it beside what you have now, and changes nothing until you choose.' : 'A file from this device. Save an app’s part, then open it in that app.'),
    ...Object.entries(b.apps).filter(([k]) => k !== 'mind').map(([k, a]) => line(k, k === 'citrus' ? { ...a, name: 'Citrus and Mind', entries: a.entries + (b.apps.mind?.entries || 0) } : a)),
    b.missing.length ? h('div', { class: 'small' }, h('b', {}, 'Not in it: '), b.missing.map((m) => `${m.name} (${m.why})`).join(', ')) : null,
    h('div', { class: 'row wrap acts' }, btn('Save the whole file on this device', () => saveFile(B.fileName(new Date(b.at)), b), 'ghost'))]);
}
/** Citrus and Mind: the choice, with what is newer said first. */
function ownSheet(b) {
  const { more, ...own } = b.apps.citrus?.data || {}, c = b.apps.citrus ? own : null, m = b.apps.mind?.data, nowAt = Math.max(B.lastChange(rt.s), MO.lastChange(rt.more), +MS.get().updatedAt || 0), then = Math.max(B.lastChange(c), MO.lastChange(more), +m?.updatedAt || 0), older = nowAt > then; let close = () => {};
  const go = (merge) => {
    close(); const before = rt.s, moreBefore = rt.more, mindBefore = MS.get();
    if (c) update((s) => (merge ? ST.merge(s, c) : B.putBack(s, c)));
    if (more) updateMore((x) => (merge ? MO.merge(x, more) : MO.putBack(x, more)));
    if (m) MS.replaceState(merge ? MS.mergeStates(MS.get(), m) : m, { bump: true });
    document.dispatchEvent(new Event('citrus:render'));
    toast(merge ? 'Merged into what you have' : 'Restored', 'ok', { label: 'Undo', run: () => { if (c) update((s) => B.putBack(s, before)); if (more) updateMore((x) => MO.putBack(x, moreBefore)); if (m) { if (!MS.undoReplace()) MS.replaceState(mindBefore, { bump: true }); } document.dispatchEvent(new Event('citrus:render')); toast('Back as it was'); } });
  };
  const row2 = (l, x, y) => [h('b', {}, l), h('span', {}, String(x)), h('span', {}, String(y))], n = (s, k) => Object.keys(s?.[k] || {}).length, mine = MSY.strip(MS.get());
  close = sheet('Restore Citrus and Mind?', [
    h('div', { class: 'bk-cmp' }, h('span', {}), h('b', {}, 'Backup'), h('b', {}, 'Now'), ...row2('Saved', when(b.at), nowAt ? when(new Date(nowAt).toISOString()) : 'nothing yet'), ...row2('Journal pages', n(m, 'journal'), n(mine, 'journal')), ...row2('Notes', n(m, 'notes'), n(mine, 'notes')), ...row2('Tasks', n(m, 'tasks'), n(mine, 'tasks')), ...row2('Habits', n(m, 'habits'), n(mine, 'habits')), ...row2('Goals', c ? ST.live(c, 'goals').length : 0, ST.live(rt.s, 'goals').length)),
    older ? h('p', { class: 'small warn' }, 'What you have now is newer than this backup. “Merge” keeps your newer changes.') : null,
    h('p', { class: 'tiny dim' }, 'Merge keeps both: for each page, note or task the newest edit wins. Replace puts everything back exactly as it was then, on your other devices too. You can undo either.'),
    h('div', { class: 'row wrap acts' }, btn('Merge into mine', () => go(true), 'primary'), btn('Replace everything', () => go(false), 'ghost'), btn('Cancel', () => close(), 'ghost'))]);
}
export const backupListChanged = () => { list = null; };
