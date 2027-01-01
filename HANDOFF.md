# Handoff

## Completed
- New userscript `humble-bundle-export.user.js` (order history to JSON for a date range), self-test `test.html`, project docs; public repo.
- v0.2.0: uses the real purchase date of orders copied from Humble's old site and reads every page.

## Current state
- Self-test passes. No known bugs, nothing uncommitted.
- Run against a real account: 119 of 119 orders. The user has not yet checked the exported file against the site.
- The site shows no orders before 2026-03-27 yet (Humble is still copying older ones).
- Copied orders: `createdAt` is the copy date, the purchase date is `completedAt` / `custom.fields.legacyCreatedAt`. Their charity line has no `key`, only a `slug`.

## Next step
- Fix whatever the user finds when checking a v0.2.0 export. Files: `humble-bundle-export.user.js`, `test.html`.
