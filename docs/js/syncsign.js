// The small sync sign beside the name of the app. One rule: it never looks saved while something is still only on this device. The same file and the
// same words in Citrus, Opus, Sudachi, MyLibrary, Zest, Vehicular and Broom: change it in all or in none.
/** x: { online, signed, before (signed in here once), syncing, saving, dirty (an edit Drive hasn't), waiting (other writes in line), problems: [] } → { cls, word, title } */
export function syncSign({ online = true, signed = false, before = false, syncing = false, saving = false, dirty = false, waiting = 0, problems = [] } = {}) {
  const left = dirty || saving || waiting > 0, s = (cls, word, title) => ({ cls, word, title });
  if (!signed && !before) return s('', '', 'Only on this device. Sign in to keep a copy on your Drive');
  if (!online) return left ? s('wait', 'offline, not sent yet', 'Saved on this device. It goes to Drive when you are online again') : s('', 'offline', 'Offline. Everything was sent before');
  if (!signed) return left ? s('wait', 'not sent yet', 'Saved on this device. Tap Sign in to send it to Drive') : s('', '', 'Tap Sign in to sync again');
  if (syncing || saving) return s('busy', 'syncing…', 'Sending to Drive');
  if (problems.length) return s('bad', left ? 'not sent' : 'sync problem', left ? 'The last try failed. It is safe on this device, and the app tries again' : 'The last sync had a problem. See Settings');
  if (left) return s('wait', 'not sent yet', 'Saved on this device. It goes to Drive in a moment');
  return s('on', '', 'Everything is on your Drive');
}
/** Put it on the screen: the dot for the eye, the words for wider screens and screen readers. */
export function drawSign(dot, txt, x, idle = '') { const g = syncSign(x); if (dot) { dot.className = `sync ${g.cls}`.trim(); dot.title = g.title; dot.setAttribute('role', 'img'); dot.setAttribute('aria-label', g.title); } if (txt) txt.textContent = g.word || (g.cls === 'on' ? idle : ''); return g; }
