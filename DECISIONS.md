# Decisions

## All scripts

- [2027-01-01] One repository for all export userscripts, with the old histories merged in; the old repositories only point here.
- [2027-01-01] `@name` and `@namespace` are unchanged so installed scripts update in place.

## humble-bundle-export

- Read the order data embedded in `/home/purchases?page=N`: it holds complete orders, so order pages are not fetched.
- Export a fixed list of fields, so personal data in the raw order never reaches the file.
- Same shape as the other export scripts: a panel with a date range, output as JSON.
- The purchase date is `completedAt`, then `legacyCreatedAt`, then `createdAt`. All pages are read: the site sorts by `createdAt`, so stopping early would miss orders.

## gog-export

- [2027-01-01] Use the JSON endpoint the order history page uses, not the page itself.
- [2027-01-01] Export only listed fields: no gift codes, gift recipients or other users' names.

## fanatical-export

- Use the site API, not page scraping: the pages are empty shells filled by scripts.
- Export only listed fields, so keys and personal data cannot slip in.

## steam-account-export

- One panel on both pages, fetching with the logged-in session, so no clicking through pages.
- Market rows without the `Credit` label count as purchases, with it as market sales.
- History types that are not a purchase, market or refund row go to `other`, so nothing is dropped.
- `@grant none`: the history cursor and session id are read from the fetched page source.

## lestrades-offers-export

- Comments are not exported: they can contain game keys.
- Sides are labelled gave/got so the owner's username is never in the code or export.
- Offer pages are fetched one at a time with a short pause, to go easy on the site.

## planetplay-export

- [2027-01-01] One API request, the same as the order page: the pages are empty shells and no paging is known, so a full response is flagged as `truncated`.
- [2027-01-01] Only the order statuses the site lists (paid, refund, none) are exported.

## backloggd-exporter

- [2026-12-17] Games are collected by a userscript in the user's own browser, not by Playwright as in backloggd-importer — Backloggd now serves a bot check (Anubis) to automated clients, and this project does not get around it.
- [2026-12-17] Year and platforms come from IGDB, by slug with the game ID as fallback — the backlog page has neither, and one batched query replaces a page load per game.
- [2026-12-17] `[system]` is the best platform by the user's ranking from backloggd-importer, not a platform logged on Backloggd — reading logs takes one request per game to an internal API, and backlog games usually have no platform set.
- [2026-12-17] A CSV is written next to the text list, with all platforms and the URL — the list is for reading, the CSV for sorting and reuse.
- [2026-12-17] Python standard library only — two HTTP calls do not need a dependency or a venv.
- [2026-12-17] The page markup the userscript relies on was taken from the Toolkittd extension's tests (jolacdev/Toolkittd, September 2026) — the live page could not be inspected.
- [2026-12-17] Ratings are always collected and left out by `export.py --no-rating`, not in the userscript — the choice can change without exporting again.
- [2026-12-17] Played status (Completed, Shelved) goes in the CSV only — the text list keeps the requested format plus the rating.
- [2026-12-17] Backloggd's `game_id` is the IGDB ID (6505 of 6543 backlog games had the same ID and slug on both; the others are gone from IGDB).
- [2026-12-17] The played export reads `/u/<user>/played/` instead of `/games/added/type:played/` — the user uses that page and it mirrors `/backlog/`, which is known to work; the old address was never confirmed on the real site.
