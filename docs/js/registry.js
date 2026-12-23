// The Citrus family: every app, its area, its Cloudflare address (claude/cloudflare-move.md, 09/12/2026) and its Drive folder.
// `id` is the app's internal id: the tag on its Drive folder (appProperties.citrusApp) and the `app` in its status.json. Several apps
// were renamed on 26/11/2026 and kept their ids (Opus = mandarin, Sudachi = clementine, Broom = calamansi, Vehicular = autolime,
// MyLibrary = sudachi, SinSet = orange). Pure, no DOM.
export const DOMAIN = 'citrusgrove.dev';
export const site = (sub) => `https://${sub}.${DOMAIN}/`;
export const ROOT = 'Citrus';
export const AREAS = [
  { id: 'hub', path: ['00 Hub'], title: 'Hub' },
  { id: 'work', path: ['Work'], title: 'Work' },
  { id: 'life', path: ['Life'], title: 'Life' },
  { id: 'medicine', path: ['Learning', 'Medicine'], title: 'Learning · Medicine' },
  { id: 'languages', path: ['Learning', 'Languages'], title: 'Learning · Languages' },
  { id: 'science', path: ['Learning', 'Science'], title: 'Learning · Science' },
  { id: 'tech', path: ['Learning', 'Tech'], title: 'Learning · Tech' },
  { id: 'study', path: ['Learning'], title: 'Learning' },
  { id: 'handoffs', path: ['Handoffs'], title: 'Handoffs' },
  { id: 'archive', path: ['Archive'], title: 'Archive' },
];
const A = (id, name, area, sub, folder, color, icon, blurb, extra = {}) => ({ id, name, area, url: sub ? site(sub) : '', folder, color, icon, blurb, ...extra });
export const APPS = [
  A('citrus', 'Citrus', 'hub', 'citrus', 'Citrus', '#ff7a1a', '🍊', 'The hub: Today, Plan, goals', { noApp: true }),
  A('claude', 'Claude inbox', 'hub', '', 'Claude', '#c58cff', '✨', 'Things Claude sends you', { noApp: true }),
  A('rotas', 'Rotas', 'work', '', 'Rotas', '#8fb3ff', '📅', 'Monthly rota files (Opus reads them)', { noApp: true }),
  A('mandarin', 'Opus', 'work', 'opus', 'Opus', '#8a919c', '🗓️', 'Shifts, team, nurses, leave, career', { tab: 'work' }),
  A('clementine', 'Sudachi', 'life', 'sudachi', 'People - Sudachi', '#ff4d5e', '🫂', 'Friends, family, outings, birthdays', { tab: 'people' }),
  A('calamansi', 'Broom', 'life', 'broom', 'Home - Broom', '#9fd94a', '🧹', 'Chores, flatmates, supplies, bills', { tab: 'home' }),
  A('zest', 'Zest', 'life', 'zest', 'Food & Cooking - Zest', '#ffc21a', '🍋', 'Recipes, meals, fridge, shopping', { tab: 'home' }),
  A('autolime', 'Vehicular', 'life', 'vehicular', 'Car - Vehicular', '#f5b931', '🚗', 'Service, papers, fuel, trips', { tab: 'home' }),
  A('bergamot', 'Bergamot', 'life', '', 'Mind & Journal - Bergamot', '#c9d86a', '🫖', 'Now the Mind tab in Citrus', { removed: true }),
  A('mind', 'Mind', 'hub', '', '', '#c9d86a', '🫖', 'Journal, notes, tasks, habits: the Mind tab', { noApp: true, inCitrus: true }),
  A('sudachi', 'MyLibrary', 'life', 'mylibrary', 'Media - MyLibrary', '#8fdc5e', '📚', 'Books, shows, films, games, music', { tab: 'mind' }),
  A('orange', 'SinSet', 'life', 'sinset', 'Fitness - SinSet', '#ffcc00', '🦴', 'Training and readiness', { tab: 'body' }),
  A('yuzu', 'Yuzu', 'study', 'yuzu', 'Flashcards - Yuzu', '#f2d34b', '🍋', 'Flashcards and the story decks: Mephisto, Bassiet, Medicine::Clinical', { tab: 'study' }),
  A('buffer', 'Buffer', 'medicine', '', 'Blood gases - Buffer', '#5ec8ff', '🫧', 'Now a Yuzu deck (Medicine::Clinical)', { removed: true, movedTo: 'yuzu' }),
  A('sinus', 'Sinus', 'medicine', 'sinus', 'ECG - Sinus', '#ff5f6d', '💓', 'ECG learning', { tab: 'study' }),
  A('embergine', 'Embergine', 'medicine', '', 'Arrest sim - Embergine', '#f26a1b', '🔥', 'Now a Yuzu deck (Medicine::Clinical)', { removed: true, movedTo: 'yuzu' }),
  A('galen', 'Galen', 'medicine', '', 'History & exam - Galen', '#7fd1b9', '🩺', 'Now a Yuzu deck (Medicine::Clinical)', { removed: true, movedTo: 'yuzu' }),
  A('bassiet', 'Bassiet', 'medicine', '', 'Step 1 - Bassiet', '#e07bff', '🧫', 'Now a Yuzu deck and book', { removed: true, movedTo: 'yuzu' }),
  A('atls', 'ATLS', 'medicine', '', 'Trauma - ATLS', '#ff9f43', '🚑', 'Now a Yuzu deck (Medicine::Clinical)', { removed: true, movedTo: 'yuzu' }),
  A('dragonfruit', 'Dragonfruit', 'medicine', 'dragonfruit', 'ER & OH clinic - Dragonfruit', '#ff4f9a', '🐉', 'ER and occupational health notes', { tab: 'work', logo: './icons/apps/dragonfruit.png' }),
  A('kumquat', 'Kumquat', 'science', '', 'Biostatistics - Kumquat', '#ff6a13', '📊', 'Now a Yuzu deck (Medicine::Clinical)', { removed: true, movedTo: 'yuzu' }),
  A('lime', 'Lime', 'tech', 'lime', 'Programming - Lime', '#7bd88f', '💻', 'Programming', { tab: 'study' }),
  // Deleted apps (15/12/2026): Mephisto, Bassiet, and Buffer, Embergine, Galen, ATLS and Kumquat (the Medicine::Clinical wings) are decks
  // inside Yuzu now; Bergamot is the Mind tab. Their Drive folders stay where they are; Citrus no longer shows, reads or links them,
  // and anything that pointed at one (a goal, a block) opens its successor (`movedTo`).
  A('mephisto', 'Mephisto', 'languages', '', 'German - Mephisto', '#c58cff', '🇩🇪', 'Now a Yuzu deck', { removed: true, movedTo: 'yuzu' }),
  A('yuzu-data', 'Yuzu collection', 'study', '', 'collection & media', '#f2d34b', '🗂️', 'Cards and media', { noApp: true, inside: 'yuzu' }),
  A('handoff', 'Clinical reasoning inbox', 'handoffs', '', 'Clinical reasoning inbox', '#9aa0b1', '🔁', 'Cases handed off for later', { noApp: true }),
];
for (const a of APPS) if (a.url && !a.logo) a.logo = `${a.url}icons/icon-192.png`;
export const byId = (id) => APPS.find((a) => a.id === id) || null;
export const isRemoved = (id) => !!byId(id)?.removed;
/** The app to use for an id: a deleted app's successor (Bassiet → Yuzu), else the id itself. */
export const liveId = (id) => { const a = byId(id); return a?.removed && a.movedTo ? a.movedTo : id; };
/** Apps people use (shown in the Apps tab and on Today), in a stable order. */
export const familyApps = () => APPS.filter((a) => !a.noApp && !a.removed);
export const areaOf = (id) => AREAS.find((a) => a.id === id) || null;
/** Apps grouped by area for the directory. */
export function directory() {
  return AREAS.filter((a) => a.id !== 'archive' && a.id !== 'hub').map((a) => ({ ...a, apps: familyApps().filter((x) => x.area === a.id) })).filter((a) => a.apps.length);
}
/** Where a folder should live: ['Citrus', ...area path, folder] (the collection sits inside Yuzu's own folder). */
export function targetPath(app) {
  if (app.inside) { const parent = byId(app.inside); return [...targetPath(parent), app.folder]; }
  return [ROOT, ...(areaOf(app.area)?.path || []), app.folder];
}
/** The app's own address for links: always the new Cloudflare one, even when an old status file still names a github.io address. */
export function appUrl(id, status) {
  const a = byId(id);
  if (a?.url) return a.url;
  const u = String(status?.url || '');
  return /^https:\/\//.test(u) && !/github\.io/.test(u) ? u : '';
}
/** A deep link into an app: its action url (moved onto the app's new address if it still points at github.io) + from=citrus. */
export function deepLink(id, actionUrl, status) {
  const base = appUrl(id, status);
  let u = String(actionUrl || base || '');
  if (/github\.io/.test(u) && base) { try { const x = new URL(u); u = base + (x.search || '') + (x.hash || ''); } catch { u = base; } }
  if (!/^https:\/\//.test(u)) return '';
  try { const x = new URL(u); x.searchParams.set('from', 'citrus'); return x.href; } catch { return ''; }
}
