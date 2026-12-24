// Two devices, two windows, and edits while a sync runs: nothing is lost and nothing waits for ever. NODE_PATH=<folder with playwright> TZ=Asia/Riyadh node test/two.cjs
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright'), world = require('./world.cjs');
const ROOT = path.join(__dirname, '..', 'docs'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'); let p = path.join(ROOT, decodeURIComponent(u.pathname)); if (u.pathname.endsWith('/')) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? '  ✓' : '  ✗', m); }, sleep = (t) => new Promise((r) => setTimeout(r, t));
(async () => {
  await new Promise((r) => server.listen(0, r)); const URL0 = `http://localhost:${server.address().port}/`, b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests'] });
  const W = world({ now: new Date() }), gate = { hold: null, failRead: 0 };
  // one device: its own storage; `gate.hold(name, dir)` may delay an answer, before or after Drive has the file
  async function device() {
    const c = await b.newContext({ viewport: { width: 384, height: 832 }, serviceWorkers: 'block', timezoneId: 'Asia/Riyadh' });
    await c.addInitScript(() => { if (!localStorage.getItem('citrus.token')) { localStorage.setItem('citrus.token', JSON.stringify({ access_token: 'x', exp: Date.now() + 3e6, email: 'test@example.com' })); localStorage.setItem('citrus.google.email', 'test@example.com'); } });
    const st = { hold: null, fail: null };
    await c.route(/googleapis\.com/, async (route) => {
      const q = route.request(), up = /\/upload\//.test(q.url()), id = /\/files\/([^/?]+)/.exec(q.url())?.[1], name = (id && W.files[id]?.name) || '';
      if (st.fail && st.fail(name, up, q)) return route.abort();
      if (up && st.hold && st.hold.name === name) { const h = st.hold; st.hold = null; h.started(); await h.until; }
      return W.google(route);
    });
    await c.route(/^https:.*(citrusgrove\.dev|accounts\.google|gstatic|fonts)/, (r) => r.abort());
    const open = async () => { const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); await p.goto(URL0); await p.waitForFunction(() => document.querySelector('#view, main')?.children.length); return p; };
    return { c, st, open };
  }
  const goal = (p, id, name) => p.evaluate(async ([id, name]) => { const S = await import('./js/sync.js'), ST = await import('./js/store.js'); S.update((s) => ST.put(s, 'aims', { id, title: name, area: 'other', status: 'active' })); }, [id, name]);
  const note = (p, id, name) => p.evaluate(async ([id, name]) => { const M = await import('./js/mind/store.js'); M.update((s) => ({ ...s, tasks: { ...s.tasks, [id]: { id, title: name, at: Date.now(), createdAt: Date.now() } } })); }, [id, name]);
  const day = (p, id) => p.evaluate(async (id) => { const S = await import('./js/sync.js'), MO = await import('./js/more.js'); S.updateMore((s) => MO.put(s, 'money', { id, title: id, amount: 5 })); }, id);
  const sync = (p, o = { manual: true }) => p.evaluate(async (o) => { const S = await import('./js/sync.js'); for (let i = 0; i < 100 && S.rt.syncing; i++) await new Promise((r) => setTimeout(r, 100)); const r = await S.syncAll(o); return { ...r, problems: S.rt.problems }; }, o);
  const has = (p) => p.evaluate(async () => { const S = await import('./js/sync.js'), M = await import('./js/mind/store.js'); return { aims: Object.keys(S.rt.s.aims).sort().join(), money: Object.keys(S.rt.more.maps.money).sort().join(), tasks: Object.keys(M.get().tasks).filter((k) => /^t[A-Z]/.test(k)).sort().join() }; });
  const drive = () => ({ aims: Object.keys(W.read('citrus-state.json')?.aims || {}).sort().join(), money: Object.keys(W.read('citrus-more.json')?.maps?.money || {}).sort().join(), tasks: Object.keys(W.read('mind-state.json')?.tasks || {}).filter((k) => /^t[A-Z]/.test(k)).sort().join() });
  const held = (name) => { let started, go; const h = { name, isUp: new Promise((r) => (started = r)), until: new Promise((r) => (go = r)) }; h.started = started; h.go = go; return h; };

  console.log('an edit while its file is going up');
  const A = await device(), a = await A.open(); await sync(a);
  for (const [file, first, second] of [['citrus-state.json', () => goal(a, 'gA1', 'one'), () => goal(a, 'gA2', 'two')], ['citrus-more.json', () => day(a, 'mA1'), () => day(a, 'mA2')], ['mind-state.json', () => note(a, 'tA1', 'one'), () => note(a, 'tA2', 'two')]]) {
    if (file === 'citrus-more.json') { await day(a, 'mA0'); await sync(a); }
    const h = held(file); A.st.hold = h; await first(); const run = sync(a); await h.isUp; await second(); await sleep(3600); h.go(); await run; await sleep(5500);
  }
  let d = drive(); ok(d.aims.includes('gA2'), `an aim made during the upload reaches Drive by itself (${d.aims})`); ok(d.money.includes('mA2'), `the second file too (${d.money})`); ok(d.tasks.includes('tA2'), `and Mind (${d.tasks})`);

  console.log('two devices');
  const B = await device(), p2 = await B.open(); await sync(p2); ok((await has(p2)).aims.includes('gA1'), 'a second device reads the first');
  // B writes while A is between reading and writing
  { const h = held('citrus-state.json'); await goal(a, 'gA3', 'three'); await goal(p2, 'gB1', 'b one'); A.st.hold = h; const run = sync(a); await h.isUp; await sync(p2); h.go(); await run; await sync(p2); await sync(a); await sync(p2); d = drive(); ok(d.aims.includes('gA3') && d.aims.includes('gB1'), `both wrote at once: Drive ends up with both (${d.aims})`); }
  // a read that fails must not count as read
  { await goal(p2, 'gB2', 'b two'); await sync(p2); await goal(a, 'gA4', 'four'); let n = 0; A.st.fail = (name, up, q) => name === 'citrus-state.json' && !up && /alt=media/.test(q.url()) && n++ < 9; await sync(a); A.st.fail = null; d = drive(); ok(d.aims.includes('gB2'), `the connection broke while reading: the other device's aim is not written over (${d.aims})`); await sync(a); d = drive(); ok(d.aims.includes('gB2') && d.aims.includes('gA4') && (await has(a)).aims.includes('gB2'), 'and the next sync has both'); }

  console.log('two windows on one device, signed out');
  const C = await device(); await C.c.addInitScript(() => localStorage.removeItem('citrus.token')); const w1 = await C.open(), w2 = await C.open();
  await goal(w1, 'gW1', 'w one'); await goal(w2, 'gW2', 'w two'); await note(w1, 'tW1', 'w one'); await note(w2, 'tW2', 'w two'); await day(w1, 'mW1'); await day(w2, 'mW2'); await sleep(400);
  await goal(w1, 'gW3', 'w three'); await note(w1, 'tW3', 'w three'); await day(w1, 'mW3'); await sleep(300);
  for (const [w, n] of [[w1, 'first'], [w2, 'second']]) { const x = await has(w); ok(/gW1.*gW2.*gW3/.test(x.aims) && /mW1.*mW2.*mW3/.test(x.money) && /tW1.*tW2.*tW3/.test(x.tasks), `the ${n} window holds all (${x.aims} | ${x.money} | ${x.tasks})`); }
  await w1.close(); await w2.close(); const w3 = await C.open(), x = await has(w3); ok(/gW1.*gW2.*gW3/.test(x.aims) && /mW1.*mW2.*mW3/.test(x.money) && /tW1.*tW2.*tW3/.test(x.tasks), `opened again: all there (${x.aims} | ${x.money} | ${x.tasks})`);
  ok(![a, p2, w3].some((p) => p.errs.length), 'no page errors ' + [a, p2, w3].flatMap((p) => p.errs).slice(0, 3).join(' | '));
  await b.close(); server.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
})();
