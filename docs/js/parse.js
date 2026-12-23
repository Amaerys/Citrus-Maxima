// The one box, understood (3.5): "fuel 80, coffee with Sam 45, finished chapter 3" → three parts, each with its app, a type and its data
// (the types are those of the hand-over contract, HANDOVER.md; `to: 'citrus'` is what Citrus keeps itself). Plain rules on this device,
// no AI. What was understood is always shown before anything is saved, so a rule may guess, but it says how sure it is (`sure`), and
// `as()` turns the same words into something else in one tap. Pure.
import { keyOf, addDays, fromKey, startOfDay, pad2 } from './util.js';

// ── words
const AR = { '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9 };
export const plain = (t) => String(t ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[’‘`]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const tidy = (t) => String(t || '').replace(/\s+/g, ' ').replace(/^[\s,.:;–-]+|[\s,;:–-]+$/g, '').trim();
const cap = (t) => { const s = tidy(t); return s.charAt(0).toUpperCase() + s.slice(1); };
const DAYS = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }, WD = '(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday)?|fri(?:day)?|sat(?:urday)?)';
/** Take the day and the time out of a text. past: a bare weekday or date means the last one, not the next. */
export function when(text, now = new Date(), past = false) {
  let t = ` ${String(text).replace(/([,;!?])(?=\s|$)/g, ' $1 ')} `, date = '', time = '', end = ''; const cut = (re, fn) => { if (fn === undefined) return; const m = t.match(re); if (m && fn(m) !== false) t = t.replace(m[0], ' '); };
  const at = (n) => { date = keyOf(addDays(now, n)); };
  cut(/\s(?:the )?day before yesterday(?=\s)/i, () => at(-2)); cut(/\s(?:the )?day after tomorrow(?=\s)/i, () => at(2));
  if (!date) cut(/\s(yesterday|last night|gestern)(?=\s)/i, () => at(-1)); if (!date) cut(/\s(?:due |by |on )?(tomorrow|tmrw|tmr|morgen|bukra)(?=\s)/i, () => at(1));
  if (!date) cut(/\s(tonight|this evening)(?=\s)/i, () => { at(0); time ||= '20:00'; }); if (!date) cut(/\s(?:due |by )?(today|heute)(?=\s)/i, () => at(0));
  if (!date) cut(/\sin (\d{1,3}) (days?|weeks?)(?=\s)/i, (m) => at(+m[1] * (/^w/i.test(m[2]) ? 7 : 1))); if (!date) cut(/\s(\d{1,3}) (days?|weeks?) ago(?=\s)/i, (m) => at(-m[1] * (/^w/i.test(m[2]) ? 7 : 1)));
  if (!date) cut(/\snext week(?=\s)/i, () => at(7));
  if (!date) cut(new RegExp(`\\s(?:(last|next|this) |due |by |on )?${WD}(?=\\s)`, 'i'), (m) => { const w = DAYS[m[2].slice(0, 3).toLowerCase()], d = now.getDay(); if (/^last/i.test(m[1] || '') || (past && !m[1])) at(-(((d - w + 7) % 7) || 7)); else at(((w - d + 7) % 7) || 7); });
  if (!date) cut(/\s(?:due |by |on )?(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?(?=\s)/, (m) => {   // dd/mm[/yyyy]
    const d = +m[1], mo = +m[2]; let y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : now.getFullYear(), c = new Date(y, mo - 1, d);
    if (mo < 1 || mo > 12 || d < 1 || c.getMonth() !== mo - 1) return false;
    if (!m[3]) { if (!past && c < startOfDay(now)) c = new Date(y + 1, mo - 1, d); if (past && c > now) c = new Date(y - 1, mo - 1, d); }
    date = keyOf(c); });
  const clock = (h, m, ap) => { h = +h; m = +m || 0; if (/p/i.test(ap || '') && h < 12) h += 12; if (/a/i.test(ap || '') && h === 12) h = 0; return h < 24 && m < 60 ? `${pad2(h)}:${pad2(m)}` : ''; };
  cut(/\s(?:from |at )?(\d{1,2})(?::(\d{2}))?\s?(am|pm)?\s?(?:-|–|to)\s?(\d{1,2})(?::(\d{2}))?\s?(am|pm)(?=\s)/i, (m) => { const a = clock(m[1], m[2], m[3] || (+m[1] <= +m[4] ? m[6] : '')), b = clock(m[4], m[5], m[6]); if (!a || !b) return false; time = a; end = b; });
  if (!end) cut(/\s(?:at |um )?(\d{1,2})(?::(\d{2}))?\s?(am|pm)(?=\s)/i, (m) => { const c = clock(m[1], m[2], m[3]); if (!c) return false; time = c; });
  if (!end) cut(/\s(?:at |um )?(\d{1,2}):(\d{2})(?=\s)/, (m) => { const c = clock(m[1], m[2]); if (!c) return false; time = c; });
  if (!end) cut(/\s(?:at|um) (\d{1,2})(?=\s)(?!\s*(?:km|sar|sr|riyal))/i, (m) => { const h = +m[1]; if (h > 23) return false; time = clock(h < 8 && h > 0 ? h + 12 : h); });   // "at 5" is the afternoon
  return { text: tidy(t.replace(/\s+([,;!?])/g, '$1').replace(/([,;])(?:\s*[,;])+/g, '$1')), date, time, end };
}
const NUM = '(\\d+(?:[.,]\\d+)?)', n = (x) => +String(x).replace(',', '.');
const pull = (t, re) => { const m = ` ${t} `.match(re); return m ? { m, rest: tidy(` ${t} `.replace(m[0], ' ')) } : null; };
/** An amount of money: "80", "80 sar", "for 45". Numbers with another unit (min, km, pages…) are left alone. */
function money(t, need = false) {
  const a = pull(t, new RegExp(`\\s(?:for |of |cost )?${NUM}\\s?(?:sar|sr|riyals?|ريال|ر\\.?س)(?=[\\s.,!])`, 'i')); if (a) return { sar: n(a.m[1]), rest: a.rest, said: true };
  if (need) return null;
  const b = pull(t, new RegExp(`\\s(?:for |of |cost )?${NUM}(?=[\\s,!])(?!\\s?(?:%|\\/|:|x\\b|min|mins|minutes?|m\\b|h\\b|hrs?|hours?|km|l\\b|litres?|liters?|kg|g\\b|pages?|chapters?|episodes?|eps?|reps?|sets?|stars?|times?|days?|weeks?|people|patients?|am\\b|pm\\b))`, 'i'));
  return b && n(b.m[1]) > 0 ? { sar: n(b.m[1]), rest: b.rest } : null;
}
const minutes = (t) => { const a = pull(t, /\s(\d{1,2})\s?h(?:ours?|rs?)?\s?(\d{1,2})\s?(?:m|min|mins|minutes?)?(?=\s)/i); if (a) return { min: +a.m[1] * 60 + +a.m[2], rest: a.rest }; const b = pull(t, new RegExp(`\\s(?:for |~)?${NUM}\\s?(h|hrs?|hours?|m|mins?|minutes?)(?=\\s)`, 'i')); return b ? { min: Math.round(n(b.m[1]) * (/^h/i.test(b.m[2]) ? 60 : 1)), rest: b.rest } : null; };

// ── names of yours
/** The one record whose name fits: the whole name, a nickname, or a single word of it that nobody else has. */
export function known(list, name, fields = ['name', 'nick', 'title']) {
  const q = plain(name).replace(/^(dr|the|my|a|an) /, ''); if (!q) return null; const of = (r) => fields.map((f) => plain(r[f]).replace(/^(dr|the|a|an) /, '')).filter(Boolean);
  const exact = (list || []).filter((r) => of(r).includes(q)); if (exact.length) return exact.length === 1 ? exact[0] : null;
  const part = (list || []).filter((r) => of(r).some((x) => ` ${x} `.includes(` ${q} `))); return part.length === 1 ? part[0] : null;
}
const isName = (w) => /^\p{Lu}[\p{L}'-]+$/u.test(w) || /^[\u0621-\u064a]{2,}$/.test(w);
const STOP = /^(at|in|on|for|to|from|about|yesterday|today|tomorrow|\d.*)$/i;
/** "Sam, Rana and Omar at the mall" → who and what follows. */
function people(t, ctx) {
  const who = []; let rest = tidy(t);
  while (rest) {
    const words = rest.split(' '); let hit = null, len = 0;
    for (let k = Math.min(3, words.length); k > 0 && !hit; k--) { const p = tidy(words.slice(0, k).join(' ')); if (/[,&]/.test(words.slice(0, k - 1).join(''))) continue; const r = known(ctx.people, p); if (r) { hit = r.nick && plain(r.nick) === plain(p) ? r.nick : r.name; len = k; } }
    if (!hit) { const w = words[0].replace(/[,.;!]+$/, ''); if (STOP.test(w)) break; if (isName(w)) { hit = w; len = 1; while (words[len] && isName(words[len].replace(/[,.;!]+$/, '')) && !/[,;]$/.test(words[len - 1])) hit += ` ${words[len++].replace(/[,.;!]+$/, '')}`; } else if (!who.length && /^(the |my )?(team|family|friends?|guys|boys|girls|colleagues|flatmates|parents|mom|mum|mother|dad|father|brother|sister|cousins?)\b/i.test(rest)) { const m = /^(?:the |my )?(team|family|friends?|guys|boys|girls|colleagues|flatmates|parents|mom|mum|mother|dad|father|brother|sister|cousins?)\b/i.exec(rest); who.push(cap(m[1])); rest = tidy(rest.slice(m[0].length)); continue; } else break; }
    who.push(hit); rest = words.slice(len).join(' ').replace(/^[\s,]*(?:(?:and|&|und|,)\s+)*/i, '').trim();
  }
  return { who: [...new Set(who)], rest };
}
const place = (t) => { const m = pull(t, /\s(?:at|in|@) ((?:the |al[- ]?)?[\p{L}\p{N}][\p{L}\p{N}' &-]{1,38}?)(?=\s(?:for|with|on|and|,)\s|[,.!]|\s*$)/iu); return m ? { where: cap(m.m[1]), rest: m.rest } : { where: '', rest: t }; };

// ── the rules, first match wins. Each gets the words and gives { to, type, data, title, sure } or null
const it = (to, type, data, o = {}) => ({ to, type, data: Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined && v !== '' && v !== null && !(Array.isArray(v) && !v.length))), sure: 0.9, ...o });
const HOUSE = /soap|detergent|tissue|toilet|bleach|bags?\b|sponge|shampoo|softener|freshener|cleaner|gloves|bulb|batter(y|ies)|foil|paper|napkin|wipes|toothpaste|razor/i;
const SLOT = { breakfast: 'breakfast', brunch: 'breakfast', suhoor: 'breakfast', sahoor: 'breakfast', lunch: 'lunch', dinner: 'dinner', supper: 'dinner', iftar: 'dinner', snack: 'snack' };
const TOGETHER = /^(?:had |went (?:for |to |out for )?|out for )?(coffee|tea|karak|lunch|dinner|breakfast|brunch|drinks?|cinema|movies?|film|padel|football|bowling|walk|game night|games?|gaming|party|barbecue|bbq|outing|hung out|hang out|hangout|out|trip|desert|shopping|gym|swimming|beach|date|meet-?up|dessert|ice cream|board games|cards|concert|museum|road trip)\b/i;
const VERB = /^(remind me|call|phone|ring|email|mail|send|book|pay|renew|ask|check|fix|write|submit|get|buy|print|order|reply|answer|finish|prepare|prep|pick up|schedule|cancel|return|apply|upload|download|clean|wash|study|review|plan|find|message|text|whatsapp|tell|take|bring|make|do|update|sign|register|look|search|try|talk|meet|visit|see|go|join|change|replace|install|set|move|start|stop|learn|practi[sc]e|wish|congratulate|thank|give|collect|drop|copy|scan|translate|need to|have to|must|should|don't forget)\b/i;
const UNIT = { chapter: 'chapter', ch: 'chapter', kapitel: 'chapter', page: 'page', pages: 'page', p: 'page', pp: 'page', seite: 'page', episode: 'episode', ep: 'episode', eps: 'episode', folge: 'episode' };
const RULES = [
  // said outright: "note: …", "task: …"
  (t) => { const m = /^(note|idea|journal|diary|dear diary|task|todo|to do|shift|shift note|opus)\s*[:–-]\s*(.+)$/is.exec(t) || /^(dear diary),?\s+(.+)$/is.exec(t); if (!m) return null; const k = m[1].toLowerCase(), x = m[2].trim(); return k === 'note' || k === 'idea' ? it('citrus', 'note', { text: x }) : /diary|journal/.test(k) ? it('citrus', 'journal', { text: x }) : /shift|opus/.test(k) ? it('mandarin', 'shift-note', { text: x }) : null; },
  // a card for Yuzu: "der Befund = finding"
  (t) => { const said = /^(?:card|yuzu|german|deutsch|learn|karte|word)\s*[:\s]\s*/i.exec(t), x = said ? t.slice(said[0].length) : t, m = /^(.{1,200}?)\s*(?:=|->|→|\bmeans\b|\bheißt\b|\bbedeutet\b)\s*(.{1,300})$/i.exec(x); if (!m && !(said && /:/.test(said[0]))) return null; const f = tidy(m ? m[1] : x), b = m ? tidy(m[2]) : ''; if (!f || (!said && /^\d+$/.test(f))) return null; const de = /^(?:german|deutsch|karte)/i.test(said?.[0] || '') || /[äöüß]/i.test(f) || /^(der|die|das|ein|eine|ich|sich)\s/i.test(f); return it('yuzu', 'card', { front: f, back: b, lang: de ? 'de' : undefined }, { sure: said || de ? 0.95 : 0.7 }); },
  // the car
  (t) => { const m = /^(?:odo(?:meter)?|mileage)\s*:?\s*([\d., ]{4,9})\s*(?:km)?$/i.exec(t); return m ? it('autolime', 'odo', { km: +m[1].replace(/\D/g, '') }) : null; },
  (t) => { if (!/\b(fuel|petrol|gasoline|gas|benzin|tank(?:ed)?|filled (?:up|the car)|fill[- ]up|بنزين)\b/i.test(t) || /\b(bill|flame|cooker|exam)\b/i.test(t) || VERB.test(t)) return null; let r = t; const L = pull(r, new RegExp(`\\s${NUM}\\s?(?:l|litres?|liters?)(?=\\s)`, 'i')); if (L) r = L.rest; const K = pull(r, /\s(?:at |odo )?(\d{4,7})\s?km(?=\s)/i) || pull(r, /\sodo (\d{4,7})(?=\s)/i); if (K) r = K.rest; const c = money(r); if (!c && !L) return null; const s = place(c ? c.rest : r); return it('autolime', 'fuel', { sar: c?.sar, litres: L ? n(L.m[1]) : undefined, km: K ? +K.m[1] : undefined, full: /\bfull\b/i.test(t) || undefined, station: s.where }); },
  (t) => { if (VERB.test(t) && !/^changed/i.test(t)) return null; const m = /\b(oil change|changed the oil|(?:new |changed the )?(?:tyres?|tires?|wipers?|brake pads?|brakes?)|tyre rotation|tire rotation|rotated the t[iy]res|car wash|washed the car|car service|serviced the car|wheel alignment|car battery)\b/i.exec(t); if (!m) return null; const c = money(t), r = c ? c.rest : t, K = pull(r, /\s(?:at )?(\d{4,7})\s?km(?=\s)/i), p = place(K ? K.rest : r); const T = /oil/i.test(m[1]) ? 'Oil change' : /wash/i.test(m[1]) ? 'Car wash' : /rotat/i.test(m[1]) ? 'Tyre rotation' : cap(m[1].replace(/^changed the /i, '')); return it('autolime', 'service', { title: T, sar: c?.sar, km: K ? +K.m[1] : undefined, place: p.where }); },
  // weight and training
  (t) => { const m = /^(?:weight|weighed(?: in)?|weigh-?in|bodyweight)\D{0,6}(\d{2,3}(?:[.,]\d+)?)\s*(?:kg|kilos?)?$/i.exec(t) || /^(\d{2,3}[.,]\d|\d{2,3})\s?kg$/i.exec(t); return m && n(m[1]) >= 30 && n(m[1]) <= 250 ? it('orange', 'weight', { kg: n(m[1]) }) : null; },
  (t, c) => { if (/\bwith\b/i.test(t) || !/^(?:did |went to (?:the )?|had )?(?:a |an |my )?(gym|workout|work-?out|trained|training|lifted|ran\b|run\b|leg day|push day|pull day|cardio|swam|legs|chest|back day|upper body|lower body|stretching|yoga|cycling|cycled)\b/i.test(t)) return null; if (c.time || c.date > keyOf(c.now)) return it('citrus', 'plan', { title: cap(t), minutes: minutes(t)?.min, area: 'fitness' }); const m = minutes(t), x = tidy((m ? m.rest : t).replace(/^(did|went to(?: the)?|had|trained|my|a)\s+/i, '')); return it('orange', 'workout', { title: cap(x || t), minutes: m?.min }); },
  // money at home
  (t, c) => { const m = /^paid\s+(?:the |my |for )?(.+)$/i.exec(t); if (!m) return null; const x = money(m[1]), name = tidy((x ? x.rest : m[1]).replace(/\bbill\b/i, '').replace(/^for /i, '')); if (!name) return null; const b = known(c.bills, name); if (b || /\b(rent|electricity|water|internet|wifi|phone|mobile|gas|netflix|spotify|subscription|insurance)\b/i.test(name)) return it('calamansi', 'bill-paid', { name: b?.title || cap(name), sar: x?.sar }); return x ? it('citrus', 'spent', { title: cap(name), sar: x.sar }, { sure: 0.75 }) : null; },
  (t, c) => { if (!/\bbill\b/i.test(t) || VERB.test(t)) return null; const x = money(t); if (!x && !c.date) return null; const name = tidy((x ? x.rest : t).replace(/\b(bill|due|is|came|new|the)\b/gi, ' ')); return name ? it('calamansi', 'bill', { title: cap(name), sar: x?.sar, due: c.date, every: /\bevery month|monthly\b/i.test(t) ? 1 : undefined }, { date: keyOf(c.now) }) : null; },
  // the flat
  (t, c) => { const m = /^(?:we(?:'re| are)? |i'm |i am )?(?:out of|running (?:low|out) (?:on|of)|low on|no more|ran out of)\s+(.+)$/i.exec(t); if (!m) return null; const name = cap(m[1]); return HOUSE.test(name) ? it('calamansi', 'supply', { name, level: /low/i.test(t) ? 'low' : 'out' }) : it('zest', 'shop', { items: items(m[1]) }); },
  (t, c) => { const m = /^(?:i )?(cleaned|vacuumed|hoovered|mopped|swept|washed|dusted|ironed|did|took out|changed|emptied|tidied|scrubbed|watered)\s+(?:the |my |all )?(.+)$/i.exec(t); if (!m) return null; const ch = (c.chores || []).find((x) => { const w = plain(x.title).split(' ').filter((y) => y.length > 3), q = plain(t); return w.length && w.every((y) => q.includes(y.replace(/(ing|s|ed)$/, ''))); }) || known(c.chores, m[2], ['title']); if (!ch && !/laundry|dishes|floors?|kitchen|bathroom|toilet|sheets|bed|trash|rubbish|garbage|bins?|windows?|fridge|oven|room|clothes|carpet|plants|dust|flat|house|ac filters?/i.test(m[2])) return null; return it('calamansi', 'chore-done', { title: ch?.title || cap(t.replace(/^i /i, '')) }); },
  // books, films, games
  (t, c) => { const m = /^(?:add\s+|want to (?:read|watch|play|hear|listen to)\s+|to (?:read|watch|play|listen)\s*:?\s+|watch ?list\s*:?\s+|reading list\s*:?\s+|watch\s*:\s*|read\s*:\s*|play\s*:\s*|listen\s*:\s*|(?:\p{L}+ )?recommended\s+)(.+?)(?:\s+to (?:my |the )?(?:list|library|watch ?list|reading list|backlog|shelf))?$/iu.exec(t); if (!m || (/^add\b/i.test(t) && !/\b(list|library|backlog|shelf)\b/i.test(t) && !/\b(book|film|movie|show|series|anime|manga|game|album)\b/i.test(t))) return null; let x = m[1]; const k = /\b(book|novel)\b/i.test(t) || /\bread\b/i.test(t) ? 'book' : /\b(show|series)\b/i.test(t) ? 'show' : /\banime\b/i.test(t) ? 'anime' : /\bmanga\b/i.test(t) ? 'manga' : /\b(film|movie|watch)\b/i.test(t) ? 'movie' : /\bgame\b|\bplay\b/i.test(t) ? 'game' : /\balbum\b|\blisten|\bhear\b/i.test(t) ? 'album' : undefined; x = x.replace(/^(?:the )?(?:book|novel|film|movie|show|series|anime|manga|game|album)\s+/i, ''); const by = /^(.{2,}?)\s+by\s+(\p{Lu}.+)$/u.exec(x); return it('sudachi', 'add', { title: cap(by ? by[1] : x), by: by?.[2], kind: k }); },
  (t, c) => {   // chapter 3 · 20 pages of X · ep 5 · 2 episodes
    const U = '(chapters?|ch\\.?|kapitel|pages?|pp?\\.?|seiten?|episodes?|eps?\\.?|folgen?)', u = (w) => UNIT[w.toLowerCase().replace(/\.$/, '')] || UNIT[w.toLowerCase().replace(/(en|n|s)\.?$/, '')] || 'chapter';
    if (VERB.test(t) && !/^(read|finish)/i.test(t)) return null; const a = pull(t, new RegExp(`\\s${U}\\s?(\\d{1,4})(?=[\\s,.!])`, 'i')), b = a ? null : pull(t, new RegExp(`\\s(\\d{1,4})\\s?${U}(?=[\\s,.!])`, 'i')), s = pull(t, /\ss\d{1,2}\s?e(\d{1,3})(?=\s)/i); if (!a && !b && !s) return null;
    let rest = (a || b || s).rest.replace(/^(?:i |just )*(?:finished|read|watched|done with|at|on|now at|up to|started|completed)\b\s*/i, '').replace(/^(?:up to |to |of|in|from|with)\b\s*/i, '').replace(/\s+(?:of|in|from|up to|to)$/i, ''); rest = tidy(rest.replace(/^(?:of|in|from)\s+/i, '').replace(/^(?:up to|to|the|more)$/i, ''));
    const hit = known(c.media, rest, ['title']); if (rest && !hit && !/^(?:the |a )?[\p{Lu}\p{N}]/u.test(rest) && !/^(read|watched|finished)/i.test(t)) return null;
    const unit = s ? 'episode' : u((a || b).m[a ? 1 : 2]); return it('sudachi', 'progress', { title: hit?.title || cap(rest), unit, to: a ? +a.m[2] : s ? +s.m[1] : undefined, by: b ? +b.m[1] : undefined, kind: hit?.kind }); },
  (t, c) => { const m = /^(?:i |just )*(finished|completed|done with|watched|saw|listened to|heard)\s+(.+)$/i.exec(t); if (!m) return null; const st = /\s(\d(?:[.,]5)?)\s?(?:\/\s?5|stars?|★)|(★{1,5})/i.exec(` ${m[2]}`), x = tidy(st ? m[2].replace(st[0].trim(), '') : m[2]), hit = known(c.media, x, ['title']), done = /^(finished|completed|done with)/i.test(m[1]); if (done && !hit) { const k = known(c.tasks, x, ['title']); if (k) return it('citrus', 'task-done', { id: k.id, title: k.title }); } if (/^(saw|heard)$/i.test(m[1]) && !hit) return null; return it('sudachi', 'finish', { title: hit?.title || cap(x.replace(/^(?:the )?(?:book|film|movie|show|series|game|album)\s+/i, '')), stars: st ? (st[2] ? st[2].length : n(st[1])) : undefined, kind: hit?.kind || (/listened|heard/i.test(m[1]) ? 'album' : /watched|film|movie/i.test(t) ? 'movie' : undefined) }, { sure: hit ? 0.95 : 0.6 }); },
  (t, c) => { const m = /^played\s+(.+)$/i.exec(t); if (!m || /\bwith\b/i.test(t)) return null; const d = minutes(m[1]), hit = known(c.media, d ? d.rest : m[1], ['title']); return d || hit ? it('sudachi', 'progress', { title: hit?.title || cap(d ? d.rest : m[1]), unit: 'hour', by: d ? Math.round(d.min / 6) / 10 : undefined, kind: 'game' }) : null; },
  // people
  (t, c) => { const m = /^(?:i |just )*(called|phoned|rang|facetimed|spoke (?:to|with)|talked (?:to|with)|texted|messaged|whatsapped|wrote to|said hi to|met(?: up with)?|saw|visited)\s+(.+)$/i.exec(t); if (!m) return null; const p = people(m[2], c); if (!p.who.length) return null; const k = /call|phone|rang|facetime|spoke|talk/i.test(m[1]) ? 'call' : /text|messag|whatsapp|wrote|said/i.test(m[1]) ? 'message' : 'met', x = money(p.rest); if (k === 'met' && (x || /\b(at|in)\b/i.test(p.rest))) { const w = place(x ? x.rest : p.rest); return it('clementine', 'outing', { what: 'Met up', who: p.who, where: w.where, sar: x?.sar }); } return it('clementine', 'touch', { who: p.who, kind: k, note: tidy(p.rest.replace(/^(about|for)\s+/i, '')) }); },
  (t, c) => { const w = /^(.*?)\bwith\s+(.+)$/i.exec(t), a = w && TOGETHER.exec(tidy(w[1])); if (!w || !a) return null; const p = people(w[2], c); if (!p.who.length) return null; const me = /\b(i paid|my treat|on me)\b/i.test(t), all = `${tidy(w[1])} ${p.rest}`.replace(/\b(i paid|my treat|on me)\b/i, ''), x = money(all), l = place(x ? x.rest : all), what = cap(tidy(w[1]).replace(new RegExp(`\\s*${NUM}\\s*(?:sar|sr)?`, 'i'), '').replace(/^(?:had|went (?:for|to|out for)?|out for)\s+/i, '').replace(/\s+(?:at|in)\s.*$/i, '')); return it('clementine', 'outing', { what: what || cap(a[1]), who: p.who, where: l.where, sar: x?.sar, paidBy: me ? 'me' : undefined, planned: c.date > keyOf(c.now) || undefined }); },
  // food
  (t, c) => { const m = /^(?:i |just )*(?:(?:ate|had)\s+(?:(breakfast|brunch|lunch|dinner|supper|iftar|suhoor|sahoor|snack)\s*:?\s*)?|(breakfast|brunch|lunch|dinner|supper|iftar|suhoor|sahoor|snack)\s*:?\s*(?:was\s+)?)(.*)$/i.exec(t); if (!m || c.date > keyOf(c.now)) return null; const slot = SLOT[(m[1] || m[2] || '').toLowerCase()], ate = /^(?:i |just )*ate\b/i.test(t); if (!slot && !ate) return null; const x = money(m[3] || ''), l = place(x ? x.rest : m[3] || ''), text = cap(l.rest); if (!text && !l.where) return null; return it('zest', 'meal', { text: text || cap(slot), slot, sar: x?.sar, place: l.where, out: x || l.where ? true : undefined }); },
  (t, c) => { const m = /^(?:(?:buy|need|shopping|groceries|get|grab|pick up)\s*:?\s+)(?:some |more )?(.+)$/i.exec(t); if (!m || /^(to|a haircut|ready|well|back|home|up|in touch|rid)\b/i.test(m[1])) return null; const l = items(m[1]), odd = /\b(gift|present|tickets?|flight|car|phone|laptop|shoes|shirt|jacket|suit|for \p{Lu})\b/u.test(m[1]), food = l.some((x) => FOOD.test(x.name)); if (odd || (/^(get|grab|pick up)/i.test(t) && !food)) return null; const house = l.every((x) => HOUSE.test(x.name)); return house && l.length === 1 ? it('calamansi', 'supply', { name: l[0].name, level: 'out' }) : it('zest', 'shop', { items: l }, { sure: food || l.length > 1 ? 0.95 : 0.7 }); },
  // money and dates Citrus keeps itself
  (t, c) => { const m = /^(?:spent|bought)\s+(.+)$/i.exec(t); if (!m) return null; const x = money(m[1]); return x ? it('citrus', 'spent', { title: cap(x.rest.replace(/^(?:on|for)\s+/i, '')) || 'Spent', sar: x.sar }) : null; },
  (t, c) => { const m = /^(?:my |the )?(.+?)\s+(?:expires?|ends?|runs out|is due|due|valid until|is valid until|renews?)\b/i.exec(t); return m && c.date && !VERB.test(t) ? it('citrus', 'date', { title: `${cap(m[1])}${/due/i.test(t) ? ' due' : /renew/i.test(t) ? ' renews' : ' ends'}`, sar: money(t)?.sar }, { ahead: true }) : null; },
  // your habits by name, then the journal
  (t, c) => { const h = known(c.habits, t.replace(/^(did|done)\s+(?:my |the )?/i, ''), ['name']); return h && plain(t).split(' ').length <= 5 && !(c.date > keyOf(c.now)) ? it('citrus', 'habit', { id: h.id, title: h.name }) : null; },
  (t) => (/^(?:today (?:was|is|felt|has been)|yesterday (?:was|felt)|last night (?:was|felt)|i(?:'m| am| feel| felt)\b|feel(?:ing)?\b|felt\b|grateful|thankful|what a (?:day|shift)|(?:good|bad|great|long|hard|rough|nice) (?:day|night)\b)/i.test(t) ? it('citrus', 'journal', { text: cap(t) }, { sure: 0.75 }) : null),
  (t) => (/\b(?:shift|er|clinic) (?:was|is) |^(?:busy|quiet|easy|hard|long) shift\b/i.test(t) ? it('mandarin', 'shift-note', { text: cap(t) }, { sure: 0.8 }) : null),
  // something with a time: on your plan. Something to do: a task
  (t, c) => { if (!c.time || (c.date && c.date < keyOf(c.now))) return null; const d = minutes(t); return it('citrus', 'plan', { title: cap((d ? d.rest : t).replace(/^remind me (?:to |about )?/i, '')), minutes: d?.min, area: 'other' }, { sure: VERB.test(t) ? 0.75 : 0.85 }); },
  (t, c) => { const m = /^(?:task|todo|to do|remind me to|remember to|need to|have to|i must|must|don't forget to|don't forget)\s*:?\s+(.+)$/i.exec(t); return m || VERB.test(t) || (c.date && c.date >= keyOf(c.now)) || /!\s*$/.test(t) ? it('citrus', 'task', { title: cap((m ? m[1] : t).replace(/\s*!+$/, '')), est: undefined, pri: /!!\s*$/.test(t) ? 2 : /!\s*$/.test(t) ? 1 : undefined }, { sure: m ? 0.95 : 0.8 }) : null; },
  // "coffee 18": money said without an app
  (t) => { const x = money(t, true) || (t.split(' ').length <= 4 ? money(t) : null); return x && x.rest && !/^\d/.test(x.rest) ? (/\b(coffee|tea|karak|latte|shawarma|burger|pizza|kabsa|sandwich|meal|juice|cake|donuts?|takeaway|delivery)\b/i.test(x.rest) ? it('zest', 'meal', { text: cap(x.rest), sar: x.sar, out: true, slot: /coffee|tea|karak|latte|juice|cake|donut/i.test(x.rest) ? 'snack' : undefined }, { sure: 0.75 }) : it('citrus', 'spent', { title: cap(x.rest), sar: x.sar }, { sure: 0.65 })) : null; },
];
const FOOD = /\b(milk|eggs?|bread|rice|chicken|meat|beef|fish|tuna|salmon|shrimp|yog(h)?urt|laban|cheese|butter|cream|oats?|pasta|noodles|lentils?|beans?|chickpeas|hummus|tomato(es)?|onions?|garlic|potato(es)?|carrots?|cucumbers?|lettuce|spinach|peppers?|lemons?|limes?|oranges?|apples?|bananas?|dates|berries|strawberries|grapes|mangos?|avocados?|fruit|vegetables|veg|salad|water|juice|coffee|tea|sugar|salt|flour|oil|honey|jam|peanut|nuts|almonds|chocolate|chips|cereal|protein|spices|cumin|sauce|ketchup|mayo|tortillas?|wraps?|frozen|ice cream|snacks?|dessert)\b/i;
export function items(t) { return String(t).split(/\s*(?:,|;|\n|&|\band\b|\+)\s*/i).map((x) => tidy(x)).filter(Boolean).slice(0, 40).map((x) => { const m = new RegExp(`^${NUM}\\s?(x|kg|g|l|ml|pcs?|packs?|bottles?|cans?|bags?|boxes|box)?\\s+(?:of )?(.+)$`, 'i').exec(x) || null, b = m ? null : /^(.+?)\s+x\s?(\d+)$/i.exec(x); return m ? { name: cap(m[3]), qty: n(m[1]), ...(m[2] && !/^x$/i.test(m[2]) ? { unit: m[2].toLowerCase() } : {}) } : b ? { name: cap(b[1]), qty: +b[2] } : { name: cap(x) }; }); }

const PAST = /^(?:i |just )*(called|phoned|rang|texted|messaged|spoke|talked|met|saw|visited|ate|had|finished|completed|watched|read|played|listened|paid|spent|bought|cleaned|washed|vacuumed|mopped|did|took|went|weighed|trained|ran|changed|coffee|tea|lunch|dinner|breakfast|fuel|petrol|gym)\b/i;
/** "dinner with Sam friday 8pm", "coffee with Sam friday": a meal or a drink with an hour, or with somebody and no price, is still to come. */
const AHEAD = (t) => /^(coffee|tea|lunch|dinner|breakfast)\b/i.test(t) && (/\b(at \d|\d{1,2}(:\d\d)?\s?(am|pm)|\d{1,2}:\d\d)\b/i.test(t) || (/\bwith\b/i.test(t) && !/\d/.test(t)));
/** One part → an item, always (the last resort is a note, said with little confidence). */
export function one(raw, ctx = {}) {
  const now = ctx.now || new Date(), src = tidy(raw); if (!src) return null;
  const hush = /^(note|idea|journal|diary|shift|shift note)\s*[:–-]/i.test(src) || /=|->|→/.test(src);   // your own words stay whole
  const felt = /^(today|yesterday|last night)\s+(was|is|felt|has been)\b/i.exec(src);   // "today was calm": the day is part of the sentence
  const w = hush || felt ? { text: src, date: felt && !/^today/i.test(src) ? keyOf(addDays(now, -1)) : '', time: '', end: '' } : when(src, now, PAST.test(src) && !AHEAD(src)), c = { ...ctx, now, ...w }, t = w.text || src;
  let hit = null; for (const f of RULES) { hit = f(t, c); if (hit) break; }
  hit ||= it('citrus', 'note', { text: src }, { sure: 0.3 });
  const { ahead, ...h } = hit; return finish({ ...h, raw: src }, w, now);
}
function finish(h, w, now) {
  const out = { ...h, date: h.date || w.date || (h.type === 'task' ? '' : keyOf(now)) }; if (w.time) out.time = w.time;
  if (h.type === 'plan') { const [a, b] = (w.time || '18:00').split(':').map(Number), s = a * 60 + b, e = w.end ? w.end.split(':').map(Number) : null; out.data = { ...h.data, minutes: e ? Math.max(15, (e[0] * 60 + e[1] - s + 1440) % 1440) : h.data.minutes || 60 }; if (w.date === '' && s < now.getHours() * 60 + now.getMinutes()) out.date = keyOf(addDays(now, 1)); }
  return out;
}
const LISTS = new Set(['shop', 'outing', 'touch', 'note', 'journal', 'task', 'shift-note', 'meal', 'date']);
/** A whole line → its parts. A piece that says nothing by itself ("Rana", "eggs") belongs to the piece before it. */
export function split(line, ctx = {}) {
  const src = String(line || '').replace(/[٠-٩]/g, (d) => AR[d]).replace(/(\d),(?=\d{3}\b)/g, '$1'), out = [];
  for (const row of src.split(/\n+/)) {
    if (/^\s*(note|idea|journal|diary|dear diary|shift|shift note)\s*[:,–-]/i.test(row)) { if (tidy(row)) out.push(tidy(row)); continue; }
    const bits = row.split(/(\s*(?:;|,(?!\d)|(?<!\d),)\s*(?:and\s+|then\s+)?|\s+(?:and then|then|and|und|&|\+)\s+)/i); let cur = '';
    for (let i = 0; i < bits.length; i += 2) {
      const bit = bits[i], sep = bits[i - 1] || ''; if (!tidy(bit)) continue; if (!cur) { cur = bit; continue; }
      const x = one(bit, ctx), before = one(cur, ctx), soft = !x || x.sure < 0.7 || (x.type === 'spent' && x.sure < 0.8), list = LISTS.has(before?.type);
      const inList = before?.type === 'shop' && !PAST.test(tidy(bit)) && !VERB.test(tidy(bit)) && ['shop', 'note', 'spent'].includes(x?.type), named = (before?.type === 'outing' || before?.type === 'touch') && people(bit, ctx).who.length > 0 && !/\bwith\b/i.test(bit) && !['touch', 'outing'].includes(x?.type);
      if (inList || named || (soft && list) || (soft && !/[,;]/.test(sep))) cur += (sep.trim() === ',' ? ', ' : sep) + bit; else { out.push(tidy(cur)); cur = bit; }
    }
    if (tidy(cur)) out.push(tidy(cur));
  }
  return out;
}
export const parse = (line, ctx = {}) => split(line, ctx).map((r) => one(r, ctx)).filter(Boolean).slice(0, 20);

// ── the same words as something else, and how an item reads
/** What a part can be turned into, the likely ones first: [{ to, type, label }]. */
export function others(item) {
  const all = [['citrus', 'task', 'Task'], ['citrus', 'note', 'Note'], ['citrus', 'journal', 'Journal'], ['citrus', 'plan', 'On my plan'], ['citrus', 'spent', 'Spent'], ['citrus', 'date', 'A date'], ['zest', 'shop', 'Shopping'], ['zest', 'meal', 'Meal'], ['clementine', 'outing', 'Outing'], ['sudachi', 'finish', 'Finished'], ['sudachi', 'add', 'For my library'], ['orange', 'workout', 'Workout'], ['calamansi', 'chore-done', 'Chore done'], ['autolime', 'service', 'Car'], ['mandarin', 'shift-note', 'Shift note'], ['yuzu', 'card', 'Card']];
  return all.filter(([to, ty]) => !(to === item.to && ty === item.type)).map(([to, type, label]) => ({ to, type, label }));
}
export function as(item, to, type, ctx = {}) {
  const now = ctx.now || new Date(), w = when(item.raw, now, PAST.test(item.raw)), t = cap(w.text || item.raw), x = money(w.text || item.raw), rest = cap(x ? x.rest : t);
  const p = /\bwith\s+(.+)$/i.exec(w.text || ''), who = p ? people(p[1], ctx).who : people(w.text, ctx).who;
  const data = { task: { title: t }, note: { text: item.raw }, journal: { text: cap(item.raw) }, plan: { title: rest, area: 'other' }, spent: { title: rest, sar: x?.sar || 0 }, date: { title: rest, sar: x?.sar }, shop: { items: items((w.text || item.raw).replace(/^(buy|need|get)\s+/i, '')) }, meal: { text: rest, sar: x?.sar, out: x ? true : undefined }, outing: { what: cap(rest.replace(/\bwith\b.*$/i, '')) || 'Outing', who, sar: x?.sar }, finish: { title: rest }, add: { title: rest }, workout: { title: rest, minutes: minutes(t)?.min }, 'chore-done': { title: rest }, service: { title: rest, sar: x?.sar }, 'shift-note': { text: cap(item.raw) }, card: { front: rest } }[type];
  return finish({ ...it(to, type, data || { text: item.raw }), raw: item.raw }, w, now);
}
const L = { task: 'Task', note: 'Note', journal: 'Journal', plan: 'On your plan', spent: 'Spent', date: 'A date', habit: 'Habit', 'task-done': 'Task done', fuel: 'Fuel', service: 'Car', odo: 'Odometer', 'bill-paid': 'Bill paid', bill: 'Bill', 'chore-done': 'Chore done', supply: 'Running out', meal: 'Meal', shop: 'Shopping list', outing: 'Outing', touch: 'In touch', progress: 'Progress', finish: 'Finished', add: 'For your library', weight: 'Weight', workout: 'Workout', card: 'New card', 'shift-note': 'Shift note' };
const sar = (v) => (v ? `${v.toLocaleString('en')} SAR` : '');
/** An item in words: { label, text }. */
export function say(x) {
  const d = x.data || {}, j = (...a) => a.filter(Boolean).join(' · '), names = (l = []) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] || '');
  const text = { fuel: () => j(sar(d.sar), d.litres && `${d.litres} litres`, d.km && `${d.km.toLocaleString('en')} km`, d.station), odo: () => `${d.km.toLocaleString('en')} km`, service: () => j(d.title, sar(d.sar), d.place), 'bill-paid': () => j(d.name, sar(d.sar)), bill: () => j(d.title, sar(d.sar), d.due && `due ${d.due.slice(8)}/${d.due.slice(5, 7)}`), supply: () => `${d.name}${d.level === 'low' ? ', running low' : ''}`,
    meal: () => j(d.slot && d.slot !== d.text?.toLowerCase() ? `${cap(d.slot)}: ${d.text}` : d.text, d.place, sar(d.sar)), shop: () => (d.items || []).map((i) => (i.qty ? `${i.qty}${i.unit ? ` ${i.unit}` : ''} ${i.name.toLowerCase()}` : i.name)).join(', '), outing: () => j(`${d.what}${d.who?.length ? ` with ${names(d.who)}` : ''}`, d.where, sar(d.sar), d.paidBy === 'me' && 'you paid'), touch: () => `${{ call: 'Called', message: 'Wrote to', met: 'Met' }[d.kind] || 'In touch with'} ${names(d.who)}${d.note ? `: ${d.note}` : ''}`,
    progress: () => j(d.title || 'What you are on now', d.to != null ? `${d.unit} ${d.to}` : d.by != null ? `${d.by} more ${d.unit}${d.by === 1 ? '' : 's'}` : ''), finish: () => j(d.title, d.stars && `${d.stars} of 5`), add: () => j(d.title, d.by, d.kind), weight: () => `${d.kg} kg`, workout: () => j(d.title, d.minutes && `${d.minutes} min`), card: () => j(d.front, d.back), spent: () => j(d.title, sar(d.sar)), date: () => j(d.title, sar(d.sar)), plan: () => j(d.title, `${d.minutes} min`), 'task-done': () => d.title, habit: () => d.title }[x.type];
  return { label: L[x.type] || x.type, text: text ? text() : d.title || d.text || d.name || x.raw };
}
