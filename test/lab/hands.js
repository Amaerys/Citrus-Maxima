// What a finger would do after the start, for a picture (docs/lab.html), and what does not fit. Used by every app's test/lab/start.js that wants it.
// do=text:Arrange this|click:.fold-btn|hold:.room|type:#x=words|scroll:600|wait:300|size:924x1400|say:.sel
export async function hands(o) {
  const pause = (ms) => new Promise(r => setTimeout(r, ms)), seen = (el) => el.getClientRects().length > 0; await pause(+o.late || 900);
  for (const step of (o.do || '').split('|')) {
    const [, act, arg] = /^(\w+):(.*)$/s.exec(step) || []; if (!act) continue;
    const top = [...document.querySelectorAll('.sheet-bg, .scrim')].pop();
    const all = act === 'text' ? [...document.querySelectorAll('button, a, summary, [role=button]')].filter(e => (e.textContent + (e.getAttribute('aria-label') || '')).includes(arg)) : ['click', 'hold', 'say'].includes(act) ? [...document.querySelectorAll(arg)] : [];
    const el = all.filter(seen).find(e => !top || top.contains(e)) || all.filter(seen)[0];
    if (act === 'wait') await pause(+arg);
    else if (act === 'size') { parent.postMessage({ size: arg.split('x') }, '*'); await pause(500); }
    else if (act === 'type') { const i = arg.indexOf('='), e = document.querySelector(arg.slice(0, i)); if (e) { e.focus(); e.value = arg.slice(i + 1); e.dispatchEvent(new Event('input', { bubbles: true })); } else o.say(`✗ nothing for ${step}`); }
    else if (act === 'scroll') { const s = top?.querySelector('.sheet') || (document.scrollingElement); s.scrollTo(0, +arg); }
    else if (!el) o.say(`✗ nothing for ${step}`);
    else if (act === 'say') o.say(`${arg}: ${el.value ?? el.textContent.slice(0, 200)}`);
    else if (act === 'hold') { const b = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: b.x + b.width / 2, clientY: b.y + b.height / 2 })); }
    else el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await pause(350);
  }
  if (o.fit) o.say(fit());
}
/** Runs off the side, share of the page's width that cards use, long lines, small buttons, small words. */
export function fit() {
  const W = document.documentElement.clientWidth, H = innerHeight, vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && +s.opacity > .05; }, name = (e) => `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).split(' ').slice(0, 2).join('.')} “${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 24)}”`;
  const inside = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) return true; return false; };
  const all = [...document.querySelectorAll('body *')].filter(vis), off = all.filter(e => { const r = e.getBoundingClientRect(); return (r.right > W + 1 || r.left < -1) && !inside(e); });
  const btn = all.filter(e => e.matches('button, a[href], input, select, textarea, summary, [role=button]')).map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => Math.min(r.width, r.height) < 36);
  const leaf = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())), small = leaf.filter(e => parseFloat(getComputedStyle(e).fontSize) < 11.5), long = leaf.filter(e => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return e.textContent.trim().length > 110 && r.width / (parseFloat(s.fontSize) * .5) > 95; });
  const main = document.querySelector('main') || document.body, m = main.getBoundingClientRect(), cards = [...main.querySelectorAll('.card')].filter(vis).map(e => e.getBoundingClientRect()), used = cards.length ? Math.round((Math.max(...cards.map(r => r.right)) - Math.min(...cards.map(r => r.left))) / m.width * 100) : 0;
  const few = (l, f = name) => `${l.length}${l.length ? ' (' + [...new Set(l.map(f))].slice(0, 6).join('; ') + ')' : ''}`;
  return `${W}x${H}: page ${document.documentElement.scrollWidth} wide, ${document.documentElement.scrollHeight} tall · cards use ${used}% of main (${Math.round(m.width)}) · off the side ${few(off)} · under 36 px ${few(btn, ([e, r]) => name(e) + Math.round(r.width) + 'x' + Math.round(r.height))} · words under 11.5 px ${few(small)} · long lines ${few(long)}`;
}
