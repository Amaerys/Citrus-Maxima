// Google sign-in, Drive and Calendar over plain REST. One shared OAuth client for the whole family, no backend, no secret.
// Sign-in: quiet.js, the same file in every app: one sign-in counts for all of them, the page goes to Google and comes back, no window.
// The page address with its trailing slash is an authorised redirect URI (claude/cloudflare-move.md). Every request has a deadline and safe retries.
import { quietToken, quietBusy, keepFresh, tapSignIn, signInReturn, signOutShared, topButton } from './quiet.js';
export { quietBusy, topButton };
export const CLIENT_ID = '753489712404-ra7ahu34gjl305b4ss1765idmqg7am5s.apps.googleusercontent.com';
export const SCOPES = 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/calendar';
const DRIVE = 'https://www.googleapis.com/drive/v3', UPLOAD = 'https://www.googleapis.com/upload/drive/v3', CAL = 'https://www.googleapis.com/calendar/v3';
const TKEY = 'citrus.token', FOLDER = 'application/vnd.google-apps.folder';
export const stats = { requests: 0, retries: 0, timeouts: 0, lastError: '' };

export class GoogleError extends Error { constructor(msg, o = {}) { super(msg); Object.assign(this, o); } }
let token = null;
try { token = JSON.parse(localStorage.getItem(TKEY) || 'null'); } catch { token = null; }
const listeners = new Set();
export const onAuth = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => { for (const f of listeners) try { f(); } catch {} };
function saveToken(t) { token = t; try { t ? localStorage.setItem(TKEY, JSON.stringify(t)) : localStorage.removeItem(TKEY); } catch {} emit(); }
export const isSignedIn = () => !!(token?.access_token && token.exp - Date.now() > 60000);
export const wasSignedIn = () => !!token?.access_token;
export const minutesLeft = () => (token?.exp ? Math.max(0, Math.round((token.exp - Date.now()) / 60000)) : 0);
/** Ends the sign-in for every Citrus app, here and at Google (so on the other devices too). */
export function signOut() { const t = token; saveToken(null); problem = ''; try { localStorage.removeItem(HINT); } catch {} signOutShared(t); emit(); }
/** Test hook: a fake token (used by the browser tests with a fake Google). */
export function useToken(access_token, minutes = 60) { saveToken({ access_token, exp: Date.now() + minutes * 60000 }); }

// ── the next hour's key without a tap (quiet.js) ──
const HINT = 'citrus.google.email';   // whose Google it is, so that Google does not have to ask when this browser knows several
const hint = () => { try { return localStorage.getItem(HINT) || ''; } catch { return ''; } };
/** → true when signed in afterwards. */
export async function renewQuietly({ early = false } = {}) {
  if (isSignedIn() && !early) return true; if (!wasSignedIn()) return false;
  const run = quietToken({ clientId: CLIENT_ID, scope: SCOPES, hint: hint() }); if (!isSignedIn()) emit();
  const r = await run; if (r && token) keep(r); else emit();
  return isSignedIn();
}
export const stayFresh = (onRenewed) => keepFresh({ minutesLeft: () => (wasSignedIn() ? minutesLeft() : 60), renew: () => { const was = isSignedIn(); renewQuietly({ early: true }).then((ok) => { if (ok && !was) onRenewed(); }); } });
/** Once per sign-in: remember the address for the line above. It stays on this device. */
export async function learnHint() { if (hint() || !isSignedIn()) return; try { const r = await gfetch(`${DRIVE}/about?fields=user(emailAddress)`); if (r?.user?.emailAddress) localStorage.setItem(HINT, r.user.emailAddress); } catch {} }

// ── with a tap ──
/** What went wrong at the last try, in plain words, until the next one. The screens show it beside the button. */
export let problem = '';
const fail = (msg) => { problem = msg; emit(); };
function keep(k) { problem = ''; if (k.email) try { localStorage.setItem(HINT, k.email); } catch {} saveToken({ access_token: k.access_token, exp: k.exp, own: !!k.own, email: k.email || hint() }); }
/** From a tap: signed in at once when another app is, or the page goes to Google and comes back (takeRedirect). → true; throws one plain sentence. */
export async function signIn() {
  problem = ''; const run = tapSignIn({ clientId: CLIENT_ID, scope: SCOPES, hint: hint() }); emit();
  try { keep(await run); return true; } catch (e) { fail(e.message); throw new GoogleError(e.message); }
}
/** On load, before the address is read: did Google just send us back? The answer is off the address at once. → true when signed in */
export async function takeRedirect() { const r = await signInReturn({ email: hint() }); if (r?.ok) keep(r.key); else if (r) fail(r.message); return !!r?.ok; }
// signed in (or out) in another window of Citrus: this one follows
globalThis.addEventListener?.('storage', (e) => { if (e.key !== TKEY) return; try { token = JSON.parse(e.newValue || 'null'); } catch { return; } if (isSignedIn()) problem = ''; emit(); });

// ── fetch with a deadline, safe retries ──
const SAFE = /^(GET|HEAD|PUT|DELETE|PATCH)$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function gfetch(url, opts = {}) {
  if (!isSignedIn()) throw new GoogleError(wasSignedIn() ? 'Signed out of Google. Tap Sign in.' : 'Not signed in to Google.', { auth: true });
  if (navigator.onLine === false) throw new GoogleError("You're offline. Citrus syncs when you're back.", { network: true });
  const method = opts.method || 'GET';
  for (let attempt = 0; ; attempt++) {
    stats.requests++;
    const size = opts.body ? (opts.body.size ?? String(opts.body).length) : 0, ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), size > 200000 ? 120000 : 30000);
    let res;
    try { res = await fetch(url, { ...opts, signal: ctl.signal, cache: 'no-store', headers: { ...(opts.headers || {}), Authorization: `Bearer ${token.access_token}` } }); }
    catch (e) {
      clearTimeout(timer); if (e?.name === 'AbortError') stats.timeouts++;
      if (SAFE.test(method) && attempt < 3) { stats.retries++; await sleep(800 * 2 ** attempt); continue; }
      stats.lastError = 'network'; throw new GoogleError("Google couldn't be reached.", { network: true });
    }
    clearTimeout(timer);
    if ((res.status === 429 || res.status >= 500) && attempt < 4) { stats.retries++; await sleep(1000 * 2 ** attempt + Math.random() * 400); continue; }
    if (res.status === 403 && attempt < 3) { let m = ''; try { m = JSON.stringify(await res.clone().json()); } catch {} if (/rateLimit|userRateLimit|quota/i.test(m)) { stats.retries++; await sleep(1500 * 2 ** attempt); continue; } }
    if (res.ok) { if (res.status === 204) return null; if (opts.raw) return res.arrayBuffer(); const ct = res.headers.get('content-type') || ''; return ct.includes('json') ? res.json() : res.text(); }
    let msg = ''; try { msg = (await res.json())?.error?.message || ''; } catch {}
    stats.lastError = `${res.status} ${msg}`;
    if (res.status === 401) { saveToken({ ...token, exp: 0 }); throw new GoogleError('Signed out of Google. Tap Sign in.', { auth: true, status: 401 }); }
    throw new GoogleError(res.status === 404 ? 'Not found on Drive.' : `Google ${res.status}: ${msg || res.statusText}`, { status: res.status });
  }
}
export const userInfo = () => gfetch('https://www.googleapis.com/oauth2/v3/userinfo');

// ── Drive ──
const FIELDS = 'id,name,mimeType,parents,modifiedTime,createdTime,appProperties,size';
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
export async function list(q, { fields = FIELDS, orderBy = '', pageSize = 100 } = {}) {
  const out = []; let page = '';
  do {
    const p = new URLSearchParams({ q, fields: `nextPageToken,files(${fields})`, pageSize: String(pageSize), spaces: 'drive', supportsAllDrives: 'false' });
    if (orderBy) p.set('orderBy', orderBy); if (page) p.set('pageToken', page);
    const r = await gfetch(`${DRIVE}/files?${p}`); out.push(...(r?.files || [])); page = r?.nextPageToken || '';
  } while (page && out.length < 1000);
  return out;
}
const tagCache = new Map();
export const forgetTags = () => tagCache.clear();
/** The folder tagged citrusApp=<id> (or citrusArea=<id>); the oldest wins. '' when none. */
export async function tagged(id, key = 'citrusApp') {
  const k = `${key}:${id}`; if (tagCache.has(k)) return tagCache.get(k);
  const f = await list(`mimeType='${FOLDER}' and trashed=false and appProperties has { key='${key}' and value='${esc(id)}' }`, { orderBy: 'createdTime' });
  const v = f[0]?.id || ''; tagCache.set(k, v); return v;
}
export async function child(parentId, name, { folder = false } = {}) {
  const f = await list(`'${parentId}' in parents and name='${esc(name)}' and trashed=false${folder ? ` and mimeType='${FOLDER}'` : ''}`, { orderBy: 'createdTime' });
  return f[0] || null;
}
export async function children(parentId) { return list(`'${parentId}' in parents and trashed=false`); }
export async function mkdir(name, parentId, appProperties = undefined) {
  return gfetch(`${DRIVE}/files?fields=${FIELDS}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: FOLDER, parents: parentId ? [parentId] : undefined, appProperties }) });
}
export async function patchMeta(id, body = {}, params = '') {
  return gfetch(`${DRIVE}/files/${id}?fields=${FIELDS}${params}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}
export async function meta(id) { return gfetch(`${DRIVE}/files/${id}?fields=${FIELDS}`); }
export async function readJson(id) {
  const buf = await gfetch(`${DRIVE}/files/${id}?alt=media`, { raw: true });
  try { return JSON.parse(new TextDecoder().decode(buf)); } catch { return null; }
}
export async function readText(id) { return new TextDecoder().decode(await gfetch(`${DRIVE}/files/${id}?alt=media`, { raw: true })); }
/** A fingerprint of a JSON body, kept in appProperties.h so an unchanged file is never uploaded again. */
export function fingerprint(obj, omit = ['updatedAt']) {
  const s = JSON.stringify(obj, (k, v) => (omit.includes(k) ? undefined : v)); let h1 = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h1 ^= s.charCodeAt(i); h1 = Math.imul(h1, 16777619) >>> 0; }
  return h1.toString(36) + ':' + s.length.toString(36);
}
/** Create or update <folder>/<name>. Skips the upload when the stored fingerprint matches. Returns the file's metadata. */
export async function putJson(folderId, name, obj, { file = undefined, props = {}, mime = 'application/json', text = null } = {}) {
  const body = text != null ? text : JSON.stringify(obj);
  const h = text != null ? fingerprint(text) : fingerprint(obj);
  if (file === undefined) file = await child(folderId, name);
  if (file && file.appProperties?.h === h) return file;
  const metaBody = { name, mimeType: mime, appProperties: { ...props, h } };
  if (!file) metaBody.parents = [folderId];
  const boundary = 'citrus' + Math.random().toString(36).slice(2);
  const payload = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metaBody)}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n${body}\r\n--${boundary}--`;
  const url = file ? `${UPLOAD}/files/${file.id}?uploadType=multipart&fields=${FIELDS}` : `${UPLOAD}/files?uploadType=multipart&fields=${FIELDS}`;
  return gfetch(url, { method: file ? 'PATCH' : 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: payload });
}
/** Weekly Claude reviews anywhere in Drive (<app>-review-<week>[-n].json), newest first. Read only. */
export async function listReviews() {
  return (await list("name contains '-review-' and trashed=false", { orderBy: 'modifiedTime desc', pageSize: 60 }))
    .filter((f) => /^[a-z][a-z0-9-]{1,20}-review-\d{4}-\d{2}-\d{2}(-\d{1,2})?\.json$/.test(f.name) && !(+f.size > 250000));
}

// ── Calendar ──
export async function calendars() { return (await gfetch(`${CAL}/users/me/calendarList?minAccessRole=reader&maxResults=100`))?.items || []; }
export async function events(calendarId, from, to) {
  const p = new URLSearchParams({ timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250' });
  return (await gfetch(`${CAL}/calendars/${encodeURIComponent(calendarId)}/events?${p}`))?.items || [];
}
export async function ensureCalendar(name = 'Citrus') {
  const found = (await calendars()).find((c) => c.summary === name && (c.accessRole === 'owner' || c.accessRole === 'writer'));
  if (found) return found.id;
  return (await gfetch(`${CAL}/calendars`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ summary: name, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) })).id;
}
export const insertEvent = (cal, ev) => gfetch(`${CAL}/calendars/${encodeURIComponent(cal)}/events`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ev) });
export const patchEvent = (cal, id, ev) => gfetch(`${CAL}/calendars/${encodeURIComponent(cal)}/events/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ev) });
export const deleteEvent = (cal, id) => gfetch(`${CAL}/calendars/${encodeURIComponent(cal)}/events/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch((e) => { if (e.status !== 404 && e.status !== 410) throw e; });
