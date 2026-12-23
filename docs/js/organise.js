// The Drive organiser (claude/drive-layout.md): one "Citrus" folder at the top of My Drive, nested by area. Folders are found by
// their tag (appProperties.citrusApp / citrusArea), so moving or renaming them never breaks an app. This moves each app's folder
// to its place, gives it its current name (Opus, Broom, Vehicular…), and writes 00 Hub/Map.json + README.md. Nothing is deleted.
import { APPS, AREAS, ROOT, byId, targetPath, areaOf } from './registry.js';

let running = null;
export function organise(G, statuses = {}, opts = {}) { if (!running) running = run(G, statuses, opts).finally(() => { running = null; }); return running; }

async function run(G, statuses, { dry = false } = {}) {
  const rep = { moved: [], renamed: [], missing: [], skipped: [], errors: [], map: null };
  // the root and every area folder, each found by tag (created and tagged when missing)
  let root = await G.tagged('root', 'citrusArea');
  if (!root) {
    const named = (await G.list(`'root' in parents and name='${ROOT}' and mimeType='application/vnd.google-apps.folder' and trashed=false`, { orderBy: 'createdTime' }))[0];
    root = named?.id || (dry ? '' : (await G.mkdir(ROOT, 'root', { citrusArea: 'root' })).id);
    if (named && !dry) await G.patchMeta(named.id, { appProperties: { citrusArea: 'root' } });
  }
  const areaIds = {};
  async function area(id) {
    if (areaIds[id]) return areaIds[id];
    let f = await G.tagged(id, 'citrusArea');
    if (!f) {
      const a = areaOf(id); let parent = root;
      for (let i = 0; i < a.path.length; i++) {
        const last = i === a.path.length - 1, name = a.path[i];
        const ex = await G.child(parent, name, { folder: true });
        if (ex) { if (last && !dry) await G.patchMeta(ex.id, { appProperties: { citrusArea: id } }); parent = ex.id; }
        else parent = dry ? '' : (await G.mkdir(name, parent, last ? { citrusArea: id } : undefined)).id;
      }
      f = parent;
    }
    return (areaIds[id] = f);
  }
  const folderOf = {};
  for (const app of APPS) {
    try {
      if (app.removed) { rep.skipped.push(app.id); continue; }
      const id = await G.tagged(app.id); if (!id) { rep.missing.push(app.id); continue; }
      folderOf[app.id] = id;
      const st = statuses[app.id];
      if (!app.noApp && !st?.byTag) { rep.skipped.push(app.id); continue; }   // only apps that say they find their folder by tag are moved; the rest stay put
      const m = await G.meta(id);
      const parent = app.inside ? folderOf[app.inside] || (await G.tagged(app.inside)) : await area(app.area);
      if (!parent) continue;
      const patch = {}; let params = '';
      if (m.name !== app.folder) { patch.name = app.folder; rep.renamed.push(`${m.name} → ${app.folder}`); }
      if (!(m.parents || []).includes(parent)) { params = `&addParents=${parent}&removeParents=${(m.parents || []).join(',')}`; rep.moved.push(app.id); }
      if (!dry && (patch.name || params)) await G.patchMeta(id, patch, params);
    } catch (e) { rep.errors.push(`${byId(app.id)?.name || app.id}: ${e.message}`); }
  }
  // the map, for people and for connector-based apps that find folders by id
  const map = { citrusMap: 2, updatedAt: new Date().toISOString(), about: 'Every app in the Citrus family keeps its Drive files in one folder, found by the tag appProperties.citrusApp = <id>. Paths are for people; apps use the tag.',
    apps: APPS.filter((a) => !a.removed).map((a) => ({ id: a.id, name: a.name, folderId: folderOf[a.id] || null, path: folderOf[a.id] ? targetPath(a).join('/') : null, url: a.url || null })), areas: AREAS.map((a) => ({ id: a.id, path: [ROOT, ...a.path].join('/') })) };
  rep.map = map;
  if (!dry) {
    try {
      const hub = await area('hub');
      await G.putJson(hub, 'Map.json', map);
      const lines = ['# Citrus — where everything lives', '', `Updated ${map.updatedAt.slice(0, 10)} by Citrus. Apps find their folders by tag, never by path, so these folders can be moved or renamed safely.`, '',
        ...AREAS.filter((a) => a.id !== 'archive').map((a) => { const apps = map.apps.filter((x) => byId(x.id)?.area === a.id && x.folderId); return apps.length ? `## ${[ROOT, ...a.path].join(' / ')}\n${apps.map((x) => `- **${x.name}** (${x.id})${x.url ? ` — ${x.url}` : ''}`).join('\n')}\n` : ''; }).filter(Boolean)];
      await G.putJson(hub, 'README.md', null, { text: lines.join('\n'), mime: 'text/markdown' });
    } catch (e) { rep.errors.push(`Map: ${e.message}`); }
  }
  return rep;
}
