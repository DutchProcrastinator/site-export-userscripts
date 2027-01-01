# Handoff

- One userscript: `humble-bundle-export.user.js`. Self-test: `test.html`.
- v0.2.0 passes the self-test and was checked read-only against a real account (119 orders).
- Orders copied from the old site: `createdAt` is the copy date, the purchase date is `completedAt` / `custom.fields.legacyCreatedAt`. Their lines have no `key`, so charity is matched on `slug`.
