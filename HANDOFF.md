# Handoff

## Completed
- Merged the five export userscript repositories into this one; versions bumped so installed scripts move to the new update URLs.

## Current state
- Humble Bundle (0.2.x): ran against a real account, 119 of 119 orders; the exported file is not yet checked against the site. Copied orders: `createdAt` is the copy date, the purchase date is `completedAt` / `custom.fields.legacyCreatedAt`. The site showed no orders before 2026-03-27.
- Fanatical: real export checked. API: `GET /api/user/orders[/<id>]`, header `Authorization` = `token` from `localStorage.bsauth`. Per-item prices and tax not exported (shape unconfirmed).
- Steam: passes the self-test, not yet run against a real account.
- Lestrade's: a live run looked right; only a one-for-one offer was tested. History: `/@<user>/offers/?full`, rows in `table.offers`; offer: `/offer/<id>/`, one `fieldset.tradables` per side.
- Backloggd: real backlog export works; the played export has only run against a fake site. If it fails on the real one, fix `parsePage` / `ratingOf` / `statusOf`.

## Next step
- See `TASKS.md`.
