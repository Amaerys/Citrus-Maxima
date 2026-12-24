// Opened while a new version is being put online: one file is still missing. Citrus tries again by itself; if it never comes, it says so.
// Needs Playwright. Run: node test/late.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const { chromium } = await import('/opt/npm-tools/node_modules/playwright/index.mjs').catch(() => import('playwright'));
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../docs'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }; let missing = 0, old = 0, bad = 0;
const srv = http.createServer((q, r) => { let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/index.html'; const f = path.join(root, p); if (p === '/js/cards.js' && old-- > 0) { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end('export const nothing = 1;'); } if ((p === '/js/quiet.js' && missing-- > 0) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
const check = (ok, n) => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗'} ${n}`); }, b = await chromium.launch();
const open = async () => { const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage(); await p.route(/google(apis)?\.com|gstatic/, (r) => r.abort()); await p.goto(`http://localhost:${srv.address().port}/`); return p; };
missing = 1; let p = await open(); check(await p.waitForSelector('nav.tabs', { timeout: 12000 }).then(() => true, () => false), 'one file late: it opens by itself'); await p.waitForTimeout(2200); check(await p.evaluate(() => sessionStorage.getItem('citrus.late')) === null, 'and forgets that it had to try');
missing = 99; p = await open(); await p.getByRole('button', { name: 'Try again' }).waitFor({ timeout: 25000 }).catch(() => {}); check(await p.getByText('Your data is safe').count() === 1, 'the file never comes: it says so, with a button');
missing = 0; await p.getByRole('button', { name: 'Try again' }).click(); check(await p.waitForSelector('nav.tabs', { timeout: 8000 }).then(() => true, () => false), 'and the button opens it when the file is there');
old = 1; p = await open(); check(await p.waitForSelector('nav.tabs', { timeout: 12000 }).then(() => true, () => false), 'an old file beside new ones: it opens by itself');
await b.close(); srv.close(); console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
