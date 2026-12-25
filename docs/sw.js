// Citrus service worker (from Sudachi 1.11.3): the app starts from this device, at once and whole. A release is fetched in the background,
// checked file by file against the list below, and takes over only when all of it is here: a start never mixes two releases, though in the
// minute after a deploy Cloudflare may still answer with old files beside new ones. Google and the fonts go straight to the network.
const VERSION = '3.13.0';
const CACHE = 'citrus-ac8fbabe5c';
// Every file of the app and the start of its SHA-256 (scripts-bump.sh writes this line). The page is ./ and never index.html: Cloudflare
// answers /index.html with a redirect (308) to /, and a cached redirect cannot open the app offline. It has no sum, because a proxy may add
// to it; it must carry the release's name instead.
const FILES = { './': 'has:content="ac8fbabe5c"', './css/app.css': '2d8a76cb7297d136', './css/mind.css': '110317106ff271dd', './css/tablet.css': '802396f78b05aa0a', './icons/apps/dragonfruit.png': '44b881477809c497', './icons/icon-192.png': '2eafe8bfb28a6eb2', './icons/icon-512-maskable.png': 'ac8e449acb0943d8', './icons/icon-512.png': 'd51e95264a638e60', './icons/icon-maskable.svg': '816cecfba1d59b02', './icons/icon.svg': 'a4ebf3b1085ae238', './js/app.js': '65d39b018079ebd4', './js/backup.js': 'bb626ab05303bbf6', './js/calendar.js': '8c37f7876e8f8a31', './js/cards.js': 'd2f6f4a534786b53', './js/dates.js': 'eb07b4d047f8cd97', './js/dayplan.js': 'ab9cb4f94311337e', './js/dial.js': '76ce09624715c31a', './js/feedback.js': '667c025658a58148', './js/find.js': '5d053644125577f2', './js/germany.js': 'af5a1145f1559cf2', './js/google.js': 'd48b151f209bd934', './js/hint.js': '897106fac19ad334', './js/hold.js': 'd87e5725827a06b5', './js/icons.js': '5875d86a15876433', './js/inbox.js': '296a2afa0a0b4628', './js/insights.js': '1e36f81a16c3e934', './js/logo.js': '1eb7f2f120408cb8', './js/logoplay.js': '59cfe492a4332a75', './js/mind-sync.js': '6bba44b919aafcf9', './js/mind/bits.js': 'e02fdc61539df3c9', './js/mind/custom.js': 'b8d5923637d6dfcd', './js/mind/day.js': 'aad44800bc55a0f9', './js/mind/feed.js': '730ef1184075bdb2', './js/mind/journal-ui.js': '501edf6a2549eb66', './js/mind/journal.js': 'f35fc5d330214007', './js/mind/lock.js': 'c85d03fda70f9838', './js/mind/migrate.js': 'b7155e6fd4d0415f', './js/mind/mind.js': '66238805d5e1ebde', './js/mind/notes-ui.js': '585646bb68f3adf7', './js/mind/notes.js': 'cbba7cce44549dec', './js/mind/people.js': '794e23f59c6e3c22', './js/mind/prompts.js': '82be6fc0d05ddd24', './js/mind/roster.js': '1c8e0319cfe05a19', './js/mind/store-alerts.js': '74eef38e1ac6d81f', './js/mind/store.js': 'f5e2773e59eefa6a', './js/mind/tasks-ui.js': '6574fd09f93f287e', './js/mind/today-ui.js': 'dd08ef3279ebf46b', './js/mind/util.js': '183dadff5dd5cafe', './js/mind/viz.js': '1111c8e62fb0a459', './js/mind/write-ui.js': '6196dfaa37102408', './js/money.js': '0105323a8f43b4e5', './js/more.js': 'a27470e3a7277c41', './js/notify.js': 'f60affff05ffbc54', './js/organise.js': '652f621ea25cec5d', './js/outbox.js': 'd2a934f75b9aaa73', './js/parse.js': 'f29641e9952226ba', './js/patterns.js': 'e54f5384714a7a8c', './js/places.js': '4b438058e6b5aa33', './js/planjson.js': '82b7b2612d3166d4', './js/planner.js': 'ba2ea9365f49ee8b', './js/quiet.js': '25d0aa0385c4a6a0', './js/registry.js': '03d62fe733be371b', './js/road.js': 'bdaf394d06abb87c', './js/seventies.js': '24e70e09aed4a868', './js/shifts.js': '56704b547ca1b39d', './js/status.js': '867beac70b0c2425', './js/store.js': 'ac382072768fb7c5', './js/sync.js': '5545ae5a3742a95b', './js/syncsign.js': 'a80be6493abc0e82', './js/today-windows.js': '7d9708d98c85e24c', './js/turn.js': '62ac75caaf7443a8', './js/typing.js': 'fca2cc5729bd3552', './js/ui-apps.js': '6b56774007c3c94e', './js/ui-backup.js': 'd3aeecb8b1626867', './js/ui-box.js': '5f78b2dfc83335fa', './js/ui-day.js': '985633bd25c5eba4', './js/ui-mind.js': '11077f1ad27fca8d', './js/ui-plan.js': 'c7f34b0488d73632', './js/ui-road.js': '1edbd5d72091c41e', './js/ui-settings.js': '0473544b49d3d6f0', './js/ui-today.js': '60a04659bf0ba5da', './js/ui-year.js': 'f700e5d7ff8595a9', './js/ui.js': 'e1852e3bd71aa6ea', './js/updates.js': 'bc9d3295c419ba57', './js/util.js': '521ed866c376b5f7', './js/version.js': '60c8a1335ff1e16d', './js/windows.js': '97f074e8b09b8177', './js/year.js': 'f7b035d79074e712', './manifest.webmanifest': '1d188a54d8640912' };
const TRIES = 6, PAUSE = 1500;
const here = new URL('./', self.location.href), keyOf = (url) => './' + new URL(url, here).pathname.slice(here.pathname.length);
const isApp = (u) => /^\.\/(index\.html)?$/.test(keyOf(u.href));
const sum = async (buf) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
// a sum, or 'has:…': words that must be in it (the page carries its release in a meta line)
const right = async (res, want) => !want || (want.startsWith('has:') ? (await res.clone().text()).includes(want.slice(4)) : (await sum(await res.clone().arrayBuffer())) === want);
/** One file of this release: from an older cache when it did not change, else from the network, again and again until it is the right one. */
async function get(url, want, old) {
  for (const c of old) { const r = await c.match(url); if (r && await right(r, want)) return r; }
  for (let i = 0; ; i++) {
    try { const r = await fetch(url, { cache: 'no-cache' }); if (r.ok && !r.redirected && await right(r, want)) return r; } catch {}
    if (i + 1 >= TRIES) throw new Error(`This release is not complete yet: ${url}`);
    await new Promise((res) => setTimeout(res, PAUSE * (i + 1)));
  }
}
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const old = await Promise.all((await caches.keys()).filter((k) => k.startsWith('citrus-') && k !== CACHE).map((k) => caches.open(k)));
    const all = await Promise.all(Object.entries(FILES).map(async ([url, want]) => [url, await get(url, want, old)]));   // one that is missing: the install fails, the old release stays, and the next start tries again
    const c = await caches.open(CACHE); for (const [url, r] of all) await c.put(url, r);
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('citrus-') && k !== CACHE) await caches.delete(k); await self.clients.claim(); })());
});
// The open page says when: it has finished starting and nothing is open or being typed (updates.js).
self.addEventListener('message', (e) => { if (e.data === 'go') self.skipWaiting(); });
// This release's files from this device; the network only when one is gone. Whatever the address says (?do=…, words shared to Citrus), the
// page is asked for without its query, so what you share never reaches a server.
async function shellResponse(key) {
  const c = await caches.open(CACHE), hit = await c.match(key); if (hit) return hit;
  try { const r = await fetch(new Request(key)); if (r.ok && !r.redirected && await right(r, FILES[key])) await c.put(key, r.clone()); return r; }
  catch { return key === './' ? new Response('Citrus is offline and has not been opened here before.', { status: 503, headers: { 'Content-Type': 'text/plain' } }) : Response.error(); }
}
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return; const url = new URL(req.url); if (url.origin !== self.location.origin) return;
  const key = req.mode === 'navigate' && isApp(url) ? './' : keyOf(req.url); if (key in FILES) e.respondWith(shellResponse(key));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => { const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); if (all[0]) return all[0].focus(); return self.clients.openWindow('./'); })());
});
