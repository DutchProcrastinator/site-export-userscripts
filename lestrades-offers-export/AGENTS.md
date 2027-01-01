# lestrades-offers-export

Exports Lestrade's trade offers from a date range to CSV/JSON. Single-file Tampermonkey userscript (`lestrades-offers-export.user.js`), no build step, no dependencies.

## Cold start
- Read `HANDOFF.md`, `TASKS.md` and `DECISIONS.md` before exploring or editing.

## Commands
- Syntax check: `node --check lestrades-offers-export.user.js`
- There is no test suite.

## Rules
- Bump `@version` on every script change. Pushing to `main` publishes it: `@updateURL`/`@downloadURL` point there.
- Keep `@name` and `@namespace` unchanged: Tampermonkey treats a change as a new script.
- Never commit saved Lestrade's pages: they contain game keys, usernames and session tokens.
- License: GPL-3.0-or-later.
