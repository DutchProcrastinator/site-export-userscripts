# Handoff

## Completed
- Added `gog-export/` (userscript, README, test page), with entries in `README.md`, `AGENTS.md`, `TASKS.md` and `DECISIONS.md`. A real export worked.

## Current State
- Humble Bundle (0.2.x): ran against a real account, 119 of 119 orders; the exported file is not yet checked against the site. Copied orders: `createdAt` is the copy date, the purchase date is `completedAt` / `custom.fields.legacyCreatedAt`. The site showed no orders before 2026-03-27.
- Fanatical: real export checked. API: `GET /api/user/orders[/<id>]`, header `Authorization` = `token` from `localStorage.bsauth`. Per-item prices and tax not exported (shape unconfirmed).
- GOG (0.1.0): real export worked (2027-01-01). `GET /account/settings/orders/data?<filter>=1&page=N` returns `{orders, totalPages}` (found in the site's `account.js`).
- Steam: passes the self-test, not yet run against a real account.
- PlanetPlay (0.1.0): real export checked against My Orders. API: `GET https://prod-ecs-api.planetplay.com/orders?size=150`, `Authorization: Bearer` + cookie `pp-token`, header `anonymous-user` + cookie `anonymousUser`; amounts are decimals. Field names come from the site's `/_next/static/chunks/` scripts.
- Lestrade's: a live run looked right; only a one-for-one offer was tested. History: `/@<user>/offers/?full`, rows in `table.offers`; offer: `/offer/<id>/`, one `fieldset.tradables` per side.
- Backloggd: real backlog export works; the played export has only run against a fake site. If it fails on the real one, fix `parsePage` / `ratingOf` / `statusOf`.
- No failing tests or known bugs from this session; no uncommitted changes.

## Next Step
- Check refunded, gift and wallet orders in a GOG export (needs the user's account), then fix `convertOrder` / `convertItem` if needed. Files: `gog-export/gog-export.user.js`, `gog-export/test.html`.
- Other open checks are in `TASKS.md`.

## CI
- 2027-01-01: Python tests run on every push and pull request (`.github/workflows/test.yml`, shared workflow).

## CI
- `.github/workflows/test.yml` checks userscript syntax and `@version` through `DutchProcrastinator/workflows` (`userscript-check.yml@v1`).
