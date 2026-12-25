// The lab's start (docs/lab.html): Citrus against a made-up Google (test/world.cjs), then what a finger would do, for a picture.
const o = window.LAB, put = (k, v) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
if (o.ui) put('citrus.ui', { ui: o.ui, size: 'normal', motion: true });
if (o.view) put('citrus.tab', o.view);
if (o.seed !== 'none') {
  const m = {}, text = await (await fetch(new URL('../world.cjs', import.meta.url))).text(); new Function('module', text)(m);
  const w = m.exports({ now: new Date(), rich: o.seed !== 'plain' }), rf = window.fetch;
  if (o.seed === 'mind') { const { state } = await import('../mind-fixture.mjs'), f = w.byName('mind-state.json', w.cit), c = JSON.parse(f.content); for (const k of ['journal', 'notes', 'tasks', 'habits', 'habitLog', 'dayLog']) c[k] = { ...c[k], ...state[k] }; f.content = JSON.stringify(c); }   // the fixture's month is November 2026
  put('citrus.token', { access_token: 'made-up', exp: Date.now() + 36e5 });
  window.fetch = (u, x = {}) => !/googleapis\.com\/(drive|upload|calendar|oauth2)/.test(String(u?.url || u)) ? rf(u, x) : new Promise((yes, no) => w.google({ request: () => ({ url: () => String(u), method: () => x.method || 'GET', postData: () => x.body }), fulfill: (r) => yes(new Response(r.status === 204 ? null : r.body, { status: r.status, headers: { 'Content-Type': r.contentType || 'text/plain' } })), abort: () => no(new TypeError('offline')) }));
}
await import('../../docs/js/app.js');
if (o.do || o.fit) { o.late = 2200; await (await import('./hands.js')).hands(o); }
