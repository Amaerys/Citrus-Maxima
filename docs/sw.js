// Citrus 3 service worker — Cloudflare-safe (claude/cloudflare-move.md): Pages answers /index.html with a 308 to /, and a page
// answered from a redirected response fails to open. So the shell is cached as `./` only, every cached response is stored as a
// plain copy, and page loads are answered from the cached `./` when offline. Google APIs and fonts go straight to the network.
const VERSION = '3.5.0';
const CACHE = `citrus-${VERSION}`;
const JS = ['app', 'util', 'google', 'store', 'registry', 'status', 'shifts', 'planner', 'insights', 'reviews', 'inbox', 'planjson', 'calendar', 'organise', 'sync', 'logo', 'dial', 'ui', 'ui-today', 'ui-plan', 'ui-apps', 'ui-settings', 'notify', 'version', 'ui-mind', 'mind-sync', 'dates', 'germany', 'quiet', 'backup', 'ui-backup', 'year', 'ui-year', 'places', 'hint', 'hold', 'icons', 'cards', 'more', 'parse', 'outbox', 'find', 'ui-box',
  ...['mind', 'journal', 'notes', 'lock', 'roster', 'day', 'custom', 'viz', 'bits', 'migrate', 'store', 'store-alerts', 'util', 'journal-ui', 'notes-ui', 'tasks-ui', 'today-ui', 'people', 'feed', 'write-ui', 'prompts'].map((f) => `mind/${f}`)];
const SHELL = ['./', './css/app.css', './css/mind.css', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-512-maskable.png', './icons/apps/dragonfruit.png', ...JS.map((f) => `./js/${f}.js`)];
const plain = async (res) => (res.redirected ? new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers }) : res);

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(SHELL.map(async (u) => { const r = await fetch(new Request(u, { cache: 'reload' })); if (!r.ok) throw new Error(`precache ${u}: ${r.status}`); await c.put(u, await plain(r)); }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('citrus-') && k !== CACHE) await caches.delete(k); await self.clients.claim(); })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // network first (fresh app), the cached shell when offline; never answer with a redirected response
    e.respondWith((async () => {
      try { const r = await fetch(req); if (r.ok && !r.redirected && url.pathname === '/') { const c = await caches.open(CACHE); c.put('./', r.clone()); } return r.redirected ? plain(r) : r; }
      catch { return (await caches.match('./')) || new Response('Citrus is offline and has not been opened here before.', { status: 503, headers: { 'Content-Type': 'text/plain' } }); }
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try { const r = await fetch(req); if (r.ok) c.put(req, await plain(r.clone())); return r; }
    catch { return (await c.match(req, { ignoreSearch: true })) || Response.error(); }
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => { const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); if (all[0]) return all[0].focus(); return self.clients.openWindow('./'); })());
});
