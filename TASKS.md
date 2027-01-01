# Tasks

## humble-bundle-export

- [ ] Confirm a real export of v0.2.0 matches the order history page.
- [ ] Later: export other Humble data than the order history (e.g. the library).

## gog-export

- [ ] Run a real export and check counts and prices against the order history page.
- [ ] Check refunded, gift and wallet orders (no real sample; field shapes come from the page template).

## fanatical-export

- [x] Check a real export: totals, bundle contents, gifts.
- [ ] Later: other account data (product library, wishlist).

## steam-account-export

- [ ] Run a real export and check counts and prices against the Steam pages.
- [ ] Verify that refunded purchases get `refunded: true` (the `wht_refunded` class is not confirmed by a sample).

## lestrades-offers-export

- [x] Run a real export on the live site.
- [ ] Check offers with several games per side and non-game items (only a one-for-one offer was tested).

## planetplay-export

- [ ] Run a real export and check it against My Orders (built from the site's public scripts, no real order data seen).
- [ ] If an account has 150 or more orders, find out whether the API pages its order list.

## backloggd-exporter

### Current Focus
First real export of played games.

### Immediate Next Steps
1. [ ] Export played games from the real site and check that ratings and statuses come through (card markup for these is not yet verified live).

### Later
- [ ] Export lists (`/u/<user>/lists/`), keeping order and notes.
- [ ] Export playing and wishlist (`type:playing`, `type:wishlist`; add them to `KINDS` in both files).
- [ ] Export the journal: `GET /log/edit/<game_id>` (JSON, needs the user's login, undocumented), one request per game. `playthroughs.*.play_dates[]` has `range_start_date`, `range_end_date`, `hours`, `minutes`, `note`; each playthrough also has platform ID, start and finish dates, rating and review. Fallback: scrape `.journal_entry` on `/u/<user>/journal/` (day, game and time only; paging unknown).
- [ ] Use the platform logged on Backloggd when there is one.

### Active Bugs / Blockers
- None.

### Recently Completed
- [2026-12-17] Added `@icon` to the userscript (0.2.2).
- [2026-12-17] Buttons also show on `/u/<user>/played/`, and the played export reads that page (0.2.1); not yet run on the real site.
- [2026-12-17] Played games export with ratings and status, and `--no-rating`; 10 tests passing.
- [2026-12-17] First real backlog export: all 6543 games collected, 35 no longer on IGDB (listed by name only).
- [2026-12-17] Userscript and `export.py` for the backlog; 7 tests passing, IGDB lookup checked live with sample games.
- [2026-12-17] Initialized project scaffold and repository.
