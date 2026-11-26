// Home after the split (25/11/2026): Calamansi (chores, bills) + Zest (food) + Autolime (car); car days on Plan; weekly reviews. Run: node test/home.mjs
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
import * as RV from '../docs/js/reviews.js';
import * as AL from '../docs/js/autolime.js';
import * as REG from '../docs/js/registry.js';
const here = path.dirname(new URL(import.meta.url).pathname), root = path.resolve(here, '../docs');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => { let p = path.join(root, decodeURIComponent(req.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': mime[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }).listen(0);
await new Promise(r => server.on('listening', r)); const URL0 = `http://localhost:${server.address().port}/index.html`;
let bad = 0; const check = (c, m) => { if (!c) { bad++; console.log('  ✗', m); } else console.log('  ✓', m); }; const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ── pure parts
const T = '2026-11-25T07:00:00Z', D = '2026-11-25';
const car = { app: 'autolime', title: 'Autolime', summary: 'oil change due · fahas in 9 d', updatedAt: T, today: { date: D, done: false }, actions: [{ id: 'service', label: 'Service', url: 'https://autolime-car.github.io/Autolime/?do=service' }],
  extra: { car: { name: 'Test Car', odo: 301234, guessed: false, health: 72, kmPerDay: 60 }, plan: { date: '2026-11-26', items: ['Engine oil', 'Oil filter'] }, trip: { name: 'Saudi loop', date: '2026-11-27', end: '2026-11-30', km: 3195 }, papers: [{ kind: 'fahas', date: '2026-12-04', days: 99 }, { kind: 'insurance', date: '2026-11-20', days: 5 }, { kind: 'istimara', date: '2027-08-01' }] } };
const st0 = { apps: { autolime: car } }, now = new Date(2026, 10, 25, 10, 0);
check(REG.byId('zest')?.area === 'life' && REG.byId('zest').folder === 'Food & Cooking - Zest' && REG.byId('autolime')?.folder === 'Car - Autolime', 'registry: Zest and Autolime under Life');
check(REG.REMOVED.has('mephisto') && !REG.directory().some(a => a.apps.some(x => x.id === 'mephisto')), 'Mephisto removed from Citrus (26/11/2026)');
check(REG.byId('mandarin').readers.includes('autolime') && REG.byId('mandarin').readers.includes('zest') && REG.byId('calamansi').readers.includes('zest'), 'registry: Zest and Autolime read Mandarin (and Calamansi once)');
check(AL.papers(st0, now).map(p => `${p.label}:${p.days}`).join(',') === 'Insurance:-5,Fahas:9,Istimara:249', 'papers: days worked out from the date, soonest first: ' + AL.papers(st0, now).map(p => `${p.label}:${p.days}`).join(','));
check(AL.todayLines(st0, now).join(' | ') === 'Service tomorrow: Engine oil, Oil filter | Saudi loop in 2 days | Insurance expired 5 d ago', 'Today lines: ' + AL.todayLines(st0, now).join(' | '));
check(AL.dayNotes(st0, '2026-11-28')[0]?.text === 'Saudi loop: day 2 of 4' && AL.dayNotes(st0, '2026-11-26')[0]?.kind === 'service' && !AL.dayNotes(st0, '2026-12-01').length, 'day notes: service day and trip day N of M');
check(AL.car({ apps: { autolime: { extra: { car: { name: '<b>x</b>', odo: 'zz', health: 900 } } } } })?.health === 100, 'a hostile car block is cut down');
// reviews
const files = [{ id: 'a', name: 'orange-review-2026-11-13.json', modifiedTime: '1' }, { id: 'b', name: 'orange-review-2026-11-20.json', modifiedTime: '2' }, { id: 'c', name: 'orange-review-2026-11-20-2.json', modifiedTime: '3' }, { id: 'd', name: 'yuzu-review-2026-11-20.json', modifiedTime: '1' }, { id: 'e', name: 'notes-review-draft.json' }];
const pick = RV.pickNewest(files); check(pick.orange.id === 'c' && pick.yuzu.id === 'd' && Object.keys(pick).length === 2, 'reviews: newest week, newest correction, one per app');
const good = { schema: 1, app: 'orange', kind: 'week', week: { start: '2026-11-20', end: '2026-11-26' }, headline: 'Four sessions, bench up 2.5 kg.', score: { value: 172, why: 'sessions 4/4' }, focus: ['a', 'b', 'c', 'd'], needsYou: ['Pick a new squat variation'], shipped: [{ version: '9.4.1', what: 'sync fix' }, { version: 'bad', what: 'x' }], answers: [{ q: 'x', action: { kind: 'deload' } }] };
const c = RV.clean(good, 'orange'); check(c && c.score.value === 100 && c.focus.length === 3 && c.shipped.length === 1 && !('answers' in c), 'reviews: cleaned to limits, actions never kept');
check(RV.clean({ schema: 2, headline: 'x', week: { start: '2026-11-20' } }, 'x') === null && RV.clean({ schema: 1, week: { start: 'soon' }, headline: 'x' }, 'x') === null, 'reviews: wrong schema or week rejected');
{ let reads = 0; const G = { listReviews: async () => files, readJsonById: async (id) => { reads++; return id === 'c' ? good : id === 'd' ? { ...good, app: 'yuzu', score: null } : null; } };
  const a = await RV.refresh(G, {}); const b = await RV.refresh(G, a); check(a.orange?.headline && a.yuzu && reads === 2, 'reviews: refresh reads each new file once (second pass reads nothing): ' + reads); void b; }

// ── the app
const zest = { app: 'zest', title: 'Zest', summary: 'dinner: salmon bowl', updatedAt: T, today: { date: D, done: false }, actions: [{ id: 'shop', label: 'Shopping list', url: 'https://zest-food.github.io/Zest/?do=shop' }],
  extra: { meals: { today: [{ slot: 'dinner', label: 'Dinner', title: 'Salmon bowl' }], tomorrow: [] }, shopping: { open: 3, items: ['Eggs', 'Oats', 'Lentils'] }, fridge: [{ name: 'Spinach', days: 1 }], nutrition: { today: { protein: 70, fibre: 12, kcal: 1200, goal: { protein: 140, fibre: 30, kcal: 2200 } } } } };
const cal = { app: 'calamansi', title: 'Calamansi', summary: '1 chore due', updatedAt: T, today: { date: D, done: false }, extra: { chores: [{ title: 'Laundry', late: 2, status: '2 days overdue' }], meals: { today: [{ label: 'Dinner', title: 'Old copy meal' }] }, bills: [{ title: 'Internet', due: '2026-11-28', amount: 300 }] } };
const state = { me: null, apps: { autolime: car, zest, calamansi: cal, mandarin: { app: 'mandarin', title: 'Mandarin', summary: 'off', updatedAt: T }, mephisto: { app: 'mephisto', title: 'Mephisto', summary: '40 words due', updatedAt: T, asks: [{ date: D, title: 'Mephisto: words', minutes: 20, slot: 'free' }] } }, metricLog: { 'mephisto:words': { [D]: { v: 3, goal: 40, label: 'Words' } } } };
const reviews = { orange: { ...c, id: 'c', modifiedTime: '3' } };
const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
await ctx.route(/github\.io\//, r => r.fulfill({ status: 404, body: '' }));
await p.clock.install({ time: now });
await p.addInitScript(([st, rv]) => { if (!localStorage.getItem('citrus.state.v1')) { localStorage.setItem('citrus.state.v1', JSON.stringify(st)); localStorage.setItem('citrus.reviews.v1', JSON.stringify(rv)); } }, [state, reviews]);
await p.goto(URL0); await sleep(1000);
const today = await p.locator('#view-today').innerText();
check(/Car: Service tomorrow: Engine oil, Oil filter/.test(today) && /Insurance expired 5 d ago/.test(today), 'Today: the Home card carries the car');
check(/Meals: Dinner Salmon bowl · protein 70\/140 g/.test(today) && !/Old copy meal/.test(today), 'Today: meals come from Zest, not Calamansi\'s old copy');
check(/Weekly reviews/.test(today) && /Orange 100\/100: Four sessions/.test(today) && /Needs you: 1 decision/.test(today), 'Today: weekly reviews card');
await p.click('nav.tabs button[data-view=rota]'); await sleep(400); await p.click('.work-seg button:has-text("Home")'); await sleep(400);
const home = await p.locator('#view-rota').innerText();
check(/Home · Calamansi/.test(home) && /Laundry/.test(home) && /Internet/.test(home), 'Home: Calamansi part (chores, bills)');
check(/Food · Zest/.test(home) && /Salmon bowl/.test(home) && /Eggs, Oats, Lentils/.test(home) && /Protein/.test(home) && !/Old copy meal/.test(home), 'Home: Zest part (meals, shopping, protein)');
check(/Car · Autolime/.test(home) && /Test Car · 301,234 km/.test(home) && /Saudi loop 27\/11–30\/11 · 3,195 km/.test(home) && /expired 5 d ago/.test(home), 'Home: Autolime part (car, trip, papers)');
await p.screenshot({ path: '/tmp/claude-0/-home-claude/a1f5476a-0219-5c7e-9801-fd990059411a/scratchpad/home.png', fullPage: true });
await p.click('nav.tabs button[data-view=plan]'); await sleep(500);
await p.click('.pl-seg button:has-text("Week")'); await sleep(500);
const plan = await p.locator('#view-plan').innerText();
check(/Car service day: Engine oil, Oil filter/.test(plan) && /Saudi loop: day 1 of 4/.test(plan), 'Plan: service day and trip days on the day cards');
check(/Weekly reviews/.test(plan) && /Pick a new squat variation/.test(plan) && /Fixed: 9\.4\.1 sync fix/.test(plan), 'Plan: the full weekly reviews card');
await p.click('nav.tabs button[data-view=apps]'); await sleep(500);
const apps = await p.locator('#view-apps').innerText();
check(/Zest/.test(apps) && /Autolime/.test(apps), 'Apps: Zest and Autolime listed');
check(!/Mephisto/.test(apps) && !/Mephisto/.test(today) && !/Mephisto/.test(plan), 'Mephisto shows nowhere, even with a status and history on the device');
check(errs.length === 0, 'no page errors ' + errs.join(' | '));
await browser.close(); server.close(); console.log(bad ? `${bad} FAILED` : 'home ok'); process.exit(bad ? 1 : 0);
