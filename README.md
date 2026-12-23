# Citrus Maxima

The hub of the citrus apps: today, a plan around the shifts, the Mind tab (journal, notes, tasks, habits), and every app at a glance.

Live: https://citrus.citrusgrove.dev/ (Cloudflare Worker `citrus`; every push to main goes live).

A static app with no server and no build step: `docs/` is the site. Data lives in the browser and in my own Google Drive.

## Changing it

1. Edit the files in `docs/`.
2. Raise the version in **both** `docs/js/version.js` and `docs/sw.js`, or devices keep the old files.
3. Run `TZ=Asia/Riyadh node test/unit.mjs` and `node test/mind.mjs`. `node test/e2e.cjs` walks the whole app and needs Playwright.
4. Push to main.

- `docs/js/registry.js`: every app of the family, with its name, address, colour and Drive folder. A renamed app keeps its old internal id there, because its Drive folder is found by it.
- `docs/js/mind/`: the Mind tab, formerly an app called Bergamot.
- Dragonfruit has no address: it runs inside Claude.

## Google

One Google client serves every app. It needs `https://citrus.citrusgrove.dev` under "Authorized JavaScript origins" and `https://citrus.citrusgrove.dev/` under "Authorized redirect URIs".

Version 2 (rota parser, team, career and their tests) is in the history, at commit 91aa160.

Linked to Cloudflare on 23/12/2026. To check a release, open the latest commit on GitHub and look for the "Workers Builds" check.

## 3.2.0 (23/12/2026)
- `js/dates.js`: each app may list deadlines in `status.json › dates` ({ id, title, date, kind, lead, url }). Asked once, Citrus keeps them on the "Citrus" calendar (`extendedProperties.private.citrusDate`). An app that lists none (an older version) or stops reporting loses nothing; `knownTo` in Opus's shifts.json is optional too.
- `js/germany.js`: one card changes the old Step 1 goals to Germany, with Undo.
- An app not opened for three days shows only its near dates; its other lines, asks and numbers are left out of Today.
- Days after the rota ends read "Rota not loaded" and get no suggestions. German hours count Yuzu's minutes and MyLibrary's German minutes.

