# Handoff

## Completed
- `fanatical-export.user.js` 0.1.0: exports order history from a date range to JSON, with `test.html` and `README.md`.
- Checked against a real account on 2027-01-01: the export looks right.

## Current State
- No known bugs or uncommitted changes. `test.html` passed on the current script.
- Per-item prices and tax are not exported: their API shape is unconfirmed.

## Next Step
- Ask which data to export next (product library or wishlist), then extend `fanatical-export.user.js` and `test.html`.

## API notes
- From the site's own scripts (`https://www.fanatical.com/static/js/`, order pages are in the `AccountArea` chunks).
- `GET /api/user/orders`, `GET /api/user/orders/<id>`, header `Authorization` = `token` from `localStorage.bsauth`.
