// Google again without a tap. Its key lasts an hour; this fetches the next one in a hidden frame (Google's "prompt=none"): no window, no
// screen, and nothing leaves the page. It works while this browser is signed in to Google, already said yes to the app, and lets Google
// read its own cookies in a frame. When any of that is missing Google answers "no" at once and the app asks for a tap as before.
// The frame comes back to this app's own address with the answer after the #; the short script at the top of index.html hands it over
// and stops there, so the app never runs twice. The address is under "Authorized redirect URIs" of the shared client. Same file in every app.
let run = null, failedAt = 0;
const GRACE = 1200;   // the frame has loaded something that is not our own page: Google wants a screen, so don't wait for the whole deadline
export const quietBusy = () => !!run;
/** For tests and after a real sign-in: forget the last "no". */
export const quietReset = () => { failedAt = 0; };
/** → { access_token, exp } or null. Never throws. After a "no" it stays quiet for ten minutes. */
export function quietToken({ clientId, scope, hint = '', address = location.origin + '/', timeout = 9000 }) {
  if (run) return run;
  if (!clientId || navigator.onLine === false || Date.now() - failedAt < 600000 || window.parent !== window) return Promise.resolve(null);
  const state = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''), frame = document.createElement('iframe');
  run = new Promise((res) => {
    const end = (v) => { clearTimeout(timer); removeEventListener('message', hear); frame.remove(); run = null; if (!v) failedAt = Date.now(); res(v); };
    const hear = (e) => {
      if (e.origin !== location.origin || e.source !== frame.contentWindow || typeof e.data?.quiet !== 'string') return;
      const r = Object.fromEntries(new URLSearchParams(e.data.quiet));
      end(r.state === state && r.access_token && scope.split(' ').every((x) => !/drive|calendar/.test(x) || String(r.scope || '').split(' ').includes(x)) ? { access_token: r.access_token, exp: Date.now() + (+r.expires_in || 3600) * 1000 } : null);
    };
    let timer = setTimeout(() => end(null), timeout);
    frame.addEventListener('load', () => { clearTimeout(timer); timer = setTimeout(() => end(null), GRACE); });
    addEventListener('message', hear);
    frame.hidden = true; frame.title = 'Google'; frame.setAttribute('aria-hidden', 'true');
    frame.src = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: clientId, redirect_uri: address, response_type: 'token', scope, include_granted_scopes: 'true', prompt: 'none', state, ...(hint ? { login_hint: hint } : {}) });
    document.body.append(frame);
  });
  return run;
}
/** Keeps the key fresh while the app is on screen: five minutes before it ends, and when you come back to the app. */
export function keepFresh({ minutesLeft, renew }) {
  const look = () => { if (document.visibilityState === 'visible' && navigator.onLine !== false && minutesLeft() < 5) renew(); };
  setInterval(look, 60000); document.addEventListener('visibilitychange', look); addEventListener('online', look);
}
