# Citrus Maxima: repair guide

For a helper who has never seen this app. Read this first, then the comment at the top of the file you will change.

## 1. What it is
The hub of the owner's family of apps: Today (a 24-hour dial round the shift, and what each app says), Plan (week, aims, year), Mind (journal, notes, tasks, habits), Apps, Settings. A static site with no server and no build step; `docs/` is what is served. It lives at https://citrus.citrusgrove.dev/ (Cloudflare Worker `citrus`). Mind used to be an app called Bergamot, and earlier Citruses also held the rota, team and career screens, which moved to Opus; that old code is in the history at commit 91aa160.

## 2. Map of the code (`docs/js/`)
- `app.js`: start-up, top bar, tabs, drawing the screen, deep links, keys, the check for a new version. `ui.js`: sheets and small pieces. `util.js`: dates, `h()`.
- `ui-today.js`, `dial.js`, `ui-plan.js`, `ui-year.js`, `ui-mind.js`, `ui-apps.js`, `ui-settings.js`, `ui-backup.js`: one file per screen.
- `sync.js`: the runtime `rt` (state in memory) and `syncAll`, the one road to Drive and Calendar. `google.js`: sign-in, Drive, Calendar. `quiet.js`: the next hour's key without a tap.
- `store.js`: Citrus's own state, merge, defaults. `planner.js`: suggestions. `shifts.js`: Opus's file made into days. `status.js`: reading and cleaning what each app publishes. `inbox.js`: things sent to act on. `insights.js`: numbers per day and week. `year.js`: the year page.
- `calendar.js`, `dates.js`, `notify.js`: the "Citrus" calendar, the apps' deadlines on it, notifications.
- `organise.js`: keeps the apps' Drive folders in order. `registry.js`: every app with its id, name, address and folder. `backup.js`: the one backup. `planjson.js`: what the other apps read from Citrus.
- `ui-box.js` (the one box and its search), `parse.js` (understanding a line), `outbox.js` (the way to the other apps), `find.js` (the search list), `more.js` (the second synced file), `dayplan.js` and `ui-day.js` (the day around the shift, the two short sheets), `updates.js` (a new release takes over whole), `seventies.js` (the drawn art, never edited here), `windows.js` (a page made of windows; shared with Opus, knows no app), `today-windows.js` (what each window of Today says), `cards.js` (fold, order, hide), `hold.js`, `hint.js` (the "?"), `icons.js` (every small drawing), `places.js`.
- `mind/`: Mind's own store (`store.js`), rules (`mind.js`, `journal.js`, `notes.js`) and screens (`*-ui.js`). `mind-sync.js` ties it to Drive. `mind/roster.js` reads shifts for Mind, `mind/feed.js` the notes of the other apps, `mind/people.js` small facts about people.
- `docs/js/feedback.js` (24/12/2026, shared by all the apps, the same file everywhere): "Needs a fix or an idea", the last thing in Settings and a row in the hold menus. It keeps a line (and a picture) here and sends it to the owner's own Drive, tag `citrusFeedback`; Claude reads it only when the owner asks. The apps never call Claude. Its key is `citrus.feedback`.

## 3. Run, test, release
```
python3 -m http.server 8080 -d docs     # look at it: http://localhost:8080
TZ=Asia/Riyadh node test/unit.mjs       # planner, shifts, statuses, merge, goals
node test/mind.mjs                      # Mind's rules
TZ=Asia/Riyadh node test/journal.mjs    # the journal, the notes of other apps, facts about people
TZ=Asia/Riyadh node test/backup.mjs     # the one backup and the year page
TZ=Asia/Riyadh node test/e2e.cjs        # the whole app against an imitated Google; needs Playwright (NODE_PATH to its folder)
TZ=Asia/Riyadh node test/box.mjs        # what a typed line means, the hand-over, the search
TZ=Asia/Riyadh node test/box-ui.cjs     # box, search and cards in a browser; needs Playwright
TZ=Asia/Riyadh node test/day.mjs        # the day around the shift
TZ=Asia/Riyadh node test/windows.cjs    # Today as windows: move, size, edit, add, undo, reset, every window at four moments; needs Playwright
TZ=Asia/Riyadh node test/road.mjs       # Germany, patterns, money and dates
node test/update.cjs                    # a release while files are mixed: never empty, nothing lost; needs Playwright
node test/places.mjs                    # names of places, the question of the day, good news only
node test/signin.mjs                    # signing in, installed app and tab, with a Google that says no
node test/late.mjs                      # opened while a new version is being put online
TZ=Asia/Riyadh node test/family.mjs     # each app's restore from the one backup, in a browser; needs the other repos beside this one
```
Release: after the last edit run `sh scripts-bump.sh x.y.z` (writes the version and the sum of every file into `docs/sw.js`; without it no device ever takes the release), run the tests, push `main`. Cloudflare Workers Builds deploys every push; the latest commit on GitHub shows a "Workers Builds" check. An open app takes the new version by itself when nothing is open or being typed.
Go back: Cloudflare > Worker `citrus` > Deployments > Rollback, or `git revert` and push.

## 4. Data
- **This device:** `citrus.v2` (Citrus's state), `citrus.mind.state.v1` (Mind; `.bak` = last good copy at a start, `citrus.mind.state.corrupt.*` = a copy that could not be read), `citrus.cache.*` (what was last read from Drive), `citrus.token`, `citrus.google.email`, `citrus.lock` (the journal's PIN as a salted hash), and small choices (`citrus.tab`, `citrus.ui`, ...).
- **Drive:** the folder tagged `appProperties.citrusApp = citrus`. In it: `citrus-state.json` (state), `citrus-more.json` (the second file: box, money, papers, days, road), `outbox.json` (things typed for other apps, until they confirm), `mind-state.json` (Mind), `plan.json` (for the other apps), `people-facts.json` (for Sudachi), `Backups/all-my-apps-<date>-<time>.json`. `state.json` there belongs to the old Citrus and is only ever read.
- **State:** maps of records `goals`, `aims`, `resolutions`, `blocks`; each record has `id` and `u` (when it changed). `tomb` holds deletions. Settings are `{ key: { v, u } }`. `metricLog` is `"app:key" -> day -> { v }`.
- **What Citrus reads from each app** (found by tag, never by folder name): `status.json` (contract 2: `summary`, `next`, `inbox`, `asks`, `metrics`, `progress`, `actions`, `dates`, `extra`; `extra.months` = counts per month for the year page), `journal.json` (notes for the journal), and Opus's `shifts.json` (days with `place`, `part`, `team`, and `knownTo`).
- **The one backup:** `{ kind: 'family-backup', contract, at, apps: { <id>: { name, savedAt, entries, from, data } }, missing }`. `data` is that app's own state in its own shape, so its own Restore reads it. Dragonfruit is left out on purpose (patient cases), and Yuzu too (it has a backup of its own). Photos and PDFs are not in it.

## 5. What must never change
- The storage keys, Drive tags, file names and app ids above. Old ids stay for ever: `mandarin` = Opus, `clementine` = Sudachi, `sudachi` = MyLibrary, `calamansi` = Broom, `autolime` = Vehicular, `orange` = SinSet, `bergamot` = Mind. A renamed id loses that app's folder.
- The Google client id is shared by the whole family. It needs `https://citrus.citrusgrove.dev` as a JavaScript origin and `https://citrus.citrusgrove.dev/` as a redirect address. With another client id Drive hides every folder tag, and all the apps lose their folders.
- Citrus writes only in its own folder, on the "Citrus" calendar, and (the organiser) moves folders without changing what is in them. It never writes into another app's files. A restore into another app is done by that app, after its own preview.
- The backup never restores anything without asking, and says so when the app holds something newer.
- Nothing about patients comes in. The repo is public: no names, notes, places of work or numbers of the owner in code, tests or commits.
- Shift codes stay as they are in the data; people see the place, named and drawn as Opus does it (`places.js`). The questions on today's page follow the kind of place (`mind/prompts.js`): overtime is a small first aid clinic for visitors, never a ward or a hospital.
- The owner's rules for the screens: plain English, dd/mm/yyyy, weeks start on Sunday, no daily limits, nothing that nags (no "behind", no unmet goal in red, no zeros as a fault), no emoji on any screen, explanations behind a "?" (`hint.js`), fewer taps before new screens.

## 6. Known traps
- **Two version numbers.** Raise only one and devices keep the old files, or reload in a loop.
- **Any edit after `scripts-bump.sh`** leaves a sum that does not match: the release is never accepted. Run it again as the very last step.
- **Never `prompt=none` on a tap.** An installed app signs in on the whole page; a silent question that Google answers with "interaction_required" looks like a dead button (3.4.3). Silent questions belong in `quiet.js` only.
- Everything read from Drive is outside input: `status.js`, `shifts.js` and `feed.js` clean and cut it. Do not use raw files in a screen.
- **Merges must not depend on order.** Always change state through `ST.put`, `ST.remove`, `ST.withSetting`, which stamp `u`; an unstamped change loses against another device.
- `render()` replaces the whole screen. It keeps the scroll, the cursor in the capture fields and opened folds (by their title); anything else held in the page is lost, so keep it in a variable.
- A day after `knownTo` is "rota not loaded", never a day off.
- Numbers belong to the day the app wrote them, and an app not opened for three days shows only its near dates.
- Drive answers "not found" for a folder found by a cached tag after it was moved or made again: `G.forgetTags()`.
- `quiet.js` and the one-line script at the top of `index.html` belong together and are the same in every app: change them everywhere or nowhere. In Chromium tests the imitated Google needs `--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests`.
- Apps keep their parts differently on Drive: MyLibrary has `media-NN.json`, Opus keeps records under `data`. `joinParts` in `backup.js` knows them; `test/family.mjs` finds out when it no longer does.

- **New synced lists go into `more.js`, never into `store.js`:** a Citrus older than 3.5 on another device drops lists it does not know.
- A thing in `outbox.json` is confirmed by the app's `status.json > extra.outbox.taken`. An item opened by hand is not sent any more, so it cannot be there twice.
- `seen` in the state keeps the larger number when merged: a whole number is "put away", one with a half is "shown again".

## 7. If X breaks, look at Y
- **An app is missing or old in Citrus:** Settings > sync problems; then that app's `status.json` (does it still write it?), then `readStatus` in `sync.js`.
- **Shifts wrong or gone:** Opus owns them. Open Opus once; then `shifts.json`, then `shifts.js`.
- **Asks for Google again:** one tap on Reconnect. If it asks every hour, the browser blocks Google's cookies in frames, so `quiet.js` gets a no. If it asks every seven days, the shared Google project is still in "Testing" (Google Cloud > Google Auth Platform > Audience).
- **An old version shows:** both version numbers, the Workers Builds check, then close every window of the app and open it again.
- **White screen:** the browser console; usually a file missing from `sw.js` or an import that no longer exists.
- **Lost goals or plan:** `citrus-state.json` in Drive (right-click > Manage versions), then Settings > One backup of all your apps.
- **Lost journal or notes:** `mind-state.json` in Drive, then `citrus.mind.state.v1.bak` on the device, then the backup.
- **A backup lacks an app:** the card in Settings names it and says why: usually that app has never synced on this Google account.

`docs/js/typing.js` is the same file in seven apps, tested here for all of them (`test/typing.mjs`). `test/two.cjs`: two devices, two windows, edits during a sync. `test/faults.mjs`: the faults of 24/12/2026. `test/sign.mjs`: the sync sign (`syncsign.js`, seven apps). `test/inbox.mjs`: the picks line of four apps.

**Today as windows (3.10):** until something is changed Citrus draws its own page (`renderToday`, or the three columns from 1400 px); its cards carry `data-win`. An arranged page is a setting: `winPhoneWork`, `winPhoneOff`, `winWideWork`, `winWideOff` (wide from 1000 px), `{ v: 1, items: [{ id, size, set }] }` or `{ v: 1, base: true }` after a reset. Window ids are saved there: never rename one. A new window: one entry in `today-windows.js`, null when it has nothing to say. Broom's chores stay out of Citrus's windows (owner).

3.12: the weekly Claude reviews are gone from Citrus (the user, 24/12/2026). The review files on Drive are untouched; a page of windows that still holds `reviews` just leaves it out.

**The tablet (3.13):** a Galaxy Tab S8 Ultra is 1480 x 924 CSS px sideways and 924 x 1480 upright, 735 or 985 wide in split screen. Its rules are in `docs/css/tablet.css`, all between 900 and 1700 px or for fingers, so the phone and the large monitor keep their page. `js/turn.js` draws the page again when it is turned and keeps the words typed and the card in view. Look before a release: `citrus.citrusgrove.dev/lab` runs any pushed commit of the public apps at any size with made-up data (its options stand at the top of `docs/lab.html`; `against=<commit>` proves that the phone and the monitor are unchanged).
