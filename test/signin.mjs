// Signing in to Google in the installed app (standalone) and in a browser tab, against an imitated Google that sometimes wants a
// screen. A tap must always end in "signed in" or in plain words: never back at the same button without a word. Needs Playwright.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), ROOT = path.join(import.meta.dirname, '..', 'docs');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), p = path.join(ROOT, u.pathname.endsWith('/') ? `${u.pathname}index.html` : u.pathname); if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`, browser = await chromium.launch(); let bad = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) bad++; };
const DRIVE = 'https://www.googleapis.com/auth/drive', CAL = 'https://www.googleapis.com/auth/calendar';
/** google(params, n): what Google answers to the n-th question: { token } | { error } | { screen: then } */
async function app({ token = null, google, standalone = true, storage = {} }) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, isMobile: true, hasTouch: true }), asked = [];
  await ctx.route(/fonts\.|citrusgrove\.dev|gsi\/client/, (r) => r.abort());
  await ctx.route(/googleapis\.com\/(drive|upload|calendar|oauth2)/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: r.request().url().includes('/about') ? '{"user":{"emailAddress":"test@example.com"}}' : r.request().method() === 'GET' ? '{"files":[],"items":[]}' : '{"id":"x1","name":"x"}' }));
  await ctx.route(/accounts\.google\.com\/o\/oauth2/, (r) => {
    const p = Object.fromEntries(new URL(r.request().url()).searchParams), frame = !!r.request().frame().parentFrame(); if (!frame) asked.push(p);
    const a = frame ? { error: 'interaction_required' } : google(p, asked.length), back = (o) => `${p.redirect_uri}#${new URLSearchParams({ state: p.state, ...o })}`;
    const to = a.token ? back({ access_token: 'fresh', expires_in: '3599', scope: a.scope || `${DRIVE} ${CAL}`, ...(a.state ? { state: a.state } : {}) }) : back({ error: a.error });
    return r.fulfill({ status: 200, contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(to)})</script>` });
  });
  await ctx.addInitScript(([token, standalone, storage]) => {
    if (standalone) { const m = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode: standalone/.test(q) ? { matches: true, addEventListener() {}, removeEventListener() {} } : m(q)); }
    if (!localStorage.getItem('t.seed')) { localStorage.setItem('t.seed', '1'); if (token) localStorage.setItem('citrus.token', JSON.stringify(token)); for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); }
  }, [token, standalone, storage]);
  const page = await ctx.newPage(); await page.goto(`${base}/`); await page.waitForFunction(() => window.__citrus); await page.evaluate(() => window.__citrus.go('settings'));
  const tap = async (name = /^Sign in with Google$/) => { await page.locator('main button', { hasText: name }).first().click(); await page.waitForTimeout(1500); await page.waitForFunction(() => window.__citrus); await page.waitForTimeout(300); };
  return { page, ctx, asked, tap, signed: () => page.evaluate(() => JSON.parse(localStorage.getItem('citrus.token') || 'null')?.access_token === 'fresh'), text: () => page.locator('#app').innerText() };
}
const old = { access_token: 'old', exp: Date.now() - 36e5 };   // signed in yesterday: the key ended
const strict = (p) => (p.prompt === 'none' ? { error: 'interaction_required' } : { token: true });

console.log('installed app, the key ended, Google wants a screen');
{ const a = await app({ token: old, google: strict }); await a.tap(); ok(await a.signed(), 'one tap signs in'); ok(a.asked.length === 1 && a.asked[0].prompt !== 'none', `Google is asked once, and allowed to show a screen (${a.asked.map((x) => x.prompt ?? '-')})`); await a.page.waitForTimeout(500); ok(await a.page.evaluate(() => localStorage.getItem('citrus.google.email')) === 'test@example.com', 'whose Google it is is remembered for the quiet renewal'); await a.ctx.close(); }
console.log('the same with the address known');
{ const a = await app({ token: old, google: strict, storage: { 'citrus.google.email': 'test@example.com' } }); await a.tap(); ok(a.asked[0]?.login_hint === 'test@example.com' && !a.asked[0].prompt, 'Google gets the address and no forced screen'); ok(await a.signed(), 'signed in'); await a.ctx.close(); }
console.log('Google says no once, then lets you in');
for (const error of ['login_required', 'interaction_required', 'account_selection_required', 'consent_required']) { const a = await app({ token: old, google: (p, n) => (n === 1 ? { error } : { token: true }) }); await a.tap(); ok(await a.signed() && a.asked.length === 2, `${error}: goes on once by itself`); await a.ctx.close(); }
console.log('Google keeps saying no');
{ const a = await app({ token: old, google: () => ({ error: 'login_required' }) }); await a.tap(); ok(a.asked.length === 2, `it stops after the second no (${a.asked.length})`); ok(/Google did not let Citrus in/.test(await a.text()), 'and says so in plain words'); await a.ctx.close(); }
{ const a = await app({ token: old, google: () => ({ error: 'access_denied' }) }); await a.tap(); ok(a.asked.length === 1 && /You closed Google’s page/.test(await a.text()), 'Cancel at Google is said, not repeated'); await a.ctx.close(); }
console.log('a box left unticked');
{ const a = await app({ google: (p, n) => ({ token: true, scope: n === 1 ? DRIVE : '' }) }); await a.tap(); ok(!(await a.signed()) && /both boxes/.test(await a.text()), 'the missing permission is named'); await a.tap(); ok(/consent/.test(a.asked[1].prompt) && await a.signed(), 'the next tap shows the boxes again'); await a.ctx.close(); }
console.log('coming back in another window');
{ const a = await app({ token: old, google: strict }); const two = await a.ctx.newPage(); await two.goto(`${base}/`); await two.waitForFunction(() => window.__citrus); await two.evaluate(() => window.__citrus.go('settings')); await two.evaluate(() => { sessionStorage.clear(); });
  const url = new Promise((r) => { a.ctx.route(/accounts\.google\.com\/o\/oauth2/, (x) => { if (x.request().frame().parentFrame()) return x.abort(); r(x.request().url()); return x.fulfill({ status: 204, body: '' }); }); }); a.page.locator('main button', { hasText: /^Sign in with Google$/ }).click().catch(() => {}); const p = new URL(await url).searchParams;
  await two.goto(`${base}/#${new URLSearchParams({ state: p.get('state'), access_token: 'fresh', expires_in: '3599', scope: `${DRIVE} ${CAL}` })}`); await two.reload(); await two.waitForFunction(() => window.__citrus); await two.waitForTimeout(500); ok(await a.signed(), 'the answer counts although another window asked'); await a.page.waitForTimeout(400); ok(!/Sign in with Google/.test(await a.text()), 'and the first window notices by itself'); await a.ctx.close(); }
console.log('an answer nobody asked for');
{ const a = await app({ google: strict }); await a.page.goto(`${base}/?x#access_token=evil&state=nope&expires_in=3599`); await a.page.waitForFunction(() => window.__citrus); await a.page.waitForTimeout(300); ok(await a.page.evaluate(() => !localStorage.getItem('citrus.token')), 'a key from a stranger’s link is not taken'); await a.ctx.close(); }
console.log('the button at the top');
for (const token of [old, null]) { const a = await app({ token, google: strict }); await a.page.evaluate(() => window.__citrus.go('today')); await a.page.locator('.topbar .top-in').click(); await a.page.waitForTimeout(1200); await a.page.waitForFunction(() => window.__citrus); await a.page.waitForTimeout(300); ok(await a.signed() && await a.page.locator('.topbar [aria-label="Sync now"]').count() === 1, `${token ? 'signed out by time' : 'never signed in'}: one press signs in, then it is the sync button`); await a.ctx.close(); }
console.log('the screen itself');
{ const a = await app({ token: old, google: strict }); ok(await a.page.locator('main .card').first().locator(':scope > .row button:visible').count() === 1, 'one sign-in button, the other way behind it'); await a.page.locator('summary', { hasText: 'It doesn’t work' }).click(); ok(await a.page.locator('button', { hasText: 'Pick another Google account' }).isVisible(), 'the other ways are one press away'); await a.ctx.close(); }
await browser.close(); server.close(); console.log(bad ? `sign-in: ${bad} FAILED` : 'sign-in: all passed'); process.exit(bad ? 1 : 0);
