// End-to-end: a Cloudflare-Pages-like server (308 on /index.html) + a fake Google Drive/Calendar. Run: node test/e2e.cjs
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', 'docs'), SHOTS = path.join(__dirname, 'shots');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let offline = false;
const server = http.createServer((req, res) => {
  if (offline) { req.socket.destroy(); return; }
  const u = new URL(req.url, 'http://x');
  if (u.pathname.endsWith('/index.html')) { res.writeHead(308, { Location: u.pathname.replace(/index\.html$/, '') + u.search }); return res.end(); }
  let p = path.join(ROOT, decodeURIComponent(u.pathname)); if (u.pathname.endsWith('/')) p = path.join(p, 'index.html');
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); fs.createReadStream(p).pipe(res);
});

// ---- fake Google
const pad = (n) => String(n).padStart(2, '0'), key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = (i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; };
const files = {}; let nid = 0; const log = [];
const mk = (name, parent, { props = {}, folder = false, content = null } = {}) => { const id = `id${++nid}`; files[id] = { id, name, parents: parent ? [parent] : ['root'], mimeType: folder ? 'application/vnd.google-apps.folder' : 'application/json', appProperties: props, createdTime: new Date(nid * 1000).toISOString(), modifiedTime: new Date().toISOString(), content: content == null ? null : typeof content === 'string' ? content : JSON.stringify(content) }; return id; };
const root = mk('Citrus', null, { folder: true, props: { citrusArea: 'root' } });
const hub = mk('00 Hub', root, { folder: true, props: { citrusArea: 'hub' } });
const cit = mk('Citrus', hub, { folder: true, props: { citrusApp: 'citrus' } });
mk('plan.json', cit, { content: { app: 'citrus', goals: { time: [{ id: 'g-usmle', name: 'USMLE Step 1', hoursPerWeek: 8, kind: 'study' }, { id: 'g-german', name: 'German (Mephisto)', hoursPerWeek: 5, kind: 'study' }, { id: 'g-gym', name: 'Gym', hoursPerWeek: 4, kind: 'fitness' }, { id: 'g-social', name: 'Friends/family', hoursPerWeek: 4, kind: 'social' }], aims: [], resolutions: [] }, blocks: [] } });
// the old Citrus's state.json (made-up): Mind data to bring over once
mk('state.json', cit, { content: { app: 'citrus', updatedAt: 5, tasks: { ot1: { title: 'Renew the BLS card', due: key(day(3)), est: 30, aimId: 'oa1', at: 3 } }, habits: { oh1: { name: 'Walk', emoji: '🚶', freq: { type: 'daily' }, at: 3 } },
  habitLog: { oh1: { [key(day(-1))]: { v: 1, at: 3 } } }, reflections: { or1: { date: key(day(-30)), method: 'journal', answers: { text: 'A quiet test day at the beach' }, mood: 4, at: 3 } },
  memos: { om1: { title: 'Ideas', body: 'Some ideas', at: 3 } }, aims: { oa1: { id: 'oa1', title: 'Keep my certificates current', status: 'active' } } } });
const now = new Date(), iso = now.toISOString();
const opus = mk('Mandarin', root, { folder: true, props: { citrusApp: 'mandarin' } });
mk('journal.json', opus, { content: { app: 'mandarin', kind: 'journal-feed', contract: 1, updatedAt: iso, entries: [{ id: key(day(-3)), date: key(day(-3)), title: 'UPV night', text: 'Quiet test night', mood: 4 }] } });
mk('shifts.json', opus, { content: { app: 'mandarin', me: { name: 'Test' }, days: [
  { date: key(day(0)), kind: 'work', code: 'D1', label: 'Day ER', start: '09:00', end: '21:00', with: ['A', 'B'] },
  { date: key(day(1)), kind: 'work', code: 'N1', label: 'Night ER', start: '21:00', end: '09:00', overnight: true },
  { date: key(day(2)), kind: 'off' }, { date: key(day(3)), kind: 'off' }, { date: key(day(4)), kind: 'work', code: 'D1', label: 'Day ER', start: '09:00', end: '21:00' }] } });
mk('status.json', opus, { content: { app: 'mandarin', updatedAt: iso, drive: { byTag: true }, summary: 'Day shift today', extra: { weekHours: 36, weekCap: 48, today: { date: key(day(0)), kind: 'work', code: 'D1', label: 'Day ER' } } } });
const yz = mk('Yuzu', root, { folder: true, props: { citrusApp: 'yuzu' } });
mk('status.json', yz, { content: { app: 'yuzu', updatedAt: iso, due: 634, drive: { byTag: true }, actions: [{ id: 'review', label: 'Review cards', url: 'https://amaerys.github.io/yuzu/?do=review', minutes: 20 }], metrics: [{ key: 'cards-due', label: 'Cards due', value: 634 }], asks: [{ date: key(day(2)), title: 'Yuzu reviews', minutes: 25 }] } });
const zmonths = (k, o) => ({ months: { [k]: o } }), YM = key(day(0)).slice(0, 7);
const ss = mk('SinSet', root, { folder: true, props: { citrusApp: 'orange' } });
mk('status.json', ss, { content: { app: 'orange', updatedAt: iso, next: { title: 'Upper body', minutes: 45 }, metrics: [{ key: 'sessions', label: 'Sessions this week', value: 1, goal: 3 }], extra: zmonths(YM, { workouts: 7, minutes: 320 }) } });
const zs = mk('Zest', root, { folder: true, props: { citrusApp: 'zest' } });
mk('status.json', zs, { content: { app: 'zest', updatedAt: iso, today: { date: key(day(0)) }, extra: { meals: [{ name: 'Lentil soup', slot: 'dinner' }], shopping: ['eggs', 'milk', 'spinach', 'rice'], nutrition: { today: { protein: 60, fibre: 12, kcal: 1400, goal: { protein: 120 } } } } } });
// each app's own data, for the one backup (made up): Zest in a core and two parts, SinSet's own daily file
mk('state.json', zs, { content: { app: 'zest', layout: 2, parts: 2, updatedAt: 5, settings: {} } }); mk('part-00.json', zs, { content: { part: 0, meals: { m1: { id: 'm1', date: key(day(-1)), text: 'Lentil soup', at: 3 } } } }); mk('part-01.json', zs, { content: { part: 1, recipes: { r1: { title: 'Lentil soup', at: 1 } } } });
mk('orange-2026-12-20.json', mk('backups', ss, { folder: true }), { content: { app: 'orange-tracker', schemaVersion: 5, lifts: [], routines: [], sessions: [{ id: 's1' }] } });
const cl = mk('Claude', hub, { folder: true, props: { citrusApp: 'claude' } });
mk('status.json', cl, { content: { app: 'claude', updatedAt: iso, inbox: [{ id: 'p1', type: 'posting', title: 'New nurse postings for January' }, { id: 't1', type: 'task', title: 'Read the new chest-pain pathway', date: key(day(2)), minutes: 30 }] } });
mk('yuzu-review-2026-12-07.json', cl, { content: { schema: 1, app: 'yuzu', week: { start: '2026-12-07', end: '2026-12-13' }, kind: 'review', headline: 'Reviews held steady; backlog grew on night weeks.', score: { value: 72, why: 'steady' }, focus: ['Clear 100 cards on off days'], needsYou: [], shipped: [] } });
const calEvents = { primary: [{ id: 'ev1', summary: 'Dentist', start: { dateTime: new Date(day(2).getTime() + 11 * 3600e3).toISOString() }, end: { dateTime: new Date(day(2).getTime() + 12 * 3600e3).toISOString() } }] };
const calList = [{ id: 'primary', summary: 'Me', accessRole: 'owner', primary: true }];

function qmatch(q, f) {
  const parts = q.split(' and ').map((s) => s.trim()); let i = 0;
  for (; i < parts.length; i++) {
    const p = parts[i];
    if (p === 'trashed=false') continue;
    let m;
    if ((m = /^mimeType='(.+)'$/.exec(p))) { if (f.mimeType !== m[1]) return false; continue; }
    if ((m = /^'(.+)' in parents$/.exec(p))) { if (!f.parents.includes(m[1])) return false; continue; }
    if ((m = /^name='(.+)'$/.exec(p))) { if (f.name !== m[1].replace(/\\'/g, "'")) return false; continue; }
    if ((m = /^name contains '(.+)'$/.exec(p))) { if (!f.name.includes(m[1])) return false; continue; }
    if ((m = /^appProperties has \{ key='(.+)'$/.exec(p))) { const v = /^value='(.+)' \}$/.exec(parts[++i])[1]; if (f.appProperties?.[m[1]] !== v) return false; continue; }
    throw new Error('q? ' + p);
  }
  return true;
}
const pub = (f) => { const { content, ...m } = f; return { ...m, size: String((content || '').length) }; };
async function google(route) {
  const req = route.request(), u = new URL(req.url()), meth = req.method(); let body = req.postData() || '';
  const J = (o, s = 200) => route.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o) });
  log.push(`${meth} ${u.pathname}`);
  let m;
  if (u.pathname === '/drive/v3/files' && meth === 'GET') return J({ files: Object.values(files).filter((f) => qmatch(u.searchParams.get('q'), f)).sort((a, b) => a.createdTime.localeCompare(b.createdTime)).map(pub) });
  if (u.pathname === '/drive/v3/files' && meth === 'POST') { const b = JSON.parse(body); const id = mk(b.name, b.parents?.[0], { folder: true, props: b.appProperties || {} }); return J(pub(files[id])); }
  if ((m = /^\/drive\/v3\/files\/([^/]+)$/.exec(u.pathname))) {
    const f = files[m[1]]; if (!f) return J({ error: { message: 'nf' } }, 404);
    if (meth === 'GET' && u.searchParams.get('alt') === 'media') return route.fulfill({ status: 200, contentType: 'application/json', body: f.content || '' });
    if (meth === 'GET') return J(pub(f));
    if (meth === 'PATCH') { const b = JSON.parse(body || '{}'); if (b.name) f.name = b.name; if (b.appProperties) f.appProperties = { ...f.appProperties, ...b.appProperties }; const add = u.searchParams.get('addParents'); if (add) f.parents = [add]; f.modifiedTime = new Date().toISOString(); return J(pub(f)); }
  }
  if ((m = /^\/upload\/drive\/v3\/files(?:\/([^/]+))?$/.exec(u.pathname))) {
    const parts = body.split(/--citrus[a-z0-9]+/).filter((x) => x.includes('\r\n\r\n')); const meta = JSON.parse(parts[0].split('\r\n\r\n')[1].trim()); const content = parts[1].split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, '');
    let id = m[1]; if (!id) id = mk(meta.name, meta.parents?.[0], { content }); else files[id].content = content;
    Object.assign(files[id].appProperties, meta.appProperties || {}); files[id].modifiedTime = new Date(Date.now() + nid).toISOString(); log.push(`UPLOAD ${meta.name}`);
    return J(pub(files[id]));
  }
  if (u.pathname === '/calendar/v3/users/me/calendarList') return J({ items: calList });
  if (u.pathname === '/calendar/v3/calendars' && meth === 'POST') { const c = { id: 'citruscal', summary: 'Citrus', accessRole: 'owner' }; calList.push(c); calEvents.citruscal = []; return J(c); }
  if ((m = /^\/calendar\/v3\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/.exec(u.pathname))) {
    const cal = decodeURIComponent(m[1]), list = (calEvents[cal] ||= []);
    if (meth === 'GET') return J({ items: list });
    if (meth === 'POST') { const e = { ...JSON.parse(body), id: `e${++nid}` }; list.push(e); return J(e); }
    if (meth === 'PATCH') { const e = list.find((x) => x.id === m[2]); Object.assign(e, JSON.parse(body)); return J(e); }
    if (meth === 'DELETE') { const i = list.findIndex((x) => x.id === m[2]); if (i >= 0) list.splice(i, 1); return route.fulfill({ status: 204, body: '' }); }
  }
  if (u.pathname.includes('userinfo')) return J({ email: 'test@example.com' });
  return J({ error: { message: `unhandled ${meth} ${u.pathname}` } }, 400);
}

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch(); let fails = 0;
  const ok = (c, msg) => { if (!c) { fails++; console.error('FAIL', msg); } else console.log('ok', msg); };
  const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, serviceWorkers: 'allow' });
  await ctx.route(/googleapis\.com\/(drive|upload|calendar|oauth2)/, google);
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await ctx.route(/citrusgrove\.dev|accounts\.google\.com/, (r) => r.abort());
  await ctx.addInitScript(() => { if (!localStorage.getItem('citrus.token')) localStorage.setItem('citrus.token', JSON.stringify({ access_token: 'fake', exp: Date.now() + 3600e3 })); });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}/index.html?sw`);
  ok(page.url() === `${base}/` || page.url().startsWith(`${base}/?`) || page.url() === `${base}/`, `308 lands on / (${page.url()})`);
  await page.waitForFunction(() => window.__citrus && !window.__citrus.rt.syncing && window.__citrus.rt.lastSync, null, { timeout: 20000 });
  const rt = await page.evaluate(() => ({ problems: window.__citrus.rt.problems, apps: Object.keys(window.__citrus.rt.statuses), goals: Object.values(window.__citrus.rt.s.goals).map((g) => g.name), imported: window.__citrus.rt.s.imported }));
  console.log(rt);
  ok(!rt.problems.length, 'sync without problems'); ok(rt.apps.includes('yuzu') && rt.apps.includes('claude'), 'statuses read'); ok(rt.goals.length === 4 && rt.imported, 'old goals imported');
  ok(Object.values(files).some((f) => f.name === 'citrus-state.json'), 'citrus-state.json written'); ok(Object.values(files).filter((f) => f.name === 'plan.json').length === 1, 'plan.json updated in place');
  ok(files[Object.keys(files).find((k) => files[k].name === 'plan.json')].content.includes('"contract":2'), 'plan.json is contract 2');
  await page.waitForTimeout(400);
  ok(await page.locator('.hero .dial').count() === 1, 'hero dial'); ok(await page.locator('.an').count() >= 2, 'a line per app on Today');
  ok(await page.locator('text=New nurse postings').count() >= 1, 'Claude inbox shown');
  await page.screenshot({ path: `${SHOTS}/phone-today.png`, fullPage: true });
  // plan: accept all
  await page.keyboard.press('2'); await page.waitForTimeout(300);
  const sugBefore = await page.evaluate(async () => (await import('./js/sync.js')).suggestions(7).list.length); ok(await page.locator('.pd').count() === 7, 'a line per day'); ok(sugBefore > 0, `suggestions shown (${sugBefore})`);
  await page.screenshot({ path: `${SHOTS}/phone-plan.png`, fullPage: true });
  const acc = page.locator('.week button', { hasText: /^Keep the whole plan/ }); ok(await acc.count() === 1, 'keep all on week');
  await acc.first().click(); await page.locator('.scrim button', { hasText: /^Keep$/ }).click(); await page.waitForTimeout(300);
  const blocks = await page.evaluate(() => Object.values(window.__citrus.rt.s.blocks).filter((b) => b.status === 'accepted').length); ok(blocks >= sugBefore - 2, `blocks accepted (${blocks})`);
  await page.evaluate(() => window.__citrus.rt.lastSync = 0); await page.keyboard.press('r');
  await page.waitForFunction(() => !window.__citrus.rt.syncing, null, { timeout: 20000 }); await page.waitForTimeout(500);
  ok((calEvents.citruscal || []).length > 0, `blocks on Citrus calendar (${(calEvents.citruscal || []).length})`);
  const before = calEvents.citruscal.length; await page.keyboard.press('r'); await page.waitForTimeout(1500); ok(calEvents.citruscal.length === before, 'no duplicate events on resync');
  // apps + settings
  await page.keyboard.press('4'); await page.waitForTimeout(300); ok(await page.locator('.constellation .node').count() >= 8, 'constellation'); await page.screenshot({ path: `${SHOTS}/phone-apps.png`, fullPage: true });
  ok(await page.locator('.apr').count() >= 10, 'a row for every app'); await page.locator('#ap-mandarin .an-row').click(); ok(await page.locator('#ap-mandarin .ap-in').isVisible(), 'a row opens');
  await page.keyboard.press('5'); await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/phone-settings.png`, fullPage: true });
  // ---- Mind (Bergamot folded in)
  ok(Object.values(files).some((f) => f.name === 'mind-state.json'), 'mind-state.json written to the Citrus folder');
  const mind = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('citrus.mind.state.v1')); return { tasks: Object.keys(s.tasks), journal: Object.keys(s.journal), notes: Object.keys(s.notes), migrated: s.migrated?.from }; });
  ok(mind.tasks.includes('ot1') && mind.journal.includes('or1') && mind.notes.includes('om1') && mind.migrated === 'citrus', 'old Mind brought over once');
  ok(Object.values(files).find((f) => f.name === 'state.json').content.includes('Renew the BLS card'), 'old state.json untouched');
  ok(await page.evaluate(() => !!window.__citrus.rt.s.aims.oa1), 'the old aim a task points at is in Plan');
  await page.keyboard.press('1'); await page.waitForTimeout(200);
  ok(await page.locator('.mind').count() >= 1, 'Mind cards on Today');
  await page.screenshot({ path: `${SHOTS}/phone-today-mind.png`, fullPage: true });
  // the Claude inbox task stays in Citrus: Take as task
  await page.locator('.ibx', { hasText: 'chest-pain' }).locator('button', { hasText: 'Make it a task' }).click(); await page.waitForTimeout(200);
  ok(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('citrus.mind.state.v1')).tasks).some((t) => /chest-pain/.test(t.title))), 'Claude task taken into Mind');
  await page.keyboard.press('3'); await page.waitForTimeout(300);
  ok(await page.locator('.mind-import').count() === 1, 'import result card'); await page.locator('.mind-import button', { hasText: 'Looks right' }).click();
  await page.screenshot({ path: `${SHOTS}/phone-mind-journal.png`, fullPage: true });
  // write today's page
  await page.keyboard.press('w'); await page.waitForTimeout(300);
  await page.locator('.sheet-bg textarea').first().fill('Tested the new Mind tab. #citrus @Sam'); await page.locator('.sheet-bg button.btn.primary', { hasText: /^Save/ }).first().click(); await page.waitForTimeout(300);
  ok(await page.evaluate((k) => Object.values(JSON.parse(localStorage.getItem('citrus.mind.state.v1')).journal).some((e) => e.date === k && /new Mind tab/.test(e.text)), key(day(0))), 'journal entry written today');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  // a note with a checklist and a [[link]]
  await page.locator('.mind-top .seg button', { hasText: 'Notes' }).click(); await page.waitForTimeout(200);
  await page.locator('.nc-in').fill('Shopping\n- [ ] milk\n- [ ] eggs\nsee [[Ideas]]'); await page.keyboard.press('Control+Enter'); await page.waitForTimeout(300);
  await page.locator('.mrow, .ncard', { hasText: 'Shopping' }).first().click(); await page.waitForTimeout(300);
  await page.locator('.sheet-bg .ck-box').first().click(); await page.waitForTimeout(900);
  ok(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('citrus.mind.state.v1')).notes).some((n) => /- \[x\] milk/i.test(n.body))), 'checklist ticked in the note');
  await page.screenshot({ path: `${SHOTS}/phone-mind-note.png` });
  await page.locator('.sheet-bg a.wl', { hasText: 'Ideas' }).click(); await page.waitForTimeout(400);
  ok(await page.locator('.sheet-bg .ne-title').inputValue().catch(() => '') === 'Ideas', '[[Ideas]] opens the linked note');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok(await page.locator('.sheet-bg').count() === 0, 'note sheet closes on Esc');
  // tasks and habits
  await page.locator('.mind-top .seg button', { hasText: 'Tasks' }).click(); await page.waitForTimeout(200);
  await page.locator('.cap-in').fill('call the bank tomorrow 20m !'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('citrus.mind.state.v1')).tasks).some((t) => t.title === 'Call the bank' && t.est === 20)), 'capture line makes a task');
  ok(await page.evaluate(() => document.activeElement?.classList.contains('cap-in')), 'capture keeps focus for the next task');
  await page.screenshot({ path: `${SHOTS}/phone-mind-tasks.png`, fullPage: true });
  await page.locator('.mind-top .seg button', { hasText: 'Habits' }).click(); await page.waitForTimeout(200);
  await page.locator('.tick').first().click(); await page.waitForTimeout(700);
  ok(await page.evaluate((k) => { const s = JSON.parse(localStorage.getItem('citrus.mind.state.v1')); return Object.values(s.habitLog).some((d) => d[k]?.v === 1); }, key(day(0))), 'habit ticked today');
  await page.screenshot({ path: `${SHOTS}/phone-mind-habits.png`, fullPage: true });
  // the journal lock
  await page.locator('.mind-top .seg button', { hasText: 'Journal' }).click(); await page.waitForTimeout(200);
  await page.locator('details.mind-more > summary').click(); await page.locator('input[aria-label="New PIN"]').fill('2468'); await page.locator('input[aria-label="Repeat the PIN"]').fill('2468'); await page.locator('button', { hasText: 'Lock the journal' }).click(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => { const v = localStorage.getItem('citrus.lock') || ''; return v.length > 10 && !v.includes('2468'); }), 'lock keeps a hash, never the PIN');
  await page.locator('button', { hasText: 'Lock now' }).click(); await page.waitForTimeout(200);
  ok(await page.locator('.lockcard').count() >= 1 && await page.locator('text=new Mind tab').count() === 0, 'locked journal hides entries');
  await page.locator('input[aria-label="Journal PIN"]').fill('2468'); await page.locator('.lockcard button', { hasText: 'Unlock' }).click(); await page.waitForTimeout(400);
  ok(await page.locator('.lockcard').count() === 0, 'unlocks with the PIN');
  if (!(await page.locator('details.mind-more[open]').count())) await page.locator('details.mind-more > summary').click();
  await page.locator('button', { hasText: 'Turn off' }).first().click(); await page.waitForTimeout(200);
  // Plan › Aims shows what Mind links to an aim
  await page.keyboard.press('2'); await page.locator('.seg button', { hasText: 'Aims' }).click(); await page.waitForTimeout(200);
  ok(await page.locator('.aim-links', { hasText: 'tasks' }).count() >= 1, 'aim shows linked Mind tasks');
  await page.locator('.seg button', { hasText: 'Week' }).click();
  await page.evaluate(() => window.__citrus.rt.lastSync = 0); await page.keyboard.press('r'); await page.waitForFunction(() => !window.__citrus.rt.syncing, null, { timeout: 20000 }); await page.waitForTimeout(500);
  ok(JSON.parse(Object.values(files).find((f) => f.name === 'mind-state.json').content).tasks && Object.values(JSON.parse(Object.values(files).find((f) => f.name === 'mind-state.json').content).tasks).some((t) => t.title === 'Call the bank'), 'Mind changes reach Drive');
  ok(!Object.values(files).some((f) => f.name === 'plan.json' && /new Mind tab/.test(f.content)), 'journal words never go into plan.json');
  // goals sheet opens and closes
  await page.keyboard.press('2'); await page.locator('button', { hasText: /^Goals$/ }).click(); ok(await page.locator('.sheet').count() === 1, 'goals sheet'); await page.keyboard.press('Escape'); ok(await page.locator('.sheet').count() === 0, 'sheet closes on Esc');
  // aims
  await page.locator('.seg button', { hasText: 'Aims' }).click(); await page.locator('button', { hasText: '+ Aim' }).click();
  await page.locator('.sheet input').first().fill('Pass USMLE Step 1'); await page.locator('.sheet textarea').fill('Finish First Aid\n✓ Book exam'); await page.locator('.sheet button', { hasText: 'Save' }).click();
  ok(await page.locator('text=Pass USMLE Step 1').count() === 1, 'aim saved'); await page.screenshot({ path: `${SHOTS}/phone-aims.png`, fullPage: true });
  // looks
  for (const ui of ['paper', 'arcade']) { await page.evaluate((ui) => { localStorage.setItem('citrus.ui', JSON.stringify({ ui, size: 'normal', motion: true })); }, ui); await page.reload(); await page.waitForTimeout(800); await page.keyboard.press('1'); await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/phone-today-${ui}.png`, fullPage: true }); }
  await page.evaluate(() => localStorage.setItem('citrus.ui', JSON.stringify({ ui: 'rainbow', size: 'normal', motion: true })));
  // contrast check of tab labels & text on paper
  // tablet + cockpit
  await page.setViewportSize({ width: 1100, height: 800 }); await page.reload(); await page.waitForTimeout(800); await page.screenshot({ path: `${SHOTS}/tablet-today.png` });
  await page.setViewportSize({ width: 1600, height: 1000 }); await page.waitForTimeout(500); ok(await page.locator('.cockpit .ck-col').count() === 3, 'cockpit 3 columns'); await page.screenshot({ path: `${SHOTS}/cockpit.png` });
  await page.locator('.ck-tab', { hasText: 'Mind' }).click(); await page.waitForTimeout(300); ok(await page.locator('.ck-col[data-tab="mind"] .mind-top').count() === 1, 'Mind in the cockpit'); await page.screenshot({ path: `${SHOTS}/cockpit-mind.png` });
  const hscroll = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); ok(!hscroll, 'no horizontal scroll (cockpit)');
  await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no horizontal scroll (360px)');
  // one journal: a shift note arrives by link, the page is saved with a fact, other apps' notes are read, the facts file holds no page
  const jl = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); await page.goto(`${base}/?do=write&date=${key(day(-1))}&from=mandarin#page=${jl({ text: 'A made-up shift. ', mood: 4 })}`); await page.waitForTimeout(900);
  ok(!page.url().includes('page='), 'the words leave the address'); const ta = page.locator('.sheet-bg textarea').first(); ok((await ta.inputValue()).startsWith('A made-up shift.'), 'the shift note is in the page');
  await ta.click(); await page.keyboard.press('Control+End'); await page.keyboard.type('With @Test_Colleague (likes tea).'); await page.locator('.fact-offer').first().click(); await page.locator('.sheet-bg button', { hasText: /^Save/ }).first().click(); await page.waitForTimeout(400);
  await page.locator('[aria-label="Sync now"]').first().click(); await page.waitForTimeout(200); await page.waitForFunction(() => !window.__citrus.rt.syncing, null, { timeout: 15000 }); await page.waitForTimeout(300);
  ok(await page.evaluate(() => window.__citrus.rt.feeds?.mandarin?.entries?.length) === 1, 'notes of Opus are read'); const pf = Object.values(files).find((f) => f.name === 'people-facts.json'); ok(pf && pf.content.includes('likes tea') && !pf.content.includes('made-up'), 'the facts file holds the fact and not the page');
  // ---- one backup of all your apps (3.4): made by itself once a week, by a tap, looked into, and put back with Undo
  await page.setViewportSize({ width: 384, height: 832 }); const famOf = () => Object.values(files).filter((f) => /^all-my-apps-/.test(f.name));
  ok(famOf().length === 1, 'the weekly backup made itself'); const fam = JSON.parse(famOf()[0].content); ok(fam.apps.zest.data.meals.m1 && fam.apps.zest.data.recipes.r1 && fam.apps.orange.data.sessions.length === 1 && fam.apps.mind, 'with Zest whole, SinSet and Mind in it');
  await page.keyboard.press('Escape'); await page.goto(`${base}/`); await page.waitForTimeout(500); await page.evaluate(() => window.__citrus.go('settings')); await page.waitForTimeout(700);
  await page.locator('#backup .fold-btn').click(); ok(/Last one \d\d\/\d\d\/\d{4}/.test(await page.locator('#backup').innerText()), 'Settings says when the last one was'); await page.locator('#backup').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${SHOTS}/phone-backup.png` });
  await page.locator('#backup button', { hasText: 'Back up now' }).click(); await page.waitForFunction(() => /Saved \d+ apps/.test(document.getElementById('toast')?.textContent || ''), null, { timeout: 15000 });
  await page.locator('.toast-act', { hasText: 'Look inside' }).click(); await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/phone-backup-inside.png` });
  const zl = await page.locator('.bk-app a', { hasText: 'Open in Zest' }).getAttribute('href'); ok(/^https:\/\/zest\.citrusgrove\.dev\/\?from=citrus&do=restore&file=id\d+$/.test(zl), `Zest opens its own part (${zl})`);
  const goalsNow = () => page.evaluate(() => Object.keys(window.__citrus.rt.s.goals).length), jr = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('citrus.mind.state.v1')).journal).length), g0 = await goalsNow(), j0 = await jr();
  await page.keyboard.press('Escape'); await page.evaluate(() => { const c = window.__citrus; const id = Object.keys(c.rt.s.goals)[0]; c.rt.s = c.ST.remove(c.rt.s, 'goals', id); c.render(); }); ok(await goalsNow() === g0 - 1, 'a goal is gone');
  await page.locator('#backup .bk-row').first().click(); await page.waitForTimeout(500); await page.locator('.bk-app button', { hasText: 'Restore' }).click(); await page.waitForTimeout(300); ok(/newer than this backup/.test(await page.locator('.sheet').innerText()), 'it says that what you have now is newer'); await page.screenshot({ path: `${SHOTS}/phone-backup-restore.png` });
  await page.locator('.sheet button', { hasText: 'Replace everything' }).click(); await page.waitForTimeout(400); ok(await goalsNow() === g0 && await jr() === j0, 'Replace brings the goal back, the journal is whole');
  await page.locator('.toast-act', { hasText: 'Undo' }).click(); await page.waitForTimeout(300); ok(await goalsNow() === g0 - 1, 'and Undo takes it away again');
  // ---- the year on one page
  await page.evaluate(() => window.__citrus.go('plan')); await page.waitForTimeout(300); await page.locator('.seg button', { hasText: /^Year$/ }).click(); await page.waitForTimeout(400);
  ok(await page.locator('.yr-row').count() >= 1 && await page.locator('.yr-row.now').count() === 1, 'the months of this year, this one marked'); await page.screenshot({ path: `${SHOTS}/phone-year.png`, fullPage: true }); await page.locator('.yr button[aria-label^="See"]').last().click(); await page.waitForTimeout(300); ok(await page.locator('.yr-row').count() === 12 && await page.locator('.yr-row.ahead').count() === 12, 'next year shows its twelve months'); await page.screenshot({ path: `${SHOTS}/phone-year-next.png`, fullPage: true }); await page.locator('.yr button[aria-label^="See"]').first().click(); await page.waitForTimeout(300);
  await page.locator('.yr-row.now').click(); await page.waitForTimeout(300); ok(/7 workouts, 5 h 20 min/.test(await page.locator('.sheet').innerText()), 'a month tells its story'); await page.screenshot({ path: `${SHOTS}/phone-year-month.png` }); await page.keyboard.press('Escape');
  // offline after the SW took control
  await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForTimeout(500);
  const ctl = await page.evaluate(() => !!navigator.serviceWorker.controller); ok(ctl, 'service worker controls the page');
  offline = true; await ctx.setOffline(true);
  await page.goto(`${base}/`); await page.waitForTimeout(800); ok(await page.locator('.topbar').count() === 1, 'opens offline');
  await page.goto(`${base}/?do=plan`); await page.waitForTimeout(800); ok(await page.locator('.view-plan, .cockpit').count() === 1, 'deep link offline');
  await ctx.setOffline(false); offline = false;
  const errs = errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to load resource|net::ERR/.test(e)); ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await browser.close(); server.close(); console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
