# Citrus Maxima

The hub of the citrus apps: today, a plan around the shifts, the Mind tab (journal, notes, tasks, habits), and every app at a glance.

Live: https://citrus.citrusgrove.dev/ (Cloudflare Worker `citrus`; every push to main goes live).

A static app with no server and no build step: `docs/` is the site. Data lives in the browser and in my own Google Drive.

## Changing it

1. Edit the files in `docs/`.
2. Raise the version in **both** `docs/js/version.js` and `docs/sw.js`, or devices keep the old files.
3. Run `TZ=Asia/Riyadh node test/unit.mjs`, `node test/mind.mjs`, `node test/backup.mjs`. `node test/e2e.cjs` walks the whole app and needs Playwright. How the app is put together and what must never change: `CLAUDE.md`.
4. Push to main.

- `docs/js/registry.js`: every app of the family, with its name, address, colour and Drive folder. A renamed app keeps its old internal id there, because its Drive folder is found by it.
- `docs/js/mind/`: the Mind tab, formerly an app called Bergamot.
- Dragonfruit lives at dragonfruit.citrusgrove.dev. If its status names another version (`extra.also`), Citrus shows that as a small second link.

## Google

One Google client serves every app. It needs `https://citrus.citrusgrove.dev` under "Authorized JavaScript origins" and `https://citrus.citrusgrove.dev/` under "Authorized redirect URIs".

Version 2 (rota parser, team, career and their tests) is in the history, at commit 91aa160.

Linked to Cloudflare on 23/12/2026. To check a release, open the latest commit on GitHub and look for the "Workers Builds" check.

## 3.9.0 (24/12/2026)
Plan on a wide screen (1400 px and more): seven days side by side with their hours, the chosen day beside them, then money and dates. Phones keep their layout. Colours of goals, lines and app cards that never arrived (`h()` could not set `--c`) now do.

## 3.8.2 (24/12/2026)
The sync sign is green only when everything is on Drive. A ring means not sent yet, red means the last try failed.

## 3.8.1 (24/12/2026)
Nothing you type or save is lost any more: an edit made while a sync runs goes up by itself, two devices or two open windows never write over each other, and a half typed line survives a redraw and a call that closes the app. Overtime beside a shift counts as work everywhere. Hours over the cap and money over the budget are no longer "done", last week's totals are not shown as this week's, birthdays are counted from their date, a linked habit remembers yesterday, and only what you ticked counts as done.

## 3.8.0 (23/12/2026)
- Press the logo and it plays: the segments leave the fruit, circle it and dock again, with stars in the evening. Press the name and you are on Today, or at its top. `js/logoplay.js` comes from the logo task and is not edited here; if the logo's paths change, look at the act again. It follows the motion switch and the phone's own setting.

## 3.7.5 (23/12/2026)
- Shift notes from the box go into Opus 2.29 by themselves: typed today they carry the hour, so a note after midnight lands on the night that is running; a tap on the line adds how it was (the five flowers). A note Opus asks about opens right at its question. `test/opus.mjs` runs both apps' code against each other.
- Something you took back or set aside in another app is closed in Citrus too and no longer comes back to Today.
- The search finds an app's names that arrive while the box is already open.
- An update lets itself in only when Citrus is still in the background a moment later, so no page opens without its styles.

## 3.7.4 (23/12/2026)
- An app's shortcuts show the drawing the app names for them (`icon` in `status.json › actions`, contract section 6); an unknown name is a plain dot, never a word.

## 3.7.3 (23/12/2026)
- The journal is written and read in the app's own font; the book face is a switch (Mind › More) and starts off. The chosen mood or energy has a soft tint and a ring.

## 3.7.2 (23/12/2026)
- Mood and energy: five steps in one line on a phone, the word beside the title, a second press takes a mood back. "Dinner with Sam friday 8pm" is the coming Friday.

## 3.7.1 (23/12/2026)
- The one Google sign-in for all the Citrus apps (`quiet.js`, the same file in every app; the service is in the Yuzu repo, `worker/suite.ts`): the page goes to Google and comes back, the key renews by itself, signing out counts for every app. Without the service it works for an hour at a time. `test/signin.mjs` runs the app at its own address with an imitated Google and service.

## 3.7.0 (23/12/2026)
- Plan › Germany: hours of German really done, how far each deck level is, the hours a week that reach B1 and B2 in time, the next step, all steps, and the papers with the ones that go old after three months (`road.js`, `ui-road.js`; ticks in `papers`, lines met per week and typed hours in `road`, both in the second file). Hours per level are the Goethe-Institut's own ranges.
- Patterns (Plan › Year): two groups of days and their averages, only with five days in each and a clear gap (`patterns.js`).
- Money and dates: what the apps share and what was typed in the box, in one sheet; typed dates are in Coming up (`money.js`).
- Every card with a turned corner folds, on all screens, and stays so (`folds` in `cards.js`; `shut` starts folded). Cards that do not fold have no corner. Apps is one list you choose and order.
- A waiting release never restarts the app when a link or a shared text opened it.
- `test/road.mjs`, more in `test/box-ui.cjs`.

## 3.6.0 (23/12/2026)
- **Your day** (`js/dayplan.js`, `js/ui-day.js`): when to get up, eat, leave, rest and sleep around the shift, overtime and tomorrow; learning first on a day off, a quiet ten minutes on a shift, training only on a day with room. Lighter after a night, four working days or a bad day; the owner's own choice for a day wins (`days` in `citrus-more.json`). Learning blocks carry `cal: false` and never reach a calendar; the rest only when kept.
- **Start the day / Close the day**: two short sheets opened by hand (`?do=morning`, `?do=night`).
- **Plan** is one line per day that opens into the whole day; no targets that scold.
- **Seventies print** (`js/seventies.js`, `art()` in `js/icons.js`): no emoji on any screen. Emojis saved in the data stay and are shown through the map.
- **Whole releases only** (`sw.js`, `js/updates.js`, from Sudachi): the app starts from the device; a release takes over when every file matches its sum. `sh scripts-bump.sh x.y.z` after the last edit, always.
- A fault in one card no longer empties the screen; a goal without an app and without a colour did that in 3.5.0.
- `test/day.mjs`, `test/update.cjs`, more in `test/box-ui.cjs`.

## 3.5.0 (23/12/2026)
- **One box** (`js/ui-box.js`): type a line, see what was understood, save. `js/parse.js` splits and understands it (rules on the device, no AI), `js/outbox.js` hands each part to its app (`outbox.json`, the family's hand-over contract 1; an app that does not say it takes a thing is never sent one). Opened by the bar on Today, the round button, `/` or `c`, `?do=box&text=`, or by sharing something to Citrus.
- **One search** in the same box (`js/find.js`): names from five apps' data, your pages, notes, tasks, shifts and the rota. Kept on the device, read again only when an app's file changed. Dragonfruit is never read; no phone numbers.
- **A second file**, `citrus-more.json` (`js/more.js`), because older versions drop lists they do not know. It is inside the Citrus part of the one backup.
- **Today** is half as long: one card for all apps, cards that fold, hide and move (`js/cards.js`), hold or right click for a menu (`js/hold.js`), nothing due or unmet. Small drawings in `js/icons.js`.
- `test/box.mjs`, `test/box-ui.cjs` (with `test/world.cjs`, a made-up Drive).

## 3.4.4 (23/12/2026)
- The question on today's page fits the place you work and the time of the shift, with a new one every day and "Another question" beside it (`js/mind/prompts.js`, `js/places.js`). Places have the short names and pictures of Opus. `test/places.mjs`.
- "Behind" is gone. A working day shows no goals; a day off shows only what moved this week.
- Dragonfruit has its drawn logo and opens its own address. The typing signs of the writing sheet wait behind a "?" (`js/hint.js`).

## 3.4.3 (23/12/2026)
- Signing in to Google from the installed app no longer comes back to the same button: a tap never asks Google to stay silent, a "no" that Google's own page can solve goes on to that page once, and anything else is said in plain words. The button at the top signs in. `test/signin.mjs`.

## 3.4.0 (23/12/2026)
- **One backup of all your apps** (`js/backup.js`, `js/ui-backup.js`): Settings, one button, one dated file on Drive with the data of nine apps; once a week by itself. Look inside, restore Citrus here, or open the other app's own preview (`?do=restore&file=<Drive id>`). Nothing is replaced before you choose, and it says when the app holds something newer. Not in it: Dragonfruit, Yuzu (it has its own), photos and PDFs.
- **Your year** (`js/year.js`, `js/ui-year.js`): Plan > Year, twelve rows from what the apps share: shifts, German, workouts, meals, people, journal. `status.json > extra.months` in the apps.
- Google renews by itself (`js/quiet.js`). When it cannot, a small Reconnect in the top bar; the banner only after a day without a sync.
- 3.4.1: opened while a new version is being put online, Citrus tries again by itself instead of staying on its name.
- Your places by the name Opus shows on the dial and in Plan, not the rota's codes. One suggestion left today shows once, not twice.

## 3.2.0 (23/12/2026)
- `js/dates.js`: each app may list deadlines in `status.json › dates` ({ id, title, date, kind, lead, url }). Asked once, Citrus keeps them on the "Citrus" calendar (`extendedProperties.private.citrusDate`). An app that lists none (an older version) or stops reporting loses nothing; `knownTo` in Opus's shifts.json is optional too.
- `js/germany.js`: one card changes the old Step 1 goals to Germany, with Undo.
- An app not opened for three days shows only its near dates; its other lines, asks and numbers are left out of Today.
- Days after the rota ends read "Rota not loaded" and get no suggestions. German hours count Yuzu's minutes and MyLibrary's German minutes.

