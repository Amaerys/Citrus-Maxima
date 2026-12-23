// Signing in to Google (docs/js/quiet.js, the same file in every app) in the whole app, at its own address, against an imitated Google and
// an imitated shared sign-in. A tap must always end in "signed in" or in plain words, and an ended key must renew by itself.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), ROOT = path.join(import.meta.dirname, '..', 'docs'), HOME = 'https://citrus.citrusgrove.dev/';
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const browser = await chromium.launch(); let bad = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) bad++; };
const DRIVE = 'https://www.googleapis.com/auth/drive', ALL = `openid ${DRIVE} ${DRIVE}.file ${DRIVE}.appdata https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/userinfo.email`, ME = 'test@example.com';
/** google(params, n) → { ok } | { error } | { scope }; service: what the shared sign-in answers, null when it cannot be reached. */
async function app({ token = null, google = () => ({ ok: true }), service = null, cookie = '', email = ME, storage = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 372, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), asked = [], told = [];
  await ctx.route(/fonts\./, (r) => r.abort());
  await ctx.route((u) => u.href.startsWith(HOME), (r) => { const u = new URL(r.request().url()), p = path.join(ROOT, u.pathname.endsWith('/') ? 'index.html' : u.pathname); return fs.existsSync(p) ? r.fulfill({ status: 200, contentType: T[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(p) }) : r.fulfill({ status: 404, body: '' }); });
  await ctx.route((u) => /citrusgrove\.dev$/.test(u.hostname) && !u.href.startsWith(HOME), (r) => {
    const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/google/suite') || !service) return r.abort();
    const cors = { 'access-control-allow-origin': HOME.slice(0, -1), 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type, x-requested-with' }; if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const what = u.pathname.slice('/api/google/suite'.length), body = JSON.parse(r.request().postData() || '{}'); told.push([what, body]); return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(service(what, body)) });
  });
  await ctx.route(/googleapis\.com\//, (r) => (/\/revoke/.test(r.request().url()) ? (told.push(['revoke']), r.fulfill({ status: 200, body: '' })) : r.fulfill({ status: 200, contentType: 'application/json', body: r.request().url().includes('/about') ? JSON.stringify({ user: { emailAddress: email } }) : r.request().method() === 'GET' ? '{"files":[],"items":[]}' : '{"id":"x1","name":"x"}' })));
  await ctx.route(/accounts\.google\.com\/o\/oauth2/, (r) => {
    const p = Object.fromEntries(new URL(r.request().url()).searchParams), frame = !!r.request().frame().parentFrame(); if (!frame) asked.push(p); const a = frame ? { error: 'interaction_required' } : google(p, asked.length), code = p.response_type === 'code';
    const o = new URLSearchParams({ state: a.state || p.state, ...(a.error ? { error: a.error } : code ? { code: '4/abc' } : { access_token: 'fresh', expires_in: '3599', scope: a.scope || ALL }) });
    return r.fulfill({ status: 200, contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(`${p.redirect_uri}${code ? '?' : '#'}${o}`)})</script>` });
  });
  if (cookie) await ctx.addCookies([{ name: 'citrus_on', value: cookie, domain: '.citrusgrove.dev', path: '/', secure: true }]);
  await ctx.addInitScript(([token, storage]) => { if (window.parent !== window || !/citrusgrove/.test(location.host) || localStorage.getItem('t.seed')) return; localStorage.setItem('t.seed', '1'); if (token) localStorage.setItem('citrus.token', JSON.stringify(token)); for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); }, [token, storage]);
  const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.stack)); const up = () => page.waitForFunction(() => window.__citrus); await page.goto(HOME); await up(); await page.waitForTimeout(250);
  const key = () => page.evaluate(() => JSON.parse(localStorage.getItem('citrus.token') || 'null')?.access_token || ''), text = () => page.locator('#app').innerText(), pill = page.locator('.topbar .top-in');
  const tap = async (b = pill) => { await b.click(); await page.waitForTimeout(900); await up(); await page.waitForTimeout(400); };
  return { page, ctx, asked, told, errors, key, text, pill, tap, mark: async () => (await ctx.cookies(HOME)).find((c) => c.name === 'citrus_on')?.value || '' };
}
const old = { access_token: 'old', exp: Date.now() - 36e5 }, known = { 'citrus.google.email': ME }, say = (t, f) => f().catch((e) => ok(false, `${t}: ${String(e.message).slice(0, 200)}`)), hour = (o = {}) => ({ status: 'ok', access_token: 'shared', expires_in: 3600, scope: ALL, email: ME, ...o });
await Promise.all([
  say('without the service', async () => {
    const a = await app({ token: old, storage: known }); ok((await a.pill.innerText()) === 'Sign in', 'the button at the top says Sign in'); ok(await a.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'and fits a narrow phone'); await a.tap();
    ok(await a.key() === 'fresh', 'one tap signs in, also when the shared sign-in cannot be reached'); ok(a.asked.length === 1 && a.asked[0].prompt !== 'none' && a.asked[0].login_hint === ME, 'Google may show its screen and gets the known address'); ok(!/access_token|state=/.test(a.page.url()) && !a.errors.length, `the address is clean ${a.errors}`); await a.ctx.close();
  }),
  say('with the service', async () => {
    const a = await app({ service: (w) => (w === '/start' ? hour({ access_token: 'lasting' }) : { status: 'signin', why: 'none' }) }); await a.tap(); ok(await a.key() === 'lasting', 'a first sign-in through the shared service'); const s = a.told.find(([w]) => w === '/start')?.[1];
    ok(a.asked[0].response_type === 'code' && a.asked[0].access_type === 'offline' && s?.code === '4/abc' && s.verifier?.length >= 43, 'it asks for a sign-in that lasts, and the code goes only to the service'); ok(!/code=/.test(a.page.url()), 'the code is off the address'); await a.ctx.close();
  }),
  say('an hour later', async () => { const a = await app({ token: old, storage: known, cookie: 'abc', service: () => hour() }); await a.page.waitForTimeout(500); ok(await a.key() === 'shared' && !a.asked.length && await a.pill.count() === 0, 'an ended key renews without a tap'); await a.ctx.close(); }),
  say('another app is signed in', async () => { const a = await app({ service: () => hour() }); await a.tap(); ok(await a.key() === 'shared' && !a.asked.length, 'a sign-in in another app counts here, with no Google page'); await a.ctx.close(); }),
  say('sign out', async () => {
    const a = await app({ token: { access_token: 'x', exp: Date.now() + 3e6 }, storage: known, cookie: 'abc', service: (w) => (w === '/end' ? { status: 'ok' } : hour()) }); await a.page.evaluate(() => window.__citrus.go('settings')); await a.page.getByRole('button', { name: 'Sign out of all Citrus apps' }).click(); await a.page.waitForTimeout(500);
    ok(!(await a.key()) && a.told.some(([w, b]) => w === '/end' && b.id === 'abc') && !(await a.mark()), 'Sign out ends it for all the apps'); await a.page.reload(); await a.page.waitForFunction(() => window.__citrus); await a.page.waitForTimeout(600); ok(!(await a.key()), 'and it stays signed out'); await a.ctx.close();
  }),
  say('Google says no', async () => { const a = await app({ token: old, google: () => ({ error: 'access_denied' }) }); await a.tap(); ok(a.asked.length === 1 && /closed before it finished/.test(await a.text()), 'closing Google’s page is said once, in plain words'); await a.ctx.close(); }),
  say('a box left unticked', async () => { const a = await app({ google: () => ({ scope: DRIVE }) }); await a.tap(); ok(!(await a.key()) && /not every box was ticked/.test(await a.text()), 'a box left unticked is named'); await a.ctx.close(); }),
  say('another account', async () => { const a = await app({ token: old, storage: known, email: 'other@example.com' }); await a.tap(); ok(await a.key() !== 'fresh' && /belongs to test@example\.com/.test(await a.text()), 'another Google account is not mixed in'); await a.ctx.close(); }),
  say('a stranger’s link', async () => { const a = await app(); await a.page.goto(`${HOME}?x=1#access_token=evil&state=nope&expires_in=3599`); await a.page.reload(); await a.page.waitForFunction(() => window.__citrus); await a.page.waitForTimeout(300); ok(!(await a.key()), 'a key from a stranger’s link is not taken'); await a.ctx.close(); }),
  say('offline', async () => { const a = await app({ token: old }); await a.page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { value: false, configurable: true }); window.__citrus.render(); }); ok(await a.pill.count() === 0, 'offline there is no sign-in button'); await a.ctx.close(); }),
]);
await browser.close(); console.log(bad ? `sign-in: ${bad} FAILED` : 'sign-in: all passed'); process.exit(bad ? 1 : 0);
