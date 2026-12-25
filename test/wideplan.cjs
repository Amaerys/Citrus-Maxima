// Plan on a wide screen: seven columns, a day can be chosen, blocks open their sheet, nothing scrolls sideways, and under 900 px the page is the one from before (tablet: docs/css/tablet.css). Made-up data.
const open = require('./open.cjs'); let bad = 0; const ok = (c, l) => { if (!c) { bad++; console.log('✗ FAIL', l); } };
(async () => {
  for (const [w, h] of [[2560, 1440], [1920, 1080], [1440, 900]]) {
    const o = await open({ rich: true, width: w, height: h, touch: false }), p = o.page; await p.click('[data-view="plan"]'); await p.waitForTimeout(300);
    ok(await p.locator('.wg-col').count() === 7 && await p.locator('.wg-h').count() === 7, `${w}: seven days`); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w}: no sideways scroll`);
    ok(await p.evaluate(() => [...document.querySelectorAll('.wg-b')].every(b => { const r = b.getBoundingClientRect(), c = b.parentElement.getBoundingClientRect(); return r.left >= c.left - 1 && r.right <= c.right + 1 && r.height >= 10; })), `${w}: every block inside its day`);
    ok(await p.evaluate(() => { const l = [...document.querySelectorAll('.wg-col')].map(c => [...c.querySelectorAll('.wg-b')].map(b => b.getBoundingClientRect())); return l.every(d => d.every((a, i) => d.every((b, j) => j <= i || a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 3 || b.bottom <= a.top + 3))); }), `${w}: no block covers another`);
    await p.locator('.wg-h').nth(3).click(); await p.waitForTimeout(250); ok(await p.locator('.wg-h.on').count() === 1 && await p.locator('.wg-h').nth(3).evaluate(e => e.classList.contains('on')), `${w}: a day can be chosen`); ok(!/^Today/.test(await p.locator('.pw-s .day .card-h, .pw-s .day').first().innerText()), `${w}: and stands beside the week`);
    await p.locator('.wg-b').first().click(); await p.waitForTimeout(250); ok(await p.locator('.scrim').count() === 1, `${w}: a block opens its sheet`); ok(!o.errors.length, `${w}: ${o.errors.slice(0, 2)}`); await o.close();
  }
  for (const w of [412, 850]) { const o = await open({ rich: true, width: w, height: 900 }), p = o.page; await p.evaluate(() => document.querySelector('[data-view="plan"]').click()); await p.waitForTimeout(300); ok(!await p.locator('.pw').count() && await p.locator('.pd').count() >= 7 && await p.locator('.menu-row.md-open').count() === 1, `${w}: the page from before`); await p.click('.menu-row.md-open'); await p.waitForTimeout(250); ok(/What went out/.test(await p.locator('.scrim').innerText()) && /Close/.test(await p.locator('.scrim').innerText()), `${w}: money sheet as before`); await o.close(); }
  console.log(bad ? `${bad} FAILED` : 'wide plan: all good'); process.exit(bad ? 1 : 0);
})();
