// The Saturn pomelo (owner's pick D2, 26/11/2026): eight segments in the family's colours inside an orange rind, a pale peel-shaped
// ring orbiting it, and the pip riding the ring. In the top bar the pip travels round the ring while Citrus syncs.
export const SEGMENTS = ['#ff7a1a', '#ffc21a', '#9fd94a', '#3fd0c9', '#4fb3ff', '#8b7dff', '#d07bff', '#ff5f8a'];
const P = (a, r) => [60 + r * Math.cos(((a - 90) * Math.PI) / 180), 60 + r * Math.sin(((a - 90) * Math.PI) / 180)];
const f = (n) => n.toFixed(1);
function wedge(a0, a1, r, ri) { const [x0, y0] = P(a0, r), [x1, y1] = P(a1, r), [x2, y2] = P(a1, ri), [x3, y3] = P(a0, ri); return `M${f(x0)} ${f(y0)}A${r} ${r} 0 0 1 ${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}A${ri} ${ri} 0 0 0 ${f(x3)} ${f(y3)}Z`; }
const BACK = 'M9 60A51 16 0 0 1 111 60A51 13.5 0 0 0 9 60Z', FRONT = 'M111 60A51 19 0 0 1 9 60A51 13 0 0 0 111 60Z';
export const PIP_HOME = (() => { const t = (122 * Math.PI) / 180; return [60 + 51 * Math.cos(t), 60 + 16 * Math.sin(t)]; })();
/** The mark as an SVG string. `cut` is the colour behind it (a CSS colour or var()). */
export function pomelo({ cut = 'var(--bg)', ring = '#ffd9b8', pip = '#ff7a1a', R = 33, tile = '', cls = 'mark', label = '' } = {}) {
  let s = `<svg class="${cls}" viewBox="${tile ? '0 0 120 120' : '4 4 112 112'}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'} xmlns="http://www.w3.org/2000/svg">`;
  if (tile) s += `<rect width="120" height="120" rx="27" fill="${tile}"/>`;
  s += `<g transform="rotate(-20 60 60)"><path d="${BACK}" fill="${ring}" fill-opacity=".55"/></g>`;
  s += `<circle cx="60" cy="60" r="${R}" fill="#ff7a1a"/><circle cx="60" cy="60" r="${f(R * 0.87)}" style="fill:${cut}"/>`;
  SEGMENTS.forEach((c, i) => { s += `<path d="${wedge(i * 45 + 3, i * 45 + 42, R * 0.82, R * 0.2)}" fill="${c}"/>`; });
  s += `<ellipse cx="60" cy="60" rx="3.3" ry="4.6" fill="#ffd9b8"/>`;
  s += `<g transform="rotate(-20 60 60)"><path d="${FRONT}" style="fill:${cut};stroke:${cut}" stroke-width="4" stroke-linejoin="round"/><path d="${FRONT}" fill="${ring}" class="ring"/>`;
  const [x, y] = PIP_HOME;
  s += `<ellipse class="pip" cx="${f(x)}" cy="${f(y)}" rx="4.2" ry="5.9" transform="rotate(20 ${f(x)} ${f(y)})" fill="${pip}" style="stroke:${cut}" stroke-width="2.2"/></g></svg>`;
  return s;
}
/** While syncing, the top-bar pip circles the ring (hidden while it passes behind the fruit). Off under reduced motion. */
let raf = 0;
export function orbit(on) {
  const pip = document.querySelector('.topbar .mark .pip'); if (!pip) return;
  const home = () => { cancelAnimationFrame(raf); raf = 0; const [x, y] = PIP_HOME; pip.setAttribute('cx', f(x)); pip.setAttribute('cy', f(y)); pip.setAttribute('transform', `rotate(20 ${f(x)} ${f(y)})`); pip.style.opacity = ''; };
  if (!on || matchMedia('(prefers-reduced-motion: reduce)').matches) return home();
  if (raf) return;
  const t0 = performance.now();
  const step = (now) => {
    const t = (122 + ((now - t0) / 2200) * 360) % 360, r = (t * Math.PI) / 180, x = 60 + 51 * Math.cos(r), y = 60 + 16 * Math.sin(r);
    pip.setAttribute('cx', f(x)); pip.setAttribute('cy', f(y)); pip.setAttribute('transform', `rotate(20 ${f(x)} ${f(y)})`);
    pip.style.opacity = y < 60 && Math.abs(x - 60) < 36 ? '0' : y < 60 ? '.55' : '1';
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
/** An app's logo: its own icon with its emoji underneath (shown if the icon can't load). Decorative: the name is always beside it. */
export function appLogo(meta, size = 28) {
  const wrap = document.createElement('span'); wrap.className = 'ag'; wrap.style.width = wrap.style.height = `${size}px`; wrap.style.setProperty('--c', meta.color);
  const fb = document.createElement('span'); fb.className = 'ag-fb'; fb.textContent = meta.icon; wrap.append(fb);
  if (meta.logo) {
    const img = new Image(); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.referrerPolicy = 'no-referrer'; img.src = meta.logo;
    img.addEventListener('load', () => wrap.classList.add('ok')); img.addEventListener('error', () => img.remove()); wrap.append(img);
  }
  return wrap;
}
