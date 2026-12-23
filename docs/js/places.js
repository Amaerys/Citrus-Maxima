// The place of a shift, said and drawn as Opus says and draws it: a short name (UPV, Hessn) and a small picture. What kind of place it is
// decides the questions on your page (prompts.js): overtime is a small first aid clinic for visitors, the villages and offices see mostly
// people who work there, the ER is the ER, and anything else is just "the shift". Read from words, never from a list of real places. Pure, except icon().
const ROTA = [['UPV', /^(upper village|upv)\b/i, 'village'], ['LPV', /^(lower village|lpv)\b/i, 'village'], ['UPO', /^(upper office|upo)\b/i, 'office'], ['LPO', /^(lower office|lpo)\b/i, 'office']];
const PICTURE = [['fort', /\b(al\s*-?\s*)?(hess?n|hiss?n|husn|fort|castle)\b/i], ['globe', /\bworld\b/i], ['city', /\bcity\b/i], ['paw', /\bzoo\b/i], ['snow', /\bwinter\b/i], ['grove', /\b(groo?ves?|park|garden)\b/i], ['cup', /\b(terrace|caf[eé])\b/i]];
export const isOvertime = (d) => d?.overtime === true || /^overtime\b/i.test(d?.label || '');
const rota = (d) => ROTA.find(([id, re]) => id === d?.place || re.test(d?.site || '') || re.test(d?.place || ''));
/** A place's name as Opus's tiles write it: "Alhessn" → "Hessn". */
export function shortName(place) {
  const t = String(place || '').trim(), s = t.replace(/^(blvd|boulevard)\s+/i, '').replace(/^al[-\s]?(?=(hess?n|hiss?n|husn)\b)/i, ''); return s ? s[0].toUpperCase() + s.slice(1) : t;
}
/** The short name of the place of a worked day. */
export const placeOf = (d) => rota(d)?.[0] || (isOvertime(d) ? shortName(d.place || d.site || d.code) : d?.place || d?.site || d?.code || '');
const PART = { N: ' night', E: ' evening' };
/** The shift in a heading: "Overtime · Hessn", "UPV", "UPV night", else what the rota calls it. */
export const shiftTitle = (d) => (isOvertime(d) ? `Overtime · ${placeOf(d) || String(d.label || '').split(' · ').pop()}` : rota(d) ? rota(d)[0] + (PART[d.type] || (d.overnight ? ' night' : '')) : d?.label || d?.code || '');
/** visit (a small first aid clinic for visitors) | village | office | er | '' (not known: speak of the shift only). */
export const placeKind = (d) => (isOvertime(d) ? 'visit' : rota(d)?.[2] || (/\b(emergency|er|fsed)\b/i.test(`${d?.site || ''} ${d?.place || ''} ${d?.label || ''}`) ? 'er' : ''));
export const pictureOf = (d) => (rota(d)?.[0] || '').toLowerCase() || (isOvertime(d) ? PICTURE.find(([, re]) => re.test(`${d.place || ''} ${d.site || ''} ${d.label || ''}`))?.[0] || '' : '');

// 24 × 24, one colour, holes by even-odd; an array adds a line: [shape, line, line width]. Drawn for Opus.
const P = {
  fort: 'M3.6 22L4.7 8.6V4.6L5.9 2.6 7.1 4.6 8.3 2.6 9.5 4.6 10.7 2.6 11.9 4.6V8.6L12.2 12 13.1 10.4 14.5 12.2 15.9 10.4 17.3 12.2 18.7 10.4 20.1 12.2 21.2 10.4 22 12V22H18.4V18.2A1.9 1.9 0 0 0 14.6 18.2V22ZM7.5 8.4V11.6H9.1V8.4ZM7.3 14.2V17.4H8.9V14.2Z',
  upv: ['M1 22.5C5 18.2 8.5 16.8 12.2 16.8S19.5 18.2 23 22.5ZM7.8 12.3L12 8 16.2 12.3V13.1H15V17H9V13.1H7.8ZM11 12.9V15H13V12.9ZM6.2 1.5A4.3 4.3 0 1 0 9.7 8.1 3.7 3.7 0 0 1 6.2 1.5ZM1.5999999999999999 13.2A.8 .8 0 1 0 3.2 13.2 .8 .8 0 1 0 1.5999999999999999 13.2ZM4.8 15.6A.8 .8 0 1 0 6.3999999999999995 15.6 .8 .8 0 1 0 4.8 15.6ZM13.399999999999999 3.6A.8 .8 0 1 0 15 3.6 .8 .8 0 1 0 13.399999999999999 3.6Z','M19.8 18.8V10.5M19.8 14.8L17.2 12M19.8 13L22.3 10.2M19.8 11L18.2 8.2',1.1],
  lpv: ['M1 22.5V15L4.6 11.3 8.2 15V22.5ZM8.9 22.5V12.2L12.3 8.5 15.7 12.2V22.5ZM16.4 22.5V14.8L19.7 11.3 20.9 12.6V9.6H22.4V14.2L23 14.8V22.5ZM3.6 16.2V18.4H5.6V16.2ZM10.4 13.4V15.4H11.9V13.4ZM12.8 13.4V15.4H14.3V13.4ZM11.3 18V22.5H13.3V18ZM18.7 16.2V18.4H20.7V16.2ZM20.6 7.3A1 1 0 1 0 22.6 7.3 1 1 0 1 0 20.6 7.3ZM19.049999999999997 4.7A1.35 1.35 0 1 0 21.75 4.7 1.35 1.35 0 1 0 19.049999999999997 4.7ZM1.8 3.9L4.6 4.7 2.8 7.3ZM5.6 5L8.5 5.3 7 8ZM9.7 5.2L12.5 4.6 11.5 7.2ZM13.5 4.3L16 3.2 15.5 5.9Z','M.8 3.2C5.5 5.6 11 5.6 17 2.2',0.9],
  upo: ['M1.8 22.5L2.6 5 5.8 3.4 6.3 4.7 12.9 3 14.4 22.5ZM5 8.7L9 7.6 9.7 11.4 5.5 12.2ZM4.6 15.2L6.2 15 6.3 16.9 4.5 17ZM8.6 22.5V18H11.2V22.5ZM15.9 20.4V11.6A3.6 3.6 0 0 1 23.1 11.6V20.4L21.9 19.1 20.7 20.4 19.5 19.1 18.3 20.4 17.1 19.1ZM17.349999999999998 12A.85 .85 0 1 0 19.05 12 .85 .85 0 1 0 17.349999999999998 12ZM20.049999999999997 12A.85 .85 0 1 0 21.75 12 .85 .85 0 1 0 20.049999999999997 12ZM18.7 14.3H20.4V15.7H18.7Z','M7 8.2L7.5 11.8',0.8],
  lpo: 'M2.5 1.5H21.5V3.5H2.5ZM3.8 4.3H20.2V22.5H3.8ZM8.1 9.3A3.9 3.9 0 1 0 15.9 9.3 3.9 3.9 0 1 0 8.1 9.3ZM11.4 6.3H12.6V9H14.9V10.1H11.4ZM5.3 6V8.4H6.6V6ZM5.3 10.2V12.6H6.6V10.2ZM5.3 14.4V16.8H6.6V14.4ZM17.4 6V8.4H18.7V6ZM17.4 10.2V12.6H18.7V10.2ZM17.4 14.4V16.8H18.7V14.4ZM8.7 22.5V14.5H15.3V22.5ZM10.9 14.9H13.1L12.7 16.3 13.6 20.7 12 22.3 10.4 20.7 11.3 16.3Z',
  globe: 'M2.5 11A9.5 9.5 0 1 0 21.5 11 9.5 9.5 0 1 0 2.5 11ZM11 3.6V10H8.1C8.3 7.2 9.4 4.8 11 3.6ZM13 3.6C14.6 4.8 15.7 7.2 15.9 10H13ZM7.6 4.6C6.8 6.2 6.2 8 6.1 10H4.1A8 8 0 0 1 7.6 4.6ZM16.4 4.6A8 8 0 0 1 19.9 10H17.9C17.8 8 17.2 6.2 16.4 4.6ZM4.1 12H6.1C6.2 14 6.8 15.9 7.6 17.5A8 8 0 0 1 4.1 12ZM8.1 12H11V18.5C9.4 17.3 8.3 14.9 8.1 12ZM13 12H15.9C15.7 14.9 14.6 17.3 13 18.5ZM17.9 12H19.9A8 8 0 0 1 16.4 17.5C17.2 15.9 17.8 14 17.9 12ZM6.5 21.3H17.5V22.8H6.5Z',
  city: 'M2 22.5V11H8V22.5ZM9.2 22.5V3H15V22.5ZM16.2 22.5V8H22V22.5ZM3.8 13V15H6.199999999999999V13ZM3.8 17V19H6.199999999999999V17ZM10.7 5V10.5H13.5V5ZM10.7 12.5V14.5H13.5V12.5ZM10.7 16.5V18.5H13.5V16.5ZM17.7 10V14H20.5V10ZM17.7 16.5V18.5H20.5V16.5Z',
  paw: 'M12 11.5C15 11.5 18.5 15 18.5 18.2 18.5 20.5 16.7 21.5 14.8 21 12.9 20.5 11.1 20.5 9.2 21 7.3 21.5 5.5 20.5 5.5 18.2 5.5 15 9 11.5 12 11.5ZM4 8.5A2 2.7 0 1 0 4 13.9 2 2.7 0 1 0 4 8.5ZM20 8.5A2 2.7 0 1 0 20 13.9 2 2.7 0 1 0 20 8.5ZM8.7 3A2.1 3 0 1 0 8.7 9 2.1 3 0 1 0 8.7 3ZM15.3 3A2.1 3 0 1 0 15.3 9 2.1 3 0 1 0 15.3 3Z',
  cup: 'M4 8H17V9.5H18.5A3.5 3.5 0 0 1 18.5 16.5H16.3A6 6 0 0 1 11.5 20H9.5A5.5 5.5 0 0 1 4 14.5ZM17 11.5V14.5H18.3A1.5 1.5 0 0 0 18.3 11.5ZM7 2H8.8V6H7ZM12 2H13.8V6H12ZM3 21H18V22.8H3Z',
  snow: 'M11 2H13V5L15 3.5 16.2 5 13 7.5V10.3L15.4 8.9 16 4.9 17.9 5.2 17.6 7.6 20.2 6.1 21.2 7.9 18.6 9.4 20.8 10.3 20.1 12.1 16.4 10.6 14 12 16.4 13.4 20.1 11.9 20.8 13.7 18.6 14.6 21.2 16.1 20.2 17.9 17.6 16.4 17.9 18.8 16 19.1 15.4 15.1 13 13.7V16.5L16.2 19 15 20.5 13 19V22H11V19L9 20.5 7.8 19 11 16.5V13.7L8.6 15.1 8 19.1 6.1 18.8 6.4 16.4 3.8 17.9 2.8 16.1 5.4 14.6 3.2 13.7 3.9 11.9 7.6 13.4 10 12 7.6 10.6 3.9 12.1 3.2 10.3 5.4 9.4 2.8 7.9 3.8 6.1 6.4 7.6 6.1 5.2 8 4.9 8.6 8.9 11 10.3V7.5L7.8 5 9 3.5 11 5Z',
  grove: 'M10.8 22.5V17.5H6.5C3.5 17.5 1.5 15.4 1.5 13 1.5 11 2.8 9.4 4.6 8.8 4.3 5.9 6.5 3.8 9 3.9 10 2.3 13.2 1.8 14.7 3.7 17.5 3.3 19.8 5.5 19.4 8.5 21.3 9.2 22.5 10.9 22.5 13 22.5 15.5 20.5 17.5 17.5 17.5H13.2V22.5ZM7 8A1 1 0 1 0 9 8 1 1 0 1 0 7 8ZM11.5 6.3A1 1 0 1 0 13.5 6.3 1 1 0 1 0 11.5 6.3ZM15.2 9A1 1 0 1 0 17.2 9 1 1 0 1 0 15.2 9ZM5 12.8A1 1 0 1 0 7 12.8 1 1 0 1 0 5 12.8ZM10.2 11.8A1 1 0 1 0 12.2 11.8 1 1 0 1 0 10.2 11.8ZM14.5 13.7A1 1 0 1 0 16.5 13.7 1 1 0 1 0 14.5 13.7ZM18.400000000000002 12.5A.9 .9 0 1 0 20.2 12.5 .9 .9 0 1 0 18.400000000000002 12.5Z',
};
const NS = 'http://www.w3.org/2000/svg', el = (t, a) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
/** The picture in the text's own colour, or null. Decoration: the name always stands beside it. */
export function placeIcon(d, size = 20) {
  const p = P[typeof d === 'string' ? d : pictureOf(d)]; if (!p) return null; const [fill, line, w] = Array.isArray(p) ? p : [p], s = el('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', class: 'pl-ic' });
  s.append(el('path', { d: fill, fill: 'currentColor', 'fill-rule': 'evenodd' })); if (line) s.append(el('path', { d: line, fill: 'none', stroke: 'currentColor', 'stroke-width': w, 'stroke-linecap': 'round' })); return s;
}
