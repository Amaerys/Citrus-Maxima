// Google sign-in, Drive and Calendar over plain REST. One shared OAuth client for the whole family, no backend, no secret.
// Sign-in: the GIS popup where it works, a full-page redirect otherwise (installed apps on phones); the page address with its
// trailing slash is an authorised redirect URI (claude/cloudflare-move.md). Every request has a deadline and safe retries.
import { quietToken, quietBusy, keepFresh } from './quiet.js';
export { quietBusy };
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
export function signOut() { const t = token?.access_token; saveToken(null); try { localStorage.removeItem('citrus.google.email'); } catch {} if (t) fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(t)}`, { method: 'POST' }).catch(() => {}); }
/** Test hook: a fake token (used by the browser tests with a fake Google). */
export function useToken(access_token, minutes = 60) { saveToken({ access_token, exp: Date.now() + minutes * 60000 }); }

// ── the next hour's key without a tap (quiet.js) ──
const HINT = 'citrus.google.email';   // whose Google it is, so that Google does not have to ask when this browser knows several
const hint = () => { try { return localStorage.getItem(HINT) || ''; } catch { return ''; } };
/** → true when signed in afterwards. */
export async function renewQuietly({ early = false } = {}) {
  if (isSignedIn() && !early) return true; if (!wasSignedIn()) return false;
  const run = quietToken({ clientId: CLIENT_ID, scope: SCOPES, hint: hint() }); if (!isSignedIn()) emit();
  const r = await run; if (r && token) saveToken(r); else emit();
  return isSignedIn();
}
export const stayFresh = (onRenewed) => keepFresh({ minutesLeft: () => (wasSignedIn() ? minutesLeft() : 60), renew: () => { const was = isSignedIn(); renewQuietly({ early: true }).then((ok) => { if (ok && !was) onRenewed(); }); } });
/** Once per sign-in: remember the address for the line above. It stays on this device. */
export async function learnHint() { if (hint() || !isSignedIn()) return; try { const r = await gfetch(`${DRIVE}/about?fields=user(emailAddress)`); if (r?.user?.emailAddress) localStorage.setItem(HINT, r.user.emailAddress); } catch {} }

// ── popup (GIS) ──
let gisLoading = null, tokenClient = null;
function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!gisLoading) gisLoading = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = () => res(); s.onerror = () => { gisLoading = null; rej(new Error('Google sign-in could not load')); }; document.head.append(s); });
  return gisLoading;
}
export const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const SCREEN = 'citrus.oauth.screen';   // which screen Google should show next time: 'consent' after an unticked box, 'select_account' when it could not tell whose Google it is
const need = (v) => { try { if (v === undefined) return localStorage.getItem(SCREEN) || ''; v ? localStorage.setItem(SCREEN, v) : localStorage.removeItem(SCREEN); } catch {} return ''; };
/** What a tap may ask of Google. Never "none": without a prompt Google comes straight back when it can, and shows its page when it has to. */
const promptFor = (account) => (account ? 'select_account' : need() || (wasSignedIn() ? '' : 'consent'));
/** What went wrong at the last try, in plain words, until the next one. The screens show it beside the button. */
export let problem = '';
const fail = (msg) => { problem = msg; emit(); };
const missing = (scope) => scope && SCOPES.split(' ').some((x) => !String(scope).split(' ').includes(x));
const BOXES = 'Google left something out: tick both boxes, Drive and Calendar, on its page. Press Sign in to see them again.';
/** Take a key from Google. → true, or false with `problem` set when a permission is missing. */
function take(r) { if (missing(r.scope)) { need('consent'); fail(BOXES); return false; } need(''); problem = ''; saveToken({ access_token: r.access_token, exp: Date.now() + (+r.expires_in || 3600) * 1000 }); return true; }
/** Sign in from a tap. Installed apps (and anyone who picked it) go to Google and back; elsewhere a popup. */
export async function signIn({ redirect = standalone(), account = false } = {}) {
  problem = '';
  if (redirect) return signInRedirect({ account });
  await loadGis();
  return new Promise((resolve, reject) => {
    let done = false; const no = (msg) => { fail(msg); reject(new GoogleError(msg)); };
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: SCOPES, prompt: promptFor(account), ...(hint() && !account ? { login_hint: hint() } : {}),
      callback: (r) => { done = true; if (r?.access_token) { if (take(r)) resolve(true); else reject(new GoogleError(problem)); } else no(r?.error === 'access_denied' ? 'You closed Google’s page before it finished.' : r?.error_description || 'Google did not let Citrus in.'); },
      // phones report the popup closed before the token arrives: wait a little before calling it cancelled
      error_callback: (e) => { setTimeout(() => { if (!done) no(e?.type === 'popup_closed' ? 'Sign-in window closed' : e?.message || 'Sign-in failed'); }, 8000); },
    });
    tokenClient.requestAccessToken();
  });
}
// The question is kept in localStorage for ten minutes: a phone may bring the answer back in another window than the one that asked.
const ASKED = 'citrus.oauth', LIFE = 10 * 60000;
const asked = () => { try { const a = JSON.parse(localStorage.getItem(ASKED) || 'null'); return a && Date.now() - a.at < LIFE ? a : null; } catch { return null; } };
export function signInRedirect({ account = false, tries = 1, back = location.search + location.hash } = {}) {
  const state = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''), prompt = promptFor(account);
  try { localStorage.setItem(ASKED, JSON.stringify({ state, back, tries, at: Date.now() })); } catch {}
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: location.origin + '/', response_type: 'token', scope: SCOPES, include_granted_scopes: 'true', state, ...(prompt ? { prompt } : {}), ...(hint() && !account ? { login_hint: hint() } : {}) }));
}
/** On load: Google's answer to the full-page sign-in. A "no" that a screen can solve goes on to that screen once; any other is said. */
export function takeRedirect() {
  if (!/[#&](access_token|error)=/.test(location.hash)) return false;
  const p = new URLSearchParams(location.hash.slice(1)), a = asked(); try { localStorage.removeItem(ASKED); } catch {}
  history.replaceState(null, '', location.pathname + (/^[?#]/.test(a?.back || '') ? a.back : ''));
  if (!a || p.get('state') !== a.state) { if (!isSignedIn()) fail('Google’s answer came too late. Press Sign in once more.'); return false; }
  if (p.get('access_token')) return take({ access_token: p.get('access_token'), expires_in: p.get('expires_in'), scope: p.get('scope') });
  const why = p.get('error') || '';
  if (/_required$/.test(why) && a.tries < 2) { need(why === 'consent_required' ? 'consent' : 'select_account'); signInRedirect({ tries: 2, back: a.back }); return false; }
  fail(why === 'access_denied' ? 'You closed Google’s page before it finished.' : `Google did not let Citrus in${why ? ` (${why.replace(/_/g, ' ')})` : ''}. Try “It doesn’t work” below the button.`);
  return false;
}
// signed in (or out) in another window of Citrus: this one follows
globalThis.addEventListener?.('storage', (e) => { if (e.key !== TKEY) return; try { token = JSON.parse(e.newValue || 'null'); } catch { return; } if (isSignedIn()) problem = ''; emit(); });

// ── fetch with a deadline, safe retries ──
const SAFE = /^(GET|HEAD|PUT|DELETE|PATCH)$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function gfetch(url, opts = {}) {
  if (!isSignedIn()) throw new GoogleError(wasSignedIn() ? 'Google needs a tap to reconnect.' : 'Not signed in to Google.', { auth: true });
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
    if (res.status === 401) { saveToken({ ...token, exp: 0 }); throw new GoogleError('Google needs a tap to reconnect.', { auth: true, status: 401 }); }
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
