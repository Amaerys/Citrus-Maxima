// What you type is never lost, in every app of the family (js/typing.js is the same file in each): a redraw in the middle of a number, digits
// typed up to two seconds apart, a tap from one box to the next, the app closed by the phone half way, two windows open at once.
// Needs the other repos beside this one and Playwright. Run: TZ=Asia/Riyadh node test/typing.mjs [app …]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
globalThis.location ||= { href: 'https://opus.test/' }; globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright/index.mjs'), here = path.dirname(new URL(import.meta.url).pathname), side = path.resolve(here, '../..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }, sleep = (t) => new Promise((r) => setTimeout(r, t));
// num: the way to a number box, its label, the box beside it, where it is kept. half: a box in a sheet or on a screen that saves only when told
const APPS = {
  'citrus-maxima': { id: 'citrus', num: [['#set'], 'Free around a shift (min)', 'Most planned on a shift day (min)', 'buffer'], half: [['#set'], 'Free around a shift (min)', '123'], coll: null },
  opus: { id: 'mandarin', num: [['Settings', /^Cards/], 'Commute to Lower Village', 'Commute to Upper Village', 'Lower Village'], half: [['nav:Career', /Add a job/], 'css:.field:has-text("Basic") input', '1234'], coll: 'notes' },
  sudachi: { id: 'clementine', num: [['Settings'], 'Country code', null, null], half: [['nav:People', /^Quinn Quiet: open/], 'Gift idea', 'a small lamp'], coll: 'friends' },
  mylibrary: { id: 'sudachi', num: null, half: [['nav:Backlog'], 'css:.dump-in', 'The Long Har'], coll: 'media' },
  zest: { id: 'zest', num: [['Settings'], 'Protein a day', 'Fibre a day', 'protein'], half: [['nav:Shop'], /^milk, eggs/, 'milk, eg'], coll: 'shop' },
  vehicular: { id: 'autolime', num: [['Settings'], 'Fuel tank', null, 'tank'], half: [['nav:Fuel', /^Fill-up/], 'Litres', '41'], coll: 'places' },
  broom: { id: 'calamansi', num: null, half: [['nav:Home', /Your own/], /Clean the windows/, 'Wash the cur'], coll: 'chores' },
};
let bad = 0; const check = (c, l) => { if (!c) bad++; console.log(`  ${c ? '✓' : '✗'} ${l}`); };
const browser = await chromium.launch(), want = process.argv.slice(2);
for (const [repo, a] of Object.entries(APPS)) {
  const root = `${side}/${repo}/docs`; if ((want.length && !want.includes(repo)) || !fs.existsSync(`${root}/js/typing.js`)) continue; console.log(repo);
  check(fs.readFileSync(`${root}/js/typing.js`, 'utf8') === fs.readFileSync(`${side}/citrus-maxima/docs/js/typing.js`, 'utf8'), 'has the same typing.js as the others');
  const seed = repo === 'opus' ? (await import(`${side}/opus/test/seed-big.mjs`)).seedBig().state : repo === 'citrus-maxima' ? null : (await import(`${side}/${repo}/test/fixture.mjs`)).state;
  const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(p)] || 'application/octet-stream' }); r.end(fs.readFileSync(p)); }).listen(0); await new Promise((r) => srv.on('listening', r));
  const url = `http://localhost:${srv.address().port}/`, key = `${a.id}.state.v1`;
  const ctx = async () => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', timezoneId: 'Asia/Riyadh' }); c.setDefaultTimeout(5000); await c.route(/^https:/, (r) => r.abort()); if (seed) await c.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(s)); }, [key, seed]); return c; };
  const errs = [], open = async (c) => { const p = await c.newPage(); p.on('pageerror', (e) => /addEventListener/.test(e.message) || errs.push(e.message)); await p.goto(url); await sleep(700); return p; };
  const go = async (p, steps) => { for (const s of steps) { if (s === '#set') await p.evaluate(() => window.__citrus.go('settings')); else if (typeof s === 'string' && s.startsWith('nav:')) await p.locator('nav button, nav a').filter({ hasText: s.slice(4) }).first().click(); else await p.locator('button:visible, summary:visible').filter({ hasText: s }).or(p.locator('button:visible, [role=button]:visible, a:visible').and(p.getByLabel(s))).first().click(); await sleep(350); } await p.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true))); await sleep(120); };
  const field = (p, l) => (String(l).startsWith('css:') ? p.locator(l.slice(4)) : l instanceof RegExp ? p.getByPlaceholder(l) : p.getByLabel(l, { exact: true })).and(p.locator('input, textarea')).last();
  const redraw = (p) => p.evaluate(async () => { const S = await import('./js/store.js'); if (S.update && S.get) S.update((s) => ({ ...s, zzPoke: Date.now() })); else window.__citrus.render(); }), now = (p) => p.evaluate(() => document.activeElement?.value);
  if (a.num) {
    const [steps, l1, l2, kept] = a.num, c = await ctx(), p = await open(c); await go(p, steps); const stored = () => p.evaluate(([k, id, name]) => { const s = localStorage.getItem(id === 'citrus' ? 'citrus.v2' : k); return name ? new RegExp(`"${name}":(\\{"v":)?(\\d+)`).exec(s)?.[2] : null; }, [key, a.id, kept]);
    await field(p, l1).click(); await p.keyboard.press('Control+A'); for (const [d, t] of [['1', 700], ['2', 2000], ['0', 50]]) { await p.keyboard.type(d); await sleep(t); } check(await now(p) === '120', `digits 700 and 2000 ms apart: ${await now(p)}`);
    await p.keyboard.press('Control+A'); await p.keyboard.type('1'); await redraw(p); await sleep(500); await p.keyboard.type('2'); await redraw(p); await sleep(300); await p.keyboard.type('3'); await p.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true))); check(await now(p) === '123', `the page is drawn again twice while you type: ${await now(p)}`);
    if (l2) { await field(p, l2).click(); await sleep(400); await p.keyboard.press('Control+A'); await p.keyboard.type('45'); check(await now(p) === '45', `one tap goes on to the next box: ${await now(p)}`); }
    await p.evaluate(() => document.activeElement.blur()); await sleep(500); if (kept) check(await stored() === '123', `and it is saved: ${await stored()}`); await c.close();
  }
  if (a.half) {
    const [steps, l, text] = a.half, c = await ctx(); let p = await open(c); await go(p, steps); await field(p, l).click(); await p.keyboard.press('Control+A'); await p.keyboard.type(text);
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await p.close({ runBeforeUnload: false });
    p = await open(c); await go(p, steps); check(await field(p, l).inputValue() === text, `closed by the phone half way, opened again: “${await field(p, l).inputValue()}”`);
    await field(p, l).fill(''); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await p.close(); p = await open(c); await go(p, steps); check(await field(p, l).inputValue() !== text, 'cleared by you, it stays away'); await c.close();
  }
  if (a.coll) {
    const c = await ctx(), w1 = await open(c), w2 = await open(c), add = (p, id) => p.evaluate(async ([k, id]) => { const S = await import('./js/store.js'); S.update((s) => { const t = Date.now(), one = Object.values(s[k] || {})[0] || {}; return { ...s, [k]: { ...(s[k] || {}), [id]: { ...one, id, title: id, name: id, at: t } } }; }); }, [a.coll, id]), ids = (p) => p.evaluate(async (k) => Object.keys((await import('./js/store.js')).get()[k]).filter((x) => /^zw/.test(x)).sort().join(), a.coll);
    await Promise.all([add(w1, 'zw1'), add(w2, 'zw2')]); await sleep(1500); const both = [await ids(w1), await ids(w2)]; check(both.every((x) => x === 'zw1,zw2'), `two windows, two edits at once: ${both.join(' | ')}`);
    const n = () => w1.evaluate((k) => localStorage.getItem(k), key); let rest = false; for (let i = 0; i < 4 && !rest; i++) { const n0 = await n(); await sleep(900); rest = await n() === n0; } check(rest, 'and they come to rest'); await add(w2, 'zw3'); await sleep(200); await w1.close(); await w2.close(); const w3 = await open(c); await sleep(500); check(await ids(w3) === 'zw1,zw2,zw3', `opened again: ${await ids(w3)}`); await c.close();
  }
  check(!errs.length, `no page errors ${errs.slice(0, 2).join(' | ')}`); srv.close();
}
await browser.close(); console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
