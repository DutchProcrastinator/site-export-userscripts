# site-export-userscripts

One folder per site, each with its userscript and README.

## Cold start
- Read `HANDOFF.md`, `TASKS.md` and `DECISIONS.md` before exploring or editing.

## Rules
- Bump `@version` on every userscript change. Pushing to `main` publishes it.
- Keep `@name` and `@namespace` unchanged: Tampermonkey treats a change as a new script. The old repository URLs in `@namespace` are intentional.
- Use only made-up data in fixtures. Never commit saved site pages, exports or `.env`: they hold personal data.

## Testing
- Humble Bundle, Fanatical, Steam, PlanetPlay, GOG: serve the folder with `python3 -m http.server --bind 127.0.0.1` and open `test.html`.
- Lestrade's: no test suite, run `node --check`.
- Backloggd: in `backloggd-exporter/`, `python -m pytest -q` and `ruff check .` (`../../backloggd-importer/.venv` has both).
- Backloggd serves a bot check and refuses AI crawlers. Never fetch it from a script or agent, and never work around the check. Keep the pause between page requests.
- Backloggd Python: type hints, no runtime dependencies.
